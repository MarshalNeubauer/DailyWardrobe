// The pages' layout and the wardrobe grid.
// Joined by feature from 2 files (Round B, 2026-11-17: the code review's CR-10-14); each part below is one old file, its checks unchanged.

/* ---- was tests/uipages.test.js ---- */
// The pages other than Today share one design: page headers, 44px buttons and inputs, bordered cards; Settings is a full-screen
// page of categories that unfold (each with a one-line summary), opened at a category by openSettings('<key>'), closed by Done.
// Wardrobe boxes are one tap target with no buttons on them (Delete lives inside the open item). Nothing scrolls sideways.
const uipages=async({ok,chromium,url,WARDROBES,settle})=>{
  const browser=await chromium.launch();
  try{
    const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
    await p.goto(url);await p.waitForFunction(()=>window.appReady);await p.evaluate(()=>{HOOK.CK_OPEN['*']=true});
    await p.evaluate(`(()=>{const W=${WARDROBES};HOOK.items=W.realistic;HOOK.settings.workdays=[1,2,3,4,5];HOOK.settings.blazerDays=[4];HOOK.TODAY_OVERRIDE='2026-11-11T12:00:00';HOOK.cache={};HOOK.sel=new Date(2026,10,11);HOOK.view={y:2026,m:10};HOOK.flt='all'})()`);
    // ---- Settings
    await p.evaluate(()=>HOOK.openSettings());
    const s0=await p.evaluate(()=>{const m=document.querySelector('#settings-modal').getBoundingClientRect(),cats=[...document.querySelectorAll('#settings-modal .scat')];
      return {full:m.width>=389&&m.height>=843,cats:cats.map(c=>c.id),open:cats.filter(c=>c.classList.contains('open')).length,sums:cats.map(c=>c.querySelector('.mltxt small').textContent),
        stats:!document.querySelector('#settings-modal #stats-btn')&&!!document.querySelector('#settings-modal #pack-btn'),done:(document.querySelector('.shead .sdone')||{}).textContent,
        panel:document.querySelector('#sp-schedule').getBoundingClientRect().height}});
    ok(s0.full,'Settings fills the phone screen');
    ok(s0.cats.join()==='sc-laundry,sc-schedule,sc-daysoff,sc-calendar,sc-weather,sc-care,sc-photos,sc-tagging,sc-backup,sc-connection,sc-privacy,sc-about'&&s0.open===0&&s0.panel<1,'twelve categories (Laundry & cleaning first, Calendar after Days off, Privacy before About), all folded when Settings opens');
    ok(s0.sums.every(t=>t.length>4)&&/Mon–Fri · blazers Thu/.test(s0.sums[1]),`each category shows a one-line summary (${s0.sums[1]})`);
    ok(s0.stats&&s0.done==='Done','the page links at the top (Insights is a tab now), and Done in the header');
    await p.click('#sc-schedule .scat-head');await settle(p,600);
    const s1=await p.evaluate(()=>({open:document.querySelector('#sc-schedule').classList.contains('open'),exp:document.querySelector('#sc-schedule .scat-head').getAttribute('aria-expanded'),h:document.querySelector('#sp-schedule').getBoundingClientRect().height}));
    ok(s1.open&&s1.exp==='true'&&s1.h>200,'tapping a category unfolds it');
    await p.click('#cfg-workdays .dtog:has-text("Sat")');
    ok(/Mon–Sat/.test(await p.textContent('#sum-schedule')),'its summary follows a change made inside it');
    await p.click('#cfg-workdays .dtog:has-text("Sat")');
    await p.click('#sc-schedule .scat-head');await settle(p,600);
    ok(await p.evaluate(()=>!document.querySelector('#sc-schedule').classList.contains('open')),'tapping it again folds it');
    await p.evaluate(()=>{HOOK.closeSettings();HOOK.openSettings('weather')});await settle(p,300);
    const w=await p.evaluate(()=>({open:[...document.querySelectorAll('#settings-modal .scat.open')].map(c=>c.id),top:document.querySelector('#sc-weather').getBoundingClientRect().top}));
    ok(w.open.join()==='sc-weather'&&w.top<200,`openSettings('weather') opens just Weather, scrolled into view (top ${Math.round(w.top)}px)`);
    await p.evaluate(()=>HOOK.openSettings('connection'));await p.click('#conn-own button');await p.fill('#cfg-url','https://new.example.dev/');await p.click('.shead .sdone');
    ok(await p.evaluate(()=>localStorage.getItem('worker_url')==='https://new.example.dev/'&&!HOOK.settingsOpen()),'Done saves the connection and closes Settings');
    // ---- Wardrobe
    await p.evaluate(()=>HOOK.show('wardrobe'));
    const wd=await p.evaluate(()=>({head:document.querySelector('#wardrobe h2.vh').textContent,count:document.querySelector('#wardrobe #wcount.vh').textContent,phead:!!document.querySelector('#wardrobe .phead'),
      btns:document.querySelectorAll('#wardrobe .grid .gi .btns').length,tiles:document.querySelectorAll('#wardrobe .grid .giopen').length,type:(document.querySelector('.gimeta .gtype')||{}).textContent}));
    ok(wd.head==='Wardrobe'&&/^\d+ items$/.test(wd.count)&&!wd.phead&&wd.btns===0&&wd.tiles>10&&wd.type,'Wardrobe: no header row (its title and item count are for screen readers); each box is the item, with no Edit/Delete buttons on it');
    const id=await p.evaluate(()=>document.querySelector('#wardrobe .gi').id.slice(3));
    await p.click(`#gi-${id} .giopen`);await settle(p,600);
    // (the checklist redesign, 2026-11-16: the sheet's cards are now sections that fold, with a 62 px header; tests open them all)
    const op=await p.evaluate(()=>{const v=document.querySelector('#item-view'),r=v.getBoundingClientRect(),h=[...v.querySelectorAll('.cks .ckt b')].map(x=>x.textContent),del=v.querySelector('.ivin > :last-child button');
      return {full:v.classList.contains('on')&&r.width>=389&&r.top>0&&r.top<=40&&r.bottom>=843,h,del:del.textContent+(del.classList.contains('danger')?'!':''),rot:v.querySelector('.ivrot .rotbtn').textContent,
        bar:[...v.querySelectorAll('.ivbar button')].map(b=>b.textContent.trim()||b.getAttribute('aria-label')).join('|'),
        btn:[...new Set([...v.querySelectorAll('button:not(.shbtn):not(.chipbtn):not(.wbstcard):not(.ptbtn):not(.ckh):not(.cmplv),.btn:not(.ptbtn)')].filter(b=>b.offsetParent).map(b=>Math.round(b.getBoundingClientRect().height)))],
        ckh:[...new Set([...v.querySelectorAll('.ckh')].map(b=>Math.round(b.getBoundingClientRect().height)))],
        pt:[...new Set([...v.querySelectorAll('.ptbtn')].map(b=>Math.round(b.getBoundingClientRect().height)))],
        inp:[...new Set([...v.querySelectorAll('select,input[type=text],input[type=date]')].map(b=>Math.round(b.getBoundingClientRect().height)))],over:v.querySelector('#ivbody').scrollWidth-v.querySelector('#ivbody').clientWidth}});
    ok(op.full&&/^(Look & compare\|)?(Color\|)?(Pattern\|)?(Material\|)?Details\|Planning & care\|Name & notes\|Pictures$/.test(op.h.join('|')),`an item opens in a sheet over the Wardrobe, the full width and nearly the full height, with its sections (a fabric's Look & compare first) (${op.h.join('|')})`);
    ok(op.ckh.length===1&&op.ckh[0]>=44,`the sections' headers are one size, 44 px or taller (${op.ckh})`);
    ok(op.rot==='Take out of rotation'&&op.del==='Delete item!','Take out of rotation in its card; Delete (marked as destructive) alone at the very end');
    ok(op.bar==='Previous item|Done|Next item','a bar at the bottom of the sheet has Done between previous and next');
    ok(op.btn.join()==='44'&&op.inp.join()==='44'&&op.over<=0,`the item sheet uses the same 44px buttons and dropdowns and doesn't scroll sideways (${op.btn} / ${op.inp})`);
    ok(op.pt.length===1&&op.pt[0]===58,`the photo tools under the pictures are one size, 58px tall (icon over label) (${op.pt})`);
    // ---- Add
    await p.evaluate(()=>{HOOK.closeItem();HOOK.show('add')});await settle(p,400);
    const ad=await p.evaluate(()=>({head:document.querySelector('#add .phead h2').textContent,picks:[...document.querySelectorAll('#add .addpick label')].map(l=>l.querySelector('span').textContent),
      more:!!document.querySelector('#add .addmore #photo-url')&&!!document.querySelector('#add .addmore .addrow')}));
    ok(ad.head==='Add to wardrobe'&&ad.picks.join()==='One item,Several items'&&ad.more,'Add: a page header, the two ways in, and the other ways in one card');
    await p.evaluate(()=>{HOOK.addManual();HOOK.setq(0,'type','suit')});
    const lab=await p.evaluate(()=>[...document.querySelectorAll('#nps-q .card .ckb>label')].map(l=>l.firstChild.textContent.trim()).slice(0,4).join(','));
    ok(lab==='Type,Color,Second color,Third color','the item card and the Wardrobe editor use the same labels');
    ok(await p.evaluate(()=>[...document.querySelectorAll('#nps-q select')].every(s=>[...s.options].every(o=>!/^[a-z]/.test(o.textContent)))),'dropdown choices start with a capital');
    // ---- one size for controls, one style for page titles
    const sz=await p.evaluate(async()=>{const out={btn:new Set(),inp:new Set()},take=root=>{for(const b of root.querySelectorAll('button:not(.giopen):not(.chip):not(.chipbtn):not(.linkbtn):not(.dtog):not(.addrow):not(.addlong):not(.pback):not(.fchip button):not(.month-link):not(.slink):not(.adv-head):not(.wbstcard):not(.ckh):not(.ckpt):not(.ckreadadd):not(.cmplv)'))if(b.offsetParent)out.btn.add(Math.round(b.getBoundingClientRect().height));
        for(const i of root.querySelectorAll('select,input[type=text],input[type=url],input[type=date]'))if(i.offsetParent)out.inp.add(Math.round(i.getBoundingClientRect().height))};
      take(document.querySelector('#add'));HOOK.openSettings();for(const k of HOOK.SET_CATS)HOOK.setCatOpen(k,true,true);take(document.querySelector('#settings-modal'));HOOK.closeSettings();
      const titles=[];for(const s of ['add']){HOOK.show(s);titles.push(getComputedStyle(document.querySelector(`#${s} .phead h2`)).fontSize)}HOOK.openStats();titles.push(getComputedStyle(document.querySelector('#stats .phead h2')).fontSize);
      return {btn:[...out.btn],inp:[...out.inp],titles}});
    ok(sz.btn.every(h=>h===44),`buttons are 44px tall on Add and in Settings (${sz.btn})`);
    // ("Add without a photo" is a two-line row like the tiles: at least 44 px)
    ok(await p.evaluate(()=>{HOOK.show('add');const b=document.querySelector('#add-manual');return !!b&&b.getBoundingClientRect().height>=44}),'the long "Add without a photo" button is at least 44 px tall');
    ok(sz.inp.every(h=>h===44),`inputs and dropdowns are 44px too, so a button beside one lines up (${sz.inp})`);
    ok(new Set(sz.titles).size===1&&sz.titles[0]==='22px','Add and Stats share one page title style');
    // ---- nothing scrolls sideways, on a small phone and on the Duo
    for(const w of [320,466,626]){await p.setViewportSize({width:w,height:800});
      const over=await p.evaluate(async()=>{const r={};for(const s of ['wardrobe','add']){HOOK.show(s);await new Promise(x=>setTimeout(x,50));r[s]=document.documentElement.scrollWidth-innerWidth}
        HOOK.openSettings();for(const k of HOOK.SET_CATS)HOOK.setCatOpen(k,true,true);const m=document.querySelector('#settings-modal');r.settings=m.scrollWidth-m.clientWidth;HOOK.closeSettings();return r});
      ok(Object.values(over).every(v=>v<=0),`${w}px wide: no page scrolls sideways (${JSON.stringify(over)})`)}
    ok(errs.length===0,'no page errors ('+errs.join('; ')+')');
    await ctx.close();
  }finally{await browser.close()}
};

