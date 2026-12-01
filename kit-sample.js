/* Daily Wardrobe: the sample wardrobe (kitSampleLoad) (from kit.js, R2c 2026-11-30: the code moved unchanged; kit.js imports this file last and re-exports its names, so no importer changed).
   It uses kit.js's sheet (kit, kitEl, kitClose, kitStore …) only inside functions: its import of kit.js is a cycle's way back (load contract rule 1). */
import {$,dayRecs,dressOut,hasPat,isConnected,items,keyDate,mergeState,setWardrobe,todayDate,wearsJacket,esc} from './core.js';
import {askConfirm} from './ui.js';
import {refreshToday,todayDirty} from './settings.js';
import {toast} from './toast.js';
import {editing,metaGet,put,tx} from './app.js';
import {planDirty} from './today-plan.js';
import {openAdd,show} from './nav.js';
import {clearLocks} from './days.js';
import {acts} from './act.js';
import {runHooks} from './bus.js';
import {goToday,recordRun} from './today.js';
import {scheduleSync,syncNow} from './sync.js';
import {setupFinish,setupSample,setupShown} from './setup.js';
import {kitTx,kitStore,kitItem,kitDelMany,kitFail,tourOpen} from './kit.js';
/* the setter other files call to assign kitNoMine (restructure S1a, 2026-11-25): an imported binding is read-only */
function setKitNoMine(v){kitNoMine=v}

/* ---- a sample wardrobe to try the app with: plain and patterned pieces enough for a varied month, marked sample ----
   It follows the dress code (no suits or blazers without jackets, then two more trousers; no ties without ties), is written in one go
   (a second tap is ignored, a kill stores all or nothing), and a tap after a partial sample from before adds only the pieces missing
   (matched by type, colours, pattern and cuffs). From the setup's last step it finishes the setup first (holidays, the vest default).
   A sample piece the owner changed is his: Remove the sample keeps it (kitEdited). (2026-11-15, the new-user audit) */
const KIT_SAMPLE=[
  ['suit','navy',null,'solid',{vest:'no',name:'Navy suit'}],['suit','charcoal',null,'pinstripe',{vest:'yes',name:'Charcoal pinstripe'}],['suit','midgrey',null,'herringbone',{vest:'no'}],
  ['blazer','navy',null,'solid',{name:'Navy blazer'}],['blazer','tan',null,'windowpane',{}],
  ['pants','grey',null,'solid',{}],['pants','stone',null,'solid',{trouserKind:'chinos'}],
  ['shirt','white',null,'solid',{}],['shirt','lightblue',null,'solid',{}],['shirt','white','blue','stripe',{}],['shirt','pink',null,'solid',{}],['shirt','white',null,'solid',{cuff:'french'}],
  ['tie','burgundy',null,'solid',{}],['tie','navy','white','polka-dot',{}],['tie','green',null,'solid',{}],['tie','silver',null,'solid',{}],['tie','navy','burgundy','stripe',{}],
  ['shoes','black',null,'solid',{shoeStyle:'oxford'}],['shoes','brown',null,'solid',{shoeStyle:'derby'}],
  ['belt','black',null,'solid',{}],['belt','brown',null,'solid',{}],['socks','navy',null,'solid',{}],['socks','charcoal',null,'solid',{}],['watch','silver',null,'solid',{metal:'silver'}]];
const KIT_SAMPLE_NOJKT=[['pants','navy',null,'solid',{}],['pants','charcoal',null,'solid',{}]];   // without jackets: trousers enough to judge (shop.js SHOP_MIN)
const KIT_EDIT_MS=3000;
const kitHasSample=()=>items.some(i=>i.sample&&!kitEdited(i));   // (pieces he made his alone are no sample wardrobe: a phone joining got the banner for them)
/* a sample piece he changed is his now. Only an edit he makes in the item sheet makes it his: app.js put sets item.sampleMine while the item sheet is open on it (kitUserEdit);
   a new stamp alone doesn't (re-audit 2026-11-15: a roll back or a start-up fix-up such as migrateVests or checkArrivals restamped an
   untouched sample piece, which was then uploaded and kept on Remove the sample), nor does out of rotation (itemsheet.js togglePause sets
   kitNoMine around its save: paused sample shoes stayed after Remove the sample) */
