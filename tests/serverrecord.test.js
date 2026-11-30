// The server's recorded requests (R1, 2026-11-30; tests/serverrecord.js): a fixed set of requests (every route, the owner and a tester,
// success and failure, the cron runs and the queue) through the worker in Node, with every answer and every KV, Durable Object, queue
// and outside call written down. The trace must equal tests/fixtures/server-record.json, recorded from main's worker, byte for byte:
// a refactor of worker.js or worker/ that changes no behavior leaves it as it is. A deliberate change of behavior records it again
// (`node tests/serverrecord.js --write`) and says what changed in its pull request.
const path=require('path'),fs=require('fs'),os=require('os'),{spawnSync}=require('child_process');
module.exports=async({ok,ROOT})=>{
  const out=path.join(os.tmpdir(),`dw-serverrecord-${process.pid}-${Date.now()}.json`);
  const r=spawnSync(process.execPath,[path.join(ROOT,'tests','serverrecord.js'),'--root',ROOT,'--out',out],{encoding:'utf8',timeout:240000,maxBuffer:64e6});
  ok(r.status===0&&fs.existsSync(out),`the recorded requests run through the worker (exit ${r.status}${r.error?', '+r.error.message:''}${r.stderr&&!/MODULE_TYPELESS/.test(r.stderr)?': '+r.stderr.slice(0,400):''})`);
  if(r.status!==0||!fs.existsSync(out))return;
  const got=fs.readFileSync(out,'utf8').split('\n'),want=fs.readFileSync(path.join(ROOT,'tests','fixtures','server-record.json'),'utf8').split('\n');
  try{fs.unlinkSync(out)}catch{}
  // what the trace holds: every route in worker.js's ROUTES asked as the owner and as a tester, and POST /
  const src=fs.readFileSync(path.join(ROOT,'worker.js'),'utf8'),routes=[...src.slice(src.indexOf('const ROUTES')).split('\n};')[0].matchAll(/^\s*'([A-Z*]+) (\/[\w/-]*)':/gm)].map(m=>[m[1],m[2]]);
  const asked=got.filter(l=>l.startsWith('{"req":')).map(l=>JSON.parse(l.replace(/,$/,'')));
  const missing=[];
  for(const [m,p] of [...routes,['POST','/']])for(const who of ['owner','tester']){
    const hit=asked.some(q=>{const [qm,qp]=q.req.split(' ');return (m==='*'||qm===m)&&qp.split('?')[0].replace(/(.)\/$/,'$1')===p&&(who==='owner'?/^token:own-token/.test(q.as):q.as&&!/^token:/.test(q.as))});
    if(!hit)missing.push(`${m} ${p} (${who})`);
  }
  ok(routes.length>=20&&!missing.length,`the recorded requests ask every route (${routes.length} in ROUTES, and POST /) as the owner and as a tester${missing.length?': missing '+missing.join(', '):''}`);
  ok(asked.length>=600&&got.some(l=>l.startsWith('{"cron":'))&&got.some(l=>l.startsWith('{"queue":')),`the trace holds the requests (${asked.length}), the cron runs and the queue`);
  // the trace, line for line
  let i=0;while(i<got.length&&i<want.length&&got[i]===want[i])i++;
  if(i===got.length&&i===want.length){ok(true,`the worker's answers and its KV, Durable Object, queue and outside calls are byte for byte the recorded ones (${got.length} lines)`);return;}
  let j=i;while(j>0&&!/^\{"(req|step|cron|queue)"/.test(want[j]))j--;
  const cut=s=>s==null?'(the end)':s.length>600?s.slice(0,600)+'…':s;
  ok(false,`the worker's answers and calls are the recorded ones: line ${i+1} of ${want.length} differs (${got.length} now), in ${cut(want[j])}\n    recorded: ${cut(want[i])}\n    now:      ${cut(got[i])}\n    (a deliberate change of behavior: node tests/serverrecord.js --write, and say so in the pull request)`);
};
