import { useMemo, type ReactNode } from "react";
import { CheckCircle2, TrendingDown, TrendingUp, TriangleAlert } from "lucide-react";
import type { OverviewProgressCurve } from "@insite/shared";
import { CHART_COLORS, GRID_LINE, LABEL_TEXT, chartOptions, tooltipHtml, usePrefersReducedMotion } from "./chartTheme";
import { ChartEmpty, ChartPanel, type LegendItem } from "./ChartPanel";
import { LazyChart } from "./LazyChart";
import { fmtDay, fmtMonth, fmtPct } from "../overviewFormat";

const HEIGHT = 240;
/** Payments more than this many points ahead of the work done read as a warning (the alert rule's default is 15). */
const SPEND_AHEAD_WARN = 5;

interface SeriesDef {
  key: "plannedPct" | "actualPct" | "paidPct";
  name: string;
  color: string;
  dashed: boolean;
}

function KeyMark({ item }: { item: LegendItem }) {
  return (
    <svg width="16" height="6" viewBox="0 0 16 6" className="shrink-0" aria-hidden="true">
      <line x1="1" y1="3" x2="15" y2="3" stroke={item.color} strokeWidth="2.5" strokeLinecap="round" strokeDasharray={item.kind === "dash" ? "4 3" : undefined} />
    </svg>
  );
}

/** One headline figure; its key mark doubles as the chart's legend. */
function Figure({ mark, label, value, note }: { mark: LegendItem; label: string; value: string; note?: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
        <KeyMark item={mark} />
        {label}
      </p>
      <p className="mt-0.5 text-xl font-bold tracking-tight tabular-nums text-slate-900">{value}</p>
      {note && <div className="mt-0.5 text-xs">{note}</div>}
    </div>
  );
}

