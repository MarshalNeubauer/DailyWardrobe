/* The smoke check's summary for the workflow run's page (.github/workflows/ios.yml): node native/ci/smoke-report.js <out dir> >> $GITHUB_STEP_SUMMARY
   Fails (exit 1) only when the app itself is broken in the simulator: no results, the app didn't start (appReady), or a usage string
   is missing from the built Info.plist (iOS ends the app when the camera opens without NSCameraUsageDescription). Every other line is
   a finding for the native-mode work (N2), reported whether it passed or not. */
const fs = require('fs'), path = require('path');
const out = process.argv[2] || '.', read = f => { try { return fs.readFileSync(path.join(out, f), 'utf8'); } catch (e) { return null; } };
const lines = ['## iOS smoke check (simulator)', ''], bad = [];
const plist = read('Info.plist.txt') || '';
const KEYS = ['NSCameraUsageDescription', 'NSPhotoLibraryUsageDescription', 'NSPhotoLibraryAddUsageDescription', 'NSLocationWhenInUseUsageDescription', 'ITSAppUsesNonExemptEncryption'];
for (const k of KEYS) if (!plist.includes(k)) bad.push('Info.plist has no ' + k);
const device = (read('device.txt') || '').trim();
if (device) lines.push('Device: `' + device.replace(/\s+/g, ' ') + '`', '');
const raw = read('dw-smoke.json');
let R = null;
try { R = raw && JSON.parse(raw); } catch (e) { bad.push('dw-smoke.json does not parse: ' + e.message); }
if (!R) bad.push('no results from the page (Documents/dw-smoke.json)');
else {
  if (!R.started) bad.push('the app did not start (window.appReady never set)');
  lines.push('App started: **' + (R.started ? 'yes' : 'NO') + '** after ' + R.appReadyMs + ' ms; whole check ' + R.totalMs + ' ms', '');
  lines.push('| check | result |', '|---|---|');
  for (const [k, v] of Object.entries(R.summary || {})) lines.push('| ' + k + ' | ' + (v ? 'yes' : '**no**') + ' |');
  lines.push('', '<details><summary>Every step</summary>', '', '```json', JSON.stringify(R, null, 1).slice(0, 60000), '```', '</details>');
}
lines.push('', 'Info.plist usage strings: ' + (KEYS.every(k => plist.includes(k)) ? 'all present' : '**missing some**'));
if (bad.length) lines.push('', '### FAILED', '', ...bad.map(b => '- ' + b));
console.log(lines.join('\n'));
process.exit(bad.length ? 1 : 0);
