import PDFDocument from 'pdfkit';
import type { PdfBranding } from './closure-pdf.service';

/**
 * Project report (2026-11-29): the A4 report a reader downloads from the project Overview. The
 * service (`modules/projectReport/projectReport.service.ts`) turns the project into sections of
 * blocks; this file only draws them: a branded cover band, numbered sections (each after the first
 * on a new page), fact grids, stat tiles, tables that break across pages with their header
 * repeated, the progress curve, the project cycle bar, document lists with portal links, and a
 * running header and footer with page numbers.
 *
 * The standard PDF fonts are WinAnsi only: text goes through `pdfText` (accents folded, ₦ as NGN,
 * other symbols spelled out), and amounts are written with the currency code by the service.
 */

type Doc = InstanceType<typeof PDFDocument>;

export type ReportTone = 'good' | 'warn' | 'bad' | 'muted' | 'info';

export interface ReportCell {
  text: string;
  /** Second, smaller line under the text. */
  sub?: string | null;
  link?: string | null;
  /** 0–100: draws a bar before the text (the text is usually the percentage). */
  bar?: number | null;
  tone?: ReportTone;
  bold?: boolean;
}
export type Cell = string | ReportCell;

export interface ReportColumn {
  header: string;
  /** Relative width (columns share the content width in proportion). */
  weight: number;
  align?: 'left' | 'right' | 'center';
}

export interface ReportStat {
  label: string;
  value: string;
  detail?: string | null;
  tone?: ReportTone;
}

export interface ReportDocumentLink {
  group: string;
  title: string;
  url: string;
  detail: string;
}

export interface ReportSeries {
  label: string;
  color: string;
  dashed?: boolean;
  values: Array<number | null>;
}

export type ReportBlock =
  | { kind: 'subheading'; text: string; link?: { label: string; url: string } | null }
  | { kind: 'paragraph'; text: string; label?: string }
  | { kind: 'facts'; items: Array<[string, string]>; columns?: 2 | 3 }
  | { kind: 'stats'; items: ReportStat[] }
  | { kind: 'table'; columns: ReportColumn[]; rows: Cell[][]; empty: string; footnote?: string | null }
  | { kind: 'lineChart'; xLabels: string[]; series: ReportSeries[]; markerIndex?: number | null; markerLabel?: string; caption?: string | null }
  | { kind: 'stages'; stages: Array<{ label: string; state: 'DONE' | 'CURRENT' | 'UPCOMING' | 'NOT_TRACKED'; detail: string | null }> }
  | { kind: 'documents'; title: string; items: ReportDocumentLink[] }
  | { kind: 'note'; text: string }
  | { kind: 'callout'; text: string; tone: ReportTone }
  /** Starts a new page (nothing when the page is still empty). */
  | { kind: 'pageBreak' }
  /** A large wrapping title inside a section (a project's page in a portfolio report). */
  | { kind: 'title'; eyebrow: string; text: string; lines?: string[]; link?: { label: string; url: string } | null };

export interface ReportSection {
  title: string;
  intro?: string | null;
  portalUrl?: string | null;
  blocks: ReportBlock[];
}

export interface ProjectReportPdfInput {
  branding: PdfBranding;
  /** PNG or JPEG for the cover band; null draws none. */
  logo: Buffer | null;
  /** Cover band and running header: "Project report", "Portfolio report". */
  reportTitle: string;
  /** Small line above the subject (the project code). */
  eyebrow: string;
  /** The project's name, or what a portfolio report covers. */
  subject: string;
  /** Short lines under the project name (stage, location, type). */
  headline: string[];
  generatedLine: string;
  sections: ReportSection[];
}

// ---------------------------------------------------------------------------
// Geometry and colours
// ---------------------------------------------------------------------------

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MX = 40;
const W = PAGE_W - 2 * MX;
const TOP = 66;
const BOTTOM = PAGE_H - 50;
const CELL_PAD = 4;

