import React from "react";
import type { ProjectSummaryDto } from "../../api/types";
import { TabPanel, Tabs, useUrlTab, type TabItem } from "../../components/common/Tabs";
import { ProjectStageTabs } from "../../components/projects/ProjectStageTabs";
import { KickoffStageSummary } from "./KickoffStageSummary";
import { KickoffTab } from "./KickoffTab";
import { MilestonesTab } from "./MilestonesTab";

type KickoffPageTab = "kickoff" | "milestones";

const TABS: readonly TabItem<KickoffPageTab>[] = [
  { id: "kickoff", label: "Kick-off meeting" },
  { id: "milestones", label: "Contract milestones" },
];
const TAB_IDS = TABS.map((t) => t.id);

/**
 * Redesign R6b (D-R6.15): one page for the time between contract award and the contractor working
 * on site. Tabs in the URL (`?tab=kickoff|milestones`); `/milestones` redirects here.
 * Gate: MILESTONE_VIEW_PERMISSIONS (the route), the same for every tab.
 *
 * Cycle tab clean-up (2026-11-29): every stage page reads the same way: the cycle stepper, the
 * stage summary, then the tabs. The Mobilisation tab is gone: its state is in the summary, its
 * milestone and documents on Contract milestones, its checks under Monitoring (an old
 * `?tab=mobilisation` link opens the first tab).
 */
export function KickoffMobilisationPage({ project }: { project: ProjectSummaryDto }) {
  const [active, setActive] = useUrlTab(TAB_IDS);
  const tab = active ?? "kickoff";
  return (
    <div className="space-y-4">
      <ProjectStageTabs projectId={project.id} stage={project.stage} />
      <KickoffStageSummary project={project} />
      <Tabs tabs={TABS} active={tab} onChange={setActive} label="Kick-off and mobilisation" idPrefix="kickoff" />
      <TabPanel idPrefix="kickoff" id={tab}>
        {tab === "kickoff" && <KickoffTab project={project} />}
        {tab === "milestones" && <MilestonesTab project={project} />}
      </TabPanel>
    </div>
  );
}
