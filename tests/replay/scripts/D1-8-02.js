// D1-8-02 (audit 2026-12-01): the picture key (asm-cm-job.js asmCmSig) left out a garment's second color, though the painters use it.
// A navy twill with a white second color and a plain navy twill shared one picture, whichever the planner painted first, and editing a
// suit's second color didn't repaint its look. Lab on port 9680 (group 8), fresh profile and kv.
// Setup a person can't do: the repo's 512 px fixture masters are put on the lab worker as the owner (what tools/asm-cm-upload.js does).
// Everything else is a person's taps: join by invitation, Add > Import from a spreadsheet, Today one workday at a time, and the item
// sheet's Second color set to None. Inspection only: the painted <img>'s pixels (the jacket's left panel), HOOK.planMonth to name the
// day's suit, and HOOK.asmCmOutKey for the look's key.
// REPRODUCED when a two-color suit's key is the same with its second color cleared, the plain navy twill isn't painted navy (it shows
// the two-color twill's picture), setting the herringbone's second color to None leaves Today's picture as it was, or a navy suit with a
// white second color is painted gray (the owner's choice, 2026-12-01: the main color dominates; assemble.js asmC2Keep).
const fs = require('fs'), path = require('path'), cp = require('child_process');
const R = require('../harness/paths.js');
const { openPhone, setWorldTime } = require(R.H + 'phone.js');
const PORT = +(process.env.PORT || 9680), W = `http://127.0.0.1:${PORT + 1}/`, SHOTS = process.env.SHOTS || '';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let lab = null;
process.on('exit', () => { if (lab) try { lab.kill() } catch {} });

const fnv64 = t => { let h = 0xcbf29ce484222325n; for (const c of Buffer.from(t, 'utf8')) { h ^= BigInt(c); h = (h * 0x100000001b3n) & 0xffffffffffffffffn } return h.toString(16).padStart(16, '0') };
async function seedMasters() {
  const src = f => fs.readFileSync(path.join(R.APP, f), 'utf8');
  const VER = +/const ASM_VER=(\d+)/.exec(src('assemble.js'))[1], CMV = +/const ASM_CMV=(\d+)/.exec(src('asm-keys.js'))[1];
  const key = (kind, n) => 'c' + fnv64(`asm/${VER}/cm${CMV}/${kind}/${n}`), FIX = path.join(R.APP, 'tests', 'fixtures', 'cm'), keys = [];
  for (const kind of fs.readdirSync(FIX).filter(k => k !== 'jeans')) {
    const d = path.join(FIX, kind); if (!fs.existsSync(path.join(d, 'master.jpg'))) continue;
    for (const f of fs.readdirSync(d)) {
      const n = f.replace(/\.(png|jpg)$/, '').replace(/^mask-/, 'mask/').replace(/^part-/, 'part/'), k = key(kind, n);
      const img = `data:image/${f.endsWith('.jpg') ? 'jpeg' : 'png'};base64,` + fs.readFileSync(path.join(d, f)).toString('base64');
      const r = await fetch(W + 'render', { method: 'PUT', headers: { 'content-type': 'application/json', 'x-app-token': 'owner-secret' }, body: JSON.stringify({ key: k, rec: { sig: 'asm/cm test', img, model: 'colormaster', t: 1000 } }) });
      if (!r.ok) throw new Error('seed ' + k + ' ' + r.status); keys.push(k);
    }
  }
  await fetch(W + 'cm-shared', { method: 'PUT', headers: { 'content-type': 'application/json', 'x-app-token': 'owner-secret' }, body: JSON.stringify({ keys }) });
  return keys.length;
}
const SUITS = { 'V8 twill white': ['Navy', 'White', 'Grey', 'Twill'], 'V8 twill plain': ['Navy', '', '', 'Twill'], 'V8 sharkskin white': ['Navy', 'White', 'Grey', 'Sharkskin'],
  'V8 herringbone white': ['Navy', 'White', 'Grey', 'Herringbone'], 'V8 solid': ['Navy', '', '', 'Solid'] };
