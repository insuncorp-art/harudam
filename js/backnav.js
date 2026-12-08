/* 안드로이드 뒤로 가기: 열린 창 닫기 → 달력으로 → 앱 종료 순서로 동작합니다. */
(function(){'use strict';
  if(!window.history?.pushState)return;
  const guard=()=>history.pushState({harudamGuard:true},'');
  if(!history.state?.harudamGuard)guard();
  window.addEventListener('popstate',()=>{
    let handled=false;try{handled=!!window.Haru?.handleBack();}catch(_){}
    if(handled)guard();else history.back();
  });
})();
