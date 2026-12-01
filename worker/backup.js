/* Daily Wardrobe worker: the backup: its version, large backups in parts, daily snapshots, the small sync (syncLite) and the write budget.
   (An ES module of worker.js, the entry; split out of it on 2026-11-14.) */
import { BACKUP_MAX, PART_MAX, PH_HEX, PH_OLD, PV, SNAP_DAY, SNAP_DAYS, SNAP_MONTHS, SYNC_KEY, SYNC_NONE, asBytes, asText, isParted, isPv, kvMeta, partKey, phKey, pvMeta, pvText, readPv, readText, refsOf, storedVersion, syncVersion } from './kvstore.js';
import { phHash, pvResponse, scanPhotos, splitPhotos, storePhotos } from './photostore.js';
import { countWrites, limitBody, spend, spendUpTo, unspend, utcDay } from './caps.js';
import { WIPED_KEY } from './account.js';
import { STORED_PIC_RE, picBytesOk, recCheck } from './records.js';
import { hubCall, hubOf } from './render.js';
/* the merge rules: merge.js, the app's own file (a classic script there), shared so app and server merge alike (CR-6-12, Round B) */
import '../merge.js';

/* (R1-d, 2026-11-30: the key, the version read from KV metadata, large values in parts, the photos' references and the by-reference form
   are in kvstore.js; splitting out a backup's photos in photostore.js; GET/PUT/POST /sync and an older app's whole save, putWhole, moved
   here from photostore.js. backup.js imports photostore.js, never the other way) */
/* the stored bytes of a parted value as a stream, part by part (never all in memory); lead goes first, and skip drops that many
   bytes from the start of the first part */
function partedStream(env, key, m, lead = '', skip = 0) {
  let i = 0;
  return new ReadableStream({
    async pull(c) {
      if (i === 0 && lead) c.enqueue(new TextEncoder().encode(lead));
      if (i >= m.parts) { c.close(); return; }
      const v = await env.WARDROBE.get(i ? partKey(key, m.rev, i) : key, 'arrayBuffer');
      if (v == null) { c.error(new Error('a part of the backup is missing')); return; }
      let b = asBytes(v); if (i === 0 && skip) b = b.subarray(skip);
      i++; c.enqueue(b);
    }
  });
}
/* copy a stored value (one or in parts) to another key: the dated copies */
async function copyStored(env, from, to, m, opt) {
  const meta = { rev: m.rev, saved: m.saved, ...(isParted(m) ? { parts: m.parts } : {}), ...(isPv(m) ? { pv: PV } : {}) };
  if (!isParted(m)) { const cur = await env.WARDROBE.get(from); if (cur && cur !== SYNC_NONE) await env.WARDROBE.put(to, cur, { ...opt, metadata: meta }); return; }
  for (let i = 1; i < m.parts; i++) { const v = await env.WARDROBE.get(partKey(from, m.rev, i), 'arrayBuffer'); if (v == null) return; await env.WARDROBE.put(partKey(to, m.rev, i), v, opt); }
  const v = await env.WARDROBE.get(from, 'arrayBuffer'); if (v != null) await env.WARDROBE.put(to, v, { ...opt, metadata: meta });
}
/* the parts of the version before, once a new one is stored */
async function dropParts(env, key, old) {
  if (!isParted(old)) return;
  for (let i = 1; i < old.parts; i++) try { await env.WARDROBE.delete(partKey(key, old.rev, i)); } catch { }
}
/* a stored value as a response: passed through as stored (a parted one streamed), with lead in front of it instead of its
   opening brace when given ({"error":"conflict", …}) */
async function storedResponse(env, key, m, cors, lead, status = 200) {
  const headers = { ...cors, 'content-type': 'application/json' };
  if (isPv(m)) return pvResponse(env, key, m, cors, lead, status);   // photos by reference: rebuilt whole, as it always was sent
  if (isParted(m)) return new Response(partedStream(env, key, m, lead || '', lead ? 1 : 0), { status, headers });
  const t = (await env.WARDROBE.get(key)) || SYNC_NONE;
  return new Response(lead ? lead + t.slice(1) : t, { status, headers });
}
/* GET /sync returns the stored backup {rev, saved, data}; GET /sync?v=<rev>:<saved> answers {rev, saved, same:true} with no
   data when that is still the stored version, so a device with nothing new neither downloads nor uploads anything.
   PUT /sync {baseRev, data} stores a new one: baseRev must equal the stored rev, otherwise 409 with the current backup so
   the app can merge and retry (two devices syncing at once never overwrite each other). */
/* dated copies of the backup, so a bad change that reaches the backup can be undone: before the first overwrite of each
   calendar day (the app's own date), the backup as it stood is kept as snap:<YYYY-MM-DD> for 30 days, and the first of each
   month as snap:<YYYY-MM> for a year. A restore from the app (body.reason 'restore') first keeps the backup it replaces as
   snap:before-restore, so a restore can itself be undone. Copied as stored text, not parsed (the backup is several MB). */
/* oldPv: the version being replaced in its by-reference form, when it was stored with its photos inline (a backup converted at this
   save): its copies are kept small too, their photos already stored */
