/* Daily Wardrobe: the score dials (Harmony, Texture, Freshness, Variety, Occasion, Interest) and dialLook, the look the rank and the
   planner read; moved from planner.js unchanged (R2d, 2026-11-30), which imports and re-exports its names */
import {CASUAL_TOPS,COLORS,CUSTOM_COL,LUM,TYPES,camoPants,colName,colOf,dE00,hexRgb,itemName,itemSeason,items,nameIso,patName,patOf,planCol,pw,rgbLab,seasonFit,sentence,shoeStyle,typeWord} from './core.js';
import {pcol,SH,HARM,colsOf,darkShirt,darkUnderLight,tieLum,shirtScore,pairScore,patInfo,patsOf,formalTop,sockEcho,sockScore,sockBold,leatherGroup,finish,metalOf,metalSame,psWhite,psSameTie,psEcho,beltFit,shoeFormality,jacketGroup,shirtGroup,tieGroup,PAIR_DAYS,shirtLook,tieLook,shoeSuits,colRun,TIE_ON_SHIRT,isCamo,formalShirt,formalTie,OCC,SHOE_FIT,shoeCtx,shoeClash,favPair,shirtJacketHard,tieShirtHard,blackOnBlack,oneColor,occTop,spokenCol} from './planner-rules.js';
/* ---- the score dials (2026-11-17, the owner's approved design: C:\code\audit-2026-11-13\score-ideas\score-dials.html) ----
   Today's score card reads an outfit on five dials, 0-100 each: Harmony (the colors together), Texture (cloth surfaces and pattern
   scales), Freshness (each piece's rest against how often its type comes round), Variety (the look against the last PAIR_DAYS workdays)
   and Occasion (the right polish for the day). rateOutfit's pass/fail checks were nearly always 99-100 on a planned day (the planner
   optimizes them); the dials read continuous values (lightness gaps, rest ratios) instead. Display only: the planner never reads them.
   Each returns {v, why}: the value and one sentence. A broken rule (a hard check of rateOutfit) rings the dial it belongs to
   (DIAL_OF_CHECK). dialLook (Harmony + Texture + Occasion) ranks the outfits a day allows (rankLooks, run in analysis-worker.js) */
const dLin=(x,a,b)=>Math.max(0,Math.min(1,(x-a)/(b-a)));
const DIAL_KEYS=['h','t','f','v','o','i'],DIAL_NAMES={h:'Harmony',t:'Texture',f:'Freshness',v:'Variety',o:'Occasion',i:'Interest'};
const DIAL_OF_CHECK={'Complete outfit':'o',Shirt:'h','Tie and shirt':'h','Tie and jacket':'h',Patterns:'t',Pants:'h',Shoes:'o',Belt:'o','Leather formality':'o',Socks:'h','Overall harmony':'h',Weather:'o',Variety:'v','Shirt and pants':'h'};
/* the rules: rateOutfit's checks that can be broken, as the card names them ('Complete outfit' always counts; the others when the check applies) */
const DIAL_RULES=[['Complete outfit','Complete outfit'],['Shirt','Shirt lighter than the jacket'],['Tie and shirt','Tie stands out from the shirt'],['Tie and jacket','Not a black tie on a black suit'],
  ['Patterns','No clashing patterns'],['Pants','Pants unlike the jacket'],['Shoes','Shoes suit the pants'],['Belt','Belt matches the shoes'],['Leather formality','No patent leather by day'],
  ['Socks','Socks not lighter than the pants'],['Overall harmony','Not all one color'],['Weather','Clothes suit the season']];
const dCol=i=>i?colName(spokenCol(i)):'';
const dJacket=o=>o.top&&o.top.type==='suit'?'suit':'jacket';
const dPiece=(i,o)=>!i?'':i===o.top?dJacket(o):i.type==='pants'||(o.bot===i&&i.type==='suit')?'pants':i.type==='tie'?'tie':i.type==='shirt'?'shirt':(TYPES[i.type]||i.type).toLowerCase();
/* a piece as the card names it: its color and kind, "navy suit" (w: the kind's word, else dPiece). When another piece of its type would
   read the same (D1-5-05: "the navy suit" with a plain navy suit and a navy pinstripe owned, one white shirt "the white shirt" beside two
   others), it is told apart by what differs from all of those: its pattern ("navy pinstripe suit", "plain navy suit"), its shade ("darker
   navy suit"), its brand or its name ("navy suit “Interview”"); with nothing that differs, the short form */
