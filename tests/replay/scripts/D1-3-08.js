// D1-3-08: cal-worker.js arriving empty (200) on the visit that installs the service worker: calFeed waits on calAsk({op:'meta'}),
// which the empty worker never answers, so Settings > Calendar stays on "Reading your calendar…" (no timeout, no message).
const L = require('./_v3d1-lib.js');
L.run('d1-3-08', async (phones, info) => {
  L.F.clear(); L.F.set('cal-worker.js', 'empty');
  const ph = await L.connected('d1-3-08', info); phones.push(ph);
  await L.mock(L.BASE, 'cal', { href: 'https://cal.example.test/v3.ics', fixture: 'personal.ics', etag: '"v3"' });
  await ph.tap('header button[data-act="setOpenTap"]'); await L.sleep(1200); await ph.tap('#sc-calendar .scat-head'); await L.sleep(1200);
  await ph.page.locator('#cal-link').fill('https://cal.example.test/v3.ics'); await ph.tap('#cal-connect');
  await L.sleep(30000);
  const msg = await ph.page.evaluate(() => (document.querySelector('#cal-msg') || {}).textContent || '');
  await ph.shot('D1-3-08');
  L.verdict(/Reading your calendar/.test(msg), { inCache: await L.cached(ph, ['cal-worker.js']), calMsgAfter30s: msg, toasts: await L.toasts(ph), err: (await L.errLog(ph)).slice(-3) });
});
