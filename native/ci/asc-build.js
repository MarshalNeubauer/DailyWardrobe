// ios.yml's upload job: asks the App Store Connect API whether the uploaded build arrived and how far Apple's processing is.
// node native/ci/asc-build.js <bundle id> <version> <build number> [wait seconds]
// Needs ASC_KEY_ID, ASC_ISSUER_ID and ASC_KEY_PATH (the .p8 written by the workflow) in the environment; prints no secret.
// Waits up to [wait seconds] (default 1800) for the build to appear and leave PROCESSING; writes a Markdown report to stdout.
// Exit 0: the build is there (VALID, or still PROCESSING when the wait ran out); 1: never appeared, FAILED or INVALID, or an API error.
'use strict';
const crypto = require('crypto');
const fs = require('fs');

const [bundleId, version, build, waitArg] = process.argv.slice(2);
const WAIT = Number(waitArg || 1800) * 1000;
const { ASC_KEY_ID: kid, ASC_ISSUER_ID: iss, ASC_KEY_PATH: keyPath } = process.env;
if (!bundleId || !version || !build || !kid || !iss || !keyPath) {
  console.log('asc-build.js: missing arguments or ASC_KEY_ID / ASC_ISSUER_ID / ASC_KEY_PATH');
  process.exit(1);
}
const key = crypto.createPrivateKey(fs.readFileSync(keyPath, 'utf8'));

const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
function token() {
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'ES256', kid, typ: 'JWT' });
  const body = b64({ iss, iat: now, exp: now + 15 * 60, aud: 'appstoreconnect-v1' });
  const sig = crypto.sign('sha256', Buffer.from(head + '.' + body), { key, dsaEncoding: 'ieee-p1363' });
  return head + '.' + body + '.' + sig.toString('base64url');
}

async function api(path) {
  const r = await fetch('https://api.appstoreconnect.apple.com' + path, { headers: { Authorization: 'Bearer ' + token() } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const errs = (j.errors || []).map((e) => `${e.status} ${e.code}: ${e.title}. ${e.detail || ''}`).join('\n') || `HTTP ${r.status}`;
    throw new Error('App Store Connect API refused ' + path.split('?')[0] + ':\n' + errs);
  }
  return j;
}

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

(async () => {
  const apps = await api('/v1/apps?filter[bundleId]=' + encodeURIComponent(bundleId) + '&fields[apps]=name,bundleId,sku');
  const app = (apps.data || []).find((a) => a.attributes.bundleId === bundleId);
  if (!app) { console.log(`No App Store Connect app with the bundle ID ${bundleId}.`); process.exit(1); }
  console.log(`### App Store Connect\n- app: ${app.attributes.name} (SKU ${app.attributes.sku}, ${bundleId})`);
  const t0 = Date.now();
  let last = null;
  for (;;) {
    const q = '/v1/builds?filter[app]=' + app.id + '&filter[version]=' + encodeURIComponent(build) +
      '&filter[preReleaseVersion.version]=' + encodeURIComponent(version) + '&include=buildBetaDetail&limit=5';
    const j = await api(q);
    const b = (j.data || [])[0];
    if (b) {
      const beta = (j.included || []).find((x) => x.type === 'buildBetaDetails');
      last = {
        state: b.attributes.processingState,
        uploaded: b.attributes.uploadedDate,
        expires: b.attributes.expirationDate,
        enc: b.attributes.usesNonExemptEncryption,
        internal: beta && beta.attributes.internalBuildState,
      };
      if (last.state !== 'PROCESSING') break;
    }
    if (Date.now() - t0 > WAIT) break;
    await sleep(30000);
  }
  const mins = ((Date.now() - t0) / 60000).toFixed(1);
  if (!last) { console.log(`- build ${version} (${build}): not found after ${mins} min`); process.exit(1); }
  console.log(`- build ${version} (${build}): processing ${last.state}; TestFlight internal ${last.internal || 'unknown'}`);
  console.log(`- uploaded ${last.uploaded}; expires ${last.expires}; usesNonExemptEncryption ${last.enc}; checked after ${mins} min`);
  process.exit(last.state === 'FAILED' || last.state === 'INVALID' ? 1 : 0);
})().catch((e) => { console.log(String(e.message || e)); process.exit(1); });
