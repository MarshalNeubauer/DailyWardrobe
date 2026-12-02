/* Daily Wardrobe: SVG drawings (procedural fabrics, accessories, thumbnails, glue for the torso figure) */
import {emit} from './bus.js';
import {COLORS,FABRIC,HANDPICK_TYPES,METAL_TONES,TEXTURE_TYPES,TYPES,clipMetal,colOf,linkFace,lum,mix,nm,patBase,sockToe,strapBand} from './core.js';
import {CHECK_PATS,STRIPE_PATS,usableSett} from './detect.js';
import {linSrgb,srgbLin8} from './srgb.js';
import {ASM_CM_KINDS} from './asm-keys.js';
import {ASM_PX_MM} from './assemble.js';
import {asmSuitWeave} from './asm-look.js';
import {ASM_CU,ASM_WT,asmCmKind} from './asm-color.js';
import {asmCmRoute,asmCuTile,asmCuWants,asmWorstedTile,asmWtWants} from './asm-cm-job.js';
import {texPlainBand,TIE_TEX_K,TIE_DARK_L,TIE_DARK_X,texTones,TEX_TILES,texTileUrl,texTileSmooth,camoTileUrl,fabricDef} from './draw-tex.js';
import {drawShoeSide,SOCK_D,SOCK_TILT,sockCols,sockPatDef,sockClock,sockPat,drawSock,drawBelt,drawWatchTraced,SHOE_CB,CB_SOLE_DARK} from './draw-accessories.js';
import {trouserMarks,SUIT_D,suitFabric,suitMarks,BLAZER_D,blazerMarks,RAIN_D,rainMarks,PANTS_D,pantsFabric,pantsMarks,shirtMarks,OCP_RANK_SVG,casualMarks,tieMarks,COAT_D,coatMarks} from './draw-clothes.js';

/* small colour swatch for the item list: the precision swatch cut from the fabric close-up when the item has one (the cloth as it
   really is, white-balanced), else drawn from the tagged colours and pattern (like the mannequin), never cropped from the item photo,
   which the room's light tints */
let swN=0;
/* drawn: Today's pieces list, vest row and outfit chips show the drawn swatch (the pattern and weave readings) even for an item with
   a close-up. Every drawn swatch is scaled to read at this size ('dot' in fabricDef): two repeats of a stripe or windowpane, three
   motif cells, two and a half weave repeats with their contrast raised. */
