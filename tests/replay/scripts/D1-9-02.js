// D1-9-02: a suit sent to the dry cleaner with no "Back on" date: Insights' Wear counts then show it "not planned" for the whole
// six months (no reason given, header still "all in use"), while What to buy at the same moment still plans it ("Each is planned
// about N times"). Lab on port 9690, fresh profile verify9-d02. Set-up aid: HOOK.CK_OPEN opens the item sheet's folds (as _v9lib.js).
const L = require('./_v9d1-lib.js');
const CSV = `Type,Colour,Second colour,Pattern,Name,Vest
Suit,Navy,,Solid,Navy suit,No
Suit,Charcoal,,Solid,Charcoal suit,No
Suit,Mid grey,,Solid,Grey suit,No
Blazer,Navy,,Solid,Navy blazer,
Trousers,Mid grey,,Solid,Grey trousers,
Trousers,Tan,,Solid,Tan trousers,
Dress shirt,White,,Solid,,
Dress shirt,Light blue,,Solid,,
Dress shirt,Pink,,Solid,,
Dress shirt,White,Light blue,Stripe,Bengal stripe,
Dress shirt,Lavender,,Solid,,
Tie,Burgundy,Navy,Stripe,,
Tie,Navy,,Solid,,
Tie,Green,,Solid,,
Tie,Gold,Navy,Paisley,,
Tie,Brown,,Solid,Brown knit,
Shoes,Black,,,Black oxfords,
Shoes,Brown,,,Brown oxfords,
Belt,Black,,,,
Belt,Brown,,,,
`;
const suitsRows = async ph => { await L.insights(ph); await ph.page.evaluate(() => document.querySelectorAll('#stats details').forEach(d => d.open = true)); await L.sleep(600);
  const s = (await L.text(ph, '#stats')).split('\n'), i = s.indexOf('Suits'); return s.slice(i, i + 8).join(' | ') };
const shopSuits = async ph => { await ph.tap('#n-stats'); await L.sleep(2000); if (!await L.vis(ph, '#shop-sheet.on')) await ph.tap('#shop-btn'); await L.sleep(1500);
  if (await L.vis(ph, '#shop-sheet [data-act="shopAgainTap"]')) await ph.tap('#shop-sheet [data-act="shopAgainTap"]'); await L.sleep(1500);
  for (let i = 0; i < 120; i++) { await L.sleep(1500); if (!await L.vis(ph, '#shop-sheet .shop-busy') && await L.vis(ph, '#shop-sheet .shop-foot')) break }
  const t = await L.text(ph, '#shop-sheet'); const a = t.indexOf('\nSuits\n'), b = t.indexOf('\nBlazers\n');
  const r = t.slice(a, b > a ? b : a + 600).split('\n').slice(0, 10).join(' | '); await L.tryTap(ph, /×/, '#shop-sheet'); await L.sleep(800); return r };
L.run(9690, 'd02', async (phones, info) => {
  const ph = await L.phone('d02'); phones.push(ph);
  await L.worldTime(ph, '2026-11-01T07:30:00+03:00'); await L.join(ph, info); const n = await L.importCsv(ph, CSV);
  for (const d of ['02', '03', '04', '05', '08', '09', '10']) { await L.worldTime(ph, `2026-11-${d}T07:30:00+03:00`); await L.reopen(ph, info) }
  const before = await suitsRows(ph);
  await ph.tap('#n-wardrobe'); await L.sleep(1200); await ph.page.evaluate(() => { if ('CK_OPEN' in HOOK) HOOK.CK_OPEN['*'] = true });
  await L.tapEl(ph, ph.page.locator('#wardrobe .gi').filter({ hasText: 'Grey suit' }).first()); await L.sleep(1200);
  await L.tapEl(ph, ph.page.locator('#ivcare [data-act="careSendTap"][data-why="cleaner"]').first()); await L.sleep(1200);
  const toast = await L.toastNow(ph); await ph.page.keyboard.press('Escape'); await L.sleep(800);
  if (await L.vis(ph, '#item-view')) await L.tryTap(ph, /Close|^‹$|^Done$/, '#item-view'); await L.sleep(800);
  const after = await suitsRows(ph); const shop = await shopSuits(ph);
  const ev = { items: n, toast, insightsBefore: before, insightsAfter: after, whatToBuySuits: shop };
  const greyNotPlanned = /Grey suit[^|]*\|?[^|]*not planned/.test(after) || /Grey suit.{0,60}not planned/.test(after.replace(/ \| /g, ' '));
  L.verdict(/cleaner/i.test(toast) && greyNotPlanned && /planned about \d+ times/.test(shop), ev);
});
