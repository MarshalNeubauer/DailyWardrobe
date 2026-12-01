/* Daily Wardrobe: the outfit history: saving a day and recording what each day showed, "Suggest another" and the piece picker,
   correcting a past day, occasions, Reset, the vest, "Start the plan over" and the planning rules' re-plan
   (An ES module since 2026-11-23, loaded in index.html's order like the other scripts; split out of app.js on 2026-11-14. Round C,
   2026-11-17: the missed days are in missed.js, the week's locks in locks.js, the picker's scoring in pickscore.js, the score card in
   scorecard.js and the cards' fold motion in boxfold.js, loaded right after this file.) */
/* a change to the day shown draws Today again (today.js renderToday, imported: the all-or-nothing load, A5, 2026-11-28) */
import {serve} from './bus.js';
import {afterScripts,metaGet,metaPut,sel} from './app.js';
import {$,CASUAL_JACKETS,CASUAL_TOPS,DAY_NAMES,SLOTS,SLOT_TYPE,TYPES,dayRecs,di,handPickSlot,hasVest,inRotation,isCargo,isHandPick,isWorkday,isoKey,itemTitle,items,key,keyDate,nm,occLabel,offName,phSm,sentence,settings,settingsOpen,shortDate,titleCls,todayDate,trueToday,workOnDay,esc} from './core.js';
import {firstReal,missedNote} from './missed.js';
import {clearLocks,idsOf,notAhead,saveDay} from './days.js';
import {PLAN_RULES,RR_MAX,favLookKey,favLooks,idsAhead,oddVests} from './planner.js';
import {cache,hasOutfit,planDirty,planFor} from './today-plan.js';
import {srcOk} from './photo-keys.js';
import {aAn,itemPic} from './photos.js';
import {itemThumb} from './draw.js';
import {backDrop,backOn,backPush} from './back.js';
import {toast} from './toast.js';
import {dayOnly,dayWord,homeDay,wardShort} from './month.js';
import {acts} from './act.js';
import {askConfirm,layerClose,layerOpen} from './ui.js';
import {unlockClash} from './locks.js';
import {BELT_STUCK,FOLLOW,beltless,bootsOff,fitOf,fitTag,handPool,handWhy,keepHand,keepOff,pickSub,pocketOn,slotPool,suggestClean,suitPants} from './pickscore.js';
import {renderToday,setListOpen} from './today.js';
import {saveUserSettings,todayDirty} from './settings.js';
import {FAV_UNDO_MS,favMark,favPieces,favStrip} from './fav.js';
import {afterPull,scheduleSync,syncLaterRun} from './sync.js';
import {renderFormalUI} from './daysoff.js';
/* ---- outfit history: freeze past days, swap pieces, record what was worn ---- */
/* (the day records, idsOf, keyDate, saveDay and notAhead, are days.js's since the restructure S3b, 2026-11-26: read here as globals) */
let swapMsg='';
/* start-up writers wait for the first pull (sync.js afterPull; sync.js loads after this file, so through afterScripts) */
let todayPullWait=false;
/** @param {*} f */ const whenPulled=f=>afterScripts(()=>afterPull(f));   // (sync.js: at once when nothing is to be pulled)
/* an odd vest the plan put on a day (planner.js simOddVest) is recorded with it as rec.vestOf, so the day keeps it once past and its suit's
   cleaning counts it (care.js careIds). A day with the owner's own vest choice (rec.vest) keeps its record's as he set it */
