// D1-6-05: A imports 4 rows and backs up; B syncs, renames "Purple tie" to "Purple tie B" and backs up; within the 20 s Undo A taps
// Undo and backs up. The import's Undo took out B's renamed piece too, on A, B and the server, with no word (kit.js kitUnsave ->
// kitDelMany had no "changed since" check). REPRODUCED = "Purple tie B" is gone. Also checks the other three imported pieces did go,
// and prints the server's KV writes during the Undo. Lab port 9660 (verifier 6's group), fresh profiles d1v6-d05-A/B.
const L = require('./_d1v6-lib.js');
L.run(9660, 'd05', '2026-12-06T09:00:00+03:00', async () => {
  const link = await L.invite('v6-d05');
  const A = await L.join('A', link); await L.importRows(A, L.CSV, 8); await L.backup(A);
  const B = await L.join('B', link); await L.sleep(2500); await L.sleep(21000);
  await L.watchToasts(A); await L.watchToasts(B);
  await L.openImport(A); await A.page.fill('#kit-paste', L.ROWS4); await L.sleep(600); await A.tap('#kit-imp'); await L.sleep(1800);
  await A.page.keyboard.press('Escape'); await L.sleep(300);
  await A.background(); await L.sleep(2000); await A.foreground();
  await B.advance(70000); await B.background(); await L.sleep(1500); await B.foreground(); await L.sleep(1000);
  const bHas = (await L.names(B)).includes('Purple tie');
  await L.rename(B, 'Purple tie', 'Purple tie B'); await B.background(); await L.sleep(1500); await B.foreground();
  const w0 = await L.kvPuts();
  const undo = A.page.locator('#toast button:visible', { hasText: /Undo/ }).first();
  let via = null; if (await undo.count()) { await L.tapBox(A, undo); via = 'toast' } else { const f = A.page.locator('#undo-fab:visible').first(); if (await f.count()) { await L.tapBox(A, f); via = 'fab' } }
  await L.sleep(2500); const w1 = await L.kvPuts();
  await L.backup(A); await L.later(B); await L.later(A);
  const srv = await L.server(); const four = /Yellow tie|Purple tie|Lavender shirt|Tan loafers/;
  const ev = { bHadImport: bHas, undoVia: via, A: (await L.names(A)).filter(n => four.test(n)), B: (await L.names(B)).filter(n => four.test(n)), server: srv.map(i => i.name).filter(n => four.test(n)),
    toastsA: await L.toasts(A), toastsB: await L.toasts(B), kvPutsDuringUndo: w1 - w0 };
  if (!bHas || !via) { L.log('evidence:', ev); throw new Error('the steps did not happen: B never had the import, or no Undo') }
  const gone = x => !x.includes('Purple tie B');
  if (gone(ev.A) && gone(ev.B) && gone(ev.server)) { L.verdict(true, ev); return }
  // fixed: B's renamed piece stays everywhere, and only it: the other three imported pieces went, and the Undo itself wrote nothing to the server
  const only = x => x.length === 1 && x[0] === 'Purple tie B';
  if (!only(ev.A) || !only(ev.B) || !only(ev.server)) { L.log('evidence:', ev); L.log('REPRODUCED (the Undo kept the wrong pieces)'); return }
  if (ev.kvPutsDuringUndo) { L.log('evidence:', ev); L.log('REPRODUCED (the Undo wrote to the server before its backup)'); return }
  L.verdict(false, ev);
});
