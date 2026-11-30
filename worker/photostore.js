/* Daily Wardrobe worker: photos stored once (ph:<hash>), a backup's photos split out, the by-reference form rebuilt whole, and the clean-up.
   (An ES module of worker.js, the entry; split out of it on 2026-11-14. R1-d, 2026-11-30: POST/GET/PUT /sync and putWhole moved to backup.js,
   the by-reference form's keys and texts to kvstore.js; this file imports neither backup.js nor anything that imports it back.) */
import { PART_MAX, PH_HEX, PH_MIN, PH_REF, PH_TOKEN, SNAP_DAY, SNAP_DAYS, SNAP_MONTHS, SYNC_KEY, SYNC_NONE, asBytes, asText, isParted, isPv, kvMeta, phKey, pvMeta, pvText, readPv, readText, refsIn, storedVersion } from './kvstore.js';
import { INVITE_INDEX, UID_RE, sha256Hex } from './people.js';
/* ---- photos stored once (2026-11-13). The backup's photos (99% of it) are kept apart, each once, under <ns>ph:<hash> (hash = phHash,

   the value the photo's JSON string, metadata {t: when written}), and the backup itself is {"rev","saved","pv":1,"revs","data"} with
   every photo in data as "dwph:<hash>" (about 130 KB for the owner's 16.7 MB), metadata {rev, saved, pv:1}. A save writes the small
   value and only the photos not stored yet; the daily and monthly copies are copies of the small value, so they share the photos.
   Whoever needs the old form (an older app's GET and its 409, ?snap= for Roll back) gets it rebuilt, streamed photo by photo
   (pvResponse). A backup stored the old way (inline, with or without #284's index) is converted at its next save: its photos are
   stored first, then its daily copy (small), then the new version. The daily clean-up (photoGc, from the cron at 23:00 UTC) deletes
   a photo only when neither the backup nor any kept copy refers to it, seen so at two runs a day apart, and written over a day ago. ---- */
const GC_AGE = 864e5, GC_MAX = 200, GC_GONE = 3 * 864e5, GC_SNAPS = 2;
const gcKey = ns => `${ns}ph:gc`;
const nsOf = key => (/^u:[a-z0-9]{8,24}:/.exec(key) || [''])[0];
const gcDue = d => d.getUTCHours() === 23 && d.getUTCMinutes() < 15;
const isPhoto = s => typeof s === 'string' && s.length >= PH_MIN && s.startsWith('data:');
const phHash = async s => (await sha256Hex(s)).slice(0, 20);
function phCollect(x, test, out = new Set()) {
  if (typeof x === 'string') { if (test(x)) out.add(x); }
  else if (Array.isArray(x)) for (const v of x) phCollect(v, test, out);
  else if (x && typeof x === 'object') for (const k in x) phCollect(x[k], test, out);
  return out;
}
function phMapStr(x, f) {
  if (typeof x === 'string') return f(x);
  if (Array.isArray(x)) return x.map(v => phMapStr(v, f));
  if (x && typeof x === 'object') { const o = {}; for (const k in x) o[k] = phMapStr(x[k], f); return o; }
  return x;
}
/* data with its photos replaced by references; photos (hash -> the photo) gets them */
async function splitPhotos(data, photos = new Map()) {
  const strs = [...phCollect(data, isPhoto)], hs = await Promise.all(strs.map(phHash)), by = new Map();
  strs.forEach((s, i) => { by.set(s, hs[i]); if (!photos.has(hs[i])) photos.set(hs[i], s); });
  return { refs: by.size ? phMapStr(data, s => by.has(s) ? PH_REF + by.get(s) : s) : data, photos };
}
async function phThere(env, ns, h) {
  const m = await kvMeta(env, phKey(ns, h));
  return m !== undefined ? m !== null : (await env.WARDROBE.get(phKey(ns, h))) != null;
}
/* each photo of want (hash -> its JSON string, or a function of the hash giving it) stored: written only when it is not there yet,
   or when the clean-up has it in view (unreferenced at its last run, or deleted in the last days: KV elsewhere may still show it).
   -> the hashes that could not be stored (no text for them). keep: the save lock's hold (backup.js saveLock), asked after each photo: it
   renews the lease while a long save writes, and stops the writing when the lease went to another save (R6 N1) */
