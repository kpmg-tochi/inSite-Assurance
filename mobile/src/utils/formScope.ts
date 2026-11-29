/**
 * Monitoring report form tabs (2026-11-27): what a frozen form covers, in words (pure; tested in Node).
 * A routine or quarterly M&E report is about the current work phase, not the whole project; the
 * banner at the top of the form and the review says so. The sentences follow what the shared
 * assembly (`unitsForVisit` / `assembleVisitForm`) put in the snapshot:
 *
 * - SPRINT kinds: the units active in the work phase found by `sprintForDate` (the one covering the
 *   visit date, else the latest one started before it) plus earlier units not yet complete; no work
 *   phase started by the visit date means no facility units at all;
 * - ALL kinds: every unit of the project; NONE kinds: no facility sections; PICKED (Ad hoc): the units
 *   of the facilities picked for the visit.
 *
 * User-facing text says "work phase", never "sprint".
 */
import { VISIT_KIND_META, type VisitFormSnapshot } from '@insite/shared';
import { formatDay } from './visitText';
import type { FormScreen } from './visitForm';

/** "3 Nov 2026" / "3 Nov" (the app's day format without the weekday). */
export function shortDate(date: string, withYear = true): string {
  return formatDay(date, withYear).replace(/^\S+\s/, '');
}

/** "3 Nov – 12 Dec 2026"; "28 Dec 2026 – 9 Jan 2027" across a year. */
export function formatDateRange(start: string, end: string): string {
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return `${shortDate(start, !sameYear)} – ${shortDate(end, true)}`;
}

export interface FormScopeBanner {
  title: string;
  /** The main sentence. */
  text: string;
  /** Extra lines: the work phase's name and deliverables, when the form has them. */
  details: string[];
}

export const FORM_SCOPE_TITLE = 'What this report covers';

type ScopeSnapshot = Pick<VisitFormSnapshot, 'context' | 'blocks'>;

function lowerFirst(s: string): string {
  return s.length > 1 && s[1] === s[1].toLowerCase() ? s[0].toLowerCase() + s.slice(1) : s;
}

/** The work phase the form was built for, as a label ("Work phase 2"), or null. */
export function workPhaseLabel(snapshot: ScopeSnapshot): string | null {
  return snapshot.context.sprint ? `Work phase ${snapshot.context.sprint.number}` : null;
}

/**
 * The scope banner of a visit form, from its frozen snapshot: which facility units the report covers
 * and why (work phase, whole project, none, picked).
 */
export function visitScopeText(snapshot: ScopeSnapshot): FormScopeBanner {
  const { visitKind, visitDate, sprint } = snapshot.context;
  const meta = VISIT_KIND_META[visitKind];
  const hasFacilities = snapshot.blocks.some((b) => b.kind === 'FACILITY');
  const details: string[] = [];
  let text: string;

  switch (meta.facilityRule) {
    case 'SPRINT': {
      if (!sprint) {
        text = `No work phase has started by the visit date (${shortDate(visitDate)}), so this report has no facility sections.`;
        break;
      }
      const phase = `work phase ${sprint.number} (${formatDateRange(sprint.startDate, sprint.endDate)})`;
      if (!hasFacilities) {
        text = `This report covers ${phase} only. No facility units are scheduled in it, so the report has no facility sections.`;
      } else if (visitDate > sprint.endDate) {
        text = `No work phase covers the visit date; the latest, ${phase}, has ended. This report covers its facility units and any earlier ones not yet complete, not the whole project.`;
      } else {
        text = `This report covers ${phase} only: the facility units below are the ones scheduled in it and any earlier ones not yet complete, not the whole project.`;
      }
      if (sprint.name.trim()) details.push(`Work phase ${sprint.number}: ${sprint.name.trim()}`);
      if (sprint.deliverables.trim()) details.push(`Deliverables: ${sprint.deliverables.trim()}`);
      break;
    }
    case 'ALL':
      text = hasFacilities
        ? 'This report covers every facility unit of the project.'
        : 'This report covers every facility unit of the project; the project has none yet, so the report has no facility sections.';
      break;
    case 'NONE':
      text = `This ${lowerFirst(meta.noun)} has no facility sections: it covers the project as a whole, not single facility units.`;
      break;
    case 'PICKED':
      text = 'This report covers only the facility units picked for this monitoring visit, not the whole project.';
      break;
  }
  return { title: FORM_SCOPE_TITLE, text, details };
}

/**
 * The line under a tab's heading: a facility tab's work phase (SPRINT kinds), a follow-up checks
 * tab's item count; null for other sections.
 */
export function tabSubtitle(screen: Pick<FormScreen, 'kind' | 'fields'>, snapshot: ScopeSnapshot): string | null {
  if (screen.kind === 'FACILITY') {
    // The block title already counts the units ("Classroom block · 2 units").
    const phase = VISIT_KIND_META[snapshot.context.visitKind].facilityRule === 'SPRINT' ? workPhaseLabel(snapshot) : null;
    return phase;
  }
  if (screen.kind === 'RECHECK') {
    const n = screen.fields.length;
    return `${n} follow-up check${n === 1 ? '' : 's'}`;
  }
  return null;
}
