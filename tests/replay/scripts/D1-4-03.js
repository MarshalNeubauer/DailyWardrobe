// D1-4-03: the tour's first card taught "Every outfit gets a score out of 100 … Tap the score on Today", drawing "Outfit score" with a
// single number, while Today shows only the dials (Harmony, Texture, Freshness, …) and no total; the sample banner said "tap the score".
// kit.js TOUR_CARDS 'score', kit-sample.js kitSampleBanner. Lab on port 9640, fresh profile verify4-d03.
const L = require('./_v4d1-lib.js');
L.run(9640, 'd03', async (phones, info) => {
  const ph = await L.phone('d03'); phones.push(ph);
  await ph.page.goto(info.APP); await ph.ready(); await L.sleep(2500);
  if (!await L.setupToEnd(ph)) throw new Error('setup did not reach All set');
  await L.tapEl(ph, ph.page.locator('#setup #kit-tour-link')); await L.sleep(800);
  const card1 = await L.text(ph, '#kitsheet');
  await L.tapEl(ph, ph.page.locator('#kitsheet [data-act="kitShut"]').first()); await L.sleep(800);
  await L.sample(ph);
  const sbox = await L.text(ph, '#sbox'), banner = await L.text(ph, '#kit-sample');
  const dials = (sbox.match(/Harmony|Texture|Freshness|Variety|Occasion|Interest/g) || []);
  const ev = { tourCard1: card1.slice(0, 300), todayScoreCard: sbox.slice(0, 160), dialNames: dials, banner: banner.slice(0, 160),
    todayHasTotal: /score|Excellent|Very good|Good\b/i.test(sbox) };
  if (!card1 || dials.length < 5 || ev.todayHasTotal) throw new Error('no tour card, or Today is not the dials: ' + JSON.stringify(ev));
  L.verdict(/score out of 100|Tap the score|Excellent/i.test(card1) || /tap the score/i.test(banner), ev);
});
