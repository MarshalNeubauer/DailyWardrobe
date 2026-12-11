// The App Store listing tool (tools/asc-metadata.js, .github/workflows/asc-metadata.yml), against a stand-in App Store Connect in
// memory: the dry run only reads, the real run sets every field and uploads the screenshots in order, a second run changes nothing,
// a changed screenshot replaces the set (never adds), Apple's refusal stops the run with Apple's words (What's New only reported),
// the review phone is never sent or printed, nothing can reach a submission or release endpoint, and the texts fit Apple's limits.
const fs=require('fs'),path=require('path'),crypto=require('crypto');
module.exports=async({ok,ROOT})=>{
  const T=require(path.join(ROOT,'tools','asc-metadata.js'));
  const cfg=JSON.parse(fs.readFileSync(path.join(ROOT,'native','store','listing.json'),'utf8'));
  const {privateKey,publicKey}=crypto.generateKeyPairSync('ec',{namedCurve:'P-256'});
  const env={ASC_KEY_ID:'KEYID12345',ASC_ISSUER_ID:'00000000-1111-2222-3333-444444444444',ASC_KEY_P8:privateKey.export({type:'pkcs8',format:'pem'})};
  const PHONE='5550100777';

  /* ---- a stand-in App Store Connect */
  const fake=()=>{const age={};for(const k of [...T.AGE_ENUM,...T.AGE_BOOL,'kidsAgeBand','ageRatingOverrideV2','someNewQuestion'])age[k]=null;
    const S={app:{id:cfg.appId,attributes:{name:'Daily Wardrobe Planner',bundleId:cfg.bundleId,primaryLocale:'en-US',sku:'dailywardrobe',contentRightsDeclaration:null}},
      infoLoc:{id:'il1',attributes:{locale:'en-US',name:'Daily Wardrobe Planner',subtitle:null,privacyPolicyUrl:null}},cats:{p:null,s:null},
      age:{id:'ar1',attributes:age},ver:{id:'v1',attributes:{versionString:'1.0',platform:'IOS',appVersionState:'PREPARE_FOR_SUBMISSION',copyright:null}},
      vloc:{id:'vl1',attributes:{locale:'en-US',description:null,keywords:null,promotionalText:null,supportUrl:null,marketingUrl:null,whatsNew:null}},
      review:null,sets:[],shots:{},imgs:{},pl:[],n:0,sched:null,avail:null,terr:['USA','KWT','DEU'],log:[],refuse:{},bytes:0};
    const J=(status,body)=>({status,ok:status<300,text:async()=>body==null?'':JSON.stringify(body)});
    const E=(status,code,detail,source)=>J(status,{errors:[{status:String(status),code,title:'Refused',detail,...(source?{source}:{})}]});
    const one=d=>J(200,{data:d,links:{}});
    S.fetch=async(url,o={})=>{const m=o.method||'GET';
      if(url.startsWith('https://upload.test/')){S.log.push({m,p:'UPLOAD'});S.bytes+=o.body.length;return J(200,null)}
      const p=url.replace('https://api.appstoreconnect.apple.com',''),q=p.split('?')[0],b=o.body?JSON.parse(o.body):null;
      S.log.push({m,p,b,auth:o.headers&&o.headers.Authorization});
      for(const [re,r] of Object.entries(S.refuse))if(new RegExp(re).test(m+' '+q)&&(!r.when||r.when(b)))return E(r.status,r.code,r.detail,r.source);
      let x;
      if(m==='GET'&&q===`/v1/apps/${cfg.appId}`)return one(S.app);
      if(m==='PATCH'&&q===`/v1/apps/${cfg.appId}`){Object.assign(S.app.attributes,b.data.attributes);return one(S.app)}
      if(q===`/v1/apps/${cfg.appId}/appInfos`)return J(200,{data:[{id:'ai1',attributes:{state:'PREPARE_FOR_SUBMISSION'}}],links:{}});
      if(q==='/v1/appInfos/ai1/appInfoLocalizations')return J(200,{data:[S.infoLoc],links:{}});
      if(m==='PATCH'&&q==='/v1/appInfoLocalizations/il1'){Object.assign(S.infoLoc.attributes,b.data.attributes);return one(S.infoLoc)}
      if(q==='/v1/appInfos/ai1/primaryCategory')return one(S.cats.p&&{type:'appCategories',id:S.cats.p});
      if(q==='/v1/appInfos/ai1/secondaryCategory')return one(S.cats.s&&{type:'appCategories',id:S.cats.s});
      if(m==='PATCH'&&q==='/v1/appInfos/ai1'){S.cats.p=b.data.relationships.primaryCategory.data.id;S.cats.s=b.data.relationships.secondaryCategory.data.id;return one({id:'ai1'})}
      if(q==='/v1/appInfos/ai1/ageRatingDeclaration')return one(S.age);
      if(m==='PATCH'&&q==='/v1/ageRatingDeclarations/ar1'){Object.assign(S.age.attributes,b.data.attributes);return one(S.age)}
      if(q===`/v1/apps/${cfg.appId}/appStoreVersions`)return J(200,{data:[S.ver],links:{}});
      if(m==='PATCH'&&q==='/v1/appStoreVersions/v1'){Object.assign(S.ver.attributes,b.data.attributes);return one(S.ver)}
      if(q==='/v1/appStoreVersions/v1/appStoreVersionLocalizations')return J(200,{data:[S.vloc],links:{}});
      if(m==='PATCH'&&q==='/v1/appStoreVersionLocalizations/vl1'){Object.assign(S.vloc.attributes,b.data.attributes);return one(S.vloc)}
      if(q==='/v1/appStoreVersions/v1/appStoreReviewDetail')return S.review?one(S.review):E(404,'NOT_FOUND','There is no resource of type appStoreReviewDetails');
      if(m==='POST'&&q==='/v1/appStoreReviewDetails'){S.review={id:'rd1',attributes:{contactPhone:null,...b.data.attributes}};return J(201,{data:S.review})}
      if(m==='PATCH'&&q==='/v1/appStoreReviewDetails/rd1'){Object.assign(S.review.attributes,b.data.attributes);return one(S.review)}
      if(q==='/v1/appStoreVersionLocalizations/vl1/appScreenshotSets'){const t=(/screenshotDisplayType\]=([A-Z_0-9]+)/.exec(p)||[])[1];
        return J(200,{data:S.sets.filter(s=>!t||s.attributes.screenshotDisplayType===t),links:{}})}
      if(m==='POST'&&q==='/v1/appScreenshotSets'){x={id:'set'+(++S.n),attributes:b.data.attributes,ids:[]};S.sets.push(x);return J(201,{data:x})}
      if((x=/^\/v1\/appScreenshotSets\/([^/]+)\/appScreenshots$/.exec(q)))return J(200,{data:S.sets.find(s=>s.id===x[1]).ids.map(i=>S.shots[i]),links:{}});
      if(m==='PATCH'&&(x=/^\/v1\/appScreenshotSets\/([^/]+)\/relationships\/appScreenshots$/.exec(q))){S.sets.find(s=>s.id===x[1]).ids=b.data.map(d=>d.id);return J(204,null)}
      if(m==='POST'&&q==='/v1/appScreenshots'){const id='sh'+(++S.n),set=S.sets.find(s=>s.id===b.data.relationships.appScreenshotSet.data.id),size=b.data.attributes.fileSize;
        S.shots[id]={id,attributes:{fileName:b.data.attributes.fileName,fileSize:size,sourceFileChecksum:null,assetDeliveryState:{state:'AWAITING_UPLOAD'},
          uploadOperations:[{method:'PUT',url:'https://upload.test/'+id+'/a',offset:0,length:Math.ceil(size/2),requestHeaders:[{name:'Content-Type',value:'image/png'}]},
            {method:'PUT',url:'https://upload.test/'+id+'/b',offset:Math.ceil(size/2),length:size-Math.ceil(size/2),requestHeaders:[]}]}};
        set.ids.push(id);return J(201,{data:S.shots[id]})}
      if(m==='PATCH'&&(x=/^\/v1\/appScreenshots\/([^/]+)$/.exec(q))){const s=S.shots[x[1]];s.attributes.sourceFileChecksum=b.data.attributes.sourceFileChecksum;s.attributes.assetDeliveryState={state:'UPLOAD_COMPLETE'};return one(s)}
      if(m==='GET'&&(x=/^\/v1\/appScreenshots\/([^/]+)$/.exec(q))){const s=S.shots[x[1]];if(s.attributes.assetDeliveryState.state==='UPLOAD_COMPLETE')s.attributes.assetDeliveryState={state:'COMPLETE'};
        else if(s.attributes.assetDeliveryState.state==='COMPLETE')s.attributes.imageAsset={width:1,height:1};return one(s)}
      if(m==='DELETE'&&(x=/^\/v1\/appScreenshots\/([^/]+)$/.exec(q))){delete S.shots[x[1]];for(const s of S.sets)s.ids=s.ids.filter(i=>i!==x[1]);return J(204,null)}
      // the App Asset Library, shaped as Apple answered PR #748's dry run (reference data, library, images, placements)
      if(q==='/v1/appAssetLibraryRefData'){const sp=(id,w,h)=>({specId:id,shortName:'i'+w+'x'+h,dimensions:{minWidth:w,maxWidth:w,minHeight:h,maxHeight:h},alphaAllowed:false});
        const groups=[{placementProfileGroupId:'IPHONE_DYNAMIC_ISLAND_LARGE_PROFILE',platform:'IPHONE_APP_STORE',displayClassId:'IPHONE_DYNAMIC_ISLAND_LARGE_DISPLAY'},
          ...(S.noDuo?[]:[{placementProfileGroupId:'IPHONE_DUO_PROFILE',platform:'IPHONE_APP_STORE',displayClassId:'IPHONE_DUO'},{placementProfileGroupId:'IMESSAGE_IPHONE_DUO_PROFILE',platform:'IMESSAGE_APP_STORE',displayClassId:'IPHONE_DUO'}])];
        return J(200,{data:[{type:'appAssetLibraryRefData',id:'1',attributes:{placementProfileGroups:groups,
          imageSpecs:[sp('in',2007,2853),sp('inL',2853,2007),sp('out',1398,2034),sp('outL',2034,1398),sp('big',1320,2868)],
          placementTypes:[{placementTypeId:'APP_SCREENSHOT',specMappings:[{placementGroupId:'IPHONE_DYNAMIC_ISLAND_LARGE_PROFILE',specs:['big']},{placementGroupId:'IPHONE_DUO_PROFILE',specs:['in','inL','out','outL']}]}],
          features:[{featureId:'APP_STORE_VERSIONS',placementPolicies:[{placementType:'APP_SCREENSHOT',groupLimits:[{groupIds:['IPHONE_DYNAMIC_ISLAND_LARGE_PROFILE','IPHONE_DUO_PROFILE'],maxCount:10}]}]}]}}],links:{}})}
      if(q===`/v1/apps/${cfg.appId}/assetLibrary`)return one({type:'appAssetLibraries',id:'lib1'});
      if(q==='/v1/appAssetLibraries/lib1/images'){const r=decodeURIComponent((/filter\[referenceName\]=([^&]+)/.exec(p)||[])[1]||'');
        return J(200,{data:Object.values(S.imgs).filter(i=>!r||i.attributes.referenceName===r),links:{}})}
      if(m==='POST'&&q==='/v1/appAssetLibraryImages'){const id='im'+(++S.n),a=b.data.attributes,size=a.fileSize;S.imgs[id]={type:'appAssetLibraryImages',id,attributes:{...a,state:'AWAITING_UPLOAD',specId:null,imageAsset:null,
          uploadOperations:[{method:'PUT',url:'https://upload.test/'+id,offset:0,length:size,requestHeaders:[{name:'Content-Type',value:'image/png'}]}]}};return J(201,{data:S.imgs[id]})}
      if(m==='PATCH'&&(x=/^\/v1\/appAssetLibraryImages\/([^/]+)$/.exec(q))){const i=S.imgs[x[1]];if(b.data.attributes.uploaded)i.attributes.state='UPLOAD_COMPLETE';return one(i)}
      if(m==='GET'&&(x=/^\/v1\/appAssetLibraryImages\/([^/]+)$/.exec(q))){const i=S.imgs[x[1]].attributes;
        if(i.state==='UPLOAD_COMPLETE'){const inner=/^2007x2853 /.test(i.referenceName);Object.assign(i,{state:S.imgFail?'FAILED':'PREPARE_FOR_SUBMISSION',specId:inner?'in':'out',imageAsset:inner?{width:2007,height:2853}:{width:1398,height:2034}})}
        return one(S.imgs[x[1]])}
      if(q==='/v1/appStoreVersionLocalizations/vl1/placements'){const g=(/filter\[placementGroup\]=([A-Z_]+)/.exec(p)||[])[1],d=S.pl.filter(x=>!g||x.attributes.placementGroup===g);
        return J(200,{data:d,included:/include=image/.test(p)?d.map(x=>S.imgs[x.relationships.image.data.id]):[],links:{}})}
      if(m==='POST'&&q==='/v1/appAssetLibraryPlacements'){const x2={type:'appAssetLibraryPlacements',id:'pl'+(++S.n),attributes:{...b.data.attributes,state:'PARENT_PREPARE_FOR_SUBMISSION'},relationships:{image:b.data.relationships.image}};
        S.pl.push(x2);return J(201,{data:x2})}
      if(m==='DELETE'&&(x=/^\/v1\/appAssetLibraryPlacements\/([^/]+)$/.exec(q))){S.pl=S.pl.filter(y=>y.id!==x[1]);return J(204,null)}
      if(m==='POST'&&q==='/v1/appAssetLibraryPlacementOrderingRequests'){const ids=b.data.relationships.orderedPlacements.data.map(d=>d.id);
        S.pl.sort((a2,b2)=>ids.indexOf(a2.id)-ids.indexOf(b2.id));S.ordered=ids;return J(201,{data:{id:'or'+(++S.n)}})}
      // as Apple answers (PR #746's dry run): a schedule with the app's id even when none was set, and 404 under it
      if(q===`/v1/apps/${cfg.appId}/appPriceSchedule`)return one({id:S.sched?'ps1':cfg.appId});
      if(q.startsWith(`/v1/appPriceSchedules/${cfg.appId}/`))return E(404,'NOT_FOUND',`There is no resource of type 'null' with id '${cfg.appId}'`);
      if(q==='/v1/appPriceSchedules/ps1/manualPrices')return J(200,{data:[{id:'mp1',attributes:{startDate:null,endDate:null},relationships:{appPricePoint:{data:{id:S.sched}},territory:{data:{id:'USA'}}}}],included:[{type:'appPricePoints',id:S.sched,attributes:{customerPrice:S.sched==='pp0'?'0.0':'0.99'}}],links:{}});
      if(q==='/v1/appPriceSchedules/ps1/baseTerritory')return one({type:'territories',id:'USA'});
      if(q===`/v1/apps/${cfg.appId}/appPricePoints`)return J(200,{data:[{id:'pp1',attributes:{customerPrice:'0.99'}},{id:'pp0',attributes:{customerPrice:'0.0'}}],links:{}});
      if(m==='POST'&&q==='/v1/appPriceSchedules'){S.sched=b.included[0].relationships.appPricePoint.data.id;return J(201,{data:{id:'ps1'}})}
      if(q===`/v1/apps/${cfg.appId}/appAvailabilityV2`)return S.avail?one({id:'av1',attributes:{availableInNewTerritories:S.avail.nt}}):E(404,'NOT_FOUND','There is no resource of type appAvailabilities');
      if(q==='/v1/territories')return J(200,{data:S.terr.map(id=>({type:'territories',id})),links:{}});
      if(m==='POST'&&q==='/v2/appAvailabilities'){S.avail={nt:b.data.attributes.availableInNewTerritories,t:b.included.map((i,k)=>({id:'ta'+k,attributes:{available:i.attributes.available,contentStatuses:['AVAILABLE']},relationships:{territory:{data:{id:i.relationships.territory.data.id}}}}))};return J(201,{data:{id:'av1'}})}
      if(q==='/v2/appAvailabilities/av1/territoryAvailabilities')return J(200,{data:S.avail.t,links:{}});
      if(m==='PATCH'&&(x=/^\/v1\/territoryAvailabilities\/(ta\d+)$/.exec(q))){S.avail.t.find(t=>t.id===x[1]).attributes.available=true;return one({id:x[1]})}
      return E(404,'NOT_FOUND','The path provided does not match a defined resource type.')};
    return S};
  const go=async(S,mode)=>{const lines=[];const r=await T.run({mode,env,fetch:S.fetch,root:ROOT,log:s=>lines.push(s),sleep:async()=>{}});return {r,text:lines.join('\n')}};
  const writes=S=>S.log.filter(l=>l.m!=='GET');

  /* ---- the dry run reads only */
  const S=fake();let d=await go(S,'dry');
  ok(writes(S).length===0&&d.r.changes>=10&&/WOULD /.test(d.text)&&S.cats.p===null&&S.sets.length===0,`the dry run only reads and prints the plan (${d.r.changes} changes planned, ${S.log.length} GETs)`);
  ok(/now: no price set/.test(d.text)&&/WOULD set the price to free/.test(d.text),'no price yet (Apple answers a schedule with the app’s id and 404 under it): the plan sets it');
  {const a=S.log[0].auth.split(' ')[1].split('.'),h=JSON.parse(Buffer.from(a[0],'base64url')),pl=JSON.parse(Buffer.from(a[1],'base64url'));
    const good=crypto.verify('sha256',Buffer.from(a[0]+'.'+a[1]),{key:publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(a[2],'base64url'));
    ok(good&&h.alg==='ES256'&&h.kid===env.ASC_KEY_ID&&pl.iss===env.ASC_ISSUER_ID&&pl.aud==='appstoreconnect-v1'&&pl.exp-pl.iat<=20*60,'the token is an ES256 JWT Apple accepts (kid, iss, aud, at most 20 minutes)');
    ok(!d.text.includes(env.ASC_KEY_ID)&&!d.text.includes(env.ASC_ISSUER_ID)&&!d.text.includes('PRIVATE KEY'),'the key, its ID and the issuer are never printed')}

  /* ---- the real run */
  let a=await go(S,'apply');
  const v=S.vloc.attributes,i=S.infoLoc.attributes;
  ok(i.name===cfg.appInfo.name&&i.subtitle===cfg.appInfo.subtitle&&i.privacyPolicyUrl===cfg.appInfo.privacyPolicyUrl&&S.cats.p==='LIFESTYLE'&&S.cats.s==='PRODUCTIVITY','name, subtitle, privacy policy URL and categories are set');
  ok(v.description===cfg.versionLocalization.description&&v.keywords===cfg.versionLocalization.keywords&&v.promotionalText===cfg.versionLocalization.promotionalText&&v.supportUrl===cfg.versionLocalization.supportUrl&&v.whatsNew==='First release.'&&S.ver.attributes.copyright==='2026 Marshal Neubauer','the version texts, support URL, What’s New and copyright are set');
  ok(T.AGE_ENUM.every(k=>S.age.attributes[k]==='NONE')&&T.AGE_BOOL.every(k=>S.age.attributes[k]===false)&&S.age.attributes.kidsAgeBand===null&&S.age.attributes.someNewQuestion===null&&/doesn't know: left as it is/.test(a.text),'every age rating question None/No; Made for Kids untouched; a question Apple adds later is reported, not guessed');
  ok(S.review&&S.review.attributes.contactFirstName==='Marshal'&&S.review.attributes.contactEmail==='marshal.neubauer@outlook.com'&&S.review.attributes.demoAccountRequired===false&&!S.review.attributes.contactPhone&&/\[OWNER: PASTE THE APP REVIEW INVITE LINK/.test(S.review.attributes.notes),'App Review details: contact, no sign-in, notes with the invite placeholder, phone left empty');
  ok(S.app.attributes.contentRightsDeclaration===cfg.contentRightsDeclaration&&S.sched==='pp0'&&S.avail&&S.avail.nt&&S.avail.t.length===3&&S.avail.t.every(t=>t.attributes.available),'content rights, a free price and every territory are set');
  {const sets=S.sets.map(s=>[s.attributes.screenshotDisplayType,s.ids.map(id=>S.shots[id].attributes.fileName.slice(0,2)).join(''),s.ids.every(id=>S.shots[id].attributes.assetDeliveryState.state==='COMPLETE')]);
    ok(JSON.stringify(sets)===JSON.stringify([['APP_IPHONE_67','0102030405',true],['APP_IPHONE_61','0102030405',true]]),'both screenshot sets hold 01-05 in order, each COMPLETE: '+JSON.stringify(sets))}
  const duoOrder=R=>R.pl.filter(x=>x.attributes.placementGroup==='IPHONE_DUO_PROFILE').map(x=>{const a=R.imgs[x.relationships.image.data.id].attributes;return a.referenceName.split(' ').slice(0,2).join('/')+':'+a.state}).join(',');
  {const exp=['2007x2853','1398x2034'].flatMap(s=>['01-today','02-week','03-wardrobe','04-insights','05-packing'].map(f=>`${s}/${f}.png:PREPARE_FOR_SUBMISSION`)).join(',');
    ok(duoOrder(S)===exp&&S.ordered&&S.ordered.length===10&&S.pl.every(x=>x.attributes.placementType==='APP_SCREENSHOT'),'the iPhone Duo group holds the inner 01-05 then the outer 01-05, in order, each processed: '+duoOrder(S));
    ok(/IPHONE_DUO_PROFILE: accepts 2007x2853 or 2853x2007 or 1398x2034 or 2034x1398, at most 10/.test(d.text)&&/WOULD place 10 in order/.test(d.text),'the dry run names the Duo group Apple lists (by display class), its sizes and limit, and plans 10 placements')}
  ok(!S.log.some(l=>T.NEVER.test(l.p||''))&&!S.log.some(l=>/submission|release/i.test(l.p||'')),'nothing reaches a review submission or release endpoint');

  /* ---- a second run changes nothing */
  S.log=[];a=await go(S,'apply');
  ok(a.r.changes===0&&writes(S).length===0,`a second run changes nothing (${a.r.changes} changes, ${writes(S).length} writes)`);

  /* ---- a changed screenshot replaces its set */
  S.log=[];const first=S.sets[1].ids[0];S.shots[first].attributes.sourceFileChecksum='0'.repeat(32);
  a=await go(S,'apply');
  ok(S.sets[1].ids.length===5&&!S.shots[first]&&S.log.filter(l=>l.m==='DELETE').length===5&&S.log.filter(l=>l.m==='POST'&&l.p==='/v1/appScreenshots').length===5&&S.sets[0].ids.length===5,'a changed screenshot: that set is deleted and uploaded again, still 5 (the other set untouched)');

  /* ---- a changed Duo screenshot: the group is placed again, only the changed file uploaded */
  {S.log=[];const p0=S.pl[0],i0=S.imgs[p0.relationships.image.data.id];i0.attributes.referenceName='2007x2853 01-today.png 000000000000';
    a=await go(S,'apply');
    const ups=S.log.filter(l=>l.m==='POST'&&l.p==='/v1/appAssetLibraryImages').length,dels=S.log.filter(l=>l.m==='DELETE'&&/appAssetLibraryPlacements/.test(l.p)).length;
    ok(ups===1&&dels===10&&S.pl.length===10&&/^2007x2853\/01-today.png:PREPARE/.test(duoOrder(S))&&/in the library: 1398x2034 05-packing.png/.test(a.text),`a changed Duo screenshot: 10 placements replaced, 1 upload, 9 images reused from the library (${ups} uploads, ${dels} deletes)`)}

  /* ---- the phone: kept by Apple, never sent, never printed */
  S.review.attributes.contactPhone=PHONE;S.review.attributes.notes='old';S.log=[];
  a=await go(S,'apply');const rb=await go(S,'read');
  ok(S.review.attributes.contactPhone===PHONE&&!S.log.some(l=>l.b&&JSON.stringify(l.b).includes('contactPhone'))&&!a.text.includes(PHONE)&&!rb.text.includes(PHONE)&&/phone set \(not shown\)/.test(rb.text),'a phone the owner added is kept, never sent and never printed');
  ok(!JSON.stringify(cfg).includes('contactPhone')&&!/\d{3}[ -.]?\d{3}[ -.]?\d{4}/.test(JSON.stringify(cfg).replace(cfg.appId,'')),'listing.json holds no phone number');
  ok(writes(S).length===0||rb.r&&/# Read-back/.test(rb.text),'the read-back runs');
  {const L=S.log.length;await go(S,'read');ok(S.log.slice(L).every(l=>l.m==='GET'),'the read-back only reads')}
  ok(/1\.0 en-US IPHONE_DUO_PROFILE: 10: 01-today\.png 2007x2853 PREPARE_FOR_SUBMISSION \/ PARENT_PREPARE_FOR_SUBMISSION/.test(rb.text)&&/placements: IPHONE_DUO_PROFILE PARENT_PREPARE_FOR_SUBMISSION 10/.test(rb.text),'the read-back lists the Duo placements with sizes and states');
  ok(/screenshots APP_IPHONE_67: 5: 01-today.png/.test(rb.text)&&/availability: 3 of 3/.test(rb.text)&&/price: base USA; manual USA 0.0/.test(rb.text),'the read-back lists every screenshot set, the price and availability');

  /* ---- Apple's refusals */
  {const R=fake();R.refuse['PATCH /v1/appStoreVersionLocalizations/vl1']={status:409,code:'ENTITY_ERROR.ATTRIBUTE.INVALID',detail:'whatsNew can not be edited at this time',when:b=>'whatsNew' in b.data.attributes};
    const x=await go(R,'apply');
    ok(x.r.softFails.length===1&&/whatsNew can not be edited/.test(x.r.softFails[0])&&R.sets.length===2&&R.avail,'What’s New refused on a first version: reported with Apple’s words, the rest still done')}
  {const R=fake();R.refuse['POST /v1/appStoreReviewDetails']={status:409,code:'ENTITY_ERROR.ATTRIBUTE.REQUIRED',detail:"You must provide a value for the attribute 'contactPhone' with this request",source:{pointer:'/data/attributes/contactPhone'}};
    const x=await go(R,'apply');
    ok(!R.review&&x.r.softFails.length===1&&/contactPhone/.test(x.r.softFails[0])&&R.sets.length===2&&R.sched&&R.avail,'App Review details refused without a phone (as Apple does): reported, never worked around, the rest still done');
    delete R.refuse['POST /v1/appStoreReviewDetails'];R.review={id:'rd1',attributes:{contactPhone:PHONE,contactFirstName:'Marshal'}};R.log=[];   // the owner saved the phone on the website
    const y=await go(R,'apply');
    ok(R.review.attributes.contactPhone===PHONE&&R.review.attributes.notes===cfg.review.notes&&R.log.some(l=>l.m==='PATCH'&&l.p==='/v1/appStoreReviewDetails/rd1')&&!y.text.includes(PHONE),'once the owner saved the phone, a re-run fills in the rest and keeps the phone')}
  {const R=fake();R.refuse['POST /v1/appStoreReviewDetails']={status:409,code:'ENTITY_ERROR',detail:'Something else'};let e=null;try{await go(R,'apply')}catch(x){e=x}
    ok(e instanceof T.AppleError&&/Something else/.test(e.message),'any other refusal of the App Review details stops the run')}
  {const R=fake();R.refuse['POST /v2/appAvailabilities']={status:409,code:'ENTITY_ERROR',detail:'You must accept the Free Apps agreement'};
    let e=null;try{await go(R,'apply')}catch(x){e=x}
    ok(e instanceof T.AppleError&&/HTTP 409/.test(e.message)&&/ENTITY_ERROR: Refused \| You must accept the Free Apps agreement/.test(e.message),'any other refusal stops the run with Apple’s status, code and detail')}
  {const R=fake();R.refuse['POST /v1/appAssetLibraryPlacements']={status:409,code:'STATE_ERROR.INVALID_STATE',detail:"Creating a placement is not permitted in AppStoreVersion's current state"};
    let e=null;try{await go(R,'apply')}catch(x){e=x}
    ok(e instanceof T.AppleError&&/STATE_ERROR\.INVALID_STATE/.test(e.message)&&/current state/.test(e.message)&&R.pl.length===0&&!R.log.some(l=>/ReviewSubmission|reviewSubmission|appStoreVersionSubmissions/.test(l.p||'')),'a version Apple won’t take placements on (in review): the run stops with Apple’s words, nothing else tried');
    R.log=[];delete R.refuse['POST /v1/appAssetLibraryPlacements'];await go(R,'apply');
    ok(R.log.filter(l=>l.m==='POST'&&l.p==='/v1/appAssetLibraryImages').length===0&&R.pl.length===10,'re-run after the refusal: the 10 uploaded images are reused, not uploaded again')}
  {const R=fake();R.imgFail=true;let e=null;try{await go(R,'apply')}catch(x){e=x}
    ok(e&&/ended FAILED/.test(e.message)&&R.pl.length===0,'an image Apple fails to process stops the run before any placement')}
  {const R=fake(),lines=[];await T.run({mode:'apply',only:'duo',env,fetch:R.fetch,root:ROOT,log:s=>lines.push(s),sleep:async()=>{}});
    const other=R.log.filter(l=>l.m!=='GET'&&!/appAssetLibrary|^UPLOAD$/.test(l.p||''));
    ok(R.pl.length===10&&other.length===0&&R.cats.p===null&&R.sets.length===0&&!R.review&&!R.sched&&/only the iPhone Duo screenshots/.test(lines.join('\n')),`only=duo places the 10 Duo screenshots and sends nothing else (${other.length} other writes)`);
    ok(/inputs\.only == 'duo' && '--only=duo'/.test(fs.readFileSync(path.join(ROOT,'.github','workflows','asc-metadata.yml'),'utf8')),'the workflow passes only=duo to the tool')}
  {const R=fake();R.noDuo=true;const x=await go(R,'apply');
    ok(/lists no IPHONE_DUO placement group: nothing to do/.test(x.text)&&R.pl.length===0&&R.sets.length===2,'no Duo group in Apple’s reference data: reported, the rest still done')}
  {const R=fake();R.app.attributes.bundleId='com.example.other';let e=null;try{await go(R,'apply')}catch(x){e=x}
    ok(e&&/is not io\.github/.test(e.message)&&writes(R).length===0,'another app’s record stops the run before any change')}
  ok(T.NEVER.test('/v1/reviewSubmissions')&&T.NEVER.test('/v1/reviewSubmissionItems')&&T.NEVER.test('/v1/appStoreVersionSubmissions')&&T.NEVER.test('/v1/appStoreVersionReleaseRequests')&&T.NEVER.test('/v1/appStoreVersionPhasedReleases')&&!T.NEVER.test('/v1/appScreenshots')&&!T.NEVER.test('/v1/appStoreReviewDetails'),'submission and release endpoints are refused by the tool itself');

  /* ---- the texts fit Apple's limits and the listing's rules */
  const vl=cfg.versionLocalization;
  ok(cfg.appInfo.name.length<=30&&cfg.appInfo.subtitle.length<=30&&vl.keywords.length<=100&&vl.promotionalText.length<=170&&vl.description.length<=4000&&cfg.review.notes.length<=4000&&!/, | ,/.test(vl.keywords),
    `the texts fit Apple's limits (name ${cfg.appInfo.name.length}/30, subtitle ${cfg.appInfo.subtitle.length}/30, keywords ${vl.keywords.length}/100, promotional ${vl.promotionalText.length}/170, description ${vl.description.length}/4000, notes ${cfg.review.notes.length}/4000)`);
  ok(!/claude|\bbeta\b|\btest|waistcoat|colour/i.test(JSON.stringify([cfg.appInfo,vl,cfg.whatsNew])),'no Claude, beta, test, waistcoat or British spelling in the public listing');
  ok(!vl.keywords.split(',').some(k=>cfg.appInfo.name.toLowerCase().split(' ').includes(k)),'no keyword repeats a word of the store name');
  const wf=fs.readFileSync(path.join(ROOT,'.github','workflows','asc-metadata.yml'),'utf8');
  ok(/continue-on-error: \$\{\{ github\.event_name == 'pull_request' \}\}/.test(wf)&&/inputs\.apply && github\.ref == 'refs\/heads\/main' && '--apply' \|\| '--dry-run'/.test(wf)&&!/echo[^\n]*secrets\./.test(wf),'the workflow: a dry run unless "apply" on main, pull requests never fail on GitHub, no secret echoed');
};
