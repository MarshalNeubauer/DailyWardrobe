/* Daily Wardrobe: the color sheet's "+ New color" and "+ New pattern or texture" states (split from colpick.js, R2-b, 2026-11-30: code moved unchanged; colpick.js imports it last and re-exports its names, so no importer changed) */
import {$,COLORS,COLS_BY,CUSTOM_COL,CUSTOM_PAT,LUMS,PATS_BY,TYPES,colBaseFor,colName,colsFor,hexRgb,isConnected,normPat,ownColFind,paperCloth,patBase,patName,primaryCol,settings,esc,aiOff,readLive,READ_OFF} from './core.js';
import {srcOk} from './photo-keys.js';
import {cap1,cardOf,aiGate} from './app.js';
import {paperCopy,paperNow,paperOf} from './measure.js';
import {NEED_CONN,closeupBtn,cuGot,tell} from './ui.js';
import {toast} from './toast.js';
import {addCustomColor,addCustomPattern,groupOf,renderCustomUI} from './own-lists.js';
import {itemThumb,swatchSVG} from './draw.js';
import {describeEstimate} from './tag-request.js';
import {showCost} from './settings.js';
import {CHECK_PATS,MOTIF_PATS,STRIPE_PATS} from './detect.js';
import {acts} from './act.js';
import {LOOK_COATS,lookOn} from './look-base.js';
import {replaceTexture} from './item-photo.js';
import {acct} from './who.js';
import {colPick,colTarget,openColPick,closeColPick,SW_GRAB,useColPick,renderColPick,NEW_COL,patChoices,patVar} from './colpick.js';
/* ---- "+ New colour" and "+ New pattern or texture" (2026-11-15, the owner's approved design in C:\code\audit-2026-11-13\custom-colour-texture):
   states of this sheet (colPick.newc = {kind 'colour'|'pattern', from 'pick'|'add'|'settings', hex, h/s/v, name, desc, state, res, base,
   types, accent, look, closeOn, err}), drawn into #col-sheet with ‹ back to the list. "Describe it to Claude" posts to the worker's
   /describe (describeAsk; its answer fills the shade, the name, what it behaves like, and for a pattern its drawing recipe, the look);
   "Pick the shade" is a square and a hue bar with a hex field (all three in step); "Add … and use it" adds it to the owner's colours or
   patterns (addCustomColor / addCustomPattern: settings.custom, synced; testers' own too) and sets the field as a pick does. Opened from
   the "Your colours" / "Your patterns" tile of the picker, from the Add card's offer (Claude's newColor / newPattern, a colour measured
   far from every listed one: openColForm / openPatForm, own-lists.js) and from Settings (openCustomNew: no item, a "For" choice). ---- */
const CN_SAMPLE={suit:'navy',blazer:'navy',pants:'charcoal',shirt:'white',tie:'navy',socks:'navy',shoes:'brown',belt:'brown',overcoat:'charcoal',raincoat:'khaki',pocketsquare:'white',tee:'white',polo:'navy',henley:'cream',sweater:'navy',sweatshirt:'grey',hoodie:'grey',qzip:'navy',cardigan:'charcoal',chore:'navy',blouse:'khaki',tieclip:'silver',cufflinks:'silver',watch:'brown'};
const CN_DESC_MAX=120,CN_SUITING=['suit','blazer','pants'];
const cnHex=h=>/^#[0-9a-f]{6}$/i.test(String(h||'').trim())?String(h).trim().toLowerCase():null;
const cnHsv=hex=>{const [r,g,b]=hexRgb(hex).map(v=>v/255),mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;let h=0;
  if(d){h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;h*=60;if(h<0)h+=360}return [h,mx?d/mx*100:0,mx*100]};
const cnFromHsv=(h,s,v)=>{s/=100;v/=100;const f=n=>{const k=(n+h/60)%6;return v-v*s*Math.max(0,Math.min(k,4-k,1))};return '#'+[f(5),f(3),f(1)].map(x=>Math.round(Math.max(0,Math.min(1,x))*255).toString(16).padStart(2,'0')).join('')};
const cnDWord=d=>d<=3?'the same to the eye':d<=6?'a slight difference':d<=10?'a clear difference':'quite different';
/* the item drawn in a shade or a pattern not added yet: a stand-in key for the one drawing (COLORS / CUSTOM_PAT), taken out again */
function cnDrawn(it,hex,k,big){const P='cnprev',f=!k||k==='pattern'?'primaryColor':k;COLORS[P]=hex;delete LUMS[P];
  try{return itemThumb({...it,[f]:P,...(f==='primaryColor'?{color:undefined,shade:0,swatch:undefined,swSrc:undefined}:{})},big)}finally{delete COLORS[P];delete LUMS[P]}}
function cnWithPat(it,nc,fn){const P='own-cnprev';CUSTOM_PAT[P]={key:P,name:nc.name||'new pattern',base:cnPatBase(it,nc),look:nc.look||null,types:[]};
  try{return fn(patVar(it,P))}finally{delete CUSTOM_PAT[P]}}
const cnColBase=(it,nc)=>nc.base&&COLORS[nc.base]&&!CUSTOM_COL[nc.base]?nc.base:nc.res&&nc.res.plansAs&&COLORS[nc.res.plansAs]?nc.res.plansAs:colBaseFor(nc.hex,it.type,nc.accent)||'grey';
const cnPatBase=(it,nc)=>{const l=(PATS_BY[it.type]||['solid']).filter(p=>!CUSTOM_PAT[p]),b=nc.base||(nc.res&&nc.res.plansAs)||patBase(normPat(it.type,it.pattern))||'solid';return l.includes(b)?b:'solid'};
/* what a lookup costs: the owner sees cents (describeEstimate), a tester the lookups left today (no costs for testers: showCost) */
function cnLeft(){const m=acct.me;return m&&m.caps&&m.caps.describe!=null?{left:Math.max(0,m.caps.describe-(+(m.used&&m.used.describe)||0)),cap:m.caps.describe}:null}
function cnCost(kind,close){if(!isConnected())return NEED_CONN;if(aiOff('read'))return READ_OFF;
  if(!showCost()){const l=cnLeft();return l?`${l.left} of ${l.cap} lookup${l.cap===1?'':'s'} left today`:'Counts toward today’s lookups'}
  return `About ${Math.max(1,Math.round(describeEstimate(kind,close)*100))}¢${close?' with the close-up':''}`}
