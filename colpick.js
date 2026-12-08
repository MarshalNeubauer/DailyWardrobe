/* colour picker (loaded after wardrobe.js): the colour fields of the Add card and the item sheet are a button showing the colour as a
   chip and its name (colBtn); a tap opens a sheet (#col-sheet) with the item's close-up or photo beside a large chip of the colour being
   looked at (the two touch, so their edges can be compared), the colours nearest the measured cloth first, then every colour the item
   type allows as a chip with its name, grouped by family and light to dark. A tap on a chip only shows it beside the photo; "Use …"
   saves it (setq on the Add card, sete in the editor). */
/* a card changed: add.js redraws Add on it (bus.js 'card-changed'; the restructure S3c, 2026-11-26: this file loads before add.js) */
import {emit,runHooks} from './bus.js';
import {$,COLORS,COLOR_OPTS,COLS_BY,CUSTOM_COL,CUSTOM_PAT,DIAL_COLS,PATS_BY,TEXTURE_TYPES,TYPES,accentsFor,accentsOf,colBaseFor,colName,colsFor,dE00,hexRgb,isConnected,items,labOf,normPat,ownColFind,ownNameClean,ownNameShort,ownPatFind,patBase,patName,patNameTaken,patOf,primaryCol,rgbLab,shadeHex,shadeName,sockPatterned,sockToeKey,soleStyle,strapBand,esc,aiOff,readLive,READ_OFF} from './core.js';
import {srcOk} from './photo-keys.js';
import {ask,cap1,cardOf,imgOf,keepFocus,put,queue,refreshSwatch} from './app.js';
import {addKeep} from './add-keep.js';
import {planDirty} from './today-plan.js';
import {closeRead,measHint,measKL,measureCard,measureCloth,measureParts,multiCol,nearestCols} from './measure.js';
import {NEED_CONN,layerInert,sheetSwipe,tell} from './ui.js';
import {backOver} from './back.js';
import {toast} from './toast.js';
import {addCustomColor,addCustomPattern,groupOf,guessPatBase,newColHex,ownColOffer,typePl} from './own-lists.js';
import {wardPic} from './photos.js';
import {itemThumb,swatchSVG} from './draw.js';
import {benchEstimate,sharpCloseOf,tagImgOf} from './tag-request.js';
import {ckToggle} from './checklist.js';
import {acts} from './act.js';
import {LOOK_ENAMEL,LOOK_KS,LOOK_METALT,LOOK_METAL_COLS,LOOK_PAT_GROUPS,LOOK_PK,lookClipMetal,lookCur,lookHasPat,lookOn,lookPatGroupOf} from './look-base.js';
import {closeTagImg} from './add-ids.js';
import {lookUsePick,lookSetEnamel,lookWrite,renderLookPick,lookSugCols,lookSugPats,lookShadeHtml} from './look.js';
import {setq} from './add-card.js';
import {sete} from './itemsheet.js';
import {CN_SAMPLE,cnHex,cnFromHsv,cnDrawn,cnLeft,openColNew,openPatNew,colNewBack,cnName,renderColNew,colNewAdd,renderPatNew} from './colpick-new.js';
import {rd,rdLast,RD_LOOKUPS,rdOff,rdCost,rdCostLine,rdEditorBtn,rdAddBtn,rdStart,rdRetake,rdRun,rdColOf,rdOpen,rdClose,rdAccOf,rdRender,rdUndoAll,rdDoneHtml} from './colpick-read.js';
/** @type {{src: string, ref: any, k: string, from?: any, cur?: string, sel?: string, view?: string, [k: string]: any}} */
let colPick=null;   // {src:'q'|'e', ref: queue index or item id, k: field, cur, sel, view:'tex'|'photo'}
const COL_FAMS=['Whites, grays & blacks','Creams, tans & browns','Greens & olives','Blues','Reds, pinks & purples'];
function colFamily(c){const [,a,b]=labOf(c),C=Math.hypot(a,b);let h=Math.atan2(b,a)*180/Math.PI;if(h<0)h+=360;
  return C<9?0:h>=45&&h<100?1:h>=100&&h<200?2:h>=200&&h<298?3:4}   // deep blue (hue 293) is a blue; lavender (302) and purple stay with the purples (W2-16-11)
const colLabel=k=>k==='primaryColor'?'Color':k==='secondaryColor'?'Second color':'Third color';
/* lab: the field's name; the button is named "Color: Mid gray" (W2-19-04: inside its <label> it was named only "Color", the value unsaid) */
const colBtn=(src,ref,k,v,lab)=>{const c=v&&COLORS[v]?v:null;
  return `<button type="button" class="colbtn" data-k="${k}" data-act="colBtnTap" data-src="${src}" data-ref="${esc(String(ref))}" aria-haspopup="dialog" aria-label="${esc(lab||colLabel(k))}: ${c?esc(cap1(colName(c))):'None'}"><span class="colchip${c?'':' none'}"${c?` style="background:${COLORS[c]}"`:''}></span><span class="colnm">${c?esc(cap1(colName(c))):'None'}</span><svg class="colchev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>`};
/* which colour fields an item shows (2026-11-15, the new-user audit: cufflinks asked for three colours, a bracelet watch's Colour did
   nothing, coats saved "Tan & brown"): only what something draws or names. The main colour always, but not on a watch on a metal bracelet
   (on a leather strap it is the strap's: "Strap colour"); a second colour for patterned cloth (its stripe), socks (the toe cap) and
   sneakers (the sole); a third only for patterned cloth. A field that already holds a colour stays, so it can be cleared. */
const colHas=v=>!!v&&v!=='none';
/* socks (2026-11-17, sock patterns): the toe cap is its own field (toeColor, always shown); a patterned sock's second colour (and a third
   for argyle, stripes and other designs) is the pattern's; a plain or one-colour knit (ribbed, herringbone) has none */
const SOCK_THIRD=['argyle','stripe','other'];
const colShows=(it,k)=>{const t=it&&it.type;if(!t)return true;
  if(k==='primaryColor')return t!=='watch'||strapBand(it);
  if(k==='toeColor')return t==='socks';
  if(t==='socks'&&it.toeColor===undefined&&!sockPatterned(it))return false;   // a sock from before: its second colour is its toe cap (shown as Toe cap)
  if(colHas(it[k]))return true;
  if(t==='socks'){const p=patOf(it)||'solid';return k==='secondaryColor'?p!=='solid':SOCK_THIRD.includes(p)}
  if(k==='secondaryColor')return lookHasPat(t)||(t==='shoes'&&soleStyle(it));
  return lookHasPat(t)};   // (hasPat: patterned cloth, a pocket square's print or border, a casual garment's stripe, heather or cable; look.js lookHasPat: coats too with the Look beta on)
const colFieldLabel=(it,k)=>k==='primaryColor'?(it&&it.type==='watch'?'Strap color':'Color'):k==='toeColor'?'Toe cap':k==='secondaryColor'?(it&&it.type==='shoes'&&soleStyle(it)?'Sole':'Second color'):'Third color';
/* a second or third colour the item can't show is dropped where the item is made (saveCard) or its type changed (sete): an Add card
   shows only the fields its type uses, a saved item keeps one already set until it is cleared or its type changes */
