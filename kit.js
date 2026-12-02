/* Daily Wardrobe: getting started (2026-11-14, the owner's ask after the audit's new-user walkthrough). Loaded before setup.js (the restructure S3f, 2026-11-26: setup.js draws its Home Screen step and its last step from this file).
   - the quick tour: four short cards on the score, the close-up, Shade and patterns (tourOpen); shown once to a new user between the
     setup and the first Add, offered on the setup's last step, on Today's first-outfit checklist and in Settings → About
   - the close-up guide: how to take a good close-up, with white paper along one edge (kitCloseupGuide), from the Add card's close-up step
     and the item sheet's photo tools
   - Undo after Confirm on Add (kitSaved, called by app.js save): the item comes out of the wardrobe and its card goes back on Add
   - Duplicate on the item sheet (kitDuplicate): a second identical piece, opened for any difference
   - import from a spreadsheet (kitImportOpen): CSV or rows pasted from Excel or Google Sheets, a template to fill in, a preview before
     anything is saved, each row saved as an item added by hand would be (app.js save), with Undo
   - a sample wardrobe to try the app with (kitSampleLoad): 22 pieces marked sample, a note on Today while they are there, removed in one tap */

/* ---- one sheet for the tour and the guide: cards with a picture, Back and Next, the last one closes it ---- */
import {$,COLORS,KIT_TOUR,METAL_TYPES,SEASON_TYPES,accentsOf,askPersist,dayRecs,hasPat,homeAndroid,homeBrowser,homeIOS,homeNeeded,homeStandalone,isConnected,itemFields,items,myInviteLink,nextStamp,nowMs,setWardrobe,watchOpts,wearsJacket,wearsTie} from './core.js';
import {layerInert} from './ui.js';
import {backBorrow,backOn,backPush,backReturn} from './back.js';
import {closeSettings,openSettings,todayDirty} from './settings.js';
import {toast} from './toast.js';
import {dbMark,dbRetry,put,queue,storeFailure,txFail} from './app.js';
import {planDirty} from './today-plan.js';
import './draw.js';
import './nav.js';
import './days.js';
import {acts} from './act.js';
/** @type {{cards: any[], at: number, then: any, from?: any, hist?: any, [k: string]: any}} */
let kit=null;   // {cards, at, then}
function kitEl(){let e=$('#kitsheet');if(!e){e=document.createElement('div');e.id='kitsheet';e.setAttribute('role','dialog');e.setAttribute('aria-modal','true');e.setAttribute('aria-labelledby','kit-title');document.body.appendChild(e)}return e}
function kitInert(on){for(const el of /** @type {NodeListOf<HTMLElement>} */(document.querySelectorAll('body>header,main,body>nav')))el.inert=on;if(!on)layerInert()}
/* the phone's Back closes the sheet (fix round 2, 2026-11-15: it left the app from the tour and the Home Screen sheet, and closed Add
   under the import sheet): the sheet takes a history entry (back.js kind 'kit'), or borrows Add's (kitHist keeps whose it was) */
function kitHist(){if(kit&&kit.hist===undefined)kit.hist=backBorrow('kit')}
/* the setters other files call to assign these lets (restructure S1a, 2026-11-25): once files import each other an imported binding is read-only */
function setKit(v){kit=v}
/* the notice board (bus.js): the sockets and hooks below */
import {serve,runHooks,register} from './bus.js';
/* (A7) add.js first: kit.js now runs before start.js (start.js -> weather.js -> setup.js -> account.js -> kit.js), so it is the one that
   enters the Add group, and through add.js, as start.js does (add-keep.js's import of add.js stays a cycle's way back: load contract rule 1) */
import {multiMsg,renderAdd} from './add.js';
import {savedTitle} from './add-save.js';
import {addKeep,addRevive} from './add-keep.js';
import {wardSaveFields} from './fields.js';
import {openItem} from './item-view.js';
import './today.js';
import {saveFailed} from './safety.js';
import {dressNewItem} from './dress.js';
import {scheduleSync} from './sync.js';
import {setupShown} from './setup.js';
import {acctRole} from './who.js';
import {downloadBackup} from './backupfile.js';
/* (R2c) the spreadsheet import and the sample wardrobe are their own files, imported last (after the Add group's entry above), re-exported below */
import {KIT_YIELD,kitUserEdit,kitShareFilter,kitSentStamp,kitShareDone,kitNoMine,kitEdited,KIT_MINE_CUT,kitSampleMigrate,kitSampleSig,kitSampling,kitSampleLoad,kitSampleRemove,kitSdNew,kitSends,kitSampleTag,kitSampleNote,kitSampleBanner,kitStartRow,setKitNoMine} from './kit-sample.js';
import {kitBs,kitImpBusy,kitBsAway,kitType,kitRead,KIT_TEMPLATE,kitTemplate,kitImp,KIT_IMP_LAST,KIT_IMP_UNDO_MS,kitLastImp,kitImportOpen,kitImportFile,kitDupMark,kitImportText,kitImportGo,kitFixOldImports,kitUnimport} from './kit-import.js';
backOn('kit',()=>{if(kit)kitClose(true)});
/** @param {*} cards @param {*} [then] */ function kitOpen(cards,then){const prev=kit?kit.hist:undefined;kit={cards,at:0,then:then||null,from:document.activeElement};if(prev!==undefined)kit.hist=prev;kitBs(false);kitDraw();kitEl().classList.add('on');kitInert(true);kitHist();
  const t=$('#kit-next');if(t)t.focus({preventScroll:true})}
