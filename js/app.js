/* 하루담 v1.6.0 — local-first diary, calendar, finance; Google sign-in sync (Supabase) + Google Calendar two-way sync. */
'use strict';
(function () {
  const L=window.HaruLife, C=window.HaruCore, $=(s)=>document.querySelector(s), esc=C.escapeHTML;
  const native=!!window.HaruNative, today=C.localDate(), currentMonth=today.slice(0,7);
  const WEEK=['일','월','화','수','목','금','토'];
  const icons={
    calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 11h18M8 15h2M14 15h2M8 18h2"/>',
    book:'<path d="M12 6c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v15"/>',
    wallet:'<path d="M19 7V5a2 2 0 0 0-2-2L5 5a3 3 0 0 0-2 3v10a3 3 0 0 0 3 3h13a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2H6a2 2 0 0 1 0-4"/><path d="M21 12h-5v5h5M17 14.5h.1"/>',
    search:'<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
    settings:'<path d="m9 3 1-1h4l1 3 3 1 3-1 2 4-2 2v3l2 2-2 4-3-1-3 1-1 3h-4l-1-3-3-1-3 1-2-4 2-2v-3L1 9l2-4 3 1z" transform="translate(1 0) scale(.9)"/><circle cx="12" cy="12" r="3"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',
    left:'<path d="m15 5-7 7 7 7"/>',right:'<path d="m9 5 7 7-7 7"/>',down:'<path d="m6 9 6 6 6-6"/>',
    edit:'<path d="m15 4 5 5M4 20l5-1L21 7a2 2 0 0 0-5-5L4 14z"/>',
    lock:'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V6a4 4 0 0 1 8 0v4M12 14v3"/>',
    star:'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9z"/>',
    work:'<rect x="3" y="7" width="18" height="14" rx="3"/><path d="M8 7V3h8v4M3 12a23 23 0 0 0 18 0M10 13h4"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',check:'<path d="m5 12 4 4L19 6"/>',
    upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 15v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5"/>',
    download:'<path d="M12 3v13m-5-5 5 5 5-5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
    trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/>',
    restore:'<path d="M3 4v6h6M3 10a9 9 0 1 1 1 8M12 7v5l3 2"/>',
    image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m3 16 5-5 4 4 3-3 6 6"/>',
    arrowup:'<path d="M12 20V4M6 10l6-6 6 6"/>',arrowdown:'<path d="M12 4v16m-6-6 6 6 6-6"/>',
    leaf:'<path d="M20 3C9 2 3 7 4 14s14 11 16-11zM4 21 15 9"/>',
    chart:'<path d="M4 20h17M7 16V9M12 16V4M17 16v-5"/>',
    filter:'<path d="M4 6h16M7 12h10M10 18h4"/>',
    file:'<path d="M14 3H5v18h14V8zM14 3v5h5M8 12h8M8 16h8"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',
    heart:'<path d="M20.5 5.5a5 5 0 0 0-7 0L12 7l-1.5-1.5a5 5 0 0 0-7 7L12 21l8.5-8.5a5 5 0 0 0 0-7z"/>',
    info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v.1"/>'
  };
  function icon(name,fill){return `<svg viewBox="0 0 24 24" fill="${fill?'currentColor':'none'}" stroke="currentColor" stroke-width="1.65" aria-hidden="true">${icons[name]||icons.book}</svg>`;}
  function fmt(n){return Number(n||0).toLocaleString('ko-KR');}
  function compact(n){return n>=100000000?(n/100000000).toFixed(1).replace(/\.0$/,'')+'억':n>=10000?(n/10000).toFixed(1).replace(/\.0$/,'')+'만':n>=1000?(n/1000).toFixed(1).replace(/\.0$/,'')+'천':String(n);}
  function monthLabel(m){return `${m.slice(0,4)}년 ${Number(m.slice(5))}월`;}
  function dateLabel(date,long){const d=new Date(date+'T12:00:00');return `${long?d.getFullYear()+'년 ':''}${d.getMonth()+1}월 ${d.getDate()}일 ${WEEK[d.getDay()]}요일`;}
  function mood(id){return C.MOODS.find(m=>m.id===id)||C.MOODS[1];}
  const categoryEmoji={'식비':'🍚','카페·간식':'☕','장보기':'🥬','교통':'🚌','쇼핑':'🛍️','주거·통신':'🏠','건강':'🌿','문화·여가':'🎧','여행':'🧳','교육':'📚','업무':'💼','경조사':'💌','기타 지출':'🧾','급여':'💰','사업·부수입':'💼','용돈':'🎁','환급':'↩️','기타 수입':'💵'};
  let db, data=C.fresh(), queue=Promise.resolve(), demo=false, demoOriginal=null, page='calendar';
  let selected=today, month=currentMonth, calView='month', diaryFilter='all', diaryMonth='all', moneyFilter='all', financeAnalysis=false;
  let searchFilters={q:'',type:'all',from:'',to:''}, searchLimit=60, diaryLimit=60, financeLimit=100;
  let modalType='', editor=null, draftTimer, toastTimer, importPending=null, lastFocus=null, saveBusy=false;
  let cloud,hub,life,media,drag,countdown,gcal,moveUndo=null,undoTimer;
  const store=window.HaruWorkspace.create(native?window.HaruNative:null);
  function clone(x){return JSON.parse(JSON.stringify(x));}
  function isLocalEditing(){return modalType==='editor'||!!countdown?.isEditing()||!!life?.isEditing()||!!media?.isCamera()||!!document.activeElement?.matches('input,textarea,select,[contenteditable="true"]');}
  async function change(fn,options={}){
    const task=queue.then(async()=>{
      if(!options.remote&&cloud?.isAccountBusy())throw Error('계정 전환 중에는 기록 수정을 잠시 보류해 주세요.');
      if(options.remote&&(demo||data._sync?.owner!==options.owner||isLocalEditing()||drag?.active())){const e=Error('편집 중에는 수신 반영을 보류해요.');e.paused=true;throw e;}
      const before=data,next=clone(data);fn(next);
      if(!demo&&!options.remote)window.HaruSync.prepare(before,next);
      if(!demo)await store.save(next);data=next;
      if(!demo&&!options.remote){cloud?.afterChange();gcal?.changed();}
    });queue=task.catch(()=>{});return task;
  }
  async function switchScope(id){
    const task=queue.then(async()=>{if(demo)throw Error('체험을 먼저 종료해 주세요.');const old=store.getScope();try{
      const raw=await store.selectScope(id);let next=raw?window.HaruSync.restore(raw):C.fresh();
      if(id!=='guest'){if(!next._sync)window.HaruSync.init(next,id);if(next._sync.owner!==id)throw Error('계정 저장소가 다릅니다.');}
      else if(next._sync)throw Error('로그인 전 저장소에 계정 기록이 있어요. 개발자 확인이 필요합니다.');
      data=next;selected=today;month=currentMonth;page='calendar';moveUndo=null;hideMoveUndo();render();
    }catch(e){await store.selectScope(old);throw e;}});queue=task.catch(()=>{});return task;
  }
  function updateCloudStatus(s){
    document.querySelectorAll('[data-sync-summary],[data-sync-badge]').forEach(e=>{e.textContent=s.text;e.dataset.warning=!!(s.error||s.conflicts);});
    const detail=document.querySelector('[data-sync-detail]');if(detail)detail.textContent=s.error||(s.lastSyncedAt?'최근 완료: '+new Date(s.lastSyncedAt).toLocaleString('ko-KR'):'아직 완료한 동기화가 없어요.');
  }
  function dragAttrs(e){if(['work','payweek'].includes(e.type))return '';return `draggable="true" data-drag-id="${esc(e.id)}" data-drag-label="${esc(e.title)}"`;}
  function hideMoveUndo(){clearTimeout(undoTimer);const el=$('#move-undo');if(el){el.hidden=true;el.innerHTML='';}}
  async function moveRecord(id,date){
    let result;await change(next=>{result=window.HaruSync.move(next,id,date);});if(!result)return;
    moveUndo=result;selected=date;month=date.slice(0,7);if(modalType==='move-date')await closeModal(true);render();
    hideMoveUndo();const el=$('#move-undo');el.hidden=false;el.innerHTML=`<span>${esc(result.from)} → ${esc(result.to)}</span><button data-action="undo-move">실행 취소</button>`;
    undoTimer=setTimeout(()=>{hideMoveUndo();moveUndo=null;},12000);toast('날짜를 옮겼어요. 금액과 내용은 그대로예요.');
  }
  function moveDateModal(id){const e=data.entries.find(x=>x.id===id&&!x.deletedAt);if(!e)return toast('이동할 기록이 없어요.');
    modal('기록 날짜 옮기기',`<p><strong>${esc(e.title)}</strong></p><p class="small muted">다른 달이나 연도로도 옮길 수 있어요. 금액·분류·사진·일정 시각은 유지합니다.</p><div class="spacer"></div><label class="field-label" for="move-date">옮길 날짜</label><input id="move-date" type="date" min="1900-01-01" max="2100-12-31" value="${e.date}">`,`<button class="btn outline" data-action="close-modal">취소</button><button class="btn" data-action="move-confirm" data-id="${esc(id)}">날짜 옮기기</button>`,true,'move-date');
  }
  function toast(s){$('#toast').textContent=s;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3500);}
  function showError(s){const el=$('#form-error');if(el){el.textContent=s;el.scrollIntoView({block:'nearest'});}else toast(s);}
  function applyTheme(){let t=data.settings.theme;if(t==='system')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.getElementById('harudam-side-tabs').dataset.theme=t;document.getElementById('harudam-side-tabs').style.setProperty('--base',data.settings.fontSize==='large'?'17px':'15px');const color=t==='dark'?'#141e19':'#f7f8f4';document.documentElement.dataset.theme=t;document.querySelector('meta[name=theme-color]')?.setAttribute('content',t==='dark'?'#141e19':'#436c57');if(native)HaruNative.setDark(t==='dark');}
  const cardUI=window.HaruCardUI.create({core:C,native,isDemo:()=>demo,getData:()=>data,
    openModal:modal,commit:change,redraw:render,toast,
    search:async q=>{searchFilters={q,type:'money',from:'',to:''};page='search';await closeModal(true);render();}
  });
  function active(){return C.live(data);}
  function monthEntries(){return active().filter(e=>e.date.startsWith(month));}
  function navLink(id,name,ic,side){return `<button class="${side?'side-link':'nav-link'} ${page===id?'active':''}" data-action="nav" data-page="${id}" ${page===id?'aria-current="page"':''}>${side?icon(ic):`<span class="nav-icon">${icon(ic)}</span>`}<span>${name}</span></button>`;}
  function render(){
    applyTheme();
    const headings={countdown:['TIME LEFT','남은 시간','중요한 날을 잊지 않도록.'],life:['NOTES & WORK','메모·알바','생각을 남기고, 일한 시간을 정확하게.'],hub:['MY RECAP','리포트','기간별 소비와 일기를 한 장으로.'],calendar:['EVERYDAY, ALL TOGETHER','하루를 한눈에','소중한 기억도, 오늘의 소비도 한곳에.'],diary:['MY LITTLE JOURNAL','나의 일기','흘러가는 하루를 나만의 문장으로.'],money:['MONEY & MOMENTS','나의 가계부','어디에 썼는지, 무엇을 누렸는지.'],search:['FIND YOUR MOMENTS','기록 찾기','기억나는 단어 하나면 충분해요.'],settings:['MAKE IT YOURS','설정','내게 맞는 기록 습관을 만들어요.']};
    const h=headings[page];
    $('#hd-navigation').innerHTML=[navLink('calendar','달력','calendar',true),navLink('diary','일기','book',true),navLink('money','가계부','wallet',true),navLink('countdown','남은 시간','clock',true),navLink('life','메모·알바','file',true),navLink('search','검색','search',true),navLink('hub','리포트','heart',true),navLink('settings','설정','settings',true)].join('');
    $('#hd-navigation').querySelectorAll('button').forEach(b=>b.type='button');
    $('#app').innerHTML=`<main class="main float-up" id="main">${demo?'<div class="demo-banner"><span>샘플 기록</span><button data-action="demo-exit">빈 화면으로 쓰기</button></div>':''}<header class="page-top"><div><h1>${h[1]}</h1><p class="page-sub">${h[2]}</p></div><div class="page-actions">${page==='calendar'&&!demo&&gcal?.isConnected()?`<button class="sync-badge" data-action="gcal-sync" data-gcal-short title="눌러서 구글 캘린더 지금 동기화">📅 구글 캘린더</button>`:''}${page!=='search'&&page!=='settings'&&page!=='hub'&&page!=='life'&&page!=='countdown'?`<button class="btn" data-action="new" data-kind="${page==='money'?'money':'diary'}">${icon('plus')} ${page==='money'?'내역 추가':'일기 쓰기'}</button>`:''}</div></header><div id="page-content">${page==='countdown'?countdown.dashboard():page==='calendar'?calendarPage():page==='diary'?diaryPage():page==='money'?financePage():page==='search'?searchPage():page==='hub'&&hub?hub.page():page==='life'&&life?life.page():settingsPage()}</div><footer class="release-credit">하루담 · D&amp;I Science · inSun-K <span>1.6.0</span></footer></main>`;
    document.getElementById('harudam-side-tabs').dataset.page=page;
    if(page==='search') updateSearch();if(page==='life')life?.updateTax();
    if(cloud)updateCloudStatus(cloud.status());
    gcal?.emit();
    countdown?.tick();
  }
  function summaryCard(label,value,unit,cls,caption,ic){return `<div class="summary-card"><div class="summary-label">${icon(ic)}${label}</div><div class="summary-value ${cls||''}">${fmt(value)}<small>${unit}</small></div><div class="summary-caption">${caption}</div></div>`;}
  function monthControls(){return `<div class="month-controls"><button class="icon-btn" data-action="month-prev" aria-label="이전 달">${icon('left')}</button><button class="today-btn" data-action="today">오늘</button><button class="icon-btn" data-action="month-next" aria-label="다음 달">${icon('right')}</button></div>`;}
  function calendarPage(){
    const entries=monthEntries(),t=C.totals(entries),count=new Set(entries.filter(e=>e.type==='diary').map(e=>e.date)).size;
    let dates=C.days(month,data.settings.weekStart);if(calView==='week'){const i=dates.indexOf(selected);dates=dates.slice(Math.max(0,Math.floor(i/7)*7),Math.max(0,Math.floor(i/7)*7)+7);}
    const byDate=new Map();for(const date of new Set([...dates,selected]))byDate.set(date,active().filter(e=>L.occurs(e,date)));
    return `<div class="summary-grid">${summaryCard('기록한 날',count,'일','',monthLabel(month),'book')}${summaryCard('이달의 수입',t.income,'원','income','등록한 수입 합계','arrowdown')}${summaryCard('이달의 지출',t.expense,'원','expense','등록한 지출 합계','arrowup')}</div><div class="calendar-layout"><div><section class="card calendar-card" aria-label="기록 달력"><div class="calendar-toolbar"><button class="month-title" data-action="month-picker">${monthLabel(month)} ${icon('down')}</button>${monthControls()}</div><div class="between" style="padding:0 5px"><span class="small muted">${calView==='week'?'선택한 주의 기록':'날짜를 누르면 기록을 볼 수 있어요'}</span><div class="calendar-view-switch"><button data-action="cal-view" data-view="month" class="${calView==='month'?'active':''}">월</button><button data-action="cal-view" data-view="week" class="${calView==='week'?'active':''}">주</button></div></div><div class="weekdays">${Array.from({length:7},(_,i)=>{const d=(i+data.settings.weekStart)%7;return `<span class="${d===0?'weekend-sun':d===6?'weekend-sat':''}">${WEEK[d]}</span>`;}).join('')}</div><div class="calendar-grid">${dates.map(date=>{
      const a=byDate.get(date)||[],hasDiary=a.some(e=>e.type==='diary'),hasMoney=a.some(e=>['income','expense'].includes(e.type)),hasEvent=a.some(e=>e.type==='event'),t=C.totals(a),wd=new Date(date+'T12:00:00').getDay();
      const chips=a.slice(0,2).map(e=>`<button class="cal-record ${e.type}" data-action="view" data-id="${esc(e.id)}" ${dragAttrs(e)} aria-label="${esc(e.title)}, ${e.date}. ${['work','payweek'].includes(e.type)?'눌러서 상세 확인·수정':'길게 눌러 날짜 이동'}"><span>${e.type==='diary'?'일기':e.type==='event'?(e.countdown?'⏳':'일정'):e.type==='note'?'메모':e.type==='work'?'근무':e.type==='payweek'?'주휴':e.type==='expense'?'−':'+'}</span>${e.type==='income'||e.type==='expense'?fmt(e.amount):esc(e.title)}</button>`).join('');
      return `<div class="day ${date===today?'today':''} ${date===selected?'selected':''} ${date.startsWith(month)?'':'other'}" ${C.dateValid(date)?`data-drop-date="${date}"`:''} role="group" aria-label="${dateLabel(date,true)}"><button class="day-select" data-action="day" data-date="${date}" aria-label="${dateLabel(date,true)}, 기록 ${a.length}개" aria-pressed="${date===selected}" ${C.dateValid(date)?'':'disabled'}><span class="day-num ${wd===0?'weekend-sun':wd===6?'weekend-sat':''}">${Number(date.slice(8))}</span></button>${chips}${a.length>2?`<button class="cal-more" data-action="day" data-date="${date}">+${a.length-2}개</button>`:''}</div>`;
    }).join('')}</div><div class="drag-help">PC: 마우스로 끌기 · 휴대폰: 달력 기록이나 ⠿ 손잡이를 길게 눌러 이동<br>기록을 눌러 ‘날짜 옮기기’를 선택할 수도 있어요. 알바·주휴는 상세 화면에서 날짜를 수정하세요.</div><div class="legend"><span><i class="dot"></i>일기</span><span><i class="dot money"></i>가계부</span><span><i class="dot event"></i>일정</span><span><i class="dot work"></i>알바</span></div></section>${!active().length?welcomeCard():`<div class="welcome-card daily-prompt"><div class="eyebrow">A LITTLE MOMENT</div><h3>완벽한 하루가 아니어도 괜찮아요.</h3><p>오늘 고마웠던 일 하나, 마음에 남은 순간 하나.<br>짧은 한 줄도 충분히 좋은 기록이에요.</p><button class="text-btn" data-action="new" data-kind="diary">${selected===today?'오늘':'선택한 날'}의 이야기 남기기 ${icon('right')}</button></div>`}</div><section class="day-panel"><div class="day-panel-head"><div><h2 class="day-title">${dateLabel(selected)}</h2><div class="day-sub">${selected===today?'오늘의 기록':'선택한 날의 기록'} · ${(byDate.get(selected)||[]).length}개</div></div><span class="pill">${selected===today?'TODAY':'MY DAY'}</span></div><div class="quick-actions"><button data-action="new" data-kind="diary">${icon('edit')}일기 쓰기</button><button data-action="new" data-kind="money">${icon('wallet')}수입·지출</button><button data-action="new" data-kind="event">${icon('calendar')}일정 추가</button><button data-action="life-work-new" data-kind="work">${icon('work')}알바 기록</button></div><div class="day-records">${dayRecords(byDate.get(selected)||[])}</div></section></div>`;
  }
  function welcomeCard(){return `<div class="welcome-card"><div class="eyebrow">HELLO, YOUR NEW JOURNAL</div><h3>하루담에 오신 것을 환영해요.</h3><p>일기, 가계부, 일정을 같은 달력에 담아 보세요.<br>아직 어떤 기록도 등록되어 있지 않아요.</p><div class="flex"><button class="btn secondary" data-action="demo-start">샘플로 둘러보기</button><button class="text-btn" data-action="import">백업 가져오기</button></div></div>`;}
  function empty(ic,title,body,button){return `<div class="empty"><span class="empty-icon">${icon(ic)}</span><h3>${title}</h3><p>${body}</p>${button||''}</div>`;}
  function dayRecords(arr){const rest=arr.filter(e=>e.type!=='work'),t=C.totals(rest);return life.calendarDay(selected)+(rest.length?(t.expense||t.income?`<div class="day-total"><span class="income">수입 +${fmt(t.income)}원</span><span class="expense">지출 −${fmt(t.expense)}원</span></div>`:'')+C.sortEntries(rest).map(e=>entryCard(e)).join(''):arr.length?'':empty('leaf','아직 비어 있는 하루예요','일기·가계부·일정도 함께 남겨 보세요.'));}
  function highlighted(s,q){if(!q)return esc(s);const tokens=q.trim().split(/\s+/).filter(t=>t.length&& !/^[ㄱ-ㅎ]+$/.test(t));if(!tokens.length)return esc(s);const pattern=tokens.map(t=>t.replace(/^#/,'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).filter(Boolean).join('|');if(!pattern)return esc(s);return String(s||'').split(new RegExp('('+pattern+')','ig')).map((p,i)=>i%2?`<mark>${esc(p)}</mark>`:esc(p)).join('');}
  function entryCard(e,q){if(e.countdown&&countdown)return countdown.card(e);if(['note','work','payweek'].includes(e.type))return life.card(e);
    const ctx=page==='calendar'?'':`<span>${Number(e.date.slice(5,7))}.${Number(e.date.slice(8))}</span><span>·</span>`;
    if(e.type==='diary'){const m=mood(e.mood);return `<button class="entry-card" ${dragAttrs(e)} data-action="view" data-id="${esc(e.id)}"><span class="drag-handle" aria-hidden="true" title="길게 눌러 날짜 이동">⠿</span><div class="entry-meta"><span class="mood-icon">${m.emoji}</span>${ctx}<span>${m.label}</span>${e.favorite?`<span class="star-small">${icon('star',true)}</span>`:''}</div><h3>${highlighted(e.title,q)}</h3>${e.body?`<p class="entry-excerpt">${highlighted(e.body.slice(0,240),q)}</p>`:''}${e.photos?.length?`<img class="entry-photo" src="${esc(e.photos[0])}" alt="일기에 첨부한 사진" loading="lazy">`:''}${e.tags?.length?`<div class="tag-row">${e.tags.slice(0,5).map(t=>`<span class="tag">#${highlighted(t,q)}</span>`).join('')}</div>`:''}</button>`;}
    if(e.type==='event')return `<button class="entry-card event-entry ${e.done?'done':''}" ${dragAttrs(e)} data-action="view" data-id="${esc(e.id)}"><span class="drag-handle" aria-hidden="true" title="길게 눌러 날짜 이동">⠿</span><span class="event-mark"></span><div class="grow"><div class="money-title">${highlighted(e.title,q)}</div><div class="money-meta">${page==='calendar'?'':e.date+' · '}${esc(L.eventLabel(e))}${e.done?' · 완료':''}${e.gcal&&!e.gcal.deleted?' · 구글 캘린더':''}</div></div>${icon(e.done?'check':'clock')}</button>`;
    return `<button class="entry-card money-entry" ${dragAttrs(e)} data-action="view" data-id="${esc(e.id)}"><span class="drag-handle" aria-hidden="true" title="길게 눌러 날짜 이동">⠿</span><span class="category-icon ${e.type==='income'?'in':''}">${categoryEmoji[e.category]||'🧾'}</span><div class="grow"><div class="money-title">${highlighted(e.title,q)}</div><div class="money-meta">${page==='calendar'?'':e.date.slice(5).replace('-','.')+' · '}${highlighted(e.category,q)} · ${esc(e.payment)}</div></div><div class="money-amount ${e.type}">${e.type==='income'?'+':'−'}${fmt(e.amount)}<small>원</small></div></button>`;
  }
  function diaryPage(){
    const all=active().filter(e=>e.type==='diary'),monthAll=all.filter(e=>e.date.startsWith(currentMonth));
    const arr=C.sortEntries(all.filter(e=>(diaryFilter!=='favorite'||e.favorite)&&(diaryMonth==='all'||e.date.startsWith(diaryMonth))));
    const mopts=[...new Set(all.map(e=>e.date.slice(0,7)))].sort().reverse();
    return `<div class="stats-strip"><div><div class="num">${all.length}<small> 편</small></div><div class="label">쌓인 이야기</div></div><div><div class="num">${new Set(monthAll.map(e=>e.date)).size}<small> 일</small></div><div class="label">이번 달 기록</div></div><div><div class="num">${all.filter(e=>e.favorite).length}<small> 편</small></div><div class="label">소중한 일기</div></div></div><div class="toolbar"><div class="chips"><button class="chip ${diaryFilter==='all'?'active':''}" data-action="diary-filter" data-filter="all">전체 일기</button><button class="chip ${diaryFilter==='favorite'?'active':''}" data-action="diary-filter" data-filter="favorite">${icon('star')}즐겨찾기</button></div><select id="diary-month" aria-label="일기 월 필터" style="width:auto;max-width:150px;min-height:40px;padding:8px 11px;font-size:.8rem"><option value="all">모든 달</option>${mopts.map(m=>`<option value="${m}" ${diaryMonth===m?'selected':''}>${monthLabel(m)}</option>`).join('')}</select></div>${data.drafts.diary?`<div class="notice between" style="margin-bottom:18px"><span>작성하던 일기가 있어요.</span><button class="text-btn" data-action="new" data-kind="diary">이어 쓰기</button></div>`:''}${arr.length?groupDiaries(arr.slice(0,diaryLimit))+(arr.length>diaryLimit?'<button class="btn outline wide" data-action="diary-more">일기 더 보기</button>':''):empty('book',diaryFilter==='favorite'?'소중한 일기를 모아 보세요':'첫 이야기를 기다리고 있어요',diaryFilter==='favorite'?'일기의 별표를 누르면 이곳에 모여요.':'길지 않아도 괜찮아요. 오늘의 한 줄을 남겨 보세요.',`<button class="btn" data-action="new" data-kind="diary">${icon('edit')}일기 쓰기</button>`)}`;
  }
  function groupDiaries(arr){let s='',prev='';for(const e of arr){if(e.date!==prev){if(prev)s+='</div>';s+=`<div class="timeline-header">${dateLabel(e.date)}${e.date===today?'<span class="pill">오늘</span>':''}</div><div class="diary-grid">`;prev=e.date;}s+=entryCard(e);}return s+(prev?'</div>':'');}
  function financePage(){
    const all=monthEntries().filter(e=>['income','expense'].includes(e.type)),t=C.totals(all),budget=data.settings.budgets[month]||0;
    const arr=C.sortEntries(all.filter(e=>moneyFilter==='all'||e.type===moneyFilter));
    const cats=Object.entries(t.categories).sort((a,b)=>b[1]-a[1]);
    const percent=budget?Math.round(t.expense/budget*100):0;
    return `<button class="card-link-banner" data-action="card-sync"><span class="icon-bg">${icon('wallet')}</span><span class="grow"><strong>카드 알림 연동</strong><small>결제 알림을 확인하고 가계부에 담아요</small></span>${icon('right')}</button><div class="toolbar"><button class="month-title" data-action="month-picker">${monthLabel(month)} ${icon('down')}</button>${monthControls()}</div><div class="summary-grid">${summaryCard('수입',t.income,'원','income','등록한 수입 합계','arrowdown')}${summaryCard('지출',t.expense,'원','expense','등록한 지출 합계','arrowup')}${summaryCard('수입 − 지출',t.net,'원',t.net>=0?'income':'expense','계좌 잔액이 아니에요','wallet')}</div><div class="finance-layout ${financeAnalysis?'show-analysis':''}"><div><div class="toolbar"><div class="chips">${[['all','전체'],['expense','지출'],['income','수입']].map(([k,v])=>`<button class="chip ${moneyFilter===k?'active':''}" data-action="money-filter" data-filter="${k}">${v}</button>`).join('')}</div><button class="text-btn" data-action="finance-analysis">${icon('chart')} 분류별 분석</button></div><div class="finance-list">${arr.length?arr.slice(0,financeLimit).map(e=>entryCard(e)).join(''):empty('wallet','아직 등록한 내역이 없어요','오늘의 커피 한 잔부터 기록해 보세요.',`<button class="btn" data-action="new" data-kind="money">${icon('plus')}수입·지출 추가</button>`)}${arr.length>financeLimit?'<button class="btn outline wide" data-action="finance-more">내역 더 보기</button>':''}</div>${all.length?`<button class="btn outline wide" data-action="export-csv">${icon('download')} 이달의 가계부 CSV 내보내기</button>`:''}</div><aside><div class="card budget-card"><div class="between"><h2>이번 달 예산</h2><button class="text-btn" data-action="budget">${budget?'수정':'설정'}</button></div>${budget?`<div class="budget-value ${t.expense>budget?'expense':''}">${t.expense>budget?fmt(t.expense-budget)+'원 초과':fmt(budget-t.expense)+'원 남았어요'}</div><div class="small muted">예산 ${fmt(budget)}원 중 ${fmt(t.expense)}원 사용</div><div class="progress"><div class="${percent>100?'over':''}" style="width:${Math.min(percent,100)}%"></div></div><div class="budget-foot"><span>예산 사용률</span><strong>${percent}%</strong></div>`:`<p class="small muted" style="margin:12px 0 3px">무리하지 않는 예산부터 시작해 보세요.<br>월별 지출과 남은 예산을 확인할 수 있어요.</p>`}</div><div class="card category-breakdown"><div class="between"><h2>어디에 썼을까요?</h2><span class="pill">지출 분류</span></div>${cats.length?cats.map(([cat,value])=>`<div class="category-row"><div class="between"><span>${categoryEmoji[cat]||'🧾'} ${esc(cat)}</span><strong>${fmt(value)}원</strong></div><div class="progress"><div style="width:${Math.round(value/t.expense*100)}%"></div></div><div class="small muted" style="text-align:right;font-size:.67rem">${Math.round(value/t.expense*100)}%</div></div>`).join(''):'<p class="small muted" style="margin-top:15px">지출을 추가하면 분류별로 정리해 드려요.</p>'}</div></aside></div>`;
  }
  function searchPage(){return `<div class="search-box">${icon('search')}<input id="search-query" aria-label="기록 검색어" placeholder="제목, 내용, 태그, 금액을 찾아보세요" value="${esc(searchFilters.q)}" autocomplete="off" maxlength="200"><button class="icon-btn" data-action="search-clear" aria-label="검색어 지우기">${icon('close')}</button></div><section class="search-filters"><div class="scroll-chips">${[['all','전체 기록'],['diary','일기'],['money','가계부'],['event','일정'],['countdown','남은 시간']].map(([k,v])=>`<button class="chip ${searchFilters.type===k?'active':''}" data-action="search-type" data-type="${k}">${v}</button>`).join('')}</div><div class="filter-dates"><label>시작일<input type="date" id="search-from" aria-label="검색 시작일" min="1900-01-01" max="2100-12-31" value="${esc(searchFilters.from)}"></label><span class="muted" style="padding-bottom:12px">–</span><label>종료일<input type="date" id="search-to" aria-label="검색 종료일" min="1900-01-01" max="2100-12-31" value="${esc(searchFilters.to)}"></label><button class="icon-btn" data-action="search-reset" aria-label="검색 필터 초기화">${icon('restore')}</button></div></section><div class="small muted">띄어 쓰면 함께 포함된 기록을 찾아요. 초성 검색도 지원해요: ㅎㅇ → 회의</div><div id="search-results"></div>`;}
  function updateSearch(){const dest=$('#search-results');if(!dest)return;if(searchFilters.from&&searchFilters.to&&searchFilters.from>searchFilters.to){dest.innerHTML='<div class="inline-error">시작일은 종료일보다 늦을 수 없어요.</div>';return;}const arr=C.search(data.entries,searchFilters);dest.innerHTML=`<div class="search-result-count">${searchFilters.q||searchFilters.from||searchFilters.to?'검색 결과':'최근 기록'} <strong>${arr.length}개</strong></div>${arr.length?arr.slice(0,searchLimit).map(e=>entryCard(e,searchFilters.q)).join('')+(arr.length>searchLimit?'<button class="btn outline wide" data-action="search-more">결과 더 보기</button>':''):empty('search','찾은 기록이 없어요','다른 단어를 입력하거나 날짜 범위를 넓혀 보세요.')}`;}
  function settingsPage(){const count=active().length,trash=data.entries.filter(e=>e.deletedAt).length;return `<div class="settings-grid">${cloud?cloud.launchHTML():''}${gcal?gcal.launchHTML():''}${hub?hub.launchHTML():''}<section class="card settings-card"><h2>나에게 맞는 화면</h2><div class="setting-row"><div><h3>화면 테마</h3><p>낮에도, 밤에도 편안하게</p></div><select id="setting-theme" aria-label="화면 테마">${[['light','밝은 화면'],['dark','어두운 화면'],['system','기기 설정']].map(([k,v])=>`<option value="${k}" ${data.settings.theme===k?'selected':''}>${v}</option>`).join('')}</select></div><div class="setting-row"><div><h3>글자 크기</h3><p>읽기 편한 크기로 조절</p></div><select id="setting-font" aria-label="글자 크기"><option value="normal" ${data.settings.fontSize==='normal'?'selected':''}>기본</option><option value="large" ${data.settings.fontSize==='large'?'selected':''}>크게</option></select></div><div class="setting-row"><div><h3>한 주의 시작</h3><p>달력의 첫 번째 요일</p></div><select id="setting-week" aria-label="한 주의 시작"><option value="0" ${data.settings.weekStart===0?'selected':''}>일요일</option><option value="1" ${data.settings.weekStart===1?'selected':''}>월요일</option></select></div><div class="setting-row"><div><h3>저장된 기록</h3><p>일기·가계부·일정·메모·근무 기록</p></div><strong>${count}개</strong></div></section><section class="card settings-card"><h2>기록 보관함</h2>${settingsAction('cd-list','clock','남은 시간','일·주·월 · 지정 시간 목표 관리')}${settingsAction('export','download','전체 백업 저장','암호화 백업 또는 일반 JSON 파일')}${settingsAction('import','upload','백업 가져오기','기존 기록에 병합 · 같은 ID는 최신 기록 유지')}${settingsAction('trash','trash','휴지통',`삭제한 기록 ${trash}개 · 복원 가능`)}${settingsAction('card-sync','wallet','카드 알림 연동','앱 선택 · 알림 접근 · 확인 후 저장')}${settingsAction('help','info','사용 안내','기능, 저장 방식과 주의사항')}${settingsAction('about-release','info','앱 정보 · 제작사','D&I Science · inSun-K')}</section><section class="card settings-card"><h2>내 기록은 내 곁에</h2><div class="spacer"></div><div class="notice">${native?'Android 내부 기록과 로그인 유지 토큰은 Keystore 키를 이용해 암호화 저장하도록 구현했습니다. 계정 로그인을 사용하면 설정된 서버와 인터넷으로 통신합니다. 실기기 보안 검증은 별도로 필요합니다.':'기록은 이 기기(브라우저 저장소)에 먼저 저장되고, 구글 계정으로 로그인하면 내 Supabase 서버를 통해 같은 계정의 PC·휴대폰과 자동으로 맞춰집니다. 브라우저 저장은 앱 자체 암호화가 아니니 공용 PC에서는 로그인 유지를 끄세요.'}<br><br><strong>앱 삭제·데이터 삭제 또는 브라우저 데이터 삭제 전에 반드시 백업해 주세요.</strong> 계정 동기화는 서비스 설정 후 사용할 수 있으며, 백업과 다릅니다. 임시저장·미확인 카드 알림·권한·화면 설정은 기기별로 관리합니다.</div></section><section class="card settings-card"><h2>먼저 둘러보세요</h2><p class="small muted" style="margin:12px 0 15px">가상의 일기와 가계부로 기능을 살펴보세요.<br>실제 기록과 섞이지 않는 별도 체험 모드예요.</p><button class="btn secondary wide" data-action="${demo?'demo-exit':'demo-start'}">${demo?'체험 종료하고 내 기록으로':'샘플로 둘러보기'}</button><div class="about"><strong>하루담 1.6.0</strong><br>제작사 <b>D&amp;I Science</b><br>제작자 <b>inSun-K</b><br>스마트폰 · 갤럭시탭 · PC 공용 웹앱(PWA)<br>구글 로그인 동기화 · 구글 캘린더 양방향 연동</div></section></div>`;}
  function settingsAction(action,ic,title,subtitle){return `<button class="settings-action" data-action="${action}"><span class="icon-bg">${icon(ic)}</span><div class="grow"><h3>${title}</h3><p>${subtitle}</p></div>${icon('right')}</button>`;}
  function modal(title,body,footer,small,type){
    clearTimeout(draftTimer); lastFocus=document.activeElement; modalType=type||'info';
    $('#overlay').hidden=false;$('#overlay').innerHTML=`<section class="modal ${small?'small-modal':''}" role="dialog" aria-modal="true" aria-label="${esc(title)}" tabindex="-1"><header class="modal-head"><div><h2>${esc(title)}</h2><div id="draft-status" class="small"></div></div><button class="icon-btn" data-action="close-modal" aria-label="닫기">${icon('close')}</button></header><div class="modal-body">${body}<div id="form-error" class="inline-error" role="alert"></div></div>${footer?`<footer class="modal-footer">${footer}</footer>`:''}</section>`;$('#app').hidden=true;document.getElementById('harudam-side-tabs').dataset.previewDialog='open';$('.modal').focus({preventScroll:true});
  }
  async function closeModal(skipDraft){if(countdown&&!countdown.beforeClose(!!skipDraft))return;if(life)await life.beforeClose(!!skipDraft);media?.closeCamera();if(modalType==='editor' && editor&&!skipDraft){clearTimeout(draftTimer);try{await saveDraft();}catch(e){showError('임시저장 실패: '+e.message);return;}}$('#overlay').hidden=true;$('#overlay').innerHTML='';$('#app').hidden=false;delete document.getElementById('harudam-side-tabs').dataset.previewDialog;modalType='';editor=null;importPending=null;if(lastFocus&&document.contains(lastFocus))lastFocus.focus({preventScroll:true});}
  function editorKind(type){return ['income','expense','money'].includes(type)?'money':type;}
  function openEditor(kind,id,seed){if(kind==='note')return life.openNote(id);if(kind==='work')return life.openWork(id);if(kind==='payweek')return life.openWeek(id);
    kind=editorKind(kind);
    const old=id?data.entries.find(e=>e.id===id&&!e.deletedAt):null;
    if(id&&!old)return toast('이 기록을 찾을 수 없어요.');
    if(old?.countdown&&countdown)return countdown.open(id);
    let raw=old?clone(old):{type:kind==='money'?'expense':kind,date:selected,title:'',body:'',mood:'good',tags:[],photos:[],favorite:false,category:C.CATEGORIES.expense[0],payment:'카드',amount:'',time:'',done:false};
    if(seed)raw={...raw,...seed};let restored=false;
    if(!id&&!seed&&data.drafts[kind]?.raw){raw={...raw,...clone(data.drafts[kind].raw)};restored=true;}
    editor={kind,raw,photos:Array.isArray(raw.photos)?raw.photos.filter(p=>typeof p==='string'&&/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(p)).slice(0,3):[],mood:C.MOODS.some(m=>m.id===raw.mood)?raw.mood:'good',type:raw.type,dirty:false};
    let body=`${restored?'<div class="notice between" style="margin-bottom:18px"><span>임시저장한 내용을 불러왔어요.</span><button class="text-btn" data-action="discard-draft">비우기</button></div>':''}<div class="form-group"><label for="entry-date">기록 날짜</label><input id="entry-date" type="date" min="1900-01-01" max="2100-12-31" value="${esc(raw.date)}"></div>`;
    if(kind==='diary'){
      body+=`<div class="form-group"><label>오늘의 기분은 어땠나요?</label><div class="mood-choices">${moodButtons()}</div></div><div class="form-group"><input id="entry-title" class="title-input" aria-label="일기 제목" placeholder="오늘을 한 문장으로" maxlength="160" value="${esc(raw.title)}"><div class="between" style="margin-top:12px"><span class="field-hint">제목은 비워 두어도 괜찮아요.</span><button class="template-btn" data-action="template">회고 질문 넣기</button></div><div class="emoji-toolbar"><button class="btn outline small" data-action="emoji-toggle" aria-expanded="false">😊 이모티콘 넣기</button><span class="small muted">본문 커서 위치에 추가</span></div><div id="emoji-picker" class="emoji-picker" hidden>${Object.entries(L.EMOJI).map(([name,items])=>`<div><span class="field-label">${esc(name)}</span><div class="emoji-grid">${items.map(x=>`<button data-action="emoji-insert" data-emoji="${esc(x)}" aria-label="${esc(x)} 삽입">${esc(x)}</button>`).join('')}</div></div>`).join('')}</div><textarea id="entry-body" class="diary-text" aria-label="일기 내용" placeholder="어떤 하루를 보내셨나요?\n작은 순간부터 천천히 적어 보세요." maxlength="30000">${esc(raw.body)}</textarea><div class="between"><span class="field-hint" id="char-count">${(raw.body||'').length.toLocaleString()} / 30,000자</span><label class="toggle-row"><input id="entry-favorite" type="checkbox" ${raw.favorite?'checked':''}>소중한 일기 ${icon('star')}</label></div></div><div class="form-group"><label for="entry-tags">태그</label><input id="entry-tags" placeholder="일상, 업무, 감사 · 쉼표로 구분" maxlength="500" value="${esc((raw.tags||[]).join(', '))}"><p class="field-hint">최대 15개 · 태그마다 30자</p></div><div class="form-group"><label>사진 <span class="muted">최대 3장</span></label><div id="editor-photos" class="photos-row">${photoButtons()}</div><button class="btn outline" data-action="camera-open">📷 지금 사진 촬영</button><p class="field-hint">JPEG·PNG·WebP · 긴 변 1,200px로 줄여 저장해요.</p></div>`;
    } else if(kind==='money'){
      body=`<div class="money-type-switch"><button data-action="entry-money-type" data-type="expense" class="${raw.type==='expense'?'selected expense':''}">지출</button><button data-action="entry-money-type" data-type="income" class="${raw.type==='income'?'selected income':''}">수입</button></div><label class="field-label" for="entry-amount">금액</label><div class="amount-wrap"><input id="entry-amount" inputmode="numeric" placeholder="0" aria-label="금액" maxlength="17" value="${esc(raw.amount===''?'':String(raw.amount))}"><span>원</span></div>`+body+`<div class="row"><div class="form-group"><label for="entry-category">분류</label><select id="entry-category">${categoryOptions(raw.type,raw.category)}</select></div><div class="form-group"><label for="entry-payment">결제·입금 수단</label><select id="entry-payment">${C.PAYMENTS.map(p=>`<option ${raw.payment===p?'selected':''}>${p}</option>`).join('')}</select></div></div><div class="form-group"><label for="entry-title">사용처 또는 수입 내용</label><input id="entry-title" maxlength="160" placeholder="예: 점심 식사, 월급" value="${esc(raw.title)}"></div><div class="form-group"><label for="entry-body">메모</label><textarea id="entry-body" placeholder="누구와, 어떤 순간이었나요?" maxlength="30000" style="min-height:100px">${esc(raw.body)}</textarea></div>`;
    }else{
      body+=`<div class="form-group"><label for="entry-title">일정 제목</label><input id="entry-title" maxlength="160" placeholder="예: 미팅, 병원 예약" value="${esc(raw.title)}"></div><div class="row"><div class="form-group"><label for="entry-time">시작 시간</label><input id="entry-time" type="time" value="${esc(raw.time||'')}"></div><div class="form-group"><label for="entry-end-time">종료 시간</label><input id="entry-end-time" type="time" value="${esc(raw.endTime||'')}"></div></div><div class="form-group"><label for="entry-end-date">종료 날짜</label><input id="entry-end-date" type="date" min="1900-01-01" max="2100-12-31" value="${esc(raw.endDate||raw.date)}"><p class="field-hint">시간을 모두 비우면 하루 종일입니다. 자정을 넘는 일정은 종료 날짜를 다음 날로 선택하세요. 시간 입력 시 시작·종료 시간을 모두 입력합니다.</p></div><div class="form-group"><label for="entry-body">메모</label><textarea id="entry-body" maxlength="30000" placeholder="준비할 것, 장소 등을 적어 보세요.">${esc(raw.body)}</textarea></div><label class="toggle-row"><input id="entry-done" type="checkbox" ${raw.done?'checked':''}>완료한 일정</label><div class="notice" style="margin-top:17px">하루담 계정 동기화 대상 일정입니다. Google/삼성 캘린더 자체와의 연동 및 알림 기능은 별도입니다.</div>`;
    }
    modal(`${raw.id?'수정하기':kind==='diary'?'오늘의 일기':kind==='money'?'수입·지출 기록':'일정 추가'}`,body,`<button class="btn outline" data-action="close-modal">나중에 쓰기</button><button class="btn" data-action="save-entry">${icon('check')}저장하기</button>`,false,'editor');
    $('#draft-status').textContent=restored?'임시저장된 기록':'입력하면 기기에 임시저장해요';
  }
  function moodButtons(){return C.MOODS.map(m=>`<button class="mood-choice ${editor.mood===m.id?'selected':''}" data-action="mood" data-mood="${m.id}" aria-label="${m.label}" aria-pressed="${editor.mood===m.id}"><span class="emoji">${m.emoji}</span><span class="mood-label">${m.label}</span></button>`).join('');}
  function photoButtons(){return editor.photos.map((p,i)=>`<span class="photo-item"><img src="${esc(p)}" alt="첨부 사진 ${i+1}"><button data-action="photo-remove" data-index="${i}" aria-label="사진 ${i+1} 삭제">${icon('close')}</button></span>`).join('')+(editor.photos.length<3?`<button class="photo-add" data-action="photo-add">${icon('image')}사진 추가</button>`:'');}
  function categoryOptions(type,chosen){const list=[...(C.CATEGORIES[type]||C.CATEGORIES.expense)];if(chosen&&!list.includes(chosen))list.push(chosen);return list.map(c=>`<option ${c===chosen?'selected':''}>${esc(c)}</option>`).join('');}
  function collectEditor(){
    if(!editor||!$('#entry-date'))return null;
    const raw={...editor.raw,type:editor.type,date:$('#entry-date').value,title:$('#entry-title').value,body:$('#entry-body').value};
    if(editor.kind==='diary')Object.assign(raw,{mood:editor.mood,tags:C.tags($('#entry-tags').value),photos:editor.photos.slice(),favorite:$('#entry-favorite').checked});
    if(editor.kind==='money')Object.assign(raw,{amount:$('#entry-amount').value,category:$('#entry-category').value,payment:$('#entry-payment').value});
    if(editor.kind==='event')Object.assign(raw,{time:$('#entry-time').value,endTime:$('#entry-end-time').value,endDate:$('#entry-end-date').value,done:$('#entry-done').checked});
    return raw;
  }
  function draftChanged(){if(!editor)return;editor.dirty=true;clearTimeout(draftTimer);if($('#draft-status'))$('#draft-status').textContent='임시저장 중…';draftTimer=setTimeout(()=>saveDraft().catch(e=>showError('임시저장하지 못했어요. '+e.message)),600);}
  async function saveDraft(){
    if(!editor||!editor.dirty)return;
    const raw=collectEditor(),kind=editor.kind,ed=editor;if(!raw)return;
    await change(next=>{next.drafts[kind]={raw,savedAt:new Date().toISOString()};});
    if(editor===ed&&$('#draft-status'))$('#draft-status').textContent=demo?'체험 기록 · 기기에 저장하지 않아요':'이 화면에 임시저장됨';
  }
  async function saveEntry(){
    if(saveBusy||!editor)return;saveBusy=true;
    const button=$('[data-action="save-entry"]');if(button)button.disabled=true;
    try{
      clearTimeout(draftTimer);let raw=collectEditor();if(!raw)throw Error('입력 내용을 확인해 주세요.');
      if(editor.kind==='money')raw.amount=C.amountInput(raw.amount,false);if(editor.kind==='event'&&!!raw.time!==!!raw.endTime)throw Error('시작 시간과 종료 시간을 함께 입력하거나 둘 다 비워 주세요.');
      raw.updatedAt=new Date().toISOString();raw.deletedAt=null;const e=C.entry(raw),kind=editor.kind;
      await change(next=>{const i=next.entries.findIndex(x=>x.id===e.id);if(i>=0)next.entries[i]=e;else next.entries.push(e);delete next.drafts[kind];C.validate(next);});
      selected=e.date;month=e.date.slice(0,7);await closeModal(true);render();toast(demo?'체험 기록을 저장했어요. 실제 데이터에는 반영되지 않아요.':'기록을 저장했어요.');
    }catch(e){showError(e.message);}finally{saveBusy=false;if(button&&document.contains(button))button.disabled=false;}
  }
  function showEntry(id){if(['note','work','payweek'].includes(data.entries.find(e=>e.id===id)?.type))return life.view(id);
    const e=data.entries.find(e=>e.id===id&&!e.deletedAt);if(!e)return toast('이 기록을 찾을 수 없어요.');
    if(e.countdown&&countdown)return countdown.view(id);
    let body=`<div class="between"><span class="pill">${e.type==='diary'?'나의 일기':e.type==='event'?'나의 일정':e.type==='income'?'수입 기록':'지출 기록'}</span><span class="small muted">${dateLabel(e.date,true)}</span></div>`;
    if(e.type==='diary')body+=`<h2 class="view-title">${esc(e.title)}</h2><div class="between" style="margin-bottom:22px"><span class="entry-meta"><span class="mood-icon">${mood(e.mood).emoji}</span>${mood(e.mood).label}</span><button class="icon-btn ${e.favorite?'accent':''}" data-action="favorite" data-id="${esc(e.id)}" aria-label="즐겨찾기 ${e.favorite?'해제':'추가'}">${icon('star',e.favorite)}</button></div><div class="view-body">${esc(e.body)}</div>${e.tags.length?`<div class="tag-row">${e.tags.map(t=>`<button class="tag" data-action="tag-search" data-tag="${esc(t)}">#${esc(t)}</button>`).join('')}</div>`:''}${e.photos.length?`<div class="view-photos">${e.photos.map(p=>`<img src="${esc(p)}" alt="일기 첨부 사진">`).join('')}</div>`:''}`;
    else if(e.type==='event')body+=`<h2 class="view-title">${esc(e.title)}</h2><div class="detail-row"><span>시간</span><strong>${esc(L.eventLabel(e))}</strong></div><div class="detail-row"><span>상태</span><strong>${e.done?'완료':'예정'}</strong></div><div class="spacer"></div><p class="view-body">${esc(e.body)}</p><button class="btn secondary wide" style="margin-top:20px" data-action="event-done" data-id="${esc(e.id)}">${icon('check')}${e.done?'예정으로 되돌리기':'완료로 표시하기'}</button>`;
    else body+=`<div class="view-amount ${e.type}">${e.type==='income'?'+':'−'}${fmt(e.amount)}<small>원</small></div><h2 class="view-title">${esc(e.title)}</h2><div class="detail-row"><span>분류</span><strong>${esc(e.category)}</strong></div><div class="detail-row"><span>결제·입금 수단</span><strong>${esc(e.payment)}</strong></div><div class="spacer"></div><p class="view-body">${esc(e.body)}</p>`;
    body+=`<div class="spacer"></div><button class="text-btn" data-action="jump-date" data-date="${e.date}">${icon('calendar')}이 날짜의 모든 기록 보기</button>`;
    body+=`<button class="btn outline wide move-entry-button" data-action="move-date" data-id="${esc(e.id)}">${icon('calendar')}날짜 옮기기</button>`;
    modal(e.type==='diary'?'소중한 하루의 기록':e.type==='event'?'일정 자세히':'가계부 자세히',body,`<button class="btn danger" data-action="delete-ask" data-id="${esc(e.id)}">${icon('trash')}삭제</button><button class="btn" data-action="edit-entry" data-id="${esc(e.id)}">${icon('edit')}수정</button>`,false,'view');
  }
  function askDelete(id){const e=data.entries.find(e=>e.id===id);if(!e)return;modal('휴지통으로 옮길까요?',`<p><strong>${esc(e.title)}</strong></p><p class="small muted" style="margin-top:10px">기록은 휴지통으로 이동해요.<br>설정 → 휴지통에서 언제든 복원할 수 있어요.</p>`,`<button class="btn outline" data-action="view" data-id="${esc(id)}">취소</button><button class="btn danger" data-action="delete-confirm" data-id="${esc(id)}">휴지통으로 이동</button>`,true,'confirm');}
  function trashModal(){const arr=C.sortEntries(data.entries.filter(e=>e.deletedAt));modal('휴지통',`<p class="small muted" style="margin-bottom:15px">삭제한 기록은 자동으로 비워지지 않아요. 영구 삭제한 기록은 앱에서 되살릴 수 없어요.</p>${arr.length?arr.map(e=>`<div class="trash-card"><div class="grow"><div class="money-title">${esc(e.title)}</div><div class="money-meta">${e.date} · ${e.type==='diary'?'일기':e.type==='event'?'일정':'가계부'}</div></div><div class="trash-actions"><button class="icon-btn" data-action="restore-entry" data-id="${esc(e.id)}" aria-label="${esc(e.title)} 복원">${icon('restore')}</button><button class="icon-btn expense" data-action="purge-ask" data-id="${esc(e.id)}" aria-label="${esc(e.title)} 영구 삭제">${icon('trash')}</button></div></div>`).join(''):empty('trash','휴지통이 비어 있어요','삭제한 기록이 이곳에 보관돼요.')}`,`<button class="btn outline" data-action="close-modal">닫기</button>`,false,'trash');}
  function budgetModal(){modal('월별 예산 설정',`<p class="muted small" style="margin-bottom:18px">${monthLabel(month)} 지출 예산을 설정해요.</p><label class="field-label" for="budget-input">한 달 예산 · 원</label><input id="budget-input" inputmode="numeric" maxlength="17" placeholder="예: 1,500,000" value="${data.settings.budgets[month]||''}"><p class="field-hint">비워 두거나 0을 입력하면 이달 예산을 해제해요.</p>`,`<button class="btn outline" data-action="close-modal">취소</button><button class="btn" data-action="save-budget">저장</button>`,true,'budget');}
  function exportModal(){if(demo)return toast('체험 모드에서는 백업할 수 없어요. 체험을 종료해 주세요.');modal('내 기록 백업하기',`<p class="small muted">일기·사진·메모·녹음·근무·주휴 확인·가계부·일정·휴지통·설정이 포함돼요. 카드 미확인 알림·연결 권한·선택 앱 설정은 백업하지 않아요. ${data.entries.length}개의 기록을 저장합니다.</p><div class="spacer"></div><label class="field-label" for="backup-password">백업 비밀번호</label><input id="backup-password" type="password" minlength="8" maxlength="128" placeholder="8자 이상 · 잊지 않을 비밀번호" autocomplete="new-password"><div class="spacer"></div><label class="field-label" for="backup-password-confirm">비밀번호 확인</label><input id="backup-password-confirm" type="password" maxlength="128" placeholder="비밀번호를 다시 입력해 주세요" autocomplete="new-password"><div class="backup-mode"><input id="backup-plain" type="checkbox"><div><label for="backup-plain">암호 없이 일반 JSON으로 저장</label><p>파일을 가진 사람이 기록과 사진을 볼 수 있어요.</p></div></div><div class="notice">암호화 백업의 비밀번호는 복구할 수 없어요. 기억할 수 있는 안전한 비밀번호를 사용해 주세요.</div>`,`<button class="btn outline" data-action="close-modal">취소</button><button class="btn" data-action="do-export">${icon('download')}백업 저장</button>`,true,'export');}
  function base64(bytes){let s='';for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(s);}
  function unbase64(s){return Uint8Array.from(atob(s),c=>c.charCodeAt(0));}
  async function derive(password,salt,iterations){if(!window.crypto?.subtle)throw Error('이 브라우저에서는 암호화를 사용할 수 없어요. 최신 Chrome의 로컬 파일 또는 보안 연결에서 열어 주세요.');const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations,hash:'SHA-256'},key,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
  async function encryptBackup(state,password){const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),iterations=250000,key=await derive(password,salt,iterations);const buf=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(C.validate(state))));return {app:'harudam-encrypted',schemaVersion:1,kdf:'PBKDF2-SHA256',cipher:'AES-256-GCM',iterations,salt:base64(salt),iv:base64(iv),data:base64(new Uint8Array(buf))};}
  async function decryptBackup(envelope,password){
    if(envelope.app!=='harudam-encrypted'||envelope.schemaVersion!==1||envelope.kdf!=='PBKDF2-SHA256'||envelope.cipher!=='AES-256-GCM'||envelope.iterations!==250000)throw Error('지원하지 않는 암호화 백업 형식입니다.');
    if(typeof envelope.data!=='string'||envelope.data.length>85000000||typeof envelope.salt!=='string'||typeof envelope.iv!=='string')throw Error('올바르지 않은 백업 파일입니다.');
    const salt=unbase64(envelope.salt),iv=unbase64(envelope.iv);if(salt.length!==16||iv.length!==12)throw Error('암호화 정보가 올바르지 않습니다.');
    try{const key=await derive(password,salt,envelope.iterations),out=await crypto.subtle.decrypt({name:'AES-GCM',iv},key,unbase64(envelope.data));return C.validate(JSON.parse(new TextDecoder().decode(out)));}catch(e){throw Error('비밀번호가 다르거나 백업 파일이 손상되었어요. 원본 데이터는 변경되지 않았어요.');}
  }
  async function downloadFile(name,type,text){if(native){HaruNative.exportFile(name,type,text);toast('파일을 저장할 위치를 선택해 주세요.');return;}const url=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);toast('백업 파일을 만들었어요. 다운로드 폴더를 확인해 주세요.');}
  async function doExport(){const plain=$('#backup-plain').checked,password=$('#backup-password').value,confirm=$('#backup-password-confirm').value;let b=$('[data-action="do-export"]');b.disabled=true;try{if(!plain&&(password.length<8||password.length>128))throw Error('백업 비밀번호는 8~128자로 입력해 주세요.');if(!plain&&password!==confirm)throw Error('두 비밀번호가 일치하지 않아요.');await queue;const backupState=C.validate(data);const value=plain?backupState:await encryptBackup(backupState,password);const payload=JSON.stringify(value,null,plain?2:0);if(new Blob([payload]).size>64*1024*1024)throw Error('백업이 64MB를 넘었어요. 사진을 줄인 후 다시 시도해 주세요.');await downloadFile(`하루담_백업_${today}.${plain?'json':'harudam'}`,'application/json',payload);await closeModal(true);}catch(e){showError(e.message);}finally{if(document.contains(b))b.disabled=false;}}
  async function importFile(file){if(!file)return;if(demo)return toast('체험을 종료한 후 백업을 가져와 주세요.');try{if(file.size>64*1024*1024)throw Error('64MB 이하 백업 파일만 가져올 수 있어요.');let value;try{value=JSON.parse(await file.text());}catch(e){throw Error('읽을 수 있는 JSON 백업 파일이 아니에요.');}if(value.app==='harudam-encrypted'){importPending=value;modal('암호화 백업 열기',`<p class="small muted" style="margin-bottom:16px">백업할 때 설정한 비밀번호를 입력해 주세요.</p><input id="import-password" type="password" maxlength="128" aria-label="백업 비밀번호" placeholder="백업 비밀번호" autocomplete="current-password">`,`<button class="btn outline" data-action="close-modal">취소</button><button class="btn" data-action="decrypt-import">백업 열기</button>`,true,'decrypt');}else showImport(C.validate(value));}catch(e){toast(e.message);}}
  function showImport(value){const result=C.merge(data,value);importPending=value;modal('백업을 가져올까요?',`<p class="small muted">기존 기록을 지우지 않고 합쳐요. 같은 ID의 기록은 수정 시각이 더 최근인 쪽을 유지합니다.</p><div class="spacer"></div><div class="detail-row"><span>새로 추가</span><strong>${result.added}개</strong></div><div class="detail-row"><span>최신 버전으로 갱신</span><strong>${result.updated}개</strong></div><div class="detail-row"><span>기존 기록 유지</span><strong>${result.skipped}개</strong></div><div class="notice" style="margin-top:17px">이름이 같아도 ID가 다르면 별도 기록으로 추가돼요. 기존 기록이 있을 때는 현재 화면 설정과 예산을 유지해요. 임시저장 내용은 가져오지 않아요.</div>`,`<button class="btn outline" data-action="close-modal">취소</button><button class="btn" data-action="confirm-import">병합하기</button>`,true,'import');}
  function aboutRelease(){
    modal('하루담 · 앱 정보', `<div class="brand-about"><span class="brand-symbol">하</span><h2>하루담</h2><p>일기 · 일정 · 가계부 · 메모 · 알바 기록</p></div><div class="detail-row"><span>제작사</span><strong>D&amp;I Science</strong></div><div class="detail-row"><span>제작자</span><strong>inSun-K</strong></div><div class="detail-row"><span>버전</span><strong>1.6.0</strong></div><div class="detail-row"><span>형태</span><strong>웹앱(PWA) · PC·안드로이드 공용</strong></div><div class="spacer"></div><p class="small muted">PC(크롬·엣지)와 안드로이드(크롬 → 홈 화면에 추가)에서 같은 주소로 실행합니다. 같은 구글 계정으로 로그인하면 기기 간 기록이 동기화됩니다.</p><div class="spacer"></div><div class="notice warn">음성 텍스트 변환·커플 공유·카드 알림 자동 수집은 이 웹앱 버전에 포함되지 않습니다(카드 알림은 문구 붙여넣기로 사용).</div><div class="spacer"></div><p class="small muted">브라우저 내부 저장은 앱 자체 암호화가 아닙니다. 개인정보처리방침·지원 연락처·실제 계정 삭제 요청 경로는 운영자가 출시 전에 확정해야 합니다. 기기 변경·업데이트 전에 전체 백업을 보관하세요.</p>`, `<button class="btn" data-action="close-modal">닫기</button>`, false, 'about-release');
  }
  function helpModal(){modal('하루담 사용 안내',`<div class="stack"><div><h3>01 · 날짜부터 선택하세요</h3><p class="small muted">달력에서 날짜를 누른 뒤 일기, 수입·지출, 일정을 추가하세요. 날짜는 1900~2100년을 지원해요.</p></div><div><h3>02 · 기억을 쉽게 찾아보세요</h3><p class="small muted">검색은 제목·본문·태그·분류·결제수단·금액을 함께 찾아요. 여러 단어는 모두 포함되어야 해요. ‘ㅎㅇ’ 같은 초성도 사용할 수 있어요.</p></div><div><h3>03 · 가계부는 직접 입력해요</h3><p class="small muted">금액은 원화 정수로 기록해요. 표시되는 수입−지출은 해당 월의 기록 합계이며 계좌 잔액이 아니에요. 카드값 이체 등을 다시 지출로 넣으면 중복 집계될 수 있어요.</p></div><div><h3>04 · 내 기록은 내가 보관해요</h3><p class="small muted">전체 백업에는 삭제한 기록과 임시저장도 포함돼요. 가져오기는 확정 기록만 병합해요. CSV는 선택한 달의 수입·지출만 포함하며 암호화되지 않아요.</p></div><div class="notice warn">앱 삭제, 앱 데이터 삭제, 기기 초기화, 브라우저 데이터 삭제 전에 백업하세요. 계정 기능은 서비스 설정·로그인 후 앱이 열려 있을 때 동기화합니다. 동기화 미완료 자료는 새 기기에 나타나지 않을 수 있어요. 구글 캘린더는 설정에서 연결하면 일정이 양방향으로 맞춰지며, 앱이 열려 있을 때 5분마다 동기화됩니다. 앱 잠금은 포함하지 않습니다.</div><p class="small muted">하루담 1.6.0 · D&amp;I Science · 제작자 inSun-K</p></div>`,`<button class="btn" data-action="close-modal">확인했어요</button>`,false,'help');}
  function makeDemo(){
    const st=C.fresh();st.settings=clone(data.settings);st.settings.budgets[currentMonth]=1500000;
    const day=(offset)=>C.localDate(new Date(new Date(today+'T12:00:00').getTime()+offset*86400000));
    function add(e){st.entries.push(C.entry({...e,id:'demo-'+C.uid(),createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()}));}
    const cd=window.HaruCountdown;
    for(const [title,mode,n,unit] of [['보고서 마감','days',3,'days'],['여행 출발','weeks',2,'weeks']]){const p=cd.preset(mode,n);add({type:'event',...p,title,body:'가상 목표 예시입니다.',countdown:{version:1,timeZone:'Asia/Seoul',mode,displayUnit:unit,leadMinutes:10,alertEnabled:true}});}
    add({type:'diary',date:day(0),title:'작은 여유가 반가웠던 하루',body:'바쁜 하루 사이에 잠깐 산책을 했다.\n이어폰을 빼고 걸으니 바람 소리도, 발걸음 소리도 선명했다.\n\n거창한 일이 없어도 좋은 하루가 될 수 있다는 걸 느꼈다. 오늘의 작은 여유를 오래 기억하고 싶다.',mood:'good',tags:['일상','산책','감사'],favorite:true});
    add({type:'diary',date:day(-1),title:'생각을 정리하는 시간',body:'프로젝트 회의를 마치고 해야 할 일을 차근차근 적어 보았다. 머릿속에서 맴돌던 생각을 종이에 옮기니 한결 가벼워졌다.\n\n내일은 가장 중요한 일 하나부터 시작하기.',mood:'okay',tags:['업무','회고'],favorite:false});
    add({type:'diary',date:day(-3),title:'책 한 권과 조용한 오후',body:'카페 창가에 앉아 읽던 책을 마무리했다. 좋은 문장을 만나 한참 머물렀다. 나를 위한 시간을 조금씩 더 만들어야겠다.',mood:'great',tags:['독서','쉼'],favorite:true});
    add({type:'diary',date:day(-5),title:'마음까지 든든해진 저녁',body:'오랜만에 함께 둘러앉아 저녁을 먹었다. 별것 아닌 이야기에 웃음이 났다. 이런 평범한 순간이 참 소중하다.',mood:'great',tags:['가족','감사'],favorite:false});
    add({type:'diary',date:day(-7),title:'조금 쉬어 가도 괜찮아',body:'계획한 일을 모두 하지는 못했다. 그래도 해야 할 일을 한 가지는 끝냈다. 오늘은 여기까지, 충분히 잘했다.',mood:'tired',tags:['회고','일상'],favorite:false});
    add({type:'income',date:currentMonth+'-01',title:'이번 달 급여',category:'급여',amount:3500000,payment:'계좌이체',body:'체험용 가상 수입'});
    for(const e of [
      [0,'카페·간식','산책 후 따뜻한 커피',5500,'카드'],[0,'식비','점심 식사',12000,'카드'],[-1,'교통','미팅 다녀오는 길',18400,'카드'],[-1,'식비','동료와 점심',24500,'카드'],[-2,'장보기','일주일 식재료',68400,'카드'],[-3,'교육','마음에 남은 책 한 권',18500,'카드'],[-3,'카페·간식','창가 자리에서 독서',6500,'카드'],[-4,'주거·통신','통신요금',69000,'계좌이체'],[-5,'식비','가족과 함께한 저녁',78000,'카드'],[-7,'문화·여가','주말 영화',15000,'카드'],[-8,'쇼핑','가을 셔츠',59000,'카드']])add({type:'expense',date:day(e[0]),category:e[1],title:e[2],amount:e[3],payment:e[4],body:'체험용 가상 지출'});
    add({type:'event',date:day(0),title:'하루를 돌아보는 시간',time:'21:30',endTime:'22:00',endDate:day(0),body:'오늘 고마웠던 일 세 가지 적기',done:false});
    add({type:'event',date:day(2),title:'주말 독서 모임',time:'14:00',endTime:'16:00',endDate:day(2),body:'인상 깊었던 문장 하나 준비하기',done:false});
    life?.seed(st,today);return st;
  }
  async function startDemo(){if(demo)return;await queue;demoOriginal=clone(data);const generated=makeDemo();demo=true;data=generated;page='calendar';month=currentMonth;selected=today;render();window.scrollTo(0,0);toast('샘플을 눌러 수정하거나 새 기록을 추가해 보세요.');}
  async function exitDemo(){await queue;demo=false;data=demoOriginal||C.fresh();demoOriginal=null;page='calendar';month=currentMonth;selected=today;await closeModal(true);render();toast('빈 화면에서 직접 기록해 보세요. 새로고침하면 초기화됩니다.');cloud?.schedule(100);}
  async function processPhoto(file){
    if(!/^image\/(jpeg|png|webp)$/.test(file.type))throw Error('JPEG, PNG, WebP 사진만 첨부할 수 있어요.');if(file.size>15*1024*1024)throw Error('사진 한 장은 15MB 이하로 선택해 주세요.');
    const url=URL.createObjectURL(file);try{return await new Promise((resolve,reject)=>{const img=new Image();img.onerror=()=>reject(Error('사진을 읽을 수 없어요.'));img.onload=()=>{try{if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>60000000)throw Error('사진 해상도가 너무 크거나 올바르지 않아요.');const scale=Math.min(1,1200/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);const result=canvas.toDataURL('image/jpeg',.8);if(result.length>2500000)throw Error('압축한 사진이 너무 커요. 더 작은 사진을 선택해 주세요.');resolve(result);}catch(e){reject(e);}};img.src=url;});}finally{URL.revokeObjectURL(url);}
  }
  async function setSetting(key,value){const y=window.scrollY;await change(next=>{next.settings[key]=value;});render();window.scrollTo(0,y);}
  async function dispatch(action,el){
    const d=el.dataset;
    if(action.startsWith('cd-')){el.disabled=true;try{return await countdown.dispatch(action,d);}finally{if(document.contains(el))el.disabled=false;}}
    if(action.startsWith('life-')){el.disabled=true;try{return await life.dispatch(action,d,el);}finally{if(document.contains(el))el.disabled=false;}}
    if(action.startsWith('hub-')){el.disabled=true;try{return await hub.dispatch(action,d);}finally{if(document.contains(el))el.disabled=false;}}
    if(action.startsWith('card-'))return cardUI.dispatch(action,d);
    if(action.startsWith('account-')){el.disabled=true;try{return await cloud.dispatch(action,d);}finally{if(document.contains(el))el.disabled=false;}}
    if(action.startsWith('gcal-')){el.disabled=true;try{return await gcal.dispatch(action,d);}finally{if(document.contains(el))el.disabled=false;}}
    if(action==='app-install')return window.HaruPWA.install(toast);
    switch(action){
      case 'move-date':moveDateModal(d.id);break;
      case 'move-confirm':await moveRecord(d.id,$('#move-date').value);break;
      case 'undo-move':{if(!moveUndo)return;const undo=moveUndo;await change(next=>window.HaruSync.undoMove(next,undo));selected=undo.from;month=selected.slice(0,7);moveUndo=null;hideMoveUndo();render();toast('날짜 이동을 취소했어요.');break;}
      case 'nav':if(!$('#overlay').hidden){await closeModal();if(!$('#overlay').hidden)return;}page=d.page;render();break;
      case 'day':selected=d.date;month=selected.slice(0,7);render();break;
      case 'today':selected=today;month=currentMonth;render();break;
      case 'month-prev':case 'month-next':{const next=C.shiftMonth(month,action==='month-prev'?-1:1);if(!C.monthValid(next))return toast('1900~2100년 범위에서 이동해 주세요.');month=next;selected=month+'-01';render();break;}
      case 'month-picker':modal('원하는 달로 이동',`<label class="field-label" for="month-input">연도와 월</label><input type="month" id="month-input" min="1900-01" max="2100-12" value="${month}">`,`<button class="btn outline" data-action="close-modal">취소</button><button class="btn" data-action="month-confirm">이동하기</button>`,true,'month');break;
      case 'month-confirm':{const m=$('#month-input').value;if(!C.monthValid(m))throw Error('1900~2100년의 올바른 월을 선택해 주세요.');month=m;selected=m===currentMonth?today:m+'-01';await closeModal(true);render();break;}
      case 'cal-view':calView=d.view;render();break;
      case 'new':openEditor(d.kind);break;
      case 'close-modal':await closeModal();break;
      case 'save-entry':await saveEntry();break;
      case 'emoji-toggle':{const picker=$('#emoji-picker');picker.hidden=!picker.hidden;el.setAttribute('aria-expanded',String(!picker.hidden));break;}
      case 'emoji-insert':{const input=$('#entry-body'),result=L.insertEmoji(input.value,input.selectionStart,input.selectionEnd,d.emoji);input.value=result.text;input.focus();input.setSelectionRange(result.cursor,result.cursor);$('#char-count').textContent=fmt(input.value.length)+' / 30,000자';draftChanged();break;}
      case 'camera-open':{const ed=editor;if(!ed||ed.kind!=='diary')return;if(ed.photos.length>=3)return toast('사진은 최대 3장까지 첨부할 수 있어요.');await media.openCamera(async photo=>{if(editor!==ed)return;if(ed.photos.length>=3)throw Error('사진은 최대 3장까지예요.');ed.photos.push(photo);$('#editor-photos').innerHTML=photoButtons();draftChanged();});break;}
      case 'mood':editor.mood=d.mood;$('.mood-choices').innerHTML=moodButtons();draftChanged();break;
      case 'photo-add':$('#photo-file').click();break;
      case 'photo-remove':editor.photos.splice(Number(d.index),1);$('#editor-photos').innerHTML=photoButtons();draftChanged();break;
      case 'entry-money-type':editor.type=d.type;document.querySelectorAll('[data-action="entry-money-type"]').forEach(b=>{b.className=b.dataset.type===d.type?'selected '+d.type:'';});$('#entry-category').innerHTML=categoryOptions(d.type,'');draftChanged();break;
      case 'template':{const ta=$('#entry-body'),template='오늘 기억하고 싶은 순간\n\n\n고마웠던 일\n\n\n내일의 나에게 한마디\n';if(ta.value.length+template.length+2>30000)throw Error('내용이 너무 길어 질문을 추가할 수 없어요.');ta.value+=(ta.value?'\n\n':'')+template;draftChanged();$('#char-count').textContent=fmt(ta.value.length)+' / 30,000자';break;}
      case 'discard-draft':{const k=editor.kind;modal('임시저장을 비울까요?','<p class="small muted">작성 중인 내용과 첨부 사진이 사라져요. 이미 저장한 원래 기록은 변경되지 않아요.</p>',`<button class="btn outline" data-action="new" data-kind="${k}">계속 쓰기</button><button class="btn danger" data-action="discard-confirm" data-kind="${k}">임시저장 비우기</button>`,true,'confirm');break;}
      case 'discard-confirm':await change(next=>{delete next.drafts[d.kind];});editor=null;openEditor(d.kind);break;
      case 'view':showEntry(d.id);break;
      case 'edit-entry':{const e=data.entries.find(x=>x.id===d.id);if(e)openEditor(e.type,e.id);break;}
      case 'favorite':await change(next=>{const e=next.entries.find(x=>x.id===d.id);if(e){e.favorite=!e.favorite;e.updatedAt=new Date().toISOString();}});render();showEntry(d.id);break;
      case 'event-done':await change(next=>{const e=next.entries.find(x=>x.id===d.id);if(e){e.done=!e.done;e.updatedAt=new Date().toISOString();}});render();showEntry(d.id);break;
      case 'delete-ask':askDelete(d.id);break;
      case 'delete-confirm':await change(next=>{const e=next.entries.find(x=>x.id===d.id);if(e){e.deletedAt=new Date().toISOString();e.updatedAt=e.deletedAt;}for(const key of Object.keys(next.drafts))if(next.drafts[key]?.raw?.id===d.id)delete next.drafts[key];});await closeModal(true);render();toast('휴지통으로 옮겼어요. 설정에서 복원할 수 있어요.');break;
      case 'restore-entry':await change(next=>{const e=next.entries.find(x=>x.id===d.id);if(e){if(e.type==='work')L.assertNoOverlap(next.entries,e);e.deletedAt=null;e.updatedAt=new Date().toISOString();}});render();trashModal();toast('기록을 복원했어요.');break;
      case 'purge-ask':modal('영구 삭제할까요?','<p class="small muted">사진을 포함한 이 기록을 앱에서 완전히 지워요. 이 작업은 되돌릴 수 없어요. 기존에 내보낸 백업 파일에는 기록이 남아 있을 수 있어요.</p>',`<button class="btn outline" data-action="trash">취소</button><button class="btn danger" data-action="purge-confirm" data-id="${esc(d.id)}">영구 삭제</button>`,true,'confirm');break;
      case 'purge-confirm':{const pe=data.entries.find(e=>e.id===d.id);if(pe?.gcal&&!pe.gcal.deleted&&gcal?.isConnected()){gcal.schedule(100);throw Error('구글 캘린더에서 먼저 지워지도록 동기화 중이에요. 잠시 후 다시 영구 삭제해 주세요.');}}await change(next=>{next.entries=next.entries.filter(e=>e.id!==d.id);});render();trashModal();toast('기록을 영구 삭제했어요.');break;
      case 'jump-date':selected=d.date;month=selected.slice(0,7);page='calendar';await closeModal(true);render();window.scrollTo(0,0);break;
      case 'tag-search':searchFilters={q:d.tag,type:'diary',from:'',to:''};page='search';await closeModal(true);render();window.scrollTo(0,0);break;
      case 'diary-filter':diaryFilter=d.filter;diaryLimit=60;render();break;
      case 'diary-more':diaryLimit+=60;render();break;
      case 'finance-more':financeLimit+=100;render();break;
      case 'money-filter':moneyFilter=d.filter;financeLimit=100;render();break;
      case 'finance-analysis':financeAnalysis=!financeAnalysis;render();if(financeAnalysis&&window.innerWidth<=760)$('.category-breakdown')?.scrollIntoView({block:'center'});break;
      case 'budget':budgetModal();break;
      case 'save-budget':{const raw=$('#budget-input').value.trim(),n=raw?C.amountInput(raw,true):0;await change(next=>{if(n)next.settings.budgets[month]=n;else delete next.settings.budgets[month];});await closeModal(true);render();toast(n?'예산을 저장했어요.':'이달 예산을 해제했어요.');break;}
      case 'search-type':searchFilters.type=d.type;searchLimit=60;render();break;
      case 'search-clear':searchFilters.q='';$('#search-query').value='';updateSearch();$('#search-query').focus();break;
      case 'search-reset':searchFilters={q:'',type:'all',from:'',to:''};searchLimit=60;render();break;
      case 'search-more':searchLimit+=60;updateSearch();break;
      case 'export':exportModal();break;
      case 'do-export':await doExport();break;
      case 'export-csv':if(demo)return toast('실제 내 기록에서 CSV 내보내기를 이용해 주세요.');modal('가계부 CSV 내보내기',`<p>${monthLabel(month)}의 전체 수입·지출을 내보내요.</p><div class="notice warn" style="margin-top:15px">CSV는 암호화되지 않아요. 파일을 가진 사람이 금액과 메모를 읽을 수 있어요. 일기, 사진, 일정은 포함하지 않아요.</div>`,`<button class="btn outline" data-action="close-modal">취소</button><button class="btn" data-action="csv-confirm">내보내기</button>`,true,'csv');break;
      case 'csv-confirm':await downloadFile(`하루담_가계부_${month}.csv`,'text/csv',C.csv(monthEntries()));await closeModal(true);break;
      case 'import':if(demo)return toast('체험을 종료한 후 가져와 주세요.');$('#import-file').click();break;
      case 'decrypt-import':{el.disabled=true;try{const val=await decryptBackup(importPending,$('#import-password').value);showImport(val);}finally{if(document.contains(el))el.disabled=false;}break;}
      case 'confirm-import':{if(saveBusy)return;saveBusy=true;el.disabled=true;try{const val=importPending;if(!val)throw Error('백업 파일을 다시 선택해 주세요.');let result;await change(next=>{result=C.merge(next,val);Object.assign(next,result.state);});await closeModal(true);render();toast(`${result.added}개 추가, ${result.updated}개 갱신했어요.`);}finally{saveBusy=false;if(document.contains(el))el.disabled=false;}break;}
      case 'trash':trashModal();break;
      case 'help':helpModal();break;
      case 'about-release':aboutRelease();break;
      case 'demo-start':await startDemo();break;
      case 'demo-exit':await exitDemo();break;
    }
  }
  document.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(!b||b.disabled)return;dispatch(b.dataset.action,b).catch(err=>showError(err.message||'처리 중 문제가 생겼어요.'));});
  document.addEventListener('input',e=>{
    if(e.target.id==='search-query'){if(e.isComposing)return;searchFilters.q=e.target.value;searchLimit=60;updateSearch();return;}
    if(modalType==='editor' && e.target.closest('.modal')){if(e.target.id==='entry-body'&&$('#char-count'))$('#char-count').textContent=fmt(e.target.value.length)+' / 30,000자';draftChanged();}
  });
  document.addEventListener('compositionend',e=>{if(e.target.id==='search-query'){searchFilters.q=e.target.value;searchLimit=60;updateSearch();}});
  document.addEventListener('change',async e=>{try{
    const id=e.target.id;
    if(id==='setting-theme')await setSetting('theme',e.target.value);
    if(id==='setting-font')await setSetting('fontSize',e.target.value);
    if(id==='setting-week')await setSetting('weekStart',Number(e.target.value));
    if(id==='diary-month'){diaryMonth=e.target.value;diaryLimit=60;render();}
    if(id==='search-from'||id==='search-to'){searchFilters[id==='search-from'?'from':'to']=e.target.value;searchLimit=60;updateSearch();}
    if(id==='import-file'){const f=e.target.files[0];e.target.value='';await importFile(f);}
    if(id==='photo-file'){
      const files=Array.from(e.target.files||[]),ed=editor;e.target.value='';if(!ed)return;
      const remaining=3-ed.photos.length;if(files.length>remaining)toast(`사진은 최대 3장까지예요. 앞의 ${remaining}장만 추가해요.`);
      for(const f of files.slice(0,remaining)){const result=await processPhoto(f);if(editor!==ed)return;ed.photos.push(result);$('#editor-photos').innerHTML=photoButtons();draftChanged();}
    }
    if(id==='backup-plain'){const disabled=e.target.checked;$('#backup-password').disabled=disabled;$('#backup-password-confirm').disabled=disabled;}
    if(modalType==='editor'&&e.target.closest('.modal'))draftChanged();
  }catch(err){showError(err.message);}});
  document.addEventListener('keydown',e=>{
    if(media?.isCamera())return;
    if(e.key==='Escape'&&!$('#overlay').hidden){e.preventDefault();closeModal();}
    if(e.key==='Tab'&&!$('#overlay').hidden){const items=Array.from($('#overlay').querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]')).filter(x=>x.offsetParent!==null);if(!items.length)return;const first=items[0],last=items[items.length-1];if(e.shiftKey&&(document.activeElement===first||document.activeElement.classList.contains('modal'))){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&editor)saveDraft().catch(()=>{});});
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(data.settings.theme==='system')applyTheme();});
  window.Haru={
    handleBack(){if(media?.isCamera()){media.closeCamera();return true;}if(!$('#overlay').hidden){closeModal();return true;}if(page!=='calendar'){page='calendar';render();window.scrollTo(0,0);return true;}return false;},
    nativeExportResult(ok,message){toast(ok?'파일을 저장했어요. 안전한 곳에 보관해 주세요.':message||'저장을 취소했어요.');},
    flushDraft:()=>editor?saveDraft().catch(()=>{}):Promise.resolve(),
    stopMedia:()=>{media?.stopRecording();media?.stopDictation();media?.closeCamera();},
    refreshCards:()=>{if(modalType==='cards')try{cardUI.open();}catch(e){toast(e.message);}},
    snapshot:()=>clone(data),encryptBackup,decryptBackup
  };
  async function boot(){try{await store.open();const saved=await store.load();data=saved?window.HaruSync.restore(saved):C.fresh();render();countdown?.start();await cloud.init();await gcal.init();render();if(new URLSearchParams(location.search).get('demo')==='1')await startDemo();}catch(e){$('#app').innerHTML=`<div class="error-screen"><span class="brand-symbol">하</span><h1 style="margin-top:20px">기록을 열 수 없어요.</h1><p class="muted" style="margin:16px 0">기기 저장소 접근을 확인해 주세요. 원본 데이터는 덮어쓰지 않았어요.</p><div class="notice warn">${esc(e.message)}</div><p class="small muted" style="margin-top:17px">Chrome·Edge의 일반 창(시크릿 창 아님)에서 열어 주세요. 문제가 계속되면 브라우저 데이터를 지우기 전에 개발자에게 확인해 주세요.</p></div>`;}}
  drag=window.HaruDrag.create({move:moveRecord,toast,announce:toast,disabled:()=>isLocalEditing()});
  cloud=window.HaruCloud.create({store,getData:()=>data,isDemo:()=>demo,isEditing:isLocalEditing,isDragging:()=>drag.active(),commit:change,switchScope,redraw:render,onStatus:updateCloudStatus,modal,toast});
  hub=window.HaruHubUI?.create({core:C,getData:()=>data,isDemo:()=>demo,cloud:()=>cloud,commit:change,redraw:render,modal,toast,close:()=>closeModal(true),download:downloadFile});
  media=window.HaruMedia.create({toast});
  life=window.HaruLifeUI.create({core:C,getData:()=>data,isDemo:()=>demo,selected:()=>selected,currentPage:()=>page,selectDate:date=>{if(!C.dateValid(date))throw Error('날짜를 확인해 주세요.');selected=date;month=date.slice(0,7);},showPage:p=>{if(!['calendar','life'].includes(p))throw Error('화면을 확인해 주세요.');page=p;},commit:change,redraw:render,modal,toast,close:(skip=true)=>closeModal(skip),cloud:()=>cloud,media,download:downloadFile,openDiary:seed=>openEditor('diary',null,seed)});
  gcal=window.HaruGcal.create({core:C,cloud,store,getData:()=>data,isDemo:()=>demo,isEditing:isLocalEditing,commit:change,redraw:render,modal,toast,close:()=>closeModal(true)});
  countdown=window.HaruCountdownUI?.create({core:C,getData:()=>data,isDemo:()=>demo,selected:()=>selected,commit:change,redraw:render,modal,toast,modalOpen:()=>!!modalType,close:skip=>closeModal(skip)});
  boot();
})();
