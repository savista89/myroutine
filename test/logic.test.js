import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isScheduled, isDone, dayStats, dayColor, streak, weekGrid, habitStats,
} from '../js/logic.js';
import { weekDates } from '../js/dates.js';

const H = (over = {}) => ({
  id: 'h1', name: 'x', emoji: '🙂', color: '#cde', groupId: 'g-morning', trigger: '',
  type: 'check', target: null, unit: '', days: [1, 2, 3, 4, 5], order: 0,
  createdAt: '2026-12-01', archivedAt: null, updatedAt: '2026-12-01', ...over,
});
const ALL = [0, 1, 2, 3, 4, 5, 6];
const S = (habits, logs = {}, threshold = 80) => ({
  version: 1,
  settings: { greenThreshold: threshold, lastBackupAt: null },
  groups: [{ id: 'g-morning', name: '아침', order: 0 }],
  habits,
  logs,
});

test('isScheduled follows weekdays, createdAt and archivedAt', () => {
  const h = H();
  assert.equal(isScheduled(h, '2026-12-28'), true);
  assert.equal(isScheduled(h, '2027-01-03'), false);
  assert.equal(isScheduled(h, '2026-11-30'), false);
  const a = H({ archivedAt: '2026-12-15' });
  assert.equal(isScheduled(a, '2026-12-15'), false);
  assert.equal(isScheduled(a, '2026-12-14'), true);
});

test('isDone per habit type', () => {
  assert.equal(isDone(H(), true), true);
  assert.equal(isDone(H(), undefined), false);
  const c = H({ type: 'count', target: 8 });
  assert.equal(isDone(c, 7), false);
  assert.equal(isDone(c, 8), true);
  const n = H({ type: 'number' });
  assert.equal(isDone(n, 0), true);
  assert.equal(isDone(n, undefined), false);
});

test('dayStats counts only scheduled habits', () => {
  const s = S(
    [H({ id: 'a' }), H({ id: 'b', days: [0] })],
    { '2026-12-28': { a: true, b: true } },
  );
  assert.deepEqual(dayStats(s, '2026-12-28'), { scheduled: 1, done: 1 });
});

test('dayColor thresholds, and null when nothing is scheduled', () => {
  assert.equal(dayColor({ scheduled: 5, done: 4 }, 80), 'green');
  assert.equal(dayColor({ scheduled: 5, done: 3 }, 80), 'yellow');
  assert.equal(dayColor({ scheduled: 5, done: 0 }, 80), 'gray');
  assert.equal(dayColor({ scheduled: 0, done: 0 }, 80), null);
  assert.equal(dayColor({ scheduled: 5, done: 4 }, 100), 'yellow');
  assert.equal(dayColor({ scheduled: 4, done: 2 }, 50), 'green');
});

const daily = () => H({ days: ALL });

test('streak does not break on an unfinished today', () => {
  const logs = { '2026-12-26': { h1: true }, '2026-12-27': { h1: true }, '2026-12-28': { h1: true } };
  assert.equal(streak(S([daily()], logs), '2026-12-29'), 3);
});

test('streak counts a finished today', () => {
  const logs = {
    '2026-12-26': { h1: true }, '2026-12-27': { h1: true },
    '2026-12-28': { h1: true }, '2026-12-29': { h1: true },
  };
  assert.equal(streak(S([daily()], logs), '2026-12-29'), 4);
});

test('streak stops at the first missed day', () => {
  const logs = {
    '2026-12-26': { h1: true }, '2026-12-28': { h1: true }, '2026-12-29': { h1: true },
  };
  assert.equal(streak(S([daily()], logs), '2026-12-29'), 2);
});

test('streak skips days with nothing scheduled (weekend)', () => {
  const logs = { '2026-12-25': { h1: true }, '2026-12-28': { h1: true } };
  assert.equal(streak(S([H()], logs), '2026-12-29'), 2);
});

test('streak is 0 with no habits', () => {
  assert.equal(streak(S([]), '2026-12-29'), 0);
});

test('streak is recomputed when the threshold changes', () => {
  const habits = [daily(), H({ id: 'h2', days: ALL })];
  const logs = {
    '2026-12-27': { h1: true }, '2026-12-28': { h1: true }, '2026-12-29': { h1: true },
  };
  assert.equal(streak(S(habits, logs, 80), '2026-12-29'), 0);
  assert.equal(streak(S(habits, logs, 50), '2026-12-29'), 3);
});

test('weekGrid marks done, miss and off, and drops habits not scheduled that week', () => {
  const a = H({ id: 'a', days: ALL, archivedAt: '2026-12-31', order: 1 });
  const gone = H({ id: 'gone', days: ALL, archivedAt: '2026-12-10', order: 0 });
  const s = S([a, gone], { '2026-12-28': { a: true } });
  const grid = weekGrid(s, '2026-12-28');
  assert.equal(grid.length, 1);
  assert.equal(grid[0].habit.id, 'a');
  const states = grid[0].cells.map((c) => c.state);
  assert.deepEqual(states, ['done', 'miss', 'miss', 'off', 'off', 'off', 'off']);
});

test('habitStats gives a rate, or null when never scheduled', () => {
  const h = H();
  const logs = {
    '2026-12-28': { h1: true }, '2026-12-29': { h1: true },
    '2026-12-30': { h1: true }, '2026-12-31': { h1: true },
  };
  const s = S([h], logs);
  const week = weekDates('2026-12-28');
  assert.deepEqual(habitStats(s, h, week), { scheduled: 5, done: 4, rate: 0.8 });
  assert.deepEqual(habitStats(s, h, ['2027-01-02', '2027-01-03']), { scheduled: 0, done: 0, rate: null });
});