/* flat: plain cloth with no grain (the pattern sheet's tiles: fabricDef's flat) */
/** @param {*} i @param {*} [drawn] @param {*} [flat] */ function swatchSVG(i,drawn,flat){
  const P='sw'+(swN++)+'-';let body;
  if(!drawn&&FABRIC.includes(i.type)&&i.swatch&&i.swSrc==='tex'&&i.texture&&TEXTURE_TYPES.includes(i.type))body=`<image href="${i.swatch}" width="16" height="16" preserveAspectRatio="xMidYMid slice"/>`;
  else if(FABRIC.includes(i.type)||HANDPICK_TYPES.includes(i.type)){const role=i.type==='tie'?'tie':i.type==='shirt'?'shirt':i.type==='pants'?'bot':'top';   // (the casual garments' stripe, heather or cable too, 2026-11-16)
    body=`<defs>${fabricDef(P+'f',i,role,'dot',flat)}<linearGradient id="${P}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".1"/></linearGradient></defs><rect width="16" height="16" fill="url(#${P}f)"/><rect width="16" height="16" fill="url(#${P}g)"/>`}
  else if(sockPat(i)){const sp=sockPat(i),[b]=sockCols(i);   // a patterned sock (2026-11-17): its knit flat, upright, two argyle diamonds across; a clock's motif in the middle
    body=`<defs>${sp.p==='clock'?'':sockPatDef(P+'f',sp.p,b,sp.c2,sp.c3,.62,0)}<linearGradient id="${P}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".14"/></linearGradient></defs><rect width="16" height="16" fill="${sp.p==='clock'?b:`url(#${P}f)`}"/>`+
      (sp.p==='clock'?`<g transform="translate(8 14.5) scale(.62) rotate(${-SOCK_TILT})">${sockClock(0,0,sp.c2)}</g>`:'')+`<rect width="16" height="16" fill="url(#${P}g)"/>`}
  else if(i.type==='pocketsquare'){const e=pocketEdge(i);   // its print, its contrast edge round it (2026-11-16)
    body=`<defs>${pocketDef(P+'f',i,'dot')}<linearGradient id="${P}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".1"/></linearGradient></defs><rect width="16" height="16" fill="url(#${P}f)"/>${e?`<rect x="1.25" y="1.25" width="13.5" height="13.5" fill="none" stroke="${e}" stroke-width="2.5"/>`:''}<rect width="16" height="16" fill="url(#${P}g)"/><rect width="16" height=".9" fill="#fff" opacity=".35"/><rect y="1.4" width="16" height="1.1" fill="#000" opacity=".1"/><rect y="7.4" width="16" height=".8" fill="#000" opacity=".12"/><rect y="8.2" width="16" height=".5" fill="#fff" opacity=".2"/>`}   // (its folds: the lit top fold, the crease across)
  else{// a bracelet watch and plain metal cufflinks show their metal; a tie clip is its colour (it has no metal field: it was always silver),
    // shiny when it is a metal colour; enamel cufflinks their face (2026-11-15)
    const clip=i.type==='tieclip',metal=(i.type==='watch'&&!strapBand(i))||(i.type==='cufflinks'&&!linkFace(i)&&i.metal!=='silk')||(clip&&!!clipMetal(i));
    const mM=(METAL_TONES[i.metal]||METAL_TONES.silver)[1],c=metal&&!clip?mM:colOf(i);
    body=`<defs><linearGradient id="${P}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="${metal?.45:.15}"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient></defs><rect width="16" height="16" fill="${c}"/><rect width="16" height="16" fill="url(#${P}g)"/>`}
  return `<svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${body}</svg>`;
}

/* ---------- the pocket square (2026-11-16, the owner: "a square fold, a bit out of the pocket") ----------
   Its cloth is drawn as a tie's print (dots, paisley, a stripe, a check, a foulard, a woven texture: fabricDef's tie tiles), plus its
   contrast edge for the pattern 'border' (pocketEdge: the second colour). The thumbnail is the square folded flat for the square ("TV")
   fold: a crisp straight top edge, the front fold across its lower part, the edge colour along its edges */
function pocketDef(id,i,ctx){return fabricDef(id,{...i,stripes:null,sett:null},'tie',ctx)}
const pocketEdge=i=>i&&(patBase(i.pattern)||'solid')==='border'?(i.secondaryColor&&COLORS[i.secondaryColor]?COLORS[i.secondaryColor]:lum(colOf(i))>.6?COLORS.navy:COLORS.white):null;
/* (v2, 2026-11-16, the owner: "add more of a fold, it looks too cartoony") the square folded as cloth: a rounded fold along the top, very
   slightly uneven, lit with the roll's shadow under it; the second layer's edge peeking out at the side and below; a soft crease across
   where it was folded again; two faint relaxed creases; the bottom corners turned under (the tuck); the edge colour following the fold */
const PS_TOP='M16,25.2 C27,23.6 38,24.6 50,23.9 S72,23.2 84,24.4',PS_FRONT=PS_TOP+' L84,76.5 L80.5,80 L19.5,80 L16,76.5 Z';
function pocketMarks(i,P){const e=pocketEdge(i),c=colOf(i),ln=lum(c)>.55?'#000':'#fff',clip=`clip-path="url(#${P}c)"`;
  return `<defs>${pocketDef(P+'f',i,'dot')}<clipPath id="${P}c"><path d="${PS_FRONT}"/></clipPath>`+
    `<linearGradient id="${P}v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".08"/><stop offset=".35" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".16"/></linearGradient>`+
    `<linearGradient id="${P}h" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".1"/></linearGradient></defs>`+
    `<path d="${PS_FRONT}" transform="translate(2.6 2.8)" fill="#000" opacity=".15"/>`+   // its soft shadow
    // the second layer: the same square, a little to the right and below, in its shade
    `<g class="ps-back" transform="translate(1.7 1.3)"><path d="${PS_FRONT}" fill="url(#${P}f)"/>${e?`<path d="${PS_FRONT}" fill="none" stroke="${e}" stroke-width="5"/>`:''}<path d="${PS_FRONT}" fill="#000" opacity=".2"/></g>`+
    `<path class="ps-front" d="${PS_FRONT}" fill="url(#${P}f)"/>`+
    (e?`<g ${clip} fill="none" stroke="${e}"><path d="${PS_TOP}" stroke-width="9.5"/><path d="M16,20 V82 M84,20 V82" stroke-width="9"/><path d="M14,80 H86" stroke-width="9"/></g>`:'')+
    `<g ${clip}><path d="${PS_FRONT}" fill="url(#${P}v)"/><path d="${PS_FRONT}" fill="url(#${P}h)"/>`+
    // the fold: a lit crease along the top, the roll's underside below it
    `<path d="${PS_TOP}" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="2.6"/><path d="${PS_TOP}" transform="translate(0 4.2)" fill="none" stroke="#000" stroke-opacity=".11" stroke-width="3.2"/>`+
    // the crease where it was folded again, and two relaxed creases
    `<path d="M16,45.2 C35,44.4 60,45.6 84,44.8" fill="none" stroke="#000" stroke-opacity=".12" stroke-width="1.6"/><path d="M16,46.6 C35,45.8 60,47 84,46.2" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width=".9"/>`+
    `<path d="M38.5,29 C39.5,42 38,56 39,72 M63,30 C62,44 63.5,58 62.5,70" fill="none" stroke="#fff" stroke-opacity=".07" stroke-width="3"/><path d="M40.5,31 C41.5,43 40,56 41,70 M65,32 C64,45 65.5,57 64.5,68" fill="none" stroke="#000" stroke-opacity=".045" stroke-width="2.6"/>`+
    // the layers' edges at the sides, and the bottom corners turned under
    `<path d="M18.4,27 V76 M81.4,26.5 V76.5" stroke="#000" stroke-opacity=".13" stroke-width=".7"/><path d="M16,69 L16,76.5 L19.5,80 L27,80 Z M84,69 L84,76.5 L80.5,80 L73,80 Z" fill="#000" opacity=".2"/></g>`+
    `<path d="${PS_FRONT}" fill="none" stroke="${ln}" stroke-opacity=".2" stroke-width=".5"/>`}
/* square thumbnail for items saved without a photo (also used as the live preview while adding one) */
let thumbN=0;
/* full: a fabric item drawn as a plain, edge-to-edge sample (no outline or shading), for comparing with its photo; flat: plain cloth
   with no grain (the pattern sheet's preview: fabricDef's flat) */
/** @param {*} i @param {*} [full] @param {*} [flat] */ function itemThumb(i,full,flat){
  const P='th'+(thumbN++)+'-';let g='';
  if(full&&FABRIC.includes(i.type)){const role=i.type==='tie'?'tie':i.type==='shirt'?'shirt':i.type==='pants'?'bot':'top';
    g=`<defs>${fabricDef(P+'f',i,role,undefined,flat)}</defs><rect width="100" height="100" fill="url(#${P}f)"/>`}
  else if(i.type==='blazer')g=blazerMarks(i,P);
  else if(i.type==='tie')g=tieMarks(i,P);   /* the traced tie with its rolled end (TIE_D) */
  else if(i.type==='shirt')g=shirtMarks(i,P);   /* the traced folded shirt (SHIRT_D) */   /* the traced coat with its model (BLAZER_D) */
  else if(FABRIC.includes(i.type)){
    const role=i.type==='tie'?'tie':i.type==='shirt'?'shirt':i.type==='pants'?'bot':'top';
    const jk=i.type==='suit',pk=i.type==='pants',shape=i.type==='tie'?'M42,8 L58,8 L55,22 L62,78 L50,92 L38,78 L45,22 Z':jk?SUIT_D.out:pk?PANTS_D.out:'M10,10 H90 V90 H10 Z';
    g=`<defs>${jk?suitFabric(P+'f',i):pk?pantsFabric(P+'f',i):fabricDef(P+'f',i,role)}<linearGradient id="${P}s" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".18"/><stop offset=".4" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient></defs>${jk?`<clipPath id="${P}so"><path d="${shape}" clip-rule="evenodd"/></clipPath>`:pk?`<clipPath id="${P}pc"><path d="${shape}"/></clipPath>`:''}<path d="${shape}" fill-rule="evenodd" fill="url(#${P}f)" stroke="#000" stroke-opacity=".25" stroke-width="${jk||pk?.3:.6}"/><path d="${shape}" fill-rule="evenodd" fill="url(#${P}s)"/>`+(jk?suitMarks(i,P):pk?pantsMarks(i,P):trouserMarks(i,P));
  }else if(i.type==='watch')g=drawWatchTraced(i,P);   /* the traced watch (WATCH_D); the old top view (drawWatch) was removed with the review's cleanup, CR-8-08 */
  else if(i.type==='shoes')g=`<g transform="translate(2 22)">${drawShoeSide(i,P)}</g>`;
  else if(i.type==='socks')g=drawSock(colOf(i),P,sockToe(i)&&COLORS[sockToe(i)],sockPat(i));   /* the traced pair (SOCK_D), in the full 100 box; its pattern (sockPat; none on a plain sock) */
  else if(i.type==='belt')g=`<g transform="translate(2 28)">${drawBelt(i,P)}</g>`;
  else if(i.type==='overcoat')g=coatMarks(i,P);   /* the traced topcoat with its model (COAT_D) */
  else if(i.type==='raincoat')g=rainMarks(i,P);   /* the traced raincoat with its model (RAIN_D) */
  else if(HANDPICK_TYPES.includes(i.type))g=casualMarks(i,P);   /* the casual garments laid flat (CASUAL_D) */
  else if(i.type==='cufflinks'&&i.metal==='silk'){const c=colOf(i),d=mix(c,'#000',.35),l=mix(c,'#fff',.3);   // silk knots (2026-11-15): two knotted balls of cord in its colour, no metal
    g=[32,68].map(x=>`<circle cx="${x}" cy="50" r="11" fill="${c}" stroke="${d}" stroke-width="1"/><path d="M${x-9},${46} Q${x},${54} ${x+9},${46} M${x-9},${54} Q${x},${46} ${x+9},${54} M${x-4},${41} Q${x+3},${50} ${x-4},${59} M${x+4},${41} Q${x-3},${50} ${x+4},${59}" fill="none" stroke="${d}" stroke-width="1.1" stroke-opacity=".7"/><ellipse cx="${x-3.5}" cy="45.5" rx="3.4" ry="2" fill="${l}" opacity=".6"/>`).join('')}
  else if(i.type==='cufflinks'){const [mL,mM,mD]=METAL_TONES[i.metal]||METAL_TONES.silver,f=linkFace(i)&&colOf(i);   // an enamel or stone face in the item's colour, in a metal rim (2026-11-15: the colour asked for was never drawn)
    g=[32,68].map(x=>`<circle cx="${x}" cy="50" r="12" fill="${mM}" stroke="${mD}" stroke-width="1.2"/>`+(f?`<circle class="link-face" cx="${x}" cy="50" r="8.6" fill="${f}" stroke="${mD}" stroke-width=".6"/><ellipse cx="${x-3}" cy="46.5" rx="3.6" ry="2.2" fill="#fff" opacity=".35"/>`:`<circle cx="${x-3}" cy="47" r="4" fill="${mL}"/><circle cx="${x}" cy="50" r="7.5" fill="none" stroke="${mD}" stroke-width=".6"/>`)).join('')}
  else if(i.type==='pocketsquare')g=full?`<defs>${pocketDef(P+'f',i)}</defs><rect width="100" height="100" fill="url(#${P}f)"/>${pocketEdge(i)?`<rect x="0" y="0" width="100" height="100" fill="none" stroke="${pocketEdge(i)}" stroke-width="16"/>`:''}`:pocketMarks(i,P);   /* folded for the square fold; full: its cloth edge to edge, the edge round it */
  else if(i.type==='tieclip'){const m=colOf(i);   /* its colour: a tie clip has no metal field */g=`<rect x="12" y="45" width="76" height="9" rx="3" fill="${m}" stroke="#000" stroke-opacity=".3"/><rect x="14" y="47" width="72" height="2" rx="1" fill="#fff" opacity=".45"/>`}
  else g=`<rect x="10" y="10" width="80" height="80" rx="8" fill="${colOf(i)}"/>`;
  return `<div class="ph thumb"><svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${TYPES[i.type]||'Item'}">${g}</svg></div>`;
}

/* ---------- the outfit figure (mannequin.js), worn with the app's tagged-colour fabrics ----------
   These factors size each weave on the traced mannequins (390x390 viewBox), so a pinstripe suit shows about the painter's stripe count
   and a polka-dot tie 3-4 dots across. */
const FIG_SCALE={top:1.6,shirt:1.7,tie:1.5,bot:1.6};   // (bot: the shirt masters' trousers, at the jacket's scale)
function figFabric(item,role){
  if(!item)return null;const k=FIG_SCALE[role];
  return {def:(id,rot)=>{let p=fabricDef(id,item,role,'fig');const m=p.match(/ patternTransform="([^"]*)"/),tf=m?m[1]:'';if(m)p=p.replace(m[0],'');
    return p.replace('patternUnits="userSpaceOnUse"',`patternUnits="userSpaceOnUse" patternTransform="${rot?`rotate(${rot}) `:''}scale(${k})${tf?' '+tf:''}"`)}};
}
/* the page colour the figure fades into. Reading a computed style right after the screen was redrawn makes the browser work
   out every style again (it was 40% of a swipe), so it is read once per theme: it only changes with light/dark */
