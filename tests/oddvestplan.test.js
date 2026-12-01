// Odd vests in the plan (2026-12-01, the owner's ask: "update my plan to incorporate" them; planner.js simOddVest). On an ordinary vest day
// of a suit the plan may wear the vest of another of his suits, one oddVests suggests, stored as the ⇄ pick stores it (o.vestOf), so the
// picture, the cleaning count and Today follow. Checked on made-up wardrobes with the real planner (Chromium):
// - about once a week at most (ODD_WEEK days apart), never two workdays running, only from today on, only suggested pairs, the best first
//   and the pairs taking turns over the weeks
// - the vest's suit in rotation (not away or paused), not the jacket of the workday before or after, not one wear from due for cleaning
// - none on a formal day, an occasion, a day with picked pieces, "Another outfit" or the owner's own vest choice; his choice wins
// - Reset puts the plan's back; "Another outfit" swaps it; the ⇄ picker shows it as worn with the matching vest offered; the week's lock
//   keeps it and the day is recorded with it (rec.vestOf)
// - the outfits themselves are the same with or without odd vests, and a wardrobe with no suggested pairs plans none
const WARD=`()=>{let n=0;const I=(type,primaryColor,x={})=>({id:type+String(n++).padStart(2,'0'),type,primaryColor,pattern:'solid',added:Date.now()-400*864e5,cleaned:'2026-11-08',...x});
  const W={light:I('suit','lightgrey',{vest:'yes',material:'wool',name:'Light gray suit'}),char:I('suit','charcoal',{vest:'yes',material:'wool',name:'Charcoal suit'}),
    navy:I('suit','navy',{vest:'yes',material:'wool',name:'Navy suit'}),mid:I('suit','midgrey',{vest:'yes',material:'wool',name:'Mid gray suit'}),
    f1:I('suit','brown',{vest:'no',material:'wool',name:'Brown two-piece'}),f2:I('suit','tan',{vest:'no',material:'wool',name:'Tan two-piece'}),
    sh1:I('shirt','white'),sh2:I('shirt','lightblue'),sh3:I('shirt','white',{pattern:'oxford'}),sh4:I('shirt','pink'),sh5:I('shirt','lightblue',{pattern:'stripe',secondaryColor:'white'}),
    t1:I('tie','burgundy'),t2:I('tie','navy',{pattern:'stripe',secondaryColor:'silver'}),t3:I('tie','green'),t4:I('tie','grey'),t5:I('tie','blue',{pattern:'polka-dot',secondaryColor:'white'}),t6:I('tie','gold',{pattern:'paisley',secondaryColor:'navy'}),
    watch:I('watch','silver',{metal:'silver'}),sb:I('shoes','black',{leather:'calf'}),sbr:I('shoes','brown',{leather:'calf'}),bb:I('belt','black',{leather:'calf',metal:'silver'}),bbr:I('belt','brown',{leather:'calf',metal:'silver'}),
    so:I('socks','navy'),so2:I('socks','charcoal')};
  return W}`;
// a Sunday-Thursday week, every workday a suit day, the vest always on (vestMode), today Mon Nov 9 2026
const SETUP=`(()=>{const W=__mk();window.__W=W;HOOK.items=Object.values(W);HOOK.settings={...HOOK.settings,vestDef:true,workdays:[0,1,2,3,4],blazerDays:[],vestMode:'always',laundryDays:1,holidays:null,daysOff:[],setupDone:1};
  delete HOOK.settings.care;delete HOOK.settings.fav;delete HOOK.settings.dress;HOOK.weather={};HOOK.climate=null;HOOK.TODAY_OVERRIDE='2026-11-09T09:00:00';HOOK.dayRecs={};HOOK.cache={};
  HOOK.sel=new Date(2026,10,9);HOOK.view={y:2026,m:10};HOOK.listOpen=true;HOOK.show('today')})()`;
// the plan of Nov 1 - Jan 31 as [{k, n, top, vestOf, why, plan, ids}] (n: the day number), sorted
const PLAN=`(()=>{const out=[];for(const [y,m] of [[2026,10],[2026,11],[2027,0]]){const P=HOOK.planMonth(y,m);for(const k of Object.keys(P)){const o=P[k],d=HOOK.keyDate(k);
    if(!o||d.getMonth()!==m||d.getFullYear()!==y)continue;const ids=HOOK.idsOf(o);
    out.push({k,n:Math.round(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/864e5),t:+d,top:o.top&&o.top.id,vest:!!o.vest,vestOf:o.vestOf?o.vestOf.id:null,why:o.oddWhy||'',plan:!!o.oddPlan,ids:JSON.stringify(ids)})}}
  return out.sort((a,b)=>a.n-b.n)})()`;
