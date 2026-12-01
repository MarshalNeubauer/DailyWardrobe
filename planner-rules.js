/* Daily Wardrobe: the planner's rules for each piece and pair (clothing rules, occasions, patterned socks, leather goods, pocket squares,
   favorites, the real mistakes) and the color families they read; moved from planner.js unchanged (R2d, 2026-11-30), which imports and re-exports its names */
import {CASUAL_TOPS,COLORS,LUM,accentsOf,camoPants,clipMetal,colBase,colName,colOf,dE00,hasVest,hexRgb,inRotation,itemSeason,items,labOf,lumCol,patBase,patOf,planCol,primaryCol,pw,rgbLab,seasonFit,settings,shoeStyle,sockPatterned,trouserKind,watchOpts} from './core.js';
/* colour families for the rules: dark grey behaves like charcoal, light grey like grey, oxblood like burgundy */
const FAM={stone:'tan',denim:'blue',mint:'green',paleyellow:'cream',ivory:'cream',beige:'tan',khaki:'tan',taupe:'tan',deeptaupe:'brown',coyote:'brown',rust:'brown',periwinkle:'blue',darkgrey:'charcoal',lightgrey:'grey',midgrey:'grey',oxblood:'burgundy',wine:'burgundy',steelblue:'blue',deepblue:'navy',darknavy:'navy',slate:'charcoal',rosegold:'gold',gunmetal:'charcoal'},fam=c=>FAM[c]||c;
/* colRun: an item's colour family and colours, kept for one planning run (planSim's upTo, runAnalysis; withColRun): the scoring asks
   for them millions of times. Only while a run lasts, when the wardrobe and settings can't change (a run never edits an item) */
let colRun=null;
const withColRun=f=>{if(colRun)return f();colRun={p:new WeakMap(),c:new WeakMap()};try{return f()}finally{colRun=null}};
const pcol=i=>{if(!colRun||!i)return fam(planCol(i));let v=colRun.p.get(i);if(v===undefined){v=fam(planCol(i));colRun.p.set(i,v)}return v};
/* acceptable shoe colours for each trouser colour, best first */
const SH={black:['black'],charcoal:['black','burgundy','brown'],grey:['black','brown','burgundy'],navy:['brown','burgundy','black','tan'],brown:['brown','tan','burgundy'],tan:['brown','tan','burgundy'],olive:['brown','tan','burgundy'],blue:['brown','black','burgundy']};
/* ---- clothing rules (suit/blazer, trousers, shirt, tie) ----
   Every candidate outfit gets one score from these rules; the planner picks among the best-scoring outfits. */
/* (a black, charcoal, grey or silver tie is a quiet neutral: right with navy, charcoal and grey suits, and charcoal or grey with brown and tan) */
/* (2026-11-18, the owner's tie audit: brown, rust, olive, light blue and champagne ties were never planned in 8 weeks; the table knew only the
   classic navy/burgundy pairings, so a brown tie scored as a poor match on every gray, charcoal and brown suit): added the standard pairings
   brown/rust and olive on gray and charcoal, brown on brown, light blue on gray, brown and tan, gold and cream on gray and navy */
const HARM={navy:['burgundy','red','gold','grey','lightblue','green','purple','pink','brown','charcoal','black','silver','blue','olive','cream'],charcoal:['burgundy','red','purple','navy','lightblue','pink','green','gold','black','grey','silver','blue','brown','olive'],grey:['navy','burgundy','blue','purple','pink','green','black','charcoal','silver','red','brown','olive','gold','lightblue','cream'],black:['red','grey','burgundy','purple','silver','navy','green','charcoal'],brown:['green','gold','navy','tan','burgundy','cream','olive','grey','charcoal','brown','lightblue','blue'],tan:['navy','brown','burgundy','green','olive','charcoal','blue','lightblue','gold'],olive:['brown','burgundy','navy','gold','cream','tan'],blue:['navy','burgundy','grey','gold','brown','charcoal','silver'],green:['tan','brown','burgundy','gold','navy']};
/* good tie colours on each shirt colour (white takes almost anything) */
const TIE_ON_SHIRT={mint:['navy','burgundy','brown','green','olive','charcoal','purple','grey'],ivory:['navy','burgundy','brown','green','olive','gold','charcoal','red','grey'],paleyellow:['navy','burgundy','brown','green','purple','charcoal','blue'],lavender:['navy','purple','burgundy','charcoal','grey','black','pink'],periwinkle:['navy','burgundy','charcoal','gold','brown','red','grey','black'],beige:['brown','navy','green','olive','burgundy','tan'],lightblue:['navy','burgundy','red','gold','brown','green','purple','charcoal','grey','black'],pink:['navy','burgundy','grey','charcoal','purple','blue','green','black'],cream:['brown','green','burgundy','olive','navy','gold','tan','charcoal'],lightgrey:['navy','burgundy','black','purple','charcoal','pink','red'],blue:['navy','burgundy','gold','brown','charcoal','red','black'],grey:['navy','burgundy','black','purple','red','charcoal']};
/* good trousers for each odd jacket, best first */
const BLAZER_TROUSERS={navy:['grey','charcoal','tan','cream','olive'],tan:['navy','brown','charcoal','olive','blue'],brown:['grey','charcoal','tan','navy','cream','blue'],olive:['tan','brown','charcoal','cream'],grey:['charcoal','navy','black','blue'],charcoal:['grey','tan','navy'],black:['grey','charcoal'],green:['tan','grey','brown','cream'],burgundy:['grey','charcoal','navy'],blue:['grey','tan','navy','cream']};
const colsOf0=i=>i?[planCol(i),i.secondaryColor,i.tertiaryColor].filter(c=>c&&COLORS[c]).map(c=>fam(colBase(c))):[];
const colsOf=i=>{if(!colRun||!i)return colsOf0(i);let v=colRun.c.get(i);if(v===undefined){v=colsOf0(i);colRun.c.set(i,v)}return v};   // (callers only read the list)
const lumOf=lumCol;

/* dark shirts (navy, charcoal, black, burgundy...) are worn under light jackets (light/mid grey, tan) with a tie lighter
   than the shirt: a modern, less formal look. With any other jacket the classic rule applies: shirt lighter than jacket.
   (Steel blue, a dusty mid blue, is not one of them: it is worn like a blue shirt, under a darker jacket with a darker tie.) */
const darkShirt=s=>!!s&&lumOf(primaryCol(s))<95,lightTop=t=>!!t&&LUM(t)>=130;
/* settings.darkShirts: 'some' (the default: only under a light jacket, and a light shirt is preferred), 'often' (the owner wears them:
   as good as a white shirt, and also under a mid-tone jacket that is clearly lighter than the shirt) or 'never' */
const darkMode=()=>settings.darkShirts||'some';
const darkUnderLight=(t,s)=>darkShirt(s)&&!!t&&darkMode()!=='never'&&(lightTop(t)||(darkMode()==='often'&&LUM(t)>=80&&LUM(t)-LUM(s)>=40));
/* how light a tie reads overall: a patterned tie's stripes, checks or dots lighten (or darken) it */
const tieLum=x=>{const acc=x&&patOf(x)&&!['solid','knit','woven'].includes(patOf(x))?[x.secondaryColor,x.tertiaryColor].filter(c=>c&&COLORS[c]):[];
  return acc.length?LUM(x)*.65+acc.reduce((a,c)=>a+lumOf(c),0)/acc.length*.35:LUM(x)};
