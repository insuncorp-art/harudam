/* Pointer-based date movement. Mouse: move past a threshold; touch/pen: long press.
   Only records originating inside this document may be moved; outside drops are ignored. */
(function(root){'use strict';root.HaruDrag={create(ctx){
  let pointer=null,ghost=null,hold=null,target=null,suppressUntil=0,raf=0;
  const dropAt=(x,y)=>document.elementFromPoint(x,y)?.closest('[data-drop-date]');
  function highlight(el){if(target!==el){target?.classList.remove('drop-target');target=el;target?.classList.add('drop-target');}}
  function clean(){
    clearTimeout(hold);hold=null;cancelAnimationFrame(raf);highlight(null);ghost?.remove();ghost=null;
    document.getElementById('harudam-side-tabs').classList.remove('is-dragging');
    const prior=pointer;pointer=null;
    if(prior){try{if(prior.item.hasPointerCapture(prior.pointer))prior.item.releasePointerCapture(prior.pointer);}catch(_){}}
  }
  function perform(id,date){clean();suppressUntil=Date.now()+500;if(date)ctx.move(id,date).catch(e=>ctx.toast(e.message));}
  function scrollFrame(){
    if(!pointer?.active)return;
    const y=pointer.y,edge=65,dy=y<edge?-8:y>innerHeight-edge?8:0;
    if(dy)window.scrollBy(0,dy);
    highlight(dropAt(pointer.x,pointer.y));raf=requestAnimationFrame(scrollFrame);
  }
  function start(){
    if(!pointer||pointer.active)return;
    pointer.active=true;suppressUntil=Date.now()+500;
    ghost=document.createElement('div');ghost.className='drag-ghost';
    ghost.textContent=pointer.item.dataset.dragLabel||pointer.item.textContent.slice(0,70);
    document.getElementById('harudam-side-tabs').append(ghost);document.getElementById('harudam-side-tabs').classList.add('is-dragging');
    ghost.style.transform=`translate(${pointer.x+12}px,${pointer.y-28}px)`;
    try{pointer.item.setPointerCapture(pointer.pointer);}catch(_){}
    highlight(dropAt(pointer.x,pointer.y));raf=requestAnimationFrame(scrollFrame);
    ctx.announce('옮길 날짜 위에서 손을 떼세요.');
  }
  document.addEventListener('pointerdown',e=>{
    if(e.button!==0||e.isPrimary===false||ctx.disabled())return;
    const item=e.target.closest('[data-drag-id]');if(!item)return;
    if(e.pointerType!=='mouse'&&!e.target.closest('.cal-record,.drag-handle'))return;
    clean();pointer={id:item.dataset.dragId,pointer:e.pointerId,kind:e.pointerType,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,item,active:false};
    if(e.pointerType!=='mouse')hold=setTimeout(start,320);
  });
  // Prevent native image/text dragging from stealing the pointer sequence.
  document.addEventListener('dragstart',e=>{if(e.target.closest('[data-drag-id]'))e.preventDefault();});
  document.addEventListener('pointermove',e=>{
    if(!pointer||pointer.pointer!==e.pointerId)return;
    pointer.x=e.clientX;pointer.y=e.clientY;
    if(!pointer.active){
      const distance=Math.hypot(e.clientX-pointer.startX,e.clientY-pointer.startY);
      if(pointer.kind==='mouse'){if(distance>=6)start();}
      else if(distance>12){clean();return;}
      if(!pointer?.active)return;
    }
    e.preventDefault();ghost.style.transform=`translate(${pointer.x+12}px,${pointer.y-28}px)`;
    highlight(dropAt(pointer.x,pointer.y));
  },{passive:false});
  document.addEventListener('pointerup',e=>{
    if(!pointer||pointer.pointer!==e.pointerId)return;
    if(pointer.active){e.preventDefault();const id=pointer.id,cell=dropAt(e.clientX,e.clientY);perform(id,cell?.dataset.dropDate);}
    else clean();
  });
  document.addEventListener('pointercancel',e=>{if(pointer&&pointer.pointer===e.pointerId){suppressUntil=Date.now()+400;clean();}});
  document.addEventListener('contextmenu',e=>{if(e.target.closest('[data-drag-id]'))e.preventDefault();});
  document.addEventListener('click',e=>{if(Date.now()<suppressUntil){e.preventDefault();e.stopImmediatePropagation();}},true);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&pointer){e.preventDefault();e.stopImmediatePropagation();suppressUntil=Date.now()+400;clean();ctx.announce('날짜 이동을 취소했어요.');}},true);
  window.addEventListener('blur',clean);
  return {active:()=>!!pointer?.active,cancel:clean};
}};})(window);
