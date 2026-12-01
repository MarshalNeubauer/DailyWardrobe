/* global items, syncNow, syncRun */   // an older build's globals, read on that build only (as CR-6-12)
// D1-6-04 (S1, 2026-12-01), the old phones: the worker now marks a roll back in the backup's metadata and hands it to phones that last
// synced before it (GET ?lite=1's rolled). Phones still on an older app must sync as before and simply not say it. For each old build
// (c7d056f 16 Nov, e9d8aaf 28 Nov) a phone on that app, against this checkout's worker, joins, adds two pieces, backs up, adds a third
// and backs up (the day's copy holds two); a phone on today's app joins, gets three and rolls back to the day's copy; the old phone
// (its page still on the old code) syncs and gets the two, adds a fourth and backs up; today's phone gets it. Then the next day: the
// old phone adds a fifth, today's phone a sixth, both back up and sync. REPRODUCED = an old phone's sync broke (pieces differ between
// the phones and the server, or page errors), or it showed the new message.
// Lab port 9660 (verifier 6's group), profiles d1v6-d04old-*, kv .work/kv/d1v6-d04old.json.
const RP = require('../harness/paths.js');
const fs = require('fs'), { spawn } = require('child_process');
const H = RP.H;
const { openPhone, mock: mk } = require(H + 'phone.js');
const PORT = 9660, KV = RP.SCRATCH + '/kv/d1v6-d04old.json', NEW = RP.APP;
const OLDS = [['c7d056f', RP.old('c7d056f')], ['e9d8aaf', RP.old('e9d8aaf')]];
const TIME = '2026-12-06T09:00:00+03:00', NEXT = 86400000;
const PICS = fs.readdirSync(RP.SAMPLES_A).filter(f => /\.jpg$/i.test(f)).sort().map(f => RP.SAMPLES_A + '/' + f);
const TG = (t, c, m) => ({ type: t, primaryColor: c, secondaryColor: 'none', thirdColor: 'none', pattern: 'solid', material: m, texture: 'smooth', formality: 'business', season: 'all' });
const TAGS = [TG('suit', 'navy', 'wool'), TG('shirt', 'white', 'cotton'), TG('tie', 'burgundy', 'silk'), TG('shoes', 'brown', 'leather'), TG('tie', 'green', 'silk'), TG('belt', 'black', 'leather')];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const mock = (w, b) => mk(PORT, w, b);
let lab = null, clock = new Date(TIME).getTime();
async function startLab(app) {
  if (lab) await stopLab();
  try { fs.unlinkSync(RP.labInfo(PORT)) } catch {}
  lab = spawn(process.execPath, [H + 'lab.js', '--port', String(PORT), '--app', app, '--worker', NEW, '--kv', KV], { stdio: ['ignore', 'ignore', 'pipe'] });
  lab.stderr.on('data', d => process.stderr.write('[lab] ' + d));
  for (let i = 0; i < 100; i++) { await sleep(150); if (fs.existsSync(RP.labInfo(PORT))) { try { const j = JSON.parse(fs.readFileSync(RP.labInfo(PORT), 'utf8')); await mock('clock', { at: new Date(clock).toISOString() }); return j } catch {} } }
  throw new Error('lab did not start');
}
async function stopLab() { if (!lab) return; await sleep(1200); const p = lab; lab = null; p.kill(); await new Promise(r => { p.once('exit', r); setTimeout(r, 3000) }) }
process.on('exit', () => { if (lab) try { lab.kill() } catch {} });
const guard = async p => { const u = await p.page.evaluate(() => localStorage.worker_url); if (u !== `http://127.0.0.1:${PORT + 1}/`) throw new Error('worker_url wrong: ' + u) };
async function tt(ph, text) {
  const p = await ph.page.evaluate(text => {
    const els = [...document.querySelectorAll('button,a,[role=button],label,.chip,[onclick]')].filter(el => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none' && !el.closest('[inert]') });
    const tx = el => (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ');
    let m = els.filter(el => tx(el) === text); if (!m.length) m = els.filter(el => tx(el).includes(text));
    m = m.filter(el => !m.some(o => o !== el && el.contains(o))); const el = m[0]; if (!el) return null;
    el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2];
  }, text);
  if (!p) throw new Error('no element with text: ' + text);
  await ph.tapAt(p[0], p[1]); await sleep(400);
}
async function addOne(a, i) {   // one photo, the mocked tags, Confirm (as CR-6-12)
  await a.tap('#n-wardrobe'); await sleep(800); await a.tap('#ward-add'); await sleep(800);
  await mock('next-tag', TAGS[i % TAGS.length]);
  const fcP = a.page.waitForEvent('filechooser', { timeout: 8000 }); await a.tap('#add-one'); const fc = await fcP; await fc.setFiles(PICS[i % PICS.length]);
  await a.page.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.innerText.trim() === 'Confirm' && b.offsetParent && !b.disabled), null, { timeout: 20000 });
  await sleep(800); await tt(a, 'Confirm'); await sleep(1200); await a.tap('#n-today'); await sleep(2500);
}
const sync = p => p.page.evaluate(async () => { const hk = typeof HOOK !== 'undefined'; for (let i = 0; i < 100 && (hk ? HOOK.syncing || HOOK.syncRun : window.syncRun); i++) await new Promise(r => setTimeout(r, 200)); return hk ? HOOK.syncNow() : typeof syncNow === 'function' ? syncNow() : null });
const backup = async p => { await sync(p); await sleep(1500); await sync(p); await sleep(1000) };
const phoneItems = p => p.page.evaluate(() => (typeof HOOK !== 'undefined' ? HOOK.items : items).map(i => i.id).sort());
async function server() {
  const kv = await mock('kv-dump'), k = Object.keys(kv).find(x => /wardrobe:v1$/.test(x)); if (!k) return { ids: [] };
  const e = kv[k], txt = e.b ? Buffer.from(e.v, 'base64').toString() : e.v; let j = {}; try { j = JSON.parse(txt) } catch {}
  return { ids: ((j.data || {}).items || []).map(i => i.id).sort(), rev: j.rev };
}
const puts = async () => (await mock('log')).kvPut;
async function tapBox(ph, l) { await l.scrollIntoViewIfNeeded({ timeout: 8000 }).catch(() => {}); const b = await l.boundingBox(); if (!b) throw new Error('not visible'); await ph.tapAt(b.x + b.width / 2, b.y + b.height / 2); await sleep(600) }
async function rollBack(ph, id) {   // today's app: Settings > Backup & sync, the day's copy, Roll back, and its question answered
  const open = () => ph.page.evaluate(() => { const m = document.querySelector('#settings-modal'); return !!(m && !m.hidden && m.getBoundingClientRect().height > 0) });
  for (let i = 0; i < 4 && !await open(); i++) {
    if (i) { await ph.page.keyboard.press('Escape'); await sleep(800); for (const t of ['Later', 'Skip', 'Not now']) { try { await tt(ph, t) } catch {} } }
    await ph.page.evaluate(() => scrollTo(0, 0)); await sleep(300); await tapBox(ph, ph.page.locator('header .hbtns button[data-act="setOpenTap"]')).catch(() => {}); await sleep(800);
  }
  if (!await open()) { await ph.shot('settings-not-open'); throw new Error('Settings did not open') }
  const head = '#sc-backup .scat-head';
  if (await ph.page.evaluate(s => document.querySelector(s).getAttribute('aria-expanded'), head) !== 'true') { await ph.page.evaluate(s => document.querySelector(s).scrollIntoView({ block: 'center' }), head); await ph.tap(head); await sleep(1500) }
  await ph.page.waitForFunction(id => [...document.querySelectorAll('#snap-list option')].some(o => o.value === id), id, { timeout: 15000 });
  await ph.page.selectOption('#snap-list', id); await sleep(300);
  await tapBox(ph, ph.page.locator('#snap-btn')); await sleep(600);
  const ok = ph.page.locator('#ask-sheet button:visible', { hasText: /^Roll back$/ }).last(); await ok.waitFor({ timeout: 15000 }); await tapBox(ph, ok);
  await ph.page.waitForFunction(() => /^Rolled back/.test(document.querySelector('#snap-status').textContent), null, { timeout: 20000 });
  const said = await ph.page.evaluate(() => document.querySelector('#snap-status').textContent);
  const done = ph.page.locator('#settings-modal button:visible', { hasText: /^Done$/ }).first(); if (await done.count()) await tapBox(ph, done); else await ph.page.keyboard.press('Escape');
  return said;
}
const toastsOf = p => p.page.evaluate(() => window.__tw || []);
const watch = p => p.page.evaluate(() => { if (window.__tw) return; window.__tw = []; const t = document.querySelector('#toast'); if (!t) return;
  new MutationObserver(() => { const s = (t.innerText || '').replace(/\s+/g, ' ').trim(); if (s && !window.__tw.includes(s)) window.__tw.push(s) }).observe(t, { childList: true, subtree: true, characterData: true }) });
