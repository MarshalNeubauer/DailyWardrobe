/* Daily Wardrobe: "what to buy" (no DOM; runs in a Web Worker, see analysis-worker.js).
   1. Plans the next six months with the wardrobe as it is (real history and occasions; pieces on the way count as owned,
      pieces out of rotation don't) and measures it: scores, rule problems, rest, repeats, what is never planned, shoe load.
   2. Suits, blazers, trousers, shirts and ties: every colour and pattern class a type comes in is a candidate. Each is
      ranked by fit (how many of the owner's jackets, shirts and ties it makes a good outfit with, by the planner's own
      scores: within QWIN of that jacket's best) and by gap (a colour family or pattern class the wardrobe lacks; staples
      first; a bonus for pairing with pieces that are never planned). Ranking by simulation alone is noise in a full
      wardrobe (one more suit reshuffles the whole rotation), so the simulation only supplies the facts for the best few:
      how often it would be worn, how its outfits score, sample outfits, and any rule problem it fixes.
   3. Shoes, belts, socks, tie clip, cufflinks and coats: few options and a direct effect, so each is simulated and
      ranked by that effect (problem days fixed, checks no longer marked down, first-choice shoes, pairs worn two days running).
   4. Formal, wedding, funeral and no-jacket days are dressed once each to see what is missing. */
import {COLORS,COLS_BY,COOL,CUSTOM_COL,OCCASIONS,SHOP_PER_CAT,SHOP_TOP,SHOP_WEEKS,SLOTS,TROUSER_KINDS,colName,dayClimate,di,dressOut,inRotation,isHandPick,isWorkday,items,key,listAnd,nm,patBase,patName,patOf,planCol,prettyCols,primaryCol,setWardrobe,settings,sockPatterned,todayDate,trouserKind,wearsJacket,wearsTie} from './core.js';
import {QWIN,SH,beltFit,clothesScore,colsOf,fam,finish,jacketGroup,leatherGroup,metalOf,outfit,pairScore,patInfo,patternScore,pcol,planSim,planStart,rateOutfit,shirtGroup,shirtLook,shoeSuits,sockBold,tieGroup,tieLook,withColRun} from './planner.js';
const keyDate2=k=>{const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)};
/* the workdays of the next `weeks` weeks, from tomorrow (today is worn or about to be: it isn't "the next 6 months"). Insights counts
   the same days (stats.js plannedDays), so both say the same number of outfits (they said 122 and 126, re-audit 2026-11-15) */
/** @param {*} T @param {*} weeks */ function horizonKeys(T,weeks){const out=[],end=new Date(T.getFullYear(),T.getMonth(),T.getDate()+weeks*7);
  for(const d=new Date(T.getFullYear(),T.getMonth(),T.getDate()+1);d<=end;d.setDate(d.getDate()+1))if(isWorkday(d))out.push(key(d));return out}

/* what kind of problem a planner note describes */
function noteKind(n){
  const k=[['belts match','no matching belt'],['cufflinks','French cuffs without cufflinks'],['no raincoat','rain with no raincoat'],['no overcoat','cold with no overcoat'],
    ["isn't darker",'no tie darker than the shirt'],["isn't lighter",'no tie lighter than the dark shirt'],['darker than the jacket','shirt darker than the jacket'],['patterns','too many patterns'],['shoes suit','no shoes that suit the pants'],
    ['patent','only patent shoes'],['different metals','mismatched metals'],['suede','suede in the rain'],['weather piece','out-of-season suit'],['separate pants','no pants for a day without a jacket'],['separate trousers','no pants for a day without a jacket']];
  for(const [m,label] of k)if(n.includes(m))return label;return 'other';
}
/* bought and on its way: owned, as far as the next purchase goes */
// (a piece picked by hand only, core.js isHandPick, is left out: What to buy plans and counts the planned wardrobe, 2026-11-16)
const shopList=list=>list.filter(i=>!isHandPick(i)).map(i=>{if(!((i.order||i.away)&&i.paused))return i;const {paused,arrives,...r}=i;return r});
const CLOTHES=['suit','blazer','pants','shirt','tie'];

/* plan the horizon with a given wardrobe and measure it */
function evalPlan(list,T,weeks){
  const keep=items;setWardrobe({items:list});
  try{
    const ks=horizonKeys(T,weeks),inH=new Set(ks),end=keyDate2(ks[ks.length-1]||key(T));
    const plans=planSim(planStart(T.getFullYear(),T.getMonth())).upTo(end),order=Object.keys(plans).sort((a,b)=>+keyDate2(a)-+keyDate2(b));
    const use={},when={},lost={},marked={},kinds={},looks=new Set(),want={},score={};
    let sum=0,n=0,sumS=0,nS=0,problems=0,rest=0,jrep=0,trep=0,lrep=0,b2b=0,first=0,prev=null,prev2=null,pShoe=null,pN=null;
    for(const k of order){const o=plans[k];if(!o)continue;const dn=di(keyDate2(k));
      const s=o.top?{jg:jacketGroup(o.top),sl:shirtLook(o.shirt),tl:tieLook(o.tie),tg:o.tie?tieGroup(o.tie):null}:null;
      if(inH.has(k)){n++;const r=rateOutfit(o);sum+=r.score;score[k]=r.score;if(o.suitDay){sumS+=r.score;nS++}
        for(const c of r.checks)if(c.pts<c.max){lost[c.label]=(lost[c.label]||0)+(c.max-c.pts);marked[c.label]=(marked[c.label]||0)+1}
        if((o.notes||[]).length){problems++;for(const nt of o.notes){const kd=noteKind(nt);kinds[kd]=(kinds[kd]||0)+1}}
        if(o.top&&!o.frozen&&o.top.rest<COOL)rest++;
        if(s&&prev){if(prev.jg===s.jg)jrep++;if(s.tg&&prev.tg===s.tg)trep++}
        if(s&&[prev,prev2].some(p=>p&&p.jg===s.jg&&p.sl===s.sl&&p.tl===s.tl))lrep++;
        if(o.shoes&&pShoe===o.shoes.id&&dn-pN<=1)b2b++;
        if(s)looks.add(s.jg+'|'+s.sl+'|'+s.tl);
        const tr=o.bot||o.top;if(o.shoes&&tr){const w=(SH[pcol(tr)]||['black','brown'])[0],x=want[w]||(want[w]={want:0,got:0});x.want++;if(pcol(o.shoes)===w){x.got++;first++}}
        for(const sl of SLOTS){const it=o[sl];if(!it||(sl==='bot'&&o.suitDay))continue;use[it.id]=(use[it.id]||0)+1;(when[it.id]||(when[it.id]=[])).push(k)}}
      if(s){prev2=prev;prev=s}if(o.shoes){pShoe=o.shoes.id;pN=dn}}
    const idle=list.filter(i=>[...CLOTHES,'shoes'].includes(i.type)&&!dressOut(i.type)&&!isHandPick(i)&&inRotation(i)&&!use[i.id]).map(i=>i.id);
    return {days:n,avg:n?sum/n:0,avgSuit:nS?sumS/nS:0,avgOdd:n-nS?(sum-sumS)/(n-nS):0,problems,rest,jrep,trep,lrep,b2b,first,looks:looks.size,idle,use,when,lost,marked,kinds,want,score,plans};
  }finally{setWardrobe({items:keep})}
}