let kitNoMine=false;
/** @param {*} i */ const kitUserEdit=i=>{if(i&&i.sample&&!kitNoMine&&editing===i.id)i.sampleMine=1};
const kitEdited=i=>!!i.sample&&!!i.sampleMine;
/* the sample pieces the earlier rule counted as his (fix round 3, W1-3-01: an edit, a pause or a cleaning on 14-15 Nov builds made a piece
   his, updated more than KIT_EDIT_MS after added; the rule above turned them back into sample, and Remove the sample took them with their
   history). Once per device after the first pull, a sample piece added before the rule changed (KIT_MINE_CUT, when #454 was deployed)
   and stamped by the old rule is made his (no longer a sample piece, as Keep it as mine does, with a new stamp, so it goes up and other phones take it) */
const KIT_MINE_CUT=Date.UTC(2026,10,15,12);
const kitOldMine=i=>!!i&&!!i.sample&&!i.sampleMine&&(i.added||0)<KIT_MINE_CUT&&(i.updated||0)-Math.max(i.added||0,i.sampleBase||0)>KIT_EDIT_MS;
async function kitSampleMigrate(){try{if(localStorage.getItem('kit_mine'))return}catch{return}
  const l=items.filter(kitOldMine).map(i=>{const c={...i};delete c.sample;delete c.sampleMine;delete c.sampleBase;return c});   // (his, as Keep it as mine makes it)
  if(l.length){const now=Date.now();
    try{await kitTx(['items'],t=>{const s=t.objectStore('items');for(const it of l){it.updated=now;s.put(it)}})}catch(e){console.warn('sample pieces not kept as his',e);return}
    for(const it of l){const k=items.findIndex(x=>x.id===it.id);if(k>=0)items[k]=it}
    planDirty();todayDirty();scheduleSync();
    toast(`${l.length===1?'The sample piece':`The ${l.length} sample pieces`} you changed ${l.length===1?'is':'are'} yours: Remove the sample keeps ${l.length===1?'it':'them'}.`,6000)}
  try{localStorage.setItem('kit_mine','1')}catch{}}
/* does a day's record, with the sample's pieces taken out (kitSampleDay), still hold anything of his? His own pieces, a pick, the week's
   lock of his own pieces, an occasion, a kind, a skip, a piece taken off, a trip. A record that holds nothing else was made from the
   sample: it never goes up (kitShareFilter below), and Remove the sample gives it the stamp KIT_YIELD, so the account's own record of that
   day, made on another phone, wins over it (fix round 3, W1-6-04: Remove the sample on a phone that tried the sample before joining
   stamped its sample days new and wiped the other phone's real days) */
const KIT_YIELD=1;
const KIT_OWN=['force','lock','occasion','formal','kind','skip','off','trip'];
const kitDayOwn=c=>!!(c.ids&&Object.values(c.ids).some(Boolean))||KIT_OWN.some(k=>c[k]&&(typeof c[k]!=='object'||Object.keys(c[k]).length));
const kitSampleSig=i=>[i.type,i.primaryColor,i.secondaryColor||'',hasPat(i.type)?i.pattern||'solid':'solid',i.cuff==='french'?'f':''].join('|');
function kitSampleCards(){const l=KIT_SAMPLE.filter(x=>!dressOut(x[0]));if(!wearsJacket())l.push(...KIT_SAMPLE_NOJKT);
  return l.map(([type,c,c2,p,x])=>({id:crypto.randomUUID(),manual:true,type,primaryColor:c,secondaryColor:c2,tertiaryColor:null,pattern:hasPat(type)?p:'solid',metal:'silver',leather:'calf',sample:true,.../** @type {object} */(x)}))}
let kitSampling=false;
/* items another tab stored that this one doesn't hold yet (each tab keeps its own `items`): taken in before the sample is counted */
async function kitAdopt(){let all=[];try{all=await tx('readonly',s=>s.getAll())||[]}catch(e){console.warn('wardrobe not read',e);return}
  const have=new Set(items.map(i=>i.id)),add=all.filter(i=>i&&i.id&&!have.has(i.id));if(!add.length)return;
  let tomb={};try{tomb=await metaGet('tombstones')||{}}catch{}
  const live=add.filter(i=>!(tomb[i.id]>=(i.updated||0)));if(live.length){items.push(...live);planDirty();todayDirty()}}
