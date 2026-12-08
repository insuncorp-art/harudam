/* Conservative Korean card notification parsing. Never commits a ledger entry. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HaruCardParser=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const VERSION=1;
  const sensitive=/인증\s*(번호|코드)|보안\s*코드|비밀번호|\b(?:OTP|CVC|CVV)\b|one.?time|verification\s*code/i;
  const ad=/\(광고\)|\[광고\]|무료수신거부|수신거부|이벤트|혜택\s*안내/;
  function redact(value){return String(value||'').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').replace(/(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g,'[긴 번호 가림]').replace(/(?<!\d)\d{6}\s*-\s*[1-8]\d{6}(?!\d)/g,'[개인번호 가림]').slice(0,8192);}
  function isoKorea(ms){const t=Number.isFinite(ms)?ms:Date.now();return new Date(t+9*3600000).toISOString().slice(0,10);}
  function validDate(s){if(!/^\d{4}-\d\d-\d\d$/.test(s))return false;const d=new Date(s+'T12:00:00Z');return !Number.isNaN(d.valueOf())&&d.toISOString().slice(0,10)===s&&s>='1900-01-01'&&s<='2100-12-31';}
  function extractDate(s,ms,warnings){
    const base=isoKorea(ms);let m=s.match(/\b(20\d{2})[./-](\d{1,2})[./-](\d{1,2})\b/);
    if(m){const d=`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;if(validDate(d))return {date:d,dateSource:'notification'};warnings.push('알림의 날짜 형식이 올바르지 않아 수신일을 제안했어요.');return {date:base,dateSource:'received'};}
    m=s.match(/(?:^|[^\d./-])(\d{1,2})[/.](\d{1,2})(?=\s|$)/);
    if(m){const year=Number(base.slice(0,4));const opts=[year-1,year,year+1].map(y=>`${y}-${m[1].padStart(2,'0')}-${m[2].padStart(2,'0')}`).filter(validDate).sort((a,b)=>Math.abs(Date.parse(a)-Date.parse(base))-Math.abs(Date.parse(b)-Date.parse(base)));
      if(opts.length){warnings.push('알림에 연도가 없어 수신일과 가까운 연도를 제안했어요.');return {date:opts[0],dateSource:'inferred-year'};}}
    warnings.push('결제일을 확정하지 못해 한국시간 기준 알림 수신일을 제안했어요.');return {date:base,dateSource:'received'};
  }
  function amounts(s){
    const matches=[];const pattern=/(?<![\d.,])(?:\d{1,3}(?:,\d{3})+|\d+)\s*(?:원|KRW)\b|(?<![\d.,])(?:\d{1,3}(?:,\d{3})+|\d+)\s*원|(?:₩|KRW)\s*(?:\d{1,3}(?:,\d{3})+|\d+)(?![\d.,])/gi;
    let lastEnd=0;
    for(const m of s.matchAll(pattern)){
      const start=m.index;const before=s.slice(Math.max(lastEnd,s.lastIndexOf('\n',start-1)+1,start-50),start);
      lastEnd=start+m[0].length;
      if(/누적|합계|잔액|한도|예정|총\s*(?:사용|이용|금액)|청구|포인트|할인|적립|캐시백/.test(before))continue;
      const n=Number(m[0].replace(/[^\d]/g,''));if(Number.isSafeInteger(n)&&n>0&&n<=999999999999)matches.push(n);
    }
    return matches;
  }
  function category(merchant){
    if(/카페|커피|coffee|cafe|빵집|베이커리/i.test(merchant))return '카페·간식';
    if(/식당|음식|분식|김밥|치킨|피자|식사/.test(merchant))return '식비';
    if(/마트|슈퍼|식료품/.test(merchant))return '장보기';
    if(/택시|주차|주유|철도|버스/.test(merchant))return '교통';
    if(/병원|약국|의원/.test(merchant))return '건강';
    return '기타 지출';
  }
  function merchant(s){
    let m=s.match(/(?:가맹점|사용처|이용처|상호)\s*[:：]\s*([^\n]{1,120})/);
    if(m)return m[1].trim().split(/\s+(?:누적|승인번호|잔액|금액)\s*[:：]?/)[0];
    const lines=s.split('\n').map(x=>x.trim()).filter(Boolean);
    const choices=lines.filter(x=>x.length<=80&&!/[0-9*•●]|카드|승인|결제|누적|한도|잔액|일시불|할부|본인|님|취소|환불|알림|원$/.test(x));
    return choices.length===1?choices[0]:'';
  }
  function parse(item){
    const raw=String(item?.text||'');const warnings=[];
    const result={parserVersion:VERSION,status:'ignore',reason:'결제 알림으로 확인하지 못했어요.',text:'',amount:null,amountCandidates:[],merchant:'',category:'기타 지출',label:redact(item?.label||'카드 앱'),installmentMonths:0,warnings};
    if(raw.length>8192){result.reason='알림 내용이 너무 길어요. 직접 입력해 주세요.';return result;}
    if(sensitive.test(raw)){result.reason='인증번호·보안정보가 감지되어 알림 내용을 보관하지 않아요.';return result;}
    if(ad.test(raw)){result.reason='광고·이벤트 알림은 가계부에서 제외해요.';return result;}
    const s=redact(raw);result.text=s;
    if(!/승인|결제|사용|취소|환불|\b(?:purchase|paid|payment|refund)\b/i.test(s))return result;
    if(/승인\s*거절|결제\s*실패|승인\s*실패|잔액\s*부족|결제\s*예정|청구\s*(?:금액|안내)|이용대금|명세서|출금\s*예정|자동\s*(?:이체|납부)|대금\s*납부/.test(s)){
      result.reason='거절·청구·예정·납부 안내는 실제 구매로 자동 해석하지 않아요.';return result;
    }
    Object.assign(result,extractDate(s,Number(item?.postedAt),warnings));
    result.merchant=merchant(s);result.category=category(result.merchant);
    const installment=s.match(/할부\s*(\d{1,2})\s*(?:개월)?|(\d{1,2})\s*개월\s*할부/);
    if(installment){result.installmentMonths=Number(installment[1]||installment[2]);warnings.push('할부는 승인 총액을 한 번 기록해요. 월별 청구액을 계산하지 않아요.');}
    if(/[-−]\s*\d[\d,]*\s*원/.test(s)){result.status='cancel';result.reason='음수·조정 금액이에요. 취소 여부를 확인하고 기존 지출을 직접 수정해 주세요.';return result;}
    if(/취소|환불|\brefund\b/i.test(s)){result.status='cancel';result.reason='취소·환불 알림이에요. 원래 지출을 찾아 직접 수정해 주세요. 새 수입으로 저장하지 않아요.';return result;}
    if(/\b(?:USD|JPY|EUR|GBP|CNY|HKD|AUD|CAD|CHF|SGD|THB)\b|달러|유로|엔\b|[$€¥£]/i.test(s)){
      result.status='foreign';result.reason='외화 거래는 원화 환산·매입금액을 확인한 뒤 직접 입력해 주세요.';return result;
    }
    const values=amounts(s);result.amountCandidates=values;
    result.amount=values.length===1?values[0]:null;
    if(values.length!==1)warnings.push(values.length?'금액이 여러 개예요. 승인 금액을 직접 확인해 입력하세요.':'승인 금액을 읽지 못했어요. 금액을 직접 입력하세요.');
    if(!result.merchant)warnings.push('가맹점을 확정하지 못했어요. 사용처를 직접 입력하세요.');
    result.status=result.amount&&/승인|결제\s*(?:완료|성공)|\b(?:paid|purchase)\b/i.test(s)?'purchase':'review';
    result.reason='승인 내역 후보예요. 금액·날짜·가맹점을 확인해야 가계부에 반영돼요.';
    return result;
  }
  function duplicates(entries,candidate){return entries.filter(e=>!e.deletedAt&&e.type==='expense'&&e.amount===candidate.amount&&e.date===candidate.date);}
  function entryId(id){if(!/^[a-zA-Z0-9_-]{1,80}$/.test(String(id)))throw Error('알림 ID가 올바르지 않습니다.');return 'card-'+id;}
  return {VERSION,parse,redact,isoKorea,amounts,category,duplicates,entryId};
});
