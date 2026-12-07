/* Daily Wardrobe: outfit rules, planning and scoring (no DOM access; also loaded by the analysis worker) */
import {CASUAL_TOPS,LUM,SLOTS,arriveN,camoPants,uniWorn,careLimit,colName,isoKey,dayClimate,dayRecs,desc,di,handPickSlot,hasVest,inRotation,isHandPick,isWorkday,itemSeason,items,key,keyDate,metalWord,needsJacket,needsTie,nm,occOf,patOf,planCol,prettyCols,primaryCol,pw,seasonFit,settings,shoeStyle,todayDate,trouserKind,watchOpts,wearsJacket,wearsTie} from './core.js';
import {oddVestRate,oddVests,LOOK_K,fam,withColRun,pcol,SH,HARM,colsOf,lumOf,darkShirt,lightTop,darkMode,darkUnderLight,tieLum,shirtScore,tieScore,pairScore,patInfo,patsOf,patternScore,formalTop,clothesScore,shoeScore,sockEcho,sockScore,sockBright,sockBold,sockPatScore,leatherGroup,finish,metalOf,metalSame,enamelPref,psWhite,psSameTie,psEcho,pocketScore,beltFit,beltWait,shoeFormality,watchFit,PLAN_RULES,favKey,favLookKey,favLooks,favItemSet,isFavItem,favLookOf,QWIN,jacketGroup,JKT_SAME,colourRepeat,lockStale,idsAhead,shirtGroup,tieGroup,PAIR_GAP,PAIR_DAYS,shirtLook,tieLook,shirtRepeat,tieRepeat,lookRepeat,shoeSuits,clothesHard,accMetal,colRun,TIE_ON_SHIRT,BLAZER_TROUSERS,camoUniform,FORMAL_SHIRT_K,formalShirt,formalTie,OCC,shoeCtx,shoeClash,sockFormalDay,clipAllowed,PS_MIN,PS_AGAIN,SHOE_WATCH,SHOE_AGAIN,RAIN_SUEDE,FAV_REST_K,FAV_TIE,FAV_LOOK_REST,FAV_WEEK,SH_CAP,TIE_DUE,TIE_LIGHT,TIE_LIGHT_GAP,LIGHT_TIE_SHIRTS,LOOK_PAIR,LOOK_FREE,LOOK_RESTED,FORMAL_QWIN,TIE_CREEP,TIE_CREEP_MAX,JKT_AGAIN,NO_SHOES,wardStart,topGw,COMBO_CAP,comboRepeat,pairRepeat,TIE_GAP,NEXT_SHIRT,aheadTie,aheadShirt,SHOE_LINE,patsHard,shirtJacketHard,tieFlat,tieAsShirt,blackOnBlack,pantsAsJacket,oneColor,occTop,spokenCol} from './planner-rules.js';
import {DIAL_KEYS,DIAL_NAMES,DIAL_OF_CHECK,DIAL_RULES,dCol,dialHarmony,dialTexture,dialOccasion,FRESH_FULL,dialFreshness,dialVariety,pairSeen,dialInterest,INT_W,dialLook} from './planner-dials.js';
/* ---- "Another outfit" (the score card's row, 2026-11-30, the owner's placement B; history.js rerollWear) ----
   rec.reroll: the looks turned down for this day, oldest first, each {top, shirt, tie, bot} by id (top null when no jacket shows: then the
   pants count). Read only for that day: later days may wear those looks. Such a day is planned by rerollPick:
   - no turned-down look again (rerollOf .has: every piece the look names; the pants only where no jacket shows)
   - the floor: the outfit's look (dialLook, through planLook: the score card's rank value) in the top half of the day's outfits that break
     no rule (rrFloor: the same outfits rankLooks counts, from the same pools), so "Nth best of M" reads N <= M/2
   - a whole new outfit where the floor allows: a jacket not turned down (nor held for a day ahead, nor the workday before's), then a shirt
     and tie not in any turned-down look (rerollTiers)
   - within that, the planner's own choice: the jacket's score (chooseJacket), the clothes window, the repeats and the look (clothesPick's choose)
   - nothing clears the floor: the best of the rest (any clean outfit not turned down), and the outfit says so (rerollLow)
   Not on a day locked as shown (its lock is the outfit the last tap gave: the tap drops the lock), a kept trip, a formal day, a wedding or a
   funeral (Today shows no row there; a record synced from elsewhere is planned as usual) */
const RR_MAX=20;   // the turned-down looks kept per day (rec.reroll; the oldest go first)
function rerollOf(rec,lock,trip,day,casual){const L=rec&&Array.isArray(rec.reroll)?rec.reroll:[];
  if(!L.length||lock||trip||day.formal||(day.occ&&!casual))return null;
  const id=v=>typeof v==='string'&&v?v:null,looks=L.slice(-RR_MAX).filter(l=>l&&typeof l==='object').map(l=>({top:id(l.top),shirt:id(l.shirt),tie:id(l.tie),bot:id(l.bot)})).filter(l=>l.top||l.shirt||l.tie);
  if(!looks.length)return null;const set=k=>new Set(looks.map(l=>l[k]).filter(Boolean));
  const has=(t,b,sh,x)=>looks.some(l=>(!l.top||(!!t&&t.id===l.top))&&(!l.shirt||(!!sh&&sh.id===l.shirt))&&(!l.tie||(!!x&&x.id===l.tie))&&(!!l.top||!l.bot||(!!b&&b.id===l.bot)));
  return {looks,tops:set('top'),shirts:set('shirt'),ties:set('tie'),has,floor:null}}
/* the clothes "Another outfit" chooses from, for one jacket, best tier first: 0 clears the floor with a shirt and tie in no turned-down look,
   1 clears the floor, 2 breaks no rule, 3 isn't turned down, 4 any (lookC: the planner's look of a candidate, clothesPick's) */
function rerollTiers(R,top,sd,cands,hardC,lookC){const td=k=>R.has(top,sd?top:k.pt,k.sh,k.x),share=k=>(!!k.sh&&R.shirts.has(k.sh.id))||(!!k.x&&R.ties.has(k.x.id));
  const notTD=cands.filter(k=>!td(k)),clean=notTD.filter(k=>!hardC(k)),strong=R.floor==null?[]:clean.filter(k=>lookC(k)>=R.floor-1e-9);
  return [strong.filter(k=>!share(k)),strong,clean,notTD,cands]}
/* the floor: the look value of the outfit at the middle of the day's outfits that break no rule (dayLooks: rankLooks' own count, over every
   jacket of the day's kind, pants, shirt and tie in rotation, with the shoes, belt and watch lookLeather gives them); null when none does */
const rrMemo=new WeakMap();   // the floor per simulation's pools (planSim's by) and day: the picker's peeks plan one day again and again
function rrFloor(c){const {day,suitDay,noJ,noT,by,n}=c,mk=[n,suitDay,noJ,noT,day.occ,!!day.formal,day.clim&&day.clim.season,!!(day.clim&&day.clim.rain)].join('|');
  let m=rrMemo.get(by);if(!m){m=new Map();rrMemo.set(by,m)}if(!m.has(mk))m.set(mk,rrFloor0(c));return m.get(mk)}
function rrFloor0(c){const {day,suitDay,noJ,noT,by}=c,P={top:noJ?[]:by(suitDay?'suit':'blazer'),bot:by('pants'),shirt:by('shirt'),tie:noT?[]:by('tie'),shoes:by('shoes'),belt:by('belt'),watch:by('watch')};
  const occ=day.occ||(day.formal?'formal':null),cur={suitDay,clim:day.clim,formal:!!day.formal,occasion:occ,top:P.top[0]||null,bot:P.bot[0]||null,shirt:P.shirt[0]||null,tie:P.tie[0]||null};
  const look=planLook(day,suitDay,P.shoes,P.belt,P.watch),{scores}=dayLooks(P,cur,look);
  return scores.length?scores[Math.max(1,Math.floor(scores.length/2))-1]:null}
/* the jacket and the clothes for "Another outfit": each jacket the day allows (chooseJacket's order, those new to the day first) with its
   best tier of clothes; the first jacket whose clothes clear the floor in the best way wins. {j, pick, low} */
function rerollPick(c){const R=c.rr,{day}=c;R.floor=rrFloor(c);
  const prevJ=day.prev&&day.prev[0]&&day.prev[0].jid,ahead=day.ahead&&day.ahead.ids||[],old=j=>!!j&&(R.tops.has(j.id)||ahead.includes(j.id)||prevJ===j.id);
  const js=chooseJacket(c,true),order=[...js.filter(j=>!old(j)),...js.filter(old)];let best=null;
  for(const j of order){const {pick,tier}=clothesPick(c,j),k=(tier>1?100:0)+(old(j)?10:0)+tier;if(!best||k<best.k)best={j,pick,k};if(!k)break}
  return {j:best.j,pick:best.pick,low:best.k>=100}}
/* ---- one day's outfit ----
   outfit() dresses one day in order: the day's pools (dayPools), the jacket (chooseJacket), the waistcoat, the pants, shirt and tie
   (chooseClothes), the shoes, belt and watch (chooseLeather), the rest (chooseAccessories) and what the day should be told (outfitNotes).
   Each step takes the pieces it wears (take), so the order is the planner's: rest counts the earlier steps' pieces as worn. The steps
   share the day through the context dayPools returns (c) */
function outfit(suitDay,n,by,last,rec,day){
const c=dayPools(suitDay,n,by,last,rec,day);suitDay=c.suitDay;day=c.day;
// "Another outfit" (rec.reroll): the jacket and the clothes are chosen together (rerollPick), else as always
const rr=c.rr?rerollPick(c):null;
const top=rr?c.take(rr.j):chooseJacket(c);
// vest: part of a three-piece suit; worn per the user's setting unless the day overrides it
const vm=settings.vestMode||'auto',vov=rec&&typeof rec.vest==='boolean'?rec.vest:null;
const vest=!!(suitDay&&hasVest(top)&&(vov!==null?vov:vm==='always'||(vm==='auto'&&(day.formal||day.occ==='wedding'||day.clim.season!=='warm'))));
const {bot,shirt,tie}=rr?takeClothes(c,top,rr.pick):chooseClothes(c,top);
const {shoes,belt,watch,B}=chooseLeather(c,top,bot);
// the uniform worn (core.js uniWorn, the blouse not taken off): no coat, picked, locked or not, and no coat note (the owner, 2026-12-02)
const uni=uniWorn({top,bot})&&!(rec&&rec.off&&rec.off.top);
const {socks,clip,links,pocket,coat,french,needCoat}=chooseAccessories(c,{top,bot,shirt,tie,shoes,belt,watch,vest,uni});
const {notes,jn}=outfitNotes(c,{top,bot,shirt,tie,shoes,belt,watch,links,coat,french,needCoat,B});
const clim=day.clim,force=c.force;
// no waistcoat without a tie (the owner, 2026-11-13: "No one should ever wear a vest and no tie"): a day planned without a tie (the dress
// code, a casual day) has none, whatever the vest setting or the day's own choice
const o={suitDay,top,bot,shirt,tie,shoes,belt,socks,watch,clip,links,coat,pocket,vest:vest&&!!tie,vestOverride:vov!==null,notes:notes.map(prettyCols),clim,formal:!!day.formal,occasion:day.occ||(day.formal?'formal':null)};Object.defineProperty(o,'jn',{value:jn.map(prettyCols)});   // (not enumerable: no copy of the outfit carries it)
// the suit jacket taken off and other pants picked for the day (force.bot, a pair of pants: Today's ⇄ on the suit's pants, the owner's
// ask 2026-11-16): those pants are worn and the suit is not
const sep=suitDay&&top&&rec&&rec.off&&rec.off.top&&force.bot&&(by('pants').find(i=>i.id===force.bot)||c.hpBotAny)||null;
const r=takeOff(o,rec&&rec.off,c.untake,sep&&c.take(sep));
// the uniform blouse's sleeves rolled up for the day (Today's Sleeves row, rec.roll, 2026-11-17): only its picture and drawing change
if(rec&&rec.roll&&r.top&&r.top.type==='blouse')r.rolled=true;
// those pants worn: the day's notes are made again for what is worn (no jacket, those pants, the same shirt, tie, shoes and belt), so
// none speaks of the suit's trousers (the owner, 2026-11-17: "None of your shoes suit mid gray worsted pants." under multicam pants)
if(sep&&r.offSuit&&r.bot!==top)r.notes=sepNotes(c,r,top,{links,coat,french,needCoat,B});
// no outfit left that clears "Another outfit"'s floor: the best of the rest was taken, and the tap says so (history.js rerollWear)
if(rr&&rr.low)Object.defineProperty(r,'rerollLow',{value:true});   // (not enumerable, as favDue)
return r}
/* the notes of a suit day worn with other pants (takeOff's sep): outfitNotes for the pieces worn, as a day without the suit; a packed
   suit's own note goes with it */
function sepNotes(c,r,suit,{links,coat,french,needCoat,B}){
  const {notes}=outfitNotes({...c,suitDay:false,tripOff:c.tripOff.filter(x=>x.id!==suit.id)},{top:null,bot:r.bot,shirt:r.shirt,tie:r.tie,shoes:r.shoes,belt:r.belt,watch:r.watch,links,coat,french,needCoat,B});
  return notes.map(prettyCols)}
/* the day as the steps see it: the dress code and occasion (dayDress), rest (dayRest), the day's picks (dayHandPicks), the wash (dayWash),
   the lock (dayLock), each slot's pool (dayPool), taking pieces (dayTake) and the day's shoes (dayShoes), in that order */