async function putPhotos(env, ns, want, allow, keep) {
  const failed = new Set(), todo = [];
  if (want.size) {
    let gc = {}; try { gc = (await env.WARDROBE.get(gcKey(ns), 'json')) || {}; } catch { }
    const risky = h => !!((gc.cand && gc.cand[h]) || (gc.gone && gc.gone[h]));
    for (const [h, lit] of want) if (risky(h) || !(await phThere(env, ns, h))) todo.push([h, lit]);
  }
  // allow(n) -> how many of the n photos to write may be written (a tester's daily writes, writeBudget); the rest are not stored
  const ok = allow ? await allow(todo.length) : todo.length;
  todo.forEach(([h], i) => { if (i >= ok) failed.add(h); });
  for (const [h, lit] of todo.slice(0, ok)) {
    const l = typeof lit === 'function' ? lit(h) : lit;
    if (l == null) { failed.add(h); continue; }
    await env.WARDROBE.put(phKey(ns, h), l, { metadata: { t: Date.now(), n: l.length } });
    if (keep && !(await keep())) break;
  }
  return failed;
}
/* a save's photos stored before anything refers to them; a backup stored inline has all of its own stored too, and -> the
   by-reference text of that version (for its daily copy), or null when it is already by reference or a photo could not be had */
async function storePhotos(env, ns, m, src, want, allow, keep) {
  const conv = !!(m && src && !src.pv);
  if (conv) for (const h of Object.keys(src.lite.ph || {})) if (!want.has(h)) want.set(h, src.lit);
  const failed = await putPhotos(env, ns, want, allow, keep);
  if (!conv || failed.size) return null;
  const t = pvText(m.rev, m.saved, src.lite.revs, src.lite.data);
  return t.length <= PART_MAX ? t : null;
}
/* a stored by-reference value rebuilt whole, {"rev","saved","data"} with every photo inline, as older apps and Roll back read it;
   streamed, a few photos at a time (never the whole backup in memory); lead replaces its opening brace ({"error":"conflict", …}) */
async function pvResponse(env, key, m, cors, lead, status = 200) {
  const headers = { ...cors, 'content-type': 'application/json' }, ns = nsOf(key), o = await readPv(env, key, m);
  if (!o) return new Response(lead ? lead + SYNC_NONE.slice(1) : SYNC_NONE, { status, headers });
  const D = JSON.stringify(o.data === undefined ? null : o.data), segs = [], hs = [], re = new RegExp(PH_TOKEN.source, 'g');
  let last = 0, x;
  while ((x = re.exec(D))) { if (x.index && D[x.index - 1] === '\\') continue; segs.push(D.slice(last, x.index)); hs.push(x[1]); last = x.index + x[0].length; }
  segs.push(D.slice(last));
  const head = `{"rev":${o.rev},"saved":${o.saved},"data":`, enc = new TextEncoder();
  let i = 0;
  return new Response(new ReadableStream({
    start(c) { c.enqueue(enc.encode((lead ? lead + head.slice(1) : head) + segs[0])); },
    async pull(c) {
      if (i >= hs.length) { c.enqueue(enc.encode('}')); c.close(); return; }
      const n = Math.min(8, hs.length - i), vs = await Promise.all(hs.slice(i, i + n).map(h => env.WARDROBE.get(phKey(ns, h), 'arrayBuffer')));
      for (let k = 0; k < n; k++, i++) {
        if (vs[k] == null) { console.log('a stored photo is missing', ns, hs[i]); c.enqueue(enc.encode(`"${PH_REF}${hs[i]}"`)); }
        else c.enqueue(typeof vs[k] === 'string' ? enc.encode(vs[k]) : asBytes(vs[k]));
        c.enqueue(enc.encode(segs[i + 1]));
      }
    }
  }), { status, headers });
}
/* a large body's photos cut out without parsing it: each JSON string value starting "data: of PH_MIN characters or more with no
   escapes in it becomes "dwph:<hash>" (the hash over its bytes, which are its UTF-8, = phHash). -> {text: what is left, pre: hash ->
   a function giving the photo's JSON string as bytes} */