const CSV = 'Type,Colour,Second colour,Third colour,Pattern,Material,Name\n' + Object.entries(SUITS).map(([n, [a, b, c, p]]) => `Suit,${a},${b},${c},${p},Wool,${n}`).join('\n') +
  '\nDress shirt,Light blue,,,Solid,Cotton,V8 shirt\nTie,Burgundy,,,Solid,Silk,V8 tie\nShoes,Brown,,,,Leather,V8 shoes\nBelt,Brown,,,,Leather,V8 belt\nWatch,Silver,,,,,V8 watch\n';
const navy = j => !!j && j[2] - j[0] >= 15;

// Today's painted picture: the jacket's left panel, the day's suit and the look's key (with the suit's second and third colors cleared too)
const look = (ph, key, want) => ph.page.evaluate(async ([key, want]) => {
  const M = HOOK.planMonth(2026, 11), o = M && M[key], top = o && o.top ? o.top.name : null;
  const im = document.querySelector('#today #stage img') || document.querySelector('#today img');
  if (!im || !/^blob:/.test(im.src) || (want && im.src === want)) return { top };
  if (!im.complete) await new Promise(r => im.onload = r);
  const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
  const Wd = c.width, s = Math.round(Wd * .03), px = g.getImageData(Math.round(Wd * .17), Math.round(Wd * .35), s, s).data; let a = [0, 0, 0], n = 0;
  for (let i = 0; i < px.length; i += 4) { a[0] += px[i]; a[1] += px[i + 1]; a[2] += px[i + 2]; n++ }
  const t1 = { ...o.top, secondaryColor: '', tertiaryColor: '' }, o1 = { ...o, top: t1, bot: o.bot === o.top ? t1 : o.bot };
  return { top, src: im.src, key: HOOK.asmCmOutKey(o), keyNoSecond: HOOK.asmCmOutKey(o1), second: o.top.secondaryColor || '', jacket: a.map(v => Math.round(v / n)), png: c.toDataURL('image/png') };
}, [key, want || '']);
async function waitLook(ph, key, want, tries = 15) { let r = null; for (let i = 0; i < tries; i++) { await sleep(3000); r = await look(ph, key, want); if (r && r.jacket) break } return r }

