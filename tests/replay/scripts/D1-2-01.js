// D1-2-01: offline, the update toast's Update says "Couldn't download the new version. Try again when you are online."
// although the new service worker is already installed and waiting (about.js updateNow: `await reg.update()` rejects
// offline and fails before looking at reg.waiting). Relaunching offline starts the new version without trouble.
// Own port 10406 (lab 10406, worker 10407; audit 2026-12-01 verifier 2, moved here by the fix round's lane G1), fresh profile
// d1v2-d01, fresh kv .work/kv/d1v2-d01.json. "next" = the app under test with CACHE bumped by one.  node tests/replay/run.js --only D1-2-01
// D101_FULL=1 follows the tester's longer path (an offline open first, then the toast on return after a minute).
const fs = require('fs'), path = require('path'), cp = require('child_process');
const RP = require('../harness/paths.js');
const { openPhone } = require(RP.H + 'phone.js');
const PORT = +(process.env.D101_PORT || 10406), FULL = process.env.D101_FULL === '1';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '));

// the next release: a copy of today's app with CACHE one above
function makeNext() {
  const dst = RP.SCRATCH + '/builds/d101-next';
  fs.rmSync(dst, { recursive: true, force: true });
  // (entry by entry, the tests left out: .work, where the copy goes, is inside the checkout)
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(RP.APP)) if (!/^(\.git|node_modules|tests)$/.test(e)) fs.cpSync(path.join(RP.APP, e), path.join(dst, e), { recursive: true });
  const sw = path.join(dst, 'sw.js'); let t = fs.readFileSync(sw, 'utf8'); const v = +/const CACHE='dw-v(\d+)'/.exec(t)[1];
  fs.writeFileSync(sw, t.replace(/const CACHE='dw-v\d+'/, `const CACHE='dw-v${v + 1}'`));
  return { dst, old: v, next: v + 1 };
}
let lab = null;
const KV = RP.SCRATCH + '/kv/d1v2-d01.json';
async function labUp(app) {
  try { fs.unlinkSync(RP.labInfo(PORT)) } catch {}
  const args = [RP.H + 'lab.js', '--port', String(PORT), '--kv', KV]; if (app) args.push('--app', app);
  lab = cp.spawn(process.execPath, args, { stdio: ['ignore', 'ignore', 'pipe'] }); let err = ''; lab.stderr.on('data', d => err += d);
  for (let i = 0; i < 80; i++) { await sleep(250); try { return JSON.parse(fs.readFileSync(RP.labInfo(PORT), 'utf8')) } catch {} }
  throw new Error('lab did not start ' + err);
}
async function labDown() { if (!lab) return; await sleep(1200); const p = lab; lab = null; p.kill(); await new Promise(r => { p.once('exit', r); setTimeout(r, 3000) }) }
process.on('exit', () => { if (lab) try { lab.kill() } catch {} });

async function guard(ph) { const w = await ph.page.evaluate(() => localStorage.worker_url).catch(() => null); if (w && w !== `http://127.0.0.1:${PORT + 1}/`) throw new Error('worker_url WRONG ' + w); return w }
const toastText = ph => ph.page.evaluate(() => { const t = document.querySelector('#toast'); return t && getComputedStyle(t).visibility !== 'hidden' ? t.innerText.replace(/\s+/g, ' ').trim() : '' }).catch(() => '');
async function waitToast(ph, re, ms) { const end = Date.now() + ms; while (Date.now() < end) { const t = await toastText(ph); if (re.test(t)) return t; await sleep(250) } return null }
async function toastsFor(ph, ms) { const s = new Set(), end = Date.now() + ms; while (Date.now() < end) { const t = await toastText(ph); if (t) s.add(t); await sleep(250) } return [...s] }
const swVer = ph => ph.page.evaluate(async () => { const c = navigator.serviceWorker.controller; if (!c) return null; const ch = new MessageChannel(); const p = new Promise(r => { ch.port1.onmessage = e => r(e.data && e.data.version); setTimeout(() => r(null), 3000) }); c.postMessage({ type: 'version' }, [ch.port2]); return p });
const waiting = ph => ph.page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return r && r.waiting ? r.waiting.state : null });

(async () => {
  let code = 0, ph = null;
  try {
    const N = makeNext(); fs.rmSync(KV, { force: true });
    const info = await labUp(null);
    const APP = info.appUrl || `http://127.0.0.1:${PORT}/index.html`;
    ph = await openPhone({ profile: 'd1v2-d01', fresh: true });
    await ph.page.goto(info.inviteLink); await ph.ready(); await sleep(4000); await guard(ph);
    await ph.reopen(APP); await ph.ready(); await sleep(2500); await guard(ph);
    const ev = { versions: N, start: await swVer(ph) };
    await ph.kill(); await labDown();
    let t = null;
    if (FULL) {
      // opens while the server can't be reached, then the server comes back with the next build; return to the foreground after a minute
      await ph.reopen(APP); await ph.ready(); await sleep(3000); ev.offlineOpen = await swVer(ph);
      await labUp(N.dst); await ph.background(); await sleep(61000); await ph.foreground();
      t = await waitToast(ph, /new version/i, 20000);
    } else {
      await labUp(N.dst); await ph.reopen(APP); await ph.ready(); await guard(ph);
      t = await waitToast(ph, /new version/i, 20000);
    }
    ev.toast = t;
    for (let i = 0; i < 60 && await waiting(ph) !== 'installed'; i++) await sleep(250);
    ev.waitingBeforeOffline = await waiting(ph); ev.runningBeforeTap = await swVer(ph);
    await labDown();   // the connection goes
    if (!(await toastText(ph)).match(/new version/i)) throw new Error('update toast gone before the tap');
    const b = await ph.page.$('#toast button'); const bb = await b.boundingBox(); await ph.tapAt(bb.x + bb.width / 2, bb.y + bb.height / 2);
    ev.toastsAfterTap = await toastsFor(ph, 6000);
    ev.waitingAfterTap = await waiting(ph).catch(e => 'ERR ' + e.message); ev.runningAfterTap = await swVer(ph).catch(() => 'gone');
    await ph.shot('after-tap');
    // control: kill and relaunch, still offline
    await ph.reopen(APP); await ph.ready(); await sleep(2000); ev.offlineRelaunch = await swVer(ph);
    const bad = ev.toastsAfterTap.some(x => /Couldn.t download the new version/.test(x));
    log('evidence:', ev);
    log(bad && ev.waitingBeforeOffline === 'installed' && ev.runningAfterTap === N.old && ev.offlineRelaunch === N.next ? 'REPRODUCED' : 'NOT REPRODUCED');
  } catch (e) { console.error(e); log('NO VERDICT (error)'); code = 2 }
  if (ph) await ph.kill().catch(() => {}); await labDown(); process.exit(code);
})();
