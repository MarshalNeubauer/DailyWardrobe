/* Daily Wardrobe: the spreadsheet import (kitImportOpen) (from kit.js, R2c 2026-11-30: the code moved unchanged; kit.js imports this file last and re-exports its names, so no importer changed).
   It uses kit.js's sheet (kit, kitEl, kitClose, kitStore …) only inside functions: its import of kit.js is a cycle's way back (load contract rule 1). */
import {$,COLORS,CUSTOM_COL,CUSTOM_PAT,MATERIALS_BY,METAL_TYPES,PATS_BY,PAT_ALIAS,SEASON_TYPES,SHIRT_WEAVE_MAT,TYPES,accentsFor,colName,colsFor,fitCol,hasPat,inviteOver,isNative,itemName,itemTitle,items,leatherWord,leathersFor,matAlias,metalWord,nativeSaveFile,normCol,patLabel,patName,sentence,settings,shortDesc,syncUrl,typeWord,esc} from './core.js';
import {askConfirm,noMotion,sheetSwipe} from './ui.js';
import {todayDirty} from './settings.js';
import {toast} from './toast.js';
import {cap1,put,tx} from './app.js';
import {planDirty} from './today-plan.js';
import {swatchSVG} from './draw.js';
import {acts} from './act.js';
import {runHooks} from './bus.js';
import {renderAdd} from './add.js';
import {WARD_MAX} from './fields.js';
import {syncNow,syncPull} from './sync.js';
import {kit,kitClose,kitEl,setKit,kitInert,kitHist,kitItem,kitStore,kitUnsave,kitDelMany,kitFail} from './kit.js';
import {KIT_EDIT_MS,kitEdited} from './kit-sample.js';
import {LOOK_COATS,lookHasPat} from './look-base.js';
let kitImpBusy=false;   // an import being written (kitImportGo)

/* ---- import from a spreadsheet ----
   A CSV file (Excel, Numbers and Google Sheets all save one) or rows pasted straight from the spreadsheet (tab-separated). The first row
   names the columns, in any order and case; only Type and Colour are needed. Words are matched to the app's own lists: type names, plurals
   and common words for them (trousers, pants, slacks, chinos, jeans; necktie; tie bar; loafers; blazers…), colour names as the app shows
   them and everyday ones (sky blue, charcoal grey, maroon: core.js COL_ALIAS), the owner's own colours by name, pattern names. A colour a
   type isn't offered in moves to the nearest one it is (fitCol), and the preview says so. A row that can't be read is shown with why and
   left out; a row matching a piece already in the wardrobe is shown unticked (2026-11-15, the new-user audit).
   Fix round 3 (2026-11-16, the third audit: W2-15-01..07, W2-12-05, W2-16-06, W2-18-04): a Description / Details / Item column, Notes and
   the name are read for the pattern, the trousers' kind, the shoes' style, a three-piece suit, French cuffs and the material when their own
   columns don't say; words of a description left over become the name (or go to the notes when the row has a name); the preview names the
   columns it didn't use; a Qty column or "x3" makes that many pieces; the column names may sit under a title row; a list with no column
   names ("Navy suit", "White shirt x3") is read line by line; "lt."/"dk", "brn", "wht" and the like, small typos ("Shrit") and Arabic type
   and color words are read; long fields are cut to what is kept, and the preview says so. */
const KIT_COLS={type:['type','category','item type','type of item','kind of item','clothing type','clothing','clothes','garment','piece','article','what','item','النوع','الصنف','القطعه'],
  primaryColor:['colour','color','colours','colors','main colour','main color','primary colour','primary color','colour 1','color 1','اللون','الالوان'],
  secondaryColor:['second colour','second color','secondary colour','secondary color','colour 2','color 2'],tertiaryColor:['third colour','third color','colour 3','color 3'],
  accents:['also has','accent colors','accent colours','accent color','accent colour','accents','other colors','other colours','more colors','more colours'],   // (2026-11-16) up to 4 more colours, in one cell
  pattern:['pattern','patterns','print'],name:['name','label','nickname','الاسم'],brand:['brand','maker','make','الماركه'],material:['material','fabric','cloth'],notes:['notes','note','comments','comment','remarks','ملاحظات'],
  desc:['description','desc','details','detail','item description','style description','item'],qty:['qty','quantity','count','how many','amount','pieces','units','no of pieces'],
  vest:['vest','waistcoat','three-piece','3-piece'],cuff:['cuffs','cuff'],kind:['kind','trouser kind','trousers kind','fit'],style:['style','shoe style'],leather:['leather'],season:['season'],metal:['metal','buckle','metal colour','metal color','case']};
/* a metal word → {k: 'gold' | 'silver' | 'other' (gunmetal), read} (read: not one of the app's three by name), else null */
function kitMetal(word){const w=kitNorm(word).replace(/-/g,' ');if(!w)return null;
  if(/^(gold|yellow gold|gold tone|gilt|brass)$/.test(w))return {k:'gold',read:w!=='gold'};if(/^(rose gold|pink gold|red gold)$/.test(w))return {k:'gold',read:true};
  if(/^(silver|steel|stainless|stainless steel|silver tone|chrome|platinum|white gold|sterling|sterling silver)$/.test(w))return {k:'silver',read:w!=='silver'};
  if(/^(gunmetal|gun metal|black metal|titanium|grey metal)$/.test(w))return {k:'other',read:w!=='gunmetal'&&w!=='gun metal'};return null}
/* type words (Arabic ones as kitNorm leaves them: ة → ه, the hamza on alif dropped) */
const KIT_TYPE_WORDS={suit:['suit','suits','two-piece','three-piece','suit jacket','بدله','بدلات'],blazer:['blazer','sport coat','sports coat','sportcoat','jacket','sport jacket','بليزر','جاكيت','جاكت','ستره'],
  pants:['trousers','trouser','pants','slacks','chinos','jeans','dress trousers','dress pants','khakis','بنطلون','بنطال','سروال','بناطيل'],
  shirt:['shirt','dress shirt','shirts','oxford shirt','قميص','قمصان'],tie:['tie','necktie','ties','ربطه عنق','ربطه','كرافته','كرفته','كرافات'],tieclip:['tie clip','tie bar','tieclip','tie pin','مشبك ربطه','دبوس ربطه'],
  pocketsquare:['pocket square','pocket squares','pocket-square','pocket-squares','pocketsquare','hank','hanks','hankie','hanky','handkerchief','handkerchiefs','pochette','pocket handkerchief','منديل','منديل جيب'],   // (2026-11-16)
  watch:['watch','wristwatch','ساعه','ساعه يد'],
  shoes:['shoes','shoe','oxfords','oxford','derbies','derby','loafers','loafer','boots','boot','sneakers','trainers','brogues','brogue','wingtips','monk','monks','monk straps','monkstraps','moccasins','dress shoes','حذاء','احذيه','جزمه'],
  belt:['belt','حزام'],socks:['socks','sock','جوارب','شراب'],cufflinks:['cufflinks','cuff links','cufflink','cuff link','ازرار اكمام','كبك'],overcoat:['overcoat','coat','topcoat','top coat','wool coat','معطف','بالطو'],
  raincoat:['raincoat','trench','trench coat','mac','معطف مطر','ترنش'],
  // the casual garments (2026-11-16)
  tee:['t-shirt','t-shirts','tee','tees','tshirt','t shirt','crew neck tee','crewneck tee','v-neck tee','long sleeve tee','تيشيرت','تي شيرت'],polo:['polo','polos','polo shirt','polo shirts','pique polo','knit polo','بولو'],
  henley:['henley','henleys','henley shirt'],sweater:['sweater','sweaters','jumper','jumpers','pullover','crewneck','crew neck','crewneck sweater','crew neck sweater','v-neck sweater','v-neck','vneck','roll neck','rollneck','turtleneck','knit','knitwear','كنزه','بلوفر'],
  sweatshirt:['sweatshirt','sweatshirts','crewneck sweatshirt','sweat shirt','sweat'],hoodie:['hoodie','hoodies','hooded sweatshirt','hoody','zip hoodie','هودي'],
  qzip:['quarter-zip','quarter zip','1/4 zip','1/4-zip','quarter zip pullover','quarter-zip pullover','half zip','half-zip','1/2 zip','zip neck','qzip'],cardigan:['cardigan','cardigans','cardi','كارديجان'],
  chore:['chore jacket','chore coat','chore','field jacket','work jacket','barn jacket','overshirt','shirt jacket','shacket'],
  blouse:['uniform blouse','ocp blouse','ocp coat','ocp top','uniform coat','uniform top','acu coat','utility coat','blouse']};