const vestRec=(n,o,r)=>{if(r&&typeof r.vest==='boolean')return n;if(o.vest&&o.vestOf)n.vestOf=o.vestOf.id;else delete n.vestOf;return n};
const vestMoved=(r,o)=>!!r&&typeof r.vest!=='boolean'&&(r.vestOf||null)!==(o.vest&&o.vestOf?o.vestOf.id:null);
/* remember what each day showed: past days become fixed, and today's record follows the screen until the day ends */
async function recordDays(p){
  const T=todayDate(),tk=key(T),mine=dayRecs,out=[],first=firstReal();
  // the days missed since the app was first used for real are worked out and put in memory first, synchronously, so a drawing of Today
  // that follows the call (renderToday) already counts them: "This look last worn" and the cleaning frame changed a moment after opening
  // (fix round 3, W2-14-12). The planner's first days before any real use, and today, are saved as before, after the drawing
  // past days are recorded only up to the corrected date (core.js trueToday): a phone whose clock was a year ahead recorded 64 workdays that
  // hadn't happened as worn and backed them up (the audit's W1-9-03)
  const P=Math.min(+T,+trueToday());
  for(const [k,o] of Object.entries(p)){
    if(!SLOTS.some(s=>o[s])||o.frozen)continue;const d=keyDate(k),r=dayRecs[k];
    // a past day with no pieces recorded: none at all, or only the week's lock (lockUpcoming), as on a day the app was not opened;
    // recorded with what the record already has, else it never became history (no wear counts, an outfit that could still change)
    // (noOutfit: a past day dressed only from the sample wardrobe, since removed, kept with no outfit: kit.js kitSampleDay)
    // (idsAhead, planner.js: pieces an earlier version wrote ahead of the day with a pick, the outfit from before it: recorded again)
    if(+d<P&&!(r&&((r.ids&&!idsAhead(r))||r.noOutfit))){const n=vestRec({...(r||{date:k}),ids:idsOf(o),suitDay:o.suitDay,vestOn:!!o.vest,auto:true},o,r),now=+d>first;if(now)dayRecs[k]=n;out.push({n,past:true,prev:r,now})}
    else if(k===tk&&+T===P){const ids=idsOf(o);if(!r||JSON.stringify(r.ids)!==JSON.stringify(ids)||!!r.vestOn!==!!o.vest||vestMoved(r,o)){const n=vestRec({...(r||{date:k}),ids,suitDay:o.suitDay,vestOn:!!o.vest},o,r);out.push({n,past:false,prev:r,now:false})}}   // (today's own record counts in no drawing: saved in turn)
  }
  if(!out.length)return;if(cache)delete cache.careW;   // the cleaning counts follow the days just recorded (care.js careCounts)
  await null;   // the saves start after the caller's drawing (saveDay puts a record in memory before it waits)
  for(const {n,past,prev,now} of out){
    if(dayRecs!==mine)break;   // the history was replaced meanwhile (sync, restore): this plan is stale, record nothing more
    if(dayRecs[n.date]!==(now?n:prev))continue;   // changed again meanwhile (a pick, a mark): that record stands
    await saveDay(n,true);if(past)missedNote(n.date)}
  scheduleSync();
}
async function swapSlot(slot){
  const k=key(sel),o=planFor()[k];if(!o||o.frozen)return;
  const cur=o[slot]&&o[slot].id,pool=items.filter(i=>(slot==='coat'?i.type==='overcoat'||i.type==='raincoat':i.type===SLOT_TYPE(slot,o.suitDay))&&!isHandPick(i)&&inRotation(i,di(sel)));   // (Suggest another never brings a hand-pick piece)
  const suitOff=slot==='bot'&&!!o.offSuit;   // a suit's jacket taken off: its own pants are one more choice
  if(pool.length+(suitOff?1:0)<2){swapMsg=`That's your only ${slot==='coat'?'coat':(TYPES[SLOT_TYPE(slot,o.suitDay)]||slot).toLowerCase()}, so there's nothing to swap.`;renderToday();return}
  const rec={...(dayRecs[k]||{date:k}),ids:idsOf(o),suitDay:o.suitDay,vestOn:!!o.vest};
  const skip={...(rec.skip||{})};skip[slot]=[...new Set([...(skip[slot]||[]),cur].filter(Boolean))];
  if(pool.every(i=>skip[slot].includes(i.id)))skip[slot]=[cur];       // tried them all: start the cycle again
  // keep the rest of the outfit; pieces that must follow the swapped one are re-picked
  const follow=FOLLOW[slot]||[];
  const force={};for(const s of SLOTS)if(s!==slot&&!follow.includes(s)&&o[s]&&!(s==='bot'&&o.suitDay))force[s]=o[s].id;
  // the planner keeps a suit's own pants with its jacket off, so Suggest another pins the best-matching pants not shown yet (fitOf)
  if(suitOff){const nx=pool.filter(i=>!skip.bot.includes(i.id)).map(i=>[fitOf('bot',o,i),i]).sort((a,b)=>b[0]-a[0]||(a[1].id<b[1].id?-1:1))[0];if(nx)force.bot=nx[1].id}
  keepOff(force,k,slot);rec.skip=skip;rec.force=force;delete rec.lock;notAhead(rec,k);
  if(slot==='belt'&&o.belt&&beltless(k,rec)){swapMsg=BELT_STUCK;renderToday();return}
  suggestClean(k,o,slot,rec,pool);
  swapMsg='';await saveDay(rec);await unlockClash(k);renderToday();
}
/* the planner no longer learns from swaps and picks (removed 2026-11-15, the owner's ask): the votes earlier versions kept in the settings
   (settings.learn) are dropped at start-up, after the first pull, so they stop syncing as dead weight. The removal is stamped like any
   setting change (stampSettings marks it removed), so it wins on the other devices too; a phone still on an older version may add votes
   again, which nothing reads, and the next start here drops them */
async function dropLearn(){if(!settings||!('learn' in settings))return;delete settings.learn;await saveUserSettings()}
/* ---- choosing a piece by hand: a sheet with every item for the slot, best match for the rest of the outfit first ---- */
let picker=null,pastEdit=null;
/* (canPick and slotLabel from today.js, the restructure S3e, 2026-11-26: the picker, the score card and Today's rows ask them) */
const canPick=o=>!o.frozen||pastEdit===key(sel);   // a past day only while it is being corrected
// (2026-11-16) a casual piece picked by hand is called by its type: "T-shirt" in the shirt's row, "Cardigan" in the jacket's
const slotLabel=(s,o)=>({top:o.top&&CASUAL_JACKETS.includes(o.top.type)?TYPES[o.top.type]:o.suitDay?'Suit':'Blazer',bot:'Pants',shirt:o.shirt&&CASUAL_TOPS.includes(o.shirt.type)?TYPES[o.shirt.type]:'Shirt',tie:'Tie',clip:'Tie clip',vest:'Vest',watch:'Watch',belt:'Belt',shoes:'Shoes',socks:'Socks',coat:o.coat?TYPES[o.coat.type]:'Coat',links:'Cufflinks',pocket:'Pocket square'})[s]||s;
const pluralWord=w=>/^(shoes|pants|socks|cufflinks|jeans|chinos)$/.test(w);   // "Choose shoes", not "Choose a shoes" (W2-17-13)
const pickPic=i=>i.photo?`<img src="${srcOk(phSm(i))}" alt="">`:itemPic(i)?`<img src="${srcOk(itemPic(i).img)}" alt="">`:itemThumb(i,true);
/* ---- odd vests (2026-12-01, the owner's ask): on a vest day the vest of another of his suits that goes with the day's suit (planner-rules.js
   oddVests: a clearly darker vest, a classic color mix, one pattern, the same cloth weight), offered in the picker from the Vest row's ⇄.
   The plan wears one now and then (planner.js simOddVest), shown here as the current choice with the matching vest offered first. A pick is the day's rec.vestOf (with rec.vest
   true); today-plan.js gives the outfit o.vestOf, the painter paints the vest zone in that suit's cloth (asm-color.js asmCmItems) and the
   day's record holds it as ids.vest (days.js idsOf), so its wear counts on that suit. Only suits in rotation that day (not away being
   cleaned, not paused) are offered */