/* shirt against the jacket: light, quiet shirts read as professional; the shirt should be lighter than the jacket */
function shirtScore(t,s){
  const raw=planCol(s),pc=pcol(s);
  if(darkUnderLight(t,s))return darkMode()==='often'?5:3;
  if(darkShirt(s)&&darkMode()==='never')return -40;
  let v=({white:5,ivory:4,lightblue:4,pink:2,cream:2,paleyellow:1,lavender:1,lightgrey:1,periwinkle:0,beige:0,mint:0,midgrey:-2,blue:0,steelblue:0})[raw]??(['navy','black','charcoal','brown','burgundy','green','olive','red'].includes(pc)?-10:-5);
  if(!t)return v;const tc=pcol(t);
  if(pc===tc)v-=25;
  if(lumOf(raw)<LUM(t)+20)v-=15;
  if(tc==='black'&&raw!=='white')v-=['lightblue','lightgrey','lavender','ivory'].includes(raw)?2:8;   // a black suit: white first, other pale, quiet shirts fine
  return v;
}
/* tie against shirt and jacket */
function tieScore(t,sh,x){
  let v=0;const xc=pcol(x),acc=colsOf(x).slice(1);
  if(sh){const sc=pcol(sh),raw=planCol(sh),d=LUM(sh)-LUM(x);
    if(xc===sc)v-=15;
    if(xc==='blue'&&raw==='lightblue')v-=6;
    if(darkShirt(sh)){const u=tieLum(x)-LUM(sh);if(u<25)v-=12;else if(u>60)v+=3}   // on a dark shirt the tie is clearly lighter
    else if(d<25)v-=12;else if(d>60)v+=3;                  // otherwise the tie should be clearly darker than the shirt
    const ts=darkShirt(sh)?null:TIE_ON_SHIRT[raw]||TIE_ON_SHIRT[sc];if(raw!=='white'&&ts)v+=ts.includes(xc)?3:-4;
    if(raw==='pink'&&['red','pink'].includes(xc))v-=10;
  }
  if(t){const tc=pcol(t);
    if(xc===tc)v+=tc==='black'?-15:(pw(x)>0||LUM(x)<LUM(t)-15?1:-4);   // tonal (navy on navy) is fine if it reads as a separate layer
    else if(HARM[tc])v+=HARM[tc].includes(xc)?5:-2;
  }
  // accent colours: echoing the shirt or jacket ties the outfit together
  const echo=[...colsOf(sh),...colsOf(t)];
  if(acc.some(c=>echo.includes(c)))v+=3;
  else if(accFams(x).some(c=>echo.includes(c))||acc.some(c=>accFams(sh).includes(c)||accFams(t).includes(c)))v+=ACC_ECHO;   // an accent's echo, weaker
  return v;
}
/* (2026-11-16, accents: core.js accentsOf) an item's accents as colour families. They count where colours are matched, always weaker than
   the three main colours: a tie whose accent echoes the shirt or jacket (or whose second colour echoes one of theirs) +ACC_ECHO where a
   second or third colour's echo is +3; cufflinks picking up a tie's accent ENAMEL_MINOR, between a tone (ENAMEL_TONE) and a clash */
const ACC_ECHO=1;
const accFams=i=>i&&i.accents?accentsOf(i).map(c=>fam(colBase(c))):[];
/* trousers for an odd jacket */
function pairScore(t,p){
  if(!t)return 0;const tc=pcol(t),pc=pcol(p);let v=0;
  if(pc===tc)v-=30;
  const list=BLAZER_TROUSERS[tc];
  if((tc==='black')!==(pc==='black')&&!(list&&list.includes(pc)))v-=20;   // black with another colour only where the jacket's own list has it (black trousers under a grey jacket)
  if(list){const k=list.indexOf(pc);v+=k<0?-10:8-k*2}
  else if(!['grey','charcoal','tan','navy','olive','brown','black','cream'].includes(pc))v-=20;
  if(Math.abs(LUM(t)-LUM(p))<35)v-=6;else v+=3;           // jacket and trousers need visible contrast
  return v;
}
/* pattern mixing: one bold pattern is always fine; two are fine if they differ in type or scale; never three */
const PAT_TYPE={stripe:'stripe',pinstripe:'stripe','fine-stripe':'stripe','chalk-stripe':'stripe',check:'check',gingham:'check',tattersall:'check',windowpane:'check','glen-check':'check',houndstooth:'check','polka-dot':'motif',paisley:'motif',foulard:'motif','tonal-check':'check',camouflage:'camo'};   // (camouflage: bold and large, its own kind, 2026-11-16)
function patInfo(i,role){
  const p=i&&patOf(i);if(!p||!PAT_TYPE[p])return null;     // solids and fine weaves don't count
  const scale=role==='tie'?({stripe:3,check:2,'tonal-check':1,'polka-dot':2,paisley:2,foulard:1})[p]??2
    :role==='shirt'?({pinstripe:1,'fine-stripe':1,houndstooth:1,camouflage:3})[p]??2
    :({pinstripe:1,windowpane:3,camouflage:3})[p]??2;
  return {type:PAT_TYPE[p],scale};
}
/* a uniform (the owner, 2026-11-16: "the military requires you to wear both together"): camouflage pieces worn together are one pattern,
   not a clash (patsOf), and a camouflage shirt or pants with the other kind of piece, or a camouflage shirt under a jacket that isn't,
   costs UNIFORM_SPLIT, so they are planned together */
const UNIFORM_SPLIT=40,isCamo=i=>!!i&&patOf(i)==='camouflage';
const camoUniform=(sh,b)=>isCamo(sh)&&isCamo(b),uniformSplit=(sh,b)=>!!sh&&!!b&&isCamo(sh)!==isCamo(b);
function patsOf(parts){let c=false;return parts.map(([i,r])=>patInfo(i,r)).filter(p=>p&&(p.type!=='camo'||(!c&&(c=true))))}
function patternScore(parts){
  const P=patsOf(parts);let v=0;
  if(P.length>=3)v-=60;
  for(let a=0;a<P.length;a++)for(let b=a+1;b<P.length;b++){
    if(P[a].type===P[b].type)v+=P[a].scale===P[b].scale?-30:-4;else v-=2;
  }
  return v;
}
/* whole outfit: not too many main colours, no single-colour outfits */
function outfitScore(o){
  const main=[o.top,o.suitDay?null:o.bot,o.shirt,o.tie].filter(Boolean).map(pcol);
  let v=0;const n=new Set(main).size;
  if(n>4)v-=10;
  if(o.shirt&&o.tie&&o.top&&pcol(o.shirt)===pcol(o.tie)&&pcol(o.tie)===pcol(o.top))v-=25;
  if(o.tie&&patOf(o.tie)==='knit'&&o.suitDay)v-=4;         // knit ties are a touch casual for a suit
  return v;
}
/* formal days: dark solid suits, white shirts (French cuffs welcome), quiet ties */
function formalTop(i){const c=pcol(i),p=patOf(i)||'solid';let v=['navy','charcoal','black'].includes(c)?30:c==='grey'?8:-25;
  if(p==='camouflage')v-=60;else if(['windowpane','glen-check','houndstooth','check','tweed'].includes(p))v-=30;else if(p==='chalk-stripe')v-=10;else if(p==='pinstripe')v-=4;return v}
// the shirt's colour and pattern count FORMAL_SHIRT_K times in clothesScore (French cuffs once): at once, a French-cuff light blue shirt
// under a dark navy suit outscored a white one, which the score (Formality: "white is the formal shirt") then marked down
const FORMAL_SHIRT_K=3;
function formalShirt(s,k=1){let v=k*(({white:6,lightblue:2})[planCol(s)]??-8);if(patInfo(s,'shirt'))v-=6*k;if(s.cuff==='french')v+=4;return v}
function formalTie(t){let v=0;const pi=patInfo(t,'tie');if(pi&&pi.scale>=2)v-=6;if(patOf(t)==='knit')v-=12;
  v+=['burgundy','navy','grey','charcoal','black','purple','silver'].includes(pcol(t))?3:-3;return v}
/* ---- other occasions ----
   funeral: the darkest plain suit (black first), a white shirt, a black tie (the darkest, plainest one otherwise).
   wedding (as a guest): a lighter or brighter suit than for business, never black; a light shirt; a lively tie, never black.
   Each returns points added to the usual rules, like the formal ones above. */
const OCC={
  funeral:{
    top(i){const c=planCol(i),p=patOf(i)||'solid';let v=c==='black'?40:c==='charcoal'||c==='darknavy'?28:c==='navy'||c==='darkgrey'||c==='slate'?18:-40;
      if(p==='camouflage')v-=60;else if(['windowpane','glen-check','houndstooth','check','tweed','chalk-stripe'].includes(p))v-=25;else if(p==='pinstripe')v-=8;return v},
    shirt(s){let v=({white:10,ivory:3})[planCol(s)]??-20;if(patInfo(s,'shirt'))v-=8;return v},
    // (a dotted, paisley or foulard tie reads cheerful: below a stripe of the same colour, the audit's funeral with no black tie
    // took a navy polka dot over a navy stripe)
    tie(t){const c=pcol(t),pi=patInfo(t,'tie');let v=c==='black'?22:c==='charcoal'?12:c==='navy'?6:c==='grey'?2:-25;
      if(pi&&pi.scale>=2)v-=8;if(pi&&pi.type==='motif')v-=6;if(patOf(t)==='knit')v-=6;if((patOf(t)||'solid')==='solid')v+=4;return v}},
  wedding:{
    top(i,season){const c=pcol(i),raw=planCol(i),p=patOf(i)||'solid';
      let v=c==='black'?-30:c==='navy'||c==='blue'?14:c==='grey'?14:c==='charcoal'?(raw==='darkgrey'?10:6):c==='tan'||c==='cream'?(season==='warm'?12:2):c==='brown'||c==='olive'||c==='green'?-4:4;
      if(raw==='lightgrey'&&season==='warm')v+=4;if(p==='camouflage')v-=40;else if(['windowpane','houndstooth','tweed'].includes(p))v-=6;return v},
    shirt(s){const raw=planCol(s);let v=({white:8,ivory:6,lightblue:5,pink:5,lavender:4,cream:3})[raw]??(darkShirt(s)?-25:-4);if(s.cuff==='french')v+=2;return v},
    tie(t){const c=pcol(t),raw=planCol(t);let v=c==='black'?-30:c==='charcoal'?-8:({silver:8,pink:7,lavender:7,lightblue:6,purple:5,gold:4,burgundy:4,wine:4,blue:4,steelblue:4,grey:4,green:3,navy:2,deepblue:3})[raw]??1;
      if(['paisley','foulard','polka-dot','stripe','woven'].includes(patOf(t)))v+=3;return v}}};
