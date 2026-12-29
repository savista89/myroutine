import { dayOfWeek, addDays, monthDates, weekStartOf, weekDates } from './dates.js';

// A habit may be skipped this many times per Monday-to-Sunday week; a skipped day counts as done.
export const WEEKLY_SKIPS = 3;

export function isScheduled(habit, date) {
  if (date < habit.createdAt) return false;
  if (habit.archivedAt && date >= habit.archivedAt) return false;
  return habit.days.includes(dayOfWeek(date));
}

export function isDone(habit, value) {
  if (value === 'skip') return true;
  if (habit.type === 'check') return value === true;
  if (habit.type === 'count') return typeof value === 'number' && value >= habit.target;
  return typeof value === 'number';
}

const valueOf = (state, date, habit) => state.logs[date]?.[habit.id];

export function dayStats(state, date) {
  let scheduled = 0;
  let done = 0;
  for (const h of state.habits) {
    if (!isScheduled(h, date)) continue;
    scheduled++;
    if (isDone(h, valueOf(state, date, h))) done++;
  }
  return { scheduled, done };
}

export function dayColor({ scheduled, done }, threshold) {
  if (scheduled === 0) return null;
  if (done * 100 >= threshold * scheduled) return 'green';
  return done > 0 ? 'yellow' : 'gray';
}

export function streak(state, today) {
  if (state.habits.length === 0) return 0;
  const earliest = state.habits.reduce((m, h) => (h.createdAt < m ? h.createdAt : m), state.habits[0].createdAt);
  const threshold = state.settings.greenThreshold;
  let count = 0;
  for (let d = today; d >= earliest; d = addDays(d, -1)) {
    const color = dayColor(dayStats(state, d), threshold);
    if (color === null) continue;
    if (color === 'green') { count++; continue; }
    if (d === today) continue; // today isn't over yet
    break;
  }
  return count;
}

export function weekGrid(state, weekStart) {
  const dates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  return state.habits
    .filter((h) => dates.some((d) => isScheduled(h, d)))
    .sort((a, b) => a.order - b.order)
    .map((habit) => ({
      habit,
      cells: dates.map((date) => ({
        date,
        state: !isScheduled(habit, date) ? 'off'
          : isDone(habit, valueOf(state, date, habit)) ? 'done' : 'miss',
      })),
    }));
}

export function habitStats(state, habit, dates) {
  let scheduled = 0;
  let done = 0;
  for (const d of dates) {
    if (!isScheduled(habit, d)) continue;
    scheduled++;
    if (isDone(habit, valueOf(state, d, habit))) done++;
  }
  return { scheduled, done, rate: scheduled ? done / scheduled : null };
}

// Calendar colors for every day of the month plus per-habit and overall totals.
// Days after `today` get no color and are left out of every count.
export function monthSummary(state, monthStart, today) {
  const threshold = state.settings.greenThreshold;
  const all = monthDates(monthStart);
  const days = all.map((date) => {
    const st = dayStats(state, date);
    return { date, ...st, color: date > today ? null : dayColor(st, threshold) };
  });
  const past = all.filter((d) => d <= today);
  const habits = state.habits
    .filter((h) => all.some((d) => isScheduled(h, d)))
    .sort((a, b) => a.order - b.order)
    .map((habit) => ({ habit, ...habitStats(state, habit, past) }));
  const scheduled = habits.reduce((a, x) => a + x.scheduled, 0);
  const done = habits.reduce((a, x) => a + x.done, 0);
  return {
    days,
    habits,
    totals: {
      scheduled,
      done,
      rate: scheduled ? done / scheduled : null,
      greenDays: days.filter((d) => d.color === 'green').length,
      trackedDays: days.filter((d) => d.color !== null).length,
    },
  };
}

// How many days of the week containing `date` this habit was skipped.
export function skipsUsed(state, habitId, date) {
  return weekDates(weekStartOf(date)).filter((d) => state.logs[d]?.[habitId] === 'skip').length;
}