const vestChoices=o=>!o||!o.vest||!o.suitDay||!o.top?[]:oddVests(items.filter(i=>i.type==='suit'&&inRotation(i,di(sel))),o.top);
function vestPicker(o){const cur=o.vestOf?o.vestOf.id:o.top.id,odd=vestChoices(o);
  if(o.vestOf&&!odd.some(x=>x.vest.id===o.vestOf.id))odd.push({vest:o.vestOf,score:0,why:''});
  const card=(i,fit,why)=>{const on=i.id===cur,nmT=i.id===o.top.id?'Matching vest':(itemTitle(i)||sentence(nm(i)))+'’s vest';
    return `<button class="pick-it${on?' cur':''}" data-act="pickItTap" data-slot="vest" data-id="${esc(i.id)}" aria-label="${esc(nmT)}${why?', '+esc(why):''}: ${on?'wearing, ':''}${fit.toLowerCase()}"${on?' aria-current="true"':''}><span class="pick-pic">${pickPic(i)}</span><span class="pick-nm ${i.id===o.top.id?'cap':titleCls(i)}">${esc(nmT)}</span>${why?`<small class="mut pick-sub">${esc(sentence(why))}</small>`:''}<small class="fit ${i.id===o.top.id?'best':'good'}">${on?'Wearing · ':''}${fit}</small></button>`};
  $('#pick-sheet').innerHTML=`<div class="pick-head"><b id="pick-title">Choose a vest</b><button class="pick-x" data-act="pickCloseTap" aria-label="Close">×</button></div>
    <p class="mut"><small>The suit’s own vest, or one from your other suits that goes with it: darker, in a classic color mix, with only one pattern.</small></p>
    <div class="pick-grid">${card(o.top,'Matching','')}${odd.map(x=>card(x.vest,'Odd vest',x.why)).join('')}</div>`;
  picker={slot:'vest'};$('#pick-sheet').classList.add('on');$('#pick-backdrop').classList.add('on');$('#pick-sheet').scrollTop=0;
  layerOpen($('#pick-sheet'));backPush('pick')}
async function setOddVest(id){const k=key(sel),o=planFor()[k];if(!o||o.frozen||!o.top)return;
  const r={...(dayRecs[k]||{date:k})};r.vest=true;if(!id||id===o.top.id)delete r.vestOf;else if(items.some(i=>i.id===id))r.vestOf=id;else return;
  swapMsg='';await saveDay(r);renderToday()}
function openPicker(slot){const o=planFor()[key(sel)];if(!o||!canPick(o))return;if(slot==='vest'){if(!o.frozen&&o.vest&&o.top)vestPicker(o);return}const pool=slotPool(slot,o),hand=handPool(slot,o),cur=o[slot]&&o[slot].id,label=slotLabel(slot,{...o,shirt:null,top:null}).toLowerCase();   // (the slot's own word, not a casual piece's: "Choose a shirt")
  if(!o.frozen&&pool.length+hand.length<2&&!(slot==='pocket'&&!o.pocket&&pool.length)){swapMsg=`That's your only ${slot==='coat'?'coat':(TYPES[SLOT_TYPE(slot,o.suitDay)]||slot).toLowerCase()}, so there's nothing to choose from.`;renderToday();return}
  const scored=pool.map(i=>[fitOf(slot,o,i),i]).sort((a,b)=>b[0]-a[0]||(a[1].id<b[1].id?-1:1)),best=scored.length?scored[0][0]:0;
  const card=([f,i])=>{const [cls,txt]=fitTag(best-f),on=i.id===cur,sub=slot==='bot'&&i.type==='suit'?'The suit’s own pants':pickSub(i,pool);
    return `<button class="pick-it${on?' cur':''}" data-act="pickItTap" data-slot="${slot}" data-id="${esc(i.id)}" aria-label="${esc(itemTitle(i)||nm(i))}${sub?', '+esc(sub):''}: ${on?'wearing, ':''}${txt.toLowerCase()}"${on?' aria-current="true"':''}><span class="pick-pic">${pickPic(i)}</span>${favMark(i)}<span class="pick-nm ${titleCls(i)}">${esc(itemTitle(i)||sentence(nm(i)))}</span>${sub?`<small class="mut pick-sub">${esc(sub)}</small>`:''}<small class="fit ${cls}">${on?(o.frozen?'Recorded':'Wearing')+' · ':''}${txt}</small></button>`};
  const none=o.frozen&&slot!=='top'&&cur?`<button type="button" data-act="pickItTap" data-slot="${slot}" data-id="">None: I didn't wear one</button>`:'';
  $('#pick-sheet').innerHTML=`<div class="pick-head"><b id="pick-title">${o.frozen?`What ${label} did you wear?`:`Choose ${pluralWord(label)?label:aAn(label)}`}</b><button class="pick-x" data-act="pickCloseTap" aria-label="Close">×</button></div>
    ${favStrip(o)}<p class="mut"><small>${o.frozen?'Pick what you really wore on '+shortDate(sel)+'.':`${pluralWord(label)?`All the ${label}`:`Every ${label}`} you own, by the score the outfit gets with each, best first.`}</small></p>
    ${!o.frozen||none?`<div class="btns">${o.frozen?none:`<button type="button" id="pick-next" data-act="pickNextTap">Suggest another <span aria-hidden="true">↻</span></button>`}</div>`:''}
    <div class="pick-grid">${scored.map(card).join('')}</div>${handGroup(slot,o,hand,cur)}${combatAway(slot,o,hand)}`;
  picker={slot};$('#pick-sheet').classList.add('on');$('#pick-backdrop').classList.add('on');$('#pick-sheet').scrollTop=0;
  layerOpen($('#pick-sheet'));backPush('pick')}   // the phone's Back closes it (back.js)
