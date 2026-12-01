// D1-3-01: a page file that arrives as a 200 with the wrong body (an HTML error page for styles.css; empty mannequin.js,
// today-gestures.js) on the visit that installs the service worker is stored by sw.js's install and served for the whole version:
// with the server healthy again, a cold start is still unstyled / has no figure / no day swipe. No card, no retry, no err_log.
// Faults at the network level (the lib's fault server), on the first visit only; cleared before the sample is loaded.
const L = require('./_v3d1-lib.js');
async function stuck(phones, name, faults, check) {
  L.F.clear(); for (const [f, k] of faults) L.F.set(f, k);
  const ph = await L.phone(name); phones.push(ph);
  await ph.page.goto(L.FB + 'index.html'); const first = await L.ready(ph); await L.sleep(1500); await L.skipSetup(ph);
  const sw = await L.swOn(ph); const inCache = await L.cached(ph, faults.map(x => x[0]));
  L.F.clear();   // the server is healthy from here on
  await L.sample(ph);
  const start = await L.coldStart(ph); await L.sleep(3000);
  const r = { first, sw, inCache, coldStart: start, ...(await check(ph)), err: await L.errLog(ph), card: await ph.page.evaluate(() => !!document.querySelector('#start-fail')) };
  await ph.shot('D1-3-01-' + name); return r;
}
L.run('d1-3-01', async phones => {
  const a = await stuck(phones, 'css', [['styles.css', 'html']], async ph => ({ navPosition: await ph.page.evaluate(() => getComputedStyle(document.querySelector('nav')).position) }));
  const b = await stuck(phones, 'side', [['mannequin.js', 'empty'], ['today-gestures.js', 'empty']], async ph => {
    const mannequin = await ph.page.evaluate(() => typeof outfitMannequinSvg);
    const d0 = await ph.page.evaluate(() => document.querySelector('#today').innerText.slice(0, 40));
    await ph.swipe(330, 420, 60, 420, 250); await L.sleep(1000);
    const d1 = await ph.page.evaluate(() => document.querySelector('#today').innerText.slice(0, 40));
    return { mannequin, swipeChangedDay: d0 !== d1 } });
  const okA = a.inCache['styles.css'] < 500 && a.coldStart === 'ready' && a.navPosition !== 'fixed' && !a.card;
  const okB = b.inCache['mannequin.js'] === 0 && b.coldStart === 'ready' && b.mannequin === 'undefined' && !b.swipeChangedDay && !b.card;
  L.verdict(okA && okB, { stylesheetHtml: a, emptySideEffectFiles: b });
});
