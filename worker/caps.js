/* Daily Wardrobe worker: the daily caps (testers only), counted in each tester's RenderHub, and GET /me.
   (R1-f, 2026-11-30: moved here unchanged from people.js, with INVITE_OFF, which whoIs and the caps both answer.) */
import { hubCall, hubOf } from './render.js';

const INVITE_OFF = 'This invitation has been switched off.';
/* ---- daily caps, testers only (the owner has none and is not counted). Per UTC day: tag = POST / and /tag-many, pattern =
   /pattern, item = item pictures (POST /render {mode:'item'}). (photo, outfit photos, went with them on 2026-11-14.) An invitation
   may carry its own numbers. More that the app doesn't show keep a tester from using up the KV's 1,000 writes a day: photo uploads
   (PUT /render) and feedback messages.
   Counted in the person's RenderHub (a Durable Object's own storage: no KV write per AI call); without the RENDER_HUB binding in
   KV as use:<id>:<day>, kept 3 days. A call that fails gives its count back. ---- */
const DEFAULT_CAPS = { tag: 40, pattern: 10, item: 20, describe: 40 };   // describe: POST /describe, a colour or pattern described in words (2026-11-15, the owner: 40 a day)
// fetch: GET /fetch, photo links the server downloads (CR-6-11, 2026-11-17: it was the only route reaching out to the web uncounted)
const EXTRA_CAPS = { upload: 60, feedback: 20, backup: 30, push: 20, write: 200, list: 30, errors: 20, fetch: 100 };
/* write: every KV write a tester causes (each new photo a backup stores, the backup itself and its daily copies, uploads, deletes,
   feedback, reminders, item pictures), so no one tester can use up the free plan's 1,000 writes a day; a backup whose
   new photos pass it stores what fits and is refused (429, what 'backup': the app tries again tomorrow and the stored photos are not
   sent twice). list: KV lists (GET /render?list=1, /sync?snaps=1), also 1,000 a day for everyone. Twice in the first week, like
   the AI caps (the others, uploads, feedback, backups, reminders, error reports and links, are not doubled) */
/* the first 7 days after an invitation was made: the AI limits, writes and lists twice (adding a whole wardrobe is the first week's work) */
const FIRST_WEEK_MS = 7 * 86400000, FIRST_WEEK_X = 2;
const firstWeek = rec => !!(rec && rec.created && Date.now() - rec.created < FIRST_WEEK_MS);
const CAP_WORDS = { describe: 'color and pattern lookups', tag: 'photo readings', pattern: 'pattern readings', item: 'item pictures', upload: 'photo uploads', feedback: 'messages', backup: 'backups', push: 'reminder changes', write: 'saves to the server', list: 'photo list checks', errors: 'error reports', fetch: 'photo links' };
const USE_RE = /^(tag|pattern|describe|item|upload|feedback|backup|push|write|list|errors|fetch)$/, DAY_KEY = /^\d{4}-\d{2}-\d{2}$/, USE_TTL = { expirationTtl: 3 * 86400 };
const utcDay = () => new Date(Date.now()).toISOString().slice(0, 10);
/* the next 00:00 UTC after `now`, in ms: when the daily counts and KV's daily allowances start again (R1-e, 2026-11-30: items.js and resetDelay
   each worked it out) */
const nextUtcDay = (now = Date.now()) => { const d = new Date(now); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1); };
function cleanCaps(c) {
  const out = {};
  if (c && typeof c === 'object') for (const k of Object.keys(DEFAULT_CAPS)) if (c[k] != null && Number.isFinite(+c[k]) && +c[k] >= 0) out[k] = Math.min(100000, Math.round(+c[k]));
  return out;
}
/* count n of `what` for tester `id` on `day`, unless that passes `cap` -> {ok, used} | {ok:false, used} | {ok:false, off} | {ok:false, fail} */
async function useCount(env, id, what, n, cap, day) {
  const hub = hubOf(env, `u:${id}:`);
  if (hub) {
    try {
      const j = await hubCall(hub, '/use', { what, n, cap, day });
      return j && !j.bad ? j : { ok: false, fail: true };
    } catch (e) { console.log('use count failed', e && e.message); return { ok: false, fail: true }; }
  }
  if (!env.WARDROBE) return { ok: false, fail: true };
  const key = `use:${id}:${day}`, use = (await env.WARDROBE.get(key, 'json')) || {}, have = +use[what] || 0;
  if (n > 0 && have + n > cap) return { ok: false, used: have };
  if (n < 0 && !have) return { ok: true, used: 0 };
  use[what] = Math.max(0, have + n);
  await env.WARDROBE.put(key, JSON.stringify(use), USE_TTL);
  return { ok: true, used: use[what] };
}
/* every tester together, per UTC day: a ceiling on what the owner's API keys can be made to pay for, whatever the number of
   invitations (each tester's own caps still apply first). Counted like one more tester, under the id 'all' (a tester's id is
   8–24 characters, so it can't be one); the owner is never counted. The worker's TESTER_DAILY_TOTAL variable (JSON, e.g.
   {"item":20}) changes any of them. */
/* write: 450 of the free plan's 1,000 KV writes a day for every tester together, so the owner (backups, the PC's picture uploads,
   the reminders, the clean-up) always has more than half; list: 150 of its 1,000 lists */