function colTidy(it){for(const k of ['secondaryColor','tertiaryColor'])if(colHas(it[k])&&!colShows({...it,[k]:null},k))delete it[k];return it}
/* the colour rows of the Add card (src 'q', ref the card's id) and the item sheet (src 'e', ref the item's id); a card is never found by its
   place in the list (CR-1-02: a "Several items" answer landing while the sheet was up moved the list, and "Use" colored another card) */
const colRows=(src,ref,it)=>['primaryColor','secondaryColor','tertiaryColor','toeColor'].filter(k=>src==='q'?colShows({...it,[k]:k==='primaryColor'?it[k]:null},k):colShows(it,k)).map(k=>`<label class="colrow">${colFieldLabel(it,k)} ${colBtn(src,ref,k,k==='primaryColor'?(src==='e'?primaryCol(it):it.primaryColor):k==='toeColor'?(src==='e'?sockToeKey(it):it.toeColor)||'none':it[k]||'none',colFieldLabel(it,k))}</label>`).join('');
const colTarget=()=>!colPick?null:colPick.src==='s'?colPick.fake:colPick.src==='q'?cardOf(colPick.ref):items.find(x=>x.id===colPick.ref);
function colChoices(it,k){if(k==='accents')return accChoices(it);if(k==='dial')return DIAL_COLS.slice();if(k==='enamel')return LOOK_ENAMEL.slice();   // (the Look beta's dial and tie clip enamel: look.js)
  const cur=k==='primaryColor'?primaryCol(it):it[k];
  return COLOR_OPTS(it.type,cur,k!=='primaryColor').map(x=>x[0]).filter(c=>COLORS[c])}
/* ---- "Also has" (2026-11-16, accents: core.js accentsOf): "Add a color" opens this sheet with k 'accents' (no current colour, no None,
   no Ask Claude, no New color: a new shade is added from a main colour's sheet first); "Add …" puts the colour picked at the end of the
   item's accents (accSet: Add card or item). Every colour is offered, the owner's own included, but the item's three and its accents ---- */
const accChoices=it=>{const main=[primaryCol(it),it.secondaryColor,it.tertiaryColor],have=accentsOf(it);
  // the Look beta (2026-11-17, the audit's #15): only the colours the type comes in as line colours (and the owner's own), no metal unless the type is metal
  const ok=lookOn()?c=>(colsFor(it.type,true).includes(c)||!!CUSTOM_COL[c])&&(!LOOK_METAL_COLS.includes(c)||LOOK_METALT.includes(it.type)):()=>true;
  return Object.keys(COLORS).filter(c=>!main.includes(c)&&!have.includes(c)&&c!=='cnprev'&&ok(c))};   // (cnprev: a preview's stand-in, never a colour)
const accItem=(src,ref)=>src==='q'?cardOf(ref):items.find(x=>x.id===ref);
async function accSet(src,ref,list){const it=accItem(src,ref);if(!it)return;const a=accentsFor(it,list);if(a.length)it.accents=a;else delete it.accents;
  if(src==='q'){it.edited={...it.edited,accents:true};it.checked={...it.checked,colors:1};queueMicrotask(addKeep);emit('card-changed');return}
  await put(it);planDirty();runHooks('wardrobe-changed')}
function accDel(src,ref,c){const it=accItem(src,ref);if(it)return accSet(src,ref,accentsOf(it).filter(x=>x!==c))}
/* the three colours nearest the measured cloth (main colour only) */
/* (2026-11-14) a patterned cloth's colours one by one: its ground for the main colour, its stripe for the second (measureParts); with no
   such reading a patterned cloth offers none (the whole picture's median of a white/blue stripe is grey: "Use grey" made it worse) */
function colNear(it,k){const m=it.meas;if(!m||!m.lab||!['primaryColor','secondaryColor'].includes(k))return [];
  const parts=m.parts&&m.parts.length>1?m.parts:null;if(!parts&&(k!=='primaryColor'||multiCol(it)))return [];
  const lab=parts?parts[k==='primaryColor'?0:1].lab:m.lab;
  try{return nearestCols(it.type,lab,m.ref,{kL:measKL(m),skip:it.id,accent:k!=='primaryColor'}).filter(x=>COLORS[x.c])}catch(e){return []}}
function openColPick(src,ref,k){if(src==='q'&&typeof ref==='number'){const q=queue[ref];ref=q?q.id:''}   // (a place, from tagging.js and tests: its card's id from now on)
  colPick={src,ref,k,from:document.activeElement};const it=colTarget();if(!it){colPick=null;return}
  colPick.cur=k==='accents'?'':k==='pattern'?normPat(it.type,it.pattern):LOOK_KS.includes(k)?lookCur(it,k):(k==='primaryColor'?primaryCol(it):k==='toeColor'?sockToeKey(it):it[k])||'none';colPick.sel=colPick.cur;   // (accents: nothing picked yet; the Look beta's own fields: look.js lookCur)
  if(k==='primaryColor'&&lookOn())Object.assign(colPick,{shade:it.shade||0});   // (the beta's Shade is in the colour sheet)
  colPick.view=it.texture&&(k==='primaryColor'||k==='pattern'||k==='accents'||!it.photo)?'tex':'photo';
  renderColPick();$('#col-sheet').classList.add('on');$('#col-backdrop').classList.add('on');$('#col-sheet').scrollTop=0;colSwipe();layerInert();   // the item sheet under it out of reach (W2-19-03)
  const x=$('#col-sheet .pick-x');if(x)x.focus({preventScroll:true})}
/* suits and blazers are shown as their traced figure (SUIT_D, BLAZER_D) in the colour or pattern being looked at, redrawn on every
   tap: in place of the flat swatch without a photo, and as a third view ("Drawing", view 'draw') beside the close-up and the photo */
// every item is shown as its drawing when it has no photo (the owner, 2026-11-13: the traced trousers, shoes, belt… as well as
// suits and blazers; a flat square of cloth was shown for fabric items); with a photo or close-up the photo leads, the drawing a tab
const cpFig=it=>!!it;
function cpViews(it,photo){const v=[];if(it.texture)v.push(['tex','Close-up']);if(photo)v.push(['photo','Whole photo']);if(cpFig(it)&&v.length)v.push(['draw','Drawing']);return v}
const cpSeg=(vs,view)=>vs.length>1?`<div class="cpseg" role="group" aria-label="Compare with">${vs.map(([v,l])=>`<button type="button" class="${view===v?'on':''}" data-act="cpViewTap" data-v="${v}" aria-pressed="${view===v}">${l}</button>`).join('')}</div>`:'';
/* closing gives the focus back to the button that opened it (W2-19-03: it fell to <body>); when that button was drawn again meanwhile,
   to the same field's button (data-k) in the item sheet or on Add */
function closeColPick(){const c=colPick;colPick=null;const s=$('#col-sheet'),b=$('#col-backdrop');if(s)s.classList.remove('on');if(b)b.classList.remove('on');
  layerInert();if(!c)return;const a=document.activeElement;if(a&&a!==document.body&&!(s&&s.contains(a)))return;
  const f=c.from&&c.from.isConnected?c.from:document.querySelector(`#item-view.on .colbtn[data-k="${c.k}"],#nps-sheet.on .colbtn[data-k="${c.k}"],#add .colbtn[data-k="${c.k}"],#item-view.on .lkrow[data-k="${c.k}"],#nps-sheet.on .lkrow[data-k="${c.k}"],#add .lkrow[data-k="${c.k}"]`)||null;
  if(f&&!f.closest('[inert]'))try{f.focus({preventScroll:true})}catch{}}