function openColNew(o={}){if(!colPick)return;const it=colTarget();if(!it)return;
  const accent=colPick.src==='s'?!!o.accent:colPick.k!=='primaryColor',m=it.meas&&cnHex(it.meas.hex),sel=colPick.sel;
  const hex=cnHex(o.hex)||(sel&&sel!=='none'&&sel!==NEW_COL&&COLORS[sel]?COLORS[sel]:null)||m||'#7a3b47',[h,s,v]=cnHsv(hex);
  colPick.newc={kind:'colour',from:o.from||'pick',hex,h,s,v,name:o.name?cap1(o.name):'',desc:o.desc||'',state:'idle',res:null,base:null,types:groupOf(it.type),accent,err:'',closeOn:false,closeSet:false};
  cnPaperDefault(colPick.newc);renderColPick();const el=$('#col-sheet');if(el)el.scrollTop=0;const b=$('#col-sheet .cnback');if(b)b.focus({preventScroll:true})}
/* white paper in the close-up (2026-11-15, photo-wb-mockups 07-10): the colour sheet's "Also show Claude my close-up" starts ticked when the
   close-up has white paper and unticked when not (until the owner taps it: closeSet); the paper line under both sheets' boxes */
const cnHasClose=it=>!!(colPick&&colPick.src!=='s'&&it&&it.texture);
function cnPaperDefault(nc){const it=colTarget();if(!cnHasClose(it))return;const set=r=>{if(!nc.closeSet&&nc.kind==='colour')nc.closeOn=!!(r&&r.ref)};const r=paperNow(it);
  if(r){set(r);return}paperOf(it).then(r=>{if(!colPick||colPick.newc!==nc||!r)return;set(r);renderColPick(true)})}
function cnToggleClose(){const nc=colPick&&colPick.newc;if(!nc)return;nc.closeOn=!nc.closeOn;nc.closeSet=true;renderColPick(true)}
const cnRetakeHtml=()=>colPick&&colPick.src==='e'?' '+closeupBtn({label:'Retake close-up',cls:'linkbtn wbretake',mode:'retake',act:' data-act-change="cnRetakeFile"',cloth:paperCloth(colTarget()||{})}):'';   // the close-up chooser on a touch screen (ui.js)
async function cnRetake(f){const nc=colPick&&colPick.newc;if(!nc||colPick.src!=='e'||!f)return;const id=colPick.ref;await replaceTexture(id,f);
  if(!colPick||colPick.newc!==nc)return;nc.closeSet=false;await paperOf(colTarget());if(!colPick||colPick.newc!==nc)return;cnPaperDefault(nc);renderColPick(true)}
function cnPaperLine(kind){const it=colTarget();if(!cnHasClose(it))return '';const r=paperNow(it);if(!r)return '';
  const ok=t=>`<p class="wbst ok" id="cn-paper"><span class="ic" aria-hidden="true">✓</span><span class="tx">${t}</span></p>`,no=t=>`<p class="wbst no" id="cn-paper"><span class="ic" aria-hidden="true">!</span><span class="tx">${t}</span></p>`;
  if(kind==='pattern')return r.ref?ok('White paper found: the colors read true.'):no('No white paper: the weave reads fine, the colors may be off.');
  return r.ref?ok('White paper found: the color reads true.'):no((r.warm?'No white paper, and the light looks warm: it may read yellower.':'No white paper in this close-up: the color may be off.')+cnRetakeHtml())}
/* on Claude's colour: what the light did to the close-up it was shown (nc.sent, set when asked) */
function cnLightNote(nc){const s=nc.sent;if(!s||s.wb!==false)return '';
  return s.warm?`<div class="cnwarm" id="cn-warm" role="note"><span aria-hidden="true">☀︎</span><span>Taken in warm light — the color may be yellower than the cloth; add white paper for a truer color.${cnRetakeHtml()?'<br>'+cnRetakeHtml():''}</span></div>`
    :`<p class="cnwhy cnnopaper" id="cn-warm">No white paper in the close-up, so this shade is a best guess from the photo as taken.</p>`}
function openPatNew(o={}){if(!colPick)return;const it=colTarget();if(!it)return;
  colPick.newc={kind:'pattern',from:o.from||'pick',name:o.name?cap1(o.name):'',desc:o.desc||'',state:'idle',res:null,base:o.base||null,look:null,types:CN_SUITING.includes(it.type)?CN_SUITING.slice():[it.type],closeOn:false,err:''};
  cnPaperDefault(colPick.newc);renderColPick();const el=$('#col-sheet');if(el)el.scrollTop=0;const b=$('#col-sheet .cnback');if(b)b.focus({preventScroll:true})}
function cnSetType(t){const nc=colPick&&colPick.newc;if(!nc||colPick.src!=='s')return;const f=colPick.fake;f.type=t;f.primaryColor=CN_SAMPLE[t]||'navy';f.pattern='solid';
  nc.types=nc.kind==='pattern'?(CN_SUITING.includes(t)?CN_SUITING.slice():[t]):groupOf(t);nc.base=null;renderColPick(true)}
