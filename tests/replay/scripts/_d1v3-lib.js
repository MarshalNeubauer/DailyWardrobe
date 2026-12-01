// Shared helper for the D1-3-* reproductions (audit 2026-12-01, verifier 3; moved here by the fix round's lane G1).
// Starts its own lab (fresh kv) on BASE (env V3_BASE, default 10400, the D1-3 group's own ports 10400-10403; worker BASE+1) and, in
// this process, a static server of the app with faults at the network level on BASE+2 (BASE+3 forwards to the lab worker), so the
// service worker's own install and update fetches meet the faults too (Playwright's route never sees requests the service worker
// makes or answers in WebKit). Fresh profile d1v3-<name> per phone, kv .work/kv/d1v3-<name>.json. Nothing leaves 127.0.0.1.
const fs = require('fs'), cp = require('child_process'), http = require('http'), path = require('path');
const RP = require('../harness/paths.js');
const { openPhone, mock } = require(RP.H + 'phone.js');
const BASE = +(process.env.V3_BASE || 10400), FP = BASE + 2;
const FB = `http://127.0.0.1:${FP}/`, FW = `http://127.0.0.1:${FP + 1}/`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '));

// ---- the lab (worker only is used; its app port is idle)
let lab = null;
async function labUp(name) {
  const kv = RP.SCRATCH + `/kv/d1v3-${name}.json`; fs.rmSync(kv, { force: true }); try { fs.unlinkSync(RP.labInfo(BASE)) } catch {}
  lab = cp.spawn(process.execPath, [RP.H + 'lab.js', '--port', String(BASE), '--kv', kv], { stdio: ['ignore', 'ignore', 'pipe'] });
  let err = ''; lab.stderr.on('data', d => err += d);
  for (let i = 0; i < 80; i++) { await sleep(250); try { return JSON.parse(fs.readFileSync(RP.labInfo(BASE), 'utf8')) } catch {} }
  throw new Error('lab did not start ' + err)
}
async function labDown() { if (!lab) return; await sleep(1200); const p = lab; lab = null; p.kill(); await new Promise(r => { p.once('exit', r); setTimeout(r, 3000) }) }
process.on('exit', () => { if (lab) try { lab.kill() } catch {} });

// ---- the fault server: F.set(file, kind, times), F.clear(), F.down = true (every connection dropped)
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const ERRPAGE = '<!DOCTYPE html><html><head><title>Error</title></head><body><h1>Service unavailable</h1></body></html>';
const F = { rules: {}, down: false, log: [], set(file, kind, times = 1e9, ms) { this.rules[file] = { kind, times, ms } }, clear() { this.rules = {}; this.down = false } };
let servers = [];
function faultUp() {
  const APP = path.resolve(RP.APP);
  const serve = (rel, r) => { const f = path.join(APP, rel); if (!f.startsWith(APP)) { r.writeHead(403); return r.end() }
    fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end('not found') } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); r.end(d) }) };
  const a = http.createServer((q, r) => {
    if (F.down) return q.socket.destroy();
    const rel = decodeURIComponent(q.url.split('?')[0].split('#')[0]).replace(/^\/+/, '') || 'index.html';
    F.log.push(rel + (q.headers['service-worker'] ? ' [sw-script]' : ''));
    const f = F.rules[rel];
    if (f && f.times > 0) { f.times--; F.log.push('  -> ' + f.kind);
      if (f.kind === '404') { r.writeHead(404, { 'content-type': 'text/plain' }); return r.end('not found') }
      if (f.kind === 'slow') return setTimeout(() => serve(rel, r), f.ms || 15000);
      if (f.kind === 'html') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' }); return r.end(ERRPAGE) }
      r.writeHead(200, { 'content-type': MIME[path.extname(rel)] || 'text/plain', 'cache-control': 'no-cache' }); return r.end('') }   // 'empty'
    serve(rel, r) }).listen(FP, '127.0.0.1');
  const b = http.createServer((q, r) => { const p = http.request({ host: '127.0.0.1', port: BASE + 1, path: q.url, method: q.method, headers: q.headers }, pr => { r.writeHead(pr.statusCode, pr.headers); pr.pipe(r) });
    p.on('error', () => { try { q.socket.destroy() } catch {} }); q.pipe(p) }).listen(FP + 1, '127.0.0.1');
  servers = [a, b];
}

