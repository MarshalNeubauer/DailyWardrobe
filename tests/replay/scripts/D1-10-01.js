// D1-10-01: a piece renamed on its item sheet (Name & notes > Name) kept its old name on Today's pieces card (summary line and row)
// until the page was reloaded (wardrobe.js setItemField never called planDirty). REPRODUCED = Today still says the old name after the
// rename. Lab port 9700 (verifier 10's group), fresh profile d1v10-d01.
const L = require('./_d1v10-lib.js');
const NEW = 'Renamed Navy';
async function pieces(ph) {
  await ph.tap('#n-today'); await L.sleep(1500);
  const sum = await L.text(ph, '#today [data-act="listTap"]');
  if (!await L.vis(ph, '#today .rowtap')) { await L.tapEl(ph, ph.page.locator('#today [data-act="listTap"]').first()); await L.sleep(900) }
  const rows = await ph.page.evaluate(() => [...document.querySelectorAll('#today .rowtap')].map(e => e.textContent.replace(/\s+/g, ' ').trim()));
  return { sum, rows }
}
L.run(9700, 'd01', async (phones, info) => {
  const ph = await L.phone('d01'); phones.push(ph);
  await L.worldTime(ph, '2026-12-01T09:00:00+03:00'); await L.join(ph, info);
  const n = await L.importCsv(ph, 'Type,Colour,Second colour,Pattern,Name,Vest\nSuit,Navy,,Solid,Old suit,\nDress shirt,White,,Solid,,\nTie,Burgundy,,Solid,,\nShoes,Black,,,,\nBelt,Black,,,,\n');
  const before = await pieces(ph);
  // Wardrobe > tap the suit > Name & notes > Name > type > Enter > close the sheet
  await ph.tap('#n-wardrobe'); await L.sleep(900);
  const suitId = await ph.page.evaluate(() => HOOK.items.find(i => i.type === 'suit').id);   // inspection only: which box to tap
  await L.tapEl(ph, ph.page.locator(`#wardrobe .giopen[data-id="${suitId}"]`)); await L.sleep(1000);
  if (!await L.vis(ph, '#ivbody .wf-name')) await L.tapEl(ph, ph.page.locator('#item-view [data-act="ckHeadTap"]', { hasText: 'Name & notes' }).first());
  await L.tapEl(ph, ph.page.locator('#ivbody .wf-name').first());
  await ph.page.keyboard.press('Control+A'); await ph.page.keyboard.type(NEW, { delay: 5 }); await ph.page.keyboard.press('Enter'); await L.sleep(500);
  await L.tapEl(ph, ph.page.locator('#item-view [data-act="itemCloseTap"]').first()); await L.sleep(800);
  const grid = (await L.text(ph, '#wardrobe')).includes(NEW);
  const saved = await ph.page.evaluate(id => HOOK.items.find(i => i.id === id).name, suitId);
  const after = await pieces(ph);
  await ph.page.reload(); await ph.ready(); await L.sleep(3000); await L.guard(ph);
  const reload = await pieces(ph);
  const ev = { items: n, before, grid, saved, after, reload, errors: ph.errors };
  if (!(before.sum.includes('Old suit') && saved === NEW && grid && reload.sum.includes(NEW))) { L.log('evidence:', ev); throw new Error('the rename did not happen as the steps say') }
  const stale = !after.sum.includes(NEW) && after.sum.includes('Old suit');
  if (!stale && !(after.sum.includes(NEW) && after.rows.some(r => r.includes(NEW)))) { L.log('evidence:', ev); throw new Error('Today shows neither name') }
  L.verdict(stale, ev);
});
