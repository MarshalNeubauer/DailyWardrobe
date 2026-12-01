// D1-5-07: offline and online gave different Kuwait holidays. A phone with no connection works its Kuwait list out itself
// (daysoff.js builtinHolidays); once connected it gets the server's built-in list (worker/holidays.js BUILTIN_HOLIDAYS, the
// lab's calendars refused). Umm al-Qura put Eid al-Fitr 2027 and 2028 and Isra and Mi'raj in Dec 2027 a day before the server.
// One phone, Mon 2027-02-01 09:00 Kuwait: Settings' country Kuwait before joining, then joined, Kuwait again; the coming days compared.
// REPRODUCED = the coming holidays' dates differ. Lab port 9650 (verifier 5's group), fresh profile verify9-d1v5-07.
const L = require('./_v9d1-lib.js');
const T = '2027-02-01T09:00:00+03:00', TK = '2027-02-01';
const listOf = ph => ph.page.evaluate(async tk => { await HOOK.setHolidayCountry('KW');
  const h = HOOK.settings.holidays || {}; return { cc: h.country, msg: HOOK.holidayMsg, list: (h.list || []).filter(x => x.d >= tk).map(x => x.d + ' ' + x.n) } }, TK);
L.run(9650, 'd1v5-07', async (phones, info) => {
  const ph = await L.phone('d1v5-07'); phones.push(ph);
  await L.worldTime(ph, T);
  await ph.page.goto(info.APP); await ph.ready(); await L.sleep(2500);
  const conn0 = await ph.page.evaluate(() => !!localStorage.getItem('app_token'));
  const off = await listOf(ph);
  await L.join(ph, info); await L.sleep(1500);
  const conn1 = await ph.page.evaluate(() => !!localStorage.getItem('app_token'));
  const on = await listOf(ph);
  const d = l => l.map(x => x.slice(0, 10)), dOff = d(off.list), dOn = d(on.list);
  const ev = { conn0, conn1, phoneOnly: dOff.filter(x => !dOn.includes(x)), serverOnly: dOn.filter(x => !dOff.includes(x)),
    nOff: off.list.length, nOn: on.list.length, offMsg: off.msg, onMsg: on.msg, offFirst: off.list.slice(0, 4), onFirst: on.list.slice(0, 4), errors: ph.errors.slice(-4) };
  if (conn0 || !conn1 || off.cc !== 'KW' || on.cc !== 'KW' || dOff.length < 10 || dOn.length < 10) { L.log('evidence:', ev); throw new Error('the steps did not get a Kuwait list both offline and online') }
  L.verdict(ev.phoneOnly.length + ev.serverOnly.length > 0, ev);
});
