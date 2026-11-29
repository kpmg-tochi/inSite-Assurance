import React, { useId, useState } from "react";
import { z } from "zod";
import { Link, useSearchParams } from "react-router-dom";
import { Ban, CheckCircle2, ChevronRight, Circle, CircleAlert, CircleDashed, Gavel } from "lucide-react";
import { MILESTONE_COMPLETION_MODE_META, WaiveMilestoneRequestSchema, type ContractMilestoneDto, type ProjectMilestonesDto } from "@insite/shared";
import type { ProjectSummaryDto } from "../../api/types";
import { useAuth } from "../../lib/auth-context";
import { formatDateShort } from "../../lib/formatters";
import { FieldError, SubmitButton, fieldA11y, invalidClass, useZodForm } from "../../lib/forms";
import { useDefaultCasesQuery, useMilestonesQuery } from "../../queries/contracts/useContractQueries";
import { useCompleteMilestoneMutation, useWaiveMilestoneMutation } from "../../mutations/contracts/useContractMutations";
import Loader from "../../components/Loader";
import { DefaultCasesPanel, RaiseDefaultCaseDialog } from "../../components/contracts/DefaultCasesPanel";
import { DefaultCaseModal } from "../../components/contracts/DefaultCaseModal";
import { DaysLeft, DEFAULT_CASE_VIEW_PERMISSIONS, primaryButton, secondaryButton, smallInput } from "../../components/contracts/contractUi";
import { CollapsibleSection, linkAction, panelClass } from "../../components/closure/closureUi";
import { RowActionsMenu, type RowMenuItem } from "../../components/scope/RowActionsMenu";

/**
 * Phase 13, Kick-off & mobilisation → Contract milestones (redesign R6b, D-R6.15) and default cases
 * (`?case=` opens one).
 *
 * Cycle tab clean-up (2026-11-29): grouped by what needs doing. "Needs attention" (overdue, due today
 * or within 7 days) and "Coming up" in one panel, "Done or waived" collapsed below. One compact row
 * per milestone with one status (the days left or overdue), the documents it still needs, and its one
 * main action (Complete); Waive and Raise a default case are in the row's menu; the rule, the
 * responsible role, every required document and the completion note open on expand. The summary
 * tiles are gone (the stage summary and the group headers carry the counts); the default cases panel
 * shows only when the project has cases.
 */
