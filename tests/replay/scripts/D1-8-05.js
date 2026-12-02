// D1-8-05 (audit 2026-12-01): a coat imported from a spreadsheet with a Pattern and second and third colors (the Look beta off) kept the
// colors: its item sheet said "Charcoal · gray · black", though a coat is drawn plain, its sheet shows no pattern and its second color
// can't be changed or removed; the pattern was dropped without a word in the preview. kit-import.js kitRow, kitPlainCoat.
// Lab on port 9680 (group 8), fresh profile verify8-d05. A person's taps: join by invitation, Add > Import from a spreadsheet, the coat's
// item sheet. Inspection only: the saved pieces (HOOK.items).
// REPRODUCED when an imported coat keeps a second or third color, its sheet names more than one color, or the preview doesn't say the
// coat's pattern and other colors were left out. The suit on the same sheet must keep its pattern and colors.
const fs = require('fs');
const L = require('./_v4d1-lib.js');
const CSV = 'Type,Colour,Second colour,Third colour,Pattern,Material,Name\nOvercoat,Charcoal,Grey,Black,Herringbone,Wool,V8 coat herringbone\n' +
  'Raincoat,Khaki,Navy,,Houndstooth,,V8 rain houndstooth\nOvercoat,Navy,,,Solid,Wool,V8 coat plain\nSuit,Navy,White,Grey,Herringbone,Wool,V8 suit herringbone\n';
L.run(9680, 'd05', async (phones, info) => {
  const ph = await L.phone('d05'); phones.push(ph);
  await ph.page.goto(info.inviteLink); await ph.ready(); await L.sleep(2500); await L.guard(ph);
  for (let i = 0; i < 12 && await L.vis(ph, '#su-next'); i++) { await ph.tap('#su-next'); await L.sleep(600) }
  await L.sleep(800); for (let i = 0; i < 6 && await L.vis(ph, '#kit-next'); i++) { await ph.tap('#kit-next'); await L.sleep(700) }
  if (await L.vis(ph, '#add .pback')) await ph.tap('#add .pback'); await L.sleep(500);
  const f = L.RP.SCRATCH + '/d1-8-05.csv'; fs.writeFileSync(f, CSV);
  await ph.tap('#n-wardrobe'); await L.sleep(900); await ph.tap('#ward-add'); await L.sleep(900); await ph.tap('#add-import'); await L.sleep(1200);
  await ph.page.locator('#kitsheet input[type=file]').first().setInputFiles(f); await L.sleep(2500);
  const preview = await L.text(ph, '#kit-prev');
  await ph.tap('#kit-imp'); await L.sleep(4000);
  const items = await ph.page.evaluate(() => Object.fromEntries(HOOK.items.filter(i => /^V8 /.test(i.name || '')).map(i => [i.name, [i.primaryColor, i.secondaryColor || '', i.tertiaryColor || '', i.pattern || ''].join('|')])));
  await ph.tap('#n-wardrobe'); await L.sleep(900);
  await ph.page.evaluate(() => { if ('CK_OPEN' in HOOK) HOOK.CK_OPEN['*'] = true });
  await L.tapEl(ph, ph.page.locator('#wardrobe .gi').filter({ hasText: /V8 coat herringbone/ }).first()); await L.sleep(1200);
  const sheet = await L.text(ph, '#item-view');
  await ph.shot('repro-D1-8-05', true).catch(() => {});
  const beta = await ph.page.evaluate(() => localStorage.getItem('beta_look'));
  const coat = items['V8 coat herringbone'] || '', rain = items['V8 rain houndstooth'] || '', suit = items['V8 suit herringbone'] || '';
  const colorLine = (sheet.match(/Charcoal[^A-Z]{0,40}/) || [''])[0];
  const ev = { items, colorLine, notes: (preview.match(/[^.]*left out[^.]*/g) || []).slice(0, 6), beta };
  if (Object.keys(items).length !== 4 || beta === '1') throw new Error('not four pieces imported, or the Look beta on: ' + JSON.stringify(ev));
  if (suit !== 'navy|white|grey|herringbone') throw new Error('the suit lost its pattern or colors: ' + JSON.stringify(ev));
  const kept = coat.split('|')[1] || coat.split('|')[2] || rain.split('|')[1] || /·/.test(colorLine);
  const unsaid = !/pattern “Herringbone” left out/.test(preview) || !/second and third colors left out/.test(preview) || !/second color left out/.test(preview);
  L.verdict(!!kept || unsaid || coat.split('|')[3] !== 'solid', ev);
});