function kitSampleBusy(on){for(const b of /** @type {NodeListOf<HTMLButtonElement>} */(document.querySelectorAll('#kit-sample-link,[onclick^="kitSampleLoad"],#kit-sample button'))){b.disabled=on;if(on)b.setAttribute('aria-busy','true');else b.removeAttribute('aria-busy')}}
async function kitSampleLoad(){if(kitSampling)return;kitSampling=true;kitSampleBusy(true);
  try{await kitAdopt();   // what another tab of the app stored meanwhile (re-audit 2026-11-15: a stale second tab loaded a second sample, 48 pieces)
    const have=new Set(items.filter(i=>i.sample).map(kitSampleSig)),missing=kitSampleCards().filter(c=>!have.has(kitSampleSig(c)));
    if(!missing.length){kitSampleDone();toast('The sample wardrobe is already here: swipe through the days to see outfits.',4000);return}
    if(!have.size&&items.length&&!await askConfirm('Add the sample wardrobe next to your own clothes?',{ok:'Add the sample'}))return;
    // (connected: the sample stays on this phone, never backed up, kitShareFilter)
    if(!await kitStore(missing.map(kitItem)))return;   // (said why; nothing stored)
    kitSampleDone();
    toast(have.size?`The rest of the sample wardrobe is here: ${missing.length} more piece${missing.length===1?'':'s'}.`:`A sample wardrobe of ${missing.length} pieces: swipe through the days to see outfits.`,4500)}
  finally{kitSampling=false;kitSampleBusy(false)}}
/* then Today on the next workday; from the setup's last step the setup finishes first, as Skip and "Add my first item" finish it */
function kitSampleDone(){if(setupShown())setupFinish(false);
  planDirty();todayDirty();show('today');goToday()}   // on a weekend, the next workday's outfit
/* Remove the sample: every sample piece the owner didn't change goes, with what the days recorded of them (worn days, locks, picks;
   occasions stay), in one transaction; a changed one stays as his */
async function kitSampleRemove(quiet){if(kitSampling)return;   // quiet: already asked (account.js, connecting with the sample loaded)
  const s=items.filter(i=>i.sample);if(!s.length)return;
  const keep=s.filter(kitEdited),gone=s.filter(i=>!kitEdited(i)),kn=keep.length;
  const also=kn?`, and so ${kn===1?'does the sample piece':`do the ${kn} sample pieces`} you changed: ${kn===1?'it is':'they are'} yours now`:'';
  if(!quiet&&gone.length&&!await askConfirm(`Remove the ${gone.length} sample piece${gone.length===1?'':'s'}?\n\nYour own clothes stay${also}.`,{ok:'Remove',danger:true}))return;
  kitSampling=true;kitSampleBusy(true);if(!quiet)toast('Removing the sample…',8000);
  try{if(recordRun)await Promise.resolve(recordRun).catch(()=>{});   // (a recording of today from the plan with the sample, still running, would write its pieces back after)
    const ids=new Set(gone.map(i=>i.id)),mine=keep.map(i=>{const c={...i};delete c.sample;delete c.sampleMine;return c}),T=todayDate();
    const orig=Object.values(dayRecs).filter(r=>[...ids].some(id=>JSON.stringify(r).includes(id)));
    // a day made only from the sample keeps the stamp KIT_YIELD: the account's own record of it (another phone's) wins (kitDayOwn)
    const days=orig.map(r=>{const c=kitSampleDay(r,ids,T);if(!kitDayOwn(c))c.updated=KIT_YIELD;return c});
    const undo={items:s.map(i=>JSON.parse(JSON.stringify(i))),days:orig.map(r=>JSON.parse(JSON.stringify(r)))};
    await kitDelMany([...ids],mine,days);await clearLocks();
    undo.wrote=Object.fromEntries(days.map(c=>[c.date,c.updated]));kitRmUndo=undo;
    // connected: the account's records of those days come in before Today records anything from the plan (kitSampleUndo)
    if(isConnected())await Promise.race([syncNow().catch(()=>{}),new Promise(r=>setTimeout(r,KIT_RM_SYNC))])}
  catch(e){kitFail(e);return}finally{kitSampling=false;kitSampleBusy(false)}
  if(quiet){planDirty();todayDirty();if(!$('#today').hidden)refreshToday();return}
  show(items.length?'today':'wardrobe');toast(kn?`The sample wardrobe is gone. The ${kn===1?'piece':`${kn} pieces`} you changed stayed.`:'The sample wardrobe is gone.',8000,{label:'Undo',fn:kitSampleUndo})}
