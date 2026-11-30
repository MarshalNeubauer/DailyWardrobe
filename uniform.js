/* Daily Wardrobe: the Uniform button (2026-11-30, the owner's approved option A of C:\code\audit-2026-11-13\uniform-button\uniform-button.html)
   - a small round button with the drawn uniform-blouse icon (24 px icon, 38 px button, 44 px tap area) at the right end of Today's pieces
     legend ("⇄ choose another · − take off for today"); a press shows "Wear uniform"; on a day in uniform it is the accent color with a
     small ✓ and a press shows "↺ Back to plan"
   - shown on today and the coming workdays whose pieces can be changed (the legend's own rule); not on a past day or a day off (no legend
     there), nor on a formal day, a wedding or a funeral; nor on a day without a jacket (the "No jacket" occasion or a dress code without
     one), where the planner can't wear the blouse
   - a tap wears the uniform as history.js wearFav wears a favorite look: its pieces become the day's own picks (rec.force), the day's lock,
     skips and pieces taken off go, and the days after it that hold one of them let go (unlockClash). The day's record from before is kept
     in rec.uniPrev (a day field, synced and merged like any), so a second tap ("Back to plan") or Undo puts back exactly that day
   - the uniform (uniSet): the hand-pick pieces define it: the uniform blouse, camouflage pants (core.js camoPants), a T-shirt and combat
     boots; the belt, socks, watch (and which T-shirt, pants and boots) are those of the last day before the day shown that the blouse was
     worn (not marked "Didn't"); never worn (or that piece gone): a coyote or tan T-shirt, OCP and cargo pants first, coyote boots, the belt
     and socks nearest the boots' color, the day's planned watch
   - someone without the pieces (a tester): the button still shows; a tap asks (ui.js askConfirm, never silently) to add a uniform to the
     wardrobe: the missing pieces as ordinary hand-pick items (a uniform blouse in OCP with its tapes and rank left blank, OCP cargo pants,
     a coyote brown T-shirt, coyote suede-and-nylon combat boots; a coyote canvas belt with a silver buckle and coyote socks only when there
     is no suitable belt or socks), each marked uniAdded ("Added for your uniform" in the item sheet, itemsheet.js), then wears it; Undo
     takes them out again (kit.js kitDelMany, a tombstone each, as Delete does). A tester's blouse is drawn: the painted master is the
     owner's own (asm-ocp.js, PERSONAL) */
import {acts} from './act.js';
import {register} from './bus.js';
import {COLORS,SLOTS,camoPants,dayRecs,di,hexRgb,inRotation,isOcp,isWorkday,items,key,keyDate,shortDate,todayDate,wearsJacket} from './core.js';
import {sel} from './app.js';
import {planFor} from './today-plan.js';
import {idsOf,notAhead,saveDay} from './days.js';
import {unlockClash} from './locks.js';
import {FOLLOW} from './pickscore.js';
import {canPick,setSwapMsg} from './history.js';
import {renderToday} from './today.js';
import {toast} from './toast.js';
import {askConfirm} from './ui.js';
import {dayOnly,dayWord} from './month.js';
import {kitDelMany,kitItem,kitStore} from './kit.js';
const UNI_UNDO_MS=8000;
/* the icon: the blouse's outline with sleeves, the center zipper, slanted chest-pocket flaps, the rank tab and a few camouflage blots (the
   mockup's, uniform-button\tools\overlay.js); it takes the text color, so it follows both themes */
