// The Uniform button (2026-11-30, the owner's approved option A; uniform.js): the round blouse button at the right end of Today's pieces
// legend, 38 px with a 44 px tap area and a 24 px icon, inside the box at 390 and 320 px, light and dark; a press shows "Wear uniform";
// the automatic uniform (the blouse, camouflage pants, a T-shirt and combat boots, with the belt, socks, watch and T-shirt of the last day the
// blouse was worn; the fallbacks when it never was); a tap makes them the day's own picks (rec.force), with a toast and Undo; on, the button
// is the accent color with a ✓ and a press shows "↺ Back to plan", which, like Undo, puts back exactly the day it replaced (rec.uniPrev);
// hidden on a past day, a day off, a formal day, a wedding, a funeral and a day without a jacket; a tester without the pieces is asked
// (askConfirm) before a uniform is added: Cancel adds nothing, Add and wear adds the missing pieces marked "Added for your uniform" and
// wears them, Undo takes them out; the plans of days without a tap are unchanged (the hand-pick pieces are never planned, rec.uniPrev
// is read by no planner). Chromium and WebKit, with touch; no worker. UNI_SHOTS=<dir> saves the screenshots there.
const fs=require('fs'),path=require('path');
const SHOTS=process.env.UNI_SHOTS||'';
module.exports=async({ok,engines,url,settle})=>{
  for(const [eng,launch] of engines){let browser;
    try{browser=await launch()}catch(e){ok(false,`${eng}: the browser starts (${e.message.split('\n')[0]})`);continue}
    try{await run(eng,browser,{ok,url,settle})}finally{await browser.close()}}
};
// the real planner (not tests/fixedplan.js): no coat with the uniform is the planner's rule (2026-12-02)
module.exports.realPlanner=true;
const K='2026-11-30';
// a made-up wardrobe: three suits and their pieces, the uniform pieces, and the blouse worn on Nov 24 with the tan T-shirt, the tan belt,
// the tan socks and the black watch (the fallbacks would take the coyote ones and the day's planned watch)
const SETUP=(o)=>{const I=(id,type,primaryColor,x={})=>({id,type,primaryColor,pattern:'solid',added:+new Date(2026,8,1),...x});
  const W={metal:'silver',dial:'white',watchStyle:'chronograph',band:'integrated'};
  const base=[I('s1','suit','navy',{vest:'no'}),I('s2','suit','charcoal',{vest:'no'}),I('s3','suit','midgrey',{vest:'no'}),
    I('h1','shirt','white'),I('h2','shirt','lightblue'),I('h3','shirt','pink'),I('t1','tie','burgundy'),I('t2','tie','navy'),I('t3','tie','green'),
    I('w1','watch','silver',W),I('w2','watch','black',{...W,dial:'black'}),I('bs','shoes','black',{leather:'calf'}),I('bb','shoes','brown',{leather:'calf'}),
    I('lb','belt','black',{leather:'calf',metal:'silver'}),I('lr','belt','brown',{leather:'calf',metal:'silver'}),I('k1','socks','navy',{toeColor:'none'}),I('k2','socks','charcoal',{toeColor:'none'})];
  const uni=[I('ub','blouse','khaki',{pattern:'camouflage',tapeName:'RIVERA',tapeService:'U.S. ARMY'}),I('up','pants','khaki',{pattern:'camouflage',camo:'ocp',trouserKind:'cargo'}),
    I('ut1','tee','coyote'),I('ut2','tee','tan'),I('uc','shoes','coyote',{shoeStyle:'combat',leather:'suede'}),
    I('ul','belt','coyote',{leather:'canvas',metal:'silver'}),I('ul2','belt','tan',{leather:'canvas',metal:'silver'}),I('uk','socks','coyote',{toeColor:'none'}),I('uk2','socks','tan',{toeColor:'none'})];
  HOOK.items=o&&o.tester?base.concat(o.extra||[]):[...base,...uni];
  HOOK.settings.workdays=[0,1,2,3,4];HOOK.settings.setupDone=1;delete HOOK.settings.fav;delete HOOK.settings.dress;HOOK.TODAY_OVERRIDE='2026-11-30T09:00:00';HOOK.dayRecs={};HOOK.CK_OPEN['*']=true;HOOK.weather={};
  if(!(o&&o.tester))HOOK.dayRecs['2026-11-24']={date:'2026-11-24',ids:{top:'ub',bot:'up',shirt:'ut2',tie:null,shoes:'uc',belt:'ul2',socks:'uk2',watch:'w2',clip:null,links:null,coat:null,pocket:null},suitDay:false,worn:true,updated:1};
  HOOK.cache={};HOOK.sel=new Date(2026,10,30);HOOK.view={y:2026,m:10};HOOK.listOpen=true;HOOK.show('today')};
