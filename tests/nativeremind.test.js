// The reminders in the iOS app (App Store run N5): no Web Push there, so remind.js schedules the same lines as the phone's own local
// notifications (Capacitor's LocalNotifications plugin, here a stand-in that keeps what is pending). On Chromium and WebKit with touch:
// the scheduling itself (remind.js localNotes: dates, the time, the 14-day window, a time already gone, the words sw.js's push shows),
// then Settings → Schedule as a person uses it: shown without a connection and with no browser or Home Screen words, the first switch
// asks for permission and schedules each coming workday, a new time and a workday switched off schedule again, switching off cancels
// everything, a refused permission leaves it off and says where to allow it, notifications switched off in the phone's settings turn
// it off at the next refresh, the app starting again schedules again, and a tapped notification opens Today. Last, the same page in a
// browser tab keeps main's Web Push box (tests/remind.test.js checks its server side).
module.exports=async({ok,engines,url,settle})=>{
  for(const [eng,launch] of engines){let browser;
    try{browser=await launch()}catch(e){ok(false,`${eng}: the browser starts (${e.message.split('\n')[0]})`);continue}
    try{await run(eng,browser,{ok,url,settle})}finally{await browser.close()}}
};
/* the stand-in: the bridge's plugin, keeping pending notifications in sessionStorage so a reload (the app started again) sees them */
const NATIVE=()=>{const log=window.__ln=[],store='__pend',get=()=>new Map(JSON.parse(sessionStorage.getItem(store)||'[]')),put=m=>sessionStorage.setItem(store,JSON.stringify([...m]));
  let perm=sessionStorage.getItem('__perm')||'prompt';window.__perm=v=>{perm=v;sessionStorage.setItem('__perm',v)};
  window.__pending=()=>[...get().values()].sort((a,b)=>a.id-b.id);window.__lis={};
  const LN={checkPermissions:async()=>({display:perm}),
    requestPermissions:async()=>{log.push('ask');window.__perm(window.__deny?'denied':'granted');return {display:perm}},
    getPending:async()=>({notifications:window.__pending().map(n=>({id:n.id,title:n.title,body:n.body,extra:n.extra}))}),
    cancel:async o=>{log.push('cancel');const m=get();for(const n of o.notifications)m.delete(Number(n.id));put(m)},
    schedule:async o=>{log.push('schedule');const m=get();
      for(const n of o.notifications){if(!(n.schedule&&n.schedule.at instanceof Date))throw new Error('schedule.at is not a Date');if(!Number.isInteger(n.id))throw new Error('id not an integer');
        m.set(n.id,{...n,at:n.schedule.at.getTime()})}put(m);return {notifications:o.notifications.map(n=>({id:n.id}))}},
    addListener:async(ev,fn)=>{window.__lis[ev]=fn;return {remove:async()=>{}}}};
  window.Capacitor={isNativePlatform:()=>true,Plugins:{LocalNotifications:LN}};localStorage.setItem('tour_seen','1');
  // as in WKWebView (native/smoke, run 47897030708): no Notification or PushManager (the browsers here have them, which hid a bug the
  // simulator found: the app's box said "This browser can’t show reminders")
  try{delete window.PushManager;delete window.Notification}catch(e){}};
