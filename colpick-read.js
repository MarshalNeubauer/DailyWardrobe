/* Daily Wardrobe: "Read color and texture from close-up", the reading sheet (split from colpick.js, R2-b, 2026-11-30: code moved unchanged; colpick.js imports it last and re-exports its names, so no importer changed) */
import {emit,runHooks} from './bus.js';
import {COLORS,CUSTOM_COL,CUSTOM_PAT,LUMS,TEXTURE_TYPES,TYPES,accentsFor,accentsOf,colName,colNameTaken,isConnected,items,matTypeOne,matTypeWord,matsFor,normPat,ownColFind,ownMatName,ownMats,ownPatFind,paperCloth,patBase,patName,patNameTaken,primaryCol,settings,esc,aiOff,READ_OFF} from './core.js';
import {srcOk} from './photo-keys.js';
import {cap1,editing,generateSwatch,put,queue,refreshSwatch,aiGate} from './app.js';
import {addKeep} from './add-keep.js';
import {planDirty} from './today-plan.js';
import {paperCopy,paperNow,paperOf} from './measure.js';
import {NEED_CONN,closeupBtn,closeupPick,cuGot,cuOpen,cuTouch,layerClose,layerOpen,tell} from './ui.js';
import {backBorrow,backOn,backReturn} from './back.js';
import {toast} from './toast.js';
import {addCustomColor,addCustomPattern,addOwnMaterial,groupOf,ownColOffer,removeCustom,removeOwnMaterial} from './own-lists.js';
import {itemThumb,swatchSVG} from './draw.js';
import {readEstimate} from './tag-request.js';
import {ckChip} from './checklist.js';
import {showCost} from './settings.js';
import {CHECK_PATS,MOTIF_PATS,STRIPE_PATS} from './detect.js';
import {acts} from './act.js';
import {lookOn} from './look-base.js';
import {setq,setQField} from './add-card.js';
import {addTexture} from './add.js';
import {replaceTexture} from './item-photo.js';
import {setItemField} from './wardrobe.js';
import {sete} from './itemsheet.js';
import {acct} from './who.js';
import {CN_SUITING,cnHex,cnDWord,cnColBase,cnPatBase,cnLeft} from './colpick-new.js';
import {accSet,cpSwipe,patChoices,patVar} from './colpick.js';
/* ---- "Read color and texture from close-up" (2026-11-15, the owner's variant A of C:\code\audit-2026-11-13\custom-colour-texture\
   closeup-reading-mockups\, with his changes): one tap has Claude read the close-up's color and weave (worker POST /describe
   what:'both', the two lookups side by side) and shows two proposals in a bottom sheet (#rd-sheet): a color card and a pattern &
   texture card, each with Keep / Use, "Use both" pinned at the bottom and the item drawn with both at the top. Nothing changes until a
   tap; a new color or pattern is added as the New color / New pattern sheets add it (addCustomColor / addCustomPattern), one the owner
   has is just set. Undo on the card left on the page and in the toast. In the item editor the button sits under Edit photos (styled
   like it); on the Add card it is "Add close-up and read texture/color" beside Add close-up (its close-up skips the automatic re-tag:
   addTexture(i,f,true)), or "Read color and texture" beside Replace close-up. A tester's press is 2 lookups (the owner's decision). */
let rd=null;      // the sheet: {src:'q'|'e', id, run, state:'busy'|'result'|'err'|'limit', c, p (the halves), sent:{wb,warm}, ac}
let rdLast=null;  // what the last reading set, for Undo: {src, id, run, c:{prev, added, name, kind} | null, p: …}
const RD_LOOKUPS=2;
const RD_COLF=['primaryColor','color','shade','newColor'];
const RD_PATF=['pattern','sett','stripes','patternSpec','weave','newPattern'];
const rdItem=(src,id)=>src==='q'?queue.find(x=>x&&x.id===id):items.find(x=>x.id===id);
/* why the button can't read now ('' when it can): no connection, or a tester with fewer than 2 lookups left */
function rdOff(){if(!isConnected())return NEED_CONN;if(aiOff('read'))return READ_OFF;const l=!showCost()?cnLeft():null;if(!l||l.left>=RD_LOOKUPS)return '';
  return l.left?'Reading color and texture takes 2 lookups and you have 1 left today. They start again at midnight UTC.':`Today’s ${l.cap} color and pattern lookups are used up. They start again at midnight UTC.`}
/* the cost: the owner the cents (readEstimate, tag-request.js), a tester "2 lookups · N of M left today" (no cents for testers) */
function rdCost(){if(!isConnected())return 'Connect in ⚙ Settings first.';if(aiOff('read'))return READ_OFF;
  if(!showCost()){const l=cnLeft();return l?`2 lookups · ${l.left} of ${l.cap} left today`:'2 lookups'}
  return `About ${Math.max(1,Math.round(readEstimate()*100))}¢`}
const rdCostLine=()=>`<small class="rdcost">${esc(rdCost())}</small>`;
/* the item editor's button: under Edit photos, the same full-width button, its label and no icon (the owner's ask) */
/* (after: what goes right under it, before the done card: the editor's "True color in 3 steps", paperHint) */
function rdEditorBtn(i,after=''){if(!TEXTURE_TYPES.includes(i.type)||lookOn())return '';const off=rdOff();   // (the Look beta: "Read with Claude" in the Look section replaces it)
  return `<div class="ivrd"><button type="button" class="ivrdbtn" id="iv-read" data-act="rdReadTap" data-src="e" data-id="${esc(i.id)}"${off?' aria-disabled="true"':''}>Read color and texture from close-up</button>${rdCostLine()}</div>${after}${rdDoneHtml('e',i.id,i)}`}
