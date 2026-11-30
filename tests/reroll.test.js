// "Another outfit" (2026-11-30, the owner's placement B; scorecard.js rerollHtml, history.js rerollWear/rerollBack, planner.js rerollPick):
// the first row of the unfolded score card's swaps throws the day's outfit out for a whole new one the planner picks under all its rules.
// Chromium, the real planner, the shared realistic test wardrobe (tests/run.js WARDROBES), today Mon Nov 30 2026, a Sunday-Thursday week:
// - the planner: no turned-down look again that day, a jacket, shirt and tie new to the day while the floor allows, every reroll in the top
//   half of the day's outfits on looks (rankLooks, the score card's "Nth best of M"), no real mistake; nothing left above the floor: the
//   best of the rest, and the toast says "No more strong outfits" (a small wardrobe); a turned-down look is avoided on its own day only
// - a tap keeps the owner's own picks (rec.own, a piece chosen in the picker), the pieces taken off, the vest and the occasion; a long press
//   (and "Replace them too") replaces the picks too
// - the coming days re-plan around the new outfit (unlockClash): none of the next three workdays repeats its tie, the next one its jacket or
//   shirt; the plans of days far from it are those of the plan without the tap when nothing clashes
// - Undo after each tap puts the day back exactly; "Back to plan" puts back the record from before the first tap, and has Undo
// - Reset, an occasion and Start the plan over drop it all; the row is hidden on a formal day, a wedding, a funeral, a day in uniform, a
//   past day, a day marked worn and a kept trip; shown on today and coming workdays
// - the row: placement and look (the swaps' first row, a dashed accent outline, 48 px), "A whole new outfit" / "Another (n+1) · n tried"
//   with "Back to plan", light and dark at 390 px; a tap with touch; a long press (500 ms) with no click after it, and with the click
//   Safari may send on the lift (dropped); a press that moves is no hold; no callout or text selection (styles.css)
// - the fields sync as plain values: core.js cleanDay and the worker's recCheck keep them, merge.js mergeDay keeps the newer copy
// RR_SHOTS=<dir> saves the screenshots (390 px, light and dark) there.
const fs=require('fs'),path=require('path'),{pathToFileURL}=require('url');
const SHOTS=process.env.RR_SHOTS||'';
const K='2026-11-30';
module.exports=async({ok,engines,url,settle,WARDROBES})=>{
  for(const [eng,launch] of engines){let browser;
    try{browser=await launch()}catch(e){ok(false,`${eng}: the browser starts (${e.message.split('\n')[0]})`);continue}
    try{await run(eng,browser,{ok,url,settle,WARDROBES})}finally{await browser.close()}}
  // the server keeps the day fields as they come (worker/records.js recCheck)
  const R=await import(pathToFileURL(path.join(__dirname,'..','worker','records.js')).href);
  const day={date:K,reroll:[{top:'suit000',shirt:'shirt013',tie:'tie021'},{shirt:'shirt014',tie:'tie022',bot:'pants010'}],rerollPrev:{lock:{top:'suit000',shirt:'shirt013'},lockAt:5,vest:false},own:{tie:'tie021'},force:{tie:'tie021'}};
  ok(R.recCheck({days:[day]})===null,`the server takes a day with rec.reroll, rec.rerollPrev and rec.own (${R.recCheck({days:[day]})})`);
};
// the realistic wardrobe, a Sunday-Thursday week, today Mon Nov 30, nothing worn before, the score card open
const SETUP=`(W=>{HOOK.items=W.realistic.map(i=>({...i}));HOOK.settings={...HOOK.settings,workdays:[0,1,2,3,4],blazerDays:[4],vestMode:'auto',darkShirts:'some',holidays:null,daysOff:[],laundryDays:1,setupDone:1};
  delete HOOK.settings.dress;delete HOOK.settings.fav;HOOK.weather={};HOOK.climate=null;HOOK.TODAY_OVERRIDE='2026-11-30T09:00:00';HOOK.dayRecs={};HOOK.cache={};
  HOOK.sel=new Date(2026,10,30);HOOK.view={y:2026,m:10};HOOK.listOpen=false;HOOK.scoreOpen=true;HOOK.show('today')})`;
