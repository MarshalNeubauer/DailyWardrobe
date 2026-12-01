// Shared helper for the D1-6-* reproductions (audit 2026-12-01, verifier 6; moved here by fix lane G3). Lab port 9660 (verifier 6's port group);
// fresh profiles d1v6-<name>-<phone>, fresh kv d1v6-<name>.json.
// Two phones join one tester invitation; every change is a tap; page.evaluate only reads state.
const fs = require('fs'), cp = require('child_process');
const RP = require('../harness/paths.js');
const P = require(RP.H + 'phone.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' '));
let lab = null, PORT = 0, W = '', APP = '', NAME = '', off = 0;
const phones = [];
const worldNow = () => Date.now() + off;
const up = () => fetch(W + '__mock/log').then(r => r.ok).catch(() => false);
async function labUp(port, name) {
  PORT = port; NAME = name; W = `http://127.0.0.1:${port + 1}/`; APP = `http://127.0.0.1:${port}/index.html`;
  if (await up()) throw new Error('something already listens on ' + (port + 1));
  const kv = RP.SCRATCH + `/kv/d1v6-${name}.json`; fs.rmSync(kv, { force: true });
  lab = cp.spawn(process.execPath, [RP.H + 'lab.js', '--port', String(port), '--kv', kv], { stdio: ['ignore', 'ignore', 'pipe'] });
  let err = ''; lab.stderr.on('data', d => err += d);
  for (let i = 0; i < 80 && !await up(); i++) await sleep(250);
  if (!await up()) throw new Error('lab did not start ' + err);
}
async function labDown() { for (const p of phones) await p.kill().catch(() => {}); if (!lab) return; await sleep(1200); const p = lab; lab = null; p.kill(); await new Promise(r => { p.once('exit', r); setTimeout(r, 3000) }) }
process.on('exit', () => { if (lab) try { lab.kill() } catch {} });
async function serverTime(t) { off = new Date(t).getTime() - Date.now(); await P.mock(PORT, 'clock', { at: new Date(t).toISOString() }) }
async function invite(name) {
  const r = await fetch(W + 'invites', { method: 'POST', headers: { 'content-type': 'application/json', 'x-app-token': 'owner-secret' }, body: JSON.stringify({ name }) });
  const j = await r.json(); const code = j.code || (j.invite && j.invite.code); return `${APP}#invite=${code}&w=${encodeURIComponent(W)}`;
}
async function guard(ph) { const w = await ph.page.evaluate(() => localStorage.worker_url || null); if (w && w !== W) throw new Error('worker_url WRONG ' + w) }
async function skipSetup(ph) { for (let i = 0; i < 4; i++) { const s = await ph.page.$('#setup:not([hidden]) button:has-text("Skip")'); if (s && await s.isVisible()) { await s.click(); await sleep(600) } else break } }
async function join(tag, link) {
  const ph = await P.openPhone({ profile: `d1v6-${NAME}-${tag}`, fresh: true, time: worldNow() }); phones.push(ph);
  await ph.page.goto(link); await ph.ready(); await sleep(1500); await guard(ph); await skipSetup(ph); return ph;
}
const CSV = 'Type,Colour,Pattern,Name\nSuit,Navy,Solid,Navy suit\nBlazer,Navy,Solid,Blue blazer\nTrousers,Grey,Solid,Grey trousers\n' +
  'Dress shirt,White,Solid,White shirt\nDress shirt,Light blue,Solid,Blue shirt\nTie,Burgundy,Solid,Burgundy tie\nShoes,Black,,Black oxfords\nBelt,Black,,Black belt\n';
const ROWS4 = 'Type,Colour,Pattern,Name\nTie,Yellow,Solid,Yellow tie\nTie,Purple,Solid,Purple tie\nDress shirt,Lavender,Solid,Lavender shirt\nShoes,Tan,,Tan loafers\n';
async function openImport(ph) { await ph.tap('#n-wardrobe'); await sleep(700);
  if (!await ph.page.locator('#ward-add').isVisible()) { await ph.page.keyboard.press('Escape'); await sleep(500); await ph.tap('#n-today'); await sleep(600); await ph.tap('#n-wardrobe'); await sleep(700) }
  await ph.tap('#ward-add'); await sleep(700); await ph.tap('#add-import'); await sleep(900) }
async function importRows(ph, csv, min) {
  await openImport(ph); await ph.page.fill('#kit-paste', csv); await sleep(800); await ph.tap('#kit-imp'); await sleep(1800);
  const n = await ph.page.evaluate(() => HOOK.items.length); if (n < min) throw new Error('import gave ' + n);
  await ph.page.keyboard.press('Escape').catch(() => {}); await sleep(400); return n;
}
async function backup(ph) { await ph.background(); await sleep(2500); await ph.foreground(); await sleep(2000) }
async function later(ph, ms = 70000) { await ph.advance(ms); await backup(ph) }
async function tick(phs, ms) { const t = Math.max(...phs.map(p => p.now())) + ms; for (const p of phs) await p.setTime(t); await serverTime(t) }
async function tapBox(ph, l) { await l.scrollIntoViewIfNeeded({ timeout: 8000 }).catch(() => {}); const b = await l.boundingBox(); if (!b) throw new Error('not visible'); await ph.tapAt(b.x + b.width / 2, b.y + b.height / 2); await sleep(600) }
async function openItem(ph, name) {
  for (let k = 0; k < 4; k++) { await ph.tap('#n-wardrobe'); await sleep(700); if (await ph.page.evaluate(() => !document.querySelector('#wardrobe').hidden && document.querySelectorAll('.gi').length > 0)) break }
  await ph.page.evaluate(() => { if ('CK_OPEN' in HOOK) HOOK.CK_OPEN['*'] = true });   // read-only helper the tester used to expand groups
  const id = await ph.page.evaluate(n => { const i = HOOK.items.find(x => x.name === n); if (!i) return null; const e = document.querySelector(`#gi-${i.id} .giopen`); if (e) e.scrollIntoView({ block: 'center' }); return i.id }, name);
  if (!id) throw new Error('no item ' + name); await sleep(300);
  const b = await ph.page.locator(`#gi-${id} .giopen`).boundingBox(); await ph.tapAt(b.x + b.width / 2, b.y + b.height / 3); await sleep(900); return id;
}
async function rename(ph, from, to) {
  await openItem(ph, from); const i = ph.page.locator('#item-view input.wf-name:visible').first(); await i.fill(to); await i.press('Tab');
  await tapBox(ph, ph.page.locator('#item-view button:visible', { hasText: /^Done$/ }).first());
}
async function watchToasts(ph) { await ph.page.evaluate(() => { if (window.__tw) return; window.__tw = []; const seen = () => { for (const sel of ['#toast', '#undo-fab']) { const t = document.querySelector(sel); if (!t) continue; const s = (sel + ': ' + (t.innerText || '')).replace(/\s+/g, ' ').trim(); if (s.length > sel.length + 2 && !window.__tw.includes(s)) window.__tw.push(s) } };
  new MutationObserver(seen).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true }) }) }