/* the picker's "Casual · pick by hand" group (handPool): the casual pieces for the slot, under the usual ones, not scored; a casual top is
   worn instead of the shirt and the tie comes off that day (core.js needsTie, planner.js outfit) */
const HAND_NOTE={shirt:'Worn instead of the shirt: no tie that day.',top:'Worn instead of the jacket.',bot:'Worn instead of the pants.',shoes:'Combat boots, with camouflage pants.'};
/* combat boots owned but not offered (the day's pants are not camouflage): a line says why, so they don't seem lost */
const combatAway=(slot,o,hand)=>slot==='shoes'&&!o.frozen&&!hand.length&&items.some(i=>handPickSlot(i)==='shoes'&&inRotation(i,di(sel)))?'<p class="mut pick-away"><small>Combat boots go with camouflage pants: pick those first.</small></p>':'';
function handGroup(slot,o,hand,cur){if(!hand.length)return '';
  const card=i=>{const on=i.id===cur,sub=isCargo(i)?'Cargo pants':i.type==='shoes'?'Combat boots':TYPES[i.type],why=handWhy(i,o);
    return `<button class="pick-it hand-it${on?' cur':''}${why?' hand-no':''}" data-act="pickItTap" data-slot="${slot}" data-id="${esc(i.id)}" aria-label="${esc(itemTitle(i)||nm(i))}, ${esc(sub.toLowerCase())}: ${on?'wearing, ':''}${why?esc(why.toLowerCase()):'picked by hand'}"${on?' aria-current="true"':''}><span class="pick-pic">${pickPic(i)}</span><span class="pick-nm ${titleCls(i)}">${esc(itemTitle(i)||sentence(nm(i)))}</span><small class="mut pick-sub">${esc(sub)}</small><small class="fit ${why?'weak':'hand'}">${on?(o.frozen?'Recorded':'Wearing')+' · ':''}${why||'By hand'}</small></button>`};
  return `<div class="pick-hand" role="group" aria-labelledby="pick-hand-h"><b id="pick-hand-h" class="pick-hand-h">Casual · pick by hand</b><p class="mut"><small>${HAND_NOTE[slot]||''} Never planned or suggested.</small></p><div class="pick-grid">${hand.map(card).join('')}</div></div>`}
function closePicker(){const was=!!picker;picker=null;const s=$('#pick-sheet'),b=$('#pick-backdrop');if(s)s.classList.remove('on');if(b)b.classList.remove('on');
  if(was)layerClose(s);if(was)backDrop('pick');
  syncLaterRun('today')}   // a sync's redraw that waited for the picker (sync.js)
/* the setters other files call to assign these lets (restructure S1a, 2026-11-25): once files import each other an imported binding is read-only */
function setPastEdit(v){pastEdit=v}
function setSwapMsg(v){swapMsg=v}
function setTodayPullWait(v){todayPullWait=v}
backOn('pick',()=>closePicker());
function pickNext(){const s=picker&&picker.slot;closePicker();if(s)swapSlot(s)}
async function pickItem(slot,id){const k=key(sel),o=planFor()[k];if(!o)return;closePicker();
  if(slot==='vest')return setOddVest(id);
  const it=id?items.find(i=>i.id===id)||null:null;
  if(o.frozen)return correctPast(slot,it,true);   // (a pick on a day marked worn is what was really worn: it did nothing, silently, outside "Correct what you wore" (2026-11-18, the owner's coyote belt on a worn day))
  if(!it||(o[slot]&&o[slot].id===id))return;
  const rec={...(dayRecs[k]||{date:k}),ids:idsOf(o),suitDay:o.suitDay,vestOn:!!o.vest},follow=FOLLOW[slot]||[],force={};
  for(const s of SLOTS)if(s!==slot&&!follow.includes(s)&&o[s]&&!(s==='bot'&&o.suitDay))force[s]=o[s].id;
  force[slot]=id;suitPants(force,slot,o);keepHand(force,slot,o);bootsOff(force,slot,o);keepOff(force,k,slot);const skip={...(rec.skip||{})};delete skip[slot];rec.force=force;rec.skip=skip;delete rec.lock;notAhead(rec,k);pocketOn(rec,slot);
  ownSet(rec,force[slot]===id?{[slot]:id}:{});   // the piece chosen is the owner's own pick ("Another outfit" keeps it: ownPicks)
  if(slot==='belt'&&beltless(k,rec)){swapMsg='That belt needs shoes that don’t suit this outfit, so the belt stays as it was.';renderToday();return}
  swapMsg='';await saveDay(rec);await unlockClash(k);renderToday()}
