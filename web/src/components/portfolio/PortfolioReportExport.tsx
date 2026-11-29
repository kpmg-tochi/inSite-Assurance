import { useId, useMemo, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import {
  PORTFOLIO_REPORT_MAX_PROJECTS,
  formatProjectCode,
  fundingSourceLabel,
  lgaByCode,
  stateByCode,
  zoneName,
  type PortfolioOverviewProject,
  type ProjectListFilters,
} from "@insite/shared";
import { useExportPortfolioReportMutation } from "../../mutations/screenExports/useScreenExportMutations";
import {
  FILTER_LABEL,
  projectMatchesSearch,
  projectMatchesTableFilter,
  type ProjectTableFilter,
} from "../../pages/dashboard/PortfolioProjectsTable";
import { CustomSelect } from "../common/CustomSelect";
import { ModalActions, ModalShell, inputClass } from "../common/ModalShell";
import { TAB_LIST_CLASS, tabItemClass } from "../common/Tabs";

/**
 * Portfolio report (2026-11-29): "Export report" on the Portfolio's Overview tab opens a dialog where
 * the user chooses projects (by hand, or with the dialog's filters) and downloads one PDF
 * (`POST /reports/portfolio.pdf`). The selection starts as the rows the table shows. The mutation
 * hook owns the toasts.
 */

type StatusFilter = Exclude<ProjectTableFilter, "drafts">;

const LABEL_MAX = 300;

const stateNameOf = (p: PortfolioOverviewProject) => stateByCode(p.stateCode)?.name ?? (p.stateLocation || null);
const lgaNameOf = (p: PortfolioOverviewProject) => lgaByCode(p.lgaCode)?.name ?? p.lgaLocation ?? null;

/** The page's register filters in words ("Zone: North West · Year 2026"); null when none is set. */
export function describePortfolioFilters(filters: ProjectListFilters, projects: PortfolioOverviewProject[]): string | null {
  const parts: string[] = [];
  const nameFrom = (find: (p: PortfolioOverviewProject) => string | null | undefined) => {
    for (const p of projects) {
      const name = find(p);
      if (name) return name;
    }
    return null;
  };
  if (filters.zone) parts.push(`Zone: ${zoneName(filters.zone) ?? filters.zone}`);
  if (filters.stateCode) parts.push(`State: ${stateByCode(filters.stateCode)?.name ?? filters.stateCode}`);
  if (filters.lgaCode) parts.push(`LGA: ${lgaByCode(filters.lgaCode)?.name ?? filters.lgaCode}`);
  else if (filters.lga) parts.push(`LGA: ${filters.lga}`);
  if (filters.interventionYear) parts.push(`Year ${filters.interventionYear}`);
  const fundingCodeLabel = filters.fundingSourceCode ? fundingSourceLabel(filters.fundingSourceCode) ?? filters.fundingSourceCode : null;
  if (fundingCodeLabel) parts.push(`Funding: ${fundingCodeLabel}`);
  if (filters.fundingSource && filters.fundingSource !== fundingCodeLabel) parts.push(`Funding: ${filters.fundingSource}`);
  if (filters.projectTypeId) {
    const name = nameFrom((p) => (p.projectType?.id === filters.projectTypeId ? p.projectType?.name : null));
    parts.push(name ? `Delivery model: ${name}` : "Delivery model filter");
  }
  if (filters.contractorOrganizationId) {
    const name = nameFrom((p) => (p.contractorOrganizationId === filters.contractorOrganizationId ? p.contractorName : null));
    parts.push(name ? `Contractor: ${name}` : "Contractor filter");
  }
  if (filters.owningOrganizationId) {
    const name = nameFrom((p) => (p.owningOrganization?.id === filters.owningOrganizationId ? p.owningOrganization?.name : null));
    parts.push(name ? `Owner: ${name}` : "Owner filter");
  }
  if (filters.regionId) {
    const name = nameFrom((p) => (p.region?.id === filters.regionId ? p.region?.name : null));
    parts.push(name ? `Region: ${name}` : "Region filter");
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

export function PortfolioReportButton({
  projects,
  tableFilter,
  search,
  pageFilterLabel,
}: {
  /** The page's rows (already narrowed by the page's register filters). */
  projects: PortfolioOverviewProject[];
  /** The table's status button and search: the dialog starts from them. */
  tableFilter: ProjectTableFilter;
  search: string;
  /** The page's register filters in words (`describePortfolioFilters`). */
  pageFilterLabel: string | null;
}) {
  const [open, setOpen] = useState(false);
  const mutation = useExportPortfolioReportMutation();
  const empty = projects.length === 0;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={mutation.isPending || empty}
        title={empty ? "No projects to report on." : undefined}
        className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-xl bg-brand-primary px-4 text-xs font-semibold text-white shadow-sm hover:bg-brand-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 ${
          mutation.isPending ? "disabled:cursor-wait disabled:opacity-80" : "disabled:cursor-not-allowed disabled:opacity-50"
        }`}
      >
        {mutation.isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            Preparing…
          </>
        ) : (
          <>
            <Download className="h-4 w-4" aria-hidden="true" />
            Export report
          </>
        )}
      </button>
      {open && (
        <PortfolioReportDialog
          projects={projects}
          tableFilter={tableFilter}
          search={search}
          pageFilterLabel={pageFilterLabel}
          isPending={mutation.isPending}
          onClose={() => setOpen(false)}
          onSubmit={(body) => mutation.mutate(body, { onSuccess: () => setOpen(false) })}
        />
      )}
    </>
  );
}

function PortfolioReportDialog({
  projects,
  tableFilter,
  search: tableSearch,
  pageFilterLabel,
  isPending,
  onClose,
  onSubmit,
}: {
  projects: PortfolioOverviewProject[];
  tableFilter: ProjectTableFilter;
  search: string;
  pageFilterLabel: string | null;
  isPending: boolean;
  onClose: () => void;
  onSubmit: (body: { projectIds: string[]; projectPages: boolean; selectionLabel?: string }) => void;
}) {
  const uid = useId();
  const fromDrafts = tableFilter === "drafts";
  const [status, setStatus] = useState<StatusFilter>(fromDrafts ? "all" : tableFilter);
  const [search, setSearch] = useState(fromDrafts ? "" : tableSearch);
  const [stateName, setStateName] = useState("");
  const [typeId, setTypeId] = useState("");
  const [projectPages, setProjectPages] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(
    () =>
      new Set(
        (fromDrafts ? projects : projects.filter((p) => projectMatchesTableFilter(p, tableFilter) && projectMatchesSearch(p, tableSearch))).map(
          (p) => p.id
        )
      )
  );

  const stateOptions = useMemo(() => {
    const names = [...new Set(projects.map(stateNameOf).filter((n): n is string => Boolean(n)))].sort((a, b) => a.localeCompare(b));
    return [{ value: "", label: "All States" }, ...names.map((n) => ({ value: n, label: n }))];
  }, [projects]);
  const typeOptions = useMemo(() => {
    const types = new Map<string, string>();
    for (const p of projects) if (p.projectType) types.set(p.projectType.id, p.projectType.name);
    return [
      { value: "", label: "All delivery models" },
      ...[...types].sort((a, b) => a[1].localeCompare(b[1])).map(([value, label]) => ({ value, label })),
    ];
  }, [projects]);
  const statuses: StatusFilter[] = [
    "all",
    "ongoing",
    "behind",
    "completed",
    ...(projects.some((p) => p.status === "ARCHIVED") ? (["archived"] as const) : []),
  ];

  const shown = useMemo(
    () =>
      projects.filter(
        (p) =>
          projectMatchesTableFilter(p, status) &&
          projectMatchesSearch(p, search) &&
          (!stateName || stateNameOf(p) === stateName) &&
          (!typeId || p.projectType?.id === typeId)
      ),
    [projects, status, search, stateName, typeId]
  );
  const shownIds = useMemo(() => new Set(shown.map((p) => p.id)), [shown]);
  const selectedCount = selected.size;
  const hiddenSelected = [...selected].filter((id) => !shownIds.has(id)).length;
  const tooMany = selectedCount > PORTFOLIO_REPORT_MAX_PROJECTS;
  const filtersSet = status !== "all" || search.trim() !== "" || stateName !== "" || typeId !== "";

  const toggle = (id: string, checked: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  const selectAllShown = () => setSelected((prev) => new Set([...prev, ...shown.map((p) => p.id)]));
  const clearFilters = () => {
    setStatus("all");
    setSearch("");
    setStateName("");
    setTypeId("");
  };

  const selectionLabel = () => {
    const parts: string[] = [];
    if (pageFilterLabel) parts.push(pageFilterLabel);
    if (status !== "all") parts.push(FILTER_LABEL[status]);
    if (search.trim()) parts.push(`Search "${search.trim()}"`);
    if (stateName) parts.push(`State: ${stateName}`);
    const typeName = typeOptions.find((o) => o.value === typeId)?.label;
    if (typeId && typeName) parts.push(`Delivery model: ${typeName}`);
    const byHand = selectedCount !== shown.length || shown.some((p) => !selected.has(p.id));
    if (byHand) parts.push("chosen by hand");
    const label = parts.join(" · ").slice(0, LABEL_MAX).trim();
    return label || undefined;
  };

  const submitLabel = `Download PDF (${selectedCount} ${selectedCount === 1 ? "project" : "projects"})`;

  return (
    <ModalShell title="Export portfolio report" subtitle="A PDF of the projects you choose." onClose={onClose} maxWidth="max-w-3xl">
      <form
        className="space-y-3 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (isPending || selectedCount === 0 || tooMany) return;
          onSubmit({
            projectIds: projects.filter((p) => selected.has(p.id)).map((p) => p.id),
            projectPages,
            selectionLabel: selectionLabel(),
          });
        }}
      >
        <div className="space-y-2">
          <div>
            <label htmlFor={`${uid}-search`} className="sr-only">
              Search projects
            </label>
            <input
              id={`${uid}-search`}
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, code, school, State, LGA or contractor"
              className={inputClass}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Show projects" className={TAB_LIST_CLASS}>
              {statuses.map((f) => (
                <button key={f} type="button" aria-pressed={status === f} onClick={() => setStatus(f)} className={tabItemClass(status === f)}>
                  {FILTER_LABEL[f]}
                </button>
              ))}
            </div>
            <div className="w-full sm:w-44">
              <CustomSelect
                value={stateName}
                onChange={setStateName}
                ariaLabel="Filter by State"
                options={stateOptions}
                size="sm"
                searchable={stateOptions.length > 8}
              />
            </div>
            <div className="w-full sm:w-52">
              <CustomSelect value={typeId} onChange={setTypeId} ariaLabel="Filter by delivery model" options={typeOptions} size="sm" />
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p aria-live="polite" className="text-xs text-slate-700">
              <span className="font-semibold tabular-nums">{selectedCount}</span> selected
              <span className="text-slate-500">
                {" "}
                · <span className="tabular-nums">{shown.length}</span> shown
              </span>
              {hiddenSelected > 0 && <span className="sr-only">, {hiddenSelected} selected but hidden by these filters</span>}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={selectAllShown}
                disabled={shown.length === 0}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
              >
                Select all shown
              </button>
              <button
                type="button"
                onClick={() => setSelected(new Set())}
                disabled={selectedCount === 0}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
              >
                Clear selection
              </button>
            </div>
          </div>
          {hiddenSelected > 0 && (
            <p className="text-[11px] text-slate-500">
              +{hiddenSelected} selected but hidden by these filters.{" "}
              <button
                type="button"
                onClick={clearFilters}
                className="rounded font-semibold text-brand-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
              >
                Show them
              </button>
            </p>
          )}
        </div>

        <fieldset>
          <legend className="sr-only">Projects to include</legend>
          {shown.length === 0 ? (
            <div className="rounded-xl border border-slate-200 p-4 text-xs text-slate-500">
              No project matches these filters.{" "}
              {filtersSet && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="rounded font-semibold text-brand-primary hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
                >
                  Clear the filters
                </button>
              )}
            </div>
          ) : (
            <ul className="max-h-[45vh] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
              {shown.map((p) => {
                const checked = selected.has(p.id);
                const meta = [
                  stateNameOf(p),
                  lgaNameOf(p),
                  p.contractorName,
                  p.stage?.currentLabel,
                  `${Math.round(p.certifiedProgressPct)}% complete`,
                ].filter((v): v is string => Boolean(v));
                return (
                  <li key={p.id}>
                    <label
                      className={`flex cursor-pointer items-start gap-3 px-3 py-2 transition-colors ${
                        checked ? "bg-brand-primary/[0.04]" : "hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5 accent-brand-primary"
                        checked={checked}
                        disabled={isPending}
                        onChange={(e) => toggle(p.id, e.target.checked)}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11px] font-semibold text-slate-500 tabular-nums">
                          {formatProjectCode(p.codePrefix)}
                          {p.interventionYear ? ` · ${p.interventionYear}` : ""}
                        </span>
                        <span className="block truncate text-xs font-semibold text-slate-800" title={p.name}>
                          {p.name}
                        </span>
                        <span className="block text-[11px] text-slate-500">{meta.join(" · ")}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </fieldset>

        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            className="mt-0.5 accent-brand-primary"
            checked={projectPages}
            disabled={isPending}
            onChange={(e) => setProjectPages(e.target.checked)}
          />
          <span className="min-w-0">
            <span className="block text-xs font-semibold text-slate-800">One summary page per project</span>
            <span className="block text-[11px] text-slate-500">Adds a page per project after the portfolio summary.</span>
          </span>
        </label>

        {tooMany && <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800">Choose at most {PORTFOLIO_REPORT_MAX_PROJECTS} projects.</p>}

        <ModalActions
          onCancel={onClose}
          submitLabel={submitLabel}
          pendingLabel="Preparing…"
          isPending={isPending}
          disabled={selectedCount === 0 || tooMany}
          disabledHint={selectedCount === 0 ? "Choose at least one project." : ""}
        />
      </form>
    </ModalShell>
  );
}
