import React from "react";
import type { ProjectSummaryDto } from "../../api/types";
import { useAuth } from "../../lib/auth-context";
import Loader from "../../components/Loader";
import { TabPanel, Tabs, useUrlTab, type TabItem } from "../../components/common/Tabs";
import { CompletionSection } from "../../components/closure/CompletionSection";
import { ProjectStageTabs } from "../../components/projects/ProjectStageTabs";
import { StageFigure, StageSummary } from "../../components/projects/StageSummary";
import { useProjectProcess } from "../../queries/process/useProcessQueries";
import { CLOSURE_VIEW_PERMISSIONS, DEFECT_VIEW_PERMISSIONS, HANDOVER_VIEW_PERMISSIONS } from "./completionPermissions";
import { useCompletionState, type CompletionPart } from "./completionTabHints";
import { HandoverTab } from "./HandoverTab";
import { DefectsTab } from "./DefectsTab";
import { ClosureTab } from "./ClosureTab";

const LABELS: Record<CompletionPart, string> = {
  certificate: "Certificate of Completion",
  handover: "Handover",
  defects: "Defects",
  closure: "Project closure",
};
const TAB_LABELS: Record<CompletionPart, string> = {
  certificate: "Certificate",
  handover: "Handover",
  defects: "Defects",
  closure: "Project closure",
};

/**
 * Redesign R6b (D-R6.16): completion, handover, defects and closure on one page. Tabs in the URL
 * (`?tab=certificate|handover|defects|closure`); `/handover`, `/retention` (with `?ticket=`) and
 * `/closure` redirect here. The route admits COMPLETION_PAGE_PERMISSIONS; each tab keeps the gate of
 * the page it came from, and Handover / Defects exist only when their module is on.
 *
 * Cycle tab clean-up (2026-11-29): like the other stage pages, the cycle stepper, then the stage
 * summary (where each part stands, from the queries the tabs use), then ordinary tabs; the Defects
 * tab counts the open defects.
 */
export function CompletionHandoverPage({ project }: { project: ProjectSummaryDto }) {
  const { hasAnyPermission } = useAuth();
  const process = useProjectProcess(project.id);
  const config = process.data?.config;

  const visible = {
    handover: Boolean(config?.enableHandoverModule) && hasAnyPermission(...HANDOVER_VIEW_PERMISSIONS),
    defects: Boolean(config?.enableRetentionModule) && hasAnyPermission(...DEFECT_VIEW_PERMISSIONS),
    closure: hasAnyPermission(...CLOSURE_VIEW_PERMISSIONS),
  };
  const { parts, openDefects } = useCompletionState(project, visible);

  const ids: CompletionPart[] = [
    "certificate",
    ...(visible.handover ? (["handover"] as const) : []),
    ...(visible.defects ? (["defects"] as const) : []),
    ...(visible.closure ? (["closure"] as const) : []),
  ];
  const [active, setActive] = useUrlTab(ids);
  const tab = active ?? "certificate";

  const tabs: TabItem<CompletionPart>[] = ids.map((id) => ({
    id,
    label: TAB_LABELS[id],
    count: id === "defects" && openDefects ? openDefects : null,
  }));

  // Wait for the module switches so a ?tab=handover link is not bounced to the first tab.
  if (process.isLoading) return <Loader />;

  return (
    <div className="space-y-4">
      <ProjectStageTabs projectId={project.id} stage={project.stage} />
      <StageSummary label="Completion and handover summary" columns={Math.min(4, Math.max(2, ids.length)) as 2 | 3 | 4}>
        {ids.map((id) => {
          const p = parts[id];
          return (
            <StageFigure key={id} label={LABELS[id]} value={p?.value ?? "…"} tone={p?.tone ?? "muted"}>
              {p?.notes.map((n) => <p key={n}>{n}</p>)}
            </StageFigure>
          );
        })}
      </StageSummary>
      <Tabs tabs={tabs} active={tab} onChange={setActive} label="Completion and handover" idPrefix="completion" />
      <TabPanel idPrefix="completion" id={tab}>
        {tab === "certificate" && <CompletionSection projectId={project.id} />}
        {tab === "handover" && <HandoverTab project={project} />}
        {tab === "defects" && <DefectsTab project={project} />}
        {tab === "closure" && <ClosureTab project={project} />}
      </TabPanel>
    </div>
  );
}
