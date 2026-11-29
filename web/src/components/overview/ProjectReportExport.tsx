import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { PROJECT_REPORT_SECTIONS, PROJECT_REPORT_SECTION_META, type ProjectReportSection } from "@insite/shared";
import { useAuth } from "../../lib/auth-context";
import { useExportProjectReportMutation } from "../../mutations/screenExports/useScreenExportMutations";
import { ModalActions, ModalShell } from "../common/ModalShell";

/**
 * Project report (2026-11-29): "Export report" on the Overview opens a dialog where the user picks the
 * sections of the PDF (`GET /projects/:id/report.pdf`). The overview part is always included; a
 * section the user may not include is shown disabled. The mutation hook owns the toasts.
 */

const ROW_BASE = "flex items-start gap-3 rounded-xl border p-3 transition-colors";

function rowClass(checked: boolean, disabled: boolean) {
  if (checked) return `${ROW_BASE} border-brand-primary/40 bg-brand-primary/[0.04]${disabled ? "" : " cursor-pointer"}`;
  if (disabled) return `${ROW_BASE} border-slate-200 bg-slate-50 cursor-not-allowed`;
  return `${ROW_BASE} border-slate-200 bg-white hover:border-slate-300 cursor-pointer`;
}

export function ProjectReportButton({ projectId }: { projectId: string }) {
  const [open, setOpen] = useState(false);
  const mutation = useExportProjectReportMutation(projectId);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={mutation.isPending}
        className="inline-flex h-9 items-center gap-2 rounded-xl bg-brand-primary px-4 text-xs font-semibold text-white shadow-sm hover:bg-brand-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-80"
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
        <ProjectReportDialog
          isPending={mutation.isPending}
          onClose={() => setOpen(false)}
          onSubmit={(sections) => mutation.mutate(sections, { onSuccess: () => setOpen(false) })}
        />
      )}
    </>
  );
}

function ProjectReportDialog({
  isPending,
  onClose,
  onSubmit,
}: {
  isPending: boolean;
  onClose: () => void;
  onSubmit: (sections: ProjectReportSection[]) => void;
}) {
  const { hasAnyPermission } = useAuth();
  const allowed = (section: ProjectReportSection) => hasAnyPermission(...PROJECT_REPORT_SECTION_META[section].permissions);
  const [selected, setSelected] = useState<Set<ProjectReportSection>>(() => new Set(PROJECT_REPORT_SECTIONS.filter(allowed)));

  const toggle = (section: ProjectReportSection, checked: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(section);
      else next.delete(section);
      return next;
    });

  return (
    <ModalShell title="Export project report" subtitle="A PDF of this project. Choose what to include." onClose={onClose}>
      <form
        className="space-y-3 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (isPending) return;
          onSubmit(PROJECT_REPORT_SECTIONS.filter((s) => selected.has(s) && allowed(s)));
        }}
      >
        <fieldset className="space-y-2">
          <legend className="sr-only">Sections to include</legend>
          <label className={rowClass(true, true)}>
            <input type="checkbox" className="mt-0.5 accent-brand-primary" checked disabled readOnly />
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-slate-800">Overview</span>
              <span className="block text-[11px] text-slate-500">
                Always included: description, location, sites, contractor, contract sum and key documents.
              </span>
            </span>
          </label>
          {PROJECT_REPORT_SECTIONS.map((section) => {
            const meta = PROJECT_REPORT_SECTION_META[section];
            const canInclude = allowed(section);
            const checked = canInclude && selected.has(section);
            return (
              <label key={section} className={rowClass(checked, !canInclude)}>
                <input
                  type="checkbox"
                  className="mt-0.5 accent-brand-primary"
                  checked={checked}
                  disabled={!canInclude || isPending}
                  onChange={(e) => toggle(section, e.target.checked)}
                />
                <span className="min-w-0">
                  <span className={`block text-xs font-semibold ${canInclude ? "text-slate-800" : "text-slate-500"}`}>{meta.label}</span>
                  <span className="block text-[11px] text-slate-500">{meta.description}</span>
                  {!canInclude && (
                    <span className="mt-1 block text-[11px] font-medium text-slate-500">You do not have access to this section.</span>
                  )}
                </span>
              </label>
            );
          })}
        </fieldset>
        <ModalActions onCancel={onClose} submitLabel="Download PDF" pendingLabel="Preparing…" isPending={isPending} />
      </form>
    </ModalShell>
  );
}