KIT_TYPE_WORDS.pants.push('cargos','cargo pants','cargo trousers','cargo');   // (cargo pants: kind 'cargo', kitTrouserKind)
const KIT_PLANS='suits, blazers, pants, shirts, ties, tie clips, pocket squares, shoes, belts, socks, watches, cufflinks and coats';
const kitNorm=s=>String(s??'').normalize('NFKC').trim().toLowerCase().replace(/[ً-ْـ]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي')
  .replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-0x660)).replace(/[_\s]+/g,' ').replace(/grey|gray/g,'grey');
/** @typedef {string[] & {ln?: number}} KitRow */
/* rows of cells; each row keeps its place in the text (r.ln, from 1, empty rows counted: "Row 23" is the 23rd row pasted, W2-15-04) */
function kitSplit(text){text=String(text||'').replace(/^﻿/,'').replace(/\r\n?/g,'\n');const first=text.split('\n',6).join('\n');   // (the first lines: a title above the column names has no tab)
  const d=first.includes('\t')?'\t':(first.split(';').length>first.split(',').length?';':',');const rows=/** @type {KitRow[]} */([]);let row=[],f='',q=false;
  for(let i=0;i<text.length;i++){const c=text[i];if(q){if(c==='"'){if(text[i+1]==='"'){f+='"';i++}else q=false}else f+=c;continue}
    if(c==='"'&&f==='')q=true;else if(c===d){row.push(f);f=''}else if(c==='\n'){row.push(f);rows.push(row);row=[];f=''}else f+=c}
  if(f!==''||row.length){row.push(f);rows.push(row)}rows.forEach((r,i)=>{r.ln=i+1});return rows.filter(r=>r.some(v=>String(v).trim()))}
/* one type word: the app's own words, then the word as a singular (Blazers, Watches, Dress shirts, Tie clips) */
function kitTypeOne(w){const find=x=>Object.keys(KIT_TYPE_WORDS).find(t=>KIT_TYPE_WORDS[t].includes(x))||Object.keys(TYPES).find(t=>kitNorm(TYPES[t])===x);
  return find(w)||(/es$/.test(w)&&find(w.slice(0,-2)))||(/s$/.test(w)&&find(w.slice(0,-1)))||null}
/* a type cell: the words as a whole, else a known word among others ("Shoes - Oxford", "Linen trouser"): the last word first (the noun) */
function kitType(tw){const ws=tw.split(/[^\p{L}]+/u).filter(Boolean);
  // (no single word: a two-word type among others, the last pair first: "White linen pocket square", 2026-11-16)
  const pairs=()=>ws.length>2?ws.slice(1).map((w,k)=>ws[k]+' '+w).reverse().map(kitTypeOne).find(Boolean):null;
  return kitTypeOne(tw)||(ws.length>1?[...ws].reverse().map(kitTypeOne).find(Boolean):null)||pairs()||null}
/* two words one typo apart (a letter added, dropped, changed or two swapped: "Shrit") */
function kitNear(a,b){if(a===b)return true;const la=a.length,lb=b.length;if(Math.abs(la-lb)>1)return false;let i=0;while(i<la&&i<lb&&a[i]===b[i])i++;
  if(la===lb)return a.slice(i+1)===b.slice(i+1)||(a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2));return la>lb?a.slice(i+1)===b.slice(i):a.slice(i)===b.slice(i+1)}
const kitTypeNear=tw=>tw.length<5?null:Object.keys(KIT_TYPE_WORDS).find(t=>KIT_TYPE_WORDS[t].some(w=>w.length>=5&&/^[a-z ]+$/.test(w)&&kitNear(tw,w)))||null;
/* short forms and Arabic color words, word by word (W2-15-03, W2-15-07, W2-16-06) */
const KIT_COL_ABBR={lt:'light',lite:'light',dk:'dark',drk:'dark',med:'mid',md:'mid',blk:'black',wht:'white',brn:'brown',brwn:'brown',nvy:'navy',gry:'grey',grn:'green',bge:'beige',burg:'burgundy',chrcl:'charcoal'};
const KIT_AR_COL={'اسود':'black','سوداء':'black','ابيض':'white','بيضاء':'white','ازرق':'blue','زرقاء':'blue','كحلي':'navy','رمادي':'grey','بني':'brown','احمر':'red','حمراء':'red','اخضر':'green','خضراء':'green',
  'بيج':'beige','زيتي':'olive','عنابي':'burgundy','خمري':'wine','وردي':'pink','زهري':'pink','بنفسجي':'purple','ذهبي':'gold','فضي':'silver','كريمي':'cream','سماوي':'light blue','فحمي':'charcoal','اصفر':'pale yellow','صفراء':'pale yellow'};
const KIT_AR_MOD={'فاتح':'light','غامق':'dark','داكن':'dark'};
/* a colour word → {k, read, part} (read: matched to the nearest name rather than named exactly; part: only that last word was understood),
   null when empty, undefined when unknown. The app's own color names come before the owner's own colours: own colours named "Navy" or
   "Gray" on an older version took "Suit, Navy" and "Suit, Grey" (W1-2-02). strict: no last-word guess and no typo match */
function kitColour(word,strict){const raw=kitNorm(word);if(!raw||raw==='none'||raw==='-')return null;let ab=false;const mod=[],ws=[];
  for(const x of raw.replace(/\./g,' ').split(/\s+/).filter(Boolean)){if(KIT_AR_MOD[x]){mod.push(KIT_AR_MOD[x]);ab=true;continue}const y=KIT_COL_ABBR[x]||KIT_AR_COL[x];if(y){ab=true;ws.push(y)}else ws.push(x)}
  const w=[...mod,...ws].join(' ').replace(/-/g,' ').replace(/^sky$/,'sky blue').replace(/^navy blue$/,'navy').replace(/^off white$/,'ivory').replace(/^mauve$/,COLORS.lavender?'lavender':'purple').replace(/^(fuchsia|magenta)$/,'pink');
  const nm=x=>kitNorm(x).replace(/-/g,' '),keys=Object.keys(COLORS).filter(c=>!CUSTOM_COL[c]),exact=x=>keys.find(c=>nm(colName(c))===x||kitNorm(c)===x||kitNorm(c)===x.replace(/ /g,''));
  let k=exact(w);if(k)return ab?{k,read:true}:{k};
  // the owner's own colours by name (core.js CUSTOM_COL; settings.custom.colors is a list, and its index was taken as the colour: "0 isn't one of the tie colours")
  const own=Object.values(CUSTOM_COL).find(c=>c&&nm(c.name)===w);if(own)return {k:own.key};
  k=normCol(w);if(k)return {k,read:true};   // everyday names: sky blue, dark brown, maroon, midnight blue, cognac (core.js COL_ALIAS)
  if(strict)return undefined;
  const p=w.split(' ');if(p.length>1){const a=p.slice(0,-1).join(' ');if(p[p.length-1]==='grey'&&(k=exact(a)||normCol(a)))return {k,read:true};   // charcoal grey
    const l=p[p.length-1];k=exact(l)||normCol(l);if(k)return {k,read:true,part:l}}   // heather grey, royal navy: only the last word understood, said so
  if(w.length>=5&&!w.includes(' ')&&(k=keys.find(c=>kitNear(w,nm(colName(c)))||kitNear(w,c))))return {k,read:true};   // a typo: "burgandy"
  return undefined}
