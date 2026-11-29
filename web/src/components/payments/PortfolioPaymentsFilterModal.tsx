import { useEffect, useMemo, useState } from "react";
import { Check, Search } from "lucide-react";
import {
  FUNDING_SOURCES,
  NIGERIA_STATES,
  PAYMENT_KIND_LABELS,
  PaymentKindEnum,
  lgaByCode,
  lgasOfState,
  stateByCode,
  zoneName,
  type PaymentKind,
} from "@insite/shared";
import { ModalShell } from "../common/ModalShell";
import { TAB_LIST_CLASS, tabItemClass } from "../common/Tabs";

export interface PortfolioPaymentFilters {
  stateCodes: string[];
  lgaCodes: string[];
  projectTypeIds: string[];
  fundingSourceCodes: string[];
  contractorOrganizationIds: string[];
  kinds: PaymentKind[];
  exceptionsOnly: boolean;
  includeVoided: boolean;
}

export const NO_PORTFOLIO_PAYMENT_FILTERS: PortfolioPaymentFilters = {
  stateCodes: [],
  lgaCodes: [],
  projectTypeIds: [],
  fundingSourceCodes: [],
  contractorOrganizationIds: [],
  kinds: [],
  exceptionsOnly: false,
  includeVoided: false,
};

export type FilterModalTab =
  | "states"
  | "lgas"
  | "deliveryModels"
  | "fundingSources"
  | "contractors"
  | "paymentTypes";

export function countActiveFilters(f: PortfolioPaymentFilters): number {
  return (
    f.stateCodes.length +
    f.lgaCodes.length +
    f.projectTypeIds.length +
    f.fundingSourceCodes.length +
    f.contractorOrganizationIds.length +
    f.kinds.length +
    (f.exceptionsOnly ? 1 : 0) +
    (f.includeVoided ? 1 : 0)
  );
}

