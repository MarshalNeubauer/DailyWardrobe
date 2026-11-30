/* Daily Wardrobe worker: tagging a photo: the prompt and the JSON schema Claude answers in, the per-request additions (custom colours, corrections,
   the measurement), POST / (tagWithClaude), POST /tag-many, and the Workers AI fallback.
   (An ES module of worker.js, the entry; split out of it on 2026-11-14.) */
import { OWN_COL_RE, OWN_PAT_RE } from './ownkeys.js';
import { spend, unspend } from './people.js';
import { readCapped } from './links.js';

/* colours each item type really comes in: [main colours, stripe / motif colours]. Must match COLS_BY in core.js. */
const SUITING = ['black','charcoal','darkgrey','grey','midgrey','lightgrey','navy','darknavy','deepblue','blue','steelblue','slate','brown','deeptaupe','taupe','tan','khaki','olive','green'],
  SUIT_LINES = ['white','cream','lightgrey','grey','midgrey','charcoal','black','lightblue','blue','navy','deepblue','burgundy','red','rust','brown','tan','green','olive','gold'],
  LEATHER_COLS = ['black','brown','tan','oxblood','burgundy','navy','grey','taupe'];
const TYPE_COLORS = {
  suit: [[...SUITING,'cream'], SUIT_LINES],
  blazer: [[...SUITING,'cream','burgundy','wine','rust'], SUIT_LINES],
  pants: [[...SUITING,'cream','lightblue','stone','denim'], SUIT_LINES],
  shirt: [['white','ivory','cream','paleyellow','beige','pink','lavender','periwinkle','mint','lightblue','blue','steelblue','lightgrey','midgrey','grey','slate','charcoal','navy','darknavy','black','burgundy'],
    ['white','navy','darknavy','blue','lightblue','steelblue','red','burgundy','pink','lavender','purple','grey','lightgrey','charcoal','black','green','mint','brown','gold']],
  tie: [['navy','darknavy','deepblue','blue','steelblue','lightblue','slate','black','charcoal','grey','silver','burgundy','wine','red','pink','purple','lavender','green','olive','brown','tan','gold','rust','cream'],
    ['white','cream','silver','lightgrey','grey','charcoal','black','navy','deepblue','blue','lightblue','steelblue','burgundy','wine','red','pink','purple','lavender','green','olive','brown','tan','gold','rust']],
  pocketsquare: [['white','cream','silver','lightgrey','grey','charcoal','black','navy','darknavy','deepblue','blue','steelblue','lightblue','burgundy','wine','red','pink','purple','lavender','green','olive','brown','tan','gold','rust'],
    ['white','cream','silver','lightgrey','grey','charcoal','black','navy','deepblue','blue','lightblue','steelblue','burgundy','wine','red','pink','purple','lavender','green','olive','brown','tan','gold','rust']],
  tieclip: [['silver','gold','rosegold','gunmetal','grey','black','white','red','blue','navy'], ['black','white','silver','gold','navy','red','blue']],
  cufflinks: [['silver','gold','grey','black','white','navy','blue','lightblue','burgundy','red','green','purple'], ['silver','gold','black','white','navy','blue','burgundy','red','green']],
  watch: [['black','brown','tan','oxblood','navy','grey','green','silver','gold'], ['black','brown','white','grey','navy']],
  shoes: [[...LEATHER_COLS,'white','cream','coyote'], ['black','brown','tan','white','navy','cream','grey','coyote']],   // white/cream: sneakers; coyote: combat boots (offered with 'combat' only: knowsCombat); second colour: a sneaker's or a combat boot's sole
  belt: [LEATHER_COLS, ['black','brown','tan','navy']],
  socks: [['black','charcoal','darkgrey','grey','midgrey','navy','darknavy','deepblue','blue','steelblue','slate','brown','taupe','tan','khaki','olive','green','burgundy','wine','red','rust','purple','pink','gold'],
    ['white','cream','lightgrey','grey','charcoal','black','navy','blue','lightblue','burgundy','red','rust','pink','purple','lavender','green','olive','gold','brown','tan']],
  overcoat: [['black','charcoal','darkgrey','grey','midgrey','navy','darknavy','brown','tan','taupe','olive'], ['black','charcoal','grey','navy','brown','tan','burgundy','green']],
  raincoat: [['khaki','tan','taupe','navy','darknavy','black','charcoal','grey','olive'], ['black','navy','tan','khaki','burgundy','brown']],
};
/* ---- the new garments (2026-11-16, the owner's approved casual types: hand-picked on Today, never planned): T-shirt, polo, henley,
   sweater, sweatshirt, hoodie, quarter-zip, cardigan, chore jacket, and cargo pants (a trouserKind). An older app reads a type it doesn't
   know as a suit, so the tagger offers each one only to an app that names it in the request's `types` (knownTypes): without it the tag's
   schema, its rules (TAG_RULES), /tag-many's prompt and the Workers AI prompt are exactly as before (tests/garmentworker.test.js compares
   them with tests/fixtures/garmentworker-old.json). The lists (colors, patterns, materials) hold the new types always, for /describe,
   corrections and own colors; only the tag's type list, color table rows, pattern lines, material rows and enums are gated.
   (The pocket-squares branch gates its type the same way with a flag, knowsPq(body): once both are on main it becomes
   knownTypes(body).includes('pocketsquare'), its type joins OPT_TYPES, and its PQ_MARK words join promptFor's pieces.) */
const OPT_TYPES = ['tee','polo','henley','sweater','sweatshirt','hoodie','qzip','cardigan','chore','blouse'];   // (blouse: the uniform blouse, 2026-11-17)
const OPT_KINDS = ['cargo'];
const PQ_TYPES = ['pocketsquare'];   // trouserKind values offered only on request
/* sock patterns (2026-11-17): an app that knows them names 'sockpat' in its types. Only then are socks given their patterns (argyle, stripe,
   dots, ribbed, birdseye, nailhead, clock, herringbone), their second and third colours as the pattern's, and the toe cap its own field
   (toeColor). An older app reads a sock's secondaryColor as its toe cap and has no sock patterns, so its request is exactly as before */
/* combat boots (2026-11-17): an app that knows them names 'combat'. Only then are shoes offered the style 'combat' and the colour coyote
   (the prompt's color row, its shoeStyle line, the enums); an older app's request is exactly as before */
const OPT_FLAGS = ['sockpat', 'combat', 'coatpat'];
/* coat patterns (2026-11-17, the Look editor beta): an app that knows them names 'coatpat' in its types (core.js tagExtras sends it only while
   the beta is on). Only then are overcoats and raincoats given their patterns (COAT_PATTERNS, all already in the enum) instead of "solid";
   without it the request is exactly as before */
const knowsCoat = known => (known || []).includes('coatpat');
const COAT_KINDS = [', overcoat, raincoat: solid', ': solid'];
const COAT_PATTERNS = `  overcoat, raincoat:
    solid, herringbone (columns of small V shapes), houndstooth (small broken four-pointed checks), check (any other check or plaid),
    glen-check (Prince of Wales), windowpane (thin lines forming large squares), tweed (rough, flecked, multi-tone wool), other
`;
/* the optional types and kinds the request names (body.types: an array), in this file's order */
const knownTypes = body => { const t = body && Array.isArray(body.types) ? body.types : []; return [...PQ_TYPES, ...OPT_TYPES, ...OPT_KINDS, ...OPT_FLAGS].filter(x => t.includes(x)); };
const knowsSock = known => (known || []).includes('sockpat');
const knowsCombat = known => (known || []).includes('combat');
const CB_COLS = ['coyote'];   // the colours only a combat-aware app is offered
/* (the pocket squares' branch, merged 2026-11-16) the pocket square is offered on request too (an older app reads it as a suit), but unlike the
   new garments its colour, pattern and material rows are listed for every app, as main did (its flag, knowsPq(body), was read by nothing and
   went in R1-a, 2026-11-30: knownTypes(body).includes('pocketsquare') says the same) */
/* a known list from a caller that still passes the pocket square's flag (true / false) */
const knownOf = k => k === true ? ['pocketsquare'] : Array.isArray(k) ? k : [];
const CAS_P = ['white','cream','lightgrey','midgrey','grey','charcoal','black','navy','darknavy','blue','lightblue','steelblue','slate','green','olive','khaki','tan','brown','burgundy','wine','red','rust','pink','purple','gold'],
  CAS_A = ['white','cream','lightgrey','grey','charcoal','black','navy','blue','lightblue','red','burgundy','green','olive','tan','brown','gold','rust','pink'],
  KNIT_P = ['cream','white','lightgrey','midgrey','grey','charcoal','black','navy','darknavy','blue','steelblue','slate','green','olive','khaki','tan','taupe','brown','burgundy','wine','rust','red','gold'];
Object.assign(TYPE_COLORS, { tee: [CAS_P, CAS_A], polo: [CAS_P, CAS_A], henley: [CAS_P, CAS_A], sweater: [KNIT_P, CAS_A], sweatshirt: [CAS_P, CAS_A],
  hoodie: [CAS_P, CAS_A], qzip: [KNIT_P, CAS_A], cardigan: [KNIT_P, CAS_A],
  chore: [['navy','darknavy','blue','steelblue','olive','green','khaki','tan','stone','brown','rust','black','charcoal','grey','cream'], ['black','brown','navy','cream','white','tan','olive']],
  blouse: [['khaki','tan','stone','olive','brown','green','black','navy'], ['olive','brown','tan','khaki','black','green']] });
/* the tag's words for each new type and kind */
const OPT_WORDS = { tee: 'tee (T-shirt: short or long sleeves, no collar)', polo: 'polo (knit polo shirt: soft collar, short button placket)',
  henley: 'henley (collarless knit top with a short button placket)', sweater: 'sweater (pullover knit sweater: crewneck, V-neck or roll neck)',
  sweatshirt: 'sweatshirt (crewneck fleece or terry sweatshirt)', hoodie: 'hoodie (hooded sweatshirt, pullover or zip)',
  qzip: 'qzip (quarter-zip pullover: a zip at the neck)', cardigan: 'cardigan (button-front knit cardigan)',
  chore: 'chore (chore coat or field jacket: an unlined cotton work jacket with patch pockets, no lapel roll like a blazer)',
  blouse: 'blouse (military uniform coat, e.g. the OCP/Scorpion camouflage coat: name and service tapes over angled chest pockets, shoulder pockets with hook-and-loop, a zip front under a flap; not a chore jacket)' };
/** @type {[string[], string][]} the types and their pattern line */
const OPT_PAT_LINES = [
  [['tee','polo','henley','sweatshirt','hoodie'], 'solid, stripe (horizontal stripes, e.g. a Breton), heather (a mottled, marled mix of light and dark fibers of one color), other'],
  [['sweater','qzip','cardigan'], 'solid, heather (a mottled, marled mix of light and dark fibers of one color), cable (raised cable-knit ropes), stripe (horizontal stripes), other'],
  [['chore'], 'solid, other'],
  [['blouse'], 'camouflage (OCP, MultiCam, woodland: irregular blotches of several colors), solid, other']];