/* Undo of Remove the sample (fix round 3): the pieces come back (a new stamp, newer than their deletion marks) as they were, and each day
   record still as Remove left it is put back as it was before; a day the account's record replaced meanwhile (a sync) keeps that. A day
   that went back to the sample keeps its old stamp when Remove had given it KIT_YIELD (it never went up), else takes a new one */
let kitRmUndo=null;const KIT_RM_SYNC=8000;
async function kitSampleUndo(){const u=kitRmUndo;if(!u||kitSampling)return;kitRmUndo=null;kitSampling=true;kitSampleBusy(true);
  try{const now=Date.now(),its=u.items.map(i=>({...i,updated:now}));
    const days=u.days.filter(r=>dayRecs[r.date]&&dayRecs[r.date].updated===u.wrote[r.date]).map(r=>({...r,updated:u.wrote[r.date]===KIT_YIELD?r.updated:now}));
    await kitTx(['items','days'],t=>{const s=t.objectStore('items'),d=t.objectStore('days');for(const it of its)s.put(it);for(const r of days)d.put(r)});
    const back=new Map(its.map(i=>[i.id,i]));setWardrobe({items:items.filter(i=>!back.has(i.id)).concat(its)});for(const r of days)dayRecs[r.date]=r;
    planDirty();todayDirty();scheduleSync()}
  catch(e){kitFail(e);return}finally{kitSampling=false;kitSampleBusy(false)}
  show('today');toast('The sample wardrobe is back.',3000)}
/* a day's record with the sample's pieces taken out (re-audit 2026-11-15, N2: the record was cut to its occasion, and history.js recordDays
   then filled the past day again from today's plan: "Didn't" days became worn, a suit bought later was worn before it came, real wears were
   replaced). Everything else the day recorded stays: worn or not, a corrected day, the occasion, the own pieces.
   - a past day (or one marked worn): the sample's slots are emptied and marked gone (planner.js frozenOutfit rates the day without them, as
     after a Delete); a day that wore only sample pieces keeps no outfit (noOutfit: recordDays leaves it, the planner and Insights skip it,
     Today says so)
   - today and the coming days: their pieces, lock and picks of sample pieces go, and the day is planned again from what is left */
function kitSampleDay(r,ids,T){const c=JSON.parse(JSON.stringify(r)),hit=o=>!!o&&Object.values(o).some(v=>ids.has(v));
  const strip=k=>{if(!hit(c[k]))return;for(const [s,v] of Object.entries(c[k]))if(ids.has(v))delete c[k][s];if(!Object.keys(c[k]).length)delete c[k]};
  if(hit(c.lock)){delete c.lock;delete c.lockAt}strip('force');
  if(hit(c.ids)){
    if(keyDate(c.date)<T||c.worn===true){const g={};for(const [s,v] of Object.entries(c.ids))if(ids.has(v)){c.ids[s]=null;g[s]=1}
      if(Object.values(c.ids).some(Boolean))c.gone={...(c.gone||{}),...g};
      else{for(const k of ['ids','suitDay','vestOn','gone','auto'])delete c[k];c.noOutfit=1}}
    else for(const k of ['ids','suitDay','vestOn','auto'])delete c[k]}
  return c}
/* ---- what of the sample goes up with a backup (moved here from sync.js, the code review's CR-5-10: sync.js reached into this file's
   rules; it now calls kitShareFilter as it calls cleanState, kitSentStamp for a day's stamp and kitShareDone after a save went through) ---- */
/* the sample wardrobe stays on this phone (re-audit 2026-11-15, N7: loaded while connected, it was backed up into the person's real
   wardrobe and showed on his other phones): uploads leave out the sample pieces he hasn't made his (kitEdited) and the day records
   naming one; Remove the sample rewrites those records (kitSampleDay) with a new stamp, and they go up then. Applied to what is
   sent only: the merge and this phone's copy are unchanged */