const kitColList=type=>colsFor(type).filter(c=>!CUSTOM_COL[c]).map(c=>colName(c).toLowerCase()).join(', ');
function kitPattern(word,type){const w=kitNorm(word).replace(/-/g,' ');if(!w||w==='plain'||w==='none'||w==='solid')return 'solid';
  const list=(PATS_BY[type]||[]);const own=list.find(p=>CUSTOM_PAT[p]&&kitNorm(CUSTOM_PAT[p].name)===w);if(own)return own;   // the owner's own patterns offered for the type (core.js CUSTOM_PAT)
  const syn={striped:'stripe',stripes:'stripe',stripe:'stripe',checked:'check',checks:'check','pin stripe':'pinstripe','pinstripes':'pinstripe','chalkstripe':'chalk-stripe','chalk stripe':'chalk-stripe','glen plaid':'glen-check','glen check':'glen-check','prince of wales':'glen-check','polka dots':'polka-dot','polka dot':'polka-dot',dots:'polka-dot',
    repp:'stripe','repp stripe':'stripe',rep:'stripe','rep stripe':'stripe',regimental:'stripe','regimental stripe':'stripe',bengal:'stripe','bengal stripe':'stripe','candy stripe':'stripe',camo:'camouflage',camouflage:'camouflage',multicam:'camouflage',ocp:'camouflage',woodland:'camouflage','woodland camo':'camouflage'};
  const al=PAT_ALIAS[type==='blazer'||type==='pants'?'suit':type]||{},s=syn[w],h=w.replace(/ /g,'-');
  const k=list.find(p=>kitNorm(patLabel(p))===w||p===h)||(s&&(list.includes(s)?s:list.includes(al[s])?al[s]:null))||(list.includes(al[h])?al[h]:null);return k||undefined}
/* what a row's Material says: one of the type's own materials (any case), the leather of shoes and belts; else left out, said */
/* (2026-11-15, the materials audit) other words for a material are read as the listed one (core.js MAT_ALIAS: Merino, Fresco, Broadcloth,
   Lisle, Wool-linen…, said as "read as"); a shirt's weave in the Material column (oxford, twill, end-on-end…) is its pattern when the row's
   pattern is plain; anything else is kept as typed (Other) */
function kitMaterial(card,word){const m=kitNorm(word),w=String(word).trim();if(!m)return null;const list=MATERIALS_BY[card.type];
  const p=card.type==='shirt'&&(SHIRT_WEAVE_MAT[m]||SHIRT_WEAVE_MAT[m.replace(/-/g,' ')]);
  if(list){if(p){
      if((card.pattern||'solid')==='solid'&&(PATS_BY.shirt||[]).includes(p)){card.pattern=p;return `material “${w}” read as the ${patName(p)} pattern`}
      return `material “${w}” left out (a weave: the pattern says it)`}
    const a=matAlias(card.type,m);card.material=a||w;return a&&a!==m?`material “${w}” read as ${a}`:null}   // (one not on the list shows as Other, as typed)
  if(card.type==='shoes'||card.type==='belt'){const k=kitLeather(card,m);if(k){card.leather=k.k;return k.read?`material “${w}” read as ${leatherWord(card,k.k)}`:null}}
  return `material “${w}” left out`}
/* a leather word for shoes or a belt -> {k, read}: the style's own leathers ("pebble grain" with a space is pebble-grain, not calf: the
   audit's bug), nubuck (suede on a style that isn't made in it), braided, else "leather"/"calf" as calf; null when none */
function kitLeather(card,m){const ls=leathersFor(card),d=m.replace(/\s+/g,'-');let k=ls.find(l=>d.includes(l));if(k)return {k};
  if(/nubuck/.test(m))return ls.includes('nubuck')?{k:'nubuck'}:ls.includes('suede')?{k:'suede',read:true}:null;
  if(/braid/.test(m)&&ls.includes('braided'))return {k:'braided'};
  return /leather|calf/.test(m)&&ls.includes('calf')?{k:'calf'}:null}