function dWho(i,o,w){const c=dCol(i),k=w||dPiece(i,o),base=`${c} ${k}`;if(!i)return base;
  const same=items.filter(x=>x&&x.type===i.type&&x.id!==i.id&&dCol(x)===c);if(!same.length)return base;
  const pat=x=>x.pattern||'solid',p=pat(i);if(p!=='other'&&same.every(x=>pat(x)!==p))return p==='solid'?`plain ${base}`:`${c} ${patName(p)} ${k}`;
  const sh=x=>+x.shade||0,s=sh(i),many=same.length>1;if(same.every(x=>sh(x)>s))return `${many?'darkest':'darker'} ${base}`;if(same.every(x=>sh(x)<s))return `${many?'lightest':'lighter'} ${base}`;
  const br=x=>String(x.brand||'').trim(),b=br(i);if(b&&same.every(x=>br(x).toLowerCase()!==b.toLowerCase()))return `${b} ${base}`;
  const n=itemName(i);if(n&&same.every(x=>itemName(x)!==n))return `${base} “${nameIso(n)}”`;
  return base}
/* how much an item's surface catches the light (0 smooth worsted, poplin or silk; 1 a knit or grenadine tie, tweed): its weave pattern or
   its material, whichever is rougher. Items with no material count as smooth */
const SURF_PAT={knit:1,tweed:1,woven:.7,'royal-oxford':.55,oxford:.5,textured:.5,'fine-texture':.4,chambray:.4,'end-on-end':.4,herringbone:.45,birdseye:.4,nailhead:.4,sharkskin:.35,dobby:.35,pinpoint:.3,twill:.2};
const SURF_MAT={tweed:1,corduroy:.9,seersucker:.8,velvet:.8,flannel:.7,linen:.7,'linen blend':.6,denim:.6,'stretch denim':.6,hopsack:.5,'camel hair':.5,moleskin:.5,cashmere:.35,'mohair blend':.35,'tropical wool':.15};
const SURF_TIE={grenadine:1,wool:.8,'wool blend':.7,cashmere:.8,linen:.8,cotton:.5,shantung:.6};
const surfOf=i=>{if(!i)return 0;const m=String(i.material||'').toLowerCase().trim();return Math.max(SURF_PAT[patOf(i)]||0,(i.type==='tie'&&SURF_TIE[m])||SURF_MAT[m]||0)};
const surfWord=i=>{const m=String(i.material||'').toLowerCase().trim(),p=patOf(i);return (i.type==='tie'&&SURF_TIE[m])||SURF_MAT[m]?m:SURF_PAT[p]?patName(p):''};
/* Harmony: shirt against the jacket, tie against shirt and jacket, and the rest (pants, pocket square, socks, metals, how many colors).
   core: leave out the pieces the rank doesn't choose (pocket square, socks, tie clip) */
/* calibration: a dial's raw share is stretched down from the top (100 - (100 - raw) * k), so a planned month on a realistic wardrobe spreads
   over about 40-100 instead of 80-100 (measured on tests/run.js's realistic and awkward wardrobes, November 2026: DIAL_K) */
const DIAL_K={h:2,o:1.8,f:1.4};
const dStretch=(raw,k)=>Math.round(Math.max(0,Math.min(100,100-(100-raw)*k)));
/* a dial's parts: [weight, 0-1, good words, weak words] (the words are functions, made only for the card, never in a rank run: fast);
   its value and its reasons (the weakest part under .6, else the strongest) */
function dialSum(P,k,fast){if(!P.length)return {v:0,why:''};let W=0,S=0;for(const p of P){W+=p[0];S+=p[0]*p[1]}const v=dStretch(100*S/W,k);if(fast)return {v};
  let lo=P[0],hi=P[0];for(const p of P){if(p[1]<lo[1])lo=p;if(p[0]*p[1]>hi[0]*hi[1])hi=p}
  const weak=lo[1]<.6?lo[3]():'',good=hi[2]();return {v,why:sentence((weak||good)+'.'),good:sentence(good),weak}}
