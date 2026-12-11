// Fills in the App Store listing of the iOS app through the App Store Connect API (App Store run N9): the app info's name, subtitle
// and privacy policy URL, categories, age rating, content rights, version 1.0's texts, copyright and App Review details, the
// screenshots (iPhone Duo ones through the App Asset Library), the price (free) and availability. Never submits for review, never creates a review submission, never releases.
//
//   node tools/asc-metadata.js --dry-run   GETs only: prints what would change (the plan)
//   node tools/asc-metadata.js --apply     makes the changes
//   node tools/asc-metadata.js --read      the read-back alone
//   add --only=duo to --dry-run / --apply  only the iPhone Duo screenshots (no other field read or sent)
//
// Env: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8 (the .p8's text). They are never printed; neither is a request's body or an upload
// address. Texts and screenshots come from native/store/listing.json. Idempotent: a field already right is not sent again, and a
// screenshot set that already holds the same files (names and MD5) in order, all COMPLETE, is left alone; otherwise its screenshots
// are deleted and uploaded again, so a re-run replaces rather than adds. The review contact's phone is never sent, read out or printed.
// Apple's refusal stops the run with Apple's own error (status, code, title, detail); nothing is worked around. What's New is the one
// exception: Apple may refuse it on an app's first version, and that refusal is reported as such.
'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const ROOT=path.join(__dirname,'..');
const BASE='https://api.appstoreconnect.apple.com';
// endpoints this tool must never call, whatever the code above it does
const NEVER=/reviewSubmission|appStoreVersionSubmission|ReleaseRequest|PhasedRelease|betaAppReviewSubmission|\/v1\/builds/i;
// the age rating questions (Apple's names): every one None / No; ones Apple adds later are reported, not guessed
const AGE_ENUM=['alcoholTobaccoOrDrugUseOrReferences','contests','gamblingSimulated','gunsOrOtherWeapons','medicalOrTreatmentInformation',
  'profanityOrCrudeHumor','sexualContentGraphicAndNudity','sexualContentOrNudity','horrorOrFearThemes','matureOrSuggestiveThemes',
  'violenceCartoonOrFantasy','violenceRealisticProlongedGraphicOrSadistic','violenceRealistic'];
const AGE_BOOL=['advertising','gambling','healthOrWellnessTopics','lootBox','messagingAndChat','parentalControls','ageAssurance','socialMedia',
  'socialMediaAgeRestricted','sharedLocation','datingAndRelationships','unrestrictedWebAccess','userGeneratedContent'];
const AGE_LEAVE=['kidsAgeBand','ageRatingOverride','koreaAgeRatingOverride','gracRatingClassificationNumber','developerAgeRatingInfoUrl',
  'gamblingAndContests','seventeenPlus'];   // (Made for Kids stays unset; overrides stay as Apple has them; the last two are retired)
const AGE_WANT={ageRatingOverrideV2:'NONE'};

class AppleError extends Error{constructor(method,p,status,errors){
  super(`Apple refused ${method} ${p}: HTTP ${status}\n`+((errors||[]).map(e=>`  ${e.code||''}: ${e.title||''}${e.detail?' | '+e.detail:''}${e.source?' | source '+JSON.stringify(e.source):''}`).join('\n')||'  (no error body)'));
  this.status=status;this.errors=errors||[]}}

function makeToken(env){
  const kid=env.ASC_KEY_ID,iss=env.ASC_ISSUER_ID;let p8=env.ASC_KEY_P8||'';
  if(!kid||!iss||!p8)throw new Error('ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY_P8 are needed');
  if(!p8.includes('\n')&&p8.includes('\\n'))p8=p8.replace(/\\n/g,'\n');
  const key=crypto.createPrivateKey(p8.trim()+'\n');
  const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
  return ()=>{const now=Math.floor(Date.now()/1000);
    const head=b64({alg:'ES256',kid,typ:'JWT'})+'.'+b64({iss,iat:now-30,exp:now+15*60,aud:'appstoreconnect-v1'});
    return head+'.'+crypto.sign('sha256',Buffer.from(head),{key,dsaEncoding:'ieee-p1363'}).toString('base64url')}}

/* a PNG's size and whether it is opaque RGB (color type 2), from its header */
function pngInfo(buf){if(buf.toString('ascii',1,4)!=='PNG')return null;return {w:buf.readUInt32BE(16),h:buf.readUInt32BE(20),colorType:buf[25]}}
const md5=b=>crypto.createHash('md5').update(b).digest('hex');
const short=v=>v==null||v===''?'(empty)':typeof v!=='string'?JSON.stringify(v):v.length>70?`"${v.slice(0,60).replace(/\n/g,' ')}…" (${v.length} chars)`:JSON.stringify(v);
const same=(a,b)=>(a==null||a==='')&&(b==null||b==='')?true:a===b;

