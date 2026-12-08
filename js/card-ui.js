/* UI for optional card notifications. Android bridge required for real capture. */
(function(root){'use strict';
  root.HaruCardUI={create:function(o){
    const P=root.HaruCardParser,C=o.core,h=C.escapeHTML,$=s=>document.querySelector(s);
    let nativeItems=[],manualItems=[],state={},reviewing=null,busy=false;
    const ready=()=>o.native&&!o.isDemo()&&typeof root.HaruNative?.cardStatus==='function';
    const items=()=>ready()?nativeItems:manualItems;
    function json(name){const x=JSON.parse(root.HaruNative[name]());if(x?.error)throw Error(x.error);return x;}
    function ok(name,...args){const s=root.HaruNative[name](...args);if(s!=='OK')throw Error(s||'처리하지 못했어요.');}
    function button(action,text,extra='',style='outline'){return `<button class="btn ${style}" data-action="${action}" ${extra}>${text}</button>`;}
    function amount(n){return n?Number(n).toLocaleString('ko-KR')+'원':'금액 확인 필요';}
    function recorded(id){return o.getData().entries.some(e=>e.id===P.entryId(id));}
    function show(title,body,footer,kind){o.openModal(title,body,footer,false,kind||'cards');}
    function row(item){const p=P.parse(item),done=recorded(item.id),same=P.duplicates(o.getData().entries,p).length;
      const badge=done?'이미 반영됨':p.status==='cancel'?'취소·환불':p.status==='foreign'?'외화 확인':same?'중복 가능':p.status==='ignore'?'제외 대상':'확인 대기';
      return `<article class="card-notification"><div class="between"><span class="pill">${badge}</span><span class="small muted">${h(p.label)}</span></div><h3>${h(p.merchant||'가맹점 확인 필요')}</h3><div class="between"><strong>${amount(p.amount)}</strong><span class="small muted">${h(p.date||P.isoKorea(item.postedAt))}</span></div><p class="small muted">${h(p.reason)}</p><div class="card-actions">${!done?button('card-review','내용 확인',`data-id="${h(item.id)}"`,''):''}${button('card-dismiss','후보에서 제외',`data-id="${h(item.id)}"`)}</div></article>`;
    }
    function open(){
      reviewing=null;
      if(ready()){state=json('cardStatus');nativeItems=json('cardPending');}
      const status=ready()?(state.enabled?(state.hasAccess?(state.listenerConnected?'수집 연결됨':'연결 대기 · 상태 확인 필요'):'알림 접근 허용 필요'):'수집 꺼짐'):'브라우저·체험 모드';
      const warning=ready()?`<p class="small muted">대기 알림 최대 250개 · 30일 기준 정리 · 승인 전에는 가계부 합계에 반영하지 않아요.</p>${state.errorCount||state.overflowCount||state.expiredCount?`<div class="notice warn">누적 상태: 저장 오류 ${state.errorCount||0}회 · 보관함 가득 참 ${state.overflowCount||0}회 · 기간 만료 ${state.expiredCount||0}건. 누락 여부는 카드사 내역과 대조해 주세요.</div>`:''}`:'<div class="notice warn">실제 카드 앱에는 연결되지 않았어요. 아래에서는 알림 문구 해석과 확인·저장 흐름만 시험할 수 있어요. 붙여넣은 원문은 이 화면의 메모리에만 두며, 확인해 저장한 거래는 현재 가계부에 추가돼요.</div>';
      let body=`<section class="card-sync-summary"><div class="eyebrow">CARD NOTIFICATION INBOX</div><h3>카드 사용, 확인하고 담아요.</h3><p>결제 알림 → 내용 확인 → 가계부 저장</p><span class="pill">${h(status)}</span></section>${warning}<div class="card-actions">`;
      if(ready())body+=button('card-config','연결 앱 선택·변경')+button('card-refresh','새로고침')+(state.enabled?button('card-pause','수집 중지'):'' )+(state.packages?.length?button('card-permission','알림 접근 설정'):'');
      else body+=button('card-paste','알림 문구 붙여넣기')+button('card-sample','가상 알림으로 연습');
      body+=`</div><div class="between" style="margin:20px 0 10px"><h3>확인할 알림 ${items().length}개</h3>${items().length?`<button class="text-btn" data-action="card-clear-ask">후보 모두 비우기</button>`:''}</div>${items().length?items().map(row).join(''):'<div class="card-empty">확인 대기 중인 알림이 없어요.<br>실제 수집에는 안드로이드 앱 설치와 권한 허용이 필요해요.</div>'}<div class="notice" style="margin-top:18px">카드사 서버·은행 잔액을 조회하지 않아요. 연결 이전 내역, 수신하지 못한 알림, 시스템이 가린 내용은 가져오지 못해요. 취소·환불과 외화는 자동 반영하지 않아요.</div>`;
      show('카드 알림 연동',body,button('close-modal','닫기'));
    }
    function configure(){
      if(!ready())throw Error('실제 연결 설정은 안드로이드 앱에서만 가능해요.');
      state=json('cardStatus');const apps=json('cardApps');
      show('연결할 카드 앱 선택',`<div class="notice warn"><strong>알림 접근 권한과 개인정보 안내</strong><br><br>Android의 알림 접근 권한은 카드 알림만 읽도록 제한된 권한이 아니에요. 권한을 허용하면 시스템이 다른 앱 알림도 전달할 수 있어요. 하루담 코드는 선택한 앱인지 먼저 검사한 후, 결제 관련 알림의 제목·본문·수신 시각과 앱 이름만 처리해요.<br><br>앱이 닫혀 있어도 수집될 수 있어요. 후보 원문은 기기 내부에 암호화해 최대 250개 보관하며 서버로 보내지 않아요. 30일이 지난 후보는 다음 수집·조회 때 정리해요. 인증번호·광고로 감지한 문구는 제외하지만 모든 형식의 탐지를 보장하지 않아요. 수집 중지와 권한 철회는 언제든 가능해요.</div><p class="small muted" style="margin:16px 0">본인이 사용하는 <strong>카드사 앱만</strong> 1~10개 선택하세요. 아래 앱 목록은 기기에서 조회되며 서버로 보내지 않아요. 카드사별 호환성이 검증된 목록은 아니에요.</p><label class="field-label" for="card-app-query">앱 검색</label><input id="card-app-query" placeholder="카드 앱 이름 입력" autocomplete="off"><div class="card-app-list">${apps.map(a=>`<label class="card-app-option" data-search="${h((a.label+' '+a.packageName).toLocaleLowerCase('ko-KR'))}"><input type="checkbox" class="card-app-check" value="${h(a.packageName)}" ${(state.packages||[]).includes(a.packageName)?'checked':''}><span><strong>${h(a.label)}</strong><small>${h(a.packageName)}</small></span></label>`).join('')}</div><label class="card-check"><input type="checkbox" id="card-consent"><span>수집 범위·기기 내 보관·백그라운드 동작을 확인했으며, 선택 앱의 결제 알림 처리를 허용합니다.</span></label>`,button('card-sync','돌아가기')+button('card-config-save','동의하고 수집 설정 저장','',''),'card-config');
    }
    function paste(){show('알림 문구 해석 시험',`<div class="notice">개인정보는 가린 뒤 붙여넣으세요. 원문은 서버로 전송하지 않아요. 브라우저에서 실제 기록을 저장하면 가계부 저장 자체는 암호화되지 않아요.</div><label class="field-label" style="margin-top:16px" for="card-paste-text">카드 결제 알림 한 건</label><textarea id="card-paste-text" maxlength="8192" rows="8" placeholder="[카드사] 승인\n12,000원\n가맹점: 하루식당"></textarea>`,button('card-sync','취소')+button('card-parse','해석하기','',''),'card-paste');}
    function addManual(text,sample){
      const item={id:'manual-'+C.uid(),label:sample?'가상 예시 카드':'직접 붙여넣기',packageName:'manual',postedAt:Date.now(),text,sample:!!sample};
      const p=P.parse(item);if(p.status==='ignore')throw Error(p.reason);
      item.text=p.text;manualItems.unshift(item);if(manualItems.length>250)manualItems.pop();open();
    }
    function review(id){
      const item=items().find(x=>x.id===id);if(!item)throw Error('알림 목록을 새로 확인해 주세요.');
      if(recorded(id))throw Error('이미 가계부 또는 휴지통에 반영한 알림이에요.');
      const p=P.parse(item);reviewing={item,p};
      let body=`<span class="pill">${h(p.label)}</span><p class="small muted" style="margin:12px 0">${h(p.reason)}</p><details class="card-raw"><summary>기기에서 읽은 알림 문구 보기</summary><pre>${h(p.text||p.reason)}</pre></details>`;
      if(['cancel','foreign','ignore'].includes(p.status)){
        body+='<div class="notice warn" style="margin-top:18px">이 후보는 새 지출·수입으로 저장하지 않아요. 취소·부분취소는 원래 거래와 금액을 대조해 기존 기록을 직접 수정하세요. 외화는 카드사 원화 매입금액 확인 후 직접 입력하세요.</div>';
        show('자동 반영하지 않는 알림',body,button('card-sync','돌아가기')+button('card-find-original','기존 가계부 찾기','',''),'card-review');return;
      }
      const dup=P.duplicates(o.getData().entries,p);
      if(item.sample)body+='<div class="notice warn" style="margin-top:16px">가상 예시입니다. 저장하면 현재 가계부에 예시 지출이 추가됩니다.</div>';
      if(p.warnings.length)body+=`<div class="notice" style="margin-top:16px">${p.warnings.map(h).join('<br>')}</div>`;
      body+=`<div class="row" style="margin-top:18px"><div class="form-group"><label for="card-amount">승인 총액 · 원</label><input id="card-amount" inputmode="numeric" maxlength="17" value="${p.amount||''}"></div><div class="form-group"><label for="card-date">결제일</label><input id="card-date" type="date" min="1900-01-01" max="2100-12-31" value="${h(p.date)}"></div></div><div class="form-group"><label for="card-merchant">사용처</label><input id="card-merchant" maxlength="160" value="${h(p.merchant)}" placeholder="사용처를 확인해 입력하세요"></div><div class="form-group"><label for="card-category">분류 · 제안이 틀리면 변경하세요</label><select id="card-category">${C.CATEGORIES.expense.map(c=>`<option ${c===p.category?'selected':''}>${h(c)}</option>`).join('')}</select></div><div id="card-duplicate-message" class="notice ${dup.length?'warn':''}">${dup.length?`같은 날 같은 금액의 지출 ${dup.length}건이 있어요. 중복 여부를 확인하세요.`:'다른 카드·결제 앱 알림과 중복될 수 있어요. 기존 가계부도 확인해 주세요.'}</div><label class="card-check"><input id="card-review-confirm" type="checkbox"><span>금액·결제일·사용처를 확인했습니다.${item.sample?' 가상 거래가 추가되는 점을 이해했습니다.':''}</span></label><label class="card-check"><input id="card-duplicate-confirm" type="checkbox"><span>같은 결제의 중복 알림이 아니라 새로 기록할 거래임을 확인했습니다.</span></label><p class="small muted">결제수단은 카드로 저장돼요. 원문 전체는 가계부·전체 백업에 옮기지 않아요. 이 확인 화면은 임시저장하지 않아요.</p>`;
      show('카드 지출 확인',body,button('card-sync','나중에 확인')+button('card-approve','확인한 지출 저장','',''),'card-review');
    }
    async function approve(){
      if(busy)return;if(!reviewing)throw Error('알림을 다시 선택해 주세요.');
      const {item,p}=reviewing;if(!['purchase','review'].includes(p.status))throw Error('이 알림은 자동 반영할 수 없어요.');
      if(!$('#card-review-confirm')?.checked||!$('#card-duplicate-confirm')?.checked)throw Error('금액·날짜·사용처와 중복 여부를 모두 확인해 주세요.');
      const n=C.amountInput($('#card-amount').value,false),date=$('#card-date').value,title=$('#card-merchant').value.trim();
      if(!C.dateValid(date)||!title)throw Error('올바른 날짜와 사용처를 입력해 주세요.');
      const entry=C.entry({id:P.entryId(item.id),type:'expense',date,title,amount:n,payment:'카드',category:$('#card-category').value,
        body:`카드 알림 확인 입력\n출처: ${p.label}\n알림 수신일(한국시간): ${P.isoKorea(item.postedAt)}${p.installmentMonths?'\n할부 '+p.installmentMonths+'개월 · 승인 총액을 1회 기록':''}${item.sample?'\n가상의 시험 거래':''}`,
        cardSource:{notificationId:item.id,packageName:item.packageName,label:p.label,postedAt:item.postedAt,parserVersion:P.VERSION}});
      busy=true;const b=$('[data-action="card-approve"]');if(b)b.disabled=true;
      try{
        // Commit first. Deterministic ID prevents duplication after an interrupted acknowledgement.
        await o.commit(next=>{if(next.entries.some(x=>x.id===entry.id))throw Error('이미 저장된 알림이에요.');next.entries.push(entry);C.validate(next);});
        let ackError='';
        if(ready()){try{ok('cardAcknowledge',item.id);}catch(e){ackError=' 가계부는 저장했지만 알림 후보 정리에 실패했어요. 새로고침해 확인하세요.';}}
        else manualItems=manualItems.filter(x=>x.id!==item.id);
        o.redraw();open();o.toast('확인한 지출을 저장했어요.'+ackError);
      }finally{busy=false;if(b&&document.contains(b))b.disabled=false;}
    }
    async function dispatch(action,d){
      switch(action){
        case 'card-sync':case 'card-refresh':open();break;
        case 'card-config':configure();break;
        case 'card-paste':paste();break;
        case 'card-parse':addManual($('#card-paste-text').value,false);break;
        case 'card-sample':{const date=P.isoKorea(Date.now());addManual(`[예시카드] 승인\n12,000원 일시불\n${date} 12:30\n가맹점: [예시] 하루식당\n누적 120,000원`,true);break;}
        case 'card-config-save':{
          if(!$('#card-consent')?.checked)throw Error('알림 처리 안내를 확인하고 동의해 주세요.');
          const packages=Array.from(document.querySelectorAll('.card-app-check:checked')).map(e=>e.value);
          if(packages.length<1||packages.length>10)throw Error('카드 앱을 1~10개 선택해 주세요.');
          ok('cardConfigure',JSON.stringify({enabled:true,packages,consent:true}));open();o.toast('설정했어요. Android 알림 접근도 직접 허용해야 수집돼요.');break;
        }
        case 'card-permission':if(ready())root.HaruNative.cardAccessSettings();break;
        case 'card-pause':ok('cardConfigure',JSON.stringify({enabled:false}));open();o.toast('새 알림 수집을 중지했어요. OS 권한 철회는 알림 접근 설정에서 해주세요.');break;
        case 'card-review':review(d.id);break;
        case 'card-approve':await approve();break;
        case 'card-dismiss':if(ready())ok('cardAcknowledge',d.id);else manualItems=manualItems.filter(x=>x.id!==d.id);open();o.toast('후보만 제외했어요. 가계부는 변경하지 않았어요.');break;
        case 'card-clear-ask':show('대기 알림 후보를 비울까요?','<p>미확인 알림 내용을 지우면 되돌릴 수 없어요. 이미 저장한 가계부와 수집 설정은 그대로예요.</p>',button('card-sync','취소')+button('card-clear','후보 모두 비우기','','danger'),'card-confirm');break;
        case 'card-clear':if(ready())ok('cardClearPending');else manualItems=[];open();break;
        case 'card-find-original':{const q=reviewing?.p?.merchant||'';await o.search(q);break;}
      }
    }
    document.addEventListener('input',e=>{if(['card-amount','card-date'].includes(e.target.id)&&$('#card-duplicate-message')){
      let count=0;try{count=P.duplicates(o.getData().entries,{amount:C.amountInput($('#card-amount').value,false),date:$('#card-date').value}).length;}catch(ignored){}
      const msg=$('#card-duplicate-message');msg.className='notice'+(count?' warn':'');msg.textContent=count?`같은 날 같은 금액의 지출 ${count}건이 있어요. 중복 여부를 확인하세요.`:'다른 카드·결제 앱 알림과 중복될 수 있어요. 기존 가계부도 확인해 주세요.';
      if($('#card-review-confirm'))$('#card-review-confirm').checked=false;
      if($('#card-duplicate-confirm'))$('#card-duplicate-confirm').checked=false;
    }if(e.target.id==='card-app-query'){const q=e.target.value.toLocaleLowerCase('ko-KR');document.querySelectorAll('.card-app-option').forEach(x=>x.hidden=!x.dataset.search.includes(q));}});
    return {dispatch,open};
  }};
})(window);