const errs = p => p.errors.filter(e => !/open-meteo|nager|Failed to load/i.test(e)).slice(0, 4);
const out = { builds: {} };
let bad = false;
(async () => {
  for (const [sha, OLD] of OLDS) {
    const o = out.builds[sha] = {}, eq = (x, y) => JSON.stringify(x) === JSON.stringify(y);
    fs.rmSync(KV, { force: true }); clock = new Date(TIME).getTime();
    const LINK = (await startLab(OLD)).inviteLink;
    const P = await openPhone({ profile: `d1v6-d04old-${sha}-old`, fresh: true, time: clock });
    await P.page.goto(LINK); await P.ready(); await sleep(4000); await guard(P);
    for (const t of ['Later', 'Skip']) { try { await tt(P, t) } catch {} await sleep(600) }
    await addOne(P, 0); await addOne(P, 1); await backup(P);
    await addOne(P, 2); await backup(P);   // the day's first change after a backup: the day's copy (two pieces) is kept
    o.before = { old: await phoneItems(P), server: (await server()).ids };
    // today's app on the lab (same worker and storage); the old phone's page stays on the old code
    await startLab(NEW);
    const Q = await openPhone({ profile: `d1v6-d04old-${sha}-new`, fresh: true, time: clock });
    await Q.page.goto(LINK); await Q.ready(); await sleep(5000); await guard(Q);
    for (const t of ['Later', 'Skip', 'Not now']) { try { await tt(Q, t) } catch {} await sleep(500) }
    await backup(Q);
    await watch(P); await watch(Q);
    const day = new Date(clock + 3 * 3600e3).toISOString().slice(0, 10), w0 = await puts();
    o.rolledBackSays = await rollBack(Q, day); o.rollBackKvPuts = (await puts()) - w0;
    await backup(P);
    o.afterRollBack = { old: await phoneItems(P), new: await phoneItems(Q), server: (await server()).ids };
    await addOne(P, 3); await backup(P); await backup(Q);
    o.oldAdded = { old: await phoneItems(P), new: await phoneItems(Q), server: (await server()).ids };
    // the next day
    clock += NEXT; await mock('clock', { at: new Date(clock).toISOString() }); for (const p of [P, Q]) await p.setTime(p.now() + NEXT); await sleep(2000);
    await addOne(P, 4); await backup(P); await addOne(Q, 5); await backup(Q); await backup(P);
    o.nextDay = { old: await phoneItems(P), new: await phoneItems(Q), server: (await server()).ids };
    o.toasts = { old: await toastsOf(P), new: await toastsOf(Q) };
    o.errors = { old: errs(P), new: errs(Q) };
    await P.kill(); await Q.kill(); await stopLab();
    const n = x => x.length;
    o.ok = n(o.before.old) === 3 && eq(o.before.old, o.before.server)
      && n(o.afterRollBack.server) === 2 && eq(o.afterRollBack.old, o.afterRollBack.server) && eq(o.afterRollBack.new, o.afterRollBack.server)
      && n(o.oldAdded.server) === 3 && eq(o.oldAdded.old, o.oldAdded.server) && eq(o.oldAdded.new, o.oldAdded.server)
      && n(o.nextDay.server) === 5 && eq(o.nextDay.old, o.nextDay.server) && eq(o.nextDay.new, o.nextDay.server)
      && !o.toasts.old.some(t => /rolled back .*on another phone/i.test(t)) && !o.toasts.new.some(t => /on another phone/i.test(t))
      && !o.errors.old.length && !o.errors.new.length;
    if (!o.ok) bad = true;
  }
  console.log(JSON.stringify(out, null, 1));
  console.log(bad ? 'REPRODUCED' : 'NOT REPRODUCED');
  process.exit(0);
})().catch(async e => { console.log(JSON.stringify(out, null, 1)); console.log('ERROR ' + (e.stack || e)); console.log('NO VERDICT (error)'); await stopLab(); process.exit(1) });
