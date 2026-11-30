/* Daily Wardrobe worker: invitations (owner only): GET, POST and DELETE /invites.
   (R1-f, 2026-11-30: moved here unchanged from people.js, handleInvites one function per method.) */
import { INVITE_INDEX, NO_KV, ownerOnly, sha256Hex, smallBody } from './people.js';
import { DEFAULT_CAPS, cleanCaps, usedOf, utcDay } from './caps.js';
import { WIPE_NOW, dropPrev, dropTesterExtras, wipeSome } from './account.js';
import { hubOf } from './render.js';

const MAX_INVITES = 30;
/* ---- invitations (owner only). POST /invites {name, caps?} -> {id, code, name}: the code (32 URL-safe characters from 24 random
   bytes) is shown this once; KV keeps invite:<sha256 of the code> = {id, name, caps, created, off}. GET /invites -> {invites, day}
   with today's use, from one index document (invites:index) rather than a KV list. DELETE /invites?id= switches one off: its
   hub refuses AI calls at once, and KV shows the record as off to every other route within about a minute. ---- */
/* an invitation code: 32 URL-safe characters from 24 random bytes */
const newCode = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function handleInvites(req, env, json, who) {
  const no = ownerOnly(who, json); if (no) return no;
  if (!env.WARDROBE) return json(NO_KV, 501);
  const index = (await env.WARDROBE.get(INVITE_INDEX, 'json')) || { list: [] }, list = Array.isArray(index.list) ? index.list : [];
  if (req.method === 'GET') return invitesGet(env, json, list);
  if (req.method === 'POST') return invitesPost(req, env, json, list);
  if (req.method === 'DELETE') return invitesDelete(req, env, json, list);
  return json({ error: 'method not allowed' }, 405);
}
/* GET /invites -> {invites, day} */
async function invitesGet(env, json, list) {
  {
    const day = utcDay();
    const invites = await Promise.all(list.map(async v => ({ id: v.id, name: v.name, caps: { ...DEFAULT_CAPS, ...cleanCaps(v.caps) }, created: v.created, off: !!v.off,
      used: v.off ? Object.fromEntries(Object.keys(DEFAULT_CAPS).map(k => [k, 0])) : await usedOf(env, v.id, day) })));
    return json({ invites, day });
  }
}
/* POST /invites {name, caps?} | {reissue: id} */
async function invitesPost(req, env, json, list) {
  {
    const b = await smallBody(req, 4000);
    // {reissue: id} (fix round 3, the owner's decision 1): a new code for the same account, for a tester who lost the link. The new code's
    // record is the old one's (same id, so the same u:<id>: backup, caps and first week); the old code's record becomes {replaced}, refused
    // with its own sentence; the list entry follows the new hash and keeps the old ones (prev) so deleting the tester removes them too.
    // Codes are still stored only as fingerprints: the list's hash is the owner's way to the account. 3 KV writes, on the owner's tap only
    if (b && b.reissue != null) {
      const v = list.find(x => x.id === String(b.reissue));
      if (!v) return json({ error: 'no such invitation', message: 'That invitation isn’t on the list any more.' }, 404);
      if (v.off) return json({ error: 'off', message: 'That invitation is switched off. Make a new invitation instead.' }, 400);
      const rec = (await env.WARDROBE.get(`invite:${v.hash}`, 'json')) || { id: v.id, name: v.name, caps: v.caps || null, created: v.created, off: false };
      if (rec.off || rec.replaced || rec.id !== v.id) return json({ error: 'off', message: 'That invitation is switched off. Make a new invitation instead.' }, 400);
      const code = newCode(), hash = await sha256Hex(code);
      await env.WARDROBE.put(`invite:${hash}`, JSON.stringify({ ...rec, reissued: Date.now() }));
      await env.WARDROBE.put(`invite:${v.hash}`, JSON.stringify({ replaced: true, at: Date.now() }));   // (no id or name: nothing to read from it)
      await env.WARDROBE.put(INVITE_INDEX, JSON.stringify({ list: list.map(x => (x.id === v.id ? { ...x, hash, prev: [...(Array.isArray(x.prev) ? x.prev : []), v.hash].slice(-20) } : x)) }));
      return json({ id: v.id, code, name: v.name, reissued: true });
    }
    const name =String(b && b.name || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!name) return json({ error: 'name', message: 'Give the tester a name.' }, 400);
    if (list.filter(v => !v.off).length >= MAX_INVITES) return json({ error: 'full', message: `There are already ${MAX_INVITES} invitations. Revoke one first.` }, 400);
    const id = [...crypto.getRandomValues(new Uint8Array(10))].map(x => 'abcdefghijklmnopqrstuvwxyz0123456789'[x % 36]).join('');
    const code = newCode();
    const hash = await sha256Hex(code), caps = cleanCaps(b.caps), rec = { id, name, caps: Object.keys(caps).length ? caps : null, created: Date.now(), off: false };
    await env.WARDROBE.put(`invite:${hash}`, JSON.stringify(rec));
    await env.WARDROBE.put(INVITE_INDEX, JSON.stringify({ list: [...list, { ...rec, hash }] }));
    return json({ id, code, name });
  }
}
/* DELETE /invites?id=[&purge=1] */
async function invitesDelete(req, env, json, list) {
  {
    // ?purge=1 also deletes everything the tester stored (backup, photos, feedback, counts) and takes them off the list;
    // the code stays refused ("switched off")
    const q = new URL(req.url).searchParams, id = q.get('id') || '', v = list.find(x => x.id === id), purge = q.get('purge') === '1';
    if (!v) return json({ error: 'no such invitation' }, 404);
    v.off = true;
    // the record first, the hub after it (W1-10-02: with the day's writes used up the hub was told "off" and the record's write then failed:
    // readings refused, backups still taken, the owner's list still "active" for good); refused here, nothing has changed
    const rec = (await env.WARDROBE.get(`invite:${v.hash}`, 'json')) || { id: v.id, name: v.name, caps: v.caps || null, created: v.created };
    await env.WARDROBE.put(`invite:${v.hash}`, JSON.stringify({ ...rec, off: true }));
    const hub = hubOf(env, `u:${v.id}:`);
    if (hub) try { await hub.fetch(purge ? 'https://hub/wipe?off=1' : 'https://hub/off', { method: 'POST' }); } catch (e) { console.log('hub off failed', e && e.message); }
    await env.WARDROBE.put(INVITE_INDEX, JSON.stringify({ list: purge ? list.filter(x => x.id !== v.id) : list }));
    if (!purge) return json({ ok: true });
    await dropPrev(env, v);
    await dropTesterExtras(env, v.id);
    const ns = `u:${v.id}:`, done = await wipeSome(env, ns, WIPE_NOW);
    if (!done && env.RENDER_QUEUE) { await env.RENDER_QUEUE.send({ wipe: ns, n: 1 }); return json({ ok: true, purged: true }); }
    return json({ ok: true, purged: done, ...(done ? {} : { more: true }) });
  }
}


export { handleInvites };
