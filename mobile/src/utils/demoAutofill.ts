/**
 * Client demo, demo builds only: "Fill this page" on the monitoring report form (pure; tested in Node).
 *
 * Import this module ONLY behind the inline build-time flag
 * (`process.env.EXPO_PUBLIC_DEMO_MODE === "true" ? require(...) : null`) so Metro drops it from
 * non-demo bundles (see `config/demoMode.ts` and `utils/demoAccounts.ts`).
 *
 * Fills every unanswered question of one form block with a plausible answer that triggers no rule
 * (no finding, no comment or photo owed). Answered questions, re-check questions (answered live),
 * photos and voice notes are never touched.
 */
import type { VisitFormAnswerInput, VisitFormSnapshotBlock, VisitFormSnapshotField, VisitOverallFinding } from '@insite/shared';
import { answerFor, setAnswerValue, triggeredRules } from './visitForm';

type AnswerValue = VisitFormAnswerInput['value'];

export const DEMO_SHORT_TEXT = 'As planned';
export const DEMO_LONG_TEXT = 'Works progressing as planned; no issues observed on this visit.';
export const DEMO_SUMMARY_MINOR_ISSUES =
  'Works on the block are complete and the site is in good order. Workers were seen without PPE; the contractor was asked to correct it.';
export const DEMO_SUMMARY_SATISFACTORY = 'Works are progressing as planned and the site is in good order. No issues were observed on this visit.';

function isEmptyValue(v: AnswerValue | undefined): boolean {
  return v === null || v === undefined || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0);
}

/** A question counts as answered when it has a value or any capture (a comment alone does not). */
export function isAnswered(answer: VisitFormAnswerInput | null): boolean {
  if (!answer) return false;
  return !isEmptyValue(answer.value) || (answer.captures ?? []).length > 0;
}

/** Whether this value would trigger any rule of the question (photo, comment, finding, above planned). */
function triggersRule(field: VisitFormSnapshotField, value: AnswerValue): boolean {
  const t = triggeredRules(field, { path: field.path, value, comment: null, captures: [] });
  return t.requirePhoto || t.requireComment || t.findingSeverity !== null || t.quantityAbovePlanned;
}

function firstQuiet(field: VisitFormSnapshotField, candidates: AnswerValue[]): AnswerValue {
  return candidates.find((v) => !triggersRule(field, v)) ?? null;
}

/** The demo answer for one question, or null to leave it unanswered. */
export function demoValueFor(field: VisitFormSnapshotField, opts: { today: string }): AnswerValue {
  if (field.recheck || field.path.startsWith('r:')) return null;
  switch (field.type) {
    case 'YES_NO':
      return firstQuiet(field, ['YES', 'NO']);
    case 'RATING_1_5':
      return firstQuiet(field, [4, 3]) ?? 5;
    case 'PERCENTAGE':
      return 100;
    case 'NUMBER': {
      if (field.plannedQuantity !== null) return field.plannedQuantity;
      const base = field.min ?? 1;
      return field.max !== null ? Math.min(base, field.max) : base;
    }
    case 'SINGLE_CHOICE': {
      // A "stage reached" question (unit-complete signal) says complete, in step with % complete = 100.
      const when = field.signal?.kind === 'UNIT_COMPLETE' ? field.signal.when : undefined;
      const completeKey = when && 'equals' in when ? when.equals : undefined;
      const keys = field.options.map((o) => o.key);
      const ordered = typeof completeKey === 'string' && keys.includes(completeKey) ? [completeKey, ...keys.filter((k) => k !== completeKey)] : keys;
      return firstQuiet(field, ordered);
    }
    case 'MULTI_CHOICE': {
      const quiet = field.options.map((o) => o.key).filter((k) => !triggersRule(field, [k]));
      let count = Math.max(1, field.minSelected ?? 1);
      if (field.maxSelected !== null) count = Math.min(count, field.maxSelected);
      if (quiet.length < count) return null;
      const picked = quiet.slice(0, count);
      return triggersRule(field, picked) ? null : picked;
    }
    case 'DATE':
      return opts.today;
    case 'SHORT_TEXT':
      return DEMO_SHORT_TEXT;
    case 'LONG_TEXT':
      return DEMO_LONG_TEXT;
    default:
      // PHOTO, VOICE_NOTE: taken live.
      return null;
  }
}

/** The answers with every unanswered question of `block` filled (each per-unit copy by its own path). */
export function demoAnswersForBlock(block: VisitFormSnapshotBlock, answers: VisitFormAnswerInput[], opts: { today: string }): VisitFormAnswerInput[] {
  let out = answers;
  for (const field of block.fields) {
    if (isAnswered(answerFor(out, field.path))) continue;
    const value = demoValueFor(field, opts);
    if (isEmptyValue(value)) continue;
    out = setAnswerValue(out, field.path, value);
  }
  return out;
}

/** The review page: keeps what is chosen or written, else an overall finding and summary that match. */
export function demoReviewFill(
  current: { overallFinding: VisitOverallFinding | null; summaryText: string },
  findingsToRaise: number
): { overallFinding: VisitOverallFinding; summaryText: string } {
  const overallFinding: VisitOverallFinding = current.overallFinding ?? (findingsToRaise > 0 ? 'MINOR_ISSUES' : 'SATISFACTORY');
  if (current.summaryText.trim().length > 0) return { overallFinding, summaryText: current.summaryText };
  return { overallFinding, summaryText: overallFinding === 'SATISFACTORY' ? DEMO_SUMMARY_SATISFACTORY : DEMO_SUMMARY_MINOR_ISSUES };
}
