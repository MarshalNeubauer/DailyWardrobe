/* The smoke check's summary for the workflow run's page (.github/workflows/ios.yml): node native/ci/smoke-report.js <out dir> >> $GITHUB_STEP_SUMMARY
   Fails (exit 1) only when the app itself is broken in the simulator: no results, the app didn't start (appReady), or a usage string
   is missing from the built Info.plist (iOS ends the app when the camera opens without NSCameraUsageDescription). Every other line is
   a finding, reported whether it passed or not, except native mode (N2: smoke.js nativeMode) and the reminders (N5: smoke.js reminders), which fail it too. */
const fs = require('fs'), path = require('path');
const out = process.argv[2] || '.', read = f => { try { return fs.readFileSync(path.join(out, f), 'utf8'); } catch (e) { return null; } };
const lines = ['## iOS smoke check (simulator' + (process.argv[3] ? ': ' + process.argv[3] : '') + ')', ''], bad = [];
const plist = read('Info.plist.txt') || '';
const KEYS = ['NSCameraUsageDescription', 'NSPhotoLibraryUsageDescription', 'NSPhotoLibraryAddUsageDescription', 'NSLocationWhenInUseUsageDescription', 'NSLocationAlwaysAndWhenInUseUsageDescription', 'ITSAppUsesNonExemptEncryption'];
for (const k of KEYS) if (!plist.includes(k)) bad.push('Info.plist has no ' + k);
const device = (read('device.txt') || '').trim();
if (device) lines.push('Device: `' + device.replace(/\s+/g, ' ') + '`', '');
const raw = read('dw-smoke.json');
let R = null;
try { R = raw && JSON.parse(raw); } catch (e) { bad.push('dw-smoke.json does not parse: ' + e.message); }
if (!R) bad.push('no results from the page (Documents/dw-smoke.json)');
else {
  if (!R.started) bad.push('the app did not start (window.appReady never set)');
  // native mode (N2) is the app's own code: its check failing fails the run (the step's fields say which part)
  if (R.started && R.summary && 'nativeMode' in R.summary && !R.summary.nativeMode) bad.push('native mode (N2) failed: ' + JSON.stringify((R.steps || {}).nativeMode || {}).slice(0, 600));
  // the reminders (N5: local notifications) are the app's own code too
  if (R.started && R.summary && 'reminders' in R.summary && !R.summary.reminders) bad.push('reminders (N5) failed: ' + JSON.stringify((R.steps || {}).reminders || {}).slice(0, 600));
  // dark by default (2026-12-08): the fresh install starts dark and the status bar plugin answers
  if (R.started && R.summary && 'darkDefault' in R.summary && !R.summary.darkDefault) bad.push('dark default failed: ' + JSON.stringify((R.steps || {}).theme || {}).slice(0, 600));
  const nr = (read('notify-ready.txt') || '').trim();
  if (nr) lines.push('Before the app started: ' + nr, '');
  const rm = (R.steps || {}).reminders || {};
  if (typeof rm.readyMs === 'number') lines.push('Notification service first answered ' + Math.round(rm.readyMs / 1000) + ' s after the check asked' + (rm.ready ? ' (' + rm.ready + ')' : ''), '');
  lines.push('App started: **' + (R.started ? 'yes' : 'NO') + '** after ' + R.appReadyMs + ' ms; whole check ' + R.totalMs + ' ms', '');
  lines.push('| check | result |', '|---|---|');
  for (const [k, v] of Object.entries(R.summary || {})) lines.push('| ' + k + ' | ' + (v ? 'yes' : '**no**') + ' |');
  // the screen as the page saw it on Today (viewport in CSS px, scale, safe-area insets): a finding, not a failure
  const L = (R.steps || {}).layoutToday;
  if (L && L.viewport) lines.push('', 'Screen: viewport ' + L.viewport.join('x') + ' CSS px, screen ' + (L.screen || []).join('x') + ' at ' + L.dpr + 'x, ' + (L.portrait ? 'portrait' : 'landscape') +
    '; safe areas top ' + L.safe.top + ', right ' + L.safe.right + ', bottom ' + L.safe.bottom + ', left ' + L.safe.left + '; content column ' + JSON.stringify(L.mainContent) + ', tab bar ' + JSON.stringify(L.nav));
  const displays = read('displays.txt');
  if (displays) lines.push('', '<details><summary>Displays (simctl io enumerate)</summary>', '', '```', displays.slice(0, 4000), '```', '</details>');
  lines.push('', '<details><summary>Every step</summary>', '', '```json', JSON.stringify(R, null, 1).slice(0, 60000), '```', '</details>');
}
lines.push('', 'Info.plist usage strings: ' + (KEYS.every(k => plist.includes(k)) ? 'all present' : '**missing some**'));
if (bad.length) lines.push('', '### FAILED', '', ...bad.map(b => '- ' + b));
console.log(lines.join('\n'));
process.exit(bad.length ? 1 : 0);
