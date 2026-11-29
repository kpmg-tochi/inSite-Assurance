import React, { useState } from "react";
import { CheckCircle2, ChevronRight, Circle, MinusCircle } from "lucide-react";
import {
  WaiveClosureItemRequestSchema,
  type ClosureChecklistItemDto,
  type ClosureChecklistList,
  type ProjectClosureChecklistDto,
} from "@insite/shared";
import { z } from "zod";
import { FieldError, canSubmit, fieldA11y, invalidClass, useZodForm } from "../../lib/forms";
import { ModalActions, ModalShell, inputClass } from "../common/ModalShell";
import { useCompleteClosureItemMutation, useWaiveClosureItemMutation } from "../../mutations/closure/useClosureMutations";
import { primaryAction, secondaryAction } from "./closureUi";

const GATES: { id: ClosureChecklistList; title: string }[] = [
  { id: "BEFORE_CLOSE", title: "Before closing" },
  { id: "BEFORE_ARCHIVE", title: "Before archiving" },
];

/**
 * Phase 15: the closure checklist with live evaluation and the manual actions.
 *
 * Cycle tab clean-up (2026-11-29): grouped by the gate an item holds (before closing, before
 * archiving), because that is what decides the next step; open items first, done and waived items
 * folded under "n done". Who completes an item shows in its row: the platform's items have no button,
 * a person's have Mark done / Waive, audit's has Sign off. The gate counts are in the stage summary.
 */
export function ClosureChecklistPanel({ projectId, checklist }: { projectId: string; checklist: ProjectClosureChecklistDto }) {
  const lists: Record<ClosureChecklistList, ClosureChecklistItemDto[]> = { BEFORE_CLOSE: checklist.beforeClose, BEFORE_ARCHIVE: checklist.beforeArchive };
  if (checklist.beforeClose.length + checklist.beforeArchive.length === 0) {
    return <p className="text-xs text-slate-600">This project's type has no closure checklist.</p>;
  }
  return (
    <div className="space-y-5">
      {GATES.map((g) => {
        const items = lists[g.id];
        if (items.length === 0) return null;
        const open = items.filter((i) => i.status === "PENDING");
        const closed = items.filter((i) => i.status !== "PENDING");
        return (
          <div key={g.id}>
            <h3 className="flex flex-wrap items-baseline gap-x-2 text-sm font-bold text-slate-900">
              {g.title}
              <span className={`text-xs font-normal ${open.length === 0 ? "text-emerald-800" : "text-slate-600"}`}>
                {open.length === 0 ? "All done" : `${closed.length} of ${items.length} done`}
              </span>
            </h3>
            {open.length > 0 && (
              <ul className="mt-1 divide-y divide-slate-100">
                {open.map((item) => (
                  <ItemRow key={`${item.list}-${item.key}`} projectId={projectId} item={item} />
                ))}
              </ul>
            )}
            {closed.length > 0 && (
              <details className="group mt-1">
                <summary className="flex cursor-pointer list-none items-center gap-1.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary [&::-webkit-details-marker]:hidden">
                  <ChevronRight className="h-4 w-4 transition-transform group-open:rotate-90" aria-hidden="true" />
                  {closed.length} done or waived
                </summary>
                <ul className="divide-y divide-slate-100 pl-5">
                  {closed.map((item) => (
                    <ItemRow key={`${item.list}-${item.key}`} projectId={projectId} item={item} />
                  ))}
                </ul>
              </details>
            )}
          </div>
        );
      })}
    </div>
  );
}

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "");

