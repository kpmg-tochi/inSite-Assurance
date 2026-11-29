import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Hash,
  Landmark,
  Receipt,
  SlidersHorizontal,
  Undo2,
  Wallet,
  X,
} from "lucide-react";
import {
  PAYMENT_EXCEPTION_LABELS,
  PAYMENT_KIND_LABELS,
  formatProjectCode,
  lgaByCode,
  statesOfZone,
  zoneName,
  type NigeriaZoneCode,
  type PaymentsBreakdownBy,
  type PaymentsBreakdownRowDto,
  type PeriodSelection,
  type PortfolioPaymentsBreakdownQuery,
  type PortfolioPaymentRowDto,
  type PortfolioPaymentsQuery,
  type PortfolioPaymentsSummaryDto,
} from "@insite/shared";
import { useTerm } from "../../lib/auth-context";
import { formatDateShort, formatNaira } from "../../lib/formatters";
import { useGuardedNavigate } from "../../lib/navigationGuard";
import { KpiCard } from "../../components/common";
import { ExportExcelButton } from "../../components/common/ExportExcelButton";
import {
  PeriodFilter,
  browserToday,
  periodLabel,
  periodQuery,
  usePeriodUrlState,
} from "../../components/common/PeriodFilter";
import { PaidVsContractSumBar } from "../../components/payments/PaidVsContractSumBar";
import {
  BREAKDOWN_DRILL_NEXT,
  PaymentsBreakdownPanel,
} from "../../components/payments/PaymentsBreakdownPanel";
import {
  NO_PORTFOLIO_PAYMENT_FILTERS,
  PortfolioPaymentsFilterModal,
  countActiveFilters,
  type FilterModalTab,
  type PortfolioPaymentFilters,
} from "../../components/payments/PortfolioPaymentsFilterModal";
import {
  GROUP_ROW_CLASS,
  PaymentGroupingControl,
  groupPaymentRows,
  paymentListItemKey,
  withGroupRows,
  type PaymentListGrouping,
  type PaymentListItem,
} from "../../components/payments/paymentListGroups";
import {
  StandardTable,
  TableBadge,
  type TableColumnDef,
} from "../../components/table";
import {
  usePortfolioPaymentsBreakdownQuery,
  usePortfolioPaymentsQuery,
  usePortfolioPaymentsSummaryQuery,
} from "../../queries/payments/usePaymentsQueries";
import { useProjectTypesQuery } from "../../queries/deliveryModels/useDeliveryModelQueries";
import { useProjectRegisterOptionsQuery } from "../../queries/projects/useProjectsQueries";
import { useExportPortfolioPaymentsMutation } from "../../mutations/screenExports/useScreenExportMutations";

/**
 * Client demo updates G.2: every payment in the period across the projects the user can see (the
 * directory's rule: a SUBEB sees its own), with the period's totals and money against progress.
 * `payments:view` (the workspace home shows the tab only then). The period lives in the URL; the
 * other filters are local to the tab. Wave 4: the Breakdown table (drill zone → State → LGA → project,
 * contractor → project, quarter → month → project) sets the tab's own filters, so the cards, the list
 * and the export follow; the list can be grouped by month or quarter with subtotals from the server.
 */

const PAGE_SIZE = 25;
/** The current fiscal year by default (until approved lists say which year the needs assessment covers). */
export const DEFAULT_PAYMENTS_PERIOD: PeriodSelection = {
  preset: "THIS_FISCAL_YEAR",
};

function useDebounced<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

