/* 하루담 ↔ Google Calendar 연결·동기화 (브라우저 쪽).
 * - 구글 권한 승인은 구글 화면에서만 하고, 갱신 토큰은 Supabase 서버 함수(harudam-google)가 보관합니다.
 * - 앱이 열려 있는 동안 5분마다, 그리고 일정을 바꾼 직후 자동으로 동기화합니다. */
(function (root) {
  'use strict';
  root.HaruGcal = { create(ctx) {
    const G = root.HaruGcalCore, C = ctx.core, esc = C.escapeHTML, $ = s => document.querySelector(s);
    const SCOPES = 'openid email https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly';
    const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Seoul'; } catch (_) { return 'Asia/Seoul'; } })();
    let status = { connected: false, calendarId: 'primary', calendarName: '', email: '' }, owner = null, loaded = false;
    let token = null, busy = false, lastError = '', lastSync = '', timer = null, started = false, summary = '';

    const session = () => ctx.cloud.session();
    const ready = () => !ctx.isDemo() && !!session() && !!ctx.cloud.config()?.googleClientId;
    function scopeCheck() { const id = session()?.id || null; if (id !== owner) { owner = id; token = null; loaded = false; lastError = ''; lastSync = ''; summary = ''; status = { connected: false, calendarId: 'primary', calendarName: '', email: '' }; } }
    function statusText() {
      scopeCheck();
      if (ctx.isDemo()) return '체험 중 · 연동 안 함';
      if (!ctx.cloud.config()) return '서버 설정 전';
      if (!ctx.cloud.config().googleClientId) return 'cloud-config.json에 googleClientId 필요';
      if (!session()) return '구글 로그인 후 연결할 수 있어요';
      if (!loaded) return '연결 상태 확인 중';
      if (!status.connected) return '연결 안 됨';
      if (busy) return '구글 캘린더 동기화 중…';
      if (lastError) return '확인 필요 · ' + lastError;
      return lastSync ? '동기화 완료 · ' + new Date(lastSync).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : '연결됨 · 첫 동기화 대기';
    }
    function emit() {
      const t = statusText(), warn = !!lastError || (loaded && !status.connected && !!session());
      document.querySelectorAll('[data-gcal-status]').forEach(e => { e.textContent = t; e.dataset.warning = warn; });
      document.querySelectorAll('[data-gcal-detail]').forEach(e => { e.textContent = summary; });
      const short = busy ? '📅 동기화 중…' : lastError ? '📅 캘린더 확인 필요' : lastSync ? '📅 캘린더 ✓' : '📅 구글 캘린더';
      document.querySelectorAll('[data-gcal-short]').forEach(e => { e.textContent = short; e.dataset.warning = !!lastError; });
    }
    async function server(action, args) { return ctx.cloud.googleRequest(action, args || {}); }
    async function accessToken() {
      if (token && token.owner === owner && token.exp > Date.now() + 60000) return token.value;
      const v = await server('token');
      if (typeof v?.access_token !== 'string') throw Error('구글 접근 토큰을 받지 못했어요.');
      token = { value: v.access_token, exp: Date.now() + Math.min(3600, Number(v.expires_in) || 3600) * 1000, owner };
      return token.value;
    }
    function apiMessage(status, v) {
      const reason = v?.error?.errors?.[0]?.reason || v?.error?.status || '';
      if (status === 401) return '구글 인증이 만료됐어요. 다시 연결해 주세요.';
      if (status === 403) return /rateLimit|quota/i.test(reason) ? '구글 캘린더 사용량 한도에 걸렸어요. 잠시 후 다시 시도해 주세요.' : '이 캘린더에 쓰기 권한이 없어요. 다른 캘린더를 선택해 주세요.';
      if (status === 404) return '구글 캘린더를 찾을 수 없어요. 캘린더를 다시 선택해 주세요.';
      if (status === 429) return '요청이 많아요. 잠시 후 다시 시도해 주세요.';
      return '구글 캘린더 응답 오류(' + status + ')';
    }
    async function api(path, opt = {}) {
      const url = 'https://www.googleapis.com/calendar/v3' + path + (opt.query ? '?' + new URLSearchParams(opt.query) : '');
      const go = t => root.fetch(url, { method: opt.method || 'GET', headers: { Authorization: 'Bearer ' + t, Accept: 'application/json', ...(opt.body ? { 'Content-Type': 'application/json' } : {}) },
        body: opt.body ? JSON.stringify(opt.body) : undefined, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
      let r;
      try { r = await go(await accessToken()); if (r.status === 401) { token = null; r = await go(await accessToken()); } }
      catch (e) { if (e instanceof TypeError) throw Error('인터넷 연결을 확인해 주세요.'); throw e; }
      if (r.status === 204) return null;
      const text = await r.text(); let v = null; try { v = text ? JSON.parse(text) : null; } catch (_) {}
      if (!r.ok) { const e = Error(apiMessage(r.status, v)); e.status = r.status; throw e; }
      return v;
    }
    const calPath = () => '/calendars/' + encodeURIComponent(status.calendarId || 'primary');

    async function refreshStatus() {
      scopeCheck(); if (!ready()) { emit(); return; }
      const me = owner;
      try { const v = await server('status'); if (me !== owner) return; status = { connected: !!v.connected, calendarId: v.calendarId || 'primary', calendarName: v.calendarName || '', email: v.email || '' }; loaded = true; lastError = ''; }
      catch (e) { if (me !== owner) return; loaded = true; lastError = e.message; }
      emit();
    }
    function redirectUri() { const c = ctx.cloud.config(); return c.siteUrl || (location.origin + location.pathname); }
    async function connect() {
      if (!ready()) throw Error(session() ? '서버 설정(googleClientId)을 확인해 주세요.' : '먼저 설정 → 구글 계정으로 로그인해 주세요.');
      if (!$('#gcal-consent')?.checked) throw Error('구글 캘린더 처리 범위를 확인하고 동의해 주세요.');
      const state = 'gcal-' + Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
      await ctx.store.localSet('gcal-oauth', { state, owner, at: Date.now() });
      const q = new URLSearchParams({ client_id: ctx.cloud.config().googleClientId, redirect_uri: redirectUri(), response_type: 'code', scope: SCOPES,
        access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', login_hint: session().email || '', state });
      location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + q.toString());
    }
    /* Returning from Google's consent screen (?code=…&state=gcal-…). */
    async function finishConnect() {
      const p = new URLSearchParams(location.search), state = p.get('state') || '';
      if (!state.startsWith('gcal-')) return false;
      const code = p.get('code'), err = p.get('error');
      ['code', 'state', 'scope', 'error', 'authuser', 'prompt', 'hd', 'iss'].forEach(k => p.delete(k));
      const rest = p.toString(); history.replaceState(null, '', location.pathname + (rest ? '?' + rest : ''));
      const pending = await ctx.store.localGet('gcal-oauth'); await ctx.store.localSet('gcal-oauth', null);
      if (err) { ctx.toast(err === 'access_denied' ? '구글 캘린더 연결을 취소했어요.' : '구글 캘린더 연결 실패: ' + err); return true; }
      scopeCheck();
      if (!pending || pending.state !== state || pending.owner !== owner || Date.now() - pending.at > 15 * 60000) { ctx.toast('캘린더 연결 요청이 만료됐거나 다른 계정의 요청이에요. 다시 연결해 주세요.'); return true; }
      try {
        const v = await server('connect', { code, redirect_uri: redirectUri() });
        status = { connected: true, calendarId: v.calendarId || 'primary', calendarName: v.calendarName || '', email: v.email || '' }; loaded = true;
        if (v.access_token) token = { value: v.access_token, exp: Date.now() + (Number(v.expires_in) || 3600) * 1000, owner };
        ctx.toast('구글 캘린더(' + (v.email || '구글 계정') + ')를 연결했어요. 일정을 맞추는 중이에요.');
        schedule(500);
      } catch (e) { lastError = e.message; ctx.toast('구글 캘린더 연결 실패: ' + e.message); }
      emit(); return true;
    }

    async function sync(manual) {
      scopeCheck();
      if (busy || !ready()) return;
      if (!loaded) await refreshStatus();
      if (!status.connected) { if (manual) throw Error('먼저 구글 캘린더를 연결해 주세요.'); return; }
      if (ctx.isEditing()) { schedule(5000); return; }
      busy = true; lastError = ''; emit();
      const me = owner, cal = status.calendarId || 'primary', results = [];
      try {
        try { await ctx.cloud.sync(); } catch (_) { /* 계정 동기화 실패는 캘린더 동기화를 막지 않음 */ }
        if (me !== owner) return;
        const today = C.localDate(), w = G.window(today), items = [];
        let pageToken = '', pages = 0;
        do {
          const v = await api(calPath() + '/events', { query: { singleEvents: 'true', showDeleted: 'true', maxResults: '250',
            timeMin: new Date(w.from + 'T00:00:00').toISOString(), timeMax: new Date(w.to + 'T23:59:59').toISOString(), ...(pageToken ? { pageToken } : {}) } });
          items.push(...(v?.items || [])); pageToken = v?.nextPageToken || '';
        } while (pageToken && ++pages < 20);
        if (me !== owner) return;
        let pulled = { created: 0, updated: 0, trashed: 0 };
        await ctx.commit(next => { pulled = G.applyPull(next, items, cal, C.entry, new Date().toISOString()); });
        const ops = G.planPush(ctx.getData().entries, cal, today, tz).slice(0, 150);
        try {
          for (const op of ops) {
            if (me !== owner) break;
            try {
              if (op.kind === 'insert') results.push({ op, event: await api(calPath() + '/events', { method: 'POST', body: op.body }) });
              else if (op.kind === 'patch') results.push({ op, event: await api(calPath() + '/events/' + encodeURIComponent(op.eventId), { method: 'PATCH', body: op.body }) });
              else { await api(calPath() + '/events/' + encodeURIComponent(op.eventId), { method: 'DELETE' }); results.push({ op }); }
            } catch (e) { if (e.status === 404 || e.status === 410) results.push(op.kind === 'delete' ? { op } : { op, gone: true }); else throw e; }
          }
        } finally {
          // 이미 구글에 반영된 결과는 오류가 나도 반드시 기록해 중복 생성을 막습니다.
          if (results.length && me === owner) await ctx.commit(next => G.applyPush(next, results, cal));
        }
        const sent = results.length;
        summary = `가져옴 ${pulled.created}건 · 갱신 ${pulled.updated}건 · 구글로 보냄 ${sent}건` + (pulled.trashed ? ` · 구글에서 삭제되어 휴지통 ${pulled.trashed}건` : '') + (ops.length >= 150 ? ' · 남은 일정은 다음 회차에 보냄' : '');
        lastSync = new Date().toISOString();
        if (pulled.created || pulled.updated || pulled.trashed || sent) ctx.redraw();
        if (ops.length >= 150) schedule(2000);
      } catch (e) {
        lastError = e.message || '동기화 실패';
        if (e.reconnect) { status.connected = false; token = null; }
        if (manual) throw e;
      } finally { busy = false; emit(); ctx.cloud.schedule(300); }
    }
    function schedule(delay) { clearTimeout(timer); timer = setTimeout(() => { if (document.visibilityState !== 'hidden') sync(false).catch(() => {}); }, delay ?? 1000); }
    /* Called after every local change: sync soon only if an event actually needs uploading. */
    function changed() {
      if (!ready() || !status.connected || busy) return;
      try { if (G.planPush(ctx.getData().entries, status.calendarId || 'primary', C.localDate(), tz).length) schedule(3000); } catch (_) {}
    }
    async function chooseCalendar() {
      const v = await api('/users/me/calendarList', { query: { minAccessRole: 'writer', maxResults: '100' } });
      const list = (v?.items || []).filter(c => typeof c.id === 'string');
      ctx.modal('동기화할 구글 캘린더', `<p class="small muted">하루담 일정을 주고받을 캘린더 하나를 고르세요. 바꾸면 이후 새 일정은 새 캘린더와 맞춰지고, 이미 다른 캘린더와 연결된 일정은 그대로 둡니다.</p><div class="form-group" style="margin-top:14px"><label for="gcal-calendar">캘린더</label><select id="gcal-calendar">${list.map(c => `<option value="${esc(c.id)}" data-name="${esc(c.summaryOverride || c.summary || c.id)}" ${c.id === status.calendarId || (status.calendarId === 'primary' && c.primary) ? 'selected' : ''}>${esc(c.summaryOverride || c.summary || c.id)}${c.primary ? ' (기본)' : ''}</option>`).join('')}</select></div>`,
        `<button class="btn outline" data-action="close-modal">취소</button><button class="btn" data-action="gcal-calendar-save">이 캘린더 사용</button>`, true, 'gcal');
    }
    function launchHTML() {
      scopeCheck();
      const canConnect = ready(), connected = status.connected;
      return `<section class="card settings-card account-card"><div class="eyebrow">GOOGLE CALENDAR</div><h2>📅 구글 캘린더 연동</h2><p class="small muted">하루담 일정과 구글 캘린더를 양방향으로 맞춥니다. 휴대폰 기본 캘린더(구글 캘린더)에도 그대로 보여요.</p><div class="account-state" data-gcal-status>${esc(statusText())}</div><p class="small muted" data-gcal-detail>${esc(summary)}</p>${connected ? `<p class="small">연결 계정 <strong>${esc(status.email || '-')}</strong> · 캘린더 <strong>${esc(status.calendarName || (status.calendarId === 'primary' ? '기본 캘린더' : status.calendarId))}</strong></p><div class="stack" style="margin-top:12px"><button class="btn wide" data-action="gcal-sync">지금 동기화</button><button class="btn outline wide" data-action="gcal-calendar">캘린더 선택</button><button class="text-btn danger-text" data-action="gcal-disconnect-ask">연동 해제</button></div>` : canConnect ? `<label class="toggle-row" style="margin:14px 0"><input id="gcal-consent" type="checkbox">구글 캘린더 일정 읽기·추가·수정·삭제 권한을 하루담에 허용합니다. 갱신 토큰은 내 Supabase 서버에만 보관됩니다.</label><button class="btn wide" data-action="gcal-connect">구글 캘린더 연결</button>` : `<p class="field-hint">${session() ? '서버 설정을 확인해 주세요.' : '먼저 위의 ‘구글 계정으로 로그인’을 완료하세요.'}</p>`}<p class="field-hint">대상: 오늘 기준 과거 ${G.PAST_DAYS}일 ~ 미래 ${G.FUTURE_DAYS}일의 일정 · 남은 시간(카운트다운)·알바 기록은 보내지 않아요. 앱이 열려 있을 때 5분마다 자동 동기화됩니다.</p></section>`;
    }
    async function dispatch(action) {
      switch (action) {
        case 'gcal-connect': await connect(); break;
        case 'gcal-sync': await sync(true); ctx.toast(summary || '동기화했어요.'); break;
        case 'gcal-calendar': await chooseCalendar(); break;
        case 'gcal-calendar-save': {
          const sel = $('#gcal-calendar'); if (!sel?.value) throw Error('캘린더를 선택해 주세요.');
          const name = sel.selectedOptions[0]?.dataset.name || '';
          await server('set-calendar', { calendarId: sel.value, calendarName: name });
          status.calendarId = sel.value; status.calendarName = name; await ctx.close(); ctx.redraw(); schedule(300); break;
        }
        case 'gcal-disconnect-ask': ctx.modal('구글 캘린더 연동을 해제할까요?', '<p>서버에 보관한 구글 갱신 토큰을 지우고 구글 권한 철회를 요청합니다. 하루담 일정과 구글 캘린더 일정은 둘 다 그대로 남아요.</p>', '<button class="btn outline" data-action="close-modal">취소</button><button class="btn danger" data-action="gcal-disconnect">연동 해제</button>', true, 'gcal'); break;
        case 'gcal-disconnect': await server('disconnect'); status.connected = false; token = null; lastSync = ''; summary = ''; await ctx.close(); ctx.redraw(); ctx.toast('구글 캘린더 연동을 해제했어요.'); break;
      }
    }
    async function init() {
      if (await finishConnect().catch(e => { ctx.toast(e.message); return true; })) { /* handled */ }
      await refreshStatus();
      if (status.connected) schedule(1500);
      if (!started) {
        started = true;
        setInterval(() => { if (document.visibilityState === 'visible') sync(false).catch(() => {}); }, 5 * 60000);
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') schedule(1500); });
        root.addEventListener('online', () => schedule(1500));
      }
    }
    return { init, sync, schedule, changed, launchHTML, dispatch, refreshStatus, statusText, emit, isConnected: () => status.connected };
  } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