const shown=(p,sel)=>p.evaluate(s=>{const e=document.querySelector(s);return !!e&&e.getBoundingClientRect().height>0&&getComputedStyle(e).display!=='none'},sel);
async function run(eng,browser,{ok,url,settle}){
  const T=eng+': ';
  const IPHONE='Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.7 Mobile/15E148 Safari/604.1';
  const open=async(native,init,ua)=>{const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:eng==='Chromium',locale:'en-US',...(ua?{userAgent:ua}:{})});
    await ctx.route(/open-meteo\.com/,r=>r.fulfill({status:503,headers:{'content-type':'application/json','access-control-allow-origin':'*'},body:'{}'}));
    await ctx.route('https://w.test/**',r=>{const u=new URL(r.request().url()),j=b=>r.fulfill({status:200,headers:{'content-type':'application/json','access-control-allow-origin':'*','access-control-allow-headers':'*'},body:JSON.stringify(b)});
      if(u.pathname==='/me')return j({id:'owner',name:'Owner',role:'owner',caps:null,used:{}});if(u.pathname==='/sync')return j({rev:0,saved:0,data:null});return j({ok:true})});
    if(native)await ctx.addInitScript(NATIVE);if(init)await ctx.addInitScript(init);
    const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));p.setDefaultTimeout(10000);
    await p.goto(url);await p.waitForFunction(()=>window.appReady);return p};
  const tap=async(p,sel,ms)=>{const l=p.locator(sel).first();await l.evaluate(e=>e.scrollIntoView({block:'center'}));await settle(p,150);await l.tap();await settle(p,ms||300)};
  const idle=p=>p.waitForFunction(()=>!HOOK.remindBusy);
  // the expected schedule on the phone's clock: each workday of the 14 days from today whose time is still to come
  const want=(p,time)=>p.evaluate(time=>{const [h,m]=time.split(':').map(Number),now=new Date(),T=HOOK.todayDate(),out=[];
    for(let i=0;i<14;i++){const d=new Date(T.getFullYear(),T.getMonth(),T.getDate()+i),at=new Date(d.getFullYear(),d.getMonth(),d.getDate(),h,m);if(HOOK.isWorkday(d)&&at>now)out.push(HOOK.isoKey(d))}return out},time);
  const pend=p=>p.evaluate(()=>window.__pending().map(n=>({id:n.id,date:n.extra&&n.extra.date,title:n.title,body:n.body,h:new Date(n.at).getHours(),m:new Date(n.at).getMinutes(),day:new Date(n.at).getDay()})));

  const p=await open(true);
  // ---- the scheduling itself (pure): fixed lines and a fixed clock
  const U=await p.evaluate(()=>{const now=new Date(2026,11,8,9,30),lines={},care={'2026-12-09':'The navy suit is due for the cleaner.','2026-12-12':'Last wear for the gray suit before cleaning: it goes to the cleaner after today.'};
    for(let i=0;i<20;i++){const d=new Date(2026,11,8+i);if(i!==5)lines[HOOK.isoKey(d)]='Navy suit · white shirt · burgundy tie '+i}delete lines['2026-12-09'];
    const n=HOOK.localNotes(lines,care,'07:00',now),n2=HOOK.localNotes(lines,care,'10:15',now);
    return {ids:n.map(x=>x.id),dates:n.map(x=>x.extra.date),at:n.map(x=>[x.schedule.at.getHours(),x.schedule.at.getMinutes()]),
      first10:n2[0]&&n2[0].extra.date,care:n.find(x=>x.extra.date==='2026-12-09'),both:n.find(x=>x.extra.date==='2026-12-12'),plain:n.find(x=>x.extra.date==='2026-12-10'),
      none:HOOK.localNotes({},{},'07:00',now).length,isDate:n.every(x=>x.schedule.at instanceof Date)}});
  ok(U.dates[0]==='2026-12-09'&&U.first10==='2026-12-08',T+`a time already gone today is left out (07:00 at 09:30: from ${U.dates[0]}); still to come, today is in (10:15: from ${U.first10})`);
  ok(U.dates.length===12&&U.dates.at(-1)==='2026-12-21'&&!U.dates.includes('2026-12-13')&&!U.dates.includes('2026-12-22'),T+`only dates with a line, within the 14 days from today (Dec 8-21): the 20 days of lines given are cut there (${U.dates.length}: ${U.dates[0]}..${U.dates.at(-1)})`);
  ok(U.isDate&&U.at.every(([h,m])=>h===7&&m===0)&&U.ids[0]===20261209&&new Set(U.ids).size===U.ids.length,T+'each at the chosen time, with the date as its id (20261209), one a date');
  ok(!!U.care&&U.care.title==='Due for cleaning'&&U.care.body==='The navy suit is due for the cleaner.'&&!!U.both&&U.both.title==='Today’s outfit'&&U.both.body==='Navy suit · white shirt · burgundy tie 4\nLast wear for the gray suit before cleaning: it goes to the cleaner after today.',
    T+'a cleaning reminder alone says "Due for cleaning"; with the outfit it goes under the outfit line (as sw.js shows them)');
  ok(U.plain&&U.plain.title==='Today’s outfit'&&U.plain.body==='Navy suit · white shirt · burgundy tie 2'&&U.none===0,T+`an outfit day: "Today’s outfit" with the pieces ("${U.plain&&U.plain.body}"); nothing kept, nothing scheduled`);

  // ---- a wardrobe that dresses every workday, kept (the app starts again later)
  await p.evaluate(async()=>{let k=0;const I=(type,primaryColor,x={})=>({id:type+(k++),type,primaryColor,pattern:'solid',added:1,...x});
    const W=[I('suit','navy'),I('suit','grey'),I('shirt','white'),I('shirt','lightblue'),I('tie','burgundy'),I('tie','navy'),I('shoes','black',{leather:'calf'}),I('belt','black',{leather:'calf'})];
    HOOK.items=W;for(const i of W)await HOOK.put(i);HOOK.dayRecs={};HOOK.cache={};localStorage.removeItem('remind')});
  await p.evaluate(()=>HOOK.openSettings('schedule'));await p.waitForSelector('#remind-sw');await settle(p,500);
  const box=await p.textContent('#remind-box');
  ok(await shown(p,'#remind-sw')&&/Morning reminder/.test(box)&&/Remind me/.test(box)&&/Cleaning reminders/.test(box),T+'not connected, the app still shows the reminder switches (they need no server)');
  ok(await p.evaluate(()=>!('PushManager' in window)&&!('Notification' in window)),T+'the stand-in app has no Notification or PushManager, as WKWebView');
  ok(!/browser|Home Screen|Safari/i.test(box),T+`no "This browser can’t…" and no Home Screen line in the app ("${box.replace(/\s+/g,' ').slice(0,120)}")`);

  // ---- a refused permission: asked once, stays off, says where to allow it
  await p.evaluate(()=>{window.__deny=true});
  await tap(p,'#remind-sw',300);await idle(p);
  const den=await p.evaluate(()=>({on:HOOK.remindPrefs().on,sw:document.querySelector('#remind-sw').getAttribute('aria-checked'),msg:document.querySelector('.remind-msg').textContent,asks:window.__ln.filter(x=>x==='ask').length,n:window.__pending().length}));
  ok(!den.on&&den.sw==='false'&&den.asks===1&&den.n===0&&/Allow them in the phone’s settings/.test(den.msg),T+`permission refused: asked once, the switch stays off, nothing scheduled ("${den.msg}")`);

  // ---- switched on: the permission is asked, every coming workday scheduled
  await p.evaluate(()=>{window.__deny=false;window.__perm('prompt');window.__ln.length=0});
  await tap(p,'#remind-sw',300);await idle(p);
  let got=await pend(p),exp=await want(p,'07:00');
  const on=await p.evaluate(()=>({on:HOOK.remindPrefs().on,sw:document.querySelector('#remind-sw').getAttribute('aria-checked'),msg:document.querySelector('.remind-msg').textContent,asks:window.__ln.filter(x=>x==='ask').length}));
  ok(on.on&&on.sw==='true'&&on.asks===1&&/^On: a notification at 07:00 on your workdays\.$/.test(on.msg),T+`the first tap asks for permission and switches it on ("${on.msg}")`);
  ok(exp.length>=8&&got.map(n=>n.date).join()===exp.join()&&got.every(n=>n.h===7&&n.m===0&&n.title==='Today’s outfit'&&/^[A-Z][a-z]+ (suit|blazer) · [a-z ]+ shirt · .+ tie/.test(n.body)),
    T+`each workday of the next 14 days is scheduled at 07:00 with its outfit (${got.length} of ${exp.length}: "${got[0]&&got[0].body}")`);

  // ---- a new time: scheduled again
  await p.fill('#remind-time','06:45');await p.dispatchEvent('#remind-time','change');
  await p.waitForFunction(()=>window.__pending().length&&window.__pending().every(n=>new Date(n.at).getMinutes()===45));
  got=await pend(p);exp=await want(p,'06:45');
  ok(got.map(n=>n.date).join()===exp.join()&&got.every(n=>n.h===6&&n.m===45),T+`a new time schedules them again (${got.length} at 06:45, none left at 07:00)`);

  // ---- a workday switched off in Settings (a real tap): scheduled again without it, within the 3 s refresh
  const wd=got[0].day;
  await p.evaluate(()=>HOOK.openSettings('schedule'));await settle(p,600);
  const wsel=`#cfg-workdays button[data-i="${wd}"]`;
  if(await p.locator(wsel).count()){await tap(p,wsel,300);
    await p.waitForFunction(d=>window.__pending().length&&!window.__pending().some(n=>new Date(n.at).getDay()===d),wd,{timeout:9000}).catch(()=>{});
    got=await pend(p);exp=await want(p,'06:45');
    ok(!got.some(n=>n.day===wd)&&got.map(n=>n.date).join()===exp.join(),T+`a workday switched off (day ${wd}) is dropped from the schedule (${got.length} left)`);
    await tap(p,wsel,300);await p.waitForFunction(d=>window.__pending().some(n=>new Date(n.at).getDay()===d),wd,{timeout:9000}).catch(()=>{})}
  else ok(false,T+'Settings → Schedule has the workday buttons ('+wsel+')');

  // ---- the app starts again: scheduled again from what is kept (the stand-in's pending list emptied first)
  await p.evaluate(()=>{sessionStorage.setItem('__pend','[]')});
  await p.reload();await p.waitForFunction(()=>window.appReady);
  await p.waitForFunction(()=>window.__pending().length>0,null,{timeout:12000}).catch(()=>{});
  got=await pend(p);exp=await want(p,'06:45');
  ok(exp.length>0&&got.map(n=>n.date).join()===exp.join(),T+`the app starting again schedules the next 14 days again (${got.length} of ${exp.length})`);

  // ---- a tapped notification opens Today, from another page and over Settings
  await p.evaluate(()=>HOOK.show('wardrobe'));await settle(p,400);
  await p.evaluate(()=>window.__lis.localNotificationActionPerformed({actionId:'tap',notification:{id:20261209,extra:{dw:'remind',date:'2026-12-09'}}}));await settle(p,700);
  ok(await shown(p,'#today')&&!(await shown(p,'#wardrobe')),T+'a tapped notification opens the app on Today (from the Wardrobe)');
  await p.evaluate(()=>HOOK.openSettings('schedule'));await settle(p,600);
  await p.evaluate(()=>window.__lis.localNotificationActionPerformed({actionId:'tap',notification:{id:20261209,extra:{dw:'remind'}}}));await settle(p,900);
  ok(await shown(p,'#today')&&!(await shown(p,'#settings-modal')),T+'…and over Settings too (Settings closes)');

  // ---- switched off: everything is canceled (the cleaning reminders follow the morning one)
  await p.evaluate(()=>HOOK.openSettings('schedule'));await p.waitForSelector('#remind-sw');await settle(p,500);
  await tap(p,'#remind-sw',300);await idle(p);
  const off=await p.evaluate(()=>({on:HOOK.remindPrefs().on,care:HOOK.remindCareOn(HOOK.remindPrefs()),msg:document.querySelector('.remind-msg').textContent,n:window.__pending().length}));
  ok(!off.on&&!off.care&&off.n===0&&off.msg==='Off.',T+`switching it off cancels every pending notification (${off.n} left, "${off.msg}")`);

  // ---- notifications switched off in the phone's settings: the next refresh turns the reminders off and says so
  await tap(p,'#remind-sw',300);await idle(p);
  ok((await pend(p)).length>0,T+'switched on again (permission already given: not asked again): scheduled');
  await p.evaluate(async()=>{window.__perm('denied');await HOOK.remindRefresh()});await settle(p,300);
  const lost=await p.evaluate(()=>({on:HOOK.remindPrefs().on,sw:document.querySelector('#remind-sw').getAttribute('aria-checked'),msg:document.querySelector('.remind-msg').textContent,n:window.__pending().length}));
  ok(!lost.on&&lost.sw==='false'&&lost.n===0&&/Reminders stopped on this phone/.test(lost.msg),T+`notifications turned off in the phone's settings: the switch goes off and says so ("${lost.msg}")`);
  ok(!p.errs.length,T+'no page errors in the app: '+p.errs.join(' | '));
  await p.context().close();

  // ---- the same page in a browser tab: main's Web Push box
  const q=await open(false);
  await q.evaluate(()=>HOOK.openSettings('schedule'));await settle(q,600);
  ok(!(await shown(q,'#remind-box')),T+'in a browser, not connected: no reminder box (as before)');
  await q.evaluate(()=>{HOOK.closeSettings();localStorage.setItem('worker_url','https://w.test/');localStorage.setItem('app_token','owner');HOOK.rememberRole({role:'owner'});HOOK.openSettings('schedule')});await settle(q,700);
  const web=await q.evaluate(()=>({t:document.querySelector('#remind-box').textContent,can:'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window,sw:!!document.querySelector('#remind-sw'),conn:document.querySelector('#remind-box').classList.contains('conn-only')}));
  ok(web.conn&&(web.can?web.sw&&/Remind me/.test(web.t):/This browser can’t show reminders from the app\./.test(web.t)),T+`connected in a browser: as before (${web.can?'the switches':'"This browser can’t show reminders from the app."'})`);
  await q.context().close();
  const r=await open(false,()=>{window.DW_IOS=true;localStorage.setItem('tour_seen','1');localStorage.setItem('worker_url','https://w.test/');localStorage.setItem('app_token','owner')},IPHONE);
  await r.evaluate(()=>{HOOK.rememberRole({role:'owner'});HOOK.openSettings('schedule')});await settle(r,700);
  const ios=await r.textContent('#remind-box');
  ok(/On an iPhone, reminders come to the app on your Home Screen/.test(ios)&&!(await r.$('#remind-sw')),T+`an iPhone Safari tab still says to add the app to the Home Screen ("${ios.slice(0,90)}")`);
  ok(!q.errs.length&&!r.errs.length,T+'no page errors in the browser: '+[...q.errs,...r.errs].join(' | '));
  await r.context().close();
}