function clothesScore(top,bot,shirt,tie,suitDay,day){
  let v=0;
  if(day){const s=day.clim.season;v+=(suitDay?0:seasonFit(bot,s))+seasonFit(shirt,s)+seasonFit(tie,s);
    if(day.formal){if(shirt)v+=formalShirt(shirt,FORMAL_SHIRT_K);if(tie)v+=formalTie(tie)}
    const oc=OCC[day.occ];if(oc){if(shirt)v+=oc.shirt(shirt);if(tie)v+=oc.tie(tie);
      if(day.occ==='funeral'&&tie&&top&&pcol(tie)==='black'&&pcol(top)==='black')v+=15}   // black on black is right here (it is penalised on other days)
    // no jacket: the shirt is judged against the trousers instead: not the same colour, and a visible contrast
    if((day.occ==='casual'||day.nojkt)&&shirt&&bot&&!camoUniform(shirt,bot)){if(pcol(shirt)===pcol(bot))v-=25;v+=Math.abs(LUM(shirt)-LUM(bot))<35?-8:3}
    if(shirt&&shirt.cuff==='french'&&!day.hasLinks)v-=12;}     // French cuffs need cufflinks
  if(!suitDay&&bot)v+=pairScore(top,bot);
  if(uniformSplit(shirt,suitDay?null:bot)||(isCamo(shirt)&&top&&!isCamo(top)))v-=UNIFORM_SPLIT;   // (a camouflage shirt under a suit or blazer too)
  if(shirt)v+=shirtScore(top,shirt);
  if(tie)v+=tieScore(top,shirt,tie);
  v+=patternScore([[top,'top'],[suitDay?null:bot,'bot'],[shirt,'shirt'],[tie,'tie']]);
  v+=outfitScore({top,bot,shirt,tie,suitDay});
  return v;
}
const WARM=['brown','tan','olive'];
/* a shoe's style against the trousers: an oxford goes with anything; derbies and loafers a little less with a suit; boots and sneakers
   only with chinos or jeans (with a suit or dress trousers they score as shoes that don't suit, -50 or worse) */
const SHOE_FIT={oxford:{suit:0,dress:0,casual:0},derby:{suit:-4,dress:0,casual:0},loafer:{suit:-8,dress:-2,casual:0},boot:{suit:-60,dress:-20,casual:0},sneaker:{suit:-60,dress:-60,casual:0},combat:{suit:-60,dress:-60,casual:0}};
/* combat boots (2026-11-17, the owner: "only with camouflage pants"): never planned (core.js isHandPick); picked by hand they suit
   camouflage pants (core.js camoPants) and nothing else, a shoe that doesn't suit (SHOE_LINE) with any other pants or a suit */
const COMBAT_FIT=6;
const shoeCtx=b=>b.type==='suit'?'suit':trouserKind(b)==='dress'?'dress':'casual';
const SNEAKER_COLS=['white','cream','grey','black','navy','brown','tan'];
/* black shoes under a brown, tan or olive jacket, or other shoes with a black suit: a real mistake whatever the trousers say. It costs
   SHOE_CLASH (60, was 50), more than the trousers' best shoe points (6), so it always reaches the -50 line the score (rateOutfit: Shoes,
   hard), shoeOk, clothesHard and NO_SHOES use (the code review, CR-3-08: -44 to -48 never did, so the score gave such shoes full marks) */
const SHOE_CLASH=60;
const shoeClash=(t,s)=>{if(!t||!s)return false;const sc=pcol(s),tc=pcol(t);return (WARM.includes(tc)&&sc==='black')||(tc==='black'&&sc!=='black')};
const shoeScore=(t,b,s)=>{if(!b)return 0;if(shoeStyle(s)==='combat')return camoPants(b)?COMBAT_FIT:SHOE_LINE-10;const sc=pcol(s),bc=pcol(b);const k=(SH[bc]||['black','brown']).indexOf(sc);let v=k<0?-50:6-k*2;
  if(k<0&&shoeStyle(s)==='sneaker'&&shoeCtx(b)==='casual'&&SNEAKER_COLS.includes(sc))v=4;   /* a white or neutral sneaker goes with any chinos or jeans */if(shoeClash(t,s))v-=SHOE_CLASH;return v+SHOE_FIT[shoeStyle(s)][shoeCtx(b)]};
/* socks: the trousers' colour first, then the shoes', then a sock that picks up the shirt's or the tie's colour (echo: their colour groups,
   from sockEcho), then a quiet neutral */
const sockEcho=(shirt,tie)=>[shirt&&shirtGroup(shirt),tie&&tieGroup(tie)].filter(g=>g&&!['white','black','grey','navy','brown'].includes(g));
/* (2026-11-17) ctx: the outfit around the socks ({top, bot, shirt, tie, formal, occasion}: sockPatScore's patterned-sock rules); a plain sock
   scores exactly as before */
const sockScore=(bot,sh,s,echo,ctx)=>{const sc=pcol(s),botc=bot?pcol(bot):'',shc=sh?pcol(sh):'';let v=patOf(s)==='solid'?2:0;if(bot&&sc===botc)v+=8;else if(sh&&sc===shc)v+=4;else if(bot&&echo&&echo.includes(TIE_GROUP[planCol(s)]||sc))v+=4;else if(bot)v+=(WARM.includes(botc)?['brown','tan','olive']:['black','navy','charcoal','grey']).includes(sc)?3:-8;if(bot&&['white','cream','pink','lightblue'].includes(planCol(s)))v-=10;return v+(ctx?(sockPatterned(s)?sockPatScore(s,ctx).v:0)+sockDayScore(s,ctx):0)};
/* (2026-11-17, the owner's answers on the sock review) a bright sock that is not a bold pattern (a plain or quiet-knit red, pink, purple,
   gold, a vivid blue or rust, a light tan or khaki: sockBright) is marked down on a formal day, a wedding or a funeral like a bold pattern
   (SOCK_FORMAL); burgundy, wine, navy, the grays, browns, olive and green are dark enough. And a sock's material follows the season
   (SOCK_MAT: merino, wool and cashmere blends in the cold, cotton, bamboo and silk blends in the heat, +-SOCK_MAT_PTS; a sock with no
   material, or another, is neutral; mild days neither) */
const SOCK_BRIGHT_FAM=['red','pink','purple','gold'],SOCK_QUIET_FAM=['burgundy','black','charcoal','grey','navy','brown','olive','green'];
const sockBright=s=>{const c=planCol(s),f=fam(c);if(SOCK_BRIGHT_FAM.includes(f))return true;const [L,a,b]=labOf(c),C=Math.hypot(a,b);
  if(f!=='burgundy'&&C>40)return true;if(SOCK_QUIET_FAM.includes(f))return false;return L>62&&C>12};   // (a vivid rust or blue by its chroma; wine is a burgundy)
const SOCK_MAT={cold:['merino wool','wool blend','cashmere blend'],warm:['cotton','mercerized cotton','bamboo','silk blend']},SOCK_MAT_PTS=2;
const sockMatFit=(s,season)=>{const m=String(s&&s.material||'').toLowerCase().trim();if(!m||!SOCK_MAT[season])return 0;
  return SOCK_MAT[season].includes(m)?SOCK_MAT_PTS:SOCK_MAT[season==='cold'?'warm':'cold'].includes(m)?-SOCK_MAT_PTS:0};
const sockDayScore=(s,c)=>(sockFormalDay(c)&&!sockBold(s)&&sockBright(s)?-SOCK_FORMAL:0)+sockMatFit(s,c.season);
/* ---- patterned socks (2026-11-17, the owner's sock patterns) ----
   A bold sock (argyle, stripes, dots, another design: SOCK_BOLD) is one more pattern in the outfit: with two bold patterns above it already
   (a patterned shirt and a busy tie) it costs SOCK_BUSY, and beside one of its own type it costs SOCK_SAME (same scale) or SOCK_NEAR. Its
   second and third colours may pick up the tie (SOCK_ECHO_TIE: an argyle whose diamonds are the tie's burgundy) or the shirt's colour
   (SOCK_ECHO_SHIRT; white and black left out). It is for casual days: chinos, jeans or a casual day SOCK_CASUAL, a suit SOCK_SUIT less; a
   formal day, a wedding or a funeral takes plain dark socks (SOCK_FORMAL less for a bold one; the quiet knits are fine there). A quiet knit
   (ribbed, birdseye, nailhead, herringbone, clock) reads plain from a step away: no pattern, no echo, no rule. Light socks with dark pants
   stay the hard mistake they were (by the sock's ground colour). A plain sock is untouched: the plan of a wardrobe with only plain socks is
   byte for byte the same (tests/dress.test.js GOLD) */
