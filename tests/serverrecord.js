// Recorded requests for the server (R1, 2026-11-30): one fixed set of requests through worker.js in Node, with a KV in memory, a
// RenderHub per name, a queue, Workers AI and every outside host (Claude, OpenAI, calendars, Google's holidays, photo links, push)
// stood in for. Every answer (status, headers, body), every KV, Durable Object, queue and outside call (key, value, order) and every
// log line is written to a trace. The clock, Math.random and crypto.getRandomValues are fixed, so the trace of the same worker is the
// same on every run: tests/serverrecord.test.js compares it with tests/fixtures/server-record.json, recorded from main's worker.
// A refactor of the server that changes no behavior must leave the trace byte for byte the same.
//   node tests/serverrecord.js                 the trace of this checkout's worker, printed
//   node tests/serverrecord.js --root <dir>    of another checkout's worker (main's, to compare)
//   node tests/serverrecord.js --out <file>    written to a file
//   node tests/serverrecord.js --write         recorded again into the fixture (only for a deliberate change of behavior)
// Run it in a process of its own: it replaces Date, fetch, Math.random, crypto.getRandomValues and console.log for good.
'use strict';
const path = require('path'), fs = require('fs'), nodeCrypto = require('crypto'), { pathToFileURL } = require('url');
const FIXTURE = path.join(__dirname, 'fixtures', 'server-record.json');

