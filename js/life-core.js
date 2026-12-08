/* Harudam 1.4. Pure time, note and pay rules. No network, device or credentials.
 * Pay is an estimate of recorded work; not a tax return or a legal entitlement decision.
 * Korea civil dates (no DST conversion); ordinary weekend rates are contractual inputs.
 */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.HaruLife=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const MINIMUM_WAGE={2025:10030,2026:10320};
const EMOJI={ '표정':['😀','😄','😊','🥰','😍','🥳','😎','🤔','🥹','😢','😭','😤','😴','🤗','😌','🙃'], '마음':['❤️','🧡','💛','💚','💙','💜','🤍','🖤','💕','💌','✨','⭐','💯','🙏','👏','👍'], '일상':['☀️','🌙','☁️','🌧️','🌈','🌸','🌿','🍀','🐶','🐱','☕','🍚','🍰','🎂','🏠','🚗'], '활동':['💼','📚','✍️','📝','📷','🎤','🎧','🎬','🎨','🏃','🧘','✈️','🧳','💰','🛒','✅']};
const MAX_AUDIO_BYTES=4*1024*1024,MAX_AUDIO_SECONDS=300;
const clone=x=>JSON.parse(JSON.stringify(x));
function dateOK(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const[y,m,d]=s.split('-').map(Number);return y>=1900&&y<=2100&&m>=1&&m<=12&&d>=1&&d<=new Date(Date.UTC(y,m,0)).getUTCDate();}
function day(s){if(!dateOK(s))throw Error('1900~2100년 범위의 날짜를 입력해 주세요.');return Date.parse(s+'T00:00:00Z')/86400000;}
function fromDay(n){return new Date(n*86400000).toISOString().slice(0,10);}
function addDays(s,n){const result=fromDay(day(s)+n);if(!dateOK(result))throw Error('지원하는 날짜 범위를 벗어났어요.');return result;}
function weekday(s){return new Date(day(s)*86400000).getUTCDay();}
function weekStart(s){return addDays(s,-((weekday(s)+6)%7));}
function timeOK(s){return typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s);}
function minute(s){if(!timeOK(s))throw Error('시작·종료 시각을 정확히 입력해 주세요.');return +s.slice(0,2)*60 + +s.slice(3);}
function span(date,start,endDate,end,limit=527040){const a=day(date)*1440+minute(start),b=day(endDate)*1440+minute(end);if(b<=a)throw Error('종료는 시작 이후여야 해요. 밤을 넘기면 종료 날짜도 바꿔 주세요.');if(b-a>limit)throw Error('입력한 시간 범위가 너무 길어요.');return {start:a,end:b,minutes:b-a};}
function eventFields(raw){
 const start=raw.time||'',end=raw.endTime||'',endDate=raw.endDate||raw.date;
 if(start&&!timeOK(start)||end&&!timeOK(end))throw Error('일정 시간을 확인해 주세요.');
 if(end){span(raw.date,start,endDate,end);return {time:start,endTime:end,endDate};}
 if(raw.endDate&&raw.endDate!==raw.date)throw Error('종료 날짜를 지정했다면 종료 시간도 필요해요.');
 // Preserve legacy v1.0-v1.3 start-only records; editor requires an end on new saves.
 return {time:start,endTime:'',endDate:raw.date};
}
function eventLabel(e){if(e.countdown)return e.time+' · 목표 시각 (한국시간)';return e.time?(e.time+(e.endTime?' ~ '+(e.endDate!==e.date?e.endDate+' ':'')+e.endTime:' · 종료 미지정')):'하루 종일';}
function occurs(e,date){if(!['event','work'].includes(e.type)||!e.endTime)return e.date===date;const endExclusive=e.endTime==='00:00'?addDays(e.endDate,-1):e.endDate;return date>=e.date&&date<=endExclusive;}
function moved(e,date){const n=clone(e),delta=day(date)-day(e.date);n.date=date;if(n.countdown)n.countdown.mode='custom';if(e.endDate)n.endDate=addDays(e.endDate,delta);if(e.type==='payweek')throw Error('주휴 기록은 근무 주 확인에서 날짜를 수정해 주세요.');if(e.type==='work')throw Error('근무시간과 급여가 달라질 수 있어요. 근무 기록 수정에서 날짜를 바꿔 주세요.');return n;}
function insertEmoji(value,start,end,emoji,max=30000){if(!Object.values(EMOJI).flat().includes(emoji))throw Error('지원하는 이모티콘이 아니에요.');const a=Math.max(0,Math.min(value.length,start||0)),b=Math.max(a,Math.min(value.length,end??a));const text=value.slice(0,a)+emoji+value.slice(b);if(text.length>max)throw Error('내용의 최대 글자 수를 넘어요.');return {text,cursor:a+emoji.length};}
function audio(raw){if(raw==null)return null;if(typeof raw!=='object'||typeof raw.data!=='string')throw Error('녹음 파일 형식이 올바르지 않아요.');
 const m=/^data:(audio\/(?:webm|mp4|ogg|mpeg|wav))(?:;codecs=[\w.-]+)?;base64,([A-Za-z0-9+/]*={0,2})$/.exec(raw.data);
 if(!m||m[2].length%4||!m[2].length)throw Error('지원하지 않는 녹음 형식이에요.');const bytes=m[2].length/4*3-(m[2].endsWith('==')?2:m[2].endsWith('=')?1:0);
 if(bytes>MAX_AUDIO_BYTES)throw Error('녹음은 한 메모에 4MiB 이하로 저장해 주세요.');
 const seconds=Number(raw.seconds);if(!Number.isFinite(seconds)||seconds<0||seconds>MAX_AUDIO_SECONDS+1)throw Error('녹음은 최대 5분입니다.');
 return {data:raw.data,mime:m[1],seconds:Math.round(seconds*10)/10,bytes};
}
function number(value,min,max,label){const n=Number(value);if(!Number.isFinite(n)||n<min||n>max)throw Error(label+' 입력 범위를 확인해 주세요.');return n;}
function rate(value,label){const n=number(value,1,10000000,label||'시급');if(!Number.isInteger(n))throw Error('시급은 원 단위 정수로 입력해 주세요.');return n;}
function workFields(raw){
 const workplace=String(raw.workplace||'').trim().slice(0,80);if(!workplace)throw Error('근무처 이름을 입력해 주세요.');
 const s=span(raw.date,raw.startTime,raw.endDate||raw.date,raw.endTime,1440);
 const hourly=rate(raw.hourly),saturday=raw.saturday==null||raw.saturday===''?hourly:rate(raw.saturday,'토요일 시급'),sunday=raw.sunday==null||raw.sunday===''?hourly:rate(raw.sunday,'일요일 시급');
 const breaks=Array.isArray(raw.breaks)?raw.breaks.map(x=>({from:number(x.from,0,s.minutes,'휴게 시작'),to:number(x.to,0,s.minutes,'휴게 종료')})).sort((a,b)=>a.from-b.from):[];
 if(breaks.length>8)throw Error('휴게는 최대 8구간이에요.');let prev=-1;for(const b of breaks){if(!Number.isInteger(b.from)||!Number.isInteger(b.to)||b.to<=b.from||b.from<prev)throw Error('휴게시간이 겹치거나 근무 범위를 벗어났어요.');prev=b.to;}
 if(breaks.reduce((n,b)=>n+b.to-b.from,0)>=s.minutes)throw Error('휴게시간은 전체 근무시간보다 짧아야 해요.');
 const extra=number(raw.extra||0,0,999999999,'추가수당');if(!Number.isInteger(extra))throw Error('추가수당은 원 단위 정수예요.');
 return {workplace,startTime:raw.startTime,endTime:raw.endTime,endDate:raw.endDate||raw.date,hourly,saturday,sunday,breaks,extra};
}
function parseBreaks(text,date,start,endDate,end){const s=span(date,start,endDate,end,1440),startMinute=minute(start);if(!String(text||'').trim())return [];
 return String(text).trim().split(/[\n,]+/).filter(x=>x.trim()).map(line=>{const m=/^\s*(\d{2}:\d{2})\s*[-~–]\s*(\d{2}:\d{2})\s*$/.exec(line);if(!m)throw Error('휴게는 12:00-13:00처럼 한 줄에 한 구간을 입력해 주세요.');let a=minute(m[1])-startMinute,b=minute(m[2])-startMinute;if(a<0)a+=1440;if(b<=a)b+=1440;if(a<0||b>s.minutes)throw Error('휴게가 근무시간 밖에 있어요.');return {from:a,to:b};});}