function dialHarmony(o,core){const {top,shirt,tie}=o,bot=o.suitDay?null:o.bot,P=[],jw=top&&dJacket(o);
  // the uniform blouse over a T-shirt is the uniform (2026-11-17): no "sits close to the jacket"; with camouflage pants it is all one look
  if(shirt&&top&&top.type==='blouse'){const u=CASUAL_TOPS.includes(shirt.type)&&camoPants(bot);P.push([25,u?1:.4,()=>'the T-shirt, uniform blouse and camouflage pants are one uniform',()=>CASUAL_TOPS.includes(shirt.type)?'the uniform blouse goes with camouflage pants':'the uniform blouse goes over a T-shirt'])}
  else if(shirt&&top){const dk=darkUnderLight(top,shirt),g=dk?dLin(LUM(top)-LUM(shirt),20,110):dLin(LUM(shirt)-LUM(top),0,150);let v=.65*g+.35*dLin(shirtScore(top,shirt),-15,5);
    if(shirtJacketHard(top,shirt))v=Math.min(v,.1);P.push([25,v,()=>`the ${dWho(shirt,o,'shirt')} stands clear of the ${dWho(top,o,jw)}`,()=>`the ${dWho(shirt,o,'shirt')} sits close to the ${dWho(top,o,jw)}`])}
  else if(shirt&&o.bot&&!top){const v=pcol(shirt)===pcol(o.bot)?.1:dLin(Math.abs(LUM(shirt)-LUM(o.bot)),10,120);P.push([25,v,()=>`the ${dWho(shirt,o,'shirt')} stands clear of the ${dWho(o.bot,o,'pants')}`,()=>`the ${dWho(shirt,o,'shirt')} sits close to the ${dWho(o.bot,o,'pants')}`])}
  if(shirt&&tie){const d=darkShirt(shirt)?tieLum(tie)-LUM(shirt):LUM(shirt)-tieLum(tie),raw=planCol(shirt),ts=TIE_ON_SHIRT[raw]||TIE_ON_SHIRT[pcol(shirt)];
    let fit=raw==='white'?.85:darkShirt(shirt)?.7:ts?(ts.includes(pcol(tie))?1:.35):.7;if(raw==='pink'&&['red','pink'].includes(pcol(tie)))fit=.1;
    const c=dLin(d,10,120);let v=.65*c+.35*fit;if(tieShirtHard(shirt,tie))v=Math.min(v,.1);else if(favPair(shirt,tie))v=1;   // (a favorite look's pair: known good, never marked down)
    P.push([25,v,()=>`the ${dWho(tie,o,'tie')} stands out well on the ${dWho(shirt,o,'shirt')}`,()=>c<=fit?`the ${dWho(tie,o,'tie')} is close in lightness to the ${dWho(shirt,o,'shirt')}`:`${dCol(tie)} is an unusual tie color on a ${dCol(shirt)} shirt`])}
  if(tie&&top){const tc=pcol(top),xc=pcol(tie),acc=colsOf(tie).slice(1),echo=acc.length>0&&acc.some(c=>colsOf(shirt).includes(c)||colsOf(top).includes(c));
    const base=xc===tc?(blackOnBlack(top,tie,o.occasion)?0:pw(tie)>0||LUM(tie)<LUM(top)-15?.6:.3):!HARM[tc]?.75:HARM[tc].includes(xc)?1:.4;
    const v=Math.min(1,.6*base+.25*dLin(Math.abs(LUM(tie)-LUM(top)),5,90)+(echo?.25:.1));
    P.push([22,v,()=>echo?`the ${dWho(tie,o,'tie')} picks up a color of the ${xc===tc?'shirt':jw}`:`${dCol(tie)} is a good partner for the ${dWho(top,o,jw)}`,()=>xc===tc?`the ${dWho(tie,o,'tie')} sits close to the ${dWho(top,o,jw)} and fades into it`:`${dCol(tie)} is not a classic partner for a ${dCol(top)} ${jw}`])}
  if(bot&&top&&top.type==='blouse')P.push([12,camoPants(bot)?1:0,()=>'the camouflage pants match the uniform blouse',()=>'the uniform blouse goes with camouflage pants']);
  else if(bot&&top)P.push([12,dLin(pairScore(top,bot),-20,14),()=>`the ${dWho(bot,o,'pants')} suit the ${dWho(top,o,'jacket')}`,()=>`the ${dWho(bot,o,'pants')} are a weak match for the ${dWho(top,o,'jacket')}`]);
  if(!core&&o.pocket&&top){const p=o.pocket,e=psEcho(p,top,shirt,tie);P.push([6,psSameTie(p,tie)?.1:e.hit?1:psWhite(p)?.85:.4,()=>'the pocket square picks up the outfit',()=>'the pocket square picks up no color of the outfit'])}
  // socks: the planner's sockScore (the pants' color, a patterned pair's rules), and a patterned pair's second or third color picking up the
  // shirt, tie or jacket (2026-11-17, with the sock patterns: colsOf(s).slice(1))
  if(!core&&o.socks&&(o.bot||top)){const s=o.socks,acc=colsOf(s).slice(1),echo=acc.length>0&&acc.some(c=>colsOf(shirt).includes(c)||colsOf(tie).includes(c)||colsOf(top).includes(c));
    P.push([5,Math.min(1,dLin(sockScore(o.bot||top,o.shoes,s,sockEcho(shirt,tie),{top,bot:o.bot||top,shirt,tie,formal:!!o.formal,occasion:o.occasion,season:o.clim&&o.clim.season}),-10,10)+(echo?.25:0)),()=>echo?'the socks pick up a color of the outfit':'the socks continue the pants',()=>'the socks don\'t continue the pants'])}
  {const a=o.watch&&metalOf(o.watch),b=o.belt&&metalOf(o.belt),c=!core&&o.clip&&metalOf(o.clip),ms=[a,b,c].filter(Boolean);if(ms.length>=2)P.push([5,ms.every(x=>ms.every(y=>metalSame(x,y)))?1:.3,()=>'the metals agree',()=>'the metals differ'])}
  {const main=[top,bot,shirt,tie].filter(Boolean).map(pcol),n=new Set(main).size;if(main.length)P.push([8,top&&shirt&&tie&&oneColor(top,shirt,tie)?0:n<=3?1:n===4?.8:.4,()=>'the colors are few and clear',()=>'too many colors compete'])}
  return dialSum(P,DIAL_K.h,core)}