/* ---- was tests/wardgrid.test.js ---- */
// The Wardrobe's boxes fit the screen (30 of them: most are off screen, where the placeholder size applies) (2026-11-14: `contain-intrinsic-size:auto 230px` on .gi held every box at least 230 px wide, so two
// columns ran off a phone's screen and the Wardrobe looked zoomed in; the page itself didn't scroll sideways, so the page checks missed it)
const wardgrid=async({ok,chromium,url})=>{
  const browser=await chromium.launch();
  try{for(const w of [320,390,412,540]){
    const p=await browser.newPage({viewport:{width:w,height:800}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
    await p.goto(url);await p.waitForFunction(()=>window.appReady);
    const r=await p.evaluate(async()=>{const c=document.createElement('canvas');c.width=800;c.height=600;const g=c.getContext('2d');g.fillStyle='#777';g.fillRect(0,0,800,600);const ph=c.toDataURL('image/jpeg',.7);
      for(let k=0;k<30;k++){const it={id:'w'+k,type:k%2?'suit':'shirt',primaryColor:'grey',pattern:'solid',photo:ph,name:'A long name for a piece of clothing number '+k,added:Date.now()};await HOOK.put(it);HOOK.items.push(it)}
      HOOK.show('wardrobe');await new Promise(r=>setTimeout(r,400));const grid=document.querySelector('#wardrobe .grid').getBoundingClientRect();
      const boxes=[...document.querySelectorAll('#wardrobe .gi')].map(e=>e.getBoundingClientRect());
      return {n:boxes.length,gridR:Math.round(grid.right),maxR:Math.round(Math.max(...boxes.map(b=>b.right))),cols:new Set(boxes.map(b=>Math.round(b.left))).size}});
    ok(r.n===30&&r.maxR<=r.gridR+1&&r.cols>=2&&errs.length===0,`at ${w} px the Wardrobe's boxes fit inside the grid, ${r.cols} across (rightmost ${r.maxR}, grid ${r.gridR})`);
    await p.close()}
  }finally{await browser.close()}
};

// the parts run one after another; one that throws is reported and the rest still run (each was its own file)
module.exports=async t=>{for(const [name,part] of [['uipages',uipages],['wardgrid',wardgrid]]){try{await part(t)}catch(e){t.ok(false,`threw (${name}): ${e.message}`)}}};
