import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_KEY, defaultState, load, save,
  addHabit, updateHabit, archiveHabit, setLog, bumpCount, clearLog,
  setThreshold, addGroup, renameGroup, moveGroup, deleteGroup,
} from '../js/store.js';

const mem = (init = {}) => {
  const m = new Map(Object.entries(init));
  return {
    m,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
};
const input = (over = {}) => ({
  name: '물 한 잔', emoji: '🥛', color: '#cde', groupId: 'g-morning', trigger: '일어나자마자',
  type: 'check', target: null, unit: '', days: [0, 1, 2, 3, 4, 5, 6], ...over,
});
const withHabit = (over) => addHabit(defaultState(), input(over), '2026-12-29', 'h1');

test('load on empty storage gives the default state', () => {
  const r = load(mem());
  assert.deepEqual(r.state, defaultState());
  assert.equal(r.loadError, null);
});

test('defaultState has the three groups and threshold 80', () => {
  const s = defaultState();
  assert.deepEqual(s.groups.map((g) => g.name), ['아침', '낮', '저녁']);
  assert.equal(s.settings.greenThreshold, 80);
  assert.equal(s.settings.lastBackupAt, null);
});

test('save then load round-trips', () => {
  const st = mem();
  const s = withHabit();
  assert.deepEqual(save(st, s), { ok: true });
  assert.deepEqual(load(st).state, s);
});

test('corrupt storage keeps the original and starts empty', () => {
  const st = mem({ [STORAGE_KEY]: '{bad' });
  const r = load(st, 5);
  assert.equal(r.loadError, 'corrupt');
  assert.deepEqual(r.state, defaultState());
  assert.equal(st.m.get(`${STORAGE_KEY}:corrupt:5`), '{bad');
  assert.equal(st.m.get(STORAGE_KEY), '{bad');
});

test('save reports a failed write instead of throwing', () => {
  const st = mem();
  st.setItem = () => { throw new Error('quota'); };
  const r = save(st, defaultState());
  assert.equal(r.ok, false);
  assert.equal(typeof r.error, 'string');
});

test('addHabit stamps createdAt and orders within the group', () => {
  const s = addHabit(withHabit(), input({ name: '스트레칭' }), '2026-12-29', 'h2');
  const [a, b] = s.habits;
  assert.equal(a.createdAt, '2026-12-29');
  assert.equal(a.archivedAt, null);
  assert.equal(a.order, 0);
  assert.equal(b.order, 1);
});

test('addHabit rejects bad input', () => {
  const s = defaultState();
  assert.throws(() => addHabit(s, input({ name: '  ' }), '2026-12-29', 'x'));
  assert.throws(() => addHabit(s, input({ type: 'count', target: 0 }), '2026-12-29', 'x'));
  assert.throws(() => addHabit(s, input({ days: [] }), '2026-12-29', 'x'));
  assert.throws(() => addHabit(s, input({ groupId: 'nope' }), '2026-12-29', 'x'));
});

test('updateHabit changes fields and updatedAt', () => {
  const s = updateHabit(withHabit(), 'h1', { name: '물 두 잔' }, '2026-12-30T01:00:00Z');
  assert.equal(s.habits[0].name, '물 두 잔');
  assert.equal(s.habits[0].updatedAt, '2026-12-30T01:00:00Z');
});

test('archiveHabit keeps the logs', () => {
  const logged = setLog(withHabit(), '2026-12-29', 'h1', true);
  const s = archiveHabit(logged, 'h1', '2026-12-30');
  assert.equal(s.habits[0].archivedAt, '2026-12-30');
  assert.deepEqual(s.logs['2026-12-29'], { h1: true });
});

test('setLog accepts 0 and clearLog removes the entry and empty date', () => {
  const a = setLog(withHabit({ type: 'number' }), '2026-12-29', 'h1', 0);
  assert.equal(a.logs['2026-12-29'].h1, 0);
  const b = clearLog(a, '2026-12-29', 'h1');
  assert.equal('2026-12-29' in b.logs, false);
});

test('bumpCount never goes below 0 and clears at 0', () => {
  const base = withHabit({ type: 'count', target: 8 });
  assert.equal(bumpCount(base, '2026-12-29', 'h1', -1).logs['2026-12-29'], undefined);
  const one = bumpCount(base, '2026-12-29', 'h1', 1);
  assert.equal(one.logs['2026-12-29'].h1, 1);
  const two = bumpCount(one, '2026-12-29', 'h1', 1);
  assert.equal(two.logs['2026-12-29'].h1, 2);
  assert.equal('2026-12-29' in bumpCount(one, '2026-12-29', 'h1', -1).logs, false);
});

test('setThreshold only takes multiples of 10 between 10 and 100', () => {
  assert.equal(setThreshold(defaultState(), 60).settings.greenThreshold, 60);
  assert.throws(() => setThreshold(defaultState(), 85));
  assert.throws(() => setThreshold(defaultState(), 0));
  assert.throws(() => setThreshold(defaultState(), 110));
});

test('deleteGroup is blocked while active habits remain', () => {
  assert.throws(() => deleteGroup(withHabit(), 'g-morning'));
});

test('deleteGroup moves archived habits to the first remaining group', () => {
  const archived = archiveHabit(withHabit(), 'h1', '2026-12-30');
  const s = deleteGroup(archived, 'g-morning');
  assert.equal(s.groups.some((g) => g.id === 'g-morning'), false);
  assert.equal(s.habits[0].groupId, 'g-day');
});

test('deleteGroup refuses to remove the last group', () => {
  let s = defaultState();
  s = deleteGroup(s, 'g-morning');
  s = deleteGroup(s, 'g-day');
  assert.throws(() => deleteGroup(s, 'g-evening'));
});

test('addGroup, renameGroup and moveGroup', () => {
  let s = addGroup(defaultState(), '새벽', 'g-new');
  assert.equal(s.groups.at(-1).name, '새벽');
  s = renameGroup(s, 'g-new', '밤');
  assert.equal(s.groups.at(-1).name, '밤');
  s = moveGroup(s, 'g-new', -1);
  const ordered = [...s.groups].sort((a, b) => a.order - b.order).map((g) => g.id);
  assert.deepEqual(ordered, ['g-morning', 'g-day', 'g-new', 'g-evening']);
});

test('mutations do not change their input', () => {
  const s = defaultState();
  const before = JSON.stringify(s);
  addHabit(s, input(), '2026-12-29', 'h1');
  assert.equal(JSON.stringify(s), before);
});