/* Texture: how the cloth surfaces differ (a knit tie on smooth worsted high, all smooth low) and how the patterns sit together (two of one
   kind at the same scale low, patternScore's rule); fast: the value only (a rank run) */
function dialTexture(o,fast){const parts=[[o.top,'top'],[o.suitDay?null:o.bot,'bot'],[o.shirt,'shirt'],[o.tie,'tie']].filter(p=>p[0]);if(!parts.length)return {v:0,why:''};
  let hi=null,lo=null,hs=-1,ls=2;for(const [i] of parts){const s=surfOf(i);if(s>hs){hs=s;hi=i}if(s<ls){ls=s;lo=i}}
  let camo=false;const B=[];for(const [i,r] of parts){const p=patInfo(i,r);if(!p)continue;if(p.type==='camo'){if(camo)continue;camo=true}B.push({i,p})}
  // a bold pair of socks (argyle, stripes, dots: sockBold) is one more pattern; the quiet knits (ribbed, birdseye, herringbone…) count as plain
  {const sb=o.socks&&sockBold(o.socks);if(sb)B.push({i:o.socks,p:sb})}
  const n=B.length,a=n&&B[0].p,b=n>1&&B[1].p,pat=n>=3?-40:n===2?(a.type===b.type?(a.scale===b.scale?-30:6):(a.scale===b.scale?16:24)):n===1?18:0;
  const v=Math.round(Math.max(0,Math.min(100,42+40*(hs-ls)+20*hs+pat)));if(fast)return {v};
  const nmP=x=>`${patName(patOf(x.i))} ${dPiece(x.i,o)}`;
  const pw2=n>=3?'Three bold patterns compete.':n===2?(a.type===b.type?(a.scale===b.scale?`The ${nmP(B[0])} and the ${nmP(B[1])} are the same kind of pattern at the same scale: they compete.`:`The ${nmP(B[0])} and the ${nmP(B[1])} share a kind of pattern at different scales.`)
    :`The ${nmP(B[0])} and the ${nmP(B[1])} differ in kind${a.scale===b.scale?'':' and scale'}, so they sit well together.`):n===1?`The ${nmP(B[0])} ${B[0].i.type==='socks'||dPiece(B[0].i,o)==='pants'?'are':'is'} the one pattern, against plain cloth.`:'';
  let why;if(pat<0)why=pw2;else if(hs>=.4&&hs-ls>=.3)why=`The ${surfWord(hi)} ${dPiece(hi,o)} catches the light against the smooth ${dPiece(lo,o)}.`+(pw2?' '+pw2:'');
  else if(!n&&hs<.3)why='Smooth cloth throughout and no pattern: nothing catches the light differently.';else why=pw2+(hs<.3?' A textured tie or shirt would add depth.':'');
  return {v,why:why.trim()}}