function dayPools(suitDay,n,by,last,rec,day){
const dd=dayDress(suitDay,by,rec,day||{formal:false,clim:{season:'mild',rain:false,cold:false},hasLinks:false});day=dd.day;
const {casual,occ,full,noJ,noT}=dd;
const {since,rest,over,rb,fv}=dayRest(n,last);
// a day's record can pin pieces (force) or rule them out (skip) after the user swaps something; a day the app has locked (rec.lock:
// the pieces it showed for one of the coming days) keeps them, so a change on one day doesn't reshuffle the days already shown.
// (day.fav: a favorite look due on a day not yet locked or picked, planSim's favDue: its jacket, shirt and tie pinned like a pick)
const force=day.fav?{...(rec&&rec.force||{}),...day.fav}:rec&&rec.force||{},skip=rec&&rec.skip||{};
const hp=dayHandPicks(force,n,noJ,dd.suitDay);suitDay=hp.suitDay;const {hpTop,hpShirt,hpBotAny,hpShoes,hpBot}=hp;
const LT={top:suitDay?'suit':'blazer',bot:suitDay?null:'pants',shirt:'shirt',tie:'tie',shoes:'shoes',belt:'belt',socks:'socks',watch:'watch',clip:'tieclip',links:'cufflinks',pocket:'pocketsquare'};
const {washing,washed}=dayWash(day,casual,since);
const {lock,trip,tripOff}=dayLock(rec,force,skip,LT,by,day,washing);
const pool=dayPool({by,force,skip,lock,hpTop,hpShirt,hpBot,washed,full,casual,suitDay,noJ});
const {take,untake,argBest,best}=dayTake(n,last,since,rb,fv);
const {S,shoeOk}=dayShoes(day,pool);
const rr=rerollOf(rec,lock,trip,day,casual);   // "Another outfit": the looks turned down for this day (null: planned as always)
return {day,suitDay,n,by,last,rec,casual,occ,full,noJ,noT,force,lock,trip,tripOff,hpTop,hpBotAny,hpShoes,since,rest,over,rb,pool,take,untake,argBest,best,S,shoeOk,fv,rr}}
/* the dress code and occasion: {day, suitDay, casual, occ, full, noJ, noT} (suitDay and day as the day is really dressed) */
function dayDress(suitDay,by,rec,day){
const casual=day.occ==='casual',occ=OCC[day.occ];if(casual)suitDay=false;   // no jacket and no tie: trousers and a shirt
// the dress code (settings.dress): without jackets every workday is planned like that occasion, with a tie if ties are worn; without
// ties none is picked. A formal day, a wedding or a funeral is still dressed in full from what is owned
// a casual top picked by hand for the shirt slot (core.js CASUAL_TOPS): the top layer in place of the shirt, so no tie and no tie clip
const casPick=!!(rec&&rec.force&&rec.force.shirt&&CASUAL_TOPS.includes((items.find(i=>i.id===rec.force.shirt)||{}).type));
const full=day.formal||!!occ,noJ=casual||(!full&&!wearsJacket()),noT=casual||casPick||(!full&&!wearsTie());if(noJ&&!casual){suitDay=false;day={...day,nojkt:true}}
// no blazer in the wardrobe on a blazer day (or no suit on a suit day): wear the other kind rather than no jacket
if(!noJ&&!by(suitDay?'suit':'blazer').length&&by(suitDay?'blazer':'suit').length)suitDay=!suitDay;
// no jacket of either kind in the wardrobe: trousers, a shirt and a tie rather than a suit day with nothing below the waist
if(!noJ&&suitDay&&!by('suit').length&&!by('blazer').length)suitDay=false;
return {day,suitDay,casual,occ,full,noJ,noT}}
/* rest: days since the piece was worn. Each rest bonus rises quickly at first (rb: over 10 days; a shirt over 45, trousers over 60) and
   then keeps creeping up (over()), so a piece that is always one point short of another still comes round instead of never being worn.
   {since, rest, over, rb, fv} */
function dayRest(n,last){
// a piece never worn yet has full rest (it comes round soon) but creeps only from the day it was added (fresh): it counted as rested
// a year, 63 points over a jacket rested six weeks, so two new brown suits outweighed JKT_SAME and ran back to back (2026-11-16, 22-23 Nov)
const fresh=i=>{if(last[i.id]!=null||!i.added)return null;const a=new Date(i.added);return n-di(new Date(a.getFullYear(),a.getMonth(),a.getDate()))};
// a favorite piece (settings.fav.items) counts its rest a quarter longer, so its rest target is a fifth shorter (FAV_REST_K); since stays
// the real days, for the wash and the shoes worn yesterday
const fv=favItemSet(),fk=i=>fv&&fv.has(i.id)?FAV_REST_K:1;
const since=i=>n-(last[i.id]??-1e5),rest=i=>Math.min(since(i)*fk(i),60),over=(i,from)=>Math.min(Math.max(0,(fresh(i)??since(i))*fk(i)-from),300);
const rb=i=>Math.min(rest(i),10)*.4+over(i,10)*.01;
return {since,rest,over,rb,fv}}
/* a piece the planner never plans (core.js isHandPick: a casual top, a cardigan or chore jacket, cargo pants) is worn only when the day's
   pick names it for its own slot and it is in rotation that day; a casual jacket makes the day a blazer day (odd pants).
   {hpTop, hpShirt, hpBotAny, hpShoes, hpBot, suitDay} */
function dayHandPicks(force,n,noJ,suitDay){
const hp=s=>{const id=force[s],x=id&&items.find(i=>i.id===id);return x&&handPickSlot(x)===s&&inRotation(x,n)?x:null};
const hpTop=noJ?null:hp('top'),hpShirt=hp('shirt'),hpBotAny=hp('bot'),hpShoes=hp('shoes');if(hpTop)suitDay=false;const hpBot=suitDay?null:hpBotAny;
return {hpTop,hpShirt,hpBotAny,hpShoes,hpBot,suitDay}}
/* the washing cycle (settings.laundryDays, default 1): a shirt worn within that many days is in the wash, so it is left out of the
   day's shirts unless there is no other; a lock holding such a shirt (it was worn on a day before, by hand) lets go. Not on a
   formal day, a wedding or a funeral: the occasion's shirt outweighs the washing, as its suit outweighs rotation. {washing, washed} */
function dayWash(day,casual,since){
// every shirt in the wash: the one washed longest ago, never yesterday's for its colour (the audit: three shirts, laundry 3 days, the
// white shirt two workdays running)
const LD=day.formal||(day.occ&&!casual)?0:Math.max(0,+(settings.laundryDays??1)||0),washing=i=>LD>0&&since(i)<=LD,washed=l=>{const f=l.filter(i=>!washing(i));if(f.length)return f;
  let m=-Infinity;for(const i of l)m=Math.max(m,since(i));return l.filter(i=>since(i)===m)};
return {washing,washed}}
/* the day's lock (rec.lock), as it holds today: {lock, trip, tripOff}. The lock is dropped as a whole when one of its pieces is gone
   (deleted, taken out of rotation) or the forecast has turned against it: suede shoes on a rainy day, a cold-weather piece on a warm day.
   A kept trip (pack.js "Keep these outfits", rec.trip: "These outfits stay as shown", its suitcase may be packed) keeps its lock (the code
   review, CR-3-01): a piece gone lets go of its own slot only (shoes take their belt and socks with them), and the forecast or the wash
   changes nothing; the day's notes say so (tripOff) */
function dayLock(rec,force,skip,LT,by,day,washing){let lock=rec&&rec.lock||null;
const trip=!!(rec&&rec.trip),tripOff=[];
if(lock)for(const sl in LT){const id=lock[sl],t=LT[sl];if(!id||!t||force[sl]||(skip[sl]||[]).includes(id))continue;const x=by(t).find(i=>i.id===id);
  const wet=!!x&&sl==='shoes'&&day.clim.rain&&finish(x.leather)==='suede',season=!!x&&seasonFit(x,day.clim.season)<=-15;
  if(!x||wet||season||(sl==='shirt'&&washing(x)&&by(t).some(i=>!washing(i)))){if(!trip){lock=null;break}
    if(!x){lock={...lock};for(const s of sl==='shoes'?['shoes','belt','socks']:[sl])delete lock[s]}else if(season)tripOff.push(x)}}
return {lock,trip,tripOff}}
/* each slot's pool for the day: pool(type, slot): the hand-picked piece, the pick, the lock, else every piece not skipped (the trousers
   the day allows, the shirts out of the wash) */
function dayPool({by,force,skip,lock,hpTop,hpShirt,hpBot,washed,full,casual,suitDay,noJ}){
const pool=(type,slot)=>{const h=slot==='top'?hpTop:slot==='shirt'?hpShirt:slot==='bot'?hpBot:null;if(h)return [h];
  const all=by(type),f=force[slot];if(f){const x=all.find(i=>i.id===f);if(x)return [x]}
  const s=skip[slot]||[],l=lock&&lock[slot];if(l&&!s.includes(l)){const x=all.find(i=>i.id===l);if(x)return [x]}
  const left=all.filter(i=>!s.includes(i.id)),any=left.length?left:all;if(slot==='bot'){const ok=any.filter(botFits);return ok.length?ok:any}return slot==='shirt'?washed(any):any};
// the trousers a day allows: dress trousers only on a formal day, a wedding or a funeral; jeans with a blazer only when the dress code
// says so (settings.dress.jeans); chinos with a blazer, and anything on a day without a jacket
const botFits=i=>{const k=trouserKind(i);if(full&&!casual)return k==='dress';if(!suitDay&&!noJ&&k==='jeans')return !!(settings.dress&&settings.dress.jeans);return true};
return pool}
/* taking pieces for the day: take (worn: rest restarts), untake, argBest (the best by a score plus rest), best (argBest taken) */
function dayTake(n,last,since,rb,fv){
const was={},take=b=>{if(!b)return null;const c={...b,rest:Math.min(since(b),60)};if(!(b.id in was))was[b.id]=last[b.id];last[b.id]=n;return c};
// a piece taken off for the day (rec.off) was not worn: its rest goes back to what it was
const untake=b=>{if(!b||!(b.id in was))return;if(was[b.id]===undefined)delete last[b.id];else last[b.id]=was[b.id]};
const argBest=(arr,sc)=>{let b=null,bs=-1e9;for(const i of arr){const s=sc(i)+rb(i)+(fv&&fv.has(i.id)?FAV_TIE:0);if(s>bs){bs=s;b=i}}return b},best=(arr,sc)=>take(argBest(arr,sc));
return {take,untake,argBest,best}}
/* the day's shoes, and whether any of them suit the jacket and pants (not patent: a last resort); on a rainy day not suede either while
   the day has a smooth pair (the code review R3 N1, 2026-11-24: the jacket and clothes choice steer to a jacket a dry pair suits). {S, shoeOk} */
function dayShoes(day,pool){
const S=pool('shoes','shoes'),wet=!!(day.clim&&day.clim.rain)&&S.some(s=>!['patent','suede'].includes(finish(s.leather)));
const shoeOk=(t,b)=>!S.length||S.some(s=>finish(s.leather)!=='patent'&&!(wet&&finish(s.leather)==='suede')&&shoeSuits(t,b,s));
return {S,shoeOk}}
/* the jacket (null on a day without one) */
/* (all: every jacket the day allows, best first by the same score, nothing taken: "Another outfit" tries them in turn, rerollPick) */
function chooseJacket(c,all){const {day,suitDay,by,occ,noJ,noT,since,rest,over,pool,argBest,best,shoeOk}=c;
// suits rotate (least recently worn first); season and formality can override a few days of rest
// a suit whose only shoes were worn yesterday (a black suit the day after black shoes) waits a day when another suit can go first
const shoeBound=i=>{if(i.type!=='suit'||day.formal||occ)return false;const ok=by('shoes').filter(s=>finish(s.leather)!=='patent'&&shoeSuits(i,i,s));return ok.length>0&&ok.every(s=>since(s)<=1)};
// a cold-weather suit on a warm day (or a summer one on a cold day) only when there is no other
const offSeason=i=>seasonFit(i,day.clim.season)<=-15?200:0;
const noShoes=i=>{if(i.type==='suit')return !shoeOk(i,i);const P=pool('pants','bot');return P.length>0&&!P.some(pt=>shoeOk(i,pt))};
const againJ=i=>day.prev&&day.prev[0]&&day.prev[0].jid===i.id?JKT_AGAIN:0;
const tpl=noJ?[]:pool(suitDay?'suit':'blazer','top'),tgw=topGw(tpl);
// a real mistake in the clothes (clothesHard) is not planned while another jacket avoids it (H7, the re-audit: a pinstripe suit with
// the only clean shirt a stripe and the only tie a stripe, the plain suit free): the jacket rotation would choose takes its turn
// only when some trousers, shirt and tie of the day make a clean outfit with it (jacketClean, stopping at the first one found)
const Tday=noT?[null]:pool('tie','tie'),Shday=pool('shirt','shirt');
/* speed (the code review, CR-3-06: a wardrobe with no clean outfit tried every pants x shirt x tie, 6.5x slower): the parts of clothesHard
   that the jacket and one other piece decide alone are checked once, outside the loop (the shirt against the jacket; the pants' color and
   their shoes), so the plans are identical */
const jacketClean=j=>{const P=suitDay?[j]:pool('pants','bot'),Sh=(Shday.length?Shday:[null]).filter(sh=>!shirtJacketHard(j,sh));if(!Sh.length)return false;
  for(const b of P.length?P:[null]){if((b||j)&&!shoeOk(j,suitDay?j:b))continue;if(!suitDay&&b&&pantsAsJacket(j,b))continue;
    for(const sh of Sh)for(const x of Tday.length?Tday:[null])if(!clothesHard(j,b,sh,x,suitDay,day,shoeOk))return true}return false};
const jscore=i=>-(noShoes(i)?NO_SHOES:0)-againJ(i)+Math.min(rest(i),14)*3+Math.max(0,rest(i)-14)+over(i,60)*.2-offSeason(i)-(shoeBound(i)?10:0)+seasonFit(i,day.clim.season)*2+(day.formal?occTop('formal',i)*2:0)+(occ?occTop(day.occ,i,day.clim.season)*3:0)-colourRepeat(i,day.prev&&day.prev.map(p=>p&&{g:p.jg,c:p.jc}),day.ahead&&day.ahead.next,tgw)-(day.ahead&&day.ahead.soft&&!day.ahead.next?Math.round(colourRepeat(i,null,day.ahead.soft,tgw)/2):0)-(day.ahead&&day.ahead.ids.includes(i.id)?100:0);
let tcands=tpl;if(tpl.length>1&&!jacketClean(argBest(tpl,jscore))){const ok=tpl.filter(jacketClean);if(ok.length)tcands=ok}
if(all)return noJ||!tcands.length?[null]:tcands.map(i=>[i,jscore(i)+c.rb(i)+(c.fv&&c.fv.has(i.id)?FAV_TIE:0)]).sort((a,b)=>b[1]-a[1]).map(x=>x[0]);   // (argBest's order: its first on a tie)
return noJ?null:best(tcands,jscore)}
/* the pants (the suit on a suit day), shirt and tie, scored together as one outfit for this jacket */
function chooseClothes(c,top){return takeClothes(c,top,clothesPick(c,top).pick)}
const takeClothes=(c,top,p)=>({bot:c.suitDay?top:c.take(p.pt),shirt:c.take(p.sh),tie:c.take(p.x)});
/* the clothes chosen for this jacket, nothing taken: {pick: {pt, sh, x, ...}, tier} (tier: "Another outfit"'s, see rerollTiers; 0 otherwise).
   Trousers, shirt and tie are scored together as one outfit (clothesCands, from the shortlist clothesShortlist gives); rotation only chooses
   among outfits within QWIN points of the best one, so variety never costs a clearly better combination (clothesChooser: the repeats,
   clothesRepeats, and the look, clothesLook) */
