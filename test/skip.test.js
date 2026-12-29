import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDone, dayStats, dayColor, streak, habitStats, skipsUsed, WEEKLY_SKIPS } from '../js/logic.js';
import { setSkip, setLog, clearLog, bumpCount } from '../js/store.js';
import { validateState } from '../js/validate.js';
import { parseImport } from '../js/backup.js';

const H = (over = {}) => ({
  id: 'h1', name: 'x', emoji: '🙂', color: 'c1', groupId: 'g1', trigger: '', time: '', type: 'check',
  target: null, unit: '', days: [0, 1, 2, 3, 4, 5, 6], order: 0, createdAt: '2026-12-01',
  archivedAt: null, updatedAt: '2026-12-01', ...over,
});
const S = (habits, logs = {}) => ({
  version: 1, settings: { greenThreshold: 80, lastBackupAt: null },
  groups: [{ id: 'g1', name: '아침', order: 0 }], habits, logs,
});
// 2026-12-28 is a Monday: week = 12-28 .. 01-03
const skipDays = (st, id, dates) => dates.reduce((s, d) => setSkip(s, d, id), st);

test('the weekly limit is 3', () => assert.equal(WEEKLY_SKIPS, 3));

test('a skipped habit counts as done for every record type', () => {
  assert.equal(isDone(H(), 'skip'), true);
  assert.equal(isDone(H({ type: 'count', target: 8 }), 'skip'), true);
  assert.equal(isDone(H({ type: 'number' }), 'skip'), true);
});

test('skips lift day stats, color, habit rate and the streak', () => {
  const st = S([H({ id: 'a' }), H({ id: 'b', order: 1 })], { '2026-12-28': { a: true, b: 'skip' } });
  assert.deepEqual(dayStats(st, '2026-12-28'), { scheduled: 2, done: 2 });
  assert.equal(dayColor(dayStats(st, '2026-12-28'), 80), 'green');
  assert.equal(habitStats(st, st.habits[1], ['2026-12-28']).rate, 1);
  const run = S([H()], { '2026-12-27': { h1: true }, '2026-12-28': { h1: 'skip' }, '2026-12-29': { h1: true } });
  assert.equal(streak(run, '2026-12-29'), 3);
});

test('skipsUsed counts per habit inside the Monday-to-Sunday week only', () => {
  let st = S([H({ id: 'a' }), H({ id: 'b' })]);
  st = skipDays(st, 'a', ['2026-12-27', '2026-12-28', '2027-01-03', '2027-01-04']);
  assert.equal(skipsUsed(st, 'a', '2026-12-30'), 2); // 12-28 and 01-03 belong to this week
  assert.equal(skipsUsed(st, 'a', '2026-12-27'), 1); // Sunday 12-27 closes the previous week
  assert.equal(skipsUsed(st, 'a', '2027-01-05'), 1); // Monday 01-04 opens the next week
  assert.equal(skipsUsed(st, 'b', '2026-12-30'), 0);
});

test('setSkip stores "skip", allows 3 a week and refuses the 4th', () => {
  let st = S([H()]);
  st = skipDays(st, 'h1', ['2026-12-28', '2026-12-29', '2026-12-30']);
  assert.equal(st.logs['2026-12-29'].h1, 'skip');
  assert.throws(() => setSkip(st, '2026-12-31', 'h1'), /3번/);
  assert.doesNotThrow(() => setSkip(st, '2026-12-29', 'h1')); // re-skipping a skipped day is not a 4th
  assert.doesNotThrow(() => setSkip(st, '2027-01-04', 'h1')); // new week, new allowance
});

test('clearing a skip gives the allowance back; other habits are independent', () => {
  let st = S([H({ id: 'a' }), H({ id: 'b' })]);
  st = skipDays(st, 'a', ['2026-12-28', '2026-12-29', '2026-12-30']);
  assert.doesNotThrow(() => setSkip(st, '2026-12-31', 'b'));
  st = clearLog(st, '2026-12-29', 'a');
  assert.doesNotThrow(() => setSkip(st, '2026-12-31', 'a'));
});

test('setSkip refuses an unscheduled day or an unknown habit and leaves state untouched', () => {
  const st = S([H({ days: [1] })]); // Mondays only
  assert.throws(() => setSkip(st, '2026-12-29', 'h1'), /하지 않는/);
  assert.throws(() => setSkip(st, '2026-12-28', 'nope'), /찾을 수/);
  assert.deepEqual(st.logs, {});
});

test('"skip" cannot be written through setLog, so the limit cannot be bypassed', () => {
  assert.throws(() => setLog(S([H()]), '2026-12-28', 'h1', 'skip'));
});

test('recording over a skip replaces it', () => {
  const st = skipDays(S([H({ type: 'count', target: 8 })]), 'h1', ['2026-12-28']);
  assert.equal(bumpCount(st, '2026-12-28', 'h1', 1).logs['2026-12-28'].h1, 1);
  assert.equal(setLog(st, '2026-12-28', 'h1', 5).logs['2026-12-28'].h1, 5);
});

test('validateState accepts "skip" but not other strings; backups round-trip', () => {
  const st = S([H()], { '2026-12-28': { h1: 'skip' } });
  assert.equal(validateState(st).logs['2026-12-28'].h1, 'skip');
  assert.throws(() => validateState(S([H()], { '2026-12-28': { h1: 'later' } })), /기록 값/);
  assert.equal(parseImport(JSON.stringify(st)).logs['2026-12-28'].h1, 'skip');
});
