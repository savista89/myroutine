// Dates are 'YYYY-MM-DD' strings in the device's local time.
// Arithmetic uses local noon so DST shifts never change the date.

const pad = (n) => String(n).padStart(2, '0');

export function toDateStr(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parse(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function addDays(dateStr, n) {
  const d = parse(dateStr);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}

export function dayOfWeek(dateStr) {
  return parse(dateStr).getDay();
}

export function weekStartOf(dateStr) {
  const back = (dayOfWeek(dateStr) + 6) % 7;
  return addDays(dateStr, -back);
}

export function weekDates(weekStart) {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

export function isNewDay(renderedToday, now) {
  return toDateStr(now) !== renderedToday;
}

export function daysBetween(a, b) {
  return Math.round((parse(b) - parse(a)) / 86400000);
}
