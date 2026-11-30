// Days off: a country's public holidays (Nager.Date asked by the app; the worker's /holidays, from Google's public holiday
// calendars, for countries Nager lacks) and the user's own days off. A day off is planned like a weekend: no outfit, skipped
// when stepping through days, marked in the month, and not counted as worn. Holidays can be unticked; own days removed.
const path=require('path'),{pathToFileURL}=require('url');
module.exports=async({ok,chromium,url,ROOT})=>{
  const worker=(await import(pathToFileURL(path.join(ROOT,'worker.js')).href)).default;
  const ICS=['BEGIN:VCALENDAR','BEGIN:VEVENT','DTSTART;VALUE=DATE:20270225','DTEND;VALUE=DATE:20270226','DESCRIPTION:Public holiday','SUMMARY:National Day','END:VEVENT',
    'BEGIN:VEVENT','DTSTART;VALUE=DATE:20270310','DTEND;VALUE=DATE:20270313','DESCRIPTION:Public holiday\\nDate is tentative and may change.','SUMMARY:Eid al-Fitr (tentative)','END:VEVENT',
    'BEGIN:VEVENT','DTSTART;VALUE=DATE:20270208','DTEND;VALUE=DATE:20270209','DESCRIPTION:Observance\\nTo hide observances\\, go to',' Google Calendar Settings','SUMMARY:Ramadan Start (tentative)','END:VEVENT',
    'BEGIN:VEVENT','DTSTART;VALUE=DATE:20270120','DTEND;VALUE=DATE:20270121','DESCRIPTION:Public holiday in Some Region','SUMMARY:Regional Day','END:VEVENT','END:VCALENDAR'].join('\r\n');
  const realFetch=globalThis.fetch,asked=[];
  globalThis.fetch=async href=>{const u=String(href);asked.push(u);
    if(/calendar\.google\.com/.test(u))return /en\.kw%23holiday/.test(u)?new Response(ICS,{status:200}):new Response('error',{status:500});
    return new Response('',{status:404})};
  const env={APP_TOKEN:'t'},HOST='https://w.test/';
  const browser=await chromium.launch();
  try{
    // ---- the worker ----
    const realNow=Date.now;Date.now=()=>+new Date('2026-11-10T09:00:00Z');
    const get=(q,tok='t')=>worker.fetch(new Request(HOST+'holidays'+q,{headers:tok?{'x-app-token':tok}:{}}),env);
    const kw=await get('?country=KW'),kj=await kw.json();Date.now=realNow;
    ok(kw.status===200&&kj.holidays.map(h=>h.date).join()==='2027-02-25,2027-03-10,2027-03-11,2027-03-12',`the worker lists a country's public holidays from its calendar, a three-day holiday day by day (${kj.holidays&&kj.holidays.map(h=>h.date).join()})`);
    ok(kj.holidays[0].name==='National Day'&&!kj.holidays.some(h=>/Ramadan|Regional/.test(h.name)),'observances and regional holidays are left out');
    ok(asked.some(u=>/en\.kw\.official/.test(u))&&asked.some(u=>/en\.kw%23/.test(u)),'it tries the official calendar first, then the general one');
    ok((await get('?country=KW','')).status===403&&(await get('?country=Kuwait')).status===400,'the holiday list needs the app token and a two-letter country code');
    const none=await get('?country=ZZ'),nj=await none.json();
    ok(none.status===404&&/own days off/.test(nj.holidaysError||''),'an unknown country gets a helpful error');
    // ---- the app ----
    const ctx=await browser.newContext({viewport:{width:390,height:900},locale:'en-US'});let nager=0;
    const US={2026:[{date:'2026-11-26',name:'Thanksgiving Day',global:true,types:['Public']},{date:'2026-12-25',name:'Christmas Day',global:true,types:['Public']},{date:'2026-11-27',name:'State Day',global:false,types:['Public']},{date:'2026-12-24',name:'Christmas Eve',global:true,types:['Observance']}],
      2027:[{date:'2027-01-01',name:"New Year's Day",global:true,types:['Public']},{date:'2027-01-18',name:'Martin Luther King, Jr. Day',global:true,types:['Public']}]};
    await ctx.route('https://date.nager.at/**',r=>{nager++;const m=r.request().url().match(/PublicHolidays\/(\d+)\/(\w+)/);
      if(m&&m[2]==='US')return r.fulfill({contentType:'application/json',body:JSON.stringify(US[m[1]]||[])});r.fulfill({status:204,body:''})});
    await ctx.route(HOST+'**',async route=>{const q=route.request();const res=await worker.fetch(new Request(q.url(),{method:q.method(),headers:q.headers(),body:q.method()==='GET'?undefined:q.postData()}),env);
      await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())})});
    const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
    await p.goto(url);await p.evaluate(h=>{localStorage.setItem('worker_url',h);localStorage.setItem('app_token','t');localStorage.setItem('last_sync',String(Date.now()))},HOST);await p.reload();await p.waitForFunction(()=>window.appReady);
    await p.evaluate(()=>{let k=0;const I=(type,primaryColor,x={})=>({id:type+(k++),type,primaryColor,pattern:'solid',added:1,...x});
      HOOK.items=[I('suit','navy'),I('suit','charcoal'),I('suit','grey'),I('shirt','white'),I('shirt','lightblue'),I('tie','burgundy'),I('tie','navy'),I('shoes','black',{leather:'calf'}),I('belt','black',{leather:'calf',metal:'silver'}),I('socks','navy')];
      HOOK.settings.workdays=[1,2,3,4,5];HOOK.settings.blazerDays=[];HOOK.dayRecs={};HOOK.weather={};HOOK.TODAY_OVERRIDE='2026-11-23T12:00:00';HOOK.cache={};HOOK.sel=new Date(2026,10,23);HOOK.view={y:2026,m:10};HOOK.show('today')});
    const before=await p.evaluate(()=>!!HOOK.planFor()['2026-11-26']&&HOOK.isWorkday(new Date(2026,10,26)));
    await p.evaluate(()=>HOOK.openSettings('daysoff'));
    ok(await p.locator('#cfg-country option').count()>200&&await p.evaluate(()=>[...document.querySelectorAll('#cfg-country option')].some(o=>o.value==='KW'&&o.textContent==='Kuwait')),'Settings has a country selector for public holidays');
    await p.selectOption('#cfg-country','US');await p.waitForFunction(()=>HOOK.settings.holidays&&HOOK.settings.holidays.list.length>0,null,{timeout:8000});
    await p.waitForSelector('#holiday-list .hrow',{timeout:8000});   // the list is drawn just after the data arrives
    const rows=await p.locator('#holiday-list .hrow').allTextContents();
    ok(rows.length===4&&/Thanksgiving Day/.test(rows[0])&&/Thu, Nov 26/.test(rows[0])&&!rows.some(r=>/State Day|Christmas Eve/.test(r)),`the country's upcoming public holidays are listed (national public holidays only): ${rows.join(' | ')}`);
    ok(/4 public holidays of United States count as days off/.test(await p.textContent('#holiday-msg')),'and it says they count as days off');
    await p.evaluate(()=>HOOK.closeSettings());
    const off=await p.evaluate(()=>{const d=new Date(2026,10,26);HOOK.sel=new Date(2026,10,25);HOOK.renderToday();HOOK.stepDay(1);const next=HOOK.key(HOOK.sel);
      HOOK.monthOpen=false;HOOK.toggleMonth();const cell=[...document.querySelectorAll('#mpanel .mc')].find(c=>/November 26/.test(c.getAttribute('aria-label')));
      HOOK.openDay(+d);return {work:HOOK.isWorkday(d),planned:!!HOOK.planFor()['2026-11-26'],next,cls:cell.className,label:cell.getAttribute('aria-label'),msg:document.querySelector('#today .empty').textContent,name:HOOK.offName(d)}});
    ok(before&&!off.work&&!off.planned,'a public holiday gets no outfit (it was a workday before)');
    ok(off.next==='2026-11-27','stepping through the days skips it');
    ok(/hol/.test(off.cls)&&/day off: Thanksgiving Day/.test(off.label)&&/A day off: Thanksgiving Day/.test(off.msg),`the month marks it and the day says why ("${off.msg}")`);
    // rotation: the suit planned for the day before is not held back for a holiday, and nothing is recorded as worn on it
    const rot=await p.evaluate(async()=>{HOOK.TODAY_OVERRIDE='2026-11-30T12:00:00';HOOK.cache={};HOOK.sel=new Date(2026,10,30);HOOK.view={y:2026,m:10};HOOK.renderToday();
      // a day recorded as worn has its pieces (ids) or worn:true; a record with only a lock is the week lock (lockUpcoming), which on a
      // busy machine was put on the 26th before the holiday list came in: the planner skips the day all the same
      const worn=k=>{const r=HOOK.dayRecs[k];return !!(r&&(r.ids||r.worn))};
      for(let k=0;k<100&&!worn('2026-11-27');k++)await new Promise(r=>setTimeout(r,50));   // past days are recorded in order: once the Friday is, the holiday before it has been passed over (a fixed 400 ms was too short on a busy machine)
      return {rec:worn('2026-11-26'),wed:worn('2026-11-25')}});
    ok(!rot.rec&&rot.wed,'nothing is recorded as worn on the holiday (the workday before it is)');
    // untick a holiday you work: it is planned again
    await p.evaluate(()=>{HOOK.TODAY_OVERRIDE='2026-11-23T12:00:00';HOOK.cache={};HOOK.dayRecs={};HOOK.sel=new Date(2026,10,23);HOOK.view={y:2026,m:10};HOOK.renderToday();HOOK.openSettings('daysoff')});
    await p.locator('#holiday-list .hrow input').first().uncheck();await p.waitForFunction(()=>HOOK.settings.holidays.skip.length===1);
    ok(await p.evaluate(()=>{HOOK.closeSettings();return HOOK.isWorkday(new Date(2026,10,26))&&!!HOOK.planFor()['2026-11-26']&&!HOOK.isWorkday(new Date(2026,11,25))}),'unticking a holiday makes it a workday again; the others stay off');
    // your own days off: a range with a name, shown as one chip, removable
    await p.evaluate(()=>HOOK.openSettings('daysoff'));await p.fill('#cfg-off-from','2026-12-07');await p.fill('#cfg-off-to','2026-12-09');await p.fill('#cfg-off-name','Trip');await p.click('.offadd button');
    await p.waitForFunction(()=>(HOOK.settings.daysOff||[]).length===3&&!!document.querySelector('#off-list .fchip'));
    const own=await p.evaluate(()=>({chip:document.querySelector('#off-list .fchip').textContent,n:document.querySelectorAll('#off-list .fchip').length,off:[7,8,9].every(d=>!HOOK.isWorkday(new Date(2026,11,d))),name:HOOK.offName(new Date(2026,11,8)),plan:Object.keys(HOOK.planMonth(2026,11)).filter(k=>/^2026-12-(7|8|9)$/.test(k)).length}));
    ok(own.n===1&&/Dec 7.*Dec 9.*Trip/.test(own.chip)&&own.off&&own.name==='Trip'&&own.plan===0,`a range of your own days off is added in one go (${own.chip})`);
    await p.fill('#cfg-off-from','2026-12-15');await p.click('.offadd button');await p.waitForFunction(()=>(HOOK.settings.daysOff||[]).length===4&&document.querySelectorAll('#off-list .fchip').length===2);
    await p.click('#off-list .fchip button');await p.waitForFunction(()=>(HOOK.settings.daysOff||[]).length===1);
    ok(await p.evaluate(()=>HOOK.isWorkday(new Date(2026,11,8))&&!HOOK.isWorkday(new Date(2026,11,15))),'a single day works too, and removing the range gives those days back');
    // saved with the settings (so it syncs and survives a reload)
    await p.evaluate(()=>HOOK.saveUserSettings());await p.reload();await p.waitForFunction(()=>window.appReady);   // (the save from the last tap has finished)
    ok(await p.evaluate(()=>HOOK.settings.holidays&&HOOK.settings.holidays.country==='US'&&HOOK.settings.holidays.skip.length===1&&HOOK.settings.daysOff.length===1),'days off are saved with the settings');
    // a country Nager lacks comes from the worker
    await p.evaluate(()=>{HOOK.TODAY_OVERRIDE='2026-11-23T12:00:00';HOOK.cache={};HOOK.openSettings('daysoff')});const n0=nager;
    await p.selectOption('#cfg-country','KW');await p.waitForFunction(()=>HOOK.settings.holidays&&HOOK.settings.holidays.country==='KW'&&HOOK.settings.holidays.list.length>0,null,{timeout:8000});
    ok(nager===n0&&await p.evaluate(()=>HOOK.settings.holidays.list.some(h=>h.d==='2027-02-25'&&h.n==='National Day')&&HOOK.settings.holidays.list.some(h=>/tentative/.test(h.n))&&!HOOK.isWorkday(new Date(2027,1,25))&&HOOK.settings.holidays.skip.length===0),'a country the first source lacks (Kuwait) is loaded through the worker, without asking that source (a 404 on every start)');
    // the list is fetched again after a month, keeping what was unticked
    // (it syncs first, so a device that was away doesn't stamp its old settings over another device's newer ones: the real syncNow, its
    // request answered here: "the backup is still that version", or no network)
    // (the device is quiet first, as tests/sync.test.js's quiet: no sync running and its state unchanged over three looks 120 ms apart; the
    // tick's redraw records the day in the background and its save schedules a sync 2.5 s on, which could land inside the count: R4)
    await p.evaluate(()=>{window.__syncAs=async up=>{const sig=async()=>stateSig(HOOK.mergeState(await HOOK.localState(),{}));
      for(let same=0,last=null,t0=Date.now();same<3&&Date.now()-t0<15000;){await new Promise(r=>setTimeout(r,120));const s=await sig();if(!HOOK.syncRun&&s===last)same++;else same=0;last=s}
      clearTimeout(HOOK.syncTimer);await HOOK.syncRun;const f0=window.__f0||(window.__f0=window.fetch);window.__synced=0;
      localStorage.setItem('sync_mark',JSON.stringify({url:HOOK.syncUrl(),v:'1:1',sig:stateSig(HOOK.mergeState(await HOOK.localState(),{}))}));
      window.fetch=async(u,o)=>{if(!/\/sync(\?|$)/.test(String(u)))return f0(u,o);window.__synced++;if(!up)throw new TypeError('Failed to fetch');return new Response('{"same":true}',{status:200,headers:{'content-type':'application/json'}})}};
      window.__syncOff=()=>{if(window.__f0)window.fetch=window.__f0;for(const k of ['sync_mark','sync_status'])localStorage.removeItem(k)}});
    const again=await p.evaluate(async()=>{await HOOK.toggleHoliday('2027-02-25',false);HOOK.settings.holidays={...HOOK.settings.holidays,fetched:Date.now()-40*864e5,list:HOOK.settings.holidays.list.slice(0,2)};await HOOK.metaPut('settings',HOOK.settings);
      await __syncAs(true);let synced=0;try{await HOOK.refreshHolidays();synced=__synced}finally{__syncOff()}
      return {n:HOOK.settings.holidays.list.length,skip:HOOK.settings.holidays.skip.join(),fresh:Date.now()-HOOK.settings.holidays.fetched<60000,synced}});
    ok(again.n===4&&again.skip==='2027-02-25'&&again.fresh&&again.synced===1,`the holiday list refreshes after a month, after a sync, and keeps the days you unticked (${JSON.stringify(again)})`);
    const stay=await p.evaluate(async()=>{const st=HOOK.settings.holidays,stale={...st,fetched:Date.now()-40*864e5,list:st.list.slice(0,1)};
      // the sync brought another device's settings, which refreshed the list already: nothing is fetched or saved over them
      HOOK.settings.holidays=stale;await HOOK.metaPut('settings',{...HOOK.settings,holidays:{...st,fetched:Date.now()}});
      await __syncAs(true);await HOOK.refreshHolidays();__syncOff();const a=HOOK.settings.holidays.list.length;
      // the sync failed (offline): not this time
      HOOK.settings.holidays=stale;await HOOK.metaPut('settings',HOOK.settings);await __syncAs(false);await HOOK.refreshHolidays();__syncOff();const b=HOOK.settings.holidays.list.length;
      HOOK.settings.holidays=st;await HOOK.metaPut('settings',HOOK.settings);return {a,b,n:st.list.length}});
    ok(stay.a===stay.n&&stay.b===1,`no refetch when the synced settings are fresh already, or when the sync fails (${JSON.stringify(stay)})`);
    // choosing "No public holidays" turns them off
    await p.selectOption('#cfg-country','');await p.waitForFunction(()=>!(HOOK.settings.holidays&&HOOK.settings.holidays.country)&&!document.querySelector('#holiday-list .hrow'),null,{timeout:5000}).catch(()=>{});   // the list is redrawn after the setting clears
    ok(await p.evaluate(()=>HOOK.isWorkday(new Date(2027,1,25))&&document.querySelectorAll('#holiday-list .hrow').length===0),'"No public holidays" makes them workdays again');
    ok(errs.length===0,'no page errors ('+errs.join('; ')+')');
  }finally{globalThis.fetch=realFetch;await browser.close()}
};