async function scanPhotos(all) {
  const n = all.length, enc = new TextEncoder(), out = [], pre = new Map();
  let last = 0, i = 0, size = 0;
  const isStart = i => all[i + 1] === 0x64 && all[i + 2] === 0x61 && all[i + 3] === 0x74 && all[i + 4] === 0x61 && all[i + 5] === 0x3a && !(i && all[i - 1] === 0x5c);
  while ((i = all.indexOf(0x22, i)) >= 0) {
    if (!isStart(i)) { i++; continue; }
    let j = i + 1; while (j < n && all[j] !== 0x22 && all[j] !== 0x5c) j++;
    if (j >= n) break;
    if (all[j] === 0x5c) { i = j + 1; continue; }   // escapes: left as it is
    const len = j - i - 1;
    if (len >= PH_MIN && len + 2 <= PART_MAX) {
      const d = new Uint8Array(await crypto.subtle.digest('SHA-256', all.subarray(i + 1, j)));
      const h = [...d.slice(0, 10)].map(b => b.toString(16).padStart(2, '0')).join(''), tok = enc.encode(`"${PH_REF}${h}"`);
      out.push(all.subarray(last, i), tok); size += i - last + tok.length; last = j + 1;
      if (!pre.has(h)) { const a = i, b = j + 1; pre.set(h, () => all.slice(a, b)); }
    }
    i = j + 1;
  }
  if (!pre.size) return null;
  out.push(all.subarray(last)); size += n - last;
  if (size > PART_MAX) return null;   // still large without its photos: stored in parts as before
  const b = new Uint8Array(size); let o = 0; for (const p of out) { b.set(p, o); o += p.length; }
  return { text: new TextDecoder().decode(b), pre };
}
/* every key under a prefix (lists, following the cursor) -> {keys, complete} */
async function listAll(env, prefix) {
  const keys = []; let cursor;
  for (let i = 0; i < 20; i++) {
    const l = await env.WARDROBE.list({ prefix, ...(cursor ? { cursor } : {}) });
    keys.push(...(l.keys || []));
    if (l.list_complete !== false || !l.cursor) return { keys, complete: true };
    cursor = l.cursor;
  }
  return { keys, complete: false };
}
/* every photo hash the backup and its kept copies refer to, or null when that can't be told for sure (then nothing is deleted).
   A copy stored with its photos inline refers to none. */
async function refsInUse(env, ns) {
  const l = await listAll(env, ns + 'snap:');
  if (!l.complete) return null;
  const used = new Set(), live = await storedVersion(env, ns + SYNC_KEY);
  const keys = [[ns + SYNC_KEY, live], ...l.keys.filter(k => !k.name.includes('~')).map(k => [k.name, k.metadata || null])];
  for (const [k, m] of keys) {
    if (m && !isPv(m)) continue;
    const t = await readText(env, k, m || undefined);
    if (t) refsIn(t, used);
  }
  return used;
}
/* migration of the kept copies stored inline (16 MB each for the owner): a few a day, monthly ones first, converted to the small form
   once the backup itself is by reference; their photos are stored first; the copy keeps its expiry */
