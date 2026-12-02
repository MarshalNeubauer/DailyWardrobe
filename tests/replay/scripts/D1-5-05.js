// D1-5-05: the score card named pieces by color alone, so with two navy suits (a plain one and a pinstripe) "Picked because the navy suit
// had rested 21 days" and "the white shirt stands clear of the navy suit" could be either, and with three white shirts one shirt was
// "the white shirt" (planner-dials.js dCol) and "the stripe shirt" in one card. REPRODUCED = a workday's card (Why, each dial's reason)
// names "the navy suit" or "the white shirt" bare while two or more of them are owned. Also checks a piece with no twin keeps its short
// form (no "plain"/"darker"/name added to the one burgundy tie). Lab port 9650 (verifier 5's group), fresh profile d1v6-w05-A.
const L = require('./_d1v6-lib.js');
const CSV = 'Type,Colour,Second colour,Pattern,Name\nSuit,Navy,,Solid,Navy suit\nSuit,Navy,,Pinstripe,Navy pinstripe\nSuit,Charcoal,,Solid,\n' +
  'Dress shirt,White,,Solid,White shirt\nDress shirt,White,,Solid,White shirt 2\nDress shirt,White,Light blue,Stripe,Striped shirt\nDress shirt,Light blue,,Solid,\n' +
  'Tie,Burgundy,,Solid,\nTie,Navy,,Polka dot,\nTie,Green,,Solid,\nShoes,Black,,,\nShoes,Brown,,,\nBelt,Black,,,\nBelt,Brown,,,\n';
const BARE = /\bthe (navy suit|white shirt)\b(?! “)/i, TWIN_TIE = /(plain|darker|lighter|darkest|lightest) burgundy tie|burgundy tie “/i;
L.run(9650, 'w05', '2026-12-06T07:30:00+03:00', async () => {
  const link = await L.invite('v5-w05');
  const ph = await L.join('A', link); await L.importRows(ph, CSV, 14);
  const rows = [];
  for (let d = 0; d < 5; d++) {   // Sun Dec 6 .. Thu Dec 10 (the Kuwait work week)
    if (d) { await ph.background(); await L.tick([ph], 864e5); await ph.foreground(); await L.sleep(2000) }
    await ph.tap('#n-today'); await L.sleep(1500);
    if (!await ph.page.locator('#sbox.open').count()) await L.tapBox(ph, ph.page.locator('#sbox .month-link').first());
    for (let i = 0; i < 30 && !await ph.page.locator('#sbox.ranked').count(); i++) await L.sleep(300);
    await L.sleep(600);
    const g = s => ph.page.locator(s).first().innerText().catch(() => '');
    const row = { day: d, why: await g('#swhy'), dials: (await g('.sdl')).replace(/\n/g, ' | ') };
    rows.push(row);
    await L.tapBox(ph, ph.page.locator('#sbox .month-link').first()).catch(() => {});
  }
  const text = rows.map(r => r.why + ' ' + r.dials).join(' ');
  const bare = rows.flatMap(r => [r.why, ...r.dials.split(' | ')].filter(s => BARE.test(s)).map(s => `day ${r.day}: ${s}`));
  const named = (text.match(/the [^.|]*?(navy|white)[^.|]*?(suit|shirt)( “[^”]+”)?/gi) || []).slice(0, 12);
  const ev = { days: rows.length, mentions: named, bare, twinTie: TWIN_TIE.test(text) };
  if (!rows.every(r => r.why || r.dials)) { L.log('evidence:', ev, rows); throw new Error('the score card had no words') }
  if (!named.length) { L.log('evidence:', ev, rows); throw new Error('no card named a navy suit or a white shirt: nothing to judge') }
  if (ev.twinTie) { L.log('evidence:', ev); L.log('REPRODUCED (a piece with no twin lost its short form)'); return }
  L.verdict(bare.length > 0, ev);
});
