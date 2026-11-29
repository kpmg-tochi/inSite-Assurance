import type React from "react";
import {
  PROJECT_REGISTER_IMPORT_STATUS_LABELS,
  type CaptureListItemDto,
  type ProjectRegisterImportStatus,
} from "@insite/shared";
import type { ProjectSummaryDto } from "../../api/types";
import { formatDateShort } from "../../lib/formatters";
import { useAuth, useTerm } from "../../lib/auth-context";
import { LiveGeospatialMap } from "../../components/LiveGeospatialMap";
import { ProjectKpisCard } from "../../components/kpis/ProjectKpisCard";
import { OpenDefaultCasesCard } from "../../components/contracts/ContractOverviewCards";
import {
  DEFAULT_CASE_VIEW_PERMISSIONS,
  MILESTONE_VIEW_PERMISSIONS,
} from "../../components/contracts/contractUi";
import { ProjectStageBar } from "../../components/overview/ProjectStageBar";
import { PhaseActions } from "../../components/overview/PhaseActions";
import { OverviewStatRow } from "../../components/overview/OverviewStatRow";
import { ComingUpPanel } from "../../components/overview/ComingUpPanel";
import { PANEL_CLASS } from "../../components/overview/charts/ChartPanel";
import { ProgressCurveChart } from "../../components/overview/charts/ProgressCurveChart";
import { FacilityProgressChart } from "../../components/overview/charts/FacilityProgressChart";
import { WorkPhasesChart } from "../../components/overview/charts/WorkPhasesChart";
import { VisitsByMonthChart } from "../../components/overview/charts/VisitsByMonthChart";
import { FindingsBySeverityChart } from "../../components/overview/charts/FindingsBySeverityChart";
import { MoneyPanel } from "../../components/overview/charts/MoneyPanel";
import { ProjectAlertChips } from "../../components/alerts/ProjectAlertChips";
import { CloseoutReportPrompt } from "../../components/closure/CloseoutReport";
import { ProjectSitesCard } from "../../components/sites/ProjectSitesCard";
import { ApprovedListLinkCard } from "../../components/approvedLists/ApprovedListLinkCard";
import { ProjectOriginCard } from "../../components/needs/integration/ProjectOriginCard";
import { ProjectContractorFlagCard } from "../../components/contractorFlags/ProjectContractorFlagCard";
import { ProjectReportButton } from "../../components/overview/ProjectReportExport";
import { useProjectOverviewQuery } from "../../queries/projects/useProjectsQueries";
import { useOverviewChartsQuery } from "../../queries/projects/useOverviewChartsQuery";
import { TabPanel, Tabs, useUrlTab, type TabItem } from "../../components/common/Tabs";

interface ProjectOverviewPageProps {
  project: ProjectSummaryDto;
  evidenceLogs: CaptureListItemDto[];
}

/**
 * UBEC IRL: the project's register details in one line (client project ID, intervention year,
 * funding source) and, for a project from the register import, when it was imported and what was
 * reported then. Hidden when none is set.
 */