/* fromBack: the phone's Back did it (its entry is gone already) */
function kitClose(fromBack){if(kitImpBusy){if(fromBack)backPush('kit');return}   // (the import is being written: a moment, then the sheet closes itself; Back keeps it, with its entry made again)
  const e=$('#kitsheet');if(e){const bs=e.classList.contains('kbs');e.classList.remove('on');if(bs)kitBsAway(e);else e.innerHTML=''}const k=kit;kit=null;kitInert(false);
  if(k&&k.hist!==undefined)backReturn('kit',k.hist,fromBack);   // the entry goes, or back to Add; after Back, Add gets a new one
  if(k&&k.cards===TOUR_CARDS){try{localStorage.setItem(KIT_TOUR,'1')}catch{}}
  if(k&&k.then)k.then();else if(k&&k.from&&k.from.isConnected)try{k.from.focus({preventScroll:true})}catch{}}
/* a tap on Next or Back within KIT_TAP_MS of the last one is the second tap of a double tap (fix round 3, W2-14-06: a double tap skipped
   the close-up card, a second one closed the tour); keys and taps from code are not held back */
const KIT_TAP_MS=350;
function kitGo(n){if(!kit)return;const ev=/** @type {MouseEvent} */(window.event),tap=!!(ev&&ev.isTrusted&&ev.type==='click'&&ev.detail>0),now=performance.now();
  if(tap){if(now-(kit.tapAt||-1e9)<KIT_TAP_MS)return;kit.tapAt=now}
  const at=kit.at+n;if(at>=kit.cards.length)return kitClose();if(at<0)return;kit.at=at;kitDraw();const t=$('#kit-next');if(t)t.focus({preventScroll:true})}
function kitDraw(){if(!kit)return;const c=kit.cards[kit.at],n=kit.cards.length,last=kit.at===n-1;
  kitEl().innerHTML=`<div class="kit-head"><div><h2 id="kit-title">${c.title}</h2>${n>1?`<small>${kit.at+1} of ${n}</small>`:''}</div><button type="button" class="kit-x" data-act="kitShut" aria-label="Close">✕</button></div>
${n>1?`<div class="su-prog kit-prog" aria-hidden="true">${kit.cards.map((x,i)=>`<i class="${i<=kit.at?'on':''}"></i>`).join('')}</div>`:''}
<div class="kit-body" data-card="${c.key}">${kit.lead&&!kit.at?`<p class="kit-lead">${kit.lead}</p>`:''}<div class="kit-pic" aria-hidden="true">${c.pic()}</div>${c.body}</div>
<div class="kit-bar">${kit.at?`<button type="button" id="kit-back" data-act="kitBackTap">Back</button>`:''}<button type="button" class="pri" id="kit-next" data-act="kitNextTap">${last?(kit.lastLabel||c.last||'Got it'):'Next'}</button></div>`}
/* the sheet's controls (act.js): ✕ and Cancel, Back and Next (kitGo reads the tap from window.event, which is the click here too), and
   the tour's and the paper tip's link to the close-up guide */
function kitShut(){kitClose()}
function kitBackTap(){kitGo(-1)}
function kitNextTap(){kitGo(1)}
function kitGuideTap(){kitClose();kitCloseupGuide()}
// ← → step the cards only: not in the import (no cards: → closed it and lost the pasted rows) nor while typing in a field (re-audit 2026-11-15)
// (a bubbling listener: ui.js's and colpick.js's capture listeners on window hear a key first and may stop it; tests/runorder.test.js)
addEventListener('keydown',e=>{if(!kit)return;if(e.key==='Escape'){e.preventDefault();kitClose();return}
  if(!kit.cards.length||(e.target&&/** @type {Element} */(e.target).closest&&/** @type {Element} */(e.target).closest('input,textarea,select,[contenteditable]')))return;
  if(e.key==='ArrowRight')kitGo(1);else if(e.key==='ArrowLeft')kitGo(-1)});

/* the pictures: drawn, in the app's own colours (no photos to download) */
/* the tour speaks of what this person wears (audit 2026-11-15: ties and suits to someone who wears neither) */
const kitWears=k=>k==='tie'?wearsTie():wearsJacket();
/* Today's score card: six dials, 0 to 100, green, amber or red as on Today (scorecard.js dialTone), and one dial's reason (audit
   2026-12-01, D1-4-03 / D1-9-05: the card drew a single "96 Excellent" score Today no longer has) */