const DIAL_COLS = ['white','cream','silver','lightgrey','grey','slate','charcoal','black','navy','deepblue','blue','lightblue','green','olive','brown','burgundy','gold'];
const colorText = known => { const cb = knowsCombat(known), l = x => cb ? x : x.filter(c => !CB_COLS.includes(c)); return Object.entries(TYPE_COLORS).filter(([t]) => !OPT_TYPES.includes(t) || known.includes(t)).map(([t, [p, a]]) => `  ${t}: ${l(p).join(', ')} | ${l(a).join(', ')}`).join('\n')
  + `\n  watch dial: ${DIAL_COLS.join(', ')}`; };
/* the whole prompt for the request's known optional types (none: as it always was) */
const PQ_TYPE = 'pocketsquare (a handkerchief for the jacket\'s breast pocket, folded or laid flat), ';
const PQ_PATTERNS = `  pocketsquare:
    solid, border (a plain ground with a contrast edge, piping or rolled hem in another color: put the edge's color in secondaryColor),
    polka-dot, paisley, stripe, check, foulard (small repeating motif), woven (a textured solid, e.g. a linen slub or a woven grid), other
`;
const promptFor = known => { known = knownOf(known); const types = OPT_TYPES.filter(t => known.includes(t)), pq = known.includes('pocketsquare'), sock = knowsSock(known);
  const pats = OPT_PAT_LINES.map(([ts, l]) => /** @type {[string[], string]} */ ([ts.filter(t => known.includes(t)), l])).filter(([ts]) => ts.length).map(([ts, l]) => `  ${ts.join(', ')}:\n    ${l}\n`).join('');
  const acc = accOpts(known);
  let kinds = acc ? PROMPT_KINDS.replace(ACC_METAL[0], ACC_METAL[1]) : PROMPT_KINDS, head = pq ? PROMPT_HEAD.replace('tieclip, watch', 'tieclip, ' + PQ_TYPE + 'watch') : PROMPT_HEAD, ps = PROMPT_PATS;
  if (sock) { kinds = kinds.replace(SOCK_KINDS[0], SOCK_KINDS[1]); head = head.replace(SOCK_JSON[0], SOCK_JSON[1]); ps = ps.replace(SOCK_SECOND[0], SOCK_SECOND[1]).replace(SOCK_THIRD[0], SOCK_THIRD[1]); }
  const coat = knowsCoat(known); if (coat) kinds = kinds.replace(COAT_KINDS[0], COAT_KINDS[1]);
  const cbx = knowsCombat(known) ? COMBAT_LINE : '';
  return head + (types.length ? ',\n  ' + types.map(t => OPT_WORDS[t]).join(',\n  ') : '') + PROMPT_COLORS + colorText(known) + ps + pats + (pq ? PQ_PATTERNS : '') + (sock ? SOCK_PATTERNS : '') + (coat ? COAT_PATTERNS : '') + kinds
    + (known.includes('cargo') ? ', cargo (pants with patch cargo pockets on the thighs)' : '') + (acc ? PROMPT_TAIL.replace(ACC_LEATHER[0], ACC_LEATHER[1]).replace(ACC_BAND[0], ACC_BAND[1]) : PROMPT_TAIL) + (sock ? SOCK_TOE : '') + cbx; };
/* the sock pieces of the prompt (sockpat known): the patterns, the pattern's colours, the toe cap's own field */
/* the combat boot (knowsCombat): its style and colour, after everything else in the prompt */
const COMBAT_LINE = `

shoeStyle may also be combat: a military or tactical lace-up boot about 8 inches high or taller, with a deep lugged rubber sole, often
  speed-lace hooks at the top, nylon (cordura) side panels and a rough-out suede lower (desert, coyote, tan, black, olive). A short
  dress, chelsea or chukka boot is boot. For combat boots the secondaryColor is the sole's color ("none" when it matches the upper),
  and coyote is the military coyote brown (a muted mid brown between tan and brown, like the US Army's OCP boots).`;
const SOCK_KINDS = ['shoes, belt, socks, cufflinks', 'shoes, belt, cufflinks'];
const SOCK_JSON = ['"bezel":"..."}', '"bezel":"...","toeColor":"..."}'];
const SOCK_SECOND = [`  Socks: the color of a contrasting toe cap (the knitted tip over the toes, often a light heather gray on a dark sock), or "none"
  if the toe is the same color as the rest of the sock. A small logo or a heel in the same color as the sock does not count.`,
`  Socks: the pattern's second color (an argyle's diamonds, the stripes, the dots, the clock motif), or "none" for a plain or ribbed sock
  in one color. A contrasting toe cap or heel is not a pattern color: the toe cap goes in toeColor.`];
const SOCK_THIRD = ['(e.g. the second line color of a tattersall)', '(e.g. the second line color of a tattersall; on argyle socks the thin crossing lines; a third stripe color)'];
const SOCK_PATTERNS = `  socks:
    solid (one color, smooth), argyle (diamonds in two or more colors, often crossed by thin diagonal lines), stripe (bands around the
    leg, any width), polka-dot (small dots), ribbed (vertical knit ribs in one color), birdseye (a fine all-over knit of tiny light dots),
    nailhead (tiny pinpoint dots in an even grid), clock (a slim embroidered motif running up the side of the ankle on a plain sock),
    herringbone (small zigzag columns knitted tone on tone), other (any other design: a novelty print, a logo all over, fair isle, camo)
`;
const SOCK_TOE = `

toeColor — socks only: the color of a contrasting toe cap (the knitted tip over the toes, often a light heather gray on a dark sock),
  from the socks' line colors, or "none" if the toe is the same color as the rest of the sock. A small logo or a heel in the sock's own
  color does not count. "none" for every other type.`;
/* the accessory values the app has had since 2026-11-15 (CR-2-06: core.js BANDS, SHOE_NAP, BELT_MATS, METAL_TONES; a rubber or NATO strap was
   tagged leather, and the planner matched it to the shoes): offered, like the new garments' heather and cable, only to an app that names
   any new garment in its types (tagPatterns' rule), so an older app's request stays byte-identical; the picker's calls name none (their
   schema is near what the API compiles) */
const accOpts = known => (known || []).some(t => OPT_TYPES.includes(t));
const ACC_METAL = ['gold, silver or other (the case', 'gold, silver, two-tone (steel and gold together) or other (the case'];
const ACC_LEATHER = ['a smooth leather sneaker is calf.', 'a smooth leather sneaker is calf; shoes may also be nubuck (a fine, short nap, less shaggy than suede); a belt may be braided (woven leather strips) or canvas.'];
const ACC_BAND = ['band: bracelet (metal links) or leather (strap).', 'band: bracelet (metal links), leather (a leather strap), rubber (a rubber or silicone strap) or nato (a woven fabric strap).'];
const ACC_ENUMS = { metal: ['two-tone'], leather: ['nubuck', 'braided'], band: ['rubber', 'nato'] };
const PROMPT_HEAD = `Identify the single clothing item in this photo. Reply with one JSON object only, no prose, no code fences:
{"type":"...","primaryColor":"...","secondaryColor":"...","tertiaryColor":"...","pattern":"...","metal":"...","trouserKind":"...","shoeStyle":"...","leather":"...","dial":"...","band":"...","bezel":"..."}

type — one of:
  suit (suit jacket, or a jacket and trousers of the same cloth), blazer (odd jacket / sport coat), pants (dress trousers),
  shirt (dress shirt), tie, tieclip, watch, shoes, belt, socks, cufflinks, overcoat (wool topcoat), raincoat (trench or mac)`;
const PROMPT_COLORS = `

primaryColor — the dominant color of the main fabric (the leather for shoes and belts, the strap or bracelet for watches, the metal
  for tie clips). Use only a color from the item type's own list (main colors, before the |):
`;
const PROMPT_PATS = `
  (charcoal is near-black gray; darkgrey sits between charcoal and grey; midgrey is a medium gray, between grey and lightgrey;
  lightgrey is pale gray; steelblue is a dusty, grayed mid blue (denim-like); deepblue is a rich, saturated dark blue, brighter
  than navy; darknavy is navy so dark it is almost black; slate is a dark blue-gray, grayer than navy and bluer than charcoal;
  wine is a red-leaning burgundy; oxblood is a deep brownish red, the color of cordovan "color 8" shoes, darker and browner
  than burgundy; khaki is the light sandy beige of classic chinos and cotton dress trousers, lighter and greener than tan,
  which is a warmer, deeper camel brown; stone is the pale gray-beige of stone chinos, grayer and lighter than khaki;
  denim is the indigo blue of jeans (trousers only; a faded light-blue pair is lightblue);
  taupe is a grayish brown, between grey and tan;
  deeptaupe is a dark taupe, a deep grayish brown, darker and grayer than brown and much darker than taupe (a mink or
    espresso-gray suit whose brown is so muted it reads almost gray is deeptaupe, not brown; brown is a clearly warm, colored brown); rust is a burnt orange-brown;
  ivory is a warm off-white, between white and cream; beige is a pale sandy tan; mint is a pale green; periwinkle is a soft
  blue with a violet cast, between lightblue and blue; grey for cufflinks means gunmetal; a tie clip's color is its finish: silver, gold, rosegold, gunmetal, or an enamel color)

secondaryColor — the color of the stripe, check line, dot or motif, from the type's line colors (after the |). "none" if plain.
  Socks: the color of a contrasting toe cap (the knitted tip over the toes, often a light heather gray on a dark sock), or "none"
  if the toe is the same color as the rest of the sock. A small logo or a heel in the same color as the sock does not count.
tertiaryColor — a third distinct color in the pattern (e.g. the second line color of a tattersall), from the same, or "none".

pattern — pick the closest value from the list for the item's type:
  suit, blazer, pants:
    solid        plain cloth with no visible pattern
    pinstripe    very thin, crisp, evenly spaced lines (about 1 cm apart)
    chalk-stripe soft, fuzzy, wider lines spaced further apart than pinstripe
    herringbone  columns of small V / zigzag shapes in the weave
    birdseye     tiny repeating dots with a light center, like a bird's eye
    nailhead     tiny pinpoint dots in an even grid
    sharkskin    fine two-tone diagonal weave with a slight sheen
    houndstooth  small broken, jagged, four-pointed checks
    glen-check   Prince of Wales: blocks of small check alternating with larger check, often with a colored overcheck
    windowpane   thin lines forming large squares on a plain ground
    tweed        rough, flecked, multi-tone wool
    twill        plain color with a visible diagonal rib
    camouflage   military or hunting camo: irregular blotches of several colors with no grid (MultiCam/OCP, woodland, desert)
    other
  shirt:
    solid (smooth poplin or broadcloth), stripe (bold or bengal stripe), pinstripe (thin lines), fine-stripe (hairline stripes, very
    close together, reads almost solid), gingham (even two-color checks), tattersall (thin lines of two alternating colors forming
    checks), check (any other check or plaid), houndstooth (tiny broken checks), herringbone, oxford (basket-weave texture),
    pinpoint (very fine oxford weave), royal-oxford (pronounced, shiny basket weave), twill (fine diagonal rib), end-on-end
    (fil-a-fil: white and colored threads alternate, a fine heathered two-tone look), chambray (colored warp with white weft,
    slightly faded look), dobby (small repeating woven motif, tone on tone), woven (visible small cross-weave), textured (uneven,
    slubbed surface), fine-texture (barely visible texture up close), camouflage (military or hunting camo blotches), other
  tie:
    solid, woven (a textured solid: a fine basket/oxford weave or micro-check that reads as one color from a step away, often two-tone
    threads; put the second thread color in secondaryColor), stripe (diagonal/regimental), polka-dot, paisley, check (a visible check),
    tonal-check (a check or glen check woven in two close shades of one color,
    e.g. black on charcoal: subtle, but clearly not a solid; put the lighter shade in secondaryColor), foulard (small repeating geometric motif), knit, other
`;
const PROMPT_KINDS = `  tieclip, watch, shoes, belt, socks, cufflinks, overcoat, raincoat: solid

Use "solid" for suits, blazers and trousers whose weave is only visible up close and does not match a listed pattern.

metal — for watch, cufflinks and belt (the buckle; a tie clip has none: its color says it): gold, silver or other (the case and bracelet metal for watches). Otherwise null.

trouserKind — trousers (pants) only, otherwise null: dress (pressed wool or cotton dress trousers with a crease), chinos (casual
  cotton twill trousers, no crease, often with patch or slanted pockets), jeans (denim with rivets and five pockets)`;