/** "On plan", "3.2 pts behind plan", "1.5 pts ahead of plan": an icon and words, never colour alone. */
function PlanVerdict({ actual, planned }: { actual: number; planned: number }) {
  const gap = Math.round((actual - planned) * 10) / 10;
  if (Math.abs(gap) < 0.5)
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-emerald-800">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> On plan
      </span>
    );
  const behind = gap < 0;
  const Icon = behind ? TrendingDown : TrendingUp;
  return (
    <span className={`inline-flex items-center gap-1 font-semibold ${behind ? "text-rose-700" : "text-emerald-800"}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {Math.abs(gap).toFixed(1)} pts {behind ? "behind" : "ahead of"} plan
    </span>
  );
}

/** Paid against work done: payments well ahead of progress are the risk worth flagging. */
function SpendVerdict({ paid, actual }: { paid: number; actual: number }) {
  const gap = Math.round(paid - actual);
  if (gap > SPEND_AHEAD_WARN)
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
        <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" /> {gap} pts ahead of work done
      </span>
    );
  return <span className="text-slate-600">{gap >= -2 ? "In step with work done" : `${Math.abs(gap)} pts behind work done`}</span>;
}

/**
 * "Progress and payments over time".
 *
 * Overview rework (2026-11-29): the answer first, the curve second. Three headline figures (actual %
 * complete, % planned to date with the gap to plan, % paid with how it compares to the work done),
 * whose key marks are the legend; then one % axis (0–100) by month: actual as a filled area, planned
 * as a dashed reference line, paid as a line, and a "Today" line. One tooltip for every series at the
 * hovered month; "View as table" for the values.
 */
export function ProgressCurveChart({ curve, today, className }: { curve: OverviewProgressCurve; today: string; className?: string }) {
  const reducedMotion = usePrefersReducedMotion();
  const points = curve.points;
  const basisWord = curve.paidBasis === "BUDGET" ? "budget" : "contract sum";

  const defs = useMemo<SeriesDef[]>(() => {
    const out: SeriesDef[] = [];
    if (points.some((p) => p.plannedPct !== null)) out.push({ key: "plannedPct", name: "Planned", color: CHART_COLORS.reference, dashed: true });
    out.push({ key: "actualPct", name: "Complete", color: CHART_COLORS.green, dashed: false });
    if (curve.paidBasis !== null) out.push({ key: "paidPct", name: `Paid (% of ${basisWord})`, color: CHART_COLORS.amber, dashed: false });
    return out;
  }, [points, curve.paidBasis, basisWord]);

  const multiYear = points.length > 0 && points[0].month.slice(0, 4) !== points[points.length - 1].month.slice(0, 4);
  const categories = useMemo(
    () => points.map((p) => (multiYear || points.length > 12 ? `${fmtMonth(p.month)} '${p.month.slice(2, 4)}` : fmtMonth(p.month))),
    [points, multiYear],
  );
  const todayIndex = points.findIndex((p) => p.date === today);

  const { series, options } = useMemo(() => {
    const series = defs.map((d) => ({
      name: d.name,
      type: d.key === "actualPct" ? "area" : "line",
      data: points.map((p) => p[d.key]),
    }));

    const options = chartOptions(reducedMotion, {
      chart: { type: "line" },
      colors: defs.map((d) => d.color),
      stroke: { width: defs.map((d) => (d.key === "actualPct" ? 2.5 : 2)), curve: "straight", lineCap: "round", dashArray: defs.map((d) => (d.dashed ? 5 : 0)) },
      fill: {
        type: defs.map((d) => (d.key === "actualPct" ? "gradient" : "solid")),
        gradient: { shade: "light", type: "vertical", shadeIntensity: 0, opacityFrom: 0.24, opacityTo: 0.03, stops: [0, 100] },
      },
      markers: { size: points.length === 1 ? 4 : 0, strokeColors: "#ffffff", strokeWidth: 2, hover: { size: 5 } },
      grid: { xaxis: { lines: { show: false } }, yaxis: { lines: { show: true } } },
      xaxis: {
        type: "category",
        categories,
        tickPlacement: "on",
        labels: { rotate: 0, hideOverlappingLabels: true, trim: false, style: { fontSize: "11px" } },
        axisBorder: { show: true, color: GRID_LINE },
        axisTicks: { show: false },
        crosshairs: { show: true, stroke: { color: "#94a3b8", width: 1, dashArray: 0 } },
        tooltip: { enabled: false },
      },
      yaxis: { min: 0, max: 100, tickAmount: 4, labels: { formatter: (v: number) => `${Math.round(v)}%`, style: { fontSize: "11px" } } },
      annotations: {
        xaxis:
          todayIndex >= 0 && points.length > 1
            ? [
                {
                  x: categories[todayIndex],
                  borderColor: "#64748b",
                  strokeDashArray: 0,
                  label: {
                    text: "Today",
                    orientation: "horizontal",
                    position: "top",
                    // At the last month the label would run off the plot: anchor it to the line's left.
                    textAnchor: todayIndex === points.length - 1 ? "end" : "middle",
                    borderWidth: 0,
                    offsetY: -4,
                    style: { background: "#ffffff", color: LABEL_TEXT, fontSize: "11px", fontWeight: 600 },
                  },
                },
              ]
            : [],
      },
      tooltip: {
        shared: true,
        intersect: false,
        custom: ({ dataPointIndex }: { dataPointIndex: number }) => {
          const p = points[dataPointIndex];
          if (!p) return "";
          const heading = p.date === today ? `Today, ${fmtDay(p.date)}` : `End of ${fmtMonth(p.month, true)}`;
          return tooltipHtml(
            heading,
            defs.map((d) => ({ color: d.color, dashed: d.dashed, value: p[d.key] === null ? "–" : fmtPct(p[d.key]), label: d.name })),
          );
        },
      },
    });
    return { series, options };
  }, [defs, points, categories, todayIndex, today, reducedMotion]);

  const lastPaid = [...points].reverse().find((p) => p.paidPct !== null)?.paidPct ?? null;
  const mark = (key: SeriesDef["key"]): LegendItem => {
    const d = defs.find((x) => x.key === key);
    return { label: d?.name ?? "", color: d?.color ?? CHART_COLORS.reference, kind: d?.dashed ? "dash" : "line" };
  };

  const summaryParts = [`${fmtPct(curve.currentPct)} complete today`];
  if (curve.plannedTodayPct !== null) summaryParts.push(`planned to date ${fmtPct(curve.plannedTodayPct)}`);
  if (curve.paidBasis !== null) summaryParts.push(`paid ${fmtPct(lastPaid ?? 0)} of the ${basisWord}`);

  return (
    <ChartPanel
      className={className}
      title="Progress and payments over time"
      subtitle={
        curve.paidBasis === null
          ? "How much is built against the plan, month by month (from accepted monitoring reports)."
          : `How much is built against the plan, and how much of the ${basisWord} is paid, month by month.`
      }
      legend={
        points.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 border-b border-slate-100 pb-4 sm:grid-cols-3">
            <Figure mark={mark("actualPct")} label="Complete" value={fmtPct(curve.currentPct)} note={<span className="text-slate-600">From accepted monitoring reports</span>} />
            {curve.plannedTodayPct !== null && (
              <Figure
                mark={mark("plannedPct")}
                label="Planned to date"
                value={fmtPct(curve.plannedTodayPct)}
                note={<PlanVerdict actual={curve.currentPct} planned={curve.plannedTodayPct} />}
              />
            )}
            {curve.paidBasis !== null && (
              <Figure
                mark={mark("paidPct")}
                label={`Paid, % of ${basisWord}`}
                value={fmtPct(lastPaid ?? 0)}
                note={<SpendVerdict paid={lastPaid ?? 0} actual={curve.currentPct} />}
              />
            )}
          </div>
        ) : null
      }
      table={{
        caption: "Progress and payments by month",
        columns: ["Month", ...defs.map((d) => d.name)],
        rows: points.map((p) => [fmtMonth(p.month, true) + (p.date === today ? " (to today)" : ""), ...defs.map((d) => fmtPct(p[d.key]))]),
      }}
    >
      {points.length === 0 ? (
        <ChartEmpty height={HEIGHT - 40}>No progress to plot yet. The curve starts once the project has work phases or accepted monitoring reports.</ChartEmpty>
      ) : (
        <LazyChart
          type="line"
          series={series}
          options={options}
          height={HEIGHT}
          summary={`Chart of progress and payments by month${multiYear ? "" : ` in ${points[0].month.slice(0, 4)}`}: ${summaryParts.join(", ")}.`}
        />
      )}
    </ChartPanel>
  );
}
