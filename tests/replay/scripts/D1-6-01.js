// D1-6-01: phone A's clock goes back 2 hours and A doesn't sync before its next edit. B renames "White shirt" and backs up;
// a few seconds later A renames the same piece and backs up. A's rename is the later one, but it was stamped by A's clock (2 hours
// old) and B's won everywhere, silently. REPRODUCED = B's earlier rename wins on both phones and the server.
// Lab port 9660 (verifier 6's group), fresh profiles d1v6-d01-A/B.
const L = require('./_d1v6-lib.js');
const st = ph => ph.page.evaluate(() => { const i = HOOK.items.find(x => /White shirt/.test(x.name)); return { name: i.name, updated: i.updated, skew: localStorage.clock_skew } });
L.run(9660, 'd01', '2026-12-06T09:00:00+03:00', async () => {
  const link = await L.invite('v6-d01');
  const A = await L.join('A', link); await L.importRows(A, L.CSV, 8); await L.backup(A);
  const B = await L.join('B', link); await L.sleep(2500);
  await L.watchToasts(A);
  await A.setTime(A.now() - 2 * 3600e3);                 // A's clock set back 2 h; no sync yet
  await L.rename(B, 'White shirt', 'White shirt B'); await L.backup(B);
  const b = await st(B);
  await L.sleep(5000);                                    // A edits after B, in real time
  await L.rename(A, 'White shirt', 'White shirt A');
  const a0 = await st(A);
  await L.backup(A); await L.sleep(2000);
  const a1 = await st(A);
  await L.later(B); await L.later(A);
  const srv = (await L.server()).find(i => /White shirt/.test(i.name));
  const ev = { B_after_rename: b, A_rename_before_sync: a0, A_after_sync: a1, A_end: (await st(A)).name, B_end: (await st(B)).name, server: srv && srv.name, toastsA: await L.toasts(A) };
  if (a0.name !== 'White shirt A' || b.name !== 'White shirt B') { L.log('evidence:', ev); throw new Error('the renames did not happen as the steps say') }
  const lost = ev.A_end === 'White shirt B' && ev.B_end === 'White shirt B' && ev.server === 'White shirt B';
  const kept = ev.A_end === 'White shirt A' && ev.B_end === 'White shirt A' && ev.server === 'White shirt A';
  if (!lost && !kept) { L.log('evidence:', ev); throw new Error('the phones and the server disagree') }
  // the clock toast no longer claims edits are dated right whatever the clock (they weren't, before the sync learned the gap)
  if (ev.toastsA.some(t => /dated by the right time anyway/.test(t))) { L.log('evidence:', ev); L.log('REPRODUCED (the toast still claims it)'); return }
  L.verdict(lost, ev);
});