const PROMPT_TAIL = `.

shoeStyle — shoes only, otherwise null: oxford (closed lacing, often a cap toe), derby (open lacing, the quarters sewn on top),
  loafer (no laces: penny, tassel, horsebit), boot (above the ankle: chelsea, chukka, dress boot), sneaker (trainers, any sport or
  minimal leather sneaker).

leather — shoes and belts: calf (smooth, moderate shine), cordovan (dense, deep glossy shine with rolling creases), suede (matte napped),
  patent (mirror gloss), pebble-grain (large tumbled grain), scotch-grain (fine embossed grain); sneakers may also be canvas (woven
  cotton) or knit (a knitted textile upper); a smooth leather sneaker is calf. Otherwise null.

dial, band, bezel — watches only, otherwise null:
  dial: the dial color, from the watch dial list above.
  band: bracelet (metal links) or leather (strap).
  bezel: fluted (finely ridged ring around the crystal) or smooth.`;
const PROMPT = promptFor([]), PROMPT_MEMO = new Map();
/* the prompt for a request's known types (memoized by them; at most 2^10 variants, in practice the older app's and the current one's) */
const promptOf = known => { known = knownOf(known); const k = known.join(','); if (!k) return PROMPT; let p = PROMPT_MEMO.get(k); if (!p) { p = promptFor(known); PROMPT_MEMO.set(k, p); } return p; };

const DEFAULT_MODEL = '@cf/meta/llama-3.2-11b-vision-instruct';
/* the field rules alone (from "type —"): Claude answers through structured output, so it gets no JSON template or "no code
   fences" line (those are for Workers AI, which reads PROMPT whole) */
const TAG_RULES = PROMPT.slice(PROMPT.indexOf('type —'));
const tagRules = known => { const p = promptOf(known || []); return p.slice(p.indexOf('type —')); };
const TAG_INTRO = 'Identify the single clothing item in the first photo.\n\n';
/* how to read the photos' colours, by the app's wb flag: true = it white-balanced them from a white reference, false = sent as the
   camera took them, absent (an older app) = not known. "Photos are white-balanced" in the system prompt and "judge as in daylight"
   in the rules said both at once (2026-11-13 audit) */
function lightText(wb) {
  if (wb === true) return 'The app white-balanced these photos from a white reference in the frame: take their colors as shown and do not shift them for warm or cool light; only allow for shadows, sheen and folds.';
  if (wb === false) return 'These photos are as the camera took them (the app found no white reference, so it did not correct them): judge the colors as they would look in neutral daylight, allowing for the light\'s cast (warm indoor light makes white look ivory and gray look beige) as well as for shadows, sheen and folds.';
  return 'These photos may or may not have been white-balanced. Judge the colors as they would look in neutral daylight: allow for a warm or cool cast only where the photo clearly has one (whites and grays look tinted), and for shadows, sheen and folds.';
}
const wbOf = body => (body && typeof body.wb === 'boolean' ? body.wb : undefined);

/* ---- Claude API ---- */
const CLAUDE_DEFAULT = 'claude-opus-5-5';
const COLOR_LIST = ['black','charcoal','darkgrey','grey','midgrey','lightgrey','white','cream','lightblue','blue','steelblue','deepblue','navy','darknavy','slate',
  'brown','tan','khaki','taupe','deeptaupe','rust','olive','green','burgundy','wine','oxblood','red','purple','pink','gold','silver','rosegold','gunmetal',
  'paleyellow','ivory','beige','lavender','periwinkle','mint','stone','denim'];   // per-type lists: TYPE_COLORS
const TYPE_LIST = ['suit','blazer','pants','shirt','tie','tieclip','pocketsquare','watch','shoes','belt','socks','cufflinks','overcoat','raincoat',...OPT_TYPES];
/* the types a tag may answer: the optional ones only when the request names them (knownTypes) */
const tagTypes = known => { known = knownOf(known); return TYPE_LIST.filter(t => !(OPT_TYPES.includes(t) || PQ_TYPES.includes(t)) || known.includes(t)); };
/* the tag's pattern enum (unchanged for an older app); the new garments' 'heather' and 'cable' join it when any of them is known.
   PATTERN_KEYS is every pattern key (/describe, the material cleaner) */
const PATTERN_LIST = ['solid','pinstripe','chalk-stripe','herringbone','birdseye','nailhead','sharkskin','houndstooth','glen-check','windowpane','tweed','twill',
  'stripe','gingham','tattersall','check','oxford','polka-dot','paisley','foulard','knit','other',
  'fine-stripe','pinpoint','royal-oxford','end-on-end','chambray','dobby','woven','textured','fine-texture','camouflage','tonal-check','border'];
const OPT_PATTERNS = ['heather','cable'], SOCK_NEW_PATTERNS = ['argyle','ribbed','clock'], PATTERN_KEYS = [...PATTERN_LIST, ...OPT_PATTERNS, ...SOCK_NEW_PATTERNS];
// (the socks' own patterns join only for an app that knows them: knowsSock)
const tagPatterns = known => [...((known || []).some(t => OPT_TYPES.includes(t)) ? [...PATTERN_LIST, ...OPT_PATTERNS] : PATTERN_LIST), ...(knowsSock(known) ? SOCK_NEW_PATTERNS : [])];
const tagKinds = known => ['dress','chinos','jeans', ...OPT_KINDS.filter(k => (known || []).includes(k))];
/* each colour key's sRGB hex: must match COLORS in core.js (tests/colouraudit.test.js); worker/describe.js tells Claude the shades */
const COLOR_HEX = { black: '#16161a', charcoal: '#3b3f46', darkgrey: '#5e6269', grey: '#8b8f96', midgrey: '#a2a4a8', lightgrey: '#babdc2', white: '#f6f6f3',
  cream: '#efe4c8', lightblue: '#a9c7e4', blue: '#3f6fb5', steelblue: '#56657f', deepblue: '#26326a', navy: '#1b2a4a', darknavy: '#1c1f2b', slate: '#3a3f4c',
  brown: '#5a3a22', tan: '#b8946a', khaki: '#c3b091', taupe: '#8b7d6b', deeptaupe: '#5f5449', rust: '#a4502a', olive: '#5b5d36', coyote: '#8f6a3c', green: '#2f6b4a',
  burgundy: '#6d1f2c', wine: '#7d2438', oxblood: '#4a1a1e', red: '#b3262e', purple: '#5d3a7a', pink: '#e3a5b4', gold: '#c9a227', silver: '#c3c6cb',
  rosegold: '#c98f7a', gunmetal: '#55595f', paleyellow: '#f1e6ac', ivory: '#f4efde', beige: '#dccbb0', lavender: '#c9bfe2', periwinkle: '#9ea8d4',
  mint: '#cfe6d4', stone: '#cbbfa3', denim: '#3e5c86' };
/* the patterns each item type offers: must match PATS_BY in core.js (tests/colouraudit.test.js) */
const SUIT_PATS = ['solid','pinstripe','chalk-stripe','herringbone','birdseye','nailhead','sharkskin','houndstooth','glen-check','windowpane','tweed','twill','camouflage','other'];
const PATTERN_BY_TYPE = { suit: SUIT_PATS, blazer: SUIT_PATS, pants: SUIT_PATS,
  shirt: ['solid','stripe','pinstripe','fine-stripe','gingham','tattersall','check','houndstooth','herringbone','oxford','pinpoint','royal-oxford','twill','end-on-end','chambray','dobby','woven','textured','fine-texture','camouflage','other'],
  tie: ['solid','woven','stripe','polka-dot','paisley','check','tonal-check','foulard','knit','other'],
  pocketsquare: ['solid','border','polka-dot','paisley','stripe','check','foulard','woven','other'] };
{ const top = ['solid','stripe','heather','other'], knit = ['solid','heather','cable','stripe','other'];
  Object.assign(PATTERN_BY_TYPE, { tee: top, polo: top, henley: top, sweater: knit, sweatshirt: top, hoodie: top, qzip: knit, cardigan: knit, chore: ['solid','other'], blouse: ['camouflage','solid','other'] }); }
