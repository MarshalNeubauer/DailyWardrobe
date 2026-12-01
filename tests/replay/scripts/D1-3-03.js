// D1-3-03: analysis-worker.js arriving empty (200) on the visit that installs the service worker is stored; an empty module worker
// loads and never answers, so the score card stays on "Ranking today's outfits…" and What to buy on "Planning…" (no timeout, no message).
// The fault stays on for the whole run here (the cached empty copy is what the page gets anyway once sw.js is in control).
const L = require('./_v3d1-lib.js');
L.run('d1-3-03', async (phones, info) => {
  L.F.clear(); L.F.set('analysis-worker.js', 'empty');
  const ph = await L.connected('d1-3-03', info); phones.push(ph);
  const inCache = await L.cached(ph, ['analysis-worker.js']);
  await ph.tap('#sbox .month-link, #sbox button, #sbox').catch(() => {}); await L.sleep(8000);
  const card = await ph.page.evaluate(() => (document.querySelector('#sbox') || {}).innerText.replace(/\s+/g, ' ').slice(0, 200));
  await ph.tap('#n-stats'); await L.sleep(1500); await ph.tap('#shop-btn'); await L.sleep(45000);
  const shop = await ph.page.evaluate(() => (document.querySelector('#shop-sheet') || {}).innerText.replace(/\s+/g, ' ').slice(0, 160));
  await ph.shot('D1-3-03');
  const ok = /Ranking today/.test(card) && /Planning your next six months/.test(shop);
  L.verdict(ok, { inCache, scoreCard: card, whatToBuyAfter45s: shop, toasts: await L.toasts(ph), err: (await L.errLog(ph)).slice(-3) });
});
