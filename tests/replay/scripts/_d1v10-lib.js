// Shared helper for the D1-10-* reproductions (audit 2026-12-01, verifier 10; moved here by fix lane G3). Lab port 9700 (verifier 10's port group);
// fresh profile d1v10-<name>, fresh kv d1v10-<name>.json.
const fs = require('fs'), cp = require('child_process');
const RP = require('../harness/paths.js');
const H = RP.H;
const { openPhone, setWorldTime } = require(H + 'phone.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '));
let lab = null, PORT = 0, KV = '';
async function labUp(port, name) {
  PORT = port; KV = RP.SCRATCH + `/kv/d1v10-${name}.json`; fs.mkdirSync(RP.SCRATCH + '/kv', { recursive: true }); fs.rmSync(KV, { force: true }); try { fs.unlinkSync(RP.labInfo(port)) } catch {}
  lab = cp.spawn(process.execPath, [H + 'lab.js', '--port', String(port), '--kv', KV], { stdio: ['ignore', 'ignore', 'pipe'] });
  let err = ''; lab.stderr.on('data', d => err += d);
  for (let i = 0; i < 80; i++) { await sleep(250); try { const j = JSON.parse(fs.readFileSync(RP.labInfo(port), 'utf8')); if (await fetch(`http://127.0.0.1:${port + 1}/__mock/log`).then(r => r.ok).catch(() => false)) return { ...j, APP: `http://127.0.0.1:${port}/index.html` } } catch {} }
  throw new Error('lab did not start ' + err)
}
async function labDown() { if (!lab) return; await sleep(1200); const p = lab; lab = null; p.kill(); await new Promise(r => { p.once('exit', r); setTimeout(r, 3000) }) }
process.on('exit', () => { if (lab) try { lab.kill() } catch {} });
const phone = name => openPhone({ profile: 'd1v10-' + name, fresh: true, timezoneId: 'Asia/Kuwait' });
async function guard(ph) { const w = await ph.page.evaluate(() => localStorage.worker_url).catch(() => null); if (w && w !== `http://127.0.0.1:${PORT + 1}/`) throw new Error('worker_url WRONG ' + w); return w }
const vis = (ph, s) => ph.page.locator(s).first().isVisible().catch(() => false);
const text = async (ph, s) => ((await ph.page.locator(s).first().innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim();
async function tapEl(ph, l) { await l.scrollIntoViewIfNeeded().catch(() => {}); await sleep(150); const b = await l.boundingBox(); if (!b) throw new Error('not visible'); await ph.tapAt(b.x + b.width / 2, b.y + b.height / 2); await sleep(500) }
async function tapText(ph, re, scope = 'body') {
  const l = ph.page.locator(`${scope} :is(button,a,label,[role=button],summary)`).filter({ hasText: re }); const n = await l.count();
  for (let i = 0; i < n; i++) { const e = l.nth(i); if (await e.isVisible().catch(() => false)) return tapEl(ph, e) }
  throw new Error('no visible control ' + re)
}
const tryTap = (ph, re, scope) => tapText(ph, re, scope).then(() => true, () => false);
const worldTime = (ph, iso) => setWorldTime(ph, PORT, iso);
async function join(ph, info) {
  await ph.page.goto(info.inviteLink); await ph.ready(); await sleep(2500); await guard(ph);
  for (let i = 0; i < 12 && await vis(ph, '#su-next'); i++) { await ph.tap('#su-next'); await sleep(600) }
  await sleep(800); for (let i = 0; i < 6 && await vis(ph, '#kit-next'); i++) { await ph.tap('#kit-next'); await sleep(700) }
  await sleep(600); if (await vis(ph, '#add .pback')) await ph.tap('#add .pback'); await sleep(500);
  if (await vis(ph, '#n-today')) await ph.tap('#n-today'); await sleep(800)
}
async function importCsv(ph, csv) {
  const f = RP.SCRATCH + '/d1v10-import.csv'; fs.mkdirSync(RP.SCRATCH, { recursive: true }); fs.writeFileSync(f, csv);
  if (!await tryTap(ph, /spreadsheet/i)) { if (await vis(ph, '#add .pback')) await ph.tap('#add .pback'); await sleep(500);
    await ph.tap('#n-wardrobe'); await sleep(800); if (!await tryTap(ph, /spreadsheet/i)) { await ph.tap('#ward-add'); await sleep(900); await ph.tap('#add-import') } }
  await sleep(800); await ph.page.setInputFiles('input[accept*=csv]', f); await sleep(1200);
  await ph.tap('#kit-imp'); await sleep(2500); await ph.tap('#n-today'); await sleep(1200);
  return ph.page.evaluate(() => HOOK.items.length)
}
function verdict(ok, ev) { log('evidence:', ev); log(ok ? 'REPRODUCED' : 'NOT REPRODUCED') }
async function run(port, name, fn) {
  const phones = []; let code = 0;
  try { const info = await labUp(port, name); await fn(phones, info) } catch (e) { console.error(e); log('NO VERDICT (error)'); code = 2 }
  for (const p of phones) await p.kill().catch(() => {}); await labDown(); process.exit(code)
}
module.exports = { RP, sleep, log, labUp, labDown, phone, guard, vis, text, tapEl, tapText, tryTap, worldTime, join, importCsv, verdict, run };
