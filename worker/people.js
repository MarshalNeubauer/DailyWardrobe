/* Daily Wardrobe worker: people: who is calling (the owner, testers), plain error words, feedback and error reports.
   (An ES module of worker.js, the entry; split out of it on 2026-11-14. R1-f, 2026-11-30, split by job, the code unchanged: the daily caps are
   caps.js, invitations invites.js, deleting an account account.js.) */
import { readJson } from './links.js';
import { hubCall, logHub } from './render.js';
import { DEFAULT_CAPS, EXTRA_CAPS, FIRST_WEEK_MS, FIRST_WEEK_X, INVITE_OFF, cleanCaps, firstWeek, spendEach, unspend } from './caps.js';

/* ================= people: the owner and invited beta testers =================
   One function, whoIs, says who is calling from the x-app-token header. The owner's token is the APP_TOKEN secret; a tester's is
   the code of an invitation the owner made (POST /invites), of which only the SHA-256 is kept, as invite:<hash>.
   Each person's data lives under their own key prefix (ns): '' for the owner, so every key the owner already has keeps its exact
   name (wardrobe:v1, snap:…, render:…), and 'u:<id>:' for a tester (u:<id>:wardrobe:v1, …).
   Without APP_TOKEN nothing runs: every route refuses. */
const OWNER = { id: 'owner', name: 'Owner', role: 'owner', ns: '', caps: null };
const CODE_RE = /^[A-Za-z0-9_-]{24,80}$/, UID_RE = /^[a-z0-9]{8,24}$/;
const INVITE_INDEX = 'invites:index', FEEDBACK_KEY = 'feedback:log';
const sha256Hex = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s))))].map(b => b.toString(16).padStart(2, '0')).join('');
/* two digests compared in full, whatever differs: the time taken says nothing about the secret */
const sameText = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
/* -> {who: {id, name, role, ns, caps, hash?}} or {status, error, message?, unset?} */
async function whoIs(env, token) {
  token = String(token || '');
  const no = { status: 403, error: 'forbidden token' };
  if (!env.APP_TOKEN) return { ...no, unset: true };
  if (!token) return no;
  const h = await sha256Hex(token);
  if (sameText(h, await sha256Hex(env.APP_TOKEN))) return { who: OWNER };
  if (!CODE_RE.test(token) || !env.WARDROBE) return no;
  const rec = await env.WARDROBE.get(`invite:${h}`, 'json');
  // a code the owner replaced with a new link for the same account (POST /invites {reissue}): refused everywhere, DELETE /account included
  // (whoever still holds the old link can't delete the wardrobe the new one opens), with a sentence of its own
  if (rec && rec.replaced) return { status: 403, error: 'invite off', replaced: true, message: INVITE_REPLACED };
  if (!rec || !UID_RE.test(String(rec.id || ''))) return no;
  const first = firstWeek(rec), caps = { ...DEFAULT_CAPS, ...cleanCaps(rec.caps) };
  if (first) for (const k of [...Object.keys(DEFAULT_CAPS), 'write', 'list']) caps[k] = (caps[k] ?? EXTRA_CAPS[k]) * FIRST_WEEK_X;   // a tester's first week: twice the daily limits
  const who = { id: rec.id, name: String(rec.name || ''), role: 'tester', ns: `u:${rec.id}:`, caps, hash: h, ...(first ? { firstUntil: rec.created + FIRST_WEEK_MS } : {}) };
  // switched off: refused everywhere, except that the tester may still delete what they stored (DELETE /account, the router)
  if (rec.off) return { status: 403, error: 'invite off', message: INVITE_OFF, offWho: { ...who, off: true } };
  return { who };
}
const INVITE_REPLACED = 'This invitation link was replaced by a new one. Ask the person who invited you for the new link: it opens the same wardrobe.';

/* ---- a tester's errors in plain words. What the owner needs to fix the server (the API's own message, which secret or binding is
   missing, what to do in which dashboard) means nothing to a tester: their answers carry a plain sentence instead, chosen by the
   route, and the original goes to the worker's log. A sentence already written for people (a daily limit, a photo too large) is
   left as it is. ---- */
