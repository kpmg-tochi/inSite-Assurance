import React from "react";

/**
 * Cycle tab clean-up (2026-11-29): the head of every project cycle stage page (Kick-off &
 * mobilisation, BoQ & work phases, Completion & handover). One white card with a few figures side by
 * side: each says where one part of the stage stands, so the tabs below only hold the detail. The
 * optional last column carries the page's tools (BoQ & work phases).
 */

export function StageSummary({
  label,
  columns,
  actions,
  footer,
  children,
}: {
  /** Accessible name of the summary ("Kick-off and mobilisation summary"). */
  label: string;
  /** Number of figures, for the grid (2–4). */
  columns: 2 | 3 | 4;
  actions?: React.ReactNode;
  /** One short line under the figures (e.g. "View only"). */
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const cols = actions ? columns + 1 : columns;
  const grid: Record<number, string> = {
    2: "sm:grid-cols-2",
    3: "sm:grid-cols-2 lg:grid-cols-3",
    4: "sm:grid-cols-2 xl:grid-cols-4",
    5: "sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_1fr_auto]",
  };
  const withActions: Record<number, string> = {
    3: "sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto]",
    4: "sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_auto]",
  };
  return (
    <section aria-label={label} className="rounded-2xl border border-slate-200/80 bg-white shadow-sm">
      <div className={`grid gap-x-6 gap-y-5 px-5 py-4 ${actions ? (withActions[cols] ?? grid[cols]) : grid[cols]}`}>
        {children}
        {actions && <div className="flex flex-wrap items-start gap-2 sm:col-span-2 lg:col-span-1 lg:flex-col lg:items-stretch">{actions}</div>}
      </div>
      {footer && <div className="flex items-center gap-1.5 border-t border-slate-100 px-5 py-2 text-[11px] text-slate-600">{footer}</div>}
    </section>
  );
}

export type FigureTone = "default" | "good" | "warn" | "bad" | "muted";

const VALUE_TONE: Record<FigureTone, string> = {
  default: "text-slate-900",
  good: "text-emerald-800",
  warn: "text-amber-800",
  bad: "text-rose-700",
  muted: "text-slate-500",
};

/** One figure: a small label, the state in a few words, then at most two short notes. */
export function StageFigure({
  label,
  value,
  tone = "default",
  children,
}: {
  label: string;
  value: React.ReactNode;
  tone?: FigureTone;
  children?: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-slate-600">{label}</p>
      <p className={`mt-0.5 text-xl font-bold tracking-tight tabular-nums ${VALUE_TONE[tone]}`}>{value}</p>
      {children && <div className="mt-1 space-y-1 text-xs text-slate-600">{children}</div>}
    </div>
  );
}