/* the Add card's second button, beside Add close-up / Replace close-up (same shape, the plain weight beside the filled Add close-up) */
const rdAddBtn=(q,label)=>`<button type="button" class="btn rdgo" data-act="rdReadTap" data-src="q" data-id="${esc(q.id)}"${rdOff()?' aria-disabled="true"':''}>${label}</button>`;
/* a tap: with no close-up the close-up chooser first (mode 'read'; the file window without touch), then the reading */
function rdStart(src,id){const it=rdItem(src,id);if(!it)return;const off=rdOff();if(off){tell(off);return}
  if(it.texture){rdRun(src,id);return}
  const file=f=>rdWithClose(src,id,f);
  if(cuTouch()){closeupPick({mode:'read',cloth:paperCloth(it),file});return}
  const inp=document.createElement('input');inp.type='file';inp.accept='image/*';inp.onchange=()=>{const f=inp.files&&inp.files[0];if(f)file(f)};inp.click()}
/* the close-up chosen (or retaken): kept as the Add card / editor keep one (on the Add card without the automatic re-tag), then read */
async function rdWithClose(src,id,f){if(!f)return;const was=(rdItem(src,id)||{}).texture||'';
  if(src==='q'){const i=queue.findIndex(x=>x&&x.id===id);if(i<0)return;await addTexture(i,f,true)}else await replaceTexture(id,f);
  const it=rdItem(src,id);if(it&&it.texture&&it.texture!==was)rdRun(src,id)}
