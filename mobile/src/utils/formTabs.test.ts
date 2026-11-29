/** Runs in Node. Monitoring report form tabs (2026-11-27): per-tab completeness, marks and the submit gate. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { VisitFormAnswerInput } from '@insite/shared';
import { answeredPaths, answeredTabKeys, changedAnswerPaths, formTabs, incompleteSectionsText, tabPositionText, tabSubmitGate, visibleIssues, withTouched, withVisited } from './formTabs';
import { addAnswerCapture, checkDraft, formScreens, setAnswerComment, setAnswerValue, type PhoneCaptureFact } from './visitForm';
import type { VisitDraft } from './visitModel';
import { IDS, snapshotFor, uuid } from './__fixtures__/visitFixtures';

const routine = snapshotFor('ROUTINE');
const screens = formScreens(routine);
const ok = (id: string): PhoneCaptureFact => ({ clientCaptureId: id, hasFix: true, isMocked: false, geofenceStatus: 'INSIDE' });
const C = { site: uuid(601), u1: uuid(602), u2: uuid(603), outside: uuid(604) };

function draftOf(answers: VisitFormAnswerInput[]): VisitDraft {
  return {
    id: uuid(900),
    visitId: uuid(100),
    projectId: IDS.project,
    formSnapshotId: uuid(300),
    formHash: 'a'.repeat(64),
    answers,
    // The review's own fields are left empty on purpose: they never make a tab incomplete.
    overallFinding: null,
    summaryText: '',
    siteLogEntryIds: [],
    checkInId: null,
    correctsSubmissionId: null,
    startedAt: '2026-11-27T08:00:00.000Z',
    updatedAt: '2026-11-27T08:00:00.000Z',
    remap: null,
  };
}

function generalDone(a: VisitFormAnswerInput[] = []): VisitFormAnswerInput[] {
  a = setAnswerValue(a, 's:GENERAL/contractor_on_site', 'YES');
  a = setAnswerValue(a, 's:GENERAL/overall', 'satisfactory');
  return addAnswerCapture(a, 's:GENERAL/site_photos', { clientCaptureId: C.site, kind: 'PHOTO' });
}

function classroomDone(a: VisitFormAnswerInput[] = []): VisitFormAnswerInput[] {
  a = setAnswerValue(a, `f:CLASSROOM/progress@${IDS.u1}`, 40);
  a = setAnswerValue(a, `f:CLASSROOM/progress@${IDS.u2}`, 25);
  a = addAnswerCapture(a, 'f:CLASSROOM/unit_photos', { clientCaptureId: C.u1, unitId: IDS.u1, kind: 'PHOTO' });
  a = addAnswerCapture(a, 'f:CLASSROOM/unit_photos', { clientCaptureId: C.u2, unitId: IDS.u2, kind: 'PHOTO' });
  return setAnswerValue(a, 'f:CLASSROOM/quality', 'YES');
}

const facts = [ok(C.site), ok(C.u1), ok(C.u2)];
const tabsFor = (answers: VisitFormAnswerInput[], opts: { visited?: string[]; showAll?: boolean; facts?: PhoneCaptureFact[] } = {}) =>
  formTabs(screens, checkDraft(routine, draftOf(answers), opts.facts ?? facts), { visited: new Set(opts.visited ?? []), showAll: opts.showAll });

describe('tab completeness', () => {
  it('an untouched form: every tab incomplete, none in warning until opened or the review is tried', () => {
    const tabs = tabsFor([]);
    assert.deepEqual(tabs.map((t) => t.key), ['s:GENERAL', 'f:CLASSROOM']);
    assert.deepEqual(tabs.map((t) => t.complete), [false, false]);
    assert.deepEqual(tabs.map((t) => t.mark), ['NOT_OPENED', 'NOT_OPENED']);
    assert.equal(tabs[0].statusText, 'Not opened yet');
    assert.equal(tabs[0].a11yLabel, 'Section 1 of 2, General, incomplete, not opened yet');

    const opened = tabsFor([], { visited: ['s:GENERAL'] });
    assert.deepEqual(opened.map((t) => t.mark), ['INCOMPLETE', 'NOT_OPENED']);
    assert.match(opened[0].statusText, /^\d+ to fix$/);
    assert.match(opened[0].a11yLabel, /^Section 1 of 2, General, incomplete: \d+ to fix$/);

    assert.deepEqual(tabsFor([], { showAll: true }).map((t) => t.mark), ['INCOMPLETE', 'INCOMPLETE']);
  });

  it('tabs are complete in any order, each on its own block only', () => {
    const onlyFacility = tabsFor(classroomDone());
    assert.deepEqual(onlyFacility.map((t) => t.complete), [false, true]);
    assert.equal(onlyFacility[1].mark, 'DONE');
    assert.equal(onlyFacility[1].statusText, 'Complete');
    assert.equal(onlyFacility[1].a11yLabel, 'Section 2 of 2, Classroom block · 2 units, complete');
    assert.deepEqual(onlyFacility.map((t) => t.chipTitle), ['General', 'Classroom block'], 'facility chips use the facility name');
    assert.deepEqual(tabsFor(generalDone()).map((t) => t.complete), [true, false]);
    assert.deepEqual(tabsFor(classroomDone(generalDone())).map((t) => t.mark), ['DONE', 'DONE']);
  });

  it('a comment a rule asks for keeps the tab incomplete until written', () => {
    let a = setAnswerValue(generalDone(), 's:GENERAL/contractor_on_site', 'NO');
    const [general] = tabsFor(a, { visited: ['s:GENERAL'] });
    assert.equal(general.complete, false);
    assert.ok(general.issues.some((i) => i.code === 'COMMENT_REQUIRED'));
    a = setAnswerComment(a, 's:GENERAL/contractor_on_site', 'Site closed for the holiday');
    assert.equal(tabsFor(a)[0].complete, true);
  });

  it('photo gaps count: a missing unit photo, a rule photo, a photo outside the boundary', () => {
    const noU2 = classroomDone().map((x) => (x.path === 'f:CLASSROOM/unit_photos' ? { ...x, captures: x.captures!.filter((c) => c.clientCaptureId !== C.u2) } : x));
    const facility = tabsFor(noU2)[1];
    assert.equal(facility.complete, false);
    assert.ok(facility.issues.some((i) => i.code === 'UNIT_PHOTO_MISSING'));

    const rulePhoto = setAnswerValue(classroomDone(), 'f:CLASSROOM/quality', 'NO');
    assert.ok(tabsFor(rulePhoto)[1].issues.some((i) => i.code === 'PHOTO_REQUIRED_BY_RULE'));

    const outside = addAnswerCapture(generalDone([]).map((x) => (x.path === 's:GENERAL/site_photos' ? { ...x, captures: [] } : x)), 's:GENERAL/site_photos', {
      clientCaptureId: C.outside,
      kind: 'PHOTO',
    });
    const general = tabsFor(outside, { facts: [...facts, { clientCaptureId: C.outside, hasFix: true, isMocked: false, geofenceStatus: 'OUTSIDE' }] })[0];
    assert.equal(general.complete, false);
    assert.ok(general.issues.some((i) => i.code === 'PHOTO_OUTSIDE_BOUNDARY'));
  });
});

describe('submit gate', () => {
  it('ready only when every tab is complete; the reason names the count and the first incomplete tab', () => {
    const none = tabSubmitGate(tabsFor([]));
    assert.deepEqual(none, { ready: false, incompleteCount: 2, reason: '2 sections incomplete', firstIncompleteIndex: 0 });
    const one = tabSubmitGate(tabsFor(generalDone()));
    assert.deepEqual(one, { ready: false, incompleteCount: 1, reason: '1 section incomplete', firstIncompleteIndex: 1 });
    assert.deepEqual(tabSubmitGate(tabsFor(classroomDone(generalDone()))), { ready: true, incompleteCount: 0, reason: null, firstIncompleteIndex: null });
    assert.equal(incompleteSectionsText(3), '3 sections incomplete');
  });

  it('the review fields (overall finding, summary) do not hold the tabs back', () => {
    const check = checkDraft(routine, draftOf(classroomDone(generalDone())), facts);
    assert.equal(check.canSubmit, false, 'the review still needs its own fields');
    assert.equal(tabSubmitGate(formTabs(screens, check, { visited: new Set() })).ready, true);
  });
});

describe('visited tabs', () => {
  it('answered tabs count as visited when a saved draft opens again; withVisited adds one tab', () => {
    assert.deepEqual([...answeredTabKeys(screens, [])], []);
    assert.deepEqual([...answeredTabKeys(screens, setAnswerValue([], `f:CLASSROOM/progress@${IDS.u1}`, 10))], ['f:CLASSROOM']);
    assert.deepEqual([...answeredTabKeys(screens, setAnswerComment([], 's:GENERAL/notes', 'x'))], ['s:GENERAL']);
    assert.deepEqual([...answeredTabKeys(screens, setAnswerValue([], 's:GENERAL/notes', '   '))], [], 'blank text is not an answer');
    const v0: ReadonlySet<string> = new Set(['s:GENERAL']);
    assert.equal(withVisited(v0, 's:GENERAL'), v0, 'unchanged set kept');
    assert.deepEqual([...withVisited(v0, 'f:CLASSROOM')], ['s:GENERAL', 'f:CLASSROOM']);
    assert.equal(withVisited(v0, null), v0);
    assert.equal(tabPositionText(1, 4), 'Section 2 of 4');
  });
});

describe('validation timing (2026-11-29): nothing flagged when the form opens', () => {
  const NUM = `f:CLASSROOM/progress@${IDS.u1}`;
  const checkOf = (answers: VisitFormAnswerInput[]) => checkDraft(routine, draftOf(answers), facts);

  it('the open tab reads "In progress" and shows no issue until a question in it is touched', () => {
    const check = checkOf([]);
    const general = check.byScreen.get('s:GENERAL')!;
    assert.ok(general.length > 0);
    const open = formTabs(screens, check, { visited: new Set(), touched: new Set(), current: 's:GENERAL' });
    assert.equal(open[0].mark, 'NOT_OPENED');
    assert.equal(open[0].statusText, 'In progress');
    assert.equal(open[0].a11yLabel, 'Section 1 of 2, General, in progress');
    assert.equal(open[1].statusText, 'Not opened yet');
    assert.deepEqual(visibleIssues(general, new Set(), false), [], 'no "To fix" line on open');

    // A touched question with an issue shows it, and the tab warns.
    const touched = withTouched(new Set(), [general[0].path]);
    assert.deepEqual(visibleIssues(general, touched, false).map((i) => i.path), general.filter((i) => i.path === general[0].path).map((i) => i.path));
    assert.equal(formTabs(screens, check, { visited: new Set(), touched, current: 's:GENERAL' })[0].mark, 'INCOMPLETE');
  });

  it('leaving a tab (its blur) or asking to see what is incomplete shows its warning', () => {
    const check = checkOf([]);
    assert.equal(formTabs(screens, check, { visited: new Set(['s:GENERAL']), touched: new Set(), current: 'f:CLASSROOM' })[0].mark, 'INCOMPLETE');
    const general = check.byScreen.get('s:GENERAL')!;
    assert.deepEqual(visibleIssues(general, new Set(), true), general, 'show all');
    assert.deepEqual(visibleIssues(undefined, new Set(), true), []);
  });

  it('a change touches exactly the answers it altered (value, comment, captures)', () => {
    const before = generalDone();
    assert.deepEqual(changedAnswerPaths(before, before), []);
    assert.deepEqual(changedAnswerPaths(before, setAnswerValue(before, NUM, 12)), [NUM]);
    assert.deepEqual(changedAnswerPaths(before, setAnswerComment(before, 's:GENERAL/overall', 'Good')), ['s:GENERAL/overall']);
    assert.deepEqual(changedAnswerPaths(before, before.filter((a) => a.path !== 's:GENERAL/site_photos')), ['s:GENERAL/site_photos'], 'a removed capture');
    assert.deepEqual(changedAnswerPaths(before, before.map((a) => ({ ...a }))), [], 'a copy with the same content touches nothing');
  });

  it('withTouched keeps the same set when nothing is new; a reopened draft counts its answers as touched', () => {
    const t = withTouched(new Set(), ['a', null, undefined, '']);
    assert.deepEqual([...t], ['a']);
    assert.equal(withTouched(t, ['a']), t);
    assert.deepEqual([...answeredPaths(setAnswerValue(setAnswerValue([], NUM, null), 's:GENERAL/overall', 'satisfactory'))], ['s:GENERAL/overall']);
  });
});