module.exports=async({ok,chromium,url,settle})=>{
  const browser=await chromium.launch();
  try{
    const ctx=await browser.newContext({viewport:{width:390,height:900}});await ctx.addInitScript(()=>{localStorage.setItem('tour_seen','1')});
    const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.setDefaultTimeout(20000);
    await p.goto(url);await p.waitForFunction(()=>window.appReady);
    await p.evaluate('window.__mk='+WARD);
    const fresh=async()=>{await p.evaluate(SETUP);await settle(p,300)};
    const plan=()=>p.evaluate(PLAN);
    await fresh();
    const T=await p.evaluate(()=>+HOOK.todayDate());
    const W=await p.evaluate(()=>Object.fromEntries(Object.entries(__W).map(([k,i])=>[k,i.id])));
    const who=Object.fromEntries(Object.entries(W).map(([k,id])=>[id,k]));
    const pairs=await p.evaluate(()=>{const W=__W,S=HOOK.items.filter(i=>i.type==='suit');const o={};for(const s of S)o[s.id]=HOOK.oddVests(S,s).map(x=>x.vest.id);return o});
    const nPairs=Object.values(pairs).reduce((a,l)=>a+l.length,0);
    ok(nPairs>=2&&pairs[W.light].length>=2,`the made-up wardrobe has suggested pairs (${Object.entries(pairs).filter(([,l])=>l.length).map(([s,l])=>who[s]+': '+l.map(v=>who[v]).join('/')).join('; ')})`);

    // ---- frequency, rotation, availability, adjacency
    const A=await plan(),odd=A.filter(x=>x.vestOf),wk=A.filter(x=>x.top);
    ok(odd.length>=6,`odd vests are planned (${odd.length} days in Nov 9 - Jan 31: ${odd.map(x=>x.k+' '+who[x.top]+'<'+who[x.vestOf]).join(', ')})`);
    ok(odd.every(x=>x.t>=T&&x.plan),'only from today on, all marked as the plan\'s (oddPlan)');
    ok(odd.every((x,i)=>!i||x.n-odd[i-1].n>=7),`at most one a week: ${odd.slice(1).map((x,i)=>x.n-odd[i].n).join(', ')} days apart`);
    ok(odd.every(x=>{const i=wk.indexOf(x),pr=wk[i-1];return !pr||!pr.vestOf}),'never two workdays running');
    ok(odd.every(x=>x.vest&&(pairs[x.top]||[]).includes(x.vestOf)),'only the pairs oddVests suggests, on a vest day');
    ok(odd.every(x=>{const i=wk.indexOf(x);return (!wk[i-1]||wk[i-1].top!==x.vestOf)&&(!wk[i+1]||wk[i+1].top!==x.vestOf)}),'never the vest of the suit worn the workday before or after');
    ok(odd.every(x=>x.why.length>10),`each with its reason ("${odd[0]&&odd[0].why}")`);
    const used=new Set(odd.map(x=>x.top+'>'+x.vestOf));
    ok(used.size>=3,`the pairs take turns: ${used.size} different pairs over the weeks`);
    const P=Math.min(nPairs-1,3)*7;
    ok(odd.every((x,i)=>odd.slice(0,i).filter(y=>y.top===x.top&&y.vestOf===x.vestOf).every(y=>x.n-y.n>P)),`a pair comes back only after the others had their turn (more than ${P} days)`);
    const first=odd[0],best=pairs[first.top][0];
    ok(first.vestOf===best,`the best-scored pair first (${who[first.top]} with ${who[first.vestOf]}'s vest; best ${who[best]})`);
    // the outfits are the same with or without odd vests (a cleaning limit of 1 rules them all out and changes nothing else)
    const B=await p.evaluate(async PL=>{HOOK.settings={...HOOK.settings,care:{suit:1}};HOOK.cache={};const r=eval(PL);delete HOOK.settings.care;HOOK.cache={};return r},PLAN);
    ok(!B.some(x=>x.vestOf),'a suit one wear from due for cleaning lends no vest (cleaning limit 1: none at all)');
    ok(A.length===B.length&&A.every((x,i)=>x.ids===B[i].ids&&x.vest===B[i].vest),'the outfits are the same with or without odd vests: only the vest changes');
    // the vest's suit away being cleaned: never lent
    const away=await p.evaluate(async([PL,id])=>{const s=HOOK.items.find(i=>i.id===id);s.paused=true;s.away={why:'cleaner',since:'2026-11-08',back:null};HOOK.cache={};const r=eval(PL);delete s.paused;delete s.away;HOOK.cache={};return r},[PLAN,best]);
    ok(away.filter(x=>x.vestOf).length>=3&&!away.some(x=>x.vestOf===best||(x.t>=T&&x.top===best)),`a suit away being cleaned lends no vest (${who[best]} away: ${away.filter(x=>x.vestOf).map(x=>who[x.vestOf]).join(', ')}; worn ${away.filter(x=>x.top===best).map(x=>x.k).join(' ')})`);
    // close to its cleaning: the best vest's suit worn limit-1 times since cleaned (recorded days) is passed over for the next pair
    const care=await p.evaluate(async([PL,id])=>{HOOK.settings={...HOOK.settings,care:{suit:3}};HOOK.items.find(i=>i.id===id).cleaned='2026-11-01';for(const k of ['2026-11-2','2026-11-4']){HOOK.dayRecs[k]={date:k,ids:{top:id,bot:id},suitDay:true,vestOn:true,worn:true}}
      HOOK.cache={};const r=eval(PL);delete HOOK.settings.care;HOOK.items.find(i=>i.id===id).cleaned='2026-11-08';delete HOOK.dayRecs['2026-11-2'];delete HOOK.dayRecs['2026-11-4'];HOOK.cache={};return r},[PLAN,best]);
    // (its wears since cleaning as care.js counts them: 2 recorded, then each planned day from today, a suit at its limit taken as cleaned)
    let cw=2,bad=[],skipped=0;
    for(const x of care.filter(x=>x.t>=T)){const ids=JSON.parse(x.ids);
      if(x.vestOf===best&&cw+1>=3)bad.push(x.k);if(x.vestOf&&x.vestOf!==best&&cw+1>=3&&pairs[x.top].includes(best))skipped++;
      if(ids.top===best||ids.bot===best||x.vestOf===best){cw++;if(cw>=3)cw=0}}
    ok(!bad.length&&skipped>=1&&care.some(x=>x.vestOf),`a suit one wear from its cleaning (limit 3) lends no vest: another pair is planned instead (${skipped} days; ${care.filter(x=>x.vestOf).map(x=>x.k+' '+who[x.vestOf]).join(', ')})`);
    // an odd vest already chosen by the owner in the week ahead: none planned before it
    const own=await p.evaluate(async([PL,k,top,v])=>{HOOK.dayRecs[k]={date:k,vest:true,vestOf:v,force:{top}};HOOK.cache={};const r=eval(PL);delete HOOK.dayRecs[k];HOOK.cache={};return r},[PLAN,first.k,first.top,first.vestOf]);
    const ownDay=own.find(x=>x.k===first.k),ownBefore=own.filter(x=>x.vestOf&&x.t<first.t&&x.t>=first.t-7*864e5);
    ok(ownDay&&ownDay.vestOf===first.vestOf&&!ownDay.plan&&!ownBefore.length&&own.filter(x=>x.vestOf&&x.t>first.t&&x.t<first.t+7*864e5).length===0,'the owner\'s own odd vest counts: none planned within a week of it');

    // ---- no odd vest on an occasion, a formal day, a day with a pick
    const k=first.k;
    const occ=await p.evaluate(async([PL,k,sh])=>{const out={};for(const [nmx,r] of [['formal',{formal:true}],['wedding',{occasion:'wedding'}],['funeral',{occasion:'funeral'}],['pick',{force:{shirt:sh},own:{shirt:sh}}],['swap',{skip:{tie:['x']}}]]){
        HOOK.dayRecs[k]={date:k,...r};HOOK.cache={};const o=HOOK.planMonth(2026,HOOK.keyDate(k).getMonth())[k];out[nmx]={vest:!!o.vest,odd:!!o.vestOf}}
      delete HOOK.dayRecs[k];HOOK.cache={};return out},[PLAN,k,W.sh4]);
    ok(Object.values(occ).every(x=>!x.odd)&&occ.formal.vest,`none on a formal day, a wedding, a funeral, a day with a pick or a swap (${JSON.stringify(occ)})`);

    // ---- Today: the ⇄ picker, the owner's choice, Reset, "Another outfit", the lock and the record
    await p.evaluate(k=>{HOOK.cache={};HOOK.sel=HOOK.keyDate(k);HOOK.view={y:HOOK.sel.getFullYear(),m:HOOK.sel.getMonth()};HOOK.show('today');HOOK.renderToday()},k);await settle(p,500);
    const row=await p.evaluate(()=>{const r=document.querySelector('#ibox .vest-row');return {t:r&&r.textContent.replace(/[⁦-⁩]/g,'').replace(/\s+/g,' ').trim(),btn:!!(r&&r.querySelector('button[data-s="vest"]')),reset:!!document.querySelector('#rbox')}});
    ok(/^Vest ?(Charcoal|Navy) suit’s vest/.test(row.t)&&row.btn&&!row.reset,`Today's Vest row names the planned odd vest, with ⇄, and no Reset (it is the plan) (${row.t})`);
    await p.click('#ibox .vest-row button[data-s="vest"]');await settle(p,400);
    const sh=await p.evaluate(()=>({cards:[...document.querySelectorAll('#pick-sheet .pick-it[data-slot="vest"]')].map(b=>b.dataset.id),cur:(document.querySelector('#pick-sheet .pick-it.cur')||{dataset:{}}).dataset.id}));
    ok(sh.cur===first.vestOf&&sh.cards[0]===first.top&&sh.cards.includes(first.vestOf),'the picker shows the planned odd vest as worn, the matching vest offered first');
    await p.click(`#pick-sheet .pick-it[data-slot="vest"][data-id="${first.top}"]`);await settle(p,400);
    const m=await p.evaluate(k=>{const o=HOOK.planFor()[k],r=HOOK.dayRecs[k];return {odd:!!o.vestOf,vest:!!o.vest,rec:r&&r.vest,reset:!!document.querySelector('#rbox'),row:document.querySelector('#ibox .vest-row').textContent.replace(/\s+/g,' ')}},k);
    ok(!m.odd&&m.vest&&m.rec===true&&m.reset&&/Matching vest/.test(m.row),'choosing the matching vest wins over the plan, and Reset is offered');
    const other=pairs[first.top].find(v=>v!==first.vestOf);
    const o2=await p.evaluate(async([k,v])=>{await HOOK.setOddVest(v);return HOOK.planFor()[k].vestOf&&HOOK.planFor()[k].vestOf.id},[k,other]);
    ok(o2===other,`another odd vest chosen by the owner wins too (${who[o2]})`);
    await p.evaluate(async()=>{await HOOK.resetDay()});await settle(p,300);
    const rs=await p.evaluate(k=>{const o=HOOK.planFor()[k];return o.vestOf&&o.vestOf.id},k);
    ok(rs===first.vestOf,'Reset puts the plan\'s odd vest back');
    // the week's lock keeps it (lock.vestOf), and the plan stays as shown after re-planning
    await p.evaluate(async()=>{await HOOK.lockUpcoming()});
    const lk=await p.evaluate(()=>Object.values(HOOK.dayRecs).filter(r=>r.lock).map(r=>({k:r.date,v:r.lock.vestOf||null})));
    const inWeek=odd.filter(x=>lk.some(l=>l.k===x.k));
    ok(lk.length>=3&&lk.every(l=>l.v===((odd.find(x=>x.k===l.k)||{}).vestOf||null)),`the week's lock holds the plan's odd vest and only it (${lk.map(l=>l.k+(l.v?' '+who[l.v]:'')).join(', ')})`);
    const again=await p.evaluate(PL=>{HOOK.cache={};return eval(PL)},PLAN);
    ok(again.filter(x=>lk.some(l=>l.k===x.k)).every(x=>x.vestOf===(lk.find(l=>l.k===x.k).v)),'locked days keep their vest after re-planning');
    // a lock from before odd vests (no vestOf) keeps the day as it showed: no odd vest
    if(inWeek.length){const kk=inWeek[0].k;const nv=await p.evaluate(kk=>{const r=HOOK.dayRecs[kk];r.lock={...r.lock};delete r.lock.vestOf;HOOK.cache={};const o=HOOK.planMonth(HOOK.keyDate(kk).getFullYear(),HOOK.keyDate(kk).getMonth())[kk];return !!o.vestOf},kk);
      ok(!nv,'a day locked before odd vests keeps the vest it showed: none added')}
    await p.evaluate(()=>{for(const r of Object.values(HOOK.dayRecs))delete r.lock;HOOK.cache={}});
    // recorded: today's record carries the plan's odd vest (care.js counts it), and a past day keeps it
    const rec=await p.evaluate(async k=>{HOOK.TODAY_OVERRIDE=k.split('-').map((x,i)=>i?x.padStart(2,'0'):x).join('-')+'T09:00:00';HOOK.cache={};
      HOOK.sel=HOOK.keyDate(k);const P=HOOK.planFor();await HOOK.recordDays(P);await new Promise(r=>setTimeout(r,300));const r=HOOK.dayRecs[k];return {vestOf:r&&r.vestOf,vestOn:r&&r.vestOn,o:P[k].vestOf&&P[k].vestOf.id}},k);
    ok(rec.vestOf===first.vestOf&&rec.vestOn&&rec.o===first.vestOf,'today\'s record carries the plan\'s odd vest (rec.vestOf), so its suit\'s cleaning counts it');
    const past=await p.evaluate(async k=>{const d=HOOK.keyDate(k);d.setDate(d.getDate()+1);HOOK.TODAY_OVERRIDE=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')+'T09:00:00';HOOK.cache={};
      const o=HOOK.planMonth(HOOK.keyDate(k).getFullYear(),HOOK.keyDate(k).getMonth())[k];HOOK.cache={};const c=HOOK.careCounts();return {frozen:!!o.frozen,vestOf:o.vestOf&&o.vestOf.id}},k);
    ok(past.frozen&&past.vestOf===first.vestOf,'the day once past keeps its odd vest as recorded');
    // "Another outfit" swaps it
    await fresh();
    const rr=await p.evaluate(async k=>{HOOK.sel=HOOK.keyDate(k);HOOK.view={y:HOOK.sel.getFullYear(),m:HOOK.sel.getMonth()};HOOK.cache={};const a=HOOK.planFor()[k];
      await HOOK.rerollWear();const b=HOOK.planFor()[k];return {a:a.vestOf&&a.vestOf.id,top:a.top.id,b:b.vestOf?b.vestOf.id:null,btop:b.top.id,rec:!!(HOOK.dayRecs[k]||{}).reroll}},k);
    ok(rr.a===first.vestOf&&rr.rec&&!(rr.btop===rr.top&&rr.b===rr.a),`"Another outfit" swaps the odd vest with the rest (${who[rr.top]}<${who[rr.a]} → ${who[rr.btop]}${rr.b?'<'+who[rr.b]:''})`);

    // ---- a wardrobe with no suggested pairs: none planned, the plan as before
    await fresh();
    const none=await p.evaluate(async PL=>{for(const i of HOOK.items)if(i.type==='suit'&&i.primaryColor!=='lightgrey')i.vest='no';HOOK.cache={};const r=eval(PL);
      await HOOK.lockUpcoming();const locks=Object.values(HOOK.dayRecs).filter(r=>r.lock);return {r,locks:locks.length,vl:locks.some(r=>'vestOf' in r.lock)}},PLAN);
    const ref=await p.evaluate(async PL=>{HOOK.settings={...HOOK.settings,care:{suit:1}};HOOK.cache={};const r=eval(PL);delete HOOK.settings.care;HOOK.cache={};return r},PLAN);
    ok(!none.r.some(x=>x.vestOf)&&none.locks>=3&&!none.vl,`no suggested pairs: no odd vest, and the locks carry no vest (${none.locks} locked)`);
    ok(none.r.length===ref.length&&none.r.every((x,i)=>x.ids===ref[i].ids),'…and the plan is the one the planner makes without odd vests');
    ok(!errs.length,'no page errors: '+errs.join('; '));
  }finally{await browser.close()}
};
module.exports.realPlanner=true;   // the real planner plans the odd vests
