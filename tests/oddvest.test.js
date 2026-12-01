// Odd vests (2026-12-01, the owner's ask): a suit worn with the vest of another of his three-piece suits. The rules (planner-rules.js
// oddVestRate / oddVests), Today's Vest row offering them on a vest day through the picker (history.js vestChoices), the pick as the day's
// rec.vestOf with the plan otherwise unchanged, its wear counted on that vest's suit (ids.vest), and the painter painting the vest zone in
// that suit's cloth (asm-color.js asmCmItems) while the matching vest paints as before. Made-up wardrobes only.
const fs=require('fs'),path=require('path');
const WARD=`()=>{let n=0;const I=(type,primaryColor,x={})=>({id:type+(n++),type,primaryColor,pattern:'solid',added:Date.now()-400*864e5,...x});
  const W={light:I('suit','lightgrey',{vest:'yes',material:'wool',name:'Light gray suit'}),mid:I('suit','midgrey',{vest:'yes',material:'wool',name:'Mid gray suit'}),
    char:I('suit','charcoal',{vest:'yes',material:'wool',pattern:'herringbone',name:'Charcoal herringbone'}),navy:I('suit','navy',{vest:'yes',material:'wool',pattern:'pinstripe',secondaryColor:'white',name:'Navy pinstripe'}),
    gstripe:I('suit','lightgrey',{vest:'yes',material:'wool',pattern:'chalk-stripe',secondaryColor:'white',name:'Light gray chalk stripe'}),
    tan:I('suit','tan',{vest:'yes',material:'wool',name:'Tan suit'}),brown:I('suit','brown',{vest:'yes',material:'wool',name:'Brown suit'}),
    flan:I('suit','charcoal',{vest:'yes',material:'flannel',name:'Charcoal flannel'}),black:I('suit','black',{vest:'yes',material:'wool',name:'Black suit'}),
    two:I('suit','charcoal',{vest:'no',material:'wool',name:'Two-piece charcoal'}),
    sh1:I('shirt','white'),sh2:I('shirt','lightblue'),t1:I('tie','burgundy'),t2:I('tie','navy',{pattern:'stripe',secondaryColor:'silver'}),
    watch:I('watch','silver',{metal:'silver'}),sb:I('shoes','black',{leather:'calf'}),sbr:I('shoes','brown',{leather:'calf'}),bb:I('belt','black',{leather:'calf',metal:'silver'}),bbr:I('belt','brown',{leather:'calf',metal:'silver'}),
    so:I('socks','navy'),so2:I('socks','charcoal')};
  return W}`;