const UNI_OUT='M8.6 3.3 4.7 4.9 2.3 12.4l3 1 1.6-3.9V21h10.2V9.5l1.6 3.9 3-1-2.4-7.5-3.9-1.6L12 7.7z';
const UNI_ICON=`<svg class="uniic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"><defs><clipPath id="uniclip"><path d="${UNI_OUT}"/></clipPath></defs><g clip-path="url(#uniclip)" fill="currentColor" stroke="none" opacity=".34"><path d="M2.5 5.8c2-1.3 4.6-.4 5.3 1.4s-.9 3.2-3 3.1S1.4 7 2.5 5.8z"/><path d="M13.6 3.6c2-.4 3.6 1 3.1 2.7s-2.9 1.4-3.8.5-.9-2.9.7-3.2z"/><path d="M6.6 13.6c2.1-1 4.3-.1 4.6 1.9s-1.6 3.1-3.6 2.6-3-3.5-1-4.5z"/><path d="M13.6 15.2c1.6-1.1 4.2-.6 4.6 1.4s-1.1 3.2-3.1 2.6-3.1-2.9-1.5-4z"/><path d="M16.9 8.6c1.1-.6 3.3-.1 3.4 1.5s-2 1.7-3.1.7-1.1-1.7-.3-2.2z"/><path d="M9.3 19.6c1-.6 2.6-.3 2.7.9s-1.6 1.4-2.4.8-1.1-1.2-.3-1.7z"/></g><path d="${UNI_OUT}"/><path d="M12 7.7V21"/><path d="M7.3 11.6l3-.6M13.7 11l3 .6"/><rect x="10.8" y="9.6" width="2.4" height="3.1" rx=".5" fill="currentColor" stroke="none"/></svg>`;
/* the four pieces that define a uniform, as kinds */
const UNI_KIND={top:i=>i.type==='blouse',bot:i=>camoPants(i),shirt:i=>i.type==='tee',shoes:i=>i.type==='shoes'&&i.shoeStyle==='combat'};
const UNI_TEE=['coyote','tan','khaki','brown','olive'];
/* a belt or socks that suit a uniform (else an offer adds them): a canvas belt or one in the uniform's tans and greens (not a brown leather
   dress belt); socks in an earth color */
const UNI_BELT=['coyote','tan','khaki','olive','stone'],UNI_SOCKS=['coyote','tan','khaki','olive','brown','taupe','stone'];
const UNI_NO=['formal','wedding','funeral','casual'];   // (casual: the "No jacket" occasion, which wears no blouse)
/* the day shown can take the uniform: a workday from today on whose pieces can be changed, with a jacket, not an occasion that rules it out */
const uniDay=o=>!!o&&!o.frozen&&canPick(o)&&isWorkday(sel)&&+dayOnly(sel)>=+todayDate()&&!o.formal&&!UNI_NO.includes(o.occasion)&&wearsJacket();
/* the day is in uniform: it wears the uniform blouse */
const uniOn=o=>!!o&&!!o.top&&o.top.type==='blouse';
const uniRot=i=>inRotation(i,di(sel));
/* the last day before the day shown that the blouse was worn (not marked "Didn't"): its record */
function uniLast(b){const d0=+dayOnly(sel);let best=null,bt=-1;
  for(const r of Object.values(dayRecs)){if(!r||!r.ids||r.ids.top!==b.id||r.worn===false)continue;const t=+keyDate(r.date);if(t<d0&&t>bt){best=r;bt=t}}
  return best}
/* the piece of l whose color is nearest the color key c (RGB distance), ties by id */
const uniNear=(l,c)=>{if(!l.length)return null;const h=hexRgb(COLORS[c]||'#808080'),d=i=>{const x=hexRgb(COLORS[i.primaryColor]||'#808080');return (x[0]-h[0])**2+(x[1]-h[1])**2+(x[2]-h[2])**2};
  return l.slice().sort((a,b)=>d(a)-d(b)||(a.id<b.id?-1:1))[0]};
const uniPick=(l,...prefs)=>l.slice().sort((a,b)=>{for(const p of prefs){const v=p(b)-p(a);if(v)return v}return a.id<b.id?-1:1})[0]||null;
/* the uniform for the day shown: {top, bot, shirt, shoes, belt, socks, watch} (items; belt, socks and watch may be null), or null when one of
   the four defining pieces isn't in rotation that day */