function toggleItem<T>(list: readonly T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

const SORTED_STATES = [...NIGERIA_STATES].sort((a, b) =>
  a.name.localeCompare(b.name),
);

export function PortfolioPaymentsFilterModal({
  open,
  value,
  onApply,
  onClose,
  deliveryModels,
  contractors,
  contractorLabel,
  initialTab = "states",
}: {
  open: boolean;
  value: PortfolioPaymentFilters;
  onApply: (next: PortfolioPaymentFilters) => void;
  onClose: () => void;
  deliveryModels: Array<{ id: string; name: string }>;
  contractors: Array<{ id: string; name: string }>;
  contractorLabel: string;
  initialTab?: FilterModalTab;
}) {
  const [draft, setDraft] = useState<PortfolioPaymentFilters>(value);
  const [activeTab, setActiveTab] = useState<FilterModalTab>(initialTab);
  const [searchText, setSearchText] = useState("");

  useEffect(() => {
    if (open) {
      setDraft(value);
      setActiveTab(initialTab);
      setSearchText("");
    }
  }, [open, value, initialTab]);

  // Clear search input whenever switching tabs.
  const selectTab = (tab: FilterModalTab) => {
    setActiveTab(tab);
    setSearchText("");
  };

  const tabs = useMemo(() => {
    const items: Array<{
      id: FilterModalTab;
      label: string;
      active: boolean;
      count: number;
    }> = [
      {
        id: "states",
        label: "States",
        active: draft.stateCodes.length > 0,
        count: draft.stateCodes.length,
      },
      {
        id: "lgas",
        label: "LGAs",
        active: draft.lgaCodes.length > 0,
        count: draft.lgaCodes.length,
      },
    ];
    if (deliveryModels.length > 0) {
      items.push({
        id: "deliveryModels",
        label: "Delivery models",
        active: draft.projectTypeIds.length > 0,
        count: draft.projectTypeIds.length,
      });
    }
    items.push({
      id: "fundingSources",
      label: "Funding sources",
      active: draft.fundingSourceCodes.length > 0,
      count: draft.fundingSourceCodes.length,
    });
    if (contractors.length > 0) {
      items.push({
        id: "contractors",
        label: `${contractorLabel}s`,
        active: draft.contractorOrganizationIds.length > 0,
        count: draft.contractorOrganizationIds.length,
      });
    }
    const paymentTypeCount =
      draft.kinds.length +
      (draft.exceptionsOnly ? 1 : 0) +
      (draft.includeVoided ? 1 : 0);
    items.push({
      id: "paymentTypes",
      label: "Payment types",
      active: paymentTypeCount > 0,
      count: paymentTypeCount,
    });
    return items;
  }, [draft, deliveryModels.length, contractors.length, contractorLabel]);

  const query = searchText.trim().toLowerCase();

  const filteredStates = useMemo(
    () =>
      query
        ? SORTED_STATES.filter(
            (s) =>
              s.name.toLowerCase().includes(query) ||
              (zoneName(s.zone)?.toLowerCase().includes(query) ?? false),
          )
        : SORTED_STATES,
    [query],
  );

  const lgaGroups = useMemo(() => {
    const selectedStates = [...draft.stateCodes]
      .map((code) => stateByCode(code))
      .filter((s): s is NonNullable<typeof s> => Boolean(s))
      .sort((a, b) => a.name.localeCompare(b.name));

    return selectedStates
      .map((state) => {
        const lgas = [...lgasOfState(state.code)]
          .sort((a, b) => a.name.localeCompare(b.name))
          .filter(
            (l) =>
              !query ||
              l.name.toLowerCase().includes(query) ||
              state.name.toLowerCase().includes(query),
          );
        return { state, lgas };
      })
      .filter((g) => g.lgas.length > 0);
  }, [draft.stateCodes, query]);

  const filteredContractors = useMemo(() => {
    const sorted = [...contractors].sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    return query
      ? sorted.filter((c) => c.name.toLowerCase().includes(query))
      : sorted;
  }, [contractors, query]);

  if (!open) return null;

  const toggleState = (code: string) => {
    setDraft((prev) => {
      const nextStates = toggleItem(prev.stateCodes, code);
      const stateSet = new Set(nextStates);
      // Drop any selected LGAs whose parent state was unchecked.
      const nextLgas = prev.lgaCodes.filter((lgaCode) => {
        const lga = lgaByCode(lgaCode);
        return lga ? stateSet.has(lga.stateCode) : false;
      });
      return { ...prev, stateCodes: nextStates, lgaCodes: nextLgas };
    });
  };

  const totalDraftCount = countActiveFilters(draft);

  return (
    <ModalShell
      title="Filter payments"
      subtitle="Select one or more options across categories, then apply."
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      <div className="flex flex-col">
        {/* Category tab switcher */}
        <div className="border-b border-slate-200 px-5 py-3">
          <div
            role="tablist"
            aria-label="Filter categories"
            className={`${TAB_LIST_CLASS} w-fit mx-auto`}
          >
            {tabs.map((t) => {
              const selected = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => selectTab(t.id)}
                  className={`${tabItemClass(selected)} inline-flex items-center gap-1.5`}
                >
                  <span>{t.label}</span>
                  {t.active && (
                    <span
                      className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                        selected
                          ? "bg-white/20 text-white"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                      aria-label={`${t.count} selected`}
                    >
                      <Check
                        className="h-3 w-3 stroke-[2.5]"
                        aria-hidden="true"
                      />
                      {t.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active tab content */}
        <div className="min-h-[300px] max-h-[52vh] overflow-y-auto px-5 py-4">
          {activeTab === "states" && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <SearchInput
                  value={searchText}
                  onChange={setSearchText}
                  placeholder="Search states…"
                />
                {draft.stateCodes.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({ ...d, stateCodes: [], lgaCodes: [] }))
                    }
                    className="shrink-0 text-xs font-semibold text-brand-primary hover:underline"
                  >
                    Clear ({draft.stateCodes.length})
                  </button>
                )}
              </div>
              {filteredStates.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  No states match "{searchText}".
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {filteredStates.map((s) => (
                    <ChecklistRow
                      key={s.code}
                      checked={draft.stateCodes.includes(s.code)}
                      onChange={() => toggleState(s.code)}
                      label={s.name}
                      secondary={zoneName(s.zone) ?? undefined}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "lgas" && (
            <div className="space-y-3">
              {draft.stateCodes.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center">
                  <p className="text-sm font-medium text-slate-700">
                    Select one or more states first
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    LGAs will appear here for the states you choose.
                  </p>
                  <button
                    type="button"
                    onClick={() => selectTab("states")}
                    className="mt-3 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Choose states
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <SearchInput
                      value={searchText}
                      onChange={setSearchText}
                      placeholder="Search LGAs in selected states…"
                    />
                    {draft.lgaCodes.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((d) => ({ ...d, lgaCodes: [] }))
                        }
                        className="shrink-0 text-xs font-semibold text-brand-primary hover:underline"
                      >
                        Clear ({draft.lgaCodes.length})
                      </button>
                    )}
                  </div>
                  {lgaGroups.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-500">
                      No LGAs match "{searchText}".
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {lgaGroups.map(({ state, lgas }) => (
                        <div key={state.code}>
                          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                            {state.name}
                          </p>
                          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                            {lgas.map((lga) => (
                              <ChecklistRow
                                key={lga.code}
                                checked={draft.lgaCodes.includes(lga.code)}
                                onChange={() =>
                                  setDraft((d) => ({
                                    ...d,
                                    lgaCodes: toggleItem(d.lgaCodes, lga.code),
                                  }))
                                }
                                label={lga.name}
                              />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {activeTab === "deliveryModels" && (
            <div className="space-y-2">
              {draft.projectTypeIds.length > 0 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({ ...d, projectTypeIds: [] }))
                    }
                    className="text-xs font-semibold text-brand-primary hover:underline"
                  >
                    Clear ({draft.projectTypeIds.length})
                  </button>
                </div>
              )}
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {deliveryModels.map((t) => (
                  <ChecklistRow
                    key={t.id}
                    checked={draft.projectTypeIds.includes(t.id)}
                    onChange={() =>
                      setDraft((d) => ({
                        ...d,
                        projectTypeIds: toggleItem(d.projectTypeIds, t.id),
                      }))
                    }
                    label={t.name}
                  />
                ))}
              </div>
            </div>
          )}

          {activeTab === "fundingSources" && (
            <div className="space-y-2">
              {draft.fundingSourceCodes.length > 0 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({ ...d, fundingSourceCodes: [] }))
                    }
                    className="text-xs font-semibold text-brand-primary hover:underline"
                  >
                    Clear ({draft.fundingSourceCodes.length})
                  </button>
                </div>
              )}
              <div className="grid grid-cols-1 gap-1.5">
                {FUNDING_SOURCES.map((f) => (
                  <ChecklistRow
                    key={f.code}
                    checked={draft.fundingSourceCodes.includes(f.code)}
                    onChange={() =>
                      setDraft((d) => ({
                        ...d,
                        fundingSourceCodes: toggleItem(
                          d.fundingSourceCodes,
                          f.code,
                        ),
                      }))
                    }
                    label={f.label}
                  />
                ))}
              </div>
            </div>
          )}

          {activeTab === "contractors" && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <SearchInput
                  value={searchText}
                  onChange={setSearchText}
                  placeholder={`Search ${contractorLabel.toLowerCase()}s…`}
                />
                {draft.contractorOrganizationIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({ ...d, contractorOrganizationIds: [] }))
                    }
                    className="shrink-0 text-xs font-semibold text-brand-primary hover:underline"
                  >
                    Clear ({draft.contractorOrganizationIds.length})
                  </button>
                )}
              </div>
              {filteredContractors.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  No {contractorLabel.toLowerCase()}s match "{searchText}".
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {filteredContractors.map((c) => (
                    <ChecklistRow
                      key={c.id}
                      checked={draft.contractorOrganizationIds.includes(c.id)}
                      onChange={() =>
                        setDraft((d) => ({
                          ...d,
                          contractorOrganizationIds: toggleItem(
                            d.contractorOrganizationIds,
                            c.id,
                          ),
                        }))
                      }
                      label={c.name}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "paymentTypes" && (
            <div className="space-y-4">
              <div>
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Payment type
                </p>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {PaymentKindEnum.options.map((kind) => (
                    <ChecklistRow
                      key={kind}
                      checked={draft.kinds.includes(kind)}
                      onChange={() =>
                        setDraft((d) => ({
                          ...d,
                          kinds: toggleItem(d.kinds, kind),
                        }))
                      }
                      label={PAYMENT_KIND_LABELS[kind]}
                    />
                  ))}
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Status & checks
                </p>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  <ChecklistRow
                    checked={draft.exceptionsOnly}
                    onChange={() =>
                      setDraft((d) => ({
                        ...d,
                        exceptionsOnly: !d.exceptionsOnly,
                      }))
                    }
                    label="Exceptions only"
                    secondary="Only payments flagged against a rule"
                  />
                  <ChecklistRow
                    checked={draft.includeVoided}
                    onChange={() =>
                      setDraft((d) => ({
                        ...d,
                        includeVoided: !d.includeVoided,
                      }))
                    }
                    label="Show voided"
                    secondary="Include voided entries in the list"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/80 px-5 py-3">
          <button
            type="button"
            disabled={totalDraftCount === 0}
            onClick={() => setDraft(NO_PORTFOLIO_PAYMENT_FILTERS)}
            className="text-xs font-semibold text-slate-600 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Clear all
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onApply(draft);
                onClose();
              }}
              className="rounded-lg bg-brand-primary px-4 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover"
            >
              Apply filters{totalDraftCount > 0 ? ` (${totalDraftCount})` : ""}
            </button>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}

function SearchInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
}) {
  return (
    <div className="relative flex-1">
      <Search
        className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
        aria-hidden="true"
      />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-brand-primary focus:outline-none focus:ring-2 focus:ring-brand-primary/20"
      />
    </div>
  );
}

function ChecklistRow({
  checked,
  onChange,
  label,
  secondary,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  secondary?: string;
}) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-xs transition ${
        checked
          ? "border-brand-primary/40 bg-brand-primary/[0.04] text-slate-900"
          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded border-slate-300 text-brand-primary focus:ring-brand-primary"
      />
      <span className="min-w-0 flex-1">
        <span className="block font-medium leading-snug">{label}</span>
        {secondary && (
          <span className="block text-[11px] text-slate-500">{secondary}</span>
        )}
      </span>
    </label>
  );
}