/* n: how many items the copied version holds (the app's backups list says it, W2-14-03); kept in the copy's metadata, no extra write */
async function keepSnapshots(env, m, body, ns = '', oldPv = null, n = null) {
  const cnt = Number.isInteger(n) ? { n } : {};
  // the app's own date, unless it is more than a day away from the server's (a phone clock a year ahead kept snap:2027-11, the audit's
  // W1-9-07; one behind kept copies under 2020-01-01, two writes for each date it sent: CR-6-08)
  const today = new Date().toISOString().slice(0, 10), near = SNAP_DAY.test(body.day || '') && Math.abs(Date.parse(body.day) - Date.parse(today)) <= 864e5;
  const day = near ? body.day : today, month = day.slice(0, 7);
  /** @type {[string, number][]} the copy's key and how many days it is kept */
  const want = [[`${ns}snap:${day}`, SNAP_DAYS], [`${ns}snap:${month}`, SNAP_MONTHS]];
  // which of the two are already kept: asked for by a read each where KV can; else by one list, as before
  let have = new Set();
  const seen = await Promise.all(want.map(([k]) => kvMeta(env, k)));
  if (seen.every(s => s !== undefined)) seen.forEach((s, i) => { if (s) have.add(want[i][0]); });
  else try { have = new Set(((await env.WARDROBE.list({ prefix: `${ns}snap:` })).keys || []).map(k => k.name)); } catch { }
  const todo = want.filter(([k]) => !have.has(k));
  if (body.reason === 'restore') todo.push([`${ns}snap:before-restore`, SNAP_DAYS]);
  // -> how many KV writes it made (a tester's are counted, countWrites)
  if (!todo.length) return 0;
  if (oldPv && m && m.saved) { for (const [k, days] of todo) await env.WARDROBE.put(k, oldPv, { expirationTtl: days * 86400, metadata: { ...pvMeta(m.rev, m.saved), ...cnt } }); return todo.length; }
  if (isParted(m)) { if (!m.saved) return 0; for (const [k, days] of todo) await copyStored(env, ns + SYNC_KEY, k, m, { expirationTtl: days * 86400 }); return todo.length * (+m.parts || 1); }
  const cur = await env.WARDROBE.get(ns + SYNC_KEY);
  if (!cur || cur === SYNC_NONE) return 0;                       // nothing stored yet
  let meta = m;
  if (!meta) { try { const o = JSON.parse(cur); meta = { rev: o.rev, saved: o.saved }; } catch { return 0; } }
  if (!meta.saved) return 0;
  for (const [k, days] of todo) await env.WARDROBE.put(k, cur, { expirationTtl: days * 86400, metadata: { rev: meta.rev, saved: meta.saved, ...(isPv(m) ? { pv: PV } : {}), ...cnt } });
  return todo.length;
}
async function listSnapshots(env, ns = '') {
  const l = await env.WARDROBE.list({ prefix: `${ns}snap:` });
  return (l.keys || []).filter(k => k.metadata && k.metadata.saved).map(k => ({ id: k.name.slice(ns.length + 5), saved: k.metadata.saved, rev: k.metadata.rev, ...(Number.isInteger(k.metadata.n) ? { n: k.metadata.n } : {}) }))
    .sort((a, b) => b.saved - a.saved || b.id.localeCompare(a.id));   // same moment: the later date first
}
/* PUT /sync over PART_MAX: the body is never parsed whole (that took more memory than a Worker has). The app sends
   {"baseRev":n,"day":"…"[,"reason":"restore"],"data":…} with data last (sync.js), so the leading fields are read from the first
   bytes; its photos are cut out unparsed (scanPhotos) and what is left is saved like any other backup (putWhole: the record check, the
   write budget). A body whose photos can't be cut out, or whose rest still isn't a small backup, is refused (CR-6-02: it was stored in
   parts as it came, without the record check or the write cap, and left a backup with no index; the app never sends one: its photos
   are plain base64). lk: the save lock (saveLock) */
const BIG_HEAD = /^\{"baseRev":(-?\d+),"day":("(?:[^"\\]|\\.)*")(?:,"reason":"(restore)")?,"data":/;
const TOO_BIG_OLD = 'backup too large for this version of the app: update the app (Settings → About)', TOO_BIG_TEXT = 'backup too large: over 20 MB without its photos';
/** @param {SaveLock} [lk] */
async function putParted(env, json, cors, who, all, lk = NO_LOCK) {
  const ns = who.ns, KEY = ns + SYNC_KEY, h = BIG_HEAD.exec(new TextDecoder().decode(all.subarray(0, 300)));
  if (!h || all[all.length - 1] !== 0x7d) return json({ error: TOO_BIG_OLD }, 413);
  const body = { baseRev: +h[1] };
  const m = await syncVersion(env, ns), rev = m ? m.rev : 0;
  if (lockStale(lk, m)) return json(conflictBody(m, true), 409);
  if (body.baseRev !== rev) return m ? storedResponse(env, KEY, m, cors, '{"error":"conflict",', 409) : json({ error: 'conflict', rev: 0, saved: 0, data: null }, 409);
  // its photos cut out unparsed and stored by hash: what is left is small, and saved like any other backup
  const sc = await scanPhotos(all);
  let b = null; if (sc) try { b = JSON.parse(sc.text); } catch { }
  if (!b) return json({ error: TOO_BIG_TEXT }, 413);
  return putWhole(env, json, cors, who, b, sc.pre, lk);
}
/* ---- one save at a time per person (CR-6-01, the 2026-11-16 code review). KV has no compare-and-swap: two saves read the same version,
   both passed the baseRev check, both were answered {rev: N+1}, and the later write replaced the earlier one's change. The person's
   RenderHub (a Durable Object: one request at a time, strongly consistent) holds a lock around the version check and the write
   (POST /lock, render.js), and the version the last save committed, which KV may still show older in another location for about a
   minute: then the save is answered 409 and the app asks again. A save waits up to about 3 s for the lock (LOCK_WAIT), then 409 too
   (every app since 2026-11-07 answers a 409 by asking again; none reads its body). No KV read or write is added: the version check is
   the save's own read. Without the binding, or when the hub can't be asked, the save goes ahead unlocked, as before (backups never stop
   because of the hub). ---- */