const ALL_CAPS = { tag: 150, pattern: 40, describe: 150, item: 60, upload: 300, feedback: 100, backup: 300, push: 200, write: 450, list: 150, errors: 100, fetch: 300 }, ALL_ID = 'all';
function allCaps(env) {
  let o = {}; try { o = JSON.parse(env.TESTER_DAILY_TOTAL || '{}') || {}; } catch { }
  const out = { ...ALL_CAPS };
  for (const k of Object.keys(ALL_CAPS)) if (o[k] != null && Number.isFinite(+o[k]) && +o[k] >= 0) out[k] = Math.round(+o[k]);
  return out;
}
/* before a capped call: null when it may go ahead (and is now counted), else {status, body} to answer with */
const capOf = (who, what) => who.caps[what] ?? EXTRA_CAPS[what];
const busyBody = () => ({ status: 503, body: { error: 'busy', message: 'Couldn’t check today’s limit. Try again in a moment.' } });
function limitBody(what, cap, used, all) {
  const message = all ? `Today’s ${CAP_WORDS[what]} for everyone testing the app are used up. They start again at midnight UTC.`
    : what === 'backup' ? `Today’s ${cap} backups are used up. Your changes are kept on this phone and backed up tomorrow.` : `Today’s limit of ${cap} ${CAP_WORDS[what]} is used up. It starts again at midnight UTC.`;
  return { status: 429, body: { error: 'limit', what, ...(all ? { all: true } : { cap, used }), message, detail: message } };
}
/* before a capped call: null when it may go ahead (and n are now counted), else {status, body} to answer with */
async function spend(env, who, what, day = utcDay(), n = 1) {
  if (!who.caps || n <= 0) return null;
  const cap = capOf(who, what), r = await useCount(env, who.id, what, n, cap, day);
  if (r.off) return { status: 403, body: { error: 'invite off', message: INVITE_OFF } };
  if (r.fail) return busyBody();
  if (!r.ok) return limitBody(what, cap, r.used);
  const all = await useCount(env, ALL_ID, what, n, allCaps(env)[what], day);
  if (all.ok) return null;
  try { await useCount(env, who.id, what, -n, 0, day); } catch { }   // not made: the tester's own count goes back
  return all.fail ? busyBody() : limitBody(what, 0, 0, true);
}
/* several counts for one call (a capped call and the KV writes it makes): all of them, or none and the refusal */
async function spendEach(env, who, list, day = utcDay()) {
  const done = [];
  for (const [what, n] of list) {
    const over = await spend(env, who, what, day, n);
    if (over) { for (const [w, k] of done) await unspend(env, who, w, day, k); return over; }
    done.push([what, n]);
  }
  return null;
}
/* up to n of `what`, as many as the tester's own cap and everyone's allow -> {got, over}: over, the refusal, when got < n */
async function spendUpTo(env, who, what, n, day = utcDay()) {
  if (!who.caps || n <= 0) return { got: n, over: null };
  const take = async (id, cap) => {   // -> how many of n were counted for id
    let r = await useCount(env, id, what, n, cap, day);
    if (r.ok) return { got: n };
    if (r.off || r.fail) return { got: 0, r };
    const left = Math.max(0, cap - (+r.used || 0));
    if (left) { r = await useCount(env, id, what, left, cap, day); if (r.ok) return { got: left }; }
    return { got: 0, r };
  };
  const cap = capOf(who, what), mine = await take(who.id, cap);
  if (mine.r && mine.r.off) return { got: 0, over: { status: 403, body: { error: 'invite off', message: INVITE_OFF } } };
  if (!mine.got) return { got: 0, over: mine.r && mine.r.fail ? busyBody() : limitBody(what, cap, mine.r && mine.r.used) };
  const nn = n; n = mine.got;
  const all = await take(ALL_ID, allCaps(env)[what]);
  if (all.got < mine.got) try { await useCount(env, who.id, what, all.got - mine.got, 0, day); } catch { }   // the tester's surplus goes back
  return { got: all.got, over: all.got >= nn ? null : all.got < mine.got ? (all.r && all.r.fail ? busyBody() : limitBody(what, 0, 0, true)) : limitBody(what, cap, cap) };
}
async function unspend(env, who, what, day = utcDay(), n = 1) {
  if (who.caps && n > 0) { try { await useCount(env, who.id, what, -n, 0, day); } catch { } try { await useCount(env, ALL_ID, what, -n, 0, day); } catch { } }
}
/* KV writes that happen whatever the cap says (a backup's daily copies, made with the save they belong to): counted, never refused */
async function countWrites(env, who, n, day = utcDay()) {
  if (who.caps && n > 0) { try { await useCount(env, who.id, 'write', n, 1e9, day); } catch { } try { await useCount(env, ALL_ID, 'write', n, 1e9, day); } catch { } }
}
async function usedOf(env, id, day) {
  let n = {};
  const hub = id !== 'owner' && hubOf(env, `u:${id}:`);
  try {
    if (hub) n = (await hubCall(hub, `/used?day=${day}`)).used || {};
    else if (id !== 'owner' && env.WARDROBE) n = (await env.WARDROBE.get(`use:${id}:${day}`, 'json')) || {};
  } catch { }
  return Object.fromEntries(Object.keys(DEFAULT_CAPS).map(k => [k, +n[k] || 0]));
}
/* GET /me -> {id, name, role, caps, used, day}: who the app is connected as, and today's use against each cap (caps null: the owner) */
async function handleMe(req, env, json, who) {
  const day = utcDay();
  return json({ id: who.id, name: who.name, role: who.role, ...(who.firstUntil ? { firstUntil: who.firstUntil } : {}), caps: who.caps ? Object.fromEntries(Object.keys(DEFAULT_CAPS).map(k => [k, who.caps[k]])) : null, used: await usedOf(env, who.id, day), day });
}

export { DAY_KEY, DEFAULT_CAPS, EXTRA_CAPS, FIRST_WEEK_MS, FIRST_WEEK_X, INVITE_OFF, USE_RE, cleanCaps, countWrites, firstWeek, handleMe, limitBody, nextUtcDay, spend, spendEach, spendUpTo, unspend, usedOf, utcDay };
