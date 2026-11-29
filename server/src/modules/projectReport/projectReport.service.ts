import {
  CONSTRUCTION_PHASE_LABELS,
  CONTRACTOR_STATUS_LABELS,
  DEFECT_STATUS_LABELS,
  PAYMENT_EXCEPTION_LABELS,
  PAYMENT_KIND_LABELS,
  PROJECT_ALERT_META,
  PROJECT_ORIGIN_LABELS,
  PROJECT_REPORT_SECTION_META,
  SCHEDULE_STATUS_META,
  SCHOOL_LEVEL_LABELS,
  SITE_STATUS_LABELS,
  SPRINT_VERIFICATION_OUTCOME_LABELS,
  VISIT_OVERALL_FINDING_LABELS,
  VISIT_STATUS_LABELS,
  VISIT_SUBMISSION_STATUS_LABELS,
  formatCalendarDate,
  formatProjectCodeWithYear,
  lgaByCode,
  resolveTerm,
  resolveTerminology,
  stateByCode,
  visitKindNoun,
  zoneName,
  zoneOfState,
  zonedCalendarDate,
  type ContractMilestoneDto,
  type OverviewWorkPhase,
  type ProjectDocumentDto,
  type ProjectReportSection,
  type ProjectStageEntry,
  type ScheduleStatusValue,
} from '@insite/shared';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import { AppError } from '../../middleware/error.middleware';
import { hasWebPermission, type WebJwtPayload } from '../../middleware/auth.middleware';
import {
  generateProjectReportPdf,
  type Cell,
  type ReportBlock,
  type ReportDocumentLink,
  type ReportSection,
  type ReportStat,
  type ReportTone,
} from '../../integrations/project-report-pdf.service';
import { brandingFor } from '../completion/completion.service';
import { parseTenantBranding } from '../rbac/rbac.service';
import { workspaceShortName } from '../scope/scopeImport.service';
import { getProjectOverview, OVERVIEW_DEFECT_PERMISSIONS, OVERVIEW_FINDING_PERMISSIONS, OVERVIEW_MILESTONE_PERMISSIONS, OVERVIEW_SCOPE_PERMISSIONS, OVERVIEW_VISIT_PERMISSIONS } from '../projects/overview.service';
import { getProjectOverviewCharts } from '../projects/overviewCharts.service';
import { getProjectSites } from '../sites/sites.service';
import { getProjectMilestones } from '../contracts/milestones.service';
import { getProjectPayments } from '../payments/payments.service';
import { listProjectDocuments } from '../documents/documents.service';

/**
 * Project report (2026-11-29): GET /projects/:projectId/report.pdf?sections=PROGRESS,MONEY,MONITORING.
 * One PDF about a live project. The overview is always included; each other section needs one of
 * its permissions (`PROJECT_REPORT_SECTION_META`, else 403 REPORT_SECTION_FORBIDDEN). Every read goes
 * through the screen's own service (Overview, charts, sites, milestones, payments, documents), so a
 * part the reader may not see is left out and the report says so. Documents are placed in the
 * section they belong to and link to the document in the portal (sign-in needed). Nothing is
 * stored or audited, as with the screen exports. Drafts are refused (409 PROJECT_IS_DRAFT).
 */

const DOCUMENTS_VIEW = 'documents:view';
const PAYMENTS = ['payments:view', 'payments:record'];

/** Most rows a table prints; the rest are counted in a footnote. */
const MAX_VISITS = 60;
const MAX_SUMMARIES = 10;
const MAX_FINDINGS = 150;
const MAX_SITE_LOG = 40;
const MAX_DEFECTS = 100;

type DocSection = 'OVERVIEW' | ProjectReportSection;
/** Where each document type is listed; unknown types sit with the overview. */
const DOCUMENT_SECTION: Record<string, DocSection> = {
  CONTRACT: 'OVERVIEW',
  AWARD_LETTER: 'OVERVIEW',
  ACCEPTANCE_LETTER: 'OVERVIEW',
  LETTER_OF_INTRODUCTION: 'OVERVIEW',
  CP_EVIDENCE: 'OVERVIEW',
  KICKOFF_BRIEFING_PACK: 'PROGRESS',
  KICKOFF_NOTICE_RECEIPT: 'PROGRESS',
  KICKOFF_MINUTES: 'PROGRESS',
  MOBILISATION_AGREEMENT: 'PROGRESS',
  MOBILISATION_PLAN: 'PROGRESS',
  PROGRAMME_OF_WORKS: 'PROGRESS',
  SITE_POSSESSION_FORM: 'PROGRESS',
  COMPLETION_CERTIFICATE: 'PROGRESS',
  HANDOVER_CERTIFICATE: 'PROGRESS',
  SUPERVISOR_ASSIGNMENT: 'MONITORING',
  FINAL_EVALUATION_REPORT: 'MONITORING',
  CLOSEOUT_REPORT: 'MONITORING',
};

const MILESTONE_STATUS: Record<string, { label: string; tone?: ReportTone }> = {
  PENDING: { label: 'Pending' },
  DUE: { label: 'Due', tone: 'warn' },
  OVERDUE: { label: 'Overdue', tone: 'bad' },
  DONE: { label: 'Done', tone: 'good' },
  WAIVED: { label: 'Waived', tone: 'muted' },
};
const PHASE_STATUS: Record<string, string> = {
  UPCOMING: 'Upcoming',
  ACTIVE: 'Active',
  ENDED: 'Ended, not verified yet',
  LATE: 'Ended, verification late',
  VERIFIED: 'Verified',
};
const SEVERITY: Record<string, { label: string; tone: ReportTone; rank: number }> = {
  CRITICAL: { label: 'Critical', tone: 'bad', rank: 0 },
  MAJOR: { label: 'Major', tone: 'warn', rank: 1 },
  MINOR: { label: 'Minor', tone: 'muted', rank: 2 },
};
const FINDING_STATUS: Record<string, string> = { OPEN: 'Open', RESOLVED: 'Resolved', DISMISSED: 'Dismissed' };
const SITE_LOG_KIND: Record<string, string> = { PHOTO: 'Photo', VOICE: 'Voice note', NOTE: 'Note' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// --- formatting -----------------------------------------------------------------------------

const num = (n: number, dp = 2) => n.toLocaleString('en-GB', { minimumFractionDigits: dp, maximumFractionDigits: dp });
/** Full amount: "NGN 144,000,000.00". */
const ngn = (n: number | null | undefined) => (n === null || n === undefined ? '' : `NGN ${num(n)}`);
/** Short amount for tiles: "NGN 144.00M". */
function ngnShort(n: number | null | undefined): string {
  if (n === null || n === undefined) return '–';
  const a = Math.abs(n);
  if (a >= 1e9) return `NGN ${num(n / 1e9)}B`;
  if (a >= 1e6) return `NGN ${num(n / 1e6)}M`;
  if (a >= 1e3) return `NGN ${num(n / 1e3, 1)}K`;
  return `NGN ${num(n)}`;
}
const pct = (n: number | null | undefined, dp = 1) => (n === null || n === undefined ? '–' : `${num(n, dp)}%`);
const date = (d: string | null | undefined) => (d ? formatCalendarDate(d) : '');
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const monthLabel = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;
const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);
const fileSafe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();