/* (moved from own-lists.js with its text unchanged, the restructure S6c) */
function openColForm(i){const q=queue[i];if(!q)return;openColPick('q',i,'primaryColor');openColNew({from:'add',name:q.newColor?q.newColor.name:'',hex:newColHex(q)})}
/* the Add card's offer of a new pattern (Claude's newPattern) opens the "+ New pattern or texture" sheet with Claude's name and words, its
   "drawn like" guessed from them (guessPatBase) */
function openPatForm(i){const q=queue[i];if(!q)return;const name=q.newPattern?q.newPattern.name:'',why=q.newPattern?q.newPattern.why:'';
  openColPick('q',i,'pattern');openPatNew({from:'add',name,desc:[name,why].filter(Boolean).join(': ').slice(0,120),base:guessPatBase(name,why,q.type,null)})}
/* what Settings' own lists do (act.js): "+ New color" / "+ New pattern" (data-kind), and a material's Remove (its type and name in
   data-t and data-m) */
function custNewTap(el){openCustomNew(el.dataset.kind)}
/* (moved from checklist.js with its text unchanged, the restructure S6c) */
/* the row's controls (act.js; data-s, data-k as accRow's src and ref, data-c the color: the three attributes keepFocus tells two controls
   apart by, app.js focusFind): × and "+ Add a color" (colpick.js) */
function accDelTap(el){accDel(el.dataset.s,el.dataset.k,el.dataset.c)}
function accAddTap(el){openColPick(el.dataset.s,el.dataset.k,'accents')}
/* the phone's Back with the color or pattern sheet up closes the sheet only (2026-11-15, the re-audit: Back closed the Add page or the item
   sheet underneath and left the sheet up, and "Use" then changed an item no longer on screen). The sheet has no entry of its own: Back took
   the page's, so it is asked first (back.js backOver), closes (‹ first on a "New" sheet opened from the list, as its own ‹ does) and back.js
   puts that entry back, so the next Back closes the page. A sheet that borrowed the entry over it (a question, the close-up chooser, the
   reading sheet) takes its own Back. */
backOver(top=>{if(!colPick||top==='ask'||top==='cu'||top==='rd')return false;
  if(colPick.newc&&colPick.newc.from==='pick')colNewBack();else closeColPick();return true});
/* ---- swiping a sheet down closes it (2026-11-15, the owner: "When I click on color or texture, the sheet comes up, but I can't swipe it
   down"): the color / pattern sheet with its New color / New pattern states, and the reading sheet, by sheet-swipe.js sheetSwipe (the gesture of
   every sheet): the sheet scrolls itself, its sticky top (grabber, title, the photos) is the handle; let go past the line it closes as its
   × does and slides away from where it was let go. Never from a dropdown, a slider (the New color square and hue bar) or its bottom bar. ---- */
const SW_GRAB='<span class="cpgrab" aria-hidden="true"></span>';
function cpSwipe(s,head,backdrop,on,close){if(s)sheetSwipe(s,{head,backdrop:()=>document.querySelector(backdrop),live:()=>on(),skip:'select,[role=slider],.cpbar,.rdbar',close,slide:true,fadeBack:true})}
function colSwipe(){const s=$('#col-sheet');cpSwipe(s,'.cptop','#col-backdrop',()=>!!colPick&&s.classList.contains('on'),closeColPick)}
function colPickSel(c){if(!colPick)return;colPick.sel=c;renderColPick(true)}
function colPickView(v){if(!colPick)return;colPick.view=v;renderColPick(true)}
async function useColPick(){if(!colPick)return;const {src,ref,k,sel,cur}=colPick,it=colTarget();let v=sel;if(!it){closeColPick();return}   // (its card is gone)
  if(k==='accents'){if(!sel||!COLORS[sel]||!it)return;closeColPick();await accSet(src,ref,[...accentsOf(it),sel]);return}   // "Also has": added at the end
  // the Look beta's own fields (look.js): a material, leather, metal or buckle; a tie clip's enamel; a watch's dial
  if(LOOK_PK.includes(k))return lookUsePick();
  if(k==='enamel'){closeColPick();if(sel!==cur)await lookSetEnamel(src,ref,sel);return}
  if(k==='dial'){closeColPick();if(sel!==cur&&COLORS[sel])await lookWrite(src,ref,{dial:sel});return}
  if(sel===NEW_COL){try{v=k==='pattern'?await patAddNew(it,patNewFor(it)):await colAddNew(it,k,colNewFor(it,k))}catch(e){toast(e.message||'That could not be added.');return}}
  // the beta's Shade (picked in this sheet): kept with the colour, none for a metal
  const sh=colPick.shade!=null&&k==='primaryColor'&&lookOn()?(lookShadeOk(k,v)?colPick.shade:0):null,shCh=sh!==null&&sh!==(it.shade||0);
  closeColPick();if(v===cur&&!shCh)return;
  if(shCh){if(sh)it.shade=sh;else delete it.shade;if(v===cur){if(src==='q'){queueMicrotask(addKeep);emit('card-changed')}else{await put(it);planDirty();runHooks('wardrobe-changed')}return}}
  // one of the owner's colours not offered for this kind yet ("Your other colors", or "Use …" from New color): offered for it from now on
  const off=k!=='pattern'&&v&&CUSTOM_COL[v]&&it?await ownColOffer(v,it.type,k!=='primaryColor'):null;
  if(src==='q')setq(ref,k,v);else await sete(ref,k,v);
  if(off)toast(off.msg,4000,{label:'Undo',fn:off.undo})}
/* every redraw of the sheet goes through keepFocus (app.js): a keyboard user who pressed a tile, a Shade step or an "Offer it for" chip
   keeps the focus on that control in the new markup (it fell to <body>). A tile listed twice (one of the owner's own, under "Your colors"
   and again in its family) is told apart by the family copy's data-k. A dropdown picked after a touch is not focused (focusSafe).
   Not while a text field of the sheet has the focus (cpTyping: the words, the name, the hex): a redraw then leaves the focus as it
   always did (on <body>), so a shade dragged or the white-paper check finishing never brings a phone's keyboard back up. */
const cpTyping=()=>{const a=document.activeElement,s=$('#col-sheet');
  return !!a&&!!s&&s.contains(a)&&(a.tagName==='TEXTAREA'||a.tagName==='INPUT'&&!/^(checkbox|radio|button|submit|reset|range|file|color|image)$/i.test(a.getAttribute('type')||''))};
