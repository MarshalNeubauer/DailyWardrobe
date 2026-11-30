// What one cron run asks of Cloudflare as people and phones grow (R1-b, the 2026-11-30 server survey's S-17; SERVER-SURVEY.md S-02, S-03):
// Node only, the worker with a counting KV and the push host stood in for. These checks state today's behavior (everyone in one
// invocation); the fix PRs for S-02 (the clean-up, one person per queue message) and S-03 (at most 45 pushes a run) each flip theirs.
// The free plan allows 1,000 calls to Cloudflare's services and 50 outside fetches per invocation (CLAUDE.md, CR-6-04).
const path=require('path'),{pathToFileURL}=require('url');
module.exports=async({ok,ROOT})=>{
  const mod=await import(pathToFileURL(path.join(ROOT,'worker.js')).href),worker=mod.default;
  const realFetch=globalThis.fetch;
  const world=()=>{
    const store=new Map(),meta=new Map(),C={calls:0,lists:0,puts:0,dels:0};
    const val=(v,t)=>{const tt=typeof t==='object'&&t?t.type:t;if(v==null)return null;if(tt==='json')return JSON.parse(v);if(tt==='stream')return new Response(v).body;if(tt==='arrayBuffer')return new TextEncoder().encode(v).buffer;return v};
    const KV={get:async(k,t)=>{C.calls++;return store.has(k)?val(store.get(k),t):null},getWithMetadata:async(k,t)=>{C.calls++;return {value:store.has(k)?val(store.get(k),t):null,metadata:meta.get(k)||null}},
      put:async(k,v,o)=>{C.calls++;C.puts++;store.set(k,typeof v==='string'?v:new TextDecoder().decode(v));meta.set(k,o&&o.metadata)},delete:async k=>{C.calls++;C.dels++;store.delete(k);meta.delete(k)},
      list:async({prefix='',limit=1000,cursor}={})=>{C.calls++;C.lists++;const all=[...store.keys()].filter(k=>k.startsWith(prefix)).sort(),from=+(cursor||0),page=all.slice(from,from+limit);
        return {keys:page.map(name=>({name,metadata:meta.get(name)})),list_complete:from+limit>=all.length,cursor:String(from+limit)}}};
    return {store,meta,C,KV};
  };
  const run=async(env,at)=>{const ctx={p:[],waitUntil(p){this.p.push(p)}};await worker.scheduled({scheduledTime:at},env,ctx);return Promise.all(ctx.p)};
  const hex=i=>i.toString(16).padStart(20,'0');
  try{
    // ---- S-02: the 23:00 photo clean-up does the owner and every tester in one invocation
    const gc=async(N,queued)=>{
      const w=world(),saved=Date.UTC(2026,10,29),ids=Array.from({length:N},(_,i)=>'tester'+String(i).padStart(4,'0'));
      w.store.set('invites:index',JSON.stringify({list:ids.map(id=>({id,name:id,hash:'x',created:1}))}));
      for(const ns of ['',...ids.map(id=>`u:${id}:`)]){
        const refs=Array.from({length:20},(_,i)=>'dwph:'+hex(i+1)),text=`{"rev":5,"saved":${saved},"pv":1,"revs":{},"data":${JSON.stringify({items:refs.map((r,i)=>({id:'i'+i,photo:r}))})}}`;
        w.store.set(ns+'wardrobe:v1',text);w.meta.set(ns+'wardrobe:v1',{rev:5,saved,pv:1});
        for(let d=0;d<42;d++){const k=ns+'snap:'+(d<30?`2026-11-${String(d+1).padStart(2,'0')}`:`2025-${String(d-29).padStart(2,'0')}`);w.store.set(k,text);w.meta.set(k,{rev:5,saved,pv:1})}   // 30 daily and 12 monthly copies
        for(let i=1;i<=21;i++){w.store.set(ns+'ph:'+hex(i),'"data:image/jpeg;base64,AAAA"');w.meta.set(ns+'ph:'+hex(i),{t:1})}   // (the 21st: referred to by nothing)
      }
      const sent=[],env={WARDROBE:w.KV,...(queued?{RENDER_QUEUE:{send:async b=>{sent.push(b)}}}:{})};
      const r=await run(env,Date.UTC(2026,11,1,23,5)),cron={...w.C},each=[];
      // the queue's consumer: one message an invocation (wrangler.toml max_batch_size 1)
      for(const b of sent){const c0=w.C.calls,acked=[];await worker.queue({messages:[{body:b,ack:()=>acked.push(1),retry:()=>{}}]},env);each.push({calls:w.C.calls-c0,acked:acked.length})}
      return {C:w.C,out:r[1],cron,sent,each};
    };
    const one=await gc(0),twenty=await gc(20),q20=await gc(20,true);
    ok(one.out&&one.out.owner&&one.out.owner.photos===21&&one.C.lists===3,`the clean-up of one person (a backup, 42 kept copies, 21 photos): ${one.C.calls} KV calls, ${one.C.lists} lists, ${one.C.puts} write`);
    ok(Object.keys(twenty.out).length===21&&twenty.C.calls>1000&&twenty.C.lists===63,`without the queue binding the owner and 20 testers are still cleaned up in one invocation: ${twenty.C.calls} KV calls (over the free plan's 1,000 a run), ${twenty.C.lists} lists (3 a person)`);
    // R1-h (the owner's OK, 2026-11-30): with the queue the cron sends one message a person, and each message's invocation cleans up one
    const most=Math.max(...q20.each.map(e=>e.calls));
    ok(q20.sent.length===21&&q20.sent.every(b=>typeof b.gc==='string'&&b.at===Date.UTC(2026,11,1,23,5))&&q20.cron.calls===1&&q20.cron.puts===0,`with the queue the 23:00 cron makes 1 KV call (the invitation list) and sends 21 messages, one a person, with the cron's time (${q20.cron.calls} calls, ${q20.sent.length} sent)`);
    ok(q20.each.every(e=>e.acked===1)&&most<=60&&q20.C.calls===twenty.C.calls&&q20.C.lists===twenty.C.lists&&q20.C.puts===twenty.C.puts&&q20.C.dels===twenty.C.dels,`each message's invocation cleans up one person (at most ${most} KV calls, each acked); all together the same ${q20.C.calls} calls, ${q20.C.lists} lists and ${q20.C.puts} writes as in one invocation`);
    // ---- S-03: a reminder run sends every phone due that quarter hour in one invocation
    const push=async P=>{
      const w=world();let sent=0;
      globalThis.fetch=async u=>{const h=new URL(typeof u==='string'?u:u.url).hostname;if(h==='push.example.org'){sent++;return new Response(null,{status:201})}throw new Error('stand-in: refused '+h)};
      w.store.set('push:subs',JSON.stringify({list:Array.from({length:P},(_,i)=>({id:'s'+i,ns:'',endpoint:'https://push.example.org/'+i,time:'07:00',tz:'UTC',dates:['2026-12-01'],last:null}))}));
      const env={WARDROBE:w.KV,VAPID_PUBLIC_KEY:'BLzTMavoCLdA8J14LsDjaUDk63CE054zrm0pHs67HLr-GLXVmz6ueM-zyLpHOgheWiNyutyY-g0rbr69AOk3pCI',VAPID_PRIVATE_KEY:'5Il2U6IQOzEoJhJj5euxLle88drKr5Pxk83RAQW-43Q'};
      const r=await run(env,Date.UTC(2026,11,1,7,0));
      return {sent,r:r[0],puts:w.C.puts,last:JSON.parse(w.store.get('push:subs')).list.filter(s=>s.last==='2026-12-01').length};
    };
    const p60=await push(60);
    ok(p60.sent===60&&p60.r.sent===60&&p60.puts===1&&p60.last===60,`today: 60 phones due in one quarter hour get 60 outside fetches in one invocation (over the free plan's 50), then one write of push:subs marking all 60 (${p60.sent} fetches, ${p60.puts} write)`);
    const p10=await push(10);
    ok(p10.sent===10&&p10.puts===1,`10 phones due: 10 pushes and one write (${p10.sent}, ${p10.puts})`);
  }finally{globalThis.fetch=realFetch}
};
