/* 하루담 ↔ Google Calendar 양방향 동기화 규칙 (네트워크 없음, 테스트 가능).
 * - 하루담 일정(type:'event', 카운트다운 제외)만 대상입니다.
 * - 하루담에서 만든 일정은 extendedProperties.private.harudamId 로 표시해
 *   여러 기기가 동시에 동기화해도 같은 기록으로 묶이게 합니다.
 * - 구글에서 만든 일정은 캘린더ID+이벤트ID로 만든 고정 ID를 써서 기기마다 같은 기록이 됩니다.
 * - 양쪽이 모두 바뀐 경우 더 늦게 수정된 쪽을 따릅니다.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.HaruGcalCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const PAST_DAYS = 120, FUTURE_DAYS = 400;
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  function addDays(date, n) { const [y, m, d] = date.split('-').map(Number); return ymd(new Date(y, m - 1, d + n, 12)); }
  function dateOK(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && s >= '1900-01-01' && s <= '2100-12-31'; }
  function window_(today) { return { from: addDays(today, -PAST_DAYS), to: addDays(today, FUTURE_DAYS) }; }

  function hash(str) { // two FNV-1a 32-bit hashes → stable, short id
    let a = 0x811c9dc5, b = 0x01000193 ^ 0x5bd1e995;
    for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ c, 0x5bd1e995) >>> 0; b ^= b >>> 13; }
    return a.toString(36) + b.toString(36);
  }
  function googleEntryId(calendarId, eventId) { return 'g-' + hash(calendarId + '\n' + eventId); }
  const syncable = e => e && e.type === 'event' && !e.countdown;
  const later = (a, b) => Date.parse(a || 0) > Date.parse(b || 0);

  /* Google event → Harudam event fields (device local time). null = cannot represent. */
  function fromGoogle(g) {
    if (!g || !g.start) return null;
    const title = String(g.summary || '(제목 없음)').trim().slice(0, 160) || '(제목 없음)';
    const body = String(g.description || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').slice(0, 30000);
    if (g.start.date) {
      const date = g.start.date, endEx = g.end?.date || addDays(date, 1);
      if (!dateOK(date) || !dateOK(endEx)) return null;
      if (endEx <= addDays(date, 1)) return { title, body, date, time: '', endTime: '', endDate: date, allDay: true };
      // 여러 날 종일 일정: 00:00 ~ (마지막 다음 날) 00:00 으로 표현 → 달력에 매일 표시됨
      return { title, body, date, time: '00:00', endTime: '00:00', endDate: endEx, allDay: true };
    }
    if (!g.start.dateTime) return null;
    const s = new Date(g.start.dateTime), e = new Date(g.end?.dateTime || g.start.dateTime);
    if (!Number.isFinite(+s) || !Number.isFinite(+e)) return null;
    const date = ymd(s); if (!dateOK(date)) return null;
    if (+e <= +s) return { title, body, date, time: hm(s), endTime: '', endDate: date, allDay: false };
    if (+e - +s > 366 * 86400000) return null;
    return { title, body, date, time: hm(s), endTime: hm(e), endDate: ymd(e), allDay: false };
  }

  /* Harudam event → Google event resource. */
  function toGoogle(e, timeZone) {
    const out = { summary: e.title, description: e.body || '', extendedProperties: { private: { harudamId: e.id } } };
    if (!e.time) { out.start = { date: e.date }; out.end = { date: addDays(e.date, 1) }; }
    else if (e.gcal?.allDay && e.time === '00:00' && e.endTime === '00:00' && e.endDate > e.date) { out.start = { date: e.date }; out.end = { date: e.endDate }; }
    else {
      out.start = { dateTime: `${e.date}T${e.time}:00`, timeZone };
      out.end = e.endTime ? { dateTime: `${e.endDate || e.date}T${e.endTime}:00`, timeZone } : { dateTime: `${e.date}T${e.time}:00`, timeZone };
    }
    return out;
  }
  const sameFields = (e, f) => e.title === f.title && (e.body || '') === f.body && e.date === f.date && (e.time || '') === f.time && (e.endTime || '') === f.endTime && (e.endDate || e.date) === f.endDate;

  /* Apply Google's current events to state.entries. Mutates state; returns counts.
   * makeEntry: normalizer (HaruCore.entry). */
  function applyPull(state, items, calendarId, makeEntry, nowIso) {
    const out = { created: 0, updated: 0, trashed: 0, skipped: 0 };
    const byLink = new Map(), byId = new Map();
    for (const e of state.entries) { byId.set(e.id, e); if (e.gcal && e.gcal.calendarId === calendarId) byLink.set(e.gcal.eventId, e); }
    for (const g of items) {
      if (!g || typeof g.id !== 'string') continue;
      const hid = g.extendedProperties?.private?.harudamId;
      let local = byLink.get(g.id) || (typeof hid === 'string' ? byId.get(hid) : null) || byId.get(googleEntryId(calendarId, g.id));
      if (local && !syncable(local)) { out.skipped++; continue; }
      const link = { calendarId, eventId: g.id, etag: String(g.etag || '').slice(0, 200), gUpdated: String(g.updated || '').slice(0, 40) };
      if (g.status === 'cancelled') {
        if (local && local.gcal && local.gcal.eventId === g.id && !local.gcal.deleted) {
          if (!local.deletedAt) { local.deletedAt = nowIso; local.updatedAt = nowIso; out.trashed++; }
          local.gcal = { ...local.gcal, ...link, deleted: true, syncedAt: local.updatedAt };
        }
        continue;
      }
      const f = fromGoogle(g); if (!f) { out.skipped++; continue; }
      if (!local) {
        const id = typeof hid === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(hid) ? hid : googleEntryId(calendarId, g.id);
        const stamp = g.updated || nowIso;
        const e = makeEntry({ id, type: 'event', title: f.title, body: f.body, date: f.date, time: f.time, endTime: f.endTime, endDate: f.endDate, done: false,
          createdAt: g.created || stamp, updatedAt: stamp, gcal: { ...link, allDay: f.allDay, syncedAt: stamp } });
        state.entries.push(e); byId.set(id, e); byLink.set(g.id, e); out.created++; continue;
      }
      if (local.deletedAt) continue; // 하루담에서 삭제한 일정은 다음 업로드 때 구글에서도 지웁니다.
      const linked = local.gcal && local.gcal.calendarId === calendarId && local.gcal.eventId === g.id && !local.gcal.deleted;
      const localChanged = !linked || later(local.updatedAt, local.gcal.syncedAt);
      const remoteChanged = !linked || link.gUpdated !== local.gcal.gUpdated;
      if (!remoteChanged) continue;
      if (sameFields(local, f)) { local.gcal = { ...(local.gcal || {}), ...link, allDay: f.allDay, deleted: false, syncedAt: localChanged && linked ? local.gcal.syncedAt : local.updatedAt }; continue; }
      if (localChanged && linked && !later(g.updated, local.updatedAt)) continue; // 하루담 쪽이 더 최근 → 업로드 단계에서 반영
      const stamp = later(g.updated, local.updatedAt) ? g.updated : nowIso;
      Object.assign(local, { title: f.title, body: f.body, date: f.date, time: f.time, endTime: f.endTime, endDate: f.endDate, updatedAt: stamp });
      local.gcal = { ...link, allDay: f.allDay, deleted: false, syncedAt: stamp };
      out.updated++;
    }
    return out;
  }

  /* Decide what to send to Google. */
  function planPush(entries, calendarId, today, timeZone) {
    const w = window_(today), ops = [];
    for (const e of entries) {
      if (!syncable(e)) continue;
      const g = e.gcal && e.gcal.calendarId === calendarId ? e.gcal : null;
      if (e.gcal && !g) continue; // 다른 캘린더에 연결된 기록은 건드리지 않음
      if (e.deletedAt) { if (g && !g.deleted) ops.push({ kind: 'delete', id: e.id, eventId: g.eventId, expected: e.updatedAt }); continue; }
      const inWindow = e.date >= w.from && e.date <= w.to;
      if (!g || g.deleted) { if (inWindow) ops.push({ kind: 'insert', id: e.id, body: toGoogle(e, timeZone), expected: e.updatedAt }); continue; }
      if (later(e.updatedAt, g.syncedAt)) ops.push({ kind: 'patch', id: e.id, eventId: g.eventId, body: toGoogle(e, timeZone), expected: e.updatedAt });
    }
    return ops;
  }

  /* Record Google's answers. The link is ALWAYS kept (otherwise the next round would insert a
   * duplicate); syncedAt = the version that was sent, so a record edited meanwhile is re-sent as a patch. */
  function applyPush(state, results, calendarId) {
    for (const r of results) {
      const e = state.entries.find(x => x.id === r.op.id);
      if (!e) continue;
      if (r.op.kind === 'delete') { e.gcal = { ...e.gcal, deleted: true, syncedAt: r.op.expected }; continue; }
      if (r.gone) { delete e.gcal; continue; } // 구글에서 이미 지워짐 → 다음 회차에 새로 추가
      const g = r.event; if (!g || typeof g.id !== 'string') continue;
      e.gcal = { calendarId, eventId: g.id, etag: String(g.etag || ''), gUpdated: String(g.updated || ''), syncedAt: r.op.expected,
        allDay: !!(g.start && g.start.date), deleted: false };
    }
  }
  return { PAST_DAYS, FUTURE_DAYS, window: window_, addDays, googleEntryId, fromGoogle, toGoogle, applyPull, planPush, applyPush, syncable };
});