const KP_DIALS=/** @type {[string,number][]} */([['Harmony',88],['Texture',82],['Freshness',100],['Variety',68],['Occasion',95],['Interest',84]]);
const kitScorePic=()=>`<svg viewBox="0 0 300 150"><rect x="20" y="16" width="260" height="78" rx="14" class="kp-card"/>${KP_DIALS.map(([n,v],k)=>{const x=(41.7+43.3*k).toFixed(1);
  return `<circle cx="${x}" cy="46" r="15" class="kp-dt"/><circle cx="${x}" cy="46" r="15" pathLength="100" stroke-dasharray="${v} 100" transform="rotate(-90 ${x} 46)" class="kp-da ${v>=80?'kp-dg':'kp-do'}"/><text x="${x}" y="50" class="kp-dn">${v}</text><text x="${x}" y="82" class="kp-dl">${n}</text>`}).join('')}
<rect x="20" y="104" width="260" height="38" rx="10" class="kp-card"/><text x="34" y="128" class="kp-s">Variety</text><text x="84" y="128" class="kp-t2">The same ${kitWears('tie')?'tie':'shirt'} color as yesterday</text></svg>`;
const kitClothPic=(paper=true,box=true)=>`<svg viewBox="0 0 200 260"><defs><pattern id="kp-weave" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#3b4256"/><path d="M0 8L8 0M-2 2L2 -2M6 10L10 6" stroke="#4b5370" stroke-width="1.6"/></pattern></defs>
<rect x="10" y="10" width="180" height="240" rx="12" fill="url(#kp-weave)"/>${paper?`<path d="M10 204 H190 V238 A12 12 0 0 1 178 250 H22 A12 12 0 0 1 10 238 Z" fill="#f4f3ef"/>`:''}
${box?`<rect x="37" y="46" width="126" height="148" rx="3" fill="none" stroke="#efb446" stroke-width="2.4" stroke-dasharray="7 5"/>`:''}</svg>`;
const kitShadePic=()=>{const s=['#2c3d66','#253558','#1f2d4a','#19253d','#131c30'];return `<svg viewBox="0 0 300 120">${s.map((c,i)=>`<rect x="${22+i*52}" y="${i===2?18:26}" width="${i===2?50:44}" height="${i===2?60:44}" rx="9" fill="${c}"${i===2?' class="kp-sel"':''}/>`).join('')}
<text x="47" y="104" class="kp-s" text-anchor="middle">lighter</text><text x="150" y="104" class="kp-t2" text-anchor="middle">as tagged</text><text x="253" y="104" class="kp-s" text-anchor="middle">darker</text></svg>`};
const kitPatternPic=()=>`<svg viewBox="0 0 300 150"><defs><pattern id="kp-gen" width="14" height="14" patternUnits="userSpaceOnUse"><rect width="14" height="14" fill="#2a3047"/><rect x="6" width="2" height="14" fill="#8d93a8"/></pattern>
<pattern id="kp-read" width="22" height="22" patternUnits="userSpaceOnUse"><rect width="22" height="22" fill="#2b2733"/><rect x="5" width="1.2" height="22" fill="#9a8fa6"/><rect x="15" width="1.2" height="22" fill="#7d4a59"/></pattern></defs>
<rect x="22" y="14" width="116" height="100" rx="12" fill="url(#kp-gen)"/><rect x="162" y="14" width="116" height="100" rx="12" fill="url(#kp-read)"/>
<text x="80" y="136" class="kp-s" text-anchor="middle">generic pinstripe</text><text x="220" y="136" class="kp-t2" text-anchor="middle">read from your cloth</text></svg>`;

/* ---- the quick tour ---- */
const TOUR_CARDS=[
  {key:'score',title:'The score',pic:kitScorePic,get body(){return `<p>Every outfit gets six dials from 0 to 100: Harmony, Texture, Freshness, Variety, Occasion and Interest. Green is good, amber is fair, red is low.</p><p>A dial turns red with a ! for a real mistake you can put right: shoes that don't suit the ${kitWears('jacket')?'suit':'pants'}, or socks lighter than the pants.</p><p class="kit-tip">Tap the dials on Today to see why, and the swaps that would rank higher.</p>`}},
  {key:'closeup',title:'The close-up',pic:()=>kitClothPic(true,false),body:`<p>After the photo of the whole piece, take one close-up of the cloth: hold the phone close so the weave fills the screen.</p><p>It gives the true color and the real size of the pattern. A sheet of plain white paper along one edge lets the app correct for the light: tap the paper on the camera screen before you take the picture.</p><p><button type="button" class="linkbtn" data-act="kitGuideTap">How to take a good close-up</button></p>`},
  {key:'shade',title:'Shade',pic:kitShadePic,body:`<p>If a piece is drawn lighter or darker than the real thing, Shade nudges it, up to six steps either way.</p><p><b>Match close-up</b> sets it from your close-up for you.</p><p class="kit-tip">Shade changes only the drawing. The color the planner matches stays the one you tagged.</p>`},
  {key:'patterns',title:'Patterns',pic:kitPatternPic,body:`<p>Stripes, checks and weaves are read too.</p><p>With a close-up the app measures the stripes' widths and colors, so the drawing and the outfit pictures show your cloth, not a generic one.</p><p class="kit-tip">If a reading looks wrong, tap <b>Use the simple pattern</b> on the card, or <b>Read pattern from photo</b> on the item later.</p>`}];
