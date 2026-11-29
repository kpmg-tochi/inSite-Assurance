/** Runs in Node. Client demo, demo builds only: "Fill this page" on the monitoring report form. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { FormFieldRule, VisitFormAnswerInput, VisitFormSnapshotBlock, VisitFormSnapshotField } from '@insite/shared';
import {
  DEMO_LONG_TEXT,
  DEMO_SHORT_TEXT,
  DEMO_SUMMARY_MINOR_ISSUES,
  DEMO_SUMMARY_SATISFACTORY,
  demoAnswersForBlock,
  demoReviewFill,
  demoValueFor,
} from './demoAutofill';
import { answerFor, checkDraft } from './visitForm';
import type { VisitDraft } from './visitModel';
import { IDS, snapshotFor, uuid } from './__fixtures__/visitFixtures';

const today = '2026-11-29';

function fieldOf(over: Partial<VisitFormSnapshotField> & Pick<VisitFormSnapshotField, 'key' | 'type'>): VisitFormSnapshotField {
  return {
    path: `s:GENERAL/${over.key}`,
    label: over.key,
    labelTemplate: null,
    guidance: null,
    required: true,
    options: [],
    minSelected: null,
    maxSelected: null,
    unit: null,
    min: null,
    max: null,
    allowNa: false,
    photo: null,
    scope: 'WHOLE_FACILITY',
    unitId: null,
    plannedQuantity: null,
    boundedByPlannedQuantity: false,
    rules: [],
    signal: null,
    recheck: null,
    ...over,
  };
}

function blockOf(fields: VisitFormSnapshotField[]): VisitFormSnapshotBlock {
  return { key: 's:GENERAL', kind: 'SECTION', title: 'General', description: null, sectionCode: 'GENERAL', facility: null, units: [], fields };
}

const finding = (when: FormFieldRule['when']): FormFieldRule => ({ when, then: 'RAISE_FINDING', severity: 'MAJOR' });
const options = (...keys: string[]) => keys.map((key) => ({ key, label: key.toUpperCase() }));

describe('demoValueFor', () => {
  it('YES_NO: yes, no when yes triggers a rule, empty when both do', () => {
    assert.equal(demoValueFor(fieldOf({ key: 'a', type: 'YES_NO' }), { today }), 'YES');
    assert.equal(demoValueFor(fieldOf({ key: 'b', type: 'YES_NO', rules: [finding({ equals: 'YES' })] }), { today }), 'NO');
    assert.equal(
      demoValueFor(fieldOf({ key: 'c', type: 'YES_NO', rules: [{ when: { equals: 'YES' }, then: 'REQUIRE_PHOTO', severity: null }] }), { today }),
      'NO'
    );
    assert.equal(
      demoValueFor(fieldOf({ key: 'd', type: 'YES_NO', rules: [finding({ equals: 'YES' }), { when: { equals: 'NO' }, then: 'REQUIRE_COMMENT', severity: null }] }), { today }),
      null
    );
  });

  it('RATING_1_5: 4, else 3, else 5', () => {
    assert.equal(demoValueFor(fieldOf({ key: 'r', type: 'RATING_1_5' }), { today }), 4);
    assert.equal(demoValueFor(fieldOf({ key: 'r', type: 'RATING_1_5', rules: [finding({ atLeast: 4 })] }), { today }), 3);
    assert.equal(demoValueFor(fieldOf({ key: 'r', type: 'RATING_1_5', rules: [finding({ atMost: 4 })] }), { today }), 5);
  });

  it('PERCENTAGE 100; NUMBER the planned quantity, else min, else 1 clamped to max', () => {
    assert.equal(demoValueFor(fieldOf({ key: 'p', type: 'PERCENTAGE' }), { today }), 100);
    assert.equal(demoValueFor(fieldOf({ key: 'n', type: 'NUMBER', plannedQuantity: 120, boundedByPlannedQuantity: true }), { today }), 120);
    assert.equal(demoValueFor(fieldOf({ key: 'n', type: 'NUMBER', min: 5 }), { today }), 5);
    assert.equal(demoValueFor(fieldOf({ key: 'n', type: 'NUMBER' }), { today }), 1);
    assert.equal(demoValueFor(fieldOf({ key: 'n', type: 'NUMBER', max: 0.5 }), { today }), 0.5);
  });

  it('SINGLE_CHOICE: the first option that triggers no rule', () => {
    assert.equal(demoValueFor(fieldOf({ key: 's', type: 'SINGLE_CHOICE', options: options('a', 'b', 'c') }), { today }), 'a');
    assert.equal(demoValueFor(fieldOf({ key: 's', type: 'SINGLE_CHOICE', options: options('a', 'b', 'c'), rules: [finding({ anyOf: ['a', 'b'] })] }), { today }), 'c');
    assert.equal(demoValueFor(fieldOf({ key: 's', type: 'SINGLE_CHOICE', options: options('a'), rules: [finding({ equals: 'a' })] }), { today }), null);
  });

  it('SINGLE_CHOICE "stage reached": the unit-complete option, in step with % complete = 100', () => {
    const stage = fieldOf({
      key: 'stage',
      type: 'SINGLE_CHOICE',
      options: options('substructure', 'roofing', 'complete'),
      signal: { kind: 'UNIT_COMPLETE', when: { equals: 'complete' } } as VisitFormSnapshotField['signal'],
    });
    assert.equal(demoValueFor(stage, { today }), 'complete');
    assert.equal(demoValueFor({ ...stage, rules: [finding({ equals: 'complete' })] }, { today }), 'substructure', 'a rule on complete falls back to the first quiet option');
  });

  it('MULTI_CHOICE: the first max(1, minSelected) quiet options, within maxSelected', () => {
    const f = fieldOf({ key: 'm', type: 'MULTI_CHOICE', options: options('a', 'b', 'c', 'd'), rules: [finding({ equals: 'b' })] });
    assert.deepEqual(demoValueFor(f, { today }), ['a']);
    assert.deepEqual(demoValueFor({ ...f, minSelected: 2 }, { today }), ['a', 'c']);
    assert.deepEqual(demoValueFor({ ...f, minSelected: 0 }, { today }), ['a']);
    assert.deepEqual(demoValueFor({ ...f, minSelected: 3, maxSelected: 2 }, { today }), ['a', 'c']);
    assert.equal(demoValueFor({ ...f, minSelected: 4 }, { today }), null);
  });

  it('DATE today; texts; photos and voice notes never', () => {
    assert.equal(demoValueFor(fieldOf({ key: 'd', type: 'DATE' }), { today }), today);
    assert.equal(demoValueFor(fieldOf({ key: 't', type: 'SHORT_TEXT' }), { today }), DEMO_SHORT_TEXT);
    assert.equal(demoValueFor(fieldOf({ key: 't', type: 'LONG_TEXT' }), { today }), DEMO_LONG_TEXT);
    assert.equal(demoValueFor(fieldOf({ key: 'ph', type: 'PHOTO' }), { today }), null);
    assert.equal(demoValueFor(fieldOf({ key: 'v', type: 'VOICE_NOTE' }), { today }), null);
  });

  it('never fills a re-check question', () => {
    assert.equal(demoValueFor(fieldOf({ key: 'x', type: 'YES_NO', path: `r:${uuid(1)}` }), { today }), null);
  });
});

describe('demoAnswersForBlock', () => {
  it('fills unanswered questions and leaves answered ones, comments and captures alone', () => {
    const block = blockOf([
      fieldOf({ key: 'a', type: 'YES_NO' }),
      fieldOf({ key: 'b', type: 'SHORT_TEXT' }),
      fieldOf({ key: 'c', type: 'LONG_TEXT' }),
      fieldOf({ key: 'ph', type: 'PHOTO' }),
    ]);
    const before: VisitFormAnswerInput[] = [
      { path: 's:GENERAL/a', value: 'NO', comment: 'Left early', captures: [] },
      { path: 's:GENERAL/b', value: null, comment: 'note only', captures: [] },
    ];
    const after = demoAnswersForBlock(block, before, { today });
    assert.deepEqual(answerFor(after, 's:GENERAL/a'), before[0]);
    assert.deepEqual(answerFor(after, 's:GENERAL/b'), { path: 's:GENERAL/b', value: DEMO_SHORT_TEXT, comment: 'note only', captures: [] });
    assert.equal(answerFor(after, 's:GENERAL/c')?.value, DEMO_LONG_TEXT);
    assert.equal(answerFor(after, 's:GENERAL/ph'), null);
    assert.equal(before.length, 2, 'input not mutated');
  });

  it('counts an answer with captures as answered', () => {
    const block = blockOf([fieldOf({ key: 'q', type: 'YES_NO' })]);
    const before: VisitFormAnswerInput[] = [{ path: 's:GENERAL/q', value: null, comment: null, captures: [{ clientCaptureId: uuid(9), unitId: null, kind: 'PHOTO' }] }];
    assert.deepEqual(demoAnswersForBlock(block, before, { today }), before);
  });

  it('a filled form raises no finding and owes only photos; per-unit copies and re-checks', () => {
    const snapshot = snapshotFor('AD_HOC', { pickedFacilityIds: [IDS.facClassroom, IDS.facFurniture], withRechecks: true });
    let answers: VisitFormAnswerInput[] = [];
    for (const block of snapshot.blocks) answers = demoAnswersForBlock(block, answers, { today });

    const perUnit = snapshot.blocks.flatMap((b) => b.fields).filter((f) => f.unitId && f.type === 'PERCENTAGE');
    assert.ok(perUnit.length >= 2, 'fixture has per-unit questions');
    for (const f of perUnit) assert.equal(answerFor(answers, f.path)?.value, 100);
    for (const f of snapshot.blocks.flatMap((b) => b.fields)) {
      if (f.recheck || f.type === 'PHOTO' || f.type === 'VOICE_NOTE') assert.equal(answerFor(answers, f.path), null, f.path);
    }

    const draft = { answers, overallFinding: 'SATISFACTORY', summaryText: 'ok ok' } as Pick<VisitDraft, 'answers' | 'overallFinding' | 'summaryText'>;
    const check = checkDraft(snapshot, draft, []);
    assert.equal(check.findingsToRaise.length, 0);
    const recheckPaths = new Set(snapshot.blocks.flatMap((b) => b.fields).filter((f) => f.recheck).map((f) => f.path));
    assert.ok(recheckPaths.size > 0, 'fixture has re-checks');
    const leftover = check.issues.filter((i) => !recheckPaths.has(i.path) && !/PHOTO|AUDIO/.test(i.code));
    assert.deepEqual(leftover, []);
  });
});

describe('demoReviewFill', () => {
  it('keeps a chosen finding and a written summary', () => {
    assert.deepEqual(demoReviewFill({ overallFinding: 'MAJOR_ISSUES', summaryText: 'Roof leaking.' }, 0), { overallFinding: 'MAJOR_ISSUES', summaryText: 'Roof leaking.' });
  });

  it('picks the finding from the findings to raise, with a matching summary', () => {
    assert.deepEqual(demoReviewFill({ overallFinding: null, summaryText: '' }, 2), { overallFinding: 'MINOR_ISSUES', summaryText: DEMO_SUMMARY_MINOR_ISSUES });
    assert.deepEqual(demoReviewFill({ overallFinding: null, summaryText: '   ' }, 0), { overallFinding: 'SATISFACTORY', summaryText: DEMO_SUMMARY_SATISFACTORY });
    assert.deepEqual(demoReviewFill({ overallFinding: 'SATISFACTORY', summaryText: '' }, 3), { overallFinding: 'SATISFACTORY', summaryText: DEMO_SUMMARY_SATISFACTORY });
  });
});