/* Occasion: the right polish for the day: the shoes (finish, style, color for the pants), the belt, the tie and jacket (an occasion's own
   rules on a formal day, a wedding or a funeral), and the season of what is worn; fast: the value only */
function dialOccasion(o,fast){const {top,shirt,tie,shoes,belt}=o,legs=o.bot||top,P=[],s=o.clim&&o.clim.season,occ=OCC[o.occasion]?o.occasion:null,formal=!!o.formal||o.occasion==='formal',sd=!!o.suitDay;
  // the uniform (2026-11-17): boots with the uniform blouse and camouflage pants are the uniform's own shoes
  if(shoes&&top&&top.type==='blouse'&&camoPants(o.bot)&&shoeStyle(shoes)==='boot')P.push([20,1,()=>'boots go with the uniform',()=>'']);
  else if(shoes){const st=shoeStyle(shoes),fit=legs?SHOE_FIT[st][shoeCtx(legs)]:0,f=finish(shoes.leather),w=()=>`${dCol(shoes)} ${f==='suede'?'suede ':f==='grain'?'grain ':''}${st==='oxford'?'oxfords':typeWord(shoes)}`;
    P.push([20,dLin(shoeFormality(shoes,sd)+fit,-30,2),()=>`${w()} have the right polish`,()=>`${w()} are a step down for ${sd?'a suit':'the outfit'}`]);
    if(legs){const k=(SH[pcol(legs)]||['black','brown']).indexOf(pcol(shoes));P.push([18,shoeClash(top,shoes)||!shoeSuits(top,legs,shoes)?0:st==='combat'?1:k<0?.4:[1,.85,.7,.55][k]??.5,()=>`${dCol(shoes)} shoes suit the ${dWho(legs,o,sd?'suit':'pants')}`,()=>`${dCol(shoes)} shoes don't suit the ${dWho(legs,o,sd?'suit':'pants')}`])}}
  if(shoes&&belt&&shoeStyle(shoes)!=='sneaker'&&shoeStyle(shoes)!=='combat'){const f=beltFit(shoes,belt);P.push([10,f===null?0:f>0?1:.65,()=>'the belt matches the shoes',()=>`a ${dCol(belt)} belt with ${dCol(shoes)} shoes`])}
  if(tie){const v=formal?dLin(formalTie(tie),-15,3):occ?dLin(OCC[occ].tie(tie),-25,10):dLin(formalTie(tie),-12,3);P.push([14,v,()=>`the ${dWho(tie,o,'tie')} suits the day`,()=>`the ${dWho(tie,o,'tie')} is a touch casual for the day`])}
  if(top){const v=formal?dLin(formalTop(top),-25,30):occ?dLin(occTop(occ,top,s),-30,30):sd?(isCamo(top)?0:Math.max(.85,dLin(formalTop(top),-25,30))):.85;/* (an ordinary suit day: any suit suits it, a dark one fully; only camouflage, the uniform, doesn't; the strict dark-suit scale is for formal days and occasions: the owner, 2026-11-17, "a warm taupe suit isn't formal as a suit?") */P.push([14,v,()=>`the ${dWho(top,o,dJacket(o))} suits the day`,()=>`the ${dWho(top,o,dJacket(o))} is less formal than ${sd?'a suit day':'the day'} wants`])}
  if(shirt&&(formal||occ)){const v=formal?dLin(formalShirt(shirt),-14,10):dLin(OCC[occ].shirt(shirt),-20,10);P.push([10,v,()=>`the ${dWho(shirt,o,'shirt')} suits the day`,()=>`the ${dWho(shirt,o,'shirt')} is not the shirt for the day`])}
  if(s){let f=0,bad=null;for(const i of [top,sd?null:o.bot,shirt,tie]){if(!i)continue;const x=seasonFit(i,s);if(x<f){f=x;bad=i}}
    P.push([16,f<=-15?0:f<0?.65:1,()=>`the cloth suits a ${s} day`,()=>bad?`the ${dWho(bad,o)} is ${itemSeason(bad)}-weather cloth on a ${s} day`:''])}
  const r=dialSum(P,DIAL_K.o,fast);if(fast||!r.why)return r;
  const lead=formal?'A formal day: ':occ==='funeral'?'A funeral: ':occ==='wedding'?'A wedding: ':o.occasion==='casual'?'A day without a jacket: ':'';
  return lead?{...r,why:lead+lowFirstD(r.why)}:r}