let figBgMemo=null;
const figBg=()=>{const k=(document.documentElement.dataset.theme||'')+'|'+(window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches?'d':'l');
  if(figBgMemo&&figBgMemo.k===k)return figBgMemo.v;
  const v=getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(),c=/^#[0-9a-f]{3,8}$/i.test(v)?v:'#e8ebec';figBgMemo={k,v:c};return c};
/* a striped jacket's lines as the painter shows them (assemble.js asmSuitTex): the reading's measured line colour is blurred into the
   ground and nearly vanishes on a dark cloth, so where Claude named each band's colour (patternSpec.across) the figure takes the line
   FIG_STRIPE_MIX of the way from the ground to it, in linear light, as the painted picture's stripes read */
const FIG_STRIPE_MIX=.3;
function figStripeLift(i){const s=i&&usableSett(i),sp=i&&i.patternSpec&&i.patternSpec.across;
  if(!s||s.v!==2||!s.bands||s.bands.length<2||!STRIPE_PATS.includes(patBase(i.pattern))||!sp||!sp.bands||sp.bands.length!==s.bands.length)return i;
  const g=s.bands.reduce((a,b)=>b[1]>a[1]?b:a)[0],lin=srgbLin8,gam=v=>Math.round(255*linSrgb(v)),   // (srgb.js)
    rgb=h=>[1,3,5].map(k=>lin(parseInt(String(h).slice(k,k+2),16)||0)),mix=(a,b)=>{const x=rgb(a),y=rgb(b);return '#'+x.map((v,k)=>gam(v+(y[k]-v)*FIG_STRIPE_MIX).toString(16).padStart(2,'0')).join('')};
  const ok=h=>/^#[0-9a-f]{6}$/i.test(String(h));if(!ok(g))return i;
  return {...i,sett:{...s,bands:s.bands.map((b,k)=>b[0]&&b[0]!==g&&ok(sp.bands[k].hex)?[mix(g,sp.bands[k].hex),b[1]]:b)}}}
/* the mannequin an outfit is drawn on (mannequin.js, mq/<kind>.js): its colour-coded master (asmCmKind, asm-color.js); a waistcoat without
   a tie has no master, so it is the waistcoat mannequin with the tie's place in the shirt; an outfit with no master (no shirt, or no
   trousers or belt without a jacket) takes the pose its pieces would have: a jacket with or without a tie, else the shirt masters, whose
   missing trousers and belt are a plain dark grey and a dark brown, and a missing shirt a plain off-white */
const figKind=o=>{let k=asmCmKind(o);
  if(!k)k=o.top?(o.tie?(o.vest?'vest':'suit'):'suit-open'):(o.tie?'shirt-tie':'shirt-open');
  return k==='vest-open'?'vest':k};
const FIG_NO_SHIRT={color:'#F2F0EB'};
function figureSvg(o,prefix='fig-'){
  const label=`Torso wearing ${[o.top&&nm(o.top)+(o.vest?(o.vestOf?' with the vest of '+nm(o.vestOf):' with matching vest'):''),o.shirt&&nm(o.shirt)+(o.top?'':', no jacket')+(o.tie?'':', open collar'),o.tie&&nm(o.tie)].filter(Boolean).join(', ')}`;
  const clip=o.clip&&!o.vest?{color:colOf(o.clip)}:null,kind=figKind(o);
  const top=o.top&&figStripeLift(o.top),bot=!o.top&&o.bot&&figStripeLift(o.bot),shirt=figFabric(o.shirt,'shirt')||FIG_NO_SHIRT;
  // a banded stripe (a pinstripe) at 1.6x figFabric's scale gives about the painter's stripe count; checks (a windowpane: about 7
  // panes across, as painted), twills and solids stay at 1x
  const k=i=>{const s=i&&usableSett(i);return s&&s.bands&&s.bands.length>1&&STRIPE_PATS.includes(patBase(i.pattern))?1.6:1};
  // a plain or fine-weave jacket or trousers in the painter's own cloth, a dark one lifted (figCloth); null: the drawn tile as before
  const P=String(prefix).replace(/[^A-Za-z0-9_-]/g,''),tc=top&&figCloth(top,'jacket',kind,P,'T'),bc=bot&&figCloth(bot,'trousers',kind,P,'B');
  // an odd vest (o.vestOf, 2026-12-01): the waistcoat in that suit's cloth, as the painter does
  const ov=o.vest&&o.top&&o.vestOf?figStripeLift(o.vestOf):null,vc=ov&&figCloth(ov,'jacket',kind,P,'V');
  // the pocket square (2026-11-16): only with the jacket on, its print at about half the swatch's scale on the 5-unit strip
  const pocket=o.pocket&&o.top?{def:id=>{let p=pocketDef(id,o.pocket,'dot');const m=p.match(/ patternTransform="([^"]*)"/),tf=m?m[1]:'';if(m)p=p.replace(m[0],'');
    return p.replace('patternUnits="userSpaceOnUse"',`patternUnits="userSpaceOnUse" patternTransform="scale(.45)${tf?' '+tf:''}"`)},edge:pocketEdge(o.pocket),color:colOf(o.pocket)}:null;
  return outfitMannequinSvg({kind,pocket,suit:top?tc||figFabric(top,'top'):shirt,shirt,tie:figFabric(o.tie,'tie'),bot:bot?bc||figFabric(bot,'bot'):{color:'#4A4E55'},
    beltColor:o.belt?colOf(o.belt):'#3A2A22',vest:!!(o.vest&&o.top),clip,shirtColor:o.shirt?colOf(o.shirt):FIG_NO_SHIRT.color,bg:figBg(),idPrefix:prefix,ariaLabel:label,fab:{suit:tc?1:k(top),shirt:1,tie:1,bot:bc?1:k(bot),...(ov?{vest:vc?1:k(ov)}:{})},...(ov?{vestSuit:vc||figFabric(ov,'top')}:{})});
}
/* ---------- the painter's own cloth on the mannequin (2026-11-15, the owner approved the mockups in
   C:\code\audit-2026-11-13\mannequin-closeup\ and its fix-2\) ----------
   A plain or fine-weave jacket, waistcoat or trousers whose painter route takes the close-up block (asm-color.js asmCuWants: route flat,
   twill, plain or herringbone, a close-up, not near-black) is filled with that very block (asmCuTile) at the painter's repeat (tile mm x
   ASM_PX_MM x the master's pxmm, mapped from 2048 into the 390 frame); a herringbone with a close-up gets a clean drawn herringbone at the
   painter's column width and rib pitch with only the close-up's yarn on it (H2, FIG_HB: the raw x3 block read streaky, almost denim, under
   the mannequin's flat shading); a near-black worsted the painter paints with asmWorstedTile (B2) gets that tile. Any non-striped cloth
   darker than the painter's dark-cloth threshold (FIG_DARK, its ASM_CM_LOOK.dark) has its tile's mean held at k x the tagged colour
   (FIG_LIFT, calibrated on the Black, Grey Herringbone and Darkest Brown painted jackets), as the painter's dark-cloth look lifts it.
   Striped, checked and figured cloth, shirts and ties keep their drawn tiles. Making a block takes about 0.6 s at 4x CPU, so it never
   holds the drawing up: the drawn tile (lifted when dark) shows at once, the block is made when the page is idle, kept (FIG_CU), and
   Today's figure is drawn again with it (the announcement 'figure-cloth': today.js figCuDone). Only the item's own close-up is read (a data URL): nothing is fetched. */