/* wear a favorite look (fav.js, the picker's "Favorite looks" strip) on the day shown: its jacket, shirt and tie become the owner's own
   picks (rec.force, as pickItem's), the pieces that follow them are chosen again, a jacket of the other kind brings its kind (rec.kind),
   and the days after it that hold one of them let go (unlockClash); Undo puts the day's record back */
async function wearFav(k){const dk=key(sel),o=planFor()[dk],l=favLooks().find(x=>favLookKey(x)===k);if(!o||o.frozen||!l)return;closePicker();
  const p=favPieces(l);if(!p||!p.sh)return;   // (N5, D1: without fav.js no favorite look is worn; its strip isn't drawn either)
  const was=dayRecs[dk]?{...dayRecs[dk]}:{date:dk},rec={...was,ids:idsOf(o),suitDay:o.suitDay,vestOn:!!o.vest},follow=new Set(['top','shirt','tie',...FOLLOW.top,...FOLLOW.shirt,...FOLLOW.tie]),force={};
  for(const s of SLOTS)if(!follow.has(s)&&o[s]&&!(s==='bot'&&o.suitDay))force[s]=o[s].id;
  if(p.j){force.top=p.j.id;if(!isHandPick(p.j))rec.kind=p.j.type==='suit'?'suit':'blazer'}force.shirt=p.sh.id;if(p.tie)force.tie=p.tie.id;
  rec.force=force;delete rec.skip;delete rec.lock;delete rec.off;notAhead(rec,dk);ownSet(rec,{top:force.top,shirt:force.shirt,tie:force.tie});
  swapMsg='';await saveDay(rec);await unlockClash(dk);renderToday();
  toast(`Wearing a favorite look ${dayWord()==='today'?'today':'on '+shortDate(sel)}.`,FAV_UNDO_MS,{label:'Undo',fn:async()=>{await saveDay({...was});renderToday()}})}
/* ---- "Another outfit" (2026-11-30, the owner's placement B: the first row of the score card's swaps, scorecard.js rerollHtml) ----
   A tap throws the day's outfit out for a whole new one, which the planner picks under all its rules and around the coming days
   (planner.js rerollPick: no look turned down that day, in the top half of the day's outfits on looks). The look shown joins the day's
   turned-down looks (rec.reroll, read for that day only), and the day keeps only the owner's own choices: his picks (ownPicks), the pieces
   he took off (rec.off), the vest and the occasion; its lock, skips and the pieces pinned around an earlier change go. A long press (all)
   replaces his picks too. The record from before the first tap is kept in rec.rerollPrev, which "Back to plan" puts back; each tap and
   "Back to plan" has Undo. Reset, an occasion and Start the plan over drop it all (rerollDrop). rec.reroll, rec.rerollPrev and rec.own
   are plain day fields: synced and merged as one value each (merge.js dayFlat), cleaned by core.js cleanDay and the worker's dayWrong */
const RR_UNDO_MS=8000;
/* the owner's own picks on a day: the pieces he chose by hand (the picker, a favorite look worn: rec.own) that the day still pins
   (rec.force). The rest of force only holds the outfit around a change (a pick pins every other piece shown), so it isn't his */
const ownPicks=r=>{const o={};if(r&&r.own&&typeof r.own==='object'&&r.force)for(const [s,id] of Object.entries(r.own))if(id&&r.force[s]===id)o[s]=id;return o};
/* rec.own after a change: the picks still pinned, plus these */
function ownSet(rec,add){const o={...ownPicks(rec)};for(const [s,id] of Object.entries(add||{}))if(id&&rec.force&&rec.force[s]===id)o[s]=id;if(Object.keys(o).length)rec.own=o;else delete rec.own}
const rerollDrop=r=>{delete r.reroll;delete r.rerollPrev;delete r.own};
/* the day shown can be given another outfit: today or a coming workday with an outfit that can still change (not worn, not a past day), not
   a formal day, a wedding, a funeral, a day in uniform or a kept trip (its suitcase may be packed) */
const RR_NO=['wedding','funeral'];
/** @param {*} o */ function rerollOk(o){const r=dayRecs[key(sel)]||{};return !!o&&hasOutfit(o)&&!o.frozen&&canPick(o)&&isWorkday(sel)&&+dayOnly(sel)>=+todayDate()&&!o.formal&&!RR_NO.includes(o.occasion)&&!(o.top&&o.top.type==='blouse')&&!r.trip&&r.worn!==true}
/* the look shown, as rec.reroll keeps it: the pieces a person sees (no jacket when it is taken off) */
const lookOf=o=>{const l={};for(const s of ['top','shirt','tie','bot'])if(o[s])l[s]=o[s].id;return l};
/* a day's record as it was, to put back (rec.rerollPrev): everything but its date, stamps and the lock's save bookkeeping */
const rrKeep=r=>{const c={...(r||{})};for(const k of ['date','updated','fs','lockOnly','base','reroll','rerollPrev'])delete c[k];return c};
const rrWhen=()=>dayWord()==='today'?'today':shortDate(sel);
let rrBusy=false;
/** @param {*} [all] */ async function rerollWear(all){if(rrBusy)return;rrBusy=true;try{const k=key(sel),o=planFor()[k];if(!rerollOk(o))return;
  const was=dayRecs[k]?{...dayRecs[k]}:{date:k},rec={...was},mine=ownPicks(was),had=Object.keys(mine).length>0;
  rec.rerollPrev=was.rerollPrev&&typeof was.rerollPrev==='object'?was.rerollPrev:rrKeep(was);
  rec.reroll=[...(Array.isArray(was.reroll)?was.reroll:[]),lookOf(o)].slice(-RR_MAX);
  if(had&&!all){rec.force=mine;rec.own=mine}else{delete rec.force;delete rec.own}
  delete rec.skip;delete rec.lock;
  if(!(rec.force&&rec.force.top)&&!(rec.off&&rec.off.top))delete rec.kind;   // (the suit or blazer a pick or a jacket taken off pinned stays)
  notAhead(rec,k);swapMsg='';await saveDay(rec);await unlockClash(k);renderToday();
  const now=planFor()[k],w=rrWhen(),rep=all&&had?', your picks replaced':'';
  toast(now&&now.rerollLow?`No more strong outfits for ${w}${rep}: this is the best one left.`:`New outfit for ${w}${rep}.`,RR_UNDO_MS,{label:'Undo',fn:()=>rerollPut(k,was)})}finally{rrBusy=false}}
