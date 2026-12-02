/* Daily Wardrobe service worker.
   One version at a time: installing downloads every app file afresh (past the browser's HTTP cache) into this version's own
   cache, and the page is then served from that cache only, so it never runs some files of one release and some of the next
   (the old network-first handler with its 4 s race did, on a slow connection right after a release), and it works offline.
   A new version installs in the background and WAITS: it takes over when the app is next started, or at once when the page
   asks ({type:'skipWaiting'}, about.js: the "Update" button, which then reloads). So a release reaches phones only when
   CACHE below is bumped: this file must change for the browser to see a new version.
   A request sent with cache:'no-store' is left to the network (about.js checks for a newer sw.js that way).
   Cross-origin requests (the AI worker, weather) are never cached. Caches named dw-keep-* hold the app's own data
   (the sharp tagging copies, tag-request.js) and survive updates. */
const CACHE='dw-v592';
const ASSETS=['./','index.html','styles.css','merge.js','bus.js','core.js','planner-rules.js','planner-dials.js','planner.js','analysis.js','analysis-worker.js','detect.js','srgb.js','photo-keys.js','mannequin.js','mq/vest.js','mq/suit.js','mq/suit-open.js','mq/shirt-tie.js','mq/shirt-open.js','draw-tex.js','draw-accessories.js','draw-clothes.js','draw.js','app.js','days.js','back.js','act.js','add.js','add-ids.js','fields.js','look-base.js','add-paste.js','add-card.js','add-more.js','add-sheet.js','add-save.js','add-keep.js','item-photo.js','item-view.js','itemsheet.js','history.js','missed.js','locks.js','pickscore.js','scorecard.js','today-plan.js','today.js','today-photofold.js','today-picture.js','today-gestures.js','month.js','photos.js','locale.js','settings.js','daysoff.js','weather.js','toast.js','who.js','theme.js','start.js','nav.js','ui.js','safety.js','dress.js','tag-request.js','migrate.js','measure.js','tagging.js','own-lists.js','pattern-read.js','asm-keys.js','assemble.js','asm-color.js','asm-watch.js','asm-pocket.js','asm-kinds.js','asm-ocp.js','asm-look.js','asm-cm-job.js','asm-today.js','asm-cm-page.js','watch/suit.png','watch/vest.png','watch/shirt-tie.png','watch/shirt-open.png','watch/leather.jpg','asm-gl.js','asm-worker.js','stats.js','care.js','cost.js','fav.js','wardrobe.js','colpick-new.js','colpick-read.js','colpick.js','checklist.js','look.js','pack.js','shop.js','sync-status.js','sync.js','sync-photos.js','snapshots.js','backupfile.js','account.js','remind.js','setup.js','kit-sample.js','kit-import.js','kit.js','uniform.js','calendar.js','calparse.js','cal-worker.js','about.js','sw.js','manifest.webmanifest','icon-192.png','icon-512.png','apple-touch-icon.png'];
// cache:'no-cache' revalidates each file with the server (ETag / Last-Modified): an unchanged file comes back as a small 304 instead of
// being downloaded in full on every release ('reload' fetched all of them, about 1 MB, and twice on a first visit) (audit 2026-11-13)
// (self, typed as what it is: a service worker's global scope, for the type check; the same object)
const sw=/** @type {ServiceWorkerGlobalScope} */(/** @type {unknown} */(self));
const ROOT=new URL('./',location.href),SCOPE=ROOT.pathname;   // the app's root, sw.js's folder (start.js registers it with that scope): '/DailyWardrobe/' on GitHub Pages, '/' in the tests
/* only a whole file is kept (audit 2026-12-01, D1-3-01): an answer that is not a 200, is empty, or is an HTML page where a script, a
   stylesheet, a picture or the manifest belongs (a filter's block page or a host's error page sent as 200) fails the whole download, as
   cache.addAll's refusal of a 404 did; the install then fails (the next start tries again) and a refresh keeps the cache as it was */
const fileOk=(u,r,b)=>{if(!r.ok||!b.length)return false;if(u==='./'||u==='index.html')return true;
  let i=0;while(i<b.length&&b[i]<=32)i++;
  return !/html/i.test(r.headers.get('content-type')||'')&&!(/\.(js|css|webmanifest)$/.test(u)&&b[i]===60)};   // (60: '<')
async function fetchAll(cache,how){
  const got=await Promise.all(ASSETS.map(async u=>{const q=new Request(u,how),r=await fetch(q);
    if(!fileOk(u,r,new Uint8Array(await r.clone().arrayBuffer())))throw new Error('sw.js: '+u+' did not arrive whole ('+r.status+')');
    return [q,r]}));
  await Promise.all(got.map(([q,r])=>cache.put(q,r)))}   // (all at once, as addAll stores them)
sw.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>fetchAll(c,{cache:'no-cache'})))});
sw.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE&&!k.startsWith('dw-keep-')).map(k=>caches.delete(k)))).then(()=>sw.clients.claim()))});
sw.addEventListener('message',e=>{const d=e.data||{};
  if(d.type==='skipWaiting')sw.skipWaiting();
  else if(d.type==='version'&&e.ports&&e.ports[0])e.ports[0].postMessage({version:+CACHE.replace(/\D+/g,'')||null});
  else if(d.type==='refresh'&&e.ports&&e.ports[0]){const port=e.ports[0];e.waitUntil(refresh().then(r=>port.postMessage(r),()=>port.postMessage({ok:false})))}
  else if(d.type==='tidy')e.waitUntil(tidy())});