/* the words of a cell, for reading a description ("w/" is "with") */
const kitWords=t=>kitNorm(String(t||'').replace(/\bw\//gi,' with ')).replace(/([\/&+])/g,' $1 ').replace(/[^\p{L}\p{N}&\/+'’-]+/gu,' ').split(' ').filter(Boolean);
/* the first pattern named in some words (the longest phrase first): {p, s, l} (where it is), else null; "other" and plain don't count */
function kitPatWords(ws,type){if(!hasPat(type))return null;for(let l=3;l>=1;l--)for(let s=0;s+l<=ws.length;s++){const p=kitPattern(ws.slice(s,s+l).join(' '),type);if(p&&p!=='solid'&&p!=='other')return {p,s,l}}return null}
const KIT_FILL=new Set(['and','&','/','+','with','in','the','a','an','of','-','–','on','x','×','french','double','cuff','cuffs','piece']);
const KIT_CONJ=new Set(['and','&','/','+','with']);
const KIT_MORE_W=/^(brogues?|wingtips?|monks?|monkstraps?|moccasins?|straps?)$/;   // shoe words that say more than the type: kept in the name
const KIT_KIND_W=/^(chinos?|jeans?|denims?|khakis|cargos?)$/,KIT_STYLE_W=/^(derby|derbies|loafers?|boots?|sneakers?|trainers?|oxfords?)$/,KIT_MOD_W=/^(light|dark|mid|medium|pale|deep|bright|lt|dk)$/;
/* the words of a description nothing was read from (the colour, type, pattern, kind, style, material and small words are read) */
function kitLeft(ws,type,pat){const used=new Set();if(pat)for(let i=pat.s;i<pat.s+pat.l;i++)used.add(i);
  const mats=(MATERIALS_BY[type]||[]).flatMap(m=>m.split(' ')).concat(type==='shoes'||type==='belt'?['leather','calf','suede','patent','cordovan']:[]);
  ws.forEach((w,i)=>{if(KIT_FILL.has(w)||KIT_MOD_W.test(w)||/^[x×]?\d+$/.test(w)||KIT_KIND_W.test(w)||KIT_STYLE_W.test(w)||mats.includes(w)||(kitTypeOne(w)&&!KIT_MORE_W.test(w))||kitColour(w,true))used.add(i)});
  return ws.filter((_,i)=>!used.has(i))}
/* a quantity in some text: "x3", "3x" */
const KIT_QTY_RE=/(?:^|[\s,(])[x×]\s?(\d{1,3})\b|\b(\d{1,3})\s?[x×](?=[\s,)]|$)/i,KIT_QTY_MAX=12;
const kitQtyIn=s=>{const m=kitNorm(s).match(KIT_QTY_RE);return m?+(m[1]||m[2]):0},kitQtyOut=s=>String(s||'').replace(KIT_QTY_RE,' ').replace(/\s+/g,' ').trim();
/* the cells of a sheet → {col: key → column, used: the columns read} (the first name of each list that is there; Type takes "Item" only when
   no other column names the type, else "Item" is a description) */
const kitHead=h=>kitNorm(h).replace(/\(s\)/g,'s').replace(/[:*?]+$/,'').trim();
function kitCols(row){const head=row.map(kitHead),col={},used=new Set();
  for(const [k,names] of Object.entries(KIT_COLS))for(const n of names){const j=head.findIndex((h,x)=>h===n&&!used.has(x));if(j>=0){col[k]=j;used.add(j);break}}
  return {col,used}}
const KIT_HEAD_ERR='Name the columns in the first row, with at least “Type” and “Color”, or paste a list with one piece per line, like “Navy suit”. Download the template to see how.';
/* one row's cells (by KIT_COLS key) → {line, ok, card, probs, qty, given} or {line, ok:false, why}; given: the fields the row itself says
   (an update changes only those) */
function kitRow(c,line){const probs=[],given=new Set();
  const tw=kitNorm(c.type);if(!tw)return {line,ok:false,raw:'(empty)',why:'Type is empty'};
  let type=kitType(tw);const near=!type&&kitTypeNear(tw);if(near)type=near;
  if(!type){const cu=c.primaryColor&&kitColour(c.primaryColor)===undefined,ar=/[؀-ۿ]/.test(c.type);
    return {line,ok:false,raw:c.type,why:`“${c.type}” isn't a type the app plans. It plans ${KIT_PLANS}${ar?' (write the type in English if it isn’t found)':''}.${cu?` “${c.primaryColor}” isn't a color the app knows either.`:''}`}}   // both problems at once (W2-15-07)
  if(near)probs.push(`“${c.type}” read as ${TYPES[type].toLowerCase()}`);
  // several colours in one cell ("light blue, white", "Blue/white"): the first is the main colour, the others fill empty second and third
  // colour columns (re-audit 2026-11-15: the second colour was lost and the row read as white)
  let pw=c.primaryColor||'';const more={};{const parts=pw.split(/\s*(?:,|\/|&|\+|\band\b|\bw\/|\bwith\b)\s*/i).filter(Boolean);
    if(parts.length>1&&parts.length<=3&&parts.every(x=>kitColour(x))){pw=parts[0];if(!c.secondaryColor)more.secondaryColor=parts[1];if(parts[2]&&!c.tertiaryColor)more.tertiaryColor=parts[2]}}
  // a watch's or cufflinks' metal named as the colour ("Watch, Gold", "Cufflinks, Rose gold"): the metal (they imported as silver)
  const mtl=(type==='watch'||type==='cufflinks')&&kitMetal(pw);
  const m=mtl?{k:mtl.k==='gold'?'gold':'silver'}:kitColour(pw);
  if(!m)return {line,ok:false,raw:c.type,why:m===null?'Color is empty':`“${c.primaryColor}” isn't a color the app knows. ${TYPES[type]} colors: ${kitColList(type)}.`};
  const col=fitCol(type,m.k)||m.k;
  if(mtl){given.add('metal');if(mtl.read)probs.push(`“${pw}” read as ${metalWord(mtl.k)}`)}
  else if(col!==m.k)probs.push(`${colName(m.k).toLowerCase()} isn't one of the ${TYPES[type].toLowerCase()} colors: read as ${colName(col).toLowerCase()}`);
  else if(m.part)probs.push(`only “${m.part}” of “${pw}” was understood: read as ${colName(col).toLowerCase()}`);
  else if(m.read)probs.push(`“${pw}” read as ${colName(col).toLowerCase()}`);
  const acc=k=>{const w=more[k]||c[k],x=kitColour(w);if(x===undefined){probs.push(`${k==='secondaryColor'?'second':'third'} color “${w}” left out`);return null}return x?fitCol(type,x.k,true)||x.k:null};
  const c2=acc('secondaryColor'),c3=acc('tertiaryColor');if(c3)given.add('tertiaryColor');
  // the words: a description, the notes, the name and the type cell say what their own columns don't (W2-15-01)
  const srcs=[c.desc,c.notes,c.name,c.type].filter(Boolean),txt=srcs.map(kitNorm).join(' | '),dws=kitWords(c.desc),dpat=kitPatWords(dws,type);
  let pattern='solid';if(hasPat(type)){if(c.pattern){const p=kitPattern(c.pattern,type);if(p===undefined)probs.push(`pattern “${c.pattern}” read as plain`);else{pattern=p;given.add('pattern')}}
    else{const f=dpat||[c.notes,c.name,c.type].filter(Boolean).map(s=>kitPatWords(kitWords(s),type)).find(Boolean);if(f){pattern=f.p;given.add('pattern')}}}
  // a coat outside the Look beta (audit D1-8-05): drawn plain, its sheet showing no pattern and no way to change a second color, so a
  // pattern or other colors the row gives are left out, and said
  const plain=kitPlainCoat(type);let k2=c2,k3=c3;
  if(plain){if(c.pattern&&kitPattern(c.pattern,type)!=='solid')probs.push(`pattern “${c.pattern}” left out (coats show no pattern)`);
    if(k2||k3){probs.push(`${k2&&k3?'second and third colors':k2?'second color':'third color'} left out (coats show one color)`);k2=k3=null;given.delete('tertiaryColor')}}
  const card={id:crypto.randomUUID(),manual:true,type,primaryColor:col,secondaryColor:k2||null,tertiaryColor:k3||null,pattern,metal:mtl?mtl.k:'silver',leather:'calf'};
  if(type==='socks'){const plain=pattern==='solid';card.toeColor=plain&&c2?c2:null;if(plain){card.secondaryColor=null;card.tertiaryColor=null}}   // a plain sock's second colour is its toe cap (2026-11-17: its own field)
  // an "Also has" column (accents, 2026-11-16): its colours in one cell ("red, gold"), the item's own three left out, at most 4 (a new
  // piece only: a re-import's update of a piece he has leaves its accents, KIT_UPD)
  if(c.accents){const ks=[];for(const w of String(c.accents).split(/\s*(?:,|\/|&|\+|;|\band\b)\s*/i).filter(Boolean)){const x=kitColour(w);if(x)ks.push(x.k);else if(x===undefined)probs.push(`also-has color “${w}” left out`)}
    const a=accentsFor(card,ks);if(a.length)card.accents=a;if(new Set(ks.filter(k=>![col,c2,c3].includes(k))).size>a.length)probs.push(`only ${a.length===1?'one also-has color':`${a.length} also-has colors`} kept`)}
  // a Metal (or Buckle) column for watches, belts and cufflinks
  if(METAL_TYPES.includes(type)&&c.metal){const x=kitMetal(c.metal);if(x){card.metal=x.k;given.add('metal');if(x.read)probs.push(`metal “${c.metal}” read as ${metalWord(x.k)}`)}else probs.push(`metal “${c.metal}” left out`)}
  const yes=s=>/^(y|yes|true|1|x|matching|with)/i.test(String(s).trim());
  if(type==='suit'){if(c.vest){card.vest=yes(c.vest)?'yes':'no';given.add('vest')}else if(/three[ -]?piece|3[ -]?piece|\bwith (a )?(vest|waistcoat)\b/.test(txt)){card.vest='yes';given.add('vest')}else card.vest='no'}
  if(type==='shirt'){if(c.cuff){card.cuff=/french|double/i.test(c.cuff)?'french':'button';given.add('cuff')}else if(/\b(french|double) cuffs?\b/.test(txt)){card.cuff='french';given.add('cuff')}else card.cuff='button'}
  if(type==='pants'){const k=kitNorm(c.kind),s=k||txt;card.trouserKind=/cargo/.test(s)?'cargo':/jean|denim/.test(s)?'jeans':/chino|\bkhakis\b/.test(s)?'chinos':'dress';if(k||card.trouserKind!=='dress')given.add('trouserKind')}
  if(type==='shoes'){const k=kitNorm(c.style||c.kind),s=k||txt;card.shoeStyle=/derb|monk/.test(s)?'derby':/loaf|penny|moccasin/.test(s)?'loafer':/combat|tactical|jungle/.test(s)?'combat':/boot|chelsea|chukka/.test(s)?'boot':/sneak|train/.test(s)?'sneaker':'oxford';
    if(k||card.shoeStyle!=='oxford'||/oxford|brogue|wingtip/.test(s))given.add('shoeStyle')}
  if(type==='shoes'||type==='belt'){const l=kitNorm(c.leather);if(l){const k=kitLeather(card,l);if(k){card.leather=k.k;given.add('leather');if(k.read)probs.push(`leather “${c.leather}” read as ${leatherWord(card,k.k)}`)}}
    else if(!c.material){const ws=kitWords(txt),k=leathersFor(card).find(x=>x!=='calf'&&ws.includes(x));if(k){card.leather=k;given.add('leather')}}}
  if(SEASON_TYPES.includes(type)){const s=kitNorm(c.season);if(/^(summer|warm)/.test(s)){card.season='warm';given.add('season')}else if(/^(winter|cold)/.test(s)){card.season='cold';given.add('season')}}
  for(const k of ['name','brand','notes'])if(c[k]){card[k]=k==='name'?kitQtyOut(c[k])||c[k]:c[k];given.add(k)}
  if(c.material&&!(c.leather&&(type==='shoes'||type==='belt'))){const pat0=card.pattern,lt0=card.leather,p=kitMaterial(card,c.material);if(p)probs.push(p);if(card.material)given.add('material');if(card.leather!==lt0)given.add('leather');if(card.pattern!==pat0)given.add('pattern')}
  else if(!c.material&&MATERIALS_BY[type]){const s=' '+kitWords(txt).join(' ')+' ',mt=MATERIALS_BY[type].filter(x=>x!=='other').sort((a,b)=>b.length-a.length).find(x=>s.includes(' '+x+' '));if(mt){card.material=mt;given.add('material')}}
  // a description's other words: the name ("Penny loafers", "Brogues"), or the notes when the row has a name (W2-15-01: two navy ties alike)
  const left=kitLeft(dws,type,dpat);if(left.length){const d=kitQtyOut(c.descName||c.desc);if(!card.name){card.name=cap1(d);given.add('name')}else if(!c.descName){card.notes=card.notes?card.notes+' · '+d:d;given.add('notes')}}
  // how many (W2-15-06): a Qty column, or "x3" in the description, name or type
  let qty=1;const qs=String(c.qty||'').trim();
  if(qs){const n=parseInt(kitNorm(qs),10);if(n===0)return {line,ok:false,raw:c.type,why:'Quantity is 0'};if(n>0)qty=n;else probs.push(`quantity “${qs}” left out`)}
  else{const n=[c.desc,c.name,c.type,c.notes].map(kitQtyIn).find(x=>x>0);if(n)qty=n}
  if(qty>KIT_QTY_MAX){probs.push(`${qty} asked for: ${KIT_QTY_MAX} added at most`);qty=KIT_QTY_MAX}
  // what is kept of long text (wardrobe.js WARD_MAX), said (W2-12-05)
  const MX=WARD_MAX;
  for(const k of ['name','brand','material','notes'])if(card[k]&&card[k].length>MX[k]){card[k]=card[k].slice(0,MX[k]).trim();probs.push(`${k} cut to ${MX[k]} characters`)}
  return {line,ok:true,card,probs,qty,given}}
/* a line of a list with no column names ("Navy suit", "White shirt x3", "Charcoal pinstripe suit") → {line, qty, type, col, col2, rest} */
function kitFree(t){let s=String(t||'').trim();if(!s)return null;let qty=kitQtyIn(s);s=kitQtyOut(s);
  const lead=s.match(/^(\d{1,3})\s+(?=\D)/);if(!qty&&lead){qty=+lead[1];s=s.slice(lead[0].length)}
  const ws=kitWords(s);let ts=-1,tl=0;
  for(let e=ws.length;e>0&&ts<0;e--)for(let l=Math.min(3,e);l>=1;l--)if(kitTypeOne(ws.slice(e-l,e).join(' '))){ts=e-l;tl=l;break}
  if(ts<0)return {line:s,qty};
  const type=ws.slice(ts,ts+tl).join(' '),rest=ws.filter((_,i)=>i<ts||i>=ts+tl);let cs=-1,cl=0;
  for(let l=Math.min(3,rest.length);l>=1&&cs<0;l--)for(let a=0;a+l<=rest.length;a++)if(kitColour(rest.slice(a,a+l).join(' '),true)){cs=a;cl=l;break}
  if(cs<0)return {line:s,qty,type};
  const used=new Set();for(let i=cs;i<cs+cl;i++)used.add(i);let col2='';const j=cs+cl;
  if(KIT_CONJ.has(rest[j]))for(let l=Math.min(3,rest.length-j-1);l>=1;l--){const w=rest.slice(j+1,j+1+l).join(' ');if(kitColour(w,true)){col2=w;for(let i=j;i<=j+l;i++)used.add(i);break}}
  return {line:s,qty,type,col:rest.slice(cs,cs+cl).join(' '),col2,rest:rest.filter((_,i)=>!used.has(i)).join(' ')}}
/* a list with no column names, one piece per line (W2-15-05): read when at least half its lines name a type and a colour */
function kitReadList(rows){const out=rows.map(r=>{const t=r.map(v=>String(v).trim()).filter(Boolean).join(', '),f=kitFree(t);
    if(!f||!f.type||!f.col)return {line:r.ln,ok:false,raw:t,why:`“${t}”: write the color and the type, like “Navy suit”`};
    return kitRow({type:f.type,primaryColor:f.col,secondaryColor:f.col2,desc:f.rest,descName:f.line,qty:f.qty?String(f.qty):''},r.ln)});
  const good=out.filter(x=>x.ok).length;if(!good||good*2<out.length)return {err:KIT_HEAD_ERR};return {rows:out,list:true,unused:[],descCols:[]}}
/* the rows of a sheet: the column names in the first row, or in one of the first rows under a title (W2-15-05), else a list */
function kitRead(text){const rows=kitSplit(text);if(!rows.length)return {err:'Nothing to read.'};
  let hi=-1,map=null;for(let i=0;i<Math.min(rows.length,6);i++){const m=kitCols(rows[i]);if(m.col.type!=null&&m.col.primaryColor!=null){hi=i;map=m;break}}
  if(hi<0)return kitReadList(rows);
  const {col,used}=map,h=rows[hi],out=[];
  for(const r of rows.slice(hi+1)){const c={};for(const k of Object.keys(col))c[k]=String(r[col[k]]??'').trim();out.push(kitRow(c,r.ln))}
  return {rows:out,head:h.ln>1?h.ln:0,unused:h.map((x,j)=>used.has(j)?'':String(x).trim()).filter(Boolean),descCols:col.desc!=null?[String(h[col.desc]).trim()]:[]}}
const KIT_TEMPLATE='Type,Color,Second color,Pattern,Name,Brand,Material,Notes,Vest\nSuit,Navy,,Pinstripe,Navy pinstripe,,Wool,,Yes\nDress shirt,Light blue,,Solid,,,Poplin,,\nTie,Burgundy,Navy,Stripe,,,Silk,Repp stripe,\nShoes,Black,,,Black oxfords,,Calf,,\nPants,Mid gray,,Solid,,,Flannel,,\n';
/* the template as a data link: nothing to revoke (a blob link revoked a second after the tap can fail on an iPhone, where Safari first
   asks whether to download) */
function kitTemplate(){if(isNative()){kitTemplateNative();return}const a=document.createElement('a');a.href='data:text/csv;charset=utf-8,'+encodeURIComponent(KIT_TEMPLATE);a.download='wardrobe-template.csv';document.body.appendChild(a);a.click();a.remove()}
/* the iOS app (PLAN.md N2): through the share sheet ("Save to Files"), as a download link does nothing there */
async function kitTemplateNative(){try{await nativeSaveFile('wardrobe-template.csv',KIT_TEMPLATE,'Wardrobe template')}catch(e){console.warn('template not saved',e);toast('The template couldn’t be saved. Try again.',4000)}}
/* a file's text: UTF-8 (with or without its mark), UTF-16 (Excel's "Unicode text"), else Windows-1252 (Excel's "CSV (Comma delimited)") */
function kitDecode(buf){const b=new Uint8Array(buf);
  if(b[0]===0xFF&&b[1]===0xFE)return new TextDecoder('utf-16le').decode(b);if(b[0]===0xFE&&b[1]===0xFF)return new TextDecoder('utf-16be').decode(b);
  try{return new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{return new TextDecoder('windows-1252').decode(b)}}
let kitImp=null;   // {rows} once read; each good row has on (ticked) and dup (already in the wardrobe)
const KIT_IMP_LAST='kit_import_last';   // the last import's ids and time (localStorage): "Take them out" in the sheet, after Undo's toast has gone
const KIT_IMP_UNDO_MS=20000;
/* "Take them out" is for an import just made: offered for KIT_IMP_KEEP_MS, and a piece changed since (renamed, its photo added) is his and
   stays (re-audit 2026-11-15: a renamed piece went too, weeks later) -> {ids (to take out), kept (changed since), at} */
const KIT_IMP_KEEP_MS=7*864e5;
function kitLastImp(){try{const l=JSON.parse(localStorage.getItem(KIT_IMP_LAST)||'null');if(!l||!Array.isArray(l.ids))return null;
  if(!(Date.now()-(+l.at||0)<KIT_IMP_KEEP_MS)){localStorage.removeItem(KIT_IMP_LAST);return null}
  const its=l.ids.map(id=>items.find(i=>i.id===id)).filter(Boolean),ch=i=>(i.updated||0)-(+l.at||0)>KIT_EDIT_MS;
  const ids=its.filter(i=>!ch(i)).map(i=>i.id);return ids.length?{ids,kept:its.length-ids.length,at:l.at}:null}catch{return null}}
function kitLastRow(){const l=kitLastImp();if(!l)return '';const when=new Date(l.at).toLocaleDateString(undefined,{month:'short',day:'numeric'});
  return `<p class="kit-last" id="kit-last">Your last import (${when}): ${l.ids.length} item${l.ids.length===1?'':'s'} in your wardrobe${l.kept?` you haven't changed since`:''}. <button type="button" class="linkbtn" data-act="kitUnimportTap">Take ${l.ids.length===1?'it':'them'} out</button></p>`}
/* the import is a bottom sheet over Add (2026-11-15, the owner's choice from add-page-mockups): grabber, the table icon, the backdrop,
   a swipe down closes it as ✕ (sheet-swipe.js sheetSwipe), at most 640 px wide; its content is as before */
const KIT_TABLE='<svg class="kit-hic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 4.5v15"/></svg>';
let kitBsT=0,kitSwipeOn=false;
function kitBd(){let b=$('#kit-backdrop');if(!b){b=document.createElement('div');b.id='kit-backdrop';b.onclick=()=>{if(kit&&!kitImpBusy)kitClose()};document.body.appendChild(b)}return b}
function kitBs(on){const e=kitEl();clearTimeout(kitBsT);e.classList.remove('going');e.inert=false;e.style.transform='';e.classList.toggle('kbs',!!on);const b=$('#kit-backdrop');if(on)kitBd().classList.add('on');else if(b)b.classList.remove('on')}
/* the import sheet slides away, then is emptied */
function kitBsAway(e){const b=$('#kit-backdrop');if(b)b.classList.remove('on');e.inert=true;e.classList.add('going');clearTimeout(kitBsT);
  kitBsT=setTimeout(()=>{if(e.classList.contains('on'))return;e.classList.remove('going','kbs');e.inert=false;e.innerHTML=''},noMotion()?0:320)}
function kitImportSwipe(){if(kitSwipeOn)return;kitSwipeOn=true;const e=kitEl();
  sheetSwipe(e,{head:'.kit-head',body:()=>e.querySelector('.kit-body'),backdrop:()=>$('#kit-backdrop'),live:()=>!!kit&&e.classList.contains('kbs')&&!kitImpBusy,close:()=>kitClose()})}
/* the backup's copy fetched as the sheet opens (D1-6-02: a phone not synced since another phone imported the same sheet doubled the
   wardrobe, its duplicate check seeing only its own pieces); the preview is checked again once it is in. kitImportGo waits for it */
let kitPulling=null;
const KIT_PULL_MS=8000;   // (no longer than this: a stalled connection doesn't hold the import)
function kitPullStart(){const p=syncPull().catch(()=>false);kitPulling=p;
  p.then(()=>{if(kitPulling===p)kitPulling=null;if(kitImp&&!kitImpBusy&&kitRemark(kitImp.rows))kitPrevDraw()})}
/* the rows marked against the wardrobe as it is now -> whether what they add or update changed (the person's own ticks stay otherwise) */
function kitRemark(rows){const sig=x=>[x.have,x.upd,x.dup,x.add].join('|'),was=rows.map(sig),on=rows.map(x=>x.on);kitDupMark(rows);
  let ch=false;rows.forEach((x,k)=>{if(sig(x)===was[k])x.on=on[k];else ch=true});return ch}
function kitImportOpen(){kitImp=null;kitPullStart();const e=kitEl(),prev=kit?kit.hist:undefined;setKit({cards:[],at:0,then:null,from:document.activeElement});if(prev!==undefined)kit.hist=prev;kitBs(true);kitImportSwipe();
  e.innerHTML=`<div class="kit-head"><span class="kit-grab" aria-hidden="true"></span><div class="kit-ht">${KIT_TABLE}<h2 id="kit-title">Import from a spreadsheet</h2></div><button type="button" class="kit-x" data-act="kitShut" aria-label="Close">✕</button></div>
<div class="kit-body" data-card="import"><p>One row per piece. The first row names the columns; only <b>Type</b> and <b>Color</b> are needed (a Description column is read for patterns and styles, a Qty column for how many; a list with one piece per line, like “Navy suit”, works too). Importing the sheet again updates the pieces it changed. From Numbers, Excel or Google Sheets, export the sheet as CSV, or copy the rows and paste them below.</p>
${kitLastRow()}<div class="btns"><button type="button" data-act="kitTemplateTap">Download a template</button><label class="btn">Choose a CSV file<input type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" class="vfile" data-act-change="kitFilePick"></label></div>
<label class="kit-paste">Or paste the rows<textarea id="kit-paste" rows="5" data-act-focus="kitPasteFocus" placeholder="Type, Color, Pattern…" data-act-input="kitPasteType"></textarea></label>
<div id="kit-prev" aria-live="polite"></div></div>
<div class="kit-bar"><button type="button" id="kit-cancel" data-act="kitShut">Cancel</button><button type="button" class="pri" id="kit-imp" disabled data-act="kitImpTap">Add items</button></div>`;
  e.classList.add('on');kitInert(true);kitHist();e.tabIndex=-1;try{e.focus({preventScroll:true})}catch{}}   // the focus goes into the sheet (it stayed on <body>, outside the dialog)
/* the import sheet's controls (act.js): the last import's "Take them out", the template, a picked file (the field is emptied, so the
   same file can be picked again), the paste field, Add items, and a preview row's check and "Add as new" (data-k: its place in kitImp.rows) */
function kitUnimportTap(){kitUnimport()}
function kitTemplateTap(){kitTemplate()}
function kitFilePick(el){kitImportFile(el.files[0]);el.value=''}
function kitPasteFocus(el){kitPasteShow(el)}
function kitPasteType(el){kitImportText(el.value)}
function kitImpTap(){kitImportGo()}
function kitTickPick(el){kitImpTick(+el.dataset.k,el.checked)}
function kitAsNewTap(el){kitAsNew(+el.dataset.k)}
/* the paste field comes into view below the sheet's header once the keyboard is up (re-audit 2026-11-15: with the preview scrolled it
   stayed under the header) */
function kitPasteShow(t){setTimeout(()=>{if(!t.isConnected)return;const b=t.closest('.kit-body');if(!b)return;const r=t.getBoundingClientRect(),br=b.getBoundingClientRect(),vh=window.visualViewport?visualViewport.height:innerHeight;
  if(r.top<br.top+8||r.top>vh-60)b.scrollTop+=r.top-br.top-8},350)}
/* a picked file's text; a file that can't be read (an iCloud file not downloaded, one moved after picking) is said, not thrown (W2-20-01) */
async function kitImportFile(f){if(!f)return;let t='';
  try{t=kitDecode(await f.arrayBuffer())}catch{try{t=await f.text()}catch(e){console.warn('file not read',e);kitImp=null;const el=$('#kit-prev');if(el)el.innerHTML='<p class="kit-err">This file couldn’t be read. Try again, or open it and paste the rows.</p>';kitImpBtn();return}}
  const ta=$('#kit-paste');if(ta)ta.value='';kitImportText(t,true)}
/* a coat with the Look beta off: plain, one color (kitRow); a piece he has matches by its main color alone (its second color isn't shown) */
const kitPlainCoat=t=>LOOK_COATS.includes(t)&&!lookHasPat(t);
const kitDupKey=i=>[i.type,i.primaryColor,kitPlainCoat(i.type)?'':i.secondaryColor||'',hasPat(i.type)?i.pattern||'solid':'solid',kitNorm(i.name||'')].join('|');
/* what a row would change on a piece he has (the fields the row says, kitRow's given), in KIT_UPD's order */
const KIT_UPD=[['pattern','solid'],['name',''],['brand',''],['material',''],['notes',''],['vest','no'],['cuff','button'],['trouserKind','dress'],['shoeStyle','oxford'],['leather','calf'],['season','all'],['metal','silver'],['tertiaryColor','']];
const KIT_TEXT=['name','brand','material','notes'];
function kitDiff(it,x){const c=x.card,g=x.given||new Set();
  return KIT_UPD.filter(([k,d])=>g.has(k)&&c[k]!=null&&c[k]!==''&&(k!=='pattern'||hasPat(it.type))&&(k!=='material'||MATERIALS_BY[it.type])&&
    (KIT_TEXT.includes(k)?kitNorm(it[k]||'')!==kitNorm(c[k]):String(it[k]??d)!==String(c[k]))).map(([k])=>k)}
const KIT_UPD_WORD={trouserKind:'kind',shoeStyle:'style',cuff:'cuffs',tertiaryColor:'third color'};
function kitDiffText(it,x){const sh=s=>{s=String(s||'');return s.length>40?s.slice(0,39)+'…':s};
  return x.diff.map(k=>{const o=it[k],n=x.card[k];if(k==='pattern')return `pattern ${patName(o||'solid')} → ${patName(n)}`;
    if(KIT_TEXT.includes(k))return o?`${k} “${sh(o)}” → “${sh(n)}”`:`${k} “${sh(n)}”`;
    if(k==='tertiaryColor')return `third color ${colName(n).toLowerCase()}`;return `${KIT_UPD_WORD[k]||k} ${o||KIT_UPD.find(u=>u[0]===k)[1]} → ${n}`})}
/* the rows set against the wardrobe (sample pieces he hasn't made his don't count, re-audit 2026-11-15 N5):
   1. a piece already there (type, colours, pattern, name: kitDupKey) starts unticked as "already in your wardrobe" (importing the same
      sheet again doubled it); a row of 3 with 1 there adds 2;
   2. a piece of the same type and colours whose row says another pattern, name or details is offered as an update of that piece, keeping
      its history (the owner's decision 5, 2026-11-16, W2-15-02: re-importing the sheet with a Pattern column added doubled ten pieces); a row
      that says nothing new about such a piece is that piece. Each piece is matched once. A piece with another name is another piece, and a
      row whose only news is a name for an unnamed piece is a new piece ("Tie, Burgundy, Sheet tie" beside his burgundy tie is added). */
function kitDupMark(rows){const mine=items.filter(i=>!(i.sample&&!kitEdited(i))),used=new Set(),by={};
  for(const i of mine)(by[kitDupKey(i)]=by[kitDupKey(i)]||[]).push(i);
  const good=rows.filter(x=>x.ok);
  for(const x of good){const n=x.qty||1,l=(by[kitDupKey(x.card)]||[]).filter(i=>!used.has(i.id)).slice(0,n);for(const i of l)used.add(i.id);x.have=l.length;x.upd=null;x.diff=null;x.asNew=false}
  const ck=i=>[i.type,i.primaryColor,i.secondaryColor||''].join('|');
  for(const x of good){const n=x.qty||1;
    while(x.have<n&&!x.upd){const c=x.card,score=i=>(c.name&&kitNorm(i.name)===kitNorm(c.name)?4:0)+(c.brand&&kitNorm(i.brand)===kitNorm(c.brand)?2:0)+(x.given&&x.given.has('pattern')&&(i.pattern||'solid')===c.pattern?1:0);
      const cand=mine.filter(i=>!used.has(i.id)&&ck(i)===ck(c)&&!(c.name&&i.name&&kitNorm(i.name)!==kitNorm(c.name))).sort((a,b)=>score(b)-score(a));if(!cand.length)break;
      const i=cand[0],d=kitDiff(i,x);if(d.length===1&&d[0]==='name')break;used.add(i.id);if(d.length){x.upd=i.id;x.diff=d}else x.have++}
    x.add=n-x.have-(x.upd?1:0);x.dup=!x.upd&&x.have>=n;x.on=!x.dup}}
/* what a row adds (new pieces) and updates, ticked */
const kitAdds=x=>!x.ok||!x.on?0:x.dup?(x.qty||1):x.add+(x.upd&&x.asNew?1:0),kitUpds=x=>x.ok&&x.on&&x.upd&&!x.asNew?1:0;
function kitImportText(t,file){const r=kitRead(t),el=$('#kit-prev');if(!el)return;
  if(file&&!String(t).trim()){kitImp=null;el.innerHTML='<p class="kit-err">The file is empty.</p>';kitImpBtn();return}
  if(r.err){kitImp=null;el.innerHTML=String(t).trim()?`<p class="kit-err">${esc(r.err)}</p>`:'';kitImpBtn();return}
  kitDupMark(r.rows);kitImp=r;kitPrevDraw()}
/* the preview: what was read and what wasn't (a description read, columns not used, a title row skipped, a list), the rows left out
   first, then each piece with a tick; a named piece shows its colour and pattern too; an update says what changes on which piece */
function kitPrevDraw(){const r=kitImp,el=$('#kit-prev');if(!r||!el)return;const good=r.rows.filter(x=>x.ok),bad=r.rows.filter(x=>!x.ok),dup=good.filter(x=>x.dup).length,upd=good.filter(x=>x.upd).length,n=good.reduce((s,x)=>s+(x.qty||1),0);
  const row=(x,k)=>{const it=x.upd&&items.find(i=>i.id===x.upd),t=sentence(itemTitle(x.card));
    const info=[TYPES[x.card.type],x.card.name?sentence(shortDesc(x.card)):'',(x.qty||1)>1?`${x.qty} of them`:'',x.dup?'already in your wardrobe':x.have?`${x.have} already in your wardrobe`:'',
      it?(x.asNew?'added as a new piece':`updates your ${itemName(it)?`“${itemName(it)}”`:shortDesc(it)+' '+typeWord(it)}: ${kitDiffText(it,x).join(', ')}`):'',...x.probs].filter(Boolean).join(' · ');
    return `<li class="ok${x.dup?' dup':''}${it&&!x.asNew?' upd':''}"><label class="kit-row"><input type="checkbox" class="kit-tick" ${x.on?'checked':''} data-act-change="kitTickPick" data-k="${k}"><span class="kit-dot">${swatchSVG(x.card,true)}</span><span><b>${esc(t)}</b><small>${esc(info)}</small></span></label>${it?`<button type="button" class="linkbtn kit-asnew" data-act="kitAsNewTap" data-k="${k}">${x.asNew?'Update it instead':'Add as new'}</button>`:''}</li>`};
  const pl=(k,a,b)=>k===1?a:b,read=[];
  if(r.list)read.push('Read as a list, one piece per line.');
  if(r.head)read.push(`The column names are in row ${r.head}; the rows above it were skipped.`);
  if(r.descCols&&r.descCols.length)read.push(`${r.descCols.join(', ')}: read for patterns, kinds, styles and names.`);
  if(r.unused&&r.unused.length)read.push(`Not used: ${r.unused.join(', ')}.`);
  el.innerHTML=`<p class="kit-sum"><b>${n} item${n===1?'':'s'} ready</b>${bad.length?`, ${bad.length} row${bad.length===1?'':'s'} left out`:''}${dup?`. ${dup===1?'One is':dup+' are'} already in your wardrobe: check ${dup===1?'it':'them'} to add another`:''}${upd?`. ${upd===1?'One matches a piece':upd+' match pieces'} you have with another pattern, name or details: ${pl(upd,'it is','they are')} updated, keeping ${pl(upd,'its','their')} history`:''}</p>${read.length?`<p class="kit-cols">${esc(read.join(' '))}</p>`:''}
<ul class="kit-rows">${bad.map(x=>`<li class="bad"><span class="kit-dot kit-no" aria-hidden="true">!</span><span><b>Row ${x.line}</b><small>${esc(x.why)}</small></span></li>`).join('')}${r.rows.map((x,k)=>x.ok?row(x,k):'').join('')}</ul>`;
  kitImpBtn()}
function kitImpTick(n,on){const x=kitImp&&kitImp.rows[n];if(x)x.on=!!on;kitImpBtn()}
function kitAsNew(n){const x=kitImp&&kitImp.rows[n];if(!x||!x.upd)return;x.asNew=!x.asNew;x.on=true;kitPrevDraw()}
function kitImpBtn(){const b=$('#kit-imp');if(!b)return;const rs=kitImp?kitImp.rows:[],a=rs.reduce((s,x)=>s+kitAdds(x),0),u=rs.reduce((s,x)=>s+kitUpds(x),0);b.disabled=!(a+u)||kitImpBusy;
  b.textContent=a&&u?`Add ${a}, update ${u}`:u?`Update ${u} piece${u===1?'':'s'}`:a?`Add ${a} item${a===1?'':'s'}`:'Add items'}
/* an update applied to a copy of the piece (the fields kitDiff found), as the item sheet would set them */
function kitApply(it,x){const c=x.card;for(const k of x.diff){
  if(k==='trouserKind'){if(c.trouserKind==='dress')delete it.trouserKind;else it.trouserKind=c.trouserKind}
  else if(k==='shoeStyle'){if(c.shoeStyle==='oxford')delete it.shoeStyle;else it.shoeStyle=c.shoeStyle;if(!leathersFor(it).includes(it.leather))it.leather='calf'}
  else if(k==='season'){if(c.season==='all')delete it.season;else it.season=c.season}
  else it[k]=c[k]}return it}
/* Add N items: written in one go (a second tap does nothing, a kill stores all or nothing), then one Undo; Cancel and ✕ wait for it */
async function kitImportGo(){if(!kitImp||kitImpBusy)return;
  if(kitPulling){const p=kitPulling,b=$('#kit-imp');kitImpBusy=true;if(b)b.disabled=true;
    try{await Promise.race([p,new Promise(r=>setTimeout(r,KIT_PULL_MS))])}finally{kitImpBusy=false}
    if(!kitImp)return;if(kitRemark(kitImp.rows)){kitPrevDraw();return}kitImpBtn()}   // pieces that came in meanwhile: shown, nothing added yet
  const rows=kitImp.rows.filter(x=>x.ok&&x.on&&!items.some(i=>i.id===x.card.id));
  const cards=[],olds=[],news=[];
  for(const x of rows){const n=kitAdds(x);for(let k=0;k<n;k++)cards.push(k?{...x.card,id:crypto.randomUUID()}:x.card);
    const it=kitUpds(x)&&items.find(i=>i.id===x.upd);if(it){olds.push(JSON.parse(JSON.stringify(it)));news.push(kitApply(JSON.parse(JSON.stringify(it)),x))}}
  if(!cards.length&&!news.length)return;
  kitImpBusy=true;const b=$('#kit-imp'),cx=[$('#kit-cancel'),$('#kitsheet .kit-x')],all=cards.length+news.length;if(b){b.disabled=true;b.textContent=`Saving ${all} item${all===1?'':'s'}…`}for(const x of cx)if(x)x.disabled=true;
  const prog=(k,n)=>{if(b&&(k%20===0||k===n))b.textContent=`Adding ${k} of ${n}…`};   // (all of it is kept only once the last is written)
  let ok=false,list=[];try{list=cards.map(kitItem);ok=await kitStore(list,cards.length>40?prog:null,news)}finally{kitImpBusy=false;for(const x of cx)if(x)x.disabled=false}
  if(!ok){kitImpBtn();return}
  const at=new Map([...list,...news].map(i=>[i.id,i.updated||0]));   // (each piece's stamp as the import left it: the Undo's "changed since")
  const ids=list.map(i=>i.id);kitImp=null;if(ids.length)try{localStorage.setItem(KIT_IMP_LAST,JSON.stringify({ids,at:Date.now()}))}catch{}
  kitClose();if($('#add')&&!$('#add').hidden)renderAdd();else if($('#wardrobe')&&!$('#wardrobe').hidden)runHooks('wardrobe-changed');
  const said=[ids.length?`Imported ${ids.length} item${ids.length===1?'':'s'}`:'',news.length?`${ids.length?'updated':'Updated'} ${news.length} piece${news.length===1?'':'s'}`:''].filter(Boolean).join(' and ');
  toast(`${said}.`,KIT_IMP_UNDO_MS,{label:'Undo',fn:()=>kitImpUndo(ids,olds,at)})}
/* the import's Undo (D1-6-05: a piece renamed on another phone within its 20 s went too, on every phone, with no word): it takes out
   the pieces this import added and puts back the ones it updated, matched by id, and only while each is as the import left it (at: its
   stamp then). A connected phone first fetches the backup (syncPull: no upload, so no server write), so a change made on another phone
   counts; offline it goes on with what it has. A piece changed since stays, and the toast says so */
async function kitImpUndo(ids,olds,at){try{await Promise.race([syncPull(),new Promise(r=>setTimeout(r,KIT_PULL_MS))])}catch{}
  const same=id=>{const c=items.find(i=>i.id===id);return !c?null:(c.updated||0)<=(at.get(id)||0)};
  const its=ids.filter(id=>same(id)),back=olds.filter(o=>same(o.id)),kept=[...ids,...olds.map(o=>o.id)].filter(id=>same(id)===false).length;
  if(!its.length&&!back.length){if(kept)toast(kept===1?'Not undone: the piece was changed since.':`Not undone: the ${kept} pieces were changed since.`,4000);return}
  return kitUnsave({its,qs:[],olds:back,kept})}
/* imports made on the 14 Nov version saved a row naming an own colour as its place in settings.custom.colors ("0", "1"), shown as "None",
   drawn grey and planned as no colour (W1-2-01): such a colour becomes the one its own colour's name means today (kitColour: "Gray" and
   "Navy" the app's gray and navy, W1-2-02; "Mocha" the own Mocha), fitted to the type. Run once the first sync is merged (start.js
   whenPulled: a copy changed on another phone comes in first), stamped so it syncs; nothing to do afterwards (no colour is a number) */
async function kitFixOldImports(){const list=settings.custom&&Array.isArray(settings.custom.colors)?settings.custom.colors:[],num=v=>typeof v==='string'&&/^\d+$/.test(v);
  let all=[];try{all=await tx('readonly',s=>s.getAll())||[]}catch(e){return 0}
  let n=0;for(const r of all){const ks=['primaryColor','secondaryColor','tertiaryColor'].filter(k=>num(r[k]));if(!ks.length)continue;
    const it=items.find(x=>x.id===r.id)||r;let ch=false;
    for(const k of ks){if(!num(it[k]))continue;const o=list[+it[k]];if(!o)continue;const own=CUSTOM_COL[o.key],m=kitColour(own?own.name:o.name);const c=m?m.k:own?o.key:null;
      if(c){it[k]=fitCol(it.type,c,k!=='primaryColor')||c;ch=true}}
    if(ch){await put(it);n++}}
  if(n){planDirty();todayDirty()}return n}
/* the last import taken out again, after its Undo has gone (from the import sheet) */
/* (fix round 3, W1-6-05: judged on this phone's copy alone, a piece renamed on another phone went too) a connected phone syncs first, so
   "changed since" counts changes made anywhere; offline it goes on with what it has */
async function kitUnimport(){if(syncUrl()&&localStorage.getItem('app_token')&&!inviteOver())try{await syncNow()}catch{}
  const l=kitLastImp();if(!l){const r=$('#kit-last');if(r)r.remove();return}
  if(!await askConfirm(`Take out the ${l.ids.length} item${l.ids.length===1?'':'s'} of your last import?\n\nAnything you added another way stays${l.kept?`, and so ${l.kept===1?'does the imported piece':`do the ${l.kept} imported pieces`} you changed since`:''}.`,{ok:'Take them out',danger:true}))return;
  try{await kitDelMany(l.ids)}catch(e){kitFail(e);return}
  try{localStorage.removeItem(KIT_IMP_LAST)}catch{}const r=$('#kit-last');if(r)r.remove();if(kitImp){kitDupMark(kitImp.rows);kitPrevDraw()}
  toast(`Taken out: ${l.ids.length} item${l.ids.length===1?'':'s'}.`,3000)}

/* index.html's (act.js): Add's "Import from a spreadsheet" */
function importOpenTap(){kitImportOpen()}
/* the tests' access point (tests/hook.js): the names only the tests use; the app never reads HOOK */
globalThis.HOOK={__proto__:globalThis.HOOK||null,KIT_IMP_LAST,KIT_IMP_UNDO_MS,KIT_TEMPLATE,kitDupMark,get kitImp(){return kitImp},get kitImpBusy(){return kitImpBusy},kitImportFile,kitImportGo,kitImportText,kitLastImp,kitRead,kitTemplate,kitType,kitUnimport,kitFixOldImports,kitImportOpen};
export {kitImpBusy,kitType,kitRead,KIT_TEMPLATE,kitTemplate,kitImp,KIT_IMP_LAST,KIT_IMP_UNDO_MS,kitLastImp,kitBs,kitBsAway,kitImportOpen,kitImportFile,kitDupMark,kitImportText,kitImportGo,kitFixOldImports,kitUnimport};
acts({kitUnimportTap,kitTemplateTap,kitFilePick,kitPasteFocus,kitPasteType,kitImpTap,kitTickPick,kitAsNewTap,importOpenTap});