/* fix round 3 (W1-3-02, W1-6-04): a day naming a sample piece goes up with the sample's pieces taken out (kitSampleDay, today
   counted as a past day so its own pieces stay), when that still holds anything of his (kitDayOwn): a "Didn't" or a swap on a day with one
   sample piece was held back for good, and a phone joining was told he hadn't opened the app. A day made only from the sample, and one
   Remove the sample left to yield (KIT_YIELD), never goes up: it would replace the account's own record of that day; except a "Didn't" /
   "Wore" or a correction he made on it after this phone joined the account (join: sync.js syncJoinAt): it goes up with no outfit (noOutfit), so his
   mark reaches his other phones (W1-3-02: a phone updated from 15 Nov with the sample in its backup), while a phone that tried the sample
   before joining (W1-6-04) sends none of its sample days.
   remote (the whole backup, PUT only): a day left out keeps the backup's copy, since a PUT replaces the whole backup */
/* today and the coming days follow the plan, which differs between a phone with the sample and one without: each re-locked and recorded
   the other's copy, a save at every sync (measured in the lab: a write every other background, 0 before). So such a day (sent without the
   sample) goes up once per change of what he decided on it (kitSdSig: worn, a correction, his picks, the occasion, a piece off...), not
   for the app's own locks and records; localStorage sync_sd keeps what was sent per date (kitShareDone after a save went through) */
let kitSdNew={};
const KIT_SD=['worn','edited','noOutfit','force','occasion','formal','kind','skip','off','trip','vest'];
const kitSdSig=c=>JSON.stringify(KIT_SD.map(k=>c[k]===undefined?null:c[k]));
function kitSdGet(){try{return JSON.parse(localStorage.getItem('sync_sd')||'{}')||{}}catch{return {}}}
function kitShareDone(){const n=kitSdNew;kitSdNew={};if(!Object.keys(n).length)return;const T=todayDate(),m={...kitSdGet(),...n},old=new Date(T.getFullYear(),T.getMonth(),T.getDate()-KIT_SD_DAYS);
  for(const k of Object.keys(m))if(keyDate(k)<old)delete m[k];try{localStorage.setItem('sync_sd',JSON.stringify(m))}catch{}}
/* W1-3-03: a day he opened the app on in the account (recorded after this phone joined) but dressed only from the sample went
   nowhere, and a phone joining later recorded it from its own plan and said "you didn't open the app". It goes up with no outfit and the
   stamp KIT_YIELD: the backup takes it only where it has no record of that day, or only the app's lock built on nothing (core.js dayWins,
   base 0); any real record of the day, another phone's, wins. kitOrig: the record's own stamp, which decides whether it is sent */
const KIT_SD_DAYS=60,kitOrig=new WeakMap();
/** @param {*} d */ const kitSentStamp=d=>kitOrig.has(d)?kitOrig.get(d):(d.updated||0);
/* a piece that goes up: his own, or a sample piece he made his */
const kitSends=i=>!(i&&i.sample)||kitEdited(i);
/* st as sent (the merge and this phone's copy are unchanged); remote: the whole backup (PUT only), else null; join: when this phone joined
   the account (sync.js syncJoinAt), 0 if not known */
function kitShareFilter(st,remote,join){kitSdNew={};const off=new Set((st.items||[]).filter(i=>!kitSends(i)).map(i=>i.id)),yd=d=>d.updated===KIT_YIELD;
  if(!off.size&&!(st.days||[]).some(yd))return st;
  const names=r=>[r.ids,r.lock,r.force].some(o=>o&&Object.values(o).some(v=>off.has(v)));
  const T=todayDate(),T1=new Date(T.getFullYear(),T.getMonth(),T.getDate()+1),rd=new Map(((remote&&remote.days)||[]).map(d=>[d.date,d])),days=[];
  const said=(c,d)=>(c.worn!==undefined||!!c.edited)&&join>0&&(d.updated||0)>join,sd=kitSdGet();
  for(const d of st.days||[]){let c=d,y=false;
    if(yd(d))c=null;else if(names(d))c=kitSampleDay(d,off,T1);
    if(c&&c!==d&&!kitDayOwn(c)&&!said(c,d)){
      // (a day he used the app on in the account, dressed only from the sample: a yielding copy, see kitOrig)
      if(join>0&&(d.updated||0)>join&&keyDate(d.date)<T1){c={...c,updated:KIT_YIELD};y=true}else c=null}
    if(c&&c!==d&&(y||keyDate(d.date)>=T)){const g=(y?'y':'')+kitSdSig(c);if(sd[d.date]===g)c=null;else{kitSdNew[d.date]=g;if(y)kitOrig.set(c,d.updated||0)}}   // (today, coming days, yielding copies: once per change of his)
    if(c&&y&&rd.has(d.date))c=mergeState({days:[rd.get(d.date)]},{days:[c]}).days[0];   // (a PUT: the backup's copy unless it is only a lock built on nothing)
    if(c)days.push(c);else if(rd.has(d.date))days.push(rd.get(d.date))}
  return {...st,items:st.items.filter(i=>!off.has(i.id)),days}}
