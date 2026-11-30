// "Work this day" (2026-11-30, the owner: a single Friday of his Sunday-Thursday week gets an outfit without changing the week): extra
// workdays, settings.workOn [{d}], the mirror of days off. core.js workOnDay/isWorkday, daysoff.js workOnSet (Today's "Plan an outfit",
// "Extra workday · Remove", Settings' "Extra workdays" list), month.js's marker, merge.js SET_SPLIT (entry by entry, app and server).
// Chromium: the rules, the planner, the packing list, Insights' days, care counts, precedence with days off and holidays, two phones
// through the real worker. Both engines: Today and Settings at 390 and 320 px, light and dark (WORKON_SHOTS=<folder> saves pictures).
const fs=require('fs'),path=require('path'),vm=require('vm'),{pathToFileURL}=require('url');
const {appSrc}=require('./appsrc');
module.exports=async({ok,engines,chromium,url,WARDROBES,ROOT,settle})=>{
  const SHOTS=process.env.WORKON_SHOTS||'';if(SHOTS)fs.mkdirSync(SHOTS,{recursive:true});
  // a Sunday-Thursday week; today Wednesday 4 November 2026 (Thursday the 5th, Friday the 6th, Saturday the 7th, Sunday the 8th)
  const setup=(p,today='2026-11-04T08:00:00',sel=[2026,10,4])=>p.evaluate(`(()=>{const W=${WARDROBES};HOOK.items=W.realistic.map(i=>({...i}));const s=HOOK.settings;
    s.workdays=[0,1,2,3,4];s.blazerDays=[4];s.vestMode='never';s.holidays=null;s.daysOff=[];delete s.workOn;delete s.darkShirts;delete s.dress;delete s.location;s.laundryDays=1;
    HOOK.weather={};HOOK.climate=null;HOOK.TODAY_OVERRIDE='${today}';HOOK.dayRecs={};HOOK.cache={};HOOK.sel=new Date(${sel.join(',')});HOOK.view={y:${sel[0]},m:${sel[1]}};
    HOOK.listOpen=false;HOOK.monthOpen=false;HOOK.show('today');HOOK.renderToday();
    window.sig=o=>o?['top','bot','shirt','tie','shoes'].map(k=>o[k]?o[k].id:'').join('|'):'';
    window.nov=()=>{const P=HOOK.planMonth(2026,10),o={};for(let d=1;d<=30;d++){const k=HOOK.key(new Date(2026,10,d));o[k]=sig(P[k])}return o};
    window.hasOn=k=>(HOOK.settings.workOn||[]).some(x=>x.d===k)})()`);
  const day=(p,d)=>p.evaluate(d=>{HOOK.sel=new Date(2026,10,d);HOOK.view={y:2026,m:10};HOOK.renderToday()},d);
  const names=engines.map(([n])=>n);

  if(names.some(n=>/chromium/i.test(n))){
    /* ---- the rule and the merge, in Node: the app's (merge.js + core.js) and the server's (worker/backup.js mergeLite) ---- */
    const ctx={console,localStorage:{getItem(){return null},setItem(){}},document:{querySelector(){return null}}};vm.createContext(ctx);
    vm.runInContext(appSrc(ROOT,'merge.js','core.js')+';this.K={mergeState,keySettings,stampSettings,cleanSettings}',ctx);
    const K=ctx.K,J=o=>JSON.parse(JSON.stringify(o)),{mergeLite}=await import(pathToFileURL(path.join(ROOT,'worker','backup.js')).href);
    const base=K.keySettings({workdays:[0,1,2,3,4],daysOff:[],updated:1000});
    const A=K.stampSettings(Object.assign(J(base),{workOn:[{d:'2026-12-04'}]}),5000),B=K.stampSettings(Object.assign(J(base),{workOn:[{d:'2026-12-05'}]}),6000);
    const days=s=>(s.settings.workOn||[]).map(x=>x.d).join();
    const m=[K.mergeState({settings:J(A)},{settings:J(B)}),K.mergeState({settings:J(B)},{settings:J(A)}),mergeLite({settings:J(A)},{settings:J(B)}),mergeLite({settings:J(B)},{settings:J(A)})].map(days);
    ok(m.every(x=>x==='2026-12-04,2026-12-05'),`an extra workday added on each of two phones: both stay, app and server, either way round (${m.join(' | ')})`);
    const M=K.mergeState({settings:J(A)},{settings:J(B)}).settings,A2=K.stampSettings(Object.assign(J(M),{workOn:M.workOn.filter(x=>x.d!=='2026-12-04')}),7000);
    const r=[K.mergeState({settings:J(A2)},{settings:J(M)}),mergeLite({settings:J(M)},{settings:J(A2)})].map(days);
    ok(r.every(x=>x==='2026-12-05'),`one removed later on one phone goes on the other too (${r.join(' | ')})`);
    const bad=K.cleanSettings({workOn:[{d:'2026-12-04'},{d:'x"><img>'},{d:'2026-12-05',n:'<b>'}],updated:1});
    ok(JSON.stringify(bad.workOn)==='[{"d":"2026-12-04"},{"d":"2026-12-05","n":"b"}]','a crafted extra workday is left out, as a day off would be (core.js cleanSettings)');

    /* ---- the app ---- */
    const browser=await chromium.launch();
    try{
      const c=await browser.newContext({viewport:{width:390,height:844},locale:'en-US'});const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
      await p.goto(url);await p.waitForFunction(()=>window.appReady);await setup(p);
      // nothing changes for a wardrobe without extra workdays
      const same=await p.evaluate(()=>{const H=HOOK,s=H.settings;let bad=0;
        const old=d=>s.workdays.includes(d.getDay())&&!H.offName(d),sweep=()=>{for(const d=new Date(2026,0,1);d<new Date(2028,0,1);d.setDate(d.getDate()+1))if(old(d)!==H.isWorkday(d))bad++};
        sweep();s.holidays={country:'KW',list:[{d:'2026-11-12',n:'X'},{d:'2026-11-13',n:'Y'}],skip:[],fetched:1};s.daysOff=[{d:'2026-11-16',n:'Trip'}];sweep();
        s.workOn=[];sweep();const sigE=H.shopSig();delete s.workOn;const sigN=H.shopSig();s.holidays=null;s.daysOff=[];
        H.cache={};const a=nov();H.settings.workOn=[];H.cache={};const b=nov();delete H.settings.workOn;H.cache={};
        return {bad,shop:sigE===sigN,plan:JSON.stringify(a)===JSON.stringify(b)}});
      ok(same.bad===0&&same.shop&&same.plan,`without extra workdays every day of 2026-27 is a workday or not as before (holidays and days off too), and the plan and What to buy's check are the same (${JSON.stringify(same)})`);
      const P0=await p.evaluate(()=>nov());

      // ---- Today on a Friday: "Plan an outfit"
      await day(p,6);
      const f0=await p.evaluate(()=>({msg:(document.querySelector('#today .empty')||{}).textContent,btn:(document.querySelector('#today .workon [data-act="workOnTap"]')||{dataset:{}}).dataset.day,work:HOOK.isWorkday(new Date(2026,10,6))}));
      ok(/Friday isn't a workday/.test(f0.msg)&&f0.btn==='2026-11-06'&&!f0.work,`a Friday says it isn't a workday, with a Plan an outfit button ("${f0.msg}")`);
      await p.click('#today .workon button');await p.waitForFunction(()=>hasOn('2026-11-06')&&!document.querySelector('#today .empty'));
      const f1=await p.evaluate(()=>{const P=HOOK.planMonth(2026,10),o=P[HOOK.key(new Date(2026,10,6))];if(!HOOK.monthOpen)HOOK.toggleMonth();
        const cell=document.querySelector('#mpanel .mc[data-k="'+HOOK.key(new Date(2026,10,6))+'"]');
        return {work:HOOK.isWorkday(new Date(2026,10,6)),out:!!(o&&o.top&&o.shirt&&o.tie&&o.shoes),sel:HOOK.key(HOOK.sel),tag:(document.querySelector('#today .xwtag')||{}).textContent,
          rm:(document.querySelector('#today .dayact [data-act="workOffTap"]')||{dataset:{}}).dataset.day,toast:document.querySelector('#toast').textContent,cls:cell&&cell.className,label:cell&&cell.getAttribute('aria-label'),stack:!!(cell&&cell.querySelector('svg'))}});
      ok(f1.work&&f1.out&&f1.sel==='2026-11-6',`a tap makes it a workday and plans its outfit, drawn at once (${JSON.stringify(f1)})`);
      ok(f1.tag==='Extra workday'&&f1.rm==='2026-11-06'&&/Fri, Nov 6 is a workday now/.test(f1.toast),`Today tags it "Extra workday" with Remove; the toast says so ("${f1.toast}")`);
      ok(/\bxw\b/.test(f1.cls||'')&&/an extra workday/.test(f1.label||'')&&f1.stack&&!/\brest\b/.test(f1.cls),`the month shows its outfit like any workday's, with a marker (${f1.cls}; ${f1.label})`);
      await p.evaluate(()=>{HOOK.monthOpen&&HOOK.toggleMonth()});

      // and a Saturday too
      await day(p,7);await p.click('#today .workon button');await p.waitForFunction(()=>hasOn('2026-11-07')&&!document.querySelector('#today .empty'));
      const P1=await p.evaluate(()=>nov());
      const keep=[1,2,3,4,5].every(d=>P1['2026-11-'+d]===P0['2026-11-'+d]);
      ok(keep&&P1['2026-11-6']&&P1['2026-11-7'],`Friday and Saturday get outfits; the days before them are as they were (picks and the week's locks kept)`);
      const rot=await p.evaluate(()=>{const P=HOOK.planMonth(2026,10),o=d=>P[HOOK.key(new Date(2026,10,d))],run=[5,6,7,8].map(o),rep=[];
        for(let i=1;i<run.length;i++)for(const s of ['top','shirt','tie'])if(run[i][s]&&run[i-1][s]&&run[i][s].id===run[i-1][s].id)rep.push(`${s} ${4+i}->${5+i}`);
        return {rep,ties:run.map(x=>x.tie.id)}});
      ok(!rot.rep.length,`the planner counts them: no jacket, shirt or tie of the day before again, Thursday to Sunday (${rot.rep.join(', ')||rot.ties.join(' ')})`);
      // the packing list and Insights' coming workdays follow
      const pk=await p.evaluate(()=>{HOOK.openPack();HOOK.packSetDate('a','2026-11-05');HOOK.packSetDate('b','2026-11-08');const D=HOOK.packNow.days.map(x=>x.k+(x.o?'+':'-'));
        const ids=new Set(HOOK.packNow.list.groups.flatMap(g=>g.lines).map(l=>l.key)),fri=HOOK.planMonth(2026,10)[HOOK.key(new Date(2026,10,6))];
        HOOK.show('today');return {D:D.join(),has:ids.has(fri.top.id)&&ids.has(fri.tie.id),hz:HOOK.horizonKeys(HOOK.todayDate(),1).join()}});
      ok(pk.D==='2026-11-5+,2026-11-6+,2026-11-7+,2026-11-8+'&&pk.has,`the packing list lists them with their outfits and packs their pieces (${pk.D})`);
      ok(/2026-11-6,2026-11-7,2026-11-8/.test(pk.hz),`What to buy and Insights count them among the coming workdays (${pk.hz})`);
      // once they have passed they are recorded as worn, and count toward cleaning
      const worn=await p.evaluate(async()=>{const P=HOOK.planMonth(2026,10),fri=P[HOOK.key(new Date(2026,10,6))];HOOK.TODAY_OVERRIDE='2026-11-09T08:00:00';HOOK.cache={};
        await HOOK.recordDays(HOOK.planMonth(2026,10));const r=k=>HOOK.dayRecs[k]&&HOOK.dayRecs[k].ids;HOOK.cache={};
        const w=HOOK.wornDays().map(x=>HOOK.key(x.d||new Date(x.date))),n=HOOK.careCounts()[fri.top.id]||0,times=Object.values(HOOK.dayRecs).filter(x=>x.ids&&Object.values(x.ids).includes(fri.top.id)).length;
        HOOK.TODAY_OVERRIDE='2026-11-04T08:00:00';HOOK.cache={};return {fri:!!r('2026-11-6'),sat:!!r('2026-11-7'),w:w.includes('2026-11-6')&&w.includes('2026-11-7'),n,times}});
      ok(worn.fri&&worn.sat&&worn.w&&worn.n===worn.times&&worn.n>=1,`once past they are recorded as worn and counted toward cleaning (${JSON.stringify(worn)})`);
      await p.evaluate(()=>{for(const k of Object.keys(HOOK.dayRecs))if(HOOK.keyDate(k)>=new Date(2026,10,4))delete HOOK.dayRecs[k]});

      // ---- Remove: on Today and in Settings
      await day(p,6);await p.click('#today .dayact [data-act="workOffTap"]');await p.waitForFunction(()=>!hasOn('2026-11-06')&&!!document.querySelector('#today .empty'));
      ok(await p.evaluate(()=>!HOOK.isWorkday(new Date(2026,10,6))&&!HOOK.planMonth(2026,10)[HOOK.key(new Date(2026,10,6))]&&!!document.querySelector('#today .workon button')),'Remove on Today gives Friday back to the weekend: no outfit, and Plan an outfit again');
      await p.evaluate(()=>HOOK.openSettings('daysoff'));await p.waitForSelector('#won-list .fchip');
      const st=await p.evaluate(()=>({chips:[...document.querySelectorAll('#won-list .fchip')].map(x=>x.textContent),sum:document.querySelector('#sum-daysoff').textContent}));
      ok(st.chips.length===1&&/Sat, Nov 7/.test(st.chips[0])&&/1 extra workday/.test(st.sum),`Settings lists the coming extra workdays under Days off & occasions (${st.chips.join()}; "${st.sum}")`);
      await p.click('#won-list .fchip button');await p.waitForFunction(()=>!hasOn('2026-11-07')&&/None coming up/.test(document.querySelector('#won-list').textContent));
      ok(await p.evaluate(()=>!/extra workday/.test(document.querySelector('#sum-daysoff').textContent)),'its × removes it, and the summary no longer names any');
      await p.evaluate(()=>HOOK.closeSettings());
      const P2=await p.evaluate(()=>{HOOK.cache={};return nov()});
      const diff=Object.keys(P0).filter(k=>P0[k]!==P2[k]);
      ok(!diff.length,`with both removed the month is planned exactly as before (${diff.join(', ')||'no day differs'})`);

      // ---- precedence
      // a public holiday on a workday: the extra workday wins over it; removed, it is a holiday again
      const hol=await p.evaluate(async()=>{const s=HOOK.settings,d=new Date(2026,10,12);s.holidays={country:'KW',list:[{d:'2026-11-12',n:'Made-up Day'}],skip:[],fetched:Date.now()};HOOK.cache={};
        HOOK.sel=d;HOOK.renderToday();const msg=document.querySelector('#today .empty').textContent,btn=!!document.querySelector('#today .workon button');
        await HOOK.workOnSet('2026-11-12',true);const w=HOOK.isWorkday(d),o=!!HOOK.planMonth(2026,10)[HOOK.key(d)],nm=HOOK.offName(d);
        await HOOK.workOnSet('2026-11-12',false);return {msg,btn,w,o,nm,after:HOOK.isWorkday(d)}});
      ok(/A day off: Made-up Day/.test(hol.msg)&&hol.btn&&hol.w&&hol.o&&hol.nm==='Made-up Day'&&!hol.after,`a public holiday can be worked: the extra workday wins over it, and removing it gives the holiday back (${JSON.stringify(hol)})`);
      // an own day off on a day of the week's workdays: the day off goes, and no extra workday is kept (it is a workday again)
      await p.evaluate(()=>{HOOK.settings.holidays=null;HOOK.settings.daysOff=[{d:'2026-11-15',n:'Trip'},{d:'2026-11-13',n:'Trip'}];HOOK.cache={}});
      await day(p,15);await p.click('#today .workon button');await p.waitForFunction(()=>!(HOOK.settings.daysOff||[]).some(x=>x.d==='2026-11-15')&&/Nov 15/.test(document.querySelector('#toast').textContent));
      const own=await p.evaluate(()=>({w:HOOK.isWorkday(new Date(2026,10,15)),on:hasOn('2026-11-15'),toast:document.querySelector('#toast').textContent,tag:!!document.querySelector('#today .xwtag')}));
      ok(own.w&&!own.on&&!own.tag&&/no longer a day off/.test(own.toast),`a day off on a Sunday is simply given back to the week (${JSON.stringify(own)})`);
      // an own day off on a Friday: the day off goes and it becomes an extra workday
      await day(p,13);await p.click('#today .workon button');await p.waitForFunction(()=>hasOn('2026-11-13')&&/Nov 13/.test(document.querySelector('#toast').textContent));
      ok(await p.evaluate(()=>!(HOOK.settings.daysOff||[]).some(x=>x.d==='2026-11-13')&&HOOK.isWorkday(new Date(2026,10,13))),'a day off on a Friday: the day off goes and the Friday is an extra workday (a day is never both)');
      // a day off added over an extra workday takes it away
      await p.evaluate(()=>HOOK.openSettings('daysoff'));await p.fill('#cfg-off-from','2026-11-13');await p.click('.offadd button');
      await p.waitForFunction(()=>(HOOK.settings.daysOff||[]).some(x=>x.d==='2026-11-13'));
      ok(await p.evaluate(()=>!hasOn('2026-11-13')&&!HOOK.isWorkday(new Date(2026,10,13))),'adding a day off on an extra workday removes the extra workday');
      await p.evaluate(()=>HOOK.closeSettings());
      // both on one date (only after two phones each added one): the day off wins
      const both=await p.evaluate(()=>{const s=HOOK.settings;s.workOn=[{d:'2026-11-20'}];s.daysOff=[{d:'2026-11-20',n:'x'}];HOOK.cache={};const w=HOOK.isWorkday(new Date(2026,10,20));s.workOn=[];s.daysOff=[];HOOK.cache={};return w});
      ok(!both,'a date in both lists (two phones) is a day off: the day off wins');
      // past days: no button, and refused
      const past=await p.evaluate(async()=>{HOOK.sel=new Date(2026,9,31);HOOK.view={y:2026,m:9};HOOK.renderToday();const btn=!!document.querySelector('#today .workon button');const r=await HOOK.workOnSet('2026-10-31',true);
        HOOK.sel=new Date(2026,10,4);HOOK.view={y:2026,m:10};HOOK.renderToday();return {btn,r,on:hasOn('2026-10-31')}});
      ok(!past.btn&&!past.r&&!past.on,'a past Saturday has no Plan an outfit, and is refused (its outfits are history: only today and later)');
      // today is Friday: Today shows Sunday's outfit and offers today
      await setup(p,'2026-11-06T08:00:00',[2026,10,8]);await p.evaluate(()=>{HOOK.sel=HOOK.homeDay();HOOK.renderToday()});
      const ot=await p.evaluate(()=>({t:(document.querySelector('#offtoday')||{}).textContent,sel:HOOK.key(HOOK.sel)}));
      ok(ot.sel==='2026-11-8'&&/Today isn’t a workday\. This is Sunday’s outfit\. Plan an outfit for today/.test(ot.t||''),`on a Friday, Today shows Sunday and offers to plan today ("${ot.t}")`);
      await p.click('#offtoday [data-act="workOnTap"]');await p.waitForFunction(()=>hasOn('2026-11-06')&&HOOK.key(HOOK.sel)==='2026-11-6'&&!document.querySelector('#today .empty'));
      ok(await p.evaluate(()=>!document.querySelector('#offtoday')&&!!document.querySelector('#today .xwtag')&&HOOK.key(HOOK.homeDay())==='2026-11-6'),'a tap plans today and shows it: today is the home day now');
      ok(!errs.length,'no page errors: '+errs.join('; '));
      await c.close();

      /* ---- two phones through the real worker (an in-memory KV, as settingsmerge.test.js) ---- */
      const worker=(await import(pathToFileURL(path.join(ROOT,'worker.js')).href)).default;
      const store=new Map(),meta=new Map();
      const KV={get:async(k,t)=>store.has(k)?(t==='json'?JSON.parse(store.get(k)):store.get(k)):null,put:async(k,v,o)=>{store.set(k,v);meta.set(k,o&&o.metadata)},
        list:async({prefix})=>({keys:[...store.keys()].filter(k=>k.startsWith(prefix)).map(name=>({name,metadata:meta.get(name)})),list_complete:true})};
      const env={APP_TOKEN:'secret',WARDROBE:KV},HOST='https://workon.test/';
      const device=async()=>{const cx=await browser.newContext();
        await cx.route(HOST+'**',async route=>{const r=route.request();
          const res=await worker.fetch(new Request(r.url(),{method:r.method(),headers:r.headers(),body:['GET','HEAD'].includes(r.method())?undefined:r.postData()}),env);
          await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()})});
        const q=await cx.newPage();q.errs=[];q.on('pageerror',e=>q.errs.push(e.message));await q.goto(url);
        await q.evaluate(h=>{localStorage.setItem('worker_url',h);localStorage.setItem('app_token','secret')},HOST);await q.reload();await q.waitForFunction(()=>window.appReady);
        await q.evaluate(()=>{HOOK.TODAY_OVERRIDE='2026-11-04T08:00:00';HOOK.settings.workdays=[0,1,2,3,4];HOOK.cache={}});return q};
      const sync=q=>q.evaluate(()=>HOOK.syncNow());
      const A=await device();await A.evaluate(()=>HOOK.workOnSet('2026-11-06',true));await sync(A);
      const B=await device();await sync(B);
      ok(await B.evaluate(()=>(HOOK.settings.workOn||[]).some(x=>x.d==='2026-11-06')&&HOOK.isWorkday(new Date(2026,10,6))),'phone B takes phone A\'s extra workday');
      await B.evaluate(()=>HOOK.workOnSet('2026-11-07',true));await A.evaluate(()=>HOOK.workOnSet('2026-11-13',true));
      await sync(B);await sync(A);await sync(B);
      const ds=q=>q.evaluate(()=>(HOOK.settings.workOn||[]).map(x=>x.d).join());
      const backup=()=>(JSON.parse(store.get('wardrobe:v1')).data.settings.workOn||[]).map(x=>x.d).join();
      const all=[await ds(A),await ds(B),backup()];
      ok(all.every(x=>x==='2026-11-06,2026-11-07,2026-11-13'),`each phone adds one before syncing: both keep all three, and so does the backup (${all.join(' | ')})`);
      await A.evaluate(()=>HOOK.workOnSet('2026-11-06',false));await sync(A);await sync(B);
      const rm=[await ds(A),await ds(B)];
      ok(rm.every(x=>x==='2026-11-07,2026-11-13'),`one removed on phone A is gone on phone B too (${rm.join(' | ')})`);
      ok(!A.errs.length&&!B.errs.length,'no page errors on the two phones: '+[...A.errs,...B.errs].join(' | '));
    }finally{await browser.close()}
  }

  /* ---- Today and Settings at 390 and 320 px, light and dark, on each engine ---- */
  for(const [eng,launch] of engines){let browser;
    try{browser=await launch()}catch(e){ok(false,`${eng}: the browser starts (${e.message.split('\n')[0]})`);continue}
    try{for(const w of [390,320])for(const theme of ['light','dark']){
      const c=await browser.newContext({viewport:{width:w,height:844},locale:'en-US',colorScheme:theme});const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
      try{await p.goto(url);await p.waitForFunction(()=>window.appReady);await p.evaluate(t=>{document.documentElement.dataset.theme=t},theme);await setup(p);
        const tag=`${eng} ${w} ${theme}`,shot=async n=>{if(SHOTS)await p.screenshot({path:path.join(SHOTS,`${eng}-${w}-${theme}-${n}.png`)})};
        const fits=sel=>p.evaluate(sel=>{const e=document.querySelector(sel);if(!e)return {ok:false,why:'missing'};const r=e.getBoundingClientRect(),vw=document.documentElement.clientWidth;
          return {ok:r.width>0&&r.left>=0&&r.right<=vw+0.5&&document.documentElement.scrollWidth<=vw,why:`${Math.round(r.left)}-${Math.round(r.right)} of ${vw}, page ${document.documentElement.scrollWidth}`}},sel);
        await day(p,6);await settle(p,300);let f=await fits('#today .workon button');
        const th=await p.evaluate(()=>{const b=document.querySelector('#today .workon button'),r=b.getBoundingClientRect(),rg=document.createRange();rg.selectNodeContents(document.querySelector('#today .empty'));const m=rg.getBoundingClientRect();return {h:r.height,below:r.top>=m.bottom}});
        ok(f.ok&&th.h>=32&&th.below,`${tag}: Plan an outfit sits under "Friday isn't a workday", on screen and tappable (${f.why}, ${Math.round(th.h)} px high)`);await shot('1-friday');
        await p.click('#today .workon button');await p.waitForFunction(()=>!!document.querySelector('#today .xwtag'));await settle(p,400);
        f=await fits('#today .dayact [data-act="workOffTap"]');const g=await fits('#today .xwtag');
        ok(f.ok&&g.ok,`${tag}: an extra workday's tag and Remove fit beside each other (${g.why}; ${f.why})`);
        await p.evaluate(()=>document.querySelector('#today .dayact').scrollIntoView({block:'center'}));await settle(p,200);await shot('2-extra-workday');
        await p.evaluate(()=>{scrollTo(0,0);HOOK.openSettings('daysoff')});await p.waitForSelector('#won-list .fchip');await settle(p,500);
        await p.evaluate(()=>document.querySelector('#won-list').closest('.sgroup').scrollIntoView({block:'center'}));await settle(p,300);
        f=await fits('#won-list .fchip button');ok(f.ok,`${tag}: Settings lists it with its × on screen (${f.why})`);await shot('3-settings');
        await p.evaluate(()=>HOOK.closeSettings());
        await setup(p,'2026-11-06T08:00:00',[2026,10,8]);await p.evaluate(()=>{HOOK.sel=HOOK.homeDay();HOOK.renderToday()});await settle(p,300);
        f=await fits('#offtoday [data-act="workOnTap"]');ok(f.ok,`${tag}: on a Friday, "Plan an outfit for today" under Sunday's outfit is on screen (${f.why})`);
        await p.evaluate(()=>document.querySelector('#offtoday').scrollIntoView({block:'center'}));await settle(p,200);await shot('4-today-friday');
        ok(!errs.length,`${tag}: no page errors `+errs.join('; '))}
      finally{await c.close()}}}
    finally{await browser.close()}}
};
module.exports.realPlanner=true;   // it checks what the planner plans on the extra days, not the fixed test plan
