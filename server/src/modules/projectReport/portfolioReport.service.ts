import {
  PROJECT_ALERT_META,
  SCHEDULE_STATUS_META,
  SITE_STATUS_LABELS,
  VISIT_OVERALL_FINDING_LABELS,
  formatCalendarDate,
  formatProjectCodeWithYear,
  fundingSourceLabel,
  lgaByCode,
  stateByCode,
  visitKindNoun,
  zoneName,
  zonedCalendarDate,
  type PortfolioOverviewProject,
  type ProjectStage,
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
  type ReportSection,
  type ReportStat,
} from '../../integrations/project-report-pdf.service';
import { brandingFor } from '../completion/completion.service';
import { parseTenantBranding } from '../rbac/rbac.service';
import { workspaceShortName } from '../scope/scopeImport.service';
import { getPortfolioOverview } from '../projects/projects.service';
import { loadProjectStages } from '../projects/projectStage.service';
import { overdueMilestoneCounts } from '../contracts/milestones.service';
import { OVERVIEW_FINDING_PERMISSIONS, OVERVIEW_MILESTONE_PERMISSIONS, OVERVIEW_SCOPE_PERMISSIONS, OVERVIEW_VISIT_PERMISSIONS } from '../projects/overview.service';
import { loadLogo, type PdfFile } from './projectReport.service';

/**
 * Portfolio report (2026-11-29): POST /api/v1/reports/portfolio.pdf. One PDF over the projects a
 * reader chose on the Portfolio. The rows are the portfolio overview's (`getPortfolioOverview`, the
 * directory's visibility; live and archived), so every chosen project must be one the reader can see
 * (else 404 REPORT_PROJECTS_NOT_FOUND). Section 1 sums up the selection (figures, breakdowns by
 * stage, State, delivery model and contractor, projects needing attention, every project in a
 * table); section 2, when asked for, gives one page per project. Its facts are loaded in batches
 * over the chosen projects, never per project. Money needs a payments permission; facility
 * progress and sites `scope:view`; monitoring visits `visits:view`; findings their readers'
 * permissions; overdue contract milestones the milestone readers'. Nothing is stored or audited.
 */

const PAYMENTS = ['payments:view', 'payments:record'];
const MAX_FACILITY_ROWS = 8;
const MAX_SITE_ROWS = 8;

// --- formatting (as the project report) -----------------------------------------------------

const num = (n: number, dp = 2) => n.toLocaleString('en-GB', { minimumFractionDigits: dp, maximumFractionDigits: dp });
const ngn = (n: number | null | undefined) => (n === null || n === undefined ? '' : `NGN ${num(n)}`);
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
const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);
const fileSafe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();

// --- row facts ------------------------------------------------------------------------------

/** Owner decision 3 (2026-11-26): the contract sum where a project has one, else its budget. */
const commitmentOf = (p: PortfolioOverviewProject) => (p.contractSumNgn !== null && p.contractSumNgn > 0 ? p.contractSumNgn : p.totalBudgetNgn);
const stateOf = (p: PortfolioOverviewProject) => stateByCode(p.stateCode)?.name ?? (p.stateLocation || null);
const lgaOf = (p: PortfolioOverviewProject) => lgaByCode(p.lgaCode)?.name ?? p.lgaLocation ?? null;
const isBehind = (p: PortfolioOverviewProject) => p.scheduleVariance?.status === 'BEHIND';
const isCompleted = (p: PortfolioOverviewProject) => p.status === 'ACTIVE' && (p.constructionPhase === 'RETENTION_PERIOD' || p.constructionPhase === 'COMPLETED_CLOSED');
const isOngoing = (p: PortfolioOverviewProject) => p.status === 'ACTIVE' && (p.constructionPhase === 'ACTIVE_CONSTRUCTION' || p.constructionPhase === 'HANDOVER_IN_PROGRESS');
const scheduleLabel = (p: PortfolioOverviewProject) => {
  const s = p.scheduleVariance?.status;
  return s ? SCHEDULE_STATUS_META[s as ScheduleStatusValue]?.label ?? s : '';
};
const stageText = (p: PortfolioOverviewProject) => (p.stage ? `${p.stage.currentLabel}${p.stage.subLabel ? ` (${p.stage.subLabel})` : ''}` : p.status === 'ARCHIVED' ? 'Archived' : '');