/* ---- how a piece reads: its colour group and its pattern class ---- */
const jClass=i=>{const p=patInfo(i,'top');return p?p.type:'plain'};                 // solid and the fine weaves are one class: the planner treats them alike
const sClass=i=>{const p=patInfo(i,'shirt');return p?p.type:'plain'};
const tClass=i=>{const p=patInfo(i,'tie');return p?p.type:patOf(i)==='knit'?'knit':patOf(i)==='woven'?'tex':'plain'};
const shopClass=i=>i.type==='socks'?(sockPatterned(i)?(patBase(i.pattern)==='stripe'?'stripe':patBase(i.pattern)==='argyle'?'argyle':'motif'):'plain'):i.type==='tie'?tClass(i):i.type==='shirt'?sClass(i):i.type==='shoes'||i.type==='belt'?finish(i.leather):jClass(i);
const shopGroup=i=>i.type==='tie'?tieGroup(i):i.type==='shirt'?shirtGroup(i):i.type==='shoes'||i.type==='belt'?leatherGroup(planCol(i)):jacketGroup(i);
const CLASS_NAMES={argyle:'argyle',plain:'plain',tex:'woven',knit:'knit',stripe:'striped',check:'checked',motif:'dotted or figured',smooth:'smooth leather',suede:'suede',grain:'grain leather',patent:'patent',textile:'canvas or knit'};
const GROUP_LABELS={tie:{black:'black / charcoal',grey:'gray / silver',red:'burgundy / red',purple:'purple',brown:'brown / tan'},shirt:{lightblue:'light blue',purple:'lavender',yellow:'pale yellow',green:'mint',red:'burgundy',white:'white / cream'},
  jacket:{red:'burgundy',charcoal:'slate',tan:'tan / khaki',green:'green / olive',brown:'brown / taupe'},leather:{burgundy:'oxblood / burgundy'}};
const GROUP_HEX={red:'burgundy',lightblue:'lightblue',yellow:'paleyellow',beige:'beige',charcoal:'slate',gold:'gold',cream:'cream'};
const groupKind=t=>t==='tie'||t==='shirt'?t:t==='shoes'||t==='belt'?'leather':'jacket';
const groupLabel=(t,g)=>(GROUP_LABELS[groupKind(t)]||{})[g]||colName(g);
const groupHex=(t,g)=>COLORS[t==='shirt'&&g==='green'?'mint':t==='shirt'&&g==='purple'?'lavender':GROUP_HEX[g]||g]||'#8b8f96';
const TYPE_WORD={suit:['suit','suits'],blazer:['blazer','blazers'],pants:['pants','pants'],shirt:['shirt','shirts'],tie:['tie','ties'],shoes:['shoes','shoes'],belt:['belt','belts'],socks:['socks','socks'],
  tieclip:['tie clip','tie clips'],pocketsquare:['pocket square','pocket squares'],cufflinks:['cufflinks','cufflinks'],overcoat:['overcoat','overcoats'],raincoat:['raincoat','raincoats'],
  tee:['T-shirt','T-shirts'],polo:['polo','polos'],henley:['henley','henleys'],sweater:['sweater','sweaters'],sweatshirt:['sweatshirt','sweatshirts'],hoodie:['hoodie','hoodies'],qzip:['quarter-zip','quarter-zips'],cardigan:['cardigan','cardigans'],chore:['chore jacket','chore jackets'],blouse:['uniform blouse','uniform blouses']};
const several=(n,t)=>`${n} ${TYPE_WORD[t][n===1?0:1]}`;

/* ---- fit: which owned pieces a candidate makes a good outfit with ---- */
function compatBase(L,season){
  const R=L.filter(i=>inRotation(i)&&!dressOut(i.type)),lists={},by=t=>lists[t]||(lists[t]=R.filter(i=>i.type===t));   // (without what the dress code leaves out)
  const suitDays=settings.workdays.some(d=>!settings.blazerDays.includes(d)),blazerDays=settings.workdays.some(d=>settings.blazerDays.includes(d));
  // without jackets (the dress code) every workday is trousers, shirt (and tie): one stand-in "jacket", NOJ, that is no jacket
  // at all, with every pair of trousers, so shirts, ties and trousers are still judged against each other the planner's way
  const noJ=!wearsJacket();
  const day={formal:false,clim:{season:season||'mild',rain:false,cold:false},hasLinks:by('cufflinks').length>0,...(noJ?{nojkt:true}:{})};
  const jackets=noJ?[NOJ]:[...(suitDays||!by('blazer').length?by('suit'):[]),...(blazerDays||!by('suit').length?by('blazer'):[])];
  const pairs=(j,ps)=>ps.map(p=>[pairScore(j,p)+patternScore([[j,'top'],[p,'bot']]),p]).sort((a,b)=>b[0]-a[0]).slice(0,3).map(x=>x[1]);   // a blazer's three best trousers
  const P={};for(const j of jackets)P[j.id]=j===NOJ?by('pants'):j.type==='suit'?[j]:pairs(j,by('pants'));
  const q=(j,pt,sh,x)=>j===NOJ?clothesScore(null,pt,sh,x,false,day):clothesScore(j,pt,sh,x,j.type==='suit',day);
  const qmax={};for(const j of jackets){let m=-1e9;for(const pt of P[j.id].length?P[j.id]:[null])for(const sh of by('shirt').length?by('shirt'):[null])for(const x of by('tie').length?by('tie'):[null]){const v=q(j,pt,sh,x);if(v>m)m=v}qmax[j.id]=m}
  const qs=Object.values(qmax).sort((a,b)=>a-b),qmed=qs.length?qs[qs.length>>1]:0;
  return {by,day,jackets,P,q,qmax,qmed,pairs,suitDays,blazerDays,noJ};
}
const NOJ={id:'nojacket',type:'none'};
function compat(B,it){
  const {by,jackets,P,q,qmax,pairs}=B,J=new Set(),Sh=new Set(),Ti=new Set(),Pt=new Set(),lift=[];let combos=0;
  const none=a=>a.length?a:[null];
  // every outfit with the candidate that is within QWIN of the best one for that jacket (the planner's own window)
  const scan=(j,pts,shs,xs,base)=>{const cs=[];let own=-1e9;for(const pt of none(pts))for(const sh of none(shs))for(const x of none(xs)){const v=q(j,pt,sh,x);if(v>own)own=v;cs.push([v,pt,sh,x])}
    const m=Math.max(own,base);for(const [v,pt,sh,x] of cs)if(v>=m-QWIN){combos++;J.add(j.id);if(sh)Sh.add(sh.id);if(x)Ti.add(x.id);if(pt&&pt!==j)Pt.add(pt.id)}
    lift.push(Math.max(-2*QWIN,own-(base>-1e8?base:B.qmed)))};
  if(it.type==='tie')for(const j of jackets)scan(j,P[j.id],by('shirt'),[it],qmax[j.id]);
  else if(it.type==='shirt')for(const j of jackets)scan(j,P[j.id],[it],by('tie'),qmax[j.id]);
  else if(it.type==='suit')scan(it,[it],by('shirt'),by('tie'),-1e9);
  else if(it.type==='blazer')scan(it,pairs(it,by('pants')),by('shirt'),by('tie'),-1e9);
  else if(it.type==='pants'&&B.noJ)scan(NOJ,[it],by('shirt'),by('tie'),qmax[NOJ.id]);
  else if(it.type==='pants')for(const j of jackets.filter(j=>j.type==='blazer'))if(pairs(j,[...by('pants'),it]).includes(it))scan(j,[it],by('shirt'),by('tie'),qmax[j.id]);
  return {combos,quality:lift.length?lift.reduce((a,b)=>a+b,0)/lift.length:-2*QWIN,J:[...J],Sh:[...Sh],Ti:[...Ti],Pt:[...Pt]};
}

