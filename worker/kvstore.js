/* Daily Wardrobe worker: the stored backup's low-level parts: its keys and version (KV metadata), large values in parts, the photos'
   references and the by-reference form. A leaf: it imports nothing, and backup.js and photostore.js both import from it (R1-d, 2026-11-30:
   moved here unchanged from backup.js and photostore.js, which imported each other for them). */

const SYNC_KEY = 'wardrobe:v1', SYNC_NONE = '{"rev":0,"saved":0,"data":null}';
/* the stored backup's version {rev, saved} without loading the backup (several MB of photos): KV keeps it as the key's
   metadata, written in the same put as the backup itself. null for a backup saved before this, or where KV can't list. */
/* a key's metadata by a read, without loading its value (the value comes as a stream that is never read): null when the key is not
   there, {} when it has none; undefined when it can't be told this way (a KV without getWithMetadata) and the caller lists instead.
   KV lists are capped at 1,000 a day for everyone together, reads at 100,000: with testers a list per sync would use them up. */
async function kvMeta(env, key) {
  if (typeof env.WARDROBE.getWithMetadata !== 'function') return undefined;
  try {
    const r = await env.WARDROBE.getWithMetadata(key, { type: 'stream' });
    if (!r) return undefined;
    if (r.value && typeof r.value.cancel === 'function') r.value.cancel().catch(() => { });
    return r.value == null ? null : r.metadata || {};
  } catch { return undefined; }
}
async function syncVersion(env, ns = '') { return storedVersion(env, ns + SYNC_KEY); }
/* a stored backup's (or dated copy's) metadata {rev, saved, parts?}, or null */
async function storedVersion(env, key) {
  const got = await kvMeta(env, key);
  if (got !== undefined) return got && Number.isInteger(got.rev) ? got : null;
  if (typeof env.WARDROBE.list !== 'function') return null;
  try {
    const l = await env.WARDROBE.list({ prefix: key, limit: 10 }), k = (l.keys || []).find(x => x.name === key), m = k && k.metadata;
    return m && Number.isInteger(m.rev) ? m : null;
  } catch { return null; }
}
/* ---- large backups. KV keeps at most 25 MiB in one value, so a backup over PART_MAX is stored in parts: the first under the
   key itself, whose metadata says {rev, saved, parts: n}, the others as <key>~<rev>~<i>. The parts are written before the key,
   and carry the rev, so a reader never mixes two versions. Each part is one KV write, so a 48 MB backup costs 3 writes a save
   instead of 1 (and 2 deletes of the version before). Up to PART_MAX nothing changes: one value, as before. The stored text is the same either way: {"rev":…,"saved":…,"data":…}. ---- */
const BACKUP_MAX = 48 * 1024 * 1024, PART_MAX = 20 * 1024 * 1024;
const partKey = (key, rev, i) => `${key}~${rev}~${i}`;
const isParted = m => !!(m && Number.isInteger(m.parts) && m.parts > 1);
const asBytes = v => typeof v === 'string' ? new TextEncoder().encode(v) : new Uint8Array(v);
/* a stored value's whole text, parts joined */
async function readText(env, key, m) {
  if (!isParted(m)) { const t = await env.WARDROBE.get(key); return t == null || typeof t === 'string' ? t : new TextDecoder().decode(asBytes(t)); }
  const bufs = []; let total = 0;
  for (let i = 0; i < m.parts; i++) { const v = await env.WARDROBE.get(i ? partKey(key, m.rev, i) : key, 'arrayBuffer'); if (v == null) return null; const b = asBytes(v); bufs.push(b); total += b.length; }
  const all = new Uint8Array(total); let o = 0; for (const b of bufs) { all.set(b, o); o += b.length; }
  return new TextDecoder().decode(all);
}
/* the dated copies (backup.js keepSnapshots): a day's kept 30 days, a month's 400 */
const SNAP_DAYS = 30, SNAP_MONTHS = 400, SNAP_DAY = /^\d{4}-\d{2}-\d{2}$/;
/* (2026-11-15, the owner's option A for KV writes) PH_MIN was 256: every data string, the 128 px swatch too, became its own ph: value, a
   write per item. A string under PH_MIN (the app's JPEG swatch, a few KB) now stays inline in the backup's small value. PH_OLD: an older
   app still sends its smaller photos (a PNG swatch) by reference in body.photos; they are taken and stored as before, and references
   already in backups stay readable (they are resolved by hash, whatever the length). sync.js has the same two numbers */
const PH_MIN = 16384, PH_OLD = 256, PH_REF = 'dwph:', PH_HEX = /^[0-9a-f]{20}$/, PH_TOKEN = /"dwph:([0-9a-f]{20})"/g;
/* ---- the by-reference form (photostore.js): the backup {"rev","saved","pv":1,"revs","data"} with every photo in data as "dwph:<hash>",
   metadata {rev, saved, pv:1}; each photo under <ns>ph:<hash> ---- */
const PV = 1;
const phKey = (ns, h) => `${ns}ph:${h}`;
const isPv = m => !!(m && m.pv);
const pvMeta = (rev, saved) => ({ rev, saved, pv: PV });
const asText = v => v == null || typeof v === 'string' ? v : new TextDecoder().decode(asBytes(v));
function pvText(rev, saved, revs, data) { return `{"rev":${rev},"saved":${saved},"pv":${PV},"revs":${JSON.stringify(revs || {})},"data":${JSON.stringify(data === undefined ? null : data)}}`; }
/* the hashes a stored text refers to: "dwph:<hash>" as a value of its own (not inside someone's text) */
function refsIn(text, out = new Set()) {
  if (!text) return out;
  const re = new RegExp(PH_TOKEN.source, 'g'); let x;
  while ((x = re.exec(text))) if (!(x.index && text[x.index - 1] === '\\')) out.add(x[1]);
  return out;
}
const refsOf = data => refsIn(JSON.stringify(data === undefined ? null : data));
async function readPv(env, key, m) { const t = await readText(env, key, m); if (t == null) return null; try { return JSON.parse(t); } catch { return null; } }

export { BACKUP_MAX, PART_MAX, PH_HEX, PH_MIN, PH_OLD, PH_REF, PH_TOKEN, PV, SNAP_DAY, SNAP_DAYS, SNAP_MONTHS, SYNC_KEY, SYNC_NONE, asBytes, asText, isParted, isPv, kvMeta, partKey, phKey, pvMeta, pvText, readPv, readText, refsIn, refsOf, storedVersion, syncVersion };