const SOCK_BOLD={argyle:{type:'argyle',scale:2},stripe:{type:'stripe',scale:2},'polka-dot':{type:'motif',scale:1},other:{type:'motif',scale:2}};
const SOCK_BUSY=14,SOCK_SAME=10,SOCK_NEAR=3,SOCK_ECHO_TIE=5,SOCK_ECHO_SHIRT=3,SOCK_CASUAL=4,SOCK_SUIT=3,SOCK_FORMAL=25;
const sockBold=s=>sockPatterned(s)?SOCK_BOLD[patOf(s)]||null:null;
const sockFormalDay=c=>!!c&&(c.formal||c.occasion==='formal'||c.occasion==='wedding'||c.occasion==='funeral');
/* the patterned sock against its outfit: {v: points, why: [reasons], echo: 'tie'|'shirt'|'', clash: true when it makes a third pattern or
   repeats one} */
function sockPatScore(s,c){const b=sockBold(s),out={v:0,why:[],echo:'',clash:false};if(!b)return out;
  const parts=[[c.top,'top'],[c.bot&&c.bot.type!=='suit'?c.bot:null,'bot'],[c.shirt,'shirt'],[c.tie,'tie']],P=patsOf(parts);
  if(P.length>=2){out.v-=SOCK_BUSY;out.clash=true;out.why.push('patterned socks with two patterns above them')}
  for(const [i,role] of parts){const p=patInfo(i,role);if(!p||p.type!==b.type)continue;
    if(p.scale===b.scale){out.v-=SOCK_SAME;out.clash=true;out.why.push(`socks in the same kind of pattern as the ${({top:'jacket',bot:'pants'})[role]||role}`)}else out.v-=SOCK_NEAR}
  const mine=[...colsOf(s).slice(1),...accFams(s)].filter(x=>x!=='white'&&x!=='black'),tieC=c.tie?[...colsOf(c.tie),...accFams(c.tie)]:[],shC=c.shirt?colsOf(c.shirt).filter(x=>x!=='white'):[];
  if(mine.some(x=>tieC.includes(x))){out.v+=SOCK_ECHO_TIE;out.echo='tie'}else if(mine.some(x=>shC.includes(x))){out.v+=SOCK_ECHO_SHIRT;out.echo='shirt'}
  if(sockFormalDay(c)){out.v-=SOCK_FORMAL;out.why.push(c.occasion==='funeral'?'a funeral calls for plain dark socks':c.occasion==='wedding'?'plain dark socks suit a wedding':'a formal day calls for plain dark socks')}
  else if(c.occasion==='casual'||(c.bot&&c.bot.type==='pants'&&['chinos','jeans'].includes(trouserKind(c.bot))))out.v+=SOCK_CASUAL;
  else if(c.bot&&c.bot.type==='suit')out.v-=SOCK_SUIT;
  return out}

/* ---- leather goods ----
   Belt and shoes must be the same colour group (black / brown / tan / burgundy-oxblood) and a compatible finish:
   suede with suede, smooth with smooth or grain. Patent is black-tie only. Metals (buckle, watch, tie clip) should agree. */
const leatherGroup=c=>({black:'black',brown:'brown',coyote:'brown',tan:'tan',khaki:'tan',burgundy:'burgundy',oxblood:'burgundy',wine:'burgundy'})[c]||c;
const finish=l=>l==='suede'||l==='nubuck'?'suede':l==='patent'?'patent':l==='pebble-grain'||l==='scotch-grain'?'grain':l==='canvas'||l==='knit'?'textile':'smooth';   // (nubuck: a napped leather, as suede; a braided belt is smooth leather)
const metalOf=i=>i&&i.type==='tieclip'?clipMetal(i):i&&i.type==='cufflinks'&&i.metal==='silk'?null:i&&i.metal||'silver';   // a tie clip by its colour: null (enamel) goes with any metal; silk knots too
/* two metals that agree: the same, or a two-tone (steel and gold) with either (2026-11-15) */
const metalSame=(a,b)=>a===b||(a==='two-tone'&&(b==='gold'||b==='silver'))||(b==='two-tone'&&(a==='gold'||a==='silver'));
/* an enamel clip (black, red, blue, navy: clipMetal null) by the tie it is worn on (2026-11-14, the owner: 7 of his 9 clips were never
   planned; an enamel clip scored 0 against a matching metal's 9, so it never won): picking up an accent of the tie (its second or third
   colour, by family) ENAMEL_ACCENT (11, above a clip matching the watch and the buckle, 9); the tie's own colour or its close relative
   (red with burgundy, blue with navy) ENAMEL_TONE (8, just under: it comes round when silver has been worn); anything else ENAMEL_CLASH
   (-5). Gold and gunmetal clips still lose to a silver watch and buckle (metalPref) */
/* a gold, rose gold or gunmetal clip is planned only when the watch and the belt's buckle are that metal too (the owner, 2026-11-14:
   "keep gold off", also on a day with his gold watch: his buckles are silver); one picked by hand stays */
const CLIP_OFF=['gold','other'];
const clipAllowed=(c,watch,belt)=>{const m=metalOf(c);return !CLIP_OFF.includes(m)||(!!watch&&metalOf(watch)===m&&!!belt&&metalOf(belt)===m)};
const ENAMEL_ACCENT=11,ENAMEL_TONE=8,ENAMEL_MINOR=4,ENAMEL_CLASH=-5,ENAMEL_NEAR={red:['burgundy'],burgundy:['red'],blue:['navy'],navy:['blue']};
const enamelPref=(c,tie)=>{if(!tie)return 0;const f=fam(colBase(planCol(c))),t=colsOf(tie);if(!t.length)return 0;
  if(t.slice(1).includes(f))return ENAMEL_ACCENT;if(t[0]===f||(ENAMEL_NEAR[f]||[]).includes(t[0]))return ENAMEL_TONE;return accFams(tie).includes(f)?ENAMEL_MINOR:ENAMEL_CLASH};
/* ---- pocket squares (2026-11-16, the owner's approved feature: "a square fold, a bit out of the pocket") ----
   Worn only with a jacket on (a suit or a blazer; never on a day without one, and it comes off with the jacket: takeOff). The rules:
   - never the tie's own colour and pattern (psSameTie: the classic rule, complement it, don't match it); a square in the tie's colour with
     another pattern reads as a set, PS_TONE less than an echo
   - a square that picks up a colour of the outfit: its colours (main, second, third, accents) against the tie's (accents too), the shirt's
     and the jacket's (accents too), white left out (it would always echo a white shirt): PS_ECHO, PS_ECHO_ACC more when it picks up the
     tie's second or third colour or an accent (the classic match)
   - white (or cream) in a plain, bordered or woven square is the safe default that goes with everything: PS_WHITE, just under an echo
   - anything else PS_CLASH; a square is planned only when its score is at least PS_MIN (a white one, or one that echoes), so with only
     coloured squares that pick nothing up the day has none; with a white one owned every jacket day has one
   - a formal day: white first (PS_FORMAL either way); a funeral: a plain white square or none (others are never planned there);
     a wedding: as any day, white welcome
   - rotation: rest (rb) and PS_AGAIN for yesterday's square, like the other accessories; a pick or a lock is worn whatever its score */
const PS_ECHO=8,PS_ECHO_ACC=2,PS_TONE=3,PS_WHITE=6,PS_CLASH=-6,PS_MIN=0,PS_FORMAL=8,PS_AGAIN=4,PS_NEVER=-100;
const psWhite=p=>!!p&&['white','cream'].includes(planCol(p))&&['solid','border','woven'].includes(patBase(p.pattern)||'solid');
const psSameTie=(p,x)=>!!p&&!!x&&pcol(p)===pcol(x)&&(patOf(p)||'solid')===(patOf(x)||'solid');
/* the outfit's colours a square can pick up (families, white left out): {all, tieAcc (the tie's second, third and accents)} */
const psTargets=(top,shirt,tie)=>{const ok=c=>c&&c!=='white',tc=colsOf(tie),ta=[...tc.slice(1),...accFams(tie)].filter(ok);
  return {all:new Set([...tc,...accFams(tie),...colsOf(shirt),...colsOf(top),...accFams(top)].filter(ok)),tieAcc:new Set(ta)}};
const psEcho=(p,top,shirt,tie)=>{const T=psTargets(top,shirt,tie),mine=[...colsOf(p),...accFams(p)].filter(c=>c!=='white');
  return {hit:mine.some(c=>T.all.has(c)),acc:mine.some(c=>T.tieAcc.has(c))}};