async function run(o){
  const out=[],log=o.log||(s=>console.log(s)),say=s=>{out.push(s);log(s)};
  const F=o.fetch||globalThis.fetch,sleep=o.sleep||(ms=>new Promise(r=>setTimeout(r,ms)));
  const root=o.root||ROOT,mode=o.mode||'dry',write=mode==='apply';
  const cfg=JSON.parse(fs.readFileSync(path.join(root,'native/store/listing.json'),'utf8'));
  const tok=makeToken(o.env||process.env);
  const softFails=[];let changes=0;

  async function api(method,p,body,{ok404=false}={}){
    if(NEVER.test(p))throw new Error('refused by this tool: '+p);
    if(method!=='GET'&&!write)throw new Error('a dry run sends no '+method);
    const res=await F(BASE+p,{method,headers:{Authorization:'Bearer '+tok(),'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
    if(res.status===204)return null;
    const text=await res.text();let j=null;try{j=text?JSON.parse(text):null}catch{}
    // "not there yet" is fine where asked for; a path Apple doesn't know is a mistake here and stops the run
    if(res.status===404&&ok404&&!((j&&j.errors)||[]).some(e=>/path provided does not match/i.test(e.detail||'')))return null;
    if(!res.ok)throw new AppleError(method,p.split('?')[0],res.status,j&&j.errors);
    return j}
  const all=async(p,o)=>{let r=await api('GET',p,null,o);if(!r)return null;let data=[...(r.data||[])],inc=[...(r.included||[])];
    while(r.links&&r.links.next){r=await api('GET',r.links.next.replace(BASE,''));data.push(...(r.data||[]));inc.push(...(r.included||[]))}
    return {data,included:inc}};
  /* the price now: Apple answers the app's appPriceSchedule with the app's own id even when none was ever set, and its manual prices
     with 404 then (dry run on PR #746), so "none" = no manual prices to read */
  const priceNow=async()=>{const sch=await api('GET',`/v1/apps/${app.id}/appPriceSchedule`,null,{ok404:true});if(!sch||!sch.data)return null;
    const m=await all(`/v1/appPriceSchedules/${sch.data.id}/manualPrices?include=appPricePoint,territory&limit=200`,{ok404:true});if(!m)return null;
    const b=await api('GET',`/v1/appPriceSchedules/${sch.data.id}/baseTerritory`,null,{ok404:true});
    const pp=Object.fromEntries(m.included.filter(x=>x.type==='appPricePoints').map(x=>[x.id,x.attributes.customerPrice]));
    return {base:(b&&b.data&&b.data.id)||'?',prices:m.data.map(x=>({t:((x.relationships.territory||{}).data||{}).id||'?',p:pp[x.relationships.appPricePoint.data.id],from:x.attributes.startDate,to:x.attributes.endDate}))}};
  /* availability now (the same care: a 404 under it = none set) */
  const availNow=async()=>{const av=await api('GET',`/v1/apps/${app.id}/appAvailabilityV2`,null,{ok404:true});if(!av||!av.data)return null;
    const ta=await all(`/v2/appAvailabilities/${av.data.id}/territoryAvailabilities?include=territory&limit=200`,{ok404:true});if(!ta)return null;
    return {nt:av.data.attributes.availableInNewTerritories,list:ta.data.map(x=>({id:x.id,t:x.relationships.territory.data.id,on:x.attributes.available,st:x.attributes.contentStatuses||[]}))}};
  const diff=(label,cur,want)=>{const keys=Object.keys(want).filter(k=>!same(cur[k],want[k]));
    for(const k of Object.keys(want))say(`  ${label}.${k}: ${keys.includes(k)?short(cur[k])+' -> '+short(want[k]):'ok '+short(want[k])}`);
    const d={};for(const k of keys)d[k]=want[k];return d};
  const did=s=>{changes++;say('  '+(write?'DONE ':'WOULD ')+s)};

  /* ---- the app */
  const app=(await api('GET',`/v1/apps/${cfg.appId}`)).data;
  say(`App ${app.id}: ${app.attributes.name} (${app.attributes.bundleId}), primary locale ${app.attributes.primaryLocale}`);
  if(app.attributes.bundleId!==cfg.bundleId)throw new Error(`bundle ID ${app.attributes.bundleId} is not ${cfg.bundleId}: stopping`);
  if(mode==='read')return readBack();
  if(o.only==='duo'){   // the Duo screenshots alone: every other field is read nowhere and sent nowhere
    const v=(await all(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=${cfg.platform}&filter[versionString]=${encodeURIComponent(cfg.version)}`)).data[0];
    if(!v)throw new Error(`the app has no ${cfg.platform} version ${cfg.version}: stopping`);
    say(`Version ${v.attributes.versionString}: state ${v.attributes.appVersionState||v.attributes.appStoreState} (only the iPhone Duo screenshots)`);
    const l=(await all(`/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations`)).data.find(x=>x.attributes.locale===cfg.locale)||null;
    if(cfg.duo)await duoShots(l);
    say(`\n${write?'Changes made':'Changes planned'}: ${changes}`);return {out,changes,softFails}}

  say('\n## App information');
  const infos=(await all(`/v1/apps/${app.id}/appInfos`)).data;
  const stateOf=x=>x.attributes.state||x.attributes.appStoreState||'?';
  const info=infos.find(x=>!/READY_FOR_(DISTRIBUTION|SALE)|REPLACED/.test(stateOf(x)))||infos[0];
  if(!info)throw new Error('the app has no app info');
  say(`  app info ${info.id} (${stateOf(info)})`);
  let locs=(await all(`/v1/appInfos/${info.id}/appInfoLocalizations`)).data,il=locs.find(x=>x.attributes.locale===cfg.locale);
  {const d=diff('appInfoLocalization',il?il.attributes:{},cfg.appInfo);
    if(!il){did(`create the ${cfg.locale} app info localization`);if(write)await api('POST','/v1/appInfoLocalizations',{data:{type:'appInfoLocalizations',attributes:{locale:cfg.locale,...cfg.appInfo},relationships:{appInfo:{data:{type:'appInfos',id:info.id}}}}})}
    else if(Object.keys(d).length){did('update '+Object.keys(d).join(', '));if(write)await api('PATCH',`/v1/appInfoLocalizations/${il.id}`,{data:{type:'appInfoLocalizations',id:il.id,attributes:d}})}}
  {const p=await api('GET',`/v1/appInfos/${info.id}/primaryCategory`,null,{ok404:true}),s=await api('GET',`/v1/appInfos/${info.id}/secondaryCategory`,null,{ok404:true});
    const cp=p&&p.data&&p.data.id,cs=s&&s.data&&s.data.id;
    say(`  primaryCategory: ${cp||'(none)'}${cp===cfg.primaryCategory?' ok':' -> '+cfg.primaryCategory}`);
    say(`  secondaryCategory: ${cs||'(none)'}${cs===cfg.secondaryCategory?' ok':' -> '+cfg.secondaryCategory}`);
    if(cp!==cfg.primaryCategory||cs!==cfg.secondaryCategory){did('set the categories');
      if(write)await api('PATCH',`/v1/appInfos/${info.id}`,{data:{type:'appInfos',id:info.id,relationships:{primaryCategory:{data:{type:'appCategories',id:cfg.primaryCategory}},secondaryCategory:{data:{type:'appCategories',id:cfg.secondaryCategory}}}}})}}

  say('\n## Age rating');
  {const ar=(await api('GET',`/v1/appInfos/${info.id}/ageRatingDeclaration`)).data,a=ar.attributes||{},want={};
    for(const k of Object.keys(a)){if(AGE_ENUM.includes(k))want[k]='NONE';else if(AGE_BOOL.includes(k))want[k]=false;else if(k in AGE_WANT)want[k]=AGE_WANT[k];
      else if(!AGE_LEAVE.includes(k))say(`  NOTE: Apple asks "${k}" (now ${short(a[k])}), which this tool doesn't know: left as it is`)}
    const d=diff('ageRating',a,want);if(Object.keys(d).length){did(`answer ${Object.keys(d).length} age rating questions None/No`);
      if(write)await api('PATCH',`/v1/ageRatingDeclarations/${ar.id}`,{data:{type:'ageRatingDeclarations',id:ar.id,attributes:d}})}}

  say('\n## Content rights');
  {const d=diff('app',app.attributes,{contentRightsDeclaration:cfg.contentRightsDeclaration});
    if(Object.keys(d).length){did('set contentRightsDeclaration');if(write)await api('PATCH',`/v1/apps/${app.id}`,{data:{type:'apps',id:app.id,attributes:d}})}}

  say(`\n## Version ${cfg.version}`);
  const vs=(await all(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=${cfg.platform}&filter[versionString]=${encodeURIComponent(cfg.version)}`)).data;
  const ver=vs[0];if(!ver)throw new Error(`the app has no ${cfg.platform} version ${cfg.version}: stopping (this tool doesn't create versions)`);
  say(`  version ${ver.id}: ${ver.attributes.versionString}, state ${ver.attributes.appVersionState||ver.attributes.appStoreState}`);
  {const d=diff('version',ver.attributes,{copyright:cfg.copyright});
    if(Object.keys(d).length){did('set copyright');if(write)await api('PATCH',`/v1/appStoreVersions/${ver.id}`,{data:{type:'appStoreVersions',id:ver.id,attributes:d}})}}
  let vl=(await all(`/v1/appStoreVersions/${ver.id}/appStoreVersionLocalizations`)).data.find(x=>x.attributes.locale===cfg.locale);
  {const d=diff('versionLocalization',vl?vl.attributes:{},cfg.versionLocalization);
    if(!vl){did(`create the ${cfg.locale} version localization`);
      if(write)vl=(await api('POST','/v1/appStoreVersionLocalizations',{data:{type:'appStoreVersionLocalizations',attributes:{locale:cfg.locale,...cfg.versionLocalization},relationships:{appStoreVersion:{data:{type:'appStoreVersions',id:ver.id}}}}})).data}
    else if(Object.keys(d).length){did('update '+Object.keys(d).join(', '));if(write)await api('PATCH',`/v1/appStoreVersionLocalizations/${vl.id}`,{data:{type:'appStoreVersionLocalizations',id:vl.id,attributes:d}})}}
  if(cfg.whatsNew!=null){const cur=vl&&vl.attributes.whatsNew;say(`  versionLocalization.whatsNew: ${same(cur,cfg.whatsNew)?'ok '+short(cur):short(cur)+' -> '+short(cfg.whatsNew)}`);
    if(!same(cur,cfg.whatsNew)){did('set whatsNew (Apple may not take it on a first version)');
      if(write)try{await api('PATCH',`/v1/appStoreVersionLocalizations/${vl.id}`,{data:{type:'appStoreVersionLocalizations',id:vl.id,attributes:{whatsNew:cfg.whatsNew}}})}
      catch(e){if(!(e instanceof AppleError))throw e;softFails.push('whatsNew: '+e.message);say('  NOT SET (Apple refused): '+e.message)}}}

  say('\n## App Review information');
  {const r=await api('GET',`/v1/appStoreVersions/${ver.id}/appStoreReviewDetail`,null,{ok404:true}),rd=r&&r.data;
    const d=diff('review',rd?rd.attributes:{},cfg.review);
    say(`  review.contactPhone: ${rd&&rd.attributes.contactPhone?'set (not shown; left as it is)':'empty (left empty: the owner adds it)'}`);
    // Apple won't create App Review details without a contact phone (run 48623233018: ENTITY_ERROR.ATTRIBUTE.REQUIRED on
    // /data/attributes/contactPhone); the phone never comes from here, so that refusal is reported and the run goes on. Once the owner
    // saves the phone on the website, a re-run fills in the rest by PATCH and leaves the phone as it is.
    if(!rd){did('create the App Review details');
      if(write)try{await api('POST','/v1/appStoreReviewDetails',{data:{type:'appStoreReviewDetails',attributes:cfg.review,relationships:{appStoreVersion:{data:{type:'appStoreVersions',id:ver.id}}}}})}
      catch(e){if(!(e instanceof AppleError)||!e.errors.length||!e.errors.every(x=>((x.source||{}).pointer||'')==='/data/attributes/contactPhone'))throw e;
        softFails.push('App Review details (needs the phone first): '+e.message);say('  NOT SET (Apple requires the contact phone, which this tool never sends): '+e.message)}}
    else if(Object.keys(d).length){did('update '+Object.keys(d).join(', '));if(write)await api('PATCH',`/v1/appStoreReviewDetails/${rd.id}`,{data:{type:'appStoreReviewDetails',id:rd.id,attributes:d}})}}

  say('\n## Screenshots');
  // (6.9-inch = APP_IPHONE_67, 6.3-inch = APP_IPHONE_61. Apple's ScreenshotDisplayType has no iPhone Duo type: the Duo's shots go
  // through the App Asset Library below, which also shows these sets as placements)
  for(const s of cfg.screenshots){
    const dir=path.join(root,'native/store',s.dir),files=fs.readdirSync(dir).filter(f=>/\.png$/i.test(f)).sort();
    const want=files.map(f=>{const b=fs.readFileSync(path.join(dir,f)),i=pngInfo(b);return {f,b,md5:md5(b),i}});
    for(const w of want)if(!w.i||w.i.w!==s.width||w.i.h!==s.height||w.i.colorType!==2)throw new Error(`${s.dir}/${w.f} is not an opaque ${s.width}x${s.height} PNG`);
    say(`  ${s.displayType} (${s.device}, ${s.width}x${s.height}): ${want.map(w=>w.f).join(', ')}`);
    let set=null,have=[];
    if(vl){set=(await all(`/v1/appStoreVersionLocalizations/${vl.id}/appScreenshotSets?filter[screenshotDisplayType]=${s.displayType}`)).data[0]||null;
      if(set)have=(await all(`/v1/appScreenshotSets/${set.id}/appScreenshots?limit=50`)).data}
    const ok=have.length===want.length&&have.every((h,k)=>h.attributes.fileName===want[k].f&&h.attributes.sourceFileChecksum===want[k].md5&&(h.attributes.assetDeliveryState||{}).state==='COMPLETE');
    say(`    Apple has ${set?have.length+' ('+have.map(h=>h.attributes.fileName+':'+((h.attributes.assetDeliveryState||{}).state||'?')).join(', ')+')':'no set'}${ok?': same files, all COMPLETE, left alone':''}`);
    if(ok)continue;
    did(`${set?'':'create the set, '}${have.length?'delete '+have.length+', ':''}upload ${want.length} in order`);
    if(!write)continue;
    if(!set)set=(await api('POST','/v1/appScreenshotSets',{data:{type:'appScreenshotSets',attributes:{screenshotDisplayType:s.displayType},relationships:{appStoreVersionLocalization:{data:{type:'appStoreVersionLocalizations',id:vl.id}}}}})).data;
    for(const h of have)await api('DELETE',`/v1/appScreenshots/${h.id}`);
    const ids=[];
    for(const w of want){
      const r=(await api('POST','/v1/appScreenshots',{data:{type:'appScreenshots',attributes:{fileName:w.f,fileSize:w.b.length},relationships:{appScreenshotSet:{data:{type:'appScreenshotSets',id:set.id}}}}})).data;
      for(const op of r.attributes.uploadOperations||[]){const h={};for(const x of op.requestHeaders||[])h[x.name]=x.value;
        const u=await F(op.url,{method:op.method,headers:h,body:w.b.subarray(op.offset,op.offset+op.length)});
        if(!u.ok)throw new Error(`the upload of ${w.f} (part at ${op.offset}) was refused: HTTP ${u.status}`)}
      await api('PATCH',`/v1/appScreenshots/${r.id}`,{data:{type:'appScreenshots',id:r.id,attributes:{uploaded:true,sourceFileChecksum:w.md5}}});
      ids.push(r.id);say(`    uploaded ${w.f} (${w.b.length} bytes, md5 ${w.md5})`)}
    for(const id of ids){let st='',a=null;
      for(let k=0;k<90;k++){a=(await api('GET',`/v1/appScreenshots/${id}`)).data.attributes;st=(a.assetDeliveryState||{}).state;if(st==='COMPLETE'||st==='FAILED')break;await sleep(4000)}
      say(`    ${a.fileName}: ${st}`);
      if(st!=='COMPLETE')throw new Error(`${a.fileName} ended ${st||'without a state'}: ${JSON.stringify((a.assetDeliveryState||{}).errors||[])}`)}
    await api('PATCH',`/v1/appScreenshotSets/${set.id}/relationships/appScreenshots`,{data:ids.map(id=>({type:'appScreenshots',id}))});
    say('    ordered '+want.map(w=>w.f.slice(0,2)).join(', '))}

  if(cfg.duo)await duoShots(vl);

  say('\n## Price');
  {const pn=await priceNow();let free=false;
    if(pn){const cur=pn.prices.filter(x=>!x.to);say(`  now: base ${pn.base}; `+(cur.map(c=>`${c.t} ${c.p}`).join(', ')||'(no manual prices)'));
      free=pn.base===cfg.price.baseTerritory&&cur.length>0&&cur.every(c=>+c.p===cfg.price.customerPrice)}
    else say('  now: no price set');
    if(free)say('  price: ok free');
    else{let point=null,r=await api('GET',`/v1/apps/${app.id}/appPricePoints?filter[territory]=${cfg.price.baseTerritory}&limit=200`);
      for(;;){point=(r.data||[]).find(x=>+x.attributes.customerPrice===cfg.price.customerPrice);if(point||!r.links||!r.links.next)break;r=await api('GET',r.links.next.replace(BASE,''))}
      if(!point)throw new Error(`no ${cfg.price.baseTerritory} price point of ${cfg.price.customerPrice}`);
      did(`set the price to free (base ${cfg.price.baseTerritory}, price point ${point.attributes.customerPrice})`);
      if(write)await api('POST','/v1/appPriceSchedules',{data:{type:'appPriceSchedules',relationships:{app:{data:{type:'apps',id:app.id}},baseTerritory:{data:{type:'territories',id:cfg.price.baseTerritory}},manualPrices:{data:[{type:'appPrices',id:'${price0}'}]}}},
        included:[{type:'appPrices',id:'${price0}',attributes:{startDate:null},relationships:{appPricePoint:{data:{type:'appPricePoints',id:point.id}}}}]})}}

  say('\n## Availability');
  {const an=await availNow();
    if(an){const off=an.list.filter(x=>!x.on);
      say(`  now: ${an.list.length-off.length} of ${an.list.length} territories available, new territories ${an.nt?'yes':'no'}`);
      if(!an.nt&&cfg.availability.availableInNewTerritories)say('  NOTE: "available in new territories" is off and the API has no way to change it on an existing availability: left as it is');
      if(off.length){did(`make ${off.length} more territories available (${off.map(x=>x.t).join(' ')})`);
        if(write)for(const x of off)await api('PATCH',`/v1/territoryAvailabilities/${x.id}`,{data:{type:'territoryAvailabilities',id:x.id,attributes:{available:true}}})}
      else say('  availability: ok all territories')}
    else{const ts=(await all('/v1/territories?limit=200')).data.map(x=>x.id);
      say(`  now: none set; Apple lists ${ts.length} territories`);did(`make the app available in all ${ts.length} territories and new ones`);
      if(write)await api('POST','/v2/appAvailabilities',{data:{type:'appAvailabilities',attributes:{availableInNewTerritories:cfg.availability.availableInNewTerritories},
        relationships:{app:{data:{type:'apps',id:app.id}},territoryAvailabilities:{data:ts.map((t,k)=>({type:'territoryAvailabilities',id:'${ta'+k+'}'}))}}},
        included:ts.map((t,k)=>({type:'territoryAvailabilities',id:'${ta'+k+'}',attributes:{available:true},relationships:{territory:{data:{type:'territories',id:t}}}}))})}}

  say(`\n${write?'Changes made':'Changes planned'}: ${changes}${softFails.length?'; refused by Apple: '+softFails.length:''}`);
  return {out,changes,softFails};   // (the read-back is its own run: --read, the workflow's Read-back step)

  /* ---- read every field and screenshot set back from Apple; prints only public texts and states */
  async function readBack(){
    say('\n# Read-back');
    const a=(await api('GET',`/v1/apps/${app.id}`)).data.attributes;say(`app: ${a.name} | ${a.bundleId} | sku ${a.sku} | contentRights ${a.contentRightsDeclaration||'(unset)'}`);
    for(const inf of (await all(`/v1/apps/${app.id}/appInfos`)).data){
      const st=inf.attributes.state||inf.attributes.appStoreState;
      const p=await api('GET',`/v1/appInfos/${inf.id}/primaryCategory`,null,{ok404:true}),s=await api('GET',`/v1/appInfos/${inf.id}/secondaryCategory`,null,{ok404:true});
      say(`appInfo ${st}: categories ${(p&&p.data&&p.data.id)||'-'} / ${(s&&s.data&&s.data.id)||'-'}`);
      for(const l of (await all(`/v1/appInfos/${inf.id}/appInfoLocalizations`)).data){const x=l.attributes;say(`  ${x.locale}: name ${short(x.name)}, subtitle ${short(x.subtitle)}, privacy ${short(x.privacyPolicyUrl)}`)}
      const ar=(await api('GET',`/v1/appInfos/${inf.id}/ageRatingDeclaration`,null,{ok404:true}));
      if(ar&&ar.data){const x=ar.data.attributes,q=Object.keys(x).filter(k=>AGE_ENUM.includes(k)||AGE_BOOL.includes(k)),blank=q.filter(k=>x[k]==null);
        const notNone=q.filter(k=>x[k]!=null&&x[k]!=='NONE'&&x[k]!==false),other=Object.keys(x).filter(k=>!q.includes(k)&&x[k]!=null);
        say(`  age rating: ${q.length} questions, unanswered ${blank.length}, not None/No: ${notNone.length?notNone.map(k=>k+'='+x[k]).join(', '):'none'}; ${other.map(k=>k+' '+x[k]).join(', ')||'no override'}`)}}
    for(const v of (await all(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=${cfg.platform}`)).data){const x=v.attributes;
      say(`version ${x.versionString} (${x.platform}): state ${x.appVersionState||x.appStoreState}, copyright ${short(x.copyright)}, release ${x.releaseType||'-'}`);
      const r=await api('GET',`/v1/appStoreVersions/${v.id}/appStoreReviewDetail`,null,{ok404:true});
      if(r&&r.data){const y=r.data.attributes;say(`  review: ${y.contactFirstName} ${y.contactLastName}, ${y.contactEmail}, phone ${y.contactPhone?'set (not shown)':'empty'}, sign-in required ${y.demoAccountRequired}, notes ${short(y.notes)}${/\[OWNER:/.test(y.notes||'')?' (invite link placeholder still in)':''}`)}
      else say('  review: none');
      for(const l of (await all(`/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations`)).data){const y=l.attributes;
        say(`  ${y.locale}: description ${short(y.description)}`);say(`    keywords ${short(y.keywords)}`);say(`    promotional ${short(y.promotionalText)}`);
        say(`    support ${short(y.supportUrl)}, marketing ${short(y.marketingUrl)}, whatsNew ${short(y.whatsNew)}`);
        for(const st of (await all(`/v1/appStoreVersionLocalizations/${l.id}/appScreenshotSets`)).data){
          const sh=(await all(`/v1/appScreenshotSets/${st.id}/appScreenshots?limit=50`)).data;
          say(`    screenshots ${st.attributes.screenshotDisplayType}: ${sh.length}: ${sh.map(h=>{const d=h.attributes.imageAsset||{};return `${h.attributes.fileName} ${d.width||'?'}x${d.height||'?'} ${(h.attributes.assetDeliveryState||{}).state||'?'}`}).join(', ')}`)}}}
    if(cfg.duo)await placementsBack();
    {const pn=await priceNow();
      say(pn?`price: base ${pn.base}; manual ${pn.prices.map(x=>`${x.t} ${x.p} from ${x.from||'now'}${x.to?' to '+x.to:''}`).join(', ')||'none'}`:'price: none set')}
    {const an=await availNow();
      if(an){const stat={};for(const x of an.list)for(const c of x.st)stat[c]=(stat[c]||0)+1;const offIds=an.list.filter(x=>!x.on).map(x=>x.t);
        say(`availability: ${an.list.length-offIds.length} of ${an.list.length} territories, new territories ${an.nt?'yes':'no'}${offIds.length?'; not available: '+offIds.join(' '):''}; content statuses ${Object.entries(stat).map(([k,n])=>k+' '+n).join(', ')||'-'}`)}
      else say('availability: none set')}
    return {out,changes,softFails}}

  /* ---- the iPhone Duo screenshots: App Asset Library images, placed in the Duo group of the version's localization, in order.
     Idempotent by each image's referenceName ("<dir> <file> <md5 first 12>"): the same placements in the same order are left alone,
     an image already in the library is placed again rather than uploaded again; otherwise the group's placements are replaced. */
  async function duoShots(loc){
    say('\n## iPhone Duo screenshots (App Asset Library)');
    const ref=await duoRef();
    if(!ref.group){say(`  Apple's reference data lists no ${cfg.duo.displayClass} placement group: nothing to do`);return}
    say(`  group ${ref.group}: accepts ${ref.specs.map(s=>s.dims).join(' or ')||'(no screenshot specs)'}, at most ${ref.max}`);
    const want=[];
    for(const s of cfg.duo.sets){const dir=path.join(root,'native/store',s.dir);
      for(const f of fs.readdirSync(dir).filter(f=>/\.png$/i.test(f)).sort()){const b=fs.readFileSync(path.join(dir,f)),i=pngInfo(b),m=md5(b);
        if(!i||i.w!==s.width||i.h!==s.height||i.colorType!==2)throw new Error(`${s.dir}/${f} is not an opaque ${s.width}x${s.height} PNG`);
        const sp=ref.specs.find(x=>x.dm.minWidth<=i.w&&i.w<=x.dm.maxWidth&&x.dm.minHeight<=i.h&&i.h<=x.dm.maxHeight);
        if(!sp)throw new Error(`${s.dir}/${f} (${i.w}x${i.h}) fits none of Apple's ${ref.group} specs (${ref.specs.map(x=>x.dims).join(', ')})`);
        want.push({f,b,md5:m,spec:sp.id,ref:`${path.basename(s.dir)} ${f} ${m.slice(0,12)}`,dev:s.device})}}
    if(want.length>ref.max)throw new Error(`${want.length} Duo screenshots, but Apple takes at most ${ref.max}`);
    say(`  want ${want.length}: ${want.map(w=>w.ref.split(' ').slice(0,2).join('/')).join(', ')}`);
    if(!loc){did(`place ${want.length} Duo screenshots (once the ${cfg.locale} localization exists)`);return}
    const have=await duoNow(loc.id,ref.group);
    const bad=x=>/FAILED|ARCHIVED|AWAITING_UPLOAD/.test(x.img.state);
    const ok=have.length===want.length&&have.every((h,k)=>h.img.ref===want[k].ref&&!bad(h));
    say(`    Apple has ${have.length?have.length+' ('+have.map(h=>`${h.img.ref||h.img.fileName}: ${h.img.state} / ${h.state}`).join(', ')+')':'none'}${ok?': same images in order, left alone':''}`);
    if(ok)return;
    did(`${have.length?'remove '+have.length+' placements, ':''}place ${want.length} in order (upload what the library doesn't hold)`);
    if(!write)return;
    const lib=(await api('GET',`/v1/apps/${app.id}/assetLibrary`)).data.id;
    const ids=[];
    for(const w of want){
      let img=((await all(`/v1/appAssetLibraries/${lib}/images?filter[referenceName]=${encodeURIComponent(w.ref)}&limit=50`)).data)
        .find(x=>x.attributes.referenceName===w.ref&&!/FAILED|ARCHIVED|AWAITING_UPLOAD/.test(x.attributes.state||''));
      if(img){say(`    in the library: ${w.ref} (${img.attributes.state})`);ids.push(img.id);continue}
      const r=(await api('POST','/v1/appAssetLibraryImages',{data:{type:'appAssetLibraryImages',attributes:{fileName:w.f,fileSize:w.b.length,category:'APP_SCREENSHOTS_AND_PREVIEWS',referenceName:w.ref},
        relationships:{assetLibrary:{data:{type:'appAssetLibraries',id:lib}}}}})).data;
      for(const op of r.attributes.uploadOperations||[]){const h={};for(const x of op.requestHeaders||[])h[x.name]=x.value;
        const u=await F(op.url,{method:op.method,headers:h,body:w.b.subarray(op.offset,op.offset+op.length)});
        if(!u.ok)throw new Error(`the upload of ${w.ref} (part at ${op.offset}) was refused: HTTP ${u.status}`)}
      await api('PATCH',`/v1/appAssetLibraryImages/${r.id}`,{data:{type:'appAssetLibraryImages',id:r.id,attributes:{uploaded:true}}});
      ids.push(r.id);say(`    uploaded ${w.ref} (${w.b.length} bytes)`)}
    for(let k=0;k<ids.length;k++){let a=null;
      for(let n=0;n<90;n++){a=(await api('GET',`/v1/appAssetLibraryImages/${ids[k]}`)).data.attributes;if(!/AWAITING_UPLOAD|UPLOAD_COMPLETE/.test(a.state||''))break;await sleep(4000)}
      say(`    ${want[k].ref}: ${a.state}${a.imageAsset?' '+a.imageAsset.width+'x'+a.imageAsset.height:''}`);
      if(/FAILED|AWAITING_UPLOAD|UPLOAD_COMPLETE/.test(a.state||''))throw new Error(`${want[k].ref} ended ${a.state}: ${JSON.stringify(a.stateDetails||null)}`);
      if(a.specId&&a.specId!==want[k].spec)throw new Error(`${want[k].ref} matched Apple's spec ${a.specId}, not the Duo spec ${want[k].spec}`)}
    for(const h of have)await api('DELETE',`/v1/appAssetLibraryPlacements/${h.id}`);
    const pl=[];
    for(let k=0;k<ids.length;k++){const p=(await api('POST','/v1/appAssetLibraryPlacements',{data:{type:'appAssetLibraryPlacements',attributes:{placementType:'APP_SCREENSHOT',placementGroup:ref.group},
      relationships:{image:{data:{type:'appAssetLibraryImages',id:ids[k]}},appStoreVersionLocalization:{data:{type:'appStoreVersionLocalizations',id:loc.id}}}}})).data;
      pl.push(p.id);say(`    placed ${want[k].ref}: ${p.attributes.state}`)}
    await api('POST','/v1/appAssetLibraryPlacementOrderingRequests',{data:{type:'appAssetLibraryPlacementOrderingRequests',attributes:{placementGroup:ref.group},
      relationships:{orderedPlacements:{data:pl.map(id=>({type:'appAssetLibraryPlacements',id}))},appStoreVersionLocalization:{data:{type:'appStoreVersionLocalizations',id:loc.id}}}}});
    say(`    ordered ${want.map(w=>w.ref.split(' ').slice(0,2).join('/')).join(', ')}`)}

  /* ---- the App Asset Library's view of every version's screenshots (placements), the Duo group in full */
  async function placementsBack(){
    const ref=await duoRef();
    say(`asset library: Duo group ${ref.group||'(none in Apple’s reference data)'}${ref.group?`, accepts ${ref.specs.map(s=>s.dims).join(' or ')}, at most ${ref.max}`:''}`);
    for(const v of (await all(`/v1/apps/${app.id}/appStoreVersions?filter[platform]=${cfg.platform}`)).data)
      for(const l of (await all(`/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations`)).data){
        const pl=await all(`/v1/appStoreVersionLocalizations/${l.id}/placements?limit=200`,{ok404:true});
        if(!pl){say(`  ${v.attributes.versionString} ${l.attributes.locale}: no placements`);continue}
        const g={};for(const p of pl.data){const k=p.attributes.placementGroup+' '+p.attributes.state;g[k]=(g[k]||0)+1}
        say(`  ${v.attributes.versionString} ${l.attributes.locale} placements: ${Object.entries(g).map(([k,n])=>k+' '+n).join(', ')||'none'}`);
        if(ref.group){const d=await duoNow(l.id,ref.group);
          say(`  ${v.attributes.versionString} ${l.attributes.locale} ${ref.group}: ${d.length}${d.length?': '+d.map(x=>`${x.img.fileName||'?'} ${x.img.w}x${x.img.h} ${x.img.state} / ${x.state}`).join(', '):''}`)}}}

  /* Apple's reference data for the iPhone Duo: its placement group (by display class), the screenshot specs it accepts, the limit */
  async function duoRef(){
    if(duoRef.memo)return duoRef.memo;
    const r=await api('GET','/v1/appAssetLibraryRefData',null,{ok404:true}),d=r&&(Array.isArray(r.data)?r.data[0]:r.data),a=(d&&d.attributes)||{};
    const g=(a.placementProfileGroups||[]).find(x=>x.displayClassId===cfg.duo.displayClass&&x.platform===cfg.duo.platform);
    const out={group:g?g.placementProfileGroupId:null,specs:[],max:0};
    if(g){const t=(a.placementTypes||[]).find(x=>x.placementTypeId==='APP_SCREENSHOT'),m=t&&(t.specMappings||[]).find(x=>x.placementGroupId===out.group);
      out.specs=((m&&m.specs)||[]).map(id=>(a.imageSpecs||[]).find(s=>s.specId===id)).filter(Boolean)
        .map(s=>({id:s.specId,dm:s.dimensions,alpha:s.alphaAllowed,dims:`${s.dimensions.minWidth}x${s.dimensions.minHeight}`}));
      const f=(a.features||[]).find(x=>x.featureId==='APP_STORE_VERSIONS'),p=f&&(f.placementPolicies||[]).find(x=>x.placementType==='APP_SCREENSHOT');
      const lim=p&&(p.groupLimits||[]).find(x=>(x.groupIds||[]).includes(out.group));out.max=lim?lim.maxCount:0}
    return duoRef.memo=out}
  /* the Duo group's placements on a localization, in display order, with their images */
  async function duoNow(locId,group){
    const r=await all(`/v1/appStoreVersionLocalizations/${locId}/placements?filter[placementType]=APP_SCREENSHOT&filter[placementGroup]=${group}&sort=placementGroupPosition&include=image&limit=50`,{ok404:true});
    if(!r)return [];
    const im=Object.fromEntries(r.included.filter(x=>x.type==='appAssetLibraryImages').map(x=>[x.id,x]));
    return r.data.map(p=>{const i=im[((p.relationships.image||{}).data||{}).id]||{attributes:{}},x=i.attributes,ia=x.imageAsset||{};
      return {id:p.id,state:p.attributes.state,img:{id:i.id,ref:x.referenceName,fileName:x.fileName,state:x.state||'?',specId:x.specId,w:ia.width||'?',h:ia.height||'?'}}})}
}

module.exports={run,makeToken,pngInfo,AppleError,NEVER,AGE_ENUM,AGE_BOOL};

if(require.main===module){
  const mode=process.argv.includes('--apply')?'apply':process.argv.includes('--read')?'read':'dry';
  const only=process.argv.includes('--only=duo')?'duo':null;
  const sum=process.env.GITHUB_STEP_SUMMARY;
  run({mode,only}).then(r=>{if(sum)fs.appendFileSync(sum,`### App Store listing (${mode})\n\n\`\`\`\n${r.out.join('\n')}\n\`\`\`\n`);
    if(r.softFails&&r.softFails.length)console.log('\nRefused by Apple (reported, not worked around):\n'+r.softFails.join('\n'))},
  e=>{console.error('\nSTOPPED: '+e.message);if(sum)fs.appendFileSync(sum,`### App Store listing (${mode}): STOPPED\n\n\`\`\`\n${e.message}\n\`\`\`\n`);process.exit(1)});
}