interface Group {
  key: string;
  label: string;
  sub?: string | null;
  projects: PortfolioOverviewProject[];
}

/** Commitment-weighted % complete (a plain mean when nothing has a commitment). */
function weightedProgress(projects: PortfolioOverviewProject[]): number {
  const total = projects.reduce((s, p) => s + commitmentOf(p), 0);
  if (projects.length === 0) return 0;
  if (total <= 0) return projects.reduce((s, p) => s + p.certifiedProgressPct, 0) / projects.length;
  return projects.reduce((s, p) => s + commitmentOf(p) * p.certifiedProgressPct, 0) / total;
}

function groupBy(projects: PortfolioOverviewProject[], keyOf: (p: PortfolioOverviewProject) => { key: string; label: string; sub?: string | null }): Group[] {
  const map = new Map<string, Group>();
  for (const p of projects) {
    const k = keyOf(p);
    const g = map.get(k.key) ?? { key: k.key, label: k.label, sub: k.sub ?? null, projects: [] };
    g.projects.push(p);
    map.set(k.key, g);
  }
  return [...map.values()];
}

// --- the report -----------------------------------------------------------------------------

export async function buildPortfolioReport(
  webUser: WebJwtPayload,
  body: { projectIds: string[]; projectPages: boolean; selectionLabel?: string },
  now: Date = new Date()
): Promise<PdfFile> {
  // Rows the reader can see: live first, archived only when needed.
  const byId = new Map<string, PortfolioOverviewProject>();
  for (const p of (await getPortfolioOverview(webUser, {})).projects) byId.set(p.id, p);
  if (body.projectIds.some((id) => !byId.has(id))) {
    for (const p of (await getPortfolioOverview(webUser, { status: 'archived' })).projects) byId.set(p.id, p);
  }
  const missing = body.projectIds.filter((id) => !byId.has(id)).length;
  if (missing > 0) {
    throw new AppError(
      `${plural(missing, 'chosen project')} could not be found, or you cannot see ${missing === 1 ? 'it' : 'them'}. Reload the portfolio and choose again.`,
      404,
      'REPORT_PROJECTS_NOT_FOUND'
    );
  }
  const projects = body.projectIds.map((id) => byId.get(id)!);
  const ids = projects.map((p) => p.id);

  const can = {
    money: hasWebPermission(webUser, ...PAYMENTS),
    scope: hasWebPermission(webUser, ...OVERVIEW_SCOPE_PERMISSIONS),
    visits: hasWebPermission(webUser, ...OVERVIEW_VISIT_PERMISSIONS),
    findings: hasWebPermission(webUser, ...OVERVIEW_FINDING_PERMISSIONS),
    milestones: hasWebPermission(webUser, ...OVERVIEW_MILESTONE_PERMISSIONS),
  };

  const tenant = await prisma.tenant.findUniqueOrThrow({
    where: { id: (await prisma.project.findUniqueOrThrow({ where: { id: ids[0] }, select: { tenantId: true } })).tenantId },
    select: { name: true, timezone: true, brandingConfig: true },
  });
  const zone = tenant.timezone || 'Africa/Lagos';
  const today = zonedCalendarDate(now, zone);
  const portal = (projectId: string, path = 'dashboard') => `${env.WEB_APP_BASE_URL}/app/projects/${projectId}/${path}`;

  const [baseBranding, logo, requester] = await Promise.all([
    brandingFor(prisma, ids[0]),
    loadLogo(parseTenantBranding(tenant.brandingConfig).logoUrl),
    prisma.user.findUnique({ where: { id: webUser.userId }, select: { fullName: true } }),
  ]);
  const branding = { ...baseBranding, timeZone: zone };

  // ---------------------------------------------------------------- 1. Summary
  const sm: ReportBlock[] = [];
  const totalCommitment = projects.reduce((s, p) => s + commitmentOf(p), 0);
  const totalPaid = projects.reduce((s, p) => s + p.disbursedToDateNgn, 0);
  const behind = projects.filter(isBehind);
  const withAlerts = projects.filter((p) => p.activeAlerts.length > 0);
  const states = new Set(projects.map(stateOf).filter(Boolean));
  const openFindings = projects.reduce((s, p) => s + p.openFindingsCount, 0);

  const stats: ReportStat[] = [
    {
      label: 'Projects',
      value: String(projects.length),
      detail: `${projects.filter(isOngoing).length} ongoing · ${projects.filter(isCompleted).length} completed${projects.some((p) => p.status === 'ARCHIVED') ? ` · ${projects.filter((p) => p.status === 'ARCHIVED').length} archived` : ''}`,
    },
    { label: 'Total commitment', value: ngnShort(totalCommitment), detail: 'Contract sums, else budgets' },
    { label: '% complete', value: pct(weightedProgress(projects)), detail: 'Weighted by commitment' },
  ];
  if (can.money) stats.push({ label: 'Paid to date', value: ngnShort(totalPaid), detail: totalCommitment > 0 ? `${pct((totalPaid / totalCommitment) * 100, 0)} of the commitment, net of retention` : 'Net of retention' });
  stats.push({ label: 'Behind schedule', value: String(behind.length), tone: behind.length > 0 ? 'bad' : undefined, detail: `of ${plural(projects.length, 'project')}` });
  stats.push({ label: 'With early-warning alerts', value: String(withAlerts.length), tone: withAlerts.length > 0 ? 'warn' : undefined });
  if (can.findings) stats.push({ label: 'Open findings', value: String(openFindings), tone: openFindings > 0 ? 'warn' : undefined });
  stats.push({ label: 'States', value: String(states.size), detail: [...new Set(projects.map((p) => zoneName(p.zone)).filter(Boolean))].length ? `${plural(new Set(projects.map((p) => p.zone).filter(Boolean)).size, 'zone')}` : null });
  sm.push({ kind: 'stats', items: stats });

  if (behind.length > 0 || withAlerts.length > 0) {
    const attention = projects.filter((p) => isBehind(p) || p.activeAlerts.length > 0);
    sm.push({ kind: 'subheading', text: `Needs attention (${attention.length})` });
    sm.push({
      kind: 'table',
      columns: [
        { header: 'Project', weight: 36 },
        { header: 'State', weight: 13 },
        { header: 'Stage', weight: 15 },
        { header: '% complete', weight: 14 },
        { header: 'Why', weight: 22 },
      ],
      rows: attention.map((p) => [
        { text: formatProjectCodeWithYear(p.codePrefix), sub: p.name, link: portal(p.id) },
        stateOf(p) ?? '',
        stageText(p),
        { text: pct(p.certifiedProgressPct, 0), bar: p.certifiedProgressPct, tone: isBehind(p) ? 'bad' : undefined },
        { text: [isBehind(p) ? 'Behind schedule' : null, ...p.activeAlerts.filter((k) => k !== 'DELAYED' || !isBehind(p)).map((k) => PROJECT_ALERT_META[k].label)].filter(Boolean).join(', '), tone: 'bad' },
      ]),
      empty: '',
    });
  }

  const breakdown = (title: string, header: string, groups: Group[], extra?: { header: string; cell: (g: Group) => Cell }) => {
    const sorted = [...groups].sort((a, b) => b.projects.reduce((s, p) => s + commitmentOf(p), 0) - a.projects.reduce((s, p) => s + commitmentOf(p), 0));
    sm.push({ kind: 'subheading', text: title });
    sm.push({
      kind: 'table',
      columns: [
        { header, weight: 28 },
        { header: 'Projects', weight: 9, align: 'right' },
        { header: 'Commitment', weight: 19, align: 'right' },
        ...(can.money ? [{ header: 'Paid to date', weight: 18, align: 'right' as const }] : []),
        { header: '% complete', weight: 16 },
        { header: extra?.header ?? 'Behind', weight: 10, align: 'right' },
      ],
      rows: sorted.map((g) => {
        const progress = weightedProgress(g.projects);
        const behindCount = g.projects.filter(isBehind).length;
        return [
          { text: g.label, sub: g.sub },
          String(g.projects.length),
          ngn(g.projects.reduce((s, p) => s + commitmentOf(p), 0)),
          ...(can.money ? [ngn(g.projects.reduce((s, p) => s + p.disbursedToDateNgn, 0))] : []),
          { text: pct(progress, 0), bar: progress },
          extra ? extra.cell(g) : { text: String(behindCount), tone: behindCount > 0 ? 'bad' : undefined },
        ] as Cell[];
      }),
      empty: '',
    });
  };

  breakdown(
    'By stage of the project cycle',
    'Stage',
    groupBy(projects, (p) => ({ key: p.stage?.current ?? p.status, label: p.stage?.currentLabel ?? (p.status === 'ARCHIVED' ? 'Archived' : 'Not recorded') }))
  );
  breakdown(
    'By State',
    'State',
    groupBy(projects, (p) => ({ key: p.stateCode ?? stateOf(p) ?? '-', label: stateOf(p) ?? 'Not recorded', sub: zoneName(p.zone) }))
  );
  if (new Set(projects.map((p) => p.projectType?.id ?? '-')).size > 1 || projects.some((p) => p.projectType)) {
    breakdown('By delivery model', 'Delivery model', groupBy(projects, (p) => ({ key: p.projectType?.id ?? '-', label: p.projectType?.name ?? 'No delivery model' })));
  }
  breakdown(
    'By contractor',
    'Contractor',
    groupBy(projects, (p) => ({ key: p.contractorOrganizationId ?? '-', label: p.contractorName ?? 'No contractor recorded' }))
  );

  sm.push({ kind: 'subheading', text: `Projects (${projects.length})` });
  sm.push({
    kind: 'table',
    columns: [
      { header: 'Project', weight: 27 },
      { header: 'Location', weight: 13 },
      { header: 'Contractor', weight: 14 },
      { header: 'Stage', weight: 12 },
      { header: '% complete', weight: 12 },
      { header: 'Commitment', weight: 13, align: 'right' },
      ...(can.money ? [{ header: 'Paid', weight: 12, align: 'right' as const }] : []),
      ...(can.findings ? [{ header: 'Open findings', weight: 7, align: 'right' as const }] : []),
    ],
    rows: projects.map((p) => [
      { text: formatProjectCodeWithYear(p.codePrefix), sub: p.name, link: portal(p.id) },
      { text: stateOf(p) ?? '', sub: lgaOf(p) },
      p.contractorName ?? '',
      { text: stageText(p), sub: scheduleLabel(p) || null },
      { text: pct(p.certifiedProgressPct, 0), bar: p.certifiedProgressPct, tone: isBehind(p) ? 'bad' : undefined, sub: p.progressIsImported ? 'Imported' : null },
      { text: ngn(commitmentOf(p)), sub: p.contractSumNgn !== null && p.contractSumNgn > 0 ? null : 'Budget' },
      ...(can.money ? [ngn(p.disbursedToDateNgn)] : []),
      ...(can.findings ? [{ text: String(p.openFindingsCount), tone: p.openFindingsCount > 0 ? ('warn' as const) : undefined }] : []),
    ]),
    empty: 'No projects.',
    footnote: `Each project code links to the project in the portal (sign-in needed).${can.money ? ' Paid is net of retention.' : ''}`,
  });

  const sections: ReportSection[] = [
    {
      title: 'Portfolio summary',
      intro: `${plural(projects.length, 'project')} as they stand on ${date(today)}${body.selectionLabel ? `, chosen by: ${body.selectionLabel}` : ''}. Commitment is the contract sum, else the budget.`,
      // No portal link: /app/portfolio and /app/dashboard redirect by permission (the R6b link rule).
      portalUrl: null,
      blocks: sm,
    },
  ];

  // ---------------------------------------------------------------- 2. One page per project
  if (body.projectPages) {
    const facts = await loadProjectPageFacts(ids, today, can);
    const pages: ReportBlock[] = [];
    projects.forEach((p, i) => {
      if (i > 0) pages.push({ kind: 'pageBreak' });
      pages.push(...projectPage(p, facts, can, portal, zone));
    });
    sections.push({ title: 'Project summaries', intro: 'One page per project, in the order chosen.', portalUrl: null, blocks: pages });
  }

  const short = workspaceShortName(tenant.name);
  const buffer = await generateProjectReportPdf({
    branding,
    logo,
    reportTitle: 'Portfolio report',
    eyebrow: `${short ? `${short} ` : ''}portfolio`.toUpperCase(),
    subject: body.selectionLabel ? `${plural(projects.length, 'project')}: ${body.selectionLabel}` : plural(projects.length, 'project'),
    headline: [
      `${plural(states.size, 'State')} · ${plural(new Set(projects.map((p) => p.contractorOrganizationId).filter(Boolean)).size, 'contractor')} · total commitment ${ngn(totalCommitment)}`,
    ],
    generatedLine: `Generated ${date(today)}${requester ? ` by ${requester.fullName}` : ''}`,
    sections,
  });
  return { buffer, fileName: `${fileSafe(`${short ? `${short} ` : ''}portfolio report ${today}`)}.pdf` };
}

