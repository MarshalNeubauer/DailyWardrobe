// Theme button (2026-12-08, the owner: dark by default): no saved choice is Dark, whatever the device shows, from the first paint;
// a tap goes Dark → Light → the phone's own ('auto', saved as such) → Dark, each saved per device and said in a line; a saved
// 'light' or 'dark' from before is kept, and 'auto' follows the device both ways.
module.exports=async({ok,chromium,url})=>{
  const browser=await chromium.launch();
  const bg=p=>p.evaluate(()=>getComputedStyle(document.body).backgroundColor);
  const LIGHT='rgb(232, 235, 236)',DARK='rgb(13, 20, 27)';
  const saved=p=>p.evaluate(()=>localStorage.getItem('theme'));
  // a desktop browser set to light mode, no saved choice
  const ctx=await browser.newContext({colorScheme:'light'});const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  // the first paint: the head script has set dark before the stylesheet applies (checked as soon as the document is parsed)
  await p.goto(url,{waitUntil:'commit'});await p.waitForFunction(()=>document.body);
  ok(await p.evaluate(()=>document.documentElement.dataset.theme)==='dark','no saved choice: dark before first paint, on a light-mode device');
  await p.waitForFunction(()=>window.appReady);
  ok(await bg(p)===DARK&&(await p.textContent('#theme-btn'))==='☾'&&(await p.getAttribute('#theme-btn','aria-label'))==='Theme: dark'&&await saved(p)===null,'starts on Dark, nothing saved');
  await p.click('#theme-btn');ok(await bg(p)===LIGHT&&(await p.getAttribute('#theme-btn','aria-label'))==='Theme: light'&&await saved(p)==='light','first tap: Light, so the screen changes');
  ok(/Light theme\. Tap again for the phone’s own/.test(await p.textContent('#toast')),'and a line says so');
  await p.reload();await p.waitForFunction(()=>window.appReady);
  ok(await bg(p)===LIGHT&&await p.evaluate(()=>document.documentElement.dataset.theme)==='light','Light survives a reload');
  await p.click('#theme-btn');
  ok(await bg(p)===LIGHT&&await p.evaluate(()=>!document.documentElement.dataset.theme)&&await saved(p)==='auto'&&(await p.textContent('#theme-btn'))==='◐'&&(await p.getAttribute('#theme-btn','aria-label'))==='Theme: follows the phone','second tap: follows the phone (light here), saved as auto');
  ok(/follows the phone \(light now\)\. Tap again for dark/.test(await p.textContent('#toast')),'and its line names what the phone shows');
  await p.reload();await p.waitForFunction(()=>window.appReady);
  ok(await bg(p)===LIGHT&&await p.evaluate(()=>!document.documentElement.dataset.theme),'following the phone survives a reload');
  await p.click('#theme-btn');ok(await bg(p)===DARK&&await saved(p)==='dark'&&/Dark theme\. Tap again for light/.test(await p.textContent('#toast')),'third tap: back to Dark');
  await ctx.close();
  // a dark-mode device: no saved choice is dark; 'auto' follows it; Light overrides it
  for(const [scheme,stored,want,attr] of [['dark',null,DARK,'dark'],['dark','auto',DARK,''],['light','auto',LIGHT,''],['dark','light',LIGHT,'light'],['light','dark',DARK,'dark'],['light','bogus',DARK,'dark']]){
    const c=await browser.newContext({colorScheme:scheme});if(stored)await c.addInitScript(s=>{try{if(!sessionStorage.getItem('seeded')){localStorage.setItem('theme',s);sessionStorage.setItem('seeded','1')}}catch(e){}},stored);
    const q=await c.newPage();q.on('pageerror',e=>errs.push(e.message));await q.goto(url);await q.waitForFunction(()=>window.appReady);
    ok(await bg(q)===want&&await q.evaluate(()=>document.documentElement.dataset.theme||'')===attr,`${scheme} device, saved ${stored}: ${want===DARK?'dark':'light'}`);
    await c.close();
  }
  ok(errs.length===0,'no page errors');
  await browser.close();
};