function pocketScore(p,top,shirt,tie,day){const occ=day&&day.occ;
  if(psSameTie(p,tie))return PS_NEVER;
  if(occ==='funeral')return psWhite(p)&&(patBase(p.pattern)||'solid')!=='border'?PS_WHITE:PS_NEVER;
  const e=psEcho(p,top,shirt,tie),white=psWhite(p);let v=e.hit?PS_ECHO+(e.acc?PS_ECHO_ACC:0)-(tie&&pcol(p)===pcol(tie)?PS_TONE:0):white?PS_WHITE:PS_CLASH;
  if(white&&e.hit)v=Math.max(v,PS_WHITE);
  if(day&&day.formal)v+=white?PS_FORMAL:-PS_FORMAL;
  return v}
function beltFit(shoe,belt){
  if(shoeStyle(shoe)==='sneaker'||shoeStyle(shoe)==='combat')return 0;   // sneakers and combat boots don't call for a matching belt: any belt will do
  if(leatherGroup(planCol(belt))!==leatherGroup(planCol(shoe)))return null;
  const fs=finish(shoe.leather),fb=finish(belt.leather);
  if(fs===fb)return 3;
  if((fs==='smooth'&&fb==='grain')||(fs==='grain'&&fb==='smooth')||(fb==='textile'&&fs==='suede'))return 0;   // (a canvas belt goes with casual suede)
  return null; // suede vs smooth, patent vs anything else
}
/* shoes the planner keeps back because belts are owned and none matches them (a belt that doesn't match is a real mistake and no belt
   is a last resort): the belt they wait for ("black smooth leather belt"), else ''. The audit: black oxfords and only a brown belt, the
   black pair never planned and nothing said why (the score's Variety line and Insights now say it) */
const beltWait=s=>{if(!s||s.type!=='shoes'||shoeStyle(s)==='sneaker'||shoeStyle(s)==='combat'||!inRotation(s))return '';const B=items.filter(b=>b.type==='belt'&&inRotation(b));
  if(!B.length||B.some(b=>beltFit(s,b)!==null))return '';return `${leatherGroup(planCol(s))} ${finish(s.leather)==='suede'?'suede':'smooth leather'} belt`};
function shoeFormality(shoe,suitDay){
  const f=finish(shoe.leather);
  if(f==='patent')return -200;               // evening wear: only if nothing else exists
  if(f==='suede')return suitDay?-SUIT_SUEDE:0;   // fine with a blazer, too casual with a suit
  if(f==='grain')return suitDay?-8:0;
  return 2;                                  // smooth calf / cordovan
}
/* with a suit, formality wins (the owner's decision, fix round 3, 2026-11-16): suede costs SUIT_SUEDE (30, was 15), and the watch's strap and
   metal count SHOE_WATCH (half) in the shoe choice, so a brown strap and a gold buckle no longer put casual suede loafers with a suit most days
   (the audit: suede on 82 of 101 suit days, +8 strap +6 metal against -20 -6 for oxblood calf; the score's Watch strap check takes 3 of 5).
   Leather shoes want a day to dry: yesterday's pair costs SHOE_AGAIN (25, was 7) when another pair suits, more than the halved strap and
   metal swing (20), less than no matching belt (30) (the audit: one pair 87 times two days running) */
const SUIT_SUEDE=30,SHOE_WATCH=.5,SHOE_AGAIN=25;
/* rain wins (the owner, 2026-11-17, on the code review's CR-3-02): suede (and nubuck) is not planned on a rainy day while another pair
   suits, even when that means yesterday's pair again; it was -25, the same as SHOE_AGAIN, so resting yesterday's calf pair put suede in the rain.
   But not over a real mistake (the owner, 2026-11-24, R3 N1): at 1000 black calf under a brown suit, or patent, beat brown suede that suited;
   60 is more than SHOE_AGAIN and less than a pair that doesn't suit (NO_SHOES) or patent (shoeFormality -200). dayPools' shoeOk counts the rain too */
const RAIN_SUEDE=60;
function watchFit(w,shoe,belt){
  let v=0;const o=watchOpts(w);
  if(o.band==='leather'&&shoe)v+=leatherGroup(planCol(w))===leatherGroup(planCol(shoe))?8:-20;
  if(belt)v+=metalSame(metalOf(w),metalOf(belt))?6:-6;
  return v;
}

/* bump PLAN_RULES whenever the planning rules change: on the next start the app re-plans the days after today (the week's locks and
   the app's own recorded pieces go; the owner's swaps and picks (force, skip, the vest) and a kept trip stay: replanFuture(true) in history.js) */
const PLAN_RULES=33;   // what each number changed: CLAUDE.md, "PLAN_RULES history" (add the next one there)
/* ---- favorites (2026-11-18, the owner's approved design, option B): settings.fav = {looks:[{j,sh,tie,at}], items:[id]}, marked by hand
   only (fav.js). A favorite look is the day's jacket, shirt and tie by id (j null on a day without a jacket, tie null without a tie). The
   planner brings a favorite look back on its own (favDue in planSim) and gives favorite pieces a rest target shorter by a fifth (FAV_REST_K)
   and the win when outfits tie (FAV_TIE). With no favorites nothing here changes a plan. */
const FAV_REST_K=1.25;   // a favorite piece's rest counts a quarter more: its rest target is a fifth shorter (a tie's 25 days, 20)
const FAV_TIE=1;   // a favorite piece wins when two choices score the same, or within a point (.01 moved too little: on the bench wardrobes a favorite tie 0-18% more wears, now 7-50%)
const FAV_LOOK_REST=15;   // workdays a favorite look rests before the planner brings it back (about three weeks)
const FAV_WEEK=7;   // at most one favorite look in any 7 days (worn, picked or planned)
let favMemo={f:undefined,looks:[],items:null};
const favRead=()=>{const f=settings?settings.fav:undefined;if(favMemo.f===f)return favMemo;
  const L=f&&Array.isArray(f.looks)?f.looks.filter(l=>l&&typeof l.sh==='string'&&(l.j||l.tie)):[],I=f&&Array.isArray(f.items)?f.items.filter(x=>typeof x==='string'):[];
  return favMemo={f,looks:L,items:I.length?new Set(I):null}};
const favKey=(j,sh,tie)=>(j||'-')+'|'+(sh||'-')+'|'+(tie||'-');
const favLookKey=l=>favKey(l.j,l.sh,l.tie);
const favLooks=()=>favRead().looks;
const favItemSet=()=>favRead().items;
const isFavItem=id=>{const s=favRead().items;return !!s&&s.has(id)};
/* the favorite look an outfit is (its jacket, shirt and tie), or null */
const favLookOf=o=>{const L=favRead().looks;if(!L.length||!o||!o.shirt)return null;const k=favKey(o.top&&o.top.id,o.shirt.id,o.tie&&o.tie.id);return L.find(l=>favLookKey(l)===k)||null};
/* a shirt and tie the owner loves together: Harmony doesn't mark that pairing down (dialHarmony) */
const favPair=(sh,x)=>{const L=favRead().looks;return !!L.length&&!!sh&&!!x&&L.some(l=>l.sh===sh.id&&l.tie===x.id)};
const QWIN=8,SH_CAP=45;   // outfits within this many points of the best one take turns (rest decides among them)
const TIE_DUE=[.6,1.4];   // a tie's look bar fades from .6 of its turn of rest to nothing at 1.4 turns ([.5,1.25] let a rested tie outweigh a shirt color repeat: tests/jacketcolour.test.js) (pants and shirts: one to two turns)
const TIE_LIGHT=150,TIE_LIGHT_GAP=40,LIGHT_TIE_SHIRTS=4;   // light ties and the darker shirts the clothes choice adds for them (chooseClothes)
const LOOK_PAIR=3,LOOK_K=2,LOOK_FREE=3,LOOK_RESTED=.75;   // the look in the clothes choice (chooseClothes): points per point of dialLook short of each piece's own best outfit, and of the best rested one's
const FORMAL_QWIN=3;   // a formal day, a wedding or a funeral: only outfits this close to the best one take turns, so the white shirt (formalShirt) isn't traded for rest
const TIE_CREEP=.03,TIE_CREEP_MAX=9;   // a tie's rest keeps creeping after 30 days, capped well under TIE_GAP so a tie never repeats for it
/* jacket colour groups, as the eye reads them: every grey from light grey to charcoal is one look, two navies are one look. A jacket in the same
   group as the previous workday's (weekends and days off skipped) loses about 8 days of rest; a near group or the workday
   before that counts less. Rest still decides when every choice repeats a colour. */
const JKT_GROUP={lightgrey:'grey',midgrey:'grey',grey:'grey',silver:'grey',charcoal:'grey',darkgrey:'grey',gunmetal:'grey',slate:'charcoal',black:'black',
  navy:'navy',darknavy:'navy',deepblue:'navy',blue:'blue',steelblue:'blue',lightblue:'blue',brown:'brown',taupe:'brown',deeptaupe:'brown',rust:'brown',tan:'tan',khaki:'tan',cream:'tan',
  olive:'green',green:'green',burgundy:'red',wine:'red',oxblood:'red'};