const INK = '#0f172a';
const BODY = '#334155';
const MUTED = '#64748b';
const FAINT = '#94a3b8';
const LINE = '#e2e8f0';
const TONES: Record<ReportTone, string> = { good: '#047857', warn: '#b45309', bad: '#b91c1c', muted: '#64748b', info: '#1d4ed8' };

const FONT = 'Helvetica';
const BOLD = 'Helvetica-Bold';
const ITALIC = 'Helvetica-Oblique';

/** Mixes a #rrggbb colour with white (amount 0 = colour, 1 = white). */
function tint(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '#f1f5f9';
  const n = parseInt(m[1], 16);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  const r = mix((n >> 16) & 255);
  const g = mix((n >> 8) & 255);
  const b = mix(n & 255);
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

const REPLACEMENTS: Array<[RegExp, string]> = [
  [/\u20a6\s?/g, 'NGN '],
  [/\u2264/g, '<='],
  [/\u2265/g, '>='],
  [/[\u2192\u27f6]/g, '->'],
  [/\u2190/g, '<-'],
  [/[\u2713\u2714]/g, 'Yes'],
  [/[\u2717\u2718]/g, 'No'],
  [/[\u2009\u202f\u00a0]/g, ' '],
  [/[\u2010\u2011]/g, '-'],
];
/** Characters WinAnsi has beyond Latin-1 (the standard fonts draw these). */
const WIN_ANSI_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');

/** Text the standard fonts can draw: accents folded (ọ → o), known symbols spelled out, the rest as "?". */
export function pdfText(value: string | null | undefined): string {
  if (!value) return '';
  let s = value;
  for (const [re, to] of REPLACEMENTS) s = s.replace(re, to);
  s = s.normalize('NFD').replace(/[̀-ͯ]/g, '');
  let out = '';
  for (const ch of s) {
    const code = ch.codePointAt(0)!;
    if (ch === '\n' || ch === '\t' || (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || WIN_ANSI_EXTRA.has(ch)) out += ch;
    else if (code < 0x20) continue;
    else out += '?';
  }
  return out;
}

const cellOf = (c: Cell): ReportCell => (typeof c === 'string' ? { text: c } : c);

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

export function generateProjectReportPdf(input: ProjectReportPdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: TOP, bottom: PAGE_H - BOTTOM, left: MX, right: MX },
      info: { Title: pdfText(`${input.reportTitle} ${input.eyebrow}`), Author: pdfText(input.branding.tenantName), Subject: pdfText(input.subject) },
      bufferPages: true,
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    try {
      new Renderer(doc, input).draw();
      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}

class Renderer {
  private y = TOP;
  private readonly brand: string;

  constructor(
    private readonly doc: Doc,
    private readonly input: ProjectReportPdfInput
  ) {
    this.brand = input.branding.primaryColorHex && /^#[0-9a-f]{6}$/i.test(input.branding.primaryColorHex) ? input.branding.primaryColorHex : '#00715D';
  }

  draw() {
    this.cover();
    this.input.sections.forEach((section, i) => this.section(section, i + 1, i === 0));
    if (this.input.branding.footerDisclaimer) {
      this.ensure(30);
      this.y += 6;
      this.text(this.input.branding.footerDisclaimer, MX, this.y, { size: 7, color: FAINT, width: W });
    }
    this.runningHeadersAndFooters();
  }

  // --- primitives ------------------------------------------------------------------------

  /** Draws text and returns its height. */
  private text(
    value: string,
    x: number,
    y: number,
    o: { size?: number; font?: string; color?: string; width?: number; align?: 'left' | 'right' | 'center'; link?: string | null; spacing?: number; lineBreak?: boolean } = {}
  ): number {
    const width = o.width ?? W;
    const str = pdfText(value);
    this.doc.font(o.font ?? FONT).fontSize(o.size ?? 9).fillColor(o.color ?? BODY);
    const h = o.lineBreak === false ? this.doc.currentLineHeight(true) : this.doc.heightOfString(str || ' ', { width, characterSpacing: o.spacing });
    this.doc.text(str, x, y, {
      width,
      align: o.align ?? 'left',
      link: o.link ?? undefined,
      underline: Boolean(o.link),
      characterSpacing: o.spacing,
      lineBreak: o.lineBreak,
    });
    return h;
  }

  private measure(value: string, width: number, size: number, font = FONT): number {
    this.doc.font(font).fontSize(size);
    return this.doc.heightOfString(pdfText(value) || ' ', { width });
  }

  private newPage() {
    this.doc.addPage();
    this.y = TOP;
  }

  /** Starts a new page when `h` does not fit below the cursor. */
  private ensure(h: number) {
    if (this.y + h > BOTTOM) this.newPage();
  }

  // --- cover -----------------------------------------------------------------------------

  private cover() {
    const doc = this.doc;
    const b = this.input.branding;
    const bandH = 112;
    doc.rect(0, 0, PAGE_W, bandH).fill(this.brand);
    let x = MX;
    if (this.input.logo) {
      try {
        doc.circle(MX + 30, 56, 30).fill('#ffffff');
        doc.image(this.input.logo, MX + 6, 32, { fit: [48, 48], align: 'center', valign: 'center' });
        x = MX + 76;
      } catch {
        x = MX; // an unreadable image: no logo
      }
    }
    const textW = PAGE_W - MX - x;
    this.text(b.headerTitle || b.tenantName, x, 28, { size: 9, color: tint(this.brand, 0.75), width: textW });
    this.text(this.input.reportTitle, x, 42, { size: 22, font: BOLD, color: '#ffffff', width: textW });
    this.text(this.input.generatedLine, x, 72, { size: 8, color: tint(this.brand, 0.75), width: textW });

    this.y = bandH + 22;
    this.y += this.text(this.input.eyebrow, MX, this.y, { size: 10, font: BOLD, color: this.brand, spacing: 0.4 }) + 2;
    this.y += this.text(this.input.subject, MX, this.y, { size: 18, font: BOLD, color: INK }) + 4;
    for (const line of this.input.headline) this.y += this.text(line, MX, this.y, { size: 9, color: MUTED }) + 1;
    this.y += 8;

    // What the report covers, as chips.
    const doc2 = this.doc;
    let cx = MX;
    const chipH = 15;
    this.text('THIS REPORT COVERS', MX, this.y + 4, { size: 6.5, font: BOLD, color: FAINT, spacing: 0.5, width: 100, lineBreak: false });
    cx = MX + 92;
    this.input.sections.forEach((s, i) => {
      const label = pdfText(`${i + 1}  ${s.title}`);
      doc2.font(BOLD).fontSize(7.5);
      const w = doc2.widthOfString(label) + 16;
      if (cx + w > MX + W) {
        cx = MX + 92;
        this.y += chipH + 4;
      }
      doc2.roundedRect(cx, this.y, w, chipH, 7.5).fill(tint(this.brand, 0.88));
      this.text(label, cx + 8, this.y + 4, { size: 7.5, font: BOLD, color: this.brand, width: w, lineBreak: false });
      cx += w + 5;
    });
    this.y += chipH + 14;
    doc.moveTo(MX, this.y).lineTo(MX + W, this.y).lineWidth(0.6).strokeColor(LINE).stroke();
    this.y += 16;
  }

  // --- sections --------------------------------------------------------------------------

  private section(section: ReportSection, number: number, first: boolean) {
    if (!first) this.newPage();
    else this.ensure(80);
    const doc = this.doc;
    const badge = 22;
    doc.roundedRect(MX, this.y, badge, badge, 6).fill(this.brand);
    this.text(String(number), MX, this.y + 6, { size: 11, font: BOLD, color: '#ffffff', width: badge, align: 'center', lineBreak: false });
    if (section.portalUrl) {
      this.text('Open in the portal', MX + W - 120, this.y + 7, { size: 8, color: this.brand, width: 120, align: 'right', link: section.portalUrl, lineBreak: false });
    }
    this.text(section.title, MX + badge + 10, this.y + 3, { size: 16, font: BOLD, color: INK, width: W - badge - 140, lineBreak: false });
    this.y += badge + 8;
    if (section.intro) this.y += this.text(section.intro, MX, this.y, { size: 8.5, color: MUTED }) + 4;
    doc.moveTo(MX, this.y).lineTo(MX + W, this.y).lineWidth(1.2).strokeColor(this.brand).stroke();
    this.y += 12;
    for (const block of section.blocks) this.block(block);
  }

  private block(block: ReportBlock) {
    switch (block.kind) {
      case 'subheading':
        return this.subheading(block.text, block.link ?? null);
      case 'paragraph':
        return this.paragraph(block.text, block.label);
      case 'facts':
        return this.facts(block.items, block.columns ?? 2);
      case 'stats':
        return this.stats(block.items);
      case 'table':
        return this.table(block.columns, block.rows, block.empty, block.footnote ?? null);
      case 'lineChart':
        return this.lineChart(block);
      case 'stages':
        return this.stages(block.stages);
      case 'documents':
        return this.documents(block.title, block.items);
      case 'note':
        return this.note(block.text);
      case 'callout':
        return this.callout(block.text, block.tone);
      case 'pageBreak':
        if (this.y > TOP) this.newPage();
        return;
      case 'title':
        return this.title(block);
    }
  }

  private title(block: Extract<ReportBlock, { kind: 'title' }>) {
    const linkW = block.link ? 120 : 0;
    const h = this.measure(block.text, W - linkW, 15, BOLD) + 16 + (block.lines ?? []).reduce((s, l) => s + this.measure(l, W, 8.5) + 1, 0);
    this.ensure(h + 60);
    this.text(block.eyebrow, MX, this.y, { size: 9, font: BOLD, color: this.brand, spacing: 0.4, width: W - linkW });
    if (block.link) this.text(block.link.label, MX + W - linkW, this.y + 1, { size: 8, color: this.brand, width: linkW, align: 'right', link: block.link.url, lineBreak: false });
    this.y += 13;
    this.y += this.text(block.text, MX, this.y, { size: 15, font: BOLD, color: INK, width: W - linkW }) + 3;
    for (const l of block.lines ?? []) this.y += this.text(l, MX, this.y, { size: 8.5, color: MUTED }) + 1;
    this.y += 5;
    this.doc.moveTo(MX, this.y).lineTo(MX + W, this.y).lineWidth(1).strokeColor(this.brand).stroke();
    this.y += 12;
  }

  private subheading(text: string, link: { label: string; url: string } | null) {
    // Kept with at least a few lines of what follows.
    this.ensure(70);
    this.y += 4;
    const h = this.text(text, MX, this.y, { size: 11, font: BOLD, color: INK, width: link ? W - 130 : W });
    if (link) this.text(link.label, MX + W - 130, this.y + 2, { size: 7.5, color: this.brand, width: 130, align: 'right', link: link.url, lineBreak: false });
    this.y += h + 6;
  }

  private paragraph(text: string, label?: string) {
    if (label) {
      this.ensure(30);
      this.y += this.text(label.toUpperCase(), MX, this.y, { size: 6.5, font: BOLD, color: FAINT, spacing: 0.5 }) + 2;
    } else this.ensure(16);
    this.text(text, MX, this.y, { size: 9, color: BODY });
    // Long paragraphs flow onto the next page by themselves.
    this.y = this.doc.y + 8;
  }

  private note(text: string) {
    this.ensure(14);
    this.y += this.text(text, MX, this.y, { size: 7.5, font: ITALIC, color: MUTED }) + 8;
  }

  private callout(text: string, tone: ReportTone) {
    const color = TONES[tone];
    const h = this.measure(text, W - 22, 8.5, BOLD) + 14;
    this.ensure(h);
    this.doc.roundedRect(MX, this.y, W, h, 6).fill(tint(color, 0.9));
    this.doc.rect(MX, this.y, 3, h).fill(color);
    this.text(text, MX + 14, this.y + 7, { size: 8.5, font: BOLD, color, width: W - 22 });
    this.y += h + 8;
  }

  private facts(items: Array<[string, string]>, columns: number) {
    const gap = 16;
    const colW = (W - gap * (columns - 1)) / columns;
    for (let i = 0; i < items.length; i += columns) {
      const row = items.slice(i, i + columns);
      const heights = row.map(([label, value]) => this.measure(label.toUpperCase(), colW, 6.5, BOLD) + 2 + this.measure(value || '–', colW, 9));
      const h = Math.max(...heights) + 10;
      this.ensure(h);
      row.forEach(([label, value], j) => {
        const x = MX + j * (colW + gap);
        const lh = this.text(label.toUpperCase(), x, this.y + 4, { size: 6.5, font: BOLD, color: FAINT, width: colW, spacing: 0.5 });
        this.text(value || '–', x, this.y + 6 + lh, { size: 9, color: value ? INK : FAINT, width: colW });
      });
      this.y += h;
      this.doc.moveTo(MX, this.y).lineTo(MX + W, this.y).lineWidth(0.4).strokeColor(LINE).stroke();
    }
    this.y += 10;
  }

  private stats(items: ReportStat[]) {
    const perRow = Math.min(4, Math.max(1, items.length));
    const gap = 8;
    const tileW = (W - gap * (perRow - 1)) / perRow;
    const inner = tileW - 20;
    for (let i = 0; i < items.length; i += perRow) {
      const row = items.slice(i, i + perRow);
      const h =
        Math.max(
          ...row.map(
            (s) =>
              this.measure(s.label.toUpperCase(), inner, 6.5, BOLD) + 3 + this.measure(s.value, inner, 15, BOLD) + (s.detail ? 3 + this.measure(s.detail, inner, 7.5) : 0)
          )
        ) + 22;
      this.ensure(h);
      row.forEach((s, j) => {
        const x = MX + j * (tileW + gap);
        const accent = s.tone ? TONES[s.tone] : this.brand;
        this.doc.roundedRect(x, this.y, tileW, h, 7).lineWidth(0.6).fillAndStroke('#ffffff', LINE);
        this.doc.rect(x + 10, this.y, 22, 2.5).fill(accent);
        let ty = this.y + 10;
        ty += this.text(s.label.toUpperCase(), x + 10, ty, { size: 6.5, font: BOLD, color: MUTED, width: inner, spacing: 0.5 }) + 3;
        ty += this.text(s.value, x + 10, ty, { size: 15, font: BOLD, color: s.tone && s.tone !== 'muted' ? accent : INK, width: inner }) + 3;
        if (s.detail) this.text(s.detail, x + 10, ty, { size: 7.5, color: MUTED, width: inner });
      });
      this.y += h + gap;
    }
    this.y += 6;
  }

  private table(columns: ReportColumn[], rows: Cell[][], empty: string, footnote: string | null) {
    const total = columns.reduce((s, c) => s + c.weight, 0);
    const widths = columns.map((c) => (c.weight / total) * W);
    const size = 7.5;
    const BAR_W = 34;

    const cellHeight = (c: ReportCell, i: number) => {
      const w = widths[i] - 2 * CELL_PAD - (c.bar !== undefined && c.bar !== null ? BAR_W + 4 : 0);
      return this.measure(c.text || '–', w, size, c.bold ? BOLD : FONT) + (c.sub ? 1 + this.measure(c.sub, w, 6.5) : 0);
    };
    const headerHeight = () => Math.max(...columns.map((c, i) => this.measure(c.header, widths[i] - 2 * CELL_PAD, 7, BOLD))) + 2 * CELL_PAD + 1;
    const drawHeader = () => {
      const h = headerHeight();
      this.doc.rect(MX, this.y, W, h).fill(this.brand);
      let x = MX;
      columns.forEach((c, i) => {
        this.text(c.header, x + CELL_PAD, this.y + CELL_PAD + 0.5, { size: 7, font: BOLD, color: '#ffffff', width: widths[i] - 2 * CELL_PAD, align: c.align ?? 'left' });
        x += widths[i];
      });
      this.y += h;
    };

    const firstRowH = rows.length ? Math.max(...rows[0].map((c, i) => cellHeight(cellOf(c), i))) + 2 * CELL_PAD : 24;
    this.ensure(headerHeight() + firstRowH);
    drawHeader();
    if (rows.length === 0) {
      this.doc.rect(MX, this.y, W, 22).fill('#f8fafc');
      this.text(empty, MX + CELL_PAD + 2, this.y + 7, { size: 7.5, font: ITALIC, color: MUTED });
      this.y += 22;
    }
    rows.forEach((raw, r) => {
      const cells = raw.map(cellOf);
      const h = Math.max(...cells.map((c, i) => cellHeight(c, i))) + 2 * CELL_PAD;
      if (this.y + h > BOTTOM) {
        this.newPage();
        drawHeader();
      }
      if (r % 2 === 1) this.doc.rect(MX, this.y, W, h).fill('#f8fafc');
      let x = MX;
      cells.forEach((c, i) => {
        let tx = x + CELL_PAD;
        let tw = widths[i] - 2 * CELL_PAD;
        if (c.bar !== undefined && c.bar !== null) {
          const pct = Math.max(0, Math.min(100, c.bar));
          const by = this.y + CELL_PAD + 2.5;
          this.doc.roundedRect(tx, by, BAR_W, 4, 2).fill(LINE);
          if (pct > 0) this.doc.roundedRect(tx, by, Math.max(4, (BAR_W * pct) / 100), 4, 2).fill(c.tone ? TONES[c.tone] : this.brand);
          tx += BAR_W + 4;
          tw -= BAR_W + 4;
        }
        const color = c.link ? this.brand : c.tone ? TONES[c.tone] : INK;
        const th = this.text(c.text || '–', tx, this.y + CELL_PAD, {
          size,
          font: c.bold ? BOLD : FONT,
          color: c.text ? color : FAINT,
          width: tw,
          align: columns[i].align ?? 'left',
          link: c.link ?? null,
        });
        if (c.sub) this.text(c.sub, tx, this.y + CELL_PAD + th + 1, { size: 6.5, color: MUTED, width: tw, align: columns[i].align ?? 'left' });
        x += widths[i];
      });
      this.y += h;
      this.doc.moveTo(MX, this.y).lineTo(MX + W, this.y).lineWidth(0.4).strokeColor(LINE).stroke();
    });
    this.y += 6;
    if (footnote) this.y += this.text(footnote, MX, this.y, { size: 7, font: ITALIC, color: MUTED }) + 4;
    this.y += 8;
  }

  private lineChart(block: Extract<ReportBlock, { kind: 'lineChart' }>) {
    const doc = this.doc;
    const legendH = 16;
    const plotH = 150;
    const labelsH = 14;
    const captionH = block.caption ? this.measure(block.caption, W, 7.5) + 4 : 0;
    this.ensure(legendH + plotH + labelsH + captionH + 10);

    // Legend.
    let lx = MX;
    for (const s of block.series) {
      doc.save();
      doc.moveTo(lx, this.y + 5).lineTo(lx + 16, this.y + 5).lineWidth(2).strokeColor(s.color);
      if (s.dashed) doc.dash(3, { space: 2 });
      doc.stroke();
      doc.restore();
      doc.undash();
      this.text(s.label, lx + 20, this.y + 1.5, { size: 7.5, color: BODY, width: 160, lineBreak: false });
      doc.font(FONT).fontSize(7.5);
      lx += 20 + doc.widthOfString(pdfText(s.label)) + 16;
    }
    this.y += legendH;

    const left = MX + 30;
    const right = MX + W - 6;
    const top = this.y + 4;
    const bottom = top + plotH;
    const n = block.xLabels.length;
    const xAt = (i: number) => (n <= 1 ? (left + right) / 2 : left + ((right - left) * i) / (n - 1));
    const yAt = (v: number) => bottom - ((Math.max(0, Math.min(100, v)) / 100) * (bottom - top));

    for (const v of [0, 25, 50, 75, 100]) {
      const gy = yAt(v);
      doc.moveTo(left, gy).lineTo(right, gy).lineWidth(0.4).strokeColor(v === 0 ? '#cbd5e1' : LINE).stroke();
      this.text(`${v}%`, MX, gy - 3.5, { size: 6.5, color: FAINT, width: 26, align: 'right', lineBreak: false });
    }

    // Marker (today).
    if (block.markerIndex !== null && block.markerIndex !== undefined && block.markerIndex >= 0 && block.markerIndex < n) {
      const mx = xAt(block.markerIndex);
      doc.save();
      doc.moveTo(mx, top).lineTo(mx, bottom).lineWidth(0.6).strokeColor(FAINT).dash(2, { space: 2 }).stroke();
      doc.restore();
      doc.undash();
      if (block.markerLabel) this.text(block.markerLabel, mx - 30, top - 9, { size: 6.5, font: BOLD, color: MUTED, width: 60, align: 'center', lineBreak: false });
    }

    for (const s of block.series) {
      // Segments between consecutive known values.
      let open = false;
      doc.save();
      doc.lineWidth(s.dashed ? 1.2 : 1.8).strokeColor(s.color).lineJoin('round').lineCap('round');
      if (s.dashed) doc.dash(3, { space: 2 });
      s.values.forEach((v, i) => {
        if (v === null) {
          open = false;
          return;
        }
        if (!open) doc.moveTo(xAt(i), yAt(v));
        else doc.lineTo(xAt(i), yAt(v));
        open = true;
      });
      doc.stroke();
      doc.restore();
      doc.undash();
      // The last known value as a dot.
      for (let i = s.values.length - 1; i >= 0; i--) {
        const v = s.values[i];
        if (v === null) continue;
        if (!s.dashed) doc.circle(xAt(i), yAt(v), 2.2).fill(s.color);
        break;
      }
    }

    // X labels: at most about twelve.
    const step = Math.max(1, Math.ceil(n / 12));
    block.xLabels.forEach((label, i) => {
      if (i % step !== 0 && i !== n - 1) return;
      if (i !== n - 1 && n - 1 - i < step && i % step === 0 && i !== 0) return; // keep the last label clear
      this.text(label, xAt(i) - 22, bottom + 4, { size: 6.5, color: MUTED, width: 44, align: 'center', lineBreak: false });
    });
    this.y = bottom + labelsH;
    if (block.caption) this.y += this.text(block.caption, MX, this.y + 2, { size: 7.5, font: ITALIC, color: MUTED }) + 4;
    this.y += 10;
  }

  private stages(stages: Array<{ label: string; state: 'DONE' | 'CURRENT' | 'UPCOMING' | 'NOT_TRACKED'; detail: string | null }>) {
    const doc = this.doc;
    const n = stages.length;
    if (n === 0) return;
    const slot = W / n;
    const labelW = slot - 8;
    const labelH = Math.max(...stages.map((s) => this.measure(s.label, labelW, 8, BOLD) + (s.detail ? 2 + this.measure(s.detail, labelW, 7) : 0)));
    const h = 22 + labelH + 10;
    this.ensure(h);
    const cy = this.y + 9;
    const cx = (i: number) => MX + slot * i + slot / 2;
    for (let i = 0; i < n - 1; i++) {
      const done = stages[i].state === 'DONE' && stages[i + 1].state !== 'NOT_TRACKED';
      doc.moveTo(cx(i) + 9, cy).lineTo(cx(i + 1) - 9, cy).lineWidth(2).strokeColor(done ? this.brand : LINE).stroke();
    }
    stages.forEach((s, i) => {
      const x = cx(i);
      if (s.state === 'DONE') {
        doc.circle(x, cy, 8).fill(this.brand);
        doc.save();
        doc.moveTo(x - 3.5, cy + 0.2).lineTo(x - 1, cy + 2.8).lineTo(x + 3.8, cy - 2.6).lineWidth(1.6).strokeColor('#ffffff').lineCap('round').lineJoin('round').stroke();
        doc.restore();
      } else if (s.state === 'CURRENT') {
        doc.circle(x, cy, 8).lineWidth(2).fillAndStroke('#ffffff', this.brand);
        doc.circle(x, cy, 3.5).fill(this.brand);
      } else {
        doc.circle(x, cy, 7).lineWidth(1.2).fillAndStroke('#ffffff', s.state === 'NOT_TRACKED' ? LINE : '#cbd5e1');
      }
      const color = s.state === 'CURRENT' ? this.brand : s.state === 'UPCOMING' || s.state === 'NOT_TRACKED' ? MUTED : INK;
      const lh = this.text(s.label, x - labelW / 2, this.y + 22, { size: 8, font: BOLD, color, width: labelW, align: 'center' });
      if (s.detail) this.text(s.detail, x - labelW / 2, this.y + 24 + lh, { size: 7, color: MUTED, width: labelW, align: 'center' });
    });
    this.y += h + 6;
  }

  private documents(title: string, items: ReportDocumentLink[]) {
    if (items.length === 0) return;
    this.ensure(40);
    const doc = this.doc;
    this.y += this.text(title.toUpperCase(), MX, this.y, { size: 6.5, font: BOLD, color: FAINT, spacing: 0.5 }) + 4;
    const groupW = W * 0.28;
    const titleW = W * 0.47;
    const detailW = W - groupW - titleW;
    for (const d of items) {
      const h = Math.max(this.measure(d.group, groupW - 8, 7.5), this.measure(d.title, titleW - 8, 8), this.measure(d.detail, detailW, 7)) + 8;
      this.ensure(h);
      this.text(d.group, MX, this.y + 4, { size: 7.5, color: MUTED, width: groupW - 8 });
      this.text(d.title, MX + groupW, this.y + 4, { size: 8, color: this.brand, width: titleW - 8, link: d.url });
      this.text(d.detail, MX + groupW + titleW, this.y + 4.5, { size: 7, color: MUTED, width: detailW, align: 'right' });
      this.y += h;
      doc.moveTo(MX, this.y).lineTo(MX + W, this.y).lineWidth(0.4).strokeColor(LINE).stroke();
    }
    this.y += 12;
  }

  // --- running header and footer ----------------------------------------------------------

  private runningHeadersAndFooters() {
    const doc = this.doc;
    const range = doc.bufferedPageRange();
    const b = this.input.branding;
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      // Writing in the margins: without this pdfkit would start a new (blank) page.
      doc.page.margins.bottom = 0;
      doc.page.margins.top = 0;
      if (i > range.start) {
        this.text(`${this.input.eyebrow}  ·  ${this.input.subject}`, MX, 30, { size: 7.5, font: BOLD, color: MUTED, width: W - 130, lineBreak: false });
        this.text(this.input.reportTitle, MX + W - 130, 30, { size: 7.5, color: FAINT, width: 130, align: 'right', lineBreak: false });
        doc.moveTo(MX, 44).lineTo(MX + W, 44).lineWidth(0.8).strokeColor(this.brand).stroke();
      }
      const fy = PAGE_H - 34;
      doc.moveTo(MX, fy - 6).lineTo(MX + W, fy - 6).lineWidth(0.4).strokeColor(LINE).stroke();
      this.text(`${b.headerTitle || b.tenantName}  ·  ${this.input.generatedLine}`, MX, fy, { size: 6.5, color: FAINT, width: W - 80, lineBreak: false });
      this.text(`Page ${i - range.start + 1} of ${range.count}`, MX + W - 80, fy, { size: 6.5, color: FAINT, width: 80, align: 'right', lineBreak: false });
    }
  }
}