export function MilestonesTab({ project }: { project: ProjectSummaryDto }) {
  const { hasAnyPermission, hasPermission } = useAuth();
  const [params, setParams] = useSearchParams();
  const caseId = params.get("case");
  const q = useMilestonesQuery(project.id);
  const [contractorFilter, setContractorFilter] = useState<string>("");
  const [raising, setRaising] = useState(false);
  const canSeeCases = hasAnyPermission(...DEFAULT_CASE_VIEW_PERMISSIONS);
  const cases = useDefaultCasesQuery(project.id, {}, canSeeCases);
  const hasCases = (cases.data?.length ?? 0) > 0;

  const setCase = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set("case", id);
    else next.delete("case");
    setParams(next, { replace: true });
  };

  const data = q.data;
  const contractors = Array.from(
    new Map((data?.milestones ?? []).filter((m) => m.projectContractorId).map((m) => [m.projectContractorId!, m.contractorName ?? "Contractor"])).entries()
  );
  const groups = groupMilestones(data, contractorFilter);

  return (
    <div className="space-y-4">
      {q.isLoading ? (
        <Loader />
      ) : q.isError || !data ? (
        <div className={`${panelClass} text-center text-xs text-slate-500`}>Could not load the contract milestones. {(q.error as Error | null)?.message}</div>
      ) : data.milestones.length === 0 ? (
        <div className={`${panelClass} text-xs text-slate-600`}>
          This project has no contract milestones. They come from the project type when it is applied.
        </div>
      ) : (
        <>
          {contractors.length > 1 && (
            <div className="flex justify-end">
              <select className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs" value={contractorFilter} onChange={(e) => setContractorFilter(e.target.value)} aria-label="Contractor">
                <option value="">All contractors</option>
                {contractors.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {groups.attention.length + groups.upcoming.length > 0 ? (
            <section className={`${panelClass} space-y-6`} aria-label="Open contract milestones">
              {groups.attention.length > 0 && (
                <MilestoneGroup title="Needs attention" hint="Overdue, or due in the next 7 days" items={groups.attention} projectId={project.id} onOpenCase={setCase} />
              )}
              {groups.upcoming.length > 0 && <MilestoneGroup title="Coming up" items={groups.upcoming} projectId={project.id} onOpenCase={setCase} />}
            </section>
          ) : (
            <div className={`${panelClass} flex items-center gap-2 text-sm font-semibold text-emerald-800`}>
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Every contract milestone is done or waived.
            </div>
          )}

          {groups.closed.length > 0 && (
            <CollapsibleSection title="Done or waived" hint={`${groups.closed.length} contract milestone${groups.closed.length === 1 ? "" : "s"}`}>
              <ul className="divide-y divide-slate-100">
                {groups.closed.map((m) => (
                  <MilestoneRow key={m.id} projectId={project.id} m={m} onOpenCase={setCase} />
                ))}
              </ul>
            </CollapsibleSection>
          )}

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1 text-xs text-slate-600">
            <AnchorLine anchors={data.anchors} />
            {canSeeCases && !hasCases && hasPermission("contracts:raise_default") && (
              <button type="button" className={linkAction} onClick={() => setRaising(true)}>
                <Gavel className="h-3.5 w-3.5" aria-hidden="true" /> Raise a default case
              </button>
            )}
          </div>
        </>
      )}

      {canSeeCases && hasCases && <DefaultCasesPanel projectId={project.id} onOpenCase={setCase} />}
      {raising && <RaiseDefaultCaseDialog projectId={project.id} onClose={() => setRaising(false)} onRaised={setCase} />}
      {caseId && <DefaultCaseModal projectId={project.id} caseId={caseId} onClose={() => setCase(null)} />}
    </div>
  );
}

const isClosed = (m: ContractMilestoneDto) => m.status === "DONE" || m.status === "WAIVED";
const needsAttention = (m: ContractMilestoneDto) => m.status === "OVERDUE" || m.status === "DUE" || (m.daysLeft !== null && m.daysLeft <= 7);

function groupMilestones(data: ProjectMilestonesDto | undefined, contractor: string) {
  const all = (data?.milestones ?? [])
    .filter((m) => !contractor || m.projectContractorId === null || m.projectContractorId === contractor)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const open = all.filter((m) => !isClosed(m));
  const byDue = (a: ContractMilestoneDto, b: ContractMilestoneDto) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.sortOrder - b.sortOrder;
  return {
    attention: open.filter(needsAttention).sort(byDue),
    upcoming: open.filter((m) => !needsAttention(m)).sort(byDue),
    closed: all.filter(isClosed),
  };
}

function MilestoneGroup({
  title,
  hint,
  items,
  projectId,
  onOpenCase,
}: {
  title: string;
  hint?: string;
  items: ContractMilestoneDto[];
  projectId: string;
  onOpenCase: (id: string) => void;
}) {
  const id = useId();
  return (
    <div aria-labelledby={id} role="group">
      <h2 id={id} className="flex flex-wrap items-baseline gap-x-2 text-sm font-bold text-slate-900">
        {title} <span className="font-normal tabular-nums text-slate-500">({items.length})</span>
        {hint && <span className="text-xs font-normal text-slate-500">{hint}</span>}
      </h2>
      <ul className="mt-1 divide-y divide-slate-100">
        {items.map((m) => (
          <MilestoneRow key={m.id} projectId={projectId} m={m} onOpenCase={onOpenCase} />
        ))}
      </ul>
    </div>
  );
}

function AnchorLine({ anchors }: { anchors: ProjectMilestonesDto["anchors"] }) {
  const parts = [
    anchors.contractAwardDate ? `contract award ${formatDateShort(anchors.contractAwardDate)}` : null,
    anchors.contractSignedDate ? `signing ${formatDateShort(anchors.contractSignedDate)}` : null,
    anchors.kickoffDate ? `kick-off ${formatDateShort(anchors.kickoffDate)}` : null,
  ].filter(Boolean);
  if (parts.length === 0) return <span>Due dates appear once the contract and kick-off dates are set.</span>;
  return <span>Due dates count from {parts.join(", ")}.</span>;
}

function StatusIcon({ m }: { m: ContractMilestoneDto }) {
  const cls = "mt-0.5 h-4 w-4 shrink-0";
  if (m.status === "DONE") return <CheckCircle2 className={`${cls} text-emerald-600`} aria-hidden="true" />;
  if (m.status === "WAIVED") return <Ban className={`${cls} text-slate-400`} aria-hidden="true" />;
  if (m.status === "OVERDUE") return <CircleAlert className={`${cls} text-rose-600`} aria-hidden="true" />;
  return <Circle className={`${cls} text-slate-300`} aria-hidden="true" />;
}

function MilestoneRow({ projectId, m, onOpenCase }: { projectId: string; m: ContractMilestoneDto; onOpenCase: (id: string) => void }) {
  const { hasPermission } = useAuth();
  const complete = useCompleteMilestoneMutation(projectId);
  const waive = useWaiveMilestoneMutation(projectId);
  const [mode, setMode] = useState<"idle" | "complete" | "waive" | "raise">("idle");
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const closed = isClosed(m);
  const manual = m.completionMode === "MANUAL";
  // R1e: "Contractor on site" is confirmed by an officer through the same complete action.
  const officerConfirmed = m.completionMode === "AUTO_CONTRACTOR_ON_SITE";
  const automatic = !manual && !officerConfirmed;
  const canComplete = !closed && (manual || officerConfirmed) && hasPermission("milestones:manage");
  const canWaive = !closed && hasPermission("milestones:waive");
  const canRaise = !closed && m.status === "OVERDUE" && Boolean(m.projectContractorId) && !m.openDefaultCaseId && hasPermission("contracts:raise_default");
  const missing = m.evidence.filter((e) => !e.documentId || (e.signOffRequired && !e.signed));
  const docLink = (e: ContractMilestoneDto["evidence"][number]) =>
    e.documentId ? `/app/projects/${projectId}/documents?documentId=${e.documentId}` : `/app/projects/${projectId}/documents?type=${encodeURIComponent(e.documentTypeCode)}`;

  const menu: RowMenuItem[] = [
    ...(canComplete && !m.readyToComplete
      ? [{ id: "complete", label: "Complete", onSelect: () => setMode("complete"), disabledReason: "Add the required documents first." }]
      : []),
    ...(canWaive ? [{ id: "waive", label: "Waive", onSelect: () => setMode("waive") }] : []),
    ...(canRaise ? [{ id: "raise", label: "Raise a default case", onSelect: () => setMode("raise") }] : []),
  ];

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-start gap-x-2 gap-y-2 sm:flex-nowrap">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-controls={detailsId}
          aria-label={`${expanded ? "Hide" : "Show"} details of ${m.label}`}
          className="-ml-1 rounded p-0.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
        >
          <ChevronRight className={`h-4 w-4 transition-transform ${expanded ? "rotate-90" : ""}`} aria-hidden="true" />
        </button>
        <StatusIcon m={m} />
        <div className="min-w-0 flex-1 basis-48">
          <p className="text-sm font-semibold text-slate-900">
            {m.label}
            {m.contractorName && <span className="font-normal text-slate-500"> · {m.contractorName}</span>}
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            {m.status === "DONE" ? (
              <>
                Done {m.completedAt ? formatDateShort(m.completedAt) : ""}
                {m.completedByName ? ` by ${m.completedByName}` : ""}
              </>
            ) : m.status === "WAIVED" ? (
              <>Waived: {m.waivedReason}</>
            ) : m.dueDate ? (
              <>
                Due {formatDateShort(m.dueDate)} · <DaysLeft daysLeft={m.daysLeft} />
                {automatic && " · completes automatically"}
              </>
            ) : (
              <>
                No date yet · {m.anchorLabel}
                {automatic && " · completes automatically"}
              </>
            )}
          </p>
          {!closed && needsAttention(m) && missing.length > 0 && (
            <p className="mt-0.5 text-xs text-amber-800">
              <span className="font-semibold">Needs </span>
              {missing.map((e, i) => (
                <React.Fragment key={e.documentTypeCode}>
                  {i > 0 && ", "}
                  <Link to={docLink(e)} className="underline decoration-amber-300 underline-offset-2 hover:decoration-amber-700">
                    {e.documentTypeName}
                    {e.documentId ? " (sign-off)" : ""}
                  </Link>
                </React.Fragment>
              ))}
            </p>
          )}
          {m.openDefaultCaseId && (
            <button type="button" onClick={() => onOpenCase(m.openDefaultCaseId!)} className="mt-0.5 text-xs font-semibold text-rose-700 hover:underline">
              Open default case
            </button>
          )}
        </div>
        {mode === "idle" && (
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            {canComplete && m.readyToComplete && (
              <button type="button" className={primaryButton} onClick={() => setMode("complete")}>
                Complete
              </button>
            )}
            {menu.length > 0 && <RowActionsMenu label={`More actions for ${m.label}`} items={menu} />}
          </div>
        )}
      </div>

      <div id={detailsId} hidden={!expanded} className="ml-12 mt-2 rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-700">
        <dl className="grid gap-x-4 gap-y-1.5 sm:grid-cols-[8rem_1fr]">
          <dt className="text-slate-500">Due</dt>
          <dd>
            {m.anchorLabel}
            {m.dueDate ? ` (${formatDateShort(m.dueDate)})` : ""}
          </dd>
          <dt className="text-slate-500">Completed by</dt>
          <dd>
            {officerConfirmed
              ? "An officer confirms it"
              : automatic
                ? `The platform, when: ${MILESTONE_COMPLETION_MODE_META[m.completionMode].label.toLowerCase()}`
                : "Staff mark it complete"}
          </dd>
          {m.responsibleRoleName && (
            <>
              <dt className="text-slate-500">Responsible</dt>
              <dd>{m.responsibleRoleName}</dd>
            </>
          )}
          {m.description && (
            <>
              <dt className="text-slate-500">About</dt>
              <dd>{m.description}</dd>
            </>
          )}
          {m.evidence.length > 0 && (
            <>
              <dt className="text-slate-500">Documents</dt>
              <dd>
                <ul className="space-y-0.5">
                  {m.evidence.map((e) => {
                    const ok = Boolean(e.documentId) && (!e.signOffRequired || e.signed);
                    return (
                      <li key={e.documentTypeCode} className="flex items-center gap-1.5">
                        {ok ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                        ) : (
                          <CircleDashed className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
                        )}
                        <Link to={docLink(e)} className="hover:underline">
                          {e.documentTitle ?? e.documentTypeName}
                        </Link>
                        <span className="text-slate-500">{ok ? "" : !e.documentId ? "· not in the register" : "· not signed off"}</span>
                      </li>
                    );
                  })}
                </ul>
              </dd>
            </>
          )}
          {m.completedNotes && (
            <>
              <dt className="text-slate-500">Note</dt>
              <dd>{m.completedNotes}</dd>
            </>
          )}
        </dl>
      </div>

      {(mode === "complete" || mode === "waive") && (
        <MilestoneActionForm
          key={mode}
          mode={mode}
          pending={complete.isPending || waive.isPending}
          onCancel={() => setMode("idle")}
          onSubmit={(text) =>
            mode === "complete"
              ? complete.mutate({ milestoneId: m.id, notes: text || null }, { onSuccess: () => setMode("idle") })
              : waive.mutate({ milestoneId: m.id, reason: text }, { onSuccess: () => setMode("idle") })
          }
        />
      )}

      {mode === "raise" && (
        <RaiseDefaultCaseDialog
          projectId={projectId}
          defaultContractorId={m.projectContractorId ?? undefined}
          defaultMilestoneId={m.id}
          onClose={() => setMode("idle")}
          onRaised={onOpenCase}
        />
      )}
    </li>
  );
}

