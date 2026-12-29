// Builds an iCalendar (.ics) file: one weekly-repeating 10-minute event per habit that has an alarm time.
// Times are "floating" (no time zone), so alarms follow the phone's clock wherever it is.
import { toDateStr, addDays, dayOfWeek } from './dates.js';

const ICS_DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const DURATION_MIN = 10;
const pad = (n) => String(n).padStart(2, '0');
const compact = (date, hhmm) => `${date.replaceAll('-', '')}T${hhmm.replace(':', '')}00`;
const stamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

const encoder = new TextEncoder();
const byteLen = (t) => encoder.encode(t).length;

const escape = (t) => t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

// Fold at 75 octets without splitting a UTF-8 character; continuation lines start with one space.
function fold(line) {
  if (byteLen(line) <= 75) return line;
  const out = [];
  let cur = '';
  let limit = 75;
  for (const ch of line) {
    if (byteLen(cur + ch) > limit) { out.push(cur); cur = ' '; limit = 75; }
    cur += ch;
  }
  out.push(cur);
  return out.join('\r\n');
}

function endOf(date, hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const total = h * 60 + m + DURATION_MIN;
  const endDate = total >= 1440 ? addDays(date, 1) : date;
  const t = total % 1440;
  return compact(endDate, `${pad(Math.floor(t / 60))}:${pad(t % 60)}`);
}

export function buildIcs(state, now) {
  const today = toDateStr(now);
  const seq = Math.floor(now.getTime() / 60000);
  const habits = state.habits
    .filter((h) => h.time && !h.archivedAt && h.days.length > 0)
    .sort((a, b) => a.order - b.order);

  const out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//happy-day//habits//KO', 'CALSCALE:GREGORIAN'];
  for (const h of habits) {
    let first = today;
    while (!h.days.includes(dayOfWeek(first))) first = addDays(first, 1);
    const byday = [1, 2, 3, 4, 5, 6, 0].filter((d) => h.days.includes(d)).map((d) => ICS_DAYS[d]).join(',');
    const title = `${h.emoji ? `${h.emoji} ` : ''}${h.name}`;
    const desc = h.trigger || '행복한 하루';
    out.push(
      'BEGIN:VEVENT',
      `UID:habit-${h.id}@happy-day`,
      `SEQUENCE:${seq}`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART:${compact(first, h.time)}`,
      `DTEND:${endOf(first, h.time)}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${byday}`,
      `SUMMARY:${escape(title)}`,
      `DESCRIPTION:${escape(desc)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'TRIGGER:PT0S',
      `DESCRIPTION:${escape(title)}`,
      'END:VALARM',
      'END:VEVENT',
    );
  }
  out.push('END:VCALENDAR');
  return { text: `${out.map(fold).join('\r\n')}\r\n`, count: habits.length };
}

export const icsFileName = (today) => `happy-day-alarms-${today}.ics`;
