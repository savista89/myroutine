import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportJson, exportFileName, parseImport, backupReminder } from '../js/backup.js';
import { defaultState, addHabit, setLog } from '../js/store.js';

const NOW = '2026-12-29T00:00:00.000Z';
const sample = () => setLog(addHabit(defaultState(), {
  name: '물', emoji: '🥛', color: '#cde', groupId: 'g-morning', trigger: '',
  type: 'check', target: null, unit: '', days: [0, 1, 2, 3, 4, 5, 6],
}, '2026-12-29', 'h1'), '2026-12-29', 'h1', true);

test('exportFileName embeds the date', () => {
  assert.equal(exportFileName('2026-12-29'), 'myroutine-backup-2026-12-29.json');
});

test('export then import round-trips and stamps lastBackupAt', () => {
  const out = exportJson(sample(), NOW);
  assert.equal(out.state.settings.lastBackupAt, NOW);
  assert.deepEqual(parseImport(out.text), out.state);
});

test('parseImport rejects files that are not valid backups', () => {
  const good = JSON.parse(exportJson(sample(), NOW).text);
  const bad = (mutate) => {
    const c = structuredClone(good);
    mutate(c);
    return JSON.stringify(c);
  };
  assert.throws(() => parseImport('not json'));
  assert.throws(() => parseImport(bad((c) => { c.version = 2; })), /더 새로운 버전/);
  assert.throws(() => parseImport(bad((c) => { c.habits[0].groupId = 'nope'; })));
  assert.throws(() => parseImport(bad((c) => { c.habits = {}; })));
  assert.throws(() => parseImport(bad((c) => { c.logs.today = {}; })));
  assert.throws(() => parseImport(bad((c) => { c.habits[0].days = [7]; })));
  assert.throws(() => parseImport(bad((c) => { c.habits[0].type = 'x'; })));
});

test('backupReminder: none without habits, due after 14 days or never', () => {
  assert.equal(backupReminder(defaultState(), NOW), false);
  const s = sample();
  assert.equal(backupReminder(s, NOW), false); // never backed up, but the habit is brand new
  s.habits[0].createdAt = '2026-12-15';
  assert.equal(backupReminder(s, NOW), true); // never backed up, habits 14 days old
  s.settings.lastBackupAt = '2026-12-16T00:00:00.000Z';
  assert.equal(backupReminder(s, NOW), false);
  s.settings.lastBackupAt = '2026-12-15T00:00:00.000Z';
  assert.equal(backupReminder(s, NOW), true);
});
