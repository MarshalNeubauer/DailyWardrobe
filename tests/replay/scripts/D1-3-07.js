// D1-3-07: sw.js answering empty (200) on the browser's update checks: the empty worker installs and waits, takes over at the next
// start, and with no fetch handler an offline start shows the browser's own error page, not the app.
// The fix (about.js aboutSwGuard): the page notices a worker that doesn't answer and fetches sw.js again until a whole one replaces
// it, so the empty one never takes over. Here the server is healthy again while the phone is still open, with no new page load (main
// waits for a later start, which the empty worker takes over first); then an offline cold start. "Offline" = the fault server drops
// every connection. Not replayed: a server sending the empty file through a whole start (nothing whole to replace it with), or an
// empty worker already in charge (repaired as on main, by the next start online: WebKit kept a worker that took over mid-session
// only after another page load).
const L = require('./_d1v3-lib.js');
const swInfo = ph => ph.page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); const ask = w => !w ? null : new Promise(res => { const ch = new MessageChannel(), t = setTimeout(() => res('no answer'), 3000); ch.port1.onmessage = e => { clearTimeout(t); res(e.data && e.data.version) }; w.postMessage({ type: 'version' }, [ch.port2]) });
  return { active: r && await ask(r.active), waiting: r && await ask(r.waiting), installing: !!(r && r.installing) } }).catch(e => 'err ' + e.message.slice(0, 60));
L.run('d1-3-07', async phones => {
  L.F.clear();
  const ph = await L.phone('d1-3-07'); phones.push(ph);
  await ph.page.goto(L.FB + 'index.html'); await L.ready(ph); await L.skipSetup(ph); await L.swOn(ph); await L.sleep(1500);
  const healthy = await swInfo(ph);
  L.F.set('sw.js', 'empty');
  for (let i = 0; i < 2; i++) { await ph.page.reload(); await L.ready(ph); await L.sleep(2500) }
  const afterEmpty = await swInfo(ph);
  L.F.clear(); await L.sleep(40000);   // the server is healthy again; the phone stays open
  const beforeOffline = await swInfo(ph);
  L.F.down = true; const off = await L.coldStart(ph);
  const offPage = await ph.page.evaluate(() => document.body ? document.body.innerText.slice(0, 60) : '').catch(() => '');
  await ph.shot('D1-3-07-offline'); L.F.clear();
  if (!(healthy.active > 0 && afterEmpty.waiting === 'no answer')) throw new Error('the empty worker never waited: ' + JSON.stringify({ healthy, afterEmpty }));
  L.verdict(off !== 'ready',{ healthy, afterEmpty, beforeOffline, offlineColdStart: off, offlinePage: offPage });
});
