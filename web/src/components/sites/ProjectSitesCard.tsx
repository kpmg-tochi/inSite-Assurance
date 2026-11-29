import { SCHOOL_LEVEL_LABELS, SITE_STATUS_LABELS, type OverviewUnitProgress } from "@insite/shared";
import { useProjectSitesQuery } from "../../queries/sites";
import { SiteStatusChip } from "./siteStatus";
import { ChartLegend, ChartPanel } from "../overview/charts/ChartPanel";
import { BulletRows, type BulletRow } from "../overview/charts/BulletRows";
import { CHART_COLORS } from "../overview/charts/chartTheme";
import { weightedUnits } from "../overview/charts/FacilityProgressChart";
import { fmtPct, plural } from "../overview/overviewFormat";

/**
 * Client demo updates C2 (wave 2): the Overview's sites (multi-site projects only).
 *
 * Overview rework (2026-11-29): drawn as progress, on the Sites & map tab under the map. One row per
 * site, numbered like its map pin: school, level, LGA and facility units; % complete as a bar with
 * the % planned to date as a tick (budget-weighted from the site's units, when the charts carry
 * them); the site's status in words. Renders nothing for a project without sites.
 */
export function ProjectSitesCard({
  projectId,
  enabled = true,
  units = null,
  className = "",
}: {
  projectId: string;
  enabled?: boolean;
  /** The Overview charts' facility units, for each site's planned to date; null without `scope:view`. */
  units?: OverviewUnitProgress[] | null;
  className?: string;
}) {
  const { data } = useProjectSitesQuery(projectId, enabled);
  const sites = data?.sites ?? [];
  if (sites.length === 0) return null;
  const behind = sites.filter((s) => s.status === "BEHIND").length;
  const done = sites.filter((s) => s.status === "COMPLETED" || s.status === "HANDED_OVER").length;
  const hasPlan = Boolean(units?.some((u) => u.plannedPct !== null));

  const rows: BulletRow[] = sites.map((s) => {
    const own = (units ?? []).filter((u) => u.siteNumber === s.siteNumber);
    return {
      key: s.id,
      lead: (
        <span
          className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-brand-primary bg-white text-[11px] font-bold tabular-nums text-brand-primary"
          aria-label={`Site ${s.siteNumber}`}
        >
          {s.siteNumber}
        </span>
      ),
      title: s.schoolName,
      titleText: `Site ${s.siteNumber}: ${s.schoolName}`,
      meta: [
        SCHOOL_LEVEL_LABELS[s.schoolLevel],
        s.lgaName ? `${s.lgaName} LGA` : null,
        plural(s.unitCount, "facility unit"),
        s.located ? null : "not located yet",
      ]
        .filter(Boolean)
        .join(" · "),
      progressPct: s.progressPct,
      plannedPct: weightedUnits(own, (u) => u.plannedPct),
      status: <SiteStatusChip status={s.status} />,
    };
  });

  return (
    <ChartPanel
      className={className}
      title="Progress by site"
      subtitle={
        <>
          {plural(sites.length, "site")}
          {done > 0 && ` · ${done} completed`}
          {behind > 0 && <span className="font-semibold text-rose-700"> · {behind} behind</span>}
          . Numbers match the pins on the map.
        </>
      }
      legend={
        <ChartLegend
          items={[
            { label: "% complete", color: CHART_COLORS.green, kind: "rect" },
            ...(hasPlan ? [{ label: "Planned to date", color: CHART_COLORS.reference, kind: "marker" as const }] : []),
          ]}
        />
      }
      table={{
        caption: "Progress by site",
        columns: ["Site", "% complete", ...(hasPlan ? ["Planned to date"] : []), "Status"],
        rows: rows.map((r, i) => [
          r.titleText,
          fmtPct(r.progressPct, 0),
          ...(hasPlan ? [fmtPct(r.plannedPct, 0)] : []),
          SITE_STATUS_LABELS[sites[i].status],
        ]),
      }}
    >
      <BulletRows rows={rows} label="Progress by site" />
    </ChartPanel>
  );
}
