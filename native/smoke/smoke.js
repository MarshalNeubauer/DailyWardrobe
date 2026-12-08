/* The iOS smoke check (N1). copy-web.js --smoke copies this file and smoke-worker.js into www/ and adds this file's tag after the
   entry; a store build never has them. In the simulator it waits for the app to start (window.appReady), then checks what the app
   needs from WKWebView on capacitor://localhost: the app's three module workers, WebGL2 on the page and in a worker, Cache Storage,
   IndexedDB, storage, and a photo going through Add's file input. It never calls a server. The results go to
   Documents/dw-smoke.json (the Filesystem plugin: .github/workflows/ios.yml reads it from the app's container), to the console as one
   "DW-SMOKE {...}" line, and onto the screen for the screenshot. Last, it lays a camera input (capture="environment") under the whole
   screen for the workflow's tap; the second screenshot shows what the tap opens. */
const T0=performance.now(),R={v:1,steps:{}},ms=()=>Math.round(performance.now()-T0);
const sleep=t=>new Promise(r=>setTimeout(r,t));
const errText=e=>String(e&&(e.message||e.name)||e);
const step=async(name,fn)=>{const t=performance.now();try{R.steps[name]=await fn()}catch(e){R.steps[name]={error:errText(e)}}
  const s=R.steps[name];if(s&&typeof s==='object'&&!Array.isArray(s))s.ms=Math.round(performance.now()-t)};
const until=async(test,max)=>{const t=performance.now();while(performance.now()-t<max){try{if(test())return true}catch(e){}await sleep(100)}return false};
const pageErrors=[];
addEventListener('error',e=>pageErrors.push((e.filename?e.filename.replace(location.origin,'')+': ':'')+errText(e.error||e.message)),true);
addEventListener('unhandledrejection',e=>pageErrors.push('rejection: '+errText(e.reason)));
/* one of the app's workers: started as the app starts it, answered within max ms (or its error) */
const workerCheck=(file,hello,ok,max=20000)=>new Promise(res=>{let w,done=false;const t=performance.now();
  const end=r=>{if(done)return;done=true;try{w&&w.terminate()}catch(e){}res({...r,ms:Math.round(performance.now()-t)})};
  try{w=new Worker(file,{type:'module'})}catch(e){end({ok:false,why:'new Worker threw: '+errText(e)});return}
  w.onerror=e=>end({ok:false,why:'error event: '+errText(e.message||e)+(e.filename?' at '+e.filename+':'+e.lineno:'')});
  w.onmessageerror=()=>end({ok:false,why:'messageerror'});
  w.onmessage=e=>{const d=e.data||{};if(ok(d))end({ok:true,answer:d})};
  if(hello)w.postMessage(hello);setTimeout(()=>end({ok:false,why:'no answer in '+max+' ms'}),max)});
const idb=(name,val)=>new Promise((res,rej)=>{const q=indexedDB.open(name,1);q.onupgradeneeded=()=>q.result.createObjectStore('s');q.onerror=()=>rej(q.error||new Error('open failed'));
  q.onsuccess=()=>{const db=q.result,t=db.transaction('s','readwrite'),p=t.objectStore('s').put(val,'k');p.onerror=()=>rej(p.error||new Error('put failed'));
    t.onerror=()=>rej(t.error||new Error('transaction failed'));t.onabort=()=>rej(t.error||new Error('transaction aborted'));
    t.oncomplete=()=>{const g=db.transaction('s').objectStore('s').get('k');g.onerror=()=>rej(g.error);g.onsuccess=()=>{db.close();res(g.result)}}}});
const jpeg=(w,h)=>new Promise(res=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');
  x.fillStyle='#1c2a44';x.fillRect(0,0,w,h);x.fillStyle='#c9c2b4';for(let i=0;i<w;i+=24)x.fillRect(i,0,6,h);c.toBlob(b=>res(b),'image/jpeg',.9)});