function colNewBack(){const nc=colPick&&colPick.newc;if(!nc)return;if(nc.from==='pick'){colPick.newc=null;renderColPick();const el=$('#col-sheet');if(el)el.scrollTop=0}else closeColPick()}
/* the shade picked by hand: the square (saturation across, brightness down), the hue bar and the hex field, kept in step; while a finger
   moves only the thumbs, the swatches, the field and the drawn item change (cnLive, cnFigLive), and the sheet is drawn again when it lifts */
/* the drawn item follows the finger and the hex being typed (the owner's ask, 2026-11-15): only the figure is redrawn, at most once a
   frame (requestAnimationFrame); about 3-4 ms in Chromium at 4× CPU throttling, 1 ms in WebKit (tests/colnew.test.js) */
let cnFigRaf=0;
function cnFigLive(){if(cnFigRaf)return;cnFigRaf=requestAnimationFrame(()=>{cnFigRaf=0;const nc=colPick&&colPick.newc,it=nc&&nc.kind==='colour'&&colTarget();
  const d=it&&/** @type {HTMLElement} */(document.querySelector('#col-sheet .cpph.cpfig .cpdraw'));if(!d||d.dataset.hex===nc.hex)return;d.dataset.hex=nc.hex;d.innerHTML=cnDrawn(it,nc.hex,colPick.src==='s'?'primaryColor':colPick.k)})}
function cnLive(){const nc=colPick&&colPick.newc;if(!nc)return;const hx=nc.hex,q=s=>/** @type {HTMLInputElement} */(document.querySelector('#col-sheet '+s));
  const sq=q('#cn-sq'),th=q('#cn-sq .cnthumb'),hu=q('#cn-hue i'),hi=q('#cn-hex'),big=q('.cpbig');
  if(sq){sq.style.setProperty('--h',String(Math.round(nc.h)));sq.setAttribute('aria-valuetext',hx.toUpperCase())}if(th){th.style.left=nc.s.toFixed(1)+'%';th.style.top=(100-nc.v).toFixed(1)+'%';th.style.background=hx}
  if(hu){hu.style.left=(nc.h/360*100).toFixed(1)+'%';hu.style.background=`hsl(${Math.round(nc.h)},100%,50%)`;/** @type {Element} */(hu.parentNode).setAttribute('aria-valuenow',String(Math.round(nc.h)))}
  if(hi&&document.activeElement!==hi)hi.value=hx.toUpperCase();/** @type {NodeListOf<HTMLElement>} */(document.querySelectorAll('#col-sheet [data-cnsw]')).forEach(e=>{e.style.background=hx});
  if(big){big.style.background=hx;const c=big.querySelector('figcaption');if(c&&!nc.name.trim())c.textContent=hx.toUpperCase()}cnFigLive()}
function cnSetHsv(h,s,v,redraw){const nc=colPick&&colPick.newc;if(!nc)return;nc.h=Math.max(0,Math.min(359.9,h));nc.s=Math.max(0,Math.min(100,s));nc.v=Math.max(0,Math.min(100,v));nc.hex=cnFromHsv(nc.h,nc.s,nc.v);cnLive();if(redraw){cancelAnimationFrame(cnFigRaf);cnFigRaf=0;renderColPick(true)}}
function cnDrag(e,el,at){e.preventDefault();const a=/** @type {HTMLElement} */(document.activeElement);if(a&&a.id==='cn-hex')a.blur();   // (preventDefault keeps the focus where it was: a hex being typed is left, so it follows the finger)
try{el.setPointerCapture(e.pointerId)}catch(x){}const r=el.getBoundingClientRect(),mv=ev=>at((ev.clientX-r.left)/r.width,(ev.clientY-r.top)/r.height,false);mv(e);
  const up=ev=>{el.removeEventListener('pointermove',mv);el.removeEventListener('pointerup',up);el.removeEventListener('pointercancel',up);at((ev.clientX-r.left)/r.width,(ev.clientY-r.top)/r.height,true)};
  el.addEventListener('pointermove',mv);el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up)}
/* (the square's and the hue bar's handlers, act.js: el is the slider, e the event) */
function cnSqPress(el,e){const nc=colPick&&colPick.newc;if(!nc)return;cnDrag(e,el,(x,y,end)=>cnSetHsv(nc.h,Math.max(0,Math.min(1,x))*100,(1-Math.max(0,Math.min(1,y)))*100,end))}
function cnHuePress(el,e){const nc=colPick&&colPick.newc;if(!nc)return;cnDrag(e,el,(x,y,end)=>cnSetHsv(Math.max(0,Math.min(1,x))*359.9,nc.s,nc.v,end))}
function cnSqKey(el,e){const nc=colPick&&colPick.newc,d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key];if(!nc||!d)return;e.preventDefault();e.stopPropagation();cnSetHsv(nc.h,nc.s+d[0],nc.v+d[1],false)}
function cnHueKey(el,e){const nc=colPick&&colPick.newc,d={ArrowLeft:-1,ArrowRight:1,ArrowDown:-1,ArrowUp:1}[e.key];if(!nc||!d)return;e.preventDefault();e.stopPropagation();cnSetHsv(nc.h+d,nc.s,nc.v,false)}
function cnSlideUp(el,e){if(!/^Arrow/.test(e.key))return;renderColPick(true);const n=document.getElementById(el.id);if(n)n.focus({preventScroll:true})}
/* done 'blur' (the hex field's change, when it loses the focus): updated in place, never by drawing the sheet again. The Name and hex fields
   redrew the whole sheet on change, i.e. on the blur a tap elsewhere causes, between the finger going down and the click: the button under
   the finger ("Add … and use it") was replaced and the first tap did nothing (picker audit 2026-11-17 #1) */