function rdRetake(f){const me=rd;if(me)rdWithClose(me.src,me.id,f)}
/* ask: {what:'both'} with the close-up as the New color sheet sends it (paperCopy: white-balanced from the paper, wb true; as taken, wb false) */
async function rdRun(src,id){if(!await aiGate('read'))return;   // the consent first (app.js aiGate): nothing is sent, and no sheet opens, before it
  const it=rdItem(src,id);if(!it||!it.texture)return;if(rd&&rd.ac)try{rd.ac.abort()}catch{}
  const me=rd=/** @type {{src: any, id: any, run: number, state: string, c: any, p: any, sent: any, ac: AbortController, [k: string]: any}} */({src,id,run:Date.now()+Math.random(),state:'busy',c:null,p:null,sent:null,ac:typeof AbortController==='function'?new AbortController():null});
  rdOpen();rdRender();
  const body={what:'both',type:it.type,colours:{main:primaryCol(it),second:it.secondaryColor||null,third:it.tertiaryColor||null},pattern:normPat(it.type,it.pattern),custom:settings.custom||{}};
  const om=ownMats(it.type);if(om.length)body.ownMaterials={[it.type]:om};   // the person's own materials for this type (2026-11-16): Claude may name them
  await paperOf(it);const cp=await paperCopy(it),pr=paperNow(it);body.closeup=cp.closeup;body.wb=cp.wb;me.sent={wb:cp.wb,warm:!cp.wb&&!!(pr&&pr.warm)};
  if(rd!==me)return;
  const w=localStorage.getItem('worker_url')||'';let r=null,j={};
  try{r=await fetch(new URL('describe',w.replace(/\/*$/,'/')).href,{method:'POST',headers:{'content-type':'application/json','x-app-token':localStorage.getItem('app_token')||''},body:JSON.stringify(body),...(me.ac?{signal:me.ac.signal}:{})});j=await r.json().catch(()=>({}))}catch(e){r=null}
  if(rd!==me)return;   // closed or Stopped meanwhile: nothing changes
  {const me=acct.me;if(r&&r.ok&&me&&me.caps&&me.used)me.used.describe=(+me.used.describe||0)+(j.lookups!=null?+j.lookups||0:RD_LOOKUPS)}
  if(r&&r.status===429){me.state='limit';me.limit=j.message||'Today’s color and pattern lookups are used up. They start again at midnight UTC.'}
  else if(!r||!r.ok||!j.colour||!j.pattern){me.state='err';me.detail=showCost()&&(j.detail||j.message)||''}
  else{const now=rdItem(src,id)||it;me.state='result';me.c=rdColOf(j.colour);me.p=rdPatOf(now,j.pattern);me.m=rdMatOf(now,j.pattern&&j.pattern.material);me.a=rdAccOf(now,j.colour)}
  rdRender(true);rdRefresh(src,id)}
/* the material (2026-11-15, the materials audit; the worker's pattern half gives it, held to its tier): a third card only when Claude is
   high or medium on one of the type's materials that the item doesn't already have; null otherwise (low, "none", an older worker) */
/* (2026-11-16, the owner's approved additions) one of the person's own materials counts as listed; a material on no list (m.new, medium or
   high) is offered to add ("Add cupro as a material", isNew); a listed one at low confidence is Claude's guess (guess) with its own Use */
function rdMatOf(it,m){const l=matsFor(it.type);if(!m||m.error||!l||!m.key||m.key==='none')return null;const key=String(m.key).toLowerCase().trim(),hi=m.confidence==='high'||m.confidence==='medium';
  const cur=String(it.material||'').trim();if(cur.toLowerCase()===key)return null;const base={r:m,key,name:cap1(key),cur:cur==='other'?'':cur,done:null};
  if(l.includes(key))return hi?base:{...base,guess:true};
  return m.new===true&&hi&&ownMatName(key)===key?{...base,isNew:true}:null}
/* its action for "Use all": set it when the item has no material; one the owner set is never changed by Use all (the card's own Use does);
   a guess or a new material never (adding or a guess is always its own tap) */
const rdMatMain=(it,x)=>x.cur||x.guess||x.isNew?null:'use';
/* the halves, as the New color / New pattern sheets read them: {na} when it failed or isn't cloth */
/* (2026-11-16, the owner's camouflage: "Claude couldn't read the color" on patterned cloth) a colour half that says pattern, material or
   unclear is not a failure: it is a cloth of several colours (na 'several': "This cloth has several colors", its colours offered as Also
   has, rdAccOf); the failure text is for a real error, and "not a close-up of cloth" for not-clothing */
function rdColOf(c){if(!c||c.error)return {na:'fail'};if(c.kind!=='colour'&&c.kind!=='several')return {na:c.kind==='not-clothing'?'cloth':'several'};
  const hex=cnHex(c.hex);if(!hex)return {na:'fail'};const ex=c.existing&&COLORS[c.existing]?c.existing:null,d=+c.dE||0;
  return {r:c,hex,name:cap1(String(c.name||'').trim())||cap1(colName(c.plansAs||'grey'))+' tone',ex,d,dup:!!ex&&d<=3,done:null}}
function rdPatOf(it,p){if(!p||p.error)return {na:'fail'};if(p.kind!=='pattern')return {na:p.kind==='not-clothing'?'cloth':'fail'};
  const ex=p.existing&&patChoices(it).includes(p.existing)?p.existing:null,look=p.look&&p.look.layout&&p.look.layout!=='none'?p.look:null;
  return {r:p,name:cap1(String(p.name||'').trim())||cap1(patName(p.plansAs||'solid')),look,ex,reuse:!!ex&&p.match==='existing',done:null}}
const rdColBase=(it,x)=>cnColBase(it,{base:null,res:x.r,hex:x.hex,accent:false});
const rdPatBase=(it,x)=>cnPatBase(it,{base:null,res:x.r});
/* each card's main action: Claude's new one, or the one already had when it is the same to the eye (ΔE00 ≤ 3, as the New color sheet), null when that is the item's already */
const rdColMain=(it,x)=>x.dup?(x.ex===primaryCol(it)?null:'existing'):'new';
const rdPatMain=(it,x)=>x.reuse?(x.ex===normPat(it.type,it.pattern)?null:'existing'):'new';
const rdActName=(it,me,[h,a])=>h==='a'?'these colors':h==='m'?me.m.name:h==='c'?(a==='existing'?cap1(colName(me.c.ex)):me.c.name):(a==='existing'?cap1(patName(me.p.ex)):me.p.name);
/* the item drawn in a shade and/or pattern not added yet (stand-in keys, as cnDrawn / cnWithPat), taken out again */
function rdDraw(it,o,sw){const P='cnprev',PP='own-cnprev';let x={...it,photo:undefined,texture:undefined,swatch:undefined,swSrc:undefined};
  try{if(o.hex){COLORS[P]=o.hex;delete LUMS[P];x={...x,primaryColor:P,color:undefined,shade:0}}else if(o.col)x={...x,primaryColor:o.col,color:undefined,shade:0};
    if(o.look){CUSTOM_PAT[PP]={key:PP,name:o.name||'new pattern',base:o.base||'solid',look:o.look,types:[]};x=patVar(x,PP)}else if(o.pat)x=patVar(x,o.pat);
    return sw?swatchSVG(x,true):itemThumb(x)}
  finally{delete COLORS[P];delete LUMS[P];delete CUSTOM_PAT[PP]}}
/* what "Use both" would give, for the drawing at the top */
function rdPreview(it,me){const o={},c=me.c,p=me.p;
  if(c&&!c.na&&!c.done){const a=rdColMain(it,c);if(a==='new')o.hex=c.hex;else if(a==='existing')o.col=c.ex}
  if(p&&!p.na&&!p.done){const a=rdPatMain(it,p);if(a==='existing')o.pat=p.ex;else if(a==='new'){if(p.look){o.look=p.look;o.base=rdPatBase(it,p);o.name=p.name}else o.pat=rdPatBase(it,p)}}
  return o}
function rdEls(){let b=/** @type {HTMLElement} */(document.querySelector('#rd-backdrop')),s=/** @type {HTMLElement} */(document.querySelector('#rd-sheet'));
  if(!s){b=document.createElement('div');b.id='rd-backdrop';b.onclick=()=>rdClose();
    s=document.createElement('div');s.id='rd-sheet';s.setAttribute('role','dialog');s.setAttribute('aria-modal','true');s.setAttribute('aria-labelledby','rd-title');s.tabIndex=-1;document.body.append(b,s);
    window.addEventListener('keydown',e=>{if(!rd||cuOpen||!document.querySelector('#rd-sheet.on'))return;   // Escape closes it (ahead of the item sheet's)
      if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();rdClose()}else if(e.key==='ArrowLeft'||e.key==='ArrowRight')e.stopImmediatePropagation()},true);
    cpSwipe(s,'.rdtop','#rd-backdrop',()=>!!rd&&s.classList.contains('on'),()=>rdClose())}   // swiped down it closes as × does
  return {b,s}}
/* the phone's Back closes it as × does (the Back audit, 2026-11-15: Back closed the item sheet or Add under it and left the sheet up):
   it borrows the Back entry of the page under it, or makes its own (back.js backBorrow 'rd', kept in rdHist while it is up; a reading
   run again in the open sheet keeps it); × gives it back, and closed by Back the page under it gets its entry again (as the chooser) */
let rdHist;
backOn('rd',()=>rdBack());
function rdOpen(){const {b,s}=rdEls();b.classList.add('on');s.classList.add('on');s.scrollTop=0;layerOpen(s);
  if(rdHist===undefined)rdHist=backBorrow('rd')}
function rdClose(fromBack){const me=rd;rd=null;if(me&&me.state==='busy'&&me.ac)try{me.ac.abort()}catch{}
  const {b,s}=rdEls();b.classList.remove('on');s.classList.remove('on');layerClose(s);
  const h=rdHist;rdHist=undefined;if(h!==undefined)backReturn('rd',h,fromBack);
  if(me)rdRefresh(me.src,me.id)}
function rdBack(){if(rdHist!==undefined||rd)rdClose(true)}
/* the page under it, redrawn (the done card, the cost line) */
function rdRefresh(src,id){if(src==='q'){emit('card-changed')}else if(editing===id)runHooks('wardrobe-changed')}
const rdPaperHtml=pr=>!pr?'':pr.ref?'<span class="rdpaper ok" id="rd-paper">✓ White paper found: true color</span>':`<span class="rdpaper no" id="rd-paper">! No white paper${pr.warm?', warm light':''}</span>`;
const rdRetakeHtml=it=>closeupBtn({label:'Retake close-up',cls:'linkbtn wbretake',mode:'retake',act:' data-act-change="rdRetakeFile"',cloth:paperCloth(it)});
function rdLightNote(it,me){const s=me.sent;if(!s||s.wb!==false)return '';
  return s.warm?`<div class="cnwarm" id="rd-warm" role="note"><span aria-hidden="true">☀︎</span><span>Taken in warm light — the color may be yellower than the cloth; add white paper for a truer color.<br>${rdRetakeHtml(it)}</span></div>`
    :`<p class="cnwhy cnnopaper" id="rd-warm">No white paper in the close-up, so this shade is a best guess from the photo as taken. ${rdRetakeHtml(it)}</p>`}
function rdNaCard(it,h,x){const what=h==='c'?'color':'weave';
  if(x.na==='several')return `<div class="rdcard na" id="rd-col"><span class="cneyebrow">Color</span><p class="cnwhy" id="rd-several"><b>This cloth has several colors.</b> No one main color was named, so ${esc(cap1(colName(primaryCol(it))))} stays${rd&&rd.a?'; the colors it saw are under Also has':''}.</p></div>`;
  return `<div class="rdcard na" id="${h==='c'?'rd-col':'rd-pat'}"><span class="cneyebrow">${h==='c'?'Color':'Pattern &amp; texture'}</span><p class="cnwhy">${x.na==='cloth'?`That doesn’t look like a close-up of cloth. ${rdRetakeHtml(it)}`:`The ${what} couldn’t be read this time.`}</p></div>`}
function rdDoneCard(it,h,x){const id=h==='c'?'rd-col':'rd-pat',cur=h==='c'?cap1(colName(primaryCol(it))):cap1(patName(normPat(it.type,it.pattern)));
  const sw=h==='c'?`<span class="cnresw rdsm" style="background:${COLORS[primaryCol(it)]||'transparent'}"></span>`:`<span class="cnresw cnresp rdsm">${swatchSVG(it,true)}</span>`;
  return `<div class="rdcard done" id="${esc(id)}">${sw}<span class="rddtx"><span class="cneyebrow">${h==='c'?'Color':'Pattern &amp; texture'}</span><b>${x.done==='keep'?`Kept ${esc(cur)}`:`${esc(x.usedName||cur)} set`}</b></span>${x.done==='keep'?`<button type="button" class="rdlink" data-act="rdChangeTap" data-h="${h}">Change</button>`:`<button type="button" class="rdlink" id="${id}-undo" data-act="rdUndoTap" data-h="${h}">Undo</button>`}</div>`}
function rdColCard(it,me){const x=me.c;if(x.na)return rdNaCard(it,'c',x);if(x.done)return rdDoneCard(it,'c',x);
  const cur=primaryCol(it),curN=cap1(colName(cur)),ex=x.ex,exN=ex?cap1(colName(ex)):'',d=x.d,word=cnDWord(d),r=x.r,why=r.why?`<p class="cnwhy">“${esc(r.why)}”</p>`:'';
  const keep=`<button type="button" class="cpaskbtn ghost" id="rd-ckeep" data-act="rdKeepTap" data-h="c">Keep ${esc(curN)}</button>`;
  if(x.dup)return `<div class="rdcard" id="rd-col"><div class="cnreshd"><span class="cnresw" style="background:${COLORS[ex]}"></span><span><span class="cneyebrow">Color <span class="rdtag have">You have it</span></span><b>That’s your ${esc(exN)}</b><small>${esc(cap1(x.name))} (${x.hex.toUpperCase()}) is ${d.toFixed(1)} ΔE from ${esc(exN)}: ${word}.</small></span></div>
<ul class="cnfacts"><li><span>Now</span><span class="cnch" style="background:${COLORS[cur]||'transparent'}"></span><span>${esc(curN)}</span></li><li><span>In outfits</span><span class="cnch" style="background:${COLORS[r.plansAs]||COLORS[ex]}"></span><span>behaves like <b>${esc(cap1(colName(COLORS[r.plansAs]?r.plansAs:ex)))}</b></span></li></ul>${rdLightNote(it,me)}${why}
<div class="rdbtns">${ex===cur?keep:`${keep}<button type="button" class="cpaskbtn" id="rd-cuse" data-act="rdUseTap" data-h="c" data-how="existing">Use ${esc(exN)}</button>`}</div><button type="button" class="rdalt" id="rd-calt" data-act="rdUseTap" data-h="c" data-how="new">Add ${esc(x.name)} as a new color instead</button></div>`;
  return `<div class="rdcard" id="rd-col"><div class="cnreshd"><span class="cnresw" style="background:${x.hex}"></span><span><span class="cneyebrow">Color <span class="rdtag">New</span></span><b>${esc(x.name)}</b><small>${x.hex.toUpperCase()} · ${esc(r.confidence||'medium')} confidence</small></span></div>
<ul class="cnfacts"><li><span>Now</span><span class="cnch" style="background:${COLORS[cur]||'transparent'}"></span><span>${esc(curN)}</span>${ex===cur?`<span class="cnde">${word} · ΔE ${d.toFixed(1)}</span>`:''}</li>
<li><span>In outfits</span><span class="cnch" style="background:${COLORS[r.plansAs]||'transparent'}"></span><span>behaves like <b>${esc(cap1(colName(rdColBase(it,x))))}</b></span></li>
${ex&&ex!==cur?`<li><span>Nearest yours</span><span class="cnch" style="background:${COLORS[ex]}"></span><span>${esc(exN)}</span><span class="cnde">${word} · ΔE ${d.toFixed(1)}</span></li>`:''}</ul>${rdLightNote(it,me)}
${r.fitsType===false?`<p class="cnwhy">Unusual for ${esc((TYPES[it.type]||'this item').toLowerCase())}, but you can still use it.</p>`:''}${why}
<div class="rdbtns">${keep}<button type="button" class="cpaskbtn" id="rd-cuse" data-act="rdUseTap" data-h="c" data-how="new">Use ${esc(x.name)}</button></div>
${ex&&ex!==cur&&d<=6?`<button type="button" class="rdalt" id="rd-calt" data-act="rdUseTap" data-h="c" data-how="existing">Use ${esc(exN)} instead</button>`:`<p class="rdfoot">Use adds ${esc(x.name)} to your colors.</p>`}</div>`}
function rdPatCard(it,me){const x=me.p;if(x.na)return rdNaCard(it,'p',x);if(x.done)return rdDoneCard(it,'p',x);
  const cur=normPat(it.type,it.pattern),curN=cap1(patName(cur)),r=x.r,ex=x.ex,have=x.reuse,base=have?ex:rdPatBase(it,x),col=me.c&&!me.c.na&&!me.c.done?rdPreview(it,{c:me.c}):{};
  const sw=rdDraw(it,{...col,...(have?{pat:ex}:x.look?{look:x.look,base,name:x.name}:{pat:base})},true),g=!have&&x.look&&x.look.tex&&x.look.tex.grid;
  const plain=[...STRIPE_PATS,...CHECK_PATS,...MOTIF_PATS,'houndstooth','paisley','tonal-check'].includes(patBase(base))?'counts as a pattern':'counts as plain';
  const from=have||!x.look?`the ${esc(patName(base))} drawing, in your colors`:g?'a weave map, in your colors':x.look.motif?'its figure, in your colors':x.look.layout==='stripes'?'its stripes, in your colors':'its check, in your colors';
  const bmp=g?`<span class="cnde"><span class="cnbmp" aria-hidden="true" style="grid-template-columns:repeat(${g[0].length},7px)">${g.join('').split('').map(c=>`<i class="${c==='1'?'on':''}"></i>`).join('')}</span></span>`:'';
  const keep=`<button type="button" class="cpaskbtn ghost" id="rd-pkeep" data-act="rdKeepTap" data-h="p">Keep ${esc(curN)}</button>`,nm=have?cap1(patName(ex)):x.name;
  const btns=have&&ex===cur?keep:`${keep}<button type="button" class="cpaskbtn" id="rd-puse" data-act="rdUseTap" data-h="p" data-how="${have?'existing':'new'}">Use ${esc(nm)}</button>`;
  const alt=!have&&ex&&ex!==cur?`<button type="button" class="rdalt" id="rd-palt" data-act="rdUseTap" data-h="p" data-how="existing">Use ${esc(cap1(patName(ex)))} instead</button>`:have?'':`<p class="rdfoot">Use adds ${esc(x.name)} to your patterns.</p>`;
  return `<div class="rdcard" id="rd-pat"><div class="cnreshd"><span class="cnresw cnresp">${sw}</span><span><span class="cneyebrow">Pattern &amp; texture ${have?'<span class="rdtag have">You have it</span>':'<span class="rdtag">New</span>'}</span><b>${have?`That’s ${esc(nm)}`:esc(nm)}</b>${r.description?`<small>${esc(r.description)}</small>`:''}</span></div>
<ul class="cnfacts"><li><span>Now</span><span>${esc(curN)}</span></li><li><span>In outfits</span><span>planned like <b>${esc(cap1(patName(base)))}</b> <span class="cntag">${plain}</span></span></li><li><span>Drawn from</span><span>${from}</span>${bmp}</li></ul>
${me.sent&&me.sent.wb===false?'<p class="cnwhy">No white paper needed for this: the weave reads fine without it.</p>':''}${r.colourHint?`<p class="cnwhy">${esc(r.colourHint)}</p>`:''}${r.why?`<p class="cnwhy">“${esc(r.why)}”</p>`:''}
<div class="rdbtns">${btns}</div>${alt}</div>`}
/* the material card: "Material: Flannel" with Keep / Use and Claude's line; when the item already has another material, "Yours: Wool ·
   Claude: Flannel" (Use switches it; Use all leaves it) */
function rdMatCard(it,me){const x=me.m;if(!x)return '';
  if(x.done){const cur=String(it.material||'').trim();return `<div class="rdcard done" id="rd-mat"><span class="rddtx"><span class="cneyebrow">Material</span><b>${x.done==='keep'?(cur?`Kept ${esc(cap1(cur))}`:'Left blank'):`${esc(x.name)} set`}</b></span>${x.done==='keep'?`<button type="button" class="rdlink" data-act="rdChangeTap" data-h="m">Change</button>`:`<button type="button" class="rdlink" id="rd-mat-undo" data-act="rdUndoTap" data-h="m">Undo</button>`}</div>`}
  const why=x.r.why?`<p class="cnwhy">“${esc(x.r.why)}”</p>`:'',yours=x.cur?cap1(x.cur):'';
  const keepB=`<button type="button" class="cpaskbtn ghost" id="rd-mkeep" data-act="rdKeepTap" data-h="m">${yours?`Keep ${esc(yours)}`:'Keep blank'}</button>`;
  if(x.isNew)return `<div class="rdcard rdmatnew" id="rd-mat"><div class="cnreshd"><span><span class="cneyebrow">Material <span class="rdtag">New</span> <span class="rdtag">${esc(x.r.confidence)} confidence</span></span><b>It reads as ${esc(x.key)}</b><small>None of the ${esc(matTypeWord(it.type))} materials fit${yours?`; yours is ${esc(yours)}`:''}.</small></span></div>${why}
<div class="rdbtns">${keepB}<button type="button" class="cpaskbtn" id="rd-muse" data-act="rdUseTap" data-h="m" data-how="add">Add ${esc(x.key)} as a material</button></div><p class="rdfoot">Adding puts it in the list for every ${esc(matTypeOne(it.type))} you add, on all your devices. Use all leaves it.</p></div>`;
  if(x.guess)return `<div class="rdcard rdmatguess" id="rd-mat"><div class="cnreshd"><span><span class="cneyebrow">Material <span class="rdtag">Guess</span></span><b>Best guess: ${esc(x.key)}</b><small>${x.r.why&&String(x.r.why).length<=60?esc(String(x.r.why).replace(/[.\s]+$/,'')):'Can’t be sure from a photo'}. Use all leaves it.</small></span></div>
<div class="rdbtns">${keepB}<button type="button" class="cpaskbtn" id="rd-muse" data-act="rdUseTap" data-h="m" data-how="use">Use ${esc(x.key)}</button></div></div>`;
  return `<div class="rdcard" id="rd-mat"><div class="cnreshd"><span><span class="cneyebrow">Material <span class="rdtag">${esc(x.r.confidence)} confidence</span></span><b>${yours?`Yours: ${esc(yours)} · Suggested: ${esc(x.name)}`:`Material: ${esc(x.name)}`}</b>${yours?'<small>Use switches it to the suggestion; Use all keeps yours.</small>':''}</span></div>${why}
<div class="rdbtns"><button type="button" class="cpaskbtn ghost" id="rd-mkeep" data-act="rdKeepTap" data-h="m">${yours?`Keep ${esc(yours)}`:'Keep blank'}</button><button type="button" class="cpaskbtn" id="rd-muse" data-act="rdUseTap" data-h="m" data-how="use">Use ${esc(x.name)}</button></div></div>`}
/* the colours beyond the three (accents, 2026-11-16: the colour half's accents, the worker's cleaned list): a fourth card "Also has" with
   Keep / Use these; its Use is part of Use all (like the material's, it only adds what the item doesn't say yet). null when Claude saw none,
   or exactly the item's own already */
function rdAccOf(it,c){if(!c||c.error||!Array.isArray(c.accents))return null;const list=accentsFor(it,c.accents),cur=accentsOf(it);
  return !list.length||list.join()===cur.join()?null:{list,cur,done:null}}
const rdAccWords=l=>l.map(c=>colName(c).toLowerCase()).join(', ');
function rdAccCard(it,me){const x=me.a;if(!x)return '';
  if(x.done)return `<div class="rdcard done" id="rd-acc"><span class="rddtx"><span class="cneyebrow">Also has</span><b>${x.done==='keep'?(x.cur.length?`Kept ${esc(rdAccWords(x.cur))}`:'Left out'):`Also has ${esc(rdAccWords(x.list))} set`}</b></span>${x.done==='keep'?`<button type="button" class="rdlink" data-act="rdChangeTap" data-h="a">Change</button>`:`<button type="button" class="rdlink" id="rd-acc-undo" data-act="rdUndoTap" data-h="a">Undo</button>`}</div>`;
  return `<div class="rdcard" id="rd-acc"><div class="cnreshd"><span><span class="cneyebrow">Also has</span><b>${esc(cap1(rdAccWords(x.list)))}</b><small>Further colors seen in the pattern${x.cur.length?`; the item says ${esc(rdAccWords(x.cur))} now`:''}.</small></span></div>
<div class="accchips rdacc">${x.list.map(c=>`<span class="accchip">${ckChip(c)}<span>${esc(cap1(colName(c)))}</span></span>`).join('')}</div>
<div class="rdbtns"><button type="button" class="cpaskbtn ghost" id="rd-akeep" data-act="rdKeepTap" data-h="a">${x.cur.length?'Keep the item’s':'Leave out'}</button><button type="button" class="cpaskbtn" id="rd-ause" data-act="rdUseTap" data-h="a" data-how="use">Use these</button></div></div>`}
async function rdSetAcc(src,id,v){if(src==='q'){const i=queue.findIndex(x=>x&&x.id===id);if(i>=0)await accSet('q',i,v)}else await accSet('e',id,v)}
const RD_HALVES=['c','p','m','a'];
const rdMain=(it,me,h)=>h==='c'?rdColMain(it,me.c):h==='p'?rdPatMain(it,me.p):h==='a'?'use':rdMatMain(it,me.m);
function rdBar(it,me){const left=RD_HALVES.filter(h=>me[h]&&!me[h].na&&!me[h].done),acts=left.map(h=>[h,rdMain(it,me,h)]).filter(a=>a[1]);
  const lab=acts.length>=3?'Use all':acts.length===2?'Use both':acts.length===1?`Use ${esc(rdActName(it,me,/** @type {[any, any]} */(acts[0])))}`:left.length?'Keep as it is':'Done';
  return `<div class="rdbar"><button type="button" class="pri" id="rd-both" data-act="rdBothTap"${me.applying?' disabled':''}>${lab}</button>${left.length?'<small>Nothing changes until you tap. You can undo it after.</small>':''}</div>`}
function rdRender(top){const me=rd;if(!me)return;const {s}=rdEls(),it=rdItem(me.src,me.id);if(!it){rdClose();return}
  const y=s.scrollTop,pr=paperNow(it),res=me.state==='result';
  const head=`<div class="rdtop"><span class="rdgrab" aria-hidden="true"></span><div class="rdhead"><b id="rd-title">The reading</b><button type="button" class="rdx" data-act="rdCloseTap" aria-label="Close">×</button></div>
<div class="rdsrc"><figure><img src="${srcOk(it.texture)}" alt="Your close-up"><figcaption>Close-up</figcaption></figure><figure><div class="rddraw">${rdDraw(it,res?rdPreview(it,me):{})}</div><figcaption>${res?'With both':'Now'}</figcaption></figure>
<div class="rdmeta"><b>${me.state==='busy'?'Reading your close-up':'Read from your close-up'}</b>${me.state==='busy'?'Two lookups side by side: the color and the weave.':me.m?'The reading gives a color, a weave and the material. Pick any of them.':'The reading gives a color and a weave. Pick either, or both.'}<br>${rdPaperHtml(pr)}</div></div></div>`;
  let body='';
  if(me.state==='busy')body=`<div class="rdbusy" role="status"><span class="spin" aria-hidden="true"></span><span><b>Reading the color and the weave…</b><small>About 15 seconds. Nothing changes until you choose.</small></span></div>
<div class="rdbar"><button type="button" class="ghost" id="rd-stop" data-act="rdCloseTap">Stop</button><small>Stopping changes nothing. · <span id="rd-cost">${esc(rdCost())}</span></small></div>`;
  else if(me.state==='limit')body=`<div class="cnlim" id="rd-limit" role="status"><span aria-hidden="true">⏳</span><span><b>${esc(me.limit)}</b>You can still set the color and pattern yourself.</span></div><div class="rdbar"><button type="button" class="pri" data-act="rdCloseTap">Close</button></div>`;
  else if(me.state==='err')body=`<div class="cnres cnerr" id="rd-err"><div class="cpasktx"><b>No answer this time</b><small>The color and weave couldn’t be read just now. Try again later, or set them yourself.${me.detail?` (${esc(me.detail)})`:''}</small></div><div class="cnbtns"><button type="button" class="cpaskbtn" data-act="rdAgainTap">Try again</button></div></div><div class="rdbar"><button type="button" class="ghost" data-act="rdCloseTap">Close</button></div>`;
  else body=rdColCard(it,me)+rdAccCard(it,me)+rdPatCard(it,me)+rdMatCard(it,me)+rdBar(it,me);
  s.innerHTML=head+body;s.scrollTop=top?0:y}
function rdKeep(h){const me=rd;if(!me||!me[h])return;me[h].done='keep';rdAfter()}
function rdChange(h){const me=rd;if(!me||!me[h])return;me[h].done=null;rdRender()}
/* Use: a new color or pattern is added (synced) as the New sheets add it, then set; one the owner has is only set */
async function rdAddCol(it,x){const base=rdColBase(it,x);
  for(const n of [x.name,`${x.name} tone`]){const k=ownColFind(n);if(k)return {key:k,added:false};if(colNameTaken(n))continue;
    return {key:await addCustomColor({name:n,hex:x.hex,base,types:groupOf(it.type),accent:false}),added:true}}
  throw new Error('That color’s name is taken: add it from the color sheet with a name of your own.')}
async function rdAddPat(it,x){const base=rdPatBase(it,x),types=CN_SUITING.includes(it.type)?CN_SUITING.slice():[it.type];
  for(const n of [x.name,`${x.name} weave`]){const k=ownPatFind(n);if(k)return {key:k,added:false};if(patNameTaken(n))continue;
    return {key:await addCustomPattern({name:n,desc:x.r.description||'',base,types,look:x.look||null}),added:true}}
  throw new Error('That pattern’s name is taken: add it from the pattern sheet with a name of your own.')}
const rdPick=(it,fields)=>Object.fromEntries(fields.map(k=>[k,it[k]==null?it[k]:JSON.parse(JSON.stringify(it[k]))]));
async function rdSet(src,id,k,v){if(src==='q'){const i=queue.findIndex(x=>x&&x.id===id);if(i<0)return;const q=queue[i];if(k==='primaryColor')q.newColor=null;else q.newPattern=null;setq(i,k,v)}else await sete(id,k,v)}
async function rdUse(parts){const me=rd;if(!me||me.state!=='result'||me.applying)return;const it=rdItem(me.src,me.id);if(!it)return;me.applying=true;
  try{for(const [h,how] of parts){const x=me[h];if(!x||x.na||x.done)continue;const now=rdItem(me.src,me.id)||it,prev=rdPick(now,h==='c'?RD_COLF:h==='m'?['material']:h==='a'?['accents']:RD_PATF);let v,added=false,name;
      if(h==='a'){v=x.list;name='also '+rdAccWords(x.list);await rdSetAcc(me.src,me.id,v)}
      else if(h==='m'){v=x.key;name=x.name;if(x.isNew){const had=matsFor(now.type).includes(v);if(!await addOwnMaterial(now.type,v))throw new Error('That material couldn’t be added.');added=!had}await rdSetMat(me.src,me.id,v)}
      else{if(how==='existing'){v=x.ex;name=h==='c'?cap1(colName(v)):cap1(patName(v))}else{const a=h==='c'?await rdAddCol(now,x):await rdAddPat(now,x);v=a.key;added=a.added;name=x.name}
        if(h==='c'&&CUSTOM_COL[v])await ownColOffer(v,now.type,false);   // an own colour of another kind: offered for this one too
        await rdSet(me.src,me.id,h==='c'?'primaryColor':'pattern',v)}
      x.done='used';x.usedName=name;
      if(!rdLast||rdLast.run!==me.run)rdLast={src:me.src,id:me.id,run:me.run,c:null,p:null,m:null,a:null};rdLast[h]={prev,added:added?v:null,name,kind:h==='c'?'colors':h==='m'?'materials':h==='a'?'accents':'patterns',type:now.type}}}
  catch(e){me.applying=false;toast(e.message||'That could not be set.');rdRender();return}
  me.applying=false;rdAfter()}
/* the material set by the reading: the Add card's field (setQField: it then counts as chosen) or the item's (setItemField) */
async function rdSetMat(src,id,v){if(src==='q'){const i=queue.findIndex(x=>x&&x.id===id);if(i>=0)setQField(i,'material',v)}else await setItemField(id,'material',v)}
/* "Use both" / "Use all": every card's main action; a card with none (the item's own already, a material the owner set) is kept */
async function rdBoth(){const me=rd;if(!me||me.applying)return;const it=rdItem(me.src,me.id);if(!it)return;
  const acts=RD_HALVES.filter(h=>me[h]&&!me[h].na&&!me[h].done).map(h=>[h,rdMain(it,me,h)]);
  for(const [h,a] of acts)if(!a)me[h].done='keep';const use=acts.filter(a=>a[1]);if(use.length)await rdUse(use);else rdAfter()}
/* after a tap: every card decided closes the sheet (the toast says what changed, with Undo); otherwise the sheet shows what is left */
function rdAfter(){const me=rd;if(!me)return;const left=RD_HALVES.filter(h=>me[h]&&!me[h].na&&!me[h].done);
  if(left.length){rdRender();rdRefresh(me.src,me.id);return}
  const L=rdLast&&rdLast.run===me.run?rdLast:null;rdClose();
  const ch=L?[L.c&&'color',L.a&&'also-has colors',L.p&&'texture',L.m&&'material'].filter(Boolean):[];
  if(ch.length)toast(cap1(ch.length>1?ch.slice(0,-1).join(', ')+' and '+ch.at(-1):ch[0])+' updated.',4000,{label:'Undo',fn:rdUndoAll})}
/* Undo: the fields as they were, and a color or pattern this reading added taken out again when nothing else uses it */
async function rdRestore(src,id,half){const it=rdItem(src,id);
  if(it){for(const [k,v] of Object.entries(half.prev)){if(v===undefined)delete it[k];else it[k]=v}
    if(src==='q'){if(it.texCanvas)generateSwatch(it);queueMicrotask(addKeep)}else{if(it.swSrc==='tex')await refreshSwatch(it);await put(it);planDirty()}}
  if(half.kind==='accents')return;
  if(half.kind==='materials'){if(half.added&&![...items,...queue].some(x=>x&&x.type===half.type&&x.material===half.added))await removeOwnMaterial(half.type,half.added);return}   // (an own material this reading added)
  if(half.added&&![...items,...queue].some(x=>x&&[x.primaryColor,x.secondaryColor,x.tertiaryColor,x.pattern].includes(half.added)))await removeCustom(half.kind,half.added)}
async function rdUndo(h){const L=rdLast;if(!L||!L[h])return;const half=L[h];L[h]=null;await rdRestore(L.src,L.id,half);
  if(rd&&rd.run===L.run&&rd[h])rd[h].done=null;if(!L.c&&!L.p&&!L.m&&!L.a&&rdLast===L)rdLast=null;rdRefresh(L.src,L.id);if(rd)rdRender()}
async function rdUndoAll(){const L=rdLast;if(!L)return;for(const h of ['a','m','p','c'])if(L[h])await rdUndo(h);toast('Put back as it was.')}
/* the card left on the page after a reading set something: the new drawing, what changed, Undo */
function rdDoneHtml(src,id,it){const L=rdLast;if(!L||L.src!==src||L.id!==id||(!L.c&&!L.p&&!L.m&&!L.a)||(rd&&rd.run===L.run))return '';it=it||rdItem(src,id);if(!it)return '';
  const names=[L.c&&L.c.name,L.a&&L.a.name,L.p&&L.p.name,L.m&&L.m.name].filter(Boolean),add=[L.c&&L.c.added&&'colors',L.p&&L.p.added&&'patterns',L.m&&L.m.added&&'materials'].filter(Boolean);
  return `<div class="rddone" id="rd-done" role="status"><span class="rddraw" aria-hidden="true">${itemThumb({...it,photo:undefined})}</span><span class="rddtx"><b>${esc(names.join(' and '))} set</b>${add.length?`<small>Added to your ${add.join(' and ')}.</small>`:''}</span><button type="button" class="rdlink" id="rd-undo" data-act="rdUndoAllTap">Undo</button></div>`}
/* "Read color and texture from close-up": the button, the reading sheet's cards, its bar, the card left on the page */
function rdReadTap(el){rdStart(el.dataset.src,el.dataset.id)}
function rdKeepTap(el){rdKeep(el.dataset.h)}
function rdChangeTap(el){rdChange(el.dataset.h)}
function rdUndoTap(el){rdUndo(el.dataset.h)}
function rdUseTap(el){rdUse([[el.dataset.h,el.dataset.how]])}
function rdBothTap(){rdBoth()}
function rdCloseTap(){rdClose()}
function rdAgainTap(){rdRun(rd.src,rd.id)}
function rdUndoAllTap(){rdUndoAll()}
/* a close-up retaken from the New color sheet and from the reading sheet (ui.js closeupBtn, cuGot) */
function rdRetakeFile(el,ev,f){cuGot(el,f,x=>rdRetake(x))}
/* the tests' access point (tests/hook.js): the names only the tests use; the app never reads HOOK */
globalThis.HOOK={__proto__:globalThis.HOOK||null,get rd(){return rd},set rd(v){rd=v},rdAccOf,rdClose,rdColOf,get rdLast(){return rdLast},rdOpen,rdRender,rdRetake,rdRun,rdUndoAll};
export {rd,rdLast,RD_LOOKUPS,rdOff,rdCost,rdCostLine,rdEditorBtn,rdAddBtn,rdStart,rdRetake,rdRun,rdColOf,rdOpen,rdClose,rdAccOf,rdRender,rdUndoAll,rdDoneHtml};
acts({rdReadTap,rdKeepTap,rdChangeTap,rdUndoTap,rdUseTap,rdBothTap,rdCloseTap,rdAgainTap,rdUndoAllTap,rdRetakeFile});
