// The iOS app's native mode (PLAN.md N2): the same files in a Capacitor shell, told apart by window.Capacitor.isNativePlatform() (core.js
// isNative). Here a stand-in Capacitor with the three plugins the web code calls (Filesystem, Share, Geolocation), on Chromium and WebKit
// with touch: no Home Screen or Safari wording and no setup step for it, About without updates (the version, no Check for updates or
// Update) and with the privacy policy link, invitation links built from the published app's address, Download backup and the import
// template through Filesystem + Share (a closed share sheet keeps nothing), the Packing list's Share through the plugin, and "Use my
// location" through the plugin, kept to 2 decimals. Then the same page without Capacitor: About as before, no policy link, links from
// the page's own address. (The real WKWebView, Cache Storage's https keys and the start-up card's words: native/smoke, ios.yml.)
module.exports=async({ok,engines,url,settle,WARDROBES})=>{
  for(const [eng,launch] of engines){let browser;
    try{browser=await launch()}catch(e){ok(false,`${eng}: the browser starts (${e.message.split('\n')[0]})`);continue}
    try{await run(eng,browser,{ok,url,settle,WARDROBES})}finally{await browser.close()}}
};
const PUBLIC='https://marshalneubauer.github.io/DailyWardrobe/';
/* the stand-in: what Capacitor's bridge puts on the page before any script, with the plugins logging what they are asked */
const NATIVE=()=>{const log=window.__nat=[];
  window.Capacitor={isNativePlatform:()=>true,Plugins:{
    Filesystem:{writeFile:async o=>{log.push({k:'write',path:o.path,dir:o.directory,enc:o.encoding,data:o.data});return {uri:'file:///cache/'+o.path}}},
    Share:{share:async o=>{log.push({k:'share',...o});if(window.__cancel)throw new Error('Share canceled');return {}}},
    Geolocation:{getCurrentPosition:async o=>{log.push({k:'geo',o});return {coords:{latitude:29.375912,longitude:47.977418,accuracy:20}}}}}};
  window.DW_IOS=true;window.SETUP_AUTO=true;localStorage.setItem('tour_seen','1')};
