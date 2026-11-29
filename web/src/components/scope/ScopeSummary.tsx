import React from "react";
import { AlertTriangle, CalendarRange, CheckCircle2, Clock, Info } from "lucide-react";
import type { ProjectScopeDto } from "@insite/shared";
import { formatDateShort, formatNaira } from "../../lib/formatters";
import { ScopeWorkbookToolbar, quietButton } from "./ScopeWorkbookToolbar";
import { ProgressMeter, formatProgressPct } from "./ProgressMeter";
import { countOf } from "./ScopeUnitsTable";
import { StageFigure, StageSummary } from "../projects/StageSummary";

/**
 * Design refinement (2026-11-26): the head of BoQ & work phases. Three figures side by side (BoQ
 * total against the budget, project % complete on live projects, where the work phases stand) and
 * the needs assessment and work phase tools as quiet buttons. Cycle tab clean-up (2026-11-29): drawn
 * with the shared `StageSummary`, like the other two stage pages; the audit ledger line is gone.
 */

const Figure = StageFigure;

export function ScopeSummary({
  projectId,
  scope,
  live,
  readOnly,
  onEditSprints,
  onShowSprints,
}: {
  projectId: string;
  scope: ProjectScopeDto;
  live: boolean;
  readOnly: boolean;
  onEditSprints: () => void;
  /** Opens the Work phases tab (the "to verify" link). */
  onShowSprints: () => void;
}) {
  const sprints = scope.sprints;

  // WEB-DEMO1-09: progress on live projects only (on a draft every figure is 0).
  const latestProgressAsOf = scope.units.reduce<string | null>(
    (max, u) => (u.progressAsOf && (!max || u.progressAsOf > max) ? u.progressAsOf : max),
    null,
  );
  const progressNote =
    scope.totals.lineCount === 0
      ? scope.progressPct > 0
        ? "Reported at import"
        : "No BoQ lines yet"
      : latestProgressAsOf
        ? `As of the monitoring visit of ${formatDateShort(latestProgressAsOf)}`
        : "No monitoring report accepted yet";

  // Work phases at a glance.
  const active = sprints.find((s) => s.status === "ACTIVE") ?? null;
  const next = sprints.find((s) => s.status === "UPCOMING") ?? null;
  const toVerify = sprints.filter((s) => s.status === "ENDED" && !s.verificationOutcome).length;
  const late = sprints.filter((s) => s.status === "LATE").length;
  const verified = sprints.filter((s) => s.status === "VERIFIED").length;
  const span = sprints.length ? `${formatDateShort(sprints[0].startDate)} – ${formatDateShort(sprints[sprints.length - 1].endDate)}` : null;

  let phaseLabel = "Work phases";
  let phaseValue: React.ReactNode = sprints.length ? String(sprints.length) : "None yet";
  let phaseNote: string | null = span ?? "Add the work phases to plan the units";
  if (live && sprints.length) {
    if (active) {
      phaseLabel = "Current work phase";
      phaseValue = `${active.number} of ${sprints.length}`;
      phaseNote = `${active.name} · ends ${formatDateShort(active.endDate)}`;
    } else if (next && next.number === 1) {
      phaseValue = "Not started";
      phaseNote = `Work phase 1 starts ${formatDateShort(next.startDate)}`;
    } else if (next) {
      phaseValue = "Between work phases";
      phaseNote = `Work phase ${next.number} starts ${formatDateShort(next.startDate)}`;
    } else {
      phaseValue = verified === sprints.length ? "All verified" : "All ended";
      phaseNote = span;
    }
  }

  const budgetNote =
    scope.budgetNgn === null ? null : scope.budgetNgn === scope.totals.amountNgn ? "Matches the budget" : `Budget ${formatNaira(scope.budgetNgn)}`;

  return (
    <StageSummary
      label="BoQ summary"
      columns={live ? 3 : 2}
      footer={
        readOnly ? (
          <>
            <Info className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
            View only: changing the scope needs scope editing rights.
          </>
        ) : undefined
      }
      actions={
        <>
          <ScopeWorkbookToolbar projectId={projectId} scope={scope} canEdit={!readOnly} />
          {!readOnly && (
            <button type="button" className={quietButton} onClick={onEditSprints}>
              <CalendarRange className="h-3.5 w-3.5" aria-hidden="true" /> Edit work phases
            </button>
          )}
        </>
      }
    >
        <Figure label="BoQ total" value={formatNaira(scope.totals.amountNgn)}>
          {budgetNote && <p>{budgetNote}</p>}
          <p>
            {countOf(scope.totals.unitCount, "facility unit")} · {countOf(scope.totals.lineCount, "BoQ line")}
          </p>
        </Figure>

        {live && (
          <Figure
            label="Project % complete"
            value={
              <>
                {formatProgressPct(scope.progressPct)}
                {scope.progressPct >= 100 && <span className="ml-2 text-sm font-semibold text-emerald-700">Complete</span>}
              </>
            }
          >
            <ProgressMeter pct={scope.progressPct} label="Project % complete" size="lg" showText={false} className="max-w-[16rem]" />
            <p className="text-[11px]" title="Weighted by line amount">
              {progressNote}
            </p>
          </Figure>
        )}

        <Figure label={phaseLabel} value={phaseValue}>
          {phaseNote && <p className="truncate" title={phaseNote}>{phaseNote}</p>}
          {live && (toVerify > 0 || late > 0 || verified > 0) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold">
              {late > 0 && (
                <button type="button" onClick={onShowSprints} className="inline-flex items-center gap-1 rounded text-rose-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> {late} late to verify
                </button>
              )}
              {toVerify > 0 && (
                <button type="button" onClick={onShowSprints} className="inline-flex items-center gap-1 rounded text-amber-800 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" /> {toVerify} to verify
                </button>
              )}
              {verified > 0 && (
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> {verified} verified
                </span>
              )}
            </div>
          )}
        </Figure>
    </StageSummary>
  );
}
