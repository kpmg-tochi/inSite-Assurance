import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { TriangleAlert } from "lucide-react";
import type { OverviewUnitProgress } from "@insite/shared";
import { CHART_COLORS } from "./chartTheme";
import { ChartEmpty, ChartLegend, ChartPanel, SegmentedControl } from "./ChartPanel";
import { BulletRows, type BulletRow } from "./BulletRows";
import { fmtPct, plural } from "../overviewFormat";

const COLLAPSED_ROWS = 10;

type View = "facility" | "unit";

/** Budget-weighted % from units (a plain mean when the units carry no amount); null when none has a value. */
export function weightedUnits(units: OverviewUnitProgress[], pick: (u: OverviewUnitProgress) => number | null): number | null {
  const withValue = units.filter((u) => pick(u) !== null);
  if (withValue.length === 0) return null;
  const total = withValue.reduce((s, u) => s + Math.max(0, u.amountNgn), 0);
  const value =
    total > 0
      ? withValue.reduce((s, u) => s + (pick(u) as number) * Math.max(0, u.amountNgn), 0) / total
      : withValue.reduce((s, u) => s + (pick(u) as number), 0) / withValue.length;
  return Math.round(value * 10) / 10;
}

const qty = (n: number) => (Number.isInteger(n) ? n.toLocaleString("en-GB") : n.toLocaleString("en-GB", { maximumFractionDigits: 2 }));

/** "120 nr" when every unit of the type is a supply unit in the same unit of measure, else "3 units". */
function quantityText(units: OverviewUnitProgress[]): string {
  const measure = units[0]?.quantityUnit ?? null;
  const supply = measure !== null && units.every((u) => u.plannedQuantity !== null && u.quantityUnit === measure);
  if (supply) {
    const total = units.reduce((s, u) => s + (u.plannedQuantity ?? 0), 0);
    return `${qty(total)} ${measure}${units.length > 1 ? ` in ${units.length} units` : ""}`;
  }
  return plural(units.length, "unit");
}

const isComplete = (u: OverviewUnitProgress) => u.progressPct >= 100;

/** "1 of 2 complete", or for one unit "Complete" / "In progress" / "Not started". */
function stateText(units: OverviewUnitProgress[]): string {
  const done = units.filter(isComplete).length;
  if (units.length > 1) return `${done} of ${units.length} complete`;
  const u = units[0];
  return isComplete(u) ? "complete" : u.progressPct > 0 ? "in progress" : "not started";
}

function BehindNote() {
  return (
    <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
      <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
      Behind
    </span>
  );
}

interface FacilityGroup {
  name: string;
  units: OverviewUnitProgress[];
  progressPct: number;
  plannedPct: number | null;
  behind: boolean;
  amount: number;
}

function facilityGroups(units: OverviewUnitProgress[]): FacilityGroup[] {
  const byName = new Map<string, OverviewUnitProgress[]>();
  for (const u of units) byName.set(u.facilityName, [...(byName.get(u.facilityName) ?? []), u]);
  return [...byName.entries()]
    .map(([name, list]) => ({
      name,
      units: list,
      progressPct: weightedUnits(list, (u) => u.progressPct) ?? 0,
      plannedPct: weightedUnits(list, (u) => u.plannedPct),
      behind: list.some((u) => u.behind),
      amount: list.reduce((s, u) => s + u.amountNgn, 0),
    }))
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
}

/** Most behind first: units flagged behind, then by the gap to plan. */
function mostBehind(units: OverviewUnitProgress[]): OverviewUnitProgress[] {
  const score = (u: OverviewUnitProgress) => (u.behind ? 1000 : 0) + ((u.plannedPct ?? u.progressPct) - u.progressPct);
  return [...units].sort((a, b) => score(b) - score(a));
}

/**
 * Overview rework (2026-11-29): "Progress by facility". Opens by facility type with its quantity
 * ("Classroom · 2 units · 1 of 2 complete", "Pupils' furniture · 80 nr · not started"); "By unit"
 * lists each facility unit. Each row: % complete as a bar, the % planned to date as a tick
 * (budget-weighted from the unit's BoQ lines). Progress by site is on the Sites & map tab.
 */