/* ---- candidates ---- */
const SHOP_COLS={suit:['navy','charcoal','grey','lightgrey','blue','brown','tan','olive','black','cream'],
  blazer:['navy','blue','brown','tan','olive','green','burgundy','grey','lightgrey','charcoal','cream'],
  pants:['grey','lightgrey','charcoal','navy','tan','brown','olive','cream','black'],
  shirt:['white','lightblue','pink','lavender','ivory','paleyellow','mint','blue','periwinkle','lightgrey'],
  tie:['navy','blue','lightblue','burgundy','red','pink','purple','lavender','green','olive','brown','rust','gold','grey','silver','black','tan']};
/* the staples a business wardrobe starts from: [colour family, pattern classes that count] */
const STAPLES={suit:[['navy',['plain']],['charcoal',['plain']],['grey',['plain']]],blazer:[['navy',['plain']]],shirt:[['white',['plain']],['lightblue',['plain']]],
  tie:[['navy',['plain','tex']],['burgundy',['plain','tex']],['navy',['stripe']]],pants:[['grey',['plain']]]};
const shopKey=it=>it.type+'|'+shopGroup(it)+'|'+shopClass(it);
/* the keys of what is owned but out of rotation (paused, not bought-on-the-way nor away being cleaned): never suggested, as a hidden idea
   isn't (2026-11-18, the owner: "If I have the purple tie, just not in rotation it shouldn't recommend me a purple tie"); the plan still
   leaves them out, so they don't count as worn */
const shopShelved=list=>list.filter(i=>i.paused&&!i.order&&!i.away&&!isHandPick(i)).map(shopKey);
function clothesCandidates(B){
  let n=0;const C=[],mk=(x)=>C.push({cat:x.type,items:[{id:'cand-'+(n++),pattern:'solid',added:0,...x}]}),cols=t=>SHOP_COLS[t].filter(c=>COLS_BY[t].p.includes(c));
  const other=(c,l)=>l.filter(a=>fam(a)!==fam(c));
  for(const c of cols('suit'))for(const [p,a] of [['solid'],['pinstripe','white'],['glen-check'],['windowpane','lightblue']])mk({type:'suit',primaryColor:c,pattern:p,...(a?{secondaryColor:a}:{})});
  if(B.blazerDays||!B.by('suit').length){
    for(const c of cols('blazer'))for(const [p,a] of [['solid'],['glen-check'],['windowpane','lightblue']])mk({type:'blazer',primaryColor:c,pattern:p,...(a?{secondaryColor:a}:{})});
    if(B.by('blazer').length&&!B.noJ)for(const c of cols('pants'))for(const p of ['solid','glen-check'])mk({type:'pants',primaryColor:c,pattern:p})}
  if(B.noJ)for(const c of cols('pants'))for(const p of ['solid','glen-check'])mk({type:'pants',primaryColor:c,pattern:p});   // without jackets the trousers are every day's
  for(const c of cols('shirt')){mk({type:'shirt',primaryColor:c,cuff:'button'});
    for(const p of ['stripe','gingham'])mk({type:'shirt',primaryColor:c,pattern:p,secondaryColor:c==='white'?'blue':'white',cuff:'button'})}
  for(const c of cols('tie')){for(const p of ['solid','woven','knit'])mk({type:'tie',primaryColor:c,pattern:p});
    for(const p of ['stripe','polka-dot','check'])for(const a of other(c,['white','navy','burgundy']))mk({type:'tie',primaryColor:c,pattern:p,secondaryColor:a})}
  return C;
}
/* a candidate in words: its name, and what else would do the same job */
function shopName(it){const c=colName(primaryCol(it)),p=patOf(it)||'solid';
  switch(it.type){
    case 'tie':return p==='solid'?`${c} tie`:p==='woven'?`${c} woven tie`:p==='knit'?`${c} knit tie`:p==='stripe'?`${c} striped tie`:p==='polka-dot'?`${c} dotted tie`:`${c} checked tie`;
    case 'shirt':return (p==='solid'?`${c} shirt`:p==='stripe'?`${c} striped shirt`:`${c} checked shirt`)+(it.cuff==='french'?', French cuffs':'');
    case 'suit':case 'blazer':case 'pants':return p==='solid'?`plain ${c} ${TYPE_WORD[it.type][0]}`:`${c} ${patName(p)} ${TYPE_WORD[it.type][0]}`;
    case 'shoes':return `${c} ${finish(it.leather)==='suede'?'suede':finish(it.leather)==='grain'?'grain-leather':'leather'} shoes`;
    case 'belt':return `${c} ${finish(it.leather)==='suede'?'suede ':''}belt`;
    case 'socks':return p==='solid'?`${c} socks`:`${c} ${p==='stripe'?'striped':patName(p)} socks`;   // (a patterned pair, 2026-11-17)
    case 'tieclip':return `${colName(it.primaryColor)} tie clip`;case 'cufflinks':return `${it.metal} cufflinks`;
    default:return `${c} ${TYPE_WORD[it.type]?TYPE_WORD[it.type][0]:it.type}`}}
function shopDetail(it,L){const p=patOf(it)||'solid',a=it.secondaryColor&&colName(it.secondaryColor);
  if(it.type==='tie')return p==='stripe'?`With ${a} stripes.`:p==='polka-dot'?`With ${a} dots; a small figured pattern (foulard, paisley) does the same job.`:p==='check'?`With ${a} in the check.`
    :p==='woven'?'A textured weave, such as grenadine.':p==='knit'?'A square-ended knit: best on blazer days.':'Smooth silk.';
  if(it.type==='shirt')return p==='stripe'?`With ${a} stripes.`:p==='gingham'?`A small ${a} check (gingham or tattersall).`:'';
  if(['suit','blazer','pants'].includes(it.type)){
    if(p!=='solid')return p==='pinstripe'?'Pinstripe or chalk stripe.':p==='glen-check'?'Glen check or houndstooth.':a?`With a ${a} pane.`:'';
    // the fine weaves count as plain for every outfit rule, so name the ones the owner doesn't have yet
    const have=new Set(L.filter(i=>['suit','blazer','pants'].includes(i.type)&&inRotation(i)).map(i=>patOf(i))),fresh=['birdseye','sharkskin','nailhead','herringbone','twill'].filter(x=>!have.has(x)).slice(0,2);
    return fresh.length?`Solid, or a fine texture you don't have yet: ${fresh.join(' or ')}.`:'Solid or any fine texture.'}
  return ''}