const lowFirstD=t=>t?t[0].toLowerCase()+t.slice(1):t;
/* Freshness: each piece's rest (o[slot].rest, days since it was last worn, as the planner counts it, at most 60) against how often its
   type comes round (cyc(type): the calendar days a piece of that type usually waits, from how many are in rotation) */
const FRESH_FULL={shirt:14,tie:14,suit:14,blazer:14,pants:14,shoes:7,other:14};   // calendar days of rest that count as fully fresh
/* day (optional, the outfit's date): a piece at the 60-day cap that was added under 60 days before it was never worn, so its words say
   "not worn yet" rather than claim 60+ days of rest (audit 2026-12-01, D1-4-02); the number is unchanged (full rest, by design) */
const dNew=(i,day)=>!!day&&i.rest>=60&&!!i.added&&(+day-+new Date(i.added))<60*864e5;
const dAnd=l=>l.length>1?l.slice(0,-1).join(', ')+' and '+l[l.length-1]:l.join('');
function dialFreshness(o,cyc,day){const P=[[o.top,30],[o.suitDay?null:o.bot,10],[o.shirt,25],[o.tie,25],[o.shoes,10]].filter(([i])=>i&&typeof i.rest==='number');
  if(!P.length)return {v:100,why:'Every piece is fresh.'};
  // a piece that rested FRESH_FULL days is fully fresh however many of its type are owned (2026-11-17, the owner: a shirt worn 12 days ago
  // scored a quarter fresh with 35 shirts, a 49-day turn); fewer pieces than that still count against their own shorter turn
  const r=P.map(([i,w])=>{const c=Math.max(1,Math.min(cyc?cyc(i.type):7,FRESH_FULL[i.type]||FRESH_FULL.other));return {i,w,q:Math.min(1,i.rest/c),c}});
  const v=dStretch(100*r.reduce((a,x)=>a+x.w*x.q,0)/r.reduce((a,x)=>a+x.w,0),DIAL_K.f);
  const days=n=>n>=60?'60+ days':n===1?'1 day':n+' days',clothes=r.filter(x=>x.i.type!=='shoes'),sh=r.find(x=>x.i.type==='shoes');
  const worn=clothes.filter(x=>!dNew(x.i,day)),nw=r.filter(x=>dNew(x.i,day)).map(x=>x.i.type==='shoes'?'shoes':dPiece(x.i,o));
  const why=[worn.length?worn.map((x,k)=>k?`${dPiece(x.i,o)} ${days(x.i.rest)}`:`${sentence(dPiece(x.i,o))} rested ${days(x.i.rest)}`).join(', ')+'.':'',
    nw.length?`${sentence(dAnd(nw))} not worn yet.`:'',sh&&!dNew(sh.i,day)?`Shoes ${days(sh.i.rest)}.`:''].filter(Boolean).join(' ');
  const most=r.filter(x=>x.i.type!=='shoes').reduce((m,x)=>!m||x.i.rest/x.c>m.i.rest/m.c?x:m,null);
  return {v,why,most:most&&{piece:dWho(most.i,o),rest:most.i.rest,new:dNew(most.i,day)}}}
/* Variety: the look against the latest workdays before it (recent: [{d, o}], latest first, at most PAIR_DAYS): the same shirt color with
   the same tie (the planner's pairRepeat), the same jacket, tie or look soon after, a run of one shirt color; each costs less the further back */