const TECH_RE = /\b(API|api|OpenAI|Claude|Anthropic|secret|binding|KV|worker|Worker|Cloudflare|token|quota|billing|Billing|dashboard|Console|HTTP|status \d|RENDER_|OPENAI_|ANTHROPIC_|APP_TOKEN)\b|ECONN|fetch failed|TypeError|undefined/;
const PLAIN = {
  photo: 'The photo service had a problem. Try again later.',
  tag: 'The photo couldn’t be read just now. Try again later, or add the item by hand.',
  pattern: 'The pattern couldn’t be read just now. Try again later.',
  describe: 'The color or pattern couldn’t be looked up just now. Try again later.',
  sync: 'The backup couldn’t be reached just now. Your wardrobe is safe on this phone; it will try again.',
  other: 'Something went wrong on the server. Try again later.',
};
const plainKind = p => (p === '/render' ? 'photo' : p === '/pattern' ? 'pattern' : p === '/describe' ? 'describe' : p === '' || p === '/tag-many' ? 'tag' : p === '/sync' ? 'sync' : 'other');
function plainFor(body, p) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return body;
  let changed = false; const out = { ...body };
  for (const k of ['error', 'detail', 'message']) if (typeof out[k] === 'string' && TECH_RE.test(out[k])) { out[k] = k === 'error' ? 'server' : PLAIN[plainKind(p)]; changed = true; }
  if (changed) { if (!out.message) out.message = PLAIN[plainKind(p)]; if (!out.detail && (body.detail || plainKind(p) === 'tag')) out.detail = out.message; console.log('tester error', p, JSON.stringify(body).slice(0, 500)); }
  return out;
}

const smallBody = async (req, limit) => { try { const r = await readJson(req, limit); return r.over || r.bad ? null : r.body; } catch { return null; } };
const ownerOnly = (who, json) => (who.role === 'owner' ? null : json({ error: 'owner only' }, 403));
const NO_KV = { error: 'Add a KV namespace binding named WARDROBE to the worker.' };

/* ---- the owner's two logs, feedback and error reports (CR-6-03, the 2026-11-16 code review: each was one KV document read, added to
   and written back, so two testers sending at once were both told {ok:true} and one message was gone). Kept in the logs object
   (render.js logHub, a RenderHub: one request at a time, a list per UTC day), so adding one is no KV write. What the KV documents
   (feedback:log, errors:log) hold from before is still read and shown with it until it expires; nothing writes them now but a tester's
   deletion, which takes their messages out. Without the RENDER_HUB binding (the tests' plain mocks) the KV document as before. ---- */
const hubLog = async (env, m) => { const j = await hubCall(logHub(env), '/log', m); if (!j || j.bad) throw new Error('log not kept'); return j; };
/* the log's items: the KV document's from before and the hub's, those older than `ms` left out */
async function logItems(env, key, kind, ms, stamp) {
  const now = Date.now(), old = (await env.WARDROBE.get(key, 'json')) || { items: [] };
  const got = logHub(env) ? (await hubLog(env, { op: 'get', kind, days: Math.ceil(ms / 864e5) })).items || [] : [];
  return [...(Array.isArray(old.items) ? old.items : []), ...got].filter(m => m && now - stamp(m) < ms);
}
/* entries added to a log -> through the hub, or (no hub) the KV document rewritten, one KV write */
async function logAdd(env, key, kind, ms, max, entries) {
  if (logHub(env)) return hubLog(env, { op: 'add', kind, days: Math.ceil(ms / 864e5), max, items: entries });
  const now = Date.now(), log = (await env.WARDROBE.get(key, 'json')) || { items: [] };
  const items = (Array.isArray(log.items) ? log.items : []).filter(m => m && now - (m.got || m.t) < ms);
  await env.WARDROBE.put(key, JSON.stringify({ items: [...items, ...entries].slice(-max) }), { expirationTtl: ms / 1000 });
}
/* ---- feedback. POST /feedback {text, version, where} -> {ok:true} from anyone connected (text up to 4,000 characters);
   GET /feedback (owner) -> {items:[{t, name, text, version, where}]}, newest first, the last 180 days (500 messages at most). ---- */