/* ---- rank one clothing category: fit with what is owned, then gaps ---- */
function rankClothes(L,B,C,cat,base,skip){
  const own=L.filter(i=>i.type===cat&&inRotation(i)),gc={},cc={},cell={};
  for(const i of own){const g=shopGroup(i),k=shopClass(i);gc[g]=(gc[g]||0)+1;cc[k]=(cc[k]||0)+1;cell[g+':'+k]=(cell[g+':'+k]||0)+1}
  const nJ=B.jackets.length||1,nS=B.by('shirt').length||1,nT=B.by('tie').length||1,nBl=B.jackets.filter(j=>j.type==='blazer').length||1,nP=B.by('pants').length||1,out=[];
  // without jackets: how many of the trousers (for a shirt or tie) or shirts (for trousers) it makes a good outfit with
  const noJShare=k=>cat==='tie'?Math.sqrt(k.Pt.length/nP*k.Sh.length/nS):cat==='shirt'?(wearsTie()?Math.sqrt(k.Pt.length/nP*k.Ti.length/nT):k.Pt.length/nP)
    :cat==='pants'?(wearsTie()?Math.sqrt(k.Sh.length/nS*k.Ti.length/nT):k.Sh.length/nS):0;
  const stapleGap=it=>(STAPLES[cat]||[]).some(([f,cls])=>f===pcol(it)&&cls.includes(shopClass(it))&&!own.some(o=>pcol(o)===f&&cls.includes(shopClass(o))));
  for(const c of C){if(c.cat!==cat)continue;const it=c.items[0];if(skip.has(shopKey(it)))continue;
    const k=compat(B,it),g=shopGroup(it),cl=shopClass(it);
    const share=B.noJ?noJShare(k):cat==='tie'?Math.sqrt(k.J.length/nJ*k.Sh.length/nS):!wearsTie()?(cat==='shirt'?k.J.length/nJ:cat==='pants'?k.J.length/nBl:k.Sh.length/nS):cat==='shirt'?Math.sqrt(k.J.length/nJ*k.Ti.length/nT):cat==='pants'?k.J.length/nBl:Math.sqrt(k.Sh.length/nS*k.Ti.length/nT);
    if(!k.combos||share<.2)continue;
    const idle=[...k.J,...k.Sh,...k.Ti,...k.Pt].filter(id=>id!==it.id&&id!==NOJ.id&&!base.use[id]),newG=!gc[g],newCell=!cell[g+':'+cl],staple=stapleGap(it);
    const bold=cat==='tie'?0:cl==='check'?10:cl==='stripe'?8:0;   // a bold cloth is the second suit in a colour, not the first
    const score=50*share+(newG?30:10/(1+gc[g])+(newCell?12:0))+(cc[cl]?0:6)+(staple?60:0)+Math.min(12,4*idle.length)+1.5*k.quality-bold;
    out.push({c,it,g,cl,score,share,newG,newCell,staple,k,idle})}
  out.sort((a,b)=>b.score-a.score||(a.it.id<b.it.id?-1:1));
  const seen=[],stap=new Set(),top=[];for(const r of out){if(seen.includes(r.g+':'+r.cl)||seen.filter(s=>s.startsWith(r.g+':')).length>=2||(r.staple&&stap.has(pcol(r.it))))continue;seen.push(r.g+':'+r.cl);if(r.staple)stap.add(pcol(r.it));top.push(r);if(top.length>=SHOP_PER_CAT+5)break}
  return {own,gc,cc,cell,top};
}
/* what the owner has in a category: colour groups and pattern classes, and the classes that are missing */
function ownMix(cat,r){const t=cat,all=cat==='tie'?['plain','tex','knit','stripe','motif','check']:cat==='shoes'?['smooth','suede','grain']:['plain','stripe','check'];
  // an owner's color is shown by its own name, not as the group of the color it behaves like ("tan / khaki 1" for a Dusty pink suit, W2-17-04)
  const gc={};for(const i of r.own){const c=primaryCol(i),g=CUSTOM_COL[c]?'own:'+c:shopGroup(i);gc[g]=(gc[g]||0)+1}
  const lab=g=>g.startsWith('own:')?[colName(g.slice(4)),COLORS[g.slice(4)]||'#8b8f96']:[groupLabel(t,g),groupHex(t,g)];
  return {n:r.own.length,groups:Object.entries(r.own.length?gc:r.gc).sort((a,b)=>b[1]-a[1]).map(([g,n])=>[...lab(g),n]),
    classes:Object.entries(r.cc).sort((a,b)=>b[1]-a[1]).map(([k,n])=>[CLASS_NAMES[k]||k,n]),none:all.filter(k=>!r.cc[k]).map(k=>CLASS_NAMES[k]||k)}}

/* ---- the facts of one candidate, from a simulation ---- */
const FIX_LABELS={shoes:['Shoes','Belt','Leather formality','Weather'],belt:['Belt','Metals'],socks:['Socks'],tieclip:['Metals'],cufflinks:['Shirt'],overcoat:['Weather'],raincoat:['Weather']};
function simFacts(L,T,weeks,base,its){
  const r=evalPlan([...L,...its],T,weeks),id=its[0].id,ks=r.when[id]||[],sc=ks.map(k=>r.score[k]);
  const fixed=[];for(const [k,v] of Object.entries(base.kinds)){const f=v-(r.kinds[k]||0);if(f>0&&k!=='other')fixed.push([k,f])}
  const pts=(FIX_LABELS[its[0].type]||[]).reduce((a,l)=>a+(base.lost[l]||0)-(r.lost[l]||0),0);
  // two sample outfits: its best-scoring days, with different shirts
  const samples=[],seen=new Set();for(const k of [...ks].sort((a,b)=>r.score[b]-r.score[a]||+keyDate2(a)-+keyDate2(b))){const o=r.plans[k],sh=o.shirt&&o.shirt.id;if(seen.has(sh))continue;seen.add(sh);
    const ids={};for(const s of SLOTS)if(o[s])ids[s]=o[s].id;samples.push({ids,suitDay:!!o.suitDay,vest:!!o.vest,score:r.score[k]});if(samples.length>=2)break}
  return {worn:ks.length,ownAvg:sc.length?sc.reduce((a,b)=>a+b,0)/sc.length:null,dAvg:r.avg-base.avg,dProb:base.problems-r.problems,dRest:base.rest-r.rest,dB2B:base.b2b-r.b2b,dFirst:r.first-base.first,
    pts,fixed,samples,marked:r.marked,use:r.use};
}
const plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
function fixWhy(f){const why=f.fixed.map(([k,n])=>`Fixes ${plural(n,'day')}: ${k}.`);if(f.dRest>0)why.push(`Gives your jackets proper rest on ${plural(f.dRest,'more day')}.`);return why}

/* ---- the analysis ---- */
// one colour memo for the whole analysis (withColRun in planner.js): about a fifth of its time was colour lookups
function runAnalysis(list,T,weeks,progress,onCat){return withColRun(()=>runAnalysis0(list,T,weeks,progress,onCat))}
/* the steps in order: measure the plan and rank the candidates (shopStart); the clothing sections, then shoes and the rest, each handed
   to onCat as it is ready; fixes that overlap; the verdicts; the occasions; the top picks */
function runAnalysis0(list,T,weeks,progress,onCat){
  const A=shopStart(list,T,weeks||SHOP_WEEKS,progress),ready=cat=>{A.cats.push(cat);onCat&&onCat(cat)};
  for(const cat of CLOTHES){const c=clothesSection(A,cat);if(c)ready(c)}
  for(const s of smallSections(A))ready(trimSmall(s));
  dropOverlaps(A);
  for(const c of A.cats)setVerdict(c);
  A.tick('Occasions');const occasions=occasionCheck(A.L,A.season);
  return shopResult(A,occasions);
}
/* the season most of the horizon's days are in */
function mainSeason(T,weeks){const seasons={};for(const k of horizonKeys(T,weeks)){const s=dayClimate(keyDate2(k)).season;seasons[s]=(seasons[s]||0)+1}
  return (Object.entries(seasons).sort((a,b)=>b[1]-a[1])[0]||['mild'])[0]}