function breakText(e){return (e.breaks||[]).map(b=>{const f=v=>{const n=(minute(e.startTime)+v)%1440;return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');};return f(b.from)+'-'+f(b.to);}).join('\n');}
function workDays(raw){const e={...raw,...workFields(raw)},s=span(e.date,e.startTime,e.endDate,e.endTime,1440),out=new Map();let cursor=s.start;
 const intervals=[];for(const b of e.breaks){if(s.start+b.from>cursor)intervals.push([cursor,s.start+b.from]);cursor=s.start+b.to;}if(cursor<s.end)intervals.push([cursor,s.end]);
 for(const [start,end]of intervals){let at=start;while(at<end){const d=Math.floor(at/1440),stop=Math.min(end,(d+1)*1440),date=fromDay(d),wd=weekday(date),hourly=wd===6?e.saturday:wd===0?e.sunday:e.hourly;const row=out.get(date)||{date,minutes:0,baseRaw:0,extra:0,rates:[],ids:[raw.id].filter(Boolean),workplace:e.workplace};row.minutes+=stop-at;row.baseRaw+=(stop-at)*hourly/60;if(!row.rates.includes(hourly))row.rates.push(hourly);out.set(date,row);at=stop;}}
 // A manually entered supplement belongs to the shift's START date; not prorated.
 if(e.extra){const r=out.get(e.date)||{date:e.date,minutes:0,baseRaw:0,extra:0,rates:[],ids:[raw.id].filter(Boolean),workplace:e.workplace};r.extra+=e.extra;out.set(e.date,r);}
 return [...out.values()].sort((a,b)=>a.date.localeCompare(b.date));
}
// Calendar and calculator use the SAME work entries; no copied calendar events.
// Breaks are offsets from shift start, so midnight boundaries preserve the actual unpaid intervals.
function workOnDate(raw,date){
 const e={...raw,...workFields(raw)},s=span(e.date,e.startTime,e.endDate,e.endTime,1440),a=day(date)*1440;
 const start=Math.max(s.start,a),end=Math.min(s.end,a+1440);if(end<=start)return null;
 const breakMinutes=e.breaks.reduce((n,b)=>n+Math.max(0,Math.min(end,s.start+b.to)-Math.max(start,s.start+b.from)),0);
 const r=workDays(e).find(d=>d.date===date);
 return {date,spanMinutes:end-start,breakMinutes,minutes:end-start-breakMinutes,baseRaw:r?.baseRaw||0,extra:r?.extra||0};
}
function calendarWork(entries,date){
 day(date);
 const rows=entries.filter(e=>!e.deletedAt&&e.type==='work'&&occurs(e,date))
  .map(entry=>({entry,...workOnDate(entry,date)}))
  .sort((a,b)=>(a.entry.date+'T'+a.entry.startTime).localeCompare(b.entry.date+'T'+b.entry.startTime)||a.entry.id.localeCompare(b.entry.id));
 const totals=rows.reduce((a,r)=>{for(const key of ['spanMinutes','breakMinutes','minutes','baseRaw','extra'])a[key]+=r[key];return a;},{spanMinutes:0,breakMinutes:0,minutes:0,baseRaw:0,extra:0});
 return {date,rows,...totals,base:Math.round(totals.baseRaw),amount:Math.round(totals.baseRaw)+totals.extra};
}
function payweekFields(raw){const workplace=String(raw.workplace||'').trim().slice(0,80);if(!workplace)throw Error('근무처 이름이 필요해요.');const ws=raw.weekStart||weekStart(raw.date);if(weekStart(ws)!==ws||raw.date<ws||raw.date>addDays(ws,6))throw Error('주휴일은 선택한 월~일 근무 주 안이어야 해요.');
 const avgHours=number(raw.avgHours,0,40,'평균 주 소정근로시간'),normalDays=number(raw.normalDays||5,1,7,'통상근로자 주 근무일수');if(!Number.isInteger(normalDays))throw Error('근무일수는 정수예요.');
 return {workplace,weekStart:ws,avgHours,normalDays,hourly:rate(raw.hourly),attendance:raw.attendance===true,employed:raw.employed===true,alreadyIncluded:raw.alreadyIncluded===true};
}
function weeklyPay(raw){const e=payweekFields(raw),reasons=[];if(e.avgHours<15)reasons.push('4주(4주 미만은 해당 기간) 평균 주 소정근로 15시간 미만');if(!e.attendance)reasons.push('소정근로일 개근 미확인');if(!e.employed)reasons.push('주휴일의 근로관계 존속 미확인');if(e.alreadyIncluded)reasons.push('약정급여에 이미 포함');const hours=Math.min(8,e.avgHours/e.normalDays);return {hours:reasons.length?0:hours,amount:reasons.length?0:Math.round(hours*e.hourly),eligible:!reasons.length,reasons};}
function period(date,kind){if(kind==='day')return {from:date,to:date};if(kind==='week'){const from=weekStart(date);return {from,to:addDays(from,6)};}if(kind!=='month')throw Error('집계 단위를 선택해 주세요.');const from=date.slice(0,7)+'-01',d=new Date(Date.UTC(+date.slice(0,4),+date.slice(5,7),0));return {from,to:d.toISOString().slice(0,10)};}
function summary(entries,{from,to,workplace=''}={}){day(from);day(to);if(to<from)throw Error('조회 종료일을 확인해 주세요.');const map=new Map(),warnings=new Set(),seenWeek=new Set();
 const get=d=>{if(!map.has(d))map.set(d,{date:d,minutes:0,baseRaw:0,extra:0,weekly:0,ids:[]});return map.get(d);};
 const works=entries.filter(e=>!e.deletedAt&&e.type==='work'&&(!workplace||e.workplace===workplace));
 for(const e of works){for(const r of workDays(e))if(r.date>=from&&r.date<=to){const d=get(r.date);d.minutes+=r.minutes;d.baseRaw+=r.baseRaw;d.extra+=r.extra;d.ids.push(e.id);if(!MINIMUM_WAGE[+r.date.slice(0,4)])warnings.add('해당 연도 최저시급 기준은 이 버전에 없습니다. 계약 시급을 확인하세요.');else if(r.rates.some(n=>n<MINIMUM_WAGE[+r.date.slice(0,4)]))warnings.add(r.date+': 입력 시급이 확인된 연도별 최저시급보다 낮습니다.');}}
 for(const e of entries.filter(e=>!e.deletedAt&&e.type==='payweek'&&(!workplace||e.workplace===workplace)&&e.date>=from&&e.date<=to)){const k=e.workplace+'\n'+e.weekStart;if(seenWeek.has(k))throw Error('같은 근무처·주에 주휴 기록이 중복돼 있어요. 삭제 또는 수정 후 계산해 주세요.');seenWeek.add(k);const w=weeklyPay(e),d=get(e.date);d.weekly+=w.amount;d.ids.push(e.id);if(w.reasons.length)warnings.add(e.workplace+' '+e.weekStart+': '+w.reasons.join(', '));}
 const days=[...map.values()].sort((a,b)=>a.date.localeCompare(b.date)).map(x=>({...x,base:Math.round(x.baseRaw),gross:Math.round(x.baseRaw)+x.extra+x.weekly}));
 const result=days.reduce((a,d)=>{for(const k of ['minutes','base','extra','weekly','gross'])a[k]+=d[k];return a;},{minutes:0,base:0,extra:0,weekly:0,gross:0});
 const recordedWeeks=new Set(works.flatMap(e=>workDays(e).filter(d=>d.date>=from&&d.date<=to).map(d=>e.workplace+'\n'+weekStart(d.date))));
 const confirmedWeeks=new Set(entries.filter(e=>!e.deletedAt&&e.type==='payweek').map(e=>e.workplace+'\n'+e.weekStart));
 if([...recordedWeeks].some(k=>!confirmedWeeks.has(k)))warnings.add('주휴 조건을 확인하지 않은 근무 주가 있습니다. 자동으로 주휴수당을 붙이지 않았습니다.');
 warnings.add('법정 연장·야간·휴일 가산수당은 자동 계산하지 않습니다. 해당액을 추가수당에 입력하세요.');
 return {...result,days,warnings:[...warnings],from,to};
}
function tax(gross,opts={}){if(!Number.isSafeInteger(gross)||gross<0)throw Error('급여 합계가 올바르지 않아요.');const mode=opts.mode||'none';let income=0,local=0,other=0,estimated=true;
 if(mode==='business'){// Estimate only. Taxpayer status is NOT inferred from the chosen percentage.
 income=Math.floor(gross*.03/10)*10;local=Math.floor(income*.1/10)*10;
 }else if(mode==='custom'){const p=number(opts.percent,0,100,'공제율');income=Math.round(gross*p/100);
 }else if(mode==='payslip'){income=number(opts.income||0,0,999999999,'소득세');local=number(opts.local||0,0,999999999,'지방소득세');estimated=false;
 }else if(mode!=='none')throw Error('세금 계산 방법을 선택해 주세요.');
 other=number(opts.other||0,0,999999999,'보험 등 기타공제');if(![income,local,other].every(Number.isInteger))throw Error('공제액은 원 단위로 입력해 주세요.');
 if(income+local+other>gross)throw Error('공제액이 급여 합계보다 큽니다.');return {income,local,other,total:income+local+other,net:gross-income-local-other,mode,estimated,excluded:mode==='none'};
}
function assertNoOverlap(entries,raw){if(raw.type!=='work')return;const a=span(raw.date,raw.startTime,raw.endDate,raw.endTime,1440);for(const e of entries){if(e.id===raw.id||e.deletedAt||e.type!=='work')continue;const b=span(e.date,e.startTime,e.endDate,e.endTime,1440);if(a.start<b.end&&b.start<a.end)throw Error('다른 근무 기록과 시간이 겹칩니다: '+e.workplace+' '+e.date);}}
return {MINIMUM_WAGE,EMOJI,MAX_AUDIO_BYTES,MAX_AUDIO_SECONDS,dateOK,day,fromDay,addDays,weekday,weekStart,timeOK,minute,span,eventFields,eventLabel,occurs,moved,insertEmoji,audio,workFields,parseBreaks,breakText,workDays,workOnDate,calendarWork,payweekFields,weeklyPay,period,summary,tax,assertNoOverlap};
});