// socks (2026-11-17, = core.js PATS_BY.socks; offered in the tag only to an app that knows them: knowsSock)
PATTERN_BY_TYPE.socks = ['solid','argyle','stripe','polka-dot','ribbed','birdseye','nailhead','clock','herringbone','other'];
// coats (2026-11-17, = core.js PATS_BY.overcoat / raincoat; offered in the tag only to an app that knows them: knowsCoat)
PATTERN_BY_TYPE.overcoat = ['solid','herringbone','houndstooth','check','glen-check','windowpane','tweed','other'];
PATTERN_BY_TYPE.raincoat = PATTERN_BY_TYPE.overcoat.slice();
/* what each item type is made of: must match MATERIALS_BY in core.js (tests/materials.test.js) */
const MATERIALS_BY = {
  suit: ['wool','wool blend','tropical wool','flannel','tweed','linen','linen blend','cotton','seersucker','cashmere','mohair blend','silk blend','moleskin','corduroy','velvet','polyester blend'],
  blazer: ['wool','wool blend','tropical wool','flannel','tweed','linen','linen blend','cotton','seersucker','cashmere','camel hair','hopsack','silk blend','jersey','corduroy','velvet','polyester blend'],
  pants: ['wool','wool blend','tropical wool','flannel','gabardine','cotton','cotton twill','denim','stretch denim','linen','linen blend','seersucker','moleskin','corduroy','tweed','polyester blend'],
  shirt: ['cotton','poplin','linen','linen blend','flannel','cotton blend','performance stretch','seersucker','polyester','polyester blend','silk','rayon','modal','lyocell','bamboo','wool','jersey','denim','corduroy'],
  tie: ['silk','grenadine','shantung','wool','wool blend','cashmere','linen','cotton','polyester'],
  pocketsquare: ['silk','linen','cotton','wool','silk blend','polyester'],
  socks: ['cotton','mercerized cotton','merino wool','wool blend','cashmere blend','bamboo','silk blend','synthetic blend'],
  overcoat: ['wool','wool blend','melton','cashmere','cashmere blend','tweed','camel hair','loden','alpaca','cotton'],
  raincoat: ['cotton gabardine','waxed cotton','rubberized cotton','nylon','polyester','waterproof shell'],
  // the new garments (2026-11-16)
  tee: ['cotton','jersey','pima cotton','slub cotton','cotton blend','linen','merino wool','polyester blend'],
  polo: ['piqué','cotton','jersey','pima cotton','merino wool','linen','cotton blend','polyester blend'],
  henley: ['cotton','jersey','waffle knit','slub cotton','cotton blend','merino wool','linen'],
  sweater: ['merino wool','lambswool','cashmere','cashmere blend','wool','wool blend','shetland wool','alpaca','mohair blend','cotton'],
  sweatshirt: ['cotton','fleece','french terry','loopback cotton','cotton blend','polyester blend'],
  hoodie: ['cotton','fleece','french terry','cotton blend','polyester blend','merino wool'],
  qzip: ['merino wool','lambswool','cashmere','wool','wool blend','cotton','fleece','polyester blend'],
  cardigan: ['merino wool','lambswool','cashmere','cashmere blend','wool','wool blend','alpaca','cotton'],
  chore: ['canvas','duck canvas','cotton twill','cotton','denim','moleskin','corduroy','wool','waxed cotton','linen'],
  blouse: ['nylon/cotton ripstop','cotton ripstop','cotton twill','polyester/cotton','cotton'] };
/* how well Claude can tell a material from a photo (the materials audit's tiers, 2026-11-15): a cloth plain to see may be high; a good
   bet from the look medium at most, and low without a close-up; a fiber the eye can't tell (wool vs blends, cashmere, cotton vs a
   blend, polyester) low at most; socks always low. The cleaner holds every answer to its tier, whatever Claude said */
const MAT_SEES = ['linen','seersucker','corduroy','velvet','tweed','flannel','denim','stretch denim','jersey','grenadine','knitted silk','waxed cotton','hopsack',
  'fleece','waffle knit','piqué','canvas','duck canvas','french terry'];   // (the new garments' plain-to-see cloths, 2026-11-16)
const MAT_LIKELY = ['tropical wool','gabardine','cotton gabardine','mohair blend','silk blend','camel hair','melton','moleskin','cotton','cotton twill','poplin','performance stretch','linen blend','shantung','rubberized cotton','loden',
  'slub cotton','loopback cotton','shetland wool'];
const MAT_LIKELY_BY = { tie: ['silk','wool','cashmere','cotton'], pocketsquare: ['silk','cotton','wool'] };
const CONF_RANK = { low: 0, medium: 1, high: 2 }, CONF_NAME = ['low', 'medium', 'high'];
const matCap = (key, type, closeup) => type === 'socks' ? 0 : MAT_SEES.includes(key) ? 2 : (MAT_LIKELY.includes(key) || (MAT_LIKELY_BY[type] || []).includes(key)) ? (closeup ? 1 : 0) : 0;
/* ---- the owner's own materials (2026-11-16, the owner's approved design): a material Claude names that is on no list is passed on
   with new:true (the app offers to add it); the owner's own, sent with each tag and reading as ownMaterials {type: [name]}, join the
   type's list for that call. A name is lower-case letters, spaces and hyphens, 2-24 characters, at most 3 words; never a pattern or
   weave word, a leather, a color or a non-answer (those stay "none", as before) */
const MAT_NAME_RE = /^[a-z][a-z -]{0,22}[a-z]$/;
const NOT_MAT_LEATHERS = ['leather', 'calf', 'calfskin', 'cordovan', 'shell cordovan', 'suede', 'nubuck', 'patent', 'patent leather', 'pebble grain', 'scotch grain', 'shearling', 'lambskin', 'goatskin', 'deerskin', 'pigskin', 'ostrich', 'alligator', 'crocodile', 'snakeskin', 'faux leather', 'vegan leather', 'pleather', 'bonded leather', 'suede leather'];
const NOT_MAT_WORDS = /\b(weave|woven|pattern|patterned|stripes?|striped|checks?|checked|plaid|tartan|leather|skin|unknown|unsure|unclear|none|other|n a|na|color|colour)\b/;
/* words no material name has, so an instruction can never ride in as one ("ignore the rules") */
const NOT_MAT_PROSE = /\b(the|a|an|and|or|to|is|are|be|you|your|i|me|my|it|this|that|ignore|disregard|forget|instructions?|rules?|system|prompt|assistant|user|answer|respond|reply|always|never|say|says|json|key|output|previous|above|below|now|please|must|should|tell)\b/;
function notMaterial(key) {
  if (!key || key === 'none') return true;
  if (NOT_MAT_LEATHERS.includes(key) || NOT_MAT_WORDS.test(key) || NOT_MAT_PROSE.test(key)) return true;
  if (PATTERN_KEYS.some(p => p.replace(/-/g, ' ') === key) || COLOR_LIST.includes(key.replace(/[ -]/g, ''))) return true;
  return ['royal oxford', 'oxford cloth', 'herringbone twill', 'basketweave', 'basket weave', 'pin point', 'end on end', 'fil a fil', 'satin', 'twill', 'jacquard', 'brocade', 'pique', 'piqué'].includes(key);
}
/* one name tidied to the material form, or '' when it is not one: lower case, hyphens and spaces only, never markup or prompt text */
function matName(v) {
  const s = String(v ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!MAT_NAME_RE.test(s) || /  |--/.test(s) || s.split(' ').length > 3 || notMaterial(s.replace(/-/g, ' '))) return '';
  return s;
}
/* the app's ownMaterials -> {type: [name]} (types with a list only, at most 20 names each, none already on the standard list) */
function cleanOwnMaterials(o) {
  const out = {};
  if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
  for (const [t, l] of Object.entries(o)) {
    if (!MATERIALS_BY[t] || !Array.isArray(l)) continue;
    const names = [];
    for (const v of l) { const n = matName(v); if (n && !MATERIALS_BY[t].includes(n) && !names.includes(n)) names.push(n); if (names.length >= 20) break; }
    if (names.length) out[t] = names;
  }
  return out;
}
/* the owner's materials for Claude (in the owner's cached text: the same from call to call) */
function ownMaterialsText(own) {
  const e = Object.entries(own || {}).filter(([, l]) => l.length);
  return e.length ? '\n\nMaterials the owner added (answer with the name, like a listed material, for the item types shown):\n' + e.map(([t, l]) => `  ${t}: ${l.join(', ')}`).join('\n') : '';
}
/* Claude's material answer -> {key, confidence, why} (key one of the type's materials, one of the owner's, a new name with new:true, or
   'none'), or null when the type has no list or there is no answer. A key that only repeats the pattern (an end-on-end shirt "made of"
   end-on-end), a weave, a leather or a color is 'none'. An owner's or a new material is medium at most (and Claude is told a fiber
   without a close-up is low) */
