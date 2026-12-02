// D1-2-02: two tabs of the app on one phone share one database and one sync mark. Tab A renamed a piece (and backed up); tab B never
// read it until it restarted: its own sync found nothing new, so its list kept the old name and its next change started from that copy.
// REPRODUCED = tab B still shows the old name after A's rename and again after A's backup and B's own sync.
// Also checks B picked the change up with no server request of its own (the KV writes in that time, tab A's backup if any, are printed).
// Lab port 9620 (verifier 2's group; the D1-6 helper's two-phone steps), fresh profile d1v6-t02-A.
const L = require('./_d1v6-lib.js');
const NEW = 'Tab A name';
const bRead = B => B.evaluate(() => ({ names: HOOK.items.map(i => i.name || '').filter(Boolean),
  grid: (document.querySelector('#wardrobe') || {}).innerText || '', today: (document.querySelector('#today') || {}).innerText || '' }));
// tab B's own requests to the server (port 9621), counted from a moment
const bReqs = [];
L.run(9620, 't02', '2026-12-06T09:00:00+03:00', async () => {
  const link = await L.invite('v2-t02');
  const A = await L.join('A', link); await L.importRows(A, L.CSV, 8); await L.backup(A);
  // tab B: the same app opened again in another tab of the same browser (same storage), showing the Wardrobe
  const B = await A.ctx.newPage(); B.on('request', q => { if (q.url().includes(':9621/')) bReqs.push(q.method() + ' ' + q.url().slice(21, 90)) }); await B.goto(link.split('#')[0]); await B.waitForFunction(() => window.appReady, null, { timeout: 30000 }); await L.sleep(2500);
  await B.evaluate(() => { const t = document.querySelector('#n-wardrobe'); if (t) t.click() }); await L.sleep(1200);
  const b0 = await bRead(B);
  if (!b0.names.includes('Navy suit')) throw new Error('tab B did not load the wardrobe: ' + JSON.stringify(b0.names));
  // tab A renames the suit (a tap on its item sheet), nothing else
  await A.page.bringToFront(); const w0 = await L.kvPuts();
  await L.rename(A, 'Navy suit', NEW); await L.sleep(400);
  const k0 = bReqs.length; await B.bringToFront(); await L.sleep(2500);
  const b1 = await bRead(B), r1 = bReqs.slice(k0), w1 = await L.kvPuts();
  // then tab A backs up and tab B syncs (the tester's steps)
  await A.page.bringToFront(); await L.backup(A);
  await B.bringToFront(); await B.evaluate(async () => { await HOOK.syncNow() }); await L.sleep(1500);
  const b2 = await bRead(B), aNames = await L.names(A), srv = (await L.server()).map(i => i.name);
  const ev = { bBefore: b0.names.includes('Navy suit'), bAfterRename: { names: b1.names.filter(n => /suit|Tab A/.test(n)), grid: b1.grid.includes(NEW) },
    bAfterBackup: { names: b2.names.filter(n => /suit|Tab A/.test(n)), grid: b2.grid.includes(NEW) }, aHas: aNames.includes(NEW), serverHas: srv.includes(NEW),
    serverCallsWhileBCaughtUp: r1, kvPutsWhileBCaughtUp: w1 - w0 };
  if (!ev.aHas || !ev.serverHas) { L.log('evidence:', ev); throw new Error('the rename or its backup did not happen') }
  const stale = x => !x.names.includes(NEW);
  if (stale(ev.bAfterRename) && stale(ev.bAfterBackup)) { L.verdict(true, ev); return }
  if (stale(ev.bAfterRename) || !ev.bAfterRename.grid || !ev.bAfterBackup.grid) { L.log('evidence:', ev); L.log('REPRODUCED (tab B caught up only partly)'); return }
  if (ev.serverCallsWhileBCaughtUp.length) { L.log('evidence:', ev); L.log('REPRODUCED (catching up called the server)'); return }
  L.verdict(false, ev);
});