function renderColPick(keep){return cpTyping()?colPickDraw(keep):keepFocus($('#col-sheet'),()=>colPickDraw(keep))}
function colPickDraw(keep){if(colPick&&colPick.newc)return colPick.newc.kind==='pattern'?renderPatNew(keep):renderColNew(keep);
  if(colPick&&colPick.k==='pattern')return renderPatPick(keep);if(colPick&&LOOK_PK.includes(colPick.k))return renderLookPick(keep);
  const el=$('#col-sheet'),it=colTarget();if(!el||!it)return;const {k,sel,cur,view}=colPick,y=el.scrollTop;
  // the Look beta (look.js, 2026-11-17): Shade under the preview (not for a metal), Suggested first, no Ask Claude (Read with Claude is in
  // the Look section), "+ New color" at the end; a dial and a tie clip's enamel are picked here too
  const L=lookOn(),lk=L&&(k==='dial'||k==='enamel'),shd=L&&lookShadeOk(k,sel)?colPick.shade||0:0;
  const photo=it.photo||wardPic(it),pic=view==='draw'?null:view==='tex'?it.texture:photo,vs=cpViews(it,photo);
  const acc=k==='accents',nc=acc||lk?null:colNewFor(it,k),name=c=>!c?'':c==='none'?(k==='enamel'?'None · plain metal':'None'):c===NEW_COL?cap1(nc?nc.name:''):cap1(colName(c)),hex=c=>c===NEW_COL?(nc?nc.hex:'transparent'):COLORS[c]||'transparent';  const near=L?[]:colNear(it,k),dWord=d=>d<=4?'Very close':d<=8?'Close':'Nearest';
  const tile=(c,extra='',k='')=>`<button type="button" class="cptile${c===sel?' sel':''}"${k?` data-k="${k}"`:''} data-c="${c}" data-act="cpTileTap" aria-pressed="${c===sel}"><span class="cpsw${c==='none'?' none':''}"${c==='none'?'':` style="background:${hex(c)}"`}>${c===cur?'<i class="cpnow" aria-hidden="true">Now</i>':''}</span><span class="cpnm">${esc(name(c))}</span>${c===cur?'<span class="vh">, now</span>':''}${extra}</button>`;
  const fams=COL_FAMS.map(()=>[]);for(const c of colChoices(it,k))fams[colFamily(c)].push(c);
  const groups=fams.map((l,f)=>l.length?`<h4 class="cph">${COL_FAMS[f]}</h4><div class="cpgrid">${l.sort((a,b)=>labOf(b)[0]-labOf(a)[0]).map(c=>tile(c,'','fam')).join('')}</div>`:'').join('');
  const what=view==='tex'?'Your close-up':'Your photo';
  // with no colors of one's own "Your colors" is one slim line, the heading and a small "+ New color" (fix round 3, W2-14-02: its tile and
  // the Ask Claude card filled the screen above the Keep button, at the largest text with nothing to pick); the editor's order stays
  const mine=lk?[]:colChoices(it,k).filter(c=>CUSTOM_COL[c]),
    ownH=!COLS_BY[it.type]||lk?'':L?`<h4 class="cph">Yours</h4>${mine.length?`<div class="cpgrid cnown">${mine.map(c=>tile(c)).join('')}</div>`:'<p class="cphelp lkyours">Colors you add show here first. “+ New color” is at the end.</p>'}`
      :mine.length?`<h4 class="cph">Your colors</h4><div class="cpgrid cnown">${mine.map(c=>tile(c)).join('')}<button type="button" class="cptile cpnewt" id="cn-open" data-act="cnOpenTap"><span class="cpsw" aria-hidden="true">+</span><span class="cpnm">New color</span></button></div>`
      :`<h4 class="cph cpownh">Your colors</h4><div class="cpgrid cnown cnslim"><button type="button" class="cpnewl" id="cn-open" data-act="cnOpenTap"><span aria-hidden="true">+</span> New color</button></div>`;
  // the owner's colours made for other kinds of item (2026-11-16, the owner's coyote brown T-shirt): picking one offers it for this kind too (useColPick)
  const others=acc||lk||!COLS_BY[it.type]?[]:Object.keys(CUSTOM_COL).filter(c=>COLORS[c]&&!colChoices(it,k).includes(c)),
    otherH=others.length?`<h4 class="cph" id="cp-other-h">Your other colors</h4><small class="cpothx">Made for other kinds of item. Pick one and it is offered for ${esc(typePl(it.type))} too.</small><div class="cpgrid cnown cpother" aria-labelledby="cp-other-h">${others.map(c=>tile(c)).join('')}</div>`:'';
  const sug=L&&!acc&&!lk?lookSugCols(it,k)||[]:[],sugH=sug.length?`<h4 class="cph">Suggested</h4><div class="cpgrid cpsug">${sug.map(([c,l])=>tile(c,`<small class="cpd cpaid">${esc(l)}</small>`)).join('')}</div>`:'',
    newH=L&&!acc&&!lk&&COLS_BY[it.type]?`<h4 class="cph">New</h4><div class="cpgrid"><button type="button" class="cptile cpnewt" id="cn-open" data-act="lkNewCol"><span class="cpsw" aria-hidden="true">+</span><span class="cpnm">New color</span></button></div>`:'';
  // without a photo the drawing stands in, drawn in the colour being looked at (Claude's new colour isn't one yet: drawn as it is)
  const drawn=k==='enamel'?{...it,primaryColor:sel==='none'?lookClipMetal(it):sel}:k==='dial'?{...it,dial:sel}:L&&k==='primaryColor'&&sel!==NEW_COL&&(sel!==cur||shd!==(it.shade||0))?{...it,primaryColor:sel,color:undefined,shade:shd||undefined}
    :sel===NEW_COL||sel===cur?it:acc?{...it,accents:[...accentsOf(it),sel]}:{...it,[k]:sel==='none'?null:sel,...(k==='primaryColor'?{color:undefined}:{})};
  const bigHex=c=>shd&&COLORS[c]?shadeHex(COLORS[c],shd):hex(c),shName=shd?' · '+shadeName(shd):'',same=sel===cur&&(!L||k!=='primaryColor'||shd===(lookShadeOk(k,cur)?it.shade||0:0));
  el.innerHTML=`<div class="cptop">${SW_GRAB}<div class="pick-head"><b id="col-title">${acc?'Add a color it also has':k==='dial'?'Choose the dial color':k==='enamel'?'Choose the enamel':k==='toeColor'?'Toe cap color':k==='primaryColor'&&it.type!=='watch'?'Choose the color':'Choose the '+colFieldLabel(it,k).toLowerCase()+(colFieldLabel(it,k)==='Sole'?' color':'')}</b><button class="pick-x" data-act="cpCloseTap" aria-label="Close">×</button></div>
<div class="cpcmp"><figure class="cpph${pic?'':' cpfig'}">${pic?`<img src="${srcOk(pic)}" alt="${what}">`:`<div class="cpdraw">${itemThumb(drawn)}</div>`}<figcaption>${pic?what:'As drawn'}</figcaption></figure><figure class="cpbig${sel==='none'?' none':''}"${sel==='none'?'':` style="background:${bigHex(sel)}"`}><figcaption>${esc(name(sel)+shName)}</figcaption></figure></div>
${cpSeg(vs,view)}${L&&lookShadeOk(k,sel)?lookShadeHtml()||'':''}</div>
${acc||L?'':colAskHtml(it,k,tile,name)}
<p class="cphelp">${acc?`Pick a further color you can see in the pattern, beyond its main ${it.tertiaryColor?'three':'colors'}: a speck or a logo doesn’t count.`:pic?`Tap a color to see it right beside your ${view==='tex'?'close-up':'photo'}. Pick the one whose edge you can hardly see.`:cpFig(it)?`Tap a color to see your ${(TYPES[it.type]||'item').toLowerCase()} drawn in it.`:'Tap a color to see it right beside your item. Pick the one whose edge you can hardly see.'}</p>
${sugH}${acc?'':ownH}${otherH}
${near.length?`<h4 class="cph">Closest to your ${it.meas.src==='closeup'?'close-up':'photo'}</h4><div class="cpgrid cpnear">${near.map(x=>tile(x.c,`<small class="cpd">${dWord(x.d)}</small>`)).join('')}</div>`:''}
${k==='primaryColor'||k==='dial'||acc?'':`<div class="cpgrid">${tile('none')}</div>`}${groups}${newH}
<div class="cpbar">${acc?`<button type="button" class="pri" id="acc-use" data-act="cpUseTap"${sel?'':' disabled'}>${sel?esc('Add '+name(sel)):'Pick a color'}</button>`:`<button type="button" class="pri" data-act="cpUseTap">${esc(sel===NEW_COL?'Add '+name(sel)+' to your colors and use it':same?'Keep '+name(sel):'Use '+name(sel)+shName)}</button>`}</div>`;
  if(keep)el.scrollTop=y}
