/**
 * Monitoring report form tabs (2026-11-27): one tab per form block, filled in any order (pure; tested
 * in Node). Used by the visit form and the needs field verification form. Completeness is the same
 * check the screens already run (`checkDraft` / `checkVerificationDraft`: blocking errors, required
 * answers, comments a rule asks for, photo gaps, captures no longer on the phone, a site's location):
 * a tab is complete when that check has nothing for its block.
 *
 * Marks are icon plus words, never colour alone. A tab the officer has not opened yet (and has not
 * answered anything in) shows a muted "not opened yet" mark instead of the warning, until the
 * officer tries to go to the review: then every incomplete tab shows the warning.
 */
import type { VisitFormAnswerInput } from '@insite/shared';
import type { DraftCheck, FormIssue, FormScreen } from './visitForm';

export type TabMark = 'DONE' | 'INCOMPLETE' | 'NOT_OPENED';

export interface FormTab {
  key: string;
  index: number;
  /** The block's full title (body heading, screen readers). */
  title: string;
  /** The chip's short label: the facility's name for facility blocks, "Follow-up checks" for re-checks. */
  chipTitle: string;
  /** Issues of this block (errors, missing answers, rule comments, photo gaps). */
  issues: FormIssue[];
  complete: boolean;
  mark: TabMark;
  /** "Complete", "2 to fix", "Not opened yet". */
  statusText: string;
  /** "Section 2 of 5, Health and safety, incomplete: 2 to fix". */
  a11yLabel: string;
}

export interface FormTabsOptions {
  /** Tabs opened this session or already answered in (see `answeredTabKeys`). */
  visited: ReadonlySet<string>;
  /** The officer tried to go to the review: every incomplete tab shows its warning. */
  showAll?: boolean;
}

type TabScreen = Pick<FormScreen, 'key' | 'title'> & Partial<Pick<FormScreen, 'kind' | 'facility'>>;

/** A short chip label: facility blocks by the facility's name (their title adds the unit count). */
export function tabChipTitle(s: TabScreen): string {
  if (s.kind === 'FACILITY' && s.facility) return s.facility.name;
  if (s.kind === 'RECHECK') return 'Follow-up checks';
  return s.title;
}

function toFixText(n: number): string {
  return `${n} to fix`;
}

/** The tabs of a form with their completeness and mark, in form order. */
export function formTabs(screens: TabScreen[], check: Pick<DraftCheck, 'byScreen'>, opts: FormTabsOptions): FormTab[] {
  const total = screens.length;
  return screens.map((s, index) => {
    const issues = check.byScreen.get(s.key) ?? [];
    const complete = issues.length === 0;
    const mark: TabMark = complete ? 'DONE' : opts.showAll || opts.visited.has(s.key) ? 'INCOMPLETE' : 'NOT_OPENED';
    const statusText = mark === 'DONE' ? 'Complete' : mark === 'INCOMPLETE' ? toFixText(issues.length) : 'Not opened yet';
    const state = mark === 'DONE' ? 'complete' : mark === 'INCOMPLETE' ? `incomplete: ${toFixText(issues.length)}` : 'incomplete, not opened yet';
    return { key: s.key, index, title: s.title, chipTitle: tabChipTitle(s), issues, complete, mark, statusText, a11yLabel: `Section ${index + 1} of ${total}, ${s.title}, ${state}` };
  });
}

export interface TabSubmitGate {
  /** Every tab is complete: the review (and submit) may open. */
  ready: boolean;
  incompleteCount: number;
  /** "2 sections incomplete", null when ready. */
  reason: string | null;
  /** Where tapping the reason goes: the first incomplete tab. */
  firstIncompleteIndex: number | null;
}

export function incompleteSectionsText(n: number): string {
  return `${n} section${n === 1 ? '' : 's'} incomplete`;
}

/** Whether the report can go to review and submit: only when every tab is complete. */
export function tabSubmitGate(tabs: Pick<FormTab, 'complete' | 'index'>[]): TabSubmitGate {
  const incomplete = tabs.filter((t) => !t.complete);
  if (incomplete.length === 0) return { ready: true, incompleteCount: 0, reason: null, firstIncompleteIndex: null };
  return { ready: false, incompleteCount: incomplete.length, reason: incompleteSectionsText(incomplete.length), firstIncompleteIndex: incomplete[0].index };
}

function hasContent(a: VisitFormAnswerInput): boolean {
  const v = a.value;
  const valued = !(v === null || v === undefined || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0));
  return valued || Boolean(a.comment?.trim()) || (a.captures ?? []).length > 0;
}

/**
 * Tabs the officer has already worked in (an answer, comment or capture on one of its questions):
 * they count as visited when a saved draft is opened again, so their marks show at once.
 */
export function answeredTabKeys(screens: Pick<FormScreen, 'key' | 'fields'>[], answers: VisitFormAnswerInput[]): Set<string> {
  const answered = new Set(answers.filter(hasContent).map((a) => a.path));
  const out = new Set<string>();
  for (const s of screens) if (s.fields.some((f) => answered.has(f.path))) out.add(s.key);
  return out;
}

/** The visited set with one more tab (a new set when it changes, so React sees the change). */
export function withVisited(visited: ReadonlySet<string>, key: string | null | undefined): ReadonlySet<string> {
  if (!key || visited.has(key)) return visited;
  return new Set([...visited, key]);
}

/** "Section 2 of 5" for the header. */
export function tabPositionText(index: number, total: number): string {
  return `Section ${index + 1} of ${total}`;
}