const dWhen=(d,i)=>`${i===0?'the workday before':i===1?'two workdays ago':`${i+1} workdays ago`}`+(d?` (${d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})})`:'');
function dialVariety(o,recent){const {top,shirt,tie}=o;recent=(recent||[]).slice(0,PAIR_DAYS);let v=100,worst={p:0,why:''};
  const hit=(p,why)=>{v-=p;if(p>worst.p)worst={p,why}};
  const sg=shirt&&shirtGroup(shirt),jg=top&&jacketGroup(top),staple=sg==='white'||sg==='lightblue',sl=shirtLook(shirt),tl=tieLook(tie);
  recent.forEach(({d,o:p},i)=>{if(!p)return;const fade=1-i/(PAIR_DAYS*1.6);
    if(tie&&shirt&&p.tie&&p.shirt&&p.tie.id===tie.id&&shirtGroup(p.shirt)===sg)hit(34*fade,`You wore a ${dCol(shirt)} shirt with this ${dCol(tie)} tie ${dWhen(d,i)}.`);
    else if(tie&&p.tie&&p.tie.id===tie.id&&i<3)hit(i?12:18,`The same tie as ${dWhen(d,i)}.`);
    else if(tie&&p.tie&&tieGroup(p.tie)===tieGroup(tie))hit(i?2*fade:8,`${sentence(dCol(tie))} was the tie color ${dWhen(d,i)} too.`);
    if(top&&p.top&&p.top.id===top.id&&i<5)hit((i?14:24)*(1-i/6),`The same ${dJacket(o)} as ${dWhen(d,i)}.`);
    else if(top&&p.top&&jacketGroup(p.top)===jg&&i<2)hit(i?4:9,`A ${dCol(top)} ${dJacket(o)} ${dWhen(d,i)} too.`);
    if(top&&p.top&&i<4&&jacketGroup(p.top)===jg&&shirtLook(p.shirt)===sl&&tieLook(p.tie)===tl)hit(20*(1-i/5),`The same look as ${dWhen(d,i)}: jacket color, shirt and tie.`);
    if(shirt&&p.shirt&&shirtGroup(p.shirt)===sg)hit(staple?(i?.6:3):(i?2*fade:8),`A ${dCol(shirt)} shirt ${dWhen(d,i)} too.`)});
  let run=0;for(const {o:p} of recent){if(p&&p.shirt&&shirt&&shirtGroup(p.shirt)===sg)run++;else break}
  if(run>=2)hit((staple?4:7)*run,`A ${dCol(shirt)} shirt ${run+1} workdays running.`);
  v=Math.round(Math.max(0,Math.min(100,v)));
  return {v,why:worst.p>=3?worst.why:recent.length?`Nothing repeats from the last ${recent.length} workday${recent.length===1?'':'s'}.`:'Nothing to compare with yet.'}}
/* the same shirt color and tie as one of the recent workdays (the calendar's gold border; the planner's pairRepeat rule, PAIR_DAYS window):
   the index of that day in recent, or -1 */
const pairSeen=(o,recent)=>{if(!o||!o.shirt||!o.tie)return -1;const sg=shirtGroup(o.shirt);return (recent||[]).slice(0,PAIR_DAYS).findIndex(x=>x&&x.o&&x.o.tie&&x.o.shirt&&x.o.tie.id===o.tie.id&&shirtGroup(x.o.shirt)===sg)};
/* Interest (2026-11-18, the owner: the rank's #1 was "the most basic possible suit"; his choice from mockups, C:\code\audit-2026-11-13\interest\):
   the deliberate choices the other dials don't reward, each part 0-1 with a weight, no stretch:
   - a color echo (30): one of the tie's colors (its own, second, third; chroma over 9) within INT_ECHO ΔE00 of the jacket's, its second
     color or the shirt's (chroma over 7), at most INT_ECHO_L lightness apart (a dark navy tie doesn't pick up a periwinkle shirt);
   - two patterns working together (25): patsOf (the rules already keep out a clash), one pattern half, none .15;
   - a jacket with character (20): a color other than navy, charcoal, gray or black 1, a patterned basic .7, a plain basic .25;
   - a shirt beyond plain white (15): a color or a pattern 1, a white weave .5, plain white .2;
   - the shoes (10): brown, oxblood or any not black 1, black with a black or charcoal jacket .6, else .35 */