/* (a colour of your own by hand, "+ A colour of my own" at the end of the list, colOwn*, became the "+ New colour" sheet, 2026-11-15) */
/* ---- Ask Claude: the close-up (white-balanced), the sharp photo and the close-up's measurement go to the tagger again, the same
   request as an Add card's tagging from the close-up (refineFromCloseup) or the accuracy check (benchTagOne). The answer is kept
   in memory per item (colAsk, not saved or synced), so the other colour fields show it without asking again; Claude's pick for
   the field being edited is selected at once, so it lies beside the close-up. ---- */
const colAsk={};
const COL_FIELDS=it=>['primaryColor','secondaryColor','tertiaryColor'];   // (a sock's second and third are its pattern's since 2026-11-17; the toe cap is toeColor)
async function colAskImgs(it,src){
  if(src==='q'&&it.raw&&it.raw.tex){measureCard(it);return {img:it.tagImg||it.photo||it.texture,closeup:await closeTagImg(it),measured:measHint(it.meas)}}
  let measured;try{const c=await imgOf(it.texture),cv=document.createElement('canvas');cv.width=c.naturalWidth;cv.height=c.naturalHeight;cv.getContext('2d').drawImage(c,0,0);
    const r=closeRead(cv),m=Object.assign(measureCloth(cv,null,r.ref?{gains:r.gains,refLum:r.refLum}:{}),{src:'closeup'});m.near=nearestCols(it.type,m.lab,m.ref,{kL:measKL(m),skip:it.id});
    m.parts=measureParts(it,m);if(m.parts)m.groundNear=nearestCols(it.type,m.parts[0].lab,m.ref,{kL:measKL(m),skip:it.id});measured=measHint(m)}catch(e){}
  const sharp=src==='e'?await tagImgOf(it.id,it):null;
  return {img:sharp||it.tagImg||it.photo||it.texture,closeup:await sharpCloseOf(it),measured}}
async function colAskRun(){const it=colTarget();if(!it||!it.texture)return;if(!isConnected()){tell(NEED_CONN);return}if(aiOff('read')){tell(READ_OFF);return}
  // one of Claude's own readings per request: asked for both, the answer's schema is more than the API compiles ("compiled grammar
  // is too large", found on the live worker 2026-11-13), so a colour sheet asks for its colours and the pattern sheet for its pattern
  const src=colPick.src,pat=colPick.k==='pattern',key=it.id+(pat?'|p':'|c');colAsk[key]={busy:true};renderColPick(true);let ai=null;const out={};
  try{const x=await colAskImgs(it,src);ai=await ask(x.img,{closeup:x.closeup,measured:x.measured,skipId:it.id,freeColors:!pat,freePattern:pat,forType:it.type,out})}catch(e){console.warn('color ask failed',e)}   // forType: fitted to this item's type (CR-2-04); out: this call's own reason (CR-2-07)
  colAsk[key]=ai&&ai.type?{primaryColor:ai.primaryColor,secondaryColor:ai.secondaryColor||'none',tertiaryColor:ai.tertiaryColor||'none',altColor:ai.altColor,conf:ai.conf,newColor:ai.newColor,own:ai.ownColors||null,
      pattern:normPat(it.type,ai.pattern),altPattern:ai.altPattern?normPat(it.type,ai.altPattern):null,newPattern:ai.newPattern,ownPattern:ai.ownPattern||null}
    :{err:(out.err&&out.err.note)||(pat?'The pattern couldn’t be read this time.':'The colors couldn’t be read this time.')};
  if(!colPick||colTarget()!==it)return;   // closed meanwhile: the answer shows when it is opened again
  const v=colAsk[key][colPick.k];if(colPick.k==='pattern'?v&&patChoices(it).includes(v):v&&(v==='none'||COLORS[v]))colPick.sel=v;renderColPick(true)}
/* a colour Claude named that the app doesn't have (ownColors, asked with freeColors): offered as a "New" chip in the shade Claude
   gave; using it adds it to the owner's colours (addCustomColor, synced) for this kind of item, behaving like the nearest built-in
   colour, an accent colour too when it is a second or third colour. Not offered when the name is already a colour (a built-in's
   name, or the owner's own under the same key) or the shade can't be told from the listed pick (ΔE00 under 2). */
const NEW_COL='+new';
const lookShadeOk=(k,sel)=>k==='primaryColor'&&!!sel&&sel!=='none'&&sel!==NEW_COL&&!LOOK_METAL_COLS.includes(sel)&&!!COLORS[sel];
function colNewFor(it,k){const a=it&&colAsk[it.id+'|c'],o=a&&a.own&&a.own[k];if(!o||!o.name||ownNameShort(o.name))return null;
  if(ownColFind(o.name)||Object.keys(COLORS).some(c=>colName(c).toLowerCase()===o.name||c===o.name.replace(/\s/g,'')))return null;
  if(a[k]&&COLORS[a[k]]&&dE00(rgbLab(...hexRgb(o.hex)),labOf(a[k]))<2)return null;
  return o}
async function colAddNew(it,k,nc){if(!nc)throw new Error('Look it up again: its color was not kept.');const key=ownColFind(nc.name);
  if(!key){const n=cap1(ownNameClean(nc.name,24)),added=await addCustomColor({name:n,hex:nc.hex,base:colBaseFor(nc.hex,it.type,k!=='primaryColor'),types:groupOf(it.type),accent:k!=='primaryColor'});toast(`${n} added to your colors.`);return added}
  return key}
/* what "Use all" sets in each colour field: Claude's own colour where the app doesn't have it yet (a New chip; colNewFor), else
   its listed pick; null = none */
const colAllOf=(it,a)=>Object.fromEntries(COL_FIELDS(it).map(f=>{const nc=colNewFor(it,f),o=a.own&&a.own[f],had=o&&o.name?ownColFind(o.name):null;   // (added already: the owner's own colour of that name)
  return [f,nc?{nc}:had||(a[f]==='none'||!a[f]?null:a[f])]}));
