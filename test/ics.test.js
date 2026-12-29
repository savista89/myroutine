import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildIcs } from '../js/ics.js';

const H = (over = {}) => ({
  id: 'h1', name: '물 한 잔', emoji: '💧', color: 'c1', groupId: 'g1', trigger: '', type: 'check',
  target: null, unit: '', days: [1], order: 0, createdAt: '2026-12-01', archivedAt: null,
  updatedAt: '2026-12-01', time: '07:30', ...over,
});
const S = (habits) => ({ version: 1, settings: { greenThreshold: 80, lastBackupAt: null }, groups: [{ id: 'g1', name: '아침', order: 0 }], habits, logs: {} });
const NOW = new Date(2026, 11, 29, 10, 0); // Tue 2026-12-29 10:00 local
const unfold = (t) => t.replace(/\r\n[ \t]/g, '');
const lines = (t) => unfold(t).split('\r\n').filter(Boolean);
const bytes = (s) => Buffer.byteLength(s, 'utf8');

test('wraps events in a calendar with CRLF endings', () => {
  const { text, count } = buildIcs(S([H()]), NOW);
  assert.equal(count, 1);
  assert.ok(text.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(text.endsWith('END:VCALENDAR\r\n'));
  assert.ok(!/[^\r]\n/.test(text), 'every newline is CRLF');
  const l = lines(text);
  assert.ok(l.includes('VERSION:2.0') && l.some((x) => x.startsWith('PRODID:')));
  assert.equal(l.filter((x) => x === 'BEGIN:VEVENT').length, 1);
  assert.equal(l.filter((x) => x === 'END:VEVENT').length, 1);
});

test('only habits with a time that are not archived are exported', () => {
  const st = S([H({ id: 'a' }), H({ id: 'b', time: '' }), H({ id: 'c', archivedAt: '2026-12-10' }), H({ id: 'd', time: '21:00' })]);
  const { text, count } = buildIcs(st, NOW);
  assert.equal(count, 2);
  const uids = lines(text).filter((x) => x.startsWith('UID:'));
  assert.deepEqual(uids, ['UID:habit-a@happy-day', 'UID:habit-d@happy-day']);
});

test('no habits to export gives count 0', () => {
  assert.equal(buildIcs(S([H({ time: '' })]), NOW).count, 0);
  assert.equal(buildIcs(S([]), NOW).count, 0);
});

test('DTSTART is the first matching weekday on or after today, in floating local time', () => {
  const mon = lines(buildIcs(S([H({ days: [1] })]), NOW).text);
  assert.ok(mon.includes('DTSTART:20270104T073000')); // next Monday
  const tue = lines(buildIcs(S([H({ days: [2] })]), NOW).text);
  assert.ok(tue.includes('DTSTART:20261229T073000')); // today counts
  const sun = lines(buildIcs(S([H({ days: [0] })]), new Date(2027, 0, 3, 9, 0)).text);
  assert.ok(sun.includes('DTSTART:20270103T073000'));
  assert.ok(!mon.some((x) => /^DTSTART.*Z$/.test(x)), 'no UTC marker, alarms follow the phone clock');
});

test('RRULE repeats weekly on the chosen weekdays, Monday first', () => {
  const l = lines(buildIcs(S([H({ days: [0, 3, 1] })]), NOW).text);
  assert.ok(l.includes('RRULE:FREQ=WEEKLY;BYDAY=MO,WE,SU'));
});

test('event lasts 10 minutes, including across midnight', () => {
  const a = lines(buildIcs(S([H({ time: '07:30', days: [2] })]), NOW).text);
  assert.ok(a.includes('DTEND:20261229T074000'));
  const b = lines(buildIcs(S([H({ time: '23:55', days: [2] })]), NOW).text);
  assert.ok(b.includes('DTSTART:20261229T235500') && b.includes('DTEND:20261230T000500'));
});

test('each event has an on-time display alarm', () => {
  const l = lines(buildIcs(S([H()]), NOW).text);
  const i = l.indexOf('BEGIN:VALARM');
  assert.ok(i > 0);
  assert.deepEqual(l.slice(i, i + 4), ['BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0S', l[i + 3]]);
  assert.ok(l[i + 3].startsWith('DESCRIPTION:'));
  assert.equal(l[i + 4], 'END:VALARM');
});

test('SUMMARY has emoji and name; trigger goes to DESCRIPTION; special characters are escaped', () => {
  const l = lines(buildIcs(S([H({ name: '물, 한; 잔', trigger: '일어나자마자\n바로' })]), NOW).text);
  assert.ok(l.includes('SUMMARY:💧 물\\, 한\\; 잔'));
  assert.ok(l.includes('DESCRIPTION:일어나자마자\\n바로'));
  const plain = lines(buildIcs(S([H({ trigger: '' })]), NOW).text);
  assert.ok(plain.some((x) => x === 'DESCRIPTION:행복한 하루'));
});

test('long lines are folded to 75 bytes and unfold back to the original', () => {
  const name = '가'.repeat(40);
  const { text } = buildIcs(S([H({ name })]), NOW);
  for (const raw of text.split('\r\n')) assert.ok(bytes(raw) <= 75, `${bytes(raw)} bytes: ${raw.slice(0, 20)}`);
  assert.ok(lines(text).includes(`SUMMARY:💧 ${name}`));
  // folding never splits a character
  assert.ok(!text.includes('\uFFFD'));
});

test('UID is stable across exports and SEQUENCE grows so calendars update the event', () => {
  const a = lines(buildIcs(S([H()]), NOW).text);
  const b = lines(buildIcs(S([H()]), new Date(2026, 11, 29, 10, 5)).text);
  assert.equal(a.find((x) => x.startsWith('UID:')), b.find((x) => x.startsWith('UID:')));
  const seq = (l) => Number(l.find((x) => x.startsWith('SEQUENCE:')).slice(9));
  assert.ok(seq(b) > seq(a));
  assert.ok(a.some((x) => /^DTSTAMP:\d{8}T\d{6}Z$/.test(x)));
});

test('a habit with no weekdays is skipped instead of looping forever', () => {
  const { count, text } = buildIcs(S([H({ id: 'x', days: [] }), H({ id: 'y' })]), NOW);
  assert.equal(count, 1);
  assert.ok(lines(text).includes('UID:habit-y@happy-day'));
});

test('runs in a browser: uses no Node-only globals such as Buffer', () => {
  const saved = globalThis.Buffer;
  delete globalThis.Buffer;
  try {
    const { text, count } = buildIcs(S([H({ name: '가'.repeat(40) })]), NOW);
    assert.equal(count, 1);
    const enc = new TextEncoder();
    for (const raw of text.split('\r\n')) assert.ok(enc.encode(raw).length <= 75);
  } finally {
    globalThis.Buffer = saved;
  }
});