const LOCK_WAIT = [60, 120, 200, 300, 400, 500, 600, 700];
/* the lease is LOCK_MS (30 s, render.js). A save older than HOLD_MS since it took or last renewed its lease asks the hub before it writes
   again (R6 N1, the 2026-11-24 review: a save that ran past the lease let a second one in, both wrote rev N+1 and one change was lost):
   lk.hold() renews it and says whether it is still this save's. It is asked between photo writes (putPhotos) and before the daily copies
   and the backup are written; a save that lost it is answered 409 (the app asks again) and writes no backup. A quicker save asks nothing:
   no hub request or KV write is added to it (measured: tests/savelease.test.js). Measured from before the take was sent, so the hub's
   lease is never shorter than this save thinks */
const HOLD_MS = 10000;   // (a third of LOCK_MS)
const NO_LOCK = { ok: true, last: null, ver: null, give: async () => { }, hold: async () => true };
const nap = ms => new Promise(r => setTimeout(r, ms));
/** @typedef {{ ok?: boolean, last?: any, ver?: any, give?: () => Promise<void>, hold?: () => Promise<boolean>, busy?: boolean }} SaveLock
    a save's lock (NO_LOCK's shape), or only `{ busy: true }` when another save of this person's held it all the wait */
/** @returns {Promise<SaveLock>} */
async function saveLock(env, ns) {
  const hub = hubOf(env, ns);
  if (!hub) return { ...NO_LOCK };
  const call = b => hubCall(hub, '/lock', b);
  let t, at = 0;
  try {
    for (let i = 0; ; i++) {
      at = Date.now();
      t = await call({ op: 'take' });
      if (t && t.ok && t.tok) break;
      if (!(t && t.busy)) return { ...NO_LOCK };   // (an answer this worker doesn't know: unlocked, as before)
      if (i >= LOCK_WAIT.length) return { busy: true };
      await nap(LOCK_WAIT[i]);
    }
  } catch (e) { console.log('save lock not taken', ns, e && e.message); return { ...NO_LOCK }; }
  let lost = false;
  const lk = { ...NO_LOCK, last: t.last || null, give: async () => { try { await call({ op: 'give', tok: t.tok, ver: lk.ver }); } catch (e) { console.log('save lock not given back', ns, e && e.message); } },
    // still this save's lease? (renewed when asked). Lost stays lost. A hub that can't be asked, or doesn't know the op: as before, the save goes on
    hold: async () => {
      if (lost) return false;
      if (Date.now() - at < HOLD_MS) return true;
      const t1 = Date.now();
      try {
        const r = await call({ op: 'hold', tok: t.tok });
        if (r && r.ok) { at = t1; return true; }
        if (r && r.lost) { lost = true; console.log('save lock lost: a save ran past its lease', ns); return false; }
      } catch (e) { console.log('save lock not renewed', ns, e && e.message); }
      return true;
    } };
  return lk;
}
/* the answer to a save that lost its lease (lk.hold): 409, as for a lock that is busy; the backup's KV write asked for is given back */
async function leaseLost(env, json, who, m) {
  await unspend(env, who, 'write', utcDay(), 1);
  return json(conflictBody(m, true), 409);
}
/* KV shows an older version than the last save committed (a stale read in another location) */
const lockStale = (lk, m) => !!(lk && lk.last && (!m || m.rev < lk.last.rev || (m.rev === lk.last.rev && m.saved !== lk.last.saved)));
const conflictBody = (m, busy) => ({ error: 'conflict', rev: m ? m.rev : 0, saved: m ? m.saved || 0 : 0, ...(busy ? { busy: true } : {}) });
/* a new version's save time: never the same as the version before (two saves in one millisecond gave two forks one {rev, saved}, and
   the losing phone's quick check then said "nothing new") */
const nextSaved = m => Math.max(Date.now(), (m && +m.saved || 0) + 1);
/* ---- the small sync (sync.js syncLite). The stored backup keeps its form ({"rev","saved","data"}: older apps, the daily copies and
   Roll back read it as before) with one field more before data: "index", the same data with every photo (a "data:" string of PH_MIN
   characters or more, anywhere in it) replaced by a reference dwph:<the first 20 hex of its SHA-256>, each record's revision (revs: the
   rev that last changed it) and where each photo's JSON string lies in the data that follows (ph: hash -> [offset, length], characters
   from data's first). The metadata says where the index is (ls, ll; it is written in ASCII, so characters are bytes) and where data
   starts (ds). A newer app asks GET /sync?lite=1&since=<rev>:<saved> for the records changed since that version, without photos, gets
   the photos it lacks from GET /sync?ph=<hash>,…, and sends only what changed with POST /sync {baseRev, day, reason?, delta, photos}
   (an older worker answers POST 405, so it is never sent one). The worker builds the new backup from the index, the stored photos'
   text and the new photos, without parsing the photos: one KV write a save, as before. ---- */
/* (PH_MIN, PH_OLD and the photos' references: kvstore.js; a backup's photos split out: photostore.js splitPhotos) */
const isPhotoOld = s => typeof s === 'string' && s.length >= PH_OLD && s.startsWith('data:');
const arrOf = a => Array.isArray(a) ? a : [];
const { stamp: stampOf, mergeStateBy, stateSig } = globalThis.DW_MERGE;
/* ---- a roll back, told to the other phones (S1, the 2026-12-01 audit's D1-6-04: they lost their changes since, or called them "deleted on
   another phone", with no word of the roll back). The save that rolls back (reason 'restore') marks the backup's metadata rb = {rev: that
   save's rev, to: the copy the app names (rollTo: a day, a month or before-restore), if any}; each later save carries it on. No KV write or
   read is added: the metadata is written with the backup, and read with its version (syncVersion). GET ?lite=1 sends it as rolled to a
   phone whose since is older than that save (it last synced before the roll back); an older app ignores it ---- */