/* then: what happens after the last card (the setup's "Add my first item" goes on to Add) */
/* lastLabel: the setup's "Add my first item" opens the tour first; its first card says so (fix round 3, W2-14-07: the button promised Add
   and a tour came up) */
function tourOpen(then,lastLabel){kitOpen(TOUR_CARDS,then);if(lastLabel){kit.lastLabel=lastLabel;kit.lead=`First, four quick cards about how the app works. Then you add your first item (✕ skips straight there).`;kitDraw()}}
/* Settings → About's "Take the tour" and "Add to Home Screen": closing the sheet goes back to About, not to Today (audit 2026-11-15) */
function tourAgain(){closeSettings();tourOpen(()=>openSettings('about'))}
function homeAgain(){closeSettings();kitOpen([HOME_CARD],()=>openSettings('about'))}

/* ---- the close-up guide ---- */
const GUIDE_CARD={key:'guide',title:'A good close-up',pic:()=>kitClothPic(true,true),last:'Got it',body:`<ol class="kit-list">
<li><b>Fill the screen with cloth.</b> Hold the phone a hand's width away, straight down, so the weave is sharp.</li>
<li><b>Lay plain white paper along one edge</b>, about a fifth of the picture, on the cloth or right beside it. Keep it out of the middle: the middle (dashed) is where the color is measured.</li>
<li><b>Same light on both.</b> Daylight or room light; no flash, no patch of sun, no shadow of your phone across the paper.</li>
<li><b>Tap the paper on the camera screen</b> before you take the picture. The phone sets its exposure there, so the paper comes out white instead of glowing, and the app can read the light from it.</li></ol>
<p class="kit-tip">No paper? It still works: the color is then corrected like the main photo, and lightness counts for less.</p>`};
function kitCloseupGuide(){kitOpen([GUIDE_CARD])}
/* the short white-paper tip (photo-wb-mockups variant B's words), opened from the drawing beside the item sheet's close-up hint (paperTip) */
const PAPER_CARD={key:'paper',title:'White paper, true colors',pic:()=>kitClothPic(true,true),last:'Got it',body:`<p>Lay a sheet of plain white paper along one edge of the cloth, about a fifth of the picture.</p>
<p>Tap the paper on the camera screen, then take the picture. The app reads the light from the paper, so the color comes out true, even under warm lamps.</p>
<p><button type="button" class="linkbtn" data-act="kitGuideTap">Tips for a good close-up</button></p>`};

/* ---- Undo after Confirm (app.js save calls this for each card saved) ----
   Cards saved within a moment of each other (Save all, an import) are one Undo. Undo takes the items out (a tombstone each, as Delete
   does) and puts their cards back on Add, in their places */
let kitBatch=null,kitQuiet=false;
const KIT_UNDO_MS=8000;
/** @param {*} it @param {*} q @param {*} i @param {*} copies */ function kitSaved(it,q,i,copies){if(kitQuiet)return;const now=Date.now(),more=(copies||[]).map(c=>c.id);
  if(!kitBatch||now-kitBatch.at>1500)kitBatch={its:[],qs:[],at:now};kitBatch.its.push(it.id,...more);kitBatch.qs.push({q,i});kitBatch.at=now;const b=kitBatch,n=b.its.length;
  // one card with copies (add-more.js qtyRow): "Saved 3: White."
  const t=savedTitle(it);   // "Saved: Grey suit." (it said "Saved: Grey.": add-save.js)
  toast(n===1?`Saved: ${t}.`:b.qs.length===1?`Saved ${n}: ${t}.`:`Saved ${n} items.`,KIT_UNDO_MS,{label:'Undo',fn:()=>kitUnsave(b)})}
async function kitUnsave(b){if(!b)return;
  if(b.its.length>30)toast(`Taking out ${b.its.length} items…`,15000);   // (an import's Undo: said at once, done in one go)
  // the cards go back on Add and are kept (add-keep.js addKeep) BEFORE the items are deleted: deleted first, a kill within the keep's timer
  // lost the item from both (audit 2026-11-15 re-run); a kill between the two leaves the items, and the kept cards of saved items are dropped
  const back=[];for(const {q,i} of b.qs.slice().reverse()){if(!q||queue.includes(q))continue;delete q.busy;queue.splice(Math.min(i,queue.length),0,q);back.push(q)}
  for(const q of back)if(!q.raw)await addRevive(q);   // its canvases, let go when it was saved (add-save.js saveCard): the swatch box and the close-up's reading come back (CR-1-03)
  if(back.length)await addKeep();
  try{await kitDelMany(b.its,b.olds||[])}catch(e){for(const q of back){const k=queue.indexOf(q);if(k>=0)queue.splice(k,1)}if(back.length)addKeep();throw e}
  if(kitBatch===b)kitBatch=null;planDirty();todayDirty();if(b.qs.length)multiMsg('');   // ("Saved 5 items to your wardrobe." stayed over the cards Undo brought back)
  if(b.qs.length&&$('#add')&&!$('#add').hidden)renderAdd();else if($('#wardrobe')&&!$('#wardrobe').hidden)runHooks('wardrobe-changed');
  const ol=(b.olds||[]).length;   // (b.olds: pieces an import updated, put back as they were)
  // (b.kept: an import's pieces changed since, on this phone or another, which its Undo left: kit-import.js kitImpUndo, D1-6-05)
  if(b.kept){const n=b.its.length,k=b.kept;toast(`Undone: ${[n?`${n} item${n===1?'':'s'} taken out`:'',ol?`${ol} piece${ol===1?'':'s'} as ${ol===1?'it was':'they were'}`:''].filter(Boolean).join(', ')}. ${k===1?'The one changed since stays.':`The ${k} changed since stay.`}`,4000);return}
  toast(ol?`Undone: ${b.its.length?`${b.its.length} item${b.its.length===1?'':'s'} taken out, `:''}${ol} piece${ol===1?'':'s'} as ${ol===1?'it was':'they were'}.`:b.its.length===1?'Undone: the item is back on Add.':`Undone: ${b.its.length} items taken out.`,3000)}