// ---- phones
const INIT = () => { window.__toasts = []; const hook = () => { const e = document.querySelector('#toast'); if (!e) return setTimeout(hook, 50);
  new MutationObserver(() => { const t = e.innerText.trim().replace(/\s+/g, ' '); if (t && window.__toasts[window.__toasts.length - 1] !== t) window.__toasts.push(t.slice(0, 220)) }).observe(e, { childList: true, subtree: true, characterData: true }) };
  document.addEventListener('DOMContentLoaded', hook) };
async function phone(name) { const ph = await openPhone({ profile: 'd1v3-' + name, fresh: true }); await ph.ctx.addInitScript(INIT); return ph }
const ready = (ph, ms = 30000) => waitFor(ph, () => window.appReady ? 'ready' : document.querySelector('#start-fail') ? 'card' : null, ms);
async function waitFor(ph, fn, ms = 20000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = await ph.page.evaluate(fn); if (v) return v } catch {} await sleep(250) } return null }
async function guard(ph) { const w = await ph.page.evaluate(() => localStorage.worker_url).catch(() => null); if (w && w !== FW) throw new Error('worker_url WRONG ' + w); return w }
async function swOn(ph) { for (let i = 0; i < 60; i++) { if (await ph.page.evaluate(() => !!navigator.serviceWorker.controller).catch(() => false)) return true; await sleep(250) } return false }
async function skipSetup(ph) { for (let i = 0; i < 12; i++) { if (await ph.page.locator('#su-skip:visible').count()) { await ph.tap('#su-skip'); await sleep(700); return true } await sleep(400) } return false }
async function sample(ph) { await ph.tap('#n-today').catch(() => {}); await sleep(600);
  if (await ph.page.locator('#kit-sample-link:visible').count()) { await ph.tap('#kit-sample-link'); for (let i = 0; i < 40 && (await ph.page.evaluate(() => HOOK.items.length).catch(() => 0)) < 20; i++) await sleep(250) }
  await sleep(2500) }
// bytes of each file in this version's service-worker cache
const cached = (ph, files) => ph.page.evaluate(async fs => { const k = (await caches.keys()).find(x => /^dw-v\d+$/.test(x)); if (!k) return 'no cache'; const c = await caches.open(k), o = {};
  for (const f of fs) { const r = await c.match(new URL(f, location.href).href); o[f] = r ? (await r.text()).length : 'missing' } return o }, files);
const toasts = ph => ph.page.evaluate(() => window.__toasts || []).catch(() => []);
const errLog = ph => ph.page.evaluate(() => { try { return JSON.parse(localStorage.err_log || '[]').map(e => e.m) } catch { return [] } }).catch(() => []);
async function coldStart(ph, url = FB + 'index.html') { await ph.kill(); await ph.open(); await ph.page.goto(url).catch(e => log('goto: ' + e.message.split('\n')[0])); return ready(ph) }
// a phone connected by the lab's invitation (through the forwarder, so it is "the lab's own server on the next port")
async function connected(name, info) { const ph = await phone(name); await ph.page.goto(`${FB}index.html#invite=${info.inviteCode}&w=${encodeURIComponent(FW)}`);
  await ready(ph); await sleep(1500); await skipSetup(ph); await sleep(800); await sample(ph); await swOn(ph); await guard(ph); return ph }

function verdict(ok, ev) { log('evidence:', ev); log(ok ? 'REPRODUCED' : 'NOT REPRODUCED') }
async function run(name, fn) {
  const phones = []; let code = 0;
  try { const info = await labUp(name); faultUp(); await fn(phones, info) } catch (e) { console.error(e); log('NO VERDICT (error)'); code = 2 }
  for (const p of phones) await p.kill().catch(() => {}); for (const s of servers) s.close(); await labDown(); process.exit(code)
}
module.exports = { RP, F, FB, FW, BASE, sleep, log, mock, phone, ready, waitFor, guard, swOn, skipSetup, sample, cached, toasts, errLog, coldStart, connected, verdict, run };