function moreNote(shown: number, total: number, what: string, where: string): string | null {
  return total > shown ? `Showing ${shown} of ${total} ${what}. The full list is in the portal (${where}).` : null;
}

// --- logo -----------------------------------------------------------------------------------

const logoCache = new Map<string, { at: number; data: Buffer | null }>();
const LOGO_TTL_MS = 60 * 60 * 1000;

/**
 * The tenant logo for the cover, when it is a PNG or JPEG served by the web portal (a relative
 * path such as "/client/ubec-logo.png", or an absolute URL on the portal's own origin). Anything
 * else, a slow answer or an error gives no logo; the report never waits more than two seconds.
 */
export async function loadLogo(logoUrl: string | null | undefined): Promise<Buffer | null> {
  if (!logoUrl) return null;
  let url: URL;
  try {
    const base = new URL(env.WEB_APP_BASE_URL);
    url = new URL(logoUrl, base);
    if (url.origin !== base.origin) return null;
  } catch {
    return null;
  }
  if (!/\.(png|jpe?g)$/i.test(url.pathname)) return null;
  const key = url.toString();
  const cached = logoCache.get(key);
  if (cached && Date.now() - cached.at < LOGO_TTL_MS) return cached.data;
  let data: Buffer | null = null;
  try {
    const res = await fetch(key, { signal: AbortSignal.timeout(2000) });
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      const png = buf.length > 8 && buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
      const jpeg = buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8;
      if ((png || jpeg) && buf.length <= 2 * 1024 * 1024) data = buf;
    }
  } catch {
    data = null;
  }
  logoCache.set(key, { at: Date.now(), data });
  return data;
}

// --- the report -----------------------------------------------------------------------------

export interface PdfFile {
  buffer: Buffer;
  fileName: string;
}