/* a sample piece kept as the owner's own (the item sheet) */
async function kitKeepSample(id){const it=items.find(i=>i.id===id);if(!it||!it.sample)return;delete it.sample;delete it.sampleMine;await put(it);planDirty();todayDirty();
  if($('#wardrobe')&&!$('#wardrobe').hidden)runHooks('wardrobe-changed');toast('It’s yours now: Remove the sample keeps it.',3000)}
/* marks: the Wardrobe grid's tag and the item sheet's note */
const kitSampleTag=i=>i.sample&&!kitEdited(i)?'<span class="pausetag sampletag">Sample</span>':'';
/** @param {*} i */ const kitSampleNote=i=>i.sample&&!kitEdited(i)?`<section class="card ivsec ivsample"><p class="shelp">A piece of the sample wardrobe: Remove the sample takes it away. Change anything on it, or keep it, and it stays as yours.</p><div class="btns"><button type="button" id="iv-keep" data-act="kitKeepTap" data-id="${esc(i.id)}">Keep it as mine</button></div></section>`:'';
/* Today, while sample pieces are there */
function kitSampleBanner(){if(!kitHasSample())return '';const own=items.filter(i=>!i.sample||kitEdited(i)).length;
  return `<div class="kit-banner" id="kit-sample"><b>You're trying a sample wardrobe</b><small>${own?`Your ${own} own piece${own===1?' is':'s are'} mixed in. `:''}Swipe through the days, tap the dials, try a swap. Add your own clothes whenever you like.</small>
<div class="btns"><button type="button" data-act="kitAddOwnTap">Add my own</button><button type="button" data-act="kitSampleRemoveTap">Remove the sample</button></div></div>`}
/* the setup's last step, Today's checklist and the empty Wardrobe: the ways in for a new user */
const kitStartRow=inSetup=>`<div class="kit-start"><button type="button" class="linkbtn" id="kit-tour-link" data-act="kitTourTap">Take the 1-minute tour</button><span aria-hidden="true">·</span><button type="button" class="linkbtn" id="kit-sample-link"${inSetup?' data-act="kitSetupSampleTap"':' data-act="kitSampleTap"'}>Try a sample wardrobe</button></div>`;
/* the sample's and the ways-in's controls (act.js): the item sheet's "Keep it as mine" (data-id), Today's banner, the tour link, and "Try a
   sample wardrobe" (on the setup's last step it goes through setup.js setupSample, with the tap for its double-tap guard) */
function kitKeepTap(el){kitKeepSample(el.dataset.id)}
function kitAddOwnTap(){openAdd()}
function kitSampleRemoveTap(){kitSampleRemove()}
function kitTourTap(){tourOpen()}
function kitSampleTap(){kitSampleLoad()}
function kitSetupSampleTap(el,ev){setupSample(ev)}
/* the tests' access point (tests/hook.js): the names only the tests use; the app never reads HOOK */
globalThis.HOOK={__proto__:globalThis.HOOK||null,KIT_MINE_CUT,KIT_YIELD,kitEdited,kitSampleRemove,kitSampleSig,get kitSampling(){return kitSampling},get kitSdNew(){return kitSdNew},set kitSdNew(v){kitSdNew=v},kitSends,kitSampleLoad,kitSampleMigrate,kitShareDone,kitShareFilter,kitUserEdit};
export {setKitNoMine,KIT_EDIT_MS,kitNoMine,kitUserEdit,kitEdited,KIT_MINE_CUT,kitSampleMigrate,KIT_YIELD,kitSampleSig,kitSampling,kitSampleLoad,kitSampleRemove,kitSdNew,kitShareDone,kitSentStamp,kitSends,kitShareFilter,kitSampleTag,kitSampleNote,kitSampleBanner,kitStartRow};
acts({kitKeepTap,kitAddOwnTap,kitSampleRemoveTap,kitTourTap,kitSampleTap,kitSetupSampleTap});
