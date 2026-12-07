// The Uniform button's day field and marks through a real sync (uniform.js, 2026-11-30): the real worker.js runs in Node with an in-memory
// KV, two browser contexts play two devices. A wears the uniform today: B receives the day's picks and rec.uniPrev, shows the uniform and the
// button on; B taps "Back to plan": A receives the day exactly as it was before the tap (no uniPrev, its own picks). A piece added for a
// uniform keeps its mark (uniAdded) on the other device. Made-up wardrobe; nothing leaves the machine.
const path=require('path'),{pathToFileURL}=require('url');
module.exports=async({ok,chromium,url,ROOT})=>{
  const worker=(await import(pathToFileURL(path.join(ROOT,'worker.js')).href)).default;
  const store=new Map(),meta=new Map();
  const KV={get:async(k,t)=>store.has(k)?(t==='json'?JSON.parse(store.get(k)):store.get(k)):null,put:async(k,v,o)=>{store.set(k,v);meta.set(k,o&&o.metadata)},
    list:async({prefix})=>({keys:[...store.keys()].filter(k=>k.startsWith(prefix)).map(name=>({name,metadata:meta.get(name)})),list_complete:true})};
  const env={APP_TOKEN:'secret',WARDROBE:KV},HOST='https://wardrobevision.test/';
  const browser=await chromium.launch();
  try{
    const device=async()=>{const ctx=await browser.newContext({viewport:{width:390,height:844}});
      await ctx.route(HOST+'**',async route=>{const r=route.request();
        const res=await worker.fetch(new Request(r.url(),{method:r.method(),headers:r.headers(),body:['GET','HEAD'].includes(r.method())?undefined:r.postData()}),env);
        await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()})});
      await ctx.addInitScript(()=>{localStorage.setItem('tour_seen','1')});
      const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.setDefaultTimeout(10000);
      await p.goto(url);await p.evaluate(h=>{localStorage.setItem('worker_url',h);localStorage.setItem('app_token','secret')},HOST);
      await p.reload();await p.waitForFunction(()=>window.appReady);return {ctx,p,errs}};
    // a sync once the device is quiet (no drawing's background writes running)
    const sync=async p=>{await p.evaluate(()=>HOOK.recordRun);await p.evaluate(()=>{clearTimeout(HOOK.syncTimer);return HOOK.syncNow()});await p.evaluate(()=>HOOK.recordRun)};
    const day=p=>p.evaluate(()=>{HOOK.settings.workdays=[0,1,2,3,4];HOOK.settings.setupDone=1;HOOK.TODAY_OVERRIDE='2026-11-30T09:00:00';HOOK.weather={};HOOK.cache={};
      HOOK.sel=new Date(2026,10,30);HOOK.view={y:2026,m:10};HOOK.listOpen=true;HOOK.show('today')});
    const rec=p=>p.evaluate(()=>{const r=HOOK.dayRecs['2026-11-30'];if(!r)return null;const c={...r};for(const x of ['updated','fs','date','lockOnly','base','lock','lockAt','ids','suitDay','vestOn','auto'])delete c[x];return JSON.stringify(Object.keys(c).sort().map(x=>[x,c[x]]))});
    const A=await device(),B=await device();
    await A.p.evaluate(async()=>{const I=(id,type,primaryColor,x={})=>({id,type,primaryColor,pattern:'solid',added:+new Date(2026,8,1),...x});
      const W={metal:'silver',dial:'white',watchStyle:'chronograph',band:'integrated'};
      for(const it of [I('s1','suit','navy',{vest:'no'}),I('s2','suit','charcoal',{vest:'no'}),I('h1','shirt','white'),I('h2','shirt','lightblue'),I('t1','tie','burgundy'),I('t2','tie','navy'),
        I('w1','watch','silver',W),I('bs','shoes','black',{leather:'calf'}),I('lb','belt','black',{leather:'calf',metal:'silver'}),I('k1','socks','navy',{toeColor:'none'}),
        I('ub','blouse','khaki',{pattern:'camouflage',uniAdded:true}),I('up','pants','khaki',{pattern:'camouflage',camo:'ocp',trouserKind:'cargo'}),I('ut','tee','coyote'),
        I('uc','shoes','coyote',{shoeStyle:'combat',leather:'suede'}),I('ul','belt','coyote',{leather:'canvas',metal:'silver'}),I('uk','socks','coyote',{toeColor:'none'})]){await HOOK.put(it);HOOK.items.push(it)}});
    await sync(A.p);await sync(B.p);
    const got=await B.p.evaluate(()=>({n:HOOK.items.length,mark:(HOOK.items.find(i=>i.id==='ub')||{}).uniAdded}));
    ok(got.n===16&&got.mark===true,`device B receives the wardrobe, the piece added for a uniform still marked (${JSON.stringify(got)})`);
    await day(A.p);await day(B.p);await sync(A.p);await sync(B.p);await sync(A.p);
    // A: a pick of its own first (the green tie isn't there: the navy one), then the uniform
    await A.p.evaluate(async()=>{const o=HOOK.planFor()['2026-11-30'];await HOOK.pickItem('tie',o.tie&&o.tie.id==='t2'?'t1':'t2')});await sync(A.p);await sync(B.p);
    const before=await rec(A.p);
    await A.p.evaluate(()=>HOOK.uniWear());await A.p.waitForFunction(()=>HOOK.dayRecs['2026-11-30']&&HOOK.dayRecs['2026-11-30'].uniPrev);
    await sync(A.p);await sync(B.p);
    const b1=await B.p.evaluate(()=>{HOOK.cache={};HOOK.listOpen=true;HOOK.renderToday();const r=HOOK.dayRecs['2026-11-30'],o=HOOK.planFor()['2026-11-30'];return {prev:!!(r&&r.uniPrev),top:o.top&&o.top.id,shirt:o.shirt&&o.shirt.id,on:!!document.querySelector('#unib.on')}});
    const pa=await A.p.evaluate(()=>JSON.stringify(HOOK.dayRecs['2026-11-30'].uniPrev)),pb=await B.p.evaluate(()=>JSON.stringify(HOOK.dayRecs['2026-11-30'].uniPrev));
    ok(b1.prev&&pa===pb&&b1.top==='ub'&&b1.shirt==='ut'&&b1.on,`a uniform worn on A reaches B: the same rec.uniPrev, the uniform shown, the button on (${JSON.stringify(b1)})`);
    await B.p.evaluate(()=>HOOK.uniBack());await B.p.waitForFunction(()=>!(HOOK.dayRecs['2026-11-30']&&HOOK.dayRecs['2026-11-30'].uniPrev));
    await sync(B.p);await sync(A.p);
    const a2=await A.p.evaluate(()=>{HOOK.cache={};HOOK.listOpen=true;HOOK.renderToday();const r=HOOK.dayRecs['2026-11-30'],o=HOOK.planFor()['2026-11-30'];return {prev:!!(r&&r.uniPrev),top:o.top&&o.top.id,off:!!document.querySelector('#unib:not(.on)')}});
    const after=await rec(A.p);
    ok(!a2.prev&&a2.top!=='ub'&&a2.off&&after===before,`"Back to plan" on B reaches A: the day exactly as before the tap, its own pick included (${JSON.stringify(a2)}${after===before?'':`; ${before} / ${after}`})`);
    // ---- no coat with the uniform (2026-12-02): an overcoat owned and a cold day on both devices
    const cold=p=>p.evaluate(()=>{HOOK.weather={'2026-11-30':{tmax:3,pop:0}};HOOK.cache={};HOOK.listOpen=true;HOOK.renderToday()});
    const coat=p=>p.evaluate(()=>{HOOK.weather={'2026-11-30':{tmax:3,pop:0}};HOOK.cache={};HOOK.listOpen=true;HOOK.renderToday();const r=HOOK.dayRecs['2026-11-30']||{},o=HOOK.planFor()['2026-11-30'];
      return {top:o.top&&o.top.id,coat:o.coat&&o.coat.id,forced:r.force?r.force.coat||null:null,tile:!!document.querySelector('.coat-tile')}});
    await A.p.evaluate(async()=>{const it={id:'oc',type:'overcoat',primaryColor:'charcoal',pattern:'solid',added:+new Date(2026,8,1)};await HOOK.put(it);HOOK.items.push(it)});
    await cold(A.p);await cold(B.p);await sync(A.p);await sync(B.p);
    const c0=await coat(B.p);
    ok(c0.top!=='ub'&&c0.coat==='oc',`the cold day as planned wears the overcoat on B (${JSON.stringify(c0)})`);
    // A wears the uniform: no coat in its picks; B shows none
    await A.p.evaluate(()=>HOOK.uniWear());await A.p.waitForFunction(()=>HOOK.dayRecs['2026-11-30']&&HOOK.dayRecs['2026-11-30'].uniPrev);await sync(A.p);await sync(B.p);
    const c1=await coat(B.p),a1=await coat(A.p);
    ok(c1.top==='ub'&&!c1.coat&&!c1.forced&&!c1.tile&&a1.top==='ub'&&!a1.coat,`a uniform worn on A on a cold day reaches B with no coat, forced or shown (A ${JSON.stringify(a1)}, B ${JSON.stringify(c1)})`);
    await B.p.evaluate(()=>HOOK.uniBack());await B.p.waitForFunction(()=>!(HOOK.dayRecs['2026-11-30']&&HOOK.dayRecs['2026-11-30'].uniPrev));await sync(B.p);await sync(A.p);
    const a2c=await coat(A.p);
    ok(a2c.top!=='ub'&&a2c.coat==='oc',`"Back to plan" on B brings A's overcoat back (${JSON.stringify(a2c)})`);
    // a record from an older app: the uniform forced with the coat; it syncs as it is, and neither device shows the coat
    await A.p.evaluate(async()=>{await HOOK.saveDay({date:'2026-11-30',force:{top:'ub',bot:'up',shirt:'ut',shoes:'uc',belt:'ul',socks:'uk',watch:'w1',coat:'oc'},uniPrev:{}})});
    await sync(A.p);await sync(B.p);
    const a3=await coat(A.p),b3=await coat(B.p);
    ok(a3.top==='ub'&&b3.top==='ub'&&!a3.coat&&!b3.coat&&!b3.tile&&a3.forced==='oc'&&b3.forced==='oc',`an older record forcing a coat with the uniform: kept as it is on both devices, no coat shown on either (A ${JSON.stringify(a3)}, B ${JSON.stringify(b3)})`);
    ok(!A.errs.length&&!B.errs.length,`no page errors (${[...A.errs,...B.errs].join('; ')})`);
  }finally{await browser.close()}
};
// the real planner (not tests/fixedplan.js): no coat with the uniform is the planner's rule (2026-12-02)
module.exports.realPlanner=true;
