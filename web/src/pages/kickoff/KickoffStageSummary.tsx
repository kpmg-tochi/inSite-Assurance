import React from "react";
import { Link } from "react-router-dom";
import type { MobilisationComplianceRow, ProjectKickoffDto, ProjectMilestonesDto } from "@insite/shared";
import type { ProjectSummaryDto } from "../../api/types";
import { useAuth } from "../../lib/auth-context";
import { formatDateShort, formatDateTimeShort } from "../../lib/formatters";
import { StageFigure, StageSummary, type FigureTone } from "../../components/projects/StageSummary";
import { daysLeftLabel } from "../../components/contracts/contractUi";
import { officersText } from "../../components/visits/visitUi";
import { useKickoffQuery, useMilestonesQuery, useMobilisationComplianceQuery } from "../../queries/contracts/useContractQueries";
import { useProjectVisitsQuery } from "../../queries/visits/useVisitQueries";

/**
 * Cycle tab clean-up (2026-11-29): the head of Kick-off & mobilisation. Three figures: the kick-off
 * meeting, the contractor's mobilisation (deadline, missing documents, the next mobilisation check)
 * and the contract milestones. It replaces the Mobilisation tab, whose milestone and documents were
 * already on Contract milestones and whose checks are monitoring visits.
 */
export function KickoffStageSummary({ project }: { project: ProjectSummaryDto }) {
  const kickoff = useKickoffQuery(project.id);
  const milestones = useMilestonesQuery(project.id);
  const compliance = useMobilisationComplianceQuery(project.id);

  return (
    <StageSummary label="Kick-off and mobilisation summary" columns={3}>
      <KickoffFigure k={kickoff.data ?? null} loading={kickoff.isLoading} />
      <MobilisationFigure projectId={project.id} rows={compliance.data ?? null} loading={compliance.isLoading} />
      <MilestonesFigure m={milestones.data ?? null} loading={milestones.isLoading} />
    </StageSummary>
  );
}

const Loading = ({ label }: { label: string }) => <StageFigure label={label} value="…" tone="muted" />;

function KickoffFigure({ k, loading }: { k: ProjectKickoffDto | null; loading: boolean }) {
  if (loading) return <Loading label="Kick-off meeting" />;
  if (!k) return <StageFigure label="Kick-off meeting" value="Not available" tone="muted" />;
  const m = k.meeting;
  if (m?.heldAt) {
    const quorum = m.quorumMet ? "Quorum met" : m.quorumWaivedReason ? "Held without quorum" : null;
    return (
      <StageFigure label="Kick-off meeting" value="Held" tone="good">
        <p>{formatDateTimeShort(m.heldAt)}</p>
        <p>
          {quorum && <>{quorum} · </>}
          {m.minutesDocumentId ? "minutes attached" : <span className="font-semibold text-amber-800">minutes not attached</span>}
        </p>
      </StageFigure>
    );
  }
  if (m) {
    return (
      <StageFigure label="Kick-off meeting" value="Scheduled">
        <p>{formatDateTimeShort(m.scheduledAt)}</p>
        <p>{m.noticeSentAt ? `Notice sent ${formatDateShort(m.noticeSentAt)}` : <span className="font-semibold text-amber-800">Notice not sent</span>}</p>
      </StageFigure>
    );
  }
  return (
    <StageFigure label="Kick-off meeting" value="Not scheduled" tone="muted">
      <p>{k.plannedKickoffDate ? `Planned for ${formatDateShort(k.plannedKickoffDate)}` : "No planned date yet"}</p>
    </StageFigure>
  );
}

const OPEN_VISIT = new Set(["PROPOSED", "PLANNED", "IN_PROGRESS"]);

function MobilisationFigure({ projectId, rows, loading }: { projectId: string; rows: MobilisationComplianceRow[] | null; loading: boolean }) {
  const { hasPermission } = useAuth();
  const live = (rows ?? []).filter((r) => r.contractStatus !== "TERMINATED");
  // One contractor per project (decision T); older projects may still list more: the first open one leads.
  const row = live.find((r) => !r.onSite) ?? live[0] ?? null;
  const mobilised = Boolean(row?.onSite);
  const canSeeVisits = hasPermission("visits:view");
  const checks = useProjectVisitsQuery(projectId, { visitKind: "MOBILISATION_CHECK" }, canSeeVisits && Boolean(row) && !mobilised);

  if (loading) return <Loading label="Mobilisation" />;
  if (!row) {
    return (
      <StageFigure label="Mobilisation" value="No contractor" tone="muted">
        <p>Name the contractor in project settings.</p>
      </StageFigure>
    );
  }

  const ms = row.milestone;
  if (mobilised) {
    return (
      <StageFigure label="Mobilisation" value="Mobilised to site" tone="good">
        <p className="truncate">{row.organizationName}</p>
        {ms?.completedAt && <p>Confirmed {formatDateShort(ms.completedAt)}</p>}
      </StageFigure>
    );
  }

  const days = ms ? daysLeftLabel(ms.daysLeft) : null;
  const tone: FigureTone = !ms || ms.daysLeft === null ? "muted" : ms.daysLeft < 0 ? "bad" : ms.daysLeft <= 3 ? "warn" : "default";
  const next = [...(checks.data?.visits ?? [])].filter((v) => OPEN_VISIT.has(v.status)).sort((a, b) => a.plannedDate.localeCompare(b.plannedDate))[0];
  const missing = row.missingDocuments;

  return (
    <StageFigure label="Mobilisation" value={days ?? "No date yet"} tone={tone}>
      <p>{ms?.dueDate ? `Due on site ${formatDateShort(ms.dueDate)}` : "Counted from the kick-off once it is set"}</p>
      {missing.length > 0 && (
        <p className="font-semibold text-amber-800">
          {missing.length === 1 ? `${missing[0].name} missing` : `${missing.length} documents missing`}
        </p>
      )}
      {next && (
        <p>
          Next check{" "}
          <Link to={`/app/projects/${projectId}/visits?visitId=${next.id}`} className="font-semibold text-brand-primary hover:underline">
            {formatDateShort(next.plannedDate)}
          </Link>
          {next.assignees.length === 0 ? " · no officer yet" : ` · ${officersText(next)}`}
        </p>
      )}
      {row.openDefaultCaseId && (
        <p>
          <Link to={`/app/projects/${projectId}/kickoff?tab=milestones&case=${row.openDefaultCaseId}`} className="font-semibold text-rose-700 hover:underline">
            Open default case
          </Link>
        </p>
      )}
    </StageFigure>
  );
}

function MilestonesFigure({ m, loading }: { m: ProjectMilestonesDto | null; loading: boolean }) {
  if (loading) return <Loading label="Contract milestones" />;
  if (!m || m.summary.total === 0) {
    return (
      <StageFigure label="Contract milestones" value="None" tone="muted">
        <p>The project type defines no contract milestones.</p>
      </StageFigure>
    );
  }
  const { total, done, overdue, dueSoon } = m.summary;
  const value: React.ReactNode = overdue > 0 ? `${overdue} overdue` : done === total ? "All done" : "On track";
  return (
    <StageFigure label="Contract milestones" value={value} tone={overdue > 0 ? "bad" : done === total ? "good" : "default"}>
      <p>
        {done} of {total} done or waived
      </p>
      {dueSoon > 0 && <p>{dueSoon} due within 7 days</p>}
    </StageFigure>
  );
}