function RegisterDetails({ project }: { project: ProjectSummaryDto }) {
  const term = useTerm();
  const items: Array<{ label: string; value: React.ReactNode }> = [];
  if (project.externalReference)
    items.push({
      label: term("externalReference"),
      value: project.externalReference,
    });
  if (project.interventionYear !== null)
    items.push({ label: "Intervention year", value: project.interventionYear });
  if (project.fundingSource)
    items.push({ label: "Funding source", value: project.fundingSource });
  if (project.importedAt) {
    const status = project.importedStatus
      ? (PROJECT_REGISTER_IMPORT_STATUS_LABELS[
          project.importedStatus as ProjectRegisterImportStatus
        ] ?? project.importedStatus)
      : null;
    const reported = [
      status,
      project.importedProgressPct !== null
        ? `${Math.round(project.importedProgressPct)}%`
        : null,
    ]
      .filter(Boolean)
      .join(", ");
    items.push({
      label: "Imported",
      value: `${formatDateShort(project.importedAt)}${reported ? ` (reported ${reported.toLowerCase()})` : ""}`,
    });
  }
  if (items.length === 0) return null;
  return (
    <section
      className="rounded-2xl border border-slate-200/80 bg-white px-4 py-2.5 shadow-sm"
      aria-label="Register details"
    >
      <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
        {items.map((i) => (
          <div key={i.label} className="flex gap-1.5">
            <dt className="font-semibold text-slate-500">{i.label}</dt>
            <dd className="text-slate-800">{i.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function PanelSkeleton({
  className = "",
  height = 280,
}: {
  className?: string;
  height?: number;
}) {
  return (
    <div
      className={`${PANEL_CLASS} p-4 sm:p-5 ${className}`}
      aria-hidden="true"
    >
      <div className="h-3.5 w-48 animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
      <div className="mt-2 h-3 w-72 max-w-full animate-pulse rounded bg-slate-100 motion-reduce:animate-none" />
      <div
        style={{ height }}
        className="mt-4 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none"
      />
    </div>
  );
}

type OverviewView = "progress" | "monitoring" | "money" | "sites";

/**
 * Redesign R6c, UBEC layout; design round 2026-11-26: the project Overview as a dashboard. The phase
 * action banner, the stage bar with early-warning alerts, the closeout prompt, a stat row, then the
 * charts from `GET /projects/:id/overview/charts` (progress and payments over time beside "Coming
 * up", progress by facility unit beside findings and monitoring visits, the work phase timeline),
 * the map, money beside the contractor, and the remaining cards. Stage, alerts, next visit, next
 * deadline and counts come from `GET /projects/:id/overview`. A section the caller may not see is
 * null and its panel is left out; the grid closes up around it. Drafts request neither.
 *
 * Overview rework (2026-11-29): the stage bar, alerts and headline tiles stay on top; below them a
 * main column with section tabs (`?view=progress|monitoring|money|sites`: Progress, Monitoring,
 * Money, Sites & map; a tab with nothing the caller may see is left out) beside a sticky right
 * column that is always there: Coming up, the contractor, open default cases. Each tab stacks its
 * panels at full column width, and the two columns flow on their own, so cards of different heights
 * never leave holes. The headline tiles link to their tab.
 */
export function ProjectOverviewPage({
  project,
  evidenceLogs,
}: ProjectOverviewPageProps) {
  const { hasPermission, hasAnyPermission } = useAuth();
  const live = project.status !== "DRAFT";
  const overviewQuery = useProjectOverviewQuery(project.id, live);
  const overview = overviewQuery.data;
  const chartsQuery = useOverviewChartsQuery(project.id, live);
  const charts = chartsQuery.data;
  const canSeeVisits = hasPermission("visits:view");
  const canSeeDeadlines =
    hasAnyPermission(...MILESTONE_VIEW_PERMISSIONS) || canSeeVisits;
  const hasContractor = Boolean(project.contractors[0]?.organizationId);
  const chartsLoading = live && !charts && !chartsQuery.isError;

  const curve = charts?.progressCurve ?? null;
  const units = charts?.units ?? null;
  const workPhases = charts?.workPhases ?? null;
  const visits = charts?.visitsByMonth ?? null;
  const findings = charts?.findingsBySeverity ?? null;
  const money = charts?.money ?? null;
  const canSeeKpis = hasPermission("kpis:view") && live;
  const canSeeMoney = hasAnyPermission("payments:view", "payments:record");
  const sitesEnabled = live && (project.sites === undefined || project.sites.length > 0);
  const hasSites = (project.sites?.length ?? 0) > 0;

  // A tab exists when it has something the caller may see (while the charts load, by permission).
  const viewIds: OverviewView[] = [];
  if (live && (chartsLoading || curve || units !== null || workPhases !== null)) viewIds.push("progress");
  if (live && (chartsLoading || visits !== null || findings !== null || canSeeKpis)) viewIds.push("monitoring");
  if (live && ((chartsLoading && canSeeMoney) || money)) viewIds.push("money");
  viewIds.push("sites");
  const VIEW_LABELS: Record<OverviewView, string> = {
    progress: "Progress",
    monitoring: "Monitoring",
    money: "Money",
    sites: hasSites ? "Sites & map" : "Map",
  };
  const viewTabs: TabItem<OverviewView>[] = viewIds.map((id) => ({ id, label: VIEW_LABELS[id] }));
  const [activeView, setView] = useUrlTab(viewIds, "view");
  const view: OverviewView = activeView ?? viewIds[0];

  return (
    <div className="space-y-3">
      <PhaseActions
        projectId={project.id}
        projectStatus={project.status}
        stage={overview?.stage.current}
      />

      <section
        className="rounded-2xl border border-slate-200/80 bg-white px-4 py-4 shadow-sm sm:px-5"
        aria-labelledby="overview-stage-heading"
      >
        <h2 id="overview-stage-heading" className="sr-only">
          Project cycle
          {overview
            ? `: ${overview.stage.currentLabel}${overview.stage.subLabel ? ` (${overview.stage.subLabel})` : ""}`
            : ""}
        </h2>
        {overview ? (
          <>
            <ProjectStageBar stage={overview.stage} />
            {overview.activeAlerts.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                <span className="text-xs font-semibold text-slate-700">
                  Early-warning alerts
                </span>
                <ProjectAlertChips
                  alerts={overview.activeAlerts}
                  raisedAt={overview.alertRaisedAt}
                />
              </div>
            )}
          </>
        ) : overviewQuery.isError ? (
          <p className="text-xs text-rose-700">
            The project cycle could not be loaded.
          </p>
        ) : (
          <div className="h-14 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none" />
        )}
      </section>

      <CloseoutReportPrompt project={project} />

      {overview && (
        <OverviewStatRow
          project={project}
          overview={overview}
          charts={charts}
        />
      )}
      {!overview && live && !overviewQuery.isError && (
        <div
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
          aria-hidden="true"
        >
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none"
            />
          ))}
        </div>
      )}

      {live && chartsQuery.isError && (
        <p className={`${PANEL_CLASS} px-4 py-3 text-xs text-rose-700`}>
          The dashboard charts could not be loaded.
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12 xl:items-start">
        <div className="min-w-0 space-y-3 xl:col-span-8">
          <Tabs tabs={viewTabs} active={view} onChange={setView} label="Overview sections" idPrefix="overview" />
          <TabPanel idPrefix="overview" id={view}>
            <div className="space-y-3">
              {view === "progress" &&
                (chartsLoading ? (
                  <>
                    <PanelSkeleton height={300} />
                    <PanelSkeleton height={220} />
                  </>
                ) : charts ? (
                  <>
                    {curve && <ProgressCurveChart curve={curve} today={charts.today} />}
                    {units !== null && <FacilityProgressChart units={units} projectId={project.id} />}
                    {workPhases !== null && workPhases.length > 0 && <WorkPhasesChart phases={workPhases} today={charts.today} projectId={project.id} />}
                  </>
                ) : null)}

              {view === "monitoring" && (
                <>
                  {chartsLoading ? (
                    <PanelSkeleton height={260} />
                  ) : charts ? (
                    <>
                      {visits !== null && <VisitsByMonthChart months={visits} today={charts.today} projectId={project.id} />}
                      {findings !== null && <FindingsBySeverityChart rows={findings} projectId={project.id} />}
                    </>
                  ) : null}
                  {canSeeKpis && <ProjectKpisCard projectId={project.id} />}
                </>
              )}

              {view === "money" && (chartsLoading ? <PanelSkeleton height={260} /> : money ? <MoneyPanel money={money} projectId={project.id} /> : null)}

              {view === "sites" && (
                <>
                  <LiveGeospatialMap project={project} evidenceLogs={evidenceLogs} />
                  {/* Client demo updates C2 (wave 2): multi-site projects show progress per site. */}
                  <ProjectSitesCard projectId={project.id} enabled={sitesEnabled} units={units} />
                </>
              )}
            </div>
          </TabPanel>
        </div>

        <aside className={`order-first min-w-0 space-y-3 xl:sticky xl:top-0 xl:order-none xl:col-span-4 ${live ? "" : "xl:mt-[46px]"}`} aria-label="At a glance">
          {/* Project report (2026-11-29): on xl it sits on the row of the section tabs. */}
          {live && (
            <div className="flex justify-end xl:h-[34px]">
              <ProjectReportButton projectId={project.id} />
            </div>
          )}
          {overview ? (
            <ComingUpPanel projectId={project.id} overview={overview} showVisit={canSeeVisits} showDeadline={canSeeDeadlines} />
          ) : live && !overviewQuery.isError ? (
            <div className="h-64 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none" aria-hidden="true" />
          ) : null}
          {/* Client demo updates F.4: stars and any open performance flag. */}
          {hasContractor && <ProjectContractorFlagCard project={project} />}
          {hasAnyPermission(...DEFAULT_CASE_VIEW_PERMISSIONS) && <OpenDefaultCasesCard projectId={project.id} />}

          {/* Needs pipeline wave 4 (C5): where the project came from (proposed project, amounts, rank). */}
          {/* <ProjectOriginCard projectId={project.id} /> */}

          {/* Client demo updates E3 (wave 3): the approved list row and the budget-mismatch red flag. */}
          {/* <ApprovedListLinkCard projectId={project.id} /> */}

          {/* <RegisterDetails project={project} /> */}
        </aside>
      </div>
    </div>
  );
}
