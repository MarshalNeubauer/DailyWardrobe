// D1-4-02: right after "Try a sample wardrobe" (pieces added seconds ago, never worn) the score card said the pieces "rested 60+ days"
// (Freshness reason, and the Why line when it names rest). planner-dials.js dialFreshness / scorecard.js whyText.
// Lab on port 9640, fresh profile verify4-d02.
const L = require('./_v4d1-lib.js');
L.run(9640, 'd02', async (phones, info) => {
  const ph = await L.phone('d02'); phones.push(ph);
  await ph.page.goto(info.APP); await ph.ready(); await L.sleep(2500);
  if (!await L.setupToEnd(ph)) throw new Error('setup did not reach All set');
  await L.sample(ph);
  await L.tapEl(ph, ph.page.locator('#sbox .month-link, #sbox').first()); await L.sleep(4000);
  const sb = await L.text(ph, '#sbox');
  const ages = await ph.page.evaluate(() => { const a = HOOK.items.map(i => Date.now() - new Date(i.added).getTime()); return { n: a.length, maxAgeMin: Math.round(Math.max(...a) / 60000) } });
  const worn = await ph.page.evaluate(() => Object.values(HOOK.dayRecs || {}).filter(r => r && r.worn === true).length);
  const ev = { itemCount: ages.n, oldestItemAgeMinutes: ages.maxAgeMin, wornRecords: worn,
    why: (sb.match(/Picked because[^.]*\./) || [''])[0], freshness: (sb.match(/Freshness[^.]*\.[^.]*\./) || [''])[0] };
  if (!ages.n || ages.maxAgeMin >= 10 || !/Freshness/.test(sb)) throw new Error('no sample or no Freshness dial: ' + JSON.stringify(ev));
  L.verdict(/60\+ days/.test(sb), ev);
});