// --- project pages --------------------------------------------------------------------------

interface ProjectPageFacts {
  details: Map<string, { description: string | null; contractReference: string | null; plannedStartDate: string | null; plannedEndDate: string | null; retentionEndDate: string | null }>;
  stages: Map<string, ProjectStage>;
  facilities: Map<string, Array<{ name: string; units: number; amount: number; progress: number; behind: number }>> | null;
  latestReport: Map<string, { plannedDate: string; visitKind: Parameters<typeof visitKindNoun>[0]; reporterName: string; overall: keyof typeof VISIT_OVERALL_FINDING_LABELS; summary: string }> | null;
  acceptedReports: Map<string, number> | null;
  nextVisit: Map<string, { plannedDate: string; visitKind: Parameters<typeof visitKindNoun>[0] }> | null;
  findings: Map<string, Record<string, number>> | null;
  overdueMilestones: Map<string, number> | null;
}

async function loadProjectPageFacts(
  ids: string[],
  today: string,
  can: { scope: boolean; visits: boolean; findings: boolean; milestones: boolean }
): Promise<ProjectPageFacts> {
  const [details, stages, units, lines, sprints, latest, accepted, upcoming, findingGroups] = await Promise.all([
    prisma.project.findMany({
      where: { id: { in: ids } },
      select: { id: true, timezone: true, description: true, contractReference: true, plannedStartDate: true, plannedEndDate: true, retentionEndDate: true },
    }),
    loadProjectStages(ids),
    can.scope
      ? prisma.facilityUnit.findMany({ where: { projectId: { in: ids } }, select: { id: true, projectId: true, endSprintId: true, facility: { select: { name: true } } } })
      : null,
    can.scope ? prisma.boqItem.findMany({ where: { projectId: { in: ids } }, select: { facilityUnitId: true, budgetedCostNgn: true, cumulativeCertifiedPct: true } }) : null,
    can.scope ? prisma.projectSprint.findMany({ where: { projectId: { in: ids } }, select: { id: true, endDate: true } }) : null,
    can.visits
      ? prisma.visitSubmission.findMany({
          where: { projectId: { in: ids }, status: 'APPROVED' },
          orderBy: [{ projectId: 'asc' }, { confirmedAt: 'desc' }],
          distinct: ['projectId'],
          select: { projectId: true, reporterName: true, overallFinding: true, summaryText: true, visit: { select: { plannedDate: true, visitKind: true } } },
        })
      : null,
    can.visits ? prisma.visit.groupBy({ by: ['projectId'], where: { projectId: { in: ids }, status: 'APPROVED' }, _count: { _all: true } }) : null,
    can.visits
      ? prisma.visit.findMany({
          where: { projectId: { in: ids }, status: { in: ['PROPOSED', 'PLANNED', 'IN_PROGRESS'] }, plannedDate: { gte: today } },
          orderBy: [{ projectId: 'asc' }, { plannedDate: 'asc' }],
          distinct: ['projectId'],
          select: { projectId: true, plannedDate: true, visitKind: true },
        })
      : null,
    can.findings ? prisma.finding.groupBy({ by: ['projectId', 'severity'], where: { projectId: { in: ids }, status: 'OPEN' }, _count: { _all: true } }) : null,
  ]);
  const overdueMilestones = can.milestones ? await overdueMilestoneCounts(details.map((d) => ({ id: d.id, timezone: d.timezone }))) : null;

  let facilities: ProjectPageFacts['facilities'] = null;
  if (units && lines && sprints) {
    const endDate = new Map(sprints.map((s) => [s.id, s.endDate]));
    const linesByUnit = new Map<string, typeof lines>();
    for (const l of lines) if (l.facilityUnitId) linesByUnit.set(l.facilityUnitId, [...(linesByUnit.get(l.facilityUnitId) ?? []), l]);
    const acc = new Map<string, Map<string, { units: number; amount: number; done: number; behind: number }>>();
    for (const u of units) {
      const own = linesByUnit.get(u.id) ?? [];
      const amount = own.reduce((s, l) => s + Number(l.budgetedCostNgn), 0);
      const done = own.reduce((s, l) => s + Number(l.budgetedCostNgn) * Number(l.cumulativeCertifiedPct), 0);
      const end = u.endSprintId ? endDate.get(u.endSprintId) ?? null : null;
      const behind = end !== null && end < today && own.some((l) => Number(l.cumulativeCertifiedPct) < 100);
      const perProject = acc.get(u.projectId) ?? new Map();
      const row = perProject.get(u.facility.name) ?? { units: 0, amount: 0, done: 0, behind: 0 };
      row.units += 1;
      row.amount += amount;
      row.done += done;
      if (behind) row.behind += 1;
      perProject.set(u.facility.name, row);
      acc.set(u.projectId, perProject);
    }
    facilities = new Map(
      [...acc.entries()].map(([projectId, rows]) => [
        projectId,
        [...rows.entries()]
          .map(([name, r]) => ({ name, units: r.units, amount: r.amount, progress: r.amount > 0 ? r.done / r.amount : 0, behind: r.behind }))
          .sort((a, b) => b.amount - a.amount),
      ])
    );
  }

  const findings = findingGroups ? new Map<string, Record<string, number>>() : null;
  for (const g of findingGroups ?? []) findings!.set(g.projectId, { ...(findings!.get(g.projectId) ?? {}), [g.severity]: g._count._all });

  return {
    details: new Map(details.map((d) => [d.id, d])),
    stages,
    facilities,
    latestReport: latest
      ? new Map(
          latest.map((s) => [
            s.projectId,
            { plannedDate: s.visit.plannedDate, visitKind: s.visit.visitKind, reporterName: s.reporterName, overall: s.overallFinding, summary: s.summaryText.trim() },
          ])
        )
      : null,
    acceptedReports: accepted ? new Map(accepted.map((g) => [g.projectId, g._count._all])) : null,
    nextVisit: upcoming ? new Map(upcoming.map((v) => [v.projectId, { plannedDate: v.plannedDate, visitKind: v.visitKind }])) : null,
    findings,
    overdueMilestones,
  };
}

