/* Harudam 1.2: pure record-level sync rules. No credentials in record snapshots. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./core.js'));else root.HaruSync=factory(root.HaruCore);})(typeof globalThis!=='undefined'?globalThis:this,function(C){
  'use strict';
  const clone=x=>JSON.parse(JSON.stringify(x)), same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const ownerOK=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
  function mutationId(){if(globalThis.crypto?.randomUUID)return crypto.randomUUID();if(!globalThis.crypto?.getRandomValues)throw Error('보안 연결에서 앱을 열어 주세요.');const b=crypto.getRandomValues(new Uint8Array(16));b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;const h=Array.from(b,v=>v.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);}
  const versionOK=n=>Number.isInteger(n)&&n>=0&&n<2147483647;
  function recordOK(id){return typeof id==='string'&&((id.startsWith('e:')&&id.length>2&&id.length<=102)||(/^b:\d{4}-\d{2}$/.test(id)&&C.monthValid(id.slice(2))));}
  function init(state,owner){if(!ownerOK(owner))throw Error('계정 식별정보가 올바르지 않아요.');state._sync={owner,revisions:{},dirty:{},conflicts:{},lastSyncedAt:''};return state;}
  function row(raw,owner){
    if(!raw||raw.user_id!==owner||!recordOK(raw.record_id)||!versionOK(raw.version)||raw.version<1||typeof raw.purged!=='boolean')throw Error('서버 기록 형식 또는 소유자가 올바르지 않아요.');
    const r={user_id:owner,record_id:raw.record_id,version:raw.version,purged:raw.purged,last_mutation_id:String(raw.last_mutation_id||''),updated_at:String(raw.updated_at||''),payload:null};
    if(!r.purged){
      if(r.record_id.startsWith('e:')){r.payload=C.entry(raw.payload);if(r.payload.id!==r.record_id.slice(2))throw Error('서버 기록 ID가 다릅니다.');}
      else {const n=raw.payload?.amount;if(!Number.isSafeInteger(n)||n<0||n>999999999999)throw Error('서버 예산이 올바르지 않아요.');r.payload={amount:n};}
    }
    return r;
  }
  function restore(raw){
    const st=C.validate(raw);if(!raw._sync)return st;
    const m=raw._sync;if(!ownerOK(m.owner))throw Error('저장된 계정 동기화 정보가 손상됐어요.');init(st,m.owner);
    for(const key of ['revisions','dirty','conflicts'])if(!m[key]||typeof m[key]!=='object'||Array.isArray(m[key])||Object.keys(m[key]).length>200000)throw Error('저장된 동기화 대기열이 올바르지 않아요.');
    for(const [id,v] of Object.entries(m.revisions)){if(!recordOK(id)||!versionOK(v))throw Error('기록 버전이 올바르지 않아요.');st._sync.revisions[id]=v;}
    for(const [id,d] of Object.entries(m.dirty)){if(!recordOK(id)||!d||!versionOK(d.base)||!ownerOK(d.token))throw Error('동기화 대기 항목이 올바르지 않아요.');st._sync.dirty[id]={base:d.base,token:d.token};}
    for(const [id,c] of Object.entries(m.conflicts)){if(!recordOK(id)||!st._sync.dirty[id])throw Error('충돌 보관함이 올바르지 않아요.');st._sync.conflicts[id]={remote:c.remote?row(c.remote,m.owner):null};}
    st._sync.lastSyncedAt=typeof m.lastSyncedAt==='string'?m.lastSyncedAt.slice(0,50):'';return st;
  }
  function records(state){const out=new Map(state.entries.map(e=>['e:'+e.id,e]));for(const [m,n] of Object.entries(state.settings.budgets))out.set('b:'+m,{amount:n});return out;}
  function prepare(before,next){
    if(!before._sync)return next;
    if(!next._sync||before._sync.owner!==next._sync.owner)throw Error('계정 공간을 바꾸는 도중에는 수정할 수 없어요.');
    const a=records(before),b=records(next),meta=next._sync;
    for(const id of new Set([...a.keys(),...b.keys()]))if(!same(a.get(id),b.get(id)))meta.dirty[id]={base:meta.dirty[id]?.base??meta.revisions[id]??0,token:mutationId()};
    return next;
  }
  function operation(state,id){const d=state._sync?.dirty[id];if(!d||state._sync.conflicts[id])return null;const payload=records(state).get(id);return {id,base:d.base,token:d.token,purged:payload===undefined,payload:payload===undefined?null:clone(payload)};}
  function setRecord(state,r){
    const id=r.record_id;
    if(id.startsWith('e:')){const key=id.slice(2),i=state.entries.findIndex(e=>e.id===key);if(r.purged){if(i>=0)state.entries.splice(i,1);for(const k of Object.keys(state.drafts))if(state.drafts[k]?.raw?.id===key)delete state.drafts[k];}else if(i<0)state.entries.push(clone(r.payload));else state.entries[i]=clone(r.payload);}
    else {const m=id.slice(2);if(r.purged||r.payload.amount===0)delete state.settings.budgets[m];else state.settings.budgets[m]=r.payload.amount;}
  }
  function ack(state,op,response){
    const m=state._sync;if(!m)throw Error('로그인 상태를 확인해 주세요.');
    const r=response.record?row(response.record,m.owner):null;
    if(r&&r.record_id!==op.id)throw Error('서버 응답의 기록 ID가 다릅니다.');
    if(response.ok){
      if(!r||r.last_mutation_id!==op.token)throw Error('서버의 저장 확인 정보가 다릅니다.');
      m.revisions[op.id]=r.version;
      const dirty=m.dirty[op.id];
      if(dirty?.token===op.token){delete m.dirty[op.id];delete m.conflicts[op.id];setRecord(state,r);}
      else if(dirty){dirty.base=r.version;} // a newer local edit must not be erased by an old response
      return;
    }
    if(m.dirty[op.id]){if(sameContent(state,op.id,r)){adoptRemote(state,r);return;}m.conflicts[op.id]={remote:r};}
  }
  // Two devices can independently produce the identical record (e.g. both import the same
  // Google Calendar event). Identical content is not a real conflict: adopt the server copy.
  function sameContent(state,id,r){if(!r)return false;const local=records(state).get(id);if(r.purged)return local===undefined;return local!==undefined&&same(local,r.payload);}
  function adoptRemote(state,r){const m=state._sync;m.revisions[r.record_id]=r.version;delete m.dirty[r.record_id];delete m.conflicts[r.record_id];setRecord(state,r);}
  function pull(state,raw){
    const m=state._sync,r=row(raw,m.owner),id=r.record_id,d=m.dirty[id];
    if(r.version<=(m.revisions[id]||0))return false;
    if(d){if(r.last_mutation_id===d.token){ack(state,{id,token:d.token},{ok:true,record:r});return true;}
      if(r.version!==d.base){if(sameContent(state,id,r)){adoptRemote(state,r);return true;}m.conflicts[id]={remote:r};}return false;}
    setRecord(state,r);m.revisions[id]=r.version;return true;
  }
  function resolve(state,id,choice){
    const m=state._sync,c=m?.conflicts[id];if(!c)throw Error('확인할 충돌이 없어요.');
    const r=c.remote,version=r?.version||0;
    if(choice==='remote'){if(r)setRecord(state,r);else setRecord(state,{record_id:id,purged:true});delete m.dirty[id];}
    else if(choice==='local'){m.dirty[id]={base:version,token:mutationId()};}
    else throw Error('충돌 해결 방법을 선택해 주세요.');
    m.revisions[id]=version;delete m.conflicts[id];
  }
  function move(state,id,date,stamp){if(!C.dateValid(date))throw Error('1900~2100년 범위의 날짜를 선택해 주세요.');const e=state.entries.find(e=>e.id===id&&!e.deletedAt);if(!e)throw Error('이동할 기록이 없거나 삭제됐어요.');if(e.date===date)return null;const before=clone(e),L=typeof module==='object'&&module.exports?require('./life-core.js'):globalThis.HaruLife;Object.assign(e,L.moved(e,date));e.updatedAt=stamp||new Date().toISOString();return {id,from:before.date,to:date,expected:clone(e)};}
  function undoMove(state,move){const e=state.entries.find(e=>e.id===move?.id&&!e.deletedAt);if(!e||!same(e,move.expected))throw Error('이후 수정된 기록은 실행 취소할 수 없어요.');return moduleMove(state,e.id,move.from);}
  function moduleMove(state,id,date){return move(state,id,date);}
  return {init,restore,records,prepare,operation,ack,pull,resolve,row,recordOK,ownerOK,move,undoMove,same};
});