function clothesPick(c,top){const {day,suitDay,shoeOk}=c;
const L=clothesShortlist(c,top),cands=clothesCands(c,top,L),rep=clothesRepeats(c,top,L.Ss),look=clothesLook(c,top),choose=clothesChooser(c,rep,look.lookCost);
const hardC=k=>clothesHard(top,suitDay?top:k.pt,k.sh,k.x,suitDay,day,shoeOk);
if(c.rr)return clothesReroll(c,top,cands,hardC,look.lookC,choose);
let pick1=choose(cands);
// the best outfit for this jacket is a real mistake: the best clean one, if there is any, however far down (H7)
if(hardC(pick1)){const clean=cands.filter(k=>!hardC(k));if(clean.length)pick1=choose(clean)}
return {pick:pick1,tier:0}}
/* the pants, shirts and ties tried for this jacket: {Ps, Ss, Ts, shRest, ptRest, ptNo}.
   Large wardrobes: keep only the 6 best trousers and 16 best shirts for this jacket (rotation included), then try every tie. */
function clothesShortlist(c,top){const {day,suitDay,occ,noT,rest,over,rb,pool,shoeOk}=c;
const topN=(arr,n,f)=>arr.length<=n?arr:arr.map(i=>[f(i)+rb(i),i]).sort((a,b)=>b[0]-a[0]).slice(0,n).map(x=>x[1]);
// shirts are many and low-stakes: how long one has rested counts for more, so every acceptable shirt comes around
const shRest=sh=>Math.min(rest(sh),SH_CAP)*.5+over(sh,SH_CAP)*.05;
// odd trousers come round once a week at most, so their rest counts over months, not days: every pair that suits the jacket gets worn
const ptRest=pt=>Math.min(rest(pt),60)*.2+over(pt,60)*.05;
const ptNo=pt=>shoeOk(top,pt)?0:NO_SHOES;
const Ps=suitDay?[null]:topN(pool('pants','bot'),6,pt=>pairScore(top,pt)+patternScore([[top,'top'],[pt,'bot']])+ptRest(pt)-ptNo(pt)),Ss=topN(pool('shirt','shirt'),16,sh=>shirtScore(top,sh)+patternScore([[top,'top'],[sh,'shirt']])+shRest(sh)+(occ?occ.shirt(sh):0)+(day.formal?formalShirt(sh,FORMAL_SHIRT_K):0)),Ts=noT?[]:pool('tie','tie');
// a light tie (tieLum over TIE_LIGHT) shows only on a shirt darker than it: when the day's ties hold one, the shortlist also takes the
// best LIGHT_TIE_SHIRTS shirts at least TIE_LIGHT_GAP darker than the lightest such tie that the jacket allows (shirtJacketHard), so a
// champagne or light blue tie can be planned at all (2026-11-18, the tie audit: they never were, the 16 shirts chosen for the jacket being light)
{const lt=Ts.filter(x=>tieLum(x)>=TIE_LIGHT);if(lt.length&&Ss.length){const lim=Math.max(...lt.map(tieLum))-TIE_LIGHT_GAP,have=new Set(Ss.map(s=>s.id));
  for(const sh of topN(pool('shirt','shirt').filter(sh=>!have.has(sh.id)&&LUM(sh)<=lim&&!(top&&shirtJacketHard(top,sh))),LIGHT_TIE_SHIRTS,sh=>shirtScore(top,sh)+patternScore([[top,'top'],[sh,'shirt']])+shRest(sh)))Ss.push(sh)}}
return {Ps,Ss,Ts,shRest,ptRest,ptNo}}
/* every pants x shirt x tie of the shortlist with its outfit score q: [{q, pt, sh, x, P, S, X}]. Each piece's own terms are worked out once
   (P, S, X), not once per combination, and the rotation part (clothesRepeats' rOf) only for the outfits inside the window; the sums are in
   the same order as before, so the plans are identical */
function clothesCands(c,top,{Ps,Ss,Ts,shRest,ptRest,ptNo}){const {day,suitDay,n,rest,over,rb}=c,cands=[];
const fx=day.ahead&&day.ahead.fx;
const P1=pt=>({pt,no:pt?ptNo(pt):0,rb:pt?rb(pt):0,pr:pt?ptRest(pt):0});
const S1=sh=>({sh,rs:sh?shRest(sh):0,rep:shirtRepeat(sh,day.prev),ah:day.ahead?aheadShirt(sh,fx,n):0});
const X1=x=>({x,r10:x?Math.min(rest(x),10)*.4:0,r30:x?Math.min(rest(x),30)*.25+Math.min(TIE_CREEP_MAX,over(x,30)*TIE_CREEP):0,rep:tieRepeat(x,day.prev,day.prev3),ah:day.ahead?aheadTie(x,fx):0});
const PP=(Ps.length?Ps:[null]).map(P1),SS=(Ss.length?Ss:[null]).map(S1),XX=(Ts.length?Ts:[null]).map(X1);
for(const P of PP)for(const S of SS)for(const X of XX){const {pt}=P,{sh}=S,{x}=X;
  const q=clothesScore(top,suitDay?top:pt,sh,x,suitDay,day)-P.no;   // trousers no shoes of the day suit
  cands.push({q,pt,sh,x,P,S,X});
}
return cands}
/* rotation and repeats for an outfit of the window: {rOf: its rest and repeat terms, realRep: whether it repeats something for real} */
function clothesRepeats(c,top,Ss){const {day}=c,hk=top&&day.hist&&day.hist[top.id];
// comboRepeat is capped at COMBO_CAP for a tie that isn't the workday before's (CR-3-03): with two suits and two ties it fell on the other tie
// and outweighed TIE_NEXT, so the day before's tie came back on 41 of 103 workdays (A A B B)
const prevTie=day.prev&&day.prev[0]&&day.prev[0].tid,comboCost=(sh,x)=>{const v=comboRepeat(sh,x,hk);return x&&x.id!==prevTie?Math.min(v,COMBO_CAP):v};
const rOf=({pt,sh,x,P,S,X})=>1.5*(P.rb+X.r10)+P.pr+X.r30+S.rs-S.rep-X.rep-(day.ahead?S.ah+X.ah:0)-lookRepeat(top,sh,x,day.prev)-comboCost(sh,x)-pairRepeat(sh,x,day.pairs);
const realRep=(()=>{const w=Ss.length>3?2:1,sids=[...(day.prev||[]).slice(0,w),...(day.ahead&&day.ahead.fx||[]).filter(f=>f.w<w)].map(p=>p&&p.sid).filter(Boolean);
  // the same tie within three workdays or its color the workday before (tieRepeat 15 and more), the shirt of the workday before or after
  // (the two before and after with more than three shirts), a tie or shirt fixed on the next workdays, the same tie with that shirt color
  // within PAIR_DAYS, the whole look of the last two workdays, this jacket's last tie with that shirt color (comboRepeat)
  return ({sh,x,S,X})=>X.rep>=15||(!!sh&&sids.includes(sh.id))||(!!day.ahead&&(X.ah>=TIE_GAP||S.ah>=NEXT_SHIRT))||pairRepeat(sh,x,day.pairs)>0||lookRepeat(top,sh,x,day.prev)>=20||comboRepeat(sh,x,hk)>=15})();
return {rOf,realRep}}
/* the look (2026-11-17, the owner: a planned outfit ranked 457th of 507 on the score card, "picked because the pink tie had rested 25 days"):
   dialLook (Harmony + Texture + Occasion, the rank's own value: planLook) counts among the outfits inside the window that repeat nothing
   (realRep), in two parts, beyond LOOK_FREE points:
   - each piece's own best (LOOK_PAIR per point): an outfit costs what it falls short of the best outfit any one of its pieces makes, so
     the pieces rest brings round are worn the best way they can be (the pink tie with the shirt it suits), and no piece is held back for
     looking plainer than another: with the whole look's shortfall alone, a white woven shirt took 12 of 40 workdays (tests/rotation-pause)
   - the best rested outfit (LOOK_K per point): the best look among the outfits whose tie, shirt and pants have all rested LOOK_RESTED of
     their type's turn (pieces in rotation x 7 / workdays a week: 8 shirts at five a week, 11 days), so the piece just worn doesn't set
     the bar and come straight back; the cost fades for an outfit with a piece rested over its turn, to nothing at two turns (due), so
     every piece still comes round
   rest and the softer repeats then choose as before. {lookC: an outfit's look, kept on it (L); lookCost(win): the look's cost in a window} */
function clothesLook(c,top){const {day,suitDay}=c;
const wk=Math.max(1,settings.workdays.length),bzWk=Math.max(1,settings.blazerDays.filter(d=>settings.workdays.includes(d)).length);
const turn={x:Math.max(7,c.by('tie').length*7/wk),sh:Math.max(7,c.by('shirt').length*7/wk),pt:Math.max(7,c.by('pants').length*7/(c.by('suit').length&&!c.noJ?bzWk:wk))};
const fade=(i,t)=>i?1-Math.min(1,Math.max(0,c.over(i,0)-t)/t):1,fadeTie=i=>i?(c.last[i.id]==null?0:1-Math.min(1,Math.max(0,c.over(i,0)-TIE_DUE[0]*turn.x)/((TIE_DUE[1]-TIE_DUE[0])*turn.x))):1,   // (a tie never worn nor planned yet makes its debut free of the look bar: the owner, 2026-11-18, new ties waited up to three months)
  due=({pt,sh,x})=>Math.min(fadeTie(x),fade(sh,turn.sh),suitDay?1:fade(pt,turn.pt));   // (ties sooner: TIE_DUE, the owner's tie audit 2026-11-18)
const look=planLook(day,suitDay,c.by('shoes'),c.by('belt'),c.by('watch')),lookC=k=>k.L??(k.L=look(top,suitDay?top:k.pt,k.sh,k.x));
const rested=({pt,sh,x})=>[[x,turn.x],[sh,turn.sh],[suitDay?null:pt,turn.pt]].every(([i,t])=>!i||c.over(i,0)>=LOOK_RESTED*t);
const lookCost=win=>{let lm=-Infinity;const best=new Map(),up=(p,v)=>{if(p&&!(best.get(p)>=v))best.set(p,v)};
  let lr=-Infinity;for(const k of win){lm=Math.max(lm,lookC(k));up(k.sh,k.L);up(k.x,k.L);up(k.pt,k.L);if(rested(k))lr=Math.max(lr,k.L)}if(lr>-Infinity)lm=lr;
  return k=>{let own=Infinity;for(const p of [k.sh,k.x,k.pt])if(p)own=Math.min(own,best.get(p));if(own===Infinity)own=k.L;
    return LOOK_PAIR*Math.max(0,own-LOOK_FREE-k.L)+LOOK_K*Math.max(0,lm-LOOK_FREE-k.L)*due(k)}};
return {lookC,lookCost}}
/* the outfit chosen from candidates: the window (QWIN of the best q), the look's cost among those repeating nothing, rest and repeats.
   When every outfit in the window repeats something, and on a formal day, a wedding or a funeral (the occasion's own rules: a navy tie was
   taken to a wedding for its contrast), the window is chosen as before, without the look; a wedding's window is FORMAL_QWIN now, as a
   formal day's (a well-rested navy tie still won it within QWIN) */
function clothesChooser(c,{rOf,realRep},lookCost){const {day,occ,fv}=c;
return cs=>{let qmax=-Infinity;for(const k of cs)if(k.q>qmax)qmax=k.q;
  let win=cs.filter(k=>k.q>=qmax-(day.formal||day.occ==='funeral'||day.occ==='wedding'?FORMAL_QWIN:QWIN));
  const fresh=occ||day.formal?[]:win.filter(k=>!realRep(k));   // (a formal day, a wedding or a funeral: its own rules choose, as before)
  if(fresh.length){win=fresh;const lc=lookCost(win);for(const k of win)k.r=rOf(k)-lc(k)}else for(const k of win)k.r=rOf(k);
  if(fv)for(const k of win)for(const i of [k.pt,k.sh,k.x])if(i&&fv.has(i.id))k.r+=FAV_TIE;   // (a favorite piece wins a tie)
  return win.sort((a,b)=>(b.q+b.r)-(a.q+a.r))[0]}}
/* "Another outfit" (c.rr): the first of its tiers that holds an outfit is chosen from as usual (rerollTiers)
   (the floor's two tiers: an outfit is kept only when its look with the shoes, belt and watch the day would really give it clears the floor
   too, as the score card ranks it; else the next best of the tier is tried) */
function clothesReroll(c,top,cands,hardC,lookC,choose){const {day,suitDay}=c,R=c.rr,T=rerollTiers(R,top,suitDay,cands,hardC,lookC),occN=day.occ||(day.formal?'formal':null);
  const real=k=>{const b=suitDay?top:k.pt,L=leatherPick(c,top,b).pick;return dialLook({suitDay,clim:day.clim,formal:!!day.formal,occasion:occN,top,bot:b,shirt:k.sh,tie:k.x,shoes:L?L.s:null,belt:L?L.b:null,watch:L?L.w:null})};
  const pickIn=(tier,set)=>{while(set.length){const k=choose(set);if(tier>1||real(k)>=R.floor-1e-9)return k;set=set.filter(x=>x!==k)}return null};
  // the choice brings back a tie worn on one of the three workdays before (the owner's rule, TIE_GAP; audit D1-5-03: the tie of three workdays
  // ago while other ties were free): one not worn then is taken instead, from the same tier or, on the floor's first tier, its second
  const tAgain=k=>!!k.x&&[...(day.prev||[]).slice(0,2),day.prev3].some(p=>!!p&&p.tid===k.x.id);
  for(let tier=0;tier<T.length;tier++){const k=pickIn(tier,T[tier]);if(!k)continue;
    if(tAgain(k))for(const t2 of tier===0?[0,1]:[tier]){const f=pickIn(t2,T[t2].filter(x=>!tAgain(x)));if(f)return {pick:f,tier:t2}}
    return {pick:k,tier}}
  return {pick:choose(cands),tier:4}}