/* put a day's record back (Undo, Back to plan) and let the coming days that now clash with it go (unlockClash) */
async function rerollPut(k,r){swapMsg='';await saveDay({...r,date:k});await unlockClash(k);renderToday()}
async function rerollBack(){if(rrBusy)return;rrBusy=true;try{const k=key(sel),r=dayRecs[k];if(!r||!r.reroll)return;const was={...r};
  let n;if(r.rerollPrev&&typeof r.rerollPrev==='object')n={...r.rerollPrev,updated:r.updated};else{n={...r};rerollDrop(n);delete n.lock}
  await rerollPut(k,n);
  toast('Back to the planned outfit.',RR_UNDO_MS,{label:'Undo',fn:()=>rerollPut(k,was)})}finally{rrBusy=false}}
/* ---- correcting a past day: what was really worn replaces what was planned, so rest and "last worn" stay true ---- */
function togglePastEdit(){const k=key(sel);pastEdit=pastEdit===k?null:k;if(pastEdit)setListOpen(true);swapMsg='';renderToday()}
async function correctPast(slot,it,picked){const k=key(sel),r=dayRecs[k],o=planFor()[k];if(!r||!r.ids||!o||(pastEdit!==k&&!picked))return;   // (picked: from the picker, pickItem)
  const ids={...r.ids};let suitDay=!!r.suitDay;
  if(slot==='top'){if(!it)return;ids.top=it.id;if(it.type==='suit'){suitDay=true;ids.bot=it.id}else{if(suitDay||ids.bot===r.ids.top)ids.bot=null;suitDay=false}}
  else ids[slot]=it?it.id:null;
  const rec={...r,ids,suitDay,worn:true,edited:true};delete rec.auto;
  if(!suitDay||!hasVest(items.find(i=>i.id===ids.top)))rec.vestOn=false;
  swapMsg='Corrected.';
  // the locked days after it let go when one holds what was really worn (the jacket on the next workday, the tie within three): yesterday
  // corrected to the pink suit left today locked on it, "the same suit as the workday before" (fix round 3, W2-17-06)
  await saveDay(rec);await unlockClash(k,true);renderToday()}
const setFormal=(v,k)=>setOccasion(v?'formal':null,k);
/* give a day an occasion (or none): its swaps are dropped, since the outfit is chosen afresh for the occasion, and the coming days are
   released so they are planned around it (the suit that is right for the occasion may be locked on the day before) */
async function setOccasion(occ,k){k=k||key(sel);const r={...(dayRecs[k]||{date:k})};delete r.force;delete r.off;delete r.roll;delete r.skip;delete r.uniPrev;rerollDrop(r);delete r.vest;delete r.vestOf;delete r.formal;delete r.occasion;delete r.lock;delete r.kind;if(occ==='formal')r.formal=true;else if(occ)r.occasion=occ;if(k===key(sel))swapMsg='';await clearLocks();await saveDay(r);if(settingsOpen()){todayDirty();renderFormalUI()}else renderToday()}   // (kind too: a piece taken off, a moved outfit or a favorite worn pinned the blazer, and a funeral set later stayed a blazer day, the 2026-11-24 review's R4 N-1)
async function resetDay(){const k=key(sel),r=dayRecs[k];if(!r)return;const n={...r};delete n.off;delete n.roll;delete n.force;delete n.uniPrev;rerollDrop(n);delete n.skip;delete n.worn;delete n.vest;delete n.vestOf;delete n.lock;delete n.kind;notAhead(n,k);swapMsg='';await saveDay(n);renderToday()}   // (kind too: a piece taken off or a moved outfit pinned the suit or blazer, CR-4-07)
async function setWorn(v){const k=key(sel),o=planFor()[k];if(!o)return;const r=dayRecs[k]||{date:k},n={...r,ids:r.ids&&o.frozen?r.ids:idsOf(o),suitDay:o.suitDay,vestOn:o.frozen?!!r.vestOn:!!o.vest,worn:v};await saveDay(o.frozen?n:vestRec(n,o,dayRecs[k]));renderToday()}
/* clear what swaps and vest choices pinned on days after today, so the planner picks those days again; formal days stay.
   rules (new PLAN_RULES): only what the app chose goes, the week's locks (rec.lock) and pieces it recorded by itself (rec.auto);
   the owner's own picks (force, skip, the vest, a moved outfit's kind, a piece taken off) stay. Returns the days changed
   (rules: the days whose lock or recorded pieces went; else the days whose own picks were cleared) */
/* new planning rules (rules: true) let the coming days be planned again, keeping the owner's own picks. Start the plan over (Settings →
   Schedule, the owner's ask 2026-11-14: "let me completely redo the plan, throwing out my locks and changes") clears today and every
   coming day not marked worn: locks, swaps, picks, the vest, pieces taken off, the suit or blazer chosen; occasions stay (and days off,
   which are settings), and the past */