async function record(root) {
  const T = [];
  const rec = o => { T.push(JSON.stringify(o)); };
  const enc = s => new TextEncoder().encode(s), dec = b => new TextDecoder().decode(b);
  const sha = b => nodeCrypto.createHash('sha256').update(b).digest('hex').slice(0, 16);
  const dig = v => v == null ? v : typeof v === 'string' ? (v.length <= 200 ? v : `<${v.length} ch ${sha(v)}>`) : `<${v.length} B ${sha(Buffer.from(v))}>`;
  const digB = b => { const s = dec(b); return b.length <= 200 && !s.includes('ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¯ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¿ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â½') ? s : `<${b.length} B ${sha(Buffer.from(b))}>`; };

  // ---- the fixed clock, random numbers and log
  const RealDate = Date; let NOW = RealDate.parse('2026-12-01T09:00:00.000Z');
  class FakeDate extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } }
  globalThis.Date = /** @type {any} */ (FakeDate);
  const at = iso => { const t = RealDate.parse(iso); if (t < NOW) throw new Error('the clock only goes forward: ' + iso); NOW = t; };
  let seed = 20261130;
  const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  Math.random = rnd;
  Object.defineProperty(globalThis.crypto, 'getRandomValues', { configurable: true, writable: true,
    value: a => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < b.length; i++) b[i] = Math.floor(rnd() * 256); return a; } });
  // (Node's own warnings, '(node:<pid>) …', come through console.error too, on Linux after the import: not the worker's)
  const logLine = (...a) => {
    const t = a.map(x => typeof x === 'string' ? x : x instanceof Error ? String(x.stack || x.message) : JSON.stringify(x)).join(' ').replace(/\n\s+at [^\n]*/g, '');
    if (!/^\(node:\d+\) |\[MODULE_TYPELESS_PACKAGE_JSON\]/.test(t)) rec({ log: t });
  };

  // ---- the outside world, stood in for. plan.<host>: what the next calls answer (else the default)
  const plan = { anthropic: [], openai: [], ai: [] };
  let curCtl = null;
  const ANSWER = { type: 'tie', primaryColor: 'navy', secondaryColor: null, tertiaryColor: null, pattern: 'solid', confidence: { type: 'high', primaryColor: 'high', pattern: 'high' },
    newColor: { name: 'deep navy', why: 'darker than navy' }, newPattern: null, clothBox: { x: 100, y: 120, w: 500, h: 600 }, accents: ['red', 'navy', 'gold', 'zzz'], toeColor: 'red',
    weave: { layout: 'stripe', direction: 'vertical', repeatsAcross: 30, colours: [{ name: 'navy', hex: '#112233', width: 'wide' }], crossing: 'plain', description: 'a <b>stripe</b>' },
    material: { key: 'wool', confidence: 'high', why: 'x' },
    items: [{ type: 'shirt', primaryColor: 'white', pattern: 'solid', confidence: 'high', accents: [], box: { x: 600, y: 1, w: 300, h: 900 } }, { type: 'tie', primaryColor: 'navy', pattern: 'solid', confidence: 'medium', accents: ['red'], box: { x: 1, y: 1, w: 100, h: 100 } }],
    layout: 'stripe', across: { bands: [{ role: 'ground', name: 'navy', hex: '#112233', widthPct: 60 }, { role: 'line', name: 'white', hex: '#FFFFFF', widthPct: 40 }, { role: 'line', name: 'x', hex: 'bad', widthPct: 5 }] }, along: null, stripeDirection: 'vertical', repeatsInCloseup: 4, repeatsAcrossItem: 20,
    kind: 'colour', hex: '#1a2b3c', existing: 'navy', plansAs: 'navy', name: 'navy', why: 'x', match: 'existing', dial: 'black', buckle: 'silver' };
  const claudeOk = (o = ANSWER, extra = {}) => ({ status: 200, body: { model: 'stand-in', stop_reason: 'end_turn', usage: { input_tokens: 10, output_tokens: 5 }, content: [{ type: 'text', text: typeof o === 'string' ? o : JSON.stringify(o) }], ...extra } });
  const ICS = d => 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:a\r\nDTSTART;VALUE=DATE:' + d + '\r\nDTEND;VALUE=DATE:' + (+d + 1) + '\r\nSUMMARY:Gala\r\nDESCRIPTION:Public holiday\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:b\r\nDTSTART:20261205T090000Z\r\nDTEND:20261205T100000Z\r\nSUMMARY:Board meeting\r\nLOCATION:Office\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n';
  const bodyOf = async b => {
    if (b == null) return null;
    if (typeof b === 'string') return dig(b);
    if (b instanceof FormData) { const o = []; for (const [k, v] of b) o.push(typeof v === 'string' ? [k, dig(v)] : [k, v.name, v.type, v.size, sha(Buffer.from(await v.arrayBuffer()))]); return JSON.stringify(o); }
    if (b instanceof ArrayBuffer || ArrayBuffer.isView(b)) return digB(new Uint8Array(b instanceof ArrayBuffer ? b : b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)));
    return '<' + Object.prototype.toString.call(b) + '>';
  };
  const R = (body, status = 200, headers = {}) => new Response(body, { status, headers });
  globalThis.fetch = async (u, init = {}) => {
    const url = new URL(typeof u === 'string' ? u : u instanceof URL ? u.href : u.url), method = init.method || 'GET';
    const h = Object.fromEntries([...new Headers(init.headers || {})]);
    if (h.authorization && /^vapid t=/.test(h.authorization)) h.authorization = h.authorization.replace(/^(vapid t=[^.]+\.[^.]+\.)[^,]+/, '$1<sig>');   // (ECDSA signs with a random nonce)
    rec({ out: method + ' ' + url.href, h, b: await bodyOf(init.body), redirect: init.redirect || null });
    const host = url.hostname, p = url.pathname;
    if (host === 'api.anthropic.com') {
      const n = plan.anthropic.length ? plan.anthropic.shift() : claudeOk();
      if (n.throw) { if (n.throw === 'abort') { curCtl.abort(); const e = new Error('This operation was aborted'); e.name = 'AbortError'; throw e; } const e = new Error(n.msg || 'fetch failed'); e.name = n.throw; throw e; }
      return R(typeof n.body === 'string' ? n.body : JSON.stringify(n.body), n.status, n.headers || { 'content-type': 'application/json' });
    }
    if (host === 'api.openai.com') {
      const n = plan.openai.length ? plan.openai.shift() : { status: 200, body: { data: [{ b64_json: 'QUFB'.repeat(10) }] } };
      if (n.throw) { const e = new Error(n.msg || 'fetch failed'); e.name = n.throw; throw e; }
      return R(JSON.stringify(n.body), n.status, { 'content-type': 'application/json' });
    }
    if (host === 'cal.example.org') {
      if (p === '/a.ics') return R(ICS('20261210'), 200, { 'content-type': 'text/calendar', etag: '"v1"', 'last-modified': 'Tue, 01 Dec 2026 08:00:00 GMT' });
      if (p === '/etag.ics') return h['if-none-match'] === '"v1"' ? R(null, 304) : R(ICS('20261211'), 200, { 'content-type': 'text/calendar', etag: '"v1"' });
      if (p === '/notcal') return R('<html>not a calendar</html>', 200, { 'content-type': 'text/html' });
      if (p === '/gone.ics') return R('no', 404);
      if (p === '/broken.ics') return R('oops', 500);
      if (p === '/redir.ics') return R(null, 302, { location: '/a.ics' });
      if (p === '/private.ics') return R(null, 302, { location: 'https://intranet.local/x.ics' });
      if (p === '/dead.ics') throw new TypeError('fetch failed');
    }
    if (host === 'calendar.google.com') {
      const id = decodeURIComponent(p);
      if (/en\.nl\.official/.test(id)) return R(ICS('20261225'), 200, { 'content-type': 'text/calendar' });
      if (/en\.de\.official/.test(id)) return R('none', 404);
      if (/en\.de#/.test(id)) return R(ICS('20261226'), 200, { 'content-type': 'text/calendar' });
      if (/en\.fr/.test(id)) throw new TypeError('fetch failed');
      if (/en\.be/.test(id)) return R(ICS('20261225') + 'X'.repeat(3e6), 200, { 'content-type': 'text/calendar' });   // (over 2 MB: not a holiday list)
      return R('none', 404);
    }
    if (host === 'photos.example.org') {
      if (p === '/a.png') return R(new Uint8Array([137, 80, 78, 71, 1, 2, 3]), 200, { 'content-type': 'image/png' });
      if (p === '/page.html') return R('<html><head><meta property="og:image" content="/og.jpg"></head></html>', 200, { 'content-type': 'text/html; charset=utf-8' });
      if (p === '/page2.html') return R('<html><head><meta content="https://10.0.0.1/x.jpg" name="twitter:image"></head></html>', 200, { 'content-type': 'text/html' });
      if (p === '/nometa.html') return R('<html>none</html>', 200, { 'content-type': 'text/html' });
      if (p === '/og.jpg') return R(new Uint8Array([255, 216, 255, 1]), 200, { 'content-type': 'image/jpeg' });
      if (p === '/redir') return R(null, 301, { location: '/a.png' });
      if (p === '/private') return R(null, 302, { location: 'http://localhost/x.png' });
      if (p === '/missing.png') return R('no', 404);
      if (p === '/x.svg') return R('<svg/>', 200, { 'content-type': 'image/svg+xml' });
      if (p === '/big.png') return R('x', 200, { 'content-type': 'image/png', 'content-length': '20000000' });
      if (p === '/dead.png') throw new TypeError('fetch failed: getaddrinfo ENOTFOUND');
    }
    if (host === 'push.example.org') return R(null, p.startsWith('/gone') ? 410 : 201);
    throw new Error('stand-in: refused outside host ' + host);
  };

  // ---- KV in memory: values as bytes, metadata, expiry by the fixed clock. kvFail.<op>(key) -> an error message to throw, or null
  const store = new Map(), kvFail = { put: null, del: null };
  const tOf = t => typeof t === 'object' && t ? t.type : t;
  const inBytes = async v => { if (typeof v === 'string') return enc(v); if (v instanceof ArrayBuffer) return new Uint8Array(v.slice(0)); if (ArrayBuffer.isView(v)) return new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength));
    if (v && typeof v.getReader === 'function') return new Uint8Array(await new Response(v).arrayBuffer()); throw new TypeError('KV put: a value of an unknown kind'); };
  const outOf = (b, t) => { t = t || 'text'; if (t === 'text') return dec(b); if (t === 'json') return JSON.parse(dec(b)); if (t === 'arrayBuffer') return b.slice().buffer; if (t === 'stream') return new Response(b.slice()).body; throw new TypeError('KV get: type ' + t); };
  const live = k => { const e = store.get(k); if (e && e.exp && e.exp <= NOW / 1000) { store.delete(k); return null; } return e || null; };
  const seed1 = (k, v, m = null, ttl = 0) => store.set(k, { b: typeof v === 'string' ? enc(v) : v, m, exp: ttl ? Math.floor(NOW / 1000) + ttl : null });   // (the test's own setup: not recorded)
  const KV = {
    get: async (k, t) => { rec({ kv: 'get', k, t: tOf(t) || null }); const e = live(k); return e ? outOf(e.b, tOf(t)) : null; },
    getWithMetadata: async (k, t) => { rec({ kv: 'getm', k, t: tOf(t) || null }); const e = live(k); return { value: e ? outOf(e.b, tOf(t)) : null, metadata: e && e.m != null ? JSON.parse(JSON.stringify(e.m)) : null, cacheStatus: null }; },
    put: async (k, v, o) => {
      const b = await inBytes(v); rec({ kv: 'put', k, v: digB(b), o: o ? JSON.stringify(o) : null });
      const m = kvFail.put && kvFail.put(k); if (m) throw new Error(m);
      store.set(k, { b, m: o && o.metadata != null ? JSON.parse(JSON.stringify(o.metadata)) : null, exp: o && o.expirationTtl ? Math.floor(NOW / 1000) + o.expirationTtl : o && o.expiration ? o.expiration : null });
    },
    delete: async k => { rec({ kv: 'del', k }); const m = kvFail.del && kvFail.del(k); if (m) throw new Error(m); store.delete(k); },
    list: async (o = {}) => {
      rec({ kv: 'list', o: JSON.stringify(o) });
      const prefix = o.prefix || '', limit = o.limit || 1000, from = +(o.cursor || 0);
      const all = [...store.keys()].filter(k => k.startsWith(prefix) && live(k)).sort(), page = all.slice(from, from + limit), done = from + limit >= all.length;
      return { keys: page.map(name => { const e = store.get(name); return { name, ...(e.exp ? { expiration: e.exp } : {}), ...(e.m != null ? { metadata: JSON.parse(JSON.stringify(e.m)) } : {}) }; }), list_complete: done, ...(done ? {} : { cursor: String(from + limit) }), cacheStatus: null };
    },
  };

  const mod = await import(pathToFileURL(path.join(root, 'worker.js')).href), worker = mod.default;
  console.log = logLine; console.warn = logLine; console.error = logLine;   // (after the import: Node's own warnings about loading are not the worker's)
  // ---- a RenderHub per name (its storage recorded), a queue, Workers AI
  const hubs = new Map(); let hubDown = false;
  const hubObj = n => {
    if (!hubs.has(n)) {
      const st = new Map();
      const storage = { get: async k => { rec({ ds: n, op: 'get', k }); return st.has(k) ? structuredClone(st.get(k)) : undefined; },
        put: async (k, v) => { rec({ ds: n, op: 'put', k, v: dig(JSON.stringify(v)) }); st.set(k, structuredClone(v)); },
        delete: async k => { rec({ ds: n, op: 'del', k }); return st.delete(k); },
        deleteAll: async () => { rec({ ds: n, op: 'delAll' }); st.clear(); } };
      hubs.set(n, new mod.RenderHub({ storage }, {}));
    }
    return hubs.get(n);
  };
  const HUB = { idFromName: x => x, get: id => ({ fetch: async (u, init) => {
    const q = new Request(u, init), b = q.method === 'GET' || q.method === 'HEAD' ? '' : await q.clone().text();
    rec({ hub: id, m: q.method, u: q.url, b: dig(b) });
    if (hubDown) throw new Error('stand-in: the Durable Object is unreachable');
    const res = await hubObj(id).fetch(q);
    rec({ hubres: res.status, b: dig(await res.clone().text()) });
    return res;
  } }) };
  let queueFail = null;
  const sentQ = [];   // (what was sent, for the cron's messages: delivered after the run, cron() below)
  const QUEUE = { send: async (b, o) => { rec({ q: 'send', b: JSON.stringify(b), o: o ? JSON.stringify(o) : null }); if (queueFail) throw new Error(queueFail); sentQ.push(b); } };
  const AI = { run: async (model, input) => {
    rec({ ai: model, input: dig(JSON.stringify(input)) });
    const n = plan.ai.length ? plan.ai.shift() : { response: '{"type":"pants","primaryColor":"navy","pattern":"solid","trouserKind":"chinos"}' };
    if (n.throw) throw new Error(n.throw);
    return n;
  } };

  // ---- the worker's environments (one KV and one set of hubs for all of them)
  const VAPID = { VAPID_PUBLIC_KEY: 'BLzTMavoCLdA8J14LsDjaUDk63CE054zrm0pHs67HLr-GLXVmz6ueM-zyLpHOgheWiNyutyY-g0rbr69AOk3pCI', VAPID_PRIVATE_KEY: '5Il2U6IQOzEoJhJj5euxLle88drKr5Pxk83RAQW-43Q', VAPID_SUBJECT: 'https://app.test' };
  const OWN = 'own-token-own-token-own-token-1';
  const E = {};
  E.main = { APP_TOKEN: OWN, ANTHROPIC_API_KEY: 'stand-in', OPENAI_API_KEY: 'stand-in', CLAUDE_RETRY_MS: '0', WARDROBE: KV, RENDER_QUEUE: QUEUE, RENDER_HUB: HUB, ...VAPID };
  E.ai = { APP_TOKEN: OWN, AI, WARDROBE: KV, RENDER_HUB: HUB };
  E.bare = { APP_TOKEN: OWN, WARDROBE: KV, RENDER_HUB: HUB };
  E.unset = { WARDROBE: KV, RENDER_HUB: HUB, ANTHROPIC_API_KEY: 'stand-in' };
  E.nokv = { APP_TOKEN: OWN, ANTHROPIC_API_KEY: 'stand-in', CLAUDE_RETRY_MS: '0' };
  E.origin = { ...E.main, ALLOWED_ORIGIN: 'https://app.test, https://b.test' };
  E.origin1 = { ...E.main, ALLOWED_ORIGIN: 'https://app.test' };
  E.nohub = { APP_TOKEN: OWN, ANTHROPIC_API_KEY: 'stand-in', OPENAI_API_KEY: 'stand-in', CLAUDE_RETRY_MS: '0', WARDROBE: KV, ...VAPID };
  E.total = { ...E.main, TESTER_DAILY_TOTAL: '{"tag":1,"write":2,"describe":0,"list":"x"}' };
  E.models = { ...E.main, CLAUDE_MODEL: 'claude-haiku-5-5', CLAUDE_DESCRIBE_MODEL: 'claude-haiku-5-5', OPENAI_IMAGE_MODEL: 'gpt-image-1', OPENAI_IMAGE_QUALITY: 'low' };

  // ---- one request: recorded with its answer
  const who = {};   // label -> token
  async function call(envName, as, method, p, body, headers = {}) {
    NOW += 1000;
    const tok = as == null ? null : who[as] != null ? who[as] : as;
    const ctl = new AbortController(); curCtl = ctl;
    const h = { origin: 'https://app.test', ...(tok != null ? { 'x-app-token': tok } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers };
    const init = { method, headers: h, signal: ctl.signal };
    if (body !== undefined) init.body = typeof body === 'string' || body instanceof Uint8Array ? body : JSON.stringify(body);
    rec({ req: method + ' /' + p, env: envName, as: as == null ? null : who[as] != null ? as : 'token:' + dig(String(as)), h: JSON.stringify(headers), b: await bodyOf(init.body) });
    let res;
    try { res = await worker.fetch(new Request('https://w.test/' + p, init), E[envName]); } catch (e) { rec({ threw: String(e && e.message) }); return { s: 0 }; }
    let bytes; try { bytes = new Uint8Array(await res.arrayBuffer()); } catch (e) { bytes = null; rec({ bodyError: String(e && e.message) }); }
    const t = bytes ? dec(bytes) : '';
    rec({ res: res.status, h: Object.fromEntries([...res.headers]), b: bytes ? (bytes.length <= 2000 && !t.includes('ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Â ÃƒÂ¢Ã¢â€šÂ¬Ã¢â€žÂ¢ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¯ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¿ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã†â€™ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â½') ? t : `<${bytes.length} B ${sha(Buffer.from(bytes))}>`) : null });
    let j = null; try { j = JSON.parse(t); } catch { }
    return { s: res.status, j, t, h: res.headers };
  }
  const step = s => rec({ step: s });
  async function cron(envName, iso) {
    at(iso); rec({ cron: iso, env: envName });
    const ctx = { p: [], waitUntil(p) { this.p.push(p); } };
    sentQ.length = 0;
    try { await worker.scheduled({ scheduledTime: NOW }, E[envName], ctx); const r = await Promise.allSettled(ctx.p); rec({ cronDone: r.map(x => x.status === 'fulfilled' ? dig(JSON.stringify(x.value === undefined ? null : x.value)) : 'rejected ' + String(x.reason && x.reason.message)) }); }
    catch (e) { rec({ threw: String(e && e.message) }); }
    // the nightly clean-up's messages, one person each (R1-h), delivered as the consumer takes them: one message an invocation
    for (const b of sentQ.splice(0)) if (b && b.gc != null) await queue(envName, [b]);
  }
  async function queue(envName, bodies) {
    NOW += 1000; rec({ queue: bodies.map(b => JSON.stringify(b)), env: envName });
    const messages = bodies.map((body, i) => ({ body, ack: () => rec({ msg: i, ack: true }), retry: o => rec({ msg: i, retry: JSON.stringify(o || null) }) }));
    try { await worker.queue({ messages }, E[envName]); } catch (e) { rec({ threw: String(e && e.message) }); }
  }

  // ---- data
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNoaGgAAAMEAYFL09IQAAAAAElFTkSuQmCC';
  const pic = c => 'data:image/jpeg;base64,' + c.repeat(20000);
  const phHash = s => nodeCrypto.createHash('sha256').update(s).digest('hex').slice(0, 20);
  let n = 0;
  const item = (x = {}) => ({ id: 'i' + (++n), type: 'tie', primaryColor: 'navy', pattern: 'solid', added: NOW - 5000, updated: NOW - 5000 + n, ...x });
  const day = () => new RealDate(NOW).toISOString().slice(0, 10);

  // ================= the requests =================
  step('invitations made');
  let r = await call('main', OWN, 'POST', 'invites', { name: 'Tess' }); who.tess = r.j.code; const tessId = r.j.id;
  r = await call('main', OWN, 'POST', 'invites', { name: ' Uma <x>\n', caps: { tag: 1, pattern: 1, item: 1, describe: 1, write: 5 } }); who.uma = r.j.code;
  r = await call('main', OWN, 'POST', 'invites', { name: 'Ray' }); who.ray = r.j.code; const rayId = r.j.id;
  r = await call('main', OWN, 'POST', 'invites', { name: 'Sam' }); who.sam = r.j.code; const samId = r.j.id;
  r = await call('main', OWN, 'POST', 'invites', { name: 'Vic' }); who.vic = r.j.code; const vicId = r.j.id;
  r = await call('main', OWN, 'POST', 'invites', { name: 'Xan' }); who.xan = r.j.code; const xanId = r.j.id;
  r = await call('main', OWN, 'POST', 'invites', { name: 'Zed' }); who.zed = r.j.code; const zedId = r.j.id;
  await call('main', OWN, 'POST', 'invites', {});
  await call('main', OWN, 'POST', 'invites', 'not json');
  await call('main', OWN, 'POST', 'invites', 'x'.repeat(5000));
  await call('main', 'tess', 'POST', 'invites', { name: 'Eve' });
  await call('main', 'tess', 'GET', 'invites');
  await call('main', 'tess', 'DELETE', 'invites?id=' + tessId);
  await call('main', OWN, 'GET', 'invites');
  await call('main', OWN, 'PUT', 'invites', {});

  step('who is calling');
  await call('main', null, 'GET', 'me');
  await call('main', '', 'GET', 'me');
  await call('main', 'x'.repeat(32), 'GET', 'me');
  await call('main', 'short-wrong', 'GET', 'me');
  await call('main', 'bad token with spaces and more than 24 chars', 'GET', 'me');
  for (const a of [OWN, 'tess', 'uma']) await call('main', a, 'GET', 'me');
  await call('unset', OWN, 'GET', 'me');
  await call('unset', OWN, 'POST', '', { image: PNG });
  await call('unset', OWN, 'GET', 'sync');
  await call('unset', OWN, 'GET', 'fetch?url=x');
  await call('unset', OWN, 'GET', 'render?key=c1111111111111111');
  await call('nokv', OWN, 'GET', 'me');
  await call('nokv', 'tess', 'GET', 'me');
  await call('nokv', OWN, 'GET', 'sync');
  await call('nokv', OWN, 'POST', 'feedback', { text: 'hi' });
  await call('nokv', OWN, 'GET', 'invites');
  await call('nokv', OWN, 'PUT', 'render', { key: 'c1111111111111111', rec: { img: PNG } });
  await call('nokv', OWN, 'GET', 'render?key=c1111111111111111');
  await call('nokv', OWN, 'GET', 'blob?key=c1111111111111111');
  await call('nokv', OWN, 'GET', 'cm-shared');
  await call('nokv', OWN, 'POST', 'errors', { errs: [{ m: 'x' }] });
  await call('nokv', OWN, 'DELETE', 'account', { confirm: 'delete' });
  await call('nokv', OWN, 'POST', 'push', { endpoint: 'https://push.example.org/a' });
  await call('main', OWN, 'OPTIONS', 'sync');
  await call('origin', OWN, 'OPTIONS', 'sync', undefined, { origin: 'https://b.test' });
  await call('origin', OWN, 'GET', 'me', undefined, { origin: 'https://b.test' });
  await call('origin', OWN, 'GET', 'me', undefined, { origin: 'https://evil.test' });
  await call('origin1', OWN, 'GET', 'me');
  await call('origin1', OWN, 'GET', 'me', undefined, { origin: 'https://evil.test' });
  await call('main', OWN, 'POST', 'holidayz', {});
  await call('main', OWN, 'GET', 'nothing');
  await call('main', OWN, 'GET', 'tag-many');
  await call('main', OWN, 'GET', '');
  await call('main', OWN, 'PATCH', 'sync', {});
  await call('main', OWN, 'DELETE', 'render?key=not-a-key');
  await call('main', OWN, 'GET', 'me/');

  step('POST / (one photo read)');
  for (const a of [OWN, 'tess']) {
    await call('main', a, 'POST', '', { image: PNG });
    await call('main', a, 'POST', '', { image: PNG, closeup: PNG, wb: true, types: ['pocketsquare', 'tee', 'blouse'], custom: { colors: [{ key: 'ownteal', name: 'teal', hex: '#008080' }], patterns: [{ key: 'ownzig', name: 'zig', description: 'zigzag' }] },
      corrections: [{ from: 'navy', to: 'black', type: 'tie' }], measured: { key: 'navy', hex: '#112233', de: 3 }, ownMaterials: { tie: ['grenadine silk'] } });
    await call('main', a, 'POST', '', { image: PNG, freeColors: true, wb: false });
    await call('main', a, 'POST', '', { image: PNG, freePattern: true, freeColors: true });
    await call('main', a, 'POST', '', { image: 'iVBORw0KGgo=', media_type: 'image/png' });
    await call('main', a, 'POST', '', { image: 'javascript:alert(1)' });
    await call('main', a, 'POST', '', { image: PNG, closeup: 'data:text/html;base64,AAAA' });
    await call('main', a, 'POST', '', '{bad');
    await call('main', a, 'POST', '', '3');
    await call('main', a, 'POST', '', 'null');
    await call('main', a, 'POST', '', { image: PNG }, { 'content-length': '16000000' });
    plan.anthropic.push({ status: 500, body: { error: { message: 'stand-in failure' } } }, { status: 500, body: { error: { message: 'stand-in failure' } } });
    await call('main', a, 'POST', '', { image: PNG });
    plan.anthropic.push({ status: 429, body: { error: { message: 'slow down' } }, headers: { 'retry-after': '0' } }, claudeOk());
    await call('main', a, 'POST', '', { image: PNG });
    plan.anthropic.push({ status: 401, body: { error: { message: 'bad key' } } });
    await call('main', a, 'POST', '', { image: PNG });
    plan.anthropic.push({ status: 400, body: { error: { message: 'Your credit balance is too low' } } });
    await call('main', a, 'POST', '', { image: PNG });
    plan.anthropic.push({ status: 529, body: 'overloaded' }, { status: 529, body: { error: { message: 'Overloaded' } } });
    await call('main', a, 'POST', '', { image: PNG });
    plan.anthropic.push({ status: 200, body: 'not json at all' });
    await call('main', a, 'POST', '', { image: PNG });
    plan.anthropic.push(claudeOk(ANSWER, { stop_reason: 'refusal' }));
    await call('main', a, 'POST', '', { image: PNG });
    plan.anthropic.push(claudeOk(ANSWER, { stop_reason: 'max_tokens' }));
    await call('main', a, 'POST', '', { image: PNG });
    plan.anthropic.push(claudeOk('{"type": "tie", oops'));
    await call('main', a, 'POST', '', { image: PNG });
    plan.anthropic.push({ throw: 'TypeError', msg: 'Network connection lost.' });
    await call('main', a, 'POST', '', { image: PNG });
    plan.anthropic.push({ throw: 'TimeoutError', msg: 'The operation was aborted due to timeout' });
    await call('main', a, 'POST', '', { image: PNG });
    plan.anthropic.push({ throw: 'abort' });
    await call('main', a, 'POST', '', { image: PNG });
    await call('models', a, 'POST', '', { image: PNG });
  }
  await call('main', 'uma', 'POST', '', { image: PNG });
  await call('main', 'uma', 'POST', '', { image: PNG });
  await call('main', 'uma', 'POST', '', { image: PNG });
  await call('bare', OWN, 'POST', '', { image: PNG });
  for (const a of [OWN, 'tess']) {
    await call('ai', a, 'POST', '', { image: PNG, types: ['tee'] });
    plan.ai.push({ response: { type: 'shirt', primaryColor: 'white' } });
    await call('ai', a, 'POST', '', { image: PNG });
    plan.ai.push({ response: 'no json here' });
    await call('ai', a, 'POST', '', { image: PNG });
    plan.ai.push({ response: 'here {"type": oops}' });
    await call('ai', a, 'POST', '', { image: PNG });
    plan.ai.push({ throw: 'model overloaded' });
    await call('ai', a, 'POST', '', { image: PNG });
    plan.ai.push({ throw: '5016: agree to the licence' }, { response: 'ok' }, { response: '{"type":"belt"}' });
    await call('ai', a, 'POST', '', { image: PNG });
    plan.ai.push({ throw: '5016: agree' }, { throw: 'agree failed' });
    await call('ai', a, 'POST', '', { image: PNG });
  }

  step('POST /tag-many, /pattern, /describe');
  for (const a of [OWN, 'tess']) {
    await call('main', a, 'POST', 'tag-many', { image: PNG, types: ['socks'], custom: { colors: [{ key: 'ownteal', name: 'teal', hex: '#008080' }] }, wb: true, corrections: [] });
    await call('main', a, 'POST', 'tag-many', { image: PNG });
    await call('main', a, 'POST', 'tag-many', { image: 'nope' });
    await call('main', a, 'POST', 'tag-many', 'nope');
    await call('main', a, 'POST', 'tag-many', { image: PNG }, { 'content-length': '15000001' });
    plan.anthropic.push({ status: 500, body: {} }, { status: 500, body: {} });
    await call('main', a, 'POST', 'tag-many', { image: PNG });
    plan.anthropic.push(claudeOk({ items: 'none' }));
    await call('main', a, 'POST', 'tag-many', { image: PNG });
    await call('ai', a, 'POST', 'tag-many', { image: PNG });
    await call('main', a, 'POST', 'pattern', { image: PNG, closeup: PNG, type: 'tie', wb: true });
    await call('main', a, 'POST', 'pattern', { image: PNG, type: 'pants' });
    await call('main', a, 'POST', 'pattern', { image: PNG, closeup: 'bad' });
    await call('main', a, 'POST', 'pattern', '[]');
    plan.anthropic.push(claudeOk({ layout: 'solid', across: null, along: null }));
    await call('main', a, 'POST', 'pattern', { image: PNG, type: 'shirt' });
    plan.anthropic.push(claudeOk({ layout: 'texture', texture: { kind: 'twill', grid: ['1000', '0100', '0010', '0001'], aspect: 1, ground: { name: 'navy', hex: '#112233' }, contrast: 'subtle' } }));
    await call('main', a, 'POST', 'pattern', { image: PNG, type: 'suit' });
    plan.anthropic.push(claudeOk({ layout: 'camouflage', camo: { colours: [{ name: 'green', hex: '#335533', sharePct: 50 }, { name: 'tan', hex: '#aa9966', sharePct: 30 }], blobsAcrossItem: 9 } }));
    await call('main', a, 'POST', 'pattern', { image: PNG, type: 'blouse' });
    plan.anthropic.push(claudeOk({ layout: 'motif', motif: { grid: 'diagonal', ground: { name: 'navy', hex: '#112233' }, figures: [{ shape: 'dot', hex: '#ffffff', size: 0.2 }] } }));
    await call('main', a, 'POST', 'pattern', { image: PNG, type: 'tie' });
    plan.anthropic.push({ throw: 'abort' });
    await call('main', a, 'POST', 'pattern', { image: PNG, type: 'tie' });
    await call('ai', a, 'POST', 'pattern', { image: PNG });
    await call('main', a, 'POST', 'describe', { what: 'colour', text: 'deep navy', type: 'tie', custom: { colors: [{ key: 'ownteal', name: 'teal', hex: '#008080' }] } });
    await call('main', a, 'POST', 'describe', { what: 'colour', text: 'deep navy', type: 'tie', closeup: PNG, field: 'secondary', colours: { main: 'navy' } });
    plan.anthropic.push(claudeOk({ kind: 'pattern', name: 'herringbone', description: 'a herringbone', plansAs: 'herringbone', existing: 'herringbone', match: 'existing', look: { layout: 'texture' }, confidence: 'high', why: 'x' }));
    await call('main', a, 'POST', 'describe', { what: 'pattern', text: 'a herringbone', type: 'suit' });
    plan.anthropic.push(claudeOk({ kind: 'pattern', name: '', description: '', plansAs: 'zzz', existing: 'zzz', match: 'new' }));
    await call('main', a, 'POST', 'describe', { what: 'pattern', text: 'odd thing', type: 'suit' });
    plan.anthropic.push(claudeOk({ kind: 'not-clothing', ask: 'What is it?' }));
    await call('main', a, 'POST', 'describe', { what: 'pattern', text: 'a cat', type: 'tie' });
    await call('main', a, 'POST', 'describe', { what: 'both', type: 'tie', closeup: PNG, colours: { main: 'navy' }, pattern: 'solid', ownMaterials: { tie: ['grenadine'] } });
    await call('main', a, 'POST', 'describe', { what: 'both', type: 'shoes', look: true, src: 'photo', closeup: PNG });
    await call('main', a, 'POST', 'describe', { what: 'both', type: 'watch', look: true, text: 'steel' });
    plan.anthropic.push({ status: 500, body: {} }, { status: 500, body: {} }, claudeOk());
    await call('main', a, 'POST', 'describe', { what: 'both', type: 'tie', text: 'navy grenadine' });
    plan.anthropic.push({ status: 400, body: {} }, { status: 400, body: {} });
    await call('main', a, 'POST', 'describe', { what: 'both', type: 'tie', text: 'navy grenadine' });
    plan.anthropic.push({ throw: 'abort' });
    await call('main', a, 'POST', 'describe', { what: 'colour', text: 'navy', type: 'tie' });
    await call('main', a, 'POST', 'describe', { what: 'both', type: 'tie' });
    await call('main', a, 'POST', 'describe', { what: 'colour', text: '', type: 'tie' });
    await call('main', a, 'POST', 'describe', { what: 'colour', text: 'x'.repeat(200), type: 'tie' });
    await call('main', a, 'POST', 'describe', { what: 'shape', text: 'navy', type: 'tie' });
    await call('main', a, 'POST', 'describe', { what: 'colour', text: 'navy', type: 'spaceship' });
    await call('main', a, 'POST', 'describe', { what: 'pattern', text: 'navy', type: 'watch' });
    await call('main', a, 'POST', 'describe', 'nope');
    await call('main', a, 'POST', 'describe', 'false');
    await call('main', a, 'POST', 'describe', { what: 'colour', text: 'navy', type: 'tie' }, { 'content-length': '17000000' });
    await call('bare', a, 'POST', 'describe', { what: 'colour', text: 'navy', type: 'tie' });
  }
  await call('main', 'uma', 'POST', 'describe', { what: 'colour', text: 'navy', type: 'tie' });
  await call('main', 'uma', 'POST', 'describe', { what: 'both', type: 'tie', text: 'navy' });
  await call('main', 'uma', 'POST', 'describe', { what: 'colour', text: 'navy', type: 'tie' });
  await call('main', 'uma', 'POST', 'describe', { what: 'both', type: 'tie', text: 'navy' });
  await call('main', 'uma', 'POST', 'pattern', { image: PNG });
  await call('main', 'uma', 'POST', 'pattern', { image: PNG });
  await call('main', 'uma', 'POST', 'pattern', { image: PNG });
  await call('main', 'uma', 'POST', 'tag-many', { image: PNG });

  step('item pictures and kept photos');
  for (const a of [OWN, 'tess']) {
    await call('main', a, 'POST', 'render', { mode: 'item', item: 'a black  belt', key: 'c1111111111111111' });
    await call('models', a, 'POST', 'render', { mode: 'item', item: 'a steel watch', key: 'c7e57111111111111', ref: PNG });
    await call('main', a, 'POST', 'render', { mode: 'item', item: 'a black belt', key: 'c1111111111111112', ref: 'data:image/png;base64,***' });
    await call('main', a, 'POST', 'render', { mode: 'item', item: '', key: 'c1111111111111111' });
    await call('main', a, 'POST', 'render', { mode: 'item', item: 'a belt', key: 'nope' });
    await call('main', a, 'POST', 'render', { mode: 'outfit' });
    await call('main', a, 'POST', 'render', 'nope');
    await call('bare', a, 'POST', 'render', { mode: 'item', item: 'a belt', key: 'c1111111111111111' });
    plan.openai.push({ status: 500, body: { error: { message: 'boom' } } });
    await call('main', a, 'POST', 'render', { mode: 'item', item: 'a belt', key: 'c1111111111111113' });
    plan.openai.push({ status: 429, body: { error: { message: 'You exceeded your current quota' } } });
    await call('main', a, 'POST', 'render', { mode: 'item', item: 'a belt', key: 'c1111111111111113' });
    plan.openai.push({ status: 200, body: { data: [] } });
    await call('main', a, 'POST', 'render', { mode: 'item', item: 'a belt', key: 'c1111111111111113' });
    plan.openai.push({ throw: 'TimeoutError' });
    await call('main', a, 'POST', 'render', { mode: 'item', item: 'a belt', key: 'c1111111111111113' });
    plan.openai.push({ throw: 'TypeError', msg: 'fetch failed' });
    await call('main', a, 'POST', 'render', { mode: 'item', item: 'a belt', key: 'c1111111111111113' });
    await call('main', a, 'PUT', 'render', { key: 'c2222222222222222', rec: { img: PNG, sig: 's'.repeat(3000), model: 'm', t: NOW } });
    await call('main', a, 'PUT', 'render', { key: 'c2222222222222222', rec: { img: PNG, sig: 's', t: 1 } });
    await call('main', a, 'PUT', 'render', { key: 'c2222222222222222', rec: { img: PNG, sig: 's2', t: NOW + 864e5 } });
    await call('main', a, 'PUT', 'render', { key: 'c7e57222222222222', rec: { img: PNG } });
    await call('main', a, 'PUT', 'render', { key: 'c2222222222222223', rec: { img: 'data:image/png;base64,AAA<script>' } });
    await call('main', a, 'PUT', 'render', { day: '2026-11-7', rec: { img: PNG } });
    await call('main', a, 'PUT', 'render', '{');
    await call('main', a, 'PUT', 'render', { key: 'c2222222222222224', rec: { img: 'data:image/png;base64,' + 'A'.repeat(4e6) } });
    await call('main', a, 'GET', 'render?key=c2222222222222222');
    await call('main', a, 'GET', 'render?key=c9999999999999999');
    await call('main', a, 'GET', 'render?day=2026-11-8');
    await call('main', a, 'GET', 'render?key=bad');
    await call('main', a, 'GET', 'render?list=1');
    await call('main', a, 'GET', 'blob?key=c3333333333333333');
    await call('main', a, 'GET', 'blob?key=bad');
  }
  seed1('blob:c3333333333333333', new Uint8Array([1, 2, 3, 4]));
  seed1('render:2026-11-8', JSON.stringify({ img: PNG, t: 5 }), null, 86400);
  seed1('render:c4444444444444444', JSON.stringify({ img: PNG, sig: 'master', t: 9 }));
  await call('main', OWN, 'GET', 'blob?key=c3333333333333333');
  await call('main', 'tess', 'GET', 'blob?key=c3333333333333333');
  await call('main', OWN, 'GET', 'render?day=2026-11-8');
  await call('main', OWN, 'GET', 'cm-shared');
  await call('main', OWN, 'PUT', 'cm-shared', { keys: ['c4444444444444444', 'c2222222222222222', 'c4444444444444444'] });
  await call('main', OWN, 'PUT', 'cm-shared', { keys: ['c2222222222222222', 'c4444444444444444'] });
  await call('main', OWN, 'PUT', 'cm-shared', { keys: ['bad'] });
  await call('main', OWN, 'PUT', 'cm-shared', { keys: 'c4444444444444444' });
  await call('main', OWN, 'PUT', 'cm-shared', '{x');
  await call('main', OWN, 'PUT', 'cm-shared', 'x'.repeat(200001));
  await call('main', OWN, 'GET', 'cm-shared');
  await call('main', 'tess', 'GET', 'cm-shared');
  await call('main', 'tess', 'PUT', 'cm-shared', { keys: [] });
  await call('main', 'tess', 'GET', 'render?key=c4444444444444444');
  await call('main', 'uma', 'GET', 'render?key=c4444444444444444');
  await call('main', 'tess', 'GET', 'render?list=1');
  await call('main', 'uma', 'GET', 'render?list=1');
  step('item pictures when the day\'s writes are used up');
  kvFail.put = k => /render:c6/.test(k) ? 'KV storage is restarting' : null;
  await call('main', OWN, 'POST', 'render', { mode: 'item', item: 'a belt', key: 'c6666666666666666' });
  await call('main', 'tess', 'POST', 'render', { mode: 'item', item: 'a belt', key: 'c6666666666666667' });
  kvFail.put = k => /render:c5/.test(k) ? 'KV put() limit exceeded for the day.' : null;
  await call('main', 'tess', 'POST', 'render', { mode: 'item', item: 'a belt', key: 'c5555555555555556' });
  await call('main', OWN, 'POST', 'render', { mode: 'item', item: 'a belt', key: 'c5555555555555555' });
  await call('main', OWN, 'POST', 'render', { mode: 'item', item: 'a belt', key: 'c1111111111111119' });
  await call('main', OWN, 'PUT', 'render', { key: 'c5555555555555557', rec: { img: PNG, t: NOW } });
  kvFail.put = null;

  // ---- backups and sync
  async function syncFlow(a, ns) {
    const tok = a;
    const post = (base, items, photos = {}, extra = {}) => call('main', tok, 'POST', 'sync', { baseRev: base.rev, baseSaved: base.saved, day: day(), delta: { items, days: [], tombstones: {} }, photos, ...extra });
    const lite = q => call('main', tok, 'GET', 'sync?lite=1' + (q ? '&' + q : ''));
    let v = { rev: 0, saved: 0 };
    await lite('');
    await call('main', tok, 'GET', 'sync');
    const p1 = pic('A'), h1 = phHash(p1);
    r = await post(v, [item({ photo: 'dwph:' + h1, photoSm: 'data:image/jpeg;base64,' + 'S'.repeat(300) })], { [h1]: p1 }); v = r.j;
    r = await post(v, [item()]); v = r.j;
    r = await post(v, [item({ notes: 'a note', sett: { across: [{ hex: '#112233', w: 1 }] }, weave: { description: 'a "quoted" weave' } })], {}, { delta: undefined });
    r = await post(v, [item()]); v = r.j;
    const p2 = pic('B'), h2 = phHash(p2);
    r = await post(v, [item({ photo: 'dwph:' + h2 })], { [h2]: p2 }); v = r.j;
    const p3 = pic('C'), h3 = phHash(p3), p4 = pic('D'), h4 = phHash(p4);
    r = await post(v, [item({ photo: 'dwph:' + h3, texture: 'dwph:' + h4 })], { [h3]: p3, [h4]: p4 }); v = r.j;
    r = await post(v, [item({ photo: pic('E') })]); v = r.j;
    await post(v, []);
    await call('main', tok, 'POST', 'sync', { baseRev: v.rev, baseSaved: v.saved, day: day(), delta: { items: [], days: [{ date: day(), ids: { tie: 'i1' }, updated: NOW - 1000 }], tombstones: { i2: NOW - 900 }, settings: { updated: NOW - 800, units: 'cm' } }, photos: {} }).then(x => { v = x.j; });
    await post(v, [item({ updated: NOW + 864e5 * 365 }), item({ fs: { u: 1, b: NOW + 1e10 } })]).then(x => { v = x.j && x.j.rev ? x.j : v; });
    await post(v, [item({ id: 'bad id!' })]);
    await post(v, [item({ photo: 'javascript:x' })]);
    await post(v, [item({ photo: 'dwph:0123456789abcdef0123' })]);
    await post(v, [item()], { '0123456789abcdef0123': pic('F') });
    await post(v, [item()], { [h1]: 'data:text/plain;base64,AAAA' });
    await post(v, [item()], {}, { reason: 'restore' }).then(x => { v = x.j; });
    await call('main', tok, 'POST', 'sync', '{bad');
    await call('main', tok, 'POST', 'sync', { baseRev: v.rev });
    await call('main', tok, 'POST', 'sync', { baseRev: v.rev, delta: [] });
    await call('main', tok, 'POST', 'sync', { baseRev: v.rev, delta: {} }, { 'content-length': '60000000' });
    await post({ rev: v.rev, saved: v.saved + 7 }, [item()]);
    at(new RealDate(NOW + 864e5).toISOString());
    r = await post(v, [item()]);
    const old = v; v = r.j;
    await post(old, [item()]);
    await lite('since=' + encodeURIComponent(old.rev + ':' + old.saved));
    r = await post(v, [item()]); v = r.j;
    await lite('v=' + encodeURIComponent(v.rev + ':' + v.saved) + '&since=' + encodeURIComponent(v.rev + ':' + v.saved));
    await lite('since=' + encodeURIComponent((v.rev - 1) + ':1'));
    await lite('since=999:1');
    await lite('');
    await call('main', tok, 'GET', 'sync?ph=' + h1 + ',' + h2 + ',' + h1 + ',zz');
    await call('main', tok, 'GET', 'sync?ph=nothing');
    await call('main', tok, 'GET', 'sync?snaps=1');
    await call('main', tok, 'GET', 'sync?snap=' + day().slice(0, 7));
    await call('main', tok, 'GET', 'sync?snap=' + new RealDate(NOW - 864e5).toISOString().slice(0, 10));
    await call('main', tok, 'GET', 'sync?snap=before-restore');
    await call('main', tok, 'GET', 'sync?snap=2020-01-01');
    await call('main', tok, 'GET', 'sync?snap=../x');
    await call('main', tok, 'GET', 'sync');
    await call('main', tok, 'GET', 'sync?v=' + encodeURIComponent(v.rev + ':' + v.saved));
    await call('main', tok, 'GET', 'sync?v=1:1');
    const whole = (await call('main', tok, 'GET', 'sync')).j;
    r = await call('main', tok, 'PUT', 'sync', { baseRev: whole.rev, day: day(), data: { ...whole.data, items: [...whole.data.items, item({ photo: pic('G') })] } });
    await call('main', tok, 'PUT', 'sync', { baseRev: whole.rev, day: day(), data: whole.data });
    await call('main', tok, 'PUT', 'sync', { baseRev: r.j.rev, day: day(), data: { items: [{ id: '<x>' }] } });
    await call('main', tok, 'PUT', 'sync', '{');
    await call('main', tok, 'PUT', 'sync', { baseRev: 0 }, { 'content-length': '60000000' });
    await call('main', tok, 'DELETE', 'sync');
    return { v, ns };
  }
  step('sync: the owner');
  await syncFlow(OWN, '');
  step('sync: a tester');
  await syncFlow('tess', `u:${tessId}:`);

  step('sync: large backups');
  {
    const big1 = 'data:image/jpeg;base64,' + 'H'.repeat(11e6), big2 = 'data:image/jpeg;base64,' + 'I'.repeat(11e6);
    const whole = (await call('main', OWN, 'GET', 'sync')).j;
    const head = `{"baseRev":${whole.rev},"day":"${day()}","data":`;
    const data = { ...whole.data, items: [...whole.data.items, item({ photo: big1 }), item({ photo: big2 })] };
    r = await call('main', OWN, 'PUT', 'sync', head + JSON.stringify(data) + '}');
    await call('main', OWN, 'PUT', 'sync', '{"data":' + JSON.stringify(data) + '}');
    await call('main', OWN, 'PUT', 'sync', `{"baseRev":${r.j.rev - 5},"day":"${day()}","data":` + JSON.stringify(data) + '}');
    await call('main', OWN, 'PUT', 'sync', `{"baseRev":${r.j.rev},"day":"${day()}","reason":"restore","data":` + JSON.stringify({ items: [item({ photo: big1, notes: 'x'.repeat(21e6) })] }) + '}');
    await call('main', OWN, 'GET', 'sync');
    await call('main', 'xan', 'GET', 'sync');
    const v = (await call('main', 'xan', 'GET', 'sync?lite=1')).j;
    r = await call('main', 'xan', 'POST', 'sync', { baseRev: v.rev, baseSaved: v.saved, day: day(), delta: { items: [item({ notes: 'n'.repeat(21e6) })], days: [], tombstones: {} }, photos: {} });
    await call('main', 'xan', 'GET', 'sync');
    await call('main', 'xan', 'GET', 'sync?lite=1');
    at(new RealDate(NOW + 864e5).toISOString());
    r = await call('main', 'xan', 'POST', 'sync', { baseRev: r.j.rev, baseSaved: r.j.saved, day: day(), delta: { items: [item()], days: [], tombstones: {} }, photos: {} });
    await call('main', 'xan', 'POST', 'sync', { baseRev: r.j.rev, baseSaved: r.j.saved, day: day(), delta: { items: [item()], days: [], tombstones: {} }, photos: {} });
    await call('main', 'xan', 'GET', 'sync?snaps=1');
  }

  step('sync: older forms of the backup');
  {
    const vns = `u:${vicId}:`, p = pic('V'), hv = phHash(p);
    seed1(vns + 'wardrobe:v1', JSON.stringify({ rev: 3, saved: 1700000000000, data: { items: [item({ photo: p })], days: [] } }));
    await call('main', 'vic', 'GET', 'sync?lite=1');
    await call('main', 'vic', 'POST', 'sync', { baseRev: 3, day: day(), delta: { items: [item()] }, photos: {} });
    await call('main', 'vic', 'GET', 'sync');
    await call('main', 'vic', 'PUT', 'sync', { baseRev: 2, day: day(), data: { items: [] } });
    seed1(vns + 'wardrobe:v1', JSON.stringify({ rev: 4, saved: 1700000000500, data: { items: [item({ photo: p, texture: pic('W') })], days: [], settings: { updated: 5 } } }), { rev: 4, saved: 1700000000500 });
    seed1(vns + 'snap:2026-11', JSON.stringify({ rev: 2, saved: 1690000000000, data: { items: [item({ photo: pic('U') })] } }), { rev: 2, saved: 1690000000000 }, 300 * 86400);
    seed1(vns + 'snap:2026-11-30', JSON.stringify({ rev: 3, saved: 1695000000000, data: { items: [item({ photo: pic('U') })] } }), { rev: 3, saved: 1695000000000 }, 20 * 86400);
    await call('main', 'vic', 'GET', 'sync?lite=1&since=2:1');
    await call('main', 'vic', 'GET', 'sync?ph=' + hv);
    await call('main', 'vic', 'GET', 'sync?snap=2026-11');
    r = await call('main', 'vic', 'POST', 'sync', { baseRev: 4, baseSaved: 1700000000500, day: day(), delta: { items: [item()] }, photos: {} });
    await call('main', 'vic', 'GET', 'sync?snaps=1');
    const xns = `u:${xanId}:`;
    seed1(xns + 'snap:2026-10', '{"rev":1,"saved":5,"da', { rev: 1, saved: 5, parts: 2 }, 300 * 86400);
    seed1(xns + 'snap:2026-10~1~1', 'ta":{"items":[]}}', null, 300 * 86400);
    await call('main', 'xan', 'GET', 'sync?snap=2026-10');
    seed1(xns + 'snap:2026-09', '{"rev":1,"saved":5,"da', { rev: 1, saved: 5, parts: 2 }, 300 * 86400);
    await call('main', 'xan', 'GET', 'sync?snap=2026-09');
  }

  step('sync: limits, the save lock, the hub down');
  at(new RealDate(Date.UTC(2026, 11, 5, 0, 30)).toISOString());
  {
    const v = (await call('main', 'tess', 'GET', 'sync?lite=1')).j;
    const pa = pic('J'), pb = pic('K');
    await call('total', 'tess', 'POST', 'sync', { baseRev: v.rev, baseSaved: v.saved, day: day(), delta: { items: [item({ photo: 'dwph:' + phHash(pa), texture: 'dwph:' + phHash(pb) })] }, photos: { [phHash(pa)]: pa, [phHash(pb)]: pb } });
    await call('total', 'tess', 'POST', 'sync', { baseRev: v.rev, baseSaved: v.saved, day: day(), delta: { items: [item()] }, photos: {} });
    await call('total', 'tess', 'POST', '', { image: PNG });
    await call('total', 'uma', 'POST', '', { image: PNG });
    await call('total', 'tess', 'POST', 'describe', { what: 'colour', text: 'navy', type: 'tie' });
    await call('total', 'tess', 'GET', 'sync?snaps=1');
    await call('total', OWN, 'POST', '', { image: PNG });
    for (let i = 0; i < 6; i++) await call('main', 'uma', 'PUT', 'render', { key: 'c88888888888888' + (10 + i), rec: { img: PNG, t: NOW } });
    const u = (await call('main', 'uma', 'GET', 'sync?lite=1')).j;
    await call('main', 'uma', 'POST', 'sync', { baseRev: u.rev, baseSaved: u.saved, day: day(), delta: { items: [item({ photo: 'dwph:' + phHash(pa) })] }, photos: { [phHash(pa)]: pa } });
    // the save lock held by another save: this one waits, then 409 busy
    await HUB.get('renders:u:' + tessId + ':').fetch('https://hub/lock', { method: 'POST', body: JSON.stringify({ op: 'take' }) });
    await call('main', 'tess', 'POST', 'sync', { baseRev: v.rev, baseSaved: v.saved, day: day(), delta: { items: [item()] }, photos: {} });
    await call('main', 'tess', 'PUT', 'sync', { baseRev: v.rev, day: day(), data: { items: [] } });
    NOW += 31000;
    await call('main', 'tess', 'POST', 'sync', { baseRev: v.rev, baseSaved: v.saved, day: day(), delta: { items: [item()] }, photos: {} });
    hubDown = true;
    await call('main', 'tess', 'POST', 'sync', { baseRev: v.rev, baseSaved: v.saved, day: day(), delta: { items: [item()] }, photos: {} });
    await call('main', 'tess', 'POST', '', { image: PNG });
    await call('main', 'tess', 'GET', 'me');
    await call('main', OWN, 'POST', 'sync', { baseRev: 0, day: day(), delta: { items: [] } });
    await call('main', OWN, 'POST', 'feedback', { text: 'hub down' });
    hubDown = false;
    kvFail.put = k => /wardrobe:v1$/.test(k) ? 'KV put() limit exceeded for the day.' : null;
    const o = (await call('main', OWN, 'GET', 'sync?lite=1')).j;
    await call('main', OWN, 'POST', 'sync', { baseRev: o.rev, baseSaved: o.saved, day: day(), delta: { items: [item()] }, photos: {} });
    await call('main', 'tess', 'POST', 'sync', { baseRev: v.rev, baseSaved: v.saved, day: day(), delta: { items: [item()] }, photos: {} });
    kvFail.put = k => /wardrobe:v1$/.test(k) ? 'Some other storage error' : null;
    await call('main', OWN, 'POST', 'sync', { baseRev: o.rev, baseSaved: o.saved, day: day(), delta: { items: [item()] }, photos: {} });
    kvFail.put = null;
  }

  step('sync without the hub (KV counts, no lock)');
  {
    await call('nohub', 'tess', 'GET', 'me');
    await call('nohub', 'tess', 'POST', '', { image: PNG });
    plan.anthropic.push({ status: 500, body: {} }, { status: 500, body: {} });
    await call('nohub', 'tess', 'POST', '', { image: PNG });
    await call('nohub', 'uma', 'POST', '', { image: PNG });
    await call('nohub', 'uma', 'POST', '', { image: PNG });
    const v = (await call('nohub', 'tess', 'GET', 'sync?lite=1')).j;
    await call('nohub', 'tess', 'POST', 'sync', { baseRev: v.rev, baseSaved: v.saved, day: day(), delta: { items: [item()] }, photos: {} });
    const w = (await call('nohub', 'tess', 'GET', 'sync')).j;
    await call('nohub', 'tess', 'PUT', 'sync', { baseRev: w.rev, day: day(), data: w.data });
    await call('nohub', 'tess', 'POST', 'feedback', { text: 'no hub', version: '9', where: 'today' });
    await call('nohub', 'tess', 'POST', 'errors', { errs: [{ t: NOW, m: 'oops', at: 'x.js:1', v: '9', w: 'today' }] });
    await call('nohub', OWN, 'GET', 'feedback');
    await call('nohub', OWN, 'GET', 'errors');
    await call('nohub', OWN, 'GET', 'invites');
    await call('nohub', 'tess', 'GET', 'render?list=1');
  }

  step('calendars');
  const cal = (a, route, body) => { NOW += 150e3; return call('main', a, 'POST', route, body); };   // (spaced: 6 reads in 10 minutes a person)
  for (const a of [OWN, 'tess']) {
    await cal(a, 'calendar', { url: 'webcal://cal.example.org/a.ics', tz: 'Asia/Kuwait', days: 30 });
    await cal(a, 'calendar', { url: 'webcal://cal.example.org/a.ics', tz: 'Asia/Kuwait', days: 30 });
    await cal(a, 'calendar', { url: 'http://cal.example.org/redir.ics', tz: 'Nowhere/City', fresh: true });
    await cal(a, 'calendar', { url: 'https://cal.example.org/notcal' });
    await cal(a, 'calendar', { url: 'https://cal.example.org/gone.ics' });
    await cal(a, 'calendar', { url: 'https://cal.example.org/broken.ics' });
    await cal(a, 'calendar', { url: 'https://cal.example.org/private.ics' });
    await cal(a, 'calendar', { url: 'https://cal.example.org/dead.ics' });
    await cal(a, 'calendar', { url: 'https://localhost/a.ics' });
    await cal(a, 'calendar', { url: 'ftp://cal.example.org/a.ics' });
    await cal(a, 'calendar', '{');
    await cal(a, 'calendar', 'x'.repeat(9000));
    r = await cal(a, 'calendar/feed', { url: 'https://cal.example.org/etag.ics' });
    const tk = r.h ? r.h.get('x-cal-tk') : null;
    await cal(a, 'calendar/feed', { url: 'https://cal.example.org/etag.ics', etag: '"v1"', lm: 'Tue, 01 Dec 2026 08:00:00 GMT', tk });
    await cal(a, 'calendar/feed', { url: 'https://cal.example.org/etag.ics', tk });
    await cal(a, 'calendar/feed', { url: 'https://cal.example.org/notcal', tk: 'x' });
    await cal(a, 'calendar/feed', { url: 'https://cal.example.org/redir.ics' });
    await cal(a, 'calendar/feed', { url: 'https://cal.example.org/a.ics' });
    await cal(a, 'calendar/feed', { url: 'https://cal.example.org/gone.ics' });
    await cal(a, 'calendar/feed', { url: 'nope' });
    await cal(a, 'calendar/feed', 'nope');
  }
  at(new RealDate(NOW + 3600e3).toISOString());
  for (const a of [OWN, 'tess']) {
    await cal(a, 'calendar/feed', { url: 'https://cal.example.org/gone.ics' });
    await cal(a, 'calendar/feed', { url: 'https://cal.example.org/private.ics' });
    await cal(a, 'calendar/feed', { url: 'https://cal.example.org/dead.ics' });
    await cal(a, 'calendar/feed', { url: 'https://cal.example.org/broken.ics' });
    for (let i = 0; i < 7; i++) await call('main', a, 'POST', 'calendar', { url: 'https://cal.example.org/a.ics', fresh: true });
    await call('main', a, 'POST', 'calendar/feed', { url: 'https://cal.example.org/a.ics' });
  }
  step('holidays and photo links');
  for (const a of [OWN, 'tess']) {
    for (const c of ['nl', 'de', 'kw', 'fr', 'be', 'xx', 'NLD', '']) await call('main', a, 'GET', 'holidays?country=' + c);
    for (const l of ['https://photos.example.org/a.png', 'https://photos.example.org/page.html', 'https://photos.example.org/page2.html', 'https://photos.example.org/nometa.html', 'https://photos.example.org/redir',
      'https://photos.example.org/private', 'https://photos.example.org/missing.png', 'https://photos.example.org/x.svg', 'https://photos.example.org/big.png', 'https://photos.example.org/dead.png',
      'https://127.0.0.1/a.png', 'ftp://photos.example.org/a.png', 'not a link']) await call('main', a, 'GET', 'fetch?url=' + encodeURIComponent(l));
  }

  step('reminders');
  at('2026-12-05T06:40:00.000Z');
  for (const a of [OWN, 'tess']) {
    const ep = 'https://push.example.org/' + (a === OWN ? 'owner' : 'tester');
    await call('main', a, 'GET', 'push');
    await call('main', a, 'GET', 'push?endpoint=' + encodeURIComponent(ep));
    await call('main', a, 'POST', 'push', { endpoint: ep, time: '07:00', tz: 'UTC', dates: ['2026-12-05', '2026-12-06', 'bad'] });
    await call('main', a, 'POST', 'push', { endpoint: ep, time: '07:00', tz: 'UTC', dates: ['2026-12-05', '2026-12-06'] });
    await call('main', a, 'GET', 'push?endpoint=' + encodeURIComponent(ep));
    await call('main', a, 'POST', 'push', { endpoint: 'http://push.example.org/x' });
    await call('main', a, 'POST', 'push', { endpoint: 'https://10.0.0.1/x' });
    await call('main', a, 'POST', 'push', { endpoint: ep, time: '7am', tz: 'Not/AZone' });
    await call('main', a, 'POST', 'push', { endpoint: 'https://push.example.org/gone-' + (a === OWN ? 'o' : 't'), time: '06:59', tz: 'UTC', dates: ['2026-12-05'] });
    await call('main', a, 'POST', 'push', { endpoint: 'https://push.example.org/other', off: true });
    await call('bare', a, 'GET', 'push');
    await call('bare', a, 'POST', 'push', { endpoint: ep });
  }
  await call('main', OWN, 'POST', 'push', { endpoint: 'https://push.example.org/kuwait', time: '10:00', tz: 'Asia/Kuwait', dates: ['2026-12-05'] });
  await cron('main', '2026-12-05T06:45:00.000Z');
  await cron('main', '2026-12-05T07:00:00.000Z');
  await cron('main', '2026-12-05T07:00:00.000Z');
  await cron('main', '2026-12-05T07:15:00.000Z');
  await call('main', 'tess', 'POST', 'push', { endpoint: 'https://push.example.org/tester', off: true });
  await call('main', OWN, 'GET', 'push?endpoint=' + encodeURIComponent('https://push.example.org/owner'));
  await cron('bare', '2026-12-05T07:30:00.000Z');

  step('feedback and error reports');
  for (const a of [OWN, 'tess']) {
    await call('main', a, 'POST', 'feedback', { text: '  hello there  ', version: 'v1'.repeat(30), where: 'w'.repeat(100) });
    await call('main', a, 'POST', 'feedback', { text: '   ' });
    await call('main', a, 'POST', 'feedback', { text: 'x'.repeat(4001) });
    await call('main', a, 'POST', 'feedback', '{');
    await call('main', a, 'POST', 'errors', { errs: [{ t: NOW + 1e9, m: 'oops\nline', at: 'x', v: '1', w: 'y' }, { t: 1, m: 'old' }, null, { m: '' }, 'x'] });
    await call('main', a, 'POST', 'errors', { errs: [] });
    await call('main', a, 'POST', 'errors', '{');
    await call('main', a, 'GET', 'feedback');
    await call('main', a, 'GET', 'errors');
  }
  seed1('errors:log', JSON.stringify({ items: [{ t: NOW - 5000, m: 'from KV', id: tessId, got: NOW - 5000 }] }), null, 30 * 86400);
  seed1('feedback:log', JSON.stringify({ items: [{ t: NOW - 5000, id: tessId, name: 'Tess', text: 'from KV' }, { t: 1, text: 'too old' }] }), null, 86400);
  await call('main', OWN, 'GET', 'feedback');
  await call('main', OWN, 'GET', 'errors');
  await call('main', OWN, 'POST', 'feedback', { text: 'kv full' }, {});

  step('invitations: reissue, off, full, purge');
  r = await call('main', OWN, 'POST', 'invites', { reissue: samId }); const samOld = who.sam; who.sam = r.j.code; who.samOld = samOld;
  await call('main', 'samOld', 'GET', 'me');
  await call('main', 'samOld', 'DELETE', 'account', { confirm: 'delete' });
  await call('main', 'sam', 'GET', 'me');
  await call('main', OWN, 'POST', 'invites', { reissue: 'nobody' });
  await call('main', OWN, 'DELETE', 'invites?id=' + rayId);
  await call('main', OWN, 'POST', 'invites', { reissue: rayId });
  await call('main', 'ray', 'GET', 'me');
  await call('main', 'ray', 'POST', '', { image: PNG });
  await call('main', 'ray', 'GET', 'sync');
  await call('main', OWN, 'DELETE', 'invites?id=nobody');
  await call('main', OWN, 'GET', 'invites');
  for (let i = 0; i < 24; i++) await call('main', OWN, 'POST', 'invites', { name: 'Extra ' + i });
  await call('main', OWN, 'POST', 'invites', { name: 'One too many' });
  kvFail.put = k => k === 'invites:index' ? 'KV put() limit exceeded for the day.' : null;
  await call('main', OWN, 'DELETE', 'invites?id=' + samId);
  kvFail.put = null;
  await call('main', OWN, 'DELETE', 'invites?id=' + samId + '&purge=1');
  await call('main', 'sam', 'GET', 'me');
  await call('main', 'ray', 'DELETE', 'account', { confirm: 'nope' });
  await call('main', 'ray', 'DELETE', 'account', { confirm: 'delete' });
  await call('main', 'ray', 'GET', 'me');

  step('after the first week');
  at('2026-12-10T12:00:00.000Z');
  await call('main', 'tess', 'GET', 'me');
  await call('main', 'uma', 'GET', 'me');
  await call('main', 'uma', 'POST', '', { image: PNG });
  await call('main', OWN, 'GET', 'holidays?country=nl');
  await call('main', 'tess', 'GET', 'holidays?country=fr');
  await call('main', OWN, 'GET', 'invites');
  await call('main', OWN, 'POST', 'render', { mode: 'item', item: 'a belt', key: 'c1111111111111119' });

  step('the nightly photo clean-up');
  seed1('ph:00000000000000000001', '"' + pic('Q') + '"', { t: NOW - 3 * 864e5, n: 5 });
  seed1(`u:${tessId}:ph:00000000000000000002`, '"' + pic('Q') + '"', { t: NOW - 3 * 864e5, n: 5 });
  seed1(`u:${tessId}:ph:00000000000000000003`, '"' + pic('R') + '"', { t: NOW, n: 5 });
  await cron('main', '2026-12-10T22:30:00.000Z');
  await cron('main', '2026-12-10T23:05:00.000Z');
  await cron('main', '2026-12-11T23:00:00.000Z');
  await cron('main', '2026-12-12T23:10:00.000Z');
  await cron('main', '2026-12-16T23:10:00.000Z');
  await cron('nokv', '2026-12-17T23:10:00.000Z');

  step('deleting accounts, and the queue');
  at('2026-12-18T10:00:00.000Z');
  for (let i = 0; i < 320; i++) seed1(`u:${zedId}:render:c${String(i).padStart(16, '0')}`, '{}');
  await call('main', 'zed', 'DELETE', 'account', { confirm: 'delete' });
  await queue('main', [{ wipe: `u:${zedId}:`, n: 1 }, { job: 'old outfit photo' }, null, { wipe: 'bad', n: 2 }]);
  for (let i = 0; i < 320; i++) seed1(`u:${xanId}:render:c${String(i).padStart(16, '0')}`, '{}');
  await call('nohub', 'xan', 'DELETE', 'account', { confirm: 'delete' });
  for (let i = 0; i < 600; i++) seed1(`u:${vicId}:render:c${String(i).padStart(16, '0')}`, '{}');
  await call('main', 'vic', 'DELETE', 'account', { confirm: 'delete' });
  kvFail.del = k => /render:c0+5\d\d$/.test(k) ? 'KV delete() limit exceeded for the day.' : null;
  await queue('main', [{ wipe: `u:${vicId}:`, n: 1 }]);
  kvFail.del = k => /render:c0+5\d\d$/.test(k) ? 'KV is restarting' : null;
  await queue('main', [{ wipe: `u:${vicId}:`, n: 3 }]);
  kvFail.del = null;
  await queue('main', [{ wipe: `u:${vicId}:`, n: 400 }]);
  kvFail.del = k => k.startsWith(`u:${tessId}:`) ? 'KV delete() limit exceeded for the day.' : null;
  await call('main', 'tess', 'DELETE', 'account', { confirm: 'delete' });
  kvFail.del = null;
  await queue('main', [{ wipe: `u:${tessId}:`, n: 1 }]);
  await call('main', 'tess', 'GET', 'me');
  kvFail.put = k => k === 'invites:index' ? 'KV put() limit exceeded for the day.' : null;
  await call('main', 'uma', 'DELETE', 'account', { confirm: 'delete' });
  kvFail.put = null;
  await call('main', 'uma', 'DELETE', 'account', { confirm: 'delete' });
  await call('main', OWN, 'DELETE', 'account', {});
  await call('main', OWN, 'DELETE', 'account', { confirm: 'delete' });
  await call('main', OWN, 'GET', 'sync?lite=1');
  await call('main', OWN, 'GET', 'invites');
  await call('main', OWN, 'GET', 'feedback');

  // (S1, 2026-12-01: added last, so every request before it is recorded as before) the roll-back's mark in the backup's metadata (rb),
  // carried by later saves, an older app's PUT too, and handed as rolled only to a phone whose since is from before it
  step('sync: a roll-back told to the other phones');
  {
    const post = (base, items, extra = {}) => call('main', OWN, 'POST', 'sync', { baseRev: base.rev, baseSaved: base.saved, day: day(), delta: { items, days: [], tombstones: {} }, photos: {}, ...extra });
    const since = b => encodeURIComponent(b.rev + ':' + b.saved), lite = q => call('main', OWN, 'GET', 'sync?lite=1&' + q);
    let v = (await post({ rev: 0, saved: 0 }, [item(), item()])).j; const before = v;
    v = (await post(v, [item()], { reason: 'restore', rollTo: '2026-12-10' })).j; const rolled = v;
    await lite('since=' + since(before));
    await lite('since=' + since(rolled));
    await lite('v=' + since(rolled) + '&since=' + since(rolled));
    v = (await post(v, [item()])).j;
    await lite('since=' + since(before));
    v = (await call('main', OWN, 'PUT', 'sync', { baseRev: v.rev, day: day(), data: { items: [item()], days: [], tombstones: {} } })).j;
    await lite('since=' + since(before));
    v = (await post(v, [item()], { reason: 'restore', rollTo: '../x' })).j;
    await lite('since=' + since(before));
    await post(v, [item()], { reason: 'restore', rollTo: 'before-restore' });
    await lite('since=' + since(before));
    await call('main', OWN, 'GET', 'sync?snaps=1');
  }
  return T;
}

if (require.main === module) {
  const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
  const root = path.resolve(arg('--root') || path.join(__dirname, '..'));
  record(root).then(T => {
    const text = '[\n' + T.join(',\n') + '\n]\n';
    if (process.argv.includes('--write')) fs.writeFileSync(FIXTURE, text);
    else if (arg('--out')) fs.writeFileSync(arg('--out'), text);
    else process.stdout.write(text);
    process.exit(0);
  }, e => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exit(1); });
}
module.exports = { FIXTURE };
