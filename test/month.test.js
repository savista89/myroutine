import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthStartOf, addMonths, monthDates, calendarOffset } from '../js/dates.js';
import { monthSummary } from '../js/logic.js';

const H = (over = {}) => ({
  id: 'h1', name: 'x', emoji: '🙂', color: 'c1', groupId: 'g1', trigger: '',
  type: 'check', target: null, unit: '', days: [0, 1, 2, 3, 4, 5, 6], order: 0,
  createdAt: '2026-12-01', archivedAt: null, updatedAt: '2026-12-01', ...over,
});
const S = (habits, logs = {}, threshold = 80) => ({
  version: 1, settings: { greenThreshold: threshold, lastBackupAt: null },
  groups: [{ id: 'g1', name: '아침', order: 0 }], habits, logs,
});

test('monthStartOf / addMonths cross year boundaries', () => {
  assert.equal(monthStartOf('2026-12-29'), '2026-12-01');
  assert.equal(addMonths('2026-12-01', 1), '2027-01-01');
  assert.equal(addMonths('2027-01-01', -1), '2026-12-01');
  assert.equal(addMonths('2026-03-01', -3), '2025-12-01');
});

test('monthDates has the right length for 31-day, 30-day and leap February', () => {
  assert.equal(monthDates('2026-12-01').length, 31);
  assert.equal(monthDates('2026-11-01').length, 30);
  assert.equal(monthDates('2028-02-01').length, 29);
  assert.equal(monthDates('2027-02-01').length, 28);
  assert.equal(monthDates('2026-12-01')[30], '2026-12-31');
});

test('calendarOffset counts empty cells before day 1 on a Monday-first grid', () => {
  assert.equal(calendarOffset('2026-12-01'), 1); // Tuesday
  assert.equal(calendarOffset('2026-06-01'), 0); // Monday
  assert.equal(calendarOffset('2026-11-01'), 6); // Sunday
});

test('monthSummary colors days, ignores future days and counts habit totals', () => {
  const st = S([H()], { '2026-12-01': { h1: true }, '2026-12-02': { h1: true } });
  const m = monthSummary(st, '2026-12-01', '2026-12-04');
  assert.equal(m.days.length, 31);
  assert.equal(m.days[0].color, 'green');
  assert.equal(m.days[2].color, 'gray'); // 12-03 scheduled, nothing done
  assert.equal(m.days[3].color, 'gray'); // today, still counted as a day
  assert.equal(m.days[4].color, null);   // future
  assert.deepEqual(m.totals, { scheduled: 4, done: 2, rate: 0.5, greenDays: 2, trackedDays: 4 });
  assert.equal(m.habits.length, 1);
  assert.deepEqual([m.habits[0].scheduled, m.habits[0].done, m.habits[0].rate], [4, 2, 0.5]);
});

test('monthSummary respects weekdays, createdAt and the green threshold', () => {
  const mon = H({ id: 'h2', days: [1], createdAt: '2026-12-10' });
  const st = S([mon], { '2026-12-14': { h2: true } }, 100);
  const m = monthSummary(st, '2026-12-01', '2026-12-31');
  assert.equal(m.totals.scheduled, 3); // Mondays 14, 21, 28 (the 7th is before createdAt)
  assert.equal(m.totals.greenDays, 1);
  assert.equal(m.days[6].color, null); // 12-07: nothing scheduled
});

test('monthSummary: empty month, no habits and a habit created later give null rates', () => {
  const m = monthSummary(S([]), '2026-12-01', '2026-12-29');
  assert.deepEqual(m.totals, { scheduled: 0, done: 0, rate: null, greenDays: 0, trackedDays: 0 });
  assert.equal(m.habits.length, 0);
  const later = monthSummary(S([H({ createdAt: '2027-01-05' })]), '2026-12-01', '2026-12-29');
  assert.equal(later.habits.length, 0);
});

test('monthSummary lists habits in order and drops those with nothing scheduled that month', () => {
  const a = H({ id: 'a', order: 1 }); const b = H({ id: 'b', order: 0 });
  const arch = H({ id: 'c', archivedAt: '2026-12-01' });
  const m = monthSummary(S([a, b, arch]), '2026-12-01', '2026-12-29');
  assert.deepEqual(m.habits.map((x) => x.habit.id), ['b', 'a']);
});