export async function buildProjectReport(
  projectId: string,
  webUser: WebJwtPayload,
  query: { sections: ProjectReportSection[] },
  now: Date = new Date()
): Promise<PdfFile> {
  for (const s of query.sections) {
    const meta = PROJECT_REPORT_SECTION_META[s];
    if (!hasWebPermission(webUser, ...meta.permissions)) {
      throw new AppError(`You do not have access to the ${meta.label} section of the project report.`, 403, 'REPORT_SECTION_FORBIDDEN');
    }
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: {
      tenant: { select: { name: true, terminologyLabels: true, brandingConfig: true } },
      owningOrganization: { select: { name: true } },
      lenderOrganization: { select: { name: true } },
      monitorOrganization: { select: { name: true } },
      projectType: { select: { name: true } },
      region: { select: { name: true } },
      lot: { select: { number: true, title: true } },
      beneficiaries: { select: { name: true, isPrimary: true } },
      contractors: {
        include: { organization: { select: { name: true, registrationNumber: true, contractorStatus: true } } },
        orderBy: { createdAt: 'asc' },
      },
      kickoffMeeting: { select: { scheduledAt: true, heldAt: true } },
    },
  });
  if (!project) throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
  if (project.status === 'DRAFT') {
    throw new AppError('This project is a draft. Finish setup and set it active first.', 409, 'PROJECT_IS_DRAFT');
  }

  const include = new Set(query.sections);
  const can = {
    scope: hasWebPermission(webUser, ...OVERVIEW_SCOPE_PERMISSIONS),
    milestones: hasWebPermission(webUser, ...OVERVIEW_MILESTONE_PERMISSIONS),
    visits: hasWebPermission(webUser, ...OVERVIEW_VISIT_PERMISSIONS),
    findings: hasWebPermission(webUser, ...OVERVIEW_FINDING_PERMISSIONS),
    defects: hasWebPermission(webUser, ...OVERVIEW_DEFECT_PERMISSIONS),
    payments: hasWebPermission(webUser, ...PAYMENTS),
    documents: hasWebPermission(webUser, DOCUMENTS_VIEW),
  };
  const zone = project.timezone;
  const today = zonedCalendarDate(now, zone);
  const terms = resolveTerminology(project.tenant.terminologyLabels);
  const code = formatProjectCodeWithYear(project.codePrefix);
  const portal = (path: string) => `${env.WEB_APP_BASE_URL}/app/projects/${projectId}/${path}`;
  const docUrl = (id: string) => portal(`documents?documentId=${id}`);

  const [overview, charts, sites, documents, milestones, payments, monitoring, branding, logo, requester] = await Promise.all([
    getProjectOverview(projectId, webUser, now),
    getProjectOverviewCharts(projectId, webUser, now),
    can.scope ? getProjectSites(projectId) : Promise.resolve(null),
    can.documents ? listProjectDocuments({ projectId, webUser }) : Promise.resolve(null),
    include.has('PROGRESS') && can.milestones ? getProjectMilestones(projectId, now) : Promise.resolve(null),
    include.has('MONEY') ? getProjectPayments(projectId, webUser) : Promise.resolve(null),
    include.has('MONITORING') ? loadMonitoring(projectId, today, can) : Promise.resolve(null),
    brandingFor(prisma, projectId),
    loadLogo(parseTenantBranding(project.tenant.brandingConfig).logoUrl),
    prisma.user.findUnique({ where: { id: webUser.userId }, select: { fullName: true } }),
  ]);

  // Documents by section (current, not archived; the register's own visibility).
  const docsFor = (section: DocSection): ReportDocumentLink[] =>
    (documents ?? [])
      .filter((d) => (DOCUMENT_SECTION[d.documentType.code] ?? 'OVERVIEW') === section && d.documentType.code !== 'CLOSURE_FILE')
      .sort((a, b) => a.documentType.name.localeCompare(b.documentType.name) || a.title.localeCompare(b.title))
      .map((d) => documentLink(d, docUrl(d.id), zone));
  const documentBlocks = (section: DocSection, title: string): ReportBlock[] => {
    if (!documents) return [{ kind: 'note', text: 'Documents are not listed: you do not have access to the document register.' }];
    const items = docsFor(section);
    return items.length ? [{ kind: 'documents', title, items }] : [];
  };

  const contractor = project.contractors.find((c) => c.contractStatus !== 'TERMINATED') ?? project.contractors[0] ?? null;
  const stageLabel = `${overview.stage.currentLabel}${overview.stage.subLabel ? ` (${overview.stage.subLabel})` : ''}`;
  const state = stateByCode(project.stateCode);
  const lga = lgaByCode(project.lgaCode);
  const location = [lga?.name ?? project.lgaLocation, state ? `${state.name} State` : project.stateLocation].filter(Boolean).join(', ');
  const contractSum = project.contractSumNgn === null ? null : Number(project.contractSumNgn);
  const budget = project.totalBudgetNgn === null ? null : Number(project.totalBudgetNgn);

  // ---------------------------------------------------------------- 1. Overview
  const ov: ReportBlock[] = [];
  if (overview.activeAlerts.length > 0) {
    ov.push({
      kind: 'callout',
      tone: 'warn',
      text: `Early-warning alerts: ${overview.activeAlerts.map((k) => `${PROJECT_ALERT_META[k].label} (since ${date(zonedCalendarDate(new Date(overview.alertRaisedAt[k]!), zone))})`).join('; ')}.`,
    });
  }
  const ovStats: ReportStat[] = [
    {
      label: '% complete',
      value: pct(Number(project.certifiedProgressPct)),
      detail: project.scheduleStatus ? SCHEDULE_STATUS_META[project.scheduleStatus as ScheduleStatusValue]?.label ?? null : null,
      tone: project.scheduleStatus === 'BEHIND' ? 'bad' : undefined,
    },
    { label: 'Stage', value: overview.stage.currentLabel, detail: overview.stage.subLabel },
    { label: 'Contract sum', value: ngnShort(contractSum ?? budget), detail: contractSum === null ? (budget === null ? 'Not recorded' : 'No contract sum: budget shown') : `Budget ${ngnShort(budget)}` },
  ];
  if (charts.money) {
    const basis = charts.money.contractSumNgn ?? charts.money.budgetNgn;
    ovStats.push({
      label: 'Paid (gross)',
      value: ngnShort(charts.money.paidGrossNgn),
      detail: basis > 0 ? `${pct((charts.money.paidGrossNgn / basis) * 100, 0)} of the ${charts.money.contractSumNgn !== null ? 'contract sum' : 'budget'}` : null,
    });
  } else if (overview.openFindingCount !== null) {
    ovStats.push({ label: 'Open findings', value: String(overview.openFindingCount), tone: overview.openFindingCount > 0 ? 'warn' : undefined });
  }
  ov.push({ kind: 'stats', items: ovStats });
  if (project.description) ov.push({ kind: 'paragraph', label: 'Description', text: project.description });
  if (project.strategicJustification) ov.push({ kind: 'paragraph', label: 'Strategic justification', text: project.strategicJustification });
  if (project.assumptions) ov.push({ kind: 'paragraph', label: 'Assumptions', text: project.assumptions });

  ov.push({ kind: 'subheading', text: 'Project details' });
  ov.push({
    kind: 'facts',
    items: [
      ['Project code', code],
      [resolveTerm(terms, 'externalReference'), project.externalReference ?? ''],
      ['Delivery model', project.projectType?.name ?? ''],
      ['Origin', project.origin ? PROJECT_ORIGIN_LABELS[project.origin] : ''],
      ['Intervention year', project.interventionYear !== null ? String(project.interventionYear) : ''],
      ['Funding source', project.fundingSource ?? ''],
      ['Lot', project.lot ? `Lot ${project.lot.number}${project.lot.title ? `: ${project.lot.title}` : ''}${project.batchNumber ? `, batch ${project.batchNumber}` : ''}` : ''],
      ['Zone', zoneName(zoneOfState(project.stateCode)) ?? project.region?.name ?? ''],
      ['Location', location],
      ['Site address', project.siteAddress ?? ''],
      ['Planned start', date(project.plannedStartDate)],
      ['Planned end', date(project.plannedEndDate)],
    ],
  });

  ov.push({ kind: 'subheading', text: 'Parties and contract' });
  const kickoff = project.kickoffMeeting;
  ov.push({
    kind: 'facts',
    items: [
      ['Owning organisation', project.owningOrganization?.name ?? ''],
      [resolveTerm(terms, 'funderParty'), project.lenderOrganization?.name ?? ''],
      [resolveTerm(terms, 'monitorParty'), project.monitorOrganization?.name ?? ''],
      ['Beneficiary', project.beneficiaries.find((b) => b.isPrimary)?.name ?? project.beneficiaries[0]?.name ?? ''],
      [
        resolveTerm(terms, 'contractor'),
        contractor
          ? `${contractor.organization.name}${contractor.organization.registrationNumber ? ` (${contractor.organization.registrationNumber})` : ''}${
              contractor.contractStatus === 'TERMINATED' ? ', contract terminated' : contractor.organization.contractorStatus !== 'ACTIVE' ? `, ${CONTRACTOR_STATUS_LABELS[contractor.organization.contractorStatus].toLowerCase()}` : ''
            }`
          : '',
      ],
      ['Contract reference', project.contractReference ?? ''],
      ['Contract award', date(project.contractAwardDate)],
      ['Contract signed', date(project.contractSignedDate)],
      [
        'Kick-off meeting',
        kickoff?.heldAt ? `Held ${date(zonedCalendarDate(kickoff.heldAt, zone))}` : kickoff ? `Scheduled ${date(zonedCalendarDate(kickoff.scheduledAt, zone))}` : date(project.kickoffDate),
      ],
      ['Contract sum', ngn(contractSum)],
      ['Budget', ngn(budget)],
      ['Retention', project.retentionPercentage !== null ? `${num(Number(project.retentionPercentage), 1)}%${project.retentionDurationMonths ? ` over ${project.retentionDurationMonths} months` : ''}` : ''],
      ['Practical completion', date(project.practicalCompletionDate)],
      ['Defects liability period', project.retentionStartDate ? `${date(project.retentionStartDate)} to ${date(project.retentionEndDate)}` : ''],
      ['Stage of the project cycle', `${stageLabel} · ${CONSTRUCTION_PHASE_LABELS[project.constructionPhase]}`],
      ['Status', project.status === 'ARCHIVED' ? 'Archived' : 'Active'],
    ],
  });

  if (sites && sites.sites.length > 0) {
    ov.push({ kind: 'subheading', text: `Sites (${sites.sites.length})`, link: { label: 'Sites & map', url: portal('dashboard?view=sites') } });
    ov.push({
      kind: 'table',
      columns: [
        { header: 'No.', weight: 4, align: 'center' },
        { header: 'School', weight: 22 },
        { header: 'LGA', weight: 12 },
        { header: 'Location', weight: 15 },
        { header: 'Work', weight: 15, align: 'right' },
        { header: '% complete', weight: 13 },
        { header: 'Status', weight: 10 },
      ],
      rows: sites.sites.map((s) => [
        String(s.siteNumber),
        { text: s.schoolName, sub: [SCHOOL_LEVEL_LABELS[s.schoolLevel], s.address].filter(Boolean).join(' · ') },
        s.lgaName ?? s.lgaCode,
        s.latitude !== null && s.longitude !== null
          ? { text: `${s.latitude.toFixed(5)}, ${s.longitude.toFixed(5)}`, link: `https://www.google.com/maps?q=${s.latitude},${s.longitude}` }
          : { text: 'Not located', tone: 'warn' },
        { text: ngn(s.amountNgn), sub: `${plural(s.unitCount, 'unit')}, ${plural(s.lineCount, 'line')}` },
        s.progressPct === null ? '' : { text: pct(s.progressPct, 0), bar: s.progressPct },
        { text: SITE_STATUS_LABELS[s.status], tone: s.status === 'BEHIND' ? 'bad' : s.status === 'COMPLETED' || s.status === 'HANDED_OVER' ? 'good' : undefined },
      ]),
      empty: 'No sites.',
    });
  } else if (!can.scope) {
    ov.push({ kind: 'note', text: 'Sites are not listed: you do not have access to BoQ & work phases.' });
  }
  ov.push(...documentBlocks('OVERVIEW', 'Contract and project documents'));
  if (documents) {
    ov.push({
      kind: 'note',
      text: `The document register holds ${plural(documents.length, 'current document')}. Each title links to the document in the portal (sign-in needed).`,
    });
  }

  const sections: ReportSection[] = [
    {
      title: 'Overview',
      intro: `Where the project stands on ${date(today)}: what it is, where, who delivers it and for how much.`,
      portalUrl: portal('dashboard'),
      blocks: ov,
    },
  ];

  // ---------------------------------------------------------------- 2. Progress
  if (include.has('PROGRESS')) {
    const pr: ReportBlock[] = [];
    const curve = charts.progressCurve;
    const units = charts.units;
    const phases = charts.workPhases;
    const prStats: ReportStat[] = [
      {
        label: '% complete',
        value: pct(Number(project.certifiedProgressPct)),
        detail: curve?.plannedTodayPct !== null && curve?.plannedTodayPct !== undefined ? `Planned to date: ${pct(curve.plannedTodayPct)}` : 'No planned windows yet',
      },
      {
        label: 'Schedule',
        value: project.scheduleStatus ? SCHEDULE_STATUS_META[project.scheduleStatus as ScheduleStatusValue]?.label ?? project.scheduleStatus : 'Not computed',
        tone: project.scheduleStatus === 'BEHIND' ? 'bad' : project.scheduleStatus === 'ON_TRACK' || project.scheduleStatus === 'COMPLETE' ? 'good' : undefined,
      },
    ];
    if (phases) {
      const verified = phases.filter((p) => p.status === 'VERIFIED').length;
      prStats.push({ label: 'Work phases verified', value: `${verified} of ${phases.length}`, detail: phases.length ? `${phases.filter((p) => p.status === 'ACTIVE').length} active now` : 'No work phases' });
    }
    if (units) {
      const behind = units.filter((u) => u.behind).length;
      prStats.push({ label: 'Facility units behind', value: `${behind} of ${units.length}`, tone: behind > 0 ? 'bad' : undefined });
    } else if (milestones) {
      prStats.push({ label: 'Contract milestones done', value: `${milestones.summary.done} of ${milestones.summary.total}`, detail: milestones.summary.overdue ? `${milestones.summary.overdue} overdue` : null });
    }
    pr.push({ kind: 'stats', items: prStats });

    pr.push({ kind: 'subheading', text: 'Project cycle' });
    pr.push({ kind: 'stages', stages: overview.stage.stages.map((s) => ({ label: s.label, state: s.state, detail: stageDetail(s, zone, overview.stage.current === s.key ? overview.stage.subLabel : null) })) });

    if (curve && curve.points.length > 1) {
      const currentIndex = curve.points.findIndex((p) => p.date === today);
      pr.push({ kind: 'subheading', text: 'Progress and payments over time', link: { label: 'BoQ & work phases', url: portal('scope') } });
      pr.push({
        kind: 'lineChart',
        xLabels: curve.points.map((p) => monthLabel(p.month)),
        series: [
          { label: 'Planned', color: '#94a3b8', dashed: true, values: curve.points.map((p) => p.plannedPct) },
          { label: 'Complete', color: '#00715D', values: curve.points.map((p) => p.actualPct) },
          ...(curve.paidBasis
            ? [{ label: curve.paidBasis === 'CONTRACT_SUM' ? 'Paid, % of contract sum' : 'Paid, % of budget', color: '#d97706', values: curve.points.map((p) => p.paidPct) }]
            : []),
        ],
        markerIndex: currentIndex >= 0 ? currentIndex : null,
        markerLabel: 'Today',
        caption: 'Complete: from accepted monitoring reports. Planned: from the work phases each BoQ line is scheduled in. Month ends; the current month is today.',
      });
    }

    if (phases && phases.length > 0) {
      pr.push({ kind: 'subheading', text: 'Work phases' });
      pr.push({
        kind: 'table',
        columns: [
          { header: 'No.', weight: 5, align: 'center' },
          { header: 'Work phase', weight: 30 },
          { header: 'Dates', weight: 26 },
          { header: 'Facility units', weight: 12, align: 'right' },
          { header: 'Status', weight: 27 },
        ],
        rows: phases.map((p) => [String(p.number), p.name ?? `Work phase ${p.number}`, `${date(p.startDate)} to ${date(p.endDate)}`, String(p.unitCount), phaseStatus(p)]),
        empty: 'No work phases.',
      });
    }

    if (units && units.length > 0) {
      // By facility type: units, amount, budget-weighted progress.
      const byFacility = new Map<string, { units: number; amount: number; done: number; behind: number; qty: number | null; uom: string | null }>();
      for (const u of units) {
        const row = byFacility.get(u.facilityName) ?? { units: 0, amount: 0, done: 0, behind: 0, qty: 0, uom: u.quantityUnit };
        row.units += 1;
        row.amount += u.amountNgn;
        row.done += u.amountNgn * u.progressPct;
        if (u.behind) row.behind += 1;
        row.qty = row.qty !== null && u.plannedQuantity !== null && row.uom === u.quantityUnit ? row.qty + u.plannedQuantity : null;
        byFacility.set(u.facilityName, row);
      }
      pr.push({ kind: 'subheading', text: 'Progress by facility', link: { label: 'BoQ & work phases', url: portal('scope') } });
      pr.push({
        kind: 'table',
        columns: [
          { header: 'Facility', weight: 32 },
          { header: 'Units', weight: 10, align: 'right' },
          { header: 'Quantity', weight: 12, align: 'right' },
          { header: 'Amount', weight: 20, align: 'right' },
          { header: '% complete', weight: 16 },
          { header: 'Behind', weight: 10, align: 'right' },
        ],
        rows: [...byFacility.entries()]
          .sort((a, b) => b[1].amount - a[1].amount)
          .map(([name, r]) => {
            const p = r.amount > 0 ? r.done / r.amount : 0;
            return [
              name,
              String(r.units),
              r.qty ? `${num(r.qty, 0)} ${r.uom ?? ''}`.trim() : '',
              ngn(r.amount),
              { text: pct(p, 0), bar: p },
              { text: String(r.behind), tone: r.behind > 0 ? 'bad' : undefined },
            ];
          }),
        empty: 'No facility units.',
      });

      pr.push({ kind: 'subheading', text: 'Progress by facility unit' });
      pr.push({
        kind: 'table',
        columns: [
          { header: 'Site', weight: 16 },
          { header: 'Facility unit', weight: 30 },
          { header: 'Amount', weight: 16, align: 'right' },
          { header: 'Planned to date', weight: 11, align: 'right' },
          { header: '% complete', weight: 15 },
          { header: '', weight: 9 },
        ],
        rows: units.map((u) => [
          u.siteNumber !== null ? { text: `${u.siteNumber}. ${u.siteName ?? ''}` } : '',
          { text: u.label || u.unitCode, sub: [u.unitCode, u.facilityName, u.plannedQuantity !== null ? `${num(u.plannedQuantity, 0)} ${u.quantityUnit ?? ''}`.trim() : null].filter(Boolean).join(' · ') },
          ngn(u.amountNgn),
          pct(u.plannedPct, 0),
          { text: pct(u.progressPct, 0), bar: u.progressPct, tone: u.behind ? 'bad' : undefined },
          u.behind ? { text: 'Behind', tone: 'bad', bold: true } : u.progressPct >= 100 ? { text: 'Done', tone: 'good' } : '',
        ]),
        empty: 'No facility units.',
      });
    } else if (units) {
      pr.push({
        kind: 'note',
        text: project.importedAt
          ? `This project has no facility units yet: % complete is the ${pct(Number(project.importedProgressPct ?? project.certifiedProgressPct), 0)} reported when it was imported.`
          : 'This project has no facility units yet.',
      });
    } else {
      pr.push({ kind: 'note', text: 'Work phases and progress by facility are not included: you do not have access to BoQ & work phases.' });
    }

    if (milestones) {
      pr.push({ kind: 'subheading', text: 'Contract milestones', link: { label: 'Kick-off & mobilisation', url: portal('kickoff?tab=milestones') } });
      pr.push({
        kind: 'table',
        columns: [
          { header: 'Contract milestone', weight: 32 },
          { header: 'Due', weight: 13 },
          { header: 'Status', weight: 11 },
          { header: 'Completed', weight: 18 },
          { header: 'Evidence', weight: 26 },
        ],
        rows: milestones.milestones.map((m) => milestoneRow(m, zone, docUrl, Boolean(documents))),
        empty: 'This project has no contract milestones.',
      });
    } else {
      pr.push({ kind: 'note', text: 'Contract milestones are not included: you do not have access to them.' });
    }
    pr.push(...documentBlocks('PROGRESS', 'Kick-off, mobilisation and completion documents'));
    sections.push({ title: 'Progress', intro: 'Progress against plan, the project cycle, work phases, progress by facility and contract milestones.', portalUrl: portal('scope'), blocks: pr });
  }

  // ---------------------------------------------------------------- 3. Money
  if (include.has('MONEY') && payments) {
    const mo: ReportBlock[] = [];
    const basis = payments.contractSumNgn ?? budget;
    const remaining = basis === null ? null : Math.max(0, basis - payments.paidGrossNgn);
    const paidShare = basis ? (payments.paidGrossNgn / basis) * 100 : null;
    if (payments.paymentHold) {
      mo.push({
        kind: 'callout',
        tone: 'bad',
        text: `Payment hold in effect since ${date(zonedCalendarDate(new Date(payments.paymentHold.since), zone))} (decided by ${payments.paymentHold.decidedByName}): ${payments.paymentHold.reason}`,
      });
    }
    mo.push({
      kind: 'stats',
      items: [
        { label: 'Budget', value: ngnShort(budget) },
        { label: 'Contract sum', value: ngnShort(payments.contractSumNgn), detail: payments.contractSumNgn === null ? 'Not recorded' : null },
        { label: 'Paid (gross)', value: ngnShort(payments.paidGrossNgn), detail: paidShare !== null ? `${pct(paidShare, 0)} of the ${payments.contractSumNgn !== null ? 'contract sum' : 'budget'}` : null },
        { label: 'Remaining', value: ngnShort(remaining), detail: basis === null ? 'No contract sum or budget' : null },
        { label: 'Paid (net)', value: ngnShort(payments.paidNetNgn), detail: 'After retention, releases included' },
        { label: 'Retention held', value: ngnShort(payments.retentionBalanceNgn), detail: payments.retentionPercentage !== null ? `${num(payments.retentionPercentage, 1)}% of each payment` : null },
        { label: 'Retention released', value: ngnShort(payments.retentionReleasedNgn) },
        { label: 'Exceptions', value: String(payments.exceptionCount), tone: payments.exceptionCount > 0 ? 'warn' : undefined, detail: 'On payments not voided' },
      ],
    });
    if (paidShare !== null) {
      const done = Number(project.certifiedProgressPct);
      const gap = paidShare - done;
      mo.push({
        kind: 'callout',
        tone: gap > 15 ? 'warn' : 'info',
        text:
          gap > 15
            ? `Payments are ahead of progress: ${pct(paidShare, 0)} paid against ${pct(done, 0)} complete.`
            : `Payments are in step with progress: ${pct(paidShare, 0)} paid against ${pct(done, 0)} complete.`,
      });
    }
    mo.push({ kind: 'subheading', text: 'Retention' });
    mo.push({
      kind: 'facts',
      columns: 3,
      items: [
        ['Retention held to date', ngn(payments.retentionHeldNgn)],
        ['Released', ngn(payments.retentionReleasedNgn)],
        ['Balance still held', ngn(payments.retentionBalanceNgn)],
        ['Defects liability period ends', payments.retentionPeriodEnd ? `${date(payments.retentionPeriodEnd)}${payments.retentionPeriodEnded ? ' (ended)' : ''}` : ''],
        ['Certificate of Completion', payments.cocIssued ? 'Issued' : 'Not issued'],
        ['Open defects', String(payments.openDefects)],
      ],
    });

    const quarters = charts.money?.byQuarter ?? [];
    if (quarters.length > 0) {
      let cumulative = 0;
      mo.push({ kind: 'subheading', text: 'Paid by quarter' });
      mo.push({
        kind: 'table',
        columns: [
          { header: 'Quarter', weight: 20 },
          { header: 'Paid (gross)', weight: 26, align: 'right' },
          { header: 'Cumulative', weight: 26, align: 'right' },
          { header: basis ? `% of the ${payments.contractSumNgn !== null ? 'contract sum' : 'budget'}` : '', weight: 28 },
        ],
        rows: quarters.map((q) => {
          cumulative += q.paidGrossNgn;
          const share = basis ? (cumulative / basis) * 100 : null;
          return [q.quarter.replace('-', ' '), ngn(q.paidGrossNgn), ngn(cumulative), share === null ? '' : { text: pct(share, 0), bar: Math.min(100, share) }];
        }),
        empty: 'No payments.',
      });
    }

    const rows = [...payments.payments].sort((a, b) => a.paidOn.localeCompare(b.paidOn) || a.recordedAt.localeCompare(b.recordedAt));
    const live = rows.filter((p) => !p.voided);
    const totalRow: Cell[] = live.length
      ? [
          { text: 'Total', bold: true },
          { text: `${plural(live.length, 'payment')}`, bold: true },
          '',
          { text: ngn(live.reduce((s, p) => s + p.grossAmountNgn, 0)), bold: true },
          { text: ngn(live.reduce((s, p) => s + p.retentionHeldNgn, 0)), bold: true },
          { text: ngn(live.reduce((s, p) => s + p.netAmountNgn, 0)), bold: true },
          '',
        ]
      : [];
    mo.push({ kind: 'subheading', text: 'Payments recorded', link: { label: 'Payments', url: portal('payments') } });
    mo.push({
      kind: 'table',
      columns: [
        { header: 'Paid on', weight: 12 },
        { header: 'Kind', weight: 13 },
        { header: 'Reference', weight: 19 },
        { header: 'Gross', weight: 15, align: 'right' },
        { header: 'Retention', weight: 13, align: 'right' },
        { header: 'Net', weight: 15, align: 'right' },
        { header: 'Notes', weight: 13 },
      ],
      rows: [
        ...rows.map((p): Cell[] => {
          const muted = p.voided ? ('muted' as const) : undefined;
          return [
            { text: date(p.paidOn), tone: muted },
            { text: PAYMENT_KIND_LABELS[p.kind], sub: p.sprint ? `Work phase ${p.sprint.number}` : null, tone: muted },
            { text: p.reference, sub: p.description, tone: muted },
            { text: ngn(p.grossAmountNgn), tone: muted },
            { text: ngn(p.retentionHeldNgn), tone: muted },
            { text: ngn(p.netAmountNgn), tone: muted },
            p.voided
              ? { text: 'Voided', sub: p.voidReason, tone: 'muted' }
              : p.exceptions.length
                ? { text: p.exceptions.map((e) => PAYMENT_EXCEPTION_LABELS[e] ?? e).join('; '), tone: 'warn' }
                : '',
          ];
        }),
        ...(totalRow.length ? [totalRow] : []),
      ],
      empty: 'No payments have been recorded.',
      footnote: rows.some((p) => p.voided) ? 'Voided payments are listed in grey and left out of the totals.' : null,
    });
    sections.push({
      title: 'Money',
      intro: 'Budget, contract sum, payments recorded on the platform (payments are made outside it) and retention. Amounts in naira (NGN).',
      portalUrl: portal('payments'),
      blocks: mo,
    });
  }

  // ---------------------------------------------------------------- 4. Monitoring
  if (include.has('MONITORING') && monitoring) {
    const mn: ReportBlock[] = [];
    const sev = charts.findingsBySeverity;
    const stats: ReportStat[] = [];
    if (monitoring.visitCounts) {
      const c = monitoring.visitCounts;
      stats.push({ label: 'Reports accepted', value: String(c.APPROVED ?? 0), tone: 'good' });
      stats.push({ label: 'Awaiting review', value: String(c.SUBMITTED ?? 0), detail: c.RETURNED ? `${c.RETURNED} returned for correction` : null });
      stats.push({ label: 'Missed visits', value: String(c.MISSED ?? 0), tone: (c.MISSED ?? 0) > 0 ? 'bad' : undefined });
    }
    if (sev) {
      const open = sev.reduce((s, r) => s + r.open, 0);
      const by = (k: string) => sev.find((r) => r.severity === k)?.open ?? 0;
      stats.push({ label: 'Open findings', value: String(open), detail: `${by('CRITICAL')} critical · ${by('MAJOR')} major`, tone: by('CRITICAL') > 0 ? 'bad' : open > 0 ? 'warn' : undefined });
    }
    if (overview.openDefectCount !== null) stats.push({ label: 'Open defects', value: String(overview.openDefectCount), tone: overview.openDefectCount > 0 ? 'warn' : undefined });
    if (stats.length) mn.push({ kind: 'stats', items: stats });

    if (monitoring.visits) {
      const v = monitoring.visits;
      mn.push({ kind: 'subheading', text: 'Monitoring reports', link: { label: 'Monitoring', url: portal('visits') } });
      mn.push({
        kind: 'table',
        columns: [
          { header: 'Visit date', weight: 13 },
          { header: 'Monitoring visit', weight: 27 },
          { header: 'Officer', weight: 20 },
          { header: 'Overall finding', weight: 15 },
          { header: 'Report', weight: 15 },
          { header: 'Findings', weight: 10, align: 'right' },
        ],
        rows: v.rows.map((r) => [
          { text: date(r.plannedDate), link: portal(`visits?visitId=${r.id}`) },
          { text: visitKindNoun(r.visitKind), sub: [r.isLate ? 'Submitted late' : null, r.geofence === 'OUTSIDE' ? 'Outside the site boundary' : null].filter(Boolean).join(' · ') || null },
          r.officer ?? '',
          r.overall ? { text: VISIT_OVERALL_FINDING_LABELS[r.overall], tone: r.overall === 'MAJOR_ISSUES' ? 'bad' : r.overall === 'MINOR_ISSUES' ? 'warn' : 'good' } : '',
          r.submissionStatus ? VISIT_SUBMISSION_STATUS_LABELS[r.submissionStatus] : VISIT_STATUS_LABELS[r.status],
          String(r.findings),
        ]),
        empty: 'No monitoring report has been submitted yet.',
        footnote: moreNote(v.rows.length, v.total, 'monitoring reports (latest first)', 'Monitoring'),
      });
      const summaries = v.rows.filter((r) => r.summary && r.submissionStatus === 'APPROVED').slice(0, MAX_SUMMARIES);
      if (summaries.length > 0) {
        mn.push({ kind: 'subheading', text: 'Report summaries' });
        mn.push({
          kind: 'table',
          columns: [
            { header: 'Report', weight: 28 },
            { header: 'Summary', weight: 72 },
          ],
          rows: summaries.map((r) => [
            { text: `${date(r.plannedDate)}`, sub: `${visitKindNoun(r.visitKind)}${r.officer ? ` · ${r.officer}` : ''}`, link: portal(`visits?visitId=${r.id}`) },
            clip(r.summary!, 700),
          ]),
          empty: '',
          footnote: `The latest ${plural(summaries.length, 'accepted report')}, as the officers wrote them.`,
        });
      }

      mn.push({ kind: 'subheading', text: 'Coming up' });
      mn.push({
        kind: 'table',
        columns: [
          { header: 'Planned date', weight: 16 },
          { header: 'Monitoring visit', weight: 34 },
          { header: 'Officers', weight: 30 },
          { header: 'Status', weight: 20 },
        ],
        rows: v.upcoming.map((u) => [{ text: date(u.plannedDate), link: portal(`visits?visitId=${u.id}`) }, visitKindNoun(u.visitKind), u.officers.join(', '), VISIT_STATUS_LABELS[u.status]]),
        empty: 'No monitoring visit is planned from today.',
      });
    } else {
      mn.push({ kind: 'note', text: 'Monitoring visits and the site log are not included: you do not have access to monitoring visits.' });
    }

    if (monitoring.findings) {
      const f = monitoring.findings;
      mn.push({ kind: 'subheading', text: 'Findings', link: { label: 'Findings', url: portal('visits?tab=findings') } });
      mn.push({
        kind: 'table',
        columns: [
          { header: 'Raised', weight: 12 },
          { header: 'Severity', weight: 10 },
          { header: 'Finding', weight: 46 },
          { header: 'Status', weight: 18 },
          { header: 'Days open', weight: 14, align: 'right' },
        ],
        rows: f.rows.map((r) => [
          date(r.raised),
          { text: SEVERITY[r.severity]?.label ?? r.severity, tone: SEVERITY[r.severity]?.tone, bold: r.status === 'OPEN' },
          { text: r.text, sub: r.where },
          { text: FINDING_STATUS[r.status] ?? r.status, sub: r.closedLine, tone: r.status === 'OPEN' ? (r.escalated ? 'bad' : 'warn') : 'good' },
          r.status === 'OPEN' ? String(r.daysOpen) : '',
        ]),
        empty: 'No findings have been raised.',
        footnote: moreNote(f.rows.length, f.total, 'findings (open first)', 'Monitoring, Findings'),
      });
    }

    if (monitoring.siteLog) {
      const s = monitoring.siteLog;
      mn.push({ kind: 'subheading', text: 'Site log', link: { label: 'Site log', url: portal('visits?tab=site-log') } });
      mn.push({
        kind: 'table',
        columns: [
          { header: 'Recorded', weight: 15 },
          { header: 'By', weight: 18 },
          { header: 'Kind', weight: 11 },
          { header: 'Entry', weight: 56 },
        ],
        rows: s.rows.map((r) => [date(r.date), r.author, SITE_LOG_KIND[r.kind] ?? r.kind, { text: r.text || (r.kind === 'PHOTO' ? 'Photo without a caption' : 'No text'), tone: r.text ? undefined : 'muted' }]),
        empty: 'Nothing has been recorded in the site log.',
        footnote: moreNote(s.rows.length, s.total, 'site log entries (latest first)', 'Monitoring, Site log'),
      });
    }

    if (monitoring.defects) {
      const d = monitoring.defects;
      mn.push({ kind: 'subheading', text: 'Defects', link: { label: 'Completion & handover', url: portal('completion?tab=defects') } });
      mn.push({
        kind: 'table',
        columns: [
          { header: 'No.', weight: 6, align: 'center' },
          { header: 'Defect', weight: 44 },
          { header: 'Severity', weight: 12 },
          { header: 'Status', weight: 20 },
          { header: 'Due', weight: 18 },
        ],
        rows: d.rows.map((r) => [
          String(r.ticketNumber),
          { text: r.title, sub: r.location },
          r.severity.charAt(0) + r.severity.slice(1).toLowerCase(),
          { text: DEFECT_STATUS_LABELS[r.status as keyof typeof DEFECT_STATUS_LABELS] ?? r.status, tone: r.status === 'VERIFIED_CLOSED' || r.status === 'REJECTED_NOT_A_DEFECT' ? 'good' : 'warn' },
          date(r.dueDate),
        ]),
        empty: 'No defects have been raised.',
        footnote: moreNote(d.rows.length, d.total, 'defects', 'Completion & handover, Defects'),
      });
    }
    mn.push(...documentBlocks('MONITORING', 'Monitoring and evaluation documents'));
    sections.push({
      title: 'Monitoring',
      intro: 'Monitoring visits and their reports, findings raised from them, the site log and defects.',
      portalUrl: portal('visits'),
      blocks: mn,
    });
  }

  const tenantShort = workspaceShortName(project.tenant.name);
  const buffer = await generateProjectReportPdf({
    branding,
    logo,
    reportTitle: 'Project report',
    eyebrow: code,
    subject: project.name,
    headline: [
      [stageLabel, location].filter(Boolean).join(' · '),
      [project.projectType?.name, contractor ? `${resolveTerm(terms, 'contractor')}: ${contractor.organization.name}` : null].filter(Boolean).join(' · '),
    ].filter(Boolean),
    generatedLine: `Generated ${date(today)}${requester ? ` by ${requester.fullName}` : ''}`,
    sections,
  });
  return { buffer, fileName: `${fileSafe(`${tenantShort ? `${tenantShort} ` : ''}project report ${code} ${today}`)}.pdf` };
}

