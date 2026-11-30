// What a tester's calls cost the owner today (R1-b, the 2026-11-30 server survey's S-17; SERVER-SURVEY.md S-01, S-05, S-06, S-09): Node
// only, the worker with a counting KV, a RenderHub per name and every outside host stood in for. These checks state today's behavior;
// the fix PRs for S-01 (paid calls stay counted) and S-05 (an unchanged reminder writes nothing) would flip theirs; S-09's flipped with R1-k.
const path=require('path'),{pathToFileURL}=require('url');
module.exports=async({ok,ROOT})=>{
  const mod=await import(pathToFileURL(path.join(ROOT,'worker.js')).href),worker=mod.default;
  const realFetch=globalThis.fetch;
  const PNG='data:image/png;base64,iVBORw0KGgo=';
  // a world: KV in memory with counts, a hub per name (down on request), the outside world by the test's own `out`
  const world=()=>{
    const store=new Map(),meta=new Map(),C={get:0,put:0,del:0,list:0,hub:0},puts=[];
    const val=(v,t)=>{const tt=typeof t==='object'&&t?t.type:t;if(v==null)return null;if(tt==='json')return JSON.parse(v);if(tt==='stream')return new Response(v).body;if(tt==='arrayBuffer')return new TextEncoder().encode(v).buffer;return v};
    const KV={get:async(k,t)=>{C.get++;return store.has(k)?val(store.get(k),t):null},getWithMetadata:async(k,t)=>{C.get++;return {value:store.has(k)?val(store.get(k),t):null,metadata:meta.get(k)||null}},
      put:async(k,v,o)=>{C.put++;puts.push(k);store.set(k,typeof v==='string'?v:new TextDecoder().decode(v));meta.set(k,o&&o.metadata)},delete:async k=>{C.del++;store.delete(k);meta.delete(k)},
      list:async({prefix=''}={})=>{C.list++;return {keys:[...store.keys()].filter(k=>k.startsWith(prefix)).sort().map(name=>({name,metadata:meta.get(name)})),list_complete:true}}};
    const hubs=new Map(),w={store,C,puts,KV,down:false};
    const hubOf=n=>{if(!hubs.has(n)){const st=new Map();hubs.set(n,new mod.RenderHub({storage:{get:async k=>st.get(k),put:async(k,v)=>{st.set(k,v)},delete:async k=>{st.delete(k)},deleteAll:async()=>st.clear()}},{}))}return hubs.get(n)};
    w.env={APP_TOKEN:'own-token-own-token-own-token',ANTHROPIC_API_KEY:'stand-in',CLAUDE_RETRY_MS:'0',WARDROBE:KV,
      RENDER_HUB:{idFromName:x=>x,get:n=>({fetch:async(u,i)=>{C.hub++;if(w.down)throw new Error('the Durable Object is unreachable');return hubOf(n).fetch(new Request(u,i))}})}};
    w.call=async(tok,method,p,body,signal)=>{const r=await worker.fetch(new Request('https://w.test/'+p,{method,signal,headers:{'x-app-token':tok,'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)}),w.env);const t=await r.text();let j=null;try{j=JSON.parse(t)}catch{}return {s:r.status,j,t}};
    return w;
  };
  let claude=0,answer=null,mode='ok',out=null;
  globalThis.fetch=async(u,init={})=>{
    const url=new URL(typeof u==='string'?u:u.url);
    if(out)return out(url,init);
    if(url.hostname!=='api.anthropic.com')throw new Error('stand-in: refused '+url.hostname);
    claude++;   // the request reached the API: from here it is billed, whatever happens next
    if(mode==='drop')throw Object.assign(new Error('aborted'),{name:'AbortError'});   // (the app's connection went: the test aborts its request as this throws)
    if(mode==='timeout')throw Object.assign(new Error('The operation was aborted due to timeout'),{name:'TimeoutError'});
    return new Response(JSON.stringify({model:'stand-in',stop_reason:'end_turn',usage:{},content:[{type:'text',text:JSON.stringify(answer)}]}));
  };
  try{
    // ---- S-06: with the RenderHub down, a tester's counted calls (backups too) answer 503 "Couldn't check today's limit"; the owner's go on
    {const w=world(),inv=(await w.call(w.env.APP_TOKEN,'POST','invites',{name:'Tess'})).j;answer={type:'tie',primaryColor:'navy',pattern:'solid'};
      w.down=true;claude=0;const p0=w.puts.length;
      const t=await w.call(inv.code,'POST','',{image:PNG}),s=await w.call(inv.code,'POST','sync',{baseRev:0,day:'2026-12-01',delta:{items:[],days:[],tombstones:{}},photos:{}});
      ok(t.s===503&&t.j.error==='busy'&&t.j.message==='Couldn’t check today’s limit. Try again in a moment.'&&claude===0,`hub down: a tester's photo reading answers 503 busy "Couldn’t check today’s limit. Try again in a moment." before Claude is asked (${t.s} ${t.t}, Claude ${claude})`);
      ok(s.s===503&&s.j.error==='busy'&&w.puts.length===p0,`hub down: a tester's backup is refused the same way, nothing written (${s.s} ${s.t})`);
      const o=await w.call(w.env.APP_TOKEN,'POST','sync',{baseRev:0,day:'2026-12-01',delta:{items:[{id:'a1',type:'tie',updated:1}],days:[],tombstones:{}},photos:{}});
      ok(o.s===200&&o.j.rev===1&&w.puts.includes('wardrobe:v1'),`hub down: the owner's backup goes ahead unlocked (${o.s} ${o.t})`);}
    // ---- S-01: what a tester's caps give back after Claude was reached (each billed at least for its input)
    {const w=world(),inv=(await w.call(w.env.APP_TOKEN,'POST','invites',{name:'Tess'})).j,me=async()=>(await w.call(inv.code,'GET','me')).j.used;
      answer={type:'tie',primaryColor:'navy',pattern:'solid'};
      claude=0;mode='drop';let st=[];
      for(let i=0;i<3;i++){const ac=new AbortController();const g=globalThis.fetch;globalThis.fetch=async(u,init)=>{const p=g(u,init);ac.abort();return p};st.push((await w.call(inv.code,'POST','',{image:PNG},ac.signal)).s);globalThis.fetch=g}
      let u=await me();
      ok(st.every(s=>s===499)&&claude===3&&u.tag===0,`today: a photo reading the app drops after Claude was reached answers 499 and gives the count back (${st}, Claude ${claude}, tag count ${u.tag})`);
      claude=0;mode='timeout';const t=await w.call(inv.code,'POST','',{image:PNG});u=await me();
      ok(t.s===504&&claude===1&&u.tag===0,`today: a reading that runs out of time (504) gives the count back though Claude was reached (${t.s}, tag count ${u.tag})`);
      mode='ok';claude=0;answer={kind:'pattern',plansAs:'other',existing:'other',name:'',description:'',match:'new'};
      const d=await w.call(inv.code,'POST','describe',{what:'pattern',text:'odd thing',type:'tie'});u=await me();
      ok(d.s===422&&claude===1&&u.describe===0,`today: /describe's 422 after a paid answer gives the lookup back (${d.s}, Claude ${claude}, describe count ${u.describe})`);
      answer={layout:'solid',across:null};claude=0;
      const p=await w.call(inv.code,'POST','pattern',{image:PNG,type:'tie'});u=await me();
      ok(p.s===422&&claude===1&&u.pattern===1,`/pattern's own 422 ("no pattern") keeps its count (${p.s}, pattern count ${u.pattern})`);
      answer={type:'tie',primaryColor:'navy',pattern:'solid'};claude=0;
      const ok1=await w.call(inv.code,'POST','',{image:PNG});u=await me();
      ok(ok1.s===200&&u.tag===1,`a reading Claude answers counts once (${ok1.s}, tag count ${u.tag})`);}
    // ---- S-05: POST /push writes push:subs again when nothing changed
    {const w=world();w.env={...w.env,VAPID_PUBLIC_KEY:'BLzTMavoCLdA8J14LsDjaUDk63CE054zrm0pHs67HLr-GLXVmz6ueM-zyLpHOgheWiNyutyY-g0rbr69AOk3pCI',VAPID_PRIVATE_KEY:'5Il2U6IQOzEoJhJj5euxLle88drKr5Pxk83RAQW-43Q'};
      const b={endpoint:'https://push.example.org/a',time:'07:00',tz:'UTC',dates:['2026-12-01']};
      const a=await w.call(w.env.APP_TOKEN,'POST','push',b),n0=w.C.put,a2=await w.call(w.env.APP_TOKEN,'POST','push',b);
      ok(a.s===200&&a2.s===200&&JSON.stringify(a.j)===JSON.stringify(a2.j)&&w.C.put-n0===1&&w.puts.filter(k=>k==='push:subs').length===2,`today: POST /push with the same subscription again answers the same and writes push:subs again (${w.C.put-n0} write)`);}
    // ---- S-09 (R1-k, the owner's OK, 2026-11-30): /holidays reads at most 2 MB of a calendar and keeps a country's list an hour; still uncounted
    {const w=world(),inv=(await w.call(w.env.APP_TOKEN,'POST','invites',{name:'Tess'})).j,SIZE=3e6;let asked=0,pulled=0,fail=false;
      out=url=>{if(url.hostname!=='calendar.google.com')throw new Error('stand-in: refused '+url.hostname);asked++;if(fail)throw new TypeError('fetch failed');let sent=0;
        return new Response(new ReadableStream({pull(c){if(sent>=SIZE){c.close();return}const n=Math.min(65536,SIZE-sent);sent+=n;pulled+=n;c.enqueue(new TextEncoder().encode('X'.repeat(n)))}}),{headers:{'content-type':'text/calendar'}})};
      const hub0=w.C.hub,r=await w.call(inv.code,'GET','holidays?country=nl');
      ok(r.s===404&&asked===2&&pulled<=2*(2e6+4*65536),`/holidays stops reading each calendar at about 2 MB (the stream's read-ahead aside: ${(pulled/1e6).toFixed(2)} MB of 2 × 3 MB), asks 2 calendars when the first gives nothing, answers 404 (${r.s})`);
      ok(w.C.hub===hub0,`a tester's /holidays is not counted (${w.C.hub-hub0} hub requests)`);
      const r2=await w.call(w.env.APP_TOKEN,'GET','holidays?country=nl');
      ok(r2.s===404&&asked===2,`the same country again within the hour is answered from memory, no calendar asked (${r2.s}, ${asked} asked in all)`);
      fail=true;const f1=await w.call(w.env.APP_TOKEN,'GET','holidays?country=fr'),f2=await w.call(w.env.APP_TOKEN,'GET','holidays?country=fr');
      ok(f1.s===404&&f2.s===404&&asked===6,`a country whose calendars couldn't be reached is not kept: asked again (${asked-2} asks for 2 calls)`);
      out=null;}
  }finally{globalThis.fetch=realFetch}
};