const ROLL_TO = /^(\d{4}-\d{2}(-\d{2})?|before-restore)$/;
function rollMeta(m, body, rev) {
  if (body && body.reason === 'restore') return { rb: { rev, ...(typeof body.rollTo === 'string' && ROLL_TO.test(body.rollTo) ? { to: body.rollTo } : {}) } };
  return m && m.rb && Number.isInteger(m.rb.rev) ? { rb: m.rb } : {};
}
/* each record's revision in a new version: the one before for a record whose stamp is unchanged, rev for the rest */
function nextRevs(prev, data, rev) {
  const pd = (prev && prev.data) || {}, pr = (prev && prev.revs) || {}, i = {}, d = {};
  const pi = new Map(arrOf(pd.items).map(x => [x.id, stampOf(x)])), pdy = new Map(arrOf(pd.days).map(x => [x.date, x.updated || 0]));
  for (const x of arrOf(data && data.items)) i[x.id] = pi.has(x.id) && pi.get(x.id) === stampOf(x) && pr.i && pr.i[x.id] != null ? pr.i[x.id] : rev;
  for (const x of arrOf(data && data.days)) d[x.date] = pdy.has(x.date) && pdy.get(x.date) === (x.updated || 0) && pr.d && pr.d[x.date] != null ? pr.d[x.date] : rev;
  const st = data && data.settings, ps = pd.settings ? pd.settings.updated || 0 : null;
  return { i, d, s: st && (st.updated || 0) === ps && pr.s != null ? pr.s : rev };
}
/* ---- stamps from wrong clocks (fix round 3, 2026-11-16, the audit's W1-9 and W2-13-03). The app stamps by the server's time now (core.js
   nowMs, from the x-now header every answer carries), so a stamp more than CLOCK_AHEAD past the server's clock is a wrong clock or a
   crafted request: in what a save sends (dropFuture) it is left out, so deletion marks dated years ahead can't wipe a wardrobe and a record
   dated ahead can't freeze it, and the app, which puts its own such stamps back to now once it knows the gap (sync.js clockFix), sends them
   again as ordinary changes. What the backup already holds from before is read with such stamps put back to the backup's own save time
   (clampStamps, the same value on every read until the next save, which stores it so), by GET ?lite=1 and by a save alike ---- */
const CLOCK_AHEAD = 10 * 6e4;
const over = (v, lim) => (+v || 0) > lim;
/* (fix round 3's field stamps: an item's or day's fs = {u, b, s} and the settings' entry stamps kse count like updated and ks: a field
   stamped ahead would win that field for as long as the record's own stamp) */
const fsOver = (x, lim) => !!(x && x.fs && typeof x.fs === 'object' && (over(x.fs.u, lim) || over(x.fs.b, lim) || Object.values(x.fs.s || {}).some(v => over(v, lim))));
const kseOver = (s, lim) => !!(s && s.kse && typeof s.kse === 'object' && Object.values(s.kse).some(e => e && typeof e === 'object' && Object.values(e).some(v => over(v, lim))));
const fsClamp = (c, x, to, lim) => { if (!x.fs || typeof x.fs !== 'object') return c; const f = x.fs, s = {};
  for (const [k, v] of Object.entries(f.s || {})) s[k] = over(v, lim) ? to : v;
  c.fs = { u: f.u === stampOf(x) ? stampOf(c) : f.u, b: over(f.b, lim) ? to : f.b, s }; return c; };
function clampStamps(d, to, lim) {
  if (!d || !(to > 0)) return d;   // (no save time known: nothing to measure against)
  const bad = arrOf(d.items).some(x => x && (over(x.updated, lim) || over(x.added, lim) || fsOver(x, lim))) || arrOf(d.days).some(x => x && (over(x.updated, lim) || over(x.base, lim) || over(x.lockAt, lim) || fsOver(x, lim)))
    || Object.values(d.tombstones || {}).some(v => over(v, lim)) || !!(d.settings && (over(d.settings.updated, lim) || Object.values(d.settings.ks || {}).some(v => over(v, lim)) || kseOver(d.settings, lim)));
  if (!bad) return d;
  const fix = (o, ks) => { const c = { ...o }; for (const k of ks) if (over(c[k], lim)) c[k] = to; return c; };
  const out = { ...d, items: arrOf(d.items).map(x => x ? fsClamp(fix(x, ['updated', 'added']), x, to, lim) : x), days: arrOf(d.days).map(x => x ? fsClamp(fix(x, ['updated', 'base', 'lockAt']), x, to, lim) : x),
    tombstones: Object.fromEntries(Object.entries(d.tombstones || {}).map(([id, t]) => [id, over(t, lim) ? to : t])) };
  if (d.settings) { const s = fix(d.settings, ['updated']); if (s.ks) s.ks = Object.fromEntries(Object.entries(s.ks).map(([k, t]) => [k, over(t, lim) ? to : t])); if (kseOver(s, lim)) s.kse = Object.fromEntries(Object.entries(s.kse).map(([k, e]) => [k, e && typeof e === 'object' ? Object.fromEntries(Object.entries(e).map(([x, v]) => [x, over(v, lim) ? to : v])) : e])); out.settings = s; }
  return out;
}
function dropFuture(d, lim) {
  if (!d) return d;
  const s = d.settings && !over(d.settings.updated, lim) && !Object.values(d.settings.ks || {}).some(v => over(v, lim)) && !kseOver(d.settings, lim) ? d.settings : null;
  return { ...d, items: arrOf(d.items).filter(x => !(x && (over(stampOf(x), lim) || over(x.added, lim) || fsOver(x, lim)))), days: arrOf(d.days).filter(x => !(x && (over(x.updated, lim) || over(x.base, lim) || over(x.lockAt, lim) || fsOver(x, lim)))),
    tombstones: Object.fromEntries(Object.entries(d.tombstones || {}).filter(([, t]) => !over(t, lim))), settings: s };
}
/* the sample wardrobe stays on the phone that loaded it (fix round 3, W1-3-04): a sample piece the person hasn't made his (sample without
   sampleMine; kit.js kitEdited) is never kept or handed out. An app from before that rule (14-15 Nov) uploaded the whole sample, and a new
   phone joining got it with "You're trying a sample wardrobe": GET ?lite leaves such pieces out, and the next save drops them */
