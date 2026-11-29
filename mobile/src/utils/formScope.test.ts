/** Runs in Node. Monitoring report form tabs (2026-11-27): the scope banner and tab subtitles. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { VisitFormSnapshot, VisitKind } from '@insite/shared';
import { formatDateRange, shortDate, tabSubtitle, visitScopeText, workPhaseLabel } from './formScope';
import { formScreens } from './visitForm';
import { IDS, snapshotFor } from './__fixtures__/visitFixtures';

/** The routine form with another kind in its context (the fixture pack has two templates). */
const asKind = (s: VisitFormSnapshot, kind: VisitKind, keepFacilities = true): VisitFormSnapshot => ({
  ...s,
  context: { ...s.context, visitKind: kind },
  blocks: keepFacilities ? s.blocks : s.blocks.filter((b) => b.kind !== 'FACILITY'),
});

describe('dates', () => {
  it('formats days without the weekday and ranges with one year when it is the same', () => {
    assert.equal(shortDate('2026-11-03'), '3 Nov 2026');
    assert.equal(shortDate('2026-11-03', false), '3 Nov');
    assert.equal(formatDateRange('2026-11-03', '2026-12-12'), '3 Nov – 12 Dec 2026');
    assert.equal(formatDateRange('2026-12-28', '2027-01-09'), '28 Dec 2026 – 9 Jan 2027');
  });
});

describe('visit scope banner', () => {
  it('SPRINT kinds: the work phase covering the visit date, its name and deliverables', () => {
    const routine = snapshotFor('ROUTINE');
    const b = visitScopeText(routine);
    assert.equal(b.title, 'What this report covers');
    assert.equal(
      b.text,
      'This report covers work phase 1 (1 Nov – 15 Dec 2026) only: the facility units below are the ones scheduled in it and any earlier ones not yet complete, not the whole project.'
    );
    assert.deepEqual(b.details, ['Work phase 1: Substructure', 'Deliverables: Foundations']);
    assert.doesNotMatch(`${b.text} ${b.details.join(' ')}`, /sprint|milestone/i);
    assert.match(visitScopeText(asKind(routine, 'QUARTERLY_ME')).text, /^This report covers work phase 1 /);
  });

  it('SPRINT kinds after the last work phase ended: says so', () => {
    const late = snapshotFor('ROUTINE', { visitDate: '2027-03-10' });
    assert.equal(late.context.sprint?.number, 2);
    assert.equal(
      visitScopeText(late).text,
      'No work phase covers the visit date; the latest, work phase 2 (16 Dec 2026 – 28 Feb 2027), has ended. This report covers its facility units and any earlier ones not yet complete, not the whole project.'
    );
  });

  it('SPRINT kinds without a work phase: no facility sections, as the assembly builds it', () => {
    const early = snapshotFor('ROUTINE', { visitDate: '2026-10-01' });
    assert.equal(early.context.sprint, null);
    assert.equal(early.blocks.some((b) => b.kind === 'FACILITY'), false, 'the assembly puts no facility units in');
    const b = visitScopeText(early);
    assert.equal(b.text, 'No work phase has started by the visit date (1 Oct 2026), so this report has no facility sections.');
    assert.deepEqual(b.details, []);
  });

  it('SPRINT kinds with a work phase but no units in it', () => {
    const routine = snapshotFor('ROUTINE');
    assert.equal(visitScopeText(asKind(routine, 'ROUTINE', false)).text, 'This report covers work phase 1 (1 Nov – 15 Dec 2026) only. No facility units are scheduled in it, so the report has no facility sections.');
  });

  it('ALL, NONE and PICKED kinds', () => {
    const routine = snapshotFor('ROUTINE');
    assert.equal(visitScopeText(asKind(routine, 'BASELINE')).text, 'This report covers every facility unit of the project.');
    assert.equal(visitScopeText(asKind(routine, 'FINAL_EVALUATION')).text, 'This report covers every facility unit of the project.');
    assert.deepEqual(visitScopeText(asKind(routine, 'BASELINE')).details, [], 'no work phase lines for whole-project kinds');
    assert.equal(
      visitScopeText(asKind(routine, 'MOBILISATION_CHECK', false)).text,
      'This mobilisation check has no facility sections: it covers the project as a whole, not single facility units.'
    );
    assert.equal(
      visitScopeText(asKind(routine, 'POST_CLOSURE_EVALUATION', false)).text,
      'This post-closure evaluation has no facility sections: it covers the project as a whole, not single facility units.'
    );
    const adHoc = snapshotFor('AD_HOC', { pickedFacilityIds: [IDS.facClassroom] });
    assert.equal(visitScopeText(adHoc).text, 'This report covers only the facility units picked for this monitoring visit, not the whole project.');
  });
});

describe('tab subtitles', () => {
  it('facility tabs name the work phase on SPRINT kinds and count units; follow-up checks are counted', () => {
    const routine = snapshotFor('ROUTINE', { withRechecks: true });
    const screens = formScreens(routine);
    assert.equal(workPhaseLabel(routine), 'Work phase 1');
    assert.equal(tabSubtitle(screens[0], routine), null, 'fixed sections have none');
    assert.equal(tabSubtitle(screens[1], routine), 'Work phase 1');
    assert.match(tabSubtitle(screens[2], routine) ?? '', /^\d+ follow-up checks?$/);
    const adHoc = snapshotFor('AD_HOC', { pickedFacilityIds: [IDS.facClassroom] });
    assert.equal(tabSubtitle(formScreens(adHoc)[1], adHoc), null, 'no work phase on picked forms');
  });
});