function uniSet(o){const own=items.filter(uniRot),of=f=>own.filter(f);
  const bl=of(UNI_KIND.top),pa=of(UNI_KIND.bot),te=of(UNI_KIND.shirt),bo=of(UNI_KIND.shoes);if(!bl.length||!pa.length||!te.length||!bo.length)return null;
  const lastT=i=>{const r=uniLast(i);return r?+keyDate(r.date):-1};
  const top=uniPick(bl,i=>+isOcp(i),lastT),r=uniLast(top),ids=(r&&r.ids)||{},from=(id,l)=>(id&&l.find(i=>i.id===id))||null;
  const bot=from(ids.bot,pa)||uniPick(pa,i=>+isOcp(i),i=>+(i.trouserKind==='cargo'));
  const shirt=from(ids.shirt,te)||uniPick(te,i=>{const k=UNI_TEE.indexOf(i.primaryColor);return k<0?0:UNI_TEE.length-k});
  const shoes=from(ids.shoes,bo)||uniPick(bo,i=>+(i.primaryColor==='coyote'));
  const belts=of(i=>i.type==='belt'),socks=of(i=>i.type==='socks'),watches=of(i=>i.type==='watch');
  return {top,bot,shirt,shoes,belt:from(ids.belt,belts)||uniNear(belts,shoes.primaryColor),socks:from(ids.socks,socks)||uniNear(socks,shoes.primaryColor),
    watch:from(ids.watch,watches)||(o&&o.watch&&watches.find(i=>i.id===o.watch.id))||null}}
/* a day's record as it was, to put back (rec.uniPrev): everything but its date, stamps and the lock's own bookkeeping */
const uniKeep=r=>{const c={...(r||{})};for(const k of ['date','updated','fs','lockOnly','base','uniPrev'])delete c[k];return c};
const uniWhen=()=>dayWord()==='today'?'today':'on '+shortDate(sel);
/* wear the uniform on the day shown (added: the ids of pieces just added for it, which its Undo takes out again) */
async function uniWear(added){const k=key(sel),o=planFor()[k];if(!uniDay(o))return;const u=uniSet(o);if(!u)return uniOffer();
  const was=dayRecs[k]?{...dayRecs[k]}:{date:k},rec={...was,ids:idsOf(o),suitDay:o.suitDay,vestOn:!!o.vest},follow=new Set(['top',...FOLLOW.top]),force={};
  for(const s of SLOTS)if(!follow.has(s)&&o[s]&&!(s==='bot'&&o.suitDay))force[s]=o[s].id;   // (the coat and cufflinks stay as the day had them)
  for(const s of ['top','bot','shirt','shoes','belt','socks','watch'])if(u[s])force[s]=u[s].id;
  rec.force=force;delete rec.skip;delete rec.lock;delete rec.off;delete rec.kind;rec.uniPrev=uniKeep(was);notAhead(rec,k);
  setSwapMsg('');await saveDay(rec);await unlockClash(k);renderToday();
  const ids=Array.isArray(added)?added:null;
  toast(ids?`Added a uniform to your wardrobe and wearing it ${uniWhen()}.`:`Wearing your uniform ${uniWhen()}.`,UNI_UNDO_MS,{label:'Undo',fn:async()=>{await uniRestore(k);if(ids)await uniUnadd(ids);renderToday()}})}
/* put the day back as it was before the uniform (rec.uniPrev); a day in uniform picked by hand (no uniPrev) goes back to the plan */
async function uniRestore(k){const r=dayRecs[k];if(!r)return;let n;
  if(r.uniPrev&&typeof r.uniPrev==='object')n={...r.uniPrev,date:k,updated:r.updated};
  else{n={...r};for(const f of ['force','skip','off','kind','uniPrev'])delete n[f];notAhead(n,k)}
  setSwapMsg('');await saveDay(n)}
async function uniBack(){const k=key(sel),o=planFor()[k];if(!uniDay(o))return;await uniRestore(k);renderToday();
  toast('Back to the planned outfit.',UNI_UNDO_MS,{label:'Undo',fn:()=>uniWear()})}
/* ---- someone without a uniform: offer to add one (asked, never silently) ---- */
const UNI_NEW={top:{type:'blouse',primaryColor:'khaki',secondaryColor:'olive',tertiaryColor:'brown',pattern:'camouflage',material:'nylon/cotton ripstop',name:'Uniform blouse (OCP)'},
  bot:{type:'pants',primaryColor:'khaki',secondaryColor:'olive',tertiaryColor:'brown',pattern:'camouflage',trouserKind:'cargo',camo:'ocp',name:'OCP pants'},
  shirt:{type:'tee',primaryColor:'coyote',material:'cotton',name:'Coyote brown T-shirt'},
  shoes:{type:'shoes',primaryColor:'coyote',secondaryColor:'coyote',shoeStyle:'combat',leather:'suede',name:'Coyote combat boots'},
  belt:{type:'belt',primaryColor:'coyote',leather:'canvas',metal:'silver',name:'Coyote canvas belt'},
  socks:{type:'socks',primaryColor:'coyote',name:'Coyote socks'}};
