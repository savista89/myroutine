import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultState, addHabit, updateHabit } from '../js/store.js';
import { validateState } from '../js/validate.js';

const base = { name: '물', emoji: '💧', color: 'c1', groupId: 'g-morning', trigger: '', type: 'check', unit: '', days: [1, 2] };
const fresh = () => defaultState();
const gid = () => fresh().groups[0].id;
const input = (over = {}) => ({ ...base, groupId: gid(), ...over });

test('addHabit stores a valid alarm time and defaults to none', () => {
  const s = addHabit(fresh(), input({ time: '07:30' }), '2026-12-29', 'a');
  assert.equal(s.habits[0].time, '07:30');
  const t = addHabit(fresh(), input(), '2026-12-29', 'b');
  assert.equal(t.habits[0].time, '');
});

test('addHabit rejects malformed alarm times', () => {
  for (const bad of ['25:00', '7:30', '07:60', 'abc', '07:30:00', '24:00']) {
    assert.throws(() => addHabit(fresh(), input({ time: bad }), '2026-12-29', 'a'), /시간/, bad);
  }
  assert.doesNotThrow(() => addHabit(fresh(), input({ time: '00:00' }), '2026-12-29', 'a'));
  assert.doesNotThrow(() => addHabit(fresh(), input({ time: '23:59' }), '2026-12-29', 'a'));
});

test('updateHabit can set and clear the alarm time', () => {
  const s = addHabit(fresh(), input(), '2026-12-29', 'a');
  const set = updateHabit(s, 'a', { time: '21:15' }, '2026-12-30');
  assert.equal(set.habits[0].time, '21:15');
  const cleared = updateHabit(set, 'a', { time: '' }, '2026-12-31');
  assert.equal(cleared.habits[0].time, '');
  assert.throws(() => updateHabit(s, 'a', { time: '99:99' }, '2026-12-30'), /시간/);
});

test('validateState fills a missing time with "" and rejects a bad one', () => {
  const s = addHabit(fresh(), input({ time: '08:00' }), '2026-12-29', 'a');
  const old = structuredClone(s); delete old.habits[0].time;
  assert.equal(validateState(old).habits[0].time, '');
  assert.equal(validateState(s).habits[0].time, '08:00');
  const broken = structuredClone(s); broken.habits[0].time = '8am';
  assert.throws(() => validateState(broken), /시간/);
  const wrongType = structuredClone(s); wrongType.habits[0].time = 730;
  assert.throws(() => validateState(wrongType), /시간/);
});