const INT_ECHO=[12,18],INT_ECHO_L=20,INT_WEAVES=['dobby','woven','oxford','herringbone','twill','royal-oxford','end-on-end','pinpoint','textured','fine-texture'];
const intHx=k=>!k||k==='none'?null:(COLORS[k]||(CUSTOM_COL[k]&&CUSTOM_COL[k].hex)||null),intChr=l=>Math.hypot(l[1],l[2]);
/* an item's colors in Lab for the echo: [main, second, third] (null where none); kept for a planning or rank run (colRun.il), where the same
   pieces are met thousands of times (a 36,750-outfit rank at 4x CPU took 988 ms without it) */
function intLabs(i){const run=colRun,m=run&&(run.il||(run.il=new Map()));let v=m&&m.get(i);if(v)return v;
  const lab=h=>h?rgbLab(...hexRgb(h)):null;v=[lab(colOf(i)),lab(intHx(i.secondaryColor)),lab(intHx(i.tertiaryColor))];if(m)m.set(i,v);return v}
function dialInterest(o,fast){const {top,shirt,tie,shoes}=o,P=[];
  if(tie){const tc=intLabs(tie).filter(l=>l&&intChr(l)>9),J=top?intLabs(top):[],S=shirt?intLabs(shirt):[];
    const tg=[[top,J[0]],[top,J[1]],[shirt,S[0]]].filter(([i,l])=>i&&l&&intChr(l)>7);
    let best=null;for(const a of tc)for(const [i,l] of tg){if(Math.abs(a[0]-l[0])>INT_ECHO_L)continue;const d=dE00(a,l);if(!best||d<best.d)best={d,i}}
    const v=!best?.15:best.d<INT_ECHO[0]?1:best.d<INT_ECHO[1]?.6:.2;
    P.push([30,v,()=>best&&best.d<INT_ECHO[1]?`the tie picks up the ${dCol(best.i)} of the ${best.i===top?dJacket(o):'shirt'}`:'the tie stands on its own',()=>`nothing in the tie picks up another piece's color`])}
  const n=patsOf([[top,'top'],[o.suitDay?null:o.bot,'bot'],[shirt,'shirt'],[tie,'tie']]).length;
  P.push([25,n>=2?1:n===1?.5:.15,()=>'two patterns work together',()=>n===1?'only one pattern':'no pattern anywhere']);
  if(top){const basic=['navy','charcoal','grey','black'].includes(pcol(top)),pat=!!patInfo(top,'top');
    P.push([20,!basic?1:pat?.7:.25,()=>!basic?`the ${dWho(top,o,dJacket(o))} has character`:`the patterned ${dJacket(o)}`,()=>`a standard ${dCol(top)} ${dJacket(o)}`])}
  if(shirt){const w=planCol(shirt)==='white',pat=!!patInfo(shirt,'shirt'),wv=INT_WEAVES.includes(patOf(shirt));
    P.push([15,!w||pat?1:wv?.5:.2,()=>!w||pat?`the ${dWho(shirt,o,'shirt')} adds life`:'the woven white shirt',()=>'a plain white shirt'])}
  if(shoes&&top){const bl=leatherGroup(planCol(shoes))==='black',dark=['black','charcoal'].includes(pcol(top));
    P.push([10,!bl?1:dark?.6:.35,()=>`${dCol(shoes)} shoes warm it up`,()=>'black shoes, the safe choice'])}
  return dialSum(P,1,fast)}
/* the look's rank value: Harmony + Texture + Occasion + half of Interest (Freshness and Variety stay out, or the planned outfit would always
   be first). Interest counts only as Harmony allows (INT_GATE: none at 65, all from 80), so an outfit that sits badly together can't climb
   on interest; the planner's look term (planLook, chooseClothes) reads the same value */
const INT_W=.5,INT_GATE=[65,80];
const dialLook=o=>{const h=dialHarmony(o,true).v;return h+dialTexture(o,true).v+dialOccasion(o,true).v+INT_W*dLin(h,INT_GATE[0],INT_GATE[1])*dialInterest(o,true).v};
globalThis.HOOK={__proto__:globalThis.HOOK||null,FRESH_FULL,INT_W,dialLook,DIAL_KEYS,DIAL_OF_CHECK,DIAL_RULES,dialFreshness,dialHarmony,dialInterest,dialOccasion,dialTexture};
export {DIAL_KEYS,DIAL_NAMES,DIAL_OF_CHECK,DIAL_RULES,dCol,dialHarmony,dialTexture,dialOccasion,FRESH_FULL,dialFreshness,dialVariety,pairSeen,dialInterest,INT_W,dialLook};
