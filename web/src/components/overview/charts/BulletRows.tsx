import type { ReactNode } from "react";
import { CHART_COLORS } from "./chartTheme";
import { fmtPct } from "../overviewFormat";

/**
 * Overview rework (2026-11-29): a bullet list drawn in HTML. One row per thing measured (a facility
 * type, a facility unit, a site): its name and a short line of facts on the left, then a bar of %
 * complete with a dark tick at the % planned to date, then the % in words. Every value is printed, so
 * nothing rests on the bar or its colour; the tick's value is in the row's accessible text and in
 * the panel's "View as table".
 */

export interface BulletRow {
  key: string;
  /** Optional mark before the name (the site's number, matching its map pin). */
  lead?: ReactNode;
  title: ReactNode;
  /** Plain-text name for the accessible description. */
  titleText: string;
  /** One short line of facts under the name (quantity, site, state). */
  meta?: ReactNode;
  /** % complete; null when there is nothing to measure yet (no BoQ lines). */
  progressPct: number | null;
  /** % planned to date; null without planned dates. */
  plannedPct: number | null;
  /** Right-hand state (a site status). */
  status?: ReactNode;
}

const clamp = (v: number) => Math.min(100, Math.max(0, v));

export function BulletBar({ progressPct, plannedPct }: { progressPct: number | null; plannedPct: number | null }) {
  return (
    <span className="relative block h-2.5 w-full rounded-full bg-slate-100" aria-hidden="true">
      {progressPct !== null && progressPct > 0 && (
        <span
          className="absolute inset-y-0 left-0 rounded-full"
          style={{ width: `max(${clamp(progressPct)}%, 6px)`, background: CHART_COLORS.green }}
        />
      )}
      {plannedPct !== null && (
        <span
          className="absolute -top-[3px] h-4 w-[3px] -translate-x-1/2 rounded-full ring-2 ring-white"
          style={{ left: `${clamp(plannedPct)}%`, background: CHART_COLORS.reference }}
        />
      )}
    </span>
  );
}

export function BulletRows({ rows, label }: { rows: BulletRow[]; label: string }) {
  const hasStatus = rows.some((r) => r.status);
  return (
    <ul aria-label={label} className="divide-y divide-slate-100">
      {rows.map((r) => (
        <li
          key={r.key}
          className={`grid grid-cols-[minmax(0,1fr)_3.25rem] items-center gap-x-4 gap-y-2 py-3 first:pt-1 last:pb-1 ${
            hasStatus
              ? "sm:grid-cols-[minmax(0,1fr)_minmax(8rem,1fr)_3.25rem_7rem]"
              : "sm:grid-cols-[minmax(0,1fr)_minmax(8rem,1fr)_3.25rem]"
          }`}
        >
          <div className="col-span-2 flex min-w-0 items-start gap-2.5 sm:col-span-1">
            {r.lead}
            <div className="min-w-0">
              <p className="text-sm font-medium leading-snug text-slate-900">
                {r.title}
              </p>
              {r.meta && <p className="mt-0.5 text-xs text-slate-600">{r.meta}</p>}
            </div>
          </div>
          <div className="min-w-0">
            <BulletBar progressPct={r.progressPct} plannedPct={r.plannedPct} />
            <span className="sr-only">
              {r.progressPct === null ? "No BoQ lines yet" : `${fmtPct(r.progressPct, 0)} complete`}
              {r.plannedPct !== null ? `, planned to date ${fmtPct(r.plannedPct, 0)}` : ""}
            </span>
          </div>
          <span className="text-right text-sm font-semibold tabular-nums text-slate-900" aria-hidden="true">
            {r.progressPct === null ? "–" : fmtPct(r.progressPct, 0)}
          </span>
          {hasStatus && <div className="col-span-2 sm:col-span-1">{r.status}</div>}
        </li>
      ))}
    </ul>
  );
}
