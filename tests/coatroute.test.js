// The coat on suit days (2026-12-02, the owner's "Build it" to the round-7 overcoat): a planned overcoat or raincoat on a suit, open-collar
// or vest day paints on that day's coat master (asm-kinds.js ASM_COAT), always, once the manifest lists the master (before then the day
// paints as it did); a vest with an open collar, a casual outfit or a coat on a shirt day keep their kind; the coat's cloth is in the key
// (another coat colour, another picture) and in the job (an overcoat's melton, a raincoat's gabardine, no pocket square under the coat);
// a look without a coat keeps its key byte for byte; a coat day is painted in the real Web Worker through the app's own job (asmJob) on
// the coat kinds' fixtures; painting ahead (Pictures ahead, asmCmUse) covers coat days; tools/asm-cm-upload.js puts a coat kind's records
// (its 8 or 9 masks with 'coat') under the app's keys.
const fs=require('fs'),path=require('path'),{spawnSync}=require('child_process');
const COATS=['suit-coat','suit-open-coat','vest-coat','suit-rain','suit-open-rain','vest-rain'];
module.exports=async({ok,chromium,url})=>{
  const FIX=path.join(__dirname,'fixtures','cm'),HOST='https://w.test/';
  const browser=await chromium.launch();
  try{
    const errs=[],ctx=await browser.newContext({viewport:{width:390,height:844}}),served={};
    await ctx.route(HOST+'**',route=>{const u=new URL(route.request().url()),k=u.searchParams.get('key');const j=(b,s=200)=>route.fulfill({status:s,contentType:'application/json',body:JSON.stringify(b)});
      if(route.request().method()!=='GET')return j({ok:true});if(u.pathname==='/render'&&k)return served[k]?j(served[k]):j({error:'not found'},404);
      if(u.pathname==='/me')return j({id:'owner',role:'owner',name:'Owner',caps:null,used:{}});if(u.pathname==='/sync')return j({rev:0,saved:0,data:null});return j({ok:true})});
    const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto(url);await p.waitForFunction(()=>window.appReady);
    // ---- the kind and the key (no worker needed) ----
    const kk=await p.evaluate(C=>{let n=0;const I=(type,primaryColor,x={})=>({id:'k'+type+(n++),type,primaryColor,pattern:'solid',...x});
      const suit=I('suit','grey'),shirt=I('shirt','white'),tie=I('tie','burgundy'),watch=I('watch','silver',{metal:'silver',dial:'white'}),bot=I('pants','khaki',{trouserKind:'chinos'}),belt=I('belt','brown');
      const camel=I('overcoat','tan'),charcoal=I('overcoat','charcoal'),stone=I('raincoat','stone'),pocket=I('pocketsquare','white');
      const L={tie:{top:suit,shirt,tie,watch},open:{top:suit,shirt,watch},vest:{top:suit,shirt,tie,watch,vest:true},vestOpen:{top:suit,shirt,watch,vest:true},shirtDay:{shirt,bot,belt,watch},casual:{top:I('cardigan','grey'),shirt,watch}};
      const kinds=mf=>{HOOK.asmCmMf={keys:mf};const r={};for(const [n,o] of Object.entries(L))for(const [cn,c] of [['none',null],['overcoat',camel],['raincoat',stone]])r[n+'/'+cn]=HOOK.asmCmKindOf(c?{...o,coat:c}:o);return r};
      const none=kinds({}),all={};for(const k of [...C,'suit','suit-open','vest','shirt-open','cardigan'])all[HOOK.asmCmKey(k,'master')]=1234;const listed=kinds(all);
      const sig=o=>HOOK.asmCmSig(o),key=o=>HOOK.asmCmOutKey(o);
      const s1=sig({...L.tie,coat:camel}),s2=sig({...L.tie,coat:charcoal}),s0=sig(L.tie);
      // painting ahead: the day's look counts as painted on its coat master (asmCmUse: the coat kind once its records are on the device's list)
      HOOK.asmList=new Set(Object.keys(all));const use=HOOK.asmCmUse({...L.tie,coat:camel});HOOK.asmList=null;
      return {none,listed,s1,s2,s0,k1:key({...L.tie,coat:camel}),k2:key({...L.tie,coat:charcoal}),k0:key(L.tie),pk:key({...L.tie,pocket}),pkc:key({...L.tie,pocket,coat:camel}),use}},COATS);
    ok(Object.entries(kk.none).every(([n,k])=>k===kk.none[n.split('/')[0]+'/none']),'before the manifest lists the coat masters every day paints on its kind as before, coat or not');
    const want={'tie/overcoat':'suit-coat','tie/raincoat':'suit-rain','open/overcoat':'suit-open-coat','open/raincoat':'suit-open-rain','vest/overcoat':'vest-coat','vest/raincoat':'vest-rain'};
    ok(Object.entries(want).every(([n,k])=>kk.listed[n]===k),`with the coat masters listed, a coat on a suit, open-collar or vest day paints on its coat master (${Object.keys(want).map(n=>n+' -> '+kk.listed[n]).join(', ')})`);
    ok(['vestOpen','shirtDay','casual'].every(n=>kk.listed[n+'/overcoat']===kk.listed[n+'/none']&&kk.listed[n+'/raincoat']===kk.listed[n+'/none']),`a vest with an open collar, a shirt day and a casual jacket keep their kind with a coat (${kk.listed['vestOpen/none']}, ${kk.listed['shirtDay/none']}, ${kk.listed['casual/none']})`);
    ok(/\|coat:overcoat\//.test(kk.s1)&&kk.s1.startsWith('suit-coat|')&&!/coat:/.test(kk.s0)&&kk.k1!==kk.k2&&kk.k1!==kk.k0,'the coat is in the look\'s key: its kind and its cloth (another coat colour, another picture)');
    ok(kk.use==='suit-coat','painting ahead (asmCmUse) takes a coat day on its coat master once the records are listed');
    ok(kk.pkc!==kk.pk,'a pocket square under a coat: the look is the coat\'s');
    // ---- the coat day painted in the Web Worker through the app's job ----
    const recs={};const add=(kind,n,f)=>{recs[kind+'|'+n]={sig:'asm/cm test',img:`data:image/${f.endsWith('.jpg')?'jpeg':'png'};base64,`+fs.readFileSync(f).toString('base64'),model:'colormaster',t:1000}};
    for(const kind of ['suit','suit-open','vest',...COATS]){const d=path.join(FIX,kind);for(const f of fs.readdirSync(d))add(kind,f.replace(/\.(png|jpg)$/,'').replace(/^mask-/,'mask/').replace(/^part-/,'part/'),path.join(d,f))}
    const kmap=await p.evaluate(ks=>{const o={};for(const k of ks){const [kind,n]=k.split('|');o[k]=HOOK.asmCmKey(kind,n)}return o},Object.keys(recs));
    for(const [k,r] of Object.entries(recs))served[kmap[k]]=r;
    const mfk=await p.evaluate(()=>({mf:HOOK.asmCmMfKey(),bg:HOOK.asmCmBgKey()}));served[mfk.bg]={...recs['suit|master'],sig:'asm/cm bg'};
    const mfKeys={};for(const k of Object.keys(recs))if(k.endsWith('|master'))mfKeys[kmap[k]]=1000;
    served[mfk.mf]={sig:'asm/cm-manifest '+JSON.stringify({keys:mfKeys}),img:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',model:'manifest',t:1000};
    const res=await p.evaluate(async([h,C])=>{localStorage.setItem('worker_url',h);localStorage.setItem('app_token','owner');self.ASM_CM_SIZE=512;HOOK.asmAheadSoon=()=>{};HOOK.asmAhead=async()=>{};
      HOOK.asmCmMf=null;await HOOK.asmCmMfGet(true);let n=0;const I=(type,primaryColor,x={})=>({id:'p'+type+(n++),type,primaryColor,pattern:'solid',...x});
      const suit=I('suit','grey'),shirt=I('shirt','white'),tie=I('tie','burgundy'),watch=I('watch','silver',{metal:'silver',dial:'white',band:'integrated'}),pocket=I('pocketsquare','white');
      const coats={overcoat:I('overcoat','tan'),raincoat:I('raincoat','stone')},out=[];
      for(const [day,o0] of [['suit',{top:suit,shirt,tie,watch,pocket}],['open collar',{top:suit,shirt,watch}],['vest',{top:suit,shirt,tie,watch,vest:true}]])for(const [cn,coat] of Object.entries(coats)){
        const o={...o0,coat},r={name:day+' + '+cn};try{const k=HOOK.asmKindOf(o);r.kind=k;await HOOK.asmCmLook(o);if(!await HOOK.asmNkGet(o,k)){r.err='records not here';out.push(r);continue}
          const job=await HOOK.asmJob(o);if(!job){r.err='no job';out.push(r);continue}r.cm=job.cm;r.coat=job.cloth.coat;r.pocket=!!job.pocket;
          const b=await HOOK.asmRun(job,true);r.ok=!!(b&&b.url);r.gl=!!(b&&b.gl);if(b&&b.url){const m=(await HOOK.asmData(HOOK.renders[HOOK.asmCmKey(k,'mask/coat')].img,512)).data,d=(await HOOK.asmData(b.url,512)).data;
            let s=[0,0,0],c=0;for(let q=0;q<512*512;q++)if(m[4*q]>250){for(let e=0;e<3;e++)s[e]+=d[4*q+e];c++}r.mean=s.map(v=>Math.round(v/Math.max(1,c)))}}
        catch(e){r.err=String(e&&e.message||e)}out.push(r)}
      return {out,offPage:HOOK.asmOffPage()}},[HOST,COATS]);
    ok(res.out.every(r=>r.ok),`every coat day is painted in the Web Worker through the app's job: ${res.out.map(r=>r.name+' on '+r.kind+(r.ok?'':' ('+(r.err||'no picture')+')')).join(', ')}`);
    ok(res.out.every(r=>r.cm===r.kind&&COATS.includes(r.cm)),'each on its coat master (job.cm)');
    ok(res.out.every(r=>r.coat&&(/overcoat/.test(r.name)?r.coat.melton===true&&r.coat.mat[0]<1:!r.coat.melton&&r.coat.mat[0]>1)),'the coat\'s cloth: an overcoat heavy wool with the melton surface, a raincoat gabardine without it');
    ok(res.out.every(r=>!r.pocket),'no pocket square under the coat');
    ok(res.out.every(r=>r.mean&&(/overcoat/.test(r.name)?r.mean[0]>r.mean[2]+35:r.mean[0]>r.mean[2]+15)),`the coat paints in its colour (tan, stone): ${res.out.map(r=>r.name+' '+(r.mean||[]).join('/')).join(', ')}`);
    ok(res.offPage,'painted in the Web Worker');
    // ---- the upload script: a coat kind's records under the app's keys ----
    {const os=require('os'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'cmcoat-')),d=path.join(tmp,'out-vest-coat');fs.mkdirSync(d);const src=path.join(FIX,'vest-coat');
      fs.copyFileSync(path.join(src,'master.jpg'),path.join(d,'colormaster-2880.png'));
      for(const f of fs.readdirSync(src)){if(f.startsWith('mask-'))fs.copyFileSync(path.join(src,f),path.join(d,'alpha-'+f.slice(5)));if(f.startsWith('part-sleeve'))fs.copyFileSync(path.join(src,f),path.join(d,'sleeve-'+f.slice(5)));if(f.startsWith('part-lapel'))fs.copyFileSync(path.join(src,f),path.join(d,'lapel-'+f.slice(5)))}
      const r=spawnSync(process.execPath,[path.join(__dirname,'..','tools','asm-cm-upload.js'),'--dir',tmp,'--dry','--kinds','vest-coat'],{encoding:'utf8'});
      const want=await p.evaluate(()=>({m:HOOK.asmCmKey('vest-coat','master'),c:HOOK.asmCmKey('vest-coat','mask/coat')}));
      ok(r.status===0&&r.stdout.includes('vest-coat master -> '+want.m)&&r.stdout.includes('vest-coat mask/coat -> '+want.c)&&(r.stdout.match(/^vest-coat mask\//gm)||[]).length===9,`cm-upload puts a coat kind's master and its 9 masks (with 'coat') under the app's keys (${(r.stdout.match(/^vest-coat /gm)||[]).length} records; ${r.stderr.trim()})`);
      fs.rmSync(tmp,{recursive:true,force:true})}
    ok(errs.length===0,'no page errors ('+errs.join('; ')+')');
  }finally{await browser.close()}
};
module.exports.assembled=true;   // builds colour-coded pictures (assemble.js)
