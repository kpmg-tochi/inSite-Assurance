import { COMPLETION_CERTIFICATE_STATUS_META, type DefectStatus, type HandoverSubmissionDto } from "@insite/shared";
import type { ProjectSummaryDto } from "../../api/types";
import { formatDateShort } from "../../lib/formatters";
import { useClosureChecklistQuery, useProjectCompletionQuery } from "../../queries/closure/useClosureQueries";
import { useDefectTicketsQuery, useHandoverSubmissionsQuery } from "../../queries/closeout/useCloseoutQueries";

export const OPEN_DEFECT_STATUSES: DefectStatus[] = ["OPEN", "ASSIGNED", "RECTIFIED_PENDING_VERIFICATION"];

/** The most recent handover response (the list is not guaranteed to be ordered). */
export function latestHandoverResponse(list: HandoverSubmissionDto[] | undefined): HandoverSubmissionDto | null {
  if (!list || list.length === 0) return null;
  return [...list].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0];
}

/** Short handover state for the stage summary and the Handover tab's status line. */
export function handoverStateLabel(phase: ProjectSummaryDto["constructionPhase"], latest: HandoverSubmissionDto | null): string {
  if (latest) {
    if (!latest.reviewedAt) return "Awaiting review";
    return latest.decision === "ACCEPTED" ? "Accepted" : latest.decision === "ACCEPTED_WITH_SNAGS" ? "Accepted, punch list" : "Rejected";
  }
  if (phase === "ACTIVE_CONSTRUCTION") return "Not started";
  if (phase === "HANDOVER_IN_PROGRESS") return "Awaiting response";
  return "No response recorded";
}

export type CompletionPart = "certificate" | "handover" | "defects" | "closure";
export type CompletionTone = "default" | "good" | "warn" | "bad" | "muted";
export interface CompletionPartState {
  value: string;
  tone: CompletionTone;
  notes: string[];
}

/**
 * Where each part of Completion & handover stands, for the stage summary (cycle tab clean-up,
 * 2026-11-29; it replaces the second line under each tab of the design round of 2026-11-26) and the
 * open-defect count on the Defects tab. Each part reads the query its tab already uses (same keys, so
 * the tab opens from cache); a tab the caller cannot see fires no request. While a query loads its
 * part is left out.
 */
export function useCompletionState(
  project: ProjectSummaryDto,
  visible: { handover: boolean; defects: boolean; closure: boolean }
): { parts: Partial<Record<CompletionPart, CompletionPartState>>; openDefects: number | null } {
  const completion = useProjectCompletionQuery(project.id);
  const submissions = useHandoverSubmissionsQuery(project.id, visible.handover);
  const defects = useDefectTicketsQuery(project.id, visible.defects);
  const checklist = useClosureChecklistQuery(project.id, visible.closure);

  const parts: Partial<Record<CompletionPart, CompletionPartState>> = {};
  let openDefects: number | null = null;

  if (completion.data) {
    const cert = completion.data.certificate;
    parts.certificate = !cert
      ? { value: "Not drafted", tone: "muted", notes: [] }
      : cert.status === "ISSUED"
        ? { value: "Issued", tone: "good", notes: cert.issuedAt ? [formatDateShort(cert.issuedAt)] : [] }
        : {
            value: COMPLETION_CERTIFICATE_STATUS_META[cert.status].label,
            tone: cert.status === "REVOKED" ? "bad" : "default",
            notes: cert.status === "REVOKED" ? [] : [`${cert.signedCount} of ${cert.slots.length} signed`],
          };
  }
  if (visible.handover && submissions.data) {
    const latest = latestHandoverResponse(submissions.data);
    const label = handoverStateLabel(project.constructionPhase, latest);
    const tone: CompletionTone = label.startsWith("Accepted") ? "good" : label === "Rejected" ? "bad" : label.startsWith("Awaiting") ? "warn" : "muted";
    parts.handover = { value: label, tone, notes: latest?.decision === "ACCEPTED_WITH_SNAGS" ? ["Punch list items become defects"] : [] };
  }
  if (visible.defects && defects.data) {
    const open = defects.data.filter((t) => OPEN_DEFECT_STATUSES.includes(t.status));
    const overdue = open.filter((t) => t.isOverdue).length;
    openDefects = open.length;
    parts.defects =
      defects.data.length === 0
        ? { value: "None raised", tone: "muted", notes: [] }
        : open.length === 0
          ? { value: "None open", tone: "good", notes: [`${defects.data.length} closed`] }
          : {
              value: `${open.length} open`,
              tone: overdue > 0 ? "bad" : "warn",
              notes: [overdue > 0 ? `${overdue} overdue` : null, `${defects.data.length} raised in total`].filter((n): n is string => Boolean(n)),
            };
  }
  if (visible.closure && checklist.data) {
    const c = checklist.data;
    const total = c.beforeClose.length + c.beforeArchive.length;
    const done = c.progress.beforeClose.done + c.progress.beforeArchive.done;
    if (total > 0) {
      parts.closure = {
        value: `${done} of ${total} done`,
        tone: done === total ? "good" : "default",
        notes: [
          c.beforeClose.length > 0 ? `Before closing: ${c.progress.beforeClose.done} of ${c.beforeClose.length}` : null,
          c.beforeArchive.length > 0 ? `Before archiving: ${c.progress.beforeArchive.done} of ${c.beforeArchive.length}` : null,
        ].filter((n): n is string => Boolean(n)),
      };
    }
  }
  return { parts, openDefects };
}