/* shoes, belt and watch are chosen together so the belt always matches the shoes and the metals agree (B: the day's belts) */
// (combat boots picked by hand, c.hpShoes: worn whatever the clothes; the clothes were chosen against the planner's own shoes, c.S)
function chooseLeather(c,top,bot){const {pick,B}=leatherPick(c,top,bot),take=c.take;
const shoes=take(pick&&pick.s),belt=take(pick&&pick.b),watch=take(pick&&pick.w);
return {shoes,belt,watch,B}}
/* the shoes, belt and watch chooseLeather would take, nothing taken: {pick: {s, b, w}, B} */
function leatherPick(c,top,bot){const {day,suitDay,rest,rb,pool}=c,S=c.hpShoes?[c.hpShoes]:c.S;
const B=pool('belt','belt'),W=pool('watch','watch');let pick=null;
for(const s of S.length?S:[null])for(const b of [...B,null])for(const w of W.length?W:[null]){
  let t=0;
  // shoes that don't suit (a real mistake) cost NO_SHOES more, so they lose to a pair with no matching belt (30, not a mistake): the
  // re-audit's blazer day, khaki chinos and black calf shoes at 69 while the oxblood loafers suited them
  if(s){const ss=shoeScore(top,bot,s);t+=ss-(ss<=SHOE_LINE?NO_SHOES:0)+shoeFormality(s,suitDay)+rb(s)-(rest(s)<=1&&!day.formal&&day.occ!=='funeral'?SHOE_AGAIN:0);   // leather shoes want a day to dry: not yesterday's pair when another suits
    if(day.clim.rain&&finish(s.leather)==='suede')t-=RAIN_SUEDE;     // suede and rain don't mix: not while another pair suits
    if(day.formal||day.occ==='funeral'){const g=leatherGroup(planCol(s)),f=finish(s.leather);t+=(f==='suede'||f==='grain')?-20:g==='black'?(day.occ==='funeral'?20:8):g==='burgundy'?3:-4}
    if(day.occ==='wedding'&&finish(s.leather)==='suede')t-=15}
  if(b){if(!s)continue;const f=beltFit(s,b);if(f===null)continue;t+=12+f+rb(b)}else if(B.length&&s)t-=30; // no matching belt: allowed, but last resort
  if(w)t+=watchFit(w,s,b)*SHOE_WATCH+rb(w);
  if(!pick||t>pick.t)pick={t,s,b,w};
}
return {pick,B}}
/* socks, tie clip, cufflinks, pocket square and coat */
function chooseAccessories(c,{top,bot,shirt,tie,shoes,belt,watch,vest,uni}){const {day,force,lock,hpTop,rest,pool,best}=c;
const sctx={top,bot,shirt,tie,formal:!!day.formal,occasion:day.occ||(day.formal?'formal':null),season:day.clim&&day.clim.season};   // (a patterned sock's outfit: sockPatScore)
const socks=best(pool('socks','socks'),s=>sockScore(bot,shoes,s,sockEcho(shirt,tie),sctx));
const metalPref=c=>accMetal(c,tie,watch,belt);
const clipPool=pool('tieclip','clip').filter(c=>force.clip===c.id||clipAllowed(c,watch,belt));
const clip=vest||!tie?null:best(clipPool,metalPref);   // the vest holds the tie: no clip
// cufflinks only (and always) with French cuffs
const french=shirt&&shirt.cuff==='french',links=french?best(pool('cufflinks','links'),metalPref):null;
// a pocket square only with a jacket (pocketScore): one whose score is at least PS_MIN, or the one picked or locked for the day
const PQ=top&&!hpTop?pool('pocketsquare','pocket'):[],   // (none with a cardigan or chore jacket picked by hand, 2026-11-16)
psPinned=p=>force.pocket===p.id||!!(lock&&lock.pocket===p.id);
const psOk=PQ.filter(p=>psPinned(p)||pocketScore(p,top,shirt,tie,day)>=PS_MIN);
const pocket=psOk.length?best(psOk,p=>pocketScore(p,top,shirt,tie,day)-(rest(p)<=1?PS_AGAIN:0)):null;
// coat when the forecast (or the season) calls for one: raincoat for rain unless it's very cold, otherwise an overcoat
// (none with the uniform: uni)
const clim=day.clim,needCoat=!uni&&(clim.cold||clim.rain),prefer=clim.rain&&!clim.veryCold?'raincoat':'overcoat';
const coat=needCoat?best([...pool('overcoat','coat'),...pool('raincoat','coat')],c=>(c.type===prefer?10:0)+seasonFit(c,clim.season)+(['navy','charcoal','tan','grey','black'].includes(pcol(c))?3:0)+(shoes&&pcol(c)==='black'&&leatherGroup(planCol(shoes))!=='black'?-4:0)):null;
return {socks,clip,links,pocket,coat,french,needCoat}}
/* say so when the wardrobe can't make a correct combination, instead of silently mismatching: the day's notes, and jn, those about the
   jacket (dropped when it is taken off: takeOff; the code review CR-3-07: a word filter also took "None of your shoes suit brown pants.") */
function outfitNotes(c,{top,bot,shirt,tie,shoes,belt,watch,links,coat,french,needCoat,B}){const {day,suitDay,occ,noJ,force,lock,trip,tripOff}=c,clim=day.clim;
const notes=[],jn=[],jnote=t=>{notes.push(t);jn.push(t)};
// clothing: only reached when the wardrobe had no compliant combination for this jacket
if(shirt&&tie&&tieFlat(shirt,tie))notes.push(darkShirt(shirt)?`The ${nm(tie)} isn't lighter than the ${nm(shirt)}; on a dark shirt a lighter tie reads better.`
  :`The ${nm(tie)} isn't darker than the ${nm(shirt)}; no darker tie suited this outfit. A darker tie would look sharper.`);
if(top&&shirt&&top.type!=='blouse'&&!darkUnderLight(top,shirt)&&LUM(shirt)<LUM(top)+20)jnote(`The ${nm(shirt)} is darker than the jacket. A lighter shirt would look more professional.`);
if(patsOf([[top,'top'],[suitDay?null:bot,'bot'],[shirt,'shirt'],[tie,'tie']]).length>=3)notes.push('Three bold patterns today; there was no quieter combination. A solid shirt or tie would calm it down.');
if(shoes&&bot&&!shoeSuits(top,bot,shoes)){if(shoeSuits(null,bot,shoes))jnote(`None of your shoes suit the ${colName(spokenCol(top))} ${top.type==='suit'?'suit':'jacket'}.`);else notes.push(`None of your shoes suit ${colName(spokenCol(bot))} pants.`)}
if(shoes&&finish(shoes.leather)==='patent')notes.push('Only patent shoes were available. Patent is for black tie.');
if(shoes&&B.length&&!belt)notes.push(`None of your belts match the ${desc(shoes)} shoes. Add a ${leatherGroup(planCol(shoes))} ${finish(shoes.leather)==='suede'?'suede':'smooth leather'} belt.`);
if(watch&&belt&&!metalSame(metalOf(watch),metalOf(belt)))notes.push(`The ${metalWord(metalOf(watch))} watch and the ${metalWord(metalOf(belt))} belt buckle are different metals.`);   // ("other" is gunmetal: core.js metalWord; "The watch (silver) and belt buckle (other)" read badly, the owner 2026-11-17)
if(french&&!links)notes.push('French-cuff shirt, but no cufflinks in your wardrobe. Add a pair.');
// suede in the rain, said from the real reason (the code review, CR-3-02): picked by hand, packed, or the only shoes left (RAIN_SUEDE keeps
// it off otherwise)
if(clim.rain&&shoes&&finish(shoes.leather)==='suede')
  notes.push(force.shoes===shoes.id?`Rain is forecast and the ${nm(shoes)} picked for the day are suede. Smooth leather would hold up better.`
    :trip&&lock&&lock.shoes===shoes.id?`Rain is forecast and the packed ${nm(shoes)} are suede. Smooth leather would hold up better.`
    :'Rain is forecast and suede shoes are the only ones you have for today. A smooth leather pair would hold up better in the rain.');
for(const x of tripOff)(x===top?jnote:t=>notes.push(t))(`The packed ${nm(x)} is a ${itemSeason(x)}-weather piece on a ${clim.season} day.`);
if(needCoat&&!coat)notes.push(clim.rain?'Rain is forecast and there is no raincoat in your wardrobe.':'It will be cold and there is no overcoat in your wardrobe.');
if(day.occ==='funeral'&&tie&&pcol(tie)!=='black')notes.push(patInfo(tie,'tie')?'No black tie in your wardrobe for a funeral: the most sober one you have was chosen. A plain black tie is right for a funeral.':'No black tie in your wardrobe for a funeral: the darkest, plainest one was chosen.');
if(day.occ==='funeral'&&top&&occ.top(top)<18)jnote(['black','charcoal','darknavy','navy','darkgrey','slate'].includes(planCol(top))?'No plain black, charcoal or navy suit for a funeral: the plainest dark one was chosen.':'No black, charcoal or navy suit for a funeral: the darkest one was chosen.');   // (a charcoal glen check is dark, only not plain: W2-17-09)
if(day.occ==='wedding'&&top&&pcol(top)==='black')jnote('Only a black suit was available: black is usually avoided at a daytime wedding.');
if(noJ&&!bot)notes.push('No separate pants in your wardrobe for a day without a jacket. Add a pair of pants.');
if(top&&seasonFit(top,clim.season)<-10&&!tripOff.includes(top))jnote(`The ${nm(top)} is a ${itemSeason(top)}-weather piece on a ${clim.season} day; no better suit was available.`);
return {notes,jn}}
/* Pieces taken off for the day (the owner's ask, 2026-11-13: Today's "Take off" on the jacket or the tie; rec.off = {top, tie}). The
   outfit is planned as usual (the day's other pieces are pinned by force when it is set) and then the piece comes off:
   - the jacket: on a suit day the suit's trousers stay (o.bot is the suit, o.suitDay false, o.suitBot true) and the waistcoat goes with
     the jacket (no picture has a waistcoat without its jacket); a blazer is not counted as worn
   - the tie: the tie clip and the waistcoat go with it (no waistcoat without a tie, the owner's rule); neither is counted as worn
     unless other pants were picked for the day (sep, already counted as worn): then those are worn, the suit is not (untake), and
     o.suitBot stays false; o.offSuit is the suit either way, so Today's pants picker can offer its own pants back
   o.off says what came off (o.offKind 'suit' or 'blazer'), so Today can put it back; the score asks for neither (needsJacket/needsTie) */
/* (2026-11-16) the pocket square comes off with the jacket, and alone (rec.off.pocket: Today's − on it); either way it is not counted as
   worn; o.off.pocket is set only when it was taken off by itself */
function takeOff(o,off,untake,sep){if(!off||!(off.top||off.tie||off.pocket))return o;const r={...o,off:{top:!!(off.top&&o.top),tie:!!(off.tie&&o.tie),...(off.pocket&&o.pocket&&!(off.top&&o.top)?{pocket:true}:{})}};
  if(o.pocket&&(r.off.top||r.off.pocket)){if(untake)untake(o.pocket);r.pocket=null}
  if(r.off.top){r.offKind=o.suitDay?'suit':'blazer';
    if(o.suitDay){r.offSuit=o.top;r.suitDay=false;if(sep){r.bot=sep;if(untake)untake(o.top)}else{r.bot=o.top;r.suitBot=true}}else if(untake)untake(o.top);r.top=null;r.vest=false;
    const jn=o.jn||[];r.notes=r.notes.filter(t=>!jn.includes(t))}
  if(r.off.tie){if(untake){untake(o.tie);if(o.clip)untake(o.clip)}r.tie=null;r.clip=null;r.vest=false;r.notes=r.notes.filter(t=>!/\btie\b/i.test(t))}
  return r}
/* ---- outfit score ----
   A readable 0-100 rating of an outfit against the same rules the planner uses.
   Each check earns points out of a maximum; checks that don't apply (no belt owned, suit days have no separate trousers)
   are left out, and the score is the share of available points earned.
   Points are lost for things that can be put right, not for taste: a pink shirt scores like a white one, brown shoes like
   black where both suit the trousers. A real mistake (a check marked hard: black shoes with a brown suit, three bold patterns,
   a belt that doesn't match the shoes, a cold-weather suit on a hot day, a missing piece) caps the score at HARD_CAP, so an
   outfit with one can never read as good however well the rest matches.
   o.ctx (from planSim: the last two workdays) adds the Variety check. */
const HARD_CAP=69;
/* the Metals reason names only the pieces worn with a metal: "watch, buckle and tie clip" named a clip on vest days (W2-17-10) */
const metalsWhy=(watch,belt,clip)=>{const n=[watch&&metalOf(watch)&&'watch',belt&&metalOf(belt)&&'buckle',clip&&metalOf(clip)&&'tie clip'].filter(Boolean);
  return (n.length>2?n.slice(0,-1).join(', ')+' and '+n[n.length-1]:n.join(' and '))+' metals differ'};
const QUIET_SHIRTS=['white','lightblue','ivory','pink','cream','lightgrey','paleyellow','lavender','periwinkle','mint','beige','blue','steelblue','midgrey'];
/* the score: each check of RATE_CHECKS in turn adds its line (add: label, points, max, why, hard), then rateTotal sums them */
function rateOutfit(o){
  const nice=prettyCols;
  const C=[],add=(label,pts,max,why,hard)=>{const p=Math.max(0,Math.min(max,pts));C.push({label,pts:p,max,why:p<max?nice(why):'',hard:!!hard&&p<max})};
  const {top,shirt,tie,shoes,belt,socks,watch,clip}=o,x={top,shirt,tie,shoes,belt,socks,watch,clip,bot:o.suitDay?null:o.bot,trousers:o.bot||top};
  for(const check of RATE_CHECKS)check(o,x,add);
  return rateTotal(C)}
/* the score from the checks: the share of the points available, capped at HARD_CAP by a real mistake; {score, label, checks, raw, hard} */
function rateTotal(C){
  const max=C.reduce((a,c)=>a+c.max,0),got=C.reduce((a,c)=>a+c.pts,0),raw=max?Math.round(100*got/max):0,hard=C.filter(c=>c.hard);
  const score=hard.length?Math.min(raw,HARD_CAP):raw;
  const label=C.some(c=>c.label==='Complete outfit')?'Incomplete':score>=90?'Excellent':score>=80?'Very good':score>=70?'Good':score>=55?'Fair':'Needs work';
  return {score,label,checks:C,raw,hard:hard.map(c=>c.label)}}
