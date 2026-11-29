/**
 * Terms rule (owner, 2026-11-27; glossary in saas_updates/client_demo_updates/working_plan.md section 8):
 * the time-boxed portions of the works are "work phases", never "sprints", and user-facing text never says
 * a bare "phase" (a project's place in its life cycle is a "stage" of the project cycle).
 *
 * Scans the web and mobile sources with the TypeScript parser and checks only text a user can see:
 * JSX text, and string or template-literal text that reads as prose (contains a space, or starts with a
 * capital letter). Identifiers, routes, query keys and permission keys (`sprints:verify`,
 * `/scope/sprints`, `sprint-verification`) have neither, so the code names can stay. Comments are not
 * text nodes and are never checked. Test files and fixtures are skipped.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const REPO_ROOT = path.resolve(__dirname, '../../..');
const ROOTS = ['web/src', 'mobile/src'];

/** Prose that may name the words on purpose (e.g. a parsed workbook column). Add `file: text` entries here. */
const ALLOWED: Array<{ file: RegExp; text: RegExp }> = [];

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '__fixtures__' || entry.name === 'tests') continue;
      out.push(...sourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.(test|d)\.tsx?$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

type Hit = { file: string; line: number; text: string };

function userFacingTexts(file: string): Hit[] {
  const src = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const rel = path.relative(REPO_ROOT, file).replace(/\\/g, '/');
  const hits: Hit[] = [];
  const visit = (node: ts.Node) => {
    let text: string | null = null;
    let jsx = false;
    if (ts.isJsxText(node)) {
      text = node.text;
      jsx = true;
    } else if (
      ts.isStringLiteral(node) ||
      ts.isNoSubstitutionTemplateLiteral(node) ||
      ts.isTemplateHead(node) ||
      ts.isTemplateMiddle(node) ||
      ts.isTemplateTail(node)
    ) {
      const parent = node.parent;
      const isModulePath = parent && (ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent) || ts.isExternalModuleReference(parent));
      if (!isModulePath) text = node.text;
    }
    if (text !== null) {
      const trimmed = text.trim();
      if (trimmed && (jsx || /\s/.test(trimmed) || /^[A-Z][a-z]/.test(trimmed))) {
        hits.push({ file: rel, line: sf.getLineAndCharacterOfPosition(node.getStart()).line + 1, text: trimmed.replace(/\s+/g, ' ') });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return hits;
}

const ALL = ROOTS.flatMap((r) => sourceFiles(path.join(REPO_ROOT, r))).flatMap(userFacingTexts);
const allowed = (h: Hit) => ALLOWED.some((a) => a.file.test(h.file) && a.text.test(h.text));
const show = (hits: Hit[]) => hits.map((h) => `${h.file}:${h.line}: ${h.text.slice(0, 120)}`).join('\n');

describe('Terms rule: user-facing web and mobile text', () => {
  it('scans a meaningful amount of text', () => {
    assert.ok(ALL.length > 2000, `only ${ALL.length} texts found: is the scan still reading web/src and mobile/src?`);
  });

  it('never says "sprint" (the label is "work phase")', () => {
    const bad = ALL.filter((h) => /\bsprints?\b/i.test(h.text) && !allowed(h));
    assert.equal(bad.length, 0, `user-facing text says "sprint":\n${show(bad)}`);
  });

  it('never says a bare "phase" (a work phase, or a stage of the project cycle)', () => {
    const bare = (t: string) => /\bphases?\b/i.test(t.replace(/\bwork[ -]phases?\b/gi, ''));
    const bad = ALL.filter((h) => bare(h.text) && !allowed(h));
    assert.equal(bad.length, 0, `user-facing text says a bare "phase":\n${show(bad)}`);
  });
});