const shown=(p,sel)=>p.evaluate(s=>{const e=document.querySelector(s);return !!e&&e.getBoundingClientRect().height>0&&getComputedStyle(e).display!=='none'},sel);
async function run(eng,browser,{ok,url,settle,WARDROBES}){
  const T=eng+': ';
  const IPHONE='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
  const open=async(native)=>{const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:eng==='Chromium',locale:'en-US',userAgent:IPHONE});
    await ctx.route(/open-meteo\.com/,r=>r.fulfill({status:503,headers:{'content-type':'application/json','access-control-allow-origin':'*'},body:'{}'}));
    await ctx.route('https://w.test/**',r=>r.fulfill({status:503,headers:{'content-type':'application/json','access-control-allow-origin':'*'},body:'{"error":"server"}'}));
    await ctx.route('https://other.test/**',r=>r.fulfill({status:200,headers:{'content-type':'application/json','access-control-allow-origin':'*','access-control-allow-headers':'*'},body:'{}'}));
    if(native)await ctx.addInitScript(NATIVE);else await ctx.addInitScript(()=>{window.DW_IOS=true;localStorage.setItem('tour_seen','1')});
    const p=await ctx.newPage();p.reqs=[];p.on('request',q=>{if(/^https:\/\/(w|other)\.test\//.test(q.url())&&q.method()!=='OPTIONS')p.reqs.push({url:q.url(),v:q.headers()['x-app-version']||''})});p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));p.setDefaultTimeout(8000);
    await p.goto(url);await p.waitForFunction(()=>window.appReady);return p};
  const tap=async(p,sel,ms)=>{const l=p.locator(sel).first();await l.scrollIntoViewIfNeeded();await l.tap();await settle(p,ms||300)};
  const log=(p,k)=>p.evaluate(k=>window.__nat.filter(x=>x.k===k),k);

  const p=await open(true);
  // ---- the setup: no Home Screen step, and an invitation is pasted (a tapped link opens Safari, not the app)
  await p.waitForFunction(()=>!!document.querySelector('#setup.on'));
  const su=await p.evaluate(()=>({steps:HOOK.SETUP_STEPS.join(','),t:document.querySelector('#su-step').textContent}));
  ok(su.steps==='welcome,week,wear,weather,connect,done',T+`the setup has no Home Screen step in the app, though the phone is an iPhone (${su.steps})`);
  ok(/Paste it at the Connection step/.test(su.t)&&!/Open that link again/.test(su.t),T+'Welcome says to paste an invitation link, not to open it again');
  await p.evaluate(()=>HOOK.setupClose());await settle(p,300);
  const C=await p.evaluate(async()=>{const c=await import(new URL('./core.js',location.href).href);
    localStorage.setItem('worker_url','https://w.test/');localStorage.setItem('app_token','abc123');
    const r={native:c.isNative(),safari:c.iosInSafari(),need:c.homeNeeded(),stand:c.homeStandalone(),link:c.myInviteLink(),key:c.keepKey('tagimg/x')};
    localStorage.removeItem('worker_url');localStorage.removeItem('app_token');return r});
  ok(C.native&&!C.safari&&!C.need&&C.stand,T+'in the app: native, not in Safari, no Home Screen needed (core.js isNative, iosInSafari, homeNeeded)');
  ok(C.link===PUBLIC+'#invite=abc123&w='+encodeURIComponent('https://w.test/'),T+`"Copy my invitation link" gives the published app's address, not capacitor:// (${C.link})`);
  ok(C.key==='tagimg/x',T+'on http(s) the kept copies keep their relative keys (core.js keepKey)');

  // ---- x-app-version: every request to the server names the app's version (sw.js CACHE's number); other sites get nothing new
  const VER=await p.evaluate(async()=>/dw-v(\d+)/.exec(await (await fetch('sw.js')).text())[1]);
  const hv=async q=>{q.reqs.length=0;await q.evaluate(async()=>{localStorage.setItem('worker_url','https://w.test/');localStorage.setItem('app_token','abc123');const go=(u,o)=>fetch(u,o).catch(()=>null);
      await go('https://w.test/me',{headers:{'x-app-token':'abc123'}});await go('https://w.test/img/a.jpg');await go(new Request('https://w.test/sync',{method:'POST',headers:{'x-app-token':'abc123','content-type':'application/json'},body:'{}'}));
      await go('https://other.test/photo.jpg');localStorage.removeItem('worker_url');localStorage.removeItem('app_token')});await settle(q,200);
    const by=k=>q.reqs.filter(r=>r.url.includes(k)).map(r=>r.v);return {me:by('/me'),img:by('/img/'),sync:by('/sync'),other:by('other.test')}};
  const H=await hv(p);
  ok(H.me[0]===VER&&H.img[0]===VER&&H.sync[0]===VER,T+'in the app every request to the server carries x-app-version: '+VER+' (with the code, to its address, a Request: '+JSON.stringify(H)+')');
  ok(H.other.length===1&&H.other[0]==='',T+'another site gets no x-app-version (it would need a preflight)');
  ok(await p.evaluate(async()=>{const c=await import(new URL('./core.js',location.href).href),o=c.withAppVer('https://w.test/',{headers:{'x-app-token':'t'},method:'POST'},'7');
    return o.method==='POST'&&o.headers.get('x-app-version')==='7'&&o.headers.get('x-app-token')==='t'&&c.withAppVer('u',undefined,'')===undefined&&c.appVerOf("const CACHE='dw-v612';")==='612'}),T+'withAppVer keeps the other headers and options; appVerOf reads CACHE\'s number');

  // ---- About: the version, no update controls, the privacy policy
  await p.evaluate(()=>HOOK.openSettings('about'));await settle(p,700);
  const ab=await p.evaluate(()=>({ver:document.querySelector('#about-ver').textContent,sum:document.querySelector('#sum-about').textContent,href:(document.querySelector('#about-policy a')||{}).href}));
  ok(/^Version \d+$/.test(ab.ver)&&!/update/i.test(ab.sum),T+`About says the version and nothing of updates (${ab.ver}; ${ab.sum})`);
  ok(!(await shown(p,'#about-check'))&&!(await shown(p,'#about-update')),T+'no "Check for updates" and no Update button: the App Store updates the app');
  ok(await shown(p,'#about-privacy')&&!(await shown(p,'#home-again')),T+'no "Add to Home Screen" in About');
  await tap(p,'#about-privacy summary',300);
  ok(await shown(p,'#about-policy a')&&ab.href===PUBLIC+'privacy.html',T+`the Privacy fold links the privacy policy (${ab.href})`);
  ok(await p.evaluate(()=>HOOK.checkForUpdate(true)).then(v=>v===null)&&!(await p.evaluate(()=>/new version/i.test(document.querySelector('#toast').textContent))),T+'a check for updates does nothing and offers no Update toast');

  // ---- Download backup: Filesystem + Share
  await p.evaluate(()=>HOOK.openSettings('backup'));await settle(p,700);
  await p.evaluate(()=>localStorage.removeItem('backup_file_at'));
  await tap(p,'#sp-backup button[data-act="backupSaveTap"]',300);
  await p.waitForFunction(()=>window.__nat.some(x=>x.k==='share'));
  const [w]=await log(p,'write'),[s]=await log(p,'share');let js=null;try{js=JSON.parse(w.data)}catch{}
  ok(/^daily-wardrobe-\d{4}-\d\d-\d\d\.json$/.test(w.path)&&w.dir==='CACHE'&&w.enc==='utf8'&&js&&js.app==='daily-wardrobe'&&Array.isArray(js.items),T+`Download backup writes the backup file to the app's cache folder (${w.path})`);
  ok(s.files&&s.files[0]==='file:///cache/'+w.path&&await p.evaluate(()=>!!localStorage.getItem('backup_file_at')),T+'then opens the share sheet with it ("Save to Files"), and notes a copy was kept');
  await p.evaluate(()=>{localStorage.removeItem('backup_file_at');window.__cancel=true;window.__nat.length=0});
  await tap(p,'#sp-backup button[data-act="backupSaveTap"]',300);await p.waitForFunction(()=>window.__nat.some(x=>x.k==='share'));await settle(p,300);
  ok(await p.evaluate(()=>!localStorage.getItem('backup_file_at')&&!/couldn’t/.test(document.querySelector('#toast').textContent)),T+'a share sheet closed without saving notes no copy and says nothing went wrong');
  await p.evaluate(()=>{window.__cancel=false;window.__nat.length=0;HOOK.closeSettings()});await settle(p,400);

  // ---- the import template: Filesystem + Share
  await p.evaluate(()=>HOOK.kitImportOpen());await p.waitForSelector('#kitsheet.on [data-act="kitTemplateTap"]');await settle(p,400);
  await tap(p,'#kitsheet [data-act="kitTemplateTap"]',300);await p.waitForFunction(()=>window.__nat.some(x=>x.k==='share'));
  const [tw]=await log(p,'write'),[ts]=await log(p,'share');
  ok(tw.path==='wardrobe-template.csv'&&/^Type,Color,/.test(tw.data)&&ts.files[0]==='file:///cache/wardrobe-template.csv',T+'"Download a template" saves the CSV through the share sheet too');
  await p.evaluate(()=>{HOOK.kitClose();window.__nat.length=0});await settle(p,400);

  // ---- Use my location: the plugin, 2 decimals
  await p.evaluate(()=>HOOK.openSettings('weather'));await settle(p,700);
  await tap(p,'#sp-weather button[data-act="myLocTap"]',300);
  await p.waitForFunction(()=>!!HOOK.settings.location);
  const loc=await p.evaluate(()=>({...HOOK.settings.location,geo:window.__nat.filter(x=>x.k==='geo').length}));
  ok(loc.geo===1&&loc.lat===29.38&&loc.lon===47.98&&/29\.38° N, 47\.98° E/.test(loc.name),T+`"Use my location" asks the app's location plugin and keeps 2 decimals (${loc.lat}, ${loc.lon}: ${loc.name})`);
  await p.evaluate(()=>{HOOK.closeSettings();window.__nat.length=0});await settle(p,400);

  // ---- Packing list: Share through the plugin
  await p.evaluate(`(()=>{const W=${WARDROBES};HOOK.items=W.realistic.map(i=>({...i}));HOOK.settings.workdays=[1,2,3,4,5];HOOK.settings.blazerDays=[4];HOOK.settings.daysOff=[];HOOK.weather={};HOOK.climate=null;HOOK.TODAY_OVERRIDE='2026-11-11T12:00:00';
    localStorage.removeItem('pack_trip');localStorage.removeItem('pack_marks');HOOK.packT=null;HOOK.dayRecs={};HOOK.cache={};HOOK.sel=new Date(2026,10,11);HOOK.view={y:2026,m:10};HOOK.openPack()})()`);
  await p.waitForSelector('#pk-share');await settle(p,400);
  await tap(p,'#pk-share',300);await p.waitForFunction(()=>window.__nat.some(x=>x.k==='share'));
  ok(await p.evaluate(()=>{const s=window.__nat.find(x=>x.k==='share');return s.title==='Packing list'&&s.text===HOOK.packNow.text&&!s.files}),T+'the Packing list\'s Share hands the list to the app\'s share sheet');
  ok(!p.errs.length,T+'no page errors in the app: '+p.errs.join(' | '));
  await p.context().close();

  // ---- the same page in a browser tab: as before
  const q=await open(false);
  await q.evaluate(()=>HOOK.openSettings('about'));await settle(q,700);
  ok(await shown(q,'#about-check')&&await q.evaluate(()=>document.querySelector('#about-policy').hidden),T+'in a browser About keeps "Check for updates" and shows no policy link (the web is unchanged)');
  const W=await q.evaluate(async()=>{const c=await import(new URL('./core.js',location.href).href);localStorage.setItem('worker_url','https://w.test/');localStorage.setItem('app_token','abc123');
    return {native:c.isNative(),link:c.myInviteLink(),own:location.origin+location.pathname,safari:c.iosInSafari()}});
  ok(!W.native&&W.link.startsWith(W.own+'#invite=')&&W.safari,T+'and invitation links come from the page\'s own address; an iPhone tab is still Safari');
  const HW=await hv(q);
  ok([...HW.me,...HW.img,...HW.sync,...HW.other].length===4&&[...HW.me,...HW.img,...HW.sync,...HW.other].every(v=>v===''),T+'in a browser no request carries x-app-version (the web sends nothing new): '+JSON.stringify(HW));
  ok(!q.errs.length,T+'no page errors in the browser: '+q.errs.join(' | '));
  await q.context().close();
}
