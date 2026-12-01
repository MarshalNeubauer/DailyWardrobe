// D1-3-05: with the start-up card showing, the header and tab bar stay live and each tap answers with the technical
// "Something went wrong: act.js: no handler named …" toast pointing to Settings, which can't open.
// First visit (no service worker yet), today.js routed to 404 on every request (Playwright context.route): one reload, then the card.
const L = require('./_d1v3-lib.js');
L.run('d1-3-05', async phones => {
  const ph = await L.phone('d1-3-05'); phones.push(ph);
  await ph.ctx.route(/\/today\.js(\?.*)?$/, r => r.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' }));
  await ph.page.goto(L.FB + 'index.html');
  const card = await L.waitFor(ph, () => !!document.querySelector('#start-fail'), 30000); await L.sleep(1000);
  const res = {};
  for (const [name, sel] of [['wardrobe', '#n-wardrobe'], ['gear', 'header button[data-act="setOpenTap"]'], ['theme', '#theme-btn']]) {
    await L.sleep(5200);   // errTell speaks at most once in 5 s
    await ph.tap(sel).catch(e => res[name + 'Err'] = e.message.split('\n')[0]); await L.sleep(900);
    res[name] = await ph.page.evaluate(() => ({ toast: ((document.querySelector('#toast') || {}).innerText || '').replace(/\s+/g, ' '),
      settingsOpen: !!document.querySelector('#settings-modal:not([hidden])') && getComputedStyle(document.querySelector('#settings-modal')).display !== 'none', card: !!document.querySelector('#start-fail') })) }
  await ph.shot('D1-3-05');
  const ok = card && ['wardrobe', 'gear', 'theme'].every(k => res[k] && /no handler named/.test(res[k].toast) && /Settings/.test(res[k].toast) && !res[k].settingsOpen);
  L.verdict(ok, { card: !!card, taps: res, err: (await L.errLog(ph)).slice(-4) });
});
