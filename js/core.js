/* 하루담 domain model — framework-free, shared by the app and automated tests. */
(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./life-core.js') : root.HaruLife, typeof module === 'object' && module.exports ? require('./countdown-core.js') : root.HaruCountdown);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HaruCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (L, T) {
  'use strict';
  const SCHEMA = 1;
  const MOODS = [
    {id:'great', emoji:'😄', label:'아주 좋아요'}, {id:'good', emoji:'🙂', label:'좋아요'},
    {id:'okay', emoji:'😐', label:'보통이에요'}, {id:'tired', emoji:'😔', label:'지쳤어요'},
    {id:'bad', emoji:'😣', label:'힘들어요'}
  ];
  const CATEGORIES = {
    expense:['식비','카페·간식','장보기','교통','쇼핑','주거·통신','건강','문화·여가','여행','교육','업무','경조사','기타 지출'],
    income:['급여','사업·부수입','용돈','환급','기타 수입']
  };
  const PAYMENTS = ['카드','현금','계좌이체','기타'];
  const DEFAULTS = {theme:'system', fontSize:'normal', weekStart:0, budgets:{}};
  function fresh() { return {app:'harudam',schemaVersion:SCHEMA,entries:[],settings:JSON.parse(JSON.stringify(DEFAULTS)),drafts:{}}; }
  function localDate(d) { d = d || new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
  function dateValid(s) {
    if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const [y,m,d] = s.split('-').map(Number);
    if (y<1900 || y>2100 || m<1 || m>12 || d<1) return false;
    return d <= new Date(y,m,0).getDate();
  }
  function monthValid(s) { return typeof s==='string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(s) && Number(s.slice(0,4))>=1900 && Number(s.slice(0,4))<=2100; }
  function shiftMonth(s, n) { const [y,m] = s.split('-').map(Number); return localDate(new Date(y,m-1+n,1)).slice(0,7); }
  function days(s, weekStart) {
    if (!monthValid(s)) throw Error('올바른 월을 선택해 주세요.');
    const [y,m] = s.split('-').map(Number), start = new Date(y,m-1,1);
    const offset = (start.getDay() - (weekStart || 0) + 7)%7;
    return Array.from({length:Math.ceil((offset+new Date(y,m,0).getDate())/7)*7}, (_,i)=>localDate(new Date(y,m-1,1-offset+i)));
  }
  function uid() { return globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : 'h'+Date.now().toString(36)+Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2); }
  function text(x,max) { return typeof x==='string' ? x.slice(0,max) : ''; }
  function money(x,allowZero) { return Number.isSafeInteger(x) && x >= (allowZero?0:1) && x<=999999999999; }
  function amountInput(raw, allowZero) {
    let s = String(raw).trim();
    if (!/^\d+$/.test(s) && !/^\d{1,3}(,\d{3})+$/.test(s)) throw Error('금액은 1원 단위의 양의 정수로 입력해 주세요.');
    const n=Number(s.replace(/,/g,''));
    if(!money(n,allowZero)) throw Error(allowZero?'0원부터 999,999,999,999원까지 입력해 주세요.':'1원부터 999,999,999,999원까지 입력해 주세요.');
    return n;
  }
  function tags(raw) { return [...new Set(String(raw || '').split(/[,#\n]+/).map(s=>s.trim()).filter(Boolean))].slice(0,15).map(s=>s.slice(0,30)); }
  function entry(raw) {
    if(!raw || typeof raw!=='object' || !['diary','income','expense','event','note','work','payweek'].includes(raw.type)) throw Error('기록 형식이 올바르지 않습니다.');
    if(!dateValid(raw.date)) throw Error('날짜는 1900~2100년 범위에서 선택해 주세요.');
    const now = new Date().toISOString();
    const e = {id:text(raw.id,100)||uid(),type:raw.type,date:raw.date,title:text(raw.title,160).trim(),body:text(raw.body,30000),
      createdAt:validStamp(raw.createdAt)?raw.createdAt:now,updatedAt:validStamp(raw.updatedAt)?raw.updatedAt:now,
      deletedAt:raw.deletedAt&&validStamp(raw.deletedAt)?raw.deletedAt:null};
    if(e.type==='diary') {
      e.mood=MOODS.some(m=>m.id===raw.mood)?raw.mood:'good';
      e.tags=Array.isArray(raw.tags)?[...new Set(raw.tags.filter(s=>typeof s==='string').map(s=>s.trim().slice(0,30)).filter(Boolean))].slice(0,15):[];
      e.favorite=raw.favorite===true;
      e.photos=Array.isArray(raw.photos)?raw.photos.slice(0,3).filter(s=>typeof s==='string'&&s.length<=2500000&&/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(s)):[];
      if(!e.title && !e.body.trim() && !e.photos.length) throw Error('제목, 내용 또는 사진을 하나 이상 남겨 주세요.');
      if(!e.title) e.title=e.body.trim().split('\n')[0].slice(0,50)||'사진으로 남긴 하루';
    } else if(e.type==='income'||e.type==='expense') {
      if(!money(raw.amount,false)) throw Error('유효한 금액이 아닙니다.');
      e.amount=raw.amount; e.category=text(raw.category,40).trim()||CATEGORIES[e.type][0];
      e.payment=PAYMENTS.includes(raw.payment)?raw.payment:'카드';
      if(raw.cardSource && typeof raw.cardSource==='object') {
        const x=raw.cardSource;
        if(/^[a-zA-Z0-9_-]{1,80}$/.test(x.notificationId||'') && Number.isSafeInteger(x.postedAt) && x.postedAt>0 && x.postedAt<=4133980800000)
          e.cardSource={notificationId:text(x.notificationId,80),packageName:text(x.packageName,200),label:text(x.label,100),postedAt:x.postedAt,parserVersion:Number.isSafeInteger(x.parserVersion)?x.parserVersion:1};
      }
      if(!e.title) e.title=e.category;
    } else if(e.type==='note') {
      e.tags=Array.isArray(raw.tags)?raw.tags.filter(x=>typeof x==='string').slice(0,15).map(x=>x.slice(0,30)):[];
      e.audio=L.audio(raw.audio);e.pinned=raw.pinned===true;
      if(!e.title&&!e.body.trim()&&!e.audio)throw Error('메모 내용 또는 녹음을 추가해 주세요.');
      if(!e.title)e.title=e.body.trim().slice(0,50)||'음성 메모';
    } else if(e.type==='work') {
      Object.assign(e,L.workFields(raw));if(!e.title)e.title=e.workplace+' 근무';
    } else if(e.type==='payweek') {
      Object.assign(e,L.payweekFields(raw));e.title=e.workplace+' 주휴수당';
    } else {
      if(!e.title) throw Error('일정 제목을 입력해 주세요.');
      Object.assign(e,L.eventFields(raw));
      e.done=raw.done===true;
      if(raw.countdown!=null)e.countdown=T.fields(raw);
      if(raw.gcal&&typeof raw.gcal==='object'&&!e.countdown){const g=raw.gcal;
        if(typeof g.eventId==='string'&&g.eventId.length>0&&g.eventId.length<=1024&&typeof g.calendarId==='string'&&g.calendarId.length>0&&g.calendarId.length<=300)
          e.gcal={calendarId:g.calendarId,eventId:g.eventId,etag:text(g.etag,200),gUpdated:text(g.gUpdated,40),syncedAt:text(g.syncedAt,40),allDay:g.allDay===true,deleted:g.deleted===true};}
    }
    if(Array.isArray(raw.externalRefs)) {
      const seen=new Set();e.externalRefs=raw.externalRefs.slice(0,30).filter(x=>x&&['gmail','calendar','photos'].includes(x.provider)&&typeof x.key==='string'&&x.key.length>0&&x.key.length<=600).map(x=>({provider:x.provider,key:x.key,version:text(x.version,80),linkedAt:text(x.linkedAt,40)})).filter(x=>{const k=x.provider+':'+x.key;if(seen.has(k))return false;seen.add(k);return true;});
    }
    return e;
  }
  function validStamp(s) { return typeof s==='string' && /^\d{4}-\d{2}-\d{2}T/.test(s) && Number.isFinite(Date.parse(s)); }
  function validate(raw) {
    if(!raw || raw.app!=='harudam' || raw.schemaVersion!==SCHEMA || !Array.isArray(raw.entries)) throw Error('하루담 v1 백업 파일이 아닙니다.');
    if(raw.entries.length>100000) throw Error('기록 수가 너무 많습니다. 최대 100,000건까지 지원합니다.');
    const next=fresh(); next.entries=raw.entries.map(entry);
    const ids=new Set(); for(const e of next.entries) { if(ids.has(e.id)) throw Error('중복된 기록 ID가 있습니다.'); ids.add(e.id); }
    let total=0; for(const e of next.entries) { total+=e.amount||0; if(!Number.isSafeInteger(total)) throw Error('금액 합계가 안전한 계산 범위를 넘었습니다.'); }
    const s=raw.settings||{};
    next.settings.theme=['light','dark','system'].includes(s.theme)?s.theme:'light';
    next.settings.fontSize=s.fontSize==='large'?'large':'normal'; next.settings.weekStart=s.weekStart===1?1:0;
    if(s.budgets && typeof s.budgets==='object') for(const [key,val] of Object.entries(s.budgets)) if(monthValid(key)&&money(val,true)) next.settings.budgets[key]=val;
    if(raw.drafts && typeof raw.drafts==='object') {
      for(const key of ['diary','money','event','note','work']) if(raw.drafts[key] && typeof raw.drafts[key]==='object' && JSON.stringify(raw.drafts[key]).length<8000000) next.drafts[key]=raw.drafts[key];
    }
    return next;
  }
  function live(state) { return state.entries.filter(e=>!e.deletedAt); }
  function sortEntries(arr) { return [...arr].sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt.localeCompare(a.createdAt)); }
  function totals(arr) { const result={income:0,expense:0,net:0,categories:Object.create(null)}; for(const e of arr) {
      if(e.deletedAt) continue;
      if(e.type==='income') result.income+=e.amount;
      if(e.type==='expense') {result.expense+=e.amount;result.categories[e.category]=(result.categories[e.category]||0)+e.amount;}
    } result.net=result.income-result.expense; return result; }
  const INITIALS='ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  function initials(s) { return Array.from(s).map(c=>{const code=c.charCodeAt(0)-44032;return code>=0&&code<=11171?INITIALS[Math.floor(code/588)]:c;}).join(''); }
  function normalize(s) { return String(s||'').normalize('NFC').toLocaleLowerCase('ko-KR'); }
  function searchable(e) { return normalize([e.title,e.body,e.date,(e.tags||[]).join(' '),e.category,e.payment,e.amount,e.cardSource?.label,e.workplace,e.time,e.endTime,e.countdown?'남은 시간 카운트다운 목표':'',MOODS.find(m=>m.id===e.mood)?.label].filter(v=>v!==undefined).join(' ')); }
  function search(arr, filters) {
    const f=filters||{}, tokens=normalize(f.q).trim().split(/\s+/).filter(Boolean).map(t=>t.replace(/^#/,''));
    return sortEntries(arr.filter(e=>{
      if(e.deletedAt) return false;
      if(f.type && f.type!=='all') {if(f.type==='countdown'){if(!T.isTimer(e))return false;} else if(f.type==='money'){if(!['income','expense'].includes(e.type))return false;} else if(e.type!==f.type)return false;}
      if(f.from && e.date<f.from || f.to && e.date>f.to) return false;
      if(f.favorite && !e.favorite) return false;
      if(f.category && e.category!==f.category) return false;
      const str=searchable(e);
      return tokens.every(t=>t && (/^[ㄱ-ㅎ]+$/.test(t)?initials(str).includes(t):str.includes(t)));
    }));
  }
  function merge(current,incoming) {
    const next=validate(current), loaded=validate(incoming), map=new Map(next.entries.map(e=>[e.id,e]));
    let added=0,updated=0,skipped=0;
    for(const e of loaded.entries) { const old=map.get(e.id); if(!old){map.set(e.id,e);added++;} else if(Date.parse(e.updatedAt)>Date.parse(old.updatedAt)){map.set(e.id,e);updated++;}else skipped++; }
    next.entries=[...map.values()];
    if(current.entries.length===0) next.settings=loaded.settings;
    return {state:validate(next),added,updated,skipped};
  }
  function escapeHTML(s) { return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function csvCell(s) { let v=String(s??''); if(/^[\s\uFEFF]*[=+\-@]/.test(v)) v="'"+v; return '"'+v.replace(/"/g,'""')+'"'; }
  function csv(arr) { const rows=[['날짜','구분','분류','내용','금액(원)','결제수단','메모']]; for(const e of sortEntries(arr)) if(!e.deletedAt&&['expense','income'].includes(e.type)) rows.push([e.date,e.type==='income'?'수입':'지출',e.category,e.title,e.amount,e.payment,e.body]); return '\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n'); }
  return {SCHEMA,MOODS,CATEGORIES,PAYMENTS,fresh,localDate,dateValid,monthValid,shiftMonth,days,uid,entry,validate,live,sortEntries,totals,search,merge,escapeHTML,csv,csvCell,tags,amountInput,initials};
});