/* ---- many items at once (the import, the sample, their Undo and removal), each in ONE transaction (2026-11-15, the new-user audit:
   saved or deleted one by one, a double tap ran the loop twice, iOS killing Safari part-way left part of an import or a sample, and
   500 rows took 18 s). The items, their tombstones and any day records go together: all of it is stored, or none. ---- */
const kitTx=(stores,f)=>dbRetry('readwrite',d=>new Promise((ok,no)=>{const t=d.transaction(stores,'readwrite');t.onerror=t.onabort=txFail(t,no,'readwrite');
  try{f(t)}catch(e){try{t.abort()}catch{}no(dbMark(e,'readwrite'));return}t.oncomplete=()=>ok()}));   // (a write that throws part-way stores none of it)
function kitTombs(t,ids,now){if(!ids.length)return;const m=t.objectStore('meta'),q=m.get('tombstones');
  q.onsuccess=()=>{const v={...(q.result&&q.result.v||{})};for(const id of ids)v[id]=Math.max(v[id]||0,now);m.put({k:'tombstones',v})}}
/* a failed write is said, as Confirm says it (add-save.js save) */
function kitFail(e){console.warn('save failed',e);if(storeFailure(e))saveFailed(e);else toast('Couldn’t save: '+String(e&&e.message||e).replace(/\.$/,'')+'. Try again.',7000)}
/* an item made from a card with no photo, as add-save.js saveCard makes one (a hand-added card: the fields it keeps for each type) */
function kitItem(c){const f=hasPat(c.type),it={id:c.id||crypto.randomUUID(),type:c.type,primaryColor:c.primaryColor,secondaryColor:c.secondaryColor||null,tertiaryColor:c.tertiaryColor||null,pattern:f?c.pattern||'solid':'solid',added:nowMs()};
  {const a=accentsOf(c);if(a.length)it.accents=a}   // an import's "Also has" colours
  // socks (2026-11-17): a plain sock's second colour is its toe cap, as a spreadsheet and the sample have always meant it; a patterned
  // sock's is its pattern's (a card set by hand on Add already has toeColor)
  if(c.type==='socks'){if(c.toeColor!==undefined)it.toeColor=c.toeColor&&COLORS[c.toeColor]?c.toeColor:'none';else{const plain=it.pattern==='solid';it.toeColor=plain&&it.secondaryColor&&COLORS[it.secondaryColor]?it.secondaryColor:'none';if(plain){it.secondaryColor=null;it.tertiaryColor=null}}}
  if(METAL_TYPES.includes(c.type))it.metal=c.metal||'silver';
  if(c.type==='shirt')it.cuff=c.cuff==='french'?'french':'button';
  if(c.type==='suit')it.vest=c.vest==='yes'?'yes':'no';
  if(SEASON_TYPES.includes(c.type)&&c.season&&c.season!=='all')it.season=c.season;
  if(c.type==='shoes'||c.type==='belt')it.leather=c.leather||'calf';
  if(c.type==='pants'&&(c.trouserKind==='chinos'||c.trouserKind==='jeans'||c.trouserKind==='cargo'))it.trouserKind=c.trouserKind;
  if(c.type==='shoes'&&c.shoeStyle&&c.shoeStyle!=='oxford')it.shoeStyle=c.shoeStyle;
  if(c.type==='watch'){const wo=watchOpts(c);Object.assign(it,{dial:wo.dial,band:wo.band,bezel:wo.bezel,watchStyle:wo.style})}
  wardSaveFields(c,it);   // name, brand, material, notes (wardrobe.js)
  if(c.sample)it.sample=true;return it}
/* store new items, and changed ones (upd: the import's updates) in the same transaction (false, said, when storage refused them: nothing was
   stored); an updated piece is stamped as put() stamps an edit (core.js itemFields against the stored copy: only the fields the import changed
   get the new stamp, so they merge field by field with another phone's edits) */
async function kitStore(list,prog,upd){upd=upd||[];if(!list.length&&!upd.length)return true;const now=nowMs();let k=0;
  try{await kitTx(['items'],t=>{const s=t.objectStore('items');for(const it of list){it.updated=now;const r=s.put(it);if(prog)r.onsuccess=()=>prog(++k,list.length)}
    for(const it of upd){it.updated=nextStamp(stamp(it));const g=s.get(it.id);g.onsuccess=()=>{itemFields(it,g.result);s.put(it)}}})}catch(e){kitFail(e);return false}
  items.push(...list);for(const it of upd){const j=items.findIndex(x=>x.id===it.id);if(j>=0)items[j]=it}planDirty();todayDirty();if(list.length)dressNewItem();
  scheduleSync();askPersist();return true}
