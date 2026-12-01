// D1-3-04: first visit (no service worker), today.js stalls (the server holds it 100 s, once): header and tab bar over an empty Today,
// with no "Loading…" line and no card, until WebKit gives up on the request (~60 s); then the automatic retry starts the app.
const L = require('./_d1v3-lib.js');
L.run('d1-3-04', async phones => {
  L.F.clear(); L.F.set('today.js', 'slow', 1, 100000);
  const ph = await L.phone('d1-3-04'); phones.push(ph);
  const t0 = Date.now(); ph.page.goto(L.FB + 'index.html', { timeout: 180000 }).catch(() => {});
  const seen = []; let last = '', blankAt20 = null;
  for (let i = 0; i < 45; i++) { await L.sleep(2000);
    const s = await ph.page.evaluate(() => ({ ready: !!window.appReady, card: !!document.querySelector('#start-fail'), today: ((document.querySelector('#today') || {}).innerText || '').trim().slice(0, 40), nav: !!document.querySelector('nav') })).catch(e => ({ e: e.message.slice(0, 40) }));
    const secs = Math.round((Date.now() - t0) / 1000);
    if (secs >= 20 && blankAt20 === null) { blankAt20 = !s.ready && !s.card && !s.today && s.nav; await ph.shot('D1-3-04-20s') }
    const k = JSON.stringify(s); if (k !== last) { seen.push(secs + 's ' + k); last = k } if (s.ready) break }
  L.verdict(blankAt20 === true, { blankAt20s: blankAt20, timeline: seen });
});