export function PortfolioPaymentsTab({
  onOpenProject,
  period: controlledPeriod,
  onPeriodChange,
  calendar: controlledCalendar,
  onCalendarChange,
}: {
  onOpenProject?: (projectId: string) => void;
  period?: PeriodSelection;
  onPeriodChange?: (next: PeriodSelection) => void;
  calendar?: { today: string; fiscalYearStartMonth: number };
  onCalendarChange?: (next: {
    today: string;
    fiscalYearStartMonth: number;
  }) => void;
}) {
  const term = useTerm();
  const navigate = useGuardedNavigate();
  const [filters, setFilters] = useState<PortfolioPaymentFilters>(
    NO_PORTFOLIO_PAYMENT_FILTERS,
  );
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [filterModalTab, setFilterModalTab] =
    useState<FilterModalTab>("states");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [internalPeriod, setInternalPeriod] = usePeriodUrlState(
    DEFAULT_PAYMENTS_PERIOD,
  );
  const [internalCalendar, setInternalCalendar] = useState({
    today: browserToday(),
    fiscalYearStartMonth: 1,
  });
  const period = controlledPeriod ?? internalPeriod;
  const setPeriod = onPeriodChange ?? setInternalPeriod;
  const calendar = controlledCalendar ?? internalCalendar;
  const setCalendar = onCalendarChange ?? setInternalCalendar;
  const debouncedSearch = useDebounced(search.trim());
  const types = useProjectTypesQuery(true).data ?? [];
  const registerOptions = useProjectRegisterOptionsQuery().data;
  const exportPayments = useExportPortfolioPaymentsMutation();
  const [breakdownBy, setBreakdownBy] = useState<PaymentsBreakdownBy>("state");
  const [grouping, setGrouping] = useState<PaymentListGrouping>("none");
  /** Breakdown drills, newest last: what each drill changed, so "Back to <level>" can restore it (WEB-DEMO4-14). */
  const [drillStack, setDrillStack] = useState<
    Array<{
      by: PaymentsBreakdownBy;
      filters: PortfolioPaymentFilters;
      period: PeriodSelection;
    }>
  >([]);

  const applyFilters = (next: PortfolioPaymentFilters) => {
    setDrillStack([]);
    setFilters(next);
  };

  /** The query of the summary and the export (no page, voided only for the list). */
  const query = useMemo<Partial<PortfolioPaymentsQuery>>(() => {
    const q: Partial<PortfolioPaymentsQuery> = {
      ...periodQuery(period, calendar.today, calendar.fiscalYearStartMonth),
      stateCodes:
        filters.stateCodes.length > 0
          ? filters.stateCodes.join(",")
          : undefined,
      lgaCodes:
        filters.lgaCodes.length > 0 ? filters.lgaCodes.join(",") : undefined,
      projectTypeIds:
        filters.projectTypeIds.length > 0
          ? filters.projectTypeIds.join(",")
          : undefined,
      fundingSourceCodes:
        filters.fundingSourceCodes.length > 0
          ? filters.fundingSourceCodes.join(",")
          : undefined,
      contractorOrganizationIds:
        filters.contractorOrganizationIds.length > 0
          ? filters.contractorOrganizationIds.join(",")
          : undefined,
      kinds: filters.kinds.length > 0 ? filters.kinds.join(",") : undefined,
      exceptionsOnly: filters.exceptionsOnly ? "true" : undefined,
      search: debouncedSearch || undefined,
    };
    (Object.keys(q) as Array<keyof PortfolioPaymentsQuery>).forEach(
      (k) => q[k] === undefined && delete q[k],
    );
    return q;
  }, [period, calendar, filters, debouncedSearch]);
  const listQuery = useMemo(
    () => ({
      ...query,
      ...(filters.includeVoided ? { includeVoided: "true" as const } : {}),
      page,
      pageSize: PAGE_SIZE,
    }),
    [query, filters.includeVoided, page],
  );
  // Any change of filter starts from the first page.
  useEffect(() => setPage(1), [query, filters.includeVoided]);

  const summaryQ = usePortfolioPaymentsSummaryQuery(query);
  const listQ = usePortfolioPaymentsQuery(listQuery);
  const breakdownQuery = useMemo<Partial<PortfolioPaymentsBreakdownQuery>>(
    () => ({ ...query, by: breakdownBy }),
    [query, breakdownBy],
  );
  const groupingQuery = useMemo<Partial<PortfolioPaymentsBreakdownQuery>>(
    () => ({ ...query, by: grouping === "none" ? undefined : grouping }),
    [query, grouping],
  );
  const breakdownQ = usePortfolioPaymentsBreakdownQuery(breakdownQuery);
  const groupingQ = usePortfolioPaymentsBreakdownQuery(
    groupingQuery,
    grouping !== "none",
  );
  const summary = summaryQ.data;
  const list = listQ.data;
  useEffect(() => {
    if (
      summary &&
      (summary.today !== calendar.today ||
        summary.fiscalYearStartMonth !== calendar.fiscalYearStartMonth)
    ) {
      setCalendar({
        today: summary.today,
        fiscalYearStartMonth: summary.fiscalYearStartMonth,
      });
    }
  }, [summary, calendar]);

  /** The export: the list's filters and the Breakdown's grouping (sheet Breakdown). */
  const exportQuery: Partial<PortfolioPaymentsBreakdownQuery> = {
    ...listQuery,
    page: undefined,
    pageSize: undefined,
    by: breakdownBy,
  };
  const pageCount = list
    ? Math.max(1, Math.ceil(list.total / list.pageSize))
    : 1;
  const anyFilter =
    Object.keys(query).some((k) => k !== "from" && k !== "to") ||
    filters.includeVoided;
  const openPayments = (projectId: string) =>
    navigate(`/app/projects/${projectId}/payments`);

  /** Drill down: narrow the tab's own filters (or the period), then show the next level. */
  const drill = (row: PaymentsBreakdownRowDto) => {
    const by = breakdownQ.data?.by ?? breakdownBy;
    const next = BREAKDOWN_DRILL_NEXT[by];
    if (by !== "project") setDrillStack((s) => [...s, { by, filters, period }]);
    switch (by) {
      case "project":
        openPayments(row.key);
        return;
      case "zone":
        setFilters((f) => ({
          ...f,
          stateCodes: statesOfZone(row.key as NigeriaZoneCode).map(
            (s) => s.code,
          ),
          lgaCodes: [],
        }));
        break;
      case "state":
        setFilters((f) => ({
          ...f,
          stateCodes: [row.key],
          lgaCodes: [],
        }));
        break;
      case "lga": {
        const stateCode = lgaByCode(row.key)?.stateCode;
        if (!stateCode) return;
        setFilters((f) => ({
          ...f,
          stateCodes: [stateCode],
          lgaCodes: [row.key],
        }));
        break;
      }
      case "contractor":
        setFilters((f) => ({ ...f, contractorOrganizationIds: [row.key] }));
        break;
      case "quarter": {
        const m = /^(\d{4})-Q([1-4])$/.exec(row.key);
        if (!m) return;
        setPeriod({
          preset: "QUARTER",
          fiscalYear: Number(m[1]),
          quarter: Number(m[2]),
        });
        break;
      }
      case "month": {
        const m = /^(\d{4})-(\d{2})$/.exec(row.key);
        if (!m) return;
        const last = new Date(
          Date.UTC(Number(m[1]), Number(m[2]), 0),
        ).getUTCDate();
        setPeriod({
          preset: "CUSTOM",
          from: `${row.key}-01`,
          to: `${row.key}-${String(last).padStart(2, "0")}`,
        });
        break;
      }
    }
    if (next) setBreakdownBy(next);
  };

  /** Back up one drill: the filters, period and grouping as they were before it. */
  const lastDrill =
    drillStack.length > 0 ? drillStack[drillStack.length - 1] : null;
  const drillBack = () => {
    if (!lastDrill) return;
    setFilters(lastDrill.filters);
    setPeriod(lastDrill.period);
    setBreakdownBy(lastDrill.by);
    setDrillStack((s) => s.slice(0, -1));
  };
  const chooseBreakdownBy = (by: PaymentsBreakdownBy) => {
    setDrillStack([]);
    setBreakdownBy(by);
  };

  const listItems = useMemo(
    () =>
      groupPaymentRows(
        list?.rows ?? [],
        grouping,
        calendar.fiscalYearStartMonth,
        groupingQ.data,
      ),
    [list, grouping, calendar.fiscalYearStartMonth, groupingQ.data],
  );

  const paymentColumns: TableColumnDef<PortfolioPaymentRowDto>[] = [
    {
      id: "date",
      header: "Paid on",
      width: "w-28",
      cell: (p) => (
        <span className="whitespace-nowrap text-xs tabular-nums">
          {formatDateShort(p.paidOn)}
        </span>
      ),
    },
    {
      id: "project",
      header: "Project",
      cell: (p) => (
        <div className={p.voided ? "text-slate-400" : undefined}>
          <p className="text-xs font-bold text-slate-900">
            {formatProjectCode(p.projectCode)}
            {p.interventionYear ? (
              <span className="font-normal text-slate-500">
                {" "}
                · {p.interventionYear}
              </span>
            ) : null}
          </p>
        </div>
      ),
    },
    {
      id: "state",
      header: "State",
      width: "w-32",
      cell: (p) => (
        <span className="text-xs text-slate-700">
          {p.stateName ?? "—"}
          {p.zone && (
            <span className="block text-[11px] text-slate-500">
              {zoneName(p.zone)}
            </span>
          )}
        </span>
      ),
    },
    {
      id: "contractor",
      header: term("contractor"),
      width: "w-40",
      cell: (p) => (
        <span className="text-xs text-slate-700">
          {p.contractorName ?? "—"}
        </span>
      ),
    },
    {
      id: "what",
      header: "Payment",
      width: "w-40",
      cell: (p) => (
        <div>
          <p
            className={`text-xs font-semibold ${p.voided ? "text-slate-400 line-through" : "text-slate-900"}`}
          >
            {PAYMENT_KIND_LABELS[p.kind]}
          </p>
          {/* <p className="text-[11px] text-slate-500">{p.reference}</p> */}
          {p.voided && <p className="text-[11px] text-rose-600">Voided</p>}
        </div>
      ),
    },
    {
      id: "gross",
      header: "Gross",
      width: "w-32",
      align: "right",
      cell: (p) => (
        <span className="text-xs tabular-nums">
          {formatNaira(p.grossAmountNgn)}
        </span>
      ),
    },
    {
      id: "held",
      header: term("retention"),
      width: "w-32",
      align: "right",
      cell: (p) => (
        <span className="text-xs tabular-nums text-slate-600">
          {p.kind === "RETENTION_RELEASE"
            ? `${formatNaira(p.grossAmountNgn)} released`
            : p.retentionHeldNgn
              ? formatNaira(p.retentionHeldNgn)
              : "—"}
        </span>
      ),
    },
    {
      id: "net",
      header: "Net",
      width: "w-32",
      align: "right",
      cell: (p) => (
        <span className="text-xs font-semibold tabular-nums">
          {formatNaira(p.netAmountNgn)}
        </span>
      ),
    },
    {
      id: "exceptions",
      header: "Checks",
      width: "w-44",
      cell: (p) =>
        p.exceptions.length === 0 ? (
          <TableBadge variant="success">No exceptions</TableBadge>
        ) : (
          <div className="space-y-1">
            {p.exceptions.map((e) => (
              <p
                key={e}
                className="flex items-start gap-1 text-[11px] text-amber-800"
              >
                <AlertTriangle
                  className="mt-0.5 h-3 w-3 shrink-0"
                  aria-hidden="true"
                />
                {PAYMENT_EXCEPTION_LABELS[e]}
              </p>
            ))}
          </div>
        ),
    },
  ];

  const activeFilterCount = countActiveFilters(filters);
  const openFilterModal = (tab: FilterModalTab = "states") => {
    setFilterModalTab(tab);
    setFilterModalOpen(true);
  };
  const clearAllFilters = () => {
    setFilters(NO_PORTFOLIO_PAYMENT_FILTERS);
    setSearch("");
    // Back to the grouping the drills started from.
    if (drillStack.length > 0) setBreakdownBy(drillStack[0].by);
    setDrillStack([]);
  };

  const activeChips: Array<{
    tab: FilterModalTab;
    label: string;
    onClear: () => void;
  }> = [
    ...(filters.stateCodes.length > 0
      ? [
          {
            tab: "states" as const,
            label: `States (${filters.stateCodes.length})`,
            onClear: () =>
              applyFilters({ ...filters, stateCodes: [], lgaCodes: [] }),
          },
        ]
      : []),
    ...(filters.lgaCodes.length > 0
      ? [
          {
            tab: "lgas" as const,
            label: `LGAs (${filters.lgaCodes.length})`,
            onClear: () => applyFilters({ ...filters, lgaCodes: [] }),
          },
        ]
      : []),
    ...(filters.projectTypeIds.length > 0
      ? [
          {
            tab: "deliveryModels" as const,
            label: `Delivery models (${filters.projectTypeIds.length})`,
            onClear: () => applyFilters({ ...filters, projectTypeIds: [] }),
          },
        ]
      : []),
    ...(filters.fundingSourceCodes.length > 0
      ? [
          {
            tab: "fundingSources" as const,
            label: `Funding sources (${filters.fundingSourceCodes.length})`,
            onClear: () => applyFilters({ ...filters, fundingSourceCodes: [] }),
          },
        ]
      : []),
    ...(filters.contractorOrganizationIds.length > 0
      ? [
          {
            tab: "contractors" as const,
            label: `${term("contractor")}s (${filters.contractorOrganizationIds.length})`,
            onClear: () =>
              applyFilters({ ...filters, contractorOrganizationIds: [] }),
          },
        ]
      : []),
    ...(filters.kinds.length > 0 ||
    filters.exceptionsOnly ||
    filters.includeVoided
      ? [
          {
            tab: "paymentTypes" as const,
            label: `Payment types (${
              filters.kinds.length +
              (filters.exceptionsOnly ? 1 : 0) +
              (filters.includeVoided ? 1 : 0)
            })`,
            onClear: () =>
              applyFilters({
                ...filters,
                kinds: [],
                exceptionsOnly: false,
                includeVoided: false,
              }),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-4">
      <section
        aria-label="Payment filters"
        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3"
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openFilterModal("states")}
            className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              activeFilterCount > 0
                ? "border-brand-primary/40 bg-brand-primary/[0.06] text-brand-primary hover:bg-brand-primary/10"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-brand-primary px-1 text-[10px] font-bold text-white tabular-nums">
                {activeFilterCount}
              </span>
            )}
          </button>

          {activeChips.map((chip) => (
            <span
              key={chip.tab}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 py-1 pl-2.5 pr-1.5 text-xs font-medium text-slate-700"
            >
              <button
                type="button"
                onClick={() => openFilterModal(chip.tab)}
                className="hover:text-brand-primary"
              >
                {chip.label}
              </button>
              <button
                type="button"
                onClick={chip.onClear}
                aria-label={`Remove ${chip.label}`}
                className="rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ))}

          {anyFilter && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-xs font-semibold text-brand-primary hover:underline"
            >
              Clear all
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!controlledPeriod && (
            <PeriodFilter
              value={period}
              onChange={setPeriod}
              today={calendar.today}
              fiscalYearStartMonth={calendar.fiscalYearStartMonth}
              compact
            />
          )}
          <span className="text-xs text-slate-500">
            {periodLabel(period, calendar.today, calendar.fiscalYearStartMonth)}
          </span>
        </div>
      </section>

      <PortfolioPaymentsFilterModal
        open={filterModalOpen}
        value={filters}
        onApply={applyFilters}
        onClose={() => setFilterModalOpen(false)}
        deliveryModels={types.map((t) => ({ id: t.id, name: t.name }))}
        contractors={registerOptions?.contractors ?? []}
        contractorLabel={term("contractor")}
        initialTab={filterModalTab}
      />

      {summaryQ.isError && (
        <p className="text-sm text-rose-700">
          The payment totals could not be loaded.
        </p>
      )}
      {summary && (
        <SummaryCards
          s={summary}
          period={periodLabel(
            period,
            calendar.today,
            calendar.fiscalYearStartMonth,
          )}
        />
      )}
      {summary && <MoneyAgainstProgress s={summary} />}

      <PaymentsBreakdownPanel
        by={breakdownBy}
        onByChange={chooseBreakdownBy}
        data={breakdownQ.data}
        loading={breakdownQ.isFetching}
        error={breakdownQ.isError}
        onDrill={drill}
        backTo={lastDrill?.by ?? null}
        onBack={drillBack}
      />

      <StandardTable<PaymentListItem>
        title="Payments"
        subtitle={
          list
            ? `${list.total} payment(s)${filters.includeVoided ? " incl. voided" : ""} · newest first${
                grouping !== "none"
                  ? " · subtotals cover every payment in the period, voided not counted"
                  : ""
              }`
            : undefined
        }
        search={{
          value: search,
          onChange: setSearch,
          placeholder: "Search references, projects",
        }}
        filters={
          <PaymentGroupingControl value={grouping} onChange={setGrouping} />
        }
        headerActions={
          <ExportExcelButton
            onDark
            pending={exportPayments.isPending}
            onClick={() => exportPayments.mutate(exportQuery)}
          />
        }
        columns={withGroupRows(paymentColumns, groupingQ.isFetching)}
        data={listItems}
        keyExtractor={paymentListItemKey}
        onRowClick={(item) => {
          if (item.type === "payment") openPayments(item.payment.projectId);
        }}
        rowClassName={(item) =>
          item.type === "group"
            ? GROUP_ROW_CLASS
            : item.payment.voided
              ? "opacity-70"
              : ""
        }
        loading={listQ.isLoading}
        pageSize={false}
        footer={
          list && list.total > list.pageSize ? (
            <nav
              aria-label="Payments pages"
              className="flex items-center justify-between gap-2 text-xs text-slate-600"
            >
              <span>
                {(list.page - 1) * list.pageSize + 1}–
                {Math.min(list.total, list.page * list.pageSize)} of{" "}
                {list.total}
              </span>
              <span className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPage((n) => Math.max(1, n - 1))}
                  disabled={page <= 1}
                  className="inline-flex items-center rounded-lg border border-slate-200 px-2 py-1 disabled:opacity-40"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span className="tabular-nums">
                  Page {page} of {pageCount}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((n) => Math.min(pageCount, n + 1))}
                  disabled={page >= pageCount}
                  className="inline-flex items-center rounded-lg border border-slate-200 px-2 py-1 disabled:opacity-40"
                  aria-label="Next page"
                >
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            </nav>
          ) : undefined
        }
        emptyState={
          anyFilter
            ? {
                title: "No payments match",
                description: "Change the period or clear the filters.",
              }
            : {
                title: "No payments in this period",
                description:
                  "Payments recorded on the projects you can see appear here.",
              }
        }
      />
    </div>
  );
}

function SummaryCards({
  s,
  period,
}: {
  s: PortfolioPaymentsSummaryDto;
  period: string;
}) {
  const term = useTerm();
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <KpiCard
        title="Gross paid"
        value={formatNaira(s.grossPaidNgn)}
        subtitle={`${period} · interim and final payments`}
        icon={<Receipt className="h-4 w-4" />}
      />
      <KpiCard
        title={`${term("retention")} held`}
        value={formatNaira(s.retentionHeldNgn)}
        subtitle="Held from the period's payments"
        icon={<Landmark className="h-4 w-4" />}
        iconVariant="amber"
      />
      <KpiCard
        title={`${term("retention")} released`}
        value={formatNaira(s.retentionReleasedNgn)}
        subtitle="Releases paid in the period"
        icon={<Undo2 className="h-4 w-4" />}
        iconVariant="slate"
      />
      <KpiCard
        title={`Net paid to ${term("contractor", { lower: true })}s`}
        value={formatNaira(s.netPaidNgn)}
        subtitle={`After ${term("retention", { lower: true })}, releases included`}
        icon={<Wallet className="h-4 w-4" />}
        iconVariant="emerald"
      />
      <KpiCard
        title="Payments"
        value={s.paymentCount.toLocaleString("en-NG")}
        subtitle={`On ${s.projectCount} project(s) · voided not counted`}
        icon={<Hash className="h-4 w-4" />}
        iconVariant="slate"
      />
      <KpiCard
        title="Payments with exceptions"
        value={s.exceptionCount.toLocaleString("en-NG")}
        subtitle={
          s.exceptionCount > 0
            ? "Recorded against a rule, not blocked"
            : "None in the period"
        }
        icon={<AlertTriangle className="h-4 w-4" />}
        iconVariant={s.exceptionCount > 0 ? "rose" : "emerald"}
      />
    </div>
  );
}