/* delete items (each with a tombstone, as Delete does), with changed items (put) and day records (days) in the same transaction */
async function kitDelMany(ids,put=[],days=[]){ids=[...new Set(ids)];const now=nowMs(),gone=new Set(ids);
  await kitTx(['items','meta','days'],t=>{const s=t.objectStore('items');for(const id of ids)s.delete(id);for(const it of put){it.updated=now;s.put(it)}
    const d=t.objectStore('days');for(const r of days){if(r.updated!==KIT_YIELD)r.updated=now;delete r.lockOnly;delete r.base;d.put(r)}kitTombs(t,ids,now)});   // (KIT_YIELD: a sample-only day keeps its stamp of 1, kitSampleRemove)
  setWardrobe({items:items.filter(x=>!gone.has(x.id))});for(const it of put){const k=items.findIndex(x=>x.id===it.id);if(k>=0)items[k]=it}
  for(const r of days)dayRecs[r.date]=r;planDirty();todayDirty();scheduleSync()}

/* ---- Duplicate (the item sheet): the same piece again, with a new id and no history, opened for any difference ---- */
const KIT_NO_COPY=['id','added','updated','paused','order','arrives','away','cleaned','cleans','sample','sampleMine'];
/** @param {*} id */ async function kitDuplicate(id){const it=items.find(x=>x.id===id);if(!it)return;const c=JSON.parse(JSON.stringify(it));for(const k of KIT_NO_COPY)delete c[k];
  c.id=crypto.randomUUID();c.added=nowMs();await put(c);items.push(c);planDirty();todayDirty();
  if($('#wardrobe')&&!$('#wardrobe').hidden)runHooks('wardrobe-changed');
  openItem(c.id);toast('Duplicated. Change anything that differs, like its name.',3500)}


let homeEvt=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();homeEvt=e;homeSync()});
addEventListener('appinstalled',()=>{homeEvt=null;homeSync();toast('Installed. Open Daily Wardrobe from its new icon.')});
/* the Install button where the browser offers it, the menu steps where it doesn't (updated in place: the offer can come after the step is drawn) */
function homeSync(){const can=!!homeEvt;/** @type {NodeListOf<HTMLElement>} */(document.querySelectorAll('.home-install')).forEach(b=>b.hidden=!can);/** @type {NodeListOf<HTMLElement>} */(document.querySelectorAll('.home-manual')).forEach(m=>m.hidden=can)}
async function homeInstall(){const e=homeEvt;if(!e)return homeSync();homeEvt=null;   // (the browser's offer can be used once)
  try{await e.prompt();const r=await e.userChoice;if(r&&r.outcome==='accepted'){toast('Installing… open Daily Wardrobe from its new icon.')}}catch(_){}
  homeSync()}
const homeIPad=()=>/iPad/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
/* the first step, per browser: Chrome's Share is at the right end of its address bar (in its ⋯ menu when not); Firefox's and Edge's are in their menu */
function homeShareStep(pad){const b=homeBrowser();
  if(b==='Chrome')return '<li><span class="home-n">1</span><span>Tap Share '+HOME_SHARE+' at the right end of Chrome\'s address bar.<small>Not there? Tap <b>⋯</b>, then <b>Share</b>.</small></span></li>';
  if(b!=='Safari')return '<li><span class="home-n">1</span><span>Open '+b+'\'s menu and tap <b>Share</b> '+HOME_SHARE+'.</span></li>';
  return pad?'<li><span class="home-n">1</span><span>Tap Share '+HOME_SHARE+' at the top right of Safari.</span></li>'
    :'<li><span class="home-n">1</span><span>Tap <b>⋯</b> at the bottom right of Safari, then <b>Share</b> '+HOME_SHARE+'.<small>If you see Share '+HOME_SHARE+' there instead, tap it.</small></span></li>'}
const HOME_SHARE='<svg viewBox="0 0 24 24" class="home-ico" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M7 10H5v11h14V10h-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
const HOME_DL='<svg viewBox="0 0 24 24" class="home-ico" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const HOME_ADD='<svg viewBox="0 0 24 24" class="home-ico" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
/* the picture: the phone's screen with the app's own icon (icon-192.png) on it */
const homePic=()=>'<svg viewBox="0 0 120 160" class="home-pic" aria-hidden="true"><rect x="22" y="6" width="76" height="148" rx="14" class="hp-phone"/><rect x="28" y="20" width="64" height="120" rx="4" class="hp-screen"/>'+
  [[34,30],[52,30],[70,30],[34,50],[52,50],[70,50],[34,70]].map(([x,y],i)=>i===6?'<clipPath id="hp-clip"><rect x="'+x+'" y="'+y+'" width="14" height="14" rx="3.5"/></clipPath><image href="icon-192.png" x="'+x+'" y="'+y+'" width="14" height="14" clip-path="url(#hp-clip)"/>':'<rect x="'+x+'" y="'+y+'" width="14" height="14" rx="3.5" class="hp-icon"/>').join('')+
  '<text x="41" y="94" class="hp-label">Wardrobe</text></svg>';