const FIG_DARK=.035;
const FIG_LIFT=[[.008,2.6],[.023,1.5],[.030,1.35],[.035,1]];   // [tagged luminance, k], linear between; none from FIG_DARK
const FIG_HB={ncol:24,nrib:48,amp:.8,yarn:.35,damp:.3,R:12};   // H2: columns and ribs a tile, rib swing, the close-up's yarn share, its slubs kept, their radius
const FIG_CUV=1;   // the blocks' maker (in their key)
const FIG_CU=new Map();
const figLin=v=>srgbLin8(v);   // (srgb.js)
const figGam=v=>255*linSrgb(v);
const figY=(r,g,b)=>.2126*r+.7152*g+.0722*b;
const figLum=i=>{const h=String(colOf(i)).replace('#','');return figY(...[0,2,4].map(k=>figLin(parseInt(h.slice(k,k+2),16)||0)))};
function figLiftK(y){const L=FIG_LIFT;if(!(y<FIG_DARK))return 1;if(y<=L[0][0])return L[0][1];
  for(let j=1;j<L.length;j++)if(y<=L[j][0]){const [a,ka]=L[j-1],[b,kb]=L[j];return ka+(kb-ka)*(y-a)/(b-a)}return 1}
/* which fill a jacket's or trousers' cloth gets: drawn (as before), lift (the drawn tile, lifted), block (asmCuTile), hb (H2), wt (B2) */
function figWay(i,z){if(!i)return {way:'drawn',k:1};
  const how=asmCmRoute(i,z).how,s=usableSett(i),b=patBase(i.pattern)||'solid';
  if(how==='bands'||how==='tile'||(s&&(s.bands||s.motif||s.figure))||STRIPE_PATS.includes(b)||CHECK_PATS.includes(b))return {way:'drawn',k:1,how};
  const k=figLiftK(figLum(i)),own=/^(data|blob):/.test(String(i.texture||''));
  if(own&&asmCuWants(i,how))return {way:asmSuitWeave(i)==='herringbone'?'hb':'block',k,how};
  if(k>1&&asmWtWants(i,z)&&!asmCuWants(i,'twill'))return {way:'wt',k,how};
  return {way:k>1?'lift':'drawn',k,how}}