const JKT_NEAR=[['grey','charcoal'],['charcoal','black'],['navy','blue'],['navy','charcoal'],['brown','tan']];
const jacketGroup=i=>{const c=planCol(i);return JKT_GROUP[c]||fam(c)};
const groupsNear=(a,b)=>JKT_NEAR.some(([x,y])=>(x===a&&y===b)||(x===b&&y===a));
// prev: the previous workdays' groups (latest first); next: the next workday's group when that day is already fixed
// (worn, or a jacket the user picked), so a pinned day is not crowded either
const DARK_JKT=['black','charcoal','darkgrey'];
/* a and b: {g: group, c: colour}. Black next to charcoal or dark grey also reads as "dark again", and so do any two very dark jackets
   (brightness under JKT_VDARK of 255: black 22, dark navy 31; navy 37 and charcoal 62 are not), whatever their groups (2026-11-14: the
   owner's ink aubergine pinstripe, based on dark navy, then his black suit; and his "mid grey worsted", based on gunmetal, sat in the
   charcoal group, only near the greige melange's grey, so the two greys ran back to back: gunmetal is grey now) */
/* the same group as the workday before (or the next fixed one) costs JKT_SAME (60, was 40: on the owner's wardrobe a well-rested grey suit
   followed a grey blazer, 19 then 22 Nov; measured over his next 124 workdays: 40 gave 1 jacket-group repeat and 1 tie-colour repeat, 60
   and 80 none, scores and the 12 jackets worn unchanged; 80 broke the test wardrobe's tie colours (3 repeats in six months), 60 doesn't) */
const JKT_SAME=60;
const JKT_VDARK=34,darkJkt=c=>DARK_JKT.includes(c)||lumCol(c)<JKT_VDARK;
const nearCost=(a,b)=>a.g!==b.g&&darkJkt(a.c)&&darkJkt(b.c)?26:groupsNear(a.g,b.g)?6:0;
const colourRepeat=(i,prev,next,gw)=>{const me={g:jacketGroup(i),c:planCol(i)},w=gw?gw(me.g):1;let v=0;
  (prev||[]).slice(0,2).forEach((p,n)=>{if(!p||!p.g)return;v+=p.g===me.g?Math.round((n?12:JKT_SAME)*w):n?Math.round(nearCost(p,me)/3):nearCost(p,me)});
  if(next&&next.g)v+=next.g===me.g?Math.round(JKT_SAME*w):nearCost(next,me);return v};
/* how avoidable a repeat of group g is among the jackets the day can take (topGw): the other jackets over the group's own, at most 1. A
   wardrobe with three grey suits and one brown one can't avoid a grey after a grey without brown every other day: there a grey repeat
   costs (1/3)³ of JKT_SAME, about 2, and the four suits rotate evenly (2026-11-14, the audit's walkthrough: brown 35 of 94 suit days, the
   greys 19-20; now 23-24 each). Measured with a suit every workday (tests/jacketcolour.test.js): a third (20) left brown on 40% of the suit
   days, squared (7) 31%, cubed 25%, each suit 31 of 124, a grey after a grey on 61 of 124 days, the fewest even rotation allows. Cubed
   leaves the full cost to a balanced wardrobe (no group bigger than the rest together: the owner's, unchanged) */
/* the very jacket worn on the workday before costs JKT_AGAIN more (2026-11-15, the audit: a wedding's suit deleted, the wedding took the
   suit locked for the day before, two days running scored 99): rest alone was outweighed by an occasion's preference; a funeral's black
   suit or a formal day's dark one still wins by more */
const JKT_AGAIN=30;
/* a day without any shoes that suit the trousers (or the suit) is a real mistake (rateOutfit: Shoes, hard): trousers or a suit with
   none in the day's shoes cost NO_SHOES, so they are planned only when nothing else can be (the audit: stone trousers with black shoes
   every other day while charcoal trousers were free) */
const NO_SHOES=40;
/* the week's locks are let go once the wardrobe has grown past a type it was locked with too few of (fewer than LOCK_THIN in rotation
   when the lock was made, rec.lockAt): a new wardrobe is built one item at a time and its first week was locked from one suit (the
   audit: the navy suit on all 7 locked days, its blazer day too, after a second suit and a blazer were added). Locks from before
   lockAt existed, and a wardrobe with LOCK_THIN of each, keep them */
const LOCK_THIN=3,LOCK_TYPES=['suit','blazer','pants','shirt','tie','shoes','belt'];
const lockStale=(rec,pool)=>{const at=rec&&rec.lock&&+rec.lockAt;if(!at)return false;
  return LOCK_TYPES.some(t=>{let old=0,nu=false;for(const i of pool(t)){if((+i.added||0)>at)nu=true;else old++}return nu&&old<LOCK_THIN})};
/* a day's recorded pieces written ahead of the day by a hand pick or "Suggest another" of an earlier version (fix round 3, W2-17-01):
   they were the outfit from before the change, and once the day was past without the app being opened on it they stood as worn in place
   of the pick. Told apart by the record: a pick or swap (force, skip) last saved before the day began, not corrected (edited), not marked
   worn by hand and not recorded by the app afterwards (auto). Such pieces are not the day's: it is planned from its picks and recorded
   again (history.js recordDays) */
const idsAhead=r=>{if(!(r&&r.ids&&(r.force||r.skip)&&!r.edited&&!r.auto&&r.worn!==true))return false;const [y,m,d]=String(r.date).split('-').map(Number);return typeof r.updated==='number'&&r.updated<+new Date(y,m-1,d)};   // (no stamp: a hand-made record, kept)
/* the day the wardrobe began: the first item's `added` (null when an item has none, from before it existed). The simulation doesn't plan
   the days before it: their made-up outfits counted as worn ("This suit was worn 1 day ago" on a new wardrobe, the first outfit marked
   down for "the same shirt as two workdays ago", the audit) */
const wardStart=()=>{let s=Infinity;for(const i of items){if(!i.added)return null;if(i.added<s)s=i.added}if(!isFinite(s))return null;const d=new Date(s);d.setHours(0,0,0,0);return d};
const topGw=pl=>{const c={};for(const i of pl){const g=jacketGroup(i);c[g]=(c[g]||0)+1}return g=>Math.min(1,((pl.length-(c[g]||0))/Math.max(1,c[g]||0))**3)};
/* shirts and ties get the same treatment, with their own groups. White and light blue are the staples: a repeat of those costs
   little. These penalties only choose among outfits that already score within QWIN of the best one. */
const SHIRT_GROUP={white:'white',ivory:'white',cream:'white',lightblue:'lightblue',periwinkle:'blue',blue:'blue',steelblue:'blue',lavender:'purple',pink:'pink',
  paleyellow:'yellow',beige:'beige',mint:'green',lightgrey:'grey',midgrey:'grey',grey:'grey',darkgrey:'grey',charcoal:'grey',slate:'grey',navy:'navy',darknavy:'navy',black:'black',burgundy:'red'};
const TIE_GROUP={navy:'navy',darknavy:'navy',deepblue:'navy',blue:'blue',steelblue:'blue',lightblue:'blue',slate:'blue',black:'black',charcoal:'black',grey:'grey',silver:'grey',
  burgundy:'red',wine:'red',red:'red',oxblood:'red',pink:'pink',purple:'purple',lavender:'purple',green:'green',olive:'green',brown:'brown',tan:'brown',rust:'brown',gold:'gold',cream:'cream'};
const shirtGroup=i=>{const c=planCol(i);return SHIRT_GROUP[c]||fam(c)},tieGroup=i=>{const c=planCol(i);return TIE_GROUP[c]||fam(c)};
const COMBO_CAP=12;   // comboRepeat at most this for a tie other than the workday before's (outfit's comboCost, the code review CR-3-03)
const comboRepeat=(sh,x,hist)=>{if(!hist||!hist.length)return 0;const sc=sh?shirtGroup(sh):null;let v=0;
  hist.slice(0,2).forEach((h,n)=>{if(!h)return;if(x&&h.tie===x.id)v+=n?3:7;if(x&&h.tie===x.id&&sc&&h.sc===sc)v+=n?4:8;
    else if(sc&&h.sc===sc&&sc!=='white'&&sc!=='lightblue')v+=n?1:2});return v};
/* the same tie with the same shirt colour within the last PAIR_DAYS workdays, under any jacket, costs PAIR_GAP (the owner, 2026-11-16:
   a pink shirt and the black-and-pink tie on 15 Nov came back on 24 Nov under another suit: comboRepeat only knows each jacket's own
   last two outfits, the other repeats two or three workdays). Every shirt colour, white and light blue too (the owner's manager's choice).
   pairs: the latest workdays' {tie, sc} (planSim), latest first; measured on the owner's plan to 31 Jan: such repeats 6 → 0, scores unchanged */
