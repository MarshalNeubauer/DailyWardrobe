/* Copies the web app into native/www/ for the iOS app: exactly the files in sw.js's ASSETS (one list for the service worker and the
   app; './' is index.html), so the app holds the same files a phone's service worker keeps. www/ is emptied first and is git-ignored.
   Then `npx cap sync ios` (when native/ios exists) copies www/ and the plugins into the Xcode project.
     node native/copy-web.js            copy, then sync
     node native/copy-web.js --smoke    also the smoke check (smoke/smoke.js, smoke/smoke-worker.js; its tag after the entry in index.html)
     node native/copy-web.js --no-sync  copy only
   Prints the build's web version (CACHE's number), which the workflow uses for the build number. */
const fs = require('fs'), path = require('path'), {execSync} = require('child_process');
const HERE = __dirname, ROOT = path.resolve(HERE, '..'), WWW = path.join(HERE, 'www');
const args = process.argv.slice(2), smoke = args.includes('--smoke'), sync = !args.includes('--no-sync');

const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const list = /const ASSETS=\[([^\]]*)\]/.exec(sw), cache = /const CACHE='([^']+)'/.exec(sw);
if (!list || !cache) throw new Error('copy-web.js: no ASSETS or CACHE in sw.js');
const assets = [...list[1].matchAll(/'([^']+)'/g)].map(m => m[1]).filter(f => f !== './');
if (!assets.includes('index.html')) throw new Error('copy-web.js: index.html is not in ASSETS');

fs.rmSync(WWW, {recursive: true, force: true});
for (const f of assets) {
  const from = path.join(ROOT, f), to = path.join(WWW, f);
  if (!fs.existsSync(from)) throw new Error('copy-web.js: ' + f + ' is in sw.js ASSETS but not in the repo');
  fs.mkdirSync(path.dirname(to), {recursive: true});
  fs.copyFileSync(from, to);
}
if (smoke) {
  for (const f of ['smoke.js', 'smoke-worker.js']) fs.copyFileSync(path.join(HERE, 'smoke', f), path.join(WWW, f));
  const ix = path.join(WWW, 'index.html'), html = fs.readFileSync(ix, 'utf8');
  if (!html.includes('</body>')) throw new Error('copy-web.js: no </body> in index.html');
  fs.writeFileSync(ix, html.replace('</body>', '<script type="module" src="smoke.js"></script>\n</body>'));
}
const version = +cache[1].replace(/\D+/g, '');
// build: the build number Xcode is given in ios.yml (<web version>.<run number>), shown in Settings → About (about.js aboutBuild); '' off GitHub
const run = process.env.GITHUB_RUN_NUMBER, build = run ? version + '.' + run : '';
fs.writeFileSync(path.join(WWW, 'native-build.json'), JSON.stringify({web: version, cache: cache[1], build, smoke}) + '\n');
console.log('copied ' + assets.length + ' files (' + cache[1] + (smoke ? ', with the smoke check' : '') + ') to native/www');
console.log('web version ' + version);
if (sync && fs.existsSync(path.join(HERE, 'ios'))) execSync('npx cap sync ios', {cwd: HERE, stdio: 'inherit'});
