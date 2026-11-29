import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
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
import {
  exportKpis,
  exportPlannerVisits,
  exportPortfolioPayments,
  exportPortfolioReport,
  exportProjectFindings,
  exportProjectPayments,
  exportProjectReport,
  exportProjectVisits,
  type DownloadedFile,
} from '../../api/screenExports/screenExportsApi';

/** UBEC IRL: "Export to Excel" on the visits, findings, payments and KPI screens. */

const errorMessage = (err: unknown, fallback: string) => {
  const e = err as { message?: string; code?: string } | null;
  // No response at all (server down, offline): axios says only "Network Error".
  if (e?.code === 'ERR_NETWORK' || e?.message === 'Network Error') return `${fallback} The server could not be reached; try again.`;
  return e?.message || fallback;
};

/** Saves the downloaded file in the browser. */
function saveFile({ blob, fileName }: DownloadedFile) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const useXlsxExport = <Q>(fetcher: (query: Q) => Promise<DownloadedFile>, what: string, failure = `Could not export the ${what}.`) =>
  useMutation({
    mutationFn: fetcher,
    onSuccess: (file) => {
      saveFile(file);
      toast.success(`Downloaded ${file.fileName}`);
    },
    onError: (err) => toast.error(errorMessage(err, failure)),
  });

export const useExportProjectVisitsMutation = (projectId: string) =>
  useXlsxExport((q: ProjectVisitsExportQuery) => exportProjectVisits(projectId, q), 'visits');

export const useExportPlannerVisitsMutation = () => useXlsxExport((q: PlannerVisitsExportQuery) => exportPlannerVisits(q), 'visits');

export const useExportProjectFindingsMutation = (projectId: string) =>
  useXlsxExport((q: FindingsExportQuery) => exportProjectFindings(projectId, q), 'findings');

export const useExportProjectPaymentsMutation = (projectId: string) =>
  useXlsxExport((q: PaymentsExportQuery) => exportProjectPayments(projectId, q), 'payments');

export const useExportKpisMutation = () => useXlsxExport((q: Partial<KpiQuery>) => exportKpis(q), 'KPIs');

export const useExportPortfolioPaymentsMutation = () =>
  useXlsxExport((q: Partial<PortfolioPaymentsQuery>) => exportPortfolioPayments(q), 'payments');

/** Project report PDF (Overview "Export report"): the chosen sections; none = the overview only. */
export const useExportProjectReportMutation = (projectId: string) =>
  useXlsxExport(
    (sections: ProjectReportSection[]) => exportProjectReport(projectId, sections),
    'project report',
    'Could not build the project report.',
  );

/** Portfolio report PDF (Portfolio Overview "Export report"): the chosen projects. */
export const useExportPortfolioReportMutation = () =>
  useXlsxExport((body: PortfolioReportRequest) => exportPortfolioReport(body), 'portfolio report', 'Could not build the portfolio report.');
