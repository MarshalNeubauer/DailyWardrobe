// CR-7-01 (U1, the owner 2026-12-02: "The app has somehow added an overcoat to my uniform day today. I need you to set it so if I'm in
// uniform it won't add or suggest an overcoat."): a phone with suits, an overcoat and the uniform pieces, on a cold Monday (Nov 30, 3 °C):
//   1  the day as planned wears the overcoat (the control: without it the rest proves nothing)
//   2  a tap on Wear uniform: REPRODUCED when the day still shows a coat (the coat tile below the waist or a Coat row in the pieces)
//   3  "Back to plan" brings the overcoat back (the control again)
//   4  a record from before the fix (an older app's Wear uniform kept the day's coat in rec.force), read from storage after a reopen:
//      REPRODUCED when it shows a coat; its coat id must stay in the record either way
// Run against main (node tests/replay/run.js --only CR-7-01 --app <main copy>) it is REPRODUCED; on the fix, NOT REPRODUCED.
// Own port 9340 (worker 9341), profile verify9-u1coat, kv verify9-u1coat.json.
const L = require('./_v9d1-lib.js');
const K = '2026-11-30', COLD = { [K]: { tmax: 3, pop: 0 }, '2026-12-1': { tmax: 3, pop: 0 } };
// the pieces, put in the wardrobe as an import would (HOOK.put stores and syncs them)
const ITEMS = (() => { const I = (id, type, primaryColor, x = {}) => ({ id, type, primaryColor, pattern: 'solid', added: +new Date(2026, 8, 1), ...x });
  const W = { metal: 'silver', dial: 'white', watchStyle: 'chronograph', band: 'integrated' };
  return [I('s1', 'suit', 'navy', { vest: 'no' }), I('s2', 'suit', 'charcoal', { vest: 'no' }), I('s3', 'suit', 'midgrey', { vest: 'no' }),
    I('h1', 'shirt', 'white'), I('h2', 'shirt', 'lightblue'), I('t1', 'tie', 'burgundy'), I('t2', 'tie', 'navy'), I('w1', 'watch', 'silver', W),
    I('bs', 'shoes', 'black', { leather: 'calf' }), I('lb', 'belt', 'black', { leather: 'calf', metal: 'silver' }), I('k1', 'socks', 'navy', { toeColor: 'none' }),
    I('oc', 'overcoat', 'charcoal'),
    I('ub', 'blouse', 'khaki', { pattern: 'camouflage' }), I('up', 'pants', 'khaki', { pattern: 'camouflage', camo: 'ocp', trouserKind: 'cargo' }), I('ut', 'tee', 'coyote'),
    I('uc', 'shoes', 'coyote', { shoeStyle: 'combat', leather: 'suede' }), I('ul', 'belt', 'coyote', { leather: 'canvas', metal: 'silver' }), I('uk', 'socks', 'coyote', { toeColor: 'none' })] })();
// the day shown: the top, the coat, the coat tile and the pieces' Coat row
const look = ph => ph.page.evaluate(([k, cold]) => { HOOK.weather = cold; HOOK.cache = {}; HOOK.sel = new Date(2026, 10, 30); HOOK.view = { y: 2026, m: 10 }; HOOK.listOpen = true; HOOK.renderToday();
  const o = HOOK.planFor()[k], r = HOOK.dayRecs[k] || {}, list = document.querySelector('#today .list');
  return { top: o && o.top && o.top.id, coat: o && o.coat && o.coat.id, tile: !!document.querySelector('.coat-tile'), row: !!list && /Overcoat|\bCoat\b/.test(list.textContent),
    forced: r.force ? r.force.coat || null : null, btn: !!document.querySelector('#unib'), on: !!document.querySelector('#unib.on') } }, [K, COLD]);
const shows = s => !!(s.coat || s.tile || s.row);
L.run(9340, 'u1coat', async (phones, info) => {
  const ph = await L.phone('u1coat'); phones.push(ph);
  await L.worldTime(ph, '2026-11-30T07:30:00+03:00'); await L.join(ph, info);
  await ph.page.evaluate(async items => { HOOK.settings.workdays = [0, 1, 2, 3, 4]; for (const it of items) { await HOOK.put(it); HOOK.items.push(it) } }, ITEMS);
  await L.sleep(1500);
  const planned = await look(ph); await L.sleep(600);
  await ph.page.locator('#unib').scrollIntoViewIfNeeded(); await ph.tap('#unib'); await L.sleep(1500);
  const worn = await look(ph); const toast = await L.toastNow(ph);
  await ph.page.locator('#unib').scrollIntoViewIfNeeded(); await ph.tap('#unib'); await L.sleep(1500);
  const back = await look(ph);
  // a record from before the fix: the uniform forced with the day's coat (and its uniPrev), then the app reopened
  await ph.page.evaluate(async k => { await HOOK.saveDay({ date: k, force: { top: 'ub', bot: 'up', shirt: 'ut', shoes: 'uc', belt: 'ul', socks: 'uk', watch: 'w1', coat: 'oc' }, uniPrev: {} }) }, K);
  await L.sleep(800); await L.reopen(ph, info); await L.sleep(1000);
  const old = await look(ph);
  const ev = { planned, worn, toast, back, oldRecord: old };
  if (!(planned.coat === 'oc' && planned.tile && back.coat === 'oc' && worn.top === 'ub' && old.top === 'ub' && old.forced === 'oc')) { L.log('evidence:', ev); L.log('NO VERDICT (the control failed)'); return }
  L.verdict(shows(worn) || shows(old), ev);
});