/* (on 'blur' the shade itself was already taken as it was typed, oninput: a change that arrives later, after the square was dragged
   with the field still focused, mustn't put the typed shade back) */
function cnHexIn(v,done){const nc=colPick&&colPick.newc;if(!nc)return;
  if(done==='blur'){const f=$('#cn-hex');if(f)f.value=nc.hex.toUpperCase();cnLive();cnBaseLive();return}
  const h=cnHex(v.startsWith('#')?v:'#'+v);if(!h)return;nc.hex=h;[nc.h,nc.s,nc.v]=cnHsv(h);if(done)renderColPick(true);else cnLive()}
/* "Behaves like" follows the shade (cnColBase) while the owner hasn't chosen it */
function cnBaseLive(){const nc=colPick&&colPick.newc,it=colTarget(),s=$('#cn-base');if(!nc||!it||!s||nc.kind!=='colour')return;const b=cnColBase(it,nc);
  if(![...s.options].some(o=>o.value===b)){const o=document.createElement('option');o.value=b;o.textContent=cap1(colName(b));s.append(o)}s.value=b}
/* the name as it is typed: the button, the big swatch's caption, "Add … anyway" and (a color) "How the app uses it", all in place:
   nothing redraws the sheet, so a tap on Add straight from the field works the first time */
function cnName(v){const nc=colPick&&colPick.newc;if(!nc)return;nc.name=v;const n=cap1(v.trim()),b=$('#cn-add');if(b&&!b.dataset.use){b.disabled=!n;b.textContent=n?`Add ${n}${colPick.src==='s'?'':' and use it'}`:nc.kind==='pattern'?'Add pattern':'Add color'}
  const c=document.querySelector('#col-sheet .cpbig figcaption');if(c)c.textContent=n||(nc.kind==='pattern'?'Not set yet':nc.hex.toUpperCase());
  if(nc.kind!=='colour')return;const a=$('#cn-anyway');if(a){a.disabled=!n;a.textContent=`Add ${n||'it'} anyway`}
  const how=$('#cn-how');if(how)how.hidden=!(nc.res||n||colPick.src==='s')}
