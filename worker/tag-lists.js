/* Daily Wardrobe worker: the tagger's tables and enums: each type's colours, patterns and materials, the colour keys and their hex, the
   optional types and the material tiers. A leaf: it imports nothing; tag.js imports them and exports them on to describe.js, pattern.js and the tests (R1-f, 2026-11-30: moved here unchanged
   from tag.js, in their order; tag.js still exports the names it exported). */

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
const OPT_TYPES = ['tee','polo','henley','sweater','sweatshirt','hoodie','qzip','cardigan','chore','blouse'];   // (blouse: the uniform blouse, 2026-11-17)
const OPT_KINDS = ['cargo'];
const PQ_TYPES = ['pocketsquare'];   // trouserKind values offered only on request
const CAS_P = ['white','cream','lightgrey','midgrey','grey','charcoal','black','navy','darknavy','blue','lightblue','steelblue','slate','green','olive','khaki','tan','brown','burgundy','wine','red','rust','pink','purple','gold'],
  CAS_A = ['white','cream','lightgrey','grey','charcoal','black','navy','blue','lightblue','red','burgundy','green','olive','tan','brown','gold','rust','pink'],
  KNIT_P = ['cream','white','lightgrey','midgrey','grey','charcoal','black','navy','darknavy','blue','steelblue','slate','green','olive','khaki','tan','taupe','brown','burgundy','wine','rust','red','gold'];
Object.assign(TYPE_COLORS, { tee: [CAS_P, CAS_A], polo: [CAS_P, CAS_A], henley: [CAS_P, CAS_A], sweater: [KNIT_P, CAS_A], sweatshirt: [CAS_P, CAS_A],
  hoodie: [CAS_P, CAS_A], qzip: [KNIT_P, CAS_A], cardigan: [KNIT_P, CAS_A],
  chore: [['navy','darknavy','blue','steelblue','olive','green','khaki','tan','stone','brown','rust','black','charcoal','grey','cream'], ['black','brown','navy','cream','white','tan','olive']],
  blouse: [['khaki','tan','stone','olive','brown','green','black','navy'], ['olive','brown','tan','khaki','black','green']] });
const DIAL_COLS = ['white','cream','silver','lightgrey','grey','slate','charcoal','black','navy','deepblue','blue','lightblue','green','olive','brown','burgundy','gold'];
const COLOR_LIST = ['black','charcoal','darkgrey','grey','midgrey','lightgrey','white','cream','lightblue','blue','steelblue','deepblue','navy','darknavy','slate',
  'brown','tan','khaki','taupe','deeptaupe','rust','olive','green','burgundy','wine','oxblood','red','purple','pink','gold','silver','rosegold','gunmetal',
  'paleyellow','ivory','beige','lavender','periwinkle','mint','stone','denim'];   // per-type lists: TYPE_COLORS
const TYPE_LIST = ['suit','blazer','pants','shirt','tie','tieclip','pocketsquare','watch','shoes','belt','socks','cufflinks','overcoat','raincoat',...OPT_TYPES];
const PATTERN_LIST = ['solid','pinstripe','chalk-stripe','herringbone','birdseye','nailhead','sharkskin','houndstooth','glen-check','windowpane','tweed','twill',
  'stripe','gingham','tattersall','check','oxford','polka-dot','paisley','foulard','knit','other',
  'fine-stripe','pinpoint','royal-oxford','end-on-end','chambray','dobby','woven','textured','fine-texture','camouflage','tonal-check','border'];
const OPT_PATTERNS = ['heather','cable'], SOCK_NEW_PATTERNS = ['argyle','ribbed','clock'], PATTERN_KEYS = [...PATTERN_LIST, ...OPT_PATTERNS, ...SOCK_NEW_PATTERNS];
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

export { COLOR_HEX, COLOR_LIST, DIAL_COLS, MATERIALS_BY, MAT_LIKELY, MAT_LIKELY_BY, MAT_SEES, OPT_KINDS, OPT_PATTERNS, OPT_TYPES, PATTERN_BY_TYPE, PATTERN_KEYS, PATTERN_LIST, PQ_TYPES, SOCK_NEW_PATTERNS, TYPE_COLORS, TYPE_LIST };