function homeStepsAndroid(inSetup){
  return '<div class="home-wrap">'+homePic()+'<p class="su-lead home-lead">Install Daily Wardrobe on your phone: it gets its own icon and opens full screen like an app, straight to today\'s outfit.</p>'+
    '<p class="home-cta"><button type="button" class="pri home-install"'+(homeEvt?'':' hidden')+' data-act="homeInstallTap">'+HOME_DL+' Install the app</button></p>'+
    '<div class="home-manual"'+(homeEvt?' hidden':'')+'><ol class="home-steps"><li><span class="home-n">1</span><span>Tap the menu <b>⋮</b> at the top right of your browser.</span></li>'+
    '<li><span class="home-n">2</span><span>Tap <b>Install app</b> or <b>Add to Home screen</b>.</span></li>'+
    '<li><span class="home-n">3</span><span>Tap <b>Install</b>, then open Daily Wardrobe from its new icon.</span></li></ol></div>'+
    (inSetup?'<p class="su-note home-note">Everything you set up here comes with it.</p><p class="su-help">Or tap Next to carry on here.</p>':'')+'</div>'}
/* (audit 2026-11-15, H12) the one explanation of the Home Screen app on an iPhone: the setup's step, About's button and the sheet a tester
   gets after connecting from a link (account.js homeScreenGuide) all show this. iOS 26's Safari shows ⋯ at the bottom (Share is in its
   menu); the Home Screen app keeps its own storage and starts unconnected, so a tester copies the invitation link here to paste there */
const homeTester=()=>acctRole()==='tester'&&!!myInviteLink();
const homeCopyBtn=()=>'<p class="home-cta"><button type="button" class="pri home-copy" data-act="homeCopyTap">Copy my invitation link</button></p><input type="text" class="home-mylink" readonly hidden aria-label="Your invitation link">';
async function homeCopy(){const l=myInviteLink();if(!l)return false;
  try{await navigator.clipboard.writeText(l);toast('Your invitation link is copied. Paste it in the Home Screen app.',4500);return true}
  catch{/** @type {NodeListOf<HTMLInputElement>} */(document.querySelectorAll('.home-mylink')).forEach(f=>{f.hidden=false;f.value=l;f.select()});toast('Copy the link shown under the button.',5000);return false}}
function homeNote(){const conn=isConnected(),b=homeBrowser();
  if(homeTester())return '<p class="su-note home-note"><b>'+b+' is connected already.</b> The Home Screen app keeps its own storage, apart from '+b+'\'s, so it starts empty: paste your invitation link when it asks, and your wardrobe comes across.</p>';
  if(conn)return '<p class="su-note home-note"><b>'+b+' is connected already.</b> The Home Screen app keeps its own storage, apart from '+b+'\'s: connect it too, in its Settings → Connection.</p>';
  if(items.length)return '<p class="su-note home-note"><b>Your wardrobe stays here in '+b+'.</b> The Home Screen app keeps its own storage and starts empty. To take your wardrobe along, tap <b>Download backup</b> in Settings → Backup &amp; sync here, then <b>Restore file</b> in the Home Screen app.</p>';
  return '<p class="su-note home-note"><b>The Home Screen app keeps its own storage</b>, apart from '+b+'\'s: if you add it now, set it up there rather than here.</p>'}
/** @param {*} inSetup */ function homeSteps(inSetup){if(homeAndroid())return homeStepsAndroid(inSetup);const pad=homeIPad(),t=homeTester();
  return '<div class="home-wrap">'+homePic()+'<p class="su-lead home-lead">Put Daily Wardrobe on your Home Screen: it opens full screen like an app, and it is the only way your '+(pad?'iPad':'iPhone')+' lets it send the morning reminder.</p>'+
    '<ol class="home-steps">'+homeShareStep(pad)+
    '<li><span class="home-n">2</span><span>Tap <b>Add to Home Screen</b> '+HOME_ADD+'.<small>Not in the list? Scroll down, or tap '+(homeBrowser()==='Safari'?'View More':'Edit Actions')+'.</small></span></li>'+
    '<li><span class="home-n">3</span><span>Leave <b>Open as Web App</b> on and tap <b>Add</b>.</span></li>'+
    '<li><span class="home-n">4</span><span>Open Daily Wardrobe from its new icon'+(t?' and paste your invitation link at the setup\'s Connection step.':'.')+'</span></li></ol>'+
    (t?homeCopyBtn():'')+homeNote()+homeRisk(pad)+(inSetup?'<p class="su-help">Or tap Next to carry on here.</p>':'')+'</div>'}
/* (2026-11-16, the owner's decision 2 for W1-11-04) someone using the app in a Safari tab with no connection is told once, here (the
   setup's Home Screen step, also About's sheet), that Safari can clear it; Backup & sync says it under its status (sync-status.js safariWord), and
   safariRemind reminds such a person once there are SAFARI_MIN items that were never backed up */
