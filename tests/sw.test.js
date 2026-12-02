// Service worker: works offline after the first visit and serves one version at a time: a new release (a bumped CACHE in sw.js)
// is downloaded whole in the background and waits; the page says so, and Update switches to it and reloads (about.js).
const http=require('http'),fs=require('fs'),path=require('path');
module.exports=async({ok,chromium,ROOT})=>{
  let marker='',bump=0,slow=null,legacy=false,emptySw=0;
  const LEGACY=`const CACHE='dw-v1';self.addEventListener('install',e=>{e.waitUntil(self.skipWaiting())});self.addEventListener('activate',e=>{e.waitUntil(self.clients.claim())});
    self.addEventListener('fetch',e=>{const q=e.request;if(q.method!=='GET'||new URL(q.url).origin!==location.origin)return;e.respondWith(fetch(q,{cache:'no-cache'}))});`;
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webmanifest':'application/manifest+json','.png':'image/png'};
  const srv=http.createServer((q,r)=>{let u=q.url.split('?')[0];if(u.endsWith('/'))u+='index.html';const f=path.join(ROOT,u);
    fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}
      if(u==='/index.html'&&marker)d=Buffer.from(String(d).replace('<h1>Daily Wardrobe</h1>',`<h1>Daily Wardrobe ${marker}</h1>`));
      if(u==='/core.js'&&marker)d=Buffer.from(String(d)+`\n;window.__core='${marker}';`);   // a second file of the same release
      if(/\.js$/.test(u)&&u!=='/sw.js')d=Buffer.from(String(d)+`\n;(globalThis.__runs=globalThis.__runs||{})[${JSON.stringify(u)}]=(globalThis.__runs[${JSON.stringify(u)}]||0)+1;`);   // each script counts its runs (a deep link ran a module twice)
      if(u==='/sw.js'&&legacy)d=Buffer.from(LEGACY);
      if(u==='/sw.js'&&emptySw&&q.headers['service-worker']){emptySw--;d=Buffer.alloc(0)}   // the browser's own fetch of the script gets an empty 200
      if(u==='/sw.js'&&bump)d=Buffer.from(String(d).replace(/dw-v(\d+)/,(m,n)=>'dw-v'+(+n+bump)));
      if(slow&&slow.test(u)){setTimeout(()=>{r.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream'});r.end(d)},6000);return}
      r.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream','cache-control':'max-age=600'});r.end(d)})});
  const url=`http://127.0.0.1:${await require('./safeport').listenSafe(srv)}/`;
  const browser=await chromium.launch();const ctx=await browser.newContext();let page=await ctx.newPage();
  await page.goto(url);await page.waitForFunction(()=>navigator.serviceWorker&&navigator.serviceWorker.controller,null,{timeout:10000}).catch(()=>{});
  await page.reload();await page.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:5000}).catch(()=>{});
  ok(await page.evaluate(()=>!!navigator.serviceWorker.controller),'service worker controls the page');
  // one version at a time: the server's files change (a release), with and without a new version number
  const v0=await page.evaluate(async()=>{while(HOOK.appVersion()==null)await new Promise(r=>setTimeout(r,50));return HOOK.appVersion()});
  const seen=()=>page.evaluate(()=>({h:/v2/.test(document.querySelector('h1').textContent),core:window.__core||'',v:HOOK.appVersion()}));
  marker='v2';await page.reload();await page.waitForFunction(()=>window.appReady&&HOOK.appVersion()!=null);
  let s=await seen();
  ok(!s.h&&!s.core&&s.v===v0,'a reload stays on the installed version: no file of a newer release is mixed in');
  bump=1;slow=/app\.js$/;   // the release gets its number, and one of its files is slow to come (the old 4 s race served a mix here)
  await page.evaluate(()=>{window.__same=1;return HOOK.checkForUpdate()});
  await page.waitForFunction(()=>document.querySelector('#toast').classList.contains('on')&&/A new version is ready/.test(document.querySelector('#toast').textContent),null,{timeout:10000}).catch(()=>{});
  ok(await page.evaluate(()=>/A new version is ready/.test(document.querySelector('#toast').textContent)&&!!document.querySelector('#toast button')),'a bumped sw.js raises "A new version is ready" with Update');
  await page.evaluate(async()=>{window.__reg=await navigator.serviceWorker.getRegistration()});await page.waitForFunction(()=>!!window.__reg.waiting,null,{timeout:30000}).catch(()=>{});
  s=await seen();
  ok(await page.evaluate(()=>window.__same===1&&navigator.serviceWorker.getRegistration().then(g=>!!g.waiting&&g.active===navigator.serviceWorker.controller))&&!s.h&&s.v===v0,
    'the new version downloads and waits: the page is not reloaded and keeps its service worker');
  await page.reload();await page.waitForFunction(()=>window.appReady&&HOOK.appVersion()!=null);s=await seen();
  ok(!s.h&&!s.core&&s.v===v0,'a plain reload while it waits is still the old version, whole');
  slow=null;await page.evaluate(()=>{window.__same=1;return HOOK.checkForUpdate()});
  await page.evaluate(()=>HOOK.updateNow());
  await page.waitForFunction(()=>window.__same===undefined&&window.appReady&&HOOK.appVersion()!=null,null,{timeout:20000}).catch(()=>{});s=await seen();
  ok(s.h&&s.core==='v2'&&s.v===v0+1,`Update switches to the new service worker and reloads: every file is the new release (version ${s.v})`);
  ok(await page.evaluate(async()=>{const ks=await caches.keys();return ks.filter(k=>/^dw-v/.test(k)).length===1&&navigator.serviceWorker.getRegistration().then(g=>!g.waiting&&!g.installing)}),'the old version\'s cache is gone');
  // a version that was left waiting takes over when the app is next started
  marker='v3';bump=2;await page.evaluate(()=>HOOK.checkForUpdate());
  await page.evaluate(async()=>{window.__reg=await navigator.serviceWorker.getRegistration()});await page.waitForFunction(()=>!!window.__reg.waiting,null,{timeout:30000}).catch(()=>{});
  await page.close();page=await ctx.newPage();
  let v3=false;for(let i=0;i<20&&!v3;i++){await page.goto(url);await page.waitForFunction(()=>window.appReady&&HOOK.appVersion()!=null);v3=await page.evaluate(()=>/v3/.test(document.querySelector('h1').textContent)&&window.__core==='v3');
    if(!v3){await page.goto('about:blank');await new Promise(r=>setTimeout(r,250))}}   // the browser activates the waiting worker shortly after the last page went
  ok(v3&&await page.evaluate(v=>HOOK.appVersion()===v,v0+2),'a version left waiting is the one running after the app was closed and opened again');
  // a deep link (…/app/some/path) goes to the app's root, its query and #… kept, and every script runs once there (the restructure's
  // S5-0): index.html answered at the deep path ran a module twice, its tag's copy under the deep path and the root's for the imports
  const DEEP='some/deep/link?from=deep#x=1',deepRun=async()=>{const q=await ctx.newPage();await q.goto(url+DEEP).catch(()=>{});
    const r=await q.waitForFunction(()=>window.appReady,null,{timeout:15000}).then(()=>q.evaluate(()=>({href:location.href,runs:globalThis.__runs||{},
      nav:getComputedStyle(document.querySelector('nav')).position,today:!!document.querySelector('#n-today')}))).catch(e=>({href:q.url(),runs:{},err:e.message.slice(0,60)}));
    await q.close();const twice=Object.entries(r.runs).filter(([,n])=>n!==1).map(([f,n])=>f+' x'+n);
    return {...r,twice,n:Object.keys(r.runs).length}};
  const pageScripts=[...require('fs').readFileSync(require('path').join(ROOT,'index.html'),'utf8').matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map(m=>'/'+m[1]);
  const deepOk=r=>r.href===url+'?from=deep#x=1'&&r.nav==='fixed'&&r.today&&!r.twice.length&&pageScripts.every(f=>r.runs[f]===1)&&r.runs['/bus.js']===1;
  {const q=await ctx.newPage();const res=await q.goto(url+'lab/gl-bench.html?x=1',{waitUntil:'commit'}).catch(()=>null);const at=q.url(),st=res&&res.status();await q.close();
    ok(at===url+'lab/gl-bench.html?x=1'&&st===200,`a page that is there under a folder (lab/gl-bench.html) is shown, not sent to the root (${at}, ${st})`)}
  {const r=await deepRun();ok(deepOk(r),`online, a deep link goes to the app's root with its query and #… and every page script runs once (${r.href}, ${r.n} scripts, twice: ${r.twice.join(' ')||'none'}${r.err?', '+r.err:''})`)}
  // offline: the app shell still loads and renders
  await ctx.setOffline(true);
  {const r=await deepRun();ok(deepOk(r),`offline, a deep link goes to the app's root with its query and #… and every page script runs once (${r.href}, ${r.n} scripts, twice: ${r.twice.join(' ')||'none'}${r.err?', '+r.err:''})`)}await page.reload();await page.waitForSelector('#n-today',{timeout:5000}).catch(()=>{});
  ok((await page.textContent('h1')).includes('Daily Wardrobe')&&await page.$('#n-today')!==null,'app loads offline from the cache');
  ok(await page.evaluate(()=>'buildPlan' in HOOK&&typeof HOOK.buildPlan==='function'&&'figureSvg' in HOOK&&typeof HOOK.figureSvg==='function'&&typeof outfitMannequinSvg==='function'),'all scripts available offline');
  ok(await page.evaluate(()=>{const s=outfitMannequinSvg({kind:'vest',suit:{color:'#333'},shirt:{color:'#eee'},tie:{color:'#a00'}});return /viewBox="0 0 390 390"/.test(s)&&s.includes('fig-skin')}),'the traced mannequin\'s pose data comes from the cache offline (nothing fetched)');
  ok(await page.evaluate(()=>{const s=outfitMannequinSvg({kind:'vest',suit:{color:'#333'},shirt:{color:'#eee'},tie:{color:'#a00'}}),m=/class="fig-office" href="(data:image\/jpeg[^"]+)"/.exec(s);return m&&new Promise(r=>{const im=new Image();im.onload=()=>r(im.naturalWidth===200);im.onerror=()=>r(false);im.src=m[1]})}),'the office behind the mannequin comes with its pose offline (nothing fetched)');
  // a deep link offline: the app at its root, with its styles and scripts from this version's files
  {const q=await ctx.newPage();await q.goto(url+'some/deep/link').catch(()=>{});const st=await q.waitForFunction(()=>window.appReady,null,{timeout:15000}).then(()=>q.evaluate(()=>getComputedStyle(document.querySelector('nav')).position)).catch(e=>'failed: '+e.message.slice(0,60));await q.close();
    ok(st==='fixed',`offline, a deep link comes up styled and running (${st})`)}
  // (CR-5-05) the files in sub-folders too: the figure's poses (mq/*.js) and the watch pictures under a deep path
  {const q=await ctx.newPage();await q.goto(url+'some/deep/link').catch(()=>{});await q.waitForFunction(()=>window.appReady,null,{timeout:15000}).catch(()=>{});
    const sub=await q.evaluate(async()=>{const r=[];for(const f of ['mq/vest.js','mq/suit.js','mq/suit-open.js','mq/shirt-tie.js','mq/shirt-open.js','watch/suit.png'])r.push(await fetch(f).then(x=>x.ok?'':f+' '+x.status,e=>f+' failed'));
      return {bad:r.filter(Boolean),poses:typeof MQ_RAW!=='undefined'&&!!MQ_RAW&&Object.keys(MQ_RAW).length}}).catch(e=>({bad:['failed: '+e.message.slice(0,60)]}));await q.close();
    ok(!sub.bad.length&&sub.poses>=5,`offline, a deep link gets the files in sub-folders too: the figure's five poses and the watch (${JSON.stringify(sub)})`)}
  await ctx.setOffline(false);
  // cross-origin requests are not intercepted
  const sw=await page.evaluate(()=>fetch('https://example.invalid/x').then(()=>'ok',e=>'network error'));
  ok(sw==='network error','cross-origin requests pass through untouched');
  const manifest=await page.evaluate(()=>fetch('manifest.webmanifest').then(r=>r.json()));
  ok(manifest.display==='standalone'&&manifest.icons.length===4&&manifest.id==='./','web app manifest with an id and its icons, any and maskable apart');
  // home-screen icons: right sizes, and a photo (thousands of colours), not flat artwork
  const icons=await page.evaluate(()=>Promise.all([['apple-touch-icon.png',180],['icon-192.png',192],['icon-512.png',512]].map(([f,s])=>new Promise(res=>{const im=new Image();
    im.onload=()=>{const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');x.drawImage(im,0,0);const d=x.getImageData(0,0,c.width,c.height).data,set=new Set();
      for(let i=0;i<d.length;i+=4)set.add((d[i]>>2)<<12|(d[i+1]>>2)<<6|(d[i+2]>>2));res({f,ok:im.width===s&&im.height===s,colours:set.size})};im.onerror=()=>res({f,ok:false,colours:0});im.src=f}))));
  ok(icons.every(i=>i.ok&&i.colours>200),`home-screen icons are the outfit photo at 180/192/512 px (a 256-colour palette since 2026-11-14, dithered: a third of the bytes, no visible change) (${icons.map(i=>i.f+':'+i.colours).join(', ')})`);
  ok(/rel="apple-touch-icon" href="apple-touch-icon.png/.test(require('fs').readFileSync(require('path').join(__dirname,'..','index.html'),'utf8')),'iPhone home-screen icon is linked');
  // coming from the earlier service worker (network-first, took over by itself): the page already runs the new files, so the
  // new worker of that same version takes over quietly, with no prompt and no reload
  {legacy=true;marker='';bump=0;const c2=await browser.newContext(),p2=await c2.newPage();
    // each part is its own check: the earlier worker in charge, the new one in charge, no reload, no prompt (it failed once on a busy
    // cloud shard; the likely cause: about.js asked the waiting worker its version for 1.5 s, short for one still starting up, now 4 s)
    await p2.goto(url);const had=await p2.waitForFunction(()=>{const c=navigator.serviceWorker.controller;return !!c&&/sw\.js$/.test(c.scriptURL)},null,{timeout:20000}).then(()=>true,()=>false);
    ok(had,'the earlier service worker controls the page');
    legacy=false;await p2.reload();await p2.waitForFunction(()=>window.appReady&&HOOK.appVersion()!=null);
    await p2.evaluate(()=>{window.__same=1});
    const took=await p2.evaluate(async()=>{const t0=Date.now();while(Date.now()-t0<30000){const c=navigator.serviceWorker.controller;if(c&&await HOOK.aboutAsk(c,4000)===HOOK.appVersion())return true;await new Promise(r=>setTimeout(r,200))}return false});
    const after=await p2.evaluate(()=>({same:window.__same===1,toast:document.querySelector('#toast').textContent})).catch(e=>({gone:e.message.split('\n')[0]}));
    ok(took,'after the earlier service worker, the new one of the same version takes over by itself');
    ok(after.same,`... without reloading the page (${JSON.stringify(after)})`);
    ok(!after.gone&&!/new version/.test(after.toast),`... and without "A new version is ready" (${JSON.stringify(after)})`);
    await c2.close()}
  // an empty sw.js from the browser's own update check (audit D1-3-07) installs and waits; the page sees it doesn't answer and fetches
  // sw.js again, so a whole copy replaces it, and the next start (offline here) is the app, not the browser's error page
  {const c3=await browser.newContext(),p3=await c3.newPage();await p3.goto(url);
    await p3.waitForFunction(()=>!!navigator.serviceWorker.controller,null,{timeout:20000}).catch(()=>{});
    await p3.waitForFunction(()=>window.appReady&&HOOK.appVersion()!=null);
    const ask=()=>p3.evaluate(async()=>{const g=await navigator.serviceWorker.getRegistration();return {active:g.active&&await HOOK.aboutAsk(g.active,3000),waiting:g.waiting?await HOOK.aboutAsk(g.waiting,3000)||'no answer':null,installing:!!g.installing}});
    emptySw=1;await p3.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update()});
    const broken=await ask();
    let fixed=broken;for(let i=0;i<40&&fixed.waiting!==fixed.active;i++){await new Promise(r=>setTimeout(r,1000));fixed=await ask()}
    ok(broken.waiting==='no answer'||broken.waiting===broken.active,`an empty sw.js from the browser's update check installs and waits (${JSON.stringify(broken)})`);
    ok(fixed.waiting===fixed.active&&fixed.active>0,`the page fetches sw.js again and a whole copy replaces the empty one (${JSON.stringify(fixed)})`);
    // (the browser activates the waiting worker shortly after the last page went: until no worker waits, start again)
    await p3.close();await c3.setOffline(true);const p4=await c3.newPage();let up=null;
    for(let i=0;i<20;i++){await p4.goto(url).catch(()=>{});
      up=await p4.waitForFunction(()=>window.appReady,null,{timeout:15000}).then(()=>p4.evaluate(async()=>{if((await navigator.serviceWorker.getRegistration()).waiting)return false;const c=navigator.serviceWorker.controller;return c&&await HOOK.aboutAsk(c,3000)>0||'its service worker doesn\'t answer'}),()=>'not the app');
      if(up!==false)break;await p4.goto('about:blank');await new Promise(r=>setTimeout(r,500))}
    ok(up===true,`the next start, offline, is the app with a whole service worker in charge (${up})`);
    emptySw=0;await c3.close()}
  await browser.close();srv.close();
};
module.exports.serviceWorkers=true;   // (its own server: the runner's contexts block service workers otherwise, tests/run.js)
