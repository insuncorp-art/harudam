/* The service worker caches only the packaged app shell, never authentication or cloud data. */
(function(root){'use strict';let prompt=null;
  root.addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompt=e;});
  root.HaruPWA={async install(toast){
    if(root.HaruNative){toast('현재 Android 앱으로 사용 중이에요. PC에서는 배포 웹 주소를 열어 주세요.');return;}
    if(prompt){await prompt.prompt();await prompt.userChoice;prompt=null;return;}
    toast(root.HARUDAM_PREVIEW||location.protocol==='file:'?'단일 HTML 체험판은 설치되지 않아요. 배포된 HTTPS 웹 주소에서 이용해 주세요.':'브라우저 메뉴에서 ‘앱 설치’ 또는 ‘홈 화면에 추가’를 확인해 주세요. 설치 항목은 브라우저에 따라 다릅니다.');
  }};
  if(!root.HaruNative&&!root.HARUDAM_PREVIEW&&'serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1'))root.addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{/* App still works online; never claim offline installation succeeded. */}));
})(window);
