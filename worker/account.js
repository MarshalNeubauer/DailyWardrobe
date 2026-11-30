/* Daily Wardrobe worker: deleting an account (DELETE /account), the wipe the queue finishes, and what a tester leaves outside their prefix.
   (R1-f, 2026-11-30: moved here unchanged from people.js.) */
import { ERRORS_KEY, ERR_DAYS, FEEDBACK_KEY, FEEDBACK_MS, INVITE_INDEX, NO_KV, hubLog, smallBody } from './people.js';
import { nextUtcDay, utcDay } from './caps.js';
import { hubOf, logHub } from './render.js';
import { PUSH_KEY } from './remind.js';

const NS_RE = /^u:[a-z0-9]{8,24}:$/;
/* a re-issued tester's earlier codes (the list entry's prev): deleted with the tester */
async function dropPrev(env, v) { for (const h of (v && Array.isArray(v.prev) ? v.prev : [])) if (/^[0-9a-f]{64}$/.test(String(h))) await env.WARDROBE.delete(`invite:${h}`); }
/* ---- DELETE /account {confirm:'delete'} -> {ok:true}: everything kept for the caller is deleted, and nothing of anyone else's.
   A tester: every key under u:<id>:, the day's count, the invitation (the code stops working at once) and their feedback.
   The owner: the owner's own key families only (the backup, snap:, render:, ph:, the masters' packed setups blob: and their list
   cm:shared, and job:, jobfail:, jobrun: left by the retired outfit-photo queue until they expire), never u:…, invite:… or the invitation
   list. A Worker may make only so many KV calls per request (1,000 on the free plan: WIPE_NOW, WIPE_PART keep well under it), so a first
   part goes now and the queue finishes the rest ({wipe}); without the queue the answer carries more:true and the same call deletes the
   next part. ---- */
const WIPED_KEY = 'wiped';   // {at}: when the owner last deleted everything (handleAccount)
// (blob: and cm:shared since 2026-11-17, CR-6-10: they stayed behind, and cm:shared then listed render: keys that were gone)
const OWNER_FAMILIES = ['wardrobe:v1', 'snap:', 'render:', 'job:', 'jobfail:', 'jobrun:', 'ph:', 'blob:', 'cm:shared'];
/* KV calls a part of a wipe may make: in the request that asks for it (which also reads the caller and the invitation list) and in one
   queue message. They were 30 and 40, from a belief that a request may make about 50 (that is the cap on outside fetches; KV and the other
   Cloudflare services have 1,000 a request on the free plan, CR-6-04) */
