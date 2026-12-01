// D1-6-02: A imports 4 rows and backs up; B (open the whole time, not synced since) imports the same 4 rows half a minute later.
// B's preview offered "Add 4 items" and the wardrobe ended with each of the 4 twice on both phones and the server: B's duplicate check
// saw only what B had pulled. REPRODUCED = the 4 pieces doubled. Lab port 9660 (verifier 6's group), fresh profiles d1v6-d02-A/B.
// Also prints the server's KV writes (the import's fetch must add none).
const L = require('./_d1v6-lib.js');
L.run(9660, 'd02', '2026-12-06T09:00:00+03:00', async () => {
  const link = await L.invite('v6-d02');
  const A = await L.join('A', link); await L.importRows(A, L.CSV, 8); await L.backup(A);
  const B = await L.join('B', link); await L.sleep(2500);
  await L.tick([A, B], 120000);
  await L.importRows(A, L.ROWS4, 12); await L.backup(A);
  await L.tick([A, B], 30000);
  const w0 = await L.kvPuts();
  await L.openImport(B); await B.page.fill('#kit-paste', L.ROWS4); await L.sleep(1200);
  const btn = await B.page.evaluate(() => (document.querySelector('#kit-imp') || {}).textContent);
  const w1 = await L.kvPuts();
  await B.tap('#kit-imp'); await L.sleep(1800); await B.page.keyboard.press('Escape');
  await L.backup(B); await L.later(A); await L.later(B);
  const srv = await L.server(); const four = n => n.filter(x => /Yellow tie|Purple tie|Lavender shirt|Tan loafers/.test(x)).length;
  const ev = { B_preview_button: btn, A: (await L.names(A)).length, B: (await L.names(B)).length, server: srv.length, serverDupRows: four(srv.map(i => i.name)), kvPutsWhileBOpenedImport: w1 - w0 };
  const doubled = ev.A === 16 && ev.B === 16 && ev.server === 16 && ev.serverDupRows === 8;
  const once = ev.A === 12 && ev.B === 12 && ev.server === 12 && ev.serverDupRows === 4;
  if (!doubled && !once) { L.log('evidence:', ev); throw new Error('neither doubled nor once') }
  if (once && ev.kvPutsWhileBOpenedImport) { L.log('evidence:', ev); L.log('REPRODUCED (the check wrote to the server)'); return }
  L.verdict(doubled, ev);
});
