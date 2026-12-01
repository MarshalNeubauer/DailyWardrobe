// D1-6-03: a new phone taps Skip on the setup; later the phone's clock goes back 2 hours; the header gear then did nothing
// (setup.js setupTapGuard dropped the click while Date.now()-t was negative). Clock forward instead: the gear works.
// REPRODUCED = the gear is dead after the clock went back. Lab port 9660 (verifier 6's group), fresh profiles d1v6-d03-back / -fwd.
const L = require('./_d1v6-lib.js');
async function trial(tag, link, shift) {
  const A = await L.join(tag, link);                     // join() taps Skip on the setup
  await L.importRows(A, L.CSV, 8); await A.tap('#n-today'); await L.sleep(800);
  await L.gear(A); const before = await L.settingsOpen(A); await L.closeSettings(A);
  await A.setTime(A.now() + shift); await L.sleep(1500);
  await L.gear(A); const after = await L.settingsOpen(A); if (after) await L.closeSettings(A);
  await A.advance(5000); await L.gear(A); const after5 = await L.settingsOpen(A); if (after5) await L.closeSettings(A);
  await A.kill(); return { before, after, after5 };
}
L.run(9660, 'd03', '2026-12-06T09:00:00+03:00', async () => {
  const back = await trial('back', await L.invite('v6-d03b'), -2 * 3600e3);
  const fwd = await trial('fwd', await L.invite('v6-d03f'), 2 * 3600e3);
  const ev = { back, fwd };
  if (!back.before || !fwd.before || !fwd.after) { L.log('evidence:', ev); throw new Error('the gear did not open Settings with the clock untouched or moved forward') }
  L.verdict(!back.after || !back.after5, ev);
});
