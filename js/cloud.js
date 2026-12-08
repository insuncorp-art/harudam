/* Harudam 1.2 account client. Uses Supabase's documented Auth HTTP API and PostgREST.
 * No password persistence; no secret/service_role keys; no third-party scripts.
 * Sync only runs while this app is open. Deployment/configuration is required.
 */
(function(root){'use strict';
  const S=root.HaruSync,C=root.HaruCore,esc=C.escapeHTML,clone=x=>JSON.parse(JSON.stringify(x));
  const qs=s=>document.querySelector(s);
  function validateConfig(raw){
    if(!raw?.supabaseUrl&&!raw?.publishableKey)return null;
    let url;try{url=new URL(raw.supabaseUrl);}catch(_){throw Error('클라우드 URL 설정이 올바르지 않아요.');}
    if(url.protocol!=='https:'||!/^[-a-z0-9]+\.supabase\.co$/.test(url.hostname)||url.port||url.username||url.password||!['','/'].includes(url.pathname)||url.search||url.hash)throw Error('프로젝트의 공식 HTTPS Supabase URL을 사용해 주세요.');
    const key=String(raw.publishableKey||'');let allowed=/^sb_publishable_[A-Za-z0-9_-]+$/.test(key);
    if(key.startsWith('eyJ')){try{let p=key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');p+='='.repeat((4-p.length%4)%4);allowed=JSON.parse(atob(p)).role==='anon';}catch(_){} }
    if(!allowed)throw Error('공개 publishable/anon 키만 사용할 수 있어요. secret 또는 service_role 키는 넣지 마세요.');
    let siteUrl='';if(raw.siteUrl){const u=new URL(raw.siteUrl);if((u.protocol!=='https:'&&u.hostname!=='localhost'&&u.hostname!=='127.0.0.1')||u.username||u.password||u.hash||u.search)throw Error('배포 웹 주소는 HTTPS를 사용해 주세요.');siteUrl=u.href;}
    const googleClientId=String(raw.googleClientId||'');if(googleClientId&&!/^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(googleClientId))throw Error('구글 OAuth 클라이언트 ID 형식이 올바르지 않아요.');
    return {supabaseUrl:url.origin,publishableKey:key,siteUrl,googleClientId};
  }
  function transport(config,fetcher){
    return async function(path,{method='GET',body,token}={}){
      if(!/^\/(auth\/v1\/|rest\/v1\/|functions\/v1\/(?:harudam-hub|harudam-transcribe|harudam-google)$)/.test(path))throw Error('허용하지 않는 서버 경로예요.');
      const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),path.startsWith('/functions/')?60000:20000);
      try{
        const headers={apikey:config.publishableKey,'Content-Type':'application/json','Accept':'application/json'};
        if(token)headers.Authorization='Bearer '+token;
        const response=await fetcher(config.supabaseUrl+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:abort.signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
        const text=await response.text();let value=null;try{value=text?JSON.parse(text):null;}catch(_){throw Error('서버 응답을 읽지 못했어요. 기존 기록은 유지됩니다.');}
        if(!response.ok){const messages={400:'입력 내용이나 인증코드를 확인해 주세요.',401:'로그인을 다시 확인해 주세요.',403:'접근 권한 또는 서버 보안 설정을 확인해 주세요.',404:'클라우드 테이블·함수 설정을 확인해 주세요.',409:'같은 기록이 변경됐어요. 다시 동기화해 주세요.',413:'한 기록의 크기가 서버 한도를 넘었어요.',422:'이메일·비밀번호 조건을 확인해 주세요.',429:'요청이 많아요. 잠시 후 다시 시도해 주세요.'};
          const code=value?.error_code||value?.code;
          const known={invalid_credentials:'이메일 또는 비밀번호를 확인해 주세요.',email_not_confirmed:'이메일의 가입 확인을 먼저 완료해 주세요.',refresh_token_not_found:'로그인이 만료됐어요. 같은 계정으로 다시 로그인해 주세요.',refresh_token_already_used:'다른 창의 로그인 상태와 충돌했어요. 다시 로그인해 주세요.',PGRST202:'서버의 동기화 함수를 먼저 설치해 주세요.',otp_expired:'인증코드가 만료됐거나 올바르지 않아요.'};
          const e=Error(known[code]||messages[response.status]||'서버 처리가 완료되지 않았어요. 기록은 기기에 남아 있어요.');e.status=response.status;e.code=code;throw e;}
        return value;
      }catch(e){if(e.name==='AbortError')throw Error('서버 연결 시간이 초과됐어요. 기기의 미전송 기록은 유지됩니다.');if(e instanceof TypeError)throw Error('인터넷 연결을 확인해 주세요. 기기의 미전송 기록은 유지됩니다.');throw e;}finally{clearTimeout(timeout);}
    };
  }
  root.HaruCloud={validateConfig,transport,create(ctx){
    let config=null,request=null,session=null,remember=false,busy=false,authBusy=false,timer=null,periodic=null,epoch=0,refreshing=null,ready=false,lastError='',setupError='',guestPending=null;
    const counts=()=>({pending:Object.keys(ctx.getData()._sync?.dirty||{}).length,conflicts:Object.keys(ctx.getData()._sync?.conflicts||{}).length});
    function status(){const n=counts();let text=ctx.isDemo()?'체험 · 동기화 안 함':!config?'클라우드 설정 필요':!session?'이 기기 기록':busy?'동기화 중':lastError?'동기화 확인 필요':n.conflicts?`충돌 ${n.conflicts}건 확인`:n.pending?`미전송 ${n.pending}건`:'동기화 완료';
      if(!ctx.isDemo()&&session&&!busy&&!lastError&&!n.pending&&!n.conflicts&&!ctx.getData()._sync?.lastSyncedAt)text='첫 동기화 대기';
      return {text,configured:!!config,ready,session:session?{id:session.user.id,email:session.user.email}:null,busy,error:lastError||setupError,...n,lastSyncedAt:ctx.getData()._sync?.lastSyncedAt||''};}
    function emit(){ctx.onStatus(status());}
    function allowed(){return !!session&&!!config&&!authBusy&&!ctx.isDemo()&&!ctx.isEditing()&&!ctx.isDragging()&&document.visibilityState!=='hidden';}
    function assertContext(owner,stamp){if(epoch!==stamp||session?.user.id!==owner||ctx.getData()._sync?.owner!==owner||ctx.isDemo()||ctx.isEditing()||ctx.isDragging()){const e=Error('화면 변경으로 동기화를 보류했어요.');e.paused=true;throw e;}}
    async function setSession(value,persist){
      if(!value||!S.ownerOK(value.user?.id)||typeof value.access_token!=='string'||typeof value.refresh_token!=='string'||!Number.isFinite(Number(value.expires_in||3600)))throw Error('인증 응답을 확인할 수 없어요.');
      const saved={access_token:value.access_token,refresh_token:value.refresh_token,expires_at:value.expires_at||Math.floor(Date.now()/1000)+Number(value.expires_in||3600),user:{id:value.user.id,email:String(value.user.email||'')}};
      if(persist)await ctx.store.sessionSave({project:config.supabaseUrl,session:saved});else await ctx.store.sessionSave(null);
      session=saved;remember=persist;return saved;
    }
    async function token(){
      if(!session)throw Error('먼저 로그인해 주세요.');
      if(session.expires_at>Math.floor(Date.now()/1000)+90)return session.access_token;
      if(!refreshing){const oldId=session.user.id,stamp=epoch;refreshing=request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:session.refresh_token}}).then(async value=>{if(epoch!==stamp||value.user?.id!==oldId)throw Error('로그인 상태가 바뀌었어요.');await setSession(value,remember);return session.access_token;}).finally(()=>{refreshing=null;});}
      return refreshing;
    }
    async function authRequest(path,opts={}){return request(path,{...opts,token:await token()});}
    async function init(){
      try{
        const raw=await root.fetch('cloud-config.json',{cache:'no-store',credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('클라우드 설정 파일(cloud-config.json)을 읽지 못했어요.');return r.json();});
        config=validateConfig(raw);if(config)request=transport(config,root.fetch.bind(root));
        if(config&&await finishGoogleLogin())return afterInit();
        const saved=await ctx.store.sessionLoad();
        if(config&&saved?.project===config.supabaseUrl&&S.ownerOK(saved.session?.user?.id)&&typeof saved.session.access_token==='string'&&typeof saved.session.refresh_token==='string'){
          session=saved.session;remember=true;await ctx.switchScope(session.user.id);
        }
      }catch(e){setupError=e.message;if(!session)session=null;}
      afterInit();
    }
    function afterInit(){
      ready=true;emit();schedule(1000);
      periodic=setInterval(()=>{if(allowed())sync().catch(()=>{});},15000);
      root.addEventListener('online',()=>schedule(300));document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')schedule(300);});
      // Implicit-flow tokens in the hash are never adopted silently (login-CSRF protection).
      if(location.hash.includes('access_token=')||location.hash.includes('error_description=')){history.replaceState(null,'',location.pathname+location.search);ctx.toast('로그인을 완료하지 못했어요. 계정 메뉴에서 다시 구글 로그인을 눌러 주세요.');}
    }
    /* Google sign-in through Supabase Auth (OAuth 2.0 + PKCE). No passwords are handled by Harudam. */
    const b64url=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    function redirectUrl(){return config.siteUrl||(location.origin+location.pathname);}
    async function googleLogin(persist){
      if(!config||ctx.isDemo())throw Error('체험을 종료하고 클라우드 설정을 완료해 주세요.');
      if(busy||authBusy)throw Error('다른 계정 작업이 진행 중이에요.');
      if(!root.crypto?.subtle)throw Error('보안 연결(HTTPS)에서 열어야 로그인할 수 있어요.');
      const verifier=b64url(crypto.getRandomValues(new Uint8Array(48)));
      const challenge=b64url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
      await ctx.store.localSet('pkce',{verifier,persist:!!persist,project:config.supabaseUrl,at:Date.now()});
      await ctx.flush?.();
      const q=new URLSearchParams({provider:'google',redirect_to:redirectUrl(),code_challenge:challenge,code_challenge_method:'s256'});
      location.assign(config.supabaseUrl+'/auth/v1/authorize?'+q.toString());
    }
    async function finishGoogleLogin(){
      const params=new URLSearchParams(location.search),code=params.get('code'),err=params.get('error_description')||params.get('error');
      if(!code&&!err)return false;
      if((params.get('state')||'').startsWith('gcal-'))return false; // Google Calendar consent → handled by HaruGcal
      const clean=()=>{params.delete('code');params.delete('error');params.delete('error_description');params.delete('error_code');params.delete('state');const q=params.toString();history.replaceState(null,'',location.pathname+(q?'?'+q:''));};
      const pending=await ctx.store.localGet('pkce');await ctx.store.localSet('pkce',null);clean();
      if(err){setupError='구글 로그인이 취소되었거나 실패했어요: '+err;ctx.toast(setupError);return false;}
      if(!pending||pending.project!==config.supabaseUrl||Date.now()-pending.at>15*60000){ctx.toast('로그인 요청이 만료됐어요. 다시 구글 로그인을 눌러 주세요.');return false;}
      authBusy=true;
      try{
        const value=await request('/auth/v1/token?grant_type=pkce',{method:'POST',body:{auth_code:code,code_verifier:pending.verifier}});
        await adopt(value,pending.persist);ctx.toast((value.user?.email||'구글 계정')+'으로 로그인했어요. 같은 계정의 다른 기기와 동기화합니다.');
        return true;
      }catch(e){setupError=e.message;ctx.toast('로그인 실패: '+e.message);return false;}
      finally{authBusy=false;}
    }
    async function adopt(value,persist){
      if(!S.ownerOK(value?.user?.id))throw Error('인증 응답을 확인할 수 없어요.');
      const saved=await ctx.store.sessionLoad();const previous=session||(saved?.session?.user?.id?saved.session:null);
      if(previous&&previous.user.id!==value.user.id){
        // Different account on this device: keep the old account's local copy; just switch spaces.
      }
      await ctx.switchScope(value.user.id);
      try{await setSession(value,persist);}catch(e){await ctx.switchScope('guest');throw e;}
      epoch++;lastError='';setupError='';emit();
    }
    function schedule(delay=1000){clearTimeout(timer);timer=setTimeout(()=>{if(allowed())sync().catch(()=>{});},delay);emit();}
    async function sync(){
      if(busy||!allowed())return;
      busy=true;lastError='';emit();const owner=session.user.id,stamp=epoch;
      try{
        // Validate/refresh authentication before requests; the server always enforces ownership.
        await token();assertContext(owner,stamp);
        const ids=Object.keys(ctx.getData()._sync.dirty);
        for(const id of ids){
          assertContext(owner,stamp);const op=S.operation(ctx.getData(),id);if(!op)continue;
          const result=await authRequest('/rest/v1/rpc/harudam_put_record',{method:'POST',body:{p_record_id:op.id,p_base_version:op.base,p_payload:op.payload,p_purged:op.purged,p_mutation_id:op.token}});
          assertContext(owner,stamp);await ctx.commit(next=>S.ack(next,op,result),{remote:true,owner});
        }
        let after='',pages=0,changed=false;
        while(true){
          assertContext(owner,stamp);if(++pages>501)throw Error('동기화 기록 수가 지원 범위를 넘었어요.');
          const path='/rest/v1/harudam_records?select=record_id,version&user_id=eq.'+encodeURIComponent(owner)+'&order=record_id.asc&limit=200'+(after?'&record_id=gt.'+encodeURIComponent(after):'');
          const meta=await authRequest(path);if(!Array.isArray(meta))throw Error('서버 목록 형식이 올바르지 않아요.');
          for(const item of meta){
            assertContext(owner,stamp);if(!S.recordOK(item.record_id)||!Number.isInteger(item.version)||item.version<1)throw Error('서버 기록 버전이 올바르지 않아요.');
            const local=ctx.getData()._sync;
            if(item.version<=(local.revisions[item.record_id]||0))continue;
            if(local.conflicts[item.record_id]?.remote?.version===item.version)continue;
            const rows=await authRequest('/rest/v1/harudam_records?select=*&user_id=eq.'+encodeURIComponent(owner)+'&record_id=eq.'+encodeURIComponent(item.record_id)+'&limit=1');
            assertContext(owner,stamp);if(!Array.isArray(rows)||rows.length!==1)continue;
            await ctx.commit(next=>{changed=S.pull(next,rows[0])||changed;},{remote:true,owner});
          }
          if(meta.length<200)break;const last=meta[meta.length-1].record_id;if(last===after)throw Error('서버 페이지가 반복됐어요.');after=last;
        }
        assertContext(owner,stamp);
        if(!counts().pending&&!counts().conflicts)await ctx.commit(next=>{next._sync.lastSyncedAt=new Date().toISOString();},{remote:true,owner});
        if(changed)ctx.redraw();
      }catch(e){if(!e.paused)lastError=e.message;}
      finally{busy=false;emit();if(session&&!lastError&&counts().pending>counts().conflicts)schedule(1500);}
    }
    async function logout(clearCache=true){
      if(busy||authBusy)throw Error('동기화·계정 작업이 끝난 뒤 다시 눌러 주세요.');
      if(counts().pending||counts().conflicts)throw Error('미전송 또는 충돌 기록이 있어요. 동기화를 완료하고 다시 로그아웃해 주세요.');
      const old=session;if(!old)return;authBusy=true;try{
      // Failure to revoke on the server is reported; local token removal still happens.
      let remoteOK=true;try{await authRequest('/auth/v1/logout?scope=local',{method:'POST'});}catch(_){remoteOK=false;}
      await ctx.store.sessionSave(null);session=null;remember=false;epoch++;clearTimeout(timer);
      await ctx.switchScope('guest');if(clearCache)await ctx.store.removeAccount(old.user.id);
      lastError='';emit();ctx.toast(remoteOK?'로그아웃하고 이 기기의 계정 기록 사본을 지웠어요.':'이 기기에서 로그아웃했어요. 서버 세션 만료 처리는 확인하지 못했어요.');}finally{authBusy=false;}
    }
    const privacy='<div class="notice">구글 로그인은 구글과 Supabase 인증 서버가 처리하고(하루담은 비밀번호를 받지 않아요), 확정한 일기·사진·가계부·일정·월 예산은 계정 서버에 저장합니다. 미확인 카드 알림과 OS 권한은 전송하지 않습니다. 서버 저장은 종단간 암호화가 아니므로 운영자가 데이터에 접근할 수 있습니다.</div>';
    function launchHTML(){const s=status();return `<section class="card settings-card account-card"><div class="eyebrow">ONE ACCOUNT, EVERY DEVICE</div><h2>어느 기기에서나 나의 하루</h2><p class="small muted">PC에서 정리하고, 스마트폰에서 이어 쓰세요.</p><div class="account-state" data-sync-summary>${esc(s.text)}</div><button class="btn wide" data-action="account-open">${s.session?'계정 · 동기화 관리':'구글 계정으로 로그인'}</button><p class="field-hint">${config?'구글 계정으로 로그인 · 앱이 열려 있을 때 동기화':'cloud-config.json 설정 전입니다. 설치 가이드대로 설정하면 로그인할 수 있어요.'}</p><button class="text-btn" data-action="app-install">PC·휴대폰에 앱 설치</button></section>`;}
    function open(){
      const s=status();
      if(ctx.isDemo()){ctx.modal('체험 모드의 계정 기능','<div class="notice">가상 기록은 서버로 보내지 않습니다. 체험을 종료하면 계정 메뉴를 사용할 수 있어요.</div>', '<button class="btn" data-action="close-modal">확인</button>',true,'account');return;}
      if(!config){ctx.modal('계정 연동 · 서비스 설정 필요',`<div class="cloud-hero">☁<h3>같은 계정으로 이어 쓰는 하루</h3></div><p>아직 cloud-config.json에 서버 주소가 설정되지 않았어요.</p><div class="notice warn">설치 가이드의 순서대로 Supabase 프로젝트에 supabase/schema.sql을 실행하고, 구글 로그인을 켠 뒤 cloud-config.json을 채워 HTTPS 주소(GitHub Pages)에 올려 주세요.</div><p class="small muted">그전에도 날짜 드래그, 일기·가계부, 검색과 수동 백업은 기기 안에서 이용할 수 있습니다.</p>${s.error?'<p class="inline-error">'+esc(s.error)+'</p>':''}`, '<button class="btn" data-action="close-modal">확인</button>',true,'account');return;}
      if(session){
        ctx.modal('내 계정 · 기기 간 동기화',`<div class="account-identity"><span class="account-avatar">${esc((session.user.email||'나').slice(0,1).toUpperCase())}</span><div><strong>${esc(session.user.email)}</strong><p class="small muted">${remember?'이 기기에 로그인 유지 중':'이번 실행 동안만 로그인'}</p></div></div><div class="account-state" data-sync-summary>${esc(s.text)}</div><p class="small muted" data-sync-detail>${s.lastSyncedAt?'최근 완료: '+esc(new Date(s.lastSyncedAt).toLocaleString('ko-KR')):'아직 완료한 동기화가 없어요.'}</p><div class="stack"><button class="btn wide" data-action="account-sync">지금 동기화</button><button class="btn outline wide" data-action="account-conflicts">동시 수정 확인 (${s.conflicts}건)</button><button class="btn outline wide" data-action="account-import-ask">이 기기의 로그인 전 기록 가져오기</button>${s.error?'<div class="inline-error">'+esc(s.error)+'</div><button class="btn outline" data-action="account-reauth">같은 계정으로 로그인 재확인</button>':''}</div>${privacy}<p class="field-hint">기기 변경 전 ‘동기화 완료’를 확인하세요. 앱이 닫혀 있거나 인터넷이 없으면 다른 기기로 아직 전송되지 않을 수 있습니다. 동기화는 백업을 대체하지 않습니다.</p>`,`<button class="btn outline" data-action="account-logout-ask">로그아웃</button><button class="btn" data-action="close-modal">닫기</button>`,false,'account');return;
      }
      authForm(false);
    }
    function authForm(reauth){ctx.modal(reauth?'로그인 재확인':'구글 계정으로 로그인',`<div class="cloud-hero">☁<h3>하나의 구글 계정으로 PC·휴대폰 연결</h3></div><p class="small muted">PC와 휴대폰에서 <strong>같은 구글 계정</strong>으로 로그인하면 일기·가계부·일정·메모가 자동으로 맞춰집니다.</p><label class="toggle-row" style="margin-top:14px"><input id="account-remember" type="checkbox" checked>이 기기에서 로그인 유지</label><p class="field-hint">공용 PC에서는 체크를 해제하세요.</p>${privacy}<label class="toggle-row" style="margin-top:14px"><input id="account-consent" type="checkbox">위 처리 범위를 확인했고 내 구글 계정으로 로그인합니다.</label>`,`<button class="btn" data-action="account-google">구글 계정으로 로그인</button>`,true,'account');}
    function conflicts(){const items=Object.entries(ctx.getData()._sync?.conflicts||{}),local=S.records(ctx.getData());const desc=p=>{
        if(!p)return '영구 삭제된 기록';
        if(!p.type)return '월 예산 '+Number(p.amount||0).toLocaleString('ko-KR')+'원';
        const detail={종류:{diary:'일기',event:'일정',income:'수입',expense:'지출'}[p.type],날짜:p.date,제목:p.title,내용:p.body||'',상태:p.deletedAt?'휴지통':'일반 기록'};
        if(['income','expense'].includes(p.type))Object.assign(detail,{금액:p.amount,분류:p.category,결제수단:p.payment});
        if(p.type==='event')Object.assign(detail,{시각:p.time,완료:p.done?'예':'아니요'});
        if(p.type==='diary')Object.assign(detail,{감정:p.mood,태그:p.tags,즐겨찾기:p.favorite?'예':'아니요',사진수:p.photos?.length||0});
        return esc(p.title)+'<br><small>'+esc(p.date)+(p.amount?' · '+Number(p.amount).toLocaleString('ko-KR')+'원':'')+(p.deletedAt?' · 휴지통':'')+'</small><details class="conflict-detail"><summary>변경 내용 자세히 보기</summary><pre>'+esc(JSON.stringify(detail,null,2))+'</pre>'+(p.photos||[]).map(src=>'<img src="'+esc(src)+'" alt="이 버전의 일기 사진">').join('')+'</details>';
      };
      ctx.modal('동시 수정 확인',items.length?'<p class="small muted">동일 기록을 다른 기기에서도 수정했습니다. 자동 덮어쓰기나 가계부 중복 생성 대신 사용할 내용을 선택하세요.</p>'+items.map(([id,c])=>`<section class="conflict-card"><div><span class="pill">이 기기 변경</span><p>${desc(local.get(id))}</p></div><div><span class="pill">서버에 저장된 변경</span><p>${desc(c.remote?.purged?null:c.remote?.payload)}</p></div><div class="flex"><button class="btn outline" data-action="account-resolve" data-id="${esc(id)}" data-choice="local">이 기기 내용 사용</button><button class="btn" data-action="account-resolve" data-id="${esc(id)}" data-choice="remote">서버 내용 사용</button></div></section>`).join(''):'<p>확인할 동시 수정이 없어요.</p>','<button class="btn" data-action="account-open">계정으로</button>',false,'account-conflicts');}
    async function dispatch(action,d){
      if(action==='account-open'){open();return;}
      if(action==='account-reauth'){authForm(true);return;}
      if(action==='account-google'){if(!qs('#account-consent')?.checked)throw Error('개인정보 처리 범위를 확인해 주세요.');await googleLogin(!!qs('#account-remember')?.checked);return;}
      if(action==='account-sync'){await sync();open();return;}
      if(action==='account-conflicts'){conflicts();return;}
      if(action==='account-resolve'){await ctx.commit(next=>S.resolve(next,d.id,d.choice),{remote:true,owner:session.user.id});ctx.redraw();conflicts();schedule(100);return;}
      if(action==='account-import-ask'){
        guestPending=await ctx.store.readGuest();const guest=guestPending?C.validate(guestPending):C.fresh();guestPending=guest;
        ctx.modal('로그인 전 기록 가져오기',`<p>이 기기에 로그인 전에 저장한 <strong>${guest.entries.length}개</strong> 기록을 <strong>${esc(session.user.email)}</strong> 계정으로 복사합니다.</p><div class="notice warn">일기·사진·가계부·일정이 서버에 업로드됩니다. 다른 사람의 기록은 가져오지 마세요. 원래 기기 기록은 삭제하지 않습니다. 같은 ID는 수정 시각이 더 최근인 내용을 병합합니다.</div>`,'<button class="btn outline" data-action="account-open">취소</button><button class="btn" data-action="account-import-confirm">내 기록을 계정으로 복사</button>',true,'account');return;
      }
      if(action==='account-import-confirm'){if(!guestPending)throw Error('가져올 기록을 다시 확인해 주세요.');const incoming=guestPending;guestPending=null;await ctx.commit(next=>{const merged=C.merge(next,incoming);Object.assign(next,merged.state);});ctx.redraw();open();schedule(50);return;}
      if(action==='account-logout-ask'){ctx.modal('로그아웃할까요?','<p>이 기기의 로그인 정보와 이 계정의 로컬 기록 사본을 지웁니다. 서버 기록과 로그인 전 기록은 유지됩니다.</p><div class="notice">미전송·충돌 기록이 있으면 데이터 손실 방지를 위해 로그아웃을 보류합니다. 동기화 완료 후 진행해 주세요.</div>','<button class="btn outline" data-action="account-open">취소</button><button class="btn danger" data-action="account-logout">로그아웃 · 로컬 사본 삭제</button>',true,'account');return;}
      if(action==='account-logout'){await logout();open();return;}
    }
    async function transcribeAudio(audio,consent){
      if(!config||!session||ctx.isDemo()||root.HARUDAM_PREVIEW)throw Error('실제 서버를 설정하고 로그인해야 녹음을 변환할 수 있어요.');
      if(consent!==true)throw Error('녹음의 외부 전송에 동의가 필요해요.');
      const safe=root.HaruLife.audio(audio);if(!safe)throw Error('변환할 녹음이 없습니다.');
      const owner=session.user.id,stamp=epoch,bearer=await token();
      if(epoch!==stamp||session?.user.id!==owner||ctx.getData()._sync?.owner!==owner||ctx.isDemo())throw Error('계정 상태가 바뀌어 전송을 중지했어요.');
      const out=await request('/functions/v1/harudam-transcribe',{method:'POST',token:bearer,body:{audio:safe,consent:true}});
      if(epoch!==stamp||session?.user.id!==owner||ctx.getData()._sync?.owner!==owner||ctx.isDemo())throw Error('계정 상태가 바뀌어 결과를 적용하지 않았어요.');
      if(typeof out?.text!=='string'||out.text.length>30000)throw Error('전사 응답 형식이 올바르지 않아요.');return {text:out.text};
    }
    async function googleRequest(action,args={}){
      if(!config||!session||ctx.isDemo())throw Error('구글 계정으로 로그인해야 캘린더를 연결할 수 있어요.');
      const owner=session.user.id,stamp=epoch,bearer=await token();
      const out=await request('/functions/v1/harudam-google',{method:'POST',token:bearer,body:{action,...args}});
      if(epoch!==stamp||session?.user.id!==owner)throw Error('계정이 바뀌어 응답을 폐기했어요.');
      if(out?.error){const e=Error(out.error);e.reconnect=!!out.reconnect;throw e;}
      return out;
    }
    async function hubRequest(action,args={},edge=false){
      if(!config||!session||ctx.isDemo())throw Error('실제 계정 서버 설정 후 로그인해 주세요. 체험판은 외부로 전송하지 않습니다.');
      const owner=session.user.id,stamp=epoch,bearer=await token();
      const out=await request(edge?'/functions/v1/harudam-hub':'/rest/v1/rpc/harudam_hub',{method:'POST',token:bearer,body:edge?{action,args}:{p_action:action,p_args:args}});
      if(epoch!==stamp||session?.user.id!==owner||ctx.isDemo())throw Error('계정이 바뀌어 응답을 폐기했습니다.');
      if(out?.error)throw Error(out.error);return out;
    }
    return {googleRequest,config:()=>config,session:()=>session?{id:session.user.id,email:session.user.email}:null,transcribeAudio,hubRequest,init,status,launchHTML,open,dispatch,sync,schedule,googleLogin,logout,isBusy:()=>busy,isAccountBusy:()=>authBusy,prepare:(before,next)=>S.prepare(before,next),afterChange:()=>schedule(),dispose(){clearInterval(periodic);clearTimeout(timer);}};
  }};
})(typeof globalThis!=='undefined'?globalThis:this);