const resizes=[];addEventListener('resize',()=>resizes.push([ms(),innerWidth,innerHeight]));
function layoutNow(){const pr=document.createElement('div');
  pr.style.cssText='position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
  document.body.appendChild(pr);const cs=getComputedStyle(pr),px=s=>Math.round(parseFloat(s)*10)/10;
  const safe={top:px(cs.paddingTop),right:px(cs.paddingRight),bottom:px(cs.paddingBottom),left:px(cs.paddingLeft)};pr.remove();
  const box=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.right),Math.round(r.bottom)]};
  const W=innerWidth,H=innerHeight,doc=document.documentElement,vv=window.visualViewport;
  const main=box('main'),nav=box('body>nav'),head=box('header'),fig=box('#today .fig');
  // the tab bar's buttons and the visible content column must stay out of the safe-area insets
  const btns=[...document.querySelectorAll('body>nav button')].map(b=>b.getBoundingClientRect()),inSafe=r=>r.left>=safe.left-0.5&&r.right<=W-safe.right+0.5;
  const mainIn=document.querySelector('main')?(()=>{const m=document.querySelector('main'),c=getComputedStyle(m),r=m.getBoundingClientRect();return {left:Math.round(r.left+parseFloat(c.paddingLeft)),right:Math.round(r.right-parseFloat(c.paddingRight))}})():null;
  return {viewport:[W,H],screen:[screen.width,screen.height],dpr:devicePixelRatio,visual:vv?[Math.round(vv.width),Math.round(vv.height)]:null,
    portrait:matchMedia('(orientation:portrait)').matches,safe,scrollWidth:doc.scrollWidth,
    main,mainContent:mainIn,nav,header:head,figure:fig,navButtonsInSafe:btns.length>0&&btns.every(inSafe),
    contentInSafe:!!mainIn&&mainIn.left>=safe.left-0.5&&mainIn.right<=W-safe.right+0.5,noSideScroll:doc.scrollWidth<=W+1,resizes:resizes.slice(0,20)}}
/* the notification service's first answer (see the reminders step): asked once the app has started, while the other steps run */
const NOTIFY_READY_MS=300000;
let notifyReady=Promise.resolve({ok:false,why:'not asked',ms:0});
const notifyAsk=()=>{const LN=window.Capacitor?.Plugins?.LocalNotifications,t=performance.now(),took=()=>Math.round(performance.now()-t);
  if(!LN)return Promise.resolve({ok:false,why:'no LocalNotifications plugin',ms:0});
  return Promise.race([Promise.resolve(LN.checkPermissions()).then(()=>({ok:true,ms:took()}),e=>({ok:false,why:errText(e),ms:took()})),
    sleep(NOTIFY_READY_MS).then(()=>({ok:false,why:'no answer in '+NOTIFY_READY_MS/1000+' s',ms:took()}))])};
