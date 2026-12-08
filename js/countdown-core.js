/* D&I Science / inSun-K. Deadline calculations, independent of device time zone.
 * All target dates/times are Asia/Seoul (UTC+09:00), 1900–2100.
 * Display derives from an absolute target each tick, never by decrementing a counter.
 */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;else root.HaruCountdown=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const MINUTE=60000,DAY=86400000,OFFSET=9*60*MINUTE;
  const MODES=['custom','days','weeks','months','dayEnd','weekEnd','monthEnd'];
  const UNITS=['days','weeks','months'];
  const LEADS=[0,5,10,30,60,1440];
  const pad=n=>String(n).padStart(2,'0');
  function finite(n){if(!Number.isFinite(n))throw Error('시간 값을 확인해 주세요.');return n;}
  function epoch(date,time){
    if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||typeof time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('목표 날짜와 시간을 정확히 입력해 주세요.');
    const [y,m,d]=date.split('-').map(Number),[h,i]=time.split(':').map(Number);
    if(y<1900||y>2100||m<1||m>12||d<1||d>new Date(Date.UTC(y,m,0)).getUTCDate())throw Error('목표 날짜는 1900~2100년의 올바른 날짜여야 해요.');
    return Date.UTC(y,m-1,d,h,i)-OFFSET;
  }
  function kst(ms){finite(ms);return new Date(ms+OFFSET);}
  function parts(ms){const d=kst(ms);return {date:`${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}`,time:`${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`};}
  function checkedParts(ms){const p=parts(ms);epoch(p.date,p.time);return p;}
  function addMonths(ms,n){
    if(!Number.isInteger(n)||n<0||n>2400)throw Error('개월 수를 확인해 주세요.');
    const d=kst(ms),first=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+n,1));
    const last=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
    return Date.UTC(first.getUTCFullYear(),first.getUTCMonth(),Math.min(d.getUTCDate(),last),d.getUTCHours(),d.getUTCMinutes(),d.getUTCSeconds(),d.getUTCMilliseconds())-OFFSET;
  }
  function boundary(mode,now){
    const p=parts(now),d=kst(now),midnight=epoch(p.date,'00:00');let result;
    if(mode==='dayEnd')result=midnight+DAY;
    else if(mode==='weekEnd')result=midnight+(7-((d.getUTCDay()+6)%7))*DAY;
    else if(mode==='monthEnd')result=Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1)-OFFSET;
    else throw Error('일·주·월 마감을 선택해 주세요.');
    checkedParts(result);return result;
  }
  function preset(mode,count,now=Date.now()){
    if(['dayEnd','weekEnd','monthEnd'].includes(mode))return checkedParts(boundary(mode,now));
    if(!['days','weeks','months','minutes'].includes(mode)||!Number.isInteger(count)||count<1||count>10000)throw Error('기간을 1 이상의 정수로 입력해 주세요.');
    // Inputs support minute precision. Use the next full minute, so the requested
    // duration is never shortened by the seconds already elapsed in this minute.
    const start=Math.ceil(finite(now)/MINUTE)*MINUTE;
    const result=mode==='months'?addMonths(start,count):start+count*(mode==='weeks'?7*DAY:mode==='days'?DAY:MINUTE);
    return checkedParts(result);
  }
  function fields(raw){
    const x=raw.countdown;
    if(!x||typeof x!=='object'||Array.isArray(x)||x.version!==1||x.timeZone!=='Asia/Seoul')throw Error('남은 시간 설정 형식을 확인해 주세요.');
    epoch(raw.date,raw.time);
    if(raw.endTime||(raw.endDate&&raw.endDate!==raw.date))throw Error('남은 시간은 종료 구간 없이 목표 날짜·시간 한 개로 저장해요.');
    if(!MODES.includes(x.mode)||!UNITS.includes(x.displayUnit)||!LEADS.includes(x.leadMinutes)||typeof x.alertEnabled!=='boolean')throw Error('남은 시간 표시·안내 설정을 확인해 주세요.');
    return {version:1,timeZone:'Asia/Seoul',mode:x.mode,displayUnit:x.displayUnit,leadMinutes:x.leadMinutes,alertEnabled:x.alertEnabled};
  }
  function isTimer(e){return e?.type==='event'&&e.countdown?.version===1;}
  function target(e){return epoch(e.date,e.time);}
  function remaining(to,now=Date.now()){
    finite(to);finite(now);const diff=to-now,seconds=Math.ceil(Math.max(0,diff)/1000);
    const days=Math.floor(seconds/86400),hours=Math.floor(seconds%86400/3600),minutes=Math.floor(seconds%3600/60),secs=seconds%60;
    let months=0,monthDays=days;
    if(diff>0){const a=kst(now),b=kst(to);months=Math.max(0,(b.getUTCFullYear()-a.getUTCFullYear())*12+b.getUTCMonth()-a.getUTCMonth());if(addMonths(now,months)>to)months--;months=Math.max(months,0);monthDays=Math.floor(Math.ceil((to-addMonths(now,months))/1000)/86400);}
    return {due:diff<=0,milliseconds:diff,days,hours,minutes,seconds:secs,weeks:Math.floor(days/7),weekDays:days%7,months,monthDays};
  }
  function format(to,now=Date.now(),unit='days'){
    const r=remaining(to,now);if(r.due)return '설정 시간이 지났어요';
    const clock=`${pad(r.hours)}:${pad(r.minutes)}:${pad(r.seconds)}`;
    if(unit==='weeks')return `${r.weeks}주 ${r.weekDays}일 ${clock}`;
    if(unit==='months')return `${r.months}개월 ${r.monthDays}일 ${clock}`;
    return `${r.days}일 ${clock}`;
  }
  function stage(e,now){if(!isTimer(e)||e.deletedAt||e.done||!e.countdown.alertEnabled)return -1;const d=target(e)-now;return d<=0?2:e.countdown.leadMinutes>0&&d<=e.countdown.leadMinutes*MINUTE?1:0;}
  function label(e,now=Date.now()){return e.done?'완료한 목표':format(target(e),now,e.countdown.displayUnit);}
  function ordered(entries,now=Date.now()){
    const group=e=>e.done?2:target(e)<=now?1:0;
    return entries.filter(e=>isTimer(e)&&!e.deletedAt).slice().sort((a,b)=>group(a)-group(b)||(group(a)===1?target(b)-target(a):target(a)-target(b))||a.id.localeCompare(b.id));
  }
  return {MINUTE,DAY,OFFSET,MODES,UNITS,LEADS,epoch,parts,addMonths,boundary,preset,fields,isTimer,target,remaining,format,stage,label,ordered};
});