const toasts = ph => ph.page.evaluate(() => window.__tw || []);
const names = ph => ph.page.evaluate(() => HOOK.items.map(i => i.name || i.type).sort());
async function server() {
  const d = await P.mock(PORT, 'kv-dump'); const k = Object.keys(d).find(k => /wardrobe:v1$/.test(k)); if (!k) return null;
  let v = d[k].v; if (d[k].b) v = Buffer.from(v, 'base64').toString(); const j = JSON.parse(v); const data = j.data || j;
  return (data.items || []).filter(i => !i.deleted);
}
const kvPuts = async () => (await P.mock(PORT, 'log')).kvPut;   // the server's KV writes so far (lab.js /__mock/log)
async function gear(ph) { await ph.page.evaluate(() => scrollTo(0, 0)); await sleep(300); await tapBox(ph, ph.page.locator('header .hbtns button[data-act="setOpenTap"]')); await sleep(300) }
const settingsOpen = ph => ph.page.evaluate(() => { const m = document.querySelector('#settings-modal'); return !!(m && !m.hidden && m.getBoundingClientRect().height > 0) });
async function closeSettings(ph) { const l = ph.page.locator('#settings-modal button:visible', { hasText: /^Done$/ }).first(); if (await l.count()) await tapBox(ph, l); else await ph.page.keyboard.press('Escape'); await sleep(600) }
function verdict(ok, ev) { log('evidence:', ev); log(ok ? 'REPRODUCED' : 'NOT REPRODUCED') }
async function run(port, name, t0, fn) {
  let code = 0;
  try { await labUp(port, name); await serverTime(t0); await fn() } catch (e) { console.error(e); log('NO VERDICT (error)'); code = 2 }
  for (const p of phones) if (p.errors.length) log('errors ' + p.profile, p.errors.slice(0, 6));
  await labDown(); process.exit(code);
}
module.exports = { P, RP, sleep, log, run, serverTime, invite, join, CSV, ROWS4, openImport, importRows, backup, later, tick, tapBox, openItem, rename, watchToasts, toasts, names, server, kvPuts, gear, settingsOpen, closeSettings, verdict, worldNow, phones };