// --- section helpers ------------------------------------------------------------------------

function documentLink(d: ProjectDocumentDto, url: string, zone: string): ReportDocumentLink {
  const signed = d.documentType.requiresSignOff ? (d.awaitingSignOff ? 'awaiting sign-off' : `signed off (${d.signOffCount})`) : null;
  return {
    group: d.documentType.name,
    title: d.title,
    url,
    detail: [`v${d.currentVersion}`, date(zonedCalendarDate(new Date(d.current.uploadedAt), zone)), signed].filter(Boolean).join(' · '),
  };
}

function stageDetail(s: ProjectStageEntry, zone: string, subLabel: string | null): string | null {
  const when = s.enteredAt ? date(zonedCalendarDate(new Date(s.enteredAt), zone)) : null;
  if (s.state === 'CURRENT') return [subLabel, when ? `Since ${when}` : null].filter(Boolean).join(' · ') || null;
  if (s.state === 'DONE') return when ? `From ${when}` : s.note;
  if (s.state === 'NOT_TRACKED') return s.note ?? 'Not tracked';
  return s.note ?? 'Not started';
}

function phaseStatus(p: OverviewWorkPhase): Cell {
  if (p.status === 'VERIFIED' && p.verificationOutcome) {
    const o = p.verificationOutcome;
    return { text: `Verified: ${SPRINT_VERIFICATION_OUTCOME_LABELS[o].toLowerCase()}`, tone: o === 'MET' ? 'good' : o === 'PARTLY_MET' ? 'warn' : 'bad' };
  }
  return { text: PHASE_STATUS[p.status] ?? p.status, tone: p.status === 'LATE' ? 'warn' : p.status === 'VERIFIED' ? 'good' : p.status === 'ACTIVE' ? 'info' : undefined };
}

