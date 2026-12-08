// 하루담 1.6.0 · Google Calendar 토큰 서버 (Supabase Edge Function: harudam-google)
// 역할: 구글 승인 코드를 갱신 토큰으로 교환해 암호화 보관하고, 앱이 요청할 때 1시간짜리 접근 토큰을 발급합니다.
// 필요한 비밀값(Edge Functions → Secrets): GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, (권장) HARUDAM_SITE_URL
// SUPABASE_URL 과 서버 키는 Supabase가 자동으로 넣어 줍니다.

const env = (k) => Deno.env.get(k) ?? '';
const SUPABASE_URL = env('SUPABASE_URL');
const SECRET_KEY = (() => { try { const d = JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}'); if (d.default) return d.default; } catch (_) { /* legacy */ } return env('SUPABASE_SERVICE_ROLE_KEY'); })();
const PUBLIC_KEY = (() => { try { const d = JSON.parse(env('SUPABASE_PUBLISHABLE_KEYS') || '{}'); if (d.default) return d.default; } catch (_) { /* legacy */ } return env('SUPABASE_ANON_KEY') || SECRET_KEY; })();
const CLIENT_ID = env('GOOGLE_CLIENT_ID'), CLIENT_SECRET = env('GOOGLE_CLIENT_SECRET'), SITE_URL = env('HARUDAM_SITE_URL');
const TABLE = '/rest/v1/harudam_google_tokens';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const fail = (message, extra = {}) => json({ error: message, ...extra });

// ── 갱신 토큰 암호화 (AES-256-GCM, 키는 GOOGLE_CLIENT_SECRET에서 유도) ──
const b64 = (u8) => btoa(String.fromCharCode(...u8));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
let keyPromise = null;
function cryptoKey() {
  keyPromise ??= crypto.subtle.digest('SHA-256', new TextEncoder().encode('harudam-google-token-v1:' + CLIENT_SECRET))
    .then((raw) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']));
  return keyPromise;
}
async function seal(text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cryptoKey(), new TextEncoder().encode(text)));
  return 'v1:' + b64(iv) + ':' + b64(ct);
}
async function open(sealed) {
  const [v, iv, ct] = String(sealed).split(':');
  if (v !== 'v1' || !iv || !ct) throw new Error('token format');
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await cryptoKey(), unb64(ct)));
}

// ── Supabase REST (서버 키) ──
function dbHeaders(extra = {}) { const h = { apikey: SECRET_KEY, 'Content-Type': 'application/json', ...extra }; if (SECRET_KEY.startsWith('eyJ')) h.Authorization = 'Bearer ' + SECRET_KEY; return h; }
async function db(path, init = {}) {
  const r = await fetch(SUPABASE_URL + path, { ...init, headers: dbHeaders(init.headers || {}) });
  const text = await r.text();
  if (!r.ok) throw new Error('database ' + r.status + ' ' + text.slice(0, 200));
  return text ? JSON.parse(text) : null;
}
async function getRow(uid) { const rows = await db(TABLE + '?select=*&user_id=eq.' + encodeURIComponent(uid) + '&limit=1'); return rows?.[0] || null; }
async function upsertRow(row) { await db(TABLE + '?on_conflict=user_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(row) }); }
async function patchRow(uid, patch) { await db(TABLE + '?user_id=eq.' + encodeURIComponent(uid), { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }) }); }
async function deleteRow(uid) { await db(TABLE + '?user_id=eq.' + encodeURIComponent(uid), { method: 'DELETE', headers: { Prefer: 'return=minimal' } }); }

async function currentUser(req) {
  const auth = req.headers.get('Authorization') || '';
  if (!/^Bearer\s+\S+$/.test(auth)) return null;
  const r = await fetch(SUPABASE_URL + '/auth/v1/user', { headers: { apikey: PUBLIC_KEY, Authorization: auth } });
  if (!r.ok) return null;
  const u = await r.json();
  return typeof u?.id === 'string' ? u : null;
}

async function google(params) {
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, ...params }) });
  const v = await r.json().catch(() => ({}));
  return { ok: r.ok, v };
}
function emailFromIdToken(idToken) {
  try { const p = idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); return String(JSON.parse(atob(p + '='.repeat((4 - p.length % 4) % 4))).email || ''); } catch (_) { return ''; }
}
function redirectAllowed(uri) {
  try { const u = new URL(uri); if (SITE_URL) return u.href === new URL(SITE_URL).href; return u.protocol === 'https:' || u.hostname === 'localhost' || u.hostname === '127.0.0.1'; } catch (_) { return false; }
}