async function run(eng,browser,{ok,url,settle}){
  const T=eng+': ',ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:eng==='Chromium',deviceScaleFactor:2});
  await ctx.addInitScript(()=>{localStorage.setItem('tour_seen','1')});
  const p=await ctx.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));p.setDefaultTimeout(10000);
  await p.goto(url);await p.waitForFunction(()=>window.appReady);await p.evaluate(SETUP);await settle(p,400);
  const toastUndo=async()=>{await p.waitForSelector('#toast.on button',{state:'visible'});await p.click('#toast.on button')};
  const shot=async name=>{if(!SHOTS)return;fs.mkdirSync(SHOTS,{recursive:true});
    // the pieces box's end 14 px above the tab bar, the toast out of the way while the picture is taken (it stays up for its Undo)
    const r=await p.evaluate(()=>{const b=document.querySelector('#ibox');if(!b)return null;const nav=document.querySelector('nav'),nh=nav?nav.getBoundingClientRect().height:70;
      window.scrollBy(0,b.getBoundingClientRect().bottom-(innerHeight-nh-14));const t=document.querySelector('#toast');if(t)t.style.visibility='hidden';const bt=b.getBoundingClientRect().bottom+8;return {y:Math.max(0,bt-300),h:Math.min(300,bt)}});
    try{await settle(p,150);await p.screenshot({path:path.join(SHOTS,`${eng.toLowerCase()}-${name}.png`),clip:r?{x:0,y:r.y,width:p.viewportSize().width,height:r.h}:undefined,animations:'disabled'})}
    finally{await p.evaluate(()=>{const t=document.querySelector('#toast');if(t)t.style.visibility=''})}};
  // the day's record without its stamps and the lock's save bookkeeping (merge.js DAY_META: a lock-only save's lockOnly and base), to compare
  const recNow=()=>p.evaluate(k=>{const r=HOOK.dayRecs[k];if(!r)return null;const c={...r};for(const x of ['updated','fs','date','lockOnly','base'])delete c[x];return JSON.stringify(Object.keys(c).sort().map(x=>[x,c[x]]))},K);
  // still: today's record written from the screen now (recordDays: a drawing from the kept month waits for the phone to be idle), the background
  // writers of a drawing (recordDays, lockUpcoming: today.js recordRun) done, and the record unchanged over four looks
  const still=async()=>{await p.evaluate(()=>HOOK.recordDays(HOOK.planFor()));let last=null,n=0;for(let i=0;i<50&&n<4;i++){await p.evaluate(()=>HOOK.recordRun);const s=await recNow();n=s===last?n+1:0;last=s;await settle(p,120)}};
  const prevNow=()=>p.evaluate(k=>{const c=HOOK.dayRecs[k]&&HOOK.dayRecs[k].uniPrev;return c?JSON.stringify(Object.keys(c).sort().map(x=>[x,c[x]])):null},K);
  // the plans of November, December and January, day by day (the pieces shown)
  const plans=()=>p.evaluate(()=>{const out={};for(const [y,m] of [[2026,10],[2026,11],[2027,0]]){const P=HOOK.planMonth(y,m);for(const d of Object.keys(P).sort())out[d]=JSON.stringify(HOOK.idsOf(P[d]))}return out});
  const same=(a,b)=>Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>a[k]===b[k]);

  // ---- the plans without a tap: the four hand-pick pieces change no day (with or without them in the wardrobe)
  const fp=await p.evaluate(()=>{const sig=()=>{const out={};for(const [y,m] of [[2026,10],[2026,11],[2027,0]]){const P=HOOK.planMonth(y,m);for(const d of Object.keys(P).sort())out[d]=JSON.stringify(HOOK.idsOf(P[d]))}return out};
    const keep=HOOK.items,recs=HOOK.dayRecs;HOOK.dayRecs={};HOOK.cache={};const a=sig();HOOK.items=keep.filter(i=>!['ub','up','ut1','ut2','uc'].includes(i.id));HOOK.cache={};const b=sig();
    HOOK.items=keep;HOOK.dayRecs=recs;HOOK.cache={};HOOK.renderToday();return {a,b,n:Object.keys(a).length,blouse:Object.values(a).some(s=>/"ub"|"up"|"ut1"|"ut2"|"uc"/.test(s))}});
  ok(fp.n>60&&same(fp.a,fp.b)&&!fp.blouse,`${T}the plans of ${fp.n} days are the same with and without the uniform pieces, which no planned day wears`);

  // ---- the button: the legend's right end, 38 px, a 44 px tap area, a 24 px icon; idle
  const geo=()=>p.evaluate(()=>{const b=document.querySelector('#unib'),l=document.querySelector('#today .plegrow .plegend'),box=document.querySelector('#ibox');if(!b||!l)return null;
    const r=b.getBoundingClientRect(),lr=l.getBoundingClientRect(),xr=box.getBoundingClientRect(),ic=b.querySelector('.uniic').getBoundingClientRect(),af=getComputedStyle(b,'::after');
    return {w:Math.round(r.width),h:Math.round(r.height),icon:Math.round(ic.width),tap:Math.round(r.width-2*parseFloat(af.left)),right:Math.round(xr.right-r.right),inBox:r.right<=xr.right+.5&&r.left>=xr.left,
      apart:lr.right<=r.left+.5,mid:Math.abs((r.top+r.bottom)/2-(lr.top+lr.bottom)/2),on:b.classList.contains('on'),pressed:b.getAttribute('aria-pressed'),label:b.getAttribute('aria-label'),
      ck:!!b.querySelector('.unick'),legHidden:l.getAttribute('aria-hidden'),side:document.documentElement.scrollWidth-innerWidth,bg:getComputedStyle(b).backgroundColor,last:b===b.parentElement.lastElementChild}});
  let g=await geo();
  ok(!!g&&g.w===38&&g.h===38&&g.icon===24&&g.tap>=44&&g.inBox&&g.apart&&g.last&&g.right<=20,`${T}the button sits at the right end of the legend line, 38 px (tap area ${g&&g.tap} px, icon ${g&&g.icon} px, ${g&&g.right} px from the box's edge)`);
  ok(!!g&&!g.on&&g.pressed==='false'&&g.label==='Wear uniform'&&!g.ck&&g.legHidden==='true',`${T}idle: "Wear uniform", not pressed, no ✓; the legend's words stay hidden from screen readers (${JSON.stringify(g)})`);
  await shot('1-idle-390-light');
  // a press shows its label above it until the finger lifts
  // (up to 20 s for the button to be visible and still, as actsindex: the page's 10 s ran out once on a busy WebKit runner, R4)
  const press=async()=>{await p.locator('#unib').scrollIntoViewIfNeeded({timeout:20000});await p.evaluate(()=>{const b=document.querySelector('#unib');b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:7,pointerType:'touch',isPrimary:true}))});
    await settle(p,80);return p.evaluate(()=>{const t=document.querySelector('#unib .unitip'),r=t.getBoundingClientRect(),b=document.querySelector('#unib').getBoundingClientRect();return {shown:getComputedStyle(t).display!=='none',text:t.textContent,above:r.bottom<=b.top,inside:r.left>=0&&r.right<=innerWidth}})};
  const lift=()=>p.evaluate(()=>{dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:7,pointerType:'touch'}));return !document.querySelector('#unib.pressed')});
  let pr=await press();await shot('2-pressed-390-light');
  ok(pr.shown&&pr.text==='Wear uniform'&&pr.above&&pr.inside,`${T}a press shows "Wear uniform" above the button (${JSON.stringify(pr)})`);
  ok(await lift(),`${T}lifting the finger takes the label away`);

  // ---- the uniform it chooses: from the last day the blouse was worn, then the fallbacks
  const set=()=>p.evaluate(()=>{const u=HOOK.uniSet(HOOK.planFor()[HOOK.key(HOOK.sel)]);return u&&Object.fromEntries(Object.entries(u).map(([s,i])=>[s,i&&i.id]))});
  const hs=await set();
  ok(JSON.stringify(hs)===JSON.stringify({top:'ub',bot:'up',shirt:'ut2',shoes:'uc',belt:'ul2',socks:'uk2',watch:'w2'}),`${T}the uniform is the blouse, pants and boots with the T-shirt, belt, socks and watch of Nov 24, the blouse's last day (${JSON.stringify(hs)})`);
  const fb=await p.evaluate(()=>{const keep=HOOK.dayRecs['2026-11-24'],o=HOOK.planFor()[HOOK.key(HOOK.sel)],ids=u=>u&&Object.fromEntries(Object.entries(u).map(([s,i])=>[s,i&&i.id]));
    delete HOOK.dayRecs['2026-11-24'];HOOK.cache={};const never=ids(HOOK.uniSet(o)),plannedWatch=o.watch&&o.watch.id;
    HOOK.dayRecs['2026-11-24']=keep;const items=HOOK.items;HOOK.items=items.filter(i=>!['ul2','w2'].includes(i.id));HOOK.cache={};const gone=ids(HOOK.uniSet(HOOK.planFor()[HOOK.key(HOOK.sel)]));
    const wd=HOOK.dayRecs['2026-11-24'];HOOK.dayRecs['2026-11-24']={...wd,worn:false};HOOK.items=items;HOOK.cache={};const didnt=ids(HOOK.uniSet(HOOK.planFor()[HOOK.key(HOOK.sel)]));
    HOOK.dayRecs['2026-11-24']=wd;HOOK.cache={};HOOK.renderToday();return {never,plannedWatch,gone,didnt}});
  ok(fb.never.shirt==='ut1'&&fb.never.belt==='ul'&&fb.never.socks==='uk'&&fb.never.watch===fb.plannedWatch&&!!fb.plannedWatch,`${T}never worn: the coyote T-shirt, the belt and socks nearest the boots' color, the day's planned watch (${JSON.stringify(fb.never)})`);
  ok(fb.gone.belt==='ul'&&fb.gone.shirt==='ut2'&&fb.gone.watch!=='w2',`${T}a piece of that day since deleted: its fallback, the rest from that day (${JSON.stringify(fb.gone)})`);
  ok(fb.didnt.shirt==='ut1',`${T}a day marked "Didn't" doesn't count as the blouse's last day`);

  // ---- a tap: the uniform becomes the day's own picks, a toast with Undo; Undo puts the day back exactly as it was
  // (the day first has a pick of its own, the green tie, so "as it was" is more than the plan)
  await p.evaluate(async()=>{const o=HOOK.planFor()[HOOK.key(HOOK.sel)];await HOOK.pickItem('tie',o.tie&&o.tie.id==='t3'?'t2':'t3');HOOK.listOpen=true;HOOK.renderToday()});
  // (the record's ids follow its own pick once the background re-plan has written them: a busy WebKit run read "before" with the pick in
  // force but the old tie in ids, and the settled day after Undo differed from it, A10; waited for, then still)
  await p.waitForFunction(k=>{const r=HOOK.dayRecs[k];return !!(r&&r.force&&r.ids&&Object.entries(r.force).every(([s,v])=>r.ids[s]===v))},K,{timeout:10000}).catch(()=>{});await still();
  const before=await recNow(),plan0=await plans();
  // (the toast's words are kept the moment it shows, and its Undo is focused, which keeps it up as it would under a finger: a busy WebKit
  // runner read the toast empty a moment later, its 8 s over, and found no Undo to tap, R4)
  await p.locator('#unib').tap();await p.waitForFunction(k=>{const r=HOOK.dayRecs[k],ok=r&&r.uniPrev&&document.querySelector('#unib.on')&&/uniform/.test(HOOK.$('#toast').textContent);
    if(ok){window.__toastSeen=HOOK.$('#toast').textContent;const b=document.querySelector('#toast.on button');if(b)b.focus({preventScroll:true})}return ok},K);await settle(p,300);
  const w=await p.evaluate(k=>{const r=HOOK.dayRecs[k],o=HOOK.planFor()[k];return {force:r.force,lock:!!r.lock,off:!!r.off,skip:!!r.skip,o:HOOK.idsOf(o),toast:window.__toastSeen,prev:r.uniPrev}},K);
  ok(w.force.top==='ub'&&w.force.bot==='up'&&w.force.shirt==='ut2'&&w.force.shoes==='uc'&&w.force.belt==='ul2'&&w.force.socks==='uk2'&&w.force.watch==='w2'&&!w.skip&&!w.off,`${T}a tap makes the uniform the day's own picks, skips and pieces taken off dropped (${JSON.stringify(w.force)})`);
  ok(w.o.top==='ub'&&w.o.bot==='up'&&w.o.shirt==='ut2'&&w.o.shoes==='uc'&&w.o.belt==='ul2'&&w.o.socks==='uk2'&&w.o.watch==='w2'&&!w.o.tie,`${T}Today shows the uniform, no tie (${JSON.stringify(w.o)})`);
  ok(/^Wearing your uniform today\./.test(w.toast)&&/Undo/.test(w.toast),`${T}the toast says "Wearing your uniform today." with Undo (${w.toast})`);
  const pv=await prevNow();ok(!!w.prev&&pv===before,`${T}the record keeps the day as it was (rec.uniPrev)`+(pv===before?``:` (${before} / ${pv})`));
  g=await geo();
  ok(g.on&&g.pressed==='true'&&g.label==='Back to plan'&&g.ck,`${T}on: the accent color with a ✓, "Back to plan" (${g.bg})`);
  await shot('3-on-390-light');
  if(SHOTS){await p.evaluate(()=>{window.scrollTo(0,0);document.querySelector('#toast').style.visibility='hidden'});await settle(p,600);await p.screenshot({path:path.join(SHOTS,`${eng.toLowerCase()}-3b-on-top-390-light.png`),animations:'disabled'});await p.evaluate(()=>{document.querySelector('#toast').style.visibility=''})}
  await toastUndo();await p.waitForFunction(k=>!(HOOK.dayRecs[k]&&HOOK.dayRecs[k].uniPrev)&&document.querySelector('#unib:not(.on)'),K);await still();
  const undone=await recNow();
  ok(undone===before,`${T}Undo puts the day back exactly as it was, its own pick included`+(undone===before?``:` (${before} / ${undone})`));
  ok(same(await plans(),plan0),`${T}and every planned day with it`);

  // ---- tap, then tap again: "↺ Back to plan" puts the day back exactly too; its Undo wears the uniform again
  await p.locator('#unib').tap();await p.waitForFunction(()=>document.querySelector('#unib.on'));await settle(p,200);
  pr=await press();await shot('4-on-pressed-390-light');
  ok(pr.shown&&pr.text==='↺ Back to plan',`${T}a press on the button when on shows "↺ Back to plan"`);
  await lift();
  await p.locator('#unib').tap();await p.waitForFunction(k=>!(HOOK.dayRecs[k]&&HOOK.dayRecs[k].uniPrev)&&document.querySelector('#unib:not(.on)')&&/Back to the planned/.test(HOOK.$('#toast').textContent),K);await still();
  ok((await recNow())===before,`${T}"Back to plan" puts back exactly the day it replaced (not a Reset: the own pick stays)`);
  ok(same(await plans(),plan0),`${T}every planned day is as before the taps`);
  await shot('5-back-390-light');
  await toastUndo();await p.waitForFunction(()=>document.querySelector('#unib.on'));
  ok(true,`${T}Undo of "Back to plan" wears the uniform again`);
  // the record with rec.uniPrev plans as the same record without it (no planner reads it); both planned afresh (the real planner's kept
  // month may predate the last record)
  const pu=await p.evaluate(k=>{const sig=()=>JSON.stringify(Object.entries(HOOK.planMonth(2026,10)).map(([d,o])=>[d,HOOK.idsOf(o)]))+JSON.stringify(Object.entries(HOOK.planMonth(2026,11)).map(([d,o])=>[d,HOOK.idsOf(o)]));
    HOOK.cache={};const a=sig(),r=HOOK.dayRecs[k],c={...r};delete c.uniPrev;HOOK.dayRecs[k]=c;HOOK.cache={};const b=sig();HOOK.dayRecs[k]=r;HOOK.cache={};HOOK.renderToday();return a===b},K);
  ok(pu,`${T}rec.uniPrev changes no plan`);
  await p.locator('#unib').tap();await p.waitForFunction(()=>document.querySelector('#unib:not(.on)'));await settle(p,300);

  // ---- 390 and 320 px, light and dark: inside the box, nothing past the edge; idle and on
  for(const wd of [390,320])for(const th of ['light','dark']){
    await p.setViewportSize({width:wd,height:780});
    await p.evaluate(async th=>{document.documentElement.dataset.theme=th;HOOK.listOpen=true;HOOK.renderToday();await new Promise(r=>setTimeout(r,150))},th);
    const a=await geo();if(!(wd===390&&th==='light'))await shot(`1-idle-${wd}-${th}`);
    await p.locator('#unib').tap();await p.waitForFunction(()=>document.querySelector('#unib.on'));await settle(p,250);
    const b=await geo();if(!(wd===390&&th==='light')){await shot(`3-on-${wd}-${th}`);await press();await shot(`4-on-pressed-${wd}-${th}`);await lift()}
    await p.locator('#unib').tap();await p.waitForFunction(()=>document.querySelector('#unib:not(.on)'));await settle(p,200);
    ok(!!a&&!!b&&a.inBox&&b.inBox&&a.apart&&b.apart&&a.w===38&&b.w===38&&a.side<=0&&b.side<=0&&a.mid<14&&b.mid<14,`${T}${wd}px ${th}: idle and on, the button is inside the box beside the legend, nothing past the edge (${a&&a.right}px from the edge, ${b&&b.bg})`);
  }
  await p.evaluate(()=>{document.documentElement.dataset.theme='light'});await p.setViewportSize({width:390,height:844});

  // ---- where it isn't: a past day, a day off, a formal day, a wedding, a funeral, a day without a jacket; a coming workday has it
  const at=async(d,occ)=>p.evaluate(async([d,occ])=>{const k='2026-'+d;if(occ)await HOOK.setOccasion(occ,k);HOOK.sel=new Date(2026,+d.split('-')[0]-1,+d.split('-')[1]);HOOK.view={y:2026,m:HOOK.sel.getMonth()};HOOK.listOpen=true;HOOK.renderToday();
    const r={btn:!!document.querySelector('#unib'),legend:!!document.querySelector('#today .plegend')};if(occ)await HOOK.setOccasion(null,k);return r},[d,occ]);
  const nx=await at('12-1'),past=await at('11-29'),off=await at('12-4'),fo=await at('12-1','formal'),we=await at('12-1','wedding'),fu=await at('12-1','funeral'),ca=await at('12-1','casual');
  ok(nx.btn,`${T}a coming workday has the button`);
  ok(!past.btn&&!off.btn,`${T}no button on a past day (${JSON.stringify(past)}) or a day off (${JSON.stringify(off)})`);
  ok(!fo.btn&&fo.legend&&!we.btn&&we.legend&&!fu.btn&&fu.legend,`${T}none on a formal day, a wedding or a funeral (their legend stays)`);
  ok(!ca.btn,`${T}none on a day without a jacket`);
  // a coming day: its toast names the day
  await p.evaluate(()=>{HOOK.sel=new Date(2026,11,1);HOOK.view={y:2026,m:11};HOOK.listOpen=true;HOOK.renderToday()});await settle(p,200);
  await p.locator('#unib').tap();await p.waitForFunction(()=>/Wearing your uniform on Tue, Dec 1\./.test(HOOK.$('#toast').textContent));
  const ahead=await p.evaluate(()=>{const r=HOOK.dayRecs['2026-12-1'];return {top:r.force.top,ids:'ids' in r}});
  ok(ahead.top==='ub'&&!ahead.ids,`${T}on a coming day too ("Wearing your uniform on Tue, Dec 1."), its record holding no pieces ahead of the day`);
  await toastUndo();await p.waitForFunction(()=>!(HOOK.dayRecs['2026-12-1']&&HOOK.dayRecs['2026-12-1'].uniPrev));

  // ---- no coat with the uniform (the owner, 2026-12-02: "if I'm in uniform it won't add or suggest an overcoat"): a cold Nov 30 and Dec 1
  // with an overcoat owned: the planned day has it; the Wear uniform button forces none and Today shows none (no coat tile, no Coat row);
  // "Back to plan" brings the coat back; a record from before forcing a coat with the uniform shows none and keeps the coat's id; a past
  // uniform day recorded with a coat shows none; Pack, the score and the notes ask for none; the cold non-uniform day keeps its coat
  await p.evaluate(()=>{HOOK.toastDrop&&HOOK.toastDrop()});
  await p.evaluate(SETUP);
  await p.evaluate(()=>{HOOK.items.push({id:'oc',type:'overcoat',primaryColor:'charcoal',pattern:'solid',added:+new Date(2026,8,1)});
    HOOK.weather={'2026-11-30':{tmax:3,pop:0},'2026-12-1':{tmax:3,pop:0}};HOOK.dayRecs['2026-11-24'].ids.coat='oc';HOOK.cache={};HOOK.listOpen=true;HOOK.renderToday()});await settle(p,300);
  const coatNow=()=>p.evaluate(k=>{const o=HOOK.planFor()[k],r=HOOK.dayRecs[k]||{},list=document.querySelector('#today .list'),rt=HOOK.rateOutfit(o);
    return {top:o.top&&o.top.id,coat:o.coat&&o.coat.id,force:r.force||null,prevCoat:r.uniPrev&&r.uniPrev.force?r.uniPrev.force.coat||null:null,tile:!!document.querySelector('.coat-tile'),
      row:!!list&&/Overcoat|\bCoat\b/.test(list.textContent),wx:rt.checks.filter(c=>/coat/.test(c.why||'')).length,notes:o.notes.filter(t=>/coat/i.test(t)).length}},K);
  const c1=await coatNow();
  ok(c1.top!=='ub'&&c1.coat==='oc'&&c1.tile,`${T}a cold day as planned wears the overcoat (${JSON.stringify(c1)})`);
  await p.locator('#unib').tap();await p.waitForFunction(k=>HOOK.dayRecs[k]&&HOOK.dayRecs[k].uniPrev&&document.querySelector('#unib.on'),K);await settle(p,300);
  const c2=await coatNow();
  ok(c2.top==='ub'&&!c2.coat&&!('coat' in c2.force)&&!c2.tile&&!c2.row&&!c2.wx&&!c2.notes,`${T}Wear uniform on that cold day: no coat forced, planned or shown, no Coat row, no coat in the score or notes (${JSON.stringify(c2)})`);
  await p.locator('#unib').tap();await p.waitForFunction(k=>!(HOOK.dayRecs[k]&&HOOK.dayRecs[k].uniPrev)&&document.querySelector('#unib:not(.on)'),K);await settle(p,300);
  const c3=await coatNow();
  ok(c3.top!=='ub'&&c3.coat==='oc'&&c3.tile,`${T}"Back to plan" brings the overcoat back (${JSON.stringify(c3)})`);
  // a record from before 2026-12-02: the uniform forced with the day's coat, its uniPrev forcing the coat too
  await p.evaluate(async k=>{const f={top:'ub',bot:'up',shirt:'ut2',shoes:'uc',belt:'ul2',socks:'uk2',watch:'w2',coat:'oc'};
    await HOOK.saveDay({date:k,force:f,uniPrev:{force:{coat:'oc'}}});HOOK.cache={};HOOK.listOpen=true;HOOK.renderToday()},K);await settle(p,300);
  const c4=await coatNow();
  ok(c4.top==='ub'&&!c4.coat&&c4.force.coat==='oc'&&c4.prevCoat==='oc'&&!c4.tile&&!c4.row&&!c4.wx,`${T}a record from before forcing a coat with the uniform: no coat shown, the record keeps the coat's id (${JSON.stringify(c4)})`);
  // the painter's master (asm-cm-job.js asmCmKindOf, #733: a coat day paints on a coat kind once the manifest lists it): with every coat
  // kind listed, the old record's uniform day picks no coat kind, while the cold day after, not in uniform, does
  const ck=await p.evaluate(()=>{const keep=HOOK.asmCmMf,all={};for(const b of ['suit','suit-open','vest','shirt-tie','shirt-open'])for(const s of ['','-coat','-rain'])all[HOOK.asmCmKey(b+s,'master')]=1;
    HOOK.asmCmMf={keys:all};const u=HOOK.planMonth(2026,10)['2026-11-30'],d=HOOK.planMonth(2026,11)['2026-12-1'];const r={uni:HOOK.asmCmKindOf(u),uniCoat:u.coat&&u.coat.id,next:HOOK.asmCmKindOf(d),nextCoat:d.coat&&d.coat.id};HOOK.asmCmMf=keep;return r});
  ok(!/-(coat|rain)$/.test(String(ck.uni))&&!ck.uniCoat&&/-coat$/.test(String(ck.next))&&ck.nextCoat==='oc',`${T}the painter picks no coat master for the uniform day (old record forcing a coat), but does for the cold suit day after (${JSON.stringify(ck)})`);
  const pk=await p.evaluate(()=>{const P=HOOK.planMonth(2026,10),Q=HOOK.planMonth(2026,11),past=P['2026-11-24'],d1=Q['2026-12-1'];
    const keep=HOOK.items;HOOK.items=keep.filter(i=>i.id!=='oc');HOOK.cache={};const o=HOOK.planMonth(2026,10)['2026-11-30'],x=HOOK.planMonth(2026,11)['2026-12-1'];
    const lines=HOOK.packList([{k:'2026-11-30',o}],[]).groups.flatMap(g=>g.lines).filter(l=>l.key==='x-coat').length,lines2=HOOK.packList([{k:'2026-12-1',o:x}],[]).groups.flatMap(g=>g.lines).filter(l=>l.key==='x-coat').length;
    const notes=o.notes.filter(t=>/overcoat|raincoat/i.test(t)).length,notes2=x.notes.filter(t=>/overcoat|raincoat/i.test(t)).length;
    HOOK.items=keep;HOOK.cache={};HOOK.renderToday();return {past:past.frozen&&past.top&&past.top.id,pastCoat:past.coat&&past.coat.id,rec:HOOK.dayRecs['2026-11-24'].ids.coat,d1:d1.top&&d1.top.id,d1Coat:d1.coat&&d1.coat.id,lines,lines2,notes,notes2}});
  ok(pk.past==='ub'&&!pk.pastCoat&&pk.rec==='oc',`${T}a past uniform day recorded with a coat shows none, its record unchanged (${JSON.stringify(pk)})`);
  ok(pk.d1!=='ub'&&pk.d1Coat==='oc',`${T}the cold day after, not in uniform, still wears the overcoat`);
  ok(!pk.lines&&!pk.notes&&pk.lines2===1&&pk.notes2===1,`${T}with no coat owned, the uniform day asks for none in Pack or its notes; the day after still does`);
  await p.evaluate(async k=>{await HOOK.saveDay({date:k});HOOK.weather={};HOOK.cache={};HOOK.renderToday()},K);

  // ---- a tester without the pieces: the button shows; a tap asks; Cancel adds nothing; Add and wear adds and wears; Undo takes them out
  await p.evaluate(()=>{HOOK.toastDrop&&HOOK.toastDrop()});
  await p.evaluate(SETUP,{tester:true});await settle(p,400);
  const t0=await p.evaluate(()=>({btn:!!document.querySelector('#unib'),on:!!document.querySelector('#unib.on'),n:HOOK.items.length,miss:HOOK.uniMissing()}));
  ok(t0.btn&&!t0.on&&JSON.stringify(t0.miss)==='["top","bot","shirt","shoes","belt","socks"]',`${T}a tester without the pieces sees the button too (missing: ${t0.miss})`);
  await p.locator('#unib').tap();await p.waitForSelector('#ask-sheet.on');await settle(p,250);
  const q=await p.evaluate(()=>({q:document.querySelector('#ask-title').textContent,more:[...document.querySelectorAll('#ask-sheet .ask-more')].map(e=>e.textContent).join(' '),ok:document.querySelector('#ask-ok').textContent,no:document.querySelector('#ask-cancel').textContent}));
  if(SHOTS){await p.screenshot({path:path.join(SHOTS,`${eng.toLowerCase()}-6-tester-ask-390-light.png`),animations:'disabled'})}
  ok(q.q==='Add a uniform to your wardrobe?'&&/a uniform blouse \(OCP\), OCP pants, a coyote brown T-shirt, coyote combat boots, a coyote canvas belt and coyote socks/.test(q.more)&&q.ok==='Add and wear'&&q.no==='Not now',`${T}a tap asks first (${q.q} ${q.more})`);
  await p.click('#ask-cancel');await settle(p,400);
  const c0=await p.evaluate(k=>({n:HOOK.items.length,rec:!!(HOOK.dayRecs[k]&&HOOK.dayRecs[k].force),sheet:document.querySelector('#ask-sheet').classList.contains('on')}),K);
  ok(c0.n===t0.n&&!c0.rec&&!c0.sheet,`${T}"Not now" adds nothing and changes nothing`);
  await p.locator('#unib').tap();await p.waitForSelector('#ask-sheet.on');await p.click('#ask-ok');
  await p.waitForFunction(k=>HOOK.items.filter(i=>i.uniAdded).length===6&&HOOK.dayRecs[k]&&HOOK.dayRecs[k].uniPrev&&document.querySelector('#unib.on'),K);await settle(p,400);
  const ad=await p.evaluate(async k=>{const a=HOOK.items.filter(i=>i.uniAdded),o=HOOK.planFor()[k],by=t=>a.find(i=>i.type===t)||{};const stored=await HOOK.txs('items','readonly',s=>s.getAll());
    return {types:a.map(i=>i.type).sort().join(),blouse:by('blouse'),pants:by('pants'),boots:by('shoes'),belt:by('belt'),o:HOOK.idsOf(o),ids:a.map(i=>i.id),stored:stored.filter(i=>i.uniAdded).length,toast:HOOK.$('#toast').textContent,hand:a.filter(i=>HOOK.isHandPick(i)).length}},K);
  ok(ad.types==='belt,blouse,pants,shoes,socks,tee'&&ad.stored===6,`${T}"Add and wear" adds the six pieces, stored (${ad.types})`);
  ok(ad.blouse.pattern==='camouflage'&&HOOK_isOcpLike(ad.blouse)&&!ad.blouse.tapeName&&!ad.blouse.rank&&ad.pants.camo==='ocp'&&ad.pants.trouserKind==='cargo'&&ad.boots.shoeStyle==='combat'&&ad.boots.leather==='suede'&&ad.belt.leather==='canvas'&&ad.belt.metal==='silver'&&ad.hand===4,`${T}an OCP blouse with its tapes and rank blank, OCP cargo pants, suede combat boots, a canvas belt with a silver buckle; four are hand-pick pieces`);
  ok(ad.o.top===ad.blouse.id&&ad.o.bot===ad.pants.id&&ad.o.shoes===ad.boots.id&&ad.o.belt===ad.belt.id,`${T}and the day wears them`);
  ok(/^Added a uniform to your wardrobe and wearing it today\./.test(ad.toast)&&/Undo/.test(ad.toast),`${T}the toast says so, with Undo (${ad.toast})`);
  await shot('7-tester-on-390-light');
  // the item sheet says it was added for the uniform
  const sheet=await p.evaluate(async id=>{HOOK.show('wardrobe');HOOK.openItem(id);await new Promise(r=>setTimeout(r,400));const n=document.querySelector('#item-view .ivuni');const r={t:n?n.textContent:'',del:!!document.querySelector('#item-view [data-act="itemDelete"]')};return r},ad.blouse.id);
  if(SHOTS)await p.screenshot({path:path.join(SHOTS,`${eng.toLowerCase()}-8-tester-item-390-light.png`),animations:'disabled'});
  ok(/^Added for your uniform\. Change or delete it like any item\. Fill in its name tape and rank in this sheet\.$/.test(sheet.t)&&sheet.del,`${T}its item sheet says "Added for your uniform" and it can be deleted like any (${sheet.t})`);
  await p.evaluate(()=>{HOOK.closeItem();HOOK.show('today');HOOK.listOpen=true;HOOK.renderToday()});await settle(p,300);
  // "Back to plan" after adding: the day goes back, the added pieces stay (they are the tester's now)
  await p.evaluate(()=>HOOK.toastDrop&&HOOK.toastDrop());
  await p.locator('#unib').tap();await p.waitForFunction(()=>document.querySelector('#unib:not(.on)'));await settle(p,200);
  const kept=await p.evaluate(()=>HOOK.items.filter(i=>i.uniAdded).length);
  ok(kept===6,`${T}"Back to plan" keeps the added pieces (only Undo of the adding takes them out)`);
  // a fresh tester: Undo straight after adding takes the pieces out (with tombstones, as Delete) and puts the day back
  await p.evaluate(SETUP,{tester:true});await settle(p,400);
  await p.locator('#unib').tap();await p.waitForSelector('#ask-sheet.on');await p.click('#ask-ok');
  await p.waitForFunction(()=>HOOK.items.filter(i=>i.uniAdded).length===6&&/Added a uniform/.test(HOOK.$('#toast').textContent));const ids=await p.evaluate(()=>HOOK.items.filter(i=>i.uniAdded).map(i=>i.id));
  await toastUndo();await p.waitForFunction(k=>!HOOK.items.some(i=>i.uniAdded)&&!(HOOK.dayRecs[k]&&HOOK.dayRecs[k].uniPrev),K);await settle(p,300);
  const un=await p.evaluate(async([k,ids])=>{const tb=await HOOK.metaGet('tombstones')||{},st=await HOOK.txs('items','readonly',s=>s.getAll());return {tomb:ids.every(id=>tb[id]>0),stored:st.filter(i=>ids.includes(i.id)).length,force:!!(HOOK.dayRecs[k]&&HOOK.dayRecs[k].force),btn:!!document.querySelector('#unib:not(.on)')}},[K,ids]);
  ok(un.tomb&&!un.stored&&!un.force&&un.btn,`${T}Undo takes the added pieces out (each with a tombstone) and puts the day back (${JSON.stringify(un)})`);
  // a tester with a suitable belt and socks: only the four defining pieces are added
  await p.evaluate(SETUP,{tester:true,extra:[{id:'xb',type:'belt',primaryColor:'tan',pattern:'solid',leather:'canvas',metal:'silver',added:1},{id:'xs',type:'socks',primaryColor:'olive',pattern:'solid',toeColor:'none',added:1},{id:'xt',type:'tee',primaryColor:'black',pattern:'solid',added:1}]});await settle(p,300);
  const m2=await p.evaluate(()=>HOOK.uniMissing());
  ok(JSON.stringify(m2)==='["top","bot","shoes"]',`${T}with a T-shirt, a canvas belt and earth-colored socks of their own, only the missing pieces are offered (${m2})`);
  ok(!errs.length,`${T}no page errors (${errs.join('; ')})`);
  await ctx.close();
}
// (Node side) an OCP blouse as core.js isOcp reads it: the uniform blouse in a camouflage
function HOOK_isOcpLike(b){return b.type==='blouse'&&b.pattern==='camouflage'}