function milestoneRow(m: ContractMilestoneDto, zone: string, docUrl: (id: string) => string, canSeeDocuments: boolean): Cell[] {
  const status = MILESTONE_STATUS[m.status] ?? { label: m.status };
  const evidence = m.evidence.filter((e) => e.documentId);
  const missing = m.evidence.filter((e) => !e.documentId).length;
  let evidenceCell: Cell = m.evidence.length === 0 ? '' : { text: 'None on file', tone: 'muted' };
  if (evidence.length > 0) {
    const first = evidence[0];
    evidenceCell = {
      text: first.documentTitle ?? first.documentTypeName,
      link: canSeeDocuments ? docUrl(first.documentId!) : null,
      sub: [evidence.length > 1 ? `+${evidence.length - 1} more` : null, missing ? `${missing} missing` : null, first.signOffRequired && !first.signed ? 'awaiting sign-off' : null].filter(Boolean).join(' · ') || null,
    };
  }
  return [
    { text: m.label, sub: [m.contractorName, m.anchorLabel].filter(Boolean).join(' · ') || null },
    date(m.dueDate),
    { text: status.label, tone: status.tone },
    m.completedAt ? { text: date(zonedCalendarDate(new Date(m.completedAt), zone)), sub: m.completedByName } : m.status === 'WAIVED' ? { text: 'Waived', sub: m.waivedReason } : '',
    evidenceCell,
  ];
}