(async () => {
  let ph = null, code = 0;
  try {
    const KV = R.SCRATCH + '/kv/d1-8-02.json'; fs.mkdirSync(path.dirname(KV), { recursive: true }); fs.rmSync(KV, { force: true }); try { fs.unlinkSync(R.labInfo(PORT)) } catch {}
    lab = cp.spawn(process.execPath, [R.H + 'lab.js', '--port', String(PORT), '--kv', KV], { stdio: ['ignore', 'ignore', 'pipe'] });
    let info = null; for (let i = 0; i < 120 && !info; i++) { await sleep(250); try { info = JSON.parse(fs.readFileSync(R.labInfo(PORT), 'utf8')) } catch {} }
    if (!info) throw new Error('lab did not start');
    const seeded = await seedMasters();
    ph = await openPhone({ profile: 'd1-8-02', fresh: true, timezoneId: 'Asia/Kuwait' });
    const guard = async () => { const w = await ph.page.evaluate(() => localStorage.worker_url).catch(() => null); if (w && w !== W) throw new Error('STOP worker_url ' + w) };
    const vis = s => ph.page.locator(s).first().isVisible().catch(() => false);
    await setWorldTime(ph, PORT, '2026-12-01T07:30:00+03:00');
    await ph.page.goto(info.inviteLink); await ph.ready(); await sleep(2500); await guard();
    for (let i = 0; i < 12 && await vis('#su-next'); i++) { await ph.tap('#su-next'); await sleep(600) }
    await sleep(800); for (let i = 0; i < 6 && await vis('#kit-next'); i++) { await ph.tap('#kit-next'); await sleep(700) }
    if (await vis('#add .pback')) await ph.tap('#add .pback'); await sleep(500);
    const f = R.SCRATCH + '/d1-8-02.csv'; fs.writeFileSync(f, CSV);
    await ph.tap('#n-wardrobe'); await sleep(900); await ph.tap('#ward-add'); await sleep(900); await ph.tap('#add-import'); await sleep(1200);
    await ph.page.locator('#kitsheet input[type=file]').first().setInputFiles(f); await sleep(2500); await ph.tap('#kit-imp'); await sleep(4000);
    await ph.tap('#n-today'); await sleep(3000); await guard();
    const seen = {}; let edit = null;
    for (let d = 0; d < 21 && Object.keys(seen).length < Object.keys(SUITS).length; d++) {
      const T = new Date(2026, 11, 1 + d); if (T.getDay() === 5 || T.getDay() === 6) continue;
      const day = `2026-12-${1 + d}`;
      if (d) { await setWorldTime(ph, PORT, `2026-12-${String(1 + d).padStart(2, '0')}T07:30:00+03:00`); await ph.reopen(info.appUrl); await ph.ready(); await guard() }
      const r = await waitLook(ph, day);
      if (!r || !r.top || !SUITS[r.top] || seen[r.top]) continue;
      if (SHOTS) {
        fs.mkdirSync(SHOTS, { recursive: true }); const tag = r.top.replace(/\W+/g, '_');
        if (r.png) fs.writeFileSync(path.join(SHOTS, tag + '-painted.png'), Buffer.from(r.png.split(',')[1], 'base64'));
        await ph.page.screenshot({ path: path.join(SHOTS, tag + '-today.png') });
      }
      seen[r.top] = { day: 1 + d, jacket: r.jacket, key: r.key, second: r.second, sameKeyWithoutSecondColor: r.key === r.keyNoSecond };
      // a person sets the herringbone's Second color to None on its item sheet: Today's look must be painted again
      if (r.top === 'V8 herringbone white' && !edit) {
        await ph.tap('#n-wardrobe'); await sleep(900);
        await ph.page.evaluate(() => { if ('CK_OPEN' in HOOK) HOOK.CK_OPEN['*'] = true });   // the sheet's fields are in folded sections
        const l = ph.page.locator('#wardrobe .gi').filter({ hasText: /V8 herringbone white/ }).first(); await l.scrollIntoViewIfNeeded();
        const b = await l.boundingBox(); await ph.tapAt(b.x + b.width / 2, b.y + b.height / 2); await sleep(1200);
        await ph.tap('#item-view .colbtn[data-k="secondaryColor"]'); await sleep(900);
        await ph.tap('#col-sheet .cptile:has-text("None")'); await sleep(500); await ph.tap('#col-sheet .cpbar button'); await sleep(900);
        const saved = await ph.page.evaluate(() => { const i = HOOK.items.find(x => x.name === 'V8 herringbone white'); return i ? i.secondaryColor || '' : '?' });
        if (await vis('#item-view [data-act="itemCloseTap"]')) await ph.tap('#item-view [data-act="itemCloseTap"]'); await sleep(900);
        await ph.tap('#n-today'); await sleep(1500);
        const a = await waitLook(ph, day, r.src, 20);
        edit = { saved, keyBefore: r.key, keyAfter: a && a.key, before: r.jacket, after: a && a.jacket || null, repainted: !!(a && a.jacket && a.key !== r.key && navy(a.jacket)) };
        if (SHOTS && a && a.png) fs.writeFileSync(path.join(SHOTS, 'V8_herringbone_edited-painted.png'), Buffer.from(a.png.split(',')[1], 'base64'));
      }
    }
    const two = ['V8 twill white', 'V8 sharkskin white', 'V8 herringbone white'].filter(k => seen[k]);
    const sharedKey = two.some(k => seen[k].sameKeyWithoutSecondColor);
    const twinPic = !!(seen['V8 twill plain'] && !navy(seen['V8 twill plain'].jacket)), grayed = two.filter(k => !(seen[k].jacket[2] - seen[k].jacket[0] >= 10));   // navy with a fine light texture: blue still leads
    const noRepaint = !edit || !edit.repainted;
    const complete = two.length === 3 && !!seen['V8 twill plain'] && !!seen['V8 solid'] && navy(seen['V8 solid'].jacket);
    console.log('evidence:', JSON.stringify({ seeded, seen, edit, grayed }));
    if (sharedKey || twinPic || grayed.length || (complete && noRepaint)) console.log('REPRODUCED');
    else if (!complete) { console.log('NO VERDICT (not every suit was planned and painted)'); code = 2 }
    else console.log('NOT REPRODUCED');
  } catch (e) { console.error(e); console.log('NO VERDICT (error)'); code = 2 }
  if (ph) await ph.kill().catch(() => {});
  if (lab) { await sleep(1200); const p = lab; lab = null; p.kill(); await new Promise(r => { p.once('exit', r); setTimeout(r, 3000) }) }
  process.exit(code);
})();
