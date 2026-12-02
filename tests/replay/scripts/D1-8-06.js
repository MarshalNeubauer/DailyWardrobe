// D1-8-06 (audit 2026-12-01): on the pattern sheet (item sheet > Pattern) of a plain suit, the "Solid" tile and the large preview were
// drawn with evenly spaced diagonal light lines (the drawings' twill grain, scaled up to the sheet's large tiles), which read as a stripe.
// colpick.js renderPatPick, draw.js swatchSVG / itemThumb, draw-tex.js plainTile. Lab on port 9680 (group 8), fresh profile verify8-d06.
// A person's taps: join by invitation, Add > Import from a spreadsheet (a plain navy suit), the suit's item sheet, its Pattern button.
// Inspection only: the tiles' drawn markup (an SVG pattern with lines in it is the grain).
// REPRODUCED when the Solid tile or the large preview (Solid chosen) draws any line in its cloth.
const fs = require('fs');
const L = require('./_v4d1-lib.js');
const CSV = 'Type,Colour,Second colour,Third colour,Pattern,Material,Name\nSuit,Navy,,,Solid,Wool,V8 plain suit\nSuit,Charcoal,,,Pinstripe,Wool,V8 pin suit\n';
L.run(9680, 'd06', async (phones, info) => {
  const ph = await L.phone('d06'); phones.push(ph);
  await ph.page.goto(info.inviteLink); await ph.ready(); await L.sleep(2500); await L.guard(ph);
  for (let i = 0; i < 12 && await L.vis(ph, '#su-next'); i++) { await ph.tap('#su-next'); await L.sleep(600) }
  await L.sleep(800); for (let i = 0; i < 6 && await L.vis(ph, '#kit-next'); i++) { await ph.tap('#kit-next'); await L.sleep(700) }
  if (await L.vis(ph, '#add .pback')) await ph.tap('#add .pback'); await L.sleep(500);
  const f = L.RP.SCRATCH + '/d1-8-06.csv'; fs.writeFileSync(f, CSV);
  await ph.tap('#n-wardrobe'); await L.sleep(900); await ph.tap('#ward-add'); await L.sleep(900); await ph.tap('#add-import'); await L.sleep(1200);
  await ph.page.locator('#kitsheet input[type=file]').first().setInputFiles(f); await L.sleep(2500); await ph.tap('#kit-imp'); await L.sleep(4000);
  await ph.tap('#n-wardrobe'); await L.sleep(900);
  await ph.page.evaluate(() => { if ('CK_OPEN' in HOOK) HOOK.CK_OPEN['*'] = true });   // the sheet's fields are in folded sections
  const card = ph.page.locator('#wardrobe .gi').filter({ hasText: /V8 plain suit/ }).first();
  await L.tapEl(ph, card); await L.sleep(1200);
  await L.tapEl(ph, ph.page.locator('#item-view .patbtn').first()); await L.sleep(1200);
  const st = await ph.page.evaluate(() => {
    const lines = el => el ? el.querySelectorAll('pattern path, pattern line').length : -1;
    const solid = document.querySelector('#col-sheet .cptile[data-c="solid"] svg'), big = document.querySelector('#col-sheet .cppatbig svg');
    const pin = document.querySelector('#col-sheet .cptile[data-c="pinstripe"] svg');
    return { title: (document.querySelector('#col-title') || {}).textContent || '', sel: HOOK.colPick && HOOK.colPick.sel, solidLines: lines(solid), bigLines: lines(big),
      pinDrawn: !!pin && pin.querySelectorAll('pattern rect').length > 1, solidFill: solid ? (solid.querySelector('pattern rect') || {}).getAttribute?.('fill') : null };
  });
  await ph.shot('repro-D1-8-06', true).catch(() => {});
  if (st.title !== 'Choose the pattern' || st.sel !== 'solid' || st.solidLines < 0 || st.bigLines < 0) throw new Error('the pattern sheet did not open on Solid: ' + JSON.stringify(st));
  if (!st.pinDrawn) throw new Error('the pinstripe tile is no longer drawn: ' + JSON.stringify(st));
  L.verdict(st.solidLines > 0 || st.bigLines > 0, st);
});