const sampleOnly = i => !!i && i.sample === true && !i.sampleMine;
/* the app's merge (merge.js mergeStateBy), the server's way: what a save sends comes from anywhere, so a record that isn't one is passed
   over and a stamp read as a number (lax, num); deletions forgotten by the server's own clock; never a sample piece (sampleOnly) */
const MERGE_SERVER = { num: true, lax: true, now: () => Date.now(), drop: sampleOnly };
const mergeLite = (a, b) => mergeStateBy(a, b, MERGE_SERVER);
const liteSig = s => stateSig(s, true);
/* the first n characters of a stored value (the index, ASCII, comes first): read as a stream and cancelled there */
async function readHead(env, key, n) {
  let v; try { v = await env.WARDROBE.get(key, { type: 'stream' }); } catch { v = null; }
  if (v == null) return null;
  if (typeof v === 'string') return v.slice(0, n);
  if (v instanceof ArrayBuffer || ArrayBuffer.isView(v)) return new TextDecoder().decode(asBytes(v).subarray(0, n));
  const r = v.getReader(), parts = []; let got = 0;
  while (got < n) { const { done, value } = await r.read(); if (done) break; parts.push(value); got += value.length; }
  r.cancel().catch(() => { });
  const b = new Uint8Array(got); let o = 0; for (const p of parts) { b.set(p, o); o += p.length; }
  return new TextDecoder().decode(b.subarray(0, n));
}
async function readLite(env, key, m) {
  if (!m || !m.ll) return null;
  try { const h = await readHead(env, key, m.ls + m.ll); return h ? JSON.parse(h.slice(m.ls)) : null; } catch { return null; }
}
/* the backup as {lite, lit}: its index and, with text, each photo's JSON string by hash. A backup stored before the index (by an older
   worker) is read whole and indexed in memory (once: the next save stores the index); null for one too large to read whole (parted
   with no index), where the app falls back to the whole backup */
async function loadSync(env, key, m, text) {
  if (m && m.ll) {
    const lite = await readLite(env, key, m);
    if (lite && !text) return { lite };
    const t = lite && await readText(env, key, m);
    if (t) return { lite, lit: h => lite.ph[h] ? t.substr(m.ds + lite.ph[h][0], lite.ph[h][1]) : null };
  }
  if (isParted(m)) return null;
  const t = await readText(env, key, m);
  if (!t) return { lite: { data: null, revs: {}, ph: {} }, lit: () => null };
  let o; try { o = JSON.parse(t); } catch { return null; }
  const { refs, photos } = await splitPhotos(o.data), rev = m ? m.rev : o.rev || 0;
  const all = { i: Object.fromEntries(arrOf(refs && refs.items).map(x => [x.id, rev])), d: Object.fromEntries(arrOf(refs && refs.days).map(x => [x.date, rev])), s: rev };
  return { lite: { data: refs, revs: all, ph: Object.fromEntries([...photos.keys()].map(h => [h, 1])) }, lit: h => photos.has(h) ? JSON.stringify(photos.get(h)) : null };
}
/* the backup as loadSync gives it, for either form: {pv, refs, lite: {data, revs, ph}} for one by reference */
async function loadAny(env, key, m, text) {
  if (!isPv(m)) return loadSync(env, key, m, text);
  const o = await readPv(env, key, m);
  if (!o) return null;
  const refs = refsOf(o.data);
  return { pv: true, refs, lite: { data: o.data, revs: o.revs || {}, ph: Object.fromEntries([...refs].map(h => [h, 1])) } };
}
/* a built backup stored: one value up to PART_MAX, in parts above it; the version before's parts are dropped */
async function putStored(env, KEY, b, old) {
  const bytes = b.text.length * 3 > PART_MAX ? new TextEncoder().encode(b.text) : null;
  if (!bytes || bytes.length <= PART_MAX) await env.WARDROBE.put(KEY, b.text, { metadata: b.meta });
  else {
    const parts = Math.ceil(bytes.length / PART_MAX);
    for (let i = 1; i < parts; i++) await env.WARDROBE.put(partKey(KEY, b.meta.rev, i), bytes.slice(i * PART_MAX, (i + 1) * PART_MAX).buffer);
    await env.WARDROBE.put(KEY, bytes.slice(0, PART_MAX).buffer, { metadata: { ...b.meta, parts } });
  }
  await dropParts(env, KEY, old);
}
/* GET /sync?lite=1[&since=<rev>:<saved>][&v=<rev>:<saved>]: {same:true} as ?v= does; else {lite:1, rev, saved, all, items, days,
   settings?, tombstones, idx, ph}: the records changed since that version (every one when since is missing, from another backup, or
   newer than this one: all), every tombstone, every record's stamp (idx: what the backup holds, so the app can tell what to send and
   whether it lacks anything) and the hashes of the photos kept (ph) */
