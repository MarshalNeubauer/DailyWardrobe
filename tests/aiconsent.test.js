// The AI-sharing consent (option B, the owner's pick): before the first photo goes anywhere a full sheet says who gets what
// (Anthropic reads photos, close-ups and descriptions; OpenAI only on Generate item pictures; your backup; no ads, no tracking) with
// Allow / Not now; Settings → Privacy has a switch for each. Nothing reaches the reading (POST /, /tag-many, /pattern, /describe) or
// the item pictures (/render) without its consent: app.js aiGate at each sending point, and the fetch hook as the backstop.
// Chromium and WebKit, starting with nothing answered (module.exports.aiConsent: tests/run.js leaves AI_TEST_OK out).
const HOST='https://w.test/';
const AI_PATHS=['/','/tag-many','/pattern','/describe','/render'];
const pic=(w,h,col)=>`(async()=>{const c=document.createElement('canvas');c.width=${w};c.height=${h};const x=c.getContext('2d');x.fillStyle='${col||'#203050'}';x.fillRect(0,0,${w},${h});return new File([await new Promise(r=>c.toBlob(r,'image/jpeg',.9))],'p.jpg',{type:'image/jpeg'})})()`;
module.exports=async({ok,engines,url})=>{
  for(const [eng,launch] of engines){let browser;
    try{browser=await launch()}catch(e){ok(false,`${eng}: the browser starts (${e.message.split('\n')[0]})`);continue}
    try{await run(eng,browser,{ok,url})}finally{await browser.close()}}
};
module.exports.aiConsent=true;
async function run(eng,browser,{ok,url}){
  const T=eng+': ';const sent=[];
  const route=async r=>{const q=r.request(),u=new URL(q.url()),cors={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
    if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
    if(q.method()==='POST'&&AI_PATHS.includes(u.pathname)){sent.push(u.pathname);
      const body=u.pathname==='/'?{type:'shirt',primaryColor:'white',secondaryColor:'none',tertiaryColor:'none',pattern:'solid'}:{};
      return r.fulfill({status:200,contentType:'application/json',headers:cors,body:JSON.stringify(body)}).catch(()=>{})}
    if(/list=1/.test(u.search))return r.fulfill({status:200,contentType:'application/json',headers:cors,body:'{"keys":[]}'});
    return r.fulfill({status:503,contentType:'application/json',headers:cors,body:'{"error":"off"}'})};
  const open=async(seed)=>{const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,locale:'en-US'});await ctx.route(HOST+'**',route);
    await ctx.addInitScript(()=>{localStorage.setItem('tour_seen','1')});
    const p=await ctx.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));p.setDefaultTimeout(8000);
    await p.goto(url);await p.waitForFunction(()=>window.appReady);
    await p.evaluate(([h,s])=>{localStorage.setItem('worker_url',h);localStorage.setItem('app_token','t');if(s)localStorage.setItem('wipe_seen','1')},[HOST,!!seed]);
    await p.reload();await p.waitForFunction(()=>window.appReady);
    await p.evaluate(()=>{if(document.querySelector('#setup.on'))HOOK.setupClose();HOOK.openAdd()});
    return {ctx,p,errs}};
  const keys=p=>p.evaluate(()=>[localStorage.getItem('ai_read'),localStorage.getItem('ai_pics')].join());
  const direct=(p,path)=>p.evaluate(([h,pa])=>fetch(h+pa.slice(1),{method:'POST',body:'{}'}).then(()=>'sent',e=>e&&e.dwConsent?'refused':'error: '+e),[HOST,path]);

  // ---- a new phone: the sheet comes at the first photo, and nothing is sent while it is up
  let {ctx,p,errs}=await open(false);
  ok(await keys(p)===',',T+'nothing is answered on a new phone');
  await p.evaluate(`window.__add=(async()=>{HOOK.queue=[];await HOOK.addFiles([await ${pic(400,400,'#f4f1ea')}])})();0`);   // (;0: evaluate would wait for the photo, which waits for the sheet's answer)
  await p.waitForSelector('#aic-sheet.on');await p.waitForTimeout(300);
  ok(sent.length===0,T+`the first photo opens the sheet and nothing is sent before the answer (${sent.join()})`);
  const sheet=await p.evaluate(()=>({h:document.querySelector('#aic-title').textContent,t:document.querySelector('#aic-sheet').textContent,role:document.querySelector('#aic-sheet').getAttribute('role'),
    allow:document.querySelector('#aic-allow').textContent.trim(),not:document.querySelector('#aic-not').textContent.trim()}));
  ok(sheet.h==='Let AI read your photos?'&&sheet.role==='dialog',T+`the sheet is a dialog headed "Let AI read your photos?" (${sheet.h})`);
  ok(/Anthropic/.test(sheet.t)&&/OpenAI/.test(sheet.t)&&/Generate item pictures/.test(sheet.t)&&/backup/i.test(sheet.t)&&/No ads, no tracking/.test(sheet.t),T+'it says who gets what: Anthropic, OpenAI only on Generate item pictures, your backup, and no ads, no tracking');
  ok(!/Claude|worker|Cloudflare|\bKV\b|token|\bAPI\b/i.test(sheet.t),T+'the sheet names no product, server part or technical word');
  ok(sheet.allow==='Allow'&&sheet.not==='Not now',T+`it offers Allow / Not now (${sheet.allow} / ${sheet.not})`);
  // Not now: a card to fill in by hand, nothing sent, both switches off
  await p.click('#aic-not');await p.evaluate(()=>window.__add);await p.waitForTimeout(300);
  let s=await p.evaluate(()=>({on:!!document.querySelector('#aic-sheet.on'),ask:!!document.querySelector('#queue .typeask select'),need:HOOK.needType(HOOK.queue[0]),ai:document.querySelector('#queue').textContent.includes('Not tagged by AI')}));
  ok(!s.on&&s.ask&&s.need&&sent.length===0,T+`Not now closes the sheet and the photo becomes a card to fill in by hand, nothing sent (${JSON.stringify(s)}, ${sent.join()})`);
  ok(await keys(p)==='0,0',T+'Not now turns both off');
  for(const path of AI_PATHS)ok(await direct(p,path)==='refused',T+`with both off a POST ${path} never leaves the phone`);
  ok(sent.length===0&&!(await p.evaluate(()=>!!document.querySelector('#aic-sheet.on'))),T+'and no sheet opens again once answered');
  ok(await p.evaluate(()=>/Photo reading is off/.test(document.querySelector('#add').textContent)),T+'Add says photo reading is off');

  // ---- Settings → Privacy: one switch each
  await p.evaluate(()=>HOOK.openSettings());await p.waitForTimeout(300);
  await p.click('#sc-privacy [data-act="catTap"]');await p.waitForTimeout(600);
  s=await p.evaluate(()=>({read:document.querySelector('#priv-read').getAttribute('aria-checked')||String(document.querySelector('#priv-read').checked),pics:document.querySelector('#priv-pics').getAttribute('aria-checked')||String(document.querySelector('#priv-pics').checked),
    t:document.querySelector('#sp-privacy').textContent,sum:document.querySelector('#sum-privacy').textContent,itempic:(b=>!b||!!b.closest('.sgroup').hidden)(document.querySelector('#itempic-btn'))}));
  ok(s.read==='false'&&s.pics==='false',T+`Settings → Privacy shows both switches off (${s.read}, ${s.pics})`);
  ok(/Anthropic/.test(s.t)&&/OpenAI/.test(s.t)&&/Privacy policy/.test(s.t)&&/Anthropic off/.test(s.sum),T+`it names Anthropic and OpenAI and links the privacy policy (${s.sum})`);
  ok(s.itempic,T+'with item pictures off, Generate item pictures is hidden');
  await p.click('#priv-read');await p.waitForTimeout(200);
  ok(await keys(p)==='1,0',T+'turning on photo reading leaves item pictures off');
  ok(await direct(p,'/render')==='refused'&&!sent.includes('/render'),T+'item pictures stay blocked while their switch is off');
  ok(await direct(p,'/describe')==='sent'&&sent.includes('/describe'),T+'reading now goes out');
  await p.click('#priv-pics');await p.waitForTimeout(200);
  ok(await keys(p)==='1,1'&&await direct(p,'/render')==='sent',T+'turning on item pictures lets them go out');
  ok(await p.evaluate(()=>{HOOK.renderSettingsExtras();const b=document.querySelector('#itempic-btn');return !b||!b.closest('.sgroup').hidden}),T+'and Generate item pictures shows again');
  await p.click('#priv-read');await p.waitForTimeout(200);sent.length=0;
  ok(await keys(p)==='0,1'&&await direct(p,'/')==='refused'&&await direct(p,'/tag-many')==='refused'&&await direct(p,'/pattern')==='refused'&&sent.length===0,T+'photo reading off again blocks every reading, item pictures still on');
  await p.evaluate(()=>HOOK.closeSettings());
  ok(errs.length===0,T+'no page errors ('+errs.join('; ')+')');
  await ctx.close();

  // ---- an existing user (a wardrobe, nothing answered): asked once at the next photo; Allow sends it
  sent.length=0;({ctx,p,errs}=await open(true));
  await p.evaluate(()=>{HOOK.items=[{id:'t1',type:'tie',primaryColor:'navy',pattern:'solid'}]});
  await p.evaluate(h=>{window.__d=fetch(h+'render',{method:'POST',body:'{}'}).then(()=>'sent',e=>e&&e.dwConsent?'refused':'error: '+e)},HOST);
  ok(await p.waitForSelector('#aic-sheet.on').then(()=>true,()=>false),T+'a request with nothing answered opens the sheet (the fetch hook asks too)');
  await p.keyboard.press('Escape');await p.waitForTimeout(400);
  ok(await p.evaluate(()=>window.__d)==='refused'&&await keys(p)===','&&sent.length===0,T+'closing the sheet without an answer stores nothing and sends nothing');
  await p.evaluate(`window.__add=(async()=>{HOOK.queue=[];await HOOK.addFiles([await ${pic(400,400,'#f4f1ea')}])})();0`);   // (;0: evaluate would wait for the photo, which waits for the sheet's answer)
  await p.waitForSelector('#aic-sheet.on');ok(sent.length===0,T+'the next photo asks again before anything is sent');
  await p.click('#aic-allow');await p.evaluate(()=>window.__add);
  await p.waitForFunction(()=>HOOK.queue[0]&&HOOK.queue[0].type==='shirt'&&!HOOK.queue[0].tagging).catch(()=>{});
  s=await p.evaluate(()=>({type:HOOK.queue[0]&&HOOK.queue[0].type,auto:document.querySelector('#queue').textContent.includes('Tagged automatically')}));
  ok(sent.filter(x=>x==='/').length===1&&s.type==='shirt'&&s.auto,T+`Allow sends the photo once and the card is filled in (${sent.join()}, ${JSON.stringify(s)})`);
  ok(await keys(p)==='1,1',T+'Allow turns both on');
  ok(errs.length===0,T+'no page errors ('+errs.join('; ')+')');
  await ctx.close();
}
