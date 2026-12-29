const TYPES = ['check', 'number', 'count'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const REMINDER_DAYS = 14;

export function exportFileName(today) {
  return `myroutine-backup-${today}.json`;
}

export function exportJson(state, nowIso) {
  const next = structuredClone(state);
  next.settings.lastBackupAt = nowIso;
  return { text: JSON.stringify(next, null, 2), state: next };
}

const fail = (msg) => { throw new Error(`백업 파일이 올바르지 않아요: ${msg}`); };

export function parseImport(text) {
  let s;
  try { s = JSON.parse(text); } catch { fail('JSON 파일이 아니에요.'); }
  if (!s || typeof s !== 'object') fail('내용이 비어 있어요.');
  if (typeof s.version === 'number' && s.version > 1) {
    throw new Error('이 파일은 더 새로운 버전의 앱에서 만들어졌어요.');
  }
  if (s.version !== 1) fail('버전을 알 수 없어요.');
  const st = s.settings;
  if (!st || typeof st !== 'object' || !Number.isInteger(st.greenThreshold)) fail('설정이 없어요.');
  if (!Array.isArray(s.groups) || !s.groups.every((g) => g && typeof g.id === 'string'
    && typeof g.name === 'string' && typeof g.order === 'number')) fail('시간대 그룹이 올바르지 않아요.');
  if (!Array.isArray(s.habits)) fail('습관 목록이 올바르지 않아요.');
  const groupIds = new Set(s.groups.map((g) => g.id));
  for (const h of s.habits) {
    if (!h || typeof h.id !== 'string' || typeof h.name !== 'string') fail('습관 정보가 올바르지 않아요.');
    if (!TYPES.includes(h.type)) fail('기록 방식이 올바르지 않아요.');
    if (!groupIds.has(h.groupId)) fail('없는 시간대 그룹을 가리키는 습관이 있어요.');
    if (!Array.isArray(h.days) || !h.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) {
      fail('요일 정보가 올바르지 않아요.');
    }
    if (typeof h.createdAt !== 'string' || !DATE_RE.test(h.createdAt)) fail('습관 생성일이 올바르지 않아요.');
  }
  if (!s.logs || typeof s.logs !== 'object' || Array.isArray(s.logs)) fail('기록이 올바르지 않아요.');
  for (const [date, day] of Object.entries(s.logs)) {
    if (!DATE_RE.test(date) || !day || typeof day !== 'object') fail('기록 날짜가 올바르지 않아요.');
    for (const v of Object.values(day)) {
      if (!(v === true || (typeof v === 'number' && Number.isFinite(v)))) fail('기록 값이 올바르지 않아요.');
    }
  }
  return s;
}

export function backupReminder(state, nowIso) {
  if (state.habits.length === 0) return false;
  // Never backed up: count from the oldest habit so a brand-new app doesn't nag on day one.
  const since = state.settings.lastBackupAt
    ?? state.habits.reduce((m, h) => (h.createdAt < m ? h.createdAt : m), state.habits[0].createdAt);
  return (Date.parse(nowIso) - Date.parse(since)) / 86400000 >= REMINDER_DAYS;
}
