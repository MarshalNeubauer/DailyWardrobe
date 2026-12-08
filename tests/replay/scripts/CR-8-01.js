// CR-8-01 (fixer N3b, the AI-sharing consent, option B, 2026-12-08): nothing may reach Anthropic or OpenAI before the person answers
// the consent sheet, and each switch in Settings → Privacy blocks its kind. A phone with nothing answered (openPhone aiAsk) joins with
// the invitation link and, counting the lab's calls to the Anthropic and OpenAI stand-ins (log.claude, log.openai):
//   1  setup and the tour send nothing to either
//   2  the first photo on Add opens the sheet; while it is up nothing is sent
//   3  Not now: the photo becomes a card to fill in by hand; still nothing sent; a direct POST / and /render are refused
//   4  Settings → Privacy, reading on: the next photo is read (the control: one call to Anthropic), item pictures still refused
//   5  reading off, pictures on: a POST /describe and /tag-many are refused, a POST /render goes out (the control: one call to OpenAI)
// REPRODUCED = anything reached either service before the answer (1-3) or past a switched-off kind (4, 5).
// Own port 9770 (worker 9771), profile verify9-aiconsent, kv verify9-aiconsent.json.  node tests/replay/run.js --only CR-8-01
const L = require('./_v9d1-lib.js');
const { openPhone, mock } = require(L.RP.H + 'phone.js');
const PORT = 9770, PHOTO = require('path').join(L.RP.APP, 'tests', 'fixtures', 'suit-mink.jpg');
const count = async () => { const g = await mock(PORT, 'log'); return { claude: g.claude, openai: g.openai } };
const sheetUp = ph => ph.page.evaluate(() => !!document.querySelector('#aic-sheet.on'));
const keys = ph => ph.page.evaluate(() => [localStorage.getItem('ai_read'), localStorage.getItem('ai_pics')].join());
const post = (ph, path) => ph.page.evaluate(([w, pa]) => fetch(w + pa, { method: 'POST', headers: { 'content-type': 'application/json', 'x-app-token': localStorage.app_token }, body: JSON.stringify({ mode: 'item', item: 'a pair of black calf oxford shoes', key: 'c0123456789abcdef', what: 'colour', image: 'data:image/jpeg;base64,AA' }) })
  .then(r => 'sent ' + r.status, e => e && e.dwConsent ? 'refused' : 'error ' + e), [`http://127.0.0.1:${PORT + 1}/`, path]);
async function photo(ph) {
  await ph.page.evaluate(() => { if (document.querySelector('#setup.on')) HOOK.setupClose(); HOOK.openAdd() }); await L.sleep(800);
  await ph.page.setInputFiles('#add-one input[type=file]', PHOTO); await L.sleep(1500)
}
async function privacy(ph, ids) {
  await L.openSettings(ph); await ph.tap('#sc-privacy [data-act="catTap"]'); await L.sleep(900);
  for (const id of ids) { await ph.page.locator(id).scrollIntoViewIfNeeded(); await ph.tap(id); await L.sleep(500) }
  await L.closeSettings(ph)
}
L.run(PORT, 'aiconsent', async (phones, info) => {
  const ph = await openPhone({ profile: 'verify9-aiconsent', fresh: true, timezoneId: 'Asia/Kuwait', aiAsk: true }); phones.push(ph);
  await L.join(ph, info);
  const ev = {}; let bad = false;
  ev.afterJoin = await count(); if (ev.afterJoin.claude || ev.afterJoin.openai) bad = true;
  await photo(ph); ev.sheetAtFirstPhoto = await sheetUp(ph); await L.sleep(2000);
  ev.whileAsking = await count(); if (ev.whileAsking.claude || ev.whileAsking.openai) bad = true;
  if (ev.sheetAtFirstPhoto) { await ph.tap('#aic-not'); await L.sleep(2500) }
  ev.notNow = { keys: await keys(ph), byHand: await ph.page.evaluate(() => !!document.querySelector('#queue .typeask select')), tag: await post(ph, ''), render: await post(ph, 'render'), calls: await count() };
  if (ev.notNow.calls.claude || ev.notNow.calls.openai || ev.notNow.tag !== 'refused' || ev.notNow.render !== 'refused') bad = true;
  // 4: reading on, pictures still off
  await ph.page.evaluate(() => { HOOK.queue = []; HOOK.renderAdd() });
  await privacy(ph, ['#priv-read']); const c4 = await count();
  await photo(ph); await L.sleep(6000);
  ev.readingOn = { keys: await keys(ph), sheet: await sheetUp(ph), calls: await count(), render: await post(ph, 'render') };
  ev.readingOn.read = ev.readingOn.calls.claude - c4.claude; ev.readingOn.calls = await count();
  if (ev.readingOn.render !== 'refused' || ev.readingOn.calls.openai !== c4.openai) bad = true;
  // 5: reading off, pictures on
  await privacy(ph, ['#priv-read', '#priv-pics']); const c5 = await count();
  ev.picsOn = { keys: await keys(ph), describe: await post(ph, 'describe'), tagMany: await post(ph, 'tag-many'), render: await post(ph, 'render') };
  await L.sleep(1500); ev.picsOn.calls = await count();
  if (ev.picsOn.describe !== 'refused' || ev.picsOn.tagMany !== 'refused' || ev.picsOn.calls.claude !== c5.claude) bad = true;
  ev.errors = ph.errors.filter(e => !/open-meteo|nager|Failed to load/i.test(e)).slice(0, 3);
  // the controls: the sheet came, Not now stored no, reading on read the photo, pictures on reached OpenAI
  const controls = ev.sheetAtFirstPhoto && ev.notNow.keys === '0,0' && ev.notNow.byHand && ev.readingOn.keys === '1,0' && ev.readingOn.read >= 1 && !ev.readingOn.sheet
    && ev.picsOn.keys === '0,1' && /^sent/.test(ev.picsOn.render) && ev.picsOn.calls.openai > c5.openai;
  if (!controls && !bad) { L.log('evidence:', ev); L.log('NO VERDICT (the control failed)'); return }
  L.verdict(bad, ev);
});
