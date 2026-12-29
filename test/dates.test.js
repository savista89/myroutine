import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  toDateStr, addDays, dayOfWeek, weekStartOf, weekDates, daysBetween, isNewDay,
} from '../js/dates.js';

test('isNewDay flips at local midnight', () => {
  assert.equal(isNewDay('2026-12-29', new Date(2026, 11, 29, 23, 59)), false);
  assert.equal(isNewDay('2026-12-29', new Date(2026, 11, 30, 0, 0)), true);
});

test('toDateStr uses the local date, not UTC', () => {
  assert.equal(toDateStr(new Date(2026, 11, 29, 0, 5)), '2026-12-29');
});

test('addDays crosses month and year boundaries', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
});

test('dayOfWeek is 0 for Sunday', () => {
  assert.equal(dayOfWeek('2026-12-28'), 1);
  assert.equal(dayOfWeek('2027-01-03'), 0);
});

test('weekStartOf returns the Monday, Sunday belongs to the previous Monday', () => {
  assert.equal(weekStartOf('2027-01-03'), '2026-12-28');
  assert.equal(weekStartOf('2026-12-28'), '2026-12-28');
});

test('weekDates lists Monday through Sunday', () => {
  const w = weekDates('2026-12-28');
  assert.equal(w.length, 7);
  assert.equal(w[0], '2026-12-28');
  assert.equal(w[6], '2027-01-03');
});

test('daysBetween counts whole days', () => {
  assert.equal(daysBetween('2026-12-28', '2027-01-03'), 6);
});
