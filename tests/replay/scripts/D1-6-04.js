// D1-6-04: other phones aren't told about a roll back. A and B share a tester invitation; on the second day B renames "Black belt"
// (the day's copy is kept) and A renames "Navy suit"; B goes offline and renames "Blue shirt"; A rolls back to the day's copy; B comes
// online and syncs. The roll back wins everywhere (intended), but B said nothing of it, or only "… was deleted on another phone".
// REPRODUCED = B wasn't told "Your wardrobe was rolled back to the start of <day> on another phone." (or was also told a piece was
// deleted). Also prints the KV writes of A's roll back and of an ordinary save after it (S1: no write is added).
// Lab port 9660 (verifier 6's group), fresh profiles d1v6-d04-A/B.
const L = require('./_d1v6-lib.js');
const DAY2 = '2026-12-07';
async function rollBack(ph, id) {
  await L.gear(ph); if (!await L.settingsOpen(ph)) throw new Error('Settings did not open');
  const head = '#sc-backup .scat-head';
  if (await ph.page.evaluate(s => document.querySelector(s).getAttribute('aria-expanded'), head) !== 'true') { await ph.page.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center' }), head); await ph.tap(head); await L.sleep(1500) }
  await ph.page.waitForFunction(id => [...document.querySelectorAll('#snap-list option')].some(o => o.value === id), id, { timeout: 15000 });
  await ph.page.selectOption('#snap-list', id); await L.sleep(300);
  await L.tapBox(ph, ph.page.locator('#snap-btn')); await L.sleep(600);
  const ok = ph.page.locator('#ask-sheet button:visible', { hasText: /^Roll back$/ }).last(); await ok.waitFor({ timeout: 15000 }); await L.tapBox(ph, ok);
  await ph.page.waitForFunction(() => /^Rolled back/.test(document.querySelector('#snap-status').textContent), null, { timeout: 20000 });
  const said = await ph.page.evaluate(() => document.querySelector('#snap-status').textContent); await L.closeSettings(ph); return said;
}
L.run(9660, 'd04', '2026-12-06T09:00:00+03:00', async () => {
  const link = await L.invite('v6-d04');
  const A = await L.join('A', link); await L.importRows(A, L.CSV, 8); await L.backup(A);
  const B = await L.join('B', link); await L.sleep(2500);
  await L.tick([A, B], 81000000);   // the next day, 07:30
  await A.reopen(A.page.url().split('#')[0]); await A.ready(); await B.reopen(B.page.url().split('#')[0]); await B.ready(); await L.sleep(3000);
  await L.rename(B, 'Black belt', 'Black belt B'); await L.backup(B);   // the day's first change: the server keeps the day's copy
  await L.rename(A, 'Navy suit', 'Navy suit A'); await L.backup(A);
  await L.tick([A, B], 70000); await L.backup(B);
  await B.ctx.setOffline(true); await L.rename(B, 'Blue shirt', 'Blue shirt B');
  await L.watchToasts(A); await L.watchToasts(B);
  await L.tick([A, B], 20000);
  const w0 = await L.kvPuts(), said = await rollBack(A, DAY2), w1 = await L.kvPuts();
  await B.ctx.setOffline(false); await B.page.evaluate(() => dispatchEvent(new Event('online'))); await L.sleep(1500);
  await L.tick([A, B], 70000); await L.backup(B); await L.sleep(1500);
  await L.tick([A, B], 70000); await L.backup(A);
  await L.rename(A, 'Grey trousers', 'Grey trousers A'); const w2 = await L.kvPuts(); await L.later(A); const w3 = await L.kvPuts();
  await L.later(B);
  const tB = await L.toasts(B), tA = await L.toasts(A), srv = (await L.server()).map(i => i.name).sort();
  const dayWords = await B.page.evaluate(d => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }), DAY2);
  const want = `Your wardrobe was rolled back to the start of ${dayWords} on another phone.`;
  const ev = { A_said: said, toastsB: tB, toastsA: tA, A: await L.names(A), B: await L.names(B), server: srv, kvPutsRollBack: w1 - w0, kvPutsLaterSave: w3 - w2 };
  const same = JSON.stringify(ev.A) === JSON.stringify(srv) && JSON.stringify(ev.B) === JSON.stringify(srv);
  const rolledBack = ['Black belt', 'Navy suit', 'Blue shirt'].every(n => srv.includes(n)) && !['Black belt B', 'Navy suit A', 'Blue shirt B'].some(n => srv.includes(n));   // the day's copy: from before both renames
  if (!same || !rolledBack) { L.log('evidence:', ev); throw new Error('the roll back did not reach every phone as before') }
  const told = tB.filter(t => t.includes(want)).length === 1, wrongWords = tB.some(t => /deleted on another phone/.test(t)), selfTold = tA.some(t => /on another phone/.test(t));
  L.verdict(!told || wrongWords || selfTold, ev);
});
