// D1-4-01: a brand-new phone opening its invitation link connects ("Connected as …"), yet the setup's Welcome still says
// "Used the app before with an invitation link? Open that link again…" (#su-before, meant only for a phone that isn't connected).
// The Welcome was drawn before connectFromLink ended and wasn't redrawn. Lab on port 9640, fresh profile verify4-d01.
const L = require('./_v4d1-lib.js');
L.run(9640, 'd01', async (phones, info) => {
  const ph = await L.phone('d01'); phones.push(ph);
  await ph.page.goto(info.inviteLink); await ph.ready();
  let w = null; for (let i = 0; i < 40 && !w; i++) { await L.sleep(250); w = await L.guard(ph) }
  await L.sleep(4000); await L.guard(ph);
  const ev = { connected: !!w, title: await L.text(ph, '#su-title'), suBeforeShown: await L.vis(ph, '#su-before'), suBefore: await L.text(ph, '#su-before') };
  // control: the same phone reopened (now connected at draw time) leaves the line out
  await ph.reopen(info.APP); await ph.ready(); await L.sleep(3000); await L.guard(ph);
  ev.afterReopen = { title: await L.text(ph, '#su-title'), suBeforeShown: await L.vis(ph, '#su-before') };
  if (!ev.connected || !/Welcome/i.test(ev.title)) throw new Error('the link did not connect on the Welcome step: ' + JSON.stringify(ev));
  L.verdict(ev.suBeforeShown && /Open that link again/.test(ev.suBefore), ev);
});
