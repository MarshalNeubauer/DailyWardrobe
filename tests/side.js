// Running a test's independent pieces side by side (R4, 2026-11-30). Most of a page test's time is waiting: for a sheet's slide to
// end (settle), a tap guard, a sync. Pieces that share nothing but the browser take the time of the longest side by side, not the sum.
// Each piece keeps its own context; the checks are the same, only their order in the output may change.

// side(list, fn, n): runs fn(item, i) for every item, at most n at a time, and waits for all of them; then throws the first error, if any
async function side(list,fn,n=list.length){
  const q=list.map((x,i)=>[x,i]),errs=[];
  await Promise.all(Array.from({length:Math.max(1,Math.min(n,q.length))},async()=>{
    for(let it;(it=q.shift())!==undefined;){try{await fn(it[0],it[1])}catch(e){errs.push(e)}}}));
  if(errs.length)throw errs[0];
}

// own(chromium): a chromium whose launch() gives a view of the file's browser whose close() closes only the contexts opened through it
// (the browser run.js hands a file closes all of that file's contexts, so a part that ended would close the others' pages)
function own(chromium){const mine=new Set();let view=null;
  return new Proxy(chromium,{get:(o,k)=>k!=='launch'?o[k]:async()=>{const b=await o.launch();
    return view||(view=new Proxy(b,{get:(t,k)=>k==='close'?async()=>{for(const c of mine)await c.close().catch(()=>{});mine.clear()}
      :k==='newContext'?async x=>{const c=await t.newContext(x);mine.add(c);return c}
      :k==='newPage'?async x=>{const c=await t.newContext(x);mine.add(c);return c.newPage()}
      :typeof t[k]==='function'?t[k].bind(t):t[k]}))}})}

// parts(t, [[name, part]…]): a joined file's parts (Round B) side by side, each with its own chromium view; a part that throws is
// reported as "threw (<name>)" and the others still run, as one after another. Only for parts that change nothing in Node itself
// (globalThis.fetch, Date.now, a module's state): those must stay one after another.
async function parts(t,list){
  await Promise.all(list.map(async([name,part])=>{try{await part({...t,chromium:own(t.chromium)})}catch(e){t.ok(false,`threw (${name}): ${e.message}`)}}))}

module.exports={side,own,parts};