async function convertSnaps(env, ns, now) {
  if (!isPv(await storedVersion(env, ns + SYNC_KEY))) return 0;
  const l = await listAll(env, ns + 'snap:'); let n = 0;
  const old = l.keys.filter(k => !k.name.includes('~') && k.metadata && k.metadata.saved && !isPv(k.metadata) && !isParted(k.metadata))
    .sort((a, b) => (SNAP_DAY.test(a.name.slice(ns.length + 5)) ? 1 : 0) - (SNAP_DAY.test(b.name.slice(ns.length + 5)) ? 1 : 0));
  for (const k of old) {
    if (n >= GC_SNAPS) break;
    if (k.expiration && k.expiration - now / 1000 < 3600) continue;
    const t = asText(await env.WARDROBE.get(k.name)); if (!t) continue;
    let o; try { o = JSON.parse(t); } catch { continue; }
    const { refs, photos } = await splitPhotos(o.data), want = new Map();
    for (const [h, s] of photos) want.set(h, JSON.stringify(s));
    if ((await putPhotos(env, ns, want)).size) continue;
    const id = k.name.slice(ns.length + 5), ttl = (SNAP_DAY.test(id) || id === 'before-restore' ? SNAP_DAYS : SNAP_MONTHS) * 86400;
    await env.WARDROBE.put(k.name, pvText(k.metadata.rev, k.metadata.saved, {}, refs), { metadata: pvMeta(k.metadata.rev, k.metadata.saved), ...(k.expiration ? { expiration: k.expiration } : { expirationTtl: ttl }) });
    n++;
  }
  return n;
}
/* one person's clean-up -> {photos, kept, deleted, converted} */
async function gcSpace(env, ns, now) {
  const converted = await convertSnaps(env, ns, now);
  const ph = (await listAll(env, ns + 'ph:')).keys.filter(k => PH_HEX.test(k.name.slice(ns.length + 3)));
  let gc = null; try { gc = await env.WARDROBE.get(gcKey(ns), 'json'); } catch { }
  const had = !!gc, cand = { ...(gc && gc.cand) }, gone = { ...(gc && gc.gone) };
  const used = ph.length ? await refsInUse(env, ns) : new Set();
  if (!used) return { photos: ph.length, skipped: true, converted };
  let changed = false; const del = [], stored = new Set();
  for (const k of ph) {
    const h = k.name.slice(ns.length + 3); stored.add(h);
    if (used.has(h)) { if (cand[h]) { delete cand[h]; changed = true; } continue; }
    const t = (k.metadata && k.metadata.t) || 0;
    if (cand[h] && now - cand[h] >= GC_AGE && now - t >= GC_AGE) { if (del.length < GC_MAX) del.push(h); }
    else if (!cand[h]) { cand[h] = now; changed = true; }
  }
  for (const h of Object.keys(cand)) if (!stored.has(h)) { delete cand[h]; changed = true; }
  // deleted only after a fresh look at each (written again meanwhile: not); kept in hand until the backup is read once more
  const held = new Map();
  for (const h of del) {
    const r = typeof env.WARDROBE.getWithMetadata === 'function' ? await env.WARDROBE.getWithMetadata(phKey(ns, h), 'arrayBuffer')
      : { value: await env.WARDROBE.get(phKey(ns, h), 'arrayBuffer'), metadata: (ph.find(k => k.name === phKey(ns, h)) || {}).metadata };
    if (!r || r.value == null) { delete cand[h]; changed = true; continue; }
    if (now - ((r.metadata && r.metadata.t) || 0) < GC_AGE) { cand[h] = now; changed = true; continue; }
    held.set(h, r); await env.WARDROBE.delete(phKey(ns, h)); delete cand[h]; gone[h] = now; changed = true;
  }
  let restored = 0;
  if (held.size) {
    const again = await refsInUse(env, ns);
    for (const [h, r] of held) if (!again || again.has(h)) {   // referred to after all (a save meanwhile): put back
      await env.WARDROBE.put(phKey(ns, h), r.value, { metadata: { ...(r.metadata || {}), t: now } }); delete gone[h]; restored++;
    }
  }
  for (const h of Object.keys(gone)) if (now - gone[h] > GC_GONE) { delete gone[h]; changed = true; }
  if (changed || (had && !Object.keys(cand).length && !Object.keys(gone).length)) {
    if (Object.keys(cand).length || Object.keys(gone).length) await env.WARDROBE.put(gcKey(ns), JSON.stringify({ at: now, cand, gone }));
    else if (had) await env.WARDROBE.delete(gcKey(ns));
  }
  return { photos: ph.length, kept: ph.length - held.size + restored, deleted: held.size - restored, waiting: Object.keys(cand).length, converted };
}
/* the people the clean-up covers: the owner ('') and every tester on the invitation list */
async function gcSpaces(env) {
  let idx = null; try { idx = await env.WARDROBE.get(INVITE_INDEX, 'json'); } catch { }
  return ['', ...((idx && Array.isArray(idx.list) ? idx.list : []).filter(v => v && UID_RE.test(v.id)).map(v => `u:${v.id}:`))];
}
/* one person's clean-up, a failure logged (the next night tries again) */
async function gcOne(env, ns, now) {
  try { return await gcSpace(env, ns, now); } catch (e) { console.log('photo clean-up failed', ns, e && e.message); return { error: true }; }
}
/* the daily clean-up of stored photos, the owner and every tester in this invocation (used where there is no queue) */
async function photoGc(env, now = Date.now()) {
  if (!env.WARDROBE) return {};
  const spaces = await gcSpaces(env), out = {};
  for (const ns of spaces) out[ns || 'owner'] = await gcOne(env, ns, now);
  return out;
}
/* the 23:00 cron (R1-h, 2026-11-30, the owner's OK; SERVER-SURVEY S-02): one queue message per person, {gc: ns, at}, and each message's
   invocation cleans up that one person (about 50 KV calls; the free plan allows 1,000 an invocation, and the owner and 20 testers took
   1,051 in one). The same reads, writes and lists as before, a queue operation more per person; without the queue binding, all in one as before */
async function photoGcQueue(env, now = Date.now()) {
  if (!env.WARDROBE) return {};
  if (!env.RENDER_QUEUE) return photoGc(env, now);
  const spaces = await gcSpaces(env);
  for (const ns of spaces) await env.RENDER_QUEUE.send({ gc: ns, at: now });
  return { queued: spaces.length };
}
/* a queue message {gc: ns, at}: that person's clean-up, as of the cron's time */
const GC_NS = /^(u:[a-z0-9]{8,24}:)?$/;
async function runGc(msg, env) {
  const ns = msg.body.gc, at = +msg.body.at || Date.now();
  if (env.WARDROBE && typeof ns === 'string' && GC_NS.test(ns)) await gcOne(env, ns, at);
  msg.ack();
}

export { gcDue, phHash, photoGc, photoGcQueue, runGc, pvResponse, scanPhotos, splitPhotos, storePhotos };
