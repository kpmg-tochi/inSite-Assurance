import type {
  FindingsExportQuery,
  KpiQuery,
  PaymentsExportQuery,
  PlannerVisitsExportQuery,
  PortfolioPaymentsQuery,
  PortfolioReportRequest,
  ProjectReportSection,
  ProjectVisitsExportQuery,
} from '@insite/shared';
import { api } from '../../config/apiConfig';

/**
 * UBEC IRL: Excel exports of the visits, findings, payments and KPI screens. The server builds the
 * .xlsx with the screen's filters and names the file (Content-Disposition).
 */

export interface DownloadedFile {
  blob: Blob;
  fileName: string;
}

/** The download name from Content-Disposition (filename* first, for non-ASCII names). */
function attachmentName(disposition: string, fallback: string): string {
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1];
  if (encoded) {
    try {
      return decodeURIComponent(encoded);
    } catch {
      // fall through to the plain name
    }
  }
  return /filename="([^"]+)"/.exec(disposition)?.[1] ?? fallback;
}

const clean = (q: object) => Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined && v !== null && v !== ''));

/** A blob error body hides the server's message from the API client: read it back. */
async function withServerMessage(err: unknown): Promise<never> {
  const e = err as { message?: string; response?: { data?: unknown } };
  const data = e.response?.data;
  if (data instanceof Blob) {
    try {
      const body = JSON.parse(await data.text()) as { error?: { message?: string }; message?: string };
      const message = body.error?.message ?? body.message;
      if (message) e.message = message;
    } catch {
      // not JSON: keep the client's message
    }
  }
  throw err;
}

async function downloadFile(path: string, params: object, fallbackName: string): Promise<DownloadedFile> {
  try {
    const res = await api.get<Blob>(path, { params: clean(params), responseType: 'blob' });
    return { blob: res.data, fileName: attachmentName(String(res.headers['content-disposition'] ?? ''), fallbackName) };
  } catch (err) {
    return withServerMessage(err);
  }
}

/** A POST that answers with a file (the portfolio report: the project list goes in the body). */
async function downloadFilePost(path: string, body: object, fallbackName: string): Promise<DownloadedFile> {
  try {
    const res = await api.post<Blob>(path, body, { responseType: 'blob' });
    return { blob: res.data, fileName: attachmentName(String(res.headers['content-disposition'] ?? ''), fallbackName) };
  } catch (err) {
    return withServerMessage(err);
  }
}

export const exportProjectVisits = (projectId: string, query: ProjectVisitsExportQuery) =>
  downloadFile(`/projects/${projectId}/visits/export.xlsx`, query, 'Visits.xlsx');

export const exportPlannerVisits = (query: PlannerVisitsExportQuery) => downloadFile('/visits/export.xlsx', query, 'Visits.xlsx');

export const exportProjectFindings = (projectId: string, query: FindingsExportQuery) =>
  downloadFile(`/projects/${projectId}/findings/export.xlsx`, query, 'Findings.xlsx');

export const exportProjectPayments = (projectId: string, query: PaymentsExportQuery) =>
  downloadFile(`/projects/${projectId}/payments/export.xlsx`, query, 'Payments.xlsx');

export const exportKpis = (query: Partial<KpiQuery>) => downloadFile('/kpis/export.xlsx', query, 'Programme KPIs.xlsx');

/** Client demo updates G.2: the portfolio Payments tab (sheets Summary and Payments). */
export const exportPortfolioPayments = (query: Partial<PortfolioPaymentsQuery>) => downloadFile('/payments/export.xlsx', query, 'Payments.xlsx');

/** Project report (2026-11-29): one PDF of a live project; no sections = the overview only. */
export const exportProjectReport = (projectId: string, sections: ProjectReportSection[]) =>
  downloadFile(`/projects/${projectId}/report.pdf`, { sections: sections.length > 0 ? sections.join(',') : undefined }, 'Project report.pdf');

/** Portfolio report (2026-11-29): one PDF over the projects chosen on the Portfolio. */
export const exportPortfolioReport = (body: PortfolioReportRequest) => downloadFilePost('/reports/portfolio.pdf', body, 'Portfolio report.pdf');