const colAllDiff=(it,a)=>{const w=colAllOf(it,a);return COL_FIELDS(it).filter(f=>w[f]&&w[f].nc||w[f]!==((f==='primaryColor'?primaryCol(it):it[f])||null))};
/* take every colour Claude named at once, its own new ones too (each added to the owner's colours, as when its chip is picked) */
async function colAskUseAll(){const it=colTarget(),a=it&&colAsk[it.id+'|c'];if(!a||!a.primaryColor)return;const {src,ref}=colPick,w=colAllOf(it,a);
  try{for(const f of COL_FIELDS(it))if(w[f]&&w[f].nc)w[f]=await colAddNew(it,f,w[f].nc)}catch(e){toast(e.message||'That could not be added.');return}
  closeColPick();
  const ch=COL_FIELDS(it).filter(f=>w[f]!==((f==='primaryColor'?primaryCol(it):it[f])||null));if(!ch.length)return;
  const offs=[];for(const f of ch)if(w[f]&&CUSTOM_COL[w[f]]){const o=await ownColOffer(w[f],it.type,f!=='primaryColor');if(o)offs.push(o.msg)}   // an own colour of another kind: offered for this one too
  if(src==='q'){for(const f of ch)setq(ref,f,w[f]||'none');if(offs.length)toast(offs.join(' '),4000);return}
  for(const f of ch)it[f]=w[f];delete it.color;
  if(ch.includes('primaryColor')&&it.swSrc==='tex')await refreshSwatch(it);await put(it);planDirty();runHooks('wardrobe-changed');toast(['Saved the suggested colors.',...offs].join(' '),offs.length?4000:2500)}
/* "Not sure? Add a close-up": in the item sheet the close-up is added from Pictures, the last section (folded; the checklist redesign
   moved the photos there, so "under the photos" pointed nowhere: picker audit 2026-11-17 #3); the link closes the picker, opens
   Pictures and brings its Close-up button into view. On the Add card the close-up button is on the card itself. */
function cpAskHint(what){const e=colPick&&colPick.src==='e'&&$('#item-view.on .ivpics .pt-closeup');
  return `<div class="cpask cpaskhint"><div class="cpasktx"><b>Not sure?</b> <small>${e?`Add a close-up in <button type="button" class="linkbtn cpgopics" data-act="cpPicsTap">Pictures, at the bottom</button>`:'Add a close-up'} and it can ${what}.</small></div></div>`}
function cpGoPics(){closeColPick();const s=$('#item-view.on .ivpics');if(!s)return;const h=s.querySelector('.ckh');if(h&&!s.classList.contains('open'))ckToggle(h,true);
  const b=s.querySelector('.pt-closeup')||s;try{b.scrollIntoView({block:'center',behavior:'smooth'})}catch{b.scrollIntoView()}try{(s.querySelector('button.pt-closeup')||s.querySelector('.pt-closeup input')||h).focus({preventScroll:true})}catch{}}
function colAskHtml(it,k,tile,name){const a=colAsk[it.id+'|c'];
  if(!it.texture&&!TEXTURE_TYPES.includes(it.type))return '';   // shoes, belts, watches, socks, coats, clips, links have no close-up: no dead-end hint (2026-11-15)
  if(!it.texture)return cpAskHint('read the colors');
  if(!a){const cents=Math.max(1,Math.round(benchEstimate(1)*100)),on=readLive();
    return `<div class="cpask"><div class="cpasktx"><b>Not sure? Look it up</b><small>${on?`The close-up is read again to say which colors it is. About ${cents}¢.`:aiOff('read')&&isConnected()?READ_OFF:NEED_CONN}</small></div><button type="button" class="cpaskbtn" data-act="cpAskTap"${on?'':' disabled'}>Look it up</button></div>`}
  if(a.busy)return `<div class="cpask"><span class="spin" aria-hidden="true"></span><div class="cpasktx"><b>Reading the close-up…</b><small>This takes a few seconds.</small></div></div>`;
  if(a.err)return `<div class="cpask"><div class="cpasktx"><b>No answer this time</b><small>${esc(a.err)}</small></div><button type="button" class="cpaskbtn" data-act="cpAskTap">Try again</button></div>`;
  const cf=a.conf&&a.conf.primaryColor,fs=COL_FIELDS(it);
  // in Claude's own words where it gave them ("mushroom"), else the listed names
  const said=fs.map(f=>a.own&&a.own[f]?a.own[f].name:a[f]&&a[f]!=='none'?colName(a[f]):null).filter(Boolean).map(s=>`<b>${esc(cap1(s))}</b>`);
  const nc=colNewFor(it,k),pick=[a[k]].concat(k==='primaryColor'&&a.altColor&&a.altColor!==a[k]?[a.altColor]:[]).filter(c=>c==='none'||COLORS[c]);
  // Claude's own name is one of the owner's colours (made for another kind, say: its listed pick is then only the nearest built-in): that one first
  const ow=a.own&&a.own[k]&&a.own[k].name?ownColFind(a.own[k].name):null,had=ow&&COLORS[ow]&&!pick.includes(ow)?ow:null;
  const tiles=(nc?[tile(NEW_COL,`<small class="cpd cpaid">New · exact</small>`)]:had?[tile(had,`<small class="cpd cpaid">Your color</small>`)]:[]).concat(pick.map((c,j)=>tile(c,`<small class="cpd cpaid">${j?'2nd choice':nc?'Closest you have':'Suggested'}</small>`)));
  // more than one colour named: one tap takes them all (offered while any field would change, the one open included)
  const all=said.length>1&&colAllDiff(it,a).length>0;
  return `<div class="cpask done"><div class="cpasktx"><b>Reads as ${said.length>1?said.slice(0,-1).join(', ')+' and '+said[said.length-1]:said[0]}</b>${cf&&k==='primaryColor'?`<small>${cap1(cf)} confidence on the main color.</small>`:''}${a.newColor?`<small>None of the listed colors quite fit: it reads as ${esc(a.newColor.name)}${a.newColor.why?`, ${esc(a.newColor.why)}`:''}.</small>`:''}</div>
${nc?`<small class="cpnewtx">${esc(cap1(nc.name))} isn’t one of your colors yet: pick it and it is added to the app (it then behaves like ${esc(colName(colBaseFor(nc.hex,it.type,k!=='primaryColor')))} in your outfits).</small>`:''}
<div class="cpgrid cpai">${tiles.join('')}</div>
<div class="cpaskbtns">${all?`<button type="button" class="cpaskbtn cpall" data-act="cpAskAllTap">${said.length===2?'Use both colors':`Use all ${said.length} colors`}</button>`:''}<button type="button" class="cpaskbtn ghost" data-act="cpAskTap">Ask again</button></div></div>`}
/* ---- the pattern picker (the same sheet, k 'pattern'): the field is a button with a small drawn swatch (patBtn, EP in the editor);
   the sheet puts the close-up beside a large drawing of the item in the pattern looked at (its colours, the pattern's tile), then
   every pattern the type allows, drawn. Ask Claude (the same request and answer as the colours, with freePattern) shows Claude's
   own name and description of the pattern (ownPattern); when the listed pattern doesn't name it fully (fits false) and nothing of
   that name exists, it is offered as a New chip drawn like Claude's listed pick; "Add … to your patterns and use it" adds it
   (addCustomPattern, synced: drawn and planned like that listed pattern, for this kind of item) and sets it. ---- */