async function run(eng,browser,{ok,url,settle,WARDROBES}){
  const T=eng+': ',wk=eng!=='Chromium';
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:!wk,deviceScaleFactor:2});
  await ctx.addInitScript(()=>{localStorage.setItem('tour_seen','1')});
  const p=await ctx.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));p.setDefaultTimeout(15000);
  await p.goto(url);await p.waitForFunction(()=>window.appReady);
  await p.evaluate(`${SETUP}(${WARDROBES})`);await settle(p,400);
  const ev=(f,a)=>p.evaluate(f,a);
  // the day's record without its stamps and the lock's save bookkeeping
  const recNow=(k=K)=>ev(k=>{const r=HOOK.dayRecs[k];if(!r)return null;const c={...r};for(const x of ['updated','fs','date','lockOnly','base','lockAt'])delete c[x];if(c.rerollPrev){c.rerollPrev={...c.rerollPrev};delete c.rerollPrev.lockAt}return JSON.stringify(Object.keys(c).sort().map(x=>[x,c[x]]))},k);
  // still: the background writers of a drawing (recordDays, lockUpcoming) done, and the day's record unchanged over four looks
  const still=async(k=K)=>{let last=null,n=0;for(let i=0;i<60&&n<4;i++){await ev(()=>HOOK.recordRun);const s=await recNow(k);n=s===last?n+1:0;last=s;await settle(p,100)}};
  // the outfit shown on the day selected: its look, its rank among the day's outfits (as the score card counts it) and its rules
  const now=()=>ev(()=>{const k=HOOK.key(HOOK.sel),o=HOOK.planFor()[k],R=HOOK.rankLooks(HOOK.rankPools(o),o),id=s=>o[s]?o[s].id:null;
    return {top:id('top'),shirt:id('shirt'),tie:id('tie'),bot:id('bot'),rank:R.rank,n:R.n,hard:HOOK.rateOutfit(o).hard,low:!!o.rerollLow,toast:HOOK.$('#toast').textContent,rec:HOOK.dayRecs[k]||null}});
  const look=o=>[o.top,o.shirt,o.tie].join('|');
  const tap=async(all)=>{await ev(a=>{HOOK.toastDrop&&HOOK.toastDrop();return HOOK.rerollWear(a)},!!all);await still()};
  const toastUndo=async()=>{await p.waitForSelector('#toast.on button',{state:'visible'});await p.click('#toast.on button');await p.waitForFunction(()=>!document.querySelector('#toast.on'),null,{timeout:4000}).catch(()=>{});await still()};
  await still();
  // planner checks run once (Chromium): the UI half runs on both engines
  if(!wk){
    const o0=await now(),rec0=await recNow();
    ok(!!o0.top&&!!o0.shirt&&!!o0.tie&&o0.rec&&o0.rec.lock,`${T}today is planned and locked as shown (${look(o0)})`);

    // ---- a tap: a whole new outfit (jacket, shirt and tie new to the day), in the top half on looks, no real mistake; the toast without the rank
    await tap();let o1=await now();
    ok(o1.top!==o0.top&&o1.shirt!==o0.shirt&&o1.tie!==o0.tie,`${T}a tap gives a whole new outfit: another jacket, shirt and tie (${look(o0)} -> ${look(o1)})`);
    ok(o1.rank*2<=o1.n&&!o1.hard.length&&!o1.low,`${T}in the top half of the day's outfits on looks, no rule broken (${o1.rank} of ${o1.n})`);
    ok(/^New outfit for today\.\s*Undo$/.test(o1.toast.trim()),`${T}the toast says "New outfit for today." with Undo, no rank (${o1.toast})`);
    ok(o1.rec&&Array.isArray(o1.rec.reroll)&&o1.rec.reroll.length===1&&look(o1.rec.reroll[0])===look(o0)&&!o1.rec.force&&!o1.rec.skip,`${T}the day's record keeps the look turned down (rec.reroll) and no pins (${JSON.stringify(o1.rec.reroll)})`);
    ok(o1.rec.lock&&o1.rec.lock.top===o1.top&&o1.rec.lock.tie===o1.tie,`${T}the week's lock holds the new outfit as shown`);
    const pv=await ev(k=>{const c={...HOOK.dayRecs[k].rerollPrev};return c},K);
    ok(pv&&pv.lock&&pv.lock.top===o0.top&&pv.lock.tie===o0.tie,`${T}rec.rerollPrev keeps the day's record from before the tap`);
    // the coming days re-plan around it: none of the next three workdays has its tie, the next one not its jacket or shirt
    const ahead=await ev(()=>{const out=[];const P={...HOOK.planMonth(2026,10),...HOOK.planMonth(2026,11)};for(const k of ['2026-12-1','2026-12-2','2026-12-3']){const o=P[k];out.push({k,top:o.top&&o.top.id,shirt:o.shirt&&o.shirt.id,tie:o.tie&&o.tie.id})}return out});
    ok(ahead.every(a=>a.tie!==o1.tie)&&ahead[0].top!==o1.top&&ahead[0].shirt!==o1.shirt,`${T}the next three workdays don't repeat its tie, the next one its jacket or shirt (${JSON.stringify(ahead)})`);
    // two more taps: each new, none a turned-down look, each in the top half
    await tap();const o2=await now();await tap();const o3=await now();
    const seen=new Set([look(o0),look(o1)]);
    ok(!seen.has(look(o2))&&look(o3)!==look(o2)&&!seen.has(look(o3)),`${T}each tap a look not turned down that day (${look(o2)}, ${look(o3)})`);
    ok([o2,o3].every(o=>o.rank*2<=o.n&&!o.hard.length),`${T}each in the top half (${o2.rank}, ${o3.rank} of ${o3.n})`);
    ok(o3.rec.reroll.length===3,`${T}three looks turned down (rec.reroll)`);
    // Undo of a tap: the day exactly as before it
    const before3=await ev(k=>JSON.stringify(HOOK.dayRecs[k].reroll),K);
    await tap();await toastUndo();
    ok((await ev(k=>JSON.stringify(HOOK.dayRecs[k].reroll),K))===before3&&look(await now())===look(o3),`${T}Undo puts the day back as it was before the tap`);
    // Back to plan: the record from before the first tap, the planned outfit again; its Undo wears the rerolled one again
    await ev(()=>{HOOK.toastDrop&&HOOK.toastDrop();return HOOK.rerollBack()});await still();
    const b=await now();
    ok(look(b)===look(o0)&&(await recNow())===rec0,`${T}"Back to plan" puts back the day's planned outfit and record exactly (${look(b)})`);
    ok(/^Back to the planned outfit\./.test(b.toast),`${T}its toast: "Back to the planned outfit." with Undo`);
    await toastUndo();
    ok(look(await now())===look(o3),`${T}Undo of "Back to plan" wears the last new outfit again`);
    await ev(()=>HOOK.rerollBack());await still();

    // ---- Reset, an occasion and Start the plan over drop the reroll
    await tap();await ev(()=>HOOK.resetDay());await still();
    let r=await ev(k=>HOOK.dayRecs[k],K);
    ok(!r.reroll&&!r.rerollPrev&&!r.own,`${T}Reset drops the turned-down looks and the record kept`);
    await tap();await ev(k=>HOOK.setOccasion('casual',k),K);await still();r=await ev(k=>HOOK.dayRecs[k],K);
    ok(r.occasion==='casual'&&!r.reroll&&!r.rerollPrev,`${T}an occasion drops them`);
    await tap();const cas=await now();
    ok(cas.rec.occasion==='casual'&&!cas.top&&!cas.tie&&cas.rec.reroll.length===1,`${T}a tap keeps the occasion ("No jacket or tie": still none)`);
    await ev(k=>HOOK.setOccasion(null,k),K);await still();
    await tap();await ev(()=>HOOK.replanFuture());await still();r=await ev(k=>HOOK.dayRecs[k],K);
    ok(!r.reroll&&!r.rerollPrev,`${T}Start the plan over drops them`);
    const ob=await now();

    // ---- the owner's picks: a tap keeps them, a long press replaces them
    const pick=await ev(async()=>{const o=HOOK.planFor()[HOOK.key(HOOK.sel)],t=HOOK.items.find(i=>i.type==='tie'&&i.id!==o.tie.id&&i.primaryColor==='green');await HOOK.pickItem('tie',t.id);return t.id});await still();
    let rp=await ev(k=>HOOK.dayRecs[k],K);
    ok(rp.own&&rp.own.tie===pick&&Object.keys(rp.own).length===1&&Object.keys(rp.force).length>3,`${T}a pick is the owner's own (rec.own: the tie), the other pinned pieces aren't`);
    await tap();let pk=await now();
    ok(pk.tie===pick&&pk.top!==ob.top&&JSON.stringify(pk.rec.force)===JSON.stringify({tie:pick})&&pk.rec.own.tie===pick,`${T}a tap keeps the picked tie and changes the rest: another jacket (${look(ob)} -> ${look(pk)})`);
    ok(pk.rank*2<=pk.n&&!pk.hard.length||pk.low,`${T}with the pick, still in the top half, or said not to be (${pk.rank} of ${pk.n})`);
    const hint=await ev(()=>{const h=document.querySelector('#sswaps .rrhint');return h?h.textContent:''});
    ok(/Keeps your picks/.test(hint)&&/Replace them too/.test(hint),`${T}the row says the picks are kept, with "Replace them too" (${hint})`);
    await tap(true);pk=await now();
    ok(pk.tie!==pick&&!pk.rec.force&&!pk.rec.own,`${T}a long press replaces the picked tie too (${pk.tie})`);
    ok(/^New outfit for today, your picks replaced\./.test(pk.toast)||/^No more strong outfits for today, your picks replaced/.test(pk.toast),`${T}its toast says so (${pk.toast})`);
    ok(!(await ev(()=>!!document.querySelector('#sswaps .rrhint'))),`${T}no picks left: no line about them`);
    await ev(()=>HOOK.resetDay());await still();

    // ---- pieces taken off and the vest stay
    await ev(()=>HOOK.setOff('tie',true));await still();
    await tap();const off=await now();
    ok(off.rec.off&&off.rec.off.tie&&!off.tie&&off.rec.reroll.length===1,`${T}a tap keeps the tie taken off`);
    await ev(()=>HOOK.resetDay());await still();
    await ev(()=>HOOK.setVest(false));await tap();const vs=await now();
    ok(vs.rec.vest===false,`${T}a tap keeps the vest choice`);
    await ev(()=>HOOK.resetDay());await still();

    // ---- a turned-down look is avoided on its own day only: a look turned down on Dec 2 leaves Dec 1, which plans it, as it was
    const same=await ev(()=>{const look=o=>({top:o.top&&o.top.id,shirt:o.shirt&&o.shirt.id,tie:o.tie&&o.tie.id});HOOK.cache={};const P0=HOOK.planMonth(2026,11),a=look(P0['2026-12-8']),b=look(P0['2026-12-9']);
      HOOK.dayRecs['2026-12-9']={date:'2026-12-9',reroll:[a]};HOOK.cache={};const P1=HOOK.planMonth(2026,11),a1=look(P1['2026-12-8']),b1=look(P1['2026-12-9']);
      HOOK.dayRecs['2026-12-8']={date:'2026-12-8',reroll:[a]};HOOK.cache={};const P2=HOOK.planMonth(2026,11),a2=look(P2['2026-12-8']);
      delete HOOK.dayRecs['2026-12-8'];delete HOOK.dayRecs['2026-12-9'];HOOK.cache={};HOOK.renderToday();return {a,b,a1,b1,a2}});
    const L=x=>[x.top,x.shirt,x.tie].join('|');
    ok(L(same.a1)===L(same.a)&&L(same.b1)!==L(same.a),`${T}a look turned down on Dec 9 doesn't stop Dec 8 from wearing it (${L(same.a)})`);
    ok(L(same.a2)!==L(same.a),`${T}turned down on Dec 8 itself, Dec 8 wears another (${L(same.a2)})`);

    // ---- the floor runs out: a small wardrobe, tap after tap; the best of the rest, said in the toast; never a turned-down look while others are left
    const small=await ev(async()=>{let k=0;const I=(type,primaryColor,x={})=>({id:'z'+type+(k++),type,primaryColor,pattern:'solid',...x});
      HOOK.items=[I('suit','navy'),I('suit','charcoal'),I('shirt','white'),I('shirt','lightblue'),I('shirt','pink'),I('tie','burgundy'),I('tie','navy',{pattern:'stripe',secondaryColor:'white'}),I('tie','green'),
        I('shoes','black',{leather:'calf'}),I('belt','black',{leather:'calf',metal:'silver'}),I('watch','grey',{metal:'silver'}),I('socks','navy')];
      HOOK.dayRecs={};HOOK.cache={};HOOK.renderToday();
      const out=[],looks=new Set();for(let i=0;i<10;i++){HOOK.toastDrop&&HOOK.toastDrop();const k=HOOK.key(HOOK.sel),o=HOOK.planFor()[k];looks.add([o.top.id,o.shirt.id,o.tie.id].join('|'));await HOOK.rerollWear();
        const n=HOOK.planFor()[k],R=HOOK.rankLooks(HOOK.rankPools(n),n),lk=[n.top.id,n.shirt.id,n.tie.id].join('|');
        out.push({rank:R.rank,n:R.n,low:!!n.rerollLow,again:looks.has(lk),toast:HOOK.$('#toast').textContent,hard:HOOK.rateOutfit(n).hard.length})}
      return out});
    const hi=small.filter(s=>!s.low),lo=small.filter(s=>s.low);
    ok(hi.length>0&&hi.every(s=>s.rank*2<=s.n&&!s.again&&/^New outfit for today\./.test(s.toast)),`${T}small wardrobe: while outfits above the floor are left, each tap gives one (${hi.map(s=>s.rank+'/'+s.n).join(', ')})`);
    ok(lo.length>0&&lo.every(s=>/^No more strong outfits for today: this is the best one left\./.test(s.toast)&&!s.hard),`${T}then the best of the rest, and the toast says "No more strong outfits for today" (${lo.length} taps; ${lo[0]&&lo[0].toast})`);
    ok(small.every(s=>!s.again),`${T}no turned-down look comes back while another clean one is left (${small.map(s=>s.again?'again':'new').join(' ')})`);
    await p.evaluate(`${SETUP}(${WARDROBES})`);await still();

    // ---- the fields as plain values: kept by cleanDay, merged as one value
    const sy=await ev(()=>{const r={date:'2026-11-30',reroll:[{top:'suit000',shirt:'shirt013',tie:'tie021'}],rerollPrev:{lock:{top:'suit000'},vest:false},own:{tie:'tie021'},force:{tie:'tie021'},updated:5};
      const c=HOOK.cleanState({days:[r]}).days[0],M=globalThis.DW_MERGE,a={...r,updated:5},b={...r,reroll:[...r.reroll,{shirt:'shirt014'}],updated:9},m=M.mergeDay(a,b);
      return {clean:JSON.stringify(c)===JSON.stringify(r),flat:Object.keys(M.dayFlat(r)).filter(k=>/^reroll|^own/.test(k)).sort().join(),merged:m.reroll.length}});
    ok(sy.clean&&sy.merged===2&&sy.flat==='own.tie,reroll,rerollPrev'||sy.clean&&sy.merged===2&&sy.flat==='own,reroll,rerollPrev',`${T}the fields sync as plain values: cleanDay keeps them, the newer copy's looks win (${JSON.stringify(sy)})`);
  }

  // ---- the row: where it is, how it looks, light and dark; a tap with touch; a long press
  const shot=async name=>{if(!SHOTS)return;fs.mkdirSync(SHOTS,{recursive:true});
    // (the unfolded card's head about 120 px from the top, so its first lines and the swaps show; the toast as it stands)
    await p.evaluate(()=>{const b=document.querySelector('#sbox');window.scrollTo(0,b.getBoundingClientRect().top+scrollY-118)});await settle(p,300);
    await p.screenshot({path:path.join(SHOTS,`${name}.png`),animations:'disabled'})};
  const geo=()=>ev(async()=>{const w=document.querySelector('#sswaps>.rrwrap'),b=w&&w.querySelector('.rrbtn'),box=document.querySelector('#sbox');if(!b)return null;const r=b.getBoundingClientRect(),cs=getComputedStyle(b),xr=box.getBoundingClientRect(),bk=w.querySelector('.rrback');
    // (the callout as the style sheet's text asks for it: Playwright's Linux WebKit neither computes -webkit-touch-callout nor keeps it in
    // the CSSOM; an iPhone's Safari does)
    const sheet=await (await fetch('styles.css')).text(),m=/\n\.rrbtn\{([^}]*)\}/.exec(sheet),css=m?m[1]:'';
    return {first:w===document.querySelector('#sswaps').firstElementChild,h:Math.round(r.height),style:cs.borderTopStyle,nm:w.querySelector('.rrnm').textContent,side:w.querySelector('.rrside').textContent,label:b.getAttribute('aria-label'),
      back:bk?bk.textContent:null,backH:bk?Math.round(bk.getBoundingClientRect().height):0,inBox:r.left>=xr.left&&(bk?bk.getBoundingClientRect().right:r.right)<=xr.right+.5,callout:cs.webkitTouchCallout||(/touch-callout:\s*none/.test(css)?'none (sheet)':''),sel:cs.webkitUserSelect||cs.userSelect,over:document.documentElement.scrollWidth-innerWidth}});
  const ranked=()=>p.waitForFunction(()=>{const b=document.querySelector('#sbox');return b&&b.classList.contains('ranked')},null,{timeout:15000}).catch(()=>{});
  for(const th of ['light','dark']){
    await p.evaluate(th=>{document.documentElement.dataset.theme=th;HOOK.toastDrop&&HOOK.toastDrop();HOOK.scoreOpen=true;HOOK.renderToday()},th);await ranked();await settle(p,300);
    let g=await geo();
    ok(!!g&&g.first&&g.h>=44&&g.style==='dashed'&&g.nm==='A whole new outfit'&&/↻\s*next best/.test(g.side)&&!g.back&&g.inBox&&g.over<=0,`${T}${th}: the swaps' first row, dashed, ${g&&g.h} px, "A whole new outfit" with "↻ next best", nothing past the edge`);
    ok(!!g&&/^A whole new outfit for today/.test(g.label)&&g.sel==='none'&&(wk?/^none/.test(g.callout):true),`${T}${th}: named for a screen reader; no text selection${wk?' or callout':''} on a long press (${g&&g.sel}/${g&&g.callout})`);
    if(!wk)await shot(`${th}-1-before`);
    // a tap with touch
    await p.locator('#sswaps .rrbtn').tap();await p.waitForFunction(k=>{const r=HOOK.dayRecs[k];return r&&r.reroll&&r.reroll.length===1},K);await still();await ranked();await settle(p,300);
    g=await geo();
    ok(!!g&&g.nm==='Another'&&/\(2\)\s*1 tried/.test(g.side)&&g.back==='Back to plan'&&g.backH>=44&&g.inBox&&g.over<=0,`${T}${th}: after a tap "Another (2) · 1 tried" with "Back to plan" beside it (${g&&g.side})`);
    if(!wk)await shot(`${th}-2-after-1`);
    await p.locator('#sswaps .rrbtn').tap();await p.waitForFunction(k=>HOOK.dayRecs[k].reroll.length===2,K);await still();await ranked();await settle(p,300);
    g=await geo();ok(!!g&&/\(3\)\s*2 tried/.test(g.side),`${T}${th}: after two taps "(3) · 2 tried"`);
    if(!wk)await shot(`${th}-3-after-2`);
    // a long press: pointerdown held 700 ms; Safari may send a click on the lift, which is dropped
    const pickOne=()=>ev(async()=>{const o=HOOK.planFor()[HOOK.key(HOOK.sel)],t=HOOK.items.find(i=>i.type==='tie'&&i.id!==(o.tie&&o.tie.id));await HOOK.pickItem('tie',t.id);HOOK.scoreOpen=true;HOOK.renderToday();return t.id});
    let picked=await pickOne();await still();await ranked();await settle(p,200);
    if(!wk){await ev(()=>HOOK.toastDrop&&HOOK.toastDrop());await shot(`${th}-3b-with-a-pick`)}
    const hold=async(ms,click,move)=>{await p.locator('#sswaps .rrbtn').scrollIntoViewIfNeeded();const bx=await p.locator('#sswaps .rrbtn').boundingBox(),x=bx.x+bx.width/2,y=bx.y+bx.height/2;
      await ev(([x,y])=>{const b=document.querySelector('#sswaps .rrbtn');b.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerId:9,pointerType:'touch',isPrimary:true,clientX:x,clientY:y}))},[x,y]);
      if(move)await ev(([x,y])=>{dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerId:9,pointerType:'touch',clientX:x,clientY:y+30}))},[x,y]);
      await p.waitForTimeout(ms);
      await ev(([x,y,click])=>{dispatchEvent(new PointerEvent('pointerup',{bubbles:true,pointerId:9,pointerType:'touch',clientX:x,clientY:y}));const b=document.querySelector('#sswaps .rrbtn');if(click&&b)b.click()},[x,y,click])};
    const n0=await ev(k=>HOOK.dayRecs[k].reroll.length,K);
    await hold(700,true);await p.waitForFunction(([k,n])=>HOOK.dayRecs[k].reroll.length===n+1,[K,n0]);await still();await settle(p,300);
    let lp=await ev(k=>{const r=HOOK.dayRecs[k],o=HOOK.planFor()[k];return {n:r.reroll.length,force:r.force||null,own:r.own||null,tie:o.tie&&o.tie.id,toast:HOOK.$('#toast').textContent}},K);
    ok(lp.n===n0+1&&!lp.force&&!lp.own&&lp.tie!==picked&&/your picks replaced/.test(lp.toast),`${T}${th}: a 700 ms press replaces the picked tie too, once (the click on the lift dropped: ${lp.n-n0} new) (${lp.toast})`);
    if(!wk){await ranked();await shot(`${th}-4-long-press`)}
    // a press held without a click after it; a press that moves is no hold; a short press is a tap that keeps the pick
    picked=await pickOne();await still();await settle(p,200);
    await hold(700,false);await p.waitForFunction(k=>!HOOK.dayRecs[k].own,K);await still();
    lp=await ev(k=>({own:HOOK.dayRecs[k].own||null}),K);ok(!lp.own,`${T}${th}: a hold with no click after it works too`);
    picked=await pickOne();await still();await settle(p,200);const n1=await ev(k=>HOOK.dayRecs[k].reroll.length,K);
    await hold(700,false,true);await settle(p,300);
    ok((await ev(k=>HOOK.dayRecs[k].reroll.length,K))===n1,`${T}${th}: a press that moves 30 px is no hold`);
    await hold(120,true);await p.waitForFunction(([k,n])=>HOOK.dayRecs[k].reroll.length===n+1,[K,n1]);await still();
    lp=await ev(k=>{const r=HOOK.dayRecs[k],o=HOOK.planFor()[k];return {own:r.own||null,tie:o.tie&&o.tie.id,toast:HOOK.$('#toast').textContent}},K);
    ok(lp.own&&lp.own.tie===picked&&lp.tie===picked&&/^New outfit for today\./.test(lp.toast),`${T}${th}: a short press is a tap: the picked tie stays`);
    // "Replace them too" (the hold's path for a keyboard or a screen reader)
    await p.locator('#sswaps .rrall').click();await p.waitForFunction(k=>!HOOK.dayRecs[k].own,K);await still();
    ok(true,`${T}${th}: "Replace them too" replaces the picks`);
    // Back to plan
    await ev(()=>HOOK.toastDrop&&HOOK.toastDrop());await ranked();await p.locator('#sswaps .rrback').click();await p.waitForFunction(k=>!(HOOK.dayRecs[k]&&HOOK.dayRecs[k].reroll),K);await still();await ranked();await settle(p,300);
    g=await geo();ok(!!g&&g.nm==='A whole new outfit'&&!g.back,`${T}${th}: "Back to plan" puts the row back to "A whole new outfit"`);
    if(!wk)await shot(`${th}-5-back-to-plan`);
    await ev(()=>HOOK.resetDay());await still();
  }
  await p.evaluate(()=>{document.documentElement.dataset.theme='light'});

  // ---- where it isn't: a formal day, a wedding, a funeral, a day in uniform, a past day, a day marked worn, a kept trip; a coming day has it
  const at=(d,how)=>ev(async([d,how])=>{const k='2026-'+d,[m,dd]=d.split('-').map(Number);HOOK.sel=new Date(2026,m-1,dd);HOOK.view={y:2026,m:m-1};
    const keep=HOOK.dayRecs[k];if(how&&['formal','wedding','funeral'].includes(how))await HOOK.setOccasion(how,k);
    if(how==='worn')await HOOK.setWorn(true);if(how==='trip')HOOK.dayRecs[k]={...(HOOK.dayRecs[k]||{date:k}),trip:true};
    if(how==='uniform'){HOOK.items=[...HOOK.items,{id:'ub',type:'blouse',primaryColor:'khaki',pattern:'camouflage'},{id:'up',type:'pants',primaryColor:'khaki',pattern:'camouflage',camo:'ocp',trouserKind:'cargo'}];HOOK.dayRecs[k]={date:k,force:{top:'ub',bot:'up'}}}
    HOOK.cache={};HOOK.scoreOpen=true;HOOK.renderToday();const r={row:!!document.querySelector('#sbox #sswaps .rrbtn'),card:!!document.querySelector('#sbox')};
    if(how==='uniform')HOOK.items=HOOK.items.filter(i=>i.id!=='ub'&&i.id!=='up');if(keep)HOOK.dayRecs[k]=keep;else delete HOOK.dayRecs[k];HOOK.cache={};return r},[d,how]);
  const fo=await at('12-1','formal'),we=await at('12-1','wedding'),fu=await at('12-1','funeral'),un=await at('12-1','uniform'),pa=await at('11-26'),tr=await at('12-2','trip'),nx=await at('12-1');
  const wo=await at('11-30','worn'),td=await at('11-30');
  ok(nx.row&&td.row,`${T}today and a coming workday have the row`);
  ok(fo.card&&!fo.row&&we.card&&!we.row&&fu.card&&!fu.row,`${T}none on a formal day, a wedding or a funeral (the card stays)`);
  // (the formal day's shot is the whole page: its "Formal day" tag is under the cards)
  if(SHOTS&&!wk)for(const th of ['light','dark']){await ev(th=>{document.documentElement.dataset.theme=th;HOOK.toastDrop&&HOOK.toastDrop()},th);await ev(async()=>{await HOOK.setOccasion('formal','2026-12-1');HOOK.sel=new Date(2026,11,1);HOOK.view={y:2026,m:11};HOOK.scoreOpen=true;HOOK.renderToday()});await ranked();await settle(p,300);
    await p.screenshot({path:path.join(SHOTS,`${th}-6-formal-day-hidden.png`),fullPage:true,animations:'disabled'});await ev(()=>HOOK.setOccasion(null,'2026-12-1'))}
  ok(!un.row,`${T}none on a day in uniform`);
  ok(!pa.row&&!wo.row&&!tr.row,`${T}none on a past day, a day marked worn or a kept trip (${JSON.stringify({pa,wo,tr})})`);
  ok(!errs.length,`${T}no page errors (${errs.join('; ')})`);
  await ctx.close();
}
module.exports.realPlanner=true;