/* the drawn tile with every colour lifted k times in linear light (black and white stay) */
const figLiftHex=(p,k)=>p.replace(/((?:fill|stroke|stop-color)=")#([0-9a-fA-F]{6})"/g,(m,a,h)=>a+'#'+[0,2,4].map(q=>Math.round(figGam(Math.min(1,figLin(parseInt(h.slice(q,q+2),16))*k))).toString(16).padStart(2,'0')).join('')+'"');
function figLifted(i,role,k){const f=figFabric(i,role);return {def:(id,rot)=>figLiftHex(f.def(id,rot),k)}}
/* the device pixels of one viewBox unit on Today's figure (the Duo upright's is 688 css px, not 390), in quarters */
function figScale(){const st=typeof document!=='undefined'&&document.getElementById('stage'),w=(st&&st.clientWidth)||Math.min(self.innerWidth||390,688);
  return Math.round(Math.min(688,Math.max(200,w))/390*Math.min(3,Math.max(1,self.devicePixelRatio||1))*4)/4}
const figCuKey=(i,way,k,kp,sc)=>JSON.stringify([i.id,colOf(i),i.shade||0,(i.texture||'').length,(i.texture||'').slice(-12),ASM_CU.v,way==='wt'?[ASM_WT.v,i.secondaryColor||'']:0,way,+k.toFixed(3),kp,sc,FIG_CUV]);
/* a tile's mean held at k x its colour */
function figNorm(T,k){const n=T.TW*T.TH,c=T.c,t=new Float32Array(T.t);let s=0;for(let j=0;j<n;j++)s+=figY(t[3*j],t[3*j+1],t[3*j+2]);
  const f=figY(c[0],c[1],c[2])*k/(s/n||1e-6);for(let j=0;j<3*n;j++)t[j]*=f;return {...T,t,c:new Float32Array([c[0]*k,c[1]*k,c[2]*k])}}
/* a box blur that wraps round the tile */
function figWrapBlur(a,S,R){const t=new Float32Array(S*S),o=new Float32Array(S*S),w=2*R+1,m=v=>((v%S)+S)%S;
  for(let y=0;y<S;y++){let s=0;for(let q=-R;q<=R;q++)s+=a[y*S+m(q)];for(let x=0;x<S;x++){t[y*S+x]=s/w;s+=a[y*S+m(x+R+1)]-a[y*S+m(x-R)]}}
  for(let x=0;x<S;x++){let s=0;for(let q=-R;q<=R;q++)s+=t[m(q)*S+x];for(let y=0;y<S;y++){o[y*S+x]=s/w;s+=t[m(y+R+1)*S+x]-t[m(y-R)*S+x]}}return o}
/* H2: a clean herringbone (FIG_HB.ncol columns, FIG_HB.nrib ribs a tile) in the tile's colour, the close-up's yarn (luminance only, its
   slubs damped) on it, the mean held at k x the colour */
function figHbTile(T,k){const o=FIG_HB,S=T.TW,n=S*S,c=T.c,y0=figY(c[0],c[1],c[2])||1e-6,rel=new Float32Array(n);
  for(let j=0;j<n;j++)rel[j]=figY(T.t[3*j],T.t[3*j+1],T.t[3*j+2])/y0;
  const L=figWrapBlur(rel,S,o.R),t=new Float32Array(3*n),cw=S/o.ncol,pitch=S/o.nrib;
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){const j=y*S+x,col=Math.floor(x/cw),xl=x-col*cw,sg=col%2?-1:1;
    const p=y/pitch+sg*(sg>0?xl:xl-cw)/pitch,r=p-Math.floor(p),ridge=Math.pow(Math.sin(Math.PI*r),.7);
    const v=Math.max(0,(1+o.amp*(ridge-.62)/.5)*(1+o.yarn*((rel[j]-L[j])+o.damp*(L[j]-1))));for(let q=0;q<3;q++)t[3*j+q]=c[q]*v}
  return figNorm({...T,t},k)}