/* {type:'tidy'} (about.js, at start-up): an older version's cache left behind (activate deletes them, but a version taken over at a
   relaunch left the one before on the phone, audit 2026-12-01) goes, and so does an interrupted refresh's copy; never a newer version's
   (one installed and waiting) nor the app's own data (dw-keep-*) */
let refreshing=0;
async function tidy(){const v=verOf(CACHE);
  for(const k of await caches.keys()){const m=/^dw-v(\d+)(-r)?$/.exec(k);
    if(m&&k!==CACHE&&(+m[1]<v||k===CACHE+'-r'&&!refreshing))await caches.delete(k)}}
/* {type:'refresh'} (index.html's start-up catcher, after a page file failed: all or nothing, A1, 2026-11-28): is a newer version
   published? -> {newer:true}, and the page takes it (registration.update, skipWaiting). Else this version's files again, past every
   cache (cache:'reload'), into CACHE+'-r'; only when every one arrived are they copied over this version's cache, so a cache stored
   with a mix during a deploy is mended, and offline (or a file still missing) the cache stays as it was -> {ok}. A release that changes
   a file bumps CACHE (tests/assets.test.js), so the network's files under the same CACHE are this version's. */
const verOf=s=>+String(s).replace(/\D+/g,'')||0;
async function refresh(){
  let latest=null;try{const r=await fetch('sw.js?check='+Date.now(),{cache:'no-store'});const m=r.ok&&/const CACHE='([^']+)'/.exec(await r.text());if(m)latest=m[1]}catch{}
  if(latest&&verOf(latest)>verOf(CACHE))return {newer:true};
  const tmp=CACHE+'-r';refreshing++;
  try{const c=await caches.open(tmp);await fetchAll(c,{cache:'reload'});
    const main=await caches.open(CACHE);for(const q of await c.keys()){const r=await c.match(q);if(r)await main.put(q,r)}
    await caches.delete(tmp);return {ok:true}}
  catch{await caches.delete(tmp).catch(()=>{});return {ok:false}}
  finally{refreshing--}}
sw.addEventListener('fetch',e=>{
  const req=e.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==location.origin||req.cache==='no-store')return;   // let the browser handle it
  e.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const hit=await cache.match(req,{ignoreSearch:true});
    if(hit)return hit;
    // a page asked for under another folder (â€¦/app/some/path) goes to the app's root instead, keeping its query (its #â€¦ stays
    // too: a redirect without one keeps the link's), so the page and every module it imports have one address each: index.html
    // at the deep path ran a module twice (its tag's copy there, the root's for the imports, whose base is the cached file's
    // address; the restructure's S5-0); a page that is there (lab/) is shown as before, so only a 404 or no connection redirects
    const deep=req.mode==='navigate'&&url.pathname.startsWith(SCOPE)&&url.pathname.slice(SCOPE.length).includes('/');
    const root=()=>Response.redirect(ROOT.href+url.search,302);
    // a deep link (â€¦/app/some/path) is answered with index.html offline, whose styles.css and scripts then resolve under that path:
    // one of this version's files asked for under another folder is that file (the page came up unstyled, audit 2026-11-13); matched by
    // the end of the path, so the files in sub-folders (mq/, watch/) are found too (CR-5-05: offline, the figure's poses didn't load)
    const name=ASSETS.find(a=>a!=='./'&&url.pathname.endsWith('/'+a));
    if(deep&&name==='index.html')return root();
    if(name){const same=await cache.match(name);if(same)return same}
    // not one of this version's files (or the cache was cleared): the network, kept for offline use
    try{
      const res=await fetch(req,{cache:'no-cache'});
      if(res&&res.ok)cache.put(req,res.clone());
      if(deep&&!(res&&res.ok))return root();
      return res;
    }catch(err){
      if(deep)return root();
      const page=req.mode==='navigate'&&await cache.match('index.html');
      if(page)return page;
      throw err;
    }
  })());
});
/* the morning reminder (remind.js, worker.js sendReminders): a push with no text; the notification shows the line the app kept for
   today in dw-keep-remind (remind.json), or a plain one when there is none. A tap brings the app up. */
const dayKey=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
/* a cleaning reminder (care.json, care.js careReminders) is added under the outfit line, or is the notification by itself when the
   morning reminder is off */
async function reminderNote(){let line='',care='';const k=dayKey(new Date());
  try{const c=await caches.open('dw-keep-remind'),r=await c.match('remind.json'),q=await c.match('care.json');if(r)line=(await r.json())[k]||'';if(q)care=(await q.json())[k]||''}catch{}
  if(care&&!line)return sw.registration.showNotification('Due for cleaning',{body:care,icon:'icon-192.png',badge:'icon-192.png',tag:'dw-morning'});
  return sw.registration.showNotification('Todayâ€™s outfit',{body:(line||'Open the app to see what to wear today.')+(care?'\n'+care:''),icon:'icon-192.png',badge:'icon-192.png',tag:'dw-morning'})}
sw.addEventListener('push',e=>{e.waitUntil(reminderNote())});
sw.addEventListener('notificationclick',e=>{e.notification.close();
  e.waitUntil(sw.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{const c=cs.find(x=>'focus' in x);return c?c.focus():sw.clients.openWindow('./')}))});