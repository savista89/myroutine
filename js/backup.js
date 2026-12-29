import { validateState } from './validate.js';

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
  try { return validateState(s); } catch (e) {
    if (e.newer) throw e;
    return fail(e.message);
  }
}

export function backupReminder(state, nowIso) {
  if (state.habits.length === 0) return false;
  // Never backed up: count from the oldest habit so a brand-new app doesn't nag on day one.
  const since = state.settings.lastBackupAt
    ?? state.habits.reduce((m, h) => (h.createdAt < m ? h.createdAt : m), state.habits[0].createdAt);
  return (Date.parse(nowIso) - Date.parse(since)) / 86400000 >= REMINDER_DAYS;
}