export function FacilityProgressChart({ units, projectId, className }: { units: OverviewUnitProgress[]; projectId: string; className?: string }) {
  const [view, setView] = useState<View>("facility");
  const [showAll, setShowAll] = useState(false);
  const groups = useMemo(() => facilityGroups(units), [units]);
  const behindUnits = units.filter((u) => u.behind).length;

  const facilityRows: BulletRow[] = groups.map((g) => ({
    key: g.name,
    title: g.name,
    titleText: g.name,
    meta: (
      <span className="flex flex-wrap items-center gap-x-1.5">
        <span className="font-semibold text-slate-800">{quantityText(g.units)}</span>
        <span>· {stateText(g.units)}</span>
        {g.behind && (
          <>
            <span>·</span>
            <BehindNote />
          </>
        )}
      </span>
    ),
    progressPct: g.progressPct,
    plannedPct: g.plannedPct,
  }));

  const orderedUnits = units.length > COLLAPSED_ROWS && !showAll ? mostBehind(units).slice(0, COLLAPSED_ROWS) : units;
  const unitRows: BulletRow[] = orderedUnits.map((u) => {
    const site = u.siteNumber !== null ? `Site ${u.siteNumber}` : null;
    const measure = u.plannedQuantity !== null && u.quantityUnit ? `${qty(u.plannedQuantity)} ${u.quantityUnit}` : null;
    return {
      key: u.unitId,
      title: (
        <>
          <span className="font-semibold tabular-nums text-slate-500">{u.unitCode}</span> {u.label}
        </>
      ),
      titleText: `${u.unitCode} ${u.label}`,
      meta: (
        <span className="flex flex-wrap items-center gap-x-1.5">
          <span>{[u.facilityName, measure, site].filter(Boolean).join(" · ")}</span>
          {u.behind && (
            <>
              <span>·</span>
              <BehindNote />
            </>
          )}
        </span>
      ),
      progressPct: u.progressPct,
      plannedPct: u.plannedPct,
    };
  });

  const byUnit = view === "unit";
  const collapsible = byUnit && units.length > COLLAPSED_ROWS;

  return (
    <ChartPanel
      className={className}
      title="Progress by facility"
      subtitle={
        byUnit
          ? collapsible && !showAll
            ? `The ${COLLAPSED_ROWS} facility units furthest behind plan.`
            : "Each facility unit, built so far against the plan."
          : "How many of each facility, built so far against the plan."
      }
      actions={
        units.length > 0 ? (
          <SegmentedControl
            label="Show progress"
            options={[
              { id: "facility", label: "By facility" },
              { id: "unit", label: "By unit" },
            ]}
            value={view}
            onChange={(v) => {
              setView(v);
              setShowAll(false);
            }}
          />
        ) : undefined
      }
      legend={
        units.length > 0 ? (
          <ChartLegend
            items={[
              { label: "% complete", color: CHART_COLORS.green, kind: "rect" },
              { label: "Planned to date", color: CHART_COLORS.reference, kind: "marker" },
            ]}
            extra={
              behindUnits > 0 ? (
                <li className="inline-flex items-center gap-1.5 font-semibold text-amber-800">
                  <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  {plural(behindUnits, "unit")} behind
                </li>
              ) : null
            }
          />
        ) : null
      }
      table={{
        caption: byUnit ? "Progress by facility unit" : "Progress by facility type",
        columns: byUnit ? ["Facility unit", "Facility", "% complete", "Planned to date", "Status"] : ["Facility", "Quantity", "Complete", "% complete", "Planned to date"],
        rows: byUnit
          ? units.map((u) => [`${u.unitCode} ${u.label}`, u.facilityName, fmtPct(u.progressPct), fmtPct(u.plannedPct), u.behind ? "Behind" : "–"])
          : groups.map((g) => [g.name, quantityText(g.units), `${g.units.filter(isComplete).length} of ${g.units.length}`, fmtPct(g.progressPct), fmtPct(g.plannedPct)]),
      }}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          {collapsible ? (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              aria-expanded={showAll}
              className="rounded text-xs font-semibold text-brand-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
            >
              {showAll ? `Show the ${COLLAPSED_ROWS} furthest behind` : `Show all ${units.length} facility units`}
            </button>
          ) : (
            <span />
          )}
          <Link
            to={`/app/projects/${projectId}/scope`}
            className="rounded text-xs font-semibold text-brand-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
          >
            BoQ & work phases
          </Link>
        </div>
      }
    >
      {units.length === 0 ? (
        <ChartEmpty>
          No facility units yet.{" "}
          <Link to={`/app/projects/${projectId}/scope`} className="font-semibold text-brand-primary hover:underline">
            BoQ & work phases
          </Link>
        </ChartEmpty>
      ) : (
        <BulletRows rows={byUnit ? unitRows : facilityRows} label={byUnit ? "Progress by facility unit" : "Progress by facility type"} />
      )}
    </ChartPanel>
  );
}