async function handle(req) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!SUPABASE_URL || !SECRET_KEY) return fail('서버 키 설정을 확인해 주세요.');
  if (!CLIENT_ID || !CLIENT_SECRET) return fail('서버 비밀값 GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET을 설정해 주세요.');
  const user = await currentUser(req);
  if (!user) return json({ error: '로그인이 만료됐어요. 다시 로그인해 주세요.' }, 401);
  let body = {};
  try { body = await req.json(); } catch (_) { return fail('요청 형식이 올바르지 않아요.'); }
  const uid = user.id;

  switch (body.action) {
    case 'status': {
      const row = await getRow(uid);
      return json({ connected: !!row, calendarId: row?.calendar_id || 'primary', calendarName: row?.calendar_name || '', email: row?.google_email || '' });
    }
    case 'connect': {
      if (typeof body.code !== 'string' || body.code.length > 2048) return fail('구글 승인 코드가 올바르지 않아요.');
      if (!redirectAllowed(body.redirect_uri)) return fail('허용되지 않은 앱 주소예요. HARUDAM_SITE_URL 설정을 확인해 주세요.');
      const { ok, v } = await google({ code: body.code, redirect_uri: body.redirect_uri, grant_type: 'authorization_code' });
      if (!ok) return fail('구글 승인 코드 교환 실패: ' + (v.error_description || v.error || '알 수 없음'));
      if (!String(v.scope || '').includes('https://www.googleapis.com/auth/calendar.events')) return fail('구글 승인 화면에서 캘린더 권한 체크박스를 선택해야 해요. 다시 연결해 주세요.');
      const old = await getRow(uid);
      let refresh = v.refresh_token ? await seal(v.refresh_token) : old?.refresh_token;
      if (!refresh) return fail('구글이 갱신 토큰을 주지 않았어요. myaccount.google.com/permissions 에서 하루담 접근을 삭제한 뒤 다시 연결해 주세요.');
      const email = emailFromIdToken(v.id_token || '') || old?.google_email || '';
      await upsertRow({ user_id: uid, refresh_token: refresh, google_email: email, scope: String(v.scope || '').slice(0, 1000),
        calendar_id: old?.calendar_id || 'primary', calendar_name: old?.calendar_name || '', updated_at: new Date().toISOString() });
      return json({ connected: true, access_token: v.access_token, expires_in: v.expires_in, email, calendarId: old?.calendar_id || 'primary', calendarName: old?.calendar_name || '' });
    }
    case 'token': {
      const row = await getRow(uid);
      if (!row) return fail('구글 캘린더가 연결되어 있지 않아요.', { reconnect: true });
      let refresh;
      try { refresh = await open(row.refresh_token); } catch (_) { await deleteRow(uid); return fail('저장된 구글 연결 정보를 읽을 수 없어요. 다시 연결해 주세요.', { reconnect: true }); }
      const { ok, v } = await google({ refresh_token: refresh, grant_type: 'refresh_token' });
      if (!ok) {
        if (v.error === 'invalid_grant') { await deleteRow(uid); return fail('구글 권한이 해제됐거나 만료됐어요. 다시 연결해 주세요.', { reconnect: true }); }
        return fail('구글 토큰 갱신 실패: ' + (v.error_description || v.error || '알 수 없음'));
      }
      return json({ access_token: v.access_token, expires_in: v.expires_in });
    }
    case 'set-calendar': {
      const id = String(body.calendarId || ''), name = String(body.calendarName || '').slice(0, 200);
      if (!id || id.length > 300) return fail('캘린더를 다시 선택해 주세요.');
      if (!(await getRow(uid))) return fail('구글 캘린더가 연결되어 있지 않아요.', { reconnect: true });
      await patchRow(uid, { calendar_id: id, calendar_name: name });
      return json({ ok: true, calendarId: id, calendarName: name });
    }
    case 'disconnect': {
      const row = await getRow(uid); let revoked = false;
      if (row) {
        try { const t = await open(row.refresh_token); const r = await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: t }) }); revoked = r.ok; } catch (_) { /* best effort */ }
        await deleteRow(uid);
      }
      return json({ ok: true, revoked });
    }
    default: return fail('알 수 없는 요청이에요.');
  }
}

Deno.serve(async (req) => {
  try { return await handle(req); }
  catch (e) { console.error(e); return json({ error: '서버 처리 중 오류가 발생했어요. 잠시 후 다시 시도해 주세요.' }); }
});