async function syncLiteGet(env, json, cors, ns, q) {
  const KEY = ns + SYNC_KEY, m = await syncVersion(env, ns), v = q.get('v');
  if (v && m && `${m.rev}:${m.saved}` === v) return json({ rev: m.rev, saved: m.saved, same: true });
  if (!m && await env.WARDROBE.get(KEY)) return storedResponse(env, KEY, m, cors);   // saved by a worker that kept no version: as before
  const src = await loadAny(env, KEY, m, false);
  if (!src) return storedResponse(env, KEY, m, cors);                                 // too large to index here: the whole backup, as before
  const rev = m ? m.rev : 0, saved = m ? m.saved : 0, D0 = clampStamps(src.lite.data || {}, saved, saved + CLOCK_AHEAD), R = src.lite.revs || {};
  const D = arrOf(D0.items).some(sampleOnly) ? { ...D0, items: arrOf(D0.items).filter(i => !sampleOnly(i)) } : D0;   // (not the sample wardrobe)
  const [sr, ss] = (q.get('since') || '').split(':').map(Number), all = !(sr > 0) || sr > rev || (sr === rev && ss !== saved);
  const newer = r => all || (r ?? rev) > sr;
  const body = { lite: 1, rev, saved, all, items: arrOf(D.items).filter(i => newer(R.i && R.i[i.id])), days: arrOf(D.days).filter(d => newer(R.d && R.d[d.date])), tombstones: D.tombstones || {},
    idx: { i: Object.fromEntries(arrOf(D.items).map(i => [i.id, stampOf(i)])), d: Object.fromEntries(arrOf(D.days).map(d => [d.date, d.updated || 0])), s: D.settings ? D.settings.updated || 0 : -1 },
    ph: Object.keys(src.lite.ph || {}) };
  if (D.settings && newer(R.s)) body.settings = D.settings;
  // rolled back since this phone last synced (rollMeta): said once there (sync.js rollTell)
  if (m && m.rb && Number.isInteger(m.rb.rev) && sr > 0 && sr < m.rb.rev) body.rolled = m.rb;
  // the owner's data deleted with "Delete everything" (people.js handleAccount keeps when): his other phones don't put it back unasked
  // (fix round 3, W1-6-01). One read, only for the owner and only when the app isn't already up to date
  if (!ns) { const w = await env.WARDROBE.get(WIPED_KEY, 'json').catch(() => null); if (w && +w.at > 0) body.wiped = +w.at; }
  return json(body);
}
/* GET /sync?ph=<hash>,<hash>,… (60 at most): {photos: {hash: photo}} for those the backup holds, cut from its text unparsed */
async function syncPhotos(env, json, cors, ns, q) {
  const hs = [...new Set((q.get('ph') || '').split(','))].filter(h => PH_HEX.test(h)).slice(0, 60);
  if (!hs.length) return json({ error: 'no photos asked for' }, 400);
  const KEY = ns + SYNC_KEY, m = await syncVersion(env, ns), out = [];
  if (isPv(m)) {   // each from its own key
    const vs = await Promise.all(hs.map(h => env.WARDROBE.get(phKey(ns, h))));
    vs.forEach((v, i) => { if (v != null) out.push(`"${hs[i]}":${asText(v)}`); });
    return new Response(`{"photos":{${out.join(',')}}}`, { headers: { ...cors, 'content-type': 'application/json' } });
  }
  const src = await loadSync(env, KEY, m, true);
  if (src && src.lit) for (const h of hs) { const l = src.lit(h); if (l != null) out.push(`"${h}":${l}`); }
  return new Response(`{"photos":{${out.join(',')}}}`, { headers: { ...cors, 'content-type': 'application/json' } });
}
/* POST /sync {baseRev, day, reason?, delta: {items, days, settings?, tombstones}, photos: {hash: photo}}: delta's photos are references
   (or inline: they are split off here); a photo the backup lacks comes in photos. Merged into the backup by the app's rules. 409
   {rev, saved} when baseRev is not the stored rev (the app asks again since what it had); 400 {missing} for a referenced photo nobody
   sent; 422 legacy for a backup this can't index (the app sends the whole backup instead). A tester's save counts as a backup. */
