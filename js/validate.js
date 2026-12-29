// One structural check shared by load() and parseImport(): anything that passes can be rendered without throwing.
const TYPES = ['check', 'number', 'count'];
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export const isValidTime = (t) => t === '' || (typeof t === 'string' && TIME_RE.test(t));

export function isRealDate(s) {
  const m = typeof s === 'string' && DATE_RE.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 2000 || y > 2100) return false;
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const bad = (msg) => { throw new Error(msg); };

export function validateState(input) {
  if (!isObj(input)) bad('내용이 비어 있어요.');
  if (typeof input.version === 'number' && input.version > 1) {
    throw Object.assign(new Error('이 파일은 더 새로운 버전의 앱에서 만들어졌어요.'), { newer: true });
  }
  if (input.version !== 1) bad('버전을 알 수 없어요.');
  const s = structuredClone(input);

  const st = s.settings;
  if (!isObj(st)) bad('설정이 없어요.');
  if (!(Number.isInteger(st.greenThreshold) && st.greenThreshold >= 10 && st.greenThreshold <= 100
    && st.greenThreshold % 10 === 0)) bad('초록불 기준이 올바르지 않아요.');
  st.lastBackupAt ??= null;
  if (st.lastBackupAt !== null && !(typeof st.lastBackupAt === 'string' && Number.isFinite(Date.parse(st.lastBackupAt)))) {
    bad('마지막 백업 시각이 올바르지 않아요.');
  }

  if (!Array.isArray(s.groups) || s.groups.length === 0) bad('시간대 그룹이 올바르지 않아요.');
  const groupIds = new Set();
  for (const g of s.groups) {
    if (!isObj(g) || typeof g.id !== 'string' || typeof g.name !== 'string' || typeof g.order !== 'number'
      || groupIds.has(g.id)) bad('시간대 그룹이 올바르지 않아요.');
    groupIds.add(g.id);
  }

  if (!Array.isArray(s.habits)) bad('습관 목록이 올바르지 않아요.');
  const habitIds = new Set();
  for (const h of s.habits) {
    if (!isObj(h) || typeof h.id !== 'string' || typeof h.name !== 'string' || habitIds.has(h.id)) bad('습관 정보가 올바르지 않아요.');
    habitIds.add(h.id);
    if (!TYPES.includes(h.type)) bad('기록 방식이 올바르지 않아요.');
    if (!groupIds.has(h.groupId)) bad('없는 시간대 그룹을 가리키는 습관이 있어요.');
    if (h.type === 'count' ? !(Number.isInteger(h.target) && h.target >= 1) : false) bad('횟수 목표가 올바르지 않아요.');
    if (!Array.isArray(h.days) || h.days.length === 0 || new Set(h.days).size !== h.days.length
      || !h.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) bad('요일 정보가 올바르지 않아요.');
    if (!isRealDate(h.createdAt)) bad('습관 생성일이 올바르지 않아요.');
    h.archivedAt ??= null;
    if (h.archivedAt !== null && !isRealDate(h.archivedAt)) bad('습관 보관일이 올바르지 않아요.');
    for (const k of ['emoji', 'color', 'trigger', 'unit']) {
      h[k] ??= '';
      if (typeof h[k] !== 'string') bad('습관 정보가 올바르지 않아요.');
    }
    h.time ??= '';
    if (!isValidTime(h.time)) bad('알림 시간이 올바르지 않아요.');
    if (h.type !== 'count') h.target = null;
    if (typeof h.order !== 'number') h.order = 0;
  }

  if (!isObj(s.logs)) bad('기록이 올바르지 않아요.');
  for (const [date, day] of Object.entries(s.logs)) {
    if (!isRealDate(date) || !isObj(day)) bad('기록 날짜가 올바르지 않아요.');
    for (const v of Object.values(day)) {
      if (!(v === true || v === 'skip' || (typeof v === 'number' && Number.isFinite(v)))) bad('기록 값이 올바르지 않아요.');
    }
  }
  return s;
}
