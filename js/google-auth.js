// Google Identity Services "token" flow: a popup that returns a short-lived access token.
// No server and no refresh token, so the popup may appear again after about an hour.
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const GIS_URL = 'https://accounts.google.com/gsi/client';

let cached = null; // { token, expiresAt }

export const resetToken = () => { cached = null; };

const fail = (code, message) => Object.assign(new Error(message), { code });

// Start loading the Google script early so the click that needs it is not delayed
// (Safari blocks popups opened after an await).
export function loadGoogle() {
  if (globalThis.google?.accounts?.oauth2) return Promise.resolve(globalThis.google);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = GIS_URL; s.async = true;
    s.onload = () => resolve(globalThis.google);
    s.onerror = () => reject(fail('offline', '구글 로그인 화면을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'));
    document.head.append(s);
  });
}

export function requestToken({ clientId, google = globalThis.google, now = Date.now }) {
  if (!clientId) return Promise.reject(fail('noclient', '구글 연결 설정이 아직 안 됐어요.'));
  if (cached && cached.expiresAt - now() > 60000) return Promise.resolve(cached.token);
  if (!google?.accounts?.oauth2) return Promise.reject(fail('offline', '구글 로그인 화면이 아직 준비되지 않았어요. 잠시 뒤 다시 눌러 주세요.'));
  return new Promise((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      callback: (r) => {
        if (r.error || !r.access_token) { reject(fail('denied', '구글 로그인 권한이 허용되지 않았어요.')); return; }
        cached = { token: r.access_token, expiresAt: now() + Number(r.expires_in ?? 3600) * 1000 };
        resolve(r.access_token);
      },
      error_callback: (e) => reject(fail(e?.type === 'popup_failed_to_open' ? 'popup' : 'cancelled',
        e?.type === 'popup_failed_to_open' ? '로그인 창을 열지 못했어요. 팝업 차단을 확인해 주세요.' : '로그인을 취소했어요.')),
    });
    client.requestAccessToken();
  });
}