const CompleteMilestoneFormSchema = z.object({ text: z.string().trim().max(1000, "Notes are too long (at most 1000 characters)") });
const WaiveMilestoneFormSchema = z.object({ text: WaiveMilestoneRequestSchema.shape.reason });

/** Inline notes (complete) or reason (waive, required) for one milestone. */
function MilestoneActionForm({
  mode,
  pending,
  onSubmit,
  onCancel,
}: {
  mode: "complete" | "waive";
  pending: boolean;
  onSubmit: (text: string) => void;
  onCancel: () => void;
}) {
  const form = useZodForm(mode === "complete" ? CompleteMilestoneFormSchema : WaiveMilestoneFormSchema, { defaultValues: { text: "" } });
  return (
    <form onSubmit={form.handleSubmit((v) => onSubmit(v.text))} noValidate className="ml-12 mt-2 space-y-2">
      <input
        className={`${smallInput} ${invalidClass(form, "text")}`}
        maxLength={1000}
        placeholder={mode === "complete" ? "Notes (optional)" : "Why the milestone is waived (required)"}
        aria-label={mode === "complete" ? "Notes" : "Reason"}
        {...form.register("text")}
        {...fieldA11y(form, "text")}
      />
      <FieldError form={form} name="text" />
      <div className="flex items-start gap-2">
        <SubmitButton form={form} pending={pending} className={primaryButton} hint="Say why the milestone is waived (at least 5 characters).">
          {mode === "complete" ? "Mark complete" : "Waive milestone"}
        </SubmitButton>
        <button type="button" className={secondaryButton} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