// --- monitoring facts -----------------------------------------------------------------------

interface MonitoringFacts {
  visitCounts: Partial<Record<string, number>> | null;
  visits: {
    total: number;
    rows: Array<{
      id: string;
      plannedDate: string;
      visitKind: Parameters<typeof visitKindNoun>[0];
      status: keyof typeof VISIT_STATUS_LABELS;
      officer: string | null;
      overall: keyof typeof VISIT_OVERALL_FINDING_LABELS | null;
      submissionStatus: keyof typeof VISIT_SUBMISSION_STATUS_LABELS | null;
      summary: string | null;
      isLate: boolean;
      geofence: string | null;
      findings: number;
    }>;
    upcoming: Array<{ id: string; plannedDate: string; visitKind: Parameters<typeof visitKindNoun>[0]; status: keyof typeof VISIT_STATUS_LABELS; officers: string[] }>;
  } | null;
  findings: {
    total: number;
    rows: Array<{ raised: string; severity: string; status: string; text: string; where: string | null; closedLine: string | null; daysOpen: number; escalated: boolean }>;
  } | null;
  siteLog: { total: number; rows: Array<{ date: string; author: string; kind: string; text: string }> } | null;
  defects: { total: number; rows: Array<{ ticketNumber: number; title: string; location: string | null; severity: string; status: string; dueDate: string | null }> } | null;
}

