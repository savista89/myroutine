// Minimal Google Drive client for one backup file. Uses the drive.file scope, so the app can only
// see files it created itself; the backup is a normal, visible file in the user's My Drive.
export const BACKUP_NAME = '행복한 하루 백업.json';

const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

const fail = (code, message) => Object.assign(new Error(message), { code });

async function call(fetchFn, url, init, token) {
  let r;
  try {
    r = await fetchFn(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
  } catch {
    throw fail('offline', '인터넷에 연결돼 있는지 확인해 주세요.');
  }
  if (r.ok) return r;
  if (r.status === 401) throw fail('auth', '구글 로그인이 만료됐어요. 다시 시도해 주세요.');
  if (r.status === 403) throw fail('denied', '드라이브 사용 권한이 없어요. 로그인할 때 권한을 허용했는지 확인해 주세요.');
  if (r.status === 404) throw fail('missing', '드라이브에서 백업 파일을 찾지 못했어요.');
  throw fail('server', '구글 드라이브에 문제가 있어요. 잠시 뒤 다시 시도해 주세요.');
}

export async function findBackup(fetchFn, token) {
  const q = `name = '${BACKUP_NAME}' and trashed = false`;
  const url = `${API}?${new URLSearchParams({ q, orderBy: 'modifiedTime desc', pageSize: '1', fields: 'files(id,modifiedTime)' })}`;
  const r = await call(fetchFn, url, { method: 'GET', headers: {} }, token);
  const { files } = await r.json();
  return files?.[0] ?? null;
}

export function multipartBody(metadata, content) {
  const boundary = `hd${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  const part = (type, data) => `--${boundary}\r\nContent-Type: ${type}\r\n\r\n${data}\r\n`;
  return {
    boundary,
    body: `${part('application/json; charset=UTF-8', JSON.stringify(metadata))}${part('application/json; charset=UTF-8', content)}--${boundary}--\r\n`,
  };
}

// Updates the existing backup in place, or creates it the first time.
export async function uploadBackup(fetchFn, token, text) {
  const existing = await findBackup(fetchFn, token);
  if (existing) {
    const r = await call(fetchFn, `${UPLOAD}/${existing.id}?uploadType=media&fields=id,modifiedTime`,
      { method: 'PATCH', headers: { 'Content-Type': 'application/json; charset=UTF-8' }, body: text }, token);
    return r.json();
  }
  const { body, boundary } = multipartBody({ name: BACKUP_NAME, mimeType: 'application/json' }, text);
  const r = await call(fetchFn, `${UPLOAD}?uploadType=multipart&fields=id,modifiedTime`,
    { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body }, token);
  return r.json();
}

export async function downloadBackup(fetchFn, token, id) {
  const r = await call(fetchFn, `${API}/${id}?alt=media`, { method: 'GET', headers: {} }, token);
  return r.text();
}
