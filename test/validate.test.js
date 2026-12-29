import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateState } from '../js/validate.js';
import { defaultState, addHabit, setLog, load, STORAGE_KEY } from '../js/store.js';
import { parseImport } from '../js/backup.js';

const base = () => setLog(addHabit(defaultState(), {
  name: '물', emoji: '🥛', color: 'c1', groupId: 'g-morning', trigger: '', type: 'check',
  target: null, unit: '', days: [0, 1, 2, 3, 4, 5, 6],
}, '2026-12-29', 'h1'), '2026-12-29', 'h1', true);
const count = () => addHabit(defaultState(), {
  name: '물8', emoji: '💧', color: 'c2', groupId: 'g-morning', trigger: '', type: 'count',
  target: 8, unit: '', days: [1, 3, 5],
}, '2026-12-29', 'h2');
const mem = (init = {}, failKey) => {
  const m = new Map(Object.entries(init));
  return {
    m,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { if (failKey && k.startsWith(failKey)) throw new Error('quota'); m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
};

test('validateState accepts a normal state and fills missing optional strings', () => {
  assert.deepEqual(validateState(base()), base());
  const s = base();
  delete s.habits[0].trigger; delete s.habits[0].unit;
  const v = validateState(s);
  assert.equal(v.habits[0].trigger, '');
  assert.equal(v.habits[0].unit, '');
});

const rejects = [
  ['null habit', (s) => { s.habits = [null]; }],
  ['null group', (s) => { s.groups = [null]; }],
  ['no groups', (s) => { s.groups = []; }],
  ['duplicate habit ids', (s) => { s.habits.push({ ...s.habits[0] }); }],
  ['duplicate group ids', (s) => { s.groups.push({ ...s.groups[0] }); }],
  ['count habit without target', (s) => { s.habits[0].type = 'count'; s.habits[0].target = null; }],
  ['empty days', (s) => { s.habits[0].days = []; }],
  ['days given as a number', (s) => { s.habits[0].days = 3; }],
  ['threshold 0', (s) => { s.settings.greenThreshold = 0; }],
  ['threshold 55', (s) => { s.settings.greenThreshold = 55; }],
  ['log day stored as array', (s) => { s.logs['2026-12-29'] = []; }],
  ['impossible createdAt', (s) => { s.habits[0].createdAt = '2026-99-99'; }],
  ['ancient createdAt', (s) => { s.habits[0].createdAt = '0000-01-01'; }],
  ['junk lastBackupAt', (s) => { s.settings.lastBackupAt = 'sometime'; }],
  ['impossible archivedAt', (s) => { s.habits[0].archivedAt = 'x'; }],
  ['impossible log date', (s) => { s.logs['2026-13-01'] = { h1: true }; }],
];
for (const [name, mutate] of rejects) {
  test(`validateState rejects ${name}`, () => {
    const s = structuredClone(base());
    mutate(s);
    assert.throws(() => validateState(s));
  });
}

test('parseImport uses the same validation and keeps the 백업 prefix', () => {
  const s = structuredClone(base());
  s.habits[0].days = [];
  assert.throws(() => parseImport(JSON.stringify(s)), /백업 파일이 올바르지 않아요/);
});

test('load treats shape-damaged JSON as corrupt and keeps the original', () => {
  const raw = JSON.stringify({ ...defaultState(), habits: [null] });
  const st = mem({ [STORAGE_KEY]: raw });
  const r = load(st, 1000);
  assert.equal(r.loadError, 'corrupt');
  assert.equal(r.preserved, true);
  assert.equal(st.m.get(`${STORAGE_KEY}:corrupt:1000`), raw);
  assert.equal(st.m.get(STORAGE_KEY), raw);
});

test('load reports preserved=false and returns the raw text when the copy cannot be written', () => {
  const st = mem({ [STORAGE_KEY]: '{oops' }, `${STORAGE_KEY}:corrupt`);
  const r = load(st, 1000);
  assert.equal(r.loadError, 'corrupt');
  assert.equal(r.preserved, false);
  assert.equal(r.raw, '{oops');
});

test('a second corruption does not overwrite the first preserved copy', () => {
  const st = mem({ [STORAGE_KEY]: '{first' });
  load(st, 1000);
  st.m.set(STORAGE_KEY, '{second');
  load(st, 2000);
  assert.equal(st.m.get(`${STORAGE_KEY}:corrupt:1000`), '{first');
  assert.equal(st.m.get(`${STORAGE_KEY}:corrupt:2000`), '{second');
});
