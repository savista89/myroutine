import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BACKUP_NAME, findBackup, uploadBackup, downloadBackup, multipartBody } from '../js/drive.js';
import { requestToken, resetToken } from '../js/google-auth.js';

const res = (status, body, ok = status >= 200 && status < 300) => ({
  ok, status, json: async () => body, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
});
const recorder = (...responses) => {
  const calls = [];
  const fn = async (url, init = {}) => { calls.push({ url: String(url), init }); const r = responses.shift(); if (r instanceof Error) throw r; return r; };
  fn.calls = calls;
  return fn;
};
const header = (call, name) => call.init.headers?.[name] ?? call.init.headers?.get?.(name);

test('findBackup asks Drive for the newest non-trashed file by name and returns it', async () => {
  const f = recorder(res(200, { files: [{ id: 'f1', modifiedTime: '2026-12-29T01:00:00Z' }] }));
  const found = await findBackup(f, 'tok');
  assert.deepEqual(found, { id: 'f1', modifiedTime: '2026-12-29T01:00:00Z' });
  const u = new URL(f.calls[0].url);
  assert.equal(u.origin + u.pathname, 'https://www.googleapis.com/drive/v3/files');
  assert.ok(u.searchParams.get('q').includes(`name = '${BACKUP_NAME}'`));
  assert.ok(u.searchParams.get('q').includes('trashed = false'));
  assert.equal(u.searchParams.get('orderBy'), 'modifiedTime desc');
  assert.equal(header(f.calls[0], 'Authorization'), 'Bearer tok');
});

test('findBackup returns null when there is no backup yet', async () => {
  assert.equal(await findBackup(recorder(res(200, { files: [] })), 't'), null);
});

test('uploadBackup creates a new file with a multipart request when none exists', async () => {
  const f = recorder(res(200, { files: [] }), res(200, { id: 'new1', modifiedTime: '2026-12-29T02:00:00Z' }));
  const out = await uploadBackup(f, 'tok', '{"a":"가"}');
  assert.deepEqual(out, { id: 'new1', modifiedTime: '2026-12-29T02:00:00Z' });
  const post = f.calls[1];
  assert.equal(post.init.method, 'POST');
  assert.ok(post.url.startsWith('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart'));
  assert.match(header(post, 'Content-Type'), /^multipart\/related; boundary=/);
  assert.ok(post.init.body.includes(`"name":"${BACKUP_NAME}"`));
  assert.ok(post.init.body.includes('{"a":"가"}'));
});

test('uploadBackup updates the existing file in place instead of making a duplicate', async () => {
  const f = recorder(res(200, { files: [{ id: 'f9', modifiedTime: 'x' }] }), res(200, { id: 'f9', modifiedTime: 'y' }));
  const out = await uploadBackup(f, 'tok', '{"b":1}');
  assert.equal(out.id, 'f9');
  const patch = f.calls[1];
  assert.equal(patch.init.method, 'PATCH');
  assert.ok(patch.url.startsWith('https://www.googleapis.com/upload/drive/v3/files/f9?uploadType=media'));
  assert.equal(patch.init.body, '{"b":1}');
  assert.equal(f.calls.filter((c) => c.init.method === 'POST').length, 0);
});

test('multipartBody wraps metadata and content in two parts and keeps Korean intact', () => {
  const { body, boundary } = multipartBody({ name: '가' }, '{"x":"나"}');
  assert.equal(body.split(`--${boundary}`).length, 4); // '', part1, part2, '--\r\n'
  assert.ok(body.endsWith(`--${boundary}--\r\n`));
  assert.ok(body.includes('Content-Type: application/json; charset=UTF-8\r\n\r\n{"name":"가"}'));
  assert.ok(body.includes('{"x":"나"}'));
});

test('downloadBackup returns the file text', async () => {
  const f = recorder(res(200, '{"version":1}'));
  assert.equal(await downloadBackup(f, 'tok', 'f1'), '{"version":1}');
  assert.equal(f.calls[0].url, 'https://www.googleapis.com/drive/v3/files/f1?alt=media');
});

test('errors are translated: expired login, no permission, offline, server trouble', async () => {
  await assert.rejects(findBackup(recorder(res(401, {})), 't'), (e) => e.code === 'auth' && /로그인/.test(e.message));
  await assert.rejects(findBackup(recorder(res(403, {})), 't'), (e) => e.code === 'denied' && /권한/.test(e.message));
  await assert.rejects(findBackup(recorder(new TypeError('Failed to fetch')), 't'), (e) => e.code === 'offline' && /인터넷/.test(e.message));
  await assert.rejects(downloadBackup(recorder(res(500, {})), 't', 'f'), (e) => e.code === 'server');
  await assert.rejects(downloadBackup(recorder(res(404, {})), 't', 'f'), (e) => e.code === 'missing');
});

const fakeGoogle = (script) => ({
  accounts: { oauth2: { initTokenClient: (cfg) => ({ requestAccessToken: () => script(cfg) }) } },
});

test('requestToken resolves with a token and reuses it until it nearly expires', async () => {
  resetToken();
  let asked = 0;
  const g = fakeGoogle((cfg) => { asked++; cfg.callback({ access_token: 'T1', expires_in: 3600 }); });
  assert.equal(await requestToken({ clientId: 'cid', google: g, now: () => 1000 }), 'T1');
  assert.equal(await requestToken({ clientId: 'cid', google: g, now: () => 1000 + 3000 * 1000 }), 'T1');
  assert.equal(asked, 1);
  assert.equal(await requestToken({ clientId: 'cid', google: g, now: () => 1000 + 3560 * 1000 }), 'T1'); // < 60s left: fetch a fresh one
  assert.equal(asked, 2);
});

test('requestToken asks only for the Drive file scope and rejects on denial, closed popup or no client id', async () => {
  resetToken();
  let cfgSeen;
  const g = fakeGoogle((cfg) => { cfgSeen = cfg; cfg.callback({ error: 'access_denied' }); });
  await assert.rejects(requestToken({ clientId: 'cid', google: g }), (e) => e.code === 'denied');
  assert.equal(cfgSeen.scope, 'https://www.googleapis.com/auth/drive.file');
  assert.equal(cfgSeen.client_id, 'cid');
  const closed = fakeGoogle((cfg) => cfg.error_callback({ type: 'popup_closed' }));
  await assert.rejects(requestToken({ clientId: 'cid', google: closed }), (e) => e.code === 'cancelled');
  await assert.rejects(requestToken({ clientId: '', google: g }), (e) => e.code === 'noclient');
});