function cnToggleType(t){const nc=colPick&&colPick.newc;if(!nc)return;nc.types=nc.types.includes(t)?nc.types.filter(x=>x!==t):[...nc.types,t];renderColPick(true)}
/* ask Claude (POST /describe): the words, the item's kind and colours, the owner's own colours and patterns, the close-up when asked */
async function describeAsk(){const nc=colPick&&colPick.newc,it=colTarget();if(!nc||!it||nc.state==='busy')return;if(!isConnected()){tell(NEED_CONN);return}if(aiOff('read')){tell(READ_OFF);return}
  const ta=$('#cn-text');if(ta)nc.desc=ta.value;const text=String(nc.desc||'').replace(/[<>]/g,' ').replace(/\s+/g,' ').trim().slice(0,CN_DESC_MAX);
  if(!text){nc.err='Describe it first, in a few words.';renderColPick(true);return}
  const pat=nc.kind==='pattern',body={what:pat?'pattern':'colour',text,type:it.type,field:!pat&&nc.accent?'accent':'primary',
    colours:{main:primaryCol(it),second:it.secondaryColor||null,third:it.tertiaryColor||null},pattern:normPat(it.type,it.pattern),custom:settings.custom||{}};
  nc.state='busy';nc.err='';renderColPick(true);
  // the close-up when ticked, white-balanced from its paper (wb true) or as taken (wb false); no close-up, no wb (paperCopy, measure.js)
  let sent=null;if(nc.closeOn&&cnHasClose(it)){const c=await paperCopy(it),r=paperNow(it);body.closeup=c.closeup;body.wb=c.wb;sent={wb:c.wb,warm:!c.wb&&!!(r&&r.warm)}}
  if(!colPick||colPick.newc!==nc)return;
  if(!await aiGate('read')){if(colPick&&colPick.newc===nc){nc.state='idle';renderColPick(true)}return}   // the consent first: nothing is sent before it
  const w=localStorage.getItem('worker_url')||'';let r=null,j={};
  try{r=await fetch(new URL('describe',w.replace(/\/*$/,'/')).href,{method:'POST',headers:{'content-type':'application/json','x-app-token':localStorage.getItem('app_token')||''},body:JSON.stringify(body)});j=await r.json().catch(()=>({}))}catch(e){r=null}
  if(!colPick||colPick.newc!==nc)return;   // closed meanwhile
  {const me=acct.me;if(r&&r.ok&&me&&me.used)me.used.describe=(+me.used.describe||0)+1}
  if(r&&r.status===429){nc.state='limit';nc.limit=j.message||'Today’s color and pattern lookups are used up. They start again at midnight UTC.'}
  else if(!r||!r.ok){nc.state='err';nc.detail=showCost()&&(j.detail||j.message)||''}
  else if(pat?j.kind==='pattern':j.kind==='colour'||j.kind==='several'){nc.res=j;nc.base=null;nc.sent=sent;
    if(pat){nc.name=cap1(j.name||nc.name);nc.look=j.look&&j.look.layout&&j.look.layout!=='none'?j.look:null;nc.state=j.match==='existing'&&patChoices(it).includes(j.existing)&&j.existing!==NEW_COL?'reuse':'result'}
    else{nc.hex=cnHex(j.hex)||nc.hex;[nc.h,nc.s,nc.v]=cnHsv(nc.hex);nc.name=cap1(j.name||nc.name);nc.state=+j.dE<=3&&COLORS[j.existing]?'dup':'result'}}
  else{nc.state='kind';nc.answer=j.kind;nc.ask=j.ask||'';nc.res=null}
  renderColPick(true)}
/* "Describe it to Claude": the box, the cost or what is left, Ask; the limit and connection notes */
function cnAskBox(nc,kind,hint,ph){const on=readLive(),busy=nc.state==='busy',l=!showCost()?cnLeft():null,spent=l&&l.left<=0;
  const lim=nc.state==='limit'||spent?`<div class="cnlim" role="status"><span aria-hidden="true">⏳</span><span><b>${esc(nc.state==='limit'?nc.limit:`Today’s limit of ${l.cap} color and pattern lookups is used up.`)}</b>${nc.state==='limit'?'':'It starts again at midnight UTC. '}You can still ${kind==='pattern'?'set it yourself':'pick the shade yourself'} below.</span></div>`:'';
  const close=cnHasClose(colTarget())?`<button type="button" class="cnchk" id="${kind==='pattern'?'pn':'cn'}-close" role="checkbox" aria-checked="${!!nc.closeOn}" data-act="cnCloseupTap"${busy?' disabled':''}><i class="${nc.closeOn?'on':''}" aria-hidden="true"></i><span>Also send my close-up</span></button>${cnPaperLine(kind)}`:'';
  const row=busy?`<div class="cnaskrow" role="status"><span class="spin" aria-hidden="true"></span><small><b class="cnbusy">${kind==='pattern'?'Working out the weave…':'Finding the shade…'}</b><br>A few seconds.</small></div>`
    :`<div class="cnaskrow"><small id="cn-cost">${esc(cnCost(kind,!!nc.closeOn&&!!close))}</small><button type="button" class="cpaskbtn${nc.res?' ghost':''}" id="cn-ask" data-act="cnAskTap"${on&&nc.state!=='limit'&&!spent?'':' disabled'}>${nc.res?'Ask again':'Look it up'}</button></div>`;
  return `<div class="cpask cnask"><div class="cpasktx"><b>Describe it</b><small>${hint}</small></div>
<textarea class="cntext" id="cn-text" dir="auto" rows="2" maxlength="${CN_DESC_MAX}" aria-label="Describe it" placeholder="${ph}"${nc.state==='limit'||spent||busy?' disabled':''} data-act-input="cnDescType" data-act-keydown="cnDescKey">${esc(nc.desc||'')}</textarea>${close}${row}${lim}</div>`}
/* an answer that isn't what this sheet adds (a pattern described on the colour sheet, a material, unclear words) */
function cnKindCard(nc){const k=nc.answer,other=k==='pattern'&&nc.kind==='colour'?'patterns':k==='colour'&&nc.kind==='pattern'?'colors':'';
  const head=k==='pattern'?'That sounds like a pattern':k==='colour'?'That sounds like a color':k==='material'?'That sounds like a material':nc.kind==='pattern'?'That isn’t a pattern yet':'That isn’t a color yet';
  return `<div class="cnres warn" id="cn-kind"><div class="cpasktx"><b>${head}</b><small>${esc(nc.ask||'')}</small></div>${other&&colPick.src!=='s'?`<div class="cnbtns"><button type="button" class="cpaskbtn ghost" data-act="cnKindTap">Open ${other}</button></div>`:''}</div>`}
function cnSwitch(){const nc=colPick&&colPick.newc;if(!nc)return;const {src,ref}=colPick,desc=nc.desc;closeColPick();
  if(nc.kind==='colour'){openColPick(src,ref,'pattern');openPatNew({from:'add',desc})}else{openColPick(src,ref,'primaryColor');openColNew({from:'add',desc})}}
const cnErrCard=(nc,what)=>`<div class="cnres cnerr" id="cn-err"><div class="cpasktx"><b>No answer this time</b><small>The ${what==='colour'?'color':what} couldn’t be looked up just now. Try again later, or ${what==='colour'?'pick the shade':'set it'} yourself below.${nc.detail?` (${esc(nc.detail)})`:''}</small></div><div class="cnbtns"><button type="button" class="cpaskbtn" data-act="cnAskTap">Try again</button></div></div>`;
function renderColNew(keep){const el=$('#col-sheet'),it=colTarget(),nc=colPick&&colPick.newc;if(!el||!it||!nc)return;const y=el.scrollTop,src=colPick.src,hex=nc.hex,r=nc.res;
  const ex=r&&r.existing&&COLORS[r.existing]?r.existing:null,exName=ex?cap1(colName(ex)):'',name=cap1(String(nc.name||'').trim());
  const prefer=ex&&(nc.state==='dup'||(nc.state==='result'&&+r.dE<=6&&r.match==='existing'))?'existing':'new',base=cnColBase(it,nc);
  const pic=src!=='s'&&colPick.k==='primaryColor'&&it.texture?it.texture:null;
  const fig=pic?`<img src="${srcOk(pic)}" alt="Your close-up">`:`<div class="cpdraw">${cnDrawn(it,hex,src==='s'?'primaryColor':colPick.k)}</div>`;
  let res='';
  if((nc.state==='result'||nc.state==='dup')&&r){const d=+r.dE||0;
    res=nc.state==='dup'?`<div class="cnres" id="cn-res"><div class="cnreshd"><span class="cnresw" style="background:${COLORS[ex]}"></span><span><span class="cneyebrow">You already have it</span><b>That’s your ${esc(colName(ex))}</b><small>${esc(cap1(r.name||'It'))} is ${d.toFixed(1)} ΔE from ${esc(colName(ex))}: ${cnDWord(d)}.</small></span></div>${cnLightNote(nc)}
${r.why?`<p class="cnwhy">“${esc(r.why)}”</p>`:''}<div class="cnbtns"><button type="button" class="cpaskbtn ghost" id="cn-anyway" data-act="cnAddTap"${name?'':' disabled'}>Add ${esc(name||'it')} anyway</button></div></div>`
    :`<div class="cnres" id="cn-res"><div class="cnreshd"><span class="cnresw" style="background:${r.hex}"></span><span><span class="cneyebrow">Suggested color</span><b>${esc(cap1(r.name||'')||r.hex.toUpperCase())}</b><small>${r.hex.toUpperCase()} · ${esc(r.confidence||'medium')} confidence</small></span></div>
<ul class="cnfacts"><li><span>In outfits</span><span class="cnch" style="background:${COLORS[r.plansAs]||'transparent'}"></span><span>behaves like <b>${esc(colName(r.plansAs))}</b></span></li>
${ex?`<li><span>Nearest yours</span><span class="cnch" style="background:${COLORS[ex]}"></span><span>${esc(exName)}</span><span class="cnde">${cnDWord(d)} · ΔE ${d.toFixed(1)}</span></li>`:''}</ul>${cnLightNote(nc)}
${r.fitsType===false?`<p class="cnwhy">Unusual for ${esc((TYPES[it.type]||'this item').toLowerCase())}, but you can still add it.</p>`:''}${r.why?`<p class="cnwhy">“${esc(r.why)}”</p>`:''}${r.ask?`<p class="cnwhy">${esc(r.ask)}</p>`:''}
${ex?`<div class="cnbtns">${prefer==='existing'?`<button type="button" class="cpaskbtn ghost" id="cn-anyway" data-act="cnAddTap"${name?'':' disabled'}>Add ${esc(name||'it')} anyway</button>`:`<button type="button" class="cpaskbtn ghost" id="cn-use" data-act="cnUseOldTap">Use ${esc(exName)} instead</button>`}</div>`:''}</div>`}
  if(nc.state==='err')res=cnErrCard(nc,'colour');if(nc.state==='kind')res=cnKindCard(nc);
  const bases=[...new Set([...(src==='s'||COLS_BY[it.type]?colsFor(it.type,nc.accent):Object.keys(COLORS)).filter(c=>COLORS[c]&&!CUSTOM_COL[c]),base])];
  // (always drawn, hidden until there is a name: cnName shows it as one is typed, so the field's blur needn't redraw the sheet, 2026-11-17)
  const fold=`<div class="cnsec" id="cn-how"${r||name||src==='s'?'':' hidden'}><b>How the app uses it</b>
<label class="cnfld">Behaves like (for the outfit rules)<select id="cn-base" data-act-change="cnBasePick">${bases.map(c=>`<option value="${c}"${c===base?' selected':''}>${esc(cap1(colName(c)))}</option>`).join('')}</select></label>
<span class="cnnote">Outfits treat it like this color; drawings and pictures use its own shade.</span>
<div class="cnfld cnoffer">Offer it for<div class="cnchips">${groupOf(it.type).map(t=>`<button type="button" class="cnchip${nc.types.includes(t)?' on':''}" aria-pressed="${nc.types.includes(t)}" data-act="cnTypeTap" data-t="${t}">${esc(TYPES[t])}</button>`).join('')}</div></div>
<button type="button" class="cnsw" id="cn-accent" role="switch" aria-checked="${!!nc.accent}" data-act="cnAccentTap"><span>Also for stripes and motifs</span><i class="${nc.accent?'on':''}" aria-hidden="true"></i></button></div>`;
  const bar=prefer==='existing'?`<button type="button" class="pri" id="cn-add" data-use="1" data-act="cnUseOldTap">Use ${esc(exName)}</button>`
    :`<button type="button" class="pri" id="cn-add" data-act="cnAddTap"${name?'':' disabled'}>${name?`Add ${esc(name)}${src==='s'?'':' and use it'}`:'Add color'}</button>`;
  el.innerHTML=`<div class="cptop">${SW_GRAB}<div class="pick-head"><button type="button" class="cnback" data-act="cnBackTap" aria-label="${nc.from==='pick'?'Back to colors':'Close'}">‹</button><b id="col-title">New color</b><button class="pick-x" data-act="cpCloseTap" aria-label="Close">×</button></div>
<div class="cpcmp"><figure class="cpph${pic?'':' cpfig'}">${fig}<figcaption>${pic?'Your close-up':`Your ${esc((TYPES[it.type]||'item').toLowerCase())}, drawn`}</figcaption></figure><figure class="cpbig" style="background:${hex}"><figcaption>${esc(name||hex.toUpperCase())}</figcaption></figure></div></div>
${src==='s'?`<label class="cnfld cnfor">For<select id="cn-for" data-act-change="cnForPick">${Object.keys(COLS_BY).map(t=>`<option value="${t}"${t===it.type?' selected':''}>${esc(TYPES[t])}</option>`).join('')}</select></label>`:''}
${cnAskBox(nc,'colour','Say it as you’d tell a tailor. The shade is found and checked against your colors.','e.g. faded burgundy like old wine')}
${res}
<div class="cnsec"><b>${r?'Fine-tune the shade':'Or pick the shade'}</b>
<div class="cnsq" id="cn-sq" style="--h:${Math.round(nc.h)}" tabindex="0" role="slider" aria-label="Shade: saturation across, brightness down" aria-valuetext="${hex.toUpperCase()}" data-act-pointerdown="cnSqPress" data-act-keydown="cnSqKey" data-act-keyup="cnSlideUp"><i class="cnthumb" style="left:${nc.s.toFixed(1)}%;top:${(100-nc.v).toFixed(1)}%;background:${hex}"></i></div>
<div class="cnhue" id="cn-hue" tabindex="0" role="slider" aria-label="Hue" aria-valuemin="0" aria-valuemax="359" aria-valuenow="${Math.round(nc.h)}" data-act-pointerdown="cnHuePress" data-act-keydown="cnHueKey" data-act-keyup="cnSlideUp"><i style="left:${(nc.h/360*100).toFixed(1)}%;background:hsl(${Math.round(nc.h)},100%,50%)"></i></div>
<div class="cnrow"><label class="cnfld cnhex">Hex<input id="cn-hex" value="${hex.toUpperCase()}" maxlength="7" autocomplete="off" spellcheck="false" data-act-input="cnHexType" data-act-change="cnHexDone"><i data-cnsw style="background:${hex}"></i></label><label class="cnfld">Name<input id="cn-name" dir="auto" maxlength="24" value="${esc(nc.name||'')}" placeholder="e.g. Faded burgundy" data-act-input="cnNameType"></label></div></div>
${fold}
<div class="cpbar">${nc.err?`<p class="formerr cnbarerr" id="cn-error" role="alert">${esc(nc.err)}</p>`:''}${bar}</div>`;   /* the error sits in the sticky bar, over its button (W2-16-05: above the bar it was cut through by the bar's top edge) */
  if(keep)el.scrollTop=y}
async function colNewAdd(){const nc=colPick&&colPick.newc,it=colTarget();if(!nc||!it)return;const name=cap1(String(nc.name||'').trim());let key;
  // a colour of one's own by that name already (made for another kind, say): that one is used, and offered for this kind (useColPick),
  // not refused as "There is already a color with that name" (2026-11-16, the owner's coyote brown T-shirt)
  const had=nc.kind==='colour'&&colPick.src!=='s'?ownColFind(name):null;if(had){cnDone(had);return}
  try{key=nc.kind==='pattern'?await addCustomPattern({name,desc:(nc.res&&nc.res.description)||nc.desc||'',base:cnPatBase(it,nc),types:nc.types,look:nc.look||null})
    :await addCustomColor({name,hex:nc.hex,base:cnColBase(it,nc),types:nc.types,accent:nc.accent})}
  catch(e){nc.err=e.message||'That could not be added.';renderColPick(true);return}
  toast(`${name} added to your ${nc.kind==='pattern'?'patterns':'colors'}.`);cnDone(key)}
function cnUseExisting(){const nc=colPick&&colPick.newc;if(!nc||!nc.res)return;const ex=nc.res.existing;
  if(colPick.src==='s'){toast(`You already have ${nc.kind==='pattern'?patName(ex):colName(ex)}.`);closeColPick();return}cnDone(ex)}
/* the new colour or pattern (or the one already had) set in the field, as a pick is */
function cnDone(v){const nc=colPick.newc;if(colPick.src==='s'){closeColPick();renderCustomUI();return}
  if(colPick.src==='q'){const q=cardOf(colPick.ref);if(q){if(nc.kind==='pattern')q.newPattern=null;else if(colPick.k==='primaryColor')q.newColor=null}}
  colPick.newc=null;colPick.sel=v;useColPick()}
function renderPatNew(keep){const el=$('#col-sheet'),it=colTarget(),nc=colPick&&colPick.newc;if(!el||!it||!nc)return;const y=el.scrollTop,src=colPick.src,r=nc.res,name=cap1(String(nc.name||'').trim()),base=cnPatBase(it,nc);
  const pic=src!=='s'&&it.texture?it.texture:null,draw=(big)=>cnWithPat(it,nc,x=>itemThumb(x,big)),sw=()=>cnWithPat(it,nc,x=>swatchSVG(x,true));
  let res='';
  if((nc.state==='result'||nc.state==='reuse')&&r){const lk=nc.look,g=lk&&lk.tex&&lk.tex.grid,ex=r.existing;
    const plain=[...STRIPE_PATS,...CHECK_PATS,...MOTIF_PATS,'houndstooth','paisley','tonal-check'].includes(base)?'counts as a pattern':'counts as plain';
    const from=!lk?`the ${esc(patName(base))} drawing`:g?`a weave map (${g[0].length} × ${g.length})`:lk.motif?'its figure, in your colors':lk.layout==='stripes'?'its stripes, in your colors':'its check, in your colors';
    const bmp=g?`<span class="cnbmp" aria-hidden="true" style="grid-template-columns:repeat(${g[0].length},7px)">${g.join('').split('').map(c=>`<i class="${c==='1'?'on':''}"></i>`).join('')}</span>`:'';
    res=`<div class="cnres" id="cn-res"><div class="cnreshd"><span class="cnresw cnresp">${sw()}</span><span><span class="cneyebrow">Suggested pattern</span><b>${esc(cap1(r.name||patName(base)))}</b>${r.description?`<small>${esc(r.description)}</small>`:''}</span></div>
<ul class="cnfacts"><li><span>In outfits</span><span>plans like <b>${esc(patName(base))}</b> <span class="cntag">${plain}</span></span></li>
<li><span>Drawn from</span><span>${from}</span>${bmp?`<span class="cnde">${bmp}</span>`:''}</li>
${ex?`<li><span>Nearest yours</span><span>${esc(cap1(patName(ex)))}</span><span class="cnde">${r.match==='existing'?'names it already':ex===base?'drawn like it':'a different pattern'}</span></li>`:''}</ul>
${r.colourHint?`<p class="cnwhy">${esc(r.colourHint)}</p>`:''}${r.why?`<p class="cnwhy">“${esc(r.why)}”</p>`:''}
${ex&&patChoices(it).includes(ex)?`<div class="cnbtns">${nc.state==='reuse'?`<button type="button" class="cpaskbtn ghost" id="cn-anyway" data-act="pnAnywayTap">Add a new pattern anyway</button>`:`<button type="button" class="cpaskbtn ghost" id="cn-use" data-act="cnUseOldTap">Use ${esc(patName(ex))} instead</button>`}</div>`:''}</div>`}
  if(nc.state==='err')res=cnErrCard(nc,'pattern');if(nc.state==='kind')res=cnKindCard(nc);
  const bases=(PATS_BY[it.type]||['solid']).filter(p=>!CUSTOM_PAT[p]),offer=CN_SUITING.includes(it.type)?CN_SUITING:[it.type];
  const details=nc.state==='reuse'?'':`<div class="cnsec" id="pn-details"><b>${r?'Check the details':'Or set it yourself'}</b>
<label class="cnfld">Name<input id="cn-name" dir="auto" maxlength="24" value="${esc(nc.name||'')}" placeholder="e.g. Hopsack" data-act-input="cnNameType"></label>
<label class="cnfld">Planned and drawn like<select id="cn-base" data-act-change="cnBasePick">${bases.map(p=>`<option value="${p}"${p===base?' selected':''}>${esc(cap1(patName(p)))}</option>`).join('')}</select></label>
<div class="cnfld cnoffer">Offer it for<div class="cnchips">${offer.map(t=>`<button type="button" class="cnchip${nc.types.includes(t)?' on':''}" aria-pressed="${nc.types.includes(t)}" data-act="cnTypeTap" data-t="${t}">${esc(TYPES[t])}</button>`).join('')}</div></div></div>`;
  const bar=nc.state==='reuse'&&r?`<button type="button" class="pri" id="cn-add" data-use="1" data-act="cnUseOldTap">Use ${esc(cap1(patName(r.existing)))}</button>`
    :`<button type="button" class="pri" id="cn-add" data-act="cnAddTap"${name?'':' disabled'}>${name?`Add ${esc(name)}${src==='s'?'':' and use it'}`:'Add pattern'}</button>`;
  el.innerHTML=`<div class="cptop">${SW_GRAB}<div class="pick-head"><button type="button" class="cnback" data-act="cnBackTap" aria-label="${nc.from==='pick'?'Back to patterns':'Close'}">‹</button><b id="col-title">New pattern or texture</b><button class="pick-x" data-act="cpCloseTap" aria-label="Close">×</button></div>
<div class="cpcmp"><figure class="cpph${pic?'':' cpfig'}">${pic?`<img src="${srcOk(pic)}" alt="Your close-up">`:`<div class="cpdraw">${draw(false)}</div>`}<figcaption>${pic?'Your close-up':`Your ${esc((TYPES[it.type]||'item').toLowerCase())}, drawn`}</figcaption></figure><figure class="cpbig cppatbig"><div class="cpdraw">${draw(true)}</div><figcaption>${esc(name||'Not set yet')}</figcaption></figure></div></div>
${src==='s'?`<label class="cnfld cnfor">For<select id="cn-for" data-act-change="cnForPick">${Object.keys(PATS_BY).filter(t=>lookOn()||!LOOK_COATS.includes(t)).map(t=>`<option value="${t}"${t===it.type?' selected':''}>${esc(TYPES[t])}</option>`).join('')}</select></label>`:''}
${cnAskBox(nc,'pattern','The weave or pattern in your words. It is named, planned like the nearest pattern, and its weave mapped so it can be drawn.','e.g. a small basketweave like a hopsack')}
${res}
${details}
<div class="cpbar">${nc.err?`<p class="formerr cnbarerr" id="cn-error" role="alert">${esc(nc.err)}</p>`:''}${bar}</div>`;   /* the error sits in the sticky bar, over its button (W2-16-05: above the bar it was cut through by the bar's top edge) */
  if(keep)el.scrollTop=y}
/* "+ New color" / "+ New pattern or texture": the tiles that open them, ‹, Describe it to Claude, the shade's fields, How the app uses it, Add */
function cnOpenTap(){openColNew()}
function pnOpenTap(){openPatNew()}
function cnBackTap(){colNewBack()}
function cnCloseupTap(){cnToggleClose()}
function cnAskTap(){describeAsk()}
function cnDescType(el){colPick.newc.desc=el.value}
function cnDescKey(el,ev){if(ev.key==='Enter'&&!ev.shiftKey){ev.preventDefault();describeAsk()}}
function cnKindTap(){cnSwitch()}
function cnAddTap(){colNewAdd()}
function cnUseOldTap(){cnUseExisting()}
function pnAnywayTap(){colPick.newc.state='result';renderColPick(true)}
function cnBasePick(el){colPick.newc.base=el.value;renderColPick(true)}
function cnTypeTap(el){cnToggleType(el.dataset.t)}
function cnAccentTap(){colPick.newc.accent=!colPick.newc.accent;renderColPick(true)}
function cnForPick(el){cnSetType(el.value)}
function cnHexType(el){cnHexIn(el.value,false)}
function cnHexDone(el){cnHexIn(el.value,'blur')}
function cnNameType(el){cnName(el.value)}
/* a close-up retaken from the New color sheet and from the reading sheet (ui.js closeupBtn, cuGot) */
function cnRetakeFile(el,ev,f){cuGot(el,f,x=>cnRetake(x))}
/* the tests' access point (tests/hook.js): the names only the tests use; the app never reads HOOK */
globalThis.HOOK={__proto__:globalThis.HOOK||null,cnDrawn,cnFromHsv,cnName,colNewAdd,openColNew};
export {CN_SAMPLE,CN_SUITING,cnHex,cnFromHsv,cnDWord,cnDrawn,cnColBase,cnPatBase,cnLeft,openColNew,openPatNew,colNewBack,cnName,renderColNew,colNewAdd,renderPatNew};
acts({cnOpenTap,pnOpenTap,cnBackTap,cnCloseupTap,cnAskTap,cnDescType,cnDescKey,cnKindTap,cnAddTap,cnUseOldTap,pnAnywayTap,cnBasePick,cnTypeTap,cnAccentTap,cnForPick,cnSqPress,cnHuePress,cnSqKey,cnHueKey,cnSlideUp,cnHexType,cnHexDone,cnNameType,cnRetakeFile});