const PAIR_GAP=5,PAIR_DAYS=10;
const pairRepeat=(sh,x,pairs)=>{if(!sh||!x||!pairs||!pairs.length)return 0;const sc=shirtGroup(sh);return pairs.some(p=>p&&p.tie===x.id&&p.sc===sc)?PAIR_GAP:0};
/* how a shirt and a tie read at a glance: every dark shirt (black, charcoal, navy, slate, burgundy...) is one "dark shirt" look,
   and black, charcoal, grey and silver ties are one "monochrome" look. Used for repeats, never for matching */
const shirtLook=sh=>sh?darkShirt(sh)?'dark':shirtGroup(sh):null;
const MONO_TIE=['black','grey'];
const tieLook=x=>{if(!x)return null;const g=tieGroup(x);return MONO_TIE.includes(g)?'mono':g};
const shirtRepeat=(sh,prev)=>{if(!sh||!prev)return 0;const g=shirtGroup(sh),l=shirtLook(sh),staple=g==='white'||g==='lightblue';let v=0;
  prev.slice(0,2).forEach((p,n)=>{if(!p)return;if(p.sg===g)v+=staple?(n?0:2):(n?3:8);else if(l==='dark'&&p.sl==='dark')v+=n?2:6});return v};
/* the same tie within three workdays costs as much as the day before's (the owner's choice, 2026-11-13: one tie on Dec 6 and Dec 8, two
   workdays apart, cost only 4); third: the summary of the workday three back. Tie colours keep their two-day rule */
const TIE_GAP=18;   // the same tie on any of the last three workdays (the day before included)
/* the very tie of the workday before costs TIE_NEXT more (the re-audit, 2026-11-15: with three ties every tie is within three workdays,
   all cost TIE_GAP alike and rest (under 2 points) decided, so the day before's tie came back on 33 of 101 workdays). Two and three back keep TIE_GAP (the owner's choice) */
const TIE_NEXT=20;   // measured on the tester's 3 ties over 101 workdays: next-day repeats 33 → 1, average score 95.9 either way (12 left 3)
const tieRepeat=(x,prev,third)=>{if(!x||!prev)return 0;const g=tieGroup(x),l=tieLook(x);let v=0;
  prev.slice(0,2).forEach((p,n)=>{if(!p)return;if(p.tid===x.id)v+=TIE_GAP+(n?0:TIE_NEXT);else if(p.tg===g)v+=n?2:15;else if(l==='mono'&&p.tl==='mono')v+=n?1:8});if(third&&third.tid===x.id)v+=TIE_GAP;return v};
/* the ties and shirts already fixed on the next 3 workdays (fixedAhead's fx: picked, moved there, worn or locked as shown; w = 0, 1, 2
   workdays ahead, n its day number) are avoided as the last three workdays are: the next one as the day before, then as two and
   three back. NEXT_SHIRT: the very shirt fixed for a day within the wash cycle (settings.laundryDays calendar days; the next
   workday always) is kept for it, as the laundry rule keeps yesterday's (a staple white shirt's repeat is only 2) */
const NEXT_SHIRT=40;
const aheadTie=(x,fx)=>{if(!x||!fx||!fx.length)return 0;let v=0;for(const f of fx)v+=f.w===0?tieRepeat(x,[f]):f.w===1?tieRepeat(x,[null,f]):tieRepeat(x,[],f);return v};
const aheadShirt=(sh,fx,n)=>{if(!sh||!fx||!fx.length)return 0;const LD=Math.max(0,+(settings.laundryDays??1)||0);let v=0;
  for(const f of fx){v+=f.w===0?shirtRepeat(sh,[f]):f.w===1?shirtRepeat(sh,[null,f]):0;if(sh.id===f.sid&&LD>0&&(f.w===0||f.n-n<=LD))v+=NEXT_SHIRT}return v};
/* the whole look: the same jacket colour group with the same shirt look and tie look as one of the last two workdays
   (light grey blazer, dark shirt, grey tie two days after a grey suit, black shirt, black tie) reads as the same outfit again.
   Same jacket colour and shirt look with a different tie still costs a little, unless the shirt is a white or light blue staple */
const lookRepeat=(top,sh,x,prev)=>{if(!top||!prev)return 0;const jg=jacketGroup(top),sl=shirtLook(sh),tl=tieLook(x);let v=0;
  prev.slice(0,2).forEach((p,n)=>{if(!p||p.jg!==jg||p.sl!==sl)return;
    if(p.tl===tl)v+=n?20:25;else if(sl!=='white'&&sl!=='lightblue')v+=n?8:10});return v};   // same jacket colour and shirt look, another tie: half a repeat
/* ---- the real mistakes, each written once (the code review, CR-3-13) ----
   Each rule the jacket, pants, shirt, tie and shoes can break is one test here. The planner (clothesHard, jacketClean, the shoe choice),
   the score (rateOutfit's hard checks) and the day's notes all read these, so they can't drift apart; the points and the words stay with
   each reader. Callers check that the pieces exist */
const SHOE_LINE=-50;   // shoeScore at or under this: shoes that don't suit the pants or suit (rateOutfit: Shoes, hard)
const shoeSuits=(t,b,s)=>shoeScore(t,b,s)>SHOE_LINE;
const patsHard=P=>P.length>=3||(P.length===2&&P[0].type===P[1].type&&P[0].scale===P[1].scale);   // three bold patterns, or two of one type and scale
/* the shirt the jacket's color, or a dark shirt under a dark jacket (a casual top picked by hand, a navy sweater under a charcoal blazer,
   is no dark dress shirt: the code review, CR-3-09) */
const shirtJacketHard=(t,sh)=>!!(t&&sh&&!darkUnderLight(t,sh)&&(pcol(sh)===pcol(t)||(darkShirt(sh)&&!CASUAL_TOPS.includes(sh.type))));
const tieFlat=(sh,x)=>darkShirt(sh)?tieLum(x)-LUM(sh)<25:LUM(sh)-LUM(x)<25;   // no contrast: on a dark shirt not lighter, else not darker
const tieAsShirt=(sh,x)=>pcol(x)===pcol(sh);
const tieShirtHard=(sh,x)=>tieAsShirt(sh,x)&&tieFlat(sh,x);   // the tie disappears into the shirt
const blackOnBlack=(t,x,occ)=>pcol(t)==='black'&&pcol(x)==='black'&&occ!=='funeral';   // a black tie on a black suit reads as funeral wear
const pantsAsJacket=(t,b)=>pcol(b)===pcol(t);   // odd pants the jacket's color: neither a suit nor a contrast
const oneColor=(t,sh,x)=>pcol(t)===pcol(sh)&&pcol(sh)===pcol(x);   // jacket, shirt and tie all one color
/* the clothes make a real mistake: the rules above that the jacket, trousers, shirt and tie decide, and trousers with no shoes of the day
   that suit them (shoeOk from outfit) */
function clothesHard(t,b,sh,x,sd,day,shoeOk){
  if(patsHard(patsOf([[t,'top'],[sd?null:b,'bot'],[sh,'shirt'],[x,'tie']])))return true;
  if(shirtJacketHard(t,sh))return true;
  if(sh&&x&&tieShirtHard(sh,x))return true;
  if(t&&x&&blackOnBlack(t,x,day&&day.occ))return true;
  if(!sd&&t&&b&&pantsAsJacket(t,b))return true;
  if(t&&sh&&x&&oneColor(t,sh,x))return true;
  if(shoeOk&&(b||t)&&!shoeOk(t,sd?t:b))return true;
  return false}
/* a tie clip's or cufflinks' metal against the watch and the buckle (an enamel clip by the tie: enamelPref); outfit() and the tests'
   fixed plan (history.js fitRule) */
const accMetal=(c,tie,watch,belt)=>metalOf(c)===null?enamelPref(c,tie):(watch?(metalSame(metalOf(c),metalOf(watch))?6:-4):0)+(belt?(metalSame(metalOf(c),metalOf(belt))?3:-2):0);
/* how right a jacket is for an occasion ('formal' or an OCC key): jscore in outfit() and fixedAhead in planSim */
const occTop=(oc,j,season)=>oc==='formal'?formalTop(j):OCC[oc].top(j,season);
/* a piece's color in words: its own color (an owner's color by its own name), never the color it behaves like (planCol): a "Dusty pink"
   suit based on tan was a "tan jacket" in the reasons (W2-17-04). prettyCols turns the key into its name */
const spokenCol=i=>primaryCol(i);
/* ---- odd vests (2026-12-01, the owner's ask): a suit worn with the vest of another of his three-piece suits, e.g. a charcoal vest
   under the light gray suit. Today's Vest row offers them, the suit's item sheet lists them, and the plan wears one now and then
   (planner.js simOddVest: about once a week, the pairs in turn); the matching vest stays the usual. The menswear rules the owner accepted:
   - a clear contrast: the vest at least ODD_DL L* darker and ODD_DE dE00 away (a near miss looks like a mistake), never lighter
   - the same color family or a classic neutral mix (ODD_MIX: charcoal, black or navy on gray; navy or charcoal on navy; brown on brown
     and tan); black only on gray (ODD_BLACK)
   - one pattern at most (PAT_TYPE: stripes, checks, motifs; a fine weave such as herringbone or twill reads plain)
   - the same weight and texture (oddWeight from the material: flannel with flannel, worsted with worsted; skipped where either is
     missing) and no warm-weather with cold-weather cloth
   oddVestRate(suit, vest) -> {ok, score, why} (why: the reason to wear it, or why it is skipped); oddVests(list, suit) -> the good ones
   (score >= ODD_MIN), best first, at most ODD_MAX. Pure: reads only the items given and the color tables */