async function run(){
  R.started=await until(()=>window.appReady===true,90000);R.appReadyMs=ms();
  notifyReady=notifyAsk();
  await step('env',()=>{const C=window.Capacitor;
    return {href:location.href,protocol:location.protocol,origin:location.origin,ua:navigator.userAgent,
      capacitor:!!C,native:!!(C&&C.isNativePlatform&&C.isNativePlatform()),platform:C&&C.getPlatform?C.getPlatform():null,
      plugins:C&&C.Plugins?Object.keys(C.Plugins).sort():[],
      serviceWorker:'serviceWorker' in navigator,controller:!!(navigator.serviceWorker&&navigator.serviceWorker.controller),standalone:navigator.standalone,
      dwEntry:!!window.dwEntry,startFailCard:!!document.querySelector('#start-fail'),todayChars:(document.querySelector('#today')||{}).textContent?.length||0,
      title:document.title,errLog:localStorage.getItem('err_log'),screen:[screen.width,screen.height,devicePixelRatio],
      inner:[innerWidth,innerHeight],safeTop:getComputedStyle(document.documentElement).getPropertyValue('padding-top')}});
  // the screen as the page sees it (N12, the iPhone Duo): viewport, scale, safe areas (env() read through a probe), and whether the app
  // fits: nothing wider than the viewport, the content column and the tab bar inside the safe area; every resize while the check runs
  await step('layout',()=>layoutNow());
  await step('features',()=>({OffscreenCanvas:typeof OffscreenCanvas!=='undefined',createImageBitmap:typeof createImageBitmap!=='undefined',
    share:typeof navigator.share==='function',clipboardWrite:!!(navigator.clipboard&&navigator.clipboard.writeText),clipboardRead:!!(navigator.clipboard&&navigator.clipboard.readText),
    Notification:typeof Notification!=='undefined',PushManager:typeof PushManager!=='undefined',geolocation:!!navigator.geolocation,
    storagePersist:!!(navigator.storage&&navigator.storage.persist),storageEstimate:!!(navigator.storage&&navigator.storage.estimate),
    BroadcastChannel:typeof BroadcastChannel!=='undefined',ResizeObserver:typeof ResizeObserver!=='undefined',vibrate:typeof navigator.vibrate==='function',
    DataTransfer:typeof DataTransfer!=='undefined',webkitMessageHandlers:!!(window.webkit&&window.webkit.messageHandlers)}));
  await step('pageWebgl2',()=>{const c=document.createElement('canvas'),gl=c.getContext('webgl2');if(!gl)return {ok:false};
    const d=gl.getExtension('WEBGL_debug_renderer_info');return {ok:true,renderer:d?gl.getParameter(d.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),maxTex:gl.getParameter(gl.MAX_TEXTURE_SIZE)}});
  await step('pageOffscreenWebgl2',()=>{if(typeof OffscreenCanvas==='undefined')return {ok:false,why:'no OffscreenCanvas'};return {ok:!!new OffscreenCanvas(4,4).getContext('webgl2')}});
  // the app's own workers, each as the app starts it
  await step('asmWorker',()=>workerCheck('asm-worker.js',null,d=>'ready' in d,30000));
  await step('analysisWorker',()=>workerCheck('analysis-worker.js',{hello:1},d=>d.hello===1));
  await step('calWorker',()=>workerCheck('cal-worker.js',{op:'hello'},d=>d.hello===1));
  await step('smokeWorker',()=>workerCheck('smoke-worker.js',{go:1},d=>'webgl2' in d,30000));
  await step('caches',async()=>{if(!self.caches)return {ok:false,why:'no window.caches'};const c=await caches.open('dw-keep-smoke'),o={ok:true};
    // the app's own keys are relative (tag-request.js 'tagimg/<id>', resolved against capacitor://localhost/), so try that form and an https one
    for(const [k,key] of [['relative','tagimg/smoke'],['https','https://dw.invalid/smoke']]){try{await c.put(new Request(key),new Response('x',{headers:{'content-type':'image/jpeg'}}));
        const r=await c.match(new Request(key));o[k]=r?(await r.text())==='x':'put ok, match empty'}catch(e){o[k]='refused: '+errText(e)}}
    o.keys=(await caches.keys()).filter(n=>n.startsWith('dw-'));await caches.delete('dw-keep-smoke');o.ok=o.relative===true;return o});
  await step('indexedDB',async()=>{const o={};
    try{const got=await idb('dw-smoke',{n:42});o.ok=!!got&&got.n===42}catch(e){o.ok=false;o.why=errText(e)}
    // the app keeps pictures as Blobs (asm:out:<key>, assemble.js)
    try{const got=await idb('dw-smoke-blob',{blob:new Blob([new Uint8Array([1,2,3,4])],{type:'image/jpeg'})});o.blob=!!got&&got.blob instanceof Blob&&got.blob.size===4}catch(e){o.blob='refused: '+errText(e)}
    indexedDB.deleteDatabase('dw-smoke');indexedDB.deleteDatabase('dw-smoke-blob');
    if(indexedDB.databases)o.databases=(await indexedDB.databases()).map(d=>d.name+'@'+d.version);return o});
  await step('storage',async()=>{const o={};localStorage.setItem('dw_smoke','1');o.localStorage=localStorage.getItem('dw_smoke')==='1';localStorage.removeItem('dw_smoke');
    try{o.sessionStorage=(sessionStorage.setItem('dw_smoke','1'),sessionStorage.getItem('dw_smoke')==='1')}catch(e){o.sessionStorage=errText(e)}
    if(navigator.storage&&navigator.storage.persisted)o.persisted=await navigator.storage.persisted();
    if(navigator.storage&&navigator.storage.estimate){const e=await navigator.storage.estimate();o.quotaMB=Math.round((e.quota||0)/1e6);o.usageMB=Math.round((e.usage||0)/1e6)}
    return o});
  // native mode (N2): the app's own code knows it is the app, keeps its sharp copies and the calendar's copy under https keys, writes a
  // file for the share sheet (the sheet itself is not opened: it would cover the screenshots) and About shows no update controls
  await step('nativeMode',async()=>{const imp=f=>import(new URL('./'+f,location.href).href),c=await imp('core.js'),t=await imp('tag-request.js'),o={};
    o.isNative=c.isNative();o.homeNeeded=c.homeNeeded();o.iosInSafari=c.iosInSafari();o.appBase=c.appBase();o.keepKey=c.keepKey('tagimg/smoke');
    try{const cv=document.createElement('canvas');cv.width=cv.height=8;cv.getContext('2d').fillRect(0,0,8,8);
      await t.keepTagImg('smoke-n2',cv.toDataURL('image/jpeg'));const back=await t.tagImgOf('smoke-n2');o.keptCopy=typeof back==='string'&&back.startsWith('data:image/jpeg');
      await (await caches.open(c.TAGIMG_CACHE)).delete(c.keepKey('tagimg/smoke-n2'))}catch(e){o.keptCopy='failed: '+errText(e)}
    o.calKept=await new Promise(res=>{let w;try{w=new Worker('cal-worker.js',{type:'module'})}catch(e){res('new Worker threw: '+errText(e));return}
      const end=v=>{try{w.terminate()}catch(e){}res(v)};setTimeout(()=>end('no answer'),15000);w.onerror=e=>end('error: '+errText(e.message||e));
      const ics='BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n',url='https://cal.invalid/dw-smoke.ics';
      w.onmessage=e=>{const d=e.data||{};if(d.id===1)w.postMessage({op:'meta',id:2,url});else if(d.id===2){w.postMessage({op:'forget',id:3});end(d.kept!==false&&d.has===true)}};
      w.postMessage({op:'read',id:1,url,buf:new TextEncoder().encode(ics).buffer,from:'2026-12-01',days:1,tz:'UTC'})});
    try{const w=await c.nativePlugin('Filesystem').writeFile({path:'dw-smoke-n2.json',data:'{}',directory:'CACHE',encoding:'utf8'});o.cacheWrite=/^file:/.test(w.uri||'')}catch(e){o.cacheWrite='failed: '+errText(e)}
    o.sharePlugin=!!c.nativePlugin('Share');o.geoPlugin=!!c.nativePlugin('Geolocation');
    const ab=s=>document.querySelector(s);o.about={ver:ab('#about-ver')?.textContent,check:!!ab('#about-check')&&!ab('#about-check').hidden,update:!!ab('#about-update')&&!ab('#about-update').hidden,policy:!!ab('#about-policy')&&!ab('#about-policy').hidden};
    o.ok=o.isNative&&!o.homeNeeded&&!o.iosInSafari&&o.appBase==='https://marshalneubauer.github.io/DailyWardrobe/'&&/^https:/.test(o.keepKey)&&o.keptCopy===true&&o.calKept===true&&o.cacheWrite===true&&o.sharePlugin&&o.geoPlugin&&!o.about.check&&!o.about.update&&o.about.policy;
    return o});
  // reminders (N5): local notifications instead of Web Push. Nothing is scheduled here: the first schedule asks for permission, and
  // the system's question would cover the screenshots. The plugin answers (permission state, pending list, the tap listener), the app's
  // schedule for real dates has Date times, and Settings' reminder box shows the switches with no browser or Home Screen words
  await step('reminders',async()=>{const LN=window.Capacitor?.Plugins?.LocalNotifications,H=globalThis.HOOK,o={};if(!LN)return {ok:false,why:'no LocalNotifications plugin'};
    // the system's notification service first: on a freshly booted iOS 27 simulator its first answer comes 1-4 minutes after the app
    // asks (system log, runs 48029952496 and N12's: "Getting notification settings" at launch, "Got notification settings" 66-232 s
    // later, then every call answers at once). `notifyReady` (asked as the check starts) waits for that first answer up to
    // NOTIFY_READY_MS; `readyMs` says how long it took. If it never answers, the step fails as before.
    const rd=await notifyReady;o.readyMs=rd.ms;if(!rd.ok){o.ready='failed: '+rd.why;o.ok=false;return o}
    // then each plugin call within 100 s, as before
    const tm=(p,what)=>Promise.race([p,sleep(100000).then(()=>{throw new Error(what+': no answer in 100 s')})]);
    try{o.permission=(await tm(LN.checkPermissions(),'checkPermissions')).display}catch(e){o.permission='failed: '+errText(e)}
    try{const r=await tm(LN.getPending(),'getPending');o.pending=Array.isArray(r&&r.notifications)?r.notifications.length:'no list'}catch(e){o.pending='failed: '+errText(e)}
    try{const h=await tm(LN.addListener('localNotificationActionPerformed',()=>{}),'addListener');o.listener=!!h;if(h&&h.remove)await h.remove()}catch(e){o.listener='failed: '+errText(e)}
    const now=new Date(),d=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1),k=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
    const n=H&&H.localNotes?H.localNotes({[k]:'Navy suit · white shirt · navy tie'},{},'07:00'):[];o.notes=n.length;o.at=n[0]?n[0].schedule.at instanceof Date:false;
    try{H.renderRemindUI();const b=document.querySelector('#remind-box');o.box=b?b.textContent.replace(/\s+/g,' ').slice(0,160):null;o.switch=!!document.querySelector('#remind-sw');o.connOnly=!!b&&b.classList.contains('conn-only')}catch(e){o.box='failed: '+errText(e)}
    o.ok=['prompt','granted','denied'].includes(o.permission)&&typeof o.pending==='number'&&o.listener===true&&o.notes===1&&o.at&&o.switch&&!o.connOnly&&!/browser|Home Screen/i.test(o.box||'');
    return o});
  // dark by default (2026-12-08): a fresh install starts dark (data-theme set by the head script before first paint), the page and
  // the status bar plugin agree; the simulator runs in light mode, so this is the default, not the phone's setting
  await step('theme',async()=>{const SB=window.Capacitor?.Plugins?.SystemBars,o={};let saved=null;try{saved=localStorage.getItem('theme')}catch(e){}
    o.saved=saved;o.theme=document.documentElement.dataset.theme||'';o.bg=getComputedStyle(document.body).backgroundColor;
    o.phoneDark=matchMedia('(prefers-color-scheme: dark)').matches;o.button=document.querySelector('#theme-btn')?.getAttribute('aria-label')||null;
    o.systemBars=!!SB;if(SB&&SB.setStyle){try{await SB.setStyle({style:'DARK'});o.setStyle=true}catch(e){o.setStyle='failed: '+errText(e)}}
    o.ok=saved===null&&o.theme==='dark'&&o.bg==='rgb(13, 20, 27)'&&o.button==='Theme: dark'&&o.systemBars&&o.setStyle===true;return o});
  // a photo through Add's "One item" file input, as a picked photo arrives: the card gets its picture (not connected: no reading is asked)
  await step('fileInput',async()=>{const tab=document.querySelector('[data-act="tabTap"][data-page="add"]');if(tab)tab.click();await sleep(400);
    const input=/** @type {HTMLInputElement} */(document.querySelector('#add-one input[type=file]'));if(!input)return {ok:false,why:'no #add-one input'};
    const blob=await jpeg(1200,900),file=new File([blob],'smoke.jpg',{type:'image/jpeg'}),dt=new DataTransfer();dt.items.add(file);input.files=dt.files;
    input.dispatchEvent(new Event('change',{bubbles:true}));const H=globalThis.HOOK;
    const ok=await until(()=>H&&H.queue&&H.queue[0]&&!H.queue[0].busy,20000),q=H&&H.queue&&H.queue[0];
    return {ok:ok&&!!q&&!q.err,accept:input.accept,capture:input.getAttribute('capture'),card:q?Object.keys(q).filter(k=>!/^_/.test(k)).sort():null,err:q&&q.err||null,
      photo:!!(q&&(q.photo||q.img||q.dataUrl)),cards:document.querySelectorAll('#add .card').length}});
  // back to Today for the clean screenshot (smoke.sh takes screen-0-app.png as soon as the results are written; the overlay waits)
  await step('layoutToday',async()=>{const H=globalThis.HOOK;try{H.show('today')}catch(e){}scrollTo(0,0);await sleep(1500);return layoutNow()});
  R.pageErrors=pageErrors.slice(0,20);R.errLogAfter=localStorage.getItem('err_log');R.totalMs=ms();
  const s=R.steps;R.summary={appReady:R.started,asmWorker:!!s.asmWorker?.ok,asmWorkerGl:!!s.asmWorker?.answer?.gl,analysisWorker:!!s.analysisWorker?.ok,calWorker:!!s.calWorker?.ok,
    workerWebgl2:!!s.smokeWorker?.answer?.webgl2?.ok,pageWebgl2:!!s.pageWebgl2?.ok,cachesRelative:s.caches?.relative===true,cachesHttps:s.caches?.https===true,
    indexedDB:!!s.indexedDB?.ok,indexedDBBlob:s.indexedDB?.blob===true,fileInput:!!s.fileInput?.ok,noServiceWorker:!s.env?.serviceWorker,plugins:(s.env?.plugins||[]).includes('Filesystem'),nativeMode:!!s.nativeMode?.ok,reminders:!!s.reminders?.ok,darkDefault:!!s.theme?.ok,
    layoutFits:!!(s.layoutToday?.noSideScroll&&s.layoutToday?.contentInSafe&&s.layoutToday?.navButtonsInSafe)};
  const text=JSON.stringify(R);console.log('DW-SMOKE '+text);
  const C=window.Capacitor,FS=C&&C.Plugins&&C.Plugins.Filesystem;
  try{if(FS)await FS.writeFile({path:'dw-smoke.json',data:text,directory:'DOCUMENTS',encoding:'utf8'});R.wrote=!!FS}catch(e){console.log('DW-SMOKE write failed '+errText(e))}
  await sleep(8000);
  const box=document.createElement('pre');box.id='dw-smoke';
  box.style.cssText='position:fixed;left:0;right:0;top:0;z-index:99999;margin:0;padding:60px 10px 10px;background:rgba(0,0,0,.85);color:#7f7;font:11px/1.35 ui-monospace,monospace;white-space:pre-wrap;pointer-events:none';
  box.textContent='DW SMOKE '+ms()+' ms\n'+Object.entries(R.summary).map(([k,v])=>(v?'PASS ':'FAIL ')+k).join('\n')+(pageErrors.length?'\nerrors: '+pageErrors.slice(0,3).join(' | '):'');
  document.body.appendChild(box);
  // last: a camera input (capture="environment", as ui.js's close-up chooser) under the whole screen, a label as the app's are: the
  // workflow taps the screen (idb) and its second screenshot shows what opens; the simulator has no camera. (A click from code opens
  // nothing: WebKit wants a real tap, run 47897030708.)
  const lab=document.createElement('label');lab.id='dw-smoke-cam';lab.style.cssText='position:fixed;inset:0;z-index:99998;display:block;background:transparent';
  const cam=document.createElement('input');cam.type='file';cam.accept='image/*';cam.setAttribute('capture','environment');cam.className='vfile';lab.appendChild(cam);document.body.appendChild(lab);
  cam.addEventListener('change',()=>console.log('DW-SMOKE camera input changed: '+cam.files.length+' file(s)'));
  addEventListener('blur',()=>console.log('DW-SMOKE window blur (a picker took over)'));
  lab.addEventListener('click',e=>console.log('DW-SMOKE camera label tapped (trusted '+e.isTrusted+')'));
  console.log('DW-SMOKE camera input ready')}
run().catch(e=>console.log('DW-SMOKE crashed '+errText(e)));