const UNI_WORD={top:'a uniform blouse (OCP)',bot:'OCP pants',shirt:'a coyote brown T-shirt',shoes:'coyote combat boots',belt:'a coyote canvas belt',socks:'coyote socks'};
/* what an offer would add: the defining pieces not owned at all, and a belt and socks when none suits a uniform */
function uniMissing(){const has=f=>items.some(f),list=Object.keys(UNI_KIND).filter(s=>!has(UNI_KIND[s]));
  if(!list.length)return list;
  if(!items.some(i=>i.type==='belt'&&uniRot(i)&&(i.leather==='canvas'||UNI_BELT.includes(i.primaryColor))))list.push('belt');
  if(!items.some(i=>i.type==='socks'&&uniRot(i)&&UNI_SOCKS.includes(i.primaryColor)))list.push('socks');
  return list}
const uniList=w=>w.length>1?w.slice(0,-1).join(', ')+' and '+w[w.length-1]:w[0];
async function uniOffer(){const miss=uniMissing();
  if(!miss.length){toast('Your uniform pieces aren’t all in rotation that day, so the uniform can’t be worn.',4000);return}
  const yes=await askConfirm(`Add a uniform to your wardrobe?\n\nThe app adds ${uniList(miss.map(s=>UNI_WORD[s]))} as items, then wears the uniform ${uniWhen()}.\n\nEach is marked “Added for your uniform”: change or delete it like any item. Fill in the blouse’s name tape and rank in its item sheet.`,{ok:'Add and wear',cancel:'Not now'});
  if(!yes)return;
  const list=miss.map(s=>{const it=kitItem(UNI_NEW[s]);if(s==='bot')it.camo='ocp';it.uniAdded=true;return it});
  if(!await kitStore(list))return;
  const k=key(sel),now=planFor()[k];if(!uniDay(now)||!uniSet(now)){renderToday();return}
  return uniWear(list.map(i=>i.id))}
/* Undo of an offer: the pieces it added and that are still there go (each with a tombstone, as Delete does) */
async function uniUnadd(ids){const left=ids.filter(id=>items.some(i=>i.id===id));if(left.length)await kitDelMany(left)}
/* ---- the button: Today's pieces legend (today.js piecesBox asks for it through today-parts) ---- */
/** @param {*} o */ function uniBtn(o){if(!uniDay(o))return '';const on=uniOn(o),label=on?'Back to plan':'Wear uniform';
  return `<button type="button" class="unib${on?' on':''}" id="unib" data-act="uniTap" data-act-pointerdown="uniPress" aria-pressed="${on}" aria-label="${label}">${UNI_ICON}${on?'<span class="unick" aria-hidden="true">✓</span>':''}<span class="unitip" aria-hidden="true">${on?'↺ Back to plan':'Wear uniform'}</span></button>`}
let uniBusy=false;
async function uniTap(){if(uniBusy)return;uniBusy=true;try{const o=planFor()[key(sel)];if(uniOn(o))await uniBack();else await uniWear()}finally{uniBusy=false}}
/* a press shows the button's label above it until the finger lifts */
function uniPress(el){el.classList.add('pressed');const up=()=>{el.classList.remove('pressed');for(const t of ['pointerup','pointercancel'])removeEventListener(t,up,true)};
  for(const t of ['pointerup','pointercancel'])addEventListener(t,up,true)}
/* the tests' access point (tests/hook.js): the names only the tests use; the app never reads HOOK */
globalThis.HOOK={__proto__:globalThis.HOOK||null,uniSet,uniWear,uniBack,uniMissing};
export {uniBtn,uniSet,uniWear,uniBack};
acts({uniTap,uniPress});
/* the hooks (bus.js register): the button in Today's pieces legend */
register('uniform',{'today-parts':()=>({uniBtn})});