const ODD_FAM={grey:'gray',charcoal:'gray',black:'gray',silver:'gray',navy:'navy',blue:'navy',brown:'brown',tan:'brown'};
const ODD_MIX={gray:['gray','navy'],navy:['navy','gray'],brown:['brown']};   // the vest families that go on each suit family
const ODD_DL=12,ODD_DE=11,ODD_MIN=70,ODD_MAX=3,ODD_BLACK=20,ODD_PAT=6;
const ODD_WEIGHT={flannel:'soft',tweed:'soft',cashmere:'soft','camel hair':'soft',moleskin:'soft',corduroy:'pile',velvet:'pile',linen:'linen','linen blend':'linen',cotton:'cotton',seersucker:'cotton','tropical wool':'light'};
const oddWeight=i=>{const m=String(i.material||'').toLowerCase().trim();return m?ODD_WEIGHT[m]||'worsted':null};   // (wool, wool blend, mohair blend …: worsted)
const ODD_CLOTH={soft:'flannel or tweed',pile:'corduroy or velvet',linen:'linen',cotton:'cotton',light:'tropical wool',worsted:'worsted'};
// (an owner's color named in British spelling reads in American English in these reasons)
const oddCol=i=>colName(primaryCol(i)).toLowerCase().replace(/\bgrey\b/g,'gray').replace(/colour/g,'color'),oddA=t=>(/^[aeiou]/.test(t)?'an ':'a ')+t;
function oddVestRate(suit,vest){
  if(!suit||!vest||suit===vest||suit.id===vest.id||suit.type!=='suit'||!hasVest(vest))return {ok:false,score:0,why:''};
  const cs=fam(planCol(suit)),cv=fam(planCol(vest)),fs=ODD_FAM[cs],fv=ODD_FAM[cv],ls=rgbLab(...hexRgb(colOf(suit))),lv=rgbLab(...hexRgb(colOf(vest))),dl=ls[0]-lv[0],de=dE00(ls,lv);
  const ps=PAT_TYPE[patOf(suit)],pv=PAT_TYPE[patOf(vest)],ws=oddWeight(suit),wv=oddWeight(vest),ss=itemSeason(suit),sv=itemSeason(vest);
  // each rule on its own (checks: true passes), so a page can show them all; why names the first that fails
  const checks={contrast:dl>=ODD_DL&&de>=ODD_DE,family:!!(fs&&fv&&ODD_MIX[fs].includes(fv))&&!(cv==='black'&&fs!=='gray'),pattern:!(ps&&pv),
    weight:!(ws&&wv&&ws!==wv),season:!(ss&&sv&&ss!=='all'&&sv!=='all'&&ss!==sv)};
  const no=why=>({ok:false,score:0,why,dl,de,checks});
  if(!fs||!fv||!ODD_MIX[fs].includes(fv))return no(`${oddA(oddCol(vest))} vest clashes with ${oddA(oddCol(suit))} suit`);
  if(cv==='black'&&fs!=='gray')return no(`black goes on gray, not on ${oddCol(suit)}`);
  if(dl<=0)return no('lighter than the suit: an odd vest is darker');
  if(dl<ODD_DL||de<ODD_DE)return no('too close to the suit’s color: it reads as a mismatch');
  if(!checks.pattern)return no(`two patterns (${patOf(suit)} and ${patOf(vest)})`);
  if(!checks.weight)return no(`${ODD_CLOTH[wv]} with ${ODD_CLOTH[ws]}: different cloth weights`);
  if(!checks.season)return no('a warm-weather cloth with a cold-weather one');
  // the score: a clear step in lightness (best around 15-35 L*), a classic mix, a plain vest
  let score=60+Math.min(dl-ODD_DL,20)-Math.max(0,dl-35)*.5,how;
  if(fs==='gray'&&fv==='gray'){score+=cv==='black'?10-ODD_BLACK:10;how=cv==='black'?`black on ${oddCol(suit)}, a strong contrast`:`darker ${oddCol(vest)} on ${oddCol(suit)}, the classic odd vest`}
  else if(fs==='gray'&&fv==='navy'){score+=8;how=cv===primaryCol(vest)||oddCol(vest)==='navy'?`navy on ${oddCol(suit)}, a classic pairing`:`${oddCol(vest)} on ${oddCol(suit)}: navy on gray, a classic pairing`}
  else if(fs==='brown'){score+=10;how=`${oddCol(vest)} on ${oddCol(suit)}: a deeper brown on a lighter one`}
  else if(fs==='navy'&&fv==='navy'){score+=4;how=`${oddCol(vest)} on ${oddCol(suit)}: a deeper navy on a lighter one`}
  else {score+=2;how=`${oddCol(vest)} on ${oddCol(suit)}: quiet neutrals`}
  if(pv)score-=ODD_PAT;
  const pat=pv?`; its ${patOf(vest)} is the only pattern`:ps?`; a plain vest under the ${patOf(suit)}`:'';
  return {ok:true,score:Math.round(score),why:how+pat,dl,de,checks}}
function oddVests(list,suit){if(!suit||suit.type!=='suit')return [];const out=[];
  for(const v of list||[]){if(!v||v.type!=='suit'||v.id===suit.id)continue;const r=oddVestRate(suit,v);if(r.ok&&r.score>=ODD_MIN)out.push({vest:v,score:r.score,why:r.why})}
  return out.sort((a,b)=>b.score-a.score||(a.vest.id<b.vest.id?-1:1)).slice(0,ODD_MAX)}
globalThis.HOOK={__proto__:globalThis.HOOK||null,ODD_MIN,ODD_MAX,oddVestRate,oddVests,HARM,JKT_SAME,LOOK_K,PAIR_GAP,clothesHard,colourRepeat,darkUnderLight,enamelPref,lightTop,lookRepeat,lumOf,metalSame,patsOf,psEcho,psSameTie,psWhite,shirtRepeat,sockBright,sockPatScore,tieLum,tieRepeat,tieScore,favKey,favLookOf,formalTop,metalOf,patInfo,pcol,shirtLook,shoeScore,sockEcho,sockScore,tieLook,fam,PAIR_DAYS,PLAN_RULES,beltFit,beltWait,clothesScore,darkShirt,favLookKey,finish,jacketGroup,leatherGroup,pairScore,patternScore,shirtGroup,shirtScore,tieGroup};
export {oddVestRate,oddVests,LOOK_K,fam,withColRun,pcol,SH,HARM,colsOf,lumOf,darkShirt,lightTop,darkMode,darkUnderLight,tieLum,shirtScore,tieScore,pairScore,patInfo,patsOf,patternScore,formalTop,clothesScore,shoeScore,sockEcho,sockScore,sockBright,sockBold,sockPatScore,leatherGroup,finish,metalOf,metalSame,enamelPref,psWhite,psSameTie,psEcho,pocketScore,beltFit,beltWait,shoeFormality,watchFit,PLAN_RULES,favKey,favLookKey,favLooks,favItemSet,isFavItem,favLookOf,QWIN,jacketGroup,JKT_SAME,colourRepeat,lockStale,idsAhead,shirtGroup,tieGroup,PAIR_GAP,PAIR_DAYS,shirtLook,tieLook,shirtRepeat,tieRepeat,lookRepeat,shoeSuits,clothesHard,accMetal,colRun,TIE_ON_SHIRT,BLAZER_TROUSERS,isCamo,camoUniform,FORMAL_SHIRT_K,formalShirt,formalTie,OCC,SHOE_FIT,shoeCtx,shoeClash,sockFormalDay,clipAllowed,PS_MIN,PS_AGAIN,SHOE_WATCH,SHOE_AGAIN,RAIN_SUEDE,FAV_REST_K,FAV_TIE,FAV_LOOK_REST,FAV_WEEK,favPair,SH_CAP,TIE_DUE,TIE_LIGHT,TIE_LIGHT_GAP,LIGHT_TIE_SHIRTS,LOOK_PAIR,LOOK_FREE,LOOK_RESTED,FORMAL_QWIN,TIE_CREEP,TIE_CREEP_MAX,JKT_AGAIN,NO_SHOES,wardStart,topGw,COMBO_CAP,comboRepeat,pairRepeat,TIE_GAP,NEXT_SHIRT,aheadTie,aheadShirt,SHOE_LINE,patsHard,shirtJacketHard,tieFlat,tieAsShirt,tieShirtHard,blackOnBlack,pantsAsJacket,oneColor,occTop,spokenCol};