async function syncLitePost(req, env, json, cors, who) {
  const ns = who.ns;
  if (+(req.headers.get('content-length') || 0) > BACKUP_MAX) return json({ error: 'backup too large (over 48 MB)' }, 413);
  const buf = await req.arrayBuffer();
  if (buf.byteLength > BACKUP_MAX) return json({ error: 'backup too large (over 48 MB)' }, 413);
  let body; try { body = JSON.parse(new TextDecoder().decode(buf)); } catch { return json({ error: 'bad json' }, 400); }
  if (!body || !body.delta || typeof body.delta !== 'object') return json({ error: 'nothing to save' }, 400);
  const wrong = recCheck(body.delta); if (wrong) return json(wrong, 400);   // records of the app's shape only (records.js), before anything is counted
  for (const s of Object.values(body.photos || {})) if (typeof s !== 'string' || !STORED_PIC_RE.test(s)) return json({ error: 'bad photo', message: 'The backup was not saved: a photo in it is not a picture.' }, 400);
  const over = await spend(env, who, 'backup'); if (over) return json(over.body, over.status);
  const give = async r => { await unspend(env, who, 'backup'); return r; };
  // the version check and the write, one save at a time for this person (saveLock)
  const lk = await saveLock(env, ns);
  if (lk.busy) return give(json(conflictBody(null, true), 409));
  try { return await syncLiteSave(env, json, who, body, lk, give); }
  catch (e) { await unspend(env, who, 'backup'); throw e; }
  finally { await lk.give(); }
}
async function syncLiteSave(env, json, who, body, lk, give) {
  const ns = who.ns, KEY = ns + SYNC_KEY;
  const m = await syncVersion(env, ns), rev = m ? m.rev : 0;
  if (lockStale(lk, m)) return give(json(conflictBody(m, true), 409));
  if (!m && await env.WARDROBE.get(KEY)) return give(json({ error: 'legacy' }, 422));
  if ((body.baseRev ?? -1) !== rev) return give(json({ error: 'conflict', rev, saved: m ? m.saved : 0 }, 409));
  // the same rev with another save time: a fork from before the lock (two saves answered the same rev). The app asks again since its
  // version, gets everything (syncLiteGet's all) and sends what the backup lacks
  if (m && +body.baseSaved > 0 && +m.saved > 0 && +body.baseSaved !== +m.saved) return give(json({ error: 'conflict', rev, saved: m.saved }, 409));
  const src = m ? await loadAny(env, KEY, m, true) : { pv: true, refs: new Set(), lite: { data: null, revs: {}, ph: {} } };
  if (!src) return give(json({ error: 'legacy' }, 422));
  const photos = new Map();
  for (const [h, s] of Object.entries(body.photos || {})) {
    if (!PH_HEX.test(h) || !isPhotoOld(s) || await phHash(s) !== h) return give(json({ error: 'a photo does not match its name' }, 400));
    photos.set(h, s);
  }
  const sv = m ? m.saved || 0 : 0, { refs: sent } = await splitPhotos(body.delta, photos), delta = dropFuture(sent, Date.now() + CLOCK_AHEAD);
  const cur = clampStamps(src.lite.data || {}, sv, sv + CLOCK_AHEAD), next = mergeLite(cur, delta);
  if (liteSig(cur) === liteSig(next) && m) return give(json({ rev, saved: m.saved }));   // nothing new: nothing written
  // every photo the new version refers to: kept by the backup now, or sent; the backup's own are already stored (or, inline, are stored now)
  const want = new Map(), missing = [];
  for (const h of refsOf(next)) {
    if (src.pv && src.refs.has(h)) continue;
    if (photos.has(h)) want.set(h, JSON.stringify(photos.get(h)));
    else if (!src.pv && src.lit(h) != null) want.set(h, src.lit);
    else missing.push(h);
  }
  if (missing.length) return give(json({ error: 'missing photos', missing }, 400));
  const w = writeBudget(env, who), oldPv = await storePhotos(env, ns, m, src, want, w.allow, lk.hold);
  if (w.short) { const x = await w.refuse(); return give(json(x.body, x.status)); }
  if (!(await lk.hold())) return give(await leaseLost(env, json, who, m));   // (the photos written are left to the daily clean-up)
  await countWrites(env, who, await keepSnapshots(env, m, body, ns, oldPv, m ? arrOf(cur.items).length : null));
  const saved = nextSaved(m);
  if (!(await lk.hold())) return give(await leaseLost(env, json, who, m));
  await putStored(env, KEY, { text: pvText(rev + 1, saved, nextRevs(src.lite, next, rev + 1), next), meta: { ...pvMeta(rev + 1, saved), ...rollMeta(m, body, rev + 1) } }, m);
  lk.ver = { rev: rev + 1, saved };
  return json({ rev: rev + 1, saved });
}
/* a save's KV writes against a tester's daily cap: putPhotos asks (allow) for its new photos and the backup itself, and stores as many
   photos as are granted; short: not all fitted, the save is refused (refuse() gives back what wasn't used, and says so in the backup
   limit's words, so the app tries again tomorrow; the photos stored are not sent again) */
