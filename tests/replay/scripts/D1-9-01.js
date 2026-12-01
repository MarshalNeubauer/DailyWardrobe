// D1-9-01: with only a shirt, a tie and shoes, Insights says "Not a full outfit yet", but Settings > Packing list plans every
// workday of the trip as an outfit with no pants and offers "Keep these outfits". Lab on port 9690, fresh profile verify9-d01.
const L = require('./_v9d1-lib.js');
L.run(9690, 'd01', async (phones, info) => {
  const ph = await L.phone('d01'); phones.push(ph);
  await L.worldTime(ph, '2026-12-01T09:00:00+03:00'); await L.join(ph, info);
  const n = await L.importCsv(ph, 'Type,Colour,Second colour,Pattern,Name,Vest\nDress shirt,White,,Solid,,\nTie,Navy,,Solid,,\nShoes,Black,,,Black oxfords,\n');
  const stats = await L.insights(ph);
  await L.openSettings(ph); await ph.tap('#pack-btn'); await L.sleep(2500); await L.guard(ph);
  const pack = await L.text(ph, '#pack');
  const days = await ph.page.evaluate(() => [...document.querySelectorAll('#pack .pk-day:not(.off) .pk-what')].map(e => e.innerText.replace(/\s+/g, ' ')));
  const ev = { items: n, insightsShort: /Not a full outfit yet/.test(stats), planned: days, keepOffered: /Keep these outfits/.test(pack), pantsListed: /Pants|pants/.test(pack) };
  L.verdict(n === 3 && ev.insightsShort && days.length > 0 && !ev.pantsListed && ev.keepOffered, ev);
});