/* one repeat as a JPEG data URL of N x N pixels (wrapping area average; slv pulls toward the tile's colour, a herringbone's sleeves) */
function figTileUrl(T,N,slv){const S=T.TW,f=S/N,c=T.c,cv=document.createElement('canvas');cv.width=cv.height=N;const g=cv.getContext('2d'),d=g.createImageData(N,N);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const x0=x*f,x1=x0+f,y0=y*f,y1=y0+f,s=[0,0,0];let w=0;
    for(let yy=Math.floor(y0);yy<Math.ceil(y1);yy++){const wy=Math.min(y1,yy+1)-Math.max(y0,yy);if(wy<=0)continue;
      for(let xx=Math.floor(x0);xx<Math.ceil(x1);xx++){const wx=Math.min(x1,xx+1)-Math.max(x0,xx);if(wx<=0)continue;const j=3*((yy%S)*S+xx%S),ww=wx*wy;s[0]+=ww*T.t[j];s[1]+=ww*T.t[j+1];s[2]+=ww*T.t[j+2];w+=ww}}
    for(let q=0;q<3;q++){let v=s[q]/w;if(slv!=null)v=c[q]+slv*(v-c[q]);d.data[4*(y*N+x)+q]=figGam(Math.max(0,Math.min(1,v)))}d.data[4*(y*N+x)+3]=255}
  g.putImageData(d,0,0);return cv.toDataURL('image/jpeg',.9)}