const WIPE_NOW = 300, WIPE_PART = 500;
async function wipeSome(env, ns, budget, st = {}) {   // -> true once nothing is left (st.gone counts the deletions)
  for (const p of ns ? [ns] : OWNER_FAMILIES) {
    for (;;) {
      if (budget < 2) return false;
      const l = await env.WARDROBE.list({ prefix: p, limit: Math.max(1, budget - 1) }); budget--;
      const keys = (l.keys || []).map(k => k.name).filter(n => (ns ? n.startsWith(ns) : !/^(u:|invite|feedback:)/.test(n) && (p.endsWith(':') || n === p || n.startsWith(p + '~')))).slice(0, budget);   // (<key>~<rev>~<i>: a large backup's parts)
      if (!keys.length) break;
      for (const k of keys) { await env.WARDROBE.delete(k); budget--; st.gone = (st.gone || 0) + 1; }
    }
  }
  return true;
}
/* what a tester has outside u:<id>:: their feedback and today's count */
/* a deleted account's reminders: its subscriptions leave push:subs */
async function dropPush(env, ns) {
  const doc = await env.WARDROBE.get(PUSH_KEY, 'json');
  if (doc && Array.isArray(doc.list) && doc.list.some(x => x.ns === ns)) await env.WARDROBE.put(PUSH_KEY, JSON.stringify({ list: doc.list.filter(x => x.ns !== ns) }));
}
async function dropTesterExtras(env, id) {
  await dropPush(env, `u:${id}:`);
  const log = await env.WARDROBE.get(FEEDBACK_KEY, 'json');
  if (log && Array.isArray(log.items) && log.items.some(m => m.id === id)) await env.WARDROBE.put(FEEDBACK_KEY, JSON.stringify({ items: log.items.filter(m => m.id !== id) }), { expirationTtl: FEEDBACK_MS / 1000 });
  const er = await env.WARDROBE.get(ERRORS_KEY, 'json');   // their error reports go with the account too
  if (er && Array.isArray(er.items) && er.items.some(m => m.id === id)) await env.WARDROBE.put(ERRORS_KEY, JSON.stringify({ items: er.items.filter(m => m.id !== id) }), { expirationTtl: ERR_DAYS * 86400 });
  if (logHub(env)) for (const [kind, ms] of /** @type {[string, number][]} */ ([['fb', FEEDBACK_MS], ['er', ERR_DAYS * 864e5]])) await hubLog(env, { op: 'drop', kind, id, days: Math.ceil(ms / 864e5) });   // (and from the logs object)
  const use =`use:${id}:${utcDay()}`; if (await env.WARDROBE.get(use)) await env.WARDROBE.delete(use);
}
async function handleAccount(req, env, json, who) {
  if (!env.WARDROBE) return json(NO_KV, 501);
  const b = await smallBody(req, 2000);
  if (!b || b.confirm !== 'delete') return json({ error: 'confirm', message: 'Deleting needs {"confirm":"delete"}.' }, 400);
  const hub = hubOf(env, who.ns);
  /* (2026-11-16, the audit's W1-10-01: with the day's writes used up the invite was deleted, then the list's write failed, so the app said
     "nothing was deleted", and its retry, the code now unknown, "already deleted": the backup and photos stayed for good.) The list is
     written first: refused, nothing has changed and the code still works. Once the code is gone, a failure in the rest goes to the queue,
     which finishes the wipe later, and the answer is ok: the account is being deleted */
  const st = { gone: 0 };
  if (who.role === 'tester') {
    const index = await env.WARDROBE.get(INVITE_INDEX, 'json');
    if (index && Array.isArray(index.list)) await dropPrev(env, index.list.find(v => v.id === who.id));
    if (index && Array.isArray(index.list) && index.list.some(v => v.id === who.id)) await env.WARDROBE.put(INVITE_INDEX, JSON.stringify({ list: index.list.filter(v => v.id !== who.id) }));
    await env.WARDROBE.delete(`invite:${who.hash}`); st.gone++;   // then: the code stops working
  }
  try {
    if (who.role === 'tester') await dropTesterExtras(env, who.id);
    if (!who.ns) await dropPush(env, '');
    if (hub) try { await hub.fetch(`https://hub/wipe${who.ns ? '?off=1' : ''}`, { method: 'POST' }); } catch (e) { console.log('hub wipe failed', e && e.message); }
    // the owner's: when his data was deleted, kept (one small value, never part of a family wipeSome deletes), so his other connected phones
    // ask before putting their copy back (backup.js syncLiteGet's wiped, sync.js syncWiped; fix round 3, W1-6-01)
    if (!who.ns) try { await env.WARDROBE.put(WIPED_KEY, JSON.stringify({ at: Date.now() })); } catch (e) { console.log('wipe mark not kept', e && e.message); }
    const done = await wipeSome(env, who.ns, WIPE_NOW, st);
    if (!done && env.RENDER_QUEUE) { await env.RENDER_QUEUE.send({ wipe: who.ns || 'owner', n: 1 }); return json({ ok: true }); }
    return json({ ok: true, ...(done ? {} : { more: true }) });
  } catch (e) {
    if (!st.gone || !env.RENDER_QUEUE) throw e;   // nothing deleted yet: the refusal as it is
    console.log('account wipe left to the queue', e && e.message);
    await env.RENDER_QUEUE.send({ wipe: who.ns || 'owner', n: 1 }, { delaySeconds: resetDelay() });
    return json({ ok: true, later: true });
  }
}
/* seconds until a few minutes after the next 00:00 UTC, when KV's daily allowances start again (a queue delay is at most 12 hours) */
const resetDelay = (now = Date.now()) => Math.min(43200, Math.ceil((nextUtcDay(now) - now) / 1000) + 300);
/* the queue finishing a deleted account: {wipe: 'owner' | 'u:<id>:', n}; a part per message until nothing is left */
async function runWipe(msg, env) {
  const w = String(msg.body.wipe), ns = w === 'owner' ? '' : NS_RE.test(w) ? w : null, n = +msg.body.n || 1;
  if (ns !== null && !(await wipeSome(env, ns, WIPE_PART)) && n < 400) await env.RENDER_QUEUE.send({ wipe: w, n: n + 1 });
  msg.ack();
}


export { WIPED_KEY, WIPE_NOW, dropPrev, dropTesterExtras, handleAccount, resetDelay, runWipe, wipeSome };