/* the checks, one per line of the score card, in its order. Each is check(o, pieces, add): pieces are the outfit's, bot the separate pants
   only (none on a suit day) and trousers the pants or the suit */
// a piece is missing: not a styling fault, but not an outfit either
// (o.gone: a past day's piece deleted from the wardrobe since; it was worn, so it isn't missing)
function rateComplete(o,{top,shirt,tie,shoes,trousers},add){
  const miss=[],G=o.gone||{};if(!shirt&&!G.shirt)miss.push('shirt');if(!trousers&&!G.bot&&!(o.suitDay&&G.top))miss.push('pants');if(!top&&!G.top&&needsJacket(o))miss.push('jacket');if(!tie&&!G.tie&&needsTie(o))miss.push('tie');if(!shoes&&!G.shoes)miss.push('shoes');
  if(miss.length)add('Complete outfit',0,10,'no '+miss.join(', no ')+' for this day',true)}
// a casual top picked by hand (a T-shirt, a sweater) is judged only by "the same color as the jacket": the dress shirt's dark-shirt and
// strong-color rules made a navy sweater under a charcoal blazer a real mistake (the code review, CR-3-09)
function rateShirt(o,{top,shirt},add){if(!shirt)return;
  const raw=planCol(shirt),cas=CASUAL_TOPS.includes(shirt.type),hard=shirtJacketHard(top,shirt);let v=10,why='';
  if(top&&top.type==='blouse'){if(!cas){v=5;why='the uniform blouse goes over a T-shirt'}}   // (2026-11-17: a tan T-shirt under the tan blouse is the uniform, not "the same color as the jacket")
  else if(darkUnderLight(top,shirt)){}
  else if(top&&pcol(shirt)===pcol(top)){v=0;why=cas?'top is the same color as the jacket':'shirt is the same color as the jacket'}
  else if(cas){}
  else if(top&&darkShirt(shirt)){v=2;why='a dark shirt wants a clearly lighter jacket'}
  else if(top&&LUM(shirt)<LUM(top)+20){v=5;why='shirt is darker than the jacket'}
  else if(!QUIET_SHIRTS.includes(raw)&&!darkShirt(shirt)){v=5;why=`a ${spokenCol(shirt)} shirt is a strong color for business`}
  if(shirt.cuff==='french'&&!o.links){v-=5;why=(why?why+'; ':'')+'French cuffs without cufflinks'}
  add('Shirt',v,10,why,hard)}
function rateTieShirt(o,{shirt,tie},add){if(!(shirt&&tie))return;
  const raw=planCol(shirt),flat=tieFlat(shirt,tie),same=tieAsShirt(shirt,tie);let v=0,why=[];
  if(!flat)v+=8;else why.push(darkShirt(shirt)?'tie is not lighter than the dark shirt':'tie is not darker than the shirt');
  if(!same)v+=2;else why.push('tie and shirt are the same color');
  const ts=darkShirt(shirt)?null:TIE_ON_SHIRT[raw]||TIE_ON_SHIRT[pcol(shirt)];
  if(raw==='pink'&&['red','pink'].includes(pcol(tie))){why.push(`a ${spokenCol(tie)} tie clashes with a ${spokenCol(shirt)} shirt`)}
  else if(raw==='white'||!ts||ts.includes(pcol(tie)))v+=5;else{v+=1;why.push(`${spokenCol(tie)} is an unusual tie color on a ${spokenCol(shirt)} shirt`)}
  add('Tie and shirt',v,15,why.join('; '),flat&&same)}   // the same colour and no contrast: the tie disappears (tieShirtHard)
function rateTieJacket(o,{top,tie},add){if(!(tie&&top))return;
  const tc=pcol(top),xc=pcol(tie),hard=blackOnBlack(top,tie,o.occasion);let v,why='';
  if(o.occasion==='funeral'&&xc==='black')v=10;   // a black tie is right at a funeral, whatever the suit
  else if(xc===tc){if(hard){v=0;why='black tie on a black suit reads as funeral wear'}else if(pw(tie)>0||LUM(tie)<LUM(top)-15)v=10;else{v=7;why='tonal tie blends into the jacket'}}
  else if(!HARM[tc]||HARM[tc].includes(xc))v=10;else{v=5;why=`${spokenCol(tie)} is not a classic partner for a ${spokenCol(top)} jacket`}
  add('Tie and jacket',v,10,why,hard)}
function ratePatterns(o,{top,bot,shirt,tie,socks,trousers},add){
  const P=patsOf([[top,'top'],[bot,'bot'],[shirt,'shirt'],[tie,'tie']]),hard=patsHard(P);let v=10,why='';
  if(P.length>=3){v=0;why='three bold patterns compete'}
  else if(P.length===2&&P[0].type===P[1].type){if(P[0].scale!==P[1].scale){v=8;why='two patterns of the same type (different scale)'}else{v=3;why='two patterns of the same type and scale'}}
  // a bold patterned sock (2026-11-17) is one more pattern: a third one, or one repeating a pattern of the outfit, takes points, but is
  // never a real mistake (socks show only when seated; the planner keeps them apart: sockPatScore)
  if(v===10&&socks&&sockBold(socks)&&trousers){const sp=sockPatScore(socks,{top,bot:o.bot,shirt,tie});if(sp.clash){v=P.length>=2?4:5;why=sp.why[0]}}
  if(top||shirt||tie)add('Patterns',v,10,why,hard)}
// the uniform blouse (2026-11-17, the owner: it goes only with camouflage pants; core.js camoPants, shared with the combat boots)
function ratePants(o,{top,bot},add){if(!(bot&&top))return;
  if(top.type==='blouse'){const ok=camoPants(bot);add('Pants',ok?10:0,10,ok?'':'the uniform blouse goes with camouflage pants',!ok);return}
  const list=BLAZER_TROUSERS[pcol(top)],hard=pantsAsJacket(top,bot);let v=10,why='';const k=list?list.indexOf(pcol(bot)):-1;
  if(hard){v=0;why='jacket and pants are the same color: neither a suit nor a contrast'}
  else{if(k<0){v=4;why=`${spokenCol(bot)} pants are not a classic match for a ${spokenCol(top)} jacket`}
    if(Math.abs(LUM(top)-LUM(bot))<35){v-=4;why=(why?why+'; ':'')+'jacket and pants lack contrast'}}
  add('Pants',v,10,why,hard)}
function rateShoes(o,{top,shoes,trousers},add){if(!(shoes&&trousers))return;
  const s=shoeScore(top,trousers,shoes),k=(SH[pcol(trousers)]||['black','brown']).indexOf(pcol(shoes));
  // the reason: a black suit's clash first (its own pants would say "brown shoes don't suit black pants"), then the pants', then a warm
  // jacket's clash, then the style's
  add('Shoes',s<=SHOE_LINE?0:10,10,shoeStyle(shoes)==='combat'?'combat boots go with camouflage pants':shoeClash(top,shoes)&&(pcol(top)==='black'||k>=0)?pcol(top)==='black'?'a black suit needs black shoes':`black shoes don't suit a ${spokenCol(top)} jacket`:k<0?`${spokenCol(shoes)} shoes don't suit ${spokenCol(trousers)} pants`:`${shoeStyle(shoes)}s don't go with ${shoeCtx(trousers)==='suit'?'a suit':'dress pants'}`,true)}
// (no belt you own matches the shoes: the check is left out, as with no belt at all; adding a belt that suits none of the shoes took 15
// points off every day, W2-14-08. The planner's note still says which belt would match)
function rateBelt(o,{shoes,belt},add){
  if(!(shoes&&items.some(i=>i.type==='belt'&&inRotation(i)&&(beltFit(shoes,i)!==null||(belt&&belt.id===i.id)))))return;const f=belt?beltFit(shoes,belt):null;
  add('Belt',!belt?0:f===null?0:f>0?10:8,10,!belt?'no belt matches the shoes':f===null?'belt does not match the shoes':'belt finish differs slightly from the shoes',!!belt&&f===null)}
function rateLeather(o,{shoes},add){if(!shoes)return;
  const f=finish(shoes.leather);let v=5,why='';
  if(f==='patent'){v=0;why='patent shoes are for black tie'}else if(f==='suede'&&o.suitDay){v=0;why='suede is casual for a suit'}else if(f==='grain'&&o.suitDay){v=3;why='grain leather is casual for a suit'}
  add('Leather formality',v,5,why,f==='patent')}   // (suede with a suit 0, was 2: formality outweighs a matching strap and buckle, the owner's decision 2026-11-16)
function rateMetals(o,{watch,belt,clip},add){
  const ms=[watch,belt,clip].filter(Boolean).map(metalOf).filter(Boolean);
  if(ms.length>=2)add('Metals',ms.every(a=>ms.every(b=>metalSame(a,b)))?5:2,5,metalsWhy(watch,belt,clip))}
// the pocket square (2026-11-16): only when one is worn with the jacket (pocketScore's rules)
function ratePocket(o,{top,shirt,tie},add){if(!(o.pocket&&top))return;
  const p=o.pocket,e=psEcho(p,top,shirt,tie);let v=5,why='';
  if(psSameTie(p,tie)){v=1;why='the pocket square repeats the tie: it should complement it, not match it'}
  else if(o.occasion==='funeral'&&!psWhite(p)){v=2;why='a plain white pocket square, or none, is right at a funeral'}
  else if(!e.hit&&!psWhite(p)){v=3;why='the pocket square picks up no color of the tie, shirt or jacket'}
  add('Pocket square',v,5,why)}
function rateStrap(o,{watch,shoes},add){if(!(watch&&shoes&&watchOpts(watch).band==='leather'))return;
  const g=leatherGroup(planCol(watch)),sg=leatherGroup(planCol(shoes));
  add('Watch strap',g===sg?5:o.suitDay?4:2,5,`a ${spokenCol(watch)} leather strap with ${spokenCol(shoes)} shoes`)}
function rateSocks(o,{top,shirt,tie,shoes,socks,trousers},add){if(!(socks&&trousers))return;
  const v0=sockScore(trousers,shoes,socks,sockEcho(shirt,tie))-(patOf(socks)==='solid'?2:0);let v,why='',hard=false;
  if(['white','cream','pink','lightblue'].includes(planCol(socks))&&LUM(trousers)<120){v=0;why='light socks with dark pants';hard=true}
  else if(v0>=8||(shoes&&pcol(socks)===pcol(shoes)))v=5;
  else if(v0>=3){v=4;why=v0>=4?'socks pick up the shirt or tie rather than the pants':'socks are a neutral, not the pants\' color'}
  else{v=2;why='socks don\'t match the pants'}
  // a bold patterned sock (2026-11-17): plain dark socks on a formal day, a wedding or a funeral; one whose pattern picks up the tie or
  // the shirt is matched to the outfit, not the pants
  if(!hard&&sockBold(socks)){const sp=sockPatScore(socks,{top,bot:o.bot,shirt,tie,formal:o.formal,occasion:o.occasion});
    if(sockFormalDay(o)){v=Math.min(v,2);why=sp.why[sp.why.length-1]}else if(sp.echo&&v<5){v=5;why=''}}
  // a bright plain sock (or quiet knit) on a formal day, a wedding or a funeral (the owner, 2026-11-17)
  else if(!hard&&sockFormalDay(o)&&sockBright(socks)){v=Math.min(v,2);why=o.occasion==='funeral'?'a funeral calls for plain dark socks':o.occasion==='wedding'?'dark socks suit a wedding':'a formal day calls for plain dark socks'}
  add('Socks',v,5,why,hard)}
function rateHarmony(o,{top,bot,shirt,tie},add){
  const main=[top,bot,shirt,tie].filter(Boolean).map(pcol),n=new Set(main).size,hard=!!(top&&shirt&&tie&&oneColor(top,shirt,tie));let v=5,why='';
  if(hard){v=0;why='jacket, shirt and tie are all one color'}else if(n>4){v=2;why='more than four main colors'}
  if(main.length)add('Overall harmony',v,5,why,hard)}
function rateFormality(o,{top,shirt,tie,shoes},add){if(!o.formal)return;
  let v=0;const why=[];
  if(top&&formalTop(top)>=25)v+=3;else why.push('a darker solid suit is more formal');
  if(shirt&&planCol(shirt)==='white')v+=3;else if(shirt&&planCol(shirt)==='lightblue'){v+=1;why.push('white is the formal shirt')}else why.push('white is the formal shirt');
  if(tie&&formalTie(tie)>=0)v+=2;else why.push('a quieter tie is more formal');
  if(shoes&&leatherGroup(planCol(shoes))==='black'&&finish(shoes.leather)==='smooth')v+=2;else why.push('black smooth-leather shoes are the formal choice');
  add('Formality',v,10,why.join('; '))}
function rateShirtPants(o,{top,shirt},add){if(!(!top&&!needsJacket(o)&&shirt&&o.bot&&!camoUniform(shirt,o.bot)))return;
  let v=10,why=[];
  if(pcol(shirt)===pcol(o.bot)){v-=6;why.push('shirt and pants are the same color')}
  if(Math.abs(LUM(shirt)-LUM(o.bot))<35){v-=3;why.push('shirt and pants lack contrast')}
  add('Shirt and pants',v,10,why.join('; '))}
function rateFuneral(o,{top,shirt,tie,shoes},add){if(o.occasion!=='funeral')return;
  let v=0;const why=[];
  if(top&&OCC.funeral.top(top)>=18)v+=3;else why.push('a black, charcoal or navy plain suit is right for a funeral');
  if(shirt&&planCol(shirt)==='white')v+=3;else why.push('a white shirt is right for a funeral');
  if(tie&&pcol(tie)==='black')v+=2;else why.push('a black tie is right for a funeral');
  if(shoes&&leatherGroup(planCol(shoes))==='black')v+=2;else why.push('black shoes are right for a funeral');
  add('Funeral',v,10,why.join('; '))}