function projectPage(
  p: PortfolioOverviewProject,
  facts: ProjectPageFacts,
  can: { money: boolean; scope: boolean; visits: boolean; findings: boolean; milestones: boolean },
  portal: (projectId: string, path?: string) => string,
  zone: string
): ReportBlock[] {
  const out: ReportBlock[] = [];
  const d = facts.details.get(p.id);
  const location = [lgaOf(p), stateOf(p)].filter(Boolean).join(', ');
  out.push({
    kind: 'title',
    eyebrow: formatProjectCodeWithYear(p.codePrefix),
    text: p.name,
    lines: [[stageText(p), location].filter(Boolean).join(' · '), [p.projectType?.name, p.contractorName ? `Contractor: ${p.contractorName}` : null].filter(Boolean).join(' · ')].filter(Boolean),
    link: { label: 'Open in the portal', url: portal(p.id) },
  });

  const stats: ReportStat[] = [
    { label: '% complete', value: pct(p.certifiedProgressPct), detail: scheduleLabel(p) || (p.progressIsImported ? 'Imported' : null), tone: isBehind(p) ? 'bad' : undefined },
    { label: 'Commitment', value: ngnShort(commitmentOf(p)), detail: p.contractSumNgn !== null && p.contractSumNgn > 0 ? 'Contract sum' : 'Budget (no contract sum)' },
  ];
  if (can.money) {
    const c = commitmentOf(p);
    stats.push({ label: 'Paid to date', value: ngnShort(p.disbursedToDateNgn), detail: c > 0 ? `${pct((p.disbursedToDateNgn / c) * 100, 0)} of the commitment` : null });
  }
  if (can.findings) {
    const f = facts.findings?.get(p.id) ?? {};
    stats.push({
      label: 'Open findings',
      value: String(p.openFindingsCount),
      detail: `${f.CRITICAL ?? 0} critical · ${f.MAJOR ?? 0} major`,
      tone: (f.CRITICAL ?? 0) > 0 ? 'bad' : p.openFindingsCount > 0 ? 'warn' : undefined,
    });
  } else {
    stats.push({ label: 'Last accepted report', value: p.lastApprovedUpdateAt ? date(zonedCalendarDate(new Date(p.lastApprovedUpdateAt), zone)) : 'None' });
  }
  out.push({ kind: 'stats', items: stats });

  if (p.activeAlerts.length > 0) {
    out.push({ kind: 'callout', tone: 'warn', text: `Early-warning alerts: ${p.activeAlerts.map((k) => PROJECT_ALERT_META[k].label).join(', ')}.` });
  }

  const stage = facts.stages.get(p.id);
  if (stage) {
    out.push({
      kind: 'stages',
      stages: stage.stages.map((s) => ({
        label: s.label,
        state: s.state,
        detail: s.state === 'CURRENT' ? stage.subLabel ?? 'Now' : s.state === 'DONE' && s.enteredAt ? `From ${date(zonedCalendarDate(new Date(s.enteredAt), zone))}` : null,
      })),
    });
  }

  out.push({
    kind: 'facts',
    columns: 3,
    items: [
      ['Contract reference', d?.contractReference ?? ''],
      ['Intervention year', p.interventionYear !== null ? String(p.interventionYear) : ''],
      ['Funding source', p.fundingSource ?? fundingSourceLabel(p.fundingSourceCode) ?? ''],
      ['Planned start', date(d?.plannedStartDate)],
      ['Planned end', date(d?.plannedEndDate)],
      ['Defects liability ends', date(d?.retentionEndDate)],
    ],
  });
  if (d?.description) out.push({ kind: 'paragraph', label: 'Description', text: clip(d.description, 500) });

  if (can.scope) {
    const rows = facts.facilities?.get(p.id) ?? [];
    if (rows.length > 0) {
      out.push({ kind: 'subheading', text: 'Progress by facility', link: { label: 'BoQ & work phases', url: portal(p.id, 'scope') } });
      out.push({
        kind: 'table',
        columns: [
          { header: 'Facility', weight: 38 },
          { header: 'Units', weight: 9, align: 'right' },
          { header: 'Amount', weight: 22, align: 'right' },
          { header: '% complete', weight: 19 },
          { header: 'Behind', weight: 12, align: 'right' },
        ],
        rows: rows.slice(0, MAX_FACILITY_ROWS).map((r) => [r.name, String(r.units), ngn(r.amount), { text: pct(r.progress, 0), bar: r.progress }, { text: String(r.behind), tone: r.behind > 0 ? 'bad' : undefined }]),
        empty: '',
        footnote: rows.length > MAX_FACILITY_ROWS ? `${rows.length - MAX_FACILITY_ROWS} more facilities in the portal.` : null,
      });
    }
    const sites = p.sites ?? [];
    if (sites.length > 0) {
      out.push({ kind: 'subheading', text: `Sites (${sites.length})` });
      out.push({
        kind: 'table',
        columns: [
          { header: 'No.', weight: 6, align: 'center' },
          { header: 'School', weight: 42 },
          { header: 'LGA', weight: 18 },
          { header: '% complete', weight: 18 },
          { header: 'Status', weight: 16 },
        ],
        rows: sites.slice(0, MAX_SITE_ROWS).map((s) => [
          String(s.siteNumber),
          s.schoolName,
          s.lgaName ?? s.lgaCode,
          s.progressPct === null ? '' : { text: pct(s.progressPct, 0), bar: s.progressPct },
          { text: SITE_STATUS_LABELS[s.status], tone: s.status === 'BEHIND' ? 'bad' : s.status === 'COMPLETED' || s.status === 'HANDED_OVER' ? 'good' : undefined },
        ]),
        empty: '',
        footnote: sites.length > MAX_SITE_ROWS ? `${sites.length - MAX_SITE_ROWS} more sites in the portal.` : null,
      });
    }
  }

  const monitoring: Array<[string, string]> = [];
  if (can.visits) {
    const next = facts.nextVisit?.get(p.id);
    monitoring.push(['Reports accepted', String(facts.acceptedReports?.get(p.id) ?? 0)]);
    monitoring.push(['Last accepted report', p.lastApprovedUpdateAt ? date(zonedCalendarDate(new Date(p.lastApprovedUpdateAt), zone)) : 'None yet']);
    monitoring.push(['Next monitoring visit', next ? `${date(next.plannedDate)}, ${visitKindNoun(next.visitKind).toLowerCase()}` : 'None planned']);
  }
  if (can.milestones) {
    const overdue = facts.overdueMilestones?.get(p.id) ?? 0;
    monitoring.push(['Overdue contract milestones', String(overdue)]);
  }
  if (monitoring.length > 0) {
    out.push({ kind: 'subheading', text: 'Monitoring', link: can.visits ? { label: 'Monitoring', url: portal(p.id, 'visits') } : null });
    out.push({ kind: 'facts', columns: monitoring.length >= 4 ? 2 : 3, items: monitoring });
    const report = facts.latestReport?.get(p.id);
    if (report) {
      out.push({
        kind: 'paragraph',
        label: `Latest accepted report: ${date(report.plannedDate)}, ${visitKindNoun(report.visitKind).toLowerCase()} by ${report.reporterName}, ${VISIT_OVERALL_FINDING_LABELS[report.overall].toLowerCase()}`,
        text: report.summary ? clip(report.summary, 600) : 'No summary written.',
      });
    }
  }
  return out;
}
