/* Explicit, foreground-only microphone/camera access. No automatic uploads. */
(function(root){'use strict';
root.HaruMedia={create(ctx){
 let recording=null,camera=null,recognition=null;
 const L=root.HaruLife;
 const failure=e=>({NotAllowedError:'마이크·카메라 권한을 허용하지 않았어요. 기기/브라우저 설정을 확인해 주세요.',NotFoundError:'사용할 수 있는 마이크·카메라가 없어요.',NotReadableError:'다른 앱에서 장치를 사용 중이거나 장치를 열 수 없어요.'}[e?.name]||e?.message||'장치를 사용할 수 없어요.');
 function requirements(){if(!navigator.mediaDevices?.getUserMedia)throw Error('이 환경에서는 장치를 열 수 없어요. HTTPS 배포 주소 또는 PC localhost에서 사용해 주세요.');}
 async function startRecording(onData,onStatus){
  requirements();if(recording||recognition)throw Error('진행 중인 녹음 또는 받아쓰기를 먼저 끝내 주세요.');if(!root.MediaRecorder)throw Error('이 브라우저는 녹음 저장을 지원하지 않아요.');
  const r={stream:null,rec:null,chunks:[],bytes:0,resolve:null,promise:null,discard:false,started:performance.now()};recording=r;
  try{
   r.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});
   if(recording!==r){r.stream.getTracks().forEach(t=>t.stop());return;}
   const mime=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus','audio/webm'].find(m=>MediaRecorder.isTypeSupported(m));
   if(!mime)throw Error('지원하는 녹음 형식이 없어요. Chrome 또는 Edge에서 확인해 주세요.');
   r.rec=new MediaRecorder(r.stream,{mimeType:mime,audioBitsPerSecond:32000});r.started=performance.now();
   r.promise=new Promise(resolve=>{r.resolve=resolve;});
   r.rec.ondataavailable=e=>{if(!e.data?.size)return;r.chunks.push(e.data);r.bytes+=e.data.size;if(r.bytes>L.MAX_AUDIO_BYTES&&r.rec.state!=='inactive'){r.discard=true;r.rec.stop();ctx.toast('4MiB 제한을 넘은 녹음은 저장하지 않았어요. 더 짧게 녹음해 주세요.');}};
   r.rec.onerror=()=>{r.discard=true;stopRecording();ctx.toast('녹음 오류가 발생했어요. 파일을 저장하기 전 재생해 확인해 주세요.');};
   r.rec.onstop=async()=>{clearInterval(r.timer);r.stream?.getTracks().forEach(t=>t.stop());let a=null;
    try{const seconds=Math.min(300,(performance.now()-r.started)/1000),blob=new Blob(r.chunks,{type:mime});if(!r.discard&&blob.size>0&&blob.size<=L.MAX_AUDIO_BYTES){const data=await new Promise((resolve,reject)=>{const f=new FileReader();f.onload=()=>resolve(f.result);f.onerror=()=>reject(Error('녹음 파일을 읽지 못했어요.'));f.readAsDataURL(blob);});a=L.audio({data,seconds});await onData(a);}else if(!r.discard)ctx.toast('소리가 저장되지 않았어요. 다시 녹음해 주세요.');}
    catch(e){ctx.toast(failure(e));}finally{if(recording===r)recording=null;onStatus('녹음 종료 · 저장 전 재생하여 확인하세요.');r.resolve?.(a);}
   };
   r.rec.start(500);onStatus('녹음 중 · 00:00');r.timer=setInterval(()=>{const sec=Math.floor((performance.now()-r.started)/1000);onStatus('녹음 중 · '+String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0'));if(sec>=300)stopRecording();},250);
  }catch(e){r.stream?.getTracks().forEach(t=>t.stop());if(recording===r)recording=null;throw Error(failure(e));}
 }
 async function stopRecording(){const r=recording;if(!r)return null;if(!r.rec){recording=null;return null;}if(r.rec.state!=='inactive')r.rec.stop();return r.promise;}
 function stopDictation(){try{recognition?.stop();}catch(_){}recognition=null;}
 function dictate(onText,onStatus){
  if(root.HARUDAM_PREVIEW)throw Error('단일 체험판은 외부 받아쓰기를 시작하지 않아요. 배포 웹에서 사용하거나 녹음 후 서버 변환을 설정해 주세요.');
  if(root.HaruNative)throw Error('Android 앱에서는 녹음 후 텍스트 변환을 사용해 주세요. 이 WebView에서 실시간 받아쓰기는 제공하지 않습니다.');
  if(recording||recognition)throw Error('진행 중인 녹음·받아쓰기를 먼저 끝내 주세요.');const SR=root.SpeechRecognition||root.webkitSpeechRecognition;if(!SR)throw Error('이 브라우저는 받아쓰기를 지원하지 않아요. 녹음 후 텍스트 변환을 사용해 주세요.');
  const r=new SR();recognition=r;r.lang='ko-KR';r.continuous=true;r.interimResults=false;
  r.onresult=e=>{for(let i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal)onText(e.results[i][0].transcript);};
  r.onerror=e=>onStatus('받아쓰기 중단: '+(e.error||'인식 실패'));
  r.onend=()=>{if(recognition===r)recognition=null;onStatus('받아쓰기 종료 · 문장을 확인해 주세요.');};r.start();onStatus('한국어 받아쓰기 중 · 음성이 브라우저 음성 서비스에 전달될 수 있습니다.');
 }
 async function openCamera(onPhoto){
  requirements();closeCamera();const c={stream:null,onPhoto,previousFocus:document.activeElement};camera=c;const layer=document.querySelector('#camera-layer');layer.hidden=false;
  layer.innerHTML='<section class="camera-dialog" role="dialog" aria-modal="true" aria-label="사진 촬영"><h2>오늘의 순간 촬영</h2><p>촬영 버튼을 눌러야 일기에 추가됩니다. 사진은 저장 시 계정 동기화 대상입니다.</p><video autoplay muted playsinline aria-label="카메라 미리보기"></video><div class="camera-controls"><button class="btn outline" data-camera="close">취소</button><button class="btn" data-camera="shoot" disabled>📷 촬영하여 추가</button></div><p class="small" id="camera-error"></p></section>';
  layer.querySelector('[data-camera="close"]').onclick=closeCamera;
  layer.querySelector('[data-camera="shoot"]').onclick=async()=>{const b=layer.querySelector('[data-camera="shoot"]');b.disabled=true;try{const v=layer.querySelector('video');if(!v.videoWidth)throw Error('카메라 영상을 기다린 뒤 촬영해 주세요.');const cv=document.createElement('canvas'),scale=Math.min(1,1200/Math.max(v.videoWidth,v.videoHeight));cv.width=Math.round(v.videoWidth*scale);cv.height=Math.round(v.videoHeight*scale);cv.getContext('2d').drawImage(v,0,0,cv.width,cv.height);const p=cv.toDataURL('image/jpeg',.8);if(p.length>2500000)throw Error('사진 크기가 너무 큽니다.');await onPhoto(p);closeCamera();}catch(e){const x=layer.querySelector('#camera-error');if(x)x.textContent=failure(e);if(document.contains(b))b.disabled=false;}};
  try{c.stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:960}}});if(camera!==c){c.stream.getTracks().forEach(t=>t.stop());return;}const v=layer.querySelector('video');v.srcObject=c.stream;await v.play();if(camera!==c)return;layer.querySelector('[data-camera="shoot"]').disabled=false;layer.querySelector('[data-camera="close"]').focus();}
  catch(e){closeCamera();throw Error(failure(e));}
 }
 function closeCamera(){const c=camera;camera=null;c?.stream?.getTracks().forEach(t=>t.stop());const l=document.querySelector('#camera-layer');if(l){l.hidden=true;l.innerHTML='';}if(c?.previousFocus?.isConnected)c.previousFocus.focus();}
 document.addEventListener('visibilitychange',()=>{if(document.hidden){closeCamera();stopDictation();stopRecording().catch(()=>{});}});
 root.addEventListener('pagehide',()=>{closeCamera();stopDictation();const r=recording;if(r){r.stream?.getTracks().forEach(t=>t.stop());clearInterval(r.timer);}});
 document.addEventListener('keydown',e=>{if(!camera)return;if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();closeCamera();}else if(e.key==='Tab'){const a=[...document.querySelectorAll('#camera-layer button:not(:disabled)')];if(!a.length)return;const i=a.indexOf(document.activeElement);if(i<0||(!e.shiftKey&&i===a.length-1)||(e.shiftKey&&i===0)){e.preventDefault();e.stopImmediatePropagation();a[e.shiftKey?a.length-1:0].focus();}}},true);
 return {startRecording,stopRecording,dictate,stopDictation,openCamera,closeCamera,isRecording:()=>!!recording,isDictating:()=>!!recognition,isCamera:()=>!!camera};
}};
})(window);