function ItemRow({ projectId, item }: { projectId: string; item: ClosureChecklistItemDto }) {
  const [modal, setModal] = useState<"complete" | "waive" | null>(null);
  const Icon = item.status === "DONE" ? CheckCircle2 : item.status === "WAIVED" ? MinusCircle : Circle;
  const color = item.status === "DONE" ? "text-emerald-600" : item.status === "WAIVED" ? "text-sky-700" : "text-slate-400";
  const stateWord = item.status === "DONE" ? "Done" : item.status === "WAIVED" ? "Waived" : "Open";
  return (
    <li className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <div className="flex min-w-0 items-start gap-2.5">
        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${color}`} aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-900">
            <span className="sr-only">{stateWord}: </span>
            {item.label}
          </p>
          {item.status === "WAIVED" ? (
            <p className="text-[11px] text-sky-900">
              Waived by {item.completedByName ?? "—"}: {item.waivedReason}
            </p>
          ) : item.status === "DONE" && item.completedAt ? (
            <p className="text-[11px] text-slate-600">
              Done {fmt(item.completedAt)}
              {item.completedByName ? ` by ${item.completedByName}` : ""}
              {item.notes && !item.automatic ? `: ${item.notes}` : ""}
            </p>
          ) : (
            <p className="text-[11px] text-slate-600">
              {item.detail}
              {item.automatic && item.kind !== "AUDIT_SIGNOFF" ? `${item.detail ? " · " : ""}ticked automatically` : ""}
            </p>
          )}
        </div>
      </div>
      {(item.canComplete || item.canWaive) && (
        <div className="flex shrink-0 gap-2 pl-6 sm:pl-0">
          {item.canWaive && (
            <button type="button" onClick={() => setModal("waive")} className={secondaryAction}>
              Waive
            </button>
          )}
          {item.canComplete && (
            <button type="button" onClick={() => setModal("complete")} className={primaryAction}>
              {item.kind === "AUDIT_SIGNOFF" ? "Sign off" : "Mark done"}
            </button>
          )}
        </div>
      )}
      {modal && <ItemModal projectId={projectId} item={item} mode={modal} onClose={() => setModal(null)} />}
    </li>
  );
}

/** Waive: WaiveClosureItemRequestSchema (a reason of at least 5 characters). Mark done: optional notes. */
const ItemFormSchema = z
  .object({
    mode: z.enum(["complete", "waive"]),
    text: z.string().trim().max(1000, "Too long (at most 1000 characters)"),
  })
  .superRefine((v, ctx) => {
    if (v.mode !== "waive") return;
    const reason = WaiveClosureItemRequestSchema.shape.reason.safeParse(v.text);
    if (!reason.success) ctx.addIssue({ code: "custom", path: ["text"], message: `${reason.error.issues[0]?.message ?? "Say why the item is waived"} (at least 5 characters)` });
  });

function ItemModal({ projectId, item, mode, onClose }: { projectId: string; item: ClosureChecklistItemDto; mode: "complete" | "waive"; onClose: () => void }) {
  const complete = useCompleteClosureItemMutation(projectId);
  const waive = useWaiveClosureItemMutation(projectId);
  const form = useZodForm(ItemFormSchema, { defaultValues: { mode, text: "" } });
  const pending = complete.isPending || waive.isPending;
  return (
    <ModalShell title={mode === "waive" ? `Waive "${item.label}"` : item.kind === "AUDIT_SIGNOFF" ? "Audit sign-off" : `Mark "${item.label}" done`} onClose={onClose} maxWidth="max-w-md">
      <form
        className="space-y-3 p-5"
        noValidate
        onSubmit={form.handleSubmit(({ text }) => {
          if (mode === "waive") waive.mutate({ list: item.list, itemKey: item.key, reason: text }, { onSuccess: onClose });
          else complete.mutate({ list: item.list, itemKey: item.key, notes: text || null }, { onSuccess: onClose });
        })}
      >
        <textarea
          rows={3}
          className={`${inputClass} ${invalidClass(form, "text")}`}
          aria-label={mode === "waive" ? "Reason for waiving" : "Notes"}
          placeholder={mode === "waive" ? "Why is it waived? (recorded in the audit ledger)" : "Notes (optional)"}
          maxLength={1000}
          {...form.register("text")}
          {...fieldA11y(form, "text")}
        />
        <FieldError form={form} name="text" />
        <ModalActions
          onCancel={onClose}
          submitLabel={mode === "waive" ? "Waive item" : item.kind === "AUDIT_SIGNOFF" ? "Sign off" : "Mark done"}
          pendingLabel="Saving…"
          isPending={pending}
          disabled={!canSubmit(form, { pending })}
        />
      </form>
    </ModalShell>
  );
}
