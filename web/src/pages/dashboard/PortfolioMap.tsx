import React, { useEffect, useMemo } from "react";
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Popup,
  Tooltip,
  useMap,
} from "react-leaflet";
import {
  formatProjectCode,
  type PortfolioOverviewProject,
  type ScheduleStatusValue,
} from "@insite/shared";
import {
  NEUTRAL_BOUNDS,
  type LatLngTuple,
} from "../../components/geofence/geofenceGeometry";
import {
  TableBadge,
  type TableBadgeVariant,
} from "../../components/table/StandardTable";
import { PaidVsContractSumBar } from "../../components/payments/PaidVsContractSumBar";

export type MapStatusKey = "ON_TRACK" | "BEHIND" | "COMPLETE" | "OTHER";

/** Marker colour per schedule status. On track and complete differ in hue and in the legend's words. */
export const MAP_STATUS: Record<
  MapStatusKey,
  { color: string; label: string }
> = {
  ON_TRACK: { color: "#0390fc", label: "On track" },
  BEHIND: { color: "#e11d48", label: "Behind schedule" },
  COMPLETE: { color: "#12915c", label: "Complete" },
  OTHER: { color: "#94a3b8", label: "Not scheduled yet" },
};

const MAP_STATUS_BADGE_VARIANT: Record<MapStatusKey, TableBadgeVariant> = {
  ON_TRACK: "success",
  BEHIND: "danger",
  COMPLETE: "info",
  OTHER: "neutral",
};

/**
 * Maps a project's schedule/phase status to a `MapStatusKey`.
 * Falls back to aggregating the project's sites when project-level schedule status is unavailable.
 */
export function projectMapStatusKey(
  p: Pick<PortfolioOverviewProject, "scheduleVariance"> &
    Partial<Pick<PortfolioOverviewProject, "constructionPhase" | "sites">>,
): MapStatusKey {
  const s: ScheduleStatusValue | undefined = p.scheduleVariance?.status;
  if (s === "ON_TRACK" || s === "AHEAD") return "ON_TRACK";
  if (s === "BEHIND") return "BEHIND";
  if (s === "COMPLETE" || p.constructionPhase === "COMPLETED_CLOSED") {
    return "COMPLETE";
  }

  const sites = p.sites ?? [];
  if (sites.length > 0) {
    if (sites.some((site) => site.status === "BEHIND")) return "BEHIND";
    if (sites.some((site) => site.status === "ONGOING")) return "ON_TRACK";
    if (
      sites.every(
        (site) => site.status === "COMPLETED" || site.status === "HANDED_OVER",
      )
    ) {
      return "COMPLETE";
    }
    if (
      sites.some(
        (site) => site.status === "COMPLETED" || site.status === "HANDED_OVER",
      )
    ) {
      return "ON_TRACK";
    }
  }

  return "OTHER";
}

export function mapStatusOf(
  p: Pick<PortfolioOverviewProject, "scheduleVariance"> &
    Partial<Pick<PortfolioOverviewProject, "constructionPhase" | "sites">>,
) {
  return MAP_STATUS[projectMapStatusKey(p)];
}

/** Fits the map to the visible pins whenever they change. */
function FitToPins({ points }: { points: LatLngTuple[] }) {
  const map = useMap();
  const key = points.map((p) => p.join(",")).join("|");
  useEffect(() => {
    if (points.length === 0) map.fitBounds(NEUTRAL_BOUNDS);
    else if (points.length === 1) map.setView(points[0], 12);
    else map.fitBounds(points, { padding: [40, 40], maxZoom: 13 });
    // key captures the point list; map is stable.
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/**
 * Every project in view with a located point, shown as one pin per project.
 */
export function PortfolioMap({
  projects,
  onOpenProject,
}: {
  projects: PortfolioOverviewProject[];
  onOpenProject: (projectId: string) => void;
}) {
  const pinnedProjects = useMemo(
    () => projects.filter((p) => !!p.point),
    [projects],
  );
  const points = useMemo<LatLngTuple[]>(
    () =>
      pinnedProjects.map(
        (p): LatLngTuple => [p.point!.latitude, p.point!.longitude],
      ),
    [pinnedProjects],
  );
  const unpinned = projects.length - pinnedProjects.length;

  return (
    <section
      aria-label="Project map"
      className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden"
    >
      <div className="h-[380px] lg:h-[440px]">
        <MapContainer
          bounds={NEUTRAL_BOUNDS}
          className="h-full w-full"
          scrollWheelZoom={false}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitToPins points={points} />
          {pinnedProjects.map((project) => {
            const statusKey = projectMapStatusKey(project);
            const statusMeta = MAP_STATUS[statusKey];
            return (
              <CircleMarker
                key={project.id}
                center={[project.point!.latitude, project.point!.longitude]}
                radius={7}
                pathOptions={{
                  color: "#ffffff",
                  weight: 2,
                  fillColor: statusMeta.color,
                  fillOpacity: 0.95,
                }}
              >
                <Tooltip direction="top" offset={[0, -6]}>
                  {formatProjectCode(project.codePrefix)} · {project.name}
                </Tooltip>

                <Popup maxWidth={380}>
                  <div className="min-w-[250px] max-w-[340px] !space-y-2 font-sans [&_p]:!m-0">
                    <div className="flex flex-row gap-4 justify-between items-center mb-2">
                      <p className="text-[11px] font-semibold text-slate-500 tabular-nums">
                        {formatProjectCode(project.codePrefix)}
                      </p>

                      <TableBadge variant={MAP_STATUS_BADGE_VARIANT[statusKey]}>
                        {statusMeta.label}
                      </TableBadge>
                    </div>

                    <p className="font-semibold text-slate-900 leading-snug text-wrap">
                      {project.name}
                    </p>

                    {project.projectType?.name && (
                      <p className="text-xs font-medium text-slate-600 leading-snug mt-2">
                        {project.projectType.name}
                      </p>
                    )}

                    <div>
                      <p className="text-xs font-medium text-slate-700">
                        {Math.round(project.certifiedProgressPct)}% Complete
                      </p>
                      <span
                        className="mt-1 block h-1.5 w-full overflow-hidden rounded-full bg-slate-200"
                        aria-hidden="true"
                      >
                        <span
                          className="block h-full rounded-full bg-brand-primary"
                          style={{
                            width: `${Math.min(100, Math.max(0, project.certifiedProgressPct ?? 0))}%`,
                          }}
                        />
                      </span>
                    </div>

                    <PaidVsContractSumBar
                      paidNgn={project.disbursedToDateNgn}
                      contractSumNgn={project.contractSumNgn}
                      compact
                    />

                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => onOpenProject(project.id)}
                        className="w-full rounded-lg bg-brand-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover"
                      >
                        Open project
                      </button>
                    </div>
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}
        </MapContainer>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 px-4 py-2 text-xs text-slate-600">
        {Object.values(MAP_STATUS).map((s) => (
          <span key={s.label} className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ background: s.color }}
              aria-hidden="true"
            />
            {s.label}
          </span>
        ))}
        {unpinned > 0 && (
          <span className="text-slate-500 sm:ml-auto">
            {unpinned} project{unpinned === 1 ? " has" : "s have"} no location
            yet and {unpinned === 1 ? "is" : "are"} only in the table.
          </span>
        )}
      </div>
    </section>
  );
}