// the rules, on made-up suits
const rules=async({ok,chromium,url})=>{
  const browser=await chromium.launch();const p=await (await browser.newContext({viewport:{width:390,height:844}})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  try{
    await p.goto(url);await p.waitForFunction(()=>window.appReady);
    await p.evaluate('window.__mk='+WARD);
    const r=await p.evaluate(()=>{const W=__mk();HOOK.items=Object.values(W);HOOK.settings.vestDef=true;const R=(s,v)=>HOOK.oddVestRate(W[s],W[v]);
      const names=s=>HOOK.oddVests(HOOK.items,W[s]).map(x=>x.vest.name);
      return {lightChar:R('light','char'),lightNavy:R('light','navy'),charLight:R('char','light'),lightMid:R('light','mid'),tanBrown:R('tan','brown'),tanChar:R('tan','char'),lightBrown:R('light','brown'),
        twoPat:R('gstripe','navy'),stripeChar:R('gstripe','char'),midNavy:R('mid','navy'),lightFlan:R('light','flan'),navyBlack:R('navy','black'),lightBlack:R('light','black'),lightTwo:R('light','two'),self:R('light','light'),
        light:names('light'),mid:names('mid'),tan:names('tan'),char:names('char'),all:HOOK.oddVests(HOOK.items,W.light).map(x=>({vest:{name:x.vest.name},score:x.score})),max:HOOK.ODD_MAX,min:HOOK.ODD_MIN}});
    ok(r.lightChar.ok&&/charcoal on light gray/.test(r.lightChar.why),`a charcoal herringbone vest under the light gray suit works (${r.lightChar.why})`);
    ok(r.lightNavy.ok&&/navy on/.test(r.lightNavy.why),`navy on gray works (${r.lightNavy.why})`);
    ok(!r.charLight.ok&&/lighter/.test(r.charLight.why),`never a lighter vest under a darker suit (${r.charLight.why})`);
    ok(!r.lightMid.ok&&/too close/.test(r.lightMid.why),`a vest too close in color is skipped as a near miss (${r.lightMid.why}, ${r.lightMid.dl&&r.lightMid.dl.toFixed(1)} L*)`);
    ok(r.tanBrown.ok&&/brown/.test(r.tanBrown.why),`brown on tan works (${r.tanBrown.why})`);
    ok(!r.tanChar.ok&&/clashes/.test(r.tanChar.why)&&!r.lightBrown.ok,`colors outside the classic mixes are skipped (${r.tanChar.why}; ${r.lightBrown.why})`);
    ok(!r.twoPat.ok&&/two patterns/.test(r.twoPat.why),`never two patterns, e.g. a pinstripe vest under a chalk stripe (${r.twoPat.why})`);
    ok(r.stripeChar.ok&&/plain vest under the chalk-stripe/.test(r.stripeChar.why),`a plain (fine-weave) vest under a striped suit works (${r.stripeChar.why})`);
    ok(r.midNavy.ok&&/the only pattern/.test(r.midNavy.why),`one pattern: a striped vest on a plain suit (${r.midNavy.why})`);
    ok(!r.lightFlan.ok&&/flannel or tweed with worsted/.test(r.lightFlan.why),`flannel never goes with worsted (${r.lightFlan.why})`);
    ok(!r.navyBlack.ok&&/black goes on gray/.test(r.navyBlack.why),`black only on gray (${r.navyBlack.why})`);
    ok(r.lightBlack.ok&&r.lightBlack.score<r.lightChar.score,`black on gray ranks below charcoal (${r.lightBlack.score} < ${r.lightChar.score})`);
    const C=x=>['contrast','family','pattern','weight'].map(k=>x.checks[k]?1:0).join('');
    ok(C(r.lightChar)==='1111'&&C(r.lightMid)==='0111'&&C(r.tanChar)[1]==='0'&&C(r.twoPat)==='1101'&&C(r.lightFlan)==='1110',`each rule is reported on its own (contrast, family, pattern, weight: ${[r.lightChar,r.lightMid,r.tanChar,r.twoPat,r.lightFlan].map(C).join(' ')})`);
    ok(!r.lightTwo.ok&&!r.self.ok,'only another suit with a vest of its own; never the suit itself');
    ok(r.all.length<=r.max&&r.all.every((x,i,a)=>x.score>=r.min&&(!i||a[i-1].score>=x.score)),`only the good ones, best first, at most ${r.max} (${r.all.map(x=>x.vest.name+' '+x.score).join(', ')})`);
    ok(r.light[0]==='Charcoal herringbone'&&r.char.length===0,`the light gray suit's best is the charcoal herringbone vest; the charcoal suit has none (${r.light.join(', ')} | ${r.mid.join(', ')} | ${r.tan.join(', ')})`);
    // a missing material skips the weight check
    const m=await p.evaluate(()=>{const s={id:'a',type:'suit',primaryColor:'lightgrey',vest:'yes'},v={id:'b',type:'suit',primaryColor:'charcoal',vest:'yes',material:'flannel'};return HOOK.oddVestRate(s,v).ok});
    ok(m,'a suit with no material set: the weight check is skipped');
    ok(!errs.length,'no page errors: '+errs.join('; '));
  }finally{await browser.close()}
};

// Today: a vest day offers the odd vests; a pick sets the day's vest, the plan is otherwise unchanged, the wear counts on the vest's suit
const today=async({ok,chromium,url,settle})=>{
  const browser=await chromium.launch();const p=await (await browser.newContext({viewport:{width:390,height:900}})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  try{
    await p.goto(url);await p.waitForFunction(()=>window.appReady);
    await p.evaluate('window.__mk='+WARD);
    await p.evaluate(()=>{const W=__mk();window.__W=W;HOOK.items=Object.values(W).filter(i=>i!==W.two);HOOK.settings.vestDef=true;
      HOOK.settings.workdays=[0,1,2,3,4];HOOK.settings.blazerDays=[];HOOK.settings.vestMode='always';HOOK.weather={};HOOK.TODAY_OVERRIDE='2026-11-09T09:00:00';
      HOOK.dayRecs={'2026-11-9':{date:'2026-11-9',force:{top:W.light.id}}};HOOK.cache={};HOOK.sel=new Date(2026,10,9);HOOK.view={y:2026,m:10};HOOK.listOpen=true;HOOK.show('today')});
    await settle(p,500);
    const sig=()=>p.evaluate(()=>{const out={};for(const [y,m] of [[2026,10],[2026,11]]){const P=HOOK.planMonth(y,m);for(const k of Object.keys(P).sort()){const o=P[k];if(!o)continue;const ids=HOOK.idsOf(o);delete ids.vest;out[k]=JSON.stringify([ids,!!o.vest,!!o.suitDay])}}return out});
    const before=await sig();
    const a=await p.evaluate(()=>{const o=HOOK.planFor()[HOOK.key(HOOK.sel)],row=document.querySelector('#ibox .vest-row');return {top:o.top.name,vest:!!o.vest,row:row&&row.textContent.replace(/\s+/g,' ').trim(),btn:!!(row&&row.querySelector('button[data-act="pickTap"][data-s="vest"]'))}});
    ok(a.top==='Light gray suit'&&a.vest&&/Matching vest/.test(a.row)&&a.btn,`a vest day of the light gray suit: the Vest row shows the matching vest and ⇄ to choose another (${a.row})`);
    await p.click('#ibox .vest-row button[data-s="vest"]');await settle(p,400);
    const sh=await p.evaluate(()=>({on:document.querySelector('#pick-sheet').classList.contains('on'),title:document.querySelector('#pick-title').textContent,
      cards:[...document.querySelectorAll('#pick-sheet .pick-it[data-slot="vest"]')].map(b=>b.querySelector('.pick-nm').textContent),cur:(document.querySelector('#pick-sheet .pick-it.cur .pick-nm')||{}).textContent}));
    ok(sh.on&&sh.title==='Choose a vest'&&sh.cards[0]==='Matching vest'&&sh.cur==='Matching vest'&&sh.cards.includes('Charcoal herringbone’s vest')&&!sh.cards.some(c=>/Tan|Brown|Mid gray|flannel/.test(c)),`the picker offers the matching vest (worn) and the good odd vests only (${sh.cards.join(', ')})`);
    const t0=await p.evaluate(()=>(HOOK.dayRecs[HOOK.key(HOOK.sel)]||{}).updated||0);
    await p.click('#pick-sheet .pick-it[data-slot="vest"][data-id="'+(await p.evaluate(()=>__W.char.id))+'"]');
    await p.waitForFunction(t=>((HOOK.dayRecs[HOOK.key(HOOK.sel)]||{}).updated||0)>t,t0,{timeout:5000}).catch(()=>{});await settle(p,400);
    const b=await p.evaluate(()=>{const W=__W,o=HOOK.planFor()[HOOK.key(HOOK.sel)],r=HOOK.dayRecs[HOOK.key(HOOK.sel)],row=document.querySelector('#ibox .vest-row');
      const z=HOOK.asmCmItems(o,'vest'),own={...o,vestOf:undefined},sigs=[HOOK.asmCmSig(own),HOOK.asmCmSig(o)].map(s=>s.split('|'));
      const fig=HOOK.figureSvg(o,'tv-'),figOwn=HOOK.figureSvg(own,'tv0-');
      return {rec:{vest:r.vest,vestOf:r.vestOf===W.char.id},vestOf:o.vestOf&&o.vestOf.id===W.char.id,row:row.textContent.replace(/\s+/g,' ').trim(),ids:!Object.values(HOOK.idsOf(o)).includes(W.char.id),lock:!Object.values(HOOK.lockIds(o)).includes(W.char.id),
        wc:z.waistcoat.id===W.char.id&&z.jacket.id===W.light.id,ownWc:HOOK.asmCmItems(own,'vest').waistcoat.id===W.light.id,
        diff:sigs[1].filter(s=>!sigs[0].includes(s)),fig:/class="fig-vest"><path d="[^"]*" fill="url\(#tv-vestB\)"/.test(fig)&&!/vestB/.test(figOwn),label:/with the vest of/.test(fig),
        sheet:document.querySelector('#pick-sheet').classList.contains('on'),reset:!!document.querySelector('#rbox')}});
    ok(b.rec.vest===true&&b.rec.vestOf&&b.vestOf&&!b.sheet,'picking one sets it for the day (rec.vestOf, rec.vest) and closes the picker');
    ok(/Charcoal herringbone’s vest/.test(b.row)&&b.reset,`the Vest row names it, and Reset is offered (${b.row})`);
    ok(b.wc&&b.ownWc&&b.diff.length===1&&/^waistcoat:#/.test(b.diff[0]),`the painter paints the vest zone in that suit's cloth: only the waistcoat's line of the picture key changes (${b.diff.join()})`);
    ok(b.fig&&b.label,'the drawing fills the vest with that suit\'s cloth too, and says so');
    ok(b.ids&&b.lock,'the day\'s pieces and the week\'s lock leave the vest\'s suit out (the day keeps it as rec.vestOf)');
    const after=await sig(),changed=Object.keys(before).filter(k=>before[k]!==after[k]);
    ok(Object.keys(before).length>20&&!changed.length,`the plan is otherwise unchanged: every day's pieces as before (${changed.join()||'none changed'})`);
    // worn (the owner's option C, 2026-12-01): the odd vest counts toward its suit's cleaning only; never toward that suit's last worn, cost
    // per wear, Insights or rest. The day's own suit counts as usual. Measured against the same day worn with the matching vest.
    const count=()=>p.evaluate(()=>{const W=__W;HOOK.cache={};const d=HOOK.wornDays().find(x=>x.date==='2026-11-9'),ww=HOOK.wardWear(),cp=HOOK.cpwWears();
      const nxt={};for(const [y,m] of [[2026,10],[2026,11]]){const P=HOOK.planMonth(y,m);for(const k of Object.keys(P))if(HOOK.keyDate(k)>new Date(2026,10,9)&&P[k])nxt[k]=JSON.stringify(HOOK.idsOf(P[k]))}
      return {worn:!!d,vestOf:d&&d.vestOf,care:HOOK.careCounts()[W.char.id]||0,careTop:HOOK.careCounts()[W.light.id]||0,ward:ww.n[W.char.id]||0,last:ww.last[W.char.id]?HOOK.isoKey(ww.last[W.char.id]):'',wardTop:ww.n[W.light.id]||0,
        cpw:(cp[W.char.id]||[]).length,cpwTop:(cp[W.light.id]||[]).length,insights:Object.values(d?d.ids:{}).includes(W.char.id),next:JSON.stringify(nxt)}});
    await p.evaluate(()=>HOOK.setWorn(true));await settle(p,200);
    const wOdd=await count();
    await p.evaluate(async()=>{const r={...HOOK.dayRecs['2026-11-9']};delete r.vestOf;await HOOK.saveDay(r)});const wOwn=await count();
    await p.evaluate(async()=>{await HOOK.saveDay({...HOOK.dayRecs['2026-11-9'],vestOf:__W.char.id})});
    ok(wOdd.worn&&wOdd.vestOf===await p.evaluate(()=>__W.char.id)&&wOdd.care===wOwn.care+1,`marked worn, the odd vest counts toward its suit's cleaning (${wOwn.care} → ${wOdd.care})`);
    ok(wOdd.ward===wOwn.ward&&wOdd.last===wOwn.last,`…but not toward that suit's wears or last worn on the Wardrobe (${wOdd.ward}, ${wOdd.last})`);
    ok(wOdd.cpw===wOwn.cpw,`…nor its cost per wear (${wOdd.cpw} wears)`);
    ok(!wOdd.insights,'…nor Insights (the day\'s pieces don\'t name it)');
    ok(wOdd.next===wOwn.next,'…nor its rest: the days after are planned the same as with the matching vest');
    ok(wOdd.careTop===wOwn.careTop&&wOdd.careTop>=1&&wOdd.wardTop===wOwn.wardTop&&wOdd.wardTop>=1&&wOdd.cpwTop===wOwn.cpwTop&&wOdd.cpwTop>=1,`the day's own suit counts as usual (care ${wOdd.careTop}, wears ${wOdd.wardTop}, cost per wear ${wOdd.cpwTop})`);
    await p.evaluate(()=>HOOK.setWorn(null));await settle(p,200);
    // the vest off drops the odd vest; Reset drops both
    const off=await p.evaluate(async()=>{await HOOK.setOddVest(__W.navy.id);const a=HOOK.dayRecs['2026-11-9'].vestOf===__W.navy.id&&HOOK.planFor()['2026-11-9'].vestOf.id===__W.navy.id;
      await HOOK.setVest(false);const r=HOOK.dayRecs['2026-11-9'];const b=!('vestOf' in r)&&!HOOK.planFor()['2026-11-9'].vestOf;
      await HOOK.setOddVest(__W.char.id);await HOOK.resetDay();const c=!('vestOf' in HOOK.dayRecs['2026-11-9'])&&!('vest' in HOOK.dayRecs['2026-11-9']);return {a,b,c}});
    ok(off.a&&off.b&&off.c,`another odd vest replaces it; the vest off drops it; Reset drops it (${JSON.stringify(off)})`);
    // a pick that no longer goes with the day's suit (the jacket changed) is not worn
    const st=await p.evaluate(async()=>{const W=__W,k='2026-11-9';await HOOK.saveDay({...HOOK.dayRecs[k],vest:true,vestOf:W.char.id,force:{top:W.char.id}});return HOOK.planFor()[k].vestOf||null});
    ok(st===null,'a vest that doesn\'t go with the day\'s suit (here its own suit) is not put on');
    // the suit's item sheet: "Vests that also work", with the reasons; none on a suit no vest goes with
    const sheet=await p.evaluate(()=>{const t=id=>{const d=document.createElement('div');d.innerHTML=HOOK.itemBody(HOOK.items.find(i=>i.id===id));return d.textContent.replace(/\s+/g,' ')};
      return {light:t(__W.light.id),char:t(__W.char.id)}});
    ok(/Vests that also work/.test(sheet.light)&&/Charcoal herringbone’s vest: darker charcoal on light gray/.test(sheet.light)&&!/Vests that also work/.test(sheet.char),'the suit\'s item sheet lists the vests that also work, with why; a suit with none shows nothing');
    ok(!errs.length,'no page errors: '+errs.join('; '));
  }finally{await browser.close()}
};

// the painting: the vest zone in the other suit's cloth, every other pixel as with the matching vest (a stand-in vest master from the suit
// fixture, as tests/asmgl.test.js makes one)
const paint=async({ok,chromium,url})=>{
  const HOST='https://w.test/',browser=await chromium.launch();
  try{
    const ctx=await browser.newContext({viewport:{width:390,height:844}});const served={};
    await ctx.route(HOST+'**',route=>{const u=new URL(route.request().url()),k=u.searchParams.get('key');const j=(b,s=200)=>route.fulfill({status:s,contentType:'application/json',body:JSON.stringify(b)});
      if(u.pathname==='/render'&&k)return served[k]?j(served[k]):j({error:'not found'},404);if(u.pathname==='/me')return j({id:'owner',role:'owner',name:'Owner',caps:null,used:{}});
      if(u.pathname==='/sync')return j({rev:0,saved:0,data:null});return j({ok:true})});
    const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
    await p.goto(url);await p.waitForFunction(()=>window.appReady);
    const FIX=path.join(__dirname,'fixtures','cm','suit'),recs={};
    for(const f of fs.readdirSync(FIX)){const n=f.replace(/\.(png|jpg)$/,'').replace(/^mask-/,'mask/').replace(/^part-/,'part/');recs[n]={sig:'asm/cm test',img:`data:image/${f.endsWith('.jpg')?'jpeg':'png'};base64,`+fs.readFileSync(path.join(FIX,f)).toString('base64'),model:'colormaster',t:1000}}
    const keys=await p.evaluate(ns=>Object.fromEntries(ns.map(n=>[n,HOOK.asmCmKey('suit',n)])),Object.keys(recs));for(const [n,r] of Object.entries(recs))served[keys[n]]=r;
    await p.evaluate('window.__mk='+WARD);
    const r=await p.evaluate(async h=>{localStorage.setItem('worker_url',h);localStorage.setItem('app_token','owner');self.ASM_CM_SIZE=512;HOOK.asmAheadSoon=()=>{};HOOK.asmAhead=async()=>{};
      if(!await HOOK.asmCmGet('suit'))return {err:'no master'};
      const S0=512,N0=S0*S0,rd=async z=>{const d=(await HOOK.asmData(HOOK.renders[HOOK.asmCmKey('suit','mask/'+z)].img,S0)).data,a=new Uint8Array(N0);for(let k=0;k<N0;k++)a[k]=d[4*k];return a};
      const png=a=>{const c=document.createElement('canvas');c.width=c.height=S0;const x=c.getContext('2d'),d=x.createImageData(S0,S0);for(let k=0;k<N0;k++){d.data[4*k]=d.data[4*k+1]=d.data[4*k+2]=a[k];d.data[4*k+3]=255}x.putImageData(d,0,0);return c.toDataURL('image/png')};
      const put=(n,img)=>{HOOK.renders[HOOK.asmCmKey('vest',n)]={img,t:1000,sig:'asm/cm test',model:'colormaster'}};
      for(const n of ['master','part/sleeveR','part/sleeveL','part/lapelR','part/lapelL'])if(HOOK.renders[HOOK.asmCmKey('suit',n)])put(n,HOOK.renders[HOOK.asmCmKey('suit',n)].img);
      const sm={};for(const z of HOOK.ASM_CM_KINDS.suit.zones)sm[z]=await rd(z);
      // the waistcoat: the shirt's front from 35% of the way down it
      const lab=new Int32Array(N0).fill(-1);let best=null;
      for(let s0=0;s0<N0;s0++){if(lab[s0]>=0||sm.shirt[s0]<=127)continue;const q=[s0];lab[s0]=s0;let n=0,x0=S0,x1=0,y0=S0,y1=0;
        while(q.length){const k=q.pop(),x=k%S0,y=(k-x)/S0;n++;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;for(const nb of [k-1,k+1,k-S0,k+S0])if(nb>=0&&nb<N0&&lab[nb]<0&&sm.shirt[nb]>127&&Math.abs(nb%S0-x)<=1){lab[nb]=s0;q.push(nb)}}
        if(!best||n>best.n)best={n,x0,x1,y0,y1}}
      const yT=Math.round(best.y0+.35*(best.y1-best.y0)),inW=k=>{const x=k%S0,y=(k-x)/S0;return x>=best.x0&&x<=best.x1&&y>=yT&&y<=best.y1};
      const wc=new Uint8Array(N0),sv=Uint8Array.from(sm.shirt);for(let k=0;k<N0;k++)if(sm.shirt[k]&&inW(k)){wc[k]=sm.shirt[k];sv[k]=0}
      for(const z of HOOK.ASM_CM_KINDS.vest.zones)put('mask/'+z,png(z==='waistcoat'?wc:z==='shirt'?sv:sm[z]));
      {const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');x.fillStyle='#e6e2dc';x.fillRect(0,0,512,512);HOOK.renders[HOOK.asmCmBgKey()]={img:c.toDataURL('image/png'),t:4242,sig:'asm/cm-bg test'}}   // (a background, so the graphics chip's own reasons show)
      const W=__mk();HOOK.items=Object.values(W);
      let cap=null;HOOK.asmJpeg=async img=>{cap=new Uint8ClampedArray(img.data);return 'data:image/jpeg;base64,'};
      const o={top:W.light,suitDay:true,shirt:W.sh1,tie:W.t1,watch:W.watch,vest:true},o2={...o,vestOf:W.navy};
      const j1=await HOOK.asmCmJob(o),j2=await HOOK.asmCmJob(o2);if(!j1||!j2)return {err:'no job'};
      await HOOK.asmCmBuild({...j1,gl:false,diskCache:false});const p1=cap;await HOOK.asmCmBuild({...j2,gl:false,diskCache:false});const p2=cap;
      const lum=c=>.2126*c[0]+.7152*c[1]+.0722*c[2];
      let nIn=0,outDiff=0,nOut=0,mean1=[0,0,0],mean2=[0,0,0];
      for(let k=0;k<N0;k++){const a=[p1[4*k],p1[4*k+1],p1[4*k+2]],b=[p2[4*k],p2[4*k+1],p2[4*k+2]];
        if(wc[k]===255&&inW(k)&&!sm.jacket[k]&&!sm.tie[k]&&!sm.skin[k]){nIn++;for(let q=0;q<3;q++){mean1[q]+=a[q];mean2[q]+=b[q]}}
        else if(!wc[k]&&!sm.jacket[k]){const near=[k-2,k+2,k-2*S0,k+2*S0].some(x=>wc[x]);if(near)continue;nOut++;if(Math.max(...a.map((v,q)=>Math.abs(v-b[q])))>2)outDiff++}}
      mean1=mean1.map(v=>v/nIn);mean2=mean2.map(v=>v/nIn);
      return {nIn,nOut,outDiff,mean1,mean2,l1:lum(mean1),l2:lum(mean2),blue:mean2[2]-mean2[0],why:HOOK.asmGlWhy?HOOK.asmGlWhy(j2):null,same:HOOK.asmGlWhy?HOOK.asmGlWhy(j1):null,
        cl:j2.cloth.waistcoat.hex===HOOK.colOf(W.navy)&&j1.cloth.waistcoat.hex===HOOK.colOf(W.light)}},HOST);
    ok(!r.err,'the stand-in vest master and the jobs are made '+(r.err||''));
    if(r.err)return;
    ok(r.cl,'the job carries the odd vest\'s cloth for the waistcoat, the matching vest the suit\'s');
    ok(r.nIn>500&&r.l1>r.l2+40&&r.blue>5,`the vest zone comes out in the navy vest's cloth, not the light gray (mean ${r.mean1.map(Math.round)} → ${r.mean2.map(Math.round)})`);
    ok(r.nOut>10000&&r.outDiff/r.nOut<.01,`away from the vest every pixel is as with the matching vest (${r.outDiff} of ${r.nOut} differ)`);
    ok(r.why==='waistcoat cloth not the jacket\'s'&&r.same!=='waistcoat cloth not the jacket\'s',`an odd vest paints on the CPU (the graphics chip paints a vest only in the jacket's cloth: "${r.why}")`);
    ok(!errs.length,'no page errors: '+errs.join('; '));
  }finally{await browser.close()}
};

module.exports=async t=>{for(const [name,part] of [['rules',rules],['today',today],['paint',paint]]){try{await part(t)}catch(e){t.ok(false,`threw (${name}): ${e.message}`)}}};
module.exports.realPlanner=true;   // the plan must stay as it was: the real planner
module.exports.assembled=true;   // the painter is asked for jobs and pictures