/* the plan as it is, the candidates ranked, and what every step shares: the counters, the progress tick and the sections so far */
function shopStart(list,T,weeks,progress){
  const L=shopList(list),skip=new Set([...(settings.shopSkip||[]),...shopShelved(list)]);
  const base=evalPlan(L,T,weeks),season=mainSeason(T,weeks);
  const B=compatBase(L,season),C=clothesCandidates(B);
  const ranked={};for(const cat of CLOTHES)ranked[cat]=rankClothes(L,B,C,cat,base,skip);
  const small=smallCandidates(L,B,base,skip);
  const total=CLOTHES.reduce((a,c)=>a+Math.min(ranked[c].top.length,SHOP_PER_CAT+1),0)+small.length+4;let done=0;
  return {L,T,weeks,skip,base,D:base.days,season,B,ranked,small,checked:C.length+small.length,sims:1,cats:[],
    tick:label=>{progress&&progress(Math.min(done++,total-1),Math.max(total,done),label)},
    nmOf:id=>{const i=L.find(x=>x.id===id);return i?nm(i):''},
    inRot:t=>L.filter(i=>i.type===t&&inRotation(i)),
    idleOf:t=>base.idle.filter(id=>L.find(i=>i.id===id).type===t)};
}
/* one idea as the sheet shows it */
const shopRec=(L,c,f,x)=>({key:shopKey(c.items[0]),type:c.items[0].type,name:prettyCols(shopName(c.items[0])+(c.items[1]?' + '+shopName(c.items[1]):'')),detail:prettyCols(shopDetail(c.items[0],L)),items:c.items,
  worn:f.worn,ownAvg:f.ownAvg==null?null:Math.round(f.ownAvg),samples:f.samples,...x,why:x.why.map(prettyCols)});

/* ---- suits, blazers, trousers, shirts, ties ---- */
const CLOTHES_TITLES={suit:'Suits',blazer:'Blazers',pants:'Pants',shirt:'Shirts',tie:'Ties'};
/* sections the days never call for (besides the types the dress code leaves out) */
const CLOTHES_UNUSED={blazer:B=>!B.blazerDays&&B.by('suit').length,pants:B=>!B.noJ&&(!B.blazerDays||!B.by('blazer').length)};
/* one clothing section: its best candidates simulated until SHOP_PER_CAT are kept (at most SHOP_PER_CAT+4 tried) */
function clothesSection(A,cat){const {base,D,B}=A,R=A.ranked[cat],idle=A.idleOf(cat),per=R.own.length?R.own.reduce((a,i)=>a+(base.use[i.id]||0),0)/R.own.length:0;
  // enough of them already: two or more never come up, or each comes up less than once in five weeks
  const covered=idle.length>=2||(R.own.length>1&&per<D/25);
  if(dressOut(cat)||(CLOTHES_UNUSED[cat]&&CLOTHES_UNUSED[cat](B)))return null;   // ties, or suits and blazers, the dress code leaves out
  const recs=[];let tried=0;for(const x of R.top){if(recs.length>=SHOP_PER_CAT||tried++>=SHOP_PER_CAT+3)break;const r=clothesRec(A,cat,R,x,covered);if(r)recs.push(r)}
  const note=clothesNote(A,cat,R,idle,covered,per);
  return {key:cat,title:CLOTHES_TITLES[cat],own:ownMix(cat,R),notes:[note],recs};
}
/* one clothing candidate simulated: the idea with its reasons, or null when it isn't worth buying */
function clothesRec(A,cat,R,x,covered){const {L,T,weeks,base,D,B}=A;
  A.tick(CLOTHES_TITLES[cat]);const f=simFacts(L,T,weeks,base,x.c.items);A.sims++;
  const fix=f.dProb>=1||f.dRest>=2;
  // not worth buying if the planner would hardly wear it, or its outfits would be worse than the usual ones
  const odd=cat==='blazer'||(cat==='pants'&&!B.noJ),usual=cat==='suit'?base.avgSuit:odd?base.avgOdd:base.avg,edge=f.ownAvg==null?0:f.ownAvg-(usual||base.avg);
  if(!fix&&!x.staple&&(f.worn<2||edge<-1.5))return null;
  const why=fix?fixWhy(f):[];
  why.push(clothesGap(cat,R,x),clothesFit(A,cat,x,f));
  if(x.idle.length)why.push(`Pairs with ${x.idle.length===1?'a piece':plural(x.idle.length,'piece')} you own that ${x.idle.length===1?"isn't":"aren't"} planned at all in the next ${Math.round(weeks/4.33)} months: ${listAnd(x.idle.slice(0,3).map(A.nmOf))}${x.idle.length>3?' and more':''}.`);
  why.push(`Planned on ${f.worn} of the next ${D} workdays${f.ownAvg!=null?`; those outfits score ${Math.round(f.ownAvg)} on average (your ${cat==='suit'?'suit days':odd?'blazer days':'outfits'} now: ${Math.round(usual||base.avg)})`:''}.`);
  const tier=fix?'fix':x.staple?'gap':covered?'optional':x.newG||x.newCell?'variety':'optional';
  return shopRec(L,x.c,f,{tier,why,rank:fix?8*Math.max(0,f.dProb)+6*Math.max(0,f.dRest):x.score+4*Math.max(-3,Math.min(3,edge))});
}
/* the gap a clothing candidate fills: a staple, a new color, a new pattern in a color, or more of the same */
function clothesGap(cat,R,x){const W=TYPE_WORD[cat],gl=groupLabel(cat,x.g),cn=CLASS_NAMES[x.cl],n=R.gc[x.g]||0;
  if(x.staple){const f=pcol(x.it),same=R.own.filter(o=>pcol(o)===f),fn=colName(f);
    return `A staple you don't have: ${same.length?`your ${same.length===1?'one':same.length} ${fn} ${W[same.length===1?0:1]} ${same.length===1&&cat!=='pants'?'is':'are'} ${listAnd(same.map(o=>CLASS_NAMES[shopClass(o)]))}`:`no ${fn} ${W[0]}`}.`}
  if(x.newG)return `A color you don't have: no ${gl} ${W[1]} now.`;
  if(x.newCell)return `You have ${several(n,cat)} in ${gl}, none ${cn}.`;
  return `You have ${several(R.cell[x.g+':'+x.cl],cat)} like it; another spreads the wear.`}