/** The IRL "money against progress" view: to date, over the projects matching the filters. */
function MoneyAgainstProgress({ s }: { s: PortfolioPaymentsSummaryDto }) {
  const m = s.moneyVsProgress;
  const gap =
    m.paidPct !== null && m.progressPct !== null
      ? Math.round((m.paidPct - m.progressPct) * 10) / 10
      : null;
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <section
        aria-labelledby="pp-paid-vs-sum"
        className="rounded-2xl border border-slate-200 bg-white p-4"
      >
        <h2
          id="pp-paid-vs-sum"
          className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500"
        >
          Paid against contract sum
        </h2>
        <PaidVsContractSumBar
          paidNgn={m.paidToDateNgn}
          contractSumNgn={m.contractSumNgn > 0 ? m.contractSumNgn : null}
        />
        <p className="mt-1.5 text-[11px] text-slate-500">
          Net paid to date on the {m.projectCount} project(s) matching the
          filters, whatever the period; voided entries not counted.
        </p>
      </section>
      <section
        aria-labelledby="pp-paid-vs-work"
        className="rounded-2xl border border-slate-200 bg-white p-4"
      >
        <h2
          id="pp-paid-vs-work"
          className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500"
        >
          Paid against work done
        </h2>
        {m.paidPct === null || m.progressPct === null ? (
          <p className="text-sm text-slate-600">
            No contract sums recorded on these projects, so payments cannot be
            set against work done.
          </p>
        ) : (
          <div className="space-y-2">
            {/* <Meter
              label="Paid (share of contract sum)"
              pct={m.paidPct}
              tone={gap !== null && gap > 0 ? "warn" : "brand"}
            /> */}
            <Meter
              label="Work done (% complete, weighted by contract sum)"
              pct={m.progressPct}
              tone="ok"
            />
            <p
              className={`text-[11px] ${gap !== null && gap > 0 ? "font-semibold text-amber-800" : "text-slate-500"}`}
            >
              {gap === null
                ? ""
                : gap > 0
                  ? `Paid ${gap} percentage points ahead of work done.`
                  : gap < 0
                    ? `Work done is ${Math.abs(gap)} percentage points ahead of payments.`
                    : "Payments and work done are level."}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

function Meter({
  label,
  pct,
  tone,
}: {
  label: string;
  pct: number;
  tone: "brand" | "ok" | "warn";
}) {
  const width = Math.min(100, Math.max(0, pct));
  const bar =
    tone === "warn"
      ? "bg-amber-500"
      : tone === "ok"
        ? "bg-emerald-600"
        : "bg-brand-primary";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-slate-700">{label}</span>
        <span className="font-semibold tabular-nums text-slate-900">
          {pct}%
        </span>
      </div>
      <div
        className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={width}
      >
        <div
          className={`h-full rounded-full ${bar}`}
          style={{ width: `${width}%` }}
        />
      </div>
    </div>
  );
}

export default PortfolioPaymentsTab;
