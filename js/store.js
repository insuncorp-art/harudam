/* 하루담 기기 저장소 — IndexedDB. 게스트(로그인 전)와 계정별 공간을 분리해 보관합니다.
 * 다른 탭에서 먼저 저장했다면 덮어쓰지 않고 오류를 알립니다(리비전 비교). */
(function (root) {
  'use strict';
  const DB_NAME = 'harudam', STORE = 'kv', VERSION = 1;
  function fail(m) { throw Error(m); }
  function openDB() {
    return new Promise((resolve, reject) => {
      if (!root.indexedDB) return reject(Error('이 브라우저는 기기 저장소(IndexedDB)를 지원하지 않아요. 최신 Chrome·Edge에서 열어 주세요.'));
      const req = indexedDB.open(DB_NAME, VERSION);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(Error('기기 저장소를 열지 못했어요. 시크릿 창이 아닌 일반 창에서 열어 주세요.'));
      req.onblocked = () => reject(Error('다른 하루담 창이 저장소를 사용 중이에요. 다른 창을 닫고 다시 열어 주세요.'));
    });
  }
  function tx(db, mode, fn) {
    return new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode), s = t.objectStore(STORE); let out;
      Promise.resolve(fn(s, v => { out = v; })).catch(reject);
      t.oncomplete = () => resolve(out);
      t.onerror = () => reject(t.error?.name === 'QuotaExceededError' ? Error('기기 저장 공간이 부족해요. 사진을 정리하거나 백업 후 정리해 주세요.') : Error('기기 저장에 실패했어요.'));
      t.onabort = () => reject(t.error || Error('기기 저장이 취소됐어요.'));
    });
  }
  const get = (db, key) => tx(db, 'readonly', (s, set) => { const r = s.get(key); r.onsuccess = () => set(r.result === undefined ? null : r.result); });
  const put = (db, key, value) => tx(db, 'readwrite', s => { s.put(JSON.parse(JSON.stringify(value)), key); });
  const del = (db, key) => tx(db, 'readwrite', s => { s.delete(key); });

  root.HaruWorkspace = {
    create() {
      let db = null, scope = 'guest', revision = 0;
      const key = () => scope === 'guest' ? 'state' : 'account:' + scope;
      const need = () => { if (!db) fail('저장소를 먼저 열어 주세요.'); };
      const ownerOK = id => root.HaruSync && root.HaruSync.ownerOK(id);
      function unpack(raw) {
        if (!raw) { revision = 0; return null; }
        if (raw.format === 'harudam-workspace-v1') { revision = raw.revision; return raw.state; }
        revision = 0; return raw;
      }
      async function open() { if (!db) db = await openDB(); try { await navigator.storage?.persist?.(); } catch (_) {} }
      async function load() { need(); return unpack(await get(db, key())); }
      async function save(value) {
        need();
        // 읽기-비교-쓰기를 한 트랜잭션에서 처리해 탭 간 경합을 막습니다.
        const k = key(), expected = revision;
        await tx(db, 'readwrite', s => new Promise((res, rej) => {
          const r = s.get(k);
          r.onsuccess = () => {
            const cur = r.result, old = cur && cur.format === 'harudam-workspace-v1' ? cur.revision : 0;
            if (old !== expected) { rej(Error('다른 창에서 기록이 바뀌었어요. 작성 내용을 복사한 뒤 화면을 새로고침해 주세요.')); return; }
            s.put({ format: 'harudam-workspace-v1', revision: expected + 1, state: JSON.parse(JSON.stringify(value)) }, k); res();
          };
          r.onerror = () => rej(Error('기기 저장에 실패했어요.'));
        }));
        revision = expected + 1;
      }
      async function selectScope(id) { need(); if (id !== 'guest' && !ownerOK(id)) fail('계정 ID가 올바르지 않아요.'); scope = id; revision = 0; return load(); }
      async function readGuest() { need(); const raw = await get(db, 'state'); return raw && raw.format === 'harudam-workspace-v1' ? raw.state : raw; }
      async function sessionLoad() { need(); return get(db, 'cloud-session-v1'); }
      async function sessionSave(v) { need(); if (v == null) await del(db, 'cloud-session-v1'); else await put(db, 'cloud-session-v1', v); }
      async function removeAccount(id) { need(); if (!ownerOK(id)) fail('계정 ID가 올바르지 않아요.'); await del(db, 'account:' + id);  }
      // 기기별 구글 캘린더 동기화 정보(선택한 캘린더 등). 계정 서버로는 보내지 않습니다.
      async function localGet(name) { need(); return get(db, 'local:' + name); }
      async function localSet(name, v) { need(); if (v == null) await del(db, 'local:' + name); else await put(db, 'local:' + name, v); }
      return { open, load, save, selectScope, readGuest, sessionLoad, sessionSave, removeAccount, localGet, localSet, getScope: () => scope };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