async function loadMonitoring(projectId: string, today: string, can: { visits: boolean; findings: boolean; defects: boolean }): Promise<MonitoringFacts> {
  const project = await prisma.project.findUniqueOrThrow({ where: { id: projectId }, select: { timezone: true } });
  const zone = project.timezone;
  const submitted = ['SUBMITTED', 'APPROVED', 'RETURNED'] as const;

  const [visitCounts, visitRows, visitTotal, upcoming, findingCounts, findings, findingTotal, units, siteLog, siteLogTotal, defects, defectTotal] = await Promise.all([
    can.visits ? prisma.visit.groupBy({ by: ['status'], where: { projectId }, _count: { _all: true } }) : null,
    can.visits
      ? prisma.visit.findMany({
          where: { projectId, status: { in: [...submitted] } },
          orderBy: [{ plannedDate: 'desc' }, { createdAt: 'desc' }],
          take: MAX_VISITS,
          select: {
            id: true,
            plannedDate: true,
            visitKind: true,
            status: true,
            submissions: {
              orderBy: { revisionNumber: 'desc' },
              take: 1,
              select: { status: true, reporterName: true, overallFinding: true, summaryText: true, isLate: true, geofenceStatus: true },
            },
          },
        })
      : null,
    can.visits ? prisma.visit.count({ where: { projectId, status: { in: [...submitted] } } }) : 0,
    can.visits
      ? prisma.visit.findMany({
          where: { projectId, status: { in: ['PROPOSED', 'PLANNED', 'IN_PROGRESS'] }, plannedDate: { gte: today } },
          orderBy: [{ plannedDate: 'asc' }, { createdAt: 'asc' }],
          take: 8,
          select: { id: true, plannedDate: true, visitKind: true, status: true, assignees: { select: { user: { select: { fullName: true } } }, orderBy: [{ isLead: 'desc' }, { createdAt: 'asc' }] } },
        })
      : null,
    can.visits ? prisma.finding.groupBy({ by: ['visitId'], where: { projectId }, _count: { _all: true } }) : null,
    can.findings ? prisma.finding.findMany({ where: { projectId } }) : null,
    can.findings ? prisma.finding.count({ where: { projectId } }) : 0,
    can.findings
      ? prisma.facilityUnit.findMany({ where: { projectId }, select: { id: true, code: true, label: true, facility: { select: { name: true } }, site: { select: { schoolName: true } } } })
      : null,
    can.visits
      ? prisma.siteLogEntry.findMany({
          where: { projectId, hiddenAt: null },
          orderBy: { capturedAtDevice: 'desc' },
          take: MAX_SITE_LOG,
          select: { kind: true, text: true, authorName: true, capturedAtDevice: true, capture: { select: { caption: true, transcript: true, transcriptionStatus: true } } },
        })
      : null,
    can.visits ? prisma.siteLogEntry.count({ where: { projectId, hiddenAt: null } }) : 0,
    can.defects ? prisma.retentionDefectTicket.findMany({ where: { projectId }, orderBy: { ticketNumber: 'asc' }, take: MAX_DEFECTS }) : null,
    can.defects ? prisma.retentionDefectTicket.count({ where: { projectId } }) : 0,
  ]);

  const findingsByVisit = new Map((findingCounts ?? []).map((g) => [g.visitId, g._count._all]));
  const facilityIds = [...new Set((findings ?? []).map((f) => f.facilityId).filter((v): v is string => Boolean(v)))];
  const facilities = facilityIds.length ? await prisma.facility.findMany({ where: { id: { in: facilityIds } }, select: { id: true, name: true } }) : [];
  const facilityName = new Map(facilities.map((f) => [f.id, f.name]));
  const unitById = new Map((units ?? []).map((u) => [u.id, u]));

  return {
    visitCounts: visitCounts ? Object.fromEntries(visitCounts.map((g) => [g.status, g._count._all])) : null,
    visits: visitRows
      ? {
          total: visitTotal,
          rows: visitRows.map((v) => {
            const s = v.submissions[0];
            return {
              id: v.id,
              plannedDate: v.plannedDate,
              visitKind: v.visitKind,
              status: v.status,
              officer: s?.reporterName ?? null,
              overall: s?.overallFinding ?? null,
              submissionStatus: s?.status ?? null,
              summary: s?.summaryText?.trim() || null,
              isLate: s?.isLate ?? false,
              geofence: s?.geofenceStatus ?? null,
              findings: findingsByVisit.get(v.id) ?? 0,
            };
          }),
          upcoming: (upcoming ?? []).map((u) => ({ id: u.id, plannedDate: u.plannedDate, visitKind: u.visitKind, status: u.status, officers: u.assignees.map((a) => a.user.fullName) })),
        }
      : null,
    findings: findings
      ? {
          total: findingTotal,
          rows: [...findings]
            .sort(
              (a, b) =>
                Number(a.status !== 'OPEN') - Number(b.status !== 'OPEN') ||
                (SEVERITY[a.severity]?.rank ?? 9) - (SEVERITY[b.severity]?.rank ?? 9) ||
                b.createdAt.getTime() - a.createdAt.getTime()
            )
            .slice(0, MAX_FINDINGS)
            .map((f) => {
              const unit = f.facilityUnitId ? unitById.get(f.facilityUnitId) : null;
              const where = unit
                ? [unit.site?.schoolName, unit.label || unit.code, unit.facility.name].filter(Boolean).join(' · ')
                : f.facilityId
                  ? facilityName.get(f.facilityId) ?? null
                  : null;
              const raised = zonedCalendarDate(f.createdAt, zone);
              const closed = f.resolvedAt ? date(zonedCalendarDate(f.resolvedAt, zone)) : null;
              return {
                raised,
                severity: f.severity,
                status: f.status,
                text: clip(f.title ? `${f.title}: ${f.description}` : f.description, 400),
                where,
                closedLine:
                  f.status === 'OPEN'
                    ? f.escalatedAt
                      ? `Escalated ${date(zonedCalendarDate(f.escalatedAt, zone))}`
                      : f.recheckCount
                        ? `Re-checked ${f.recheckCount}x`
                        : null
                    : [closed, f.resolvedByName].filter(Boolean).join(', ') || null,
                daysOpen: Math.max(0, Math.round((Date.parse(today) - Date.parse(raised)) / 86_400_000)),
                escalated: Boolean(f.escalatedAt),
              };
            }),
        }
      : null,
    siteLog: siteLog
      ? {
          total: siteLogTotal,
          rows: siteLog.map((e) => ({
            date: zonedCalendarDate(e.capturedAtDevice, zone),
            author: e.authorName,
            kind: e.kind,
            text: clip(
              e.text?.trim() || (e.capture?.transcriptionStatus === 'DONE' ? e.capture.transcript?.trim() ?? '' : '') || e.capture?.caption?.trim() || '',
              500
            ),
          })),
        }
      : null,
    defects: defects
      ? {
          total: defectTotal,
          rows: defects.map((d) => ({ ticketNumber: d.ticketNumber, title: d.title, location: d.location, severity: d.severity, status: d.status, dueDate: d.dueDate })),
        }
      : null,
  };
}