function cleanMaterial(m, type, pats, closeup, own) {
  const list = MATERIALS_BY[type];
  if (!list || !m || typeof m !== 'object') return null;
  const why = String(m.why ?? '').replace(/[<>\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);
  let key = String(m.key ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  const same = (Array.isArray(pats) ? pats : [pats]).filter(Boolean).map(p => String(p).toLowerCase().replace(/-/g, ' '));
  if (same.includes(key) || same.includes(key.replace(/-/g, ' '))) key = 'none';
  if (key === 'pique' && list.includes('piqué')) key = 'piqué';   // (a polo's piqué written without its accent)
  const asked = CONF_RANK[m.confidence] ?? 0;
  if (key !== 'none' && list.includes(key)) return { key, confidence: CONF_NAME[Math.min(asked, matCap(key, type, !!closeup))], why };
  const name = key === 'none' ? '' : matName(key), mine = name && ((own && own[type]) || []).includes(name);
  if (!name) return { key: 'none', confidence: 'low', why };
  const cap = type === 'socks' ? 0 : 1;
  return { key: name, confidence: CONF_NAME[Math.min(asked, cap)], why, ...(mine ? {} : { new: true }) };
}
/* the material's rules for Claude (the photo tagger's single item and the close-up reader's pattern half) */
/* (2026-11-16) the rules with the material rows of the given types; with any of the new garments, a line on their plain-to-see cloths.
   MATERIAL_RULES (/describe's close-up reader, every type) has them all; the tag's (materialExtra) only the request's known types */
const materialRules = types => MATERIAL_RULES_TEXT.replace('@@ROWS@@', types.map(t => `    ${t}: ${MATERIALS_BY[t].join(', ')}`).join('\n'))
  .replace('@@NEW@@', types.some(t => OPT_TYPES.includes(t)) ? `
    high also for the casual pieces' plain-to-see cloths: fleece (a brushed, fuzzy face), waffle knit (a grid of small square cells),
      piqué (a polo's fine honeycomb texture), canvas and duck canvas (a stiff, heavy plain cotton), french terry (loops on the inside);` : '');
const MATERIAL_RULES_TEXT = `material — what the item is made of, from its type's material list below (the owner's own included), or "none":
  key: one material from the list for the item's type, or "none". "none" is always allowed, and it is the right answer when no listed
    material clearly fits or you cannot tell: never force the nearest one.
    Only when you can clearly tell the cloth is a material that is on no list (for example cupro on a shirt), give its plain name
    instead: lower-case, one to three words, letters only (the app offers to add it). Never a brand, a pattern or weave, a leather or
    a color; when unsure, "none".
  confidence:
    high only for a cloth that is plain to see: linen (slubs, sharp creases), seersucker (puckered stripes), corduroy (wale ribs),
      velvet (pile sheen), tweed, flannel (fuzzy nap, blurred weave), denim, jersey (knit loops), grenadine (open gauze), waxed cotton,
      hopsack (basket weave);@@NEW@@
    medium at most for a good bet from the look, and only with a close-up: tropical wool (open, grainy weave), gabardine, mohair (dry,
      glassy sheen), silk blend (sheen, slubs), camel hair, melton (smooth felted face), moleskin, cotton, poplin, a silk tie,
      performance stretch (sheen, cling);
    low for a fiber the eye cannot tell: wool vs wool blend vs polyester blend, cashmere vs wool, cotton vs cotton blend, a shirt's
      polyester, silk, rayon, modal, lyocell, bamboo or wool, every sock fiber, mercerized cotton, alpaca. Without a close-up, any fiber is low.
  Never give the pattern or weave as the material: a herringbone, twill, oxford, pinpoint, end-on-end, chambray or dobby look is the
    pattern; the material is the fiber or cloth it is woven in.
  why: one short line for the owner on what you saw.
  Materials per type:
@@ROWS@@`;
const MATERIAL_RULES = materialRules(Object.keys(MATERIALS_BY));
/* the material rows of the types a tag may answer (the older app's: exactly as before) */
const matTypes = known => Object.keys(MATERIALS_BY).filter(t => !OPT_TYPES.includes(t) || (known || []).includes(t));
/* the schema's part: key a plain string for the tagger (one schema for every type: an enum of every type's materials would grow the
   grammar), the type's own list for the reader (its type is known) */
const materialSchema = list => ({ type: 'object', additionalProperties: false, required: ['key', 'confidence', 'why'],
  properties: { key: list ? { type: 'string', enum: [...list, 'none'] } : { type: 'string' }, confidence: { type: 'string', enum: ['high', 'medium', 'low'] }, why: { type: 'string' } } });
const orNull = values => ({ anyOf: [{ type: 'string', enum: values }, { type: 'null' }] });
// Structured output: the reply is guaranteed to be JSON matching this schema.
const TAG_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['type','primaryColor','secondaryColor','tertiaryColor','pattern','metal','leather','dial','band','bezel','trouserKind','shoeStyle'],
  properties: {
    type: { type: 'string', enum: tagTypes([]) },   // (tagSchema adds the new garments for an app that knows them: knownTypes)
    primaryColor: { type: 'string', enum: COLOR_LIST },
    secondaryColor: { type: 'string', enum: [...COLOR_LIST, 'none'] },
    tertiaryColor: { type: 'string', enum: [...COLOR_LIST, 'none'] },
    pattern: { type: 'string', enum: PATTERN_LIST },
    metal: orNull(['gold','silver','other']),
    leather: orNull(['calf','cordovan','suede','patent','pebble-grain','scotch-grain','canvas','knit']),
    trouserKind: orNull(['dress','chinos','jeans']),
    shoeStyle: orNull(['oxford','derby','loafer','boot','sneaker']),
    dial: orNull(DIAL_COLS),
    band: orNull(['bracelet','leather']),
    bezel: orNull(['fluted','smooth']),
  },
};
/* ---- per-request additions to the tagger ----
   custom: colours and patterns the owner added in the app ({colors:[{key,name,hex,base,types,accent}], patterns:[{key,name,types,base,desc}]})
   extend the enums and the prompt; a single-item tag also asks for confidence, a runner-up, a suggested new colour or pattern
   when nothing listed fits, and a box on plain cloth (the app measures the colour there). */
// own colour and pattern keys: ownkeys.js, the one rule (app core.js OWN_COL_RE / OWN_PAT_RE)
const KEY_RE = OWN_COL_RE, PKEY_RE = OWN_PAT_RE, HEX_RE = /^#[0-9a-f]{6}$/i;
const txt = (v, n) => String(v ?? '').replace(/[^\w ,.;:'()\/&-]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
// an own colour's or pattern's name: letters and digits of any script (an Arabic name was emptied by txt), the app's own punctuation
const ownTxt = (v, n) => String(v ?? '').replace(/[^\p{L}\p{M}\p{N} ,.،'’()\/+-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, n);
function cleanCustom(c) {
  c = c && typeof c === 'object' ? c : {};
  const types = t => (Array.isArray(t) ? t : []).filter(x => TYPE_LIST.includes(x));
  const colors = (Array.isArray(c.colors) ? c.colors : []).filter(x => x && KEY_RE.test(x.key) && HEX_RE.test(x.hex)).slice(0, 40)
    .map(x => ({ key: x.key, name: ownTxt(x.name, 30) || x.key.slice(3), hex: x.hex.toLowerCase(), types: types(x.types), accent: !!x.accent }));
  const patterns = (Array.isArray(c.patterns) ? c.patterns : []).filter(x => x && PKEY_RE.test(x.key)).slice(0, 40)
    .map(x => ({ key: x.key, name: ownTxt(x.name, 30) || x.key.slice(4), types: types(x.types), desc: txt(x.desc, 160) }));
  return { colors, patterns };
}
const CONF = { type: 'string', enum: ['high', 'medium', 'low'] };
const SUGGEST = { anyOf: [{ type: 'object', additionalProperties: false, required: ['name', 'why'],
  properties: { name: { type: 'string' }, why: { type: 'string' } } }, { type: 'null' }] };
const BOX = { type: 'object', additionalProperties: false, required: ['x', 'y', 'w', 'h'],
  properties: { x: { type: 'integer' }, y: { type: 'integer' }, w: { type: 'integer' }, h: { type: 'integer' } } };
/* a striped, checked or plaid cloth in words and colours: its description is saved as item.patternText, whose words the painter and the
   swatches read (assemble.js asmClothOf / asmLinen, asm-color.js asmCuFine / asmCmMat, today.js ovlGrain) and photos.js lookSig keys; then the drawing's scale and direction, and as
   the drawing's colours when the app can't read them from the photo */
const WEAVE = { type: 'object', additionalProperties: false, required: ['layout', 'direction', 'repeatsAcross', 'colours', 'crossing', 'description'],
  properties: {
    layout: { type: 'string', enum: ['stripes', 'stripes-with-crossing-lines', 'check', 'plaid', 'other'] },
    direction: { type: 'string', enum: ['upper-left to lower-right', 'lower-left to upper-right', 'vertical', 'horizontal'] },
    repeatsAcross: { type: 'number' },
    colours: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['name', 'hex', 'width'],
      properties: { name: { type: 'string' }, hex: { type: 'string' }, width: { type: 'string', enum: ['hairline', 'narrow', 'medium', 'wide'] } } } },
    crossing: { type: 'string' },
    description: { type: 'string' },
  } };
/* freeColors (the app's colour picker, "Ask Claude"): Claude's own reading of each colour, not limited to the list */
const FREE_COL = { type: 'object', additionalProperties: false, required: ['name', 'hex'], properties: { name: { type: 'string' }, hex: { type: 'string' } } };
const OWN_COLORS = { type: 'object', additionalProperties: false, required: ['primary', 'secondary', 'tertiary'],
  properties: { primary: FREE_COL, secondary: { anyOf: [FREE_COL, { type: 'null' }] }, tertiary: { anyOf: [FREE_COL, { type: 'null' }] } } };
const FREE_EXTRA = `
ownColors — your own reading of each color as you actually see it, NOT limited to the lists above: for primary, secondary and
  tertiary (the same roles as primaryColor, secondaryColor, tertiaryColor; null where those are "none"), a short color name a
  tailor would use (e.g. "mushroom", "bottle green", "ink navy"; plain lower-case words) and its sRGB hex as the cloth looks in
  even daylight, judged mainly from the close-up. If a listed color is truly right, you may give its name.`;
/* freePattern (the app's pattern picker, "Ask Claude"): Claude's own name for the pattern or weave, not limited to the list */
const OWN_PATTERN = { type: 'object', additionalProperties: false, required: ['name', 'description', 'fits'],
  properties: { name: { type: 'string' }, description: { type: 'string' }, fits: { type: 'boolean' } } };
const FREE_PAT_EXTRA = `
ownPattern — the pattern or weave in your own precise words, NOT limited to the list above, judged mainly from the close-up:
  name: what a tailor or cloth merchant would call it, short and lower-case (e.g. "broken twill", "shepherd's check",
  "prince of wales check with overcheck", "basketweave", "micro houndstooth", "twill with a faint windowpane");
  description: one sentence on how it looks (structure, scale, colors, how strong), for the owner and for drawing it;
  fits: true only when the listed pattern you put in "pattern" already names it fully, false when your name says more.`;
/* known: the request's optional types and kinds (knownTypes; none = the schema as it always was) */
function tagSchema(custom, single, free, freePat, known = []) { known = knownOf(known);
  const cols = [...COLOR_LIST, ...(knowsCombat(known) ? CB_COLS : []), ...custom.colors.map(c => c.key)], pats = [...tagPatterns(known), ...custom.patterns.map(p => p.key)];
  // (not on the picker's calls, free / freePat: their schema is near what the API compiles)
  const acc = accOpts(known) && !free && !freePat ? Object.fromEntries(Object.entries(ACC_ENUMS).map(([k, v]) => [k, orNull([...TAG_SCHEMA.properties[k].anyOf[0].enum, ...v])])) : {};
  /** @type {typeof TAG_SCHEMA.properties & Record<string, object>} the schema's fields: TAG_SCHEMA's and those added below */
  const props = { ...TAG_SCHEMA.properties, ...acc, type: { type: 'string', enum: tagTypes(known) }, trouserKind: orNull(tagKinds(known)), ...(knowsCombat(known) ? { shoeStyle: orNull([...TAG_SCHEMA.properties.shoeStyle.anyOf[0].enum, 'combat']) } : {}),
    primaryColor: { type: 'string', enum: cols }, secondaryColor: { type: 'string', enum: [...cols, 'none'] },
    tertiaryColor: { type: 'string', enum: [...cols, 'none'] }, pattern: { type: 'string', enum: pats } };
  // a sock's toe cap (sockpat known; never on the picker's calls, which don't name it): a plain string, not another enum of every colour
  // (the accents' reason: the schema stays well under what the API compiles); cleanTag keeps a known key or 'none'
  const sock = knowsSock(known) && !free && !freePat, req = sock ? [...TAG_SCHEMA.required, 'toeColor'] : TAG_SCHEMA.required;
  if (sock) props.toeColor = { type: 'string' };
  if (!single) return { ...TAG_SCHEMA, properties: props, required: req };
  Object.assign(props, {
    confidence: { type: 'object', additionalProperties: false, required: ['type', 'primaryColor', 'pattern'], properties: { type: CONF, primaryColor: CONF, pattern: CONF } },
    altColor: { type: 'string', enum: [...cols, 'none'] }, altPattern: { type: 'string', enum: [...pats, 'none'] },
    newColor: SUGGEST, newPattern: SUGGEST, clothBox: { anyOf: [BOX, { type: 'null' }] },
    patternBox: { anyOf: [BOX, { type: 'null' }] }, weave: { anyOf: [WEAVE, { type: 'null' }] },
  });
  if (free) props.ownColors = OWN_COLORS;
  if (freePat) props.ownPattern = OWN_PATTERN;
  // the material (2026-11-15, the Add card's suggestion): only on the plain single tag, never with the picker's extras (the schema
  // with ownColors is near what the API compiles)
  // the accents too (2026-11-16), on the same plain tag only
  const mat = !free && !freePat;
  if (mat) { props.material = materialSchema(null); props.accents = ACCENT_SCHEMA; }
  return { ...TAG_SCHEMA, properties: props, required: [...req, 'confidence', 'altColor', 'altPattern', 'newColor', 'newPattern', 'clothBox', 'patternBox', 'weave', ...(free ? ['ownColors'] : []), ...(freePat ? ['ownPattern'] : []), ...(mat ? ['material', 'accents'] : [])] };
}
/* ---- accents (2026-11-16, the owner's approved job "keep an item's extra colors"): up to ACCENT_MAX colors beyond the three main ones
   (a five-color paisley tie, a multi-color plaid), most visible first, as color keys (the list's, or the owner's own). Asked on the plain
   single tag, the multi-item tag and the close-up reader's color half; never with the picker's extras (freeColors / freePattern: that
   schema is near what the API compiles). The items are a plain string, not an enum: an enum of every color made the plain tag's schema
   larger than the freeColors one the API compiles (tests/tagaccents.test.js); the cleaner keeps only known keys. An app from before the
   field ignores it. ---- */
const ACCENT_MAX = 4;
const ACCENT_SCHEMA = { type: 'array', items: { type: 'string' } };
const ACCENT_TAIL = `most visible first, each a color key from this full list (not only the type's list) or one of the owner's own color keys:
  ${COLOR_LIST.join(', ')}.
  Small specks, logos, labels, shadows and the white paper don't count; never repeat those three; [] when none (a plain cloth, or one of
  three colors or fewer).`;
const ACCENT_RULES = `accents — up to ${ACCENT_MAX} further distinct colors visible in the pattern beyond the three above (primaryColor, secondaryColor and
  tertiaryColor; e.g. the gold and red of a five-color paisley tie, the extra lines of a multi-color plaid), ${ACCENT_TAIL}`;
const ACCENT_READ_RULES = `accents — up to ${ACCENT_MAX} further distinct colors visible in the pattern beyond the item's main, second and third colors (given
  with the item below) and the main color you read, ${ACCENT_TAIL}`;
/* a sock's toe cap (2026-11-17): a known colour key (the owner's own too; "light gray" = lightgrey) or 'none' */
function cleanToe(v, own) { const k = cleanAccents([v], [], own)[0]; return k || 'none'; }
/* Claude's accents -> up to ACCENT_MAX known keys (letters only, lower case, "light blue" = lightblue, gray = grey), none of main (the three
   main colors, and any other key to leave out), no repeats; [] for anything else */
function cleanAccents(list, main, own) {
  if (!Array.isArray(list)) return [];
  const ok = new Set([...COLOR_LIST, ...(Array.isArray(own) ? own : [])]), skip = new Set((main || []).filter(Boolean)), out = [];
  for (const v of list.slice(0, 20)) {
    const raw = String(v ?? '').toLowerCase().trim(), k = ok.has(raw) ? raw : raw.replace(/gray/g, 'grey').replace(/[^a-z0-9]/g, '');   // (own keys may hold digits: ownkeys.js)
    if (!ok.has(k) || skip.has(k) || out.includes(k)) continue;
    out.push(k); if (out.length >= ACCENT_MAX) break;
  }
  return out;
}
/* the single tag's material rules, in the cached prompt after SINGLE_EXTRA (a tag with the picker's extras has no material) */
const materialExtra = known => `
${materialRules(matTypes(known))}
  (For shoes, belts, watches, cufflinks and tie clips the material is always "none": their leather, band and metal have their own fields.)
${ACCENT_RULES}`;   // (the accents' rule rides with the material's: both are asked on exactly the plain single tag)
const MATERIAL_EXTRA = materialExtra([]);
function customText(custom) {
  let t = '';
  if (custom.colors.length) t += `\n\nColors the owner added (answer with the key, like any listed color, for the item types shown):\n`
    + custom.colors.map(c => `  ${c.key} = ${c.name} (${c.hex}), for ${c.types.join(', ') || 'any type'}${c.accent ? ', also as a stripe or motif color' : ''}`).join('\n');
  if (custom.patterns.length) t += `\n\nPatterns the owner added (answer with the key, for the item types shown):\n`
    + custom.patterns.map(p => `  ${p.key} = ${p.name}: ${p.desc || 'no description'} (${p.types.join(', ') || 'any type'})`).join('\n');
  return t;
}
const SINGLE_EXTRA = `

Also give:
confidence — for type, primaryColor and pattern: high (clearly visible), medium, or low (guessing).
altColor, altPattern — your second choice for the main color and the pattern, or "none" if nothing else is plausible.
newColor — when NONE of the colors allowed for this type (the owner's included) is a good match for the main color, give
  {"name": a short common name for the real color, "why": one line on how it differs from the closest listed one}; otherwise null.
  Still put the closest allowed color in primaryColor.
newPattern — the same for the pattern or weave: when no listed pattern fits (you would answer "other"), give {"name", "why": one
  line describing how it looks}; otherwise null. Still put the closest listed pattern in pattern.
clothBox — a rectangle on a plain, evenly lit area of the main cloth in the FIRST photo (no folds, shadows, buttons, labels,
  lining or background), in thousandths of that photo (x, y = top-left corner, w, h = size, all 0-1000), so the app can measure
  its color; null if there is no such area.
patternBox — for a striped, checked or plaid item, or one with a small figure repeated all over (a neat or foulard, dots): the largest rectangle of the FIRST photo that lies entirely on the patterned
  cloth (no background, knot, collar or edges; on a jacket the front panel beside the buttons, clear of lapels and pockets; on a
  shirt the body, clear of the collar and placket), in thousandths like clothBox, so the app can read the pattern's colors; null otherwise.
weave — for a striped, checked or plaid item (null for solids and fine weaves): its pattern as precisely as you can, from the
  close-up when there is one:
  layout: stripes, stripes-with-crossing-lines (stripes with finer lines running the other way), check, plaid, or other;
  direction: which way the main stripes run in the photo, as the viewer sees them (look carefully: follow one stripe from where it
    enters the tie to where it leaves);
  repeatsAcross: how many times the whole color sequence repeats across the item's widest part (0.5 if one repeat is twice as wide;
    for a pinstripe or chalk-stripe jacket, the number of stripes across its front, often 20 to 40);
  colours: one full repeat of the stripe sequence in order, each band with a plain name, an sRGB hex as seen, and its width
    (a pinstripe suit: the ground, then the stripe as a hairline; a gingham: the two colors);
  crossing: the lines that run the other way (colors, how fine, how far apart), or "" if none;
  description: one sentence on the pattern for the owner and the app's painter: the order and colors of the bands, which color
  dominates, the crossing lines, and the cloth's weave and finish in a tailor's words (fine worsted, flannel, linen, twill,
  herringbone, seersucker, corduroy). Leave out the direction (the app measures it).`;
/* what the app measured (Lab after white balance), to weigh against what is seen */
function measuredText(m) {
  if (!m || !Array.isArray(m.lab) || m.lab.length !== 3) return '';
  // near: a listed key or an own one (own keys may hold digits since fix round 3: ownrot1; CR-2-05)
  const lab = m.lab.map(v => Math.round(+v || 0)), near = (Array.isArray(m.near) ? m.near : []).slice(0, 3)
    .filter(n => n && (COLOR_LIST.includes(n.c) || KEY_RE.test(n.c))).map(n => `${n.c} (ΔE ${(+n.d || 0).toFixed(1)})`);
  return `\n\nThe app measured the cloth's color ${m.src === 'closeup' ? 'in the close-up' : 'in the photo'} after white balance: CIELAB L*${lab[0]} a*${lab[1]} b*${lab[2]}`
    + (HEX_RE.test(m.hex || '') ? ` (${m.hex})` : '') + (near.length ? `; nearest of the owner's colors: ${near.join(', ')}` : '') + '. '
    + (m.ref ? 'A white reference was in the frame, so its lightness is reliable.' : 'There was no white reference, so its lightness may be off by the camera\'s exposure; hue and saturation are more reliable.')
    + ' Use it together with what you see.'
    + (near.length ? ' How colorful a cloth is (its a* and b*) is hard to judge by eye, and a muted color easily passes for its more saturated neighbor, so weigh the measured hue and saturation. If you choose a primaryColor other than the nearest measured one, give the nearest measured one as altColor.' : '');
}
/* the owner's earlier corrections of the tagger (AI said -> owner chose), to lean the same way */
const FIX_FIELDS = ['type', 'primaryColor', 'secondaryColor', 'pattern'];
function correctionsText(list) {
  const l = (Array.isArray(list) ? list : []).filter(f => f && FIX_FIELDS.includes(f.field) && TYPE_LIST.includes(f.type)
    && /^[a-z][a-z0-9-]{0,31}$/.test(f.from || '') && /^[a-z][a-z0-9-]{0,31}$/.test(f.to || '') && f.from !== f.to).slice(-20);
  return l.length ? `\n\nThe owner corrected these tags on earlier items (you said -> owner chose); lean the same way on similar items:\n`
    + l.map(f => `  ${f.type} ${f.field}: ${f.from} -> ${f.to}`).join('\n') : '';
}

const CLAUDE_SYSTEM = 'You are a menswear expert who labels clothing photos for a wardrobe app.\nWrite every word the owner reads (name, why, ask, hints) in American English.';
/* each call to Claude: at most 3 minutes an attempt; one retry after 2 s, or the API's retry-after up to 20 s */
const CLAUDE_MS = 180000, CLAUDE_RETRY_MS = 2000, CLAUDE_RETRY_MAX = 20000;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CLIENT_GONE = { status: 499, body: { error: 'gone', detail: 'The app closed before the answer came.' } };
async function tagWithClaude(env, image, opts = {}) {
  const m = image.match(/^data:(image\/[\w.+-]+);base64,(.*)$/s);
  if (!m) return { status: 400, body: { error: 'no image' } };
  /* The order is the cache's: the system prompt holds the fixed instructions (opts.prompt, the same for every call of a kind) with
     the first cache point, then the owner's colours, patterns and corrections (opts.owner, the same from call to call) with the
     second; the photos and what changes with each call (opts.text: the close-up note, the light, the measurement) come last.
     The fixed text used to follow the photos, so nothing could be cached. A prefix under the model's minimum is simply not cached */
  return claudeCall(env, { ...opts, model: env.CLAUDE_MODEL || CLAUDE_DEFAULT, system: CLAUDE_SYSTEM + '\n\n' + (opts.prompt || TAG_INTRO + TAG_RULES),
    schema: opts.schema || TAG_SCHEMA, content: [
      { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } },
      ...(opts.closeup ? [{ type: 'image', source: { type: 'base64', media_type: opts.closeup[1], data: opts.closeup[2] } }] : []),
      { type: 'text', text: [opts.closeup ? 'The first photo is the whole item. The second is a close-up of its cloth: use it for the weave, the pattern and the exact color.' : '', lightText(opts.wb), (opts.text || '').trim()].filter(Boolean).join('\n\n') },
    ] });
}
/* one call to Claude (tagWithClaude's photos, worker/describe.js's words): opts {model, system (the fixed text, first cache point),
   owner (the owner's own lists, second cache point), content (the user message's blocks: what changes per call), schema, effort,
   maxTokens, signal, what (the log's word)} -> {status, body}; the headers, refusal fallback, retry, time limit, stop reasons, token log */
async function claudeCall(env, opts) {
  const model = opts.model || CLAUDE_DEFAULT;
  const headers = { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' };
  const cached = t => ({ type: 'text', text: t, cache_control: { type: 'ephemeral' } });
  const body = {
    model,
    max_tokens: opts.maxTokens || 4000,    // thinking counts toward this; a single item's JSON is ~100 tokens
    output_config: { effort: opts.effort || 'low', format: { type: 'json_schema', schema: opts.schema } },
    system: [cached(opts.system), ...(opts.owner && opts.owner.trim() ? [cached(opts.owner.trim())] : [])],
    messages: [{ role: 'user', content: opts.content }],
  };
  // If a safety classifier declines (very unlikely for clothing photos), let the API retry on its recommended model.
  if (/opus|fable|sonnet-5-5/.test(model)) { body.fallbacks = 'default'; headers['anthropic-beta'] = 'server-side-fallback-2026-07-01'; }
  const sent = JSON.stringify(body), pause = env.CLAUDE_RETRY_MS != null ? +env.CLAUDE_RETRY_MS || 0 : CLAUDE_RETRY_MS;   // (tests set it to 0)
  let r, out;
  // one automatic retry on an overloaded or failing API (429, 529, 5xx: refused, so not billed), after its retry-after or a short
  // pause; every attempt has a time limit (CLAUDE_MS). A dropped connection is not retried (CR-2-11): the API may already have taken
  // the request and billed it, and a retry would pay a second time; the app's Try again is a tap
  // opts.signal: the app's request (req.signal). An app closed mid-reading drops its connection: the reading stops there, and the
  // handler, seeing a status other than 200, gives the count back (the audit of 2026-11-14: a reading killed mid-way was still counted)
  const gone = () => !!(opts.signal && opts.signal.aborted);
  for (let attempt = 1; ; attempt++) {
    if (gone()) return CLIENT_GONE;
    const limit = AbortSignal.timeout(CLAUDE_MS), signal = opts.signal && AbortSignal.any ? AbortSignal.any([limit, opts.signal]) : limit;
    try { r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers, body: sent, signal }); }
    catch (e) {
      if (gone()) return CLIENT_GONE;
      if (e && e.name === 'TimeoutError') return { status: 504, body: { error: 'ai', detail: `Claude took over ${CLAUDE_MS / 60000} minutes to answer. Try again.` } };
      console.log(`Claude API: the connection dropped (${String(e && e.message)}); not retried`);
      return { status: 502, body: { error: 'ai', detail: 'Could not reach the Claude API: ' + String(e && e.message) } };
    }
    if (attempt < 2 && (r.status === 429 || r.status >= 500)) {
      const after = Math.min(CLAUDE_RETRY_MAX, Math.max(pause, (+r.headers.get('retry-after') || 0) * 1000));
      console.log(`Claude API ${r.status}; trying again in ${after} ms`);
      try { await r.body?.cancel(); } catch { }
      await sleep(after); continue;
    }
    out = await r.json().catch(() => null);
    break;
  }
  if (!r.ok) {
    const msg = out && out.error && out.error.message || `HTTP ${r.status}`;
    const hint = r.status === 401 ? ' (check the ANTHROPIC_API_KEY secret)' : /credit|billing/i.test(msg) ? ' (add credits in the Claude Console: Billing)' : r.status === 429 ? ' (rate limited; try again shortly)' : r.status === 529 ? ' (overloaded; try again shortly)' : '';
    return { status: 502, body: { error: 'ai', detail: `Claude API: ${msg}${hint}` } };
  }
  if (!out) return { status: 502, body: { error: 'ai', detail: 'Claude API: an answer that was not JSON' } };
  if (out.stop_reason === 'refusal') return { status: 502, body: { error: 'ai', detail: opts.what === 'described' ? 'Claude declined to answer this description.' : 'Claude declined to label this photo.' } };
  if (out.stop_reason === 'max_tokens') return { status: 502, body: { error: 'ai', detail: 'Claude ran out of tokens before answering.' } };
  const text = (out.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
  const u = out.usage || {};
  console.log(`${opts.what || 'tagged'} by Claude (${out.model}); tokens in ${u.input_tokens}, cache read ${u.cache_read_input_tokens || 0}, cache written ${u.cache_creation_input_tokens || 0}, out ${u.output_tokens}`);
  try { return { status: 200, body: { ...JSON.parse(text), model: out.model } }; }
  catch { return { status: 502, body: { error: 'unparseable model output', detail: text.slice(0, 300) } }; }
}

/* the extra single-item fields, tidied: suggestion text kept short and plain, the cloth box inside the photo */
function cleanTag(t, opts = {}) {
  const sug = v => v && typeof v === 'object' && txt(v.name, 30) ? { name: txt(v.name, 30), why: txt(v.why, 200) } : null;
  const clamp = v => Math.max(0, Math.min(1000, Math.round(+v || 0)));
  let box = null;
  if (t.clothBox && typeof t.clothBox === 'object') { const x = clamp(t.clothBox.x), y = clamp(t.clothBox.y);
    box = { x, y, w: Math.max(1, Math.min(1000 - x, clamp(t.clothBox.w))), h: Math.max(1, Math.min(1000 - y, clamp(t.clothBox.h))) }; }
  const boxOf = b => { if (!b || typeof b !== 'object') return null; const x = clamp(b.x), y = clamp(b.y);
    return { x, y, w: Math.max(1, Math.min(1000 - x, clamp(b.w))), h: Math.max(1, Math.min(1000 - y, clamp(b.h))) }; };
  let weave = null;
  if (t.weave && typeof t.weave === 'object') { const w = t.weave;
    // up to 80: a pinstripe jacket has 20-40 stripes across its front (the prompt says so); capped at 12 it was drawn 2.5x too wide
    weave = { layout: w.layout, direction: w.direction, repeatsAcross: Math.max(.2, Math.min(80, +w.repeatsAcross || 1)),
      colours: (Array.isArray(w.colours) ? w.colours : []).slice(0, 24).filter(c => c && HEX_RE.test(c.hex || '')).map(c => ({ name: txt(c.name, 30), hex: c.hex.toLowerCase(), width: ['hairline', 'narrow', 'medium', 'wide'].includes(c.width) ? c.width : 'medium' })),
      crossing: txt(w.crossing, 300), description: txt(w.description, 600) }; }
  const own = c => c && typeof c === 'object' && HEX_RE.test(c.hex || '') && /[a-z]{2}/i.test(txt(c.name, 30)) ? { name: txt(c.name, 30).toLowerCase(), hex: c.hex.toLowerCase() } : null;
  const ownColors = t.ownColors && typeof t.ownColors === 'object' && own(t.ownColors.primary)
    ? { primary: own(t.ownColors.primary), secondary: own(t.ownColors.secondary), tertiary: own(t.ownColors.tertiary) } : undefined;
  const op = t.ownPattern;
  const ownPattern = op && typeof op === 'object' && /[a-z]{2}/i.test(txt(op.name, 60))
    ? { name: txt(op.name, 60).toLowerCase(), description: txt(op.description, 300), fits: op.fits === true } : undefined;
  // (fix round 3, W2-13-05) confidence only high/medium/low (it was passed on as given, and markup in it ran on the Add card), and every
  // other field's text without < > " `
  const lvl = v => ['high', 'medium', 'low'].includes(v) ? v : 'low';
  const conf = c => c && typeof c === 'object' ? { type: lvl(c.type), primaryColor: lvl(c.primaryColor), pattern: lvl(c.pattern) } : typeof c === 'string' ? lvl(c) : undefined;
  const plain = v => typeof v === 'string' ? v.replace(/[<>"`]/g, '') : Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)])) : v;
  // the material held to its tier (cleanMaterial: a fiber is low, and low without a close-up), never only the pattern again
  const material = 'material' in t ? cleanMaterial(t.material, t.type, [t.pattern], !!opts.closeup, opts.ownMaterials) || undefined : undefined;
  // the accents: known keys only (the owner's own sent with the tag: opts.ownColors), none of the three main colors, no repeats, at most 4
  const toe = 'toeColor' in t ? cleanToe(t.toeColor, opts.ownColors) : undefined;
  const accents = 'accents' in t ? cleanAccents(t.accents, [t.primaryColor, t.secondaryColor, t.tertiaryColor, toe], opts.ownColors) : undefined;   // (a sock's toe cap is no accent)
  return { ...plain(t), ...(toe !== undefined ? { toeColor: toe } : {}), confidence: conf(t.confidence), ...(t.conf !== undefined ? { conf: conf(t.conf) } : {}), newColor: sug(t.newColor), newPattern: sug(t.newPattern), clothBox: box, patternBox: boxOf(t.patternBox), weave, ownColors, ownPattern, material, accents };
}
/* the body of an AI route (/tag-many, /pattern, /render; CR-2-08), read as POST / reads it (worker.js): a content-length over the limit
   refused before reading, at most AI_BODY_MAX bytes read (readCapped, the rest never read), JSON, an object -> {body} or {res} (the
   answer to give). Before anything is spent */
const AI_BODY_MAX = 15e6;
async function readAiBody(req, json, limit = AI_BODY_MAX) {
  const big = () => ({ res: json({ error: 'photo too large', detail: `That photo is too large (over ${Math.round(limit / 1e6)} MB).` }, 413) });
  if (+(req.headers.get('content-length') || 0) > limit) return big();
  const got = await readCapped(req.body, limit); if (got.over) return big();
  let body; try { body = JSON.parse(new TextDecoder().decode(got.bytes)); } catch { return { res: json({ error: 'bad json' }, 400) }; }
  return body && typeof body === 'object' ? { body } : { res: json({ error: 'bad json' }, 400) };
}
/* the photo (and the close-up, when sent) must each be a whole data:image string before a call is counted (POST /'s rule, fix round 3
   W2-13-07): a malformed one reached Claude, a 400 there and a 502 here -> the 400 answer, or null. PIC_RE: a picture sent to be read (POST /,
   /tag-many, /pattern), any of the six types Claude takes; a picture kept on the server is records.js's narrower STORED_PIC_RE */
const PIC_RE = /^data:image\/(?:jpeg|png|webp|gif|heic|heif);base64,[A-Za-z0-9+/=]+$/;
function badPics(body, json) {
  if (!PIC_RE.test(String(body.image || ''))) return json({ error: 'no image', message: 'That photo couldn’t be read. Try another photo.' }, 400);
  if (body.closeup != null && body.closeup !== '' && !PIC_RE.test(String(body.closeup))) return json({ error: 'no image', message: 'That close-up couldn’t be read. Try another photo.' }, 400);
  return null;
}
/* POST / {image, media_type?, closeup?, custom?, corrections?, measured?, ownMaterials?, freeColors?, freePattern?, types?, wb?} -> one tag:
   one photo read (R1-c, 2026-11-30: moved here from worker.js's router, unchanged; worker.js serve() calls it after whoIs). At most 15 MB
   of body is read (readAiBody); the image and the close-up are each a whole data:image string before anything is spent (badPics, fix
   round 3, W2-13-07: "javascript:alert(1)" became a Claude call) */
async function handleTagOne(req, env, json, who) {
  const got = await readAiBody(req, json); if (got.res) return got.res; const body = got.body;
  // The model wants the image as a data URI inside the user message.
  let image = String(body.image || '');
  if (image && !image.startsWith('data:')) image = `data:${body.media_type || 'image/jpeg'};base64,${image}`;
  const bad = badPics({ image, closeup: body.closeup }, json); if (bad) return bad;

  if (!env.ANTHROPIC_API_KEY && !env.AI) return json({ error: 'ai', detail: 'Set an ANTHROPIC_API_KEY secret (or add a Workers AI binding named AI) on the worker.' }, 501);
  const over = await spend(env, who, 'tag'); if (over) return json(over.body, over.status);
  if (env.ANTHROPIC_API_KEY) {
    const custom = cleanCustom(body.custom), cm = String(body.closeup || '').match(/^data:(image\/[\w.+-]+);base64,(.*)$/s);
    // never both: together the answer's schema is more than the API compiles ("compiled grammar is too large", 2026-11-13)
    const freePat = body.freePattern === true, free = body.freeColors === true && !freePat;
    // fixed (cached): the rules and the single-item extras; the owner's own (cached next): colours, patterns, corrections; per call:
    // the picker's extras and the measurement
    // the plain single tag also suggests the material (its rules cached with the others: MATERIAL_EXTRA); the picker's calls don't
    // the owner's own materials (ownMaterials {type: [name]}, 2026-11-16) join the lists for this call, in the owner's cached text
    const ownMats = free || freePat ? {} : cleanOwnMaterials(body.ownMaterials);
    // the new garments and the pocket square only for an app that names them (body.types, 2026-11-16: an older app reads an unknown type as a suit)
    const known = knownTypes(body);
    const c = await tagWithClaude(env, image, { schema: tagSchema(custom, true, free, freePat, known), prompt: TAG_INTRO + tagRules(known) + SINGLE_EXTRA + (free || freePat ? '' : materialExtra(known)),
      owner: customText(custom) + ownMaterialsText(ownMats) + correctionsText(body.corrections), text: (free ? FREE_EXTRA : '') + (freePat ? FREE_PAT_EXTRA : '') + measuredText(body.measured),
      closeup: cm, wb: wbOf(body), effort: 'medium', maxTokens: 12000, signal: req.signal });
    // (the accents, 2026-11-16: the owner's own colour keys count as known)
    if (c.status === 200) c.body = cleanTag(c.body, { closeup: !!cm, ownMaterials: ownMats, ownColors: custom.colors.map(k => k.key) }); else await unspend(env, who, 'tag');
    return json(c.body, c.status);
  }
  // Workers AI: any answer that is not a tag gives the tester's count back
  const r = await tagWithWorkersAi(env, image, knownTypes(body));
  if (r.status !== 200) await unspend(env, who, 'tag'); else r.body = cleanTag(r.body);   // (cleaned as Claude's answer is: W2-13-05)
  return json(r.body, r.status);
}
/* POST /tag-many {image} -> {items: [tag + confidence + box], model}
   One photo with several items (a closet rail of shirts, suits on hangers, folded trousers): every item is listed,
   left to right, each with the same fields as a single tag, a confidence, and a rough box (thousandths of the image). */
const MULTI_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['items'],
  properties: { items: { type: 'array', items: {
    type: 'object', additionalProperties: false,
    required: [...TAG_SCHEMA.required, 'confidence', 'box', 'accents'],
    properties: {
      ...TAG_SCHEMA.properties,
      confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
      accents: ACCENT_SCHEMA,
      box: { type: 'object', additionalProperties: false, required: ['x', 'y', 'w', 'h'],
        properties: { x: { type: 'integer' }, y: { type: 'integer' }, w: { type: 'integer' }, h: { type: 'integer' } } },
    },
  } } },
};
const MULTI_HEAD = `This photo shows several clothing items, for example dress shirts hanging on a closet rail, suits or blazers on
hangers, or trousers hanging or folded. List every distinct item you can see, from left to right.

Rules:
- Each physical item is listed once. Count sleeves, collars and hangers to separate neighboring items; items that overlap
  or are partly hidden still count if you can see enough of them to tell their color.
- A suit jacket hanging together with trousers of the same cloth is ONE item of type suit, not a suit and pants.
- A jacket hanging on its own is a blazer, unless it is clearly a suit jacket (smooth worsted suiting, or its matching
  trousers are visible); when you cannot tell, choose blazer and confidence medium or low.
- Trousers hanging or folded on their own are type pants. Each pair is one item.
- confidence: high when the color, type and pattern are clearly visible; medium when part of the item is hidden or the
  texture is hard to see; low when you are guessing.
- box: the approximate rectangle around the visible part of the item, in thousandths of the image size: x and y are the
  top-left corner (0-1000 from the left and top edges), w and h the width and height (0-1000).

For each item give these fields:
`;
/* /tag-many's prompt for the request's known types (none: as before) */
const multiPrompt = known => MULTI_HEAD + tagRules(known) + '\n\n' + ACCENT_RULES;
const MULTI_PROMPT = multiPrompt([]);
async function handleTagMany(req, env, json, who) {
  if (!env.ANTHROPIC_API_KEY) return json({ error: 'ai', detail: 'Several items in one photo needs Claude: add an ANTHROPIC_API_KEY secret to the worker.' }, 501);
  const got = await readAiBody(req, json); if (got.res) return got.res; const body = got.body;
  const bad = badPics(body, json); if (bad) return bad;
  const known = knownTypes(body), custom = cleanCustom(body.custom), base = tagSchema(custom, false, false, false, known);
  const schema = { ...MULTI_SCHEMA, properties: { items: { ...MULTI_SCHEMA.properties.items, items: { ...MULTI_SCHEMA.properties.items.items,
    properties: { ...MULTI_SCHEMA.properties.items.items.properties, ...base.properties },
    ...(base.properties.toeColor ? { required: [...MULTI_SCHEMA.properties.items.items.required, 'toeColor'] } : {}) } } } };   // (a sock's toe cap: sockpat known)
  const over = await spend(env, who, 'tag'); if (over) return json(over.body, over.status);
  const c = await tagWithClaude(env, String(body.image || ''), { schema, prompt: known.length ? multiPrompt(known) : MULTI_PROMPT, owner: customText(custom) + correctionsText(body.corrections), wb: wbOf(body), maxTokens: 16000, effort: 'medium', signal: req.signal });
  if (c.status !== 200) { await unspend(env, who, 'tag'); return json(c.body, c.status); }
  const clamp = v => Math.max(0, Math.min(1000, Math.round(+v || 0)));
  const ownKeys = custom.colors.map(k => k.key);
  const items = (Array.isArray(c.body.items) ? c.body.items : []).slice(0, 40).map(it => {
    const b = it.box || {}, x = clamp(b.x), y = clamp(b.y);
    const toe = 'toeColor' in it ? cleanToe(it.toeColor, ownKeys) : undefined;
    return { ...it, ...(toe !== undefined ? { toeColor: toe } : {}), ...('accents' in it ? { accents: cleanAccents(it.accents, [it.primaryColor, it.secondaryColor, it.tertiaryColor, toe], ownKeys) } : {}),
      box: { x, y, w: Math.max(1, Math.min(1000 - x, clamp(b.w))), h: Math.max(1, Math.min(1000 - y, clamp(b.h))) } };
  }).sort((a, b) => a.box.x + a.box.w / 2 - (b.box.x + b.box.w / 2));
  console.log(`tagged ${items.length} items in one photo`);
  return json({ items, model: c.body.model });
}

/* the fallback tagger (no ANTHROPIC_API_KEY): Llama 3.2 Vision on Workers AI, told the JSON shape in the prompt -> {status, body} */
async function tagWithWorkersAi(env, image, known = []) {
  const model = env.MODEL || DEFAULT_MODEL;
  const input = {
    max_tokens: 300,
    temperature: 0.1,
    messages: [
      { role: 'system', content: 'You are a menswear expert who labels clothing photos. You answer with JSON only.' },
      { role: 'user', content: [
        { type: 'text', text: promptOf(known) },
        { type: 'image_url', image_url: { url: image } },
      ] },
    ],
  };
  const fail = e => ({ status: 502, body: { error: 'ai', detail: String(e && e.message || e) } });
  let out;
  try {
    out = await env.AI.run(model, input);
  } catch (e) {
    if (!/5016|agree/i.test(String(e && e.message))) return fail(e);
    // Llama 3.2 Vision is gated: the account must accept Meta's licence once (error 5016). Do that and retry.
    try { await env.AI.run(model, { prompt: 'agree' }); out = await env.AI.run(model, input); }
    catch (e2) { return fail(e2); }
  }
  const raw = out && out.response;
  console.log(`tagged by Workers AI (${model})`);
  if (raw && typeof raw === 'object') return { status: 200, body: { ...raw, model } };
  const text = String(raw || '');
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return { status: 502, body: { error: 'no json in model output', detail: text.slice(0, 300) } };
  try { return { status: 200, body: { ...JSON.parse(m[0]), model } }; }
  catch { return { status: 502, body: { error: 'unparseable model output', detail: m[0].slice(0, 300) } }; }
}

export { readAiBody, badPics, handleTagOne, DIAL_COLS, PATTERN_KEYS, knownTypes, tagRules, materialExtra, ACCENT_READ_RULES, ACCENT_SCHEMA, cleanAccents, COLOR_HEX, COLOR_LIST, FREE_EXTRA, FREE_PAT_EXTRA, HEX_RE, MATERIALS_BY, MATERIAL_EXTRA, MATERIAL_RULES, PATTERN_BY_TYPE, PATTERN_LIST, SINGLE_EXTRA, cleanMaterial, cleanOwnMaterials, materialSchema, ownMaterialsText, TAG_INTRO, TYPE_COLORS, TYPE_LIST, claudeCall, cleanCustom, cleanTag, correctionsText, customText, handleTagMany, lightText, measuredText, ownTxt, promptOf, tagSchema, tagWithClaude, tagWithWorkersAi, txt, wbOf };
