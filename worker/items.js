/* Daily Wardrobe worker: item pictures: a product photo of one accessory, made from a short description.
   (An ES module of worker.js, the entry; split out of it on 2026-11-14.) */
import { renderId, renderTtl } from './records.js';
import { spendEach, unspend } from './people.js';

/* an item's own photo (a data URL) as a Blob for OpenAI's image edit, or null (R1-d, 2026-11-30: dataUrlToBlob and OPENAI_MS moved here from
   render.js, which imports this file; only this file used them) */
function dataUrlToBlob(u) {
  const m = String(u || '').match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/s);
  if (!m) return null;
  const bin = atob(m[2]), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: m[1] });
}
/* the time an item picture may take at OpenAI */
const OPENAI_MS = 300000;
/* POST /render {mode:'item', item, key, ref?} -> a product photo of one accessory (shoes, belt, socks...), made from a short
   description with OpenAI's image generation (or an edit of the item's own photo, ref), kept in KV as render:<key> */
/* every item, socks included, on the same light warm-grey backdrop so the tiles match (a 'bg' from an older app is ignored) */
const ITEM_BG = () => 'Plain light warm-grey seamless background, not white';
const ITEM_PROMPT = item => `Studio product photograph of ${item}. ${ITEM_BG()}, soft even daylight,
the whole item centred and in frame, true-to-life colour and leather or fabric texture, sharp focus, catalogue style.
No person, no props, no text, no logos, no watermark.`;
const ITEM_REF_PROMPT = item => `Studio product photograph of the exact item in the reference photo: ${item}.
Recreate it faithfully, detail for detail: the same case or shape, proportions, materials and finish, the same dial or face layout,
markings, numerals, hands and printing, the same bracelet, strap or links. Do not redesign, simplify or add anything.
Show it on its own, off the wrist: ${ITEM_BG().replace(/^P/, 'p')}, soft even daylight, centred and in frame, sharp focus,
catalogue style. No hands, no person, no props, no added text or watermark.`;
/* KV's daily writes used up (Cloudflare's free plan: 1,000 a day, reset 00:00 UTC). A picture made then could not be kept, so once a
   write has been refused this isolate makes no more until the reset (kvFullUntil; worker.js calls noteKvFull for any route's refused
   write too; another isolate may still try one, and an isolate lasts minutes to hours): the audit of 2026-11-14 saw a batch of 5 pictures each paid for and then thrown away */
const kvFullUntil = new WeakMap();   // per KV binding (as records.js keeps cm:shared), so each test's mocked KV starts afresh
const nextUtcDay = () => { const d = new Date(); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1); };
const noteKvFull = env => { if (env && env.WARDROBE) kvFullUntil.set(env.WARDROBE, nextUtcDay()); };
const kvIsFull = env => !!(env && env.WARDROBE) && Date.now() < (kvFullUntil.get(env.WARDROBE) || 0);
const kvLimit = e => /limit exceeded/i.test(String(e && e.message || e));
const ITEM_FULL = 'Today’s saves on the server are used up, so no item pictures can be made until the daily reset (00:00 UTC).';
const ITEM_LOCAL = 'Today’s saves on the server are used up: the last picture is kept on this phone only, and no more are made until the daily reset (00:00 UTC).';
async function renderItem(body, env, json, who) {
  const ns = who.ns;
  const item = String(body.item || '').replace(/\s+/g, ' ').trim().slice(0, 1500);
  if (!item) return json({ error: 'no item description' }, 400);
  // the key it is kept under and the item's own photo checked before anything is counted or paid (CR-6-06: a bad photo threw after the
  // counts were taken; a missing key made a picture that was never stored)
  const id = renderId(body);
  if (!id) return json({ error: 'bad key', message: 'That item picture has no place to be kept. Update the app and try again.' }, 400);
  let ref; try { ref = dataUrlToBlob(body.ref); } catch { return json({ error: 'bad photo', message: 'The item’s photo couldn’t be read. Try another photo.' }, 400); }
  if (kvIsFull(env)) return json({ error: 'kv-limit', what: 'write', message: ITEM_FULL }, 429);   // before paying
  const over = await spendEach(env, who, [['item', 1], ['write', 1]]); if (over) return json(over.body, over.status);
  const r = await itemPhoto({ item, ref }, env);
  if (!r.ok) { await unspend(env, who, 'item'); await unspend(env, who, 'write'); return json({ error: r.error }, r.status); }
  // the picture is paid for now: if the server can't keep it, the phone gets it anyway (stored:false) and keeps it, and nothing was
  // written, so the write count goes back; the item count stays (the picture exists, on that phone)
  if (env.WARDROBE) {
    try { await env.WARDROBE.put(`${ns}render:${id}`, JSON.stringify(r.rec), renderTtl(id)); }
    catch (e) {
      if (!kvLimit(e)) throw e;
      noteKvFull(env); console.log('item picture made but not kept: KV writes used up');
      await unspend(env, who, 'write');
      return json({ image: r.rec.img, model: r.rec.model, stored: false, message: ITEM_LOCAL });
    }
  }
  return json({ image: r.rec.img, model: r.rec.model });
}
/* one product picture: from the item's own photo (ref, a Blob, already decoded) by image edit when there is one, otherwise from the
   description */
async function itemPhoto({ item, ref }, env) {
  const model = env.OPENAI_IMAGE_MODEL || 'gpt-image-2';
  let r;
  try {
    if (ref) {
      // a photo of the actual item: edit from it so the picture is that item, not a lookalike
      const form = new FormData();
      form.append('model', model); form.append('prompt', ITEM_REF_PROMPT(item)); form.append('image[]', ref, `item.${ref.type.split('/')[1]}`);
      form.append('size', '1024x1024'); form.append('quality', env.OPENAI_IMAGE_QUALITY || 'high'); form.append('output_format', 'jpeg'); form.append('n', '1');
      if (/^gpt-image-1/.test(model)) form.append('input_fidelity', 'high');
      r = await fetch('https://api.openai.com/v1/images/edits', { method: 'POST', headers: { authorization: `Bearer ${env.OPENAI_API_KEY}` }, body: form, signal: AbortSignal.timeout(OPENAI_MS) });
    } else {
      r = await fetch('https://api.openai.com/v1/images/generations', { method: 'POST', headers: { authorization: `Bearer ${env.OPENAI_API_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model, prompt: ITEM_PROMPT(item), size: '1024x1024', quality: env.OPENAI_IMAGE_QUALITY || 'medium', output_format: 'jpeg', n: 1 }), signal: AbortSignal.timeout(OPENAI_MS) });
    }
  } catch (e) { return { ok: false, status: 502, retry: true, error: (e && e.name === 'TimeoutError' ? 'OpenAI took over 5 minutes' : 'Could not reach the OpenAI API: ' + String(e && e.message)) }; }
  const out = await r.json().catch(() => null);
  if (!r.ok) { const msg = out && out.error && out.error.message || `HTTP ${r.status}`; return { ok: false, status: 502, retry: r.status === 429 && !/quota|billing/i.test(msg) || r.status >= 500, error: `OpenAI: ${msg}` }; }
  const b64 = out && out.data && out.data[0] && out.data[0].b64_json;
  if (!b64) return { ok: false, status: 502, retry: true, error: 'OpenAI returned no image' };
  console.log(`item picture by ${model}: ${item.slice(0, 120)}`);
  return { ok: true, rec: { sig: 'item|' + item, img: `data:image/jpeg;base64,${b64}`, model, t: Date.now() } };
}

export { kvLimit, renderItem, noteKvFull };
