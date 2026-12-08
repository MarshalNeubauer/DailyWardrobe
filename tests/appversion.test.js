// The iOS app and the worker (App Store plan N4, 2026-12-08): the app's origin capacitor://localhost is always allowed, its
// x-app-version header is logged with no KV write, and MIN_APP_VERSION answers an older iOS build 426 "Update Daily Wardrobe from
// the App Store." Old-client compatibility: with MIN_APP_VERSION set, the web app and older apps (no x-app-version) get exactly the
// answers and KV writes they get with it unset, and an iOS build at the minimum gets the web app's answers. Node only, stand-ins.
const path=require('path'),{pathToFileURL}=require('url');
module.exports=async({ok,ROOT})=>{
  const mod=await import(pathToFileURL(path.join(ROOT,'worker.js')).href),worker=mod.default;
  const realFetch=globalThis.fetch,realNow=Date.now,realLog=console.log;
  const NATIVE='capacitor://localhost',WEB='https://app.test',PNG='data:image/png;base64,iVBORw0KGgo=',OWN='own-token-own-token-own-token';
  const UPDATE='Update Daily Wardrobe from the App Store.';
  let claude=0;const logs=[];
  globalThis.fetch=async(u,init={})=>{const url=new URL(typeof u==='string'?u:u.url);if(url.hostname!=='api.anthropic.com')throw new Error('stand-in: refused '+url.hostname);
    claude++;return new Response(JSON.stringify({model:'stand-in',stop_reason:'end_turn',usage:{},content:[{type:'text',text:JSON.stringify({type:'tie',primaryColor:'navy',pattern:'solid'})}]}))};
  // a world: KV in memory with every write kept, a hub per name
  const world=(extra={})=>{
    const store=new Map(),meta=new Map(),W=[];
    const val=(v,t)=>{const tt=typeof t==='object'&&t?t.type:t;if(v==null)return null;if(tt==='json')return JSON.parse(v);if(tt==='stream')return new Response(v).body;if(tt==='arrayBuffer')return new TextEncoder().encode(v).buffer;return v};
    const KV={get:async(k,t)=>store.has(k)?val(store.get(k),t):null,getWithMetadata:async(k,t)=>({value:store.has(k)?val(store.get(k),t):null,metadata:meta.get(k)||null}),
      put:async(k,v,o)=>{W.push('put '+k);store.set(k,typeof v==='string'?v:new TextDecoder().decode(v));meta.set(k,o&&o.metadata)},delete:async k=>{W.push('del '+k);store.delete(k);meta.delete(k)},
      list:async({prefix=''}={})=>({keys:[...store.keys()].filter(k=>k.startsWith(prefix)).sort().map(name=>({name,metadata:meta.get(name)})),list_complete:true})};
    const hubs=new Map(),hubOf=n=>{if(!hubs.has(n)){const st=new Map();hubs.set(n,new mod.RenderHub({storage:{get:async k=>st.get(k),put:async(k,v)=>{st.set(k,v)},delete:async k=>{st.delete(k)},deleteAll:async()=>st.clear()}},{}))}return hubs.get(n)};
    const env={APP_TOKEN:OWN,ANTHROPIC_API_KEY:'stand-in',CLAUDE_RETRY_MS:'0',WARDROBE:KV,RENDER_HUB:{idFromName:x=>x,get:n=>({fetch:async(u,i)=>hubOf(n).fetch(new Request(u,i))})},...extra};
    // (the worker's log lines are kept while it answers; run.js's own lines go out as usual)
    const call=async(method,p,body,h={})=>{console.log=(...a)=>{logs.push(a.join(' '))};
      const r=await worker.fetch(new Request('https://w.test/'+p,{method,headers:{'x-app-token':OWN,...(body!==undefined?{'content-type':'application/json'}:{}),...h},body:body===undefined?undefined:JSON.stringify(body)}),env).finally(()=>{console.log=realLog});
      const t=await r.text();let j=null;try{j=JSON.parse(t)}catch{}const hd=Object.fromEntries([...r.headers].filter(([k])=>k!=='x-now'));return {s:r.status,t,j,h:hd}};
    return {env,W,call,store};
  };
  // what the app asks on a usual day (the owner's code: a tester's code is random, so two worlds would differ)
  const DAY=[['GET','me'],['POST','sync',{baseRev:0,day:'2026-12-08',delta:{items:[{id:'a1',type:'tie',primaryColor:'navy',pattern:'solid',updated:5}],days:[],tombstones:{}},photos:{}}],
    ['GET','sync?lite=1&since=0'],['POST','',{image:PNG}],['GET','invites'],['POST','feedback',{text:'hello'}],['GET','feedback'],['GET','nowhere']];
  const runDay=async(extra,h)=>{const w=world(extra),out=[];for(const [m,p,b] of DAY)out.push(await w.call(m,p,b,h));return {w,out}};
  try{
    Date.now=()=>1765180800000;   // 2026-12-08 08:00 UTC, the same in every world
    // ---- old-client compatibility: the web app (with an origin list and without) and an older app sending no x-app-version
    for(const [label,extra,h] of [['web app, no origin list',{},{Origin:WEB}],['web app, ALLOWED_ORIGIN set',{ALLOWED_ORIGIN:WEB},{Origin:WEB}],['an older app with no Origin',{},{}]]){
      const l0=logs.length,a=await runDay(extra,h),la=logs.slice(l0),l1=logs.length,b=await runDay({...extra,MIN_APP_VERSION:'100000'},h),lb=logs.slice(l1);
      const diff=a.out.findIndex((x,i)=>x.s!==b.out[i].s||x.t!==b.out[i].t||JSON.stringify(x.h)!==JSON.stringify(b.out[i].h));
      ok(diff<0&&a.out.every(x=>x.s!==426)&&JSON.stringify(a.w.W)===JSON.stringify(b.w.W)&&JSON.stringify(la)===JSON.stringify(lb)&&!lb.some(l=>/^app version/.test(l)),`${label}: MIN_APP_VERSION set changes nothing: same answers, headers, KV writes and log lines as unset (${a.out.map(x=>x.s).join()}; ${a.w.W.length} writes${diff<0?'':'; differs at '+DAY[diff].slice(0,2).join(' ')+': '+a.out[diff].t.slice(0,200)+' | '+b.out[diff].t.slice(0,200)})`);
    }
    // ---- an iOS build at the minimum gets the web app's answers and writes; only the CORS headers name its origin
    {const a=await runDay({ALLOWED_ORIGIN:WEB},{Origin:WEB}),logs0=logs.length,b=await runDay({ALLOWED_ORIGIN:WEB,MIN_APP_VERSION:'600'},{Origin:NATIVE,'x-app-version':'600.14'});
      ok(a.out.every((x,i)=>x.s===b.out[i].s&&x.t===b.out[i].t)&&JSON.stringify(a.w.W)===JSON.stringify(b.w.W),`an iOS build at MIN_APP_VERSION: the same answers and the same KV writes as the web app (${b.out.map(x=>x.s).join()}; ${a.w.W.length} writes either way)`);
      const h=b.out[0].h;
      ok(h['access-control-allow-origin']===NATIVE&&h.vary==='Origin'&&/x-app-version/.test(h['access-control-allow-headers']),`its answers echo capacitor://localhost, with Vary: Origin and x-app-version allowed (${JSON.stringify(h)})`);
      const mine=logs.slice(logs0).filter(l=>/^app version/.test(l));
      ok(mine.length===DAY.length&&mine.every(l=>/^app version 600\.14 native (GET|POST) \//.test(l)),`x-app-version is logged once a request, nothing stored (${mine[0]}; ${mine.length} lines)`)}
    // ---- the origin: always allowed, with or without a list; preflight allows x-app-version
    {for(const extra of [{},{ALLOWED_ORIGIN:WEB},{ALLOWED_ORIGIN:WEB+', https://b.test'}]){const w=world(extra);
        const pre=await w.call('OPTIONS','sync',undefined,{Origin:NATIVE,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type,x-app-token,x-app-version'}),me=await w.call('GET','me',undefined,{Origin:NATIVE});
        const want=extra.ALLOWED_ORIGIN?NATIVE:'*';
        ok(pre.s===200&&pre.h['access-control-allow-origin']===want&&pre.h['access-control-allow-headers']==='content-type,x-app-token,x-app-version'&&me.s===200&&me.j.id==='owner'&&me.h['access-control-allow-origin']===want,`capacitor://localhost is allowed with ALLOWED_ORIGIN ${extra.ALLOWED_ORIGIN?'"'+extra.ALLOWED_ORIGIN+'"':'unset'}: preflight and GET /me (${pre.s}, ${me.s}, ${me.h['access-control-allow-origin']})`)}
      const w=world({ALLOWED_ORIGIN:WEB}),bad=await w.call('GET','me',undefined,{Origin:'capacitor://evil'}),web=await w.call('GET','me',undefined,{Origin:WEB});
      ok(bad.s===403&&web.s===200&&web.h.vary===undefined&&web.h['access-control-allow-headers']==='content-type,x-app-token',`other origins are still refused, and a single listed origin's answers are as before (no Vary) (${bad.s}, ${web.s})`)}
    // ---- MIN_APP_VERSION: older, unnumbered and missing versions from the iOS app get 426 in plain words, before anything is read or paid
    {const w=world({ALLOWED_ORIGIN:WEB,MIN_APP_VERSION:'600'}),c0=claude,res=[];
      for(const v of ['599.99','599',undefined,'','abc','1.0.0'])res.push(await w.call('POST','',{image:PNG},{Origin:NATIVE,...(v!==undefined?{'x-app-version':v}:{})}));
      const s=await w.call('POST','sync',DAY[1][2],{Origin:NATIVE,'x-app-version':'12'});
      ok(res.concat(s).every(r=>r.s===426&&r.j.message===UPDATE&&r.j.error==='update-app'&&r.h['access-control-allow-origin']===NATIVE)&&claude===c0&&w.W.length===0,`an iOS build below MIN_APP_VERSION (599.99, 599, none, empty, "abc", "1.0.0", 12) answers 426 "${UPDATE}" with CORS headers; no Claude call, no KV write (${res.map(r=>r.s).join()},${s.s})`);
      const pre=await w.call('OPTIONS','sync',undefined,{Origin:NATIVE,'Access-Control-Request-Method':'POST'}),del=await w.call('DELETE','account',{confirm:'delete'},{Origin:NATIVE,'x-app-version':'1'});
      ok(pre.s===200&&del.s!==426,`a too-old build's preflight is answered, and it can still delete its account (DELETE /account: ${del.s})`);
      const web=await w.call('POST','',{image:PNG},{Origin:WEB,'x-app-version':'1'}),nov=await w.call('GET','me',undefined,{Origin:WEB});
      ok(web.s===200&&nov.s===200,`a web request is never refused by MIN_APP_VERSION, even naming an old version (${web.s}, ${nov.s})`);
      for(const off of [undefined,'0','',' ','x']){const w2=world({MIN_APP_VERSION:off}),r=await w2.call('GET','me',undefined,{Origin:NATIVE});
        ok(r.s===200,`MIN_APP_VERSION ${off===undefined?'unset':JSON.stringify(off)} is off: an iOS build with no version is answered (${r.s})`)}
      const at=await w.call('GET','me',undefined,{Origin:NATIVE,'x-app-version':'600'}),above=await w.call('GET','me',undefined,{Origin:NATIVE,'x-app-version':'601.2'});
      ok(at.s===200&&above.s===200,`builds at and above MIN_APP_VERSION are answered (${at.s}, ${above.s})`)}
  }finally{globalThis.fetch=realFetch;Date.now=realNow;console.log=realLog}
};
