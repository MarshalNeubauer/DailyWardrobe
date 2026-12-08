// The iPhone Duo's side safe areas (App Store run N12, 2026-12-08). Its outer display keeps the status bar and camera in a column on
// the right: 466x678 with insets top 0, right 84, bottom 34, left 0 in WKWebView (measured in Xcode 27's iPhone Duo simulator,
// ios.yml smoke-duo). Playwright has no safe areas, so styles.css is served with env(safe-area-inset-*) read from variables the test
// sets. On portrait and near-square screens the content column, the sheets and the centered panels stay clear of a side inset;
// with no side inset (every other iPhone upright) and on a landscape iPhone (its notch insets on both sides) nothing moves.
// Fold and unfold are viewport changes: the state stays. Chromium and WebKit.
const fs=require('fs'),path=require('path');
const ENV=/env\(\s*safe-area-inset-(top|right|bottom|left)\s*(?:,[^()]*)?\)/g;
module.exports=async({ok,engines,url,settle,ROOT})=>{
  const css=fs.readFileSync(path.join(ROOT,'styles.css'),'utf8').replace(ENV,(m,s)=>`var(--t-${s},0px)`);
  for(const [eng,launch] of engines){const browser=await launch();
    try{const ctx=await browser.newContext({viewport:{width:466,height:678},isMobile:true,hasTouch:true});
      await ctx.route(/\/styles\.css(\?|$)/,r=>r.fulfill({status:200,headers:{'content-type':'text/css'},body:css}));
      const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
      await p.goto(url);await p.waitForFunction(()=>window.appReady);
      await p.evaluate(()=>{let k=0;const I=(type,primaryColor,x={})=>({id:type+(k++),type,primaryColor,pattern:'solid',...x});
        HOOK.items=[I('suit','navy'),I('suit','grey'),I('shirt','white'),I('shirt','lightblue'),I('tie','burgundy'),I('tie','navy'),I('shoes','black',{leather:'calf'}),I('belt','black',{leather:'calf',metal:'silver'}),I('socks','navy')];
        HOOK.settings.workdays=[0,1,2,3,4];HOOK.dayRecs={};HOOK.cache={};HOOK.show('today')});await settle(p,400);
      const ins=v=>p.evaluate(v=>{const s=document.documentElement.style;['top','right','bottom','left'].forEach((k,i)=>s.setProperty('--t-'+k,v[i]+'px'))},v);
      const look=()=>p.evaluate(()=>{const b=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();return {l:r.left,r:r.right,t:r.top,b:r.bottom,w:r.width}};
        const m=getComputedStyle(document.querySelector('main'));return {W:innerWidth,H:innerHeight,padL:parseFloat(m.paddingLeft),padR:parseFloat(m.paddingRight),
          iv:b('#item-view'),pick:b('#pick-sheet'),ask:b('#ask-sheet'),set:b('#settings-modal'),toast:getComputedStyle(document.querySelector('#toast')).left,side:document.documentElement.scrollWidth>innerWidth+1}});
      // the outer display: everything clear of the 84 px column
      await ins([0,84,34,0]);await settle(p,200);
      let r=await look();ok(r.padR===84&&r.padL===16,`${eng} outer 466x678, right inset 84: the content column pads 84 on the right, 16 on the left (${r.padR}/${r.padL})`);
      ok(!r.side,`${eng} outer: nothing scrolls sideways`);
      await p.evaluate(()=>HOOK.openItem(HOOK.items[0].id));await settle(p,500);r=await look();
      ok(r.iv&&r.iv.l>=0&&r.iv.r<=382.5,`${eng} outer: the item sheet stays left of the column (${r.iv&&Math.round(r.iv.l)}..${r.iv&&Math.round(r.iv.r)})`);
      // unfold with the sheet open: the same sheet, centered in the wider screen, nothing reloaded
      await p.evaluate(()=>{window.__kept=1});await ins([0,0,0,0]);await p.setViewportSize({width:669,height:951});await settle(p,500);r=await look();
      const kept=await p.evaluate(()=>window.__kept===1&&document.body.classList.contains('iv-on'));
      ok(kept&&r.iv&&r.iv.l>=0&&r.iv.r<=669.5&&r.iv.b<=951.5,`${eng} unfolded 669x951: no reload, the item sheet still open and inside the screen (${r.iv&&Math.round(r.iv.l)}..${r.iv&&Math.round(r.iv.r)})`);
      ok(r.padR===16&&!r.side,`${eng} unfolded: the column pads 16 again and nothing scrolls sideways`);
      // fold again: back clear of the column
      await ins([0,84,34,0]);await p.setViewportSize({width:466,height:678});await settle(p,500);r=await look();
      ok(r.iv&&r.iv.r<=382.5&&r.padR===84,`${eng} folded again: the sheet and the column clear the inset (${r.iv&&Math.round(r.iv.r)}, ${r.padR})`);
      await p.evaluate(()=>HOOK.closeItem());await settle(p,400);
      await p.evaluate(()=>{HOOK.openPicker('shirt')});await settle(p,500);r=await look();
      ok(!r.pick||r.pick.r<=382.5,`${eng} outer: the picker sheet stays left of the column (${r.pick?Math.round(r.pick.r):'not open'})`);
      await p.evaluate(()=>HOOK.closePicker());await settle(p,300);
      // the inner display in landscape with a side inset (not measured; any side): a centered panel moves clear of it
      await ins([0,60,0,0]);await p.setViewportSize({width:951,height:669});await p.evaluate(()=>HOOK.openSettings());await settle(p,500);r=await look();
      ok(r.set&&r.set.r<=891.5&&r.set.l>=0,`${eng} 951x669 with a 60 px right inset: Settings' panel stays clear (${r.set&&Math.round(r.set.l)}..${r.set&&Math.round(r.set.r)})`);
      await p.evaluate(()=>HOOK.closeSettings());await settle(p,300);
      // other iPhones: upright with no side inset, and landscape with the notch's insets on both sides, keep their layout
      await ins([62,0,34,0]);await p.setViewportSize({width:402,height:874});await settle(p,300);r=await look();
      ok(r.padR===16&&r.padL===16&&r.toast==='201px',`${eng} iPhone 17 Pro upright: the column pads 16/16 and the toast stays centered (${r.toast})`);
      await ins([0,62,21,62]);await p.setViewportSize({width:874,height:402});await settle(p,300);r=await look();
      ok(r.padR===16&&r.padL===16,`${eng} iPhone 17 Pro landscape: unchanged, the column pads 16/16 (${r.padL}/${r.padR})`);
      ok(errs.length===0,`${eng} no page errors (${errs.slice(0,3).join('; ')})`);await ctx.close()}
    finally{await browser.close()}}};
