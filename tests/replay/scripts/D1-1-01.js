// D1-1-01: Settings > Backup & sync says "Backed up … · N items" counting the sample pieces, which are never backed up
// (kit-sample.js kitShareFilter). Phone A: invitation link, Skip, "Try a sample wardrobe" (24), import 5 own pieces, background.
// The line's count is compared with the server's wardrobe:v1 and with a second phone joining the same link.
// REPRODUCED = the line counts more pieces than the backup holds. Lab port 9610 (verifier 1's group), profiles d1v1-d01-a/b.
const L = require('./_d1v1-lib.js');
const T = '2026-12-01T07:30:00+03:00';
const CSV = 'Type,Colour,Second colour,Pattern,Name,Vest\nSuit,Brown,,Solid,My brown suit,\nDress shirt,White,,Solid,My white shirt,\nTie,Green,,Solid,My green tie,\nShoes,Black,,,My black shoes,\nBelt,Black,,,My black belt,\n';
const outfit = ph => ph.page.evaluate(() => { const t = document.querySelector('#today'); return t ? t.innerText.replace(/\s+/g, ' ').slice(0, 400) : '' });
L.run(9610, 'd01', async phones => {
  const info = await L.labUp(9610, 'd01');
  const a = await L.phone('d01-a', { time: T }); phones.push(a);
  await L.mock('clock', { at: new Date(T).toISOString() });
  await a.page.goto(info.inviteLink); await a.ready(); await L.sleep(2500); await L.guard(a);
  if (await L.vis(a, '#su-skip')) { await a.tap('#su-skip'); await L.sleep(900) }
  await L.tapText(a, /Try a sample wardrobe/, '#today'); await L.sleep(4000);
  await L.importCsv(a, CSV);
  const nA = await a.page.evaluate(() => HOOK.items.length), sampleA = await a.page.evaluate(() => HOOK.items.filter(i => i.sample && !i.sampleMine).length);
  await a.background(); await L.sleep(5000); await a.foreground(); await L.sleep(2000); await L.guard(a);
  const outA = await outfit(a);
  await L.openSettingsCat(a, 'backup');
  const line = (await L.text(a, '#sync-status')).trim();
  const srv = await L.serverItems(); const nSrv = srv ? srv.length : -1;
  // a second phone joins the same account
  const b = await L.phone('d01-b', { time: T }); phones.push(b);
  await b.page.goto(info.inviteLink); await b.ready(); await L.sleep(6000); await L.guard(b);
  const nB = await b.page.evaluate(() => HOOK.items.length); const outB = await outfit(b);
  const m = /· (\d+) items?/.exec(line); const said = m ? +m[1] : -1;
  const ev = { line, itemsOnA: nA, unbackedSampleOnA: sampleA, serverItems: nSrv, itemsOnB: nB, todayA: outA, todayB: outB, errorsA: a.errors.slice(-4) };
  if (said < 0 || nSrv < 5 || sampleA < 1 || nB !== nSrv) { L.log('evidence:', ev); throw new Error('the steps did not reach the Backup line with a sample and a backup') }
  L.verdict(said > nSrv, ev);
});