function writeBudget(env, who) {
  const w = { short: null, got: 0, used: 0 };
  w.allow = async need => {
    const r = await spendUpTo(env, who, 'write', need + 1);
    w.got = r.got; w.need = need;
    if (r.got >= need + 1) { w.used = need + 1; return need; }
    w.short = r.over || limitBody('write', 0, 0); w.used = Math.min(need, r.got); return w.used;
  };
  w.refuse = async () => {
    await unspend(env, who, 'write', utcDay(), w.got - w.used);
    if (w.short.status !== 429) return w.short;
    const message = `Today’s room on the server for your backups is used up (${w.used} of ${w.need} new photos are saved). Your changes are kept on this phone and backed up tomorrow.`;
    return { status: 429, body: { error: 'limit', what: 'backup', write: true, ...(w.short.body.all ? { all: true } : {}), message, detail: message } };
  };
  return w;
}
async function handleSync(req, env, json, who, cors) {
  const ns = who.ns, KEY = ns + SYNC_KEY;
  if (!env.WARDROBE) return json({ error: 'Add a KV namespace binding named WARDROBE to the worker to enable backups.' }, 501);
  if (req.method === 'POST') return syncLitePost(req, env, json, cors, who);
  if (req.method === 'GET') {
    const q = new URL(req.url).searchParams, v = q.get('v');
    if (q.has('ph')) return syncPhotos(env, json, cors, ns, q);
    if (q.has('lite')) return syncLiteGet(env, json, cors, ns, q);
    if (q.has('snaps')) { const over = await spend(env, who, 'list'); if (over) return json(over.body, over.status); return json({ snaps: await listSnapshots(env, ns) }); }
    if (q.has('snap')) {
      const id = q.get('snap');
      if (!/^(\d{4}-\d{2}(-\d{2})?|before-restore)$/.test(id)) return json({ error: 'bad snapshot id' }, 400);
      const sk = `${ns}snap:${id}`, sm = await storedVersion(env, sk);
      if (isParted(sm) || isPv(sm)) return storedResponse(env, sk, sm, cors);
      const t = await env.WARDROBE.get(sk);
      if (!t) return json({ error: 'no such backup' }, 404);
      return new Response(t, { headers: { ...cors, 'content-type': 'application/json' } });
    }
    const m = await syncVersion(env, ns);
    if (v && m && `${m.rev}:${m.saved}` === v) return json({ rev: m.rev, saved: m.saved, same: true });
    // passed through as stored: no need to parse and rebuild several MB of JSON
    return storedResponse(env, KEY, m, cors);
  }
  if (req.method === 'PUT') {
    if (+(req.headers.get('content-length') || 0) > BACKUP_MAX) return json({ error: 'backup too large (over 48 MB)' }, 413);
    const buf = await req.arrayBuffer();
    if (buf.byteLength > BACKUP_MAX) return json({ error: 'backup too large (over 48 MB)' }, 413);
    const big = buf.byteLength > PART_MAX;
    let body = null;
    if (!big) { try { body = JSON.parse(new TextDecoder().decode(buf)); } catch { return json({ error: 'bad json' }, 400); } }   // (before anything is counted: CR-6-05)
    // a tester's backups a day are capped (each is a KV write, and the whole team shares 1,000 a day); every answer that saved nothing
    // gives it back (a conflict, a bad record, the 413s, the day's writes: CR-6-05, a cut-off upload kept the count)
    const over = await spend(env, who, 'backup'); if (over) return json(over.body, over.status);
    const lk = await saveLock(env, ns);   // one save at a time for this person (backup.js saveLock)
    if (lk.busy) { await unspend(env, who, 'backup'); return json(conflictBody(null, true), 409); }
    let r;
    try { r = big ? await putParted(env, json, cors, who, new Uint8Array(buf), lk) : await putWhole(env, json, cors, who, body, new Map(), lk); }
    catch (e) { await unspend(env, who, 'backup'); throw e; }
    finally { await lk.give(); }
    if (!r.ok && !r.refunded) await unspend(env, who, 'backup');
    return r;
  }
  return json({ error: 'method not allowed' }, 405);
}
/* an older app's whole backup (PUT /sync {baseRev, day, reason?, data}), its photos inline: stored by reference like any other save.
   pre: photos already cut out of the body (putParted), hash -> a function giving the photo's JSON string as bytes */
/** @param {SaveLock} [lk] */
async function putWhole(env, json, cors, who, body, pre = new Map(), lk = NO_LOCK) {
  // records and photos of the app's shape only (records.js; fix round 3, W2-13-02): refused, with the backup count given back
  const wrong = recCheck(body && body.data) || ([...pre.values()].some(f => !picBytesOk(f())) ? { error: 'bad photo', message: 'The backup was not saved: a photo in it is not a picture.' } : null);
  if (wrong) { await unspend(env, who, 'backup'); const r = json(wrong, 400); r.refunded = true; return r; }
  const ns = who.ns, KEY = ns + SYNC_KEY, none = { rev: 0, saved: 0, data: null }, m = await syncVersion(env, ns);
  if (lockStale(lk, m)) { await unspend(env, who, 'backup'); const r = json(conflictBody(m, true), 409); r.refunded = true; return r; }
  const rev = m ? m.rev : ((await env.WARDROBE.get(KEY, 'json')) || none).rev;
  if ((body.baseRev ?? -1) !== rev) {
    await unspend(env, who, 'backup');
    const r = isParted(m) || isPv(m) ? await storedResponse(env, KEY, m, cors, '{"error":"conflict",', 409) : json({ error: 'conflict', ...((await env.WARDROBE.get(KEY, 'json')) || none), index: undefined }, 409);
    r.refunded = true; return r;
  }
  const src = m ? await loadAny(env, KEY, m, true) : null, { refs, photos } = await splitPhotos(body.data), want = new Map();
  for (const h of refsOf(refs)) {
    if (src && src.pv && src.refs.has(h)) continue;
    if (pre.has(h)) want.set(h, pre.get(h));
    else if (photos.has(h)) want.set(h, JSON.stringify(photos.get(h)));
    // (else a "dwph:" string that came as text: kept as it came)
  }
  const w = writeBudget(env, who), oldPv = await storePhotos(env, ns, m, src, want, w.allow, lk.hold);
  if (w.short) { await unspend(env, who, 'backup'); const x = await w.refuse(); const r = json(x.body, x.status); r.refunded = true; return r; }
  // the save lock still this save's (R6 N1): else 409, no backup written, the count given back
  const lost = async () => { await unspend(env, who, 'backup'); const r = await leaseLost(env, json, who, m); r.refunded = true; return r; };
  if (!(await lk.hold())) return lost();
  const had = src && src.lite && src.lite.data;   // (the version copied: its item count goes on the copies)
  await countWrites(env, who, await keepSnapshots(env, m, body, ns, oldPv, had && Array.isArray(had.items) ? had.items.length : null));
  const saved = nextSaved(m);
  if (!(await lk.hold())) return lost();
  await putStored(env, KEY, { text: pvText(rev + 1, saved, nextRevs(src && src.lite, refs, rev + 1), refs), meta: { ...pvMeta(rev + 1, saved), ...rollMeta(m, body, rev + 1) } }, m);
  lk.ver = { rev: rev + 1, saved };
  return json({ rev: rev + 1, saved });
}

export { CLOCK_AHEAD, clampStamps, dropFuture, handleSync, mergeLite };