/* what a clothing candidate goes with: jackets, shirts, ties, pants (and for a suit, the shoes its sample outfits wear) */
function clothesFit(A,cat,x,f){const {B}=A,k=x.k,nJ=B.jackets.length,nS=B.by('shirt').length,nT=B.by('tie').length,nP=B.by('pants').length,ties=wearsTie()?` and ${k.Ti.length} of your ${plural(nT,'tie')}`:'';
  if(B.noJ&&cat==='tie')return `Works with ${k.Pt.length} of your ${several(nP,'pants')} and ${k.Sh.length} of your ${plural(nS,'shirt')}.`;
  if(B.noJ&&cat==='shirt')return `Works with ${k.Pt.length} of your ${several(nP,'pants')}${ties}.`;
  if(B.noJ&&cat==='pants')return `Dresses well with ${k.Sh.length} of your ${plural(nS,'shirt')}${ties}.`;
  if(cat==='tie')return `Works with ${k.J.length} of your ${plural(nJ,'jacket')} and ${k.Sh.length} of your ${plural(nS,'shirt')}.`;
  if(cat==='shirt')return `Works with ${k.J.length} of your ${plural(nJ,'jacket')}${wearsTie()?` and ${k.Ti.length} of your ${plural(nT,'tie')}`:''}.`;
  if(cat==='pants')return `Pairs with ${listAnd(k.J.map(A.nmOf))}.`;
  const it=x.c.items[0],wantS=SH[pcol(it)]||['black','brown'],sampShoe=(f.samples||[]).map(s=>s.ids&&s.ids.shoes&&A.inRot('shoes').find(i=>i.id===s.ids.shoes)).find(Boolean),   // the pair its sample outfits wear (it named another, audit 2026-11-14)
    shoe=cat==='suit'?sampShoe||wantS.map(w=>A.inRot('shoes').find(s=>pcol(s)===w&&shoeSuits(it,it,s))).find(Boolean):null;
  return `Dresses well with ${k.Sh.length} of your ${plural(nS,'shirt')}${wearsTie()?` and ${k.Ti.length} of your ${plural(nT,'tie')}`:''}`+(cat==='blazer'&&k.Pt.length?`; pants: ${listAnd(k.Pt.map(A.nmOf))}`:'')
    +(cat==='suit'?(shoe?`; shoes: your ${nm(shoe)}`:`; it needs ${wantS[0]} shoes, which you don't have`):'')+'.'}
/* a clothing section's note: none owned, some never planned, each seldom planned, or how often each is planned */
function clothesNote(A,cat,R,idle,covered,per){const {D,weeks}=A,W=TYPE_WORD[cat];
  return !R.own.length?`You have no ${W[1]} in rotation.`:idle.length>=2?`${idle.length} of your ${several(R.own.length,cat)} ${idle.length===1?"isn't":"aren't"} planned at all in the next ${Math.round(weeks/4.33)} months, so nothing here is needed.`
    :covered?`Each of your ${several(R.own.length,cat)} is planned only about ${Math.round(per)===1?'once':Math.round(per)+' times'} in the next ${Math.round(weeks/4.33)} months, so nothing here is needed.`
    :`Each is planned about ${Math.round(per)===1?'once':Math.round(per)+' times'} in the next ${D} workdays.`}

/* ---- shoes and belts, socks, accessories and coats: simulate each ---- */
function smallSections(A){const {L,B,base}=A;
  const SM={shoes:{key:'shoes',title:'Shoes and belts',notes:shoeNotes(L,B,base),recs:[]},extra:{key:'extra',title:'Socks, accessories and coats',notes:[],recs:[]}};
  {const sh=A.inRot('shoes'),gc={},cc={};for(const s of sh){gc[shopGroup(s)]=(gc[shopGroup(s)]||0)+1;cc[shopClass(s)]=(cc[shopClass(s)]||0)+1}SM.shoes.own=ownMix('shoes',{own:sh,gc,cc})}
  for(const c of A.small){const t=c.items[0].type,r=smallRec(A,c);if(r)SM[t==='shoes'||t==='belt'?'shoes':'extra'].recs.push(r)}
  return [SM.shoes,SM.extra];
}
/* the kind of small candidate: a pair of shoes, a belt for shoes that have none, a patterned pair of socks, or an accessory or coat */
const smallKind=c=>{const t=c.items[0].type;return t==='shoes'?shoeIdea:t==='belt'&&c.forShoes?beltIdea:c.sockIdea?sockIdeaRec:accessoryIdea};
/* one small candidate simulated: the idea with its reasons, or null when it isn't worth buying */
function smallRec(A,c){const it=c.items[0],t=it.type;
  A.tick(t==='shoes'||t==='belt'?'Shoes':'Accessories');const f=simFacts(A.L,A.T,A.weeks,A.base,c.items);A.sims++;
  const fix=f.dProb>=1,why=fix?fixWhy(f):[],tr=smallKind(c)(A,c,f,fix,why);
  return tr&&shopRec(A.L,c,f,{tier:tr.tier,why,rank:tr.rank});
}
const shoeNeed=f=>8*Math.max(0,f.dProb)+Math.max(0,f.dFirst)+2*Math.max(0,f.dB2B);
const shoeTier=(A,c,f,fix,need)=>({tier:fix?'fix':need>=Math.max(6,A.D*.06)?'better':'optional',rank:fix?8*f.dProb:need+(c.newFinish?1:0)});
/* a pair of shoes: kept when it fixes days, or is worn often enough and helps, or is a first finish (suede for blazer days) */
function shoeIdea(A,c,f,fix,why){const {base,D}=A,it=c.items[0],need=shoeNeed(f),g=groupLabel('shoes',shopGroup(it));
  if(!fix&&(f.worn<Math.max(2,D*.05)||need<2)&&!c.newFinish)return null;if(!fix&&f.worn<2)return null;
  if(c.newFinish)why.push(`Your first ${CLASS_NAMES[finish(it.leather)]} pair: a more relaxed shoe for blazer days.`);
  else{const mine=A.inRot('shoes').filter(s=>shopGroup(s)===shopGroup(it)),u=mine.reduce((a,s)=>a+(base.use[s.id]||0),0);
    // "lets each rest" only when the pairs of that color are worn a lot: it was said of an oxblood pair planned once in 125 days (W2-17-09)
    if(!mine.length)why.push(`A color you don't have: no ${g} shoes now.`);
    else if(u>=D/4)why.push(`A second ${g} pair lets each rest between wears.`);
    else why.push(`Your ${g} ${mine.length===1?'pair is':'pairs are'} planned on ${u} of the next ${D} workdays; this one would be planned on ${f.worn}.`)}
  if(f.dFirst>0)why.push(`The first-choice shoe color on ${plural(f.dFirst,'more day')} (now ${base.first} of ${D}).`);
  if(f.dB2B>0)why.push(base.b2b-f.dB2B<=0?`No pair is worn two days running (${plural(base.b2b,'time')} now).`:`A pair is worn two days running ${plural(f.dB2B,'time')} less often.`);
  if(c.items[1])why.push('It needs its own belt: none of yours matches it.');
  why.push(`Planned on ${f.worn} of the next ${D} workdays.`);
  return shoeTier(A,c,f,fix,need);
}
/* a belt for shoes none of the owner's belts matches */
function beltIdea(A,c,f,fix,why){const {base,D}=A,need=shoeNeed(f);
  if(!fix&&need<2)return null;why.push(`Lets you wear your ${c.forShoes}: none of your belts matches them${base.use[c.forId]?'':', so they are never planned'}.`);
  if(f.dFirst>0)why.push(`The first-choice shoe color on ${plural(f.dFirst,'more day')} (now ${base.first} of ${D}).`);if(f.dB2B>0)why.push(`A pair of shoes is worn two days running ${plural(f.dB2B,'time')} less often.`);
  why.push(`Planned on ${f.worn} of the next ${D} workdays.`);
  return shoeTier(A,c,f,fix,need);
}
/* a patterned pair of socks: an idea when the plan would wear it often enough, never a fix */
function sockIdeaRec(A,c,f,fix,why){const {D}=A,it=c.items[0];
  if(f.worn<Math.max(2,D*.03)||f.pts<0)return null;
  why.push(`For your ${c.forPants} days: its ${colName(it.secondaryColor).toLowerCase()} ${patOf(it)==='argyle'?'diamonds pick':'stripes pick'} up your ${c.forTie.toLowerCase()} ties.`,`Planned on ${f.worn} of the next ${D} workdays.`);
  return {tier:'variety',rank:f.worn};
}
/* socks for pants that have none, a tie clip, cufflinks, a coat: kept when it fixes days or wins back enough points */
function accessoryIdea(A,c,f,fix,why){const {base,D}=A,t=c.items[0].type,days=t==='socks'?(base.marked.Socks||0)-(f.marked.Socks||0):t==='tieclip'||t==='belt'?(base.marked.Metals||0)-(f.marked.Metals||0):0;
  if(!fix&&f.pts<Math.max(4,D*.04))return null;
  if(t==='socks')why.push(`Matches your ${c.forFam} pants: your socks are marked down there on ${plural(days,'day')} now.`);
  else if(t==='tieclip')why.push(`Matches your watch and belt buckles: the metals are marked down on ${plural(days,'day')} now.`);
  if(!fix||f.worn)why.push(`Planned on ${f.worn} of the next ${D} workdays.`);
  return {tier:fix?'fix':'better',rank:fix?8*f.dProb:f.pts};
}
/* a small section's ideas in order, one per key (one idea per shoe colour and finish), at most SHOP_PER_CAT */
function trimSmall(s){s.recs.sort((a,b)=>TIER_ORDER[a.tier]-TIER_ORDER[b.tier]||b.rank-a.rank);
  const seen=new Set();s.recs=s.recs.filter(r=>!seen.has(r.key)&&seen.add(r.key)).slice(0,SHOP_PER_CAT);
  if(s.key==='extra'&&!s.recs.length)s.notes.push(`Socks, ${wearsTie()?'tie clip, ':''}cufflinks and coats: nothing would improve an outfit in the plan.`);
  return s}

