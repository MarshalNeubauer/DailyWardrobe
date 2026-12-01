// The run order that matters (A10, 2026-11-30). Every page file loads or the app doesn't start (all or nothing), and the order files run
// in follows the tags and the imports (tests/modload.test.js works it out and checks the page runs in it). Most of that order changes
// nothing; these listener orders do, and each is held by something named in the code, not by an accident of the imports:
// - window keydown: ui.js's two capture listeners (the close-up's and the layers' Tab and Escape), safety.js's, colpick.js's (the color
//   sheet's Escape), all capture, then kit.js's bubbling one: colpick.js imports ui.js, and kit.js's is a bubbling listener, which hears
//   a key after every capture listener on window whatever the order they were added in;
// - #today: today-picture.js's touch and click listeners (the picture's zoom and pan) before today-gestures.js's (day swipes, the month's
//   moves): today-gestures.js imports today-picture.js;
// - the document's visibilitychange, the window's pagehide and online: sync.js's come last (sync.js syncStart, start.js startUp's first
//   step, adds them after every file has run), so wardrobe.js's and cost.js's flushes, remind.js's copy and account.js's retried link
//   come before a sync, wardrobe.js's before cost.js's;
// - the page's load event: wardrobe.js's after-pull fixes (afterScripts) before calendar.js's;
// - 'invite-ended' (app.js inviteEnded): the Backup line (sync-status.js showSyncStatus), then the account box, both from account.js's
//   hook, in that order.
// Node: the import edges and the order worked out from the files. Chromium and WebKit: every addEventListener made while the app starts
// (an init script notes the file of each), and an ended invitation's two redraws in the order they land. Nothing leaves the machine.
const fs=require('fs'),path=require('path');
module.exports=async({ok,engines,url,ROOT})=>{
  const src=f=>fs.readFileSync(path.join(ROOT,f),'utf8');
  /* ---- the files ---- */
  const html=src('index.html').replace(/<!--[\s\S]*?-->/g,''),page=[...html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map(m=>m[1]);
  const acorn=require('acorn'),imps={};
  for(const f of page){const s=src(f);let a;try{a=acorn.parse(s,{ecmaVersion:'latest',sourceType:'module'})}catch(e){a=acorn.parse(s,{ecmaVersion:'latest',sourceType:'script'})}
    imps[f]=a.body.filter(n=>(n.type==='ImportDeclaration'||n.type==='ExportAllDeclaration'||n.type==='ExportNamedDeclaration')&&n.source).map(n=>path.posix.normalize(path.posix.join(path.posix.dirname(f),n.source.value)))}
  const order=[];{const seen=new Set(),v=f=>{if(seen.has(f)||!imps[f])return;seen.add(f);for(const t of imps[f])v(t);order.push(f)};page.forEach(v)}
  const before=(a,b)=>order.indexOf(a)>=0&&order.indexOf(a)<order.indexOf(b);
  ok(imps['colpick.js'].includes('ui.js')&&imps['today-gestures.js'].includes('today-picture.js')&&before('ui.js','colpick.js')&&before('today-picture.js','today-gestures.js'),
    'the orders that matter are import edges: colpick.js imports ui.js and today-gestures.js imports today-picture.js, so the imported file runs first');
  ok(/import \{showSyncStatus\} from '\.\/sync-status\.js';/.test(src('account.js'))&&/register\('account',\{'invite-ended':\(\)=>\{let err=null;try\{showSyncStatus\(\)\}catch\(e\)\{err=e\}acctEndedUI\(\);if\(err\)throw err\}\}\);/.test(src('account.js'))&&!/register\(/.test(src('sync-status.js')),
    'account.js\'s \'invite-ended\' hook draws the Backup line (sync-status.js showSyncStatus), then the account box; sync-status.js registers nothing of its own');
  {const sy=src('sync.js'),fn=acorn.parse(sy,{ecmaVersion:'latest',sourceType:'module'}).body.find(n=>n.type==='FunctionDeclaration'&&n.id.name==='syncStart'),body=fn?sy.slice(fn.start,fn.end):'';
    ok(!!fn&&/'visibilitychange'/.test(body)&&/'pagehide'/.test(body)&&/'online'/.test(body)&&/syncStart\(/.test(src('start.js')),'sync.js adds its visibilitychange, pagehide and online listeners in syncStart, which start.js startUp calls: after every file has run')}

  /* ---- on both engines: the listeners as the app starts ---- */
  const origin=new URL(url).origin;
  const INIT=()=>{const log=window.__lo=[],o=location.origin.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),re=new RegExp(o+'/([\\w./-]+\\.js):(\\d+)','g');
    const files=()=>[...String(new Error().stack||'').matchAll(re)].map(m=>m[1]);
    const desc=t=>t===window?'window':t===document?'document':t&&t.id?'#'+t.id:'';
    const ael=EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener=function(t,f,op){if(!window.appReady){const d=desc(this);
        if(d){const fs=files();let at=fs[0]||'';if(at==='app.js'&&t==='load'&&fs[1])at=fs[1];   // (app.js afterScripts: who asked)
          if(at)log.push({on:d+' '+t,at,cap:op===true||!!(op&&op.capture)})}}
      return ael.call(this,t,f,op)};
    try{localStorage.setItem('tour_seen','1')}catch(e){}};
  for(const [eng,launch] of engines){const T=eng+': ';let browser;
    try{browser=await launch()}catch(e){ok(false,T+`the browser starts (${e.message.split('\n')[0]})`);continue}
    try{const ctx=await browser.newContext({viewport:{width:402,height:874},serviceWorkers:'block'});
      await ctx.route(u=>!u.href.startsWith(origin)&&/^https?:/.test(u.href),r=>r.fulfill({status:503,headers:{'content-type':'application/json','access-control-allow-origin':'*'},body:'{"error":"server"}'}));
      await ctx.addInitScript(INIT);const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
      await p.goto(url);await p.waitForFunction(()=>window.appReady,null,{timeout:60000});
      const L=await p.evaluate(()=>window.__lo);
      const seq=(on,cap)=>L.filter(x=>x.on===on).map(x=>x.at+(cap&&x.cap?' (capture)':''));
      const kd=seq('window keydown',true).join(', ');
      ok(kd==='ui.js (capture), ui.js (capture), safety.js (capture), colpick.js (capture), kit.js',T+`window keydown: ui.js's two, safety.js's and colpick.js's capture listeners, in that order, then kit.js's bubbling one (${kd})`);
      const td=['touchstart','touchmove','touchend','click'].map(t=>t+': '+seq('#today '+t).join(' ')),tdOk=td.every(s=>/^\w+: today-picture\.js( today-gestures\.js)+$/.test(s));
      ok(tdOk,T+`#today: today-picture.js's touch and click listeners come before today-gestures.js's (${td.join('; ')})`);
      const vc=seq('document visibilitychange'),ph=seq('window pagehide'),on=seq('window online');
      const lastSync=l=>l.length>1&&l[l.length-1]==='sync.js'&&l.indexOf('sync.js')===l.length-1;
      ok(lastSync(vc)&&vc.indexOf('wardrobe.js')>=0&&vc.indexOf('wardrobe.js')<vc.indexOf('cost.js')&&vc.includes('remind.js')&&vc.includes('account.js'),
        T+`the document's visibilitychange: wardrobe.js's flush, cost.js's, account.js's and remind.js's come before sync.js's, which is last (${vc.join(' ')})`);
      ok(ph.join(' ')==='wardrobe.js cost.js sync.js'&&on.join(' ')==='account.js daysoff.js sync.js',T+`the window's pagehide (${ph.join(' ')}) and online (${on.join(' ')}): sync.js's last`);
      const ld=seq('window load');
      ok(ld.indexOf('wardrobe.js')>=0&&ld.indexOf('wardrobe.js')<ld.indexOf('calendar.js'),T+`the page's load event: wardrobe.js's after-pull fixes before calendar.js's (${ld.join(' ')})`);
      // an ended invitation: the Backup line is drawn before the account box (each prefilled, so each redraw is a change seen in order)
      const inv=await p.evaluate(async()=>{const tok='ro-test-token';localStorage.setItem('worker_url','https://ro.invalid');localStorage.setItem('app_token',tok);localStorage.removeItem('invite_ended');
        const s=document.querySelector('#sync-status'),b=document.querySelector('#acct-box');if(!s||!b)return {miss:true};
        s.textContent='ro-before';b.innerHTML='<p id="ro-mark">ro-before</p>';const seen=[];
        const mo=new MutationObserver(rs=>{for(const r of rs){const t=r.target.nodeType===1?r.target:r.target.parentNode;const w=t&&t.closest&&(t.closest('#sync-status')?'backup':t.closest('#acct-box')?'account':'');if(w&&!seen.includes(w))seen.push(w)}});
        mo.observe(document.body,{childList:true,subtree:true,characterData:true});
        const app=await import('./app.js');app.inviteEnded(tok);await new Promise(r=>setTimeout(r,50));mo.disconnect();
        const out={seen,line:s.textContent,box:!document.querySelector('#ro-mark')};
        for(const k of ['worker_url','app_token','invite_ended'])localStorage.removeItem(k);return out});
      ok(!inv.miss&&inv.seen.join()==='backup,account'&&/invitation has ended/.test(inv.line)&&inv.box,T+`an ended invitation (app.js inviteEnded): the Backup line is drawn, then the account box (${JSON.stringify(inv)})`);
      ok(!errs.length,T+`no page error (${errs.join(' | ')||'none'})`);
      await ctx.close()}
    finally{await browser.close()}}
};