const dayChanged=(r,today)=>!!(r.force||r.skip||r.reroll||(!today&&r.ids)||typeof r.vest==='boolean'||(r.off&&(r.off.top||r.off.tie))||r.kind||(!today&&r.vestOn!==undefined)||(!today&&r.auto));
async function replanFuture(rules){const T=todayDate();let n=0;
  for(const r of Object.values(dayRecs)){const d=keyDate(r.date);if((rules?d<=T:d<T)||r.worn===true)continue;
    if(rules){if((!r.lock||r.trip)&&!r.auto)continue;const keep={...r};if(!r.trip)delete keep.lock;if(keep.auto){delete keep.auto;delete keep.ids;delete keep.suitDay;delete keep.vestOn}await saveDay(keep,true);n++;continue}   // (a kept trip's lock stays)
    const mine=dayChanged(r,+d===+T);if(!mine&&!r.lock&&!(+d===+T&&r.ids))continue;
    const keep={date:r.date};if(r.formal)keep.formal=true;if(r.occasion)keep.occasion=r.occasion;await saveDay(keep,true);if(mine)n++}
  planDirty();swapMsg='';scheduleSync();return n}
/* the planning rules changed since this wardrobe was last planned: re-plan the future once */
async function checkPlanRules(){if(!window.TEST_PLAN)return planRulesCheck()}   // (PLAN_RULES is read in planRulesCheck only: a bump selects only the tests that plan for real)
/* the rules this phone last planned by are the phone's own (meta PLAN_RULES_KEY, never synced; fix round 3, W1-1-01 = W1-4-01 = W1-2-06):
   kept in the synced settings, a joining phone took the backup's old number and re-planned on its second start, a phone still on an
   older version sent its lower number back with every settings save, and a roll-back brought one back. settings.planRules is read once,
   for a phone that has no number of its own yet (from before), and never written again */
const PLAN_RULES_KEY='plan_rules';
// (kept in localStorage too, read first so start-up waits for nothing on the usual path; the database's copy where it was lost)
const planRulesLs=()=>{try{const v=+localStorage.getItem(PLAN_RULES_KEY);return v>0?v:null}catch{return null}};
async function planRulesNote(v){try{localStorage.setItem(PLAN_RULES_KEY,String(v))}catch{}await metaPut(PLAN_RULES_KEY,v)}
async function planRulesCheck(){let mine=planRulesLs();if(mine!==null&&mine>=PLAN_RULES)return;
  // (nothing a re-plan would change, as on a new phone: no read, no re-plan, the number is noted)
  const T=todayDate(),work=Object.values(dayRecs).some(r=>(r.lock||r.auto)&&r.worn!==true&&keyDate(r.date)>T);
  if(mine===null&&work){try{const m=await metaGet(PLAN_RULES_KEY);if(typeof m==='number')mine=m}catch{}}
  const had=mine!==null?mine:(settings.planRules||0);
  if(had>=PLAN_RULES||!work){await planRulesNote(Math.max(had,PLAN_RULES));return}
  const n=await replanFuture(true);await planRulesNote(PLAN_RULES);
  // (not while the wardrobe can't dress a day yet: Today shows the first-outfit checklist, nothing was planned to speak of; audit 2026-12-01, D1-2-04)
  if(n&&!wardShort())setTimeout(()=>toast('The planner was updated: upcoming days were planned again. Your own picks were kept.',4500),400)}
const replanCount=()=>{const T=todayDate();return Object.values(dayRecs).filter(r=>{const d=keyDate(r.date);return d>=T&&r.worn!==true&&dayChanged(r,+d===+T)}).length};
async function replanButton(){const T=todayDate(),n=replanCount();
  const locked=Object.values(dayRecs).some(r=>r.lock&&keyDate(r.date)>=T&&r.worn!==true);
  if(!n&&!locked){renderReplanUI('Nothing to start over: today and every coming day already follow the planner.');return}
  // (fix round 3, W2-17-19: today's outfit changed although its pill read "✓ Wore": the question now says so plainly)
  const tw=isWorkday(T)&&!(dayRecs[key(T)]&&dayRecs[key(T)].worn===false)?' Today’s outfit may change too, even though it shows ✓ Wore: if you are already wearing it, tap Cancel.':'';
  if(!await askConfirm(`Start the plan over?\n\nToday and every coming day are planned afresh: the week's locks and ${n?`your changes on ${n} day${n===1?'':'s'} (swaps, picks, the vest, pieces taken off)`:'any changes'} are thrown out.${tw} Occasions, days off, days marked worn and the past stay as they are.`,{ok:'Start over'}))return;
  const m=await replanFuture();renderReplanUI(m?`Started over: ${m} day${m===1?'':'s'} with changes planned afresh, and the week unlocked.`:'Started over: the week was unlocked and planned afresh.');todayDirty()}
/** @param {*} [msg] */ function renderReplanUI(msg){const el=$('#replan-status');if(!el)return;const n=replanCount();
  el.textContent=msg||((n?`${n} day${n===1?' has':'s have'} your changes (swaps, picks, the vest, pieces taken off).`:'Today and the coming days follow the planner.')+' Plans afresh from today, throwing out the week\'s locks and your changes; occasions, days off and days marked worn stay.')}
