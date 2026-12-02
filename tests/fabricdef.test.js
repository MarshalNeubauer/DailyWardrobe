// fabricDef (draw-tex.js) draws byte for byte as origin/main's, for every pattern × item type × role × context, with and without a
// reading (bands, a woven check, Claude's stripes, motifs of every shape, weave textures, camouflage, OCP), in seven colorings, with
// and without a canvas (a phone out of picture memory draws a texture's cells as rects). Since F2 (2026-11-30) fabricDef is one helper
// per pattern family; this checks the split changed nothing, and that the corpus runs every block of fabricDef and its helpers (V8's
// block coverage), so no family is left unchecked.
// main's draw-tex.js is imported in the page as a module of its own (its imports pointed at the page's own core.js and detect.js, so
// both share one state; its HOOK line dropped, so the page's HOOK keeps the branch's fabricDef). A deliberate change to the drawings
// makes this fail until it is on main, as tests/garmentdraw.test.js's "draw exactly as on origin/main" does.
const {execSync}=require('child_process'),fs=require('fs'),path=require('path');
// fallbacks no item can reach through detect.js usableSett, which fabricDef asks: a camouflage's and OCP's colors are never empty,
// and a camouflage reading's close-up width (cr) is always set
const UNREACHABLE=["||b}\"/>${url?`<image","||1)))"];
module.exports=async({ok,chromium,url,ROOT})=>{
  let old='';try{old=execSync('git show origin/main:draw-tex.js',{cwd:ROOT,encoding:'utf8',maxBuffer:64e6,stdio:['ignore','pipe','ignore']})}catch(e){old=''}
  if(!old){ok(true,'(origin/main\'s draw-tex.js not available: not compared)');return}
  const mine=fs.readFileSync(path.join(ROOT,'draw-tex.js'),'utf8');
  const browser=await chromium.launch();
  try{
    const p=await browser.newPage({bypassCSP:true});const errs=[];p.on('pageerror',e=>errs.push(e.message));   // (bypassCSP: main's file is imported from a blob: URL)
    // (coverage from the start: V8 started later missed calls of functions it had already optimized)
    await p.coverage.startJSCoverage({resetOnNavigation:false});
    await p.goto(url);await p.waitForFunction(()=>window.appReady);
    // the corpus, kept in the page (window.__fab.each(fn) calls fn(item, role, ctx) for every case)
    await p.evaluate(async()=>{
      const at=f=>new URL('./'+f,location.href).href,core=await import(at('core.js')),det=await import(at('detect.js'));
      const C=core.COLORS,K=Object.keys(C),pick=(n,q)=>C[n]?n:K[q%K.length];
      const COLS=[{primaryColor:pick('navy',1)},{primaryColor:pick('white',2),secondaryColor:pick('navy',3)},{primaryColor:pick('black',4),secondaryColor:pick('red',5),tertiaryColor:pick('gold',6)},
        {primaryColor:pick('lightblue',7),secondaryColor:pick('lightblue',7),shade:'light'},{primaryColor:pick('white',2)},{primaryColor:pick('grey',8),secondaryColor:pick('grey',8)},{primaryColor:pick('grey',8),secondaryColor:pick('navy',3),tertiaryColor:pick('grey',8)}];
      const PATS=[...new Set([...Object.values(core.PATS_BY).flat(),'pinstripe','chalk-stripe','stripe','fine-stripe','end-on-end','chambray','pinpoint','royal-oxford','dobby','woven',
        'textured','fine-texture','herringbone','birdseye','nailhead','sharkskin','twill','texture','oxford','knit','tweed','houndstooth','glen-check','windowpane','gingham',
        'tattersall','tonal-check','check','polka-dot','foulard','paisley','heather','cable','camouflage','other','solid','not-a-pattern',undefined])];
      const TYPES=[...new Set([...Object.keys(core.TYPES),...core.HANDPICK_TYPES])];
      const MANY=['shirt','tie','suit','pants','blouse','sweater','chore','tee'];
      const ROLES=['top','bot','shirt','tie','blazer'],CTX=[undefined,'dot','fig','dia','asmtie'];
      // readings (item.sett), each kept or refused by detect.js usableSett as the app does
      const B3=[['#1b2a4a',.7],['#ffffff',.1],['#8a1c2b',.2]],G=['10000001','01000010','00100100','00011000'];
      const mot=(shape,x)=>({v:3,motif:{ground:'#1b2a4a',aspect:.8,off:true,figs:[{shape,size:.34,place:'corner',cols:['#ffffff','#c03040'],centre:'#ffd400',bmp:['0110','1111','0110']}]},a:0,tr:9,cr:3,...x});
      const SETTS=[null,
        {v:2,bands:B3,a:0,tr:6,cr:3},{v:2,bands:B3,a:40,tw:.2},{v:2,bands:[['#1b2a4a',.98],['#ffffff',.02]],a:88},{v:2,bands:[['#1b2a4a',1]]},
        {v:2,bands:B3,cross:{d:90,r:1.3,bands:[['#ffffff',.2],[null,.6],['#8a1c2b',.2]]},a:0,cr:.5},{v:2,bands:B3,cross:{d:-75,bands:[['#ffffff',.03],[null,.97]]},a:0,tr:20},
        {v:2,bands:B3,cross:{d:45,bands:[['#ffffff',.5],[null,.5]]},a:0},
        ...['square','square-with-dot','diamond','ring','cross','flower','figure','dot'].map(s=>mot(s)),
        mot('figure',{motif:{ground:'#202020',figs:[{shape:'figure',size:.5,place:'alternate-cells',cols:['#eeeeee','#c03040']},{shape:'square-with-dot',size:.9,place:'grid',cols:['#eeeeee']},{shape:'flower',size:.4,place:'corner',cols:['#eeeeee']}]},a:45,tr:undefined,cr:undefined}),
        {v:4,tex:{kind:'herringbone',grid:G,aspect:.6,lighter:true,rel:.35},a:0,cr:60,tr:80},{v:4,tex:{kind:'herringbone',grid:['1000000110','0100001010','0010010010','0001100010'],lighter:true,rel:.179},a:0,cr:13,tr:45},
        {v:4,tex:{kind:'herringbone',grid:['10000','01000','00100','00010'],lighter:false},a:0},{v:4,tex:{kind:'twill',grid:['10','01'],lighter:true,rel:.02},a:0,cr:9},{v:4,tex:{kind:'twill',grid:['10','01'],rel:.5},a:0},
        {v:4,tex:{kind:'diamond',grid:['0010','0111','0010','0000'],aspect:.7,lighter:true,rel:.2},a:0,cr:7,tr:30},{v:4,tex:{kind:'birdseye',grid:['01','10'],lighter:false,rel:.9},a:0},
        {v:5,camo:{cols:['#5a5a3a','#3a3a2a','#8a7a5a'],shares:[.5,.3,.2],seed:123},src:'claude',tr:3,cr:2},{v:5,camo:{cols:['#5a5a3a','#3a3a2a'],shares:[.6,.4],seed:7},src:'claude'}];
      const STRIPES=[null,{b:[['p',.6],['s',.3],['t',.1]],a:0},{kind:'stripes',b:[['p',.5],['s',.4],['x',.1]],a:37},{kind:'check',v:[['p',.5],['s',.4],['x',.1]],b:[['p',.6],['t',.4]],r:1.3,a:0},
        {kind:'check',v:[['s',.3],['p',.7]],b:[['p',.5],['s',.5]],a:93},{b:[['p',1]],a:0},{kind:'other',b:[['p',.5],['s',.5]]}];
      // (a reading's own families care whether the pattern is solid, a camouflage, a motif, a shirt's weave or a tie's weave; the rest
      // falls to the generic tiles, which the first pass covers for every pattern)
      const SETT_PATS=['stripe','check','foulard','polka-dot','dobby','herringbone','twill','tonal-check','woven','other','solid','camouflage','tweed'];
      const SETT_TYPES=['shirt','tie','suit','pants','blouse','sweater'];
      const each=(fn,lite)=>{const all=it=>{for(const role of ROLES)for(const ctx of CTX)fn(it,role,ctx)};
        // every pattern × type × role × context, no reading: two colorings, six on the types the drawings tell apart (MANY)
        for(const pattern of PATS)for(const type of lite?MANY:TYPES)for(const c of MANY.includes(type)?COLS:COLS.slice(0,2))all({id:'fi',type,pattern,...c});
        // the readings, on the patterns and types that can carry one
        for(const sett of SETTS)for(const pattern of SETT_PATS)for(const type of SETT_TYPES)for(const c of COLS.slice(0,3))all({id:'fs',type,pattern,sett,...c});
        // OCP (blouse, and pants marked ocp)
        for(const type of ['blouse','pants','shirt'])for(const c of COLS)all({id:'fo',type,pattern:'camouflage',camo:'ocp',...c});
        // Claude's stripes and woven checks (item.stripes)
        for(const stripes of STRIPES)for(const pattern of [...det.STRIPE_PATS,...det.CHECK_PATS,'solid','tweed'])for(const type of ['shirt','tie','suit','sweater'])for(const c of COLS.slice(0,3))all({id:'ft',type,pattern,stripes,...c});
        // no canvas (a phone out of picture memory): textures as rects, camouflage and OCP without their image
        window.__fab.clear();const gc=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(){return null};
        // (a camouflage's and OCP's image is worked out before the canvas is refused, and nothing is cached: a few calls each, as they are slow)
        try{for(const sett of SETTS.filter(s=>s&&s.tex))for(const pattern of ['dobby','herringbone','twill','woven'])for(const type of ['shirt','tie','pants'])all({id:'fn',type,pattern,sett,primaryColor:COLS[0].primaryColor});
          for(const sett of [null,...SETTS.filter(s=>s&&s.camo)])for(const ctx of CTX)fn({id:'fn',type:'pants',pattern:'camouflage',sett,primaryColor:COLS[0].primaryColor},'bot',ctx);
          for(const ctx of CTX)fn({id:'on',type:'blouse',pattern:'camouflage',camo:'ocp',primaryColor:COLS[0].primaryColor},'top',ctx)}
        finally{HTMLCanvasElement.prototype.getContext=gc}};
      window.__fab={each,clear(){}}});
    // 1. the branch's alone under V8's block coverage: every block of fabricDef and the helpers it calls ran (from 'Pattern tile per
    // garment role' to the tests' access point)
    let t0=Date.now();
    // (flat, the pattern sheet's plain tiles: audit D1-8-06; main has no such argument, so it is checked here, not compared)
    const flat=await p.evaluate(async()=>{const NEW=await import(new URL('./draw-tex.js',location.href).href);window.__fab.clear=()=>NEW.TEX_TILES.clear();window.__fab.each((it,role,ctx)=>NEW.fabricDef('fx',it,role,ctx),true);
      const plain={id:'fl',type:'suit',pattern:'solid',primaryColor:'navy'},pin={...plain,pattern:'pinstripe'};
      const f=[undefined,'dot','fig'].map(ctx=>NEW.fabricDef('fx',plain,'top',ctx,true)),g=[undefined,'dot','fig'].map(ctx=>NEW.fabricDef('fx',plain,'top',ctx));
      return {noGrain:f.every(d=>!/<path|<line/.test(d)),hadGrain:g.every(d=>/<path/.test(d)),pinSame:NEW.fabricDef('fx',pin,'top','dot',true)===NEW.fabricDef('fx',pin,'top','dot')}});
    const cov=await p.coverage.stopJSCoverage(),covMs=Date.now()-t0;
    ok(flat.noGrain&&flat.hadGrain&&flat.pinSame,`flat draws a plain wool with no grain (without it, as before, the grain), and a pattern the same (${JSON.stringify(flat)})`);
    // 2. main's and the branch's tiles, compared
    t0=Date.now();
    const r=await p.evaluate(async old=>{
      const at=f=>new URL('./'+f,location.href).href;
      const src=old.replace(/from '\.\/([\w-]+\.js)'/g,(m,f)=>`from '${at(f)}'`).replace(/^globalThis\.HOOK=.*$/m,'');
      const OLD=await import(URL.createObjectURL(new Blob([src],{type:'text/javascript'}))),NEW=await import(at('draw-tex.js'));
      window.__fab.clear=()=>{OLD.TEX_TILES.clear();NEW.TEX_TILES.clear()};
      let n=0,same=0;const bad=[],outs=new Set();
      window.__fab.each((it,role,ctx)=>{n++;const a=OLD.fabricDef('fx',it,role,ctx),b=NEW.fabricDef('fx',it,role,ctx);outs.add(b);if(a===b)same++;
        else if(bad.length<12)bad.push(JSON.stringify({it,role,ctx}).slice(0,300)+'\n  main:   '+a.slice(0,240)+'\n  branch: '+b.slice(0,240))});
      return {n,same,bad,distinct:outs.size}},old);
    ok(r.n>100000&&r.same===r.n,`fabricDef draws byte for byte as origin/main's: ${r.same} of ${r.n} calls the same (${r.distinct} distinct tiles, ${Date.now()-t0} ms)`+(r.bad.length?'\n'+r.bad.join('\n'):''));
    const e=cov.find(x=>/\/draw-tex\.js(\?|$)/.test(x.url));
    const s0=mine.indexOf('/* Pattern tile per garment role'),s1=mine.indexOf('/* the tests\' access point');
    const gaps=[];
    if(e&&s0>=0&&s1>s0){
      // a byte is unrun when the innermost range holding it has count 0 (V8 nests block ranges inside their function's)
      const cnt=new Int32Array(mine.length).fill(-1),width=new Float64Array(mine.length).fill(Infinity);
      for(const f of e.functions)for(const g of f.ranges){const w=g.endOffset-g.startOffset;for(let q=Math.max(s0,g.startOffset);q<Math.min(s1,g.endOffset);q++)if(w<=width[q]){width[q]=w;cnt[q]=g.count}}
      // a range that V8 reports unrun but holds only punctuation (a closing brace after a return) is not code
      let q=s0;while(q<s1){if(cnt[q]!==0){q++;continue}let z=q;while(z<s1&&cnt[z]===0)z++;const txt=mine.slice(q,z),code=txt.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,'');
        if(/[A-Za-z0-9'`"]/.test(code)&&!UNREACHABLE.some(u=>mine.slice(q,q+u.length)===u))gaps.push(`line ${mine.slice(0,q).split('\n').length}: ${txt.replace(/\s+/g,' ').slice(0,90)}`);q=z}}
    ok(!!e&&s0>=0&&!gaps.length,`the corpus runs every block of fabricDef and its helpers (${covMs} ms)`+(gaps.length?': not run:\n  '+gaps.join('\n  '):e?'':' (no coverage for draw-tex.js)'));
    ok(errs.length===0,'no page errors ('+errs.join('; ')+')');
  }finally{await browser.close()}
};