async function figCuMake(i,way,k,kp,sc){let T=way==='wt'?asmWorstedTile(i):await asmCuTile(i);if(!T||!T.t)return null;
  T=way==='hb'?figHbTile(T,k):k!==1?figNorm(T,k):T;
  const W=T.mm*ASM_PX_MM*kp*390/2048,N=Math.max(16,Math.min(T.TW,Math.round(W*sc)));
  return {W,N,way,k,url:figTileUrl(T,N),sleeveUrl:T.slv?figTileUrl(T,N,T.slv):null}}
/* the block for an item, if made; else it is made when the page is idle (Today's figure is then drawn again, figCuDone) */
function figCuGet(i,way,k,kind){if(typeof document==='undefined')return null;const kp=(ASM_CM_KINDS[kind]||{}).pxmm||1,sc=figScale(),key=figCuKey(i,way,k,kp,sc);
  let e=FIG_CU.get(key);if(e)return e.blk;
  e={blk:null};FIG_CU.set(key,e);if(FIG_CU.size>24)FIG_CU.delete(FIG_CU.keys().next().value);
  const idle=self.requestIdleCallback||(f=>setTimeout(f,60));
  e.p=new Promise(res=>idle(res,{timeout:1500})).then(()=>figCuMake(i,way,k,kp,sc)).then(b=>{e.blk=b;if(b)emit('figure-cloth',i.id)},err=>console.warn('mannequin cloth not made',err));
  return null}
