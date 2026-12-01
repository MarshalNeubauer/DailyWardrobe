// D1-4-04: sample wardrobe, keep only the tan windowpane blazer ("Keep it as mine"), then "Remove the sample": Today showed the
// empty-wardrobe checklist AND a pressed "✓ Wore" for a one-piece outfit, and the week's days were locked with only the blazer.
// today.js wornPill, locks.js lockUpcoming. Lab on port 9640, fresh profile verify4-d04.
const L = require('./_v4d1-lib.js');
L.run(9640, 'd04', async (phones, info) => {
  const ph = await L.phone('d04'); phones.push(ph);
  await ph.page.goto(info.APP); await ph.ready(); await L.sleep(2500);
  if (!await L.setupToEnd(ph)) throw new Error('setup did not reach All set');
  await L.sample(ph);
  await L.tapEl(ph, ph.page.locator('#n-wardrobe')); await L.sleep(900);
  const card = ph.page.locator('#wardrobe .giopen').filter({ hasText: /Tan windowpane/ }).first();
  for (let i = 0; i < 3 && !await L.vis(ph, '#iv-keep'); i++) { await L.tapEl(ph, card); await L.sleep(1300) }   // a first tap right after loading can be missed (tester's note)
  await L.tapEl(ph, ph.page.locator('#iv-keep')); await L.sleep(600);
  await L.tapText(ph, /^Done$/, '#item-view'); await L.sleep(800);
  await L.tapEl(ph, ph.page.locator('#n-today')); await L.sleep(1200);
  await L.tapText(ph, /Remove the sample/, '#kit-sample'); await L.sleep(600);
  await L.tapEl(ph, ph.page.locator('#ask-ok')); await L.sleep(4000);
  const td = await L.text(ph, '#today');
  const st = await ph.page.evaluate(async () => {
    const items = HOOK.items.map(i => i.type + ':' + (i.sample ? 'sample' : 'own'));
    const pill = document.querySelector('#wpill'); const pic = document.querySelector('#mannequin-container img, #mannequin-container svg');
    const recs = Object.entries(HOOK.dayRecs || {}).filter(([, r]) => r && r.lock).map(([k, r]) => ({ k, lock: Object.entries(r.lock).filter(([, v]) => v).map(([s]) => s) }));
    return { items, pill: pill ? pill.innerText + ' pressed=' + pill.getAttribute('aria-pressed') : null, picture: !!pic && pic.getBoundingClientRect().height > 50, locks: recs }
  });
  await ph.shot('repro-D04', true).catch(() => {});
  const ev = { ...st, checklist: (td.match(/Get your first outfit[^.]*/) || [''])[0].slice(0, 80), pieces: (td.match(/\b1 piece\b[^›]{0,30}/) || [''])[0] };
  if (st.items.length !== 1 || !ev.checklist) throw new Error('not one kept piece under the checklist: ' + JSON.stringify(ev));
  L.verdict(/Wore pressed=true/.test(st.pill || '') || st.locks.some(l => l.lock.join() === 'top'), ev);
});