const FEEDBACK_MS = 180 * 86400000, FEEDBACK_MAX = 500;
async function handleFeedback(req, env, json, who) {
  if (!env.WARDROBE) return json(NO_KV, 501);
  if (req.method === 'GET') {
    const no = ownerOnly(who, json); if (no) return no;
    const items = await logItems(env, FEEDBACK_KEY, 'fb', FEEDBACK_MS, m => m.t);
    return json({ items: items.map(({ t, name, text, version, where }) => ({ t, name, text, version, where })).sort((a, b) => b.t - a.t).slice(0, FEEDBACK_MAX) });
  }
  const b = await smallBody(req, 40000), text = String(b && b.text || '').trim();
  if (!text) return json({ error: 'empty', message: 'Write a few words first.' }, 400);
  if (text.length > 4000) return json({ error: 'too long', message: 'That is over 4,000 characters. Shorten it a little.' }, 400);
  const over = await spendEach(env, who, logHub(env) ? [['feedback', 1]] : [['feedback', 1], ['write', 1]]); if (over) return json(over.body, over.status);
  try { await logAdd(env, FEEDBACK_KEY, 'fb', FEEDBACK_MS, FEEDBACK_MAX, [{ t: Date.now(), id: who.id, name: who.name, text, version: String(b.version ?? '').slice(0, 40), where: String(b.where ?? '').slice(0, 80) }]); }
  catch (e) { await unspend(env, who, 'feedback'); throw e; }
  return json({ ok: true });
}
/* ---- error reports (2026-11-16, the owner: a tester's very first item failed and nothing showed why; her phone's error log only came
   with feedback). POST /errors {errs:[{t, m, at, v, w}]} from a tester's phone (safety.js errSend): what broke, where in the code, the
   app version and the page; never photos or wardrobe data. At most ERR_BATCH a report, ERRORS a day per tester (EXTRA_CAPS.errors),
   no KV write (the logs object, above). GET /errors (owner) -> {items:[{t, name, m, at, v, w, got}]}, newest first: the last ERR_DAYS
   days, ERR_KEEP reports at most. ---- */
const ERRORS_KEY = 'errors:log', ERR_DAYS = 30, ERR_KEEP = 400, ERR_BATCH = 10;
async function handleErrors(req, env, json, who) {
  if (!env.WARDROBE) return json(NO_KV, 501);
  const now = Date.now();
  if (req.method === 'GET') {
    const no = ownerOnly(who, json); if (no) return no;
    const items = await logItems(env, ERRORS_KEY, 'er', ERR_DAYS * 864e5, m => m.got);
    return json({ items: items.sort((a, b) => b.t - a.t).slice(0, ERR_KEEP) });
  }
  const b = await smallBody(req, 20000), list = Array.isArray(b && b.errs) ? b.errs.slice(0, ERR_BATCH) : [];
  const s = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);
  const clean = list.map(e => e && typeof e === 'object' ? { t: Math.min(now, Math.max(now - 7 * 86400000, +e.t || now)), m: s(e.m, 300), at: s(e.at, 200), v: s(e.v, 40), w: s(e.w, 40) } : null).filter(e => e && e.m);
  if (!clean.length) return json({ error: 'empty' }, 400);
  const over = await spendEach(env, who, logHub(env) ? [['errors', 1]] : [['errors', 1], ['write', 1]]); if (over) return json(over.body, over.status);
  try { await logAdd(env, ERRORS_KEY, 'er', ERR_DAYS * 864e5, ERR_KEEP, clean.map(e => ({ ...e, id: who.id, name: who.name, got: now }))); }
  catch (e) { await unspend(env, who, 'errors'); throw e; }
  return json({ ok: true, n: clean.length });
}


export { ERRORS_KEY, ERR_DAYS, FEEDBACK_KEY, FEEDBACK_MS, INVITE_INDEX, NO_KV, UID_RE, handleErrors, handleFeedback, hubLog, ownerOnly, plainFor, sha256Hex, smallBody, whoIs };