const patChoices=it=>{const l=(PATS_BY[it.type]||['solid']).slice(),c=normPat(it.type,it.pattern);return l.includes(c)?l:[...l,c]};
/* the item as it would be drawn in pattern p: a reading belongs to its own pattern, so another pattern is drawn without it */
const patVar=(it,p)=>p===it.pattern?it:{...it,pattern:p,sett:undefined,stripes:undefined,patternSpec:undefined,weave:undefined,swatch:undefined,swSrc:undefined,texture:undefined};
const patTitle=p=>cap1(patName(p));
const patBtn=(src,ref,it)=>{const p=normPat(it.type,it.pattern);
  return `<button type="button" class="colbtn patbtn" data-k="pattern" data-act="colBtnTap" data-src="${src}" data-ref="${esc(String(ref))}" aria-haspopup="dialog" aria-label="Pattern: ${esc(patTitle(p))}"><span class="colchip patchip">${swatchSVG(patVar(it,p),true)}</span><span class="colnm">${esc(patTitle(p))}</span><svg class="colchev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>`};
const EP=(id,it)=>`<label class="colrow">Pattern ${patBtn('e',id,it)}</label>`;
const PAT_GROUPS=[[['solid'],'Plain'],[['pinstripe','chalk-stripe','stripe','fine-stripe'],'Stripes'],[['glen-check','windowpane','check','gingham','tattersall','tonal-check','houndstooth'],'Checks'],
  [['herringbone','birdseye','nailhead','sharkskin','twill','tweed','oxford','pinpoint','royal-oxford','end-on-end','chambray','dobby','woven','textured','fine-texture','knit','ribbed'],'Weaves'],[['polka-dot','paisley','foulard','camouflage','argyle','clock'],'Figures']];   // (a sock's ribbed knit, argyle and clock, 2026-11-17)
const patGroupOf=p=>{const b=patBase(p);const g=PAT_GROUPS.findIndex(([l])=>l.includes(b));return g<0?PAT_GROUPS.length:g};
function patNewFor(it){const a=it&&colAsk[it.id+'|p'],o=a&&a.ownPattern;if(!o||o.fits||!o.name||ownNameShort(o.name))return null;
  if(ownPatFind(o.name)||patNameTaken(o.name)||Object.values(PATS_BY).some(l=>l.some(p=>patName(p).toLowerCase()===o.name)))return null;
  return o}
const patNewBase=it=>{const a=colAsk[it.id+'|p'];const b=a&&a.pattern?patBase(a.pattern):'solid';return (PATS_BY[it.type]||[]).includes(b)?b:'solid'};
async function patAddNew(it,o){if(!o)throw new Error('Look it up again: its pattern was not kept.');const key=ownPatFind(o.name);
  if(!key){const g=['suit','blazer','pants'].includes(it.type)?['suit','blazer','pants']:[it.type],n=cap1(ownNameClean(o.name,24));
    const added=await addCustomPattern({name:n,desc:o.description||'',base:patNewBase(it),types:g});toast(`${n} added to your patterns.`);return added}
  return key}
/* without a photo the left side is the item drawn in the pattern being looked at (its shape: a tie, a jacket's panel), beside the large swatch */
function renderPatPick(keep){const el=$('#col-sheet'),it=colTarget();if(!el||!it)return;const {sel,cur,view}=colPick,y=el.scrollTop;
  const photo=it.photo||wardPic(it),pic=view==='draw'?null:view==='tex'?it.texture:photo,vs=cpViews(it,photo);
  const np=patNewFor(it),drawAs=p=>p===NEW_COL?patNewBase(it):p,name=p=>p===NEW_COL?cap1(np?np.name:''):patTitle(p);
  const tile=(p,extra='',k='')=>`<button type="button" class="cptile${p===sel?' sel':''}"${k?` data-k="${k}"`:''} data-c="${p}" data-act="cpTileTap" aria-pressed="${p===sel}"><span class="cpsw cppat">${swatchSVG(patVar(it,drawAs(p)),true,true)}${p===cur?'<i class="cpnow" aria-hidden="true">Now</i>':''}</span><span class="cpnm">${esc(name(p))}</span>${p===cur?'<span class="vh">, now</span>':''}${extra}</button>`;
  // the Look beta (look.js): its groups (heather with the plain ones, the knits together, a border with the figures), Suggested first, no
  // Ask Claude (Read with Claude is in the Look section), "+ New pattern or texture" at the end
  const L=lookOn(),PG=L?LOOK_PAT_GROUPS:PAT_GROUPS,pgOf=L?lookPatGroupOf:patGroupOf;
  const gs=[...PG.map(()=>[]),[]];for(const p of patChoices(it))gs[pgOf(p)].push(p);
  const groups=gs.map((l,g)=>l.length?`<h4 class="cph">${g<PG.length?PG[g][1]:'Other'}</h4><div class="cpgrid">${l.map(p=>tile(p,'','fam')).join('')}</div>`:'').join('');
  const what=view==='tex'?'Your close-up':'Your photo';
  const mine=patChoices(it).filter(p=>CUSTOM_PAT[p]),   // (as the colors: W2-14-02)
    ownH=L?`<h4 class="cph">Yours</h4>${mine.length?`<div class="cpgrid cnown">${mine.map(p=>tile(p)).join('')}</div>`:'<p class="cphelp lkyours">Patterns you add show here first. “+ New pattern” is at the end.</p>'}`
      :mine.length?`<h4 class="cph">Your patterns</h4><div class="cpgrid cnown">${mine.map(p=>tile(p)).join('')}<button type="button" class="cptile cpnewt" id="pn-open" data-act="pnOpenTap"><span class="cpsw" aria-hidden="true">+</span><span class="cpnm">New pattern or texture</span></button></div>`
      :`<h4 class="cph cpownh">Your patterns</h4><div class="cpgrid cnown cnslim"><button type="button" class="cpnewl" id="pn-open" data-act="pnOpenTap"><span aria-hidden="true">+</span> New pattern or texture</button></div>`;
  const sug=L?lookSugPats(it)||[]:[],sugH=sug.length?`<h4 class="cph">Suggested</h4><div class="cpgrid cpsug">${sug.map(([p,l])=>tile(p,`<small class="cpd cpaid">${esc(l)}</small>`)).join('')}</div>`:'',
    newH=L?`<h4 class="cph">New</h4><div class="cpgrid"><button type="button" class="cptile cpnewt" id="pn-open" data-act="lkNewPat"><span class="cpsw" aria-hidden="true">+</span><span class="cpnm">New pattern or texture</span></button></div>`:'';
  el.innerHTML=`<div class="cptop">${SW_GRAB}<div class="pick-head"><b id="col-title">Choose the pattern</b><button class="pick-x" data-act="cpCloseTap" aria-label="Close">×</button></div>
<div class="cpcmp"><figure class="cpph${pic?'':' cpfig'}">${pic?`<img src="${srcOk(pic)}" alt="${what}">`:`<div class="cpdraw">${itemThumb(patVar(it,drawAs(sel)))}</div>`}<figcaption>${pic?what:'As drawn'}</figcaption></figure><figure class="cpbig cppatbig"><div class="cpdraw">${itemThumb(patVar(it,drawAs(sel)),true,true)}</div><figcaption>${esc(name(sel))}</figcaption></figure></div>
${cpSeg(vs,view)}</div>
${L?'':patAskHtml(it,tile,name,np)}
<p class="cphelp">Tap a pattern to see it drawn in your item’s colors beside your ${pic?view==='tex'?'close-up':'photo':'item'}.</p>
${sugH}${ownH}${groups}${newH}
<div class="cpbar"><button type="button" class="pri" data-act="cpUseTap">${sel===NEW_COL?'Add '+esc(name(sel))+' to your patterns and use it':sel===cur?'Keep '+esc(name(sel)):'Use '+esc(name(sel))}</button></div>`;
  if(keep)el.scrollTop=y}
