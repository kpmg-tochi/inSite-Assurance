import React, { useMemo, useState } from "react";
import { AlertTriangle, CalendarDays, Check } from "lucide-react";
import { NEEDS_OPEN_PROPOSAL_STATUSES, NEEDS_STAGE_ORDER, deadlineState, type NeedsCycleDto } from "@insite/shared";
import { formatDateShort } from "../../lib/formatters";
import { ModalShell } from "../common/ModalShell";
import { DEADLINE_PASSED_META, DEADLINE_STATE_META, todayInTenant } from "./needsUi";

/**
 * Needs pipeline wave 2: the cycle's calendar (stage deadlines, chain steps, extra dates). A past
 * date reads "Overdue" only while proposed projects are still at that stage or an earlier one;
 * otherwise "Passed".
 *
 * Cycle timeline (2026-11-29): the sideways strip on the Needs assessment page is replaced by a
 * button next to the cycle picker ("Cycle timeline", with the overdue count or the next date) that
 * opens a modal with the dates as a vertical timeline, drawn like the project stage bar on the
 * Overview: a line with one checkpoint per date (passed: filled with a tick; overdue: red with a
 * warning sign; the next date: a ring; later dates: an outline) and a "Today" mark between the past
 * and the future. Every state is also said in words.
 */

type Point = "PASSED" | "OVERDUE" | "NEXT" | "LATER";

interface TimelineItem {
  key: string;
  label: string;
  date: string;
  point: Point;
  meta: { label: string; icon: React.ComponentType<{ className?: string }>; cls: string };
}

function useTimeline(cycle: NeedsCycleDto) {
  const today = todayInTenant();
  const items = useMemo<TimelineItem[]>(() => {
    const openAtOrBefore = (stage: NonNullable<NeedsCycleDto["deadlines"][number]["stage"]>) =>
      cycle.counts.some(
        (c) => c.count > 0 && NEEDS_OPEN_PROPOSAL_STATUSES.includes(c.status) && NEEDS_STAGE_ORDER.indexOf(c.stage) <= NEEDS_STAGE_ORDER.indexOf(stage)
      );
    let nextSeen = false;
    return cycle.deadlines.map((d) => {
      const state = deadlineState(d.date, today);
      const passed = state === "OVERDUE" && (d.stage === null || cycle.status !== "OPEN" || !openAtOrBefore(d.stage));
      const meta = passed ? DEADLINE_PASSED_META : DEADLINE_STATE_META[state];
      const isPast = d.date < today;
      let point: Point;
      if (isPast) point = passed ? "PASSED" : "OVERDUE";
      else if (!nextSeen) {
        point = "NEXT";
        nextSeen = true;
      } else point = "LATER";
      return { key: d.key, label: d.label, date: d.date, point, meta };
    });
  }, [cycle, today]);
  return { items, today };
}

/** The trigger next to the cycle picker, and the timeline modal it opens. */
export function CycleTimelineButton({ cycle, title }: { cycle: NeedsCycleDto; title: string }) {
  const [open, setOpen] = useState(false);
  const { items, today } = useTimeline(cycle);
  if (items.length === 0) return null;

  const overdue = items.filter((i) => i.point === "OVERDUE").length;
  const next = items.find((i) => i.point === "NEXT") ?? null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-1"
      >
        <CalendarDays className="h-4 w-4 text-brand-primary" aria-hidden="true" />
        Cycle timeline
        {overdue > 0 ? (
          <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            {overdue} overdue
          </span>
        ) : next ? (
          <span className="font-normal text-slate-600">
            Next: {next.label}, {formatDateShort(next.date)}
          </span>
        ) : null}
      </button>
      {open && (
        <ModalShell title="Cycle timeline" subtitle={title} onClose={() => setOpen(false)} maxWidth="max-w-lg">
          <div className="px-6 py-5">
            <CycleTimeline items={items} today={today} />
          </div>
        </ModalShell>
      )}
    </>
  );
}

const POINT_TEXT: Record<Point, string> = { PASSED: "Passed", OVERDUE: "Overdue", NEXT: "Next date", LATER: "Later" };

function Checkpoint({ point }: { point: Point }) {
  // Every checkpoint sits in the same 28px box, so the line meets each centre.
  return (
    <span className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center">
      {point === "PASSED" && (
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-primary text-white">
          <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
        </span>
      )}
      {point === "OVERDUE" && (
        <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-rose-600 bg-white text-rose-600">
          <AlertTriangle className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" />
        </span>
      )}
      {point === "NEXT" && (
        <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-brand-primary bg-white ring-4 ring-brand-primary/15">
          <span className="h-3 w-3 rounded-full bg-brand-primary" />
        </span>
      )}
      {point === "LATER" && <span className="h-6 w-6 rounded-full border-2 border-slate-300 bg-white" />}
    </span>
  );
}

function CycleTimeline({ items, today }: { items: TimelineItem[]; today: string }) {
  const todayIndex = items.findIndex((i) => i.point === "NEXT" || i.point === "LATER");
  const rows: Array<{ kind: "item"; item: TimelineItem } | { kind: "today" }> = [];
  items.forEach((item, i) => {
    if (i === todayIndex) rows.push({ kind: "today" });
    rows.push({ kind: "item", item });
  });
  if (todayIndex === -1) rows.push({ kind: "today" });

  return (
    <ol aria-label="Cycle dates" className="relative">
      {rows.map((row, i) => {
        const last = i === rows.length - 1;
        // The line below a row is green while it runs between dates already behind us (up to Today).
        const lineDone = row.kind === "item" && row.item.point !== "NEXT" && row.item.point !== "LATER";
        const line = !last && (
          <span
            aria-hidden="true"
            className={`absolute left-[13px] top-7 bottom-0 w-0.5 ${lineDone ? "bg-brand-primary" : "bg-slate-200"}`}
          />
        );

        if (row.kind === "today") {
          return (
            <li key="today" className="relative flex items-center gap-3 pb-5">
              {line}
              <span className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center" aria-hidden="true">
                <span className="h-2.5 w-2.5 rounded-full bg-brand-primary ring-4 ring-white" />
              </span>
              <span className="rounded-full bg-brand-primary px-2 py-0.5 text-[11px] font-bold text-white">Today, {formatDateShort(today)}</span>
            </li>
          );
        }

        const { item } = row;
        const Icon = item.meta.icon;
        const muted = item.point === "PASSED";
        return (
          <li key={item.key} aria-current={item.point === "NEXT" ? "step" : undefined} className={`relative flex items-start gap-3 ${last ? "" : "pb-5"}`}>
            {line}
            <Checkpoint point={item.point} />
            <div className="min-w-0 pt-0.5">
              <p className={`text-sm font-semibold leading-snug ${item.point === "NEXT" ? "text-brand-primary" : muted ? "text-slate-700" : "text-slate-900"}`}>
                <span className="sr-only">{POINT_TEXT[item.point]}: </span>
                {item.label}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs">
                <span className="tabular-nums text-slate-600">{formatDateShort(item.date)}</span>
                <span className={`inline-flex items-center gap-1 font-semibold ${item.meta.cls}`}>
                  <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
                  {item.meta.label}
                </span>
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
