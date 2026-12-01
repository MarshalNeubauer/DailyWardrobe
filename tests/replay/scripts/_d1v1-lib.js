// Shared helper for the D1-1-* reproductions (audit 2026-12-01, verifier 1; moved here by fix lane G3). Lab port 9610 (verifier 1's port group);
// Fresh profile d1v1-<name>, fresh kv d1v1-<name>.json.
const fs = require('fs'), cp = require('child_process');
const RP = require('../harness/paths.js');
const H = RP.H;
const P = require(H + 'phone.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '));
let lab = null, PORT = 0, KV = '';
// start (or restart with keep=true, same kv) a lab; app = an app copy (default today's)
async function labUp(port, name, { keep = false, app } = {}) {
  PORT = port; KV = RP.SCRATCH + `/kv/d1v1-${name}.json`; if (!keep) fs.rmSync(KV, { force: true }); try { fs.unlinkSync(RP.labInfo(port)) } catch {}
  const args = [H + 'lab.js', '--port', String(port), '--kv', KV]; if (app) args.push('--app', app);
  lab = cp.spawn(process.execPath, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  let err = ''; lab.stderr.on('data', d => err += d);
  for (let i = 0; i < 80; i++) { await sleep(250); try { const j = JSON.parse(fs.readFileSync(RP.labInfo(port), 'utf8')); if (await fetch(`http://127.0.0.1:${port + 1}/__mock/log`).then(r => r.ok).catch(() => false)) return { ...j, APP: `http://127.0.0.1:${port}/index.html` } } catch {} }
  throw new Error('lab did not start ' + err)
}
async function labDown() { if (!lab) return; await sleep(1200); const p = lab; lab = null; p.kill(); await new Promise(r => { p.once('exit', r); setTimeout(r, 3000) }) }
process.on('exit', () => { if (lab) try { lab.kill() } catch {} });
const mock = (w, b) => P.mock(PORT, w, b);
const phone = (name, o = {}) => P.openPhone({ profile: 'd1v1-' + name, fresh: true, timezoneId: 'Asia/Kuwait', ...o });
async function guard(ph) { const w = await ph.page.evaluate(() => localStorage.worker_url).catch(() => null); if (w && w !== `http://127.0.0.1:${PORT + 1}/`) throw new Error('worker_url WRONG ' + w); return w }
const vis = (ph, s) => ph.page.locator(s).first().isVisible().catch(() => false);
const text = async (ph, s) => ((await ph.page.locator(s).first().innerText().catch(() => '')) || '');
async function tapEl(ph, l) { await l.scrollIntoViewIfNeeded().catch(() => {}); await sleep(150); const b = await l.boundingBox(); if (!b) throw new Error('not visible'); await ph.tapAt(b.x + b.width / 2, b.y + b.height / 2); await sleep(500) }
async function tapText(ph, re, scope = 'body') {
  const l = ph.page.locator(`${scope} :is(button,a,label,[role=button],summary)`).filter({ hasText: re }); const n = await l.count();
  for (let i = 0; i < n; i++) { const e = l.nth(i); if (await e.isVisible().catch(() => false)) return tapEl(ph, e) }
  throw new Error('no visible control ' + re)
}
const tryTap = (ph, re, scope) => tapText(ph, re, scope).then(() => true, () => false);
const worldTime = (ph, iso) => P.setWorldTime(ph, PORT, iso);
// Add > Import from a spreadsheet
async function importCsv(ph, csv) {
  const f = RP.SCRATCH + '/d1v1-import.csv'; fs.writeFileSync(f, csv);
  await ph.tap('#n-wardrobe'); await sleep(800); if (!await tryTap(ph, /spreadsheet/i)) { await ph.tap('#ward-add'); await sleep(900); await ph.tap('#add-import') }
  await sleep(800); await ph.page.setInputFiles('input[accept*=csv]', f); await sleep(1200);
  await ph.tap('#kit-imp'); await sleep(2500); await ph.tap('#n-today'); await sleep(1200);
}
// the server's wardrobe:v1 items (decoded)
async function serverItems() {
  const kv = await mock('kv-dump'); const k = Object.keys(kv).find(x => /wardrobe:v1$/.test(x)); if (!k) return null;
  const e = kv[k]; const txt = e.b ? Buffer.from(e.v, 'base64').toString() : e.v; const j = JSON.parse(txt); return (j.data || j).items || []
}
async function openSettingsCat(ph, cat) {
  await ph.tap('header .hbtns button[data-act="setOpenTap"]'); await sleep(1000);
  const h = ph.page.locator(`#sc-${cat} .scat-head`); if (await h.getAttribute('aria-expanded') !== 'true') { await tapEl(ph, h) } await sleep(800)
}
function verdict(ok, ev) { log('evidence:', ev); log(ok ? 'REPRODUCED' : 'NOT REPRODUCED') }
async function run(port, name, fn) {
  const phones = []; let code = 0;
  try { await fn(phones) } catch (e) { console.error(e); log('NO VERDICT (error)'); code = 2 }
  for (const p of phones) await p.kill().catch(() => {}); await labDown(); process.exit(code)
}
module.exports = { RP, P, sleep, log, labUp, labDown, mock, phone, guard, vis, text, tapEl, tapText, tryTap, worldTime, importCsv, serverItems, openSettingsCat, verdict, run };