async function setVest(v){const k=key(sel),o=planFor()[k];if(!o)return;
  if(o.frozen){const r0=dayRecs[k];if(pastEdit!==k||!r0)return;await saveDay({...r0,vestOn:!!v,worn:true,edited:true});renderToday();return}
 const r={...(dayRecs[k]||{date:k})};r.vest=v;if(!v)delete r.vestOf;swapMsg='';await saveDay(r);renderToday()}   // (the vest off: an odd vest picked goes too)
/* Reset: a card of its own under the month, like the other cards, on a day the user changed (a swap, a pick, the vest); it puts the
   planned outfit back */
function resetCard(o){return o&&!o.frozen&&(o.overrides||o.vestOverride)?`<section class="mbox resetbox" id="rbox"><button class="month-link resetlink" data-act="resetTap" aria-label="Reset changes" title="Undo your changes to this day"><span class="rsicon" aria-hidden="true">↺</span><b>Reset</b></button></section>`:''}
function dayActions(o){
  const T=todayDate(),d=dayOnly(sel),past=d<T;
  let h='';
  // whether it was worn is marked on the picture (wornMarks)
  if(o.occasion)h+=`<span class="ftag" title="Set in Settings, Occasions" aria-label="${o.occasion==='formal'?'Formal day':'Occasion: '+occLabel(o.occasion)}">${o.occasion==='casual'?'No jacket':occLabel(o.occasion)}${o.occasion==='formal'?'<span class="fx"> day</span>':''}</span>`;
  // today is a public holiday or a day off of the user's own: Today shows the next workday, and says why (fix round 3, W2-16-09: it jumped
  // to Sunday without a word on National Day)
  const offT=d>T&&+d===+homeDay()&&settings.workdays.includes(T.getDay())?offName(T):'';
  // today isn't a workday (a weekend day, a holiday, a day off) and Today shows the next one: a way to work today after all (daysoff.js
  // workOnSet, "Work this day", 2026-11-30)
  const offW=d>T&&+d===+homeDay()&&!isWorkday(T),workT=offW?` <button type="button" class="linkbtn" data-act="workOnTap" data-day="${isoKey(T)}">Plan an outfit for today</button>`:'';
  const offNote=offT?`<p class="mut offtoday" id="offtoday"><small>Today is ${esc(offT)}, a day off. This is ${esc(DAY_NAMES[d.getDay()])}’s outfit.${workT}</small></p>`
    :offW?`<p class="mut offtoday" id="offtoday"><small>Today isn’t a workday. This is ${esc(DAY_NAMES[d.getDay()])}’s outfit.${workT}</small></p>`:'';
  // an extra workday (core.js workOnDay): said so, with a way to give it back while it hasn't passed
  if(workOnDay(sel))h+=`<span class="ftag xwtag">Extra workday</span>${past?'':`<button type="button" class="linkbtn" data-act="workOffTap" data-day="${isoKey(sel)}" aria-label="Remove this extra workday">Remove</button>`}`;
  if(past&&o.frozen)h+=`<button class="pastedit${pastEdit===key(sel)?' on':''}" data-act="pastEditTap" aria-pressed="${pastEdit===key(sel)}">${pastEdit===key(sel)?'Done':'Correct this day'}</button>`;
  return offNote+(h?`<div class="dayact">${h}</div>`:'')+(past&&o.frozen&&pastEdit===key(sel)?'<p class="mut"><small>Tap ⇄ beside a piece to set what you really wore. The planner then counts that, not what was planned.</small></p>':past&&o.frozen&&o.worn!==true?'<p class="mut"><small>Past day: kept as it was planned.</small></p>':'')+(swapMsg?`<p class="mut"><small>${swapMsg}</small></p>`:'');
}
/* the tests' access point (tests/hook.js): the names only the tests use; the app never reads HOOK */
globalThis.HOOK={__proto__:globalThis.HOOK||null,correctPast,planRulesNote,replanFuture,resetDay,setFormal,swapSlot,togglePastEdit,get pastEdit(){return pastEdit},set pastEdit(v){pastEdit=v},get swapMsg(){return swapMsg},set swapMsg(v){swapMsg=v},openPicker,pickItem,recordDays,setOccasion,setWorn,checkPlanRules,closePicker,dropLearn,get picker(){return picker},whenPulled,rerollWear,rerollBack,setVest,setOddVest};
export {vestChoices,setOddVest,rerollWear,rerollBack,rerollOk,ownPicks,swapMsg,todayPullWait,whenPulled,recordDays,swapSlot,dropLearn,picker,pastEdit,canPick,slotLabel,openPicker,closePicker,pickItem,wearFav,togglePastEdit,correctPast,setFormal,setOccasion,resetDay,setWorn,replanFuture,checkPlanRules,planRulesNote,renderReplanUI,setVest,resetCard,dayActions,setPastEdit,setSwapMsg,setTodayPullWait};
/* index.html's (act.js): the piece picker's backdrop, and Settings' "Start the plan over" */
function pickBackdropTap(){closePicker()}
function replanTap(){replanButton()}
/* the picker's and Today's (act.js): a piece in the picker (data-slot, data-id; '' = "None: I didn't wear one"), its ×, Suggest another,
   the Reset card, and "Correct this day" / Done on a past day */
function pickItTap(el){pickItem(el.dataset.slot,el.dataset.id)}
function pickCloseTap(){closePicker()}
function pickNextTap(){pickNext()}
function resetTap(){resetDay()}
function pastEditTap(){togglePastEdit()}
acts({pickBackdropTap,replanTap,pickItTap,pickCloseTap,pickNextTap,resetTap,pastEditTap});
serve('picker-close',closePicker);   // the restructure S6f: ui.js's Escape (it loads before this file)
