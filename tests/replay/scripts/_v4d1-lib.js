// Shared helper for the D1-4-* reproductions (verifier 4, audit 2026-12-01: a brand-new user's first day). Each script passes its lab
// port: replay group 4's (9640, app; 9641, worker), so they run after the W*-4-* scripts; fresh profile verify4-<name>, fresh kv
// verify4-<name>.json. The phone and the lab's server are set to Tue Dec 1 2026, 09:00 Kuwait (a workday, with Wed and Thu left in the
// week), so the result doesn't depend on the day the run happens.
const fs = require('fs'), cp = require('child_process');
const RP = require('../harness/paths.js');
const H = RP.H;
const { openPhone, setWorldTime } = require(H + 'phone.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '));
const DAY = '2026-12-01T09:00:00+03:00';
let lab = null, PORT = 0;
async function labUp(port, name) {
  PORT = port; const kv = RP.SCRATCH + `/kv/verify4-${name}.json`; fs.rmSync(kv, { force: true }); try { fs.unlinkSync(RP.labInfo(port)) } catch {}
  lab = cp.spawn(process.execPath, [H + 'lab.js', '--port', String(port), '--kv', kv], { stdio: ['ignore', 'ignore', 'pipe'] });
  let err = ''; lab.stderr.on('data', d => err += d);
  for (let i = 0; i < 80; i++) { await sleep(250); try { const j = JSON.parse(fs.readFileSync(RP.labInfo(port), 'utf8')); if (await fetch(`http://127.0.0.1:${port + 1}/__mock/log`).then(r => r.ok).catch(() => false)) return { ...j, APP: `http://127.0.0.1:${port}/index.html` } } catch {} }
  throw new Error('lab did not start ' + err)
}
async function labDown() { if (!lab) return; await sleep(1200); const p = lab; lab = null; p.kill(); await new Promise(r => { p.once('exit', r); setTimeout(r, 3000) }) }
process.on('exit', () => { if (lab) try { lab.kill() } catch {} });
// a fresh phone on the fixed day (set before the first page loads)
async function phone(name) { const ph = await openPhone({ profile: 'verify4-' + name, fresh: true, timezoneId: 'Asia/Kuwait' }); await setWorldTime(ph, PORT, DAY); return ph }
async function guard(ph) { const w = await ph.page.evaluate(() => localStorage.worker_url).catch(() => null); if (w && w !== `http://127.0.0.1:${PORT + 1}/`) throw new Error('worker_url WRONG ' + w); return w }
const vis = (ph, s) => ph.page.locator(s).first().isVisible().catch(() => false);
const text = async (ph, s) => ((await ph.page.locator(s).first().innerText().catch(() => '')) || '').replace(/\s+/g, ' ');
async function tapEl(ph, l) { await l.scrollIntoViewIfNeeded().catch(() => {}); await sleep(150); const b = await l.boundingBox(); if (!b) throw new Error('not visible'); await ph.tapAt(b.x + b.width / 2, b.y + b.height / 2); await sleep(500) }
async function tapText(ph, re, scope = 'body') {
  const l = ph.page.locator(`${scope} :is(button,a,label,[role=button])`).filter({ hasText: re }); const n = await l.count();
  for (let i = 0; i < n; i++) { const e = l.nth(i); if (await e.isVisible().catch(() => false)) return tapEl(ph, e) }
  throw new Error('no visible control ' + re)
}
const toastNow = ph => ph.page.evaluate(() => { const t = document.querySelector('#toast'); return t && t.classList.contains('on') ? t.innerText.replace(/\s+/g, ' ') : '' });
// a bare first open (no link): the setup's Next to the last step (All set), stopping there
async function setupToEnd(ph) { for (let i = 0; i < 10; i++) { const t = await text(ph, '#su-title'); if (/All set/i.test(t)) return true; if (!await vis(ph, '#su-next')) return false; await tapEl(ph, ph.page.locator('#su-next')); await sleep(250) } return false }
async function sample(ph) { await tapEl(ph, ph.page.locator('#setup #kit-sample-link, #kit-sample-link').first()); for (let i = 0; i < 40 && await ph.page.evaluate(() => HOOK.items.length) < 20; i++) await sleep(250); await sleep(2500) }
function verdict(ok, ev) { log('evidence:', ev); log(ok ? 'REPRODUCED' : 'NOT REPRODUCED') }
async function run(port, name, fn) {
  const phones = []; let code = 0;
  try { const info = await labUp(port, name); await fn(phones, info) } catch (e) { console.error(e); log('NO VERDICT (error)'); code = 2 }
  for (const p of phones) await p.kill().catch(() => {}); await labDown(); process.exit(code)
}
module.exports = { RP, sleep, log, labUp, labDown, phone, guard, vis, text, tapEl, tapText, toastNow, setupToEnd, sample, verdict, run };