/* a figFabric-like spec whose patterns all inherit one base <pattern> holding the block (pattern href inheritance, which WebKit renders:
   the image is written once per figure, twice for a herringbone, whose sleeves have their own image) */
function figCuSpec(P,role,blk,kind){const G=mqData(kind)||{parts:[]},done={};
  const base=sl=>{const id=`${P}cu${role}${sl?'s':''}`;if(done[id])return [id,''];done[id]=1;const W=blk.W.toFixed(3);
    return [id,`<pattern id="${id}" width="${W}" height="${W}" patternUnits="userSpaceOnUse"><image href="${sl?blk.sleeveUrl:blk.url}" width="${W}" height="${W}" preserveAspectRatio="none"/></pattern>`]};
  return {cu:blk.way,def:(id,rot)=>{const m=/sp(\d+)$/.exec(id),sl=!!(blk.sleeveUrl&&m&&G.parts[+m[1]]&&/^sleeve/.test(G.parts[+m[1]].id)),[bid,bdef]=base(sl);
    return bdef+`<pattern id="${id}" href="#${bid}" patternTransform="${rot?`rotate(${rot}) `:''}scale(1)"/>`}}}
/* a jacket's (z 'jacket') or trousers' ('trousers') fill on the mannequin, or null for the drawn tile as before */
function figCloth(i,z,kind,P,role){const w=figWay(i,z);if(w.way==='drawn')return null;
  const blk=w.way!=='lift'&&figCuGet(i,w.way,w.k,kind);if(blk)return figCuSpec(P,role,blk,kind);
  return w.k>1?figLifted(i,z==='jacket'?'top':'bot',w.k):null}

/* the tests' access point (tests/hook.js): the names only the tests use; the app never reads HOOK */
globalThis.HOOK={__proto__:globalThis.HOOK||null,FIG_CU,FIG_NO_SHIRT,figBg,get figBgMemo(){return figBgMemo},set figBgMemo(v){figBgMemo=v},figCuKey,figFabric,figHbTile,figKind,figLiftK,figLum,figNorm,figStripeLift,figWay,figY,get swN(){return swN},set swN(v){swN=v},get thumbN(){return thumbN},set thumbN(v){thumbN=v},itemThumb,figureSvg,swatchSVG};
export {texPlainBand,TIE_TEX_K,TIE_DARK_L,TIE_DARK_X,texTones,TEX_TILES,texTileUrl,texTileSmooth,camoTileUrl,fabricDef,SOCK_D,swatchSVG,SUIT_D,BLAZER_D,RAIN_D,OCP_RANK_SVG,COAT_D,itemThumb,figFabric,figBg,figStripeLift,figKind,FIG_NO_SHIRT,figureSvg,FIG_CU,figY,figLum,figLiftK,figWay,figCuKey,figNorm,figHbTile,SHOE_CB,CB_SOLE_DARK,swN,thumbN,figBgMemo};