function homeRisk(pad){if(isConnected())return '';
  return `<p class="su-help home-risk">In a ${homeBrowser()} tab, your ${pad?'iPad':'iPhone'} can clear the app’s data when it isn’t opened for about a week or runs short of space. The Home Screen app isn’t cleared that way, and <b>Download backup</b> in Settings → Backup &amp; sync keeps a copy in Files.</p>`}
const SAFARI_MIN=10,SAFARI_EVERY=30*864e5;
/* a Safari-only wardrobe (an iPhone or iPad tab, not connected) of SAFARI_MIN+ items never backed up (no backup ever, no backup file
   downloaded): a reminder with Download backup, at start-up, at most once every SAFARI_EVERY (localStorage safari_remind) */
function safariRemind(){try{if(!homeIOS()||homeStandalone()||isConnected())return false;
  if(items.filter(i=>!i.sample).length<SAFARI_MIN||localStorage.getItem('last_sync')||localStorage.getItem('backup_file_at'))return false;
  if(Date.now()-(+localStorage.getItem('safari_remind')||0)<SAFARI_EVERY)return false;
  if(setupShown())return false;
  const t=$('#toast');if(t&&t.classList.contains('on')){setTimeout(safariRemind,6000);return false}   // (not over another message)
  localStorage.setItem('safari_remind',String(Date.now()));
  toast(`Your ${items.filter(i=>!i.sample).length} items are only in ${homeBrowser()} on this ${homeIPad()?'iPad':'iPhone'}, and ${homeBrowser()} can clear a website’s data. Download a backup to keep a copy in Files.`,12000,{label:'Download backup',fn:()=>downloadBackup()});return true}
  catch{return false}}
const homeLabel=()=>homeAndroid()?'Install the app':'Add to Home Screen';
const HOME_CARD={key:'home',get title(){return homeLabel()},pic:()=>'',last:'Got it',get body(){return homeSteps(false)}};
function homeOpen(){kitOpen([HOME_CARD])}
/* the setup opens (setup.js setupOpen): it has its own Home Screen step, so this sheet's Home Screen card closes */
function kitHomeClose(){if(kit&&kit.cards[0]===HOME_CARD)kitClose()}
/* Settings → About: the button only where it helps */
function homeAbout(){const b=$('#home-again');if(b){b.hidden=!homeNeeded();b.textContent=homeLabel()}}
/* the tests' access point (tests/hook.js): the names only the tests use; the app never reads HOOK */
globalThis.HOOK={__proto__:globalThis.HOOK||null,homeAgain,kitDelMany,kitDraw,kitEl,kitItem,kitStore,kitTx,kitUnsave,tourAgain,homeOpen,homeSteps,get kit(){return kit},kitClose,safariRemind,tourOpen};
export {kit,kitImpBusy,kitEl,kitOpen,kitClose,kitDraw,tourOpen,tourAgain,homeAgain,PAPER_CARD,kitQuiet,kitSaved,kitUnsave,kitTx,kitItem,kitStore,kitDelMany,kitDuplicate,kitType,kitRead,KIT_TEMPLATE,kitTemplate,kitImp,KIT_IMP_LAST,KIT_IMP_UNDO_MS,kitLastImp,kitImportOpen,kitImportFile,kitDupMark,kitImportText,kitImportGo,kitFixOldImports,kitUnimport,kitNoMine,kitUserEdit,kitEdited,KIT_MINE_CUT,kitSampleMigrate,KIT_YIELD,kitSampleSig,kitSampling,kitSampleLoad,kitSampleRemove,kitSdNew,kitShareDone,kitSentStamp,kitSends,kitShareFilter,kitSampleTag,kitSampleNote,kitSampleBanner,kitStartRow,homeTester,homeCopyBtn,homeSteps,safariRemind,HOME_CARD,homeOpen,kitHomeClose,homeAbout,setKitNoMine};
export {setKit,kitInert,kitHist,kitFail};   // (R2c) what kit-import.js and kit-sample.js use of the sheet
homeAbout();   // (once at start: the device doesn't change; Settings can open straight on About, where renderAbout doesn't run)
/* the Home Screen step's Install and "Copy my invitation link" (act.js) */
function homeInstallTap(){homeInstall()}
function homeCopyTap(){homeCopy()}
/* index.html's (act.js): Settings' "Take the tour" and "Add to Home Screen" (Add's "Import from a spreadsheet" is kit-import.js's) */
function tourAgainTap(){tourAgain()}
function homeAgainTap(){homeAgain()}
acts({kitShut,kitBackTap,kitNextTap,kitGuideTap,homeInstallTap,homeCopyTap,tourAgainTap,homeAgainTap});
/* the sockets other groups ask (the restructure S6c, tests/bus.test.js SOCKETS) */
serve('kit-quiet',()=>kitQuiet);
serve('kit-user-edit',kitUserEdit);   // the restructure S6f: what required and today-no-picture files ask of this file
/* the hooks (bus.js register; the notice board made clean, N2): what this feature does at the moments core runs, its file's last statement */
register('kit',{'start-safety':()=>({safariRemind}),
  'sync-send':()=>({kitShareFilter,kitSentStamp,kitShareDone})});
