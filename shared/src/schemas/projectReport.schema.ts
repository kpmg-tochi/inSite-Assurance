import { z } from 'zod';

/**
 * Project report (2026-11-29): one PDF about a live project, built by the server,
 * `GET /projects/:id/report.pdf?sections=PROGRESS,MONEY,MONITORING`. The overview (description,
 * location, sites, contractor, contract sum, documents) is always included; the other sections are
 * chosen in the export dialog. A section needs one of its permissions (the server refuses with 403
 * `REPORT_SECTION_FORBIDDEN`); parts of a section the reader may not see are left out with a note.
 */

export const ProjectReportSectionEnum = z.enum(['PROGRESS', 'MONEY', 'MONITORING']);
export type ProjectReportSection = z.infer<typeof ProjectReportSectionEnum>;

export const PROJECT_REPORT_SECTIONS = ProjectReportSectionEnum.options;

/** Who may include each section: any one of the permissions. */
export const PROJECT_REPORT_SECTION_META: Record<ProjectReportSection, { label: string; description: string; permissions: string[] }> = {
  PROGRESS: {
    label: 'Progress',
    description: 'Progress against plan, the project cycle, work phases, progress by facility and site, and contract milestones.',
    permissions: ['scope:view', 'milestones:manage', 'milestones:waive', 'kickoff:manage', 'documents:view', 'contracts:raise_default', 'contracts:decide_default'],
  },
  MONEY: {
    label: 'Money',
    description: 'Budget and contract sum, payments to date, retention, and every recorded payment.',
    permissions: ['payments:view', 'payments:record'],
  },
  MONITORING: {
    label: 'Monitoring',
    description: 'Monitoring reports, findings, upcoming monitoring visits, the site log and defects.',
    permissions: ['visits:view', 'findings:manage'],
  },
};

/** A comma-separated list of sections; empty or absent = the overview only. Duplicates are ignored. */
const SectionList = z
  .string()
  .max(100)
  .optional()
  .transform((s) => (s ?? '').split(',').map((x) => x.trim().toUpperCase()).filter(Boolean))
  .refine((list) => list.every((x) => ProjectReportSectionEnum.safeParse(x).success), { message: 'Unknown report section' })
  .transform((list) => PROJECT_REPORT_SECTIONS.filter((s) => list.includes(s)));

export const ProjectReportQuerySchema = z.object({ sections: SectionList });
export type ProjectReportQuery = z.input<typeof ProjectReportQuerySchema>;

/**
 * Portfolio report (2026-11-29): one PDF over projects chosen on the Portfolio,
 * `POST /api/v1/reports/portfolio.pdf`. A summary of the selection (figures, breakdowns, every
 * project in a table) and, when `projectPages`, one summary page per project. Every project must be
 * visible to the reader (else 404 REPORT_PROJECTS_NOT_FOUND); money follows the payments permissions.
 */
export const PORTFOLIO_REPORT_MAX_PROJECTS = 200;

export const PortfolioReportRequestSchema = z.object({
  projectIds: z
    .array(z.string().uuid())
    .min(1, 'Choose at least one project')
    .max(PORTFOLIO_REPORT_MAX_PROJECTS, `Choose at most ${PORTFOLIO_REPORT_MAX_PROJECTS} projects`)
    .transform((ids) => [...new Set(ids)]),
  /** One summary page per project after the portfolio summary. */
  projectPages: z.boolean().default(true),
  /** How the projects were chosen ("State: Kano · Ongoing"), printed on the cover as plain text. */
  selectionLabel: z.string().trim().max(300).optional(),
});
export type PortfolioReportRequest = z.input<typeof PortfolioReportRequestSchema>;