function rateWedding(o,{top,shirt,tie,shoes},add){if(o.occasion!=='wedding')return;
  let v=0;const why=[];
  if(top&&pcol(top)!=='black')v+=3;else why.push('black suits are usually avoided at a wedding');
  if(shirt&&!darkShirt(shirt)&&OCC.wedding.shirt(shirt)>=3)v+=3;else why.push('a white or pale shirt suits a wedding');
  if(tie&&OCC.wedding.tie(tie)>=3)v+=2;else why.push('a livelier tie (silver, pastel or patterned) suits a wedding');
  if(shoes&&finish(shoes.leather)!=='suede'&&finish(shoes.leather)!=='patent')v+=2;else why.push('smooth leather shoes suit a wedding');
  add('Wedding',v,10,why.join('; '))}
function rateWeather(o,{top,shirt,tie,shoes},add){if(!o.clim)return;
  const c=o.clim,s=c.season;let v=5;const why=[],worn=[top,o.suitDay?null:o.bot,shirt,tie].filter(Boolean);
  const off=worn.filter(i=>seasonFit(i,s)<-10),mild=worn.filter(i=>{const f=seasonFit(i,s);return f<0&&f>=-10});
  if(off.length){v=0;why.push(`${off.map(nm).join(', ')}: ${off.map(itemSeason).filter((x,n,a)=>a.indexOf(x)===n).join(' and ')}-weather on a ${s} day`)}
  if(mild.length){v-=1;why.push(`${mild.map(nm).join(', ')} ${mild.length>1?'are':'is'} made for ${mild.map(itemSeason).filter((x,n,a)=>a.indexOf(x)===n).join(' and ')} weather`)}
  if((c.cold||c.rain)&&!o.coat&&!uniWorn(o)&&items.some(i=>(i.type==='overcoat'||i.type==='raincoat')&&inRotation(i))){v-=2;why.push('no coat for the weather')}
  if(c.rain&&shoes&&finish(shoes.leather)==='suede'){v-=2;why.push('suede shoes in the rain')}
  if(c.wx||c.norm||off.length||mild.length)add('Weather',v,5,why.join('; '),off.length>0)}
// variety: against the last two workdays (and yesterday's shoes)
function rateVariety(o,{top,shirt,tie,shoes},add){if(!(o.ctx&&o.ctx.prev&&o.ctx.prev[0]))return;
  const P=o.ctx.prev.filter(Boolean),ago=p=>{const w=o.ctx.prev.indexOf(p);return w?'two workdays ago':'the workday before'};let v=5;const why=[];
  const jg=top?jacketGroup(top):null,sl=shirtLook(shirt),tl=tieLook(tie),look=top&&P.find(p=>p.jg===jg&&p.sl===sl&&p.tl===tl);
  if(look){v-=3;why.push(`the same look as ${ago(look)} (jacket color, shirt and tie)`)}
  const st=tie&&P.find(p=>p.tid===tie.id);if(st){v-=2;why.push(`the same tie as ${ago(st)}`)}else if(tie&&o.ctx.prev3&&o.ctx.prev3.tid===tie.id){v-=1;why.push('the same tie as three workdays ago')}else if(tie&&P[0]===o.ctx.prev[0]&&P[0].tg===tieGroup(tie)&&!look){v-=1;why.push('the same tie color as the workday before')}
  const ss=shirt&&P.find(p=>p.sid===shirt.id);if(ss){v-=2;why.push(`the same shirt as ${ago(ss)}`)}
  if(top&&o.ctx.prev[0].jid===top.id){v-=2;why.push(`the same ${top.type==='suit'?'suit':'blazer'} as the workday before`)}
  if(shoes&&o.ctx.prev[0].sh===shoes.id&&o.ctx.n-o.ctx.prev[0].n===1){v-=1;const w=items.find(x=>x.type==='shoes'&&x.id!==shoes.id&&beltWait(x));
    why.push('the same shoes as yesterday: leather likes a day\'s rest'+(w?` (your ${nm(w)} wait for a ${beltWait(w)} to match them)`:''))}
  add('Variety',v,5,why.join('; '))}
const RATE_CHECKS=[rateComplete,rateShirt,rateTieShirt,rateTieJacket,ratePatterns,ratePants,rateShoes,rateBelt,rateLeather,rateMetals,ratePocket,rateStrap,rateSocks,rateHarmony,rateFormality,rateShirtPants,rateFuneral,rateWedding,rateWeather,rateVariety];
/* Rank the outfits a day allows (the score card's "38th best of 296 outfits today"): every jacket of the day's kind in rotation x pants
   (the suit's own on a suit day) x shirt x tie, the shoes, belt and watch chosen for each jacket and pants as the planner's chooseLeather
   does (without rest); only the combinations that break no rule count (clothesHard, shoes that suit, the season). pools: {top, bot, shirt,
   tie, shoes, belt, watch} item lists; cur: the day's outfit (with suitDay, clim, formal, occasion). Returns {n, rank, swaps: [{slot, id,
   rank, fix}]}: single swaps (shirt, tie, pants, shoes, belt) that rank higher, or with a broken rule those that mend it. Runs in
   analysis-worker.js (history.js rankFor) */
/* the shoes, belt and watch a look is judged with: for each jacket and pants the best of the day's pairs as chooseLeather picks them,
   without rest (S, B, W: the day's shoes, belts and watches; sd: a suit day). Used by rankLooks and the planner's look term (planLook) */
function lookLeather(S,B,W,sd,rain){const lmemo=new Map();return (t,b)=>{const k=(t?t.id:'-')+'|'+(b?b.id:'-');let r=lmemo.get(k);if(r)return r;let pick=null;
    for(const x of S.length?S:[null])for(const be of [...B,null])for(const w of W.length?W:[null]){let v=0;
      if(x){const ss=shoeScore(t,b,x);v+=ss-(ss<=SHOE_LINE?NO_SHOES:0)+shoeFormality(x,sd);if(rain&&finish(x.leather)==='suede')v-=RAIN_SUEDE}
      if(be){if(!x)continue;const f=beltFit(x,be);if(f===null)continue;v+=12+f}else if(B.length&&x)v-=30;
      if(w)v+=watchFit(w,x,be)*SHOE_WATCH;if(!pick||v>pick.v)pick={v,shoes:x,belt:be,watch:w}}
    r=pick||{shoes:null,belt:null,watch:null};lmemo.set(k,r);return r}}
/* the planner's look term (chooseClothes): a function giving dialLook, the rank's own value, of a jacket, pants, shirt and tie on the day,
   with the shoes, belt and watch lookLeather gives them from the day's pools (S, B, W: all in rotation, as the rank counts them). Both are
   kept for the planning run (colRun.lw by the pools, colRun.look by the outfit and the day's season and occasion): an outfit comes back on
   many days, and a look is worked out once (the 149-item test wardrobe: 8 months plan in about 1.3x the time) */
function planLook(day,sd,S,B,W){const rain=!!(day.clim&&day.clim.rain),occ=day.occ||(day.formal?'formal':null),base={suitDay:sd,clim:day.clim,formal:!!day.formal,occasion:occ};
  const val=(lw,top,bot,shirt,tie)=>{const L=lw(top,bot);return dialLook({...base,top,bot,shirt,tie,shoes:L.shoes,belt:L.belt,watch:L.watch})};
  if(!colRun){const lw=lookLeather(S,B,W,sd,rain);return (top,bot,shirt,tie)=>val(lw,top,bot,shirt,tie)}
  const R=colRun.lw||(colRun.lw=new Map()),memo=colRun.look||(colRun.look=new Map()),sig=(sd?'S':'B')+(rain?'r':'')+'|'+S.map(i=>i.id).join()+'|'+B.map(i=>i.id).join()+'|'+W.map(i=>i.id).join();
  let e=R.get(sig);if(!e){e={lw:lookLeather(S,B,W,sd,rain),n:R.size};R.set(sig,e)}const pre=e.n+'|'+(day.clim&&day.clim.season)+'|'+occ+'|';
  return (top,bot,shirt,tie)=>{const k=pre+(top?top.id:'-')+'|'+(bot?bot.id:'-')+'|'+(shirt?shirt.id:'-')+'|'+(tie?tie.id:'-');let v=memo.get(k);if(v===undefined){v=val(e.lw,top,bot,shirt,tie);memo.set(k,v)}return v}}
/* the day's outfits that break no rule and their look values, best first (rankLooks' count; rrFloor's too, with the planner's own look
   function val(top, bot, shirt, tie), which gives the same values from its memo) */
function dayLooks(pools,cur,val){const sd=!!cur.suitDay,day={formal:!!cur.formal,occ:cur.occasion&&cur.occasion!=='formal'?cur.occasion:null,clim:cur.clim||{season:'mild'}};
  const base={suitDay:sd,clim:cur.clim,formal:cur.formal,occasion:cur.occasion},S=pools.shoes||[],B=pools.belt||[],W=pools.watch||[],s=day.clim.season;
  const shoeOk=(t,b)=>!S.length||S.some(x=>finish(x.leather)!=='patent'&&shoeSuits(t,b,x));
  const leather=lookLeather(S,B,W,sd,day.clim.rain);
  const seasonBad=o=>!!s&&[o.top,o.suitDay?null:o.bot,o.shirt,o.tie].some(i=>i&&seasonFit(i,s)<-10);
  const hard=o=>clothesHard(o.top,sd?o.top:o.bot,o.shirt,o.tie,sd,day,shoeOk)||(o.shoes&&(o.bot||o.top)&&!shoeSuits(o.top,o.bot||o.top,o.shoes))||(o.shoes&&finish(o.shoes.leather)==='patent')||(o.shoes&&o.belt&&beltFit(o.shoes,o.belt)===null)||seasonBad(o);
  const tops=cur.top?(pools.top&&pools.top.length?pools.top:[cur.top]):[null],ties=cur.tie?(pools.tie&&pools.tie.length?pools.tie:[cur.tie]):[null],shirts=cur.shirt?(pools.shirt&&pools.shirt.length?pools.shirt:[cur.shirt]):[null];
  const bots=t=>sd?[t]:cur.bot?(pools.bot&&pools.bot.length?pools.bot:[cur.bot]):[null];
  const scores=[];
  for(const t of tops)for(const b of bots(t)){const L=leather(t,b);for(const sh of shirts)for(const x of ties){const o={...base,top:t,bot:b,shirt:sh,tie:x,shoes:L.shoes,belt:L.belt,watch:L.watch};
    if(hard(o))continue;scores.push(val?val(t,b,sh,x):dialLook(o))}}
  scores.sort((a,b)=>b-a);return {sd,base,B,hard,scores}}
function rankLooks(pools,cur){return withColRun(()=>{const t0=Date.now(),{sd,base,B,hard,scores}=dayLooks(pools,cur);
  const above=v=>{let lo=0,hi=scores.length;while(lo<hi){const m=(lo+hi)>>1;if(scores[m]>v+1e-9)lo=m+1;else hi=m}return lo};
  const strip=o=>({...base,top:o.top,bot:o.bot,shirt:o.shirt,tie:o.tie,shoes:o.shoes,belt:o.belt,watch:o.watch});
  const me=strip(cur),meV=dialLook(me),rank=above(meV)+1,broken=rateOutfit(cur).hard,swaps=[];
  const trySwap=(slot,it)=>{const a={...cur,[slot]:it};if(slot==='shoes'){let bb=null,bf=-1;for(const be of B){const f=beltFit(it,be);if(f!==null&&f>bf){bf=f;bb=be}}a.belt=bb}
    const fixes=broken.length>0&&!rateOutfit(a).hard.length,okA=!hard(strip(a));if(!okA&&!fixes)return;const r=above(dialLook(strip(a)))+1;
    if(broken.length?fixes:r<rank)swaps.push({slot,id:it.id,rank:r,fix:broken.length>0})};
  for(const slot of ['shirt','tie','bot','shoes','belt','socks']){if(slot==='bot'&&(sd||cur.suitBot))continue;if(slot!=='belt'&&slot!=='socks'&&!cur[slot])continue;if((slot==='belt'||slot==='socks')&&!broken.length)continue;
    for(const it of pools[slot]||[]){if(cur[slot]&&cur[slot].id===it.id)continue;trySwap(slot,it)}}
  const seen={},best=[];for(const w of swaps.sort((a,b)=>a.rank-b.rank||(a.id<b.id?-1:1))){if(seen[w.slot])continue;seen[w.slot]=1;best.push(w)}
  // (the day's own outfit counts among them when it breaks no rule: its shoes or belt may differ from those chosen above)
  return {n:broken.length?scores.length:Math.max(scores.length,rank),rank,look:meV,broken,swaps:best.slice(0,3),ms:Date.now()-t0}})}
/* A saved day: past days (and any day marked worn) are frozen to what was shown, so wardrobe changes never rewrite history.
   Rotation counts frozen days unless they're marked "didn't wear". */
function frozenOutfit(rec,n,last){
  const o={suitDay:!!rec.suitDay,frozen:true,worn:rec.worn,formal:!!rec.formal,occasion:occOf(rec),notes:[]};
  for(const s of SLOTS){const id=rec.ids[s],it=id&&items.find(i=>i.id===id);o[s]=it?{...it,rest:Math.min(n-(last[it.id]??-1e5),60)}:null;
    if((id&&!it)||(rec.gone&&rec.gone[s]))(o.gone||(o.gone={}))[s]=true}   // a piece deleted since: the day is rated without it (rateOutfit), not as "Incomplete" (rec.gone: a removed sample piece's slot, kit.js kitSampleDay)
  o.vest=!!(rec.vestOn&&o.suitDay&&hasVest(o.top));
  // an odd vest worn that day (rec.vestOf: another suit's vest, Today's ⇄ or the plan's): as recorded
  if(o.vest&&typeof rec.vestOf==='string'&&rec.vestOf!==rec.ids.top){const v=items.find(i=>i.id===rec.vestOf);if(v)o.vestOf=v}
  // a piece taken off that day (rec.off, see takeOff): the record already holds the outfit without it
  if(rec.off&&(rec.off.top||rec.off.tie||rec.off.pocket)){o.off={top:!!rec.off.top&&!o.top,tie:!!rec.off.tie&&!o.tie,...(rec.off.pocket&&!o.pocket&&o.top?{pocket:true}:{})};o.suitBot=!!(o.bot&&o.bot.type==='suit');if(o.off.top)o.offKind=o.suitBot||rec.kind==='suit'?'suit':'blazer'}   // (rec.kind: a suit taken off with other pants picked)
  if(rec.roll&&o.top&&o.top.type==='blouse')o.rolled=true;   // the uniform blouse's sleeves rolled up that day
  if(uniWorn(o))o.coat=null;   // a coat recorded with the uniform (before 2026-12-02) is not shown or counted; the record keeps its id
  if(rec.worn!==false)for(const s of SLOTS)if(o[s])last[o[s].id]=n;
  return o;
}
/* One simulation, resumable: planSim(start).upTo(day) plans every workday from start to that day and can be asked again
   for a later day, continuing where it stopped (the app keeps one for all the months it shows, so stepping to another
   month only plans the days that are new). The wardrobe, history and settings must not change in between: start a new one. */
