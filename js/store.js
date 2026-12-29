import { validateState, isValidTime } from './validate.js';
import { isScheduled, skipsUsed, WEEKLY_SKIPS } from './logic.js';

export const STORAGE_KEY = 'myroutine:v1';

const TYPES = ['check', 'number', 'count'];

export function defaultState() {
  return {
    version: 1,
    settings: { greenThreshold: 80, lastBackupAt: null },
    groups: [
      { id: 'g-morning', name: '아침', order: 0 },
      { id: 'g-day', name: '낮', order: 1 },
      { id: 'g-evening', name: '저녁', order: 2 },
    ],
    habits: [],
    logs: {},
  };
}

export function load(storage, nowMs = Date.now()) {
  const raw = storage.getItem(STORAGE_KEY);
  if (raw === null) return { state: defaultState(), loadError: null, preserved: true };
  try {
    return { state: validateState(JSON.parse(raw)), loadError: null, preserved: true };
  } catch { /* fall through to corrupt */ }
  // Each corruption gets its own key so a later one can't overwrite the first copy.
  let preserved = true;
  try { storage.setItem(`${STORAGE_KEY}:corrupt:${nowMs}`, raw); } catch { preserved = false; }
  return { state: defaultState(), loadError: 'corrupt', preserved, raw };
}

export function save(storage, state) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e?.message ?? e) };
  }
}

const clone = (s) => structuredClone(s);

function checkHabitFields(state, h) {
  if (typeof h.name !== 'string' || !h.name.trim()) throw new Error('이름을 입력하세요.');
  if (!TYPES.includes(h.type)) throw new Error('기록 방식이 올바르지 않아요.');
  if (h.type === 'count' && !(Number.isInteger(h.target) && h.target >= 1)) {
    throw new Error('횟수 목표는 1 이상이어야 해요.');
  }
  if (!Array.isArray(h.days) || h.days.length === 0
    || !h.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) {
    throw new Error('요일을 하나 이상 고르세요.');
  }
  if (!state.groups.some((g) => g.id === h.groupId)) throw new Error('시간대 그룹이 없어요.');
  if (!isValidTime(h.time ?? '')) throw new Error('알림 시간은 07:30처럼 입력하세요.');
}

const findHabit = (state, id) => {
  const h = state.habits.find((x) => x.id === id);
  if (!h) throw new Error('습관을 찾을 수 없어요.');
  return h;
};

export function addHabit(state, input, today, id) {
  const habit = {
    id,
    name: input.name?.trim?.() ?? input.name,
    emoji: input.emoji ?? '',
    color: input.color ?? '',
    groupId: input.groupId,
    trigger: input.trigger ?? '',
    time: input.time ?? '',
    type: input.type,
    target: input.type === 'count' ? input.target : null,
    unit: input.unit ?? '',
    days: [...input.days],
    order: 0,
    createdAt: today,
    archivedAt: null,
    updatedAt: today,
  };
  checkHabitFields(state, habit);
  const s = clone(state);
  const siblings = s.habits.filter((h) => h.groupId === habit.groupId);
  habit.order = siblings.length ? Math.max(...siblings.map((h) => h.order)) + 1 : 0;
  s.habits.push(habit);
  return s;
}

export function updateHabit(state, id, patch, now) {
  const s = clone(state);
  const h = findHabit(s, id);
  const next = { ...h, ...patch, updatedAt: now };
  if (next.type !== 'count') next.target = null;
  checkHabitFields(s, next);
  Object.assign(h, next);
  return s;
}

export function archiveHabit(state, id, today) {
  const s = clone(state);
  findHabit(s, id).archivedAt = today;
  return s;
}

export function setLog(state, date, habitId, value) {
  if (!(value === true || (typeof value === 'number' && Number.isFinite(value)))) {
    throw new Error('기록 값이 올바르지 않아요.');
  }
  const s = clone(state);
  findHabit(s, habitId);
  (s.logs[date] ??= {})[habitId] = value;
  return s;
}

export function setSkip(state, date, habitId) {
  const habit = findHabit(state, habitId);
  if (!isScheduled(habit, date)) throw new Error('그날은 하지 않는 습관이에요.');
  if (state.logs[date]?.[habitId] !== 'skip' && skipsUsed(state, habitId, date) >= WEEKLY_SKIPS) {
    throw new Error(`이번 주 건너뛰기 ${WEEKLY_SKIPS}번을 다 썼어요.`);
  }
  const s = clone(state);
  (s.logs[date] ??= {})[habitId] = 'skip';
  return s;
}

export function clearLog(state, date, habitId) {
  const s = clone(state);
  if (s.logs[date]) {
    delete s.logs[date][habitId];
    if (Object.keys(s.logs[date]).length === 0) delete s.logs[date];
  }
  return s;
}

export function bumpCount(state, date, habitId, delta) {
  const cur = state.logs[date]?.[habitId];
  const next = Math.max(0, (typeof cur === 'number' ? cur : 0) + delta);
  return next === 0 ? clearLog(state, date, habitId) : setLog(state, date, habitId, next);
}

export function setThreshold(state, pct) {
  if (!(Number.isInteger(pct) && pct >= 10 && pct <= 100 && pct % 10 === 0)) {
    throw new Error('기준은 10~100% 사이의 10% 단위예요.');
  }
  const s = clone(state);
  s.settings.greenThreshold = pct;
  return s;
}

const byOrder = (a, b) => a.order - b.order;

export function addGroup(state, name, id) {
  if (!name?.trim()) throw new Error('그룹 이름을 입력하세요.');
  const s = clone(state);
  const order = s.groups.length ? Math.max(...s.groups.map((g) => g.order)) + 1 : 0;
  s.groups.push({ id, name: name.trim(), order });
  return s;
}

export function renameGroup(state, id, name) {
  if (!name?.trim()) throw new Error('그룹 이름을 입력하세요.');
  const s = clone(state);
  const g = s.groups.find((x) => x.id === id);
  if (!g) throw new Error('그룹을 찾을 수 없어요.');
  g.name = name.trim();
  return s;
}

export function moveGroup(state, id, dir) {
  const s = clone(state);
  const sorted = [...s.groups].sort(byOrder);
  const i = sorted.findIndex((g) => g.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= sorted.length) return s;
  [sorted[i].order, sorted[j].order] = [sorted[j].order, sorted[i].order];
  return s;
}

export function deleteGroup(state, id) {
  if (state.habits.some((h) => h.groupId === id && h.archivedAt === null)) {
    throw new Error('이 그룹에 습관이 남아 있어요. 먼저 옮기거나 보관하세요.');
  }
  if (state.groups.length <= 1) throw new Error('마지막 그룹은 지울 수 없어요.');
  const s = clone(state);
  s.groups = s.groups.filter((g) => g.id !== id);
  const target = [...s.groups].sort(byOrder)[0].id;
  for (const h of s.habits) if (h.groupId === id) h.groupId = target;
  return s;
}