function patAskHtml(it,tile,name,np){const a=colAsk[it.id+'|p'];
  if(!it.texture&&!TEXTURE_TYPES.includes(it.type))return '';   // socks, pocket squares and the casual types have no close-up: no dead-end hint (as the colors, picker audit 2026-11-17 #2)
  if(!it.texture)return cpAskHint('name the pattern');
  if(!a){const cents=Math.max(1,Math.round(benchEstimate(1)*100)),on=readLive();
    return `<div class="cpask"><div class="cpasktx"><b>Not sure? Look it up</b><small>${on?`The close-up is read to name the pattern, even one the app doesn’t have yet. About ${cents}¢.`:aiOff('read')&&isConnected()?READ_OFF:NEED_CONN}</small></div><button type="button" class="cpaskbtn" data-act="cpAskTap"${on?'':' disabled'}>Look it up</button></div>`}
  if(a.busy)return `<div class="cpask"><span class="spin" aria-hidden="true"></span><div class="cpasktx"><b>Reading the close-up…</b><small>This takes a few seconds.</small></div></div>`;
  if(a.err)return `<div class="cpask"><div class="cpasktx"><b>No answer this time</b><small>${esc(a.err)}</small></div><button type="button" class="cpaskbtn" data-act="cpAskTap">Try again</button></div>`;
  const o=a.ownPattern,cf=a.conf&&a.conf.pattern,ch=patChoices(it);
  const pick=[a.pattern].concat(a.altPattern&&a.altPattern!==a.pattern?[a.altPattern]:[]).filter(p=>p&&ch.includes(p));
  const tiles=(np?[tile(NEW_COL,`<small class="cpd cpaid">New · its name</small>`)]:[]).concat(pick.map((p,j)=>tile(p,`<small class="cpd cpaid">${j?'2nd choice':np?'Closest you have':'Suggested'}</small>`)));
  return `<div class="cpask done"><div class="cpasktx"><b>Reads as ${esc(o?o.name:patName(a.pattern))}</b>${o&&o.description?`<small>${esc(o.description)}</small>`:''}${cf?`<small>${cap1(cf)} confidence.</small>`:''}</div>
${np?`<small class="cpnewtx">${esc(cap1(np.name))} isn’t one of your patterns yet: pick it and it is added to the app (drawn and planned like ${esc(patName(patNewBase(it)))}; your close-up shows the real thing).</small>`:''}
<div class="cpgrid cpai">${tiles.join('')}</div>
<div class="cpaskbtns"><button type="button" class="cpaskbtn ghost" data-act="cpAskTap">Ask again</button></div></div>`}
/* Settings → Your colours & patterns: the sheet with no item, a "For" choice in its place */
function openCustomNew(kind){const t=kind==='pattern'?'suit':'tie';
  colPick={src:'s',ref:null,k:kind==='pattern'?'pattern':'primaryColor',fake:{id:'_cn',type:t,primaryColor:CN_SAMPLE[t],pattern:'solid'},cur:'none',sel:'none',view:'draw'};
  $('#col-sheet').classList.add('on');$('#col-backdrop').classList.add('on');colSwipe();kind==='pattern'?openPatNew({from:'settings'}):openColNew({from:'settings',hex:'#7a3b47'})}
/* (the phone's Back with this sheet up closes only the sheet: its backOver, near closeColPick, asked before the pages' own Back) */
// (run order, tests/runorder.test.js: this file imports ui.js, so ui.js's two capture listeners (the close-up, the layers' Tab and Escape) come
// first and may stop the key; kit.js's listener is a bubbling one, so it hears a key after this capture listener whatever their order)
window.addEventListener('keydown',e=>{if(!colPick)return;if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(colPick.newc)colNewBack();else closeColPick()}
  else if(e.key==='ArrowLeft'||e.key==='ArrowRight')e.stopImmediatePropagation()},true);

/* ---- what the markup's controls do (act.js: data-act names a handler; el is the control, ev the event). The color and pattern
   buttons of the Add card and the item sheet, the sheet's tiles, views, Use, Ask Claude, × ---- */
function colBtnTap(el){openColPick(el.dataset.src,el.dataset.ref,el.dataset.k)}
function cpViewTap(el){colPickView(el.dataset.v)}
function cpTileTap(el){colPickSel(el.dataset.c)}
function cpCloseTap(){closeColPick()}
function cpUseTap(){useColPick()}
function cpPicsTap(){cpGoPics()}
function cpAskTap(){colAskRun()}
function cpAskAllTap(){colAskUseAll()}
/* index.html's (act.js): the color sheet's backdrop */
function colBackdropTap(){closeColPick()}
/* the tests' access point (tests/hook.js): the names only the tests use; the app never reads HOOK */
globalThis.HOOK={__proto__:globalThis.HOOK||null,colAsk,colAskImgs,colChoices,colFamily,colFieldLabel,colPickView,cpAskHint,get colPick(){return colPick},set colPick(v){colPick=v},closeColPick,colPickSel,colTarget,patChoices,patVar,renderColPick,useColPick,colRows,colShows,openColPick,openCustomNew};
export {lookShadeOk,colPick,colFamily,colHas,SOCK_THIRD,colShows,colFieldLabel,colTidy,colRows,colTarget,colChoices,accDel,colNear,openColPick,closeColPick,SW_GRAB,colPickSel,colPickView,useColPick,renderColPick,colAsk,colAskImgs,NEW_COL,cpAskHint,patChoices,patVar,patBtn,EP,cnHex,cnFromHsv,cnDrawn,cnLeft,openColNew,openPatNew,openCustomNew,cnName,colNewAdd,rd,rdLast,RD_LOOKUPS,rdOff,rdCost,rdCostLine,rdEditorBtn,rdAddBtn,rdStart,rdRetake,rdRun,rdColOf,rdOpen,rdClose,rdAccOf,rdRender,rdUndoAll,rdDoneHtml,openColForm,openPatForm,custNewTap,accDelTap,accAddTap,accSet,cpSwipe};
acts({colBtnTap,cpViewTap,cpTileTap,cpCloseTap,cpUseTap,cpPicsTap,cpAskTap,cpAskAllTap,colBackdropTap,custNewTap,accDelTap,accAddTap});