/* ---- the whole list ---- */
const NOT_ALONE=['overcoat','raincoat','cufflinks','belt'];
/* two purchases that fix the same days are not both needed: keep the best, then re-check the rest as if it had been bought */
function dropOverlaps(A){const {cats,T,weeks}=A,catOf=r=>cats.find(c=>c.recs.includes(r)),notFix=w=>!/^(Fixes|Gives your jackets)/.test(w);
  let fixes=cats.flatMap(c=>c.recs.filter(r=>r.tier==='fix')).sort((a,b)=>b.rank-a.rank),cur=A.L,b2=A.base;
  for(let round=0;round<4&&fixes.length>1;round++){const [pick,...restF]=fixes;cur=[...cur,...pick.items];b2=evalPlan(cur,T,weeks);A.sims++;fixes=[];
    for(const r of restF){A.tick('Checking overlaps');const f=simFacts(cur,T,weeks,b2,r.items);A.sims++;
      if(f.dProb>=1||f.dRest>=2){r.rank=8*Math.max(0,f.dProb)+6*Math.max(0,f.dRest);r.why=[...fixWhy(f).map(prettyCols),...r.why.filter(notFix)];fixes.push(r)}
      else if(catOf(r)===catOf(pick)&&!NOT_ALONE.includes(r.type))r.dup=true;   // one or the other: both stay in their section, one is a top pick
      else{r.tier=NOT_ALONE.includes(r.type)?'drop':'optional';r.why=[`Not needed once you have the ${pick.name}: it fixes the same days.`,...r.why.filter(notFix)]}}
    fixes.sort((a,b)=>b.rank-a.rank)}
  for(const c of cats)c.recs=c.recs.filter(r=>r.tier!=='drop');
}
/* a section's ideas by tier then rank, and its verdict */
function setVerdict(c){c.recs.sort((a,b)=>TIER_ORDER[a.tier]-TIER_ORDER[b.tier]||b.rank-a.rank);
  c.verdict=c.recs.some(r=>r.tier==='fix')?'needed':c.recs.some(r=>r.tier!=='optional')?'worth':'covered'}
/* the top picks take turns between categories within a tier, so five ties don't crowd out the suit */
function topPicks(cats){const top=cats.flatMap(c=>c.recs.filter(r=>r.tier!=='optional'&&!r.dup).map(r=>({cat:c.key,key:r.key,tier:r.tier,rank:r.rank})))
    .sort((a,b)=>TIER_ORDER[a.tier]-TIER_ORDER[b.tier]||b.rank-a.rank);
  const picks=[],per={};for(const t of ['fix','better','gap','variety']){const pool=top.filter(x=>x.tier===t);while(pool.length){const seen=new Set();for(let i=0;i<pool.length;)if(seen.has(pool[i].cat))i++;else{const x=pool.splice(i,1)[0];seen.add(x.cat);
    if((per[x.cat]=(per[x.cat]||0)+1)<=(x.cat==='extra'?3:2))picks.push(x)}}}
  return picks.slice(0,SHOP_TOP).map(({cat,key})=>({cat,key}))}
/* the answer: the plan as it is, the sections, the top picks and the occasions */
function shopResult(A,occasions){const {L,base,D,weeks}=A;
  return {v:2,weeks,months:Math.round(weeks/4.33),season:A.season,checked:A.checked,sims:A.sims,
    base:{days:D,avg:base.avg,problems:base.problems,rest:base.rest,looks:base.looks,b2b:base.b2b,
      idle:base.idle.map(id=>{const i=L.find(x=>x.id===id);return {id,type:i.type,name:prettyCols(nm(i))}}),
      marked:Object.entries(base.marked).sort((a,b)=>b[1]-a[1]).map(([l,n])=>[l,n])},
    cats:A.cats,top:topPicks(A.cats),occasions,hidden:[...A.skip]};
}
const TIER_ORDER={fix:0,better:1,gap:2,variety:3,optional:4,drop:5};