/** @param {*} start */ function planSim(start){const s=simStart(start);
const peek=(k,rec)=>withColRun(()=>simPeek(s,k,rec));
return {plan:s.plan,upTo:end=>withColRun(()=>simUpTo(s,end)),peek}}
/* a simulation's state: by (the pieces of a type, sorted by id), byOn(n) (those in rotation on day n), last (each piece's last day worn),
   plan, T (today), prev (the previous workdays, latest first: simSumUp), prev3 (the workday before those two; only its tie is used:
   tieRepeat), pairs and hist (remember), d (the next day to plan), and the favorite looks' FL, favW, wn, favN (simFavNote) */
function simStart(start){const lists={},by=t=>lists[t]||(lists[t]=items.filter(i=>i.type===t&&!isHandPick(i)&&(!i.paused||arriveN(i)!=null)).sort((a,b)=>a.id<b.id?-1:1));   // (never a hand-pick piece: core.js isHandPick; outfit() takes one only from the day's pick)
const T=todayDate(),hasLinks=by('cufflinks').length>0,W0=wardStart();
// the pool for one day: items in rotation that day (one on its way joins the day after it arrives)
const arriving=items.some(i=>i.paused&&arriveN(i)!=null),byOn=n=>arriving?(t=>by(t).filter(i=>inRotation(i,n))):by;
const byId=new Map(items.map(i=>[i.id,i]));
return {by,byOn,last:{},plan:{},T,hasLinks,W0,prev:[],prev3:null,pairs:[],hist:{},d:new Date(start),FL:favLooks(),favW:{},wn:0,favN:-1e9,
  byId,oddN:-1e9,oddW:{},oddP:new Map(),cw:oddCareSeed(byId,start,T)}}
/* a day's lock, unless the wardrobe has outgrown it (lockStale) */
const simLockOf=(s,r,n)=>r&&r.lock&&!lockStale(r,s.byOn(n))?r.lock:null;
/* plans every workday up to end, from where the last call stopped */
function simUpTo(s,end){const d=s.d;
for(const E=di(end);di(d)<=E;d.setDate(d.getDate()+1)){   // (day numbers: where the clocks change at midnight, the date after it sits at 01:00)
  if(!isWorkday(d))continue;   // weekends, public holidays and days off
  simWorkday(s,d)}
return s.plan}
/* one workday of the loop: a frozen day as it was, else planned (simPlanDay) */
function simWorkday(s,d){s.wn++;const k=key(d),rec=dayRecs[k],n=di(d);
  if(rec&&rec.ids&&(d<s.T||rec.worn===true)&&!idsAhead(rec)){const o=s.plan[k]=frozenOutfit(rec,n,s.last);o.ctx={prev:s.prev,prev3:s.prev3,n};if(rec.worn!==false){simWorn(s,o,n);simOddWorn(s,o,n,d,false)}return}   // (a day marked "Not worn" is not the previous workday for repeats; a day without a jacket is, see below)
  if(s.W0&&d<s.W0&&d<s.T)return;   // before the wardrobe began (wardStart): nothing was worn then
  if(rec&&rec.noOutfit&&d<s.T)return;   // a past day dressed only from the sample wardrobe, since removed (kit.js kitSampleDay): no outfit recorded
  /* every worn workday is the previous workday for repeats, one without a jacket too (the jacket taken off, a casual day: the code review,
     CR-3-04: the next day could repeat its tie and shirt): its summary has no jacket group (colourRepeat, lookRepeat skip it), and
     simRemember keeps the jackets' own history (hist) to days with a jacket */
  const o=simPlanDay(s,d,rec,true);s.plan[k]=o;simWorn(s,o,n);
  simOddVest(s,d,rec,o,n);if(!(rec&&rec.worn===false))simOddWorn(s,o,n,d,true)}
/* a day worn: it becomes the previous workday (prev, prev3), remembered (simRemember) and noted for the favorite looks (simFavNote) */
function simWorn(s,o,n){s.prev3=s.prev[1]||null;s.prev=[simSumUp(o,n),s.prev[0]];simRemember(s,o);simFavNote(s,o,n)}
/* a worn day as the repeats read it: jacket, shirt and tie color groups and ids, looks, shoes, day number */
const simSumUp=(o,n)=>({jid:o.top?o.top.id:null,jg:o.top?jacketGroup(o.top):null,jc:o.top?planCol(o.top):null,sg:o.shirt?shirtGroup(o.shirt):null,tg:o.tie?tieGroup(o.tie):null,tid:o.tie?o.tie.id:null,sl:shirtLook(o.shirt),tl:tieLook(o.tie),sid:o.shirt?o.shirt.id:null,sh:o.shoes?o.shoes.id:null,n});
/* the tie and shirt color pairs of the last PAIR_DAYS workdays (pairs), and each jacket's last two (hist) */
function simRemember(s,o){const {pairs,hist}=s;pairs.unshift({tie:o.tie?o.tie.id:null,sc:o.shirt?shirtGroup(o.shirt):null});if(pairs.length>PAIR_DAYS)pairs.length=PAIR_DAYS;if(!o.top)return;const h=hist[o.top.id]||(hist[o.top.id]=[]);h.unshift({tie:o.tie?o.tie.id:null,sc:o.shirt?shirtGroup(o.shirt):null});h.length=Math.min(h.length,2)}
/* one workday planned with this record (a day not frozen): the loop, and peek (fav: the loop, which may bring a favorite look back) */
function simPlanDay(s,d,rec,fav){const w=d.getDay();if(rec&&rec.lock&&!simLockOf(s,rec,di(d))){rec={...rec};delete rec.lock}
  const occ=occOf(rec),formal=occ==='formal',lt=rec&&rec.lock&&!(rec.force&&rec.force.top)&&rec.lock.top&&items.find(i=>i.id===rec.lock.top),n=di(d);
  const sd=lt&&!rec.kind&&!(occ==='casual')?lt.type==='suit':rec&&rec.kind?rec.kind==='suit':!!(occ&&occ!=='casual')||!settings.blazerDays.includes(w);
  const day={formal,occ:occ&&occ!=='formal'?occ:null,clim:dayClimate(d),hasLinks:s.hasLinks,prev:s.prev,prev3:s.prev3,ahead:simFixedAhead(s,d),hist:s.hist,pairs:s.pairs};
  const o=(fav&&s.FL.length&&favFree(s,rec,d)&&simFavDay(s,d,n,sd,rec,day))||outfit(sd,n,s.byOn(n),s.last,rec,day);
  o.overrides=!!(rec&&(rec.force||rec.skip||rec.reroll));o.worn=rec&&rec.worn;o.ctx={prev:s.prev,prev3:s.prev3,n};return o}
/* peek(k, rec): the outfit day k would get with this record, nothing kept (the piece picker's labels and Suggest another, pickscore.js
   pickScores): as the pick itself re-plans them, the days before k that look ahead to it are planned again with the record in place
   (simFixedAhead looks up to 3 workdays and 10 days ahead, odd vests and favorite looks 7: PEEK_BACK days), from the state kept at the
   start of that window, which is put back after each try. Planning k alone over the days as planned without the pick (before H5, W2-17-03
   under load) missed that a jacket picked on k is held back on the days before and their pieces change: on days the week's lock doesn't
   hold, a suit labeled "Best match" lowered the score once picked. A sim already planned past the window plans k alone as before */
const PEEK_BACK=10;
function simPeek(s,k,rec){const t=keyDate(k),dt=n=>new Date(t.getFullYear(),t.getMonth(),t.getDate()-n);
  if(!(s.pk&&s.pk.k===k)&&di(s.d)<=di(dt(PEEK_BACK))){simUpTo(s,dt(PEEK_BACK+1));s.pk={k,snap:simSnap(s)}}
  if(!(s.pk&&s.pk.k===k)){simUpTo(s,dt(1));const keep={...s.last};try{return simPlanDay(s,t,rec)}finally{restoreLast(s.last,keep)}}
  s.over={k,rec};try{simUpTo(s,dt(1));return simPlanDay(s,t,rec)}finally{s.over=null;simBack(s,s.pk.snap)}}
/* a day's record as the look-ahead reads it: the record a peek tries in place of day k's own */
const recAt=(s,k)=>s.over&&s.over.k===k?s.over.rec:dayRecs[k];
/* what planning a day changes in a simulation, kept (simSnap) and put back (simBack); the plan, rest counts (last) and day keep their objects */
function simSnap(s){return {last:{...s.last},keys:new Set(Object.keys(s.plan)),d:new Date(s.d),prev:s.prev.slice(),prev3:s.prev3,pairs:s.pairs.slice(),
  hist:Object.fromEntries(Object.entries(s.hist).map(([k,h])=>[k,h.slice()])),wn:s.wn,favW:{...s.favW},favN:s.favN,oddN:s.oddN,oddW:{...s.oddW},cw:{...s.cw}}}
function simBack(s,p){restoreLast(s.last,p.last);for(const k of Object.keys(s.plan))if(!p.keys.has(k))delete s.plan[k];s.d.setTime(+p.d);
  Object.assign(s,{prev:p.prev.slice(),prev3:p.prev3,pairs:p.pairs.slice(),hist:Object.fromEntries(Object.entries(p.hist).map(([k,h])=>[k,h.slice()])),wn:p.wn,favW:{...p.favW},favN:p.favN,oddN:p.oddN,oddW:{...p.oddW},cw:{...p.cw}})}
/* the rest counts put back as they were (keep: a copy of last) */
function restoreLast(last,keep){for(const x of Object.keys(last))if(!(x in keep))delete last[x];Object.assign(last,keep)}
/* ---- look-ahead: what the next 3 workdays have fixed ----
   jackets already fixed on the next workdays (worn, or picked by the user): the next one's colour group, and the ids of
   those within the next 3 workdays, which are held back so a pinned jacket is not worn just before its day. {next, ids, soft, fx} */
function simFixedAhead(s,d){const x=new Date(d),ids=[],fx=[];let next=null,soft=null,w=0;for(let g=0;g<10&&w<3;g++){x.setDate(x.getDate()+1);if(!isWorkday(x))continue;
    const r=recAt(s,key(x));
    const lk=simLockOf(s,r,di(x)),rids=r&&r.ids&&(x<s.T||r.worn===true)&&!idsAhead(r)?r.ids:null;
    if(r&&r.worn!==false){const f=aheadClothes(r,rids,lk,x,w);if(f)fx.push(f)}
    const id=r&&(r.force&&r.force.top||(rids&&rids.top)||(lk&&lk.top)),it=id&&items.find(i=>i.id===id);
    if(it){ids.push(it.id);if(!w)next={g:jacketGroup(it),c:planCol(it)}}
    // an occasion coming up (funeral, wedding, formal): the one suit that is clearly right for it is kept for that day
    else if(occOf(r)&&occOf(r)!=='casual'){const j=aheadOccSuit(s,r,x);if(j)ids.push(j.id)}
    // not fixed and the next day is a blazer day: the blazer due (longest rested) is the likely pick, so the suit before it
    // avoids that colour (only this way round: suits are many, blazers few and must keep rotating)
    else if(!w&&settings.blazerDays.includes(x.getDay())&&!settings.blazerDays.includes(d.getDay())&&!occOf(r)){
      const due=aheadBlazerDue(s,x);if(due)soft={g:jacketGroup(due),c:planCol(due)}}
    w++}return {next,ids,soft,fx}}
/* the tie and shirt of one of the next 3 workdays when they are fixed (picked, a whole outfit moved there, worn or shown): avoided
   as the last three workdays' are (fx: simSumUps with w and n, see aheadTie/aheadShirt), so a day planned afresh doesn't take the tie
   or shirt already fixed a day or three later (2026-11-13: an outfit moved from Nov 23 to Nov 24, and Nov 23 took the same black
   tie and check shirt; the audit: a tie swapped today took a tie locked two or three workdays later). null when neither is fixed */
function aheadClothes(r,rids,lk,x,w){const pk=s=>r.force&&r.force[s]||(rids&&rids[s])||(lk&&lk[s]),ti=pk('tie')&&items.find(i=>i.id===pk('tie')),si=pk('shirt')&&items.find(i=>i.id===pk('shirt'));
  return ti||si?{tid:ti?ti.id:null,tg:ti?tieGroup(ti):null,tl:ti?tieLook(ti):null,sg:si?shirtGroup(si):null,sl:si?shirtLook(si):null,sid:si?si.id:null,w,n:di(x)}:null}
/* the suit clearly right for an occasion on day x (one scoring above every other), or null */
function aheadOccSuit(s,r,x){const oc=occOf(r),sc=j=>occTop(oc,j,oc==='formal'?null:dayClimate(x).season),ranked=s.by('suit').map(j=>[sc(j),j]).sort((a,b)=>b[0]-a[0]);
  return ranked.length>1&&ranked[0][0]>ranked[1][0]?ranked[0][1]:null}
/* the blazer due on day x: the longest rested */
function aheadBlazerDue(s,x){const pool=s.by('blazer');let due=null,dr=-1;for(const j of pool){const rr=di(x)-(s.last[j.id]??-1e5);if(rr>dr){dr=rr;due=j}}return due}
/* ---- odd vests in the plan (2026-12-01, the owner's ask: "update my plan to incorporate" them) ----
   On an ordinary vest day of a suit the plan may dress the day with the vest of another of his suits (planner-rules.js oddVests: only the
   pairs it suggests among the suits in rotation that day) in place of the suit's own: o.vestOf, as Today's ⇄ pick gives it (history.js
   setOddVest), so the picture, the cleaning count (option C, care.js careIds) and Today follow it. o.oddPlan marks it as the plan's (days.js
   lockIds keeps it in the week's lock, history.js recordDays records it) and o.oddWhy holds the pair's reason. The outfit is chosen as
   always and the vest put on after (simWorkday), so nothing else in the plan changes.
   - the owner's choice wins: a day with his own vest choice (rec.vest: the vest's + / −, the ⇄ picker) wears what he chose (rec.vestOf while
     it still goes with the day's suit); a day locked as shown keeps the vest its lock holds (none in a lock from before odd vests)
   - only from today on, at most one in ODD_WEEK days (one already fixed in the days after counts: simOddAhead), on a day with no occasion,
     pick, swap, "Another outfit", piece taken off, moved outfit, kept trip or favorite look, not marked not worn
   - the vest's suit: in rotation that day (byOn: not away being cleaned, not paused), not the jacket of the workday before or after
     (simNextJacket plans the next one ahead, nothing kept), and neither due nor one wear from due for cleaning (careLimit, counted as care.js
     does with option C: simOddWorn), so a borrowed vest never sends a suit to the cleaner
   - the best-scored pair first, but a pair comes back only after ODD_WEEK x (the wardrobe's pairs - 1, at most ODD_TURNS) days, so the
     pairs take turns over the weeks */
