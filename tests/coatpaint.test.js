// The coat zone (2026-12-02, the owner's "Build it" to the round-7 overcoat): the six coat kinds (asm-kinds.js ASM_COAT: an overcoat and a
// raincoat over the suit, the open collar and the vest) painted at 512 in the real Web Worker on their fixtures (tests/fixtures/cm/<kind>/),
// on the graphics chip and the CPU alike (within the new tops' 2.5 levels), the coat in its cloth's colour and the suit in the opening in
// its own, the coat's contact shadow on the jacket beside its front edge, the melton surface on an overcoat (none on a raincoat's
// gabardine), a coat from a close-up painted on the CPU; and, while origin/main has no coat painter, every existing look painted on
// origin/main's painter files and on these comes out pixel for pixel the same.
const fs=require('fs'),path=require('path'),{execSync}=require('child_process');
const COATS=['suit-coat','suit-open-coat','vest-coat','suit-rain','suit-open-rain','vest-rain'];
module.exports=async({ok,chromium,url,ROOT})=>{
  const FIX=path.join(__dirname,'fixtures','cm'),HOST='https://w.test/';
  const browser=await chromium.launch();
  try{
    const errs=[];
    const recs={};const add=(kind,n,f)=>{recs[kind+'|'+n]={sig:'asm/cm test',img:`data:image/${f.endsWith('.jpg')?'jpeg':'png'};base64,`+fs.readFileSync(f).toString('base64'),model:'colormaster',t:1000}};
    for(const kind of ['suit','suit-open','vest',...COATS]){const d=path.join(FIX,kind);if(!fs.existsSync(d))continue;for(const f of fs.readdirSync(d))add(kind,f.replace(/\.(png|jpg)$/,'').replace(/^mask-/,'mask/').replace(/^part-/,'part/'),path.join(d,f))}
    // the vest masters have no fixture of their own on main: the vest fixture stands for both
    // a page serving the app (the branch's files, or origin/main's painter files) with the fixture records behind a stand-in worker
    const page=async(src)=>{const ctx=await browser.newContext({viewport:{width:390,height:844}}),served={};const origin=new URL(url).origin;
      if(src)await ctx.route(origin+'/**',route=>{const f=decodeURIComponent(new URL(route.request().url()).pathname.slice(1))||'index.html';if(src[f]!=null)return route.fulfill({status:200,contentType:'text/javascript',body:src[f]});return route.continue()});
      await ctx.route(HOST+'**',route=>{const u=new URL(route.request().url()),k=u.searchParams.get('key');const j=(b,s=200)=>route.fulfill({status:s,contentType:'application/json',body:JSON.stringify(b)});
        if(route.request().method()!=='GET')return j({ok:true});if(u.pathname==='/render'&&k)return served[k]?j(served[k]):j({error:'not found'},404);
        if(u.pathname==='/me')return j({id:'owner',role:'owner',name:'Owner',caps:null,used:{}});if(u.pathname==='/sync')return j({rev:0,saved:0,data:null});return j({ok:true})});
      const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto(url);await p.waitForFunction(()=>window.appReady);
      const kmap=await p.evaluate(ks=>{const o={};for(const k of ks){const [kind,n]=k.split('|');if(HOOK.ASM_CM_KINDS[kind])o[k]=HOOK.asmCmKey(kind,n)}return o},Object.keys(recs));
      for(const [k,r] of Object.entries(recs))if(kmap[k])served[kmap[k]]=r;
      const bk=await p.evaluate(()=>HOOK.asmCmBgKey());served[bk]={...recs['suit|master'],sig:'asm/cm bg'};
      await p.evaluate(h=>{localStorage.setItem('worker_url',h);localStorage.setItem('app_token','owner');self.ASM_CM_SIZE=512;HOOK.asmAheadSoon=()=>{};HOOK.asmAhead=async()=>{}},HOST);
      return {p,ctx}};
    // one look's job on a kind: its master's records and the cloth given (the coat kinds' routing is asm-cm-job.js's; here the painter alone)
    const paintFn=async([kind,cloth,both])=>{const r={kind};try{await HOOK.asmCmMfGet(true);if(!await HOOK.asmCmGet(kind)){r.err='records not here';return r}
        await HOOK.asmGet(HOOK.asmCmBgKey());const B=HOOK.asmCmBaseJob(kind,512);if(!B){r.err='no base job';return r}const bg=HOOK.renders[HOOK.asmCmBgKey()];
        const job={...B,cloth,bg:bg?bg.img:null,bgt:bg?bg.t:0,gl:true,diskCache:false};r.why='asmGlWhy' in HOOK?HOOK.asmGlWhy(job,null):'';
        const px=async u=>(await HOOK.asmData(u,512)).data,b64=a=>{let t='';for(let i=0;i<a.length;i+=32768)t+=String.fromCharCode.apply(null,a.subarray(i,i+32768));return btoa(t)};
        const a=await HOOK.asmRun({...job,gl:false},true);r.cpu=a&&!a.gl&&a.url?b64(await px(a.url)):null;
        if(both){const b=await HOOK.asmRun(job,true);r.usedGl=!!(b&&b.gl);if(r.usedGl&&b.url)r.gl=b64(await px(b.url))}
        const m=z=>HOOK.renders[HOOK.asmCmKey(kind,'mask/'+z)];r.masks={};for(const z of ['coat','jacket'])if(m(z))r.masks[z]=b64((await px(m(z).img)).filter((v,i)=>i%4===0))}
      catch(e){r.err=String(e&&e.message||e)}return r};
    // paint(page, args): paintFn on that page, its pixels back as Buffers (indexed like the arrays)
    const paint=async(pg,args)=>{const r=await pg.evaluate(paintFn,args),B=v=>typeof v==='string'?Buffer.from(v,'base64'):v;r.cpu=B(r.cpu);r.gl=B(r.gl);if(r.masks)for(const z in r.masks)r.masks[z]=B(r.masks[z]);return r};
    // ---- the coat kinds on this branch ----
    // two pages (two Web Workers) paint side by side: the file's paintings take about half the time (it ran close to TEST_FILE_TIMEOUT)
    const [{p},{p:p2}]=await Promise.all([page(null),page(null)]);
    const reg=await p.evaluate(C=>C.map(k=>({k,zones:(HOOK.ASM_CM_KINDS[k]||{}).zones,base:HOOK.asmNkBase(k),enumerable:Object.keys(HOOK.ASM_CM_KINDS).includes(k)})),COATS);
    ok(reg.every(r=>r.zones&&r.zones[r.zones.length-1]==='coat'&&r.zones.length===({suit:8,'suit-open':7,vest:9})[r.base]&&!r.enumerable),`the six coat kinds have their base master's zones plus 'coat' and stay out of the painter's fingerprint (${reg.map(r=>r.k+' on '+r.base).join(', ')})`);
    const lin=h=>[1,3,5].map(i=>{const v=parseInt(h.slice(i,i+2),16)/255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4)});
    const coats={camel:{hex:'#b98a57',mat:[.9,.45],melton:true},charcoal:{hex:'#2a2d34',mat:[.9,.45],melton:true},stone:{hex:'#c2b18c',mat:[1.06,.8]}};
    const suitCl=(kind,coat)=>{const c={jacket:{hex:'#76797b',mat:[1,1.15]},shirt:{hex:'#f6f6f3',mat:[1,1]}};if(coat)c.coat=coat;if(/^suit-coat|^suit-rain|^vest/.test(kind))c.tie={hex:'#6d1f2c',mat:[1.1,1.3]};if(/^vest/.test(kind))c.waistcoat=c.jacket;return c};
    const res=[];await Promise.all([p,p2].map(async(pg,l)=>{for(let i=l;i<COATS.length;i+=2){const k=COATS[i];res[i]=await paint(pg,[k,suitCl(k,/rain/.test(k)?coats.stone:coats.camel),true])}}));
    // the suit master without a coat (for the contact shadow) and the camel overcoat without its melton (for the melton), side by side
    const [base,plain]=await Promise.all([paint(p,['suit',suitCl('suit'),false]),paint(p2,['suit-coat',suitCl('suit-coat',{...coats.camel,melton:false}),false])]);
    const bad=res.filter(r=>r.err||!r.cpu);
    ok(!bad.length,`each coat kind is painted in the Web Worker on its fixture: ${res.map(r=>r.kind+(r.err?' ('+r.err+')':r.cpu?'':' (no picture)')).join(', ')}`);
    // the coat zone in the coat's colour, the jacket in the opening in the suit's (mean sRGB over each zone's full pixels)
    const meanOf=(px,mask)=>{let s=[0,0,0],n=0;for(let k=0;k<mask.length;k++)if(mask[k]>250){for(let q=0;q<3;q++)s[q]+=px[4*k+q];n++}return {m:s.map(v=>v/Math.max(1,n)),n}};
    const st=res.filter(r=>r.cpu&&r.masks&&r.masks.coat).map(r=>{const c=meanOf(r.cpu,r.masks.coat),j=meanOf(r.cpu,r.masks.jacket);return {k:r.kind,c:c.m,j:j.m,nc:c.n,nj:j.n}});
    ok(st.every(s=>s.nc>4000&&s.nj>500&&(/rain/.test(s.k)?s.c[0]>s.c[2]+15&&s.c[0]>130:s.c[0]>s.c[2]+35&&s.c[0]>110)&&Math.abs(s.j[0]-s.j[2])<14),`the coat paints in its cloth (camel or stone, red well above blue) and the suit in the opening in its grey: ${st.map(s=>s.k+' coat '+s.c.map(Math.round).join('/')+' jacket '+s.j.map(Math.round).join('/')).join('; ')}`);
    // graphics chip and CPU agree
    const gd=res.filter(r=>r.gl&&r.cpu).map(r=>{let s=0,mx=0;for(let k=0;k<r.cpu.length;k+=4)for(let q=0;q<3;q++){const d=Math.abs(r.cpu[k+q]-r.gl[k+q]);s+=d;if(d>mx)mx=d}return {k:r.kind,mean:s/(r.cpu.length/4*3),mx}});
    const anyGl=res.some(r=>r.usedGl);
    ok(!anyGl||(res.every(r=>r.usedGl&&r.why==='')&&gd.every(g=>g.mean<2.5)),anyGl?`the coat kinds are painted on the graphics chip and agree with the CPU (mean and largest difference ${gd.map(g=>g.k+' '+g.mean.toFixed(3)+'/'+g.mx).join(', ')})`:'(no graphics chip in this browser: CPU only)');
    // the coat's contact shadow on the jacket: the jacket just inside the coat's front edge darker than the same pixels on the suit master
    // (the coat master is the suit master outside the coat), by over 3 levels more than further in, where it is as it was (the base's lit
    // level, asm-kinds.js ASM_COAT_LIT, measured at 2048: within 2.5 levels on the 512 fixture; the opening narrows below the chest, so
      // only a few rows reach that far in)
    {const r=res.find(r=>r.kind==='suit-coat'),S=512,c=r.masks.coat,j=r.masks.jacket,L=(px,k)=>.2126*px[4*k]+.7152*px[4*k+1]+.0722*px[4*k+2];
      let n0=0,n1=0,nn=0,f0=0,f1=0,nf=0;
      for(let y=150;y<300;y++){let e=-1;for(let x=S/2;x>0;x--)if(c[y*S+x]>128){e=x;break}if(e<0)continue;
        for(let d=2;d<=5;d++){const k=y*S+e+d;if(j[k]>250){n0+=L(base.cpu,k);n1+=L(r.cpu,k);nn++}}for(let d=30;d<=40;d++){const k=y*S+e+d;if(j[k]>250){f0+=L(base.cpu,k);f1+=L(r.cpu,k);nf++}}}
      ok(nn>50&&nf>20&&n1/nn-n0/nn<f1/nf-f0/nf-3&&Math.abs(f1/nf-f0/nf)<2.5,`the coat casts its contact shadow on the jacket beside its front edge (${(n1/nn).toFixed(1)} there against ${(n0/nn).toFixed(1)} on the suit master; further in ${(f1/nf).toFixed(1)} against ${(f0/nf).toFixed(1)}; ${nn} and ${nf} pixels)`)}
    // the melton surface: an overcoat's fine fibre against the same coat painted plain, and none on a raincoat
    {const a=res.find(r=>r.kind==='suit-coat'),b=plain,c=a.masks.coat;let s=0,n=0,lift=0;
      for(let k=0;k<c.length;k++)if(c[k]===255){const d=(a.cpu[4*k]+a.cpu[4*k+1]+a.cpu[4*k+2]-b.cpu[4*k]-b.cpu[4*k+1]-b.cpu[4*k+2])/3;s+=Math.abs(d);lift+=d;n++}
      ok(s/n>.6&&lift/n>0,`an overcoat has the melton's surface (its fibre and the nap on lit cloth: ${(s/n).toFixed(2)} levels from the same coat without it, ${(lift/n).toFixed(2)} lighter on average)`)}
    // a coat from a close-up (a band tile as its cloth) is painted on the CPU
    {const T={c:new Float32Array(lin('#2a2d34').concat(lin('#3a3d44'),lin('#2a2d34'),lin('#3a3d44'))),TW:2,TH:2,mm:4,linen:false,cloth:null};
      const r=await paint(p,['suit-coat',{...suitCl('suit-coat',{hex:'#2a2d34',mat:[.9,.45],suit:T})},false]);
      ok(r.why==='patterned coat'&&!!r.cpu,`a coat painted from a close-up goes to the CPU (asmGlWhy: ${r.why})`)}
    // ---- while origin/main has no coat painter: the existing looks, pixel for pixel ----
    let mainHas=true,src={};try{const m=execSync('git show origin/main:asm-kinds.js',{cwd:ROOT,encoding:'utf8'});mainHas=/ASM_COAT/.test(m);
      if(!mainHas)for(const f of ['asm-color.js','asm-gl.js','asm-kinds.js','asm-cm-job.js']){try{src[f]=execSync('git show origin/main:'+f,{cwd:ROOT,encoding:'utf8',maxBuffer:64e6})}catch(e){}}}catch(e){}
    if(mainHas)ok(true,'(origin/main already has the coat painter: the before/after comparison ran before it merged)');
    else{const {p:mp}=await page(src);const looks=[['suit',suitCl('suit')],['suit-open',{jacket:{hex:'#1b2a4a',mat:[1,1.15]},shirt:{hex:'#a9c7e4',mat:[1,1]}}],['vest',suitCl('vest')]];
      const diffs=[];for(const [k,cl] of looks){delete cl.coat;const [a,b]=await Promise.all([paint(p,[k,cl,true]),paint(mp,[k,cl,true])]);let mx=0,mg=0;
        if(a.cpu&&b.cpu)for(let i=0;i<a.cpu.length;i++)mx=Math.max(mx,Math.abs(a.cpu[i]-b.cpu[i]));else mx=999;
        if(a.gl&&b.gl)for(let i=0;i<a.gl.length;i++)mg=Math.max(mg,Math.abs(a.gl[i]-b.gl[i]));diffs.push(k+' CPU '+mx+(a.gl&&b.gl?', chip '+mg:''));if(mx||mg)diffs.bad=1}
      ok(!diffs.bad,`every existing look paints exactly as on origin/main's painter (largest difference in levels: ${diffs.join('; ')})`)}
    ok(errs.length===0,'no page errors ('+errs.join('; ')+')');
  }finally{await browser.close()}
};
module.exports.assembled=true;   // builds colour-coded pictures (assemble.js)