/* shoes, belts, socks, tie clip, cufflinks, coats worth simulating */
function smallCandidates(L,B,base,skip){
  let n=0;const C=[],by=B.by,mk=(its,x)=>{const c={cat:its[0].type,items:its.map(i=>({id:'cand-s'+(n++),pattern:'solid',added:0,...i})),...x};if(!skip.has(shopKey(c.items[0])))C.push(c)};
  const metal=(by('watch')[0]||{}).metal||'silver',fin=i=>finish(i.leather);
  const beltFor=(c,l)=>by('belt').some(b=>beltFit({primaryColor:c,leather:l},b)!==null)?[]:[{type:'belt',primaryColor:c,leather:l==='suede'?'suede':'calf',metal}];
  const cols=COLS_BY.shoes.p,blazerDays=B.blazerDays&&by('blazer').length;
  // (where the owner's pair only lacks a belt, the belt is the answer, not another pair)
  const unbelted=(c,l)=>by('shoes').some(s=>leatherGroup(planCol(s))===leatherGroup(c)&&(fin(s)==='suede')===(l==='suede')&&fin(s)!=='patent'&&!by('belt').some(b=>beltFit(s,b)!==null));
  for(const c of ['black','brown','tan','oxblood'])if(cols.includes(c)&&!unbelted(c,'calf'))mk([{type:'shoes',primaryColor:c,leather:'calf'},...beltFor(c,'calf')]);
  if(blazerDays)for(const c of ['brown','tan'])if(cols.includes(c)&&!unbelted(c,'suede'))mk([{type:'shoes',primaryColor:c,leather:'suede'},...beltFor(c,'suede')],{newFinish:!by('shoes').some(s=>fin(s)==='suede')});
  // a belt for shoes that have none
  const seenB=new Set();for(const s of by('shoes')){const k=leatherGroup(planCol(s))+fin(s);if(seenB.has(k)||fin(s)==='patent'||by('belt').some(b=>beltFit(s,b)!==null))continue;seenB.add(k);
    mk([{type:'belt',primaryColor:COLS_BY.belt.p.includes(primaryCol(s))?primaryCol(s):leatherGroup(planCol(s)),leather:fin(s)==='suede'?'suede':'calf',metal}],{forShoes:nm(s),forId:s.id})}
  // socks for trousers that have no matching pair
  const have=new Set(by('socks').map(pcol)),fams=new Set([...by('suit'),...(B.blazerDays||!wearsJacket()?by('pants'):[])].map(pcol));
  for(const f of fams){if(have.has(f))continue;const c=COLS_BY.socks.p.find(x=>fam(x)===f&&!CUSTOM_COL[x]);if(c)mk([{type:'socks',primaryColor:c}],{forFam:colName(f)})}
  // a patterned pair (2026-11-17, the owner: "yes, when it fits"): with chinos or jeans in rotation and no bold pair owned, an argyle and a
  // striped pair on the casual pants' colour whose pattern picks up the two colours his ties have most; ranked by how often the plan
  // would wear it (an idea, never a fix: sockIdea in runAnalysis)
  {const casual=by('pants').filter(p=>['chinos','jeans'].includes(trouserKind(p)));
    if(casual.length&&by('tie').length&&!by('socks').some(s=>sockBold(s))){
      const n={},quiet=['white','black','grey','charcoal','silver','cream'];for(const t of by('tie'))for(const f of new Set(colsOf(t)))if(!quiet.includes(f))n[f]=(n[f]||0)+1;
      const tf=Object.entries(n).sort((a,b)=>b[1]-a[1]||(a[0]<b[0]?-1:1)).map(([f])=>f).slice(0,2);
      const pf={};for(const p of casual)pf[planCol(p)]=(pf[planCol(p)]||0)+1;const gc=Object.entries(pf).sort((a,b)=>b[1]-a[1])[0][0];   // (the pants' own colour when socks come in it: khaki on khaki chinos)
      const ground=COLS_BY.socks.p.includes(gc)&&!CUSTOM_COL[gc]?gc:COLS_BY.socks.p.find(x=>fam(x)===fam(gc)&&!CUSTOM_COL[x])||'navy';
      tf.forEach((f,k)=>{const acc=COLS_BY.socks.a.find(x=>fam(x)===f&&!CUSTOM_COL[x]&&fam(x)!==fam(ground));
        if(acc)mk([{type:'socks',primaryColor:ground,pattern:k?'stripe':'argyle',secondaryColor:acc,toeColor:'none'}],{sockIdea:true,forTie:colName(f),forPants:TROUSER_KINDS.find(([x])=>x===trouserKind(casual[0]))?trouserKind(casual[0]):'chinos'})})}}
  const clips=by('tieclip');if(wearsTie()&&!clips.some(c=>metalOf(c)===metal)&&metal!=='other')mk([{type:'tieclip',primaryColor:metal==='gold'?'gold':'silver'}]);
  if(!by('cufflinks').length&&by('shirt').some(s=>s.cuff==='french'))mk([{type:'cufflinks',primaryColor:metal==='gold'?'gold':'silver',metal}]);
  if(!by('overcoat').length&&(base.kinds['cold with no overcoat']||base.kinds['rain with no raincoat']))mk([{type:'overcoat',primaryColor:'charcoal'}]);
  if(!by('raincoat').length&&(base.kinds['rain with no raincoat']||base.kinds['cold with no overcoat']))mk([{type:'raincoat',primaryColor:'tan'}]);
  return C;
}
/* the shoe situation in words: what the plan leans on */
function shoeNotes(L,B,base){
  const sh=B.by('shoes'),D=base.days,out=[];if(!sh.length)return ['You have no shoes in rotation.'];
  out.push(sh.map(s=>`${nm(s).replace(/ shoes$/,'')} ${base.use[s.id]||0}`).join(', ')+` of the next ${D} workdays.`);
  const w=Object.entries(base.want).sort((a,b)=>b[1].want-a[1].want)[0];
  if(w){const [g,x]=w,n=sh.filter(s=>pcol(s)===g).length;
    out.push(n?`${colName(g).replace(/^./,c=>c.toUpperCase())} is the first-choice color on ${x.want} of those days; your ${n===1?'one pair':n+' pairs'} can take ${x.got} of them${x.want-x.got>0?' (a pair rests a day between wears)':''}.`
      :`${colName(g).replace(/^./,c=>c.toUpperCase())} is the first-choice color on ${x.want} of those days, and you have none.`)}
  if(base.b2b)out.push(`A pair is worn two days running ${plural(base.b2b,'time')}.`);
  const fins=new Set(sh.map(s=>finish(s.leather)));if(fins.size===1&&sh.length>1)out.push(`All ${sh.length} pairs are ${CLASS_NAMES[[...fins][0]]}.`);
  return out.map(prettyCols);
}
/* one formal day, one wedding, one funeral and one day without a jacket, dressed from the wardrobe: what is missing? */
function occasionCheck(L,season){
  const keep=items;setWardrobe({items:L});
  try{const by=t=>L.filter(i=>i.type===t&&inRotation(i)).sort((a,b)=>a.id<b.id?-1:1),n=di(todayDate())+30,out=[];
    for(const [occ,label] of OCCASIONS){const casual=occ==='casual';
      const o=outfit(!casual,n,by,{},null,{formal:occ==='formal',occ:occ==='formal'?null:occ,clim:{season,rain:false,cold:false},hasLinks:by('cufflinks').length>0,prev:[]});
      // (the metals point once: the planner's note says it already, W2-17-09; "Ready" only when the occasion's own check is full, not
      // "Ready · 95" over "Smooth leather shoes suit a wedding")
      const r=rateOutfit(o),metalNote=o.notes.some(t=>/different metals/.test(t)),own=r.checks.find(c=>c.label===({formal:'Formality',wedding:'Wedding',funeral:'Funeral'})[occ]);
      const r2=r.checks.filter(c=>c.pts<c.max&&c.why&&!(metalNote&&c.label==='Metals'));
      const gaps=[...o.notes,...r2.map(c=>c.why.replace(/^./,x=>x.toUpperCase())+'.')];
      out.push({occ,label,score:r.score,ready:r.score>=90&&!o.notes.length&&!(own&&own.pts<own.max),pieces:[o.top,o.suitDay?null:o.bot,o.shirt,o.tie,o.shoes].filter(Boolean).map(i=>prettyCols(nm(i))),gaps:[...new Set(gaps)].map(prettyCols)})}
    return out}
  finally{setWardrobe({items:keep})}
}
/* the tests' access point (tests/hook.js): the names only the tests use; the app never reads HOOK */
globalThis.HOOK={__proto__:globalThis.HOOK||null,evalPlan,occasionCheck,shopList,shopShelved,horizonKeys,runAnalysis};
export {horizonKeys,shopList,evalPlan,CLASS_NAMES,groupLabel,TYPE_WORD,shopShelved,runAnalysis,occasionCheck};