const ODD_WEEK=7,ODD_TURNS=3;
const oddKey=(t,v)=>t.id+'>'+v.id;
const oddPut=(o,v,why)=>{o.vestOf=v;o.oddPlan=true;o.oddWhy=why};
function simOddVest(s,d,rec,o,n){
  if(!o||o.frozen||!o.vest||!o.suitDay||!o.top||o.top.type!=='suit'||!o.tie)return;
  // the owner's own vest choice
  if(rec&&typeof rec.vest==='boolean'){const v=rec.vest&&typeof rec.vestOf==='string'&&s.byId.get(rec.vestOf);if(v&&v.id!==o.top.id&&oddVestRate(o.top,v).ok)o.vestOf=v;return}
  // a day locked as shown, its jacket still the lock's: the vest it showed
  const lk=simLockOf(s,rec,n);
  if(lk&&lk.top===o.top.id){const v=typeof lk.vestOf==='string'&&s.byId.get(lk.vestOf),r=v&&s.byOn(n)('suit').includes(v)&&oddVestRate(o.top,v);if(r&&r.ok)oddPut(o,v,r.why);return}
  if(+d<+s.T||(rec&&(rec.force||rec.skip||rec.reroll||rec.kind||rec.trip||rec.off||rec.own||rec.worn===false||rec.formal||rec.occasion))||o.formal||o.occasion||o.favDue||o.off)return;
  if(n-s.oddN<ODD_WEEK||simOddAhead(s,d))return;
  const suits=s.byOn(n)('suit'),list=oddVests(suits,o.top);if(!list.length)return;
  const rest=ODD_WEEK*Math.min(oddPairs(s,suits)-1,ODD_TURNS),prevJ=s.prev[1]&&s.prev[1].jid,lim=careLimit('suit');let nextJ;
  for(const x of list){const v=x.vest;
    if(n-(s.oddW[oddKey(o.top,v)]??-1e9)<=rest||v.id===prevJ||(lim>0&&(s.cw[v.id]||0)+1>=lim))continue;
    if(nextJ===undefined)nextJ=simNextJacket(s,d);
    if(v.id===nextJ)continue;
    oddPut(o,v,x.why);return}}
/* the suggested pairs among these suits (each three-piece suit with the vests oddVests gives it), kept per simulation */
function oddPairs(s,suits){const k=suits.map(i=>i.id).join();let p=s.oddP.get(k);
  if(p==null){p=0;for(const t of suits)if(hasVest(t))p+=oddVests(suits,t).length;s.oddP.set(k,p)}return p}
/* an odd vest the owner chose, or a lock holds, within ODD_WEEK days after d */
function simOddAhead(s,d){const x=new Date(d);for(let g=1;g<ODD_WEEK;g++){x.setDate(x.getDate()+1);const r=recAt(s,key(x));if(!r||r.worn===false||+x<+s.T)continue;
    if((r.vest===true&&typeof r.vestOf==='string')||(r.lock&&typeof r.lock.vestOf==='string'))return true}return false}
/* the jacket of the next workday after d: as worn, else planned ahead with nothing kept (rest counts put back), or null */
function simNextJacket(s,d){const x=new Date(d);for(let g=0;g<10;g++){x.setDate(x.getDate()+1);if(!isWorkday(x))continue;const r=recAt(s,key(x));
    if(r&&r.ids&&(x<s.T||r.worn===true)&&!idsAhead(r))return r.worn===false?null:r.ids.top||null;
    if((s.W0&&x<s.W0&&x<s.T)||(r&&r.noOutfit&&x<s.T))return null;
    const keep={...s.last};s.wn++;try{const o=simPlanDay(s,new Date(x),r,true);return o&&o.top?o.top.id:null}finally{s.wn--;restoreLast(s.last,keep)}}
  return null}
/* a day worn: its odd vest is the latest (oddN) and its pair's (oddW); the suits it dirtied count toward their cleaning (cw: the day's suit,
   and an odd vest's suit, option C). proj: a day planned, not recorded: from today on a suit reaching its limit is taken as cleaned then */
function simOddWorn(s,o,n,d,proj){if(o.vestOf&&o.top&&o.vest){s.oddN=n;s.oddW[oddKey(o.top,o.vestOf)]=n}
  if(proj&&+d<+s.T)return;   // (a past day the app never recorded: no wear the cleaning counts know)
  oddCareAdd(s.cw,s.byId,isoKey(d),[o.top&&o.top.id,o.bot&&o.bot.id,o.vest&&o.vestOf?o.vestOf.id:null],proj)}
function oddCareAdd(cw,byId,k,ids,proj){const lim=proj?careLimit('suit'):0;
  for(const id of new Set(ids)){const i=id&&byId.get(id);if(!i||i.type!=='suit'||(i.cleaned&&k<=i.cleaned))continue;cw[id]=(cw[id]||0)+1;if(lim>0&&cw[id]>=lim)cw[id]=0}}
/* the suits' wears since cleaning from the days recorded before the simulation starts (care.js careCounts' days, before start) */
function oddCareSeed(byId,start,T){const cw={};
  for(const r of Object.values(dayRecs)){if(!r||!r.ids||r.worn===false||typeof r.date!=='string')continue;const d=keyDate(r.date);if(!(+d<+start)||!(+d<+T))continue;
    oddCareAdd(cw,byId,isoKey(d),[r.ids.top,r.ids.bot,r.vestOn&&r.suitDay&&r.vestOf!==r.ids.top?r.vestOf:null],false)}
  return cw}
/* ---- favorite looks (settings.fav.looks, the owner's design 2026-11-18) ----
   each comes back on its own about every three weeks. favW holds each look's last appearance (worn, picked or planned) as a workday count
   (wn), favN the day number of the last day any favorite look was. A look is due after FAV_LOOK_REST workdays, at most one in FAV_WEEK
   days, only on a workday from today on that nothing pins (no lock, pick, skip, occasion, kind, trip or piece taken off: a locked or picked
   day is never moved), and only when all its pieces are in rotation, the shirt out of the wash, each piece suits the weather, the day is
   of its jacket's kind and nothing repeats by the usual rules (simFavPick, favLookFits); the day is then planned with the three pinned,
   and kept only when that breaks no rule (simFavDay) */
function simFavNote(s,o,n){if(!s.FL.length||!o)return;const l=favLookOf(o);if(l){s.favW[favLookKey(l)]=s.wn;s.favN=n}}
const favFree=(s,rec,d)=>+d>=+s.T&&!(rec&&(rec.ids||rec.lock||rec.force||rec.skip||rec.reroll||rec.kind||rec.trip||rec.off||rec.formal||rec.occasion||typeof rec.vest==='boolean'||rec.worn===false));
/* a favorite look already fixed (picked or locked) within FAV_WEEK days after d */
function simFavAhead(s,d){const x=new Date(d);for(let g=1;g<FAV_WEEK;g++){x.setDate(x.getDate()+1);const r=recAt(s,key(x));if(!r||r.worn===false)continue;
    const pk=k=>(r.force&&r.force[k])||(r.lock&&r.lock[k])||null;if(s.FL.some(l=>favLookKey(l)===favKey(pk('top'),pk('shirt'),pk('tie'))))return true}return false}
/* the favorite look due on day d, the longest rested first: {l, force} (its pieces as a pick), or null */
function simFavPick(s,d,n,sd,day){const {FL,favW,wn,favN}=s;if(day.formal||day.occ||n-favN<FAV_WEEK)return null;
  const due=FL.filter(l=>wn-(favW[favLookKey(l)]??-1e9)>=FAV_LOOK_REST);if(!due.length||simFavAhead(s,d))return null;
  const B=s.byOn(n),ah=day.ahead||{ids:[],fx:[]},f={n,day,last:s.last,B,LD:Math.max(0,+(settings.laundryDays??1)||0),noJ:!wearsJacket(),noT:!wearsTie(),pv:day.prev||[],ah,fx:ah.fx||[],kind:sd?'suit':'blazer'};
  due.sort((a,b)=>(favW[favLookKey(a)]??-1e9)-(favW[favLookKey(b)]??-1e9)||(favLookKey(a)<favLookKey(b)?-1:1));   // the longest rested first
  for(const l of due){const p=favLookFits(l,f);if(p){const {j,sh,x}=p;return {l,force:{...(j?{top:j.id}:{}),shirt:sh.id,...(x?{tie:x.id}:{})}}}}
  return null}
/* a favorite look's pieces when it can be worn on the day (f: simFavPick's day), else null */
function favLookFits(l,{n,day,last,B,LD,noJ,noT,pv,ah,fx,kind}){const j=l.j?B(kind).find(i=>i.id===l.j):null,sh=B('shirt').find(i=>i.id===l.sh),x=l.tie?B('tie').find(i=>i.id===l.tie):null;
  if(!sh||(l.j?noJ||!j:!noJ)||(l.tie?noT||!x:!noT))return null;   // a piece out of rotation, or a look of the other kind of day
  if([j,sh,x].some(i=>i&&seasonFit(i,day.clim.season)<=-15))return null;   // a piece out of season
  if(LD>0&&n-(last[sh.id]??-1e5)<=LD)return null;   // the shirt is in the wash
  if(j&&((pv[0]&&pv[0].jid===j.id)||ah.ids.includes(j.id)||colourRepeat(j,pv.map(p=>p&&{g:p.jg,c:p.jc}),ah.next,topGw(B(kind)))>=JKT_SAME/2))return null;
  if(x&&(tieRepeat(x,pv,day.prev3)>=15||aheadTie(x,fx)>=TIE_GAP))return null;
  const w2=B('shirt').length>3?2:1;if(pv.slice(0,w2).some(p=>p&&p.sid===sh.id)||fx.some(f=>f.w<w2&&f.sid===sh.id)||aheadShirt(sh,fx,n)>=NEXT_SHIRT)return null;
  if(j&&lookRepeat(j,sh,x,pv)>=20)return null;   // (not comboRepeat: the jacket's own last outfit is often this very look, which is the point)
  return {j,sh,x}}
/* a favorite look due on day d (simFavPick), planned with its pieces pinned; null (rest counts put back) when none is due or the day it
   makes breaks a rule. The outfit carries favDue (the look), not enumerable */
function simFavDay(s,d,n,sd,rec,day){const f=simFavPick(s,d,n,sd,day);if(!f)return null;const keep={...s.last};
  const o=outfit(sd,n,s.byOn(n),s.last,rec,{...day,fav:f.force});o.ctx={prev:s.prev,prev3:s.prev3,n};
  const got=favLookOf(o);if(got&&favLookKey(got)===favLookKey(f.l)&&!rateOutfit(o).hard.length){Object.defineProperty(o,'favDue',{value:f.l});return o}
  restoreLast(s.last,keep);return null}
/* every month from two months back onward is simulated from one shared start, so neighbouring months agree on the days they
   share (the plan depends on what came before: rest and the previous workdays' jacket colours) */
/** @param {*} y @param {*} m */ const planStart=(y,m)=>{const T=todayDate();return new Date(Math.min(+new Date(y,m,-13),+new Date(T.getFullYear(),T.getMonth()-2,-13)))};
/** @param {*} y @param {*} m */ function buildPlan(y,m){return planSim(planStart(y,m)).upTo(new Date(y,m+1,0))}

/* (moved from stats.js with its text unchanged, the restructure S6c) */
/* never-worn shoes, in a sentence: whyUnused, and dress.js dressWhyUnused for a wardrobe without jackets (ok: they suit some of the
   suits or pants named by `what`; suedeKept: suede waits for blazer days and there are none) */
const shoesWhyUnused=(i,ok,what,suedeKept)=>!ok?`${colName(primaryCol(i))} shoes don't suit any of your ${what}.`:finish(i.leather)==='patent'?'Patent shoes are for black tie only.'
  :beltWait(i)?`None of your belts match them, so the planner keeps them back: add a ${beltWait(i)} and they come into your outfits.`:suedeKept?'Suede is kept for blazer days, and you have none.':'Another pair always suits the outfit better.';
/* the tests' access point (tests/hook.js): the names only the tests use; the app never reads HOOK */
globalThis.HOOK={__proto__:globalThis.HOOK||null,frozenOutfit,lookLeather,planLook,outfit,rateOutfit,buildPlan,planSim,planStart,rankLooks};
export {oddVestRate,oddVests,RR_MAX,LOOK_K,lookLeather,planLook,fam,withColRun,pcol,SH,HARM,colsOf,lumOf,darkShirt,lightTop,darkMode,darkUnderLight,tieLum,shirtScore,tieScore,pairScore,patInfo,patsOf,patternScore,formalTop,clothesScore,shoeScore,sockEcho,sockScore,sockBright,sockBold,sockPatScore,leatherGroup,finish,metalOf,metalSame,enamelPref,psWhite,psSameTie,psEcho,pocketScore,beltFit,beltWait,shoeFormality,watchFit,PLAN_RULES,favKey,favLookKey,favLooks,favItemSet,isFavItem,favLookOf,QWIN,jacketGroup,JKT_SAME,colourRepeat,lockStale,idsAhead,shirtGroup,tieGroup,PAIR_GAP,PAIR_DAYS,shirtLook,tieLook,shirtRepeat,tieRepeat,lookRepeat,shoeSuits,clothesHard,accMetal,outfit,HARD_CAP,rateOutfit,DIAL_KEYS,DIAL_NAMES,DIAL_OF_CHECK,DIAL_RULES,dCol,dialHarmony,dialTexture,dialOccasion,FRESH_FULL,dialFreshness,dialVariety,pairSeen,dialInterest,INT_W,dialLook,rankLooks,frozenOutfit,planSim,planStart,buildPlan,shoesWhyUnused};
