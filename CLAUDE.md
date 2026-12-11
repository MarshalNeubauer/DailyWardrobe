# CLAUDE.md

## Workflow

#### Merging
- **Merge automatically.** Finished and tested: commit, push, open a PR against `main`, merge without asking, then tell the user what merged (PR link).
- **Don't merge when** tests fail, the change is unverified, the result is uncertain or partial, or the user says wait: push the branch, report, leave the PR open.
- If the branch's earlier PR is merged, start the next change from the latest `main`.
- Merge `main` into the branch; never force-push.
- GitHub Pages serves the app from `main`: a merge is a deploy.
- **Other sessions merge too.** Right before merging, fetch `main`; if it moved: 1. merge `origin/main`, resolve conflicts; 2. if `main` changed `CACHE` in `sw.js` or `PLAN_RULES` in `planner-rules.js` and this branch bumps it too, bump to one above `main`'s (equal numbers are one bump; phones would miss the second change); 3. re-run `npm test` on the result, push, then merge; failures: "Don't merge".
- **No GitHub test run on PRs** (the user dropped it to save the wait): your `npm test` on the final branch is the only gate; merge right after it passes, without waiting on or subscribing to GitHub checks.
- Never tell the user to download a backup first: the worker keeps daily backups and Settings > Roll back undoes a bad change (`snapshots.js`).
- **CLAUDE.md: one fact per line.** Add a new bullet under the file's heading instead of extending one, so parallel sessions don't edit the same line.

#### npm test and the impact map
- **`npm test` runs only the checks the change can affect** (the user's rule: never the whole suite for a small change): diffs against `origin/main`, prints what changed and why each test runs; nothing for docs only.
- `npm run test:all` runs every check; not needed before a merge; use it when the selection looks too small.
- **While working:** `node tests/run.js <name>` (or `TEST_ONLY=<name>`) runs `tests/*.test.js` files whose name contains `<name>`; `npm test` once before pushing, again only if `main` was merged in.
- Test runs rewrite `tests/impact.map` (what each test uses): commit it with the change; later sessions pick tests from it.
- **The map must be committed (enforced):** `git push` is refused while `tests/impact.map` has uncommitted changes; commit and push again; never --no-verify.
- **A changed app file needs a new `CACHE` (enforced):** phones take changed files only when `CACHE` in `sw.js` changes; `git push` is refused when a file in `sw.js`'s `ASSETS` changed and `CACHE` is not above `origin/main`'s (`cacheStale` in `tests/impact.js`; pre-push fetches `main` for up to 8 s, `PREPUSH_FETCH_MS`, else uses the local copy): merge `origin/main`, bump to one above `main`'s, `npm test`, commit, push.
- A change reaching `main` without its map or a passing `npm test` on the final files makes the next session's `npm test` run everything: run `npm test` after the last code edit and commit what it changed.
- `tests/impact.map` conflicts resolve themselves: `.gitattributes` keeps both sides (`merge=union`).

#### The small re-run after merging main
- After merging `main`, `npm test` runs only tests both `main`'s change and yours can affect ("main has moved since `npm test` last passed on this branch").
- If `main` brought only docs or code none of your tests uses: "Nothing more needs to run." and the map is stamped for the merged files: commit it, push, merge.
- It reruns your whole selection when both sides changed one file (a second `CACHE` bump in `sw.js` counts), `main` changed `tests/run.js`, `tests/impact.js` or `package.json`, or you edited after the merge.
- It needs a passing `npm test` on the branch before `main` was merged, map committed: test and commit first, then fetch and merge `main`.

#### The nightly and the cloud run (`.github/workflows/full-tests.yml`)
- **Nightly:** `npm run test:all` (Chromium and the WebKit halves) on `main` at 01:00 UTC (04:00 Kuwait) on GitHub's Ubuntu runners; deploys nothing, never gates a merge, never a PR check.
- A nightly failure emails the owner; the summary lists failing checks with their shard; logs kept 14 days (`test-log`, `shard-<i>` per shard).
- Tests run on Linux there: anything leaning on Windows (tasklist, paths) must work on both.
- **Cloud run on demand:** `npm run test:cloud` (`tools/cloud-tests.js`, `gh` signed in) runs `full-tests.yml` on the pushed branch, waits, prints the summary (failures with shard), wall-clock time and runner minutes; exit 0 when all passed.
- `npm run test:cloud -- --ref <branch|sha>` tests another ref (main's workflow if it has none); `-- --no-wait` only starts it; `-- --save-times` also writes `tests/shard-times.json`.
- By hand: gh workflow run full-tests.yml --ref <branch> (the branch's workflow), gh workflow run full-tests.yml -f ref=<branch|sha> (main's workflow on that checkout), or GitHub > Actions > "Full test run" > "Run workflow".
- **Only the nightly and runs on main fail on GitHub** (the owner: "stop GitHub from emailing me"; GitHub emails whoever started a failed run, and agents use his token): `STRICT` is `github.event_name == 'schedule' || (inputs.ref || github.ref_name) == 'main'`.
- A STRICT run (nightly, `npm run test:cloud -- --ref main`, main's workflow with -f ref=main) fails and emails on a failure.
- Any other ref always ends successful (no email): `shard` and `summary` jobs have `continue-on-error` = not STRICT; the summary step exits 0.
- The real result still shows: "## FAILED" heads the summary (with why GitHub shows success); the `verdict` job is named "verdict FAILED, N failed" and posts an error annotation.
- `node tests/shard.js --summary <dir> <N>` writes `verdict.json` ({ok, passes, failed, flaky, failures: [{shard, test}]}) and `shard-times.json` beside `summary.md` in the `test-summary` artifact.
- `tools/cloud-tests.js` exits by `verdict.json` (`readVerdict`, `passed`), not the run's conclusion; without it the run's and jobs' conclusions decide.
- `tests/shard.test.js` checks the three STRICT copies agree (env `STRICT`, both `continue-on-error`), dry-runs nightly, `--ref main`, `ref=main`, a branch and a commit, and checks the verdict file and its reader.
- `SHARDS` is 10 parallel runners, matching full-tests.yml's matrix (change both; `tests/shard.test.js` checks).
- Each shard: `npm run test:all` with `TEST_SHARD=i/N` (= `node tests/run.js --shard i/N`), `TEST_JOBS` 3, `TEST_LOCK` 0, `TEST_TIMES_OUT`; the summary job joins logs and on STRICT fails if a shard failed or never finished.
- The split (`plan` in `tests/shard.js`): each test `tests/run.js` `--keys` lists (files, built-in suites, WebKit halves) in exactly one shard, same on every runner; largest first, each to the shard whose estimate grows least (max of its seconds over `JOBS` 3 and its longest test, plus `WK_SETUP` with a WebKit half).
- `node tests/shard.js --plan` N [W] prints the split and checks the partition; `--needs-webkit i/N` says whether a shard installs WebKit.
- Balanced by `tests/shard-times.json` (per-test seconds from a cloud run; missing = the median); refresh with `npm run test:cloud -- --save-times`, commit when tests were added or grew.
- `ALONE` in `tests/shard.js` (`asmgl.test.js`) gets its own runner: it paints on SwiftShader, ~2.5x slower beside two others.
- `SHARD_WEBKIT` is 3 (full-tests.yml env; unset = 0, halves spread): WebKit halves on the last three shards, so only those install WebKit; `tests/shard.test.js` checks it is within 10% of spreading.
- `WK_SETUP` in `tests/shard.js` is 20 s (WebKit's cached packages take 13-21 s); it only shifts estimates (the printed plan, the `SHARD_WEBKIT` check).
- node_modules (keyed by package.json) and Playwright browsers are cached (actions/cache); WebKit-half shards install `chromium webkit`, others `chromium`.
- WebKit needs its apt packages, else every WebKit half fails "the browser starts".
- `tools/ci-browser-deps.sh list <browsers>` reads Playwright's package list (a stand-in `sudo` on PATH records what `install-deps` would run).
- `tools/ci-browser-deps.sh install <dir> <secs> <browsers>` installs the .deb files kept in `~/.cache/browser-apt` offline; only if that fails or none are kept, apt (update + install, `Acquire::Retries=3`, 30 s per stalled request, up to 3 tries within `<secs>`), then keeps the downloads and says `save=yes`.
- Offline: apt with no lists or sources (`Dir::State::Lists` an empty folder), then `dpkg -i` of all kept files together (apt refuses them alone on the ubuntu26 runners).
- sudo -E is refused on the runners: the script passes `env DEBIAN_FRONTEND=noninteractive`.
- Cache key `browser-apt-<ImageOS>-pw<version>-<browsers>-<hash of the package list>-<ImageVersion>`, also restored from another image version of the same list (`restore-keys`); `actions/cache/restore`, then `actions/cache/save` only after a verified install (`dpkg-query` "ii" for every package).
- The apt step never fails: missing packages fail the WebKit halves and the run (a deploy stops).
- Apt budget: 480 s with WebKit, 120 s Chromium alone (`deploy-worker.yml`, fonts).
- GitHub caches are per branch, readable from the default branch: a branch's first run uses main's cache; main never sees a branch's.

## Project

- static app served from `main` by GitHub Pages, no build step: 105 page scripts, each with its own tag in `index.html` (merge.js classic, 104 ES modules), linked by `import` and `bus.js`; module workers asm-worker.js and analysis-worker.js import some
- the server is a Cloudflare Worker (`worker.js` and ES modules in `worker/`), deployed with Wrangler
- facts by file, one current fact per bullet; when something changes, replace the fact, don't append a correction
- American English (the owner's rule) in everything a person reads (UI, toasts, errors, manifest, worker messages, Claude's writing for the owner): color, gray, pants, vest, check (not tick), canceled; dates fall back to `en-US` (locale.js `APP_LOC`)
- machine names stay British (saved wardrobes, sync, worker API and caches use them): color keys (`grey`, `lightgrey`, `darkgrey`, `midgrey`), describe kind `'colour'`, `colourHint`, band/figure `colour`, `colours`/`centre`, `spec_recolour`, `st-colours`, `COLOUR_RULES`, `colourSchema`
- keys shown to people go through a display map: core.js `COLOR_NAMES` (`grey` → gray, `lightgrey` → light gray, `slate` → dark slate blue-gray); type `pants` is "Pants" in `TYPES`
- the Claude prompts (worker/tag.js `CLAUDE_SYSTEM`, worker/describe.js `DESCRIBE_SYSTEM`) end "Write every word the owner reads (name, why, ask, hints) in American English."; a sentence naming a color key keeps it ("between charcoal and grey"); tailoring words stay (trousers, mac, trainers)
- the spreadsheet import (`kit-import.js`) still reads British headers and words (Colour, Second colour, trousers, waistcoat, trainers, grey)

### `index.html`

- markup, four inline scripts (three in the head, the entry last) and the script tags
- Settings button: a drawn gear (`svg.hgear`, 1em, `currentColor`); the ⚙ character showed as a lilac emoji
- `darkreader-lock` meta opts out of Dark Reader (the user's phone may run it); keep it
- `#sr-live` (`aria-live="polite"`, visually hidden): the one live region for changes without a toast (app.js `announce`)
- Settings category heads are `<h3 class="scat-h">` (VoiceOver rotor); `#cfg-workdays` / `#cfg-blazer` are `role="group"` named "Workdays" / "Blazer days"
- Add's `#add-for` (`role="status"`, hidden unless asked): "Adding a belt: …" after Today's "Add one" (add-sheet.js `renderAddFor`)
- `#n-stats` shows the `#stats` page, titled Insights, with no ‹
- no inline handlers: controls use `data-act` / `data-act-change` / `data-act-keydown` / `data-act-focus` (`act.js`); tests find controls by id or `data-act` (`header .hbtns button[data-act="setOpenTap"]`)

#### the load model
- each page script has its own tag, all fetched at once (iOS 16.4 has no modulepreload): merge.js classic `defer` (worker/backup.js imports it), the rest `type="module"`; they run in document order after parsing, before `DOMContentLoaded`
- so the page draws and takes taps before scripts run, with `document.readyState` `'interactive'`: nothing at load may assume it precedes the first paint (app.js `afterDom` keeps its own flag)
- before first paint, three head scripts: saved theme (`data-theme` from localStorage `theme`; dark unless 'light' or 'auto'), text size (`--tscale`; `bigtext` class at 1.3+) and the start-up catcher; styles.css is a blocking link; the theme glyph (theme.js), `--navx` (app.js `fitNav`) and body `owner` class come after
- text size follows iPhone Larger Text: `-apple-system-body` size / 17, kept .85–1.5 (the owner's 150% cap), re-measured on `pageshow` and return; 1 elsewhere
- **all or nothing** (the owner's decision): the entry, an inline module last on the page, imports every page module in tag order, then `if(self.DW_MERGE){window.dwEntry=1;startUp()}`; any page file failing to load, parse, link or run stops it (merge.js via `DW_MERGE`), so start-up never starts; no per-file protection
- the entry's imports change neither fetches nor run order (each file already ran from its tag)
- a new page script goes in the entry's imports (tests/retry.test.js) and `tests/load-contract.json` `files` (modload)

#### the start-up catcher (head script)
- standalone; hears a script failing to load (`error` on the tag, capture) and any uncaught error or rejection before `window.appReady`
- no `dwEntry` at `DOMContentLoaded`: refetches the app's files and reloads once, ~1.5 s after the failure (`DW_RETRY_NOW` skips the wait)
- refresh: with sw.js in control its `{type:'refresh'}`, taking a newer published version at once (the owner's O2: `{newer:true}` → `registration.update()`, `skipWaiting`, reload on `controllerchange`); without, each tag's file, the three workers and calparse.js with cache "reload" (GitHub Pages' `max-age=600`); never a cache-busting query (a second module)
- loop guard: sessionStorage `dw_retry` holds the retry time; a failure within 2 minutes shows the card at once; without sessionStorage the address carries `?dwretry=<time>` (hash and `#invite=` kept); start.js `retryDone` clears both at `appReady`; one retry per tab or launch
- the card in `#today` (`#start-fail`, `role="alert"`): "The app couldn’t start. Your wardrobe is safe on this phone: nothing was deleted. Check your connection, then try again." with Try again (same refresh and reload, never automatic)
- after the entry ran: an error heard and Today empty 4 s after `load` shows the card; never over a drawn Today or the no-storage page; a later start-up overwrites it; start.js `startFailed` handles failures inside start-up
- a slow start isn't a failure: while `window.startBusy` it rechecks every 4 s, up to a minute
- a stalled load is one (D1-3-04): before `DOMContentLoaded`, no new Resource Timing entry for `STALL` (12 s) while visible → the retry (or the card within its 2 minutes), noted "no answer in 12 s: <files with no entry>"; a slow connection keeps entries coming
- late failures (the owner's O1): the painting worker, analysis-worker.js or cal-worker.js not loading (a plain `Event`), or calendar.js's `import('./calparse.js')` failing, call toast.js `loadFailed`: once per page "Something didn’t load." with Reload, files refreshed in the background (`dwLoad` refresh); Reload keeps Add's cards (`add-keep`) and runs `dwLoad` reload; each feature keeps its fallback (painting, ranking, What to buy on the page; the calendar says it couldn't read)
- report (localStorage `err_log`): "Start-up: reloaded once: …" (retry), "Start-up: the app didn’t start: …" (card), naming the failed file; written within 3 s, the reload waits for it
- naming: "x.js: <error>"; an unloadable module fires `error` on every tag whose graph reaches it, so failed tags are refetched and the silent one named ("not loaded: about.js (404)", "(no answer)" offline, "(loads now)" by Resource Timing mid-deploy); WebKit's link error names no file, so the importer of the missing name is found
- tests/retry.test.js (both engines): every failure kind in any page file stops start-up, one reload then the card, the report names the file; a guardless catcher fails it by looping

#### the security policy
- the owner asked for it: `<meta http-equiv="Content-Security-Policy">` right after the charset (GitHub Pages sets no headers; a meta policy has no `frame-ancestors` or report-only)
- `default-src 'self'`, `script-src 'self'` plus the sha256 of each of the four inline scripts, `worker-src 'self'`, `style-src 'self' 'unsafe-inline'`, `img-src 'self' data: blob:`, `media-src 'self' data: blob:`, `connect-src 'self' https: data: blob: http://localhost:* http://127.0.0.1:*`, `font-src`/`manifest-src 'self'`, `frame-src 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`
- any change to an inline script's text, even a comment, needs its new hash or the browser refuses it; `tests/csp.test.js` prints the hash
- `connect-src` allows any https (the server address is typed in Settings; Add's "Photo or link" fetches any site); loopback http for a local server; pictures arrive as data: or blob:
- `style-src` keeps `'unsafe-inline'`: code writes style attributes, tests add style tags
- tests: injecting an inline script needs `bypassCSP:true`; never eval in the page; pass `waitForFunction` a function, not a string (WebKit); serve test pictures from the app's address
- `tests/csp.test.js`: policy, hashes, no code compiled from text; on both engines no `securitypolicyviolation` anywhere in the app; injected or changed scripts refused

#### modules and globals
- a page file reads another's names only by `import {…} from './x.js';` (after its bus.js import) or through bus.js
- only start.js's `startUp` goes on `globalThis` from a module; `tests/bridge.test.js` `GLOBALS` lists the 23 page globals with reasons: `startUp`, `appReady`, `startBusy`, `dwEntry`, `dwLoad`, `outfitMannequinSvg`, `mqData`, `MQ_RAW`, `DW_MERGE`, test switches (`AI_TEST_OK`, `ASM_CM_SIZE`, `ASM_NO_WORKER`, `ASM_TEST_OFF`, `DW_ANDROID`, `DW_BROWSER`, `DW_IOS`, `DW_STANDALONE`, `SETT_DEBUG`, `SETUP_AUTO`, `SYNC_OLD`, `SYNC_SEND_TEST`, `TEST_PLAN`) and `HOOK`; fails on an unlisted or unused one; merge.js's top-level names are page globals too
- `typeof` reads only for globals that may be missing: browser features (`ResizeObserver`, `AbortController`, `OffscreenCanvas` …), `outfitMannequinSvg`, merge.js's names (core.js `setHash`) and the painter's listed functions (their text is the fingerprint)
- tests and tools reach module names only through `HOOK`: each file's `globalThis.HOOK=` line holds test-only names (getters, setters where a test assigns); the app never reads it; `BARE_READS_CHECK` fails a bare global read; `READS_KEPT` lists test files running an older build
- an app file never assigns another's top-level name: it calls the owner's setter (`setWardrobe`, `setSel`, `setView`, `setEditing`, `setRestoring`, `setAsmOut`, `setWeather`, `setDbConn` …); imported `let`s are read live
- tests can't replace a module's function: they answer requests, hold or count store writes, or watch the DOM; `tests/actsindex.test.js` and `tests/restacts.test.js` watch the handler the markup names (`VIA`, `__via`): renaming a handler needs the row changed
- `tools/visit-measure.js` can't trace calls inside modules (`UNTRACED`); `--skip-untraced` measures anyway
- shared helpers live in the lowest file all readers may import: core.js (`fmtDay`, `keyDate`, `esc`, `inviteOver`, `isConnected`, `MONTH_MS`, `MONTH_EASE`, care words, account and Home Screen checks …), app.js (`cardOf`, `cardAt`, `cardIx`, `qAt`, `editing`, `imgOf`, store-failure words), days.js (`lockIds`, `releaseLocks`, `clearLocks`), ui.js (sheet swipe, box folds, `noMotion`, `itemGoneTell`)
- a tap handler and its `acts({…})` entry sit beside what it calls: `tagSet` in add-card.js; `accDelTap`, `accAddTap`, `custNewTap`, `openColForm`, `openPatForm` in colpick.js; `refineAgain`, `patternAgain` in tagging.js; the card's Skip, Stop, Try again and Fill it in by hand in add.js
- Playwright's WebKit empties Cache Storage on a test profile's reload: a test of the kept sharp copies (`dw-keep-tagimg`) keeps and reads them in one page

#### the run order
- each tag's graph runs depth first, imports in order, skipping a file already running (a cycle): a file runs after all it imports; in a cycle the earliest tag runs last; `tests/modload.test.js` computes it (`runOrder`) on both engines
- a new import changes the order only if it reaches a file not yet run; its place among imports matters; check with `node tests/run.js <name>` for runorder and modload
- orders that matter (`tests/runorder.test.js`): window keydown: ui.js's two capture listeners, safety.js's, colpick.js's, then kit.js's bubbling one; `#today`: today-picture.js's touch and click before today-gestures.js's; `visibilitychange`, `pagehide`, `online`: sync.js's last; `load`: wardrobe.js's after-pull fixes before calendar.js's; `invite-ended`: the Backup line, then the account box
- what holds them: colpick.js imports ui.js; today-gestures.js imports today-picture.js; kit.js's listener bubbles; sync.js adds listeners in `syncStart`, `startUp`'s first step; account.js's hook calls sync-status.js `showSyncStatus`, then `acctEndedUI`
- start.js's `import './add.js'` and kit.js's import of add.js (first of its Add imports) enter the Add group through add.js, keeping add-keep.js's import of add.js a cycle's way back
- the Add page and item sheet are one cycle: itemsheet.js's tag is first, so it runs last
- no sync before `startUp`; wardrobe.js's and cost.js's flush on hide precede a sync, account.js's `online` precedes sync.js's

#### the load contract (`tests/load-contract.json`)
- every page file must load; holds `files` (page scripts in tag order), `layers`, `lazy`, `optional`, `workers`
- `layers`, lowest first: base (merge, bus) < data (core, planner-rules, planner-dials, planner, analysis, detect, srgb, who, photo-keys, tag-request, app, days, today-plan, locks, measure, add-ids, pattern-read, look-base, pickscore, safety, sync, sync-photos, snapshots, backupfile, migrate, add-keep, tagging, fav) < ui (back, act, toast, ui, nav, locale, theme) < painter (asm-*, mannequin, mq/*, draw-tex, draw-accessories, draw-clothes, draw) < screens (the rest) < start
- rule 1: a file imports only its own or a lower layer, an earlier tag, or (a cycle's way back) a later-running file
- rule 2: no cycle runs code at load: imports of later-running files (the screens cycle, the Add group, asm-color.js ↔ asm-gl.js, draw.js ↔ asm-look.js) are used only inside functions
- rule 3: the painting worker's closure is `workers` plus srgb.js and bus.js
- `lazy`: calparse.js (calendar.js `calHere` uses `import()` where no Worker can start); `optional`: `look-on` (core.js also runs in analysis-worker.js, which lacks look-base.js)
- `tests/modload.test.js` (both engines): the static rules with planted breaks, each script running to its end in order, taps while loading, a slow start

### `styles.css`

#### Tokens and structure
- tokens: one `:root` block, one dark block (`@media (prefers-color-scheme:dark){:root:not([data-theme=light])}`) and the same values under `:root[data-theme=dark]` (theme button): a new dark color goes in both
- order: tokens, then components, each opened by a one-line comment; no dated or audit-tagged comments
- component color tokens: `--fab-shadow`, `--rd-ok`, `--fr-ring`
- z-index tokens: `--z-fab` 40, `--z-toast-low` 50, `--z-busy` 60, `--z-nav` 900, `--z-item` 950, `--z-over-item` 960, `--z-setup` 980, `--z-settings` 1000, `--z-sheet` 1101, `--z-color` 1201, `--z-reading` 1206, `--z-kit` 2000, `--z-chooser` 2011, `--z-toast` 2050, `--z-ask` 2101; a backdrop is its layer less one (`calc(var(--z-sheet) - 1)`)
- text-size tokens: `--fs-2xs` .6875rem, `--fs-xs` .75rem, `--fs-12h` .78125rem, `--fs-s` .8125rem, `--fs-b` .875rem, `--fs-m` .9375rem, `--fs-l` 1rem, `--fs-xl` 1.125rem, `--fs-2xl` 1.375rem; rarer sizes stay literal (snapping needs its own screenshots)
- text sizes are rem, SVG labels px; `tests/back.test.js` refuses a px text size; `html{font-size:calc(var(--tscale,1) * 100%)}`: set `--tscale` to try a size
- `[hidden]{display:none!important}` is the one hidden-attribute rule

#### Design system and shared components
- every page but Today (`:is(#wardrobe,#item-view,#add,#stats,#pack,#care,#settings-modal)`): `.phead` (22px title, `.pcount`, `.pback`), 44px controls (`--ctl-h`/`--in-h`), radius 12px controls / 14px cards, bordered cards, `.pri` filled, `.danger` red outline
- its rules start `:where(#wardrobe,…,#settings-modal)` with `:is(button,.btn)` / `:is(select,input…)` inside: above global resets, level with a page's class rule, so order decides with no `!important`; the select's `padding-right:8px` is `:is(select,input[type=text]):is(select)`
- `tests/stylea11y.test.js` fails on `:is(#…)`, `!important` back in freed rules, a per-element `[hidden]` patch or an unused class (delete a feature's rules with it); checks focus, contrast, tap sizes, side safe areas in both themes; `tests/uipages.test.js` sizes and sideways scroll at 320/466/626px
- bottom sheets share one rule (`#pick-sheet,#ask-sheet,#col-sheet,#cu-sheet,#rd-sheet,#nps-sheet,#shop-sheet`, off screen until `.on`); backdrops one (`inset:0`, 50% black); Settings, setup and tour one
- the fold card (`.mbox`, `.month-link`, `.mltxt`, `.mpanel`, `.mpanel-in`, `.chev`) styles Today's cards and Settings' categories; Today's sizes under `:where(#today)`
- Settings' panels pad with two spacers inside the clip (`.mpanel-in::before`), not animated padding; settings.js `toggleCat` writes summaries after the fold moves (480 ms; the owner found it choppy otherwise)
- class groups: `.nostore`, `.tagfail`; reading sheet (`.ivrd`, `.rdcost`, `.rdgo`, `#rd-sheet`, `.rdcard`, `.rdtag`, `.rdbtns`, `.rdalt`, `.rdbar`, `.rdbusy`, `.rddone`, `.rdlink`); new color/pattern sheets (cn-prefixed, `.cpnewt`, `.custadd`); Wardrobe (`.wfind`, `.wsearch`, `.wclear`, `.wsort`, `.wwear`, `.wnone`, `.named`, `.wfld`, `.wnotes`, `.morein`)
- Settings dropdowns are full width under their label (`.srow select`); its sticky header is opaque
- setup switches are ink when on, like Settings' dress-code switches
- the folded score list (`#sbox:not(.open) #spanel .mpanel-in`) is `visibility:hidden` (not read or tabbed)

#### Colors and contrast
- `--field`: card color on light, page color on dark, for every input, select, textarea (the owner's choice)
- list swatches and thumbnails have a `--swatch-edge` border (navy and charcoal vanished on the dark card)
- `--acc-ink` #7a5900 on light (`--acc` #d9a21b is 2.1:1), `--acc` on dark: accent text (`.linkbtn`, weather link, Settings icons); fills, borders, tab bar keep `--acc`
- `--danger` #e2695f on dark; `.ask-danger` keeps #c0473f
- `--fline` (#7a8288 / #6b7883) is every field border (3:1); placeholders `--mut`; focus ring `--acc-ink`; `--ok-ink` (#1b7043 / #4fb07a) for "Best match", "Very close"; `.conn-tick` and "Better outfits" #24704a; `.hrow.wk` not faded
- 4.5:1 text: "Add without a photo" subtitle `--mut`; item sheet pills `--mut` 30% `--ink`, "In rotation" `--ck-good` 20% `--ink`; `.conf.medium` dark text on gold
- dark: empty checklist rings (`.fr-tick`) `--mut`

#### Toast and the Wardrobe's +
- `#toast`: `--z-toast`, `width:max-content`, `overflow-wrap:anywhere` (button `flex:none`, Undo stays on screen); faded it is `visibility:hidden`
- with the Wardrobe's + showing the toast sits above it (`body:not(.iv-on):has(main:not([inert]) #wardrobe:not([hidden])) #toast`; the owner: Undo floated over the +), else 12px above the tab bar
- the Wardrobe's + (`#ward-add`, the owner's ask; bottom right for the thumb): 56px ink circle (`aria-label` "Add to wardrobe") in main after the pages (not in `#wardrobe`, whose animation transforms it), 16px above the tab bar at the content column's right edge; shown by `#wardrobe:not([hidden]) ~ #ward-add`, hidden under `main[inert]` and `body.iv-on`; pops in only under `prefers-reduced-motion:no-preference`; `#wardrobe` has 76px bottom padding; `tests/wardfab.test.js`

#### Motion, tap sizes, small screens
- reduced motion: score checks, pieces rows and month days animate only under `prefers-reduced-motion:no-preference`; `.chev` turns at once
- 44px tap targets via `::after` past the box: day arrows, a piece's ⇄ and − (46px wide, `min(-4px, 50% - 23px)`), type chips, header buttons, a toast's Undo, `.linkbtn` (9px above/below), Settings' day buttons (-3px), the Wore pill (-11px); a piece row's `.rowtap` 44px via padding and -2px margin (a `position:relative` `::after` broke a pants pick on WebKit); Insights' type rows `min-height:44px`; month day cells unchanged
- side safe areas `--sal` / `--sar` pad header, tab bar, tour, import sheet, setup, Settings' header, no-photo bar and no-storage page
- narrow screens (150% zoom = 268px) and large text: a Today pieces row under 15rem puts the piece under its label (`#today .row` wraps, `clamp(4.25rem, (15rem - 100%) * 999, 100%)`; a container query broke scrolling on WebKit); Settings' day buttons go 4 + 3 below 16.5rem (`.sgroup:has(>.days)`); item sheet and Add fields `max(58%, min(8.5rem, 72%))`; `.pick-nm` breaks long words
- at 340px and under, tab names (`min(.9375rem, max(15px, 5.6vw))`) and header title (`min(1.3125rem, 7vw)`, may wrap) shrink; Today's cards grow when titles wrap (`height:auto`, min 76px); card titles and lines grow with Larger Text only as width allows (`min(1rem, max(16px, 4.6vw))`, `min(.8125rem, max(13px, 3.75vw))`)
- the item sheet title wraps to two lines (three with `html.bigtext`); `.colnm` wraps
- landscape phone (`orientation:landscape`, height ≤ 500px): the picker takes the full height, six pieces across
- side safe areas on portrait and near-square screens (`max-aspect-ratio:8/5`, the iPhone Duo's displays; N12): main's sides, the bottom sheets (`left`/`right` = `--sal`/`--sar`), Settings', setup's and the item sheet's insides, the toast and busy pill, and the centered panels from 600px stay clear of `--sal`/`--sar`; with no side inset every value equals the old one; landscape iPhones (aspect over 1.6) keep theirs; `tests/duoinsets.test.js`
- `tools/cssdiff.js` proves a stylesheet change looks the same: every computed property (and `::before`, `::after`, `::placeholder`, `::marker`) and box under origin/main's styles.css vs the checkout's, 34 screens in 15 cells on the replay lab's WebKit iPhone; `--empty`, `--show <out>`, `--shots <dir>`

### `merge.js`

- the merge rules, one copy for app and server: items and days field by field (`mergeItem`, `mergeDay`, `dayWins`), settings by setting and entry (`mergeSettingsBy`, `SET_SPLIT`, `setEntries`, `setJoin`, `mergeSplit`), snapshots (`mergeStateBy`) and their fingerprint (`stateSig`); helpers `stamp`, `fsOk`, `fieldStamp`, `itemBase`, `tombWins`, `sameVal`, `fsPack`, `setHash`, `setKeys`, `setStampOf`, `subOk`, `subStampOf`, `dayFlat`, `dayUnflat`, `dayStamp`
- classic, no DOM, storage, other files' names or `import`/`export`; its names are page globals; as a module (worker/backup.js, analysis-worker.js) its last line hands them over as `globalThis.DW_MERGE`; in sw.js `ASSETS`
- app/server differences are options: `mergeStateBy(a, b, o)` / `mergeSettingsBy(a, b, o)` with `o.now` (clock forgetting 180-day-old deletions), `o.old` (unkeyed settings copies, `keySettings`), `o.num` (numeric stamps), `o.lax` (skip junk), `o.drop` (the server's `sampleOnly`); `stateSig(s, lax)`; defaults are the app's
- a change here deploys to the server (worker/backup.js imports it); `tests/deploy.test.js` checks the deploy workflow covers every app file the worker imports
- `tests/mergeshared.test.js`: 3,000 seeded random wardrobes merged both ways agree in app (merge.js + core.js) and server (`mergeLite`); server-only cases; no rule copies in core.js or backup.js
- vm tests running core.js alone and tools/fill-material.js load merge.js first; tests/backup-storage.test.js copies it beside its old-worker copy
- `tests/replay/scripts/CR-6-12.js` (port 9320): phones on old apps (26cd8b1, 7a28f96, c4a549b) back up to today's worker and today's app gets their pieces; `CR612_WORKER=<checkout>` compares KV writes
- `tests/setmeta.test.js`: bus.js's `SET_META` equals `DW_MERGE.SET_META` value by value

### `bus.js`

- the notice board: how a file reaches one it may not import (contract rule 1, 2 or 3) without naming it; use an import wherever the rules allow
- imports nothing, keeps nothing on the page; the first module tag, after merge.js
- exports `on`, `emit` (topics), `serve`, `ask`, `askFor`, `served`, `need`, `needFn` (sockets), `register`, `runHooks`, `slotsOf` (hooks) and `SET_META` (`['updated','ks','kh','kse','khe']`, for core.js `cleanSettings` and `takeSettings`); `tests/bus.test.js` fails on an unused export
- choose: `import` when allowed; a socket for a call the rules refuse or `look-on`; a hook for a lower file's moment higher features join; `emit` for a lower file reporting an event

#### Topics
- `on(topic, fn)` pins fn once; `emit(topic, ...args)` calls them in pin (run) order, returns the count, runs all even if one throws, then rethrows the first; fns pinned mid-announcement run from the next
- the 7: `backup-changed` (sync.js → sync-status.js), `figure-cloth` (draw.js → today.js `figCuDone`), `page-showing`, `page-back`, `sub-opening`, `sub-back` (nav.js → settings.js), `card-changed` (Add files and account.js → add.js `renderAdd`); bus.test `TOPICS` fails on drift

#### Sockets
- `serve(name, fn)` (last wins; non-functions ignored); `ask(name, ...args)` answers, or `undefined` if unserved; `askFor` is `ask` for files that also use app.js's `ask()` (the server request); `served(name)`; errors reach the caller
- `need` / `needFn(name)` throw a ReferenceError when unserved (only before the server ran, e.g. a tap while loading); the 10: app.js's `toast` and `tell`, nav.js's `today-draw` (router `today:needFn('today-draw')`), photo-keys.js's `meta-put` and `txs`, ui.js's `settings-close`, `picker-close`, `cat-toggle`, `settings-extras`, `settings-open`
- each owner serves in one line near its file's end; bus.test `SOCKETS` lists server, askers and purpose, and fails on an unlisted socket, other servers or askers, two servers, or one never asked
- the 38 sockets and why each isn't an import:
  - rule 1 (lower layer or later tag): app.js's `toast`, `tell`, `kit-user-edit`; ui.js's `ai-consent` (app.js `aiGate`) and those of account.js (`invite-checking`, `acct-why`, `connect-link`, `acct-fail-text`), add-sheet.js (`nps-id`, `nps-inert`, `nps-asking`, `nps-cancel`), settings.js and history.js; pattern-read.js's `limit-note`; safety.js's `app-version`; days.js's `remind-soon`; nav.js's `add-draw`, `today-draw`, `item-open`, `item-draw`; toast.js's `item-open`; the painter's `refresh-today`, `plan-on`; sync.js's `today-busy`
  - `add-keep` (pattern-read.js, toast.js) and `kit-quiet` (add-keep.js): add-keep.js's import of add.js would stop being a cycle's way back
  - `sync-soon` (app.js, days.js, locks.js), `sync-redraw` (pattern-read.js), `backed-up-words` (ui.js): importing sync.js early would run 40+ files elsewhere
  - care.js's `remind-soon`: remind.js would run before wardrobe.js and the hide-time reminder copy would beat a just-typed name's save
  - checklist.js's `item-open`/`item-draw`: an import would move photos.js and sync.js
  - photo-keys.js's `meta-put`, `txs`, `ended-answer`, `invite-ended`: lab/gl-bench.html runs photo-keys.js without app.js
  - `load-failed` (assemble.js → toast.js): rule 3; `look-on`: optional by design
- `types/sockets.d.ts` types the registry: `interface Sockets` (38, each the served function's type), `interface Needs` (10), `interface Hooks` (6), `interface Slots`; written by `node tools/sockets-dts.js` (untypable inline arrows in `WRITTEN`; `--check` prints counts); never loaded
- bus.js's JSDoc types every call: names `keyof Sockets` / `keyof Needs`, arguments `Args<Sockets[K]>`, answers `ReturnType<…>`; `npm run typecheck` (0 errors) catches wrong names, arguments, answer fields; `Args<F>` turns `any` params into `{}` so a missing argument is caught despite non-strict tsconfig
- served functions with parameters carry inline `@param` JSDoc (optional where callers pass fewer); a `let` starting null types as `any`
- to add a socket (only where no import is allowed): export the function, `serve('name', fn)` at the file's end, ask it, add its `SOCKETS` row, run `node tools/sockets-dts.js`, then `npm run typecheck`

#### Hooks
- `register(feature, {moment: fn})` (first call sets run order); `runHooks(name, ...args)` calls each in order, returns the answers (all run, first error rethrown); `slotsOf(name)` merges the parts hooks answer (`'page-shown': ()=>({setupYield})`), each called where it belongs (`P.setupYield?.()`)
- each registering file ends with one `register('<its file's name>', {…})`; the 6 moments: run, `wardrobe-changed` (18 runners; itemsheet.js's `renderWardrobe`) and `invite-ended` (app.js `inviteEnded`; account.js's hook); slots, `start-safety` (safety.js: add-keep.js, wardrobe.js, kit.js), `synced` (sync.js: item-view.js), `page-shown` (nav.js: item-view.js, itemsheet.js, add-sheet.js, setup.js, shop.js, stats.js, pack.js), `sync-send` (sync.js: kit.js); bus.test `HOOKS` fails on drift, a double or misnamed register, or one not last
- `serve`/`register` lines and JSDoc are never inside a listed painter function's text, so the fingerprint holds

### `core.js`

- imports only bus.js (`ask`/`served` for `look-on` in `tagTypesNow`; `SET_META`); Node tests running core.js alone (tests/appsrc.js) never call `tagTypesNow`; those joining merge.js and core.js blank the import and use merge.js's `SET_META`
- the app's merge parts: `MERGE_APP` ({now: nowMs, old: keySettings}), `mergeState(a, b)`, `mergeSettings(a, b)` over merge.js's rules, and the stamps made on save (`itemFields`, `dayFields`, `keySettings`, `stampSettings`, `subStamp`, `keySplit`, `takeSettings`, `stampAllSettings`)
- `bg` is unused (ESLint); left in
- `APP_LOC` is locale.js's: core.js can't read `navigator` at load in the Node tests' vm

#### Stamps and records
- `nowMs()` is the phone's time corrected by `clockSkew` (localStorage `clock_skew`); every stamp uses it; `nextStamp(prev)` always exceeds the stamp it replaces, so an edit or deletion beats its copy whatever the clocks
- `nowMs()` never goes backwards in a page's life (D1-6-01: a clock set back stamped edits hours old, losing silently to another phone): at least the time at load (or at the last `setClockSkew`) plus `performance.now()` since (`clockSteady`, `clockBase`, `clockAnchor`); none in a vm or worker without `performance`
- `nextStamp` is also above the last stamp this phone made (`stampTop`, localStorage `stamp_top`, across restarts); `setClockSkew` re-anchors and lowers `stampTop` to now when it was ahead
- `takeSettings` drops settings marked removed (`kh` '-') from memory too
- `cleanState` checks what comes in (`restoreBackup`, `syncLite`, full sync, `rollBack`) and what syncs send; per-field (`item.fs`, `day.fs`) and settings stamps pass; prose keeps quotes (`recProse`), only `< > \`` removed; a `hex` key's value must be a hex color; worker/records.js `proseOk`, `recCheck` match; `tests/records.test.js`

#### Pictures and pieces
- `TEXTURE_TYPES` (suit, blazer, pants, shirt, tie) can have a fabric close-up `texture` at `TEX_MAX` 1536 px (the owner's ask: at 640 a fine twill aliased into a false check), refused under `TEX_MIN_PX` 200 on its short side
- `PH_MAX` 1536 (JPEG .85): an item's photo (the owner asked for larger); photos are stored one by one on the server, fetched when needed (sync.js)
- `METAL_OPTS`: metal 'other' reads "Gunmetal" in dropdowns (`metalWord`)
- `watchText(w)` drops a style's stock layout with the owner's Details
- socks: `PATS_BY`/`PAT_ALIAS` socks (argyle, stripe, polka-dot, ribbed, birdseye, nailhead, clock, herringbone, other); `hasPat('socks')`; toe cap `item.toeColor` (a key or 'none'; `REC_COLS`); second and third colors are the pattern's; `sockToe(i)` reads an older sock's plain `secondaryColor`; `sockToeKey`, `sockPatterned(i)`; itemsheet.js `sete` keeps 'none'; `tests/sockpatterns.test.js`

#### Camouflage
- a pattern of suits, blazers, pants, shirts and the uniform blouse (`PATS_BY`, the worker's `SUIT_PATS` and lists); `camoPat(p)`: the pattern, an own pattern based on it, or one named or described as camouflage (`CAMO_RE`: camo, multicam, ocp, woodland…)
- `camoField(N, shares, seed)`: seamless N x N map of color indexes (0 = largest share, the ground): each other color a smooth noise field over `CAMO_OCT` octaves (from 5 cells) on a wrapping lattice, read through a slow wrapping displacement (`CAMO_WARP` .09: organic edges); from the smallest share up each takes the pixels where its field is highest until it covers its share; seeded, memoized (`camoMemo`); shared by drawings and painter
- `camoImage` softens edges with two wrapping box blurs (`CAMO_SOFT` .005 of the tile) and a faint grain (`CAMO_GRAIN`); `CAMO_V` 2 is in the tile and look keys
- OCP (the owner: "one fixed OCP look" for his uniform blouse and OCP pants): `isOcp(i)` (camouflage blouse, pants marked camo 'ocp', or an own pattern named or described OCP, Scorpion or MultiCam) gets detect.js `ocpSett`: `OCP_CAMO`'s five colors and shares (tan ground, green, brown, light sand, dark brown) whatever was tagged or read; its seed carries `OCP_V` (bump when the look changes)
- `ocpImage`: the Scorpion look, finer and more broken than `camoImage` (the owner found generic camo too blobby): green and brown areas wider than tall with fragmented edges, light sand islands and dark brown flecks, a fine vertical streak in every edge, a one-pixel soft edge, thread grain; shares by histogram threshold; seamless, memoized per seed (`ocpMemo`); matched to his photo at 1 px per mm
- `camoPants(b)`: the combat boot's camouflage-pants rule, also used by the uniform blouse

#### Text helpers
- `esc()` escapes `'` too
- `prettyCols` builds its color-name pattern on first use and after `applyCustom` (else "a owntaupe tie")

### `planner-rules.js`

- per-piece and pair rules: color families (`FAM`/`fam`), `withColRun`/`pcol`, `SH`, clothing rules, occasions, socks, leather, pocket squares, favorites, real mistakes, `accMetal`, `occTop`, `spokenCol`; imports core.js only; only declares at load; in sw.js `ASSETS` (the worker runs offline); own `HOOK` line

#### `PLAN_RULES`
- `PLAN_RULES` is 33 (here; planner.js re-exports it)
- bump it whenever a change alters how outfits are chosen (scoring, groups, rotation); say what the new number changes in the commit message (the code comment's "PLAN_RULES history" section of CLAUDE.md is gone; `git log -L` on the line shows each bump)
- a bump releases only the week's locks and the app's own recorded pieces after today on the next start (`checkPlanRules()` -> `replanFuture(true)`, history.js); swaps, skips, vest choices and kept trips stay, so never skip a bump; Settings' "Re-plan upcoming days" does the same on demand
- its toast "The planner was updated…" shows only when days changed and the wardrobe can dress a day (`wardShort()` false)

#### Real mistakes
- one test each, shared by planner, score and notes: `patsHard`, `shirtJacketHard`, `tieFlat`/`tieAsShirt`/`tieShirtHard`, `blackOnBlack`, `pantsAsJacket`, `oneColor`, `shoeSuits` (`shoeScore` above `SHOE_LINE` -50)
- `clothesHard`: those decided by jacket, pants, shirt and tie, plus pants with no suiting shoes (`shoeOk`)
- `idsAhead(r)` flags an older record with pieces written ahead (`ids` with `force`/`skip`, not `edited`, `auto` or `worn:true`, `updated` before the day): `planSim` and `simFixedAhead` don't freeze it; `recordDays` re-records it with `auto`

#### Shoes and leather
- `SHOE_FIT` in `shoeScore` by `shoeCtx`: oxford anything; derby -4, loafer -8 with a suit; boots -60 suit, -20 dress pants; sneakers -60 either
- sneakers only with chinos or jeans; white/neutral suit any color (`SNEAKER_COLS`), no belt match (`beltFit` 0); `tests/casual.test.js`
- combat boots: `COMBAT_FIT` (6) with camouflage pants, under `SHOE_LINE` otherwise ("combat boots go with camouflage pants"); `beltFit` 0; `tests/combatboot.test.js`
- `shoeClash` (black shoes under brown/tan/olive, other shoes with a black suit) costs `SHOE_CLASH` (60), past -50; the Shoes reason names the jacket clash first ("a black suit needs black shoes"), then pants, then style
- with a suit formality wins (the owner): suede `SUIT_SUEDE` (30), strap and metal count `SHOE_WATCH` (half)
- `watchFit`/`metalSame`: two-tone matches gold and silver (also planner.js `metalPref`)
- seasons from tropical wool, cashmere, moleskin, melton, wool ties; nubuck is suede; canvas belts go with suede; silk-knot cufflinks
- `beltWait` (shoes): the belt a pair waits for ("black smooth leather belt"), named in Variety, Insights' never-worn reason and the shoes-two-days line

#### Clips, cufflinks, accents
- enamel clips (`clipMetal` null) follow the tie (`enamelPref`; the owner: most clips were never planned): tie's 2nd/3rd color `ENAMEL_ACCENT` 11 (beats silver), tie's own or near color `ENAMEL_TONE` 8, else `ENAMEL_CLASH` -5; `tests/planner-rules.test.js`
- a gold, rose gold or gunmetal clip is planned only when watch and buckle are that metal too (`clipAllowed`, `CLIP_OFF`; the owner: "keep gold off"); a hand-picked clip stays; no clip on a waistcoat day
- `accMetal` (c, tie, watch, belt): clip/cufflink metal vs watch and buckle, also in pickscore.js `fitRule`
- accents count weaker where tie and cufflinks match (`ACC_ECHO`, `ENAMEL_MINOR`)

#### Pocket squares
- `pocketScore`: jacket on only; never the tie's color family and pattern (`psSameTie`); a non-white tie/shirt/jacket color `PS_ECHO` 8 (+`PS_ECHO_ACC` 2 tie accents, -`PS_TONE` 3 tie's own color); white/cream plain, border or woven `PS_WHITE` 6; else `PS_CLASH` -6; planned at >= `PS_MIN` 0; formal white +-`PS_FORMAL` 8; funeral plain white only; `rb` rest, `PS_AGAIN` 4; picks and locks always worn
- pickscore.js `FOLLOW` re-picks it after a jacket, tie or shirt swap; `tests/dress.test.js` GOLD leaves out the `pocket` slot

#### Socks
- bold (`SOCK_BOLD`: argyle, stripe, polka-dot, other) is a pattern (`sockPatScore`: -`SOCK_BUSY` 14 with two bold, -`SOCK_SAME` 10 same type and scale, -`SOCK_NEAR` 3 other scale); +`SOCK_ECHO_TIE` 5 / +`SOCK_ECHO_SHIRT` 3 echo, +`SOCK_CASUAL` 4 casual, -`SOCK_SUIT` 3 suit, -`SOCK_FORMAL` 25 formal/wedding/funeral; quiet knits score as plain; `sockScore` (bot, sh, s, echo, ctx) with ctx `season`
- `sockBright` (red, pink, purple, gold; chroma > 40 except burgundy; L* > 62 and chroma > 12) costs `SOCK_FORMAL` on formal days (`sockDayScore`), Socks 2/5
- `sockMatFit`/`SOCK_MAT`: wool and cashmere in cold; cotton, bamboo, silk blend in heat; +-`SOCK_MAT_PTS` 2
- `sockEcho`: +4 for shirt or tie color groups (neutrals out), behind the pants' color

#### Colors and harmony
- steel blue is mid-tone, not `darkShirt` (cutoff 95)
- `HARM`: black/charcoal/gray/silver ties with navy, charcoal, gray jackets (charcoal and gray with brown, charcoal with tan); brown/rust/olive on gray and charcoal, brown on brown, light blue on gray, brown with tan, gold and cream on gray and navy
- light ties (`tieLum` >= `TIE_LIGHT` 150) add the best `LIGHT_TIE_SHIRTS` (4) shirts at least `TIE_LIGHT_GAP` (40) darker to the shortlist
- a tie's look bar fades from .6 to 1.4 turns of rest (`TIE_DUE`)
- `BLAZER_TROUSERS`: mid blue under tan, brown, gray; black pants -20 only where the jacket's list lacks them
- `settings.darkShirts` (`darkMode()`: 'some' default, 'often', 'never'; settings.js `setDarkShirts`): often = dark shirt under a light jacket like white, plus a mid-tone jacket (L >= 80) 40+ lighter; never = only when nothing else
- formal days take the white shirt: `formalShirt` counts color and pattern `FORMAL_SHIRT_K` (3) times (French cuffs once)
- core.js `occOf(rec)`: formal in `rec.formal`, wedding/funeral/casual in `rec.occasion`; rules in `OCC`, `formalTop`, `formalShirt`, `formalTie`; `occTop` (oc, j, season) for `jscore` and `aheadOccSuit`
- reasons speak a piece's own color (`spokenCol` = `primaryCol` via `prettyCols`); rules read `planCol`

#### Odd vests
- odd vests (the owner's ask, 2026-12-01): a suit worn with the vest of another three-piece suit; `oddVestRate(suit, vest)` -> {ok, score, why, dl, de, checks: {contrast, family, pattern, weight, season}}, `oddVests(list, suit)` -> at most `ODD_MAX` (3) with score >= `ODD_MIN` (70), best first; pure; the plan wears one now and then (planner.js `simOddVest`)
- rules: vest at least `ODD_DL` (12) L* darker and `ODD_DE` (11) dE00 away; families by `ODD_MIX` (charcoal/black/navy on gray, navy/charcoal on navy, brown on brown/tan); black only on gray (`ODD_BLACK` 20 off the score); never two `PAT_TYPE` patterns; same `oddWeight` (material; skipped when missing); no warm with cold `itemSeason`

#### Camouflage and the uniform
- `PAT_TYPE` camouflage 'camo', scale 3 (bold, large); off formal days and occasions: `formalTop`, a funeral's and a wedding's jacket lose 60/60/40 on it
- a uniform (the owner: "the military requires you to wear both together"): camo shirt and pants planned together; `patsOf` counts camouflage worn together as one pattern (no clash in `patternScore`, `clothesHard`, planner.js `rateOutfit`); same-color and contrast terms skip a camouflage pair (`camoUniform`); a camouflage shirt or pants with a plain piece, or a camouflage shirt under a non-camouflage jacket, costs `UNIFORM_SPLIT` (40) in `clothesScore`

#### Repeats
- the previous workday's jacket color group (`jacketGroup`, `colourRepeat`) costs `JKT_SAME` (60) x `topGw` = ((others of the day's kind)/(the group's own))^3, max 1; no dominant group keeps it full; `tests/jacketcolour.test.js`
- gunmetal jackets are gray (`JKT_GROUP`); two very dark jackets running are "dark again" (`darkJkt`: `DARK_JKT` or under `JKT_VDARK` 34/255)
- `shirtRepeat`/`tieRepeat` likewise (white and light blue mild; `shirtLook`/`tieLook` group dark shirts and black-to-silver ties); a tie color never repeats on consecutive workdays
- the same tie never within three workdays (the owner): `TIE_GAP` (18) one to three back (`prev3`); the day before's very tie `TIE_NEXT` (20) more; `tests/planner-repeats.test.js`
- `lookRepeat`: same jacket group, shirt look and tie look as either of the last two workdays
- `comboRepeat`: each jacket's last two outfits; capped at `COMBO_CAP` (12) for a tie other than the day before's (`comboCost`)
- `pairRepeat`: same tie with the same `shirtGroup` within `PAIR_DAYS` (10) workdays costs `PAIR_GAP` (5), any jacket (`pairs` in `planSim`); `tests/pairrepeat.test.js`
- `aheadTie`: fixed ties ahead cost as the same distance back; `aheadShirt`: `shirtRepeat` likewise plus `NEXT_SHIRT` (40) for the very shirt next workday or within `settings.laundryDays`

#### Locks and favorites
- locks carry `rec.lockAt`; one made while a `LOCK_TYPES` type had under `LOCK_THIN` (3) in rotation is let go once one is added (`lockStale`; locks.js `lockUpcoming` relocks)
- favorites: `favRead()` (memoized), `FAV_REST_K`, `FAV_TIE`, `FAV_LOOK_REST`, `FAV_WEEK`

### `planner-dials.js`

- the score dials: `DIAL_KEYS` (six; the card's row shrinks to fit 320 px), `DIAL_NAMES`, `DIAL_OF_CHECK`, `DIAL_RULES`, `dCol`, `pairSeen`, `FRESH_FULL`, `INT_W`, `dialLook`; imports core.js and planner-rules.js; own `HOOK` line
- `dialHarmony`, `dialTexture`, `dialFreshness`, `dialVariety` (last `PAIR_DAYS` workdays), `dialOccasion`, `dialInterest` each return {v, why}
- parts are 0-1 with weights (`dialSum`); words only for the card; stretched by `DIAL_K` (Harmony 2, Occasion 1.8, Freshness 1.4)
- `dialLook` = Harmony + Texture + Occasion + `INT_W` (.5) x Interest x `dLin`(Harmony, `INT_GATE` 65, 80); `tests/scoredials.test.js`
- Harmony: shirt vs jacket (lightness, `shirtScore`), tie vs shirt (`TIE_ON_SHIRT`), tie vs jacket (`HARM`, accents), `pairScore`, `psEcho`, `sockScore`, metals, color count; 1 for a favorite tie-shirt pair unless the tie vanishes (`favPair`); the blouse uniform counts as one
- `dialInterest` (the owner: the #1 was "the most basic possible suit"): color echo 30 (`INT_ECHO` 12/18 dE00, `INT_ECHO_L` 20), working patterns 25, jacket with character 20, shirt beyond plain white 15, non-black shoes 10
- Freshness: fully fresh after `FRESH_FULL` days (14, shoes 7) or the type's turn (scorecard.js `dialCycle`) if shorter
- Freshness words: given the day (scorecard.js passes `sel`), a piece at the 60-day cap added under 60 days before is "not worn yet" (`dNew`), never "60+ days"; the number is unchanged
- a piece named by "the …" in the reasons goes through `dWho(i, o, word)`: "navy suit", or, when another piece of its type has the same color, what differs from all of them: pattern ("navy pinstripe suit", "plain navy suit"), shade (`item.shade`: "darker navy suit"), brand, name ("white shirt “White shirt 2”"); nothing differs: the short form (D1-5-05; replay D1-5-05)
- generic color statements ("navy is not a classic partner for a gray jacket", Variety's "A white shirt two workdays ago too") keep `dCol`
- Occasion on an ordinary suit day: any suit >= .85 (dark up to 1 by `formalTop`), camouflage 0 (the owner: "A warm taupe suit isn't formal as a suit?"); boots are the uniform's shoes
- Texture: `surfOf` (`SURF_PAT`, `SURF_MAT`, `SURF_TIE`, rougher wins) -> 42 + 40 x spread + 20 x roughest, patterns one +18, two kinds +16/+24, one kind two scales +6, one kind one scale -30, three -40; a bold sock (`sockBold`) is a pattern

### `planner.js`

- outfit planning and scoring, no DOM (also in the analysis worker): "Another outfit", `outfit`, `rateOutfit`, `lookLeather`, `planLook`, `rankLooks`, `frozenOutfit`, `planSim`, `buildPlan`
- imports `planner-rules.js` and `planner-dials.js` and re-exports their names (`export {…}`), so importers (analysis.js, analysis-worker.js, the screens) import planner.js only
- `tests/run.js` `PURE` and the fixed plan's files (`fixedOf` in `tests/run.js`, `tests/impact.js`) name all three planner files

#### How `outfit()` is built
- six steps in order: `dayPools` (dress code, occasion, rest, picks, skips, lock, wash, each slot's `pool`, `take`), `chooseJacket`, the waistcoat, `chooseClothes` (pants, shirt, tie), `chooseLeather` (shoes, belt, watch), `chooseAccessories` (socks, clip, cufflinks, pocket square, coat), `outfitNotes`
- steps share the day through `dayPools`' object (`c`), copied to locals for hot loops; don't reorder: each `take`s its pieces, so rest counts earlier steps' pieces as worn
- `chooseClothes` = `clothesPick` + `takeClothes`; `chooseLeather` = `leatherPick` + the takes
- `dayPools` runs `dayDress` (dress code, occasion, the jacket kind), `dayRest` (`since`, `rest`, `over`, `rb`, `fv`), `dayHandPicks`, `dayWash`, `dayLock`, `dayPool`, `dayTake` (`take`, `untake`, `argBest`, `best`), `dayShoes` (`S`, `shoeOk`), in that order
- `clothesPick` runs `clothesShortlist` (`Ps`, `Ss`, `Ts`), `clothesCands` (every combination's `q`), `clothesRepeats` (`rOf`, `realRep`), `clothesLook` (`lookC`, `lookCost`), `clothesChooser` (the window), and `clothesReroll` on an "Another outfit" day
- reads `settings.vestMode` once per call
- a hand-pick piece is worn only from that day's pick for its slot, in rotation (`hpTop`, `hpShirt`, `hpBot`); a casual top sets `noT` (`casPick`); a casual jacket makes a blazer day; tests/fixedplan.js leaves them out too
- `o.rolled` (outfit and frozenOutfit) comes from `rec.roll`; the painting takes the rolled master
- no real mistake while a clean outfit exists: the jacket pick needs a clean outfit (`jacketClean`, stops at the first; checks the jacket-and-one-piece parts of `clothesHard` outside its loop), and a hard window best yields to the best clean combination however far down; `tests/planner-rules.test.js`
- the previous workday's jacket costs `JKT_AGAIN` (30; `simSumUp` `jid`); a funeral's black suit or a formal day's dark one still wins
- speed: each piece's own terms once (`P1`/`S1`/`X1`), rotation only inside the window, summed in the same order (identical plans)
- jacket notes kept apart (`jnote`, `o.jn`, not enumerable) so `takeOff` drops only those
- `shoesWhyUnused`: the never-worn shoes sentence for stats.js `whyUnused` and dress.js `dressWhyUnused`

#### Simulation
- every month from two months back is simulated from one shared start; resumable (`planSim(start).upTo(day)`; `buildPlan(y,m)` runs one from `planStart`)
- the day loop compares day numbers (`di`), not dates (clocks jumping at midnight)
- only items in rotation are planned (`by` filters `inRotation`); what-to-buy runs the same planner
- no days before the wardrobe began (`wardStart`)
- frozen past days look pieces up in the full wardrobe (`frozenOutfit`); a since-deleted piece sets `o.gone` and the day is rated without it (no "Complete outfit" mistake)
- dated on-the-way items join the day after they arrive (`byOn(n)`)
- every day gets `o.ctx` = {prev: the last two workdays' `simSumUp`, `prev3`, n}; `prev` stays two long (Variety reads it all); "Not worn" days skipped, jacketless worn days kept (no jacket group, which `colourRepeat`/`lookRepeat` skip); `simRemember` keeps each jacket's `hist` to its own days
- a day with no jacket of its kind takes the other kind; no suit or blazer: pants, shirt and tie
- locks go through `simLockOf` (`lockStale`) in `simPlanDay` and `simFixedAhead`
- `planSim` keeps its state in one object (`simStart`: `by`, `byOn`, `last`, `plan`, `prev`, `prev3`, `pairs`, `hist`, `d`, the favorites' `favW`, `wn`, `favN`)
- the loop: `simUpTo` → `simWorkday` (frozen or `simPlanDay`) → `simWorn` (`simSumUp`, `simRemember`, `simFavNote`); `peek` is `simPeek`; `restoreLast` puts rest counts back
- `simPeek` (the picker's labels, Suggest another) plans the days within `PEEK_BACK` (10) before k again with the tried record in place (`s.over`, read by the look-ahead through `recAt`), from the state kept at the window's start (`simSnap`/`simBack`), as a real pick re-plans them; planning k alone labeled a suit "Best match" that lowered the score on days the week's lock doesn't hold (W2-17-03, seen under load before the locks were written; the replay now also checks with the locks set aside)
- look-ahead: `simFixedAhead` with `aheadClothes`, `aheadOccSuit`, `aheadBlazerDue`
- favorite looks: `simFavDay` → `simFavPick` (`simFavAhead`, `favLookFits`); `favFree`

#### Rest and rotation
- a never-worn piece has full rest but creeps only from its `added` day (`fresh`); `tests/freshrest.test.js`
- rest creeps past caps (`over`: 0.01/day in `rb`, 0.05 shirts and pants, 0.2 jackets, up to 300 days)
- a tie's creep is capped (`TIE_CREEP_MAX` 9, `TIE_CREEP` .03/day after 30 days), under `TIE_GAP`
- a never-worn, not-yet-planned tie has no look bar (`fadeTie` 0)
- odd pants rest up to 60 days (`ptRest`); a jacket pinned to one of the next 3 workdays is held back before it
- out of season (`seasonFit` -15) only when nothing else (`offSeason`); a suit whose only suiting shoes were worn yesterday loses 10 (`shoeBound`)
- every shirt in the wash: `washed` takes the one washed longest ago

#### Look-ahead
- `simFixedAhead` returns ties and shirts fixed on the next 3 workdays (`fx`: `simSumUp`s with `w` 0-2 and `n`; picked, moved, worn or locked; "Not worn" left out); a locked jacket counts; the next fixed day's color is avoided and the suit before a blazer day avoids the due blazer's color; `tests/planner-repeats.test.js` (`realPlanner`)

#### The look in the plan
- in `chooseClothes`, among window outfits (`QWIN` 8 of the best `clothesScore`) repeating nothing (`realRep`), the look costs in two parts (`lookCost`), each beyond `LOOK_FREE` (3); then rest and soft repeats choose
- the look is `dialLook` with the leather `lookLeather` gives, shared with `rankLooks` (`tests/lookplan.test.js`)
- part 1 (`LOOK_PAIR` 3/point): shortfall from the best window outfit any one of its pieces makes; part 2 (`LOOK_K` 2/point): shortfall from the best outfit whose pieces all rested `LOOK_RESTED` (.75) of their turn, fading out at two turns (`due`)
- two parts because either alone let one shirt or the ties hog the rotation (`tests/rotation-pause.test.js`)
- `realRep`: tie within three workdays or its color the day before (`tieRepeat` 15+), the shirt of the workday before or after (two each way with over three shirts), ties/shirts fixed ahead (`aheadTie` `TIE_GAP`+, `aheadShirt` `NEXT_SHIRT`+), `pairRepeat`, `lookRepeat` 20+, `comboRepeat` 15+; if all repeat, no look term
- formal days, weddings and funerals choose without the look, within `FORMAL_QWIN` (3) not `QWIN` (`tests/occasions.test.js`)
- speed: `planLook` returns the day's look function; `colRun.lw` / `colRun.look` cache per run

#### Another outfit
- the owner's placement B (row: scorecard.js `rerollHtml`; taps: history.js `rerollWear`): `rec.reroll` = turned-down looks, oldest first, {top, shirt, tie, bot} ids, at most `RR_MAX` (20); read for that day only (`rerollOf` -> `c.rr`)
- `rerollOf` gives none on a day locked as shown (the tap drops the lock; `lockUpcoming` relocks), a kept trip, formal day, wedding or funeral
- `rerollPick(c)`: each allowed jacket (`chooseJacket` with true), ordered not turned down, not held ahead, not the workday before's first, each with `clothesPick`; key: floor cleared, then new jacket, then tier
- `rerollTiers`: 0 clears the floor with a new shirt and tie, 1 clears the floor, 2 breaks no rule, 3 not turned down, 4 any; a turned-down look matches on every piece it names (pants only without a jacket, `has`)
- the floor (`rrFloor`, `rrMemo`): the look at rank max(1, floor(M/2)) of the day's rule-clean outfits (`dayLooks`), so the card reads N <= M/2; tiers 0-1 must clear it with the real leather (`leatherPick`)
- nothing above the floor: best of the rest with `rerollLow` (not enumerable) -> toast "No more strong outfits for today: this is the best one left."
- when a tier's choice has a tie worn on the three workdays before, one not worn then is taken instead from the same tier (tier 0: then tier 1) (`clothesReroll`, `tAgain`; audit D1-5-03); only such rerolled days change, so no `PLAN_RULES` bump
- `favFree` treats `rec.reroll` as a pin; `simPlanDay`'s `o.overrides` counts it (Reset card); `tests/reroll.test.js`

#### Favorites in the plan
- with no favorites (`favRead()` of `settings.fav`) nothing here runs
- a favorite piece's rest counts x `FAV_REST_K` (1.25) in `dayPools` (`since` and written `rest` stay real); `FAV_TIE` (1) in `argBest` and `chooseClothes` wins ties within a point
- a favorite look returns (`favW`, `favN`, `simFavPick`, `simFavDay`, `simFavAhead`) after `FAV_LOOK_REST` (15) workdays, at most one per `FAV_WEEK` (7) days, only on a from-today workday that pins nothing (`favFree`), all pieces in rotation, in season, out of the wash, no usual repeat; longest-rested first
- pinned through `day.fav` (into `force`), kept only if planned as that look with no real mistake, else rest is restored; the outfit carries `favDue`; `pairRepeat` and `comboRepeat` don't stop it

#### Pants and shoes
- pants by day (`botFits`): formal/wedding/funeral dress pants; blazer day dress pants or chinos, jeans only with `settings.dress.jeans` ("Jeans with a blazer", off by default); no jacket any kind
- `shoeOk` (in `dayPools`): shoes suiting the pants (not patent, `shoeScore` above -50); on a rainy day it leaves suede out while a smooth pair exists, so jacket and clothes steer to what a smooth pair suits
- combat boots only when picked (`hpShoes`, used by `chooseLeather` alone)
- pants or a suit with no suiting shoes cost `NO_SHOES` (40) in the pants shortlist, outfit window and jacket choice (`noShoes`); still planned, with a note, when nothing else; in the shoe choice unsuiting shoes cost `NO_SHOES` more, so they lose to a pair with no matching belt (30)
- yesterday's pair costs `SHOE_AGAIN` (25) when another suits: above the halved strap/metal swing (20), below no matching belt (30)
- rain beats a repeat, not a real shoe mistake (the owner): no suede/nubuck in rain while another suiting pair is left; if only suede suits it is worn with the rain note (`RAIN_SUEDE` 60: above `SHOE_AGAIN`, below `NO_SHOES` and patent's -200); picks and packed suede stay; the note says picked, packed, or "suede shoes are the only ones you have for today"
- `metalWord`: metals as people say them ("other" is gunmetal) in "The silver watch and the gunmetal belt buckle are different metals." (analysis.js matches "different metals")

#### Occasions and dress code
- an occasion's suit outweighs rotation; the one right suit is held back the days before
- a funeral tie with a motif loses 6 more (a navy stripe before navy dots); a patterned stand-in's note says a plain black tie is right
- `casual`: no jacket, tie, clip or vest (`o.top` null, shirt judged against the pants)
- dress code: without jackets every workday is like `casual` (`noJ`, `day.nojkt`), with a tie if ties are worn; without ties (`noT`) no tie or clip, pinned/locked ties ignored; formal days and occasions dressed in full (`full`); "No jacket or tie" has neither

#### Laundry
- `settings.laundryDays` (default 1, 0 off; Settings -> Care): shirts worn within it are left out (`washing`, `washed` in `pool`) unless none else; forced shirts stay; an occasion's shirt outweighs it (`tests/weather.test.js`); a lock with a washing shirt drops when another is free

#### Locks, taking off, waistcoats
- `rec.lock`: `pool` returns the locked piece unless forced or skipped; a locked jacket sets the day's kind; the whole lock drops if a piece left the pool or the forecast turned against it
- a kept trip's lock (`rec.trip`) never drops that way: a gone piece frees its slot only (shoes take belt and socks); rain or season against a packed piece keeps it with a note (`tripOff`); `tests/planreview.test.js`
- taking off: `rec.off` = {top, tie}; `outfit()` plans as usual and `takeOff` (o, off, `untake`) removes at the end: the jacket takes waistcoat and square, a suit's pants stay (`o.bot` = suit, `o.suitDay` false, `o.suitBot` true), taken-off pieces aren't worn (`untake`); sets `o.off`, `o.offKind`; `frozenOutfit` sets them from `rec.off`
- a pocket square off alone: `rec.off.pocket` / `o.off.pocket`
- a suit's jacket off: other pants are a pick (`force.bot`; the owner: "my pants are locked and I can't swap them out"), worn via `sep` with the suit untaken (`o.offSuit`); notes remade for the outfit worn (`sepNotes`); a frozen day reads "Suit" from `rec.kind`; `tests/takeoff.test.js`
- no waistcoat without a tie (the owner: "No one should ever wear a vest and no tie"): `vest` only with a tie, whatever `vestMode`/`rec.vest`; past days keep their record

#### Odd vests in the plan
- the owner's ask (2026-12-01, "update my plan to incorporate"): `simOddVest` (after `simWorn` in `simWorkday`) may put another suit's vest on an ordinary vest day of a suit: `o.vestOf`, `o.oddPlan`, `o.oddWhy`; the outfit itself is chosen as always (same ids with or without; `tests/oddvestplan.test.js`)
- only `oddVests` pairs among suits in rotation that day, from today on, at most one in `ODD_WEEK` (7) days (an owner's or locked odd vest ahead counts, `simOddAhead`); none on an occasion, formal day, pick, swap, reroll, piece off, kind, trip, favorite look or not-worn day
- the vest's suit: not the jacket of the workday before or after (`simNextJacket` plans the next one with rest put back), not due or one wear from due (`careLimit`; `cw` counts recorded wears since `cleaned` plus planned ones from today, a suit at its limit taken as cleaned; `oddCareSeed`, `simOddWorn`)
- best score first; a pair returns only after `ODD_WEEK` x min(pairs - 1, `ODD_TURNS` 3) days
- the owner's choice wins (`rec.vest` boolean: `rec.vestOf` while `oddVestRate` passes, else the matching vest); a locked day wears its `lock.vestOf` (days.js `lockIds` adds it for `o.oddPlan`), none in an older lock; frozen days read `rec.vestOf` (`frozenOutfit`)
- history.js `vestRec` records the plan's odd vest as `rec.vestOf` on past and today's records (not over the owner's); pack.js packs "X’s vest"

#### No learning from changes
- the planner never learns from swaps, picks or corrections (the owner: "I don't want to gum it up"); never reads `settings.learn`; don't bring it back unasked
- old `settings.learn` is deleted once per start after the first pull (history.js `dropLearn` via `whenPulled`), stamped (`kh` '-') to win every merge; `tests/stats.test.js`

#### Score (`rateOutfit`)
- returns {score, label, checks:[{label, pts, max, why, hard}], raw, hard:[labels]}
- `RATE_CHECKS` lists the checks in the card's order, one function each (`rateComplete`, `rateShirt`, `rateTieShirt`, `rateTieJacket`, `ratePatterns`, `ratePants`, `rateShoes`, `rateBelt`, `rateLeather`, `rateMetals`, `ratePocket`, `rateStrap`, `rateSocks`, `rateHarmony`, `rateFormality`, `rateShirtPants`, `rateFuneral`, `rateWedding`, `rateWeather`, `rateVariety`); `rateTotal` sums them
- a `hard` check caps at `HARD_CAP` (69): unsuiting shoes, three bold patterns or two of one type and scale, pants the odd jacket's color, belt not matching shoes, dark shirt under dark jacket, shirt the jacket's color, black tie on black suit, light socks with dark pants, one color head to toe, patent, out of season; flags come from planner-rules.js's rule tests
- points only for what can be put right: quiet shirt colors 10 (`QUIET_SHIRTS`), a dark shirt under a light jacket too, any listed shoe or pants color 10, socks in the shoes' color 5
- a missing shirt, pants or shoes (jacket/tie per core.js `needsJacket(o)`/`needsTie(o)`, which ask for neither with a piece off) adds hard "Complete outfit" and label "Incomplete"
- "Shirt and trousers" on jacketless days; Metals leaves the clip out without ties; `metalsWhy` names only pieces worn with a metal
- "Variety" (`o.ctx`): same look -3, same tie -2 or tie color -1 vs the workday before, same tie three back -1, same shirt -2, yesterday's shoes -1, same suit or blazer -2
- "Watch strap" by leather group; "Weather": a season off -1, out of season hard; "Pocket square" (5) only when worn
- with a suit: suede 0/5 on "Leather formality", a strap not matching the shoes 4/5 (2 otherwise)
- a bold sock: Patterns 4/10 as a third pattern, 5/10 repeating a type and scale, never hard; Socks 2/5 on formal/wedding/funeral, 5/5 echoing tie or shirt
- a hand-picked casual top is judged only by "the same color as the jacket" (`shirtJacketHard`)
- "Belt" is left out when no rotation belt matches the shoes; the note still names the belt that would
- funeral with a dark patterned suit: "No plain black, charcoal or navy suit…: the plainest dark one was chosen"
- the uniform blouse: Pants "goes with camouflage pants" (`camoPants`, else a real mistake), Shirt "goes over a T-shirt"; no "darker than the jacket" note; never planned
- `tests/scorefix.test.js`; `tests/planreview.test.js` holds a hand-written shoes-vs-jacket table

#### Rank (`rankLooks`)
- `rankLooks` (pools, cur) ranks the day's rule-clean outfits on `dialLook` alone: jackets of the day's kind x pants x shirts x ties, leather as `chooseLeather` without rest; `dayLooks` holds the count
- also returns up to 3 swaps (shirt, tie, pants, shoes; belt and socks only to mend a rule) that rank higher or mend a broken rule (`fix`)

### `analysis.js`

- "what to buy", no DOM: `runAnalysis` (list, T, weeks, progress, onCat) -> {v:2, base, cats:[{key, title, verdict, own, notes, recs}], top, occasions}
- `runAnalysis0` is the steps in order: `shopStart`, `clothesSection` per clothing type, `smallSections` (each section through `trimSmall`), `dropOverlaps`, `setVerdict`, `occasionCheck`, `shopResult`; each section goes to onCat as it is ready
- `shopStart`: the plan as it is (`evalPlan`), `mainSeason`, the ranked candidates, and the context every step shares (`sims`, `cats`, the progress `tick`, `nmOf`, `inRot`, `idleOf`)
- `shopRec` builds one idea as the sheet shows it
- `clothesSection`: one clothing section (`CLOTHES_UNUSED` lists the sections the days never call for); `clothesRec` simulates one candidate; its reasons come from `clothesGap`, `clothesFit`; the section's note from `clothesNote`
- `smallSections`: shoes and belts, socks, accessories and coats; `smallRec` simulates one, and `smallKind` picks its rule: `shoeIdea`, `beltIdea`, `sockIdeaRec`, `accessoryIdea` (each returns {tier, rank} or null, adding its reasons)
- `dropOverlaps`: two fixes for the same days (`NOT_ALONE` types are dropped, not kept as optional); `setVerdict` sorts a section's ideas and sets its verdict; `topPicks` takes turns between categories within a tier
- runs in `analysis-worker.js`, a module worker importing merge.js, core.js, planner.js, analysis.js; it also ranks the score card's day ({rank: id, res} from `rankLooks`); scorecard.js keeps one alive, What to buy starts its own
- `horizonKeys` (T, weeks): workdays from tomorrow (as stats.js `plannedDays`); `evalPlan` plans `SHOP_WEEKS` (26) with real `dayRecs` and measures score, notes, rest, repeats, shoe days, never-planned pieces, points lost per check
- `shopList`: on-the-way and away (`item.away`) pieces count as owned; out-of-rotation pieces don't plan, but an idea matching one (`shopKey`) is never suggested (`shopShelved`; the owner: "If I have the purple tie, just not in rotation it shouldn't recommend me a purple tie"); `tests/shop.test.js`
- clothes candidates: every `SHOP_COLS` color x pattern class (`clothesCandidates`), ranked without simulating (`rankClothes`: fit via `compatBase`/`compat` within `QWIN`, gaps by `shopGroup`/`shopClass`, `STAPLES` first, a bonus for never-planned partners); simulation alone is noise
- the best per category are simulated (`simFacts`); one planned under twice or 1.5 below usual is dropped; plain suit ideas name unowned fine textures (`shopDetail`)
- `smallCandidates` (shoes, belts, socks, clip, cufflinks, coats) are each simulated; a shoe lacking only a belt gets the belt; `shoeNotes`
- `sockIdea` (the owner: "yes, when it fits"): with chinos/jeans, ties and no bold pair, an argyle and a striped pair on the casual pants' color; kept at max(2, 3%) of workdays at no cost; always variety
- tiers fix, better, gap, variety, optional; verdict needed / worth / covered; two fixes for the same days: the rest are rechecked as if the best were bought (`dup`)
- `occasionCheck` dresses a formal day, wedding, funeral and no-jacket day; metals once; "Ready" only when the occasion's own check is full
- `settings.shopSkip` keys are type|color group|pattern class
- dress code: `compatBase` drops excluded types and sections; no clip without ties; without jackets one stand-in `NOJ` ({id:'nojacket'}) scored like a no-jacket day (`clothesScore`, `day.nojkt`), never named; `tests/dress.test.js`
- `ownMix` shows an owner's color by its own name and swatch
- "A second … pair lets each rest between wears" only when that color's pairs are planned on a quarter of days or more
- a suit idea names the shoes its sample outfits wear

### `detect.js`

- stripe/check detection from photos (canvas)
- owns `readable`, `settable`, `claudeOnly`, `motifPat`, `SETT_PATS` (asm-cm-job.js can't import pattern-read.js without pulling the Add group into lab/gl-bench.html); pattern-read.js re-exports them
- `usableSett(i)` = `ownSett(i)` (the item's `sett`, unless a band reading of a `MOTIF_PATS` pattern; `texPat` takes texture or figure readings) or the pattern's look (`lookOf`, `lookSett`: the item's own colors, ±`LOOK_STEP` L*; texture v:4 with `LOOK_REL`, stripes/checks v:2, motif v:3; `lookMemo`); used by drawing and itemsheet.js `patSummary`
- `usableSett` drops a texture reading once the pattern is no longer a weave (or a band reading on a weave), and takes any reading for a woven or tonal-check tie
- `settToTag` (in `usableSett`): a v:2 reading on a suit, blazer or pants whose widest band is over `SETT_TAG_DE` (12) dE00 from `colOf` is redrawn with that band = `colOf`, others keeping their linear luminance ratio and a*b* offset (the owner's blue pants read "washed out"); `settTagMemo`; `tests/settag.test.js`
- `settSig(s)`: a reading's signature for photo-keys.js `comboSig`

#### Reading a sett
- `analyzeSett`/`settFromCanvas`: every band of one repeat (Lab medians merged under dE 5), direction, crossing lines, scale (`cr`); `item.sett` = {v:2,a,bands:[[hex,w]],cross:{d,bands:[[hex|null,w]],r},cr,tr,src}; stays on the page; pattern-read.js `settMemo` caches it
- directions on a 320px color-difference copy, measured on one up to 900px; `opt.straight` (not ties) tries upright and level ±6°; repeats in color (`periodCh`), shortest matching fraction (`period`), with and without drift (`corrAt`, drift-free only above .75); 8 strips (`stripProfiles`, `stripShifts`, `foldBins`); crossing lines after `detrend`, repeat >= 4%; sparse lines under .6 correlation one by one (`linePeaks`/`lineModel`); case `tests/fixtures/blazer-windowpane.jpg`; `tests/sett.test.js`
- a close-up's colors shift to the photo's ground; narrow bands (under 20%) take their strongest step's color
- speed: typed arrays in `binMedians` and `periodCh`, `labGrid` with an sRGB table (`LAB_LIN`)
- the old reader (`detectQueued` -> `item.stripes`) runs at Confirm only with no close-up, no full reading and no `q.settReject`; itemsheet.js `redetect` ("Read pattern from photo") uses it without a close-up or box

#### Camouflage
- a camouflage reading is item.sett v5 {camo:{cols, shares, seed}, tr, cr, src}; `ownSett` uses it only on a camouflage and nothing else on one; without one `usableSett` falls back to `camoLook(i)` (`camoTag` with `CAMO_RANK`'s shares, never drawn plain); `settSig` gives it a c… signature (the painter's key)
- `camoTag` (the owner: "I don't want to use the close up as the paint for camo"): colors from the item's tags, never the photo (main as ground, second, third, a step darker and lighter of the main; accents muted `CAMO_MUTE` .3 toward the main's a*b*); a reading gives only shares by lightness rank and the seed; lightest held to `CAMO_LIGHT_MAX` .12, darkest to `CAMO_DARK_MAX` .18; `CAMO_TR` 2 tiles across

### `srgb.js`

- `srgbLin`/`linSrgb` (0..1), `srgbLin8`, `linSrgb8` (clamped 0..255); in `ASSETS`; used by draw.js, mannequin.js, asm-watch.js, asm-pocket.js, asm-gl.js, asm-color.js (`asmCmBtnCol`, `asmCmBuild`), assemble.js (`ASM_LIN`), measure.js, migrate.js, pattern-read.js; today.js, tagging.js, core.js, detect.js keep their own; `tests/colormath.test.js`
- its names are in no picture key (asm-cm-job.js `asmCmCode`) though the painter calls them: `tests/asmcode.test.js` pins its code (`SRGB_PIN`; comments and spaces ignored), failing with "change it only together with a planned repaint": bump `ASM_CM_PAINTV` or add the names to `asmCmCode`, then update the pin

### `who.js`

- `applyRole()` sets body classes `owner`/`tester`/`nocon`: Advanced folds owner-only, Connection's address and code hidden from testers

### `photo-keys.js`

- holds `comboSig`, `renders`, `loadRenders`, `keepRender`, `shareRender`, `workerBase`, `workerList`, `listPaused`, `listKeys`, `listAt`, `picsDrawn`, `shirtPatterned`/`shirtTextured`, `jsq`, `srcOk`, read by the painter without photos.js
- `comboSig` includes the sett and `patternText`; a read weave texture adds `/tex/<settSig>`; a no-jacket day includes the trousers; `-` in the tie's place
- a striped or checked shirt, or one with a motif reading (`shirtPatterned`), gets its own photo key; plain and finely woven shirts share one photo per color
- `picsDrawn()`: `settings.pictures==='drawn'`
- `keepRender` keeps a record only when its `img` is a whole `REC_PHOTO` string

#### The worker's list
- ONE shared request (`workerList(force)`, `LIST_MS` 10 min, per server and code) read by `remoteList` and asm-look.js `asmListGet`
- a refused list (429 allowance, 503) pauses lists until the next UTC day (localStorage `list_pause` `{w, until}`, `listPaused`); `asmListGet(true)` still tries; connecting clears it; offline retries after `LIST_RETRY_MS` (1 min)
- a 401/403 that is an ended invitation (app.js `endedAnswer`) calls `inviteEnded`; any other holds picture asks for that code (`listRefused`); ended, `workerBase()` is null; `tests/invite.test.js`

#### Markup safety
- markup's second lock: ids in inline handlers through `jsq`, in attributes through `esc`, sources through `srcOk`
- `tests/inlinehandlers.test.js` fails on a quoted `${…}` in an inline handler that isn't `jsq(…)` or listed as app-made; new values go into data-* or `jsq`

### `tag-request.js`

- what goes with every tagging request (`tagExtras`: `types`, the owner's colors/patterns from `settings.custom`, `ownMaterials` via `ownMatsForTag`, the latest 20 corrections from `settings.tagFixes` (never an item's own), on a second tag the close-up and measurement, and `wb`), the sharp copies (`keepTagImg`, `tagImgOf`, `resignTagImg`, `keepCloseImg`, `sharpCloseOf`), the corrections card (`tagStatsCard`), costs (`benchEstimate`, `describeEstimate`, `readEstimate`) and `aiFields`
- `wb` says whether the photo was white-balanced: sent by `tagExtras`, `/tag-many` and `claudePattern` (one flag for both pictures); a saved item's re-read and Ask Claude send none (unknown)
- `benchEstimate` prices the sizes really sent (`TAG_MAX` and `CLOSE_MAX`, 4:3); the color picker's Ask Claude shows its cost from it
- tagging again keeps the pattern as app.js `normTag` fitted it to the card's type (`aiFields` doesn't refit to Claude's type; a shirt's oxford, end-on-end, gingham or chambray Claude called a suit came back Solid); `tests/tagreads.test.js`

#### Sharp copies
- the tagger gets a sharp copy (`TAG_MAX` 2048 px, JPEG `TAG_Q` 0.92; group photos 2576 px), kept in Cache Storage `dw-keep-tagimg` (`TAGIMG_CACHE`; sw.js never deletes `dw-keep-*` caches) for re-tagging from the same picture
- it is signed with its item photo (`keepTagImg(id,url,photo)`, header `x-ph`); `tagImgOf(id,it)` gives nothing for another photo; Replace photo keeps a new copy and drops `pbox`, Rotate turns the copy and `pbox`, a crop or `upgradePhotos` re-signs it (`resignTagImg`)
- the sharp close-up (`keepCloseImg`/`sharpCloseOf`, key closeimg/<id> in the same cache, `CLOSE_MAX` 1536, JPEG `TAG_Q`) is kept when an Add card is saved or the editor adds a close-up (item-photo.js `replaceTexture`); stored with the synced close-up's signature (`texSig`), so a replaced, removed or undone close-up never sends an old copy; another device sends the synced one; `tests/sharpclose.test.js`
- "Read pattern from photo" (`rereadSett`) and the color picker's Ask Claude (colpick.js `colAskImgs`) send the sharp close-up

### `days.js`

- an odd vest is never in a day's `ids` or a lock's slots: the day keeps it as `rec.vestOf` (a planned one also as `lock.vestOf`, `lockIds`); stats.js `wornDays` passes it as `vestOf` (with `vestOn`), and only care.js `careIds` counts it, toward the vest's suit's cleaning (the owner's option C, 2026-12-01); last worn, cost per wear, Insights and rest read `ids` only
- holds `idsOf`, `saveDay`, `notAhead`, `lockIds`, `clearLocks`, `releaseLocks` (`keyDate` is core.js's); only `saveDay(rec, quiet, true)` keeps the `lockOnly` mark
- every lock release but a rules bump's goes through `releaseLocks(which, mine)`: only `rec.lock`, saved lock-only; a kept trip and a worn day keep theirs
- `clearLocks()` (after today) is called by settings.js `setDarkShirts`, `toggleDay` and `setOccasion`; `tests/weeklock.test.js`
- a pick, Suggest another or Reset on a coming day writes no pieces (`notAhead`: no `ids`, `suitDay`, `vestOn`), else an unopened day would stand as worn with the old outfit

### `today-plan.js`

- holds the month's plan (`cache`, `planDirty`, `planMonth`, `planFor`, `planRuns`, `hasOutfit`), the days before the wardrobe (`planStartDay`, `planTrim`) and the kept month (`PLAN_SNAP`, `planSig`, `snapOut`/`snapIn`, `planSnapUse`, `planSnapSoon`, `outSig`)
- `oddVestOn(plan)` runs only on the tests' fixed plan (`TEST_PLAN`): a coming day's `rec.vestOf` while `oddVestRate` still passes, a frozen day's as recorded; the real planner does this itself and plans odd vests (planner.js `simOddVest`; `tests/oddvest.test.js`)
- `planMonth(y,m)` / `planFor()` share one `planSim` in `cache`; whatever changes wardrobe, history, settings or weather calls `planDirty()`, the only writer of `cache` (`tests/globals.test.js`)
- no outfit before the wardrobe existed (`planTrim`: days before `planStartDay()`, the first `added`, and before today, without recorded pieces); `tests/newuser.test.js`
- `hasOutfit(o)` is true for a no-jacket day too
- the month is kept in meta `PLAN_SNAP` (`planSnapSoon` after the week is locked; `{$i: id, $x: what the planner added (rest)}`, about 60 KB); at start-up `planSnapUse` uses it when `planSig()` (day, stamps, settings, `weather`, `climate`) matches (`cache.snap`); once idle today.js `planSnapCheck` plans for real, redraws only if an outfit differs (`outSig`), and only then records days and locks (never from the kept copy); `tests/speed.test.js`

### `toast.js`

- holds `toast`, `toastOff`, `toastDrop`, `undoFab`/`undoOff`
- a toast with an action stays at least `TOAST_ACT_MS` (8 s)
- a faded toast's contents are removed (`toastOff`, 250 ms); it stays while the keyboard is on its button
- nav.js `show` leaving Add calls `toastDrop()`
- on the Wardrobe (`undoHere`) a `toast` with Undo becomes the round Undo button (`#undo-fab`, `undoFab`; the owner's pick "A with the glowing countdown"): 56px, 18px above the +, a gold ring (`.ufc`, `ufRun`, `--ud`, 8 s) running down; label "Undo: <the toast's words>", announced; another replaces it; `toastDrop` removes it; elsewhere and from the item sheet Undo stays in the toast; `tests/wardfab.test.js`
- `loadFailed` (see `index.html`) reads the catcher's `dwLoad`; served to assemble.js as `load-failed`

### `act.js`

- runs the markup's controls without inline handlers: markup names a handler (`<button data-act="dayTap" data-i="3">`) and act.js runs `ACTS.dayTap(el, ev)`; a leaf (names no other script's names)

#### Writing handlers
- a handler is a top-level function(el, ev) in the file writing the markup: `el` has the attribute, `ev` is the event; arguments come from `el.dataset` or the control (`el.value`, `el.checked`), never from text compiled into markup
- each file registers once, as its last statement: `acts({…})`; a doubled or non-function name throws at load; names are app-wide, so name a handler after its control (`dayTap`, `cityPick`)
- handlers are top-level functions, not arrows inside `acts({…})`, so editing one selects only the tests that run it
- a handler calling a function with an optional argument is its own small function (add-sheet.js `npsCancelTap` → `npsCancel()`, item-photo.js `cropApply` → `applyCrop`): `npsCancel(fromBack)` would read (el, ev) as Back
- one attribute per event type: `data-act` is the click, `data-act-<type>` any other (`data-act-change`, `data-act-input`, `data-act-keydown`, `data-act-keyup`, `data-act-pointerdown`; `data-act-focus`, `data-act-load`, `data-act-toggle` for the three that don't bubble); a new type goes in `ACT_TYPES` (bubbles) or `ACT_OWN` (doesn't)

#### How events reach handlers
- one listener per type on `document` (`actFire`): every element on the event's path (`composedPath`, as sent) with the attribute runs its handler, innermost first; a disabled control's doesn't run; focus, load and toggle are heard in capture and run only the target's own handler
- return values are ignored (call `ev.preventDefault()`); `ev.stopPropagation()` skips handlers further out and every later listener on `document` and `window` (act.js calls `stopImmediatePropagation`)
- an element listener between the control and `document` runs first and can stop the handler: the no-photo sheet's Escape (`#nps-sheet` keydown, add-sheet.js `npsSwipe`), the compare view's zoom and arrow keys (checklist.js), Today's after-swipe click guards (today-gestures.js capture listeners on `#today`)
- `actsFirst({…})` registers capture-phase handlers, before every listener below `document` and the tap guards; unused so far
- the tap guards (add.js's and setup.js's capture listeners on `document`) stop a click before act.js's bubble listener hears it
- a throwing handler or an unregistered name is a page error (`reportError`); handlers further out still run
- a tap before its file registered is passed over until `DOMContentLoaded` (`actsIn`); after that an unknown name is a page error
- except when the app didn't start (no `window.dwEntry`, the start-up card): an unknown name is passed over, no "Something went wrong" (D1-3-05)
- an element not in the document gets no `data-act` handler from `el.click()`
- a `data-act` element that isn't a control by tag (`ACT_CONTROL`: button, link, input, select, textarea, summary) needs its own click listener (Safari on iPhone clicks only elements with their own click handler; `document`'s doesn't count): `actTaps(root)` gives each such element under root an empty one (`actNone`, once); act.js calls it for index.html, and a file writing `data-act` onto a div, span, li or the like calls `actTaps` on its container afterward
- a file field redrawn away while its picker is open still gets its handler (`actFileGone`): the opening click (capture on `document`) gives a `data-act-change` file field its own change listener, once (`ACT_FILES`), which runs the handler only if the field has left the document

#### Where index.html's handlers live
- in the file owning what each calls: theme.js `themeTap`; settings.js `setOpenTap` (the gear), `setBackdropTap`, `setDoneTap`, `catTap` (`data-cat`), `vestPick`, `darkPick`; start.js `addBackTap`, `wardAddTap`, `tabTap`; today.js `todayTabTap`; add.js `addPhotosPick` (`data-multi` on "Several items"); add-sheet.js `addManualTap`, `npsCloseTap`; add-paste.js `linkKey`, `pasteTap`, `linkAddTap`; kit-import.js `importOpenTap`; kit.js `tourAgainTap`, `homeAgainTap`; history.js `pickBackdropTap`, `replanTap`; colpick.js `colBackdropTap`; shop.js `shopBackdropTap`; item-view.js `itemCloseTap`, `itemStepTap` (`data-n`); pack.js `packOpenTap`; daysoff.js `countryPick`, `dayOffAddTap`, `occAddTap`; weather.js `cityKey`, `citySearchTap`, `myLocTap`, `unitsPick`; care.js `laundryPick`; photos.js `itemPicsTap`; ui.js `advTap`; sync.js `syncNowTap`; backupfile.js `backupSaveTap`, `backupFilePick`; snapshots.js `snapFocus` (`data-act-focus`), `rollBackTap`; about.js `updCheckTap`, `updNowTap`, `fbSendTap`, `delAskTap`; setup.js `setupAgainTap`
- a handler used by another file's markup is registered where that markup is written: care.js's `careDueTap`, `careBandTap`, `careBandKey` in today.js's Today markup; stats.js's `emptyAddTap` / `emptySampleTap` also on the empty Packing list; cost.js's `cpwCardField` on the Add card

#### Tests
- `tests/inlinehandlers.test.js` is a ratchet: no inline handler anywhere (`LEFT` is empty); its checked quoted values (`CHECKED`) only shrink
- `tests/acts.test.js` (both engines): inline and `data-act` markup give the same handlers in the same order; every markup name registered and every registered name used
- `tests/actsindex.test.js` (both engines, touch): every index.html control used, with its effect; its non-control `data-act` elements are the six backdrops; a script writing `data-act` onto such an element without `actTaps` fails it
- `tests/todayacts.test.js`, `tests/additemacts.test.js`, `tests/restacts.test.js`, `tests/packcare-taps.test.js` (both engines) use every other page's controls as a person does, reading no handler attribute
- Playwright's WebKit clicks a tap-taking div with or without `actTaps`, so `tests/todayacts.test.js` records which elements got a click listener (`__ownClick`)
- tests find controls by `data-act` and `data-*`, not handler text: `#cfg-workdays button[data-i="5"]` (`tests/replay/scripts/W1-5-03.js`), a picker piece `.pick-it[data-id="…"]` with `data-slot`, an Add card dropdown `select[data-f="type"]`, a Wardrobe box `#wardrobe .giopen` with `data-id`, the Material dropdown `select.wmat`
- a test's synthetic event must bubble (`new Event('change',{bubbles:true})`) to reach `document`
- a test setting a file on a field it removed itself (`setInputFiles` opens no picker) gets no handler: `tests/paperstatus.test.js` marks the old paper line (`data-old`) and waits for the item page's redraw

### `back.js`

- the phone's Back is one history stack: the only file calling `history.pushState`/`history.back` or listening to `popstate`
- `BACK` holds our entries, oldest first, at most two: the item sheet's (kind 'item', `histPush`/`histDrop`) and one app entry whose kind names its holder ('set', 'sub', 'setup', 'pick', 'shop', borrowers 'ask', 'cu', 'rd', 'kit', 'nps'); `backKind()` is the app entry's kind ('' with none)
- API: `backPush(kind)`, `backDrop(kind)` (removed with our own step back, if kind holds it), `backBorrow(kind)` → whose it was, `backReturn`, `backHold`, `backSettled()` (a promise while our step back is on its way), `backWanted()`
- each page or sheet registers its Back with `backOn`: start.js 'sub'/'set', item-view.js 'item', setup.js (`setupBack` steps back, Welcome stays; "Run setup again" cancels on its first step), history.js 'pick', shop.js, colpick-read.js 'rd', kit.js, add-sheet.js 'nps'; a kind with none acts as 'set'; the color sheet, with no entry, is asked first (`backOver`); `backLand` runs when our own step back lands
- Settings and the stats, packing and care pages share ONE app entry ('set' or 'sub'); Back calls nav.js `pageBack`; opening a page from Settings hands it on (`backHold`); left another way it is removed by our own `history.back()`; `tests/back.test.js`
- 'setup' is pushed by `setupOpen` (again in `setupGo`), dropped by `setupClose`
- layers borrow the page's entry (`backBorrow(kind)`, `backReturn(kind, was, fromBack)`, `backPush(was)` when closed by Back): ui.js's question 'ask' and close-up chooser 'cu', 'kit' (`kitClose(true)`), 'rd' (colpick-read.js `rdOpen`, `rdHist`, `rdBack`), 'nps' (add-sheet.js `npsBack`)
- tabs and in-page states (folds, zoom, categories) have no entries
- an entry asked for during our own step back or while the address holds `#invite=` waits in `backWant` (`backWanted()`, account.js `dropInviteHash`)
- with both entries held, Back takes the latest; `tests/backgesture.test.js` (no dead presses, stable `history.length`)
- `appHist`, `appKind`, `itemHist` are kept by `backSync` only for tests and console (`HOOK` getters, no setter); the app asks `backKind()`

### `ui.js`

- shared interface pieces, plus box folds (`boxUnfold`, `boxFold`, `boxStop`, `foldEdge`, `revealNeed`, `pageScroll`, `keepInView`, `foldQuiet`/`setFoldQuiet`, `BOX_LIFT`) and `noMotion`
- registers `askNoTap` / `askYesTap`, `connLinkKey` (`data-act-keydown`: Enter in the invite field connects), `connGoTap`, `connOwnTap`, `connOffTap`, `addConnTap` (under Add's "Several items") and `cuBtnTap`

#### Questions and messages
- `askConfirm(message, {ok, cancel, danger})` → `Promise<boolean>`: a bottom sheet (`#ask-sheet`); Cancel, Escape, outside tap or another question → false (`askAnswer`); `danger` = red, focus on Cancel; no `confirm()`/`alert()`/`prompt()` in the app (`tests/ui.test.js`); tests click `#ask-ok` / `#ask-cancel`
- a question borrows a history entry (`backBorrow('ask')`); Back answers no (`askBack`); a real outside tap within `ASK_SETTLE` (450 ms) doesn't cancel (`isTrusted`)
- `tell(message)`: a toast up 4–9 s by length
- `plainErr(message)` turns server set-up errors (`TECH_RE`) into plain words unless the owner is connected; `netErr` words "Load failed" / "Failed to fetch" for everyone

#### Connection
- `NEED_CONN` is the one "needs a connection" sentence; `needConn(btn)` hides a server-only row (`.connhide`) while not connected; `.conn-only` hides under `body.nocon` with a `.conn-off-note` and Connect (`goConnect`); `addGate()` hides "Several items" (`#add-group-off`)
- `renderConnUI`/`connPaste`/`connSummary` draw Connection; `advToggle`/`advClose` the owner-only Advanced folds; not connected, its fold hides until `#conn-own` (`connOwn`, class `srv-open`); tests click `#conn-own button`
- an ended invitation (core.js `inviteOver()`, `invite_ended`) is not connected (`isConnected()` false); Connection says "Invitation ended" and nothing claims a backup

#### Layers and sheets
- `layerOpen`/`layerClose` for dialogs; `layerOpen` moves focus into a sheet; `layerInert` keeps the page inert (and `#item-view` under a layer), keeps the no-photo sheet's inert page when a layer over it closes, and returns focus to the redrawn opener by id (`layerFromId`); `layerUp` traps Tab and handles Escape in `LAYER_Q` order (question, close-up chooser, `#kitsheet`, reading sheet, color sheet, `#nps-sheet`, picker, What to buy)
- with the no-photo sheet on top `main` stays reachable (add-sheet.js `npsInert`, Escape → `npsCancel`); `kitImportOpen` focuses `#kitsheet`; `tests/a11y.test.js`
- `sheetSwipe` (options head, body, backdrop, live, skip, close, slide, spring, fadeBack, drag) is the one swipe-down for every sheet but What to buy's (shop.js `shopSwipe`): no-photo and import sheets, color, pattern and reading sheets (colpick.js `cpSwipe`), item sheet (item-view.js `ivSwipe`); the handle any time, the rest only with the body at its top; mouse, trackpad or Pencil drag by the handle (Pointer Events, 4 px dead zone, captured once moving; not from a button, link or label); never from a text field or `skip`; `slide` slides away from the release point (`.cpgoing`), `spring` animates back, `fadeBack` fades the backdrop back

#### The close-up chooser
- the owner's variant A: `closeupBtn` (options label, cls, mode 'add'|'replace'|'retake', cloth, aria, act, remove) takes no code: `act` is the caller's attributes in full (e.g. data-act-change="photoCuFile" plus `data-id`), `remove` the name of its registered Remove handler ('photoCuRemove', 'cardCuRemove') or ''
- without touch: a label around a file input carrying the attributes; on touch (`cuTouch()`: `pointer: coarse`) a button with `data-act="cuBtnTap"`, `data-mode`, `data-cloth`, `data-rm`: `cuBtnTap` reads the names back (`actChange`, `el.dataset.rm`), finds the handlers in `ACTS` and opens `closeupPick`
- a close-up file handler is function(el, ev, f) and hands the file on with `cuGot` (the chooser's file, or without touch the field's first file, then the field is emptied); the five: add-card.js `cardCuFile`, item-photo.js `photoCuFile`, colpick-new.js `cnRetakeFile`, colpick-read.js `rdRetakeFile`, look.js `lkCuFileQ`
- `closeupPick(o)` still takes functions (`file`, `remove`): colpick-read.js and tests call it directly
- `closeupPick` opens `#cu-sheet` (under a question, over the color sheet): cloth-and-paper drawing, `CU_COPY` titles (mode 'read': "Close-up to read"), Take close-up (`#cu-take`, `capture="environment"`), Choose from photos (`#cu-lib`), Remove (`#cu-rm`, only with `remove`), Cancel; choices are labels around file inputs (iPhone blocks a click from code); Cancel, outside tap, Escape and Back (`backBorrow('cu')`, `closeupBack`) change nothing; `tests/closeupsheet.test.js`

#### Box folds
- the score box and pieces list fold like the month (`boxUnfold`/`boxFold`, `.bfast`, `.bshut`): laid out once, rows lifted last first (`.blift`, `.bli`, `--bi`, `--bn`, `BOX_LIFT` 20 ms), `box._fa` holds animations (`boxStop`); `tests/folds.test.js`
- moving edges use no `clip-path` (Safari repaints it on the main thread, so edge and cards drifted on iPhone): `foldEdge(box, from, to, o)` lays a strip (`.fedge`, `.fedge-on`, `.fedge-bfc`) over the card that slides with the cards below; `drop()` removes it
- tests find the strip by `.fedge` and wait on `getAnimations({subtree:true})` with `playState==='running'`
- `pageScroll(to, ms, delay)`: ONE `scrollTo` at the start, then `#today` slides back by the scrolled amount (`translateY`, `MONTH_EASE`, `fill:'backwards'`, `_ps`); no per-frame script (it juddered on WebKit); `tests/folds.test.js` checks one scroll event
- `revealNeed` scrolls just enough to show what unfolded, stopping at the tapped box's top

### `safety.js`

- data safety; `tests/safety.test.js`, `tests/safetysync.test.js`
- registers `nostoreAgainTap` ("Try again" on the page shown when the wardrobe can't be opened)

#### Storage failures
- `saveFailed` toasts a storage failure at most once per 1.5 s; the `unhandledrejection` listener shows uncaught storage failures (Add's `save()` relies on it)
- `dbWatch(p)` sets `dbDown`/`dbErr`; `storageDown(e)` shows `#nostore`
- `syncStoreTell` reports a storage failure during a sync every time
- core.js `askPersist()`: `navigator.storage.persist()` once (`persist_asked`, `persist_ok`)
- `safetyStart()` runs `pruneTagImgs()` on `dw-keep-tagimg` (`tagimg/<id>`, `closeimg/<id>`), never with an empty wardrobe
- `guardUnsaved()` (`guardOn`): `beforeunload` asks while `queue` holds an unsaved card

#### Errors
- an uncaught error within `ERR_TAP_MS` (3 s) of a tap toasts "Something went wrong…" (`errTell`, once in 5 s); every error goes to localStorage `err_log` (`errNote`, `errWhere`, `ERR_MAX` 20, `errNoise`)
- a tester's phone sends its errors (`errSoon`/`errSend` → `POST /errors`, `ERR_SEND_N` 10, `ERR_SEND_MS`); the worker keeps `errors:log` (worker/people.js `handleErrors`, `EXTRA_CAPS.errors`); `GET /errors` is the owner's; `node tools/read-errors.js [--name <tester>]`; `tests/errreport.test.js`
- Send feedback adds recent errors (`errReport`, about.js `fbWithErrs`); `tests/errnet.test.js`

#### Tagging failures
- `tagFailText` (`aiError`, `tagWhy`), `tagFailed(q)` (`q.tagErr`, add-ids.js `tagFailNote`, `.tagfail`, add.js `retryTag`); `tagReason` uses `message`, `detail`, `plainErr`, `oneStop`; offline sets `q.tagNet`
- with the invitation ended a card gets no Try again (`tagFailed`)

### `app.js`

- the app's state and storage (IndexedDB), and helpers every page uses: the busy pill, the tab bar's fit, `ask`, color helpers, photo loading, the precision swatch, `keepFocus`, card lookups (`cardOf`, `qAt`, `cardAt`, `cardIx`) and `setFlt`
- other files change its state only through its setters (`setFlt`, `setSel`, `setEditing`, `setAiError`, `setAiModel`, `setConnReady`, `setDbConn`, `setDbCur`, `setDbWiping`); tests via `HOOK`
- `afterDom` uses its own flag (`domDone`, set on `DOMContentLoaded`), not `document.readyState` (already 'interactive' while deferred scripts run); `afterScripts` runs a function at `load` (at once if loaded)
- `announce(text)` writes `#sr-live` (emptied, then written 60 ms later)
- `keepFocus(root, draw)` refocuses the replaced control by id or handler attributes, never one whose focus opens the phone's picker after a touch (the owner's bug: `focusOpens`, `focusSafe`, `focusVia`, `focusWatch`); `tests/pickerfocus.test.js`
- start-up fix-ups save an item only while still current (`stillCur`) and redraw via `fixupRedraw`
- `cleanStored` (once per phone, `rec_clean`) writes back changed records with stamps unchanged and removes ones with no usable id or type, first appending originals to meta `rec_kept` with a one-time toast (`recKeptTell`)

#### `ask` and tagging
- `ask()` sends the code only in the `x-app-token` header and takes the worker's answer as is (the worker parses Claude's text); test stubs of POST / answer fields at the top level; tests/addcards, aiverdict and measure run the real `ask` and answer its POST in `window.fetch`
- `ask` with `forType`: tagging again and the color picker's Ask Claude send the card's type; `normTag` fits colors, runner-up, pattern and material to it; `type` stays Claude's answer
- `ask` with an out object puts that call's own failure in `out.err` ({note, why, net}): the first tag, Try again (safety.js `tagFailed`), tagging again and Ask Claude read their own reason, not the shared `aiError` / `tagWhy` / `tagNetLast` (still set for the Add page's note)
- `ask` with a signal: an `AbortError` sets no `aiError`
- `normTag` keeps Claude's `material` (`matTag` -> {key, conf, why}) when on the type's list or the person's own (any confidence), or a new one the worker flagged new at medium or high with a valid name
- no product or model name anywhere a tester reads: cards say "Tagged automatically." (`aiLabel`); only the consent sheet, Settings → Privacy, About's privacy note and privacy.html name Anthropic (and OpenAI for item pictures)
- dropdown labels start with a capital (`cap1`)
- the Add card's dropdowns (`S`) write `data-act-change="cardSel"`, the card's `cardAt(q)` and `data-f`; `cardSel` is add-card.js's

#### Ended invitations
- holds `inviteEnded`, `endedAnswer`, `endedTold`, `ENDED`, `ENDED_NEW`, `ENDED_GONE`: `endedAnswer(status, j)` is 403 'invite off', or 'forbidden token' on a tester's phone; the one-time message names a replaced link or deleted account
- with an ended code `ask()` sends no photo; tagging.js `claudePattern`, add.js `addMulti`, add-paste.js `fetchPhoto` don't call

#### The AI-sharing consent (option B, the owner's pick)
- core.js holds it: localStorage `ai_read` (Anthropic reads photos, close-ups, descriptions) and `ai_pics` (OpenAI item pictures), '1' / '0' / unset (`aiPref`, `aiOk`, `aiOff`, `aiSet`); `readLive()` = connected and reading not off; `READ_OFF` is the one "Photo reading is off (Settings → Privacy)." sentence
- `aiGate(kind)` (app.js) before every sending point: given → true; off → false; unset → asks ui.js's sheet (socket `ai-consent`) and waits; nothing is sent before the answer
- the `fetch` hook is the backstop: a POST to /, /tag-many, /pattern, /describe ('read') or /render ('pics') without its consent rejects with an Error marked `dwConsent` (`aiKindFor`, `aiRefused`)
- refused reading behaves as no connection on Add: `ask()` returns null without an error, the card asks for its type; "Several items" says reading is off with "Turn it on" (`addPrivTap`)
- the sheet (ui.js `aiConsentSheet`, `#aic-sheet`, `aicAnswer`): "Let AI read your photos?", rows Anthropic / OpenAI only on Generate item pictures / your backup / no ads, no tracking; Allow sets both on, Not now both off; Escape, Back or a swipe store nothing
- Settings → Privacy (`#sc-privacy`, `renderPrivacyUI`, `privSwTap`, `privSummary`): a switch each (`#priv-read`, `#priv-pics`) and the privacy policy link; pictures off hides Generate item pictures (photos.js `renderItemPicUI`)
- tests count the consent as given while unanswered: `window.AI_TEST_OK` (tests/run.js `AI_OK`, replay phone.js unless `openPhone({aiAsk:true})`); `module.exports.aiConsent=true` leaves it out (`tests/aiconsent.test.js`, both engines); replay CR-8-01 proves nothing reaches Anthropic or OpenAI before the answer or past a switch
- server sentences naming Claude reach non-owners in neutral words (ui.js `plainErr` → `aiWords`); the worker is unchanged

#### Storage
- IndexedDB: items, day history, settings; generated photos in `meta` as render:<combination key>
- `storeFailure(e)` (`e.dwStore`, `QuotaExceededError`, IndexedDB errors) and `storeFailText`; `atomic` aborts with the `put`'s own error
- `txs` and `atomic` reject on `onabort` too (`txFail`; a full-disk abort settled neither way); the rejection is the browser's error marked `dwStore`
- a lost connection is reopened (iOS Safari can close it after backgrounding; transactions then throw `InvalidStateError`): `txs` and `atomic` run through `dbRetry` (`dbOpen`, `dbConn`, `dbDrop` on close/versionchange; `dbGone`: InvalidStateError, UnknownError, "connection/closing/closed"), reopened and retried once, else rejected marked `dwStore` ("your phone closed the app’s storage. Close the app fully and open it again.", `storeFailText`); `tests/safety.test.js` (also WebKit)
- calls safety.js `dbWatch` right after `connRestored` (before shop.js's reaction)
- `dbWiping`: set by about.js `wipeDevice` while deleting the database; connections asked for wait (`dbHeld`; one opening meanwhile closes at once); the page reloads once it is gone, and a failed delete lets them open (`dbUnhold`) rather than an unhandled rejection in WebKit
- `loadImg` revokes its object URL once the picture loads

#### The busy pill
- every POST to the worker's AI endpoints (/ tagging, /tag-many, /pattern, /describe, /render and item pictures, not mode 'queue') is caught by a `fetch` hook (`busyLabelFor`) showing `#busy`, a spinning pill above the tab bar naming what runs (`busyStart`/`renderBusy`); photos waiting in the background queue show there too
- /describe shows "Reading the color and texture…" (what 'both'), "Working out the weave…" (pattern) or "Finding the shade…"
- `.spin` is the ring, also in "Generating photo…", the Add card's busy state and "Reading the pattern…"

#### The tab bar
- compact so picture and tiles fit one screen: 44 px buttons (`nav button`), only `--navpad` (home-indicator inset minus 18 px) below; `--navh` is its height, used by body padding and the toast
- grows upward (`--navx`) until its top is one `--gap` below Today's below-the-waist tiles (`fitNav`, after each render, on resize and when Today's size changes); at most `NAV_MAX` (58, tallest bar 102 px), never where tiles already reach it; the natural top is computed, not measured (the height animates)
- the fit is measured only on a day whose photo loaded, kept per screen size (localStorage `nav_fit2:<w>x<h>`), used on drawing-only days and weekends; the photo's `onload` refits; old `nav_fit:` values are dropped
- the fit always assumes three tiles (`fitNav` computes the three-tile height from each tile's picture shape), so four-tile days don't grow the bar

#### The precision swatch
- `item.swatch` (128 px, `cropSwatch`) is cut from the fabric close-up if any (`q.texCanvas`, white-balanced; the Add card's zoom/position sliders work on it), else the item photo; `swSrc` says which ('tex'/'photo'); the editor re-cuts it when the close-up is added, replaced, removed or undone (`refreshSwatch`)
- a close-up swatch takes its lightness from the tagged color (`matchLight`: pixels keep lightness above/below the crop's median and hue; the swing narrows near white), as dim light made a white shirt gray; changing the color (Add card `setq`, editor `sete`) re-cuts it; `texSwatches()` re-cuts old ones once (flag `tex_swatch2`)
- `cropSwatch` returns null without a canvas context or on a black drawing (the item saves without a new swatch)
- `shrink()` draws every picture on white first (transparent cut-outs saved black as JPEG)
- a picture the browser drew pure black is never saved (the owner's desktop browser once saved a black swatch): `deadCanvas`/`deadPic` (every channel at most `DEAD_MAX` 3 at 16x16; his Black suit's darkest swatch reads up to 26); item-photo.js `setPic` refuses with `DEAD_MSG` ("Your browser stopped drawing pictures… Reload the page and try again."); `refreshSwatch`/`generateSwatch` keep their swatch; `tests/canvasrefuse.test.js`

#### Wording and accessibility
- Today's pieces card says "1 piece"; backup status, restore and roll-back messages say "1 item"
- plurals: "1 point behind" (stats.js `pts`), "planned about once" (analysis.js), "1 item", "1 band", "1 different look", "1 of 1 day locked"
- file pickers are input type file with class `vfile` inside their label (visually hidden but focusable; `hidden` made One item, Several items, Restore file, Replace photo and the close-up keyboard-unreachable); `#photo-url` and `#cfg-city` have aria-labels

#### Tests
- `tests/ui.test.js`: dialogs (`askConfirm`), Settings wording and folds, no sideways scroll at 320/390/626 px in both themes
- in a cloud container Playwright may be missing from the worktree's node_modules: set NODE_PATH to the folder holding the preinstalled one (npm root -g); on the owner's PC it is in node_modules

### `locks.js`

- after each render `lockUpcoming()` sets `rec.lock` = `lockIds(o)` (no coat) on every workday from today through the coming Friday (`lockSpan(T)`, `LOCK_LAST` 5), rewritten when the plan differs; later changes re-plan only days after the lock
- the owner: "only lock today through Friday": on Saturday that is next week's Friday, on Friday only today; workdays only (Sun–Thu and Mon–Fri weeks both work)
- `lockPast(end)` drops `rec.lock` past the window (saved lock-only; picks, a kept trip, a worn day stay); `tests/weeklockdays.test.js`
- nothing is locked while the phone's date is ahead of `trueToday()`
- only a whole outfit is locked (`lockWhole`: shirt, pants, shoes, plus the jacket and tie the day needs); a wardrobe that can't dress a day locks nothing
- planner.js `simFixedAhead` and `unlockClash` look three workdays ahead; past Friday only a pick, moved outfit or worn day is fixed
- a hand change drops the day's lock (`swapSlot`, `pickItem`, `setOccasion`, `resetDay`, `moveRecs`); vest and worn toggles keep it
- a swap or pick of a piece locked on coming workdays (tie within three, shirt or jacket the next) releases every later lock (`unlockClash`)
- the stale-lock check uses the planner's pool (no hand-pick pieces, in rotation that day), as `planSim` does
- a locked piece sent to the cleaner releases the week's locks (`careUnlock(id)` from care.js `careSend`); "It's back" (`careBack`, add-more.js `checkArrivals`) releases locks made since it left (`careUnlock(null, since)`, by `lockAt`)

### `measure.js`

- white balance and paper, measuring, color verdicts, the small photo copy (`PH_SM`, `makeSmall`) and `cropSource`

#### White balance and paper
- `wbRead`: gains from the brightest near-neutral pixels (≤35% saturated, 0.5–85% of the frame), capped −15%/+18% per channel, skipped under 2%; also reports a white reference and its brightness (`wbGains`, `applyWb`)
- an item photo's white reference must be one solid area (half its pixels with 3+ reference neighbors) ≥1.15x the lightness of the darker quarter (khaki highlights turned it gray); pattern-read.js `settCanvas` also needs 3% of the frame
- a close-up's white reference must be a solid patch apart from the cloth (`closeRead` = `wbRead(c,{strict:true})`, `wbSolidStats`/`wbSolidOk`: 2 px-eroded core over `WB_CORE`, `WB_GAP` brighter than the cloth median, under `WB_TRANS` between); used by `measureCard`, add.js `texGains`, add-ids.js `closeTagImg`, the spec readers and colpick
- `paperOf(it)` → {ref, warm}: `ref` = paper found by `closeRead`; `warm` = no paper and photo blue gain ≥ `PAPER_WARM` (1.08) × red; in memory by signature (`PAPER`, `paperNow`), not stored or synced
- `paperCopy(it)`: the close-up sent to /describe (`sharpCloseOf`), white-balanced with paper (wb true), else as taken (wb false)

#### Measuring
- `measureCloth`: median Lab of the close-up (or Claude's `clothBox` in the photo), minus far pixels joined to the edge (`measEdgeCut`, ≤ `MEAS_EDGE_MAX` 45%); returns `spread`, `edge`, `px` (not enumerable)
- `nearestCols` uses ΔE2000 (core.js `dE00`) against `calibLab`: median of his measured items of that color once there are two (`meas`), else the swatch; learns only from plain cloth (`plainCloth`, `ONE_COL_WEAVES`), never the item itself
- lightness counts half without a white reference, a third on a close-up without one (`measKL`, `MEAS_KL_CLOSE` 3): the phone exposes everything to mid tone
- patterned cloth (`multiCol`) is measured per color (`measureParts`/`measSplit`, seeded by the band colors); a one-color weave whole; the tagger gets the ground (`measHint`); saved in `meas` parts
- `sharpness(c)`: fine over fine + coarse detail at 400/100 px; under `BLUR_SHARP` (0.25): "The close-up is too blurry to read the weave: retake it?" (`blurnote`)

#### Color verdicts
- `measureAndApply` (pattern-read.js) after tagging, re-tagging, Try again and the pattern answer: `measureCard` → `colourVerdicts` → `applyMeasured`; `tests/measure.test.js`
- `measConf` (0-1): ΔE00 gap, nearness, `spread`, sharpness, white reference, photo/close-up agreement, calibrated colors (`cal`); a white reference gets no extra weight (too few to calibrate)
- ≥ `MEAS_AUTO` (0.75) from a close-up or white reference: changes the color, "Changed navy → charcoal (measured from your close-up)" with Undo (`q.auto`, `undoMeasured`, `.measauto`); undone never redone (`q.autoUndo`); on his close-ups nothing scored reliably, so it changes nothing on his wardrobe
- `MEAS_FLAG` 0.4 up to `MEAS_AUTO` (gap 3+, within `FAR_DE` 12): "Measured: charcoal?" with "Use charcoal" (`.measalt`, `measuredAlt(q)`)
- photo-only never offers (his mink suit read black from the photo: `tests/fixtures/suit-mink.jpg`, `tests/fixtures/suit-mink-closeup.png`); a hand-set field (`q.edited`) is never touched
- `aiSignals` → `q.tagAI` / `item.tagAI` = {col, conf {type, primaryColor, pattern} high/medium/low, alt, altPat, seen} from the same answer (tag-many's one confidence counts for all three); not sent to the planner (shop.js `strip`)
- `verdictMode`/`aiFor` (main color, while `tagAI.col` still holds): Claude low with the measured color as runner-up → changed from `AI_LOW_AUTO` 0.55 (note "Claude wasn’t sure"), asked from `AI_LOW_FLAG` 0.25; Claude high without white reference → only asked from `AI_HIGH_FLAG` 0.6; else measurement alone; `tests/aiverdict.test.js`
- re-tagging tells Claude the measurement and asks it to name it as altColor if it differs (worker/tag.js `measuredText`)

#### Small copies and crops
- each photo has a small copy (`photoSm`, `PH_SM` 480 px, JPEG .82, `phSig` = core.js `phSigOf`); core.js `phSm(i)` gives it when current, else the photo; used by the grid, `pickPic`, `statPic` (the item sheet and Today's pieces list use the full photo); made on save, `setPic`, `undoPhoto`; synced
- `makeSmall` keeps the old copy when the browser draws black (app.js `deadPic`)
- `cropSource`: the sharp copy (`tagImgOf`, ≤2048 px, turned to match) when it is the same picture (same shape, 24x24 gray difference ≤ `CROP_MATCH` 12), else the photo; output ≤ `PH_MAX`

### `add-ids.js`

- cards by id and state (`qh`, `cardReading`, `needType`) and readings in flight (`READS`, `readBegin`, `readEnd`, `readAbort`, `closeTagImg`, `tagFailNote`)
- one reading per kind ('refine', 'pattern') per card: `readBegin` adds an AbortController (`READS`, a WeakMap, unsaved); a new close-up cancels both; only when `readEnd` says the answer is still the card's is it applied and `q.refining`/`q.patternReading` cleared; `readAbort` (add.js `skipCard`, `dropTexture`) aborts; the worker refunds a tester's count (499)
- `cardReading(q)`: Confirm and "Save all" off, `save`/`saveAll` return; Texture match says only "You can replace the close-up once Claude has read it." (`ckcuwait`); `tests/tagreads.test.js`
- `tagFailNote(q)`: "Try again" via add-card.js `cardRetryTag`; none once the invitation ended

### `pattern-read.js`

- the pattern readings, camouflage readings and `measureAndApply`; `settNote(q)` registers `settTap`

#### Band patterns
- `readSett`/`settFrom`: a striped/checked tie or shirt (detect.js `SETT_PATS`, or any Claude `weave`) is read from `patternBox` in the sharp photo, else the close-up, else `weave.colours`; `weave.repeatsAcross` sets scale; `toggleSett` switches to the simple pattern; saved as `item.sett`, `pbox`, `weave`, `item.patternText`
- suits, blazers, pants read stripes and checks too; fine weaves (herringbone, birdseye, nailhead, sharkskin, twill) and houndstooth keep drawn tiles; photo + close-up of 1.5+ repeats: photo gives direction and scale, close-up the bands ('photo+closeup'); jacket/shirt ~200/180 units across
- `settCanvas` exposure-corrects with a white reference (≤1.6x linear); `settCanvas(…,strict)` takes the close-up's balance and only raises exposure; tie scale (`tr`) from its photo, jacket/shirt from Claude's count
- detect.js `readable` = `settable` or `claudeOnly`; Add reads motif/shirt-weave patterns with Claude once the close-up is in; `claudeOnly` never uses the band reader; "Read pattern from photo" shows for them
- `settCheck` rejects stripes contradicting the tag: crossing lines on jacket/pants stripes or level stripes from the photo (`q.settReject`, `settrej`); level from a close-up or Claude is turned upright; shirts drop crossing lines; ties keep any reading (plaid ties are often tagged stripe)
- `settMemo` caches each input's reading (1.8-2.5 s each on a phone)
- `missedPattern`: sharp close-up tagged solid with bands 12+ ΔE00 apart, two repeats → suggests stripes/check (`measpat`), never sets it

#### Claude's reading
- with a close-up, `readPatternWithClaude` → worker POST /pattern (`claudePattern`): bands each way with widths, pane shape, repeats; saved as `item.patternSpec`; `settFrom` is the fallback; `rereadSett` asks Claude too
- skips a card no longer in `queue`; applies in try/finally so Add redraws; `specSett` returns null for an undrawable answer; `tests/addcards.test.js`
- `claudePattern` keeps `j.camo` for `camoFromSpec`; on 5xx, 401/403 or failure sets `patternFail`: "Claude couldn’t read the pattern right now (the server had a problem)" instead of "No clear pattern found"
- `rereadSett` redraws at once or after Settings closes (`syncRedraw('wardrobe')`); `tests/claudepattern.test.js`
- `settFromSpec` colors each thread from its pixels, Claude's hue where gray, a quarter of the ground's lightness mixed into lines; not on ties (darkened a repp stripe)
- exposure matched only inside `pbox` (whole photo turned navy pinstripe lavender); ground over 15 ΔE00 from Claude's drops the match, then Claude's colors
- ground = whole close-up median only if Claude's ground covers ≥70%, else pixels nearest Claude's ground
- a thin line (stripes ≤10% of the repeat) takes the half of its nearest pixels furthest from the ground
- his navy & white & gray stripe tie has a hand-fixed `patternSpec`; recolors keep it

#### Motifs, weaves and ties
- 'motif' answers become a v3 sett motif {grid, ground, figs} (`motifFromSpec` via `specSett`): colors from nearest pixels, Claude's hue where gray, exposure matched only with a box
- detect.js `MOTIF_PATS` (foulard, polka-dot) never get a band reading (a neat became a diagonal plaid); without Claude the generic tile
- figures can be any shape ('figure' bitmap `bmp`); `cellAspect` → `motif.aspect`, `rowOffset` 'half' → `motif.off`
- a two-color figured dobby shirt (`tests/fixtures/shirt-chevron-closeup.png`) is a motif at full contrast
- shirt weaves (detect.js `TEXTURE_PATS`/`texPat`): layout `texture` gives a one-repeat bitmap (1 = raised), kind, tones, contrast; `texFromSpec` saves v4 tex {kind, grid, lighter, contrast, rel}, `rel` = lightness swing (`texContrast`) over lightness; `aspect` stretches the tile
- `specSett` reads ties' weaves as `tex` too (detect.js `TIE_WEAVES`/`tieWeave`, `claudeOnly`); no second layer; `tests/tieweave.test.js`

#### Camouflage reading
- `camoFromPixels`: middle of the close-up at `CAMO_SAMPLE` px in Lab, hue ×`CAMO_AB` (4), `CAMO_FINE` 10 clusters merged (`CAMO_MERGE`) to `CAMO_K` 6 or Claude's count, under `CAMO_MIN` 3% dropped (coarse clusters grayed MultiCam)
- `camoFromSpec`: Claude's count and blotch size (`blobsAcrossItem` / `CAMO_BLOBS` 4), colors from pixels else Claude's; `readSett`/`rereadSett` fall back to pixels
- a reading gives only shares and seed; colors come from the tags (detect.js `camoTag`)

### `look-base.js`

- the Look beta: `lookOn()` (localStorage `beta_look` '1', `lookBetaMemo`, `setLookMemo` for look.js `lookSet`, serves `look-on`); capabilities (`LOOK_CU`, `LOOK_COATS`, `LOOK_METALT`, `LOOK_ENAMEL`, `LOOK_CLIP_METALS`, `LOOK_METAL_COLS`, `lookCu`, `lookHasPat`); values (`lookCur`, `lookVal`, `lookBuiltins`, `lookClipMetal`); pickers (`LOOK_PK`, `LOOK_KS`); shirt lists (`LOOK_SHIRT_FIBERS`, `LOOK_SHIRT_CLOTHS`, `LOOK_SHIRT_AS`); pattern groups (`LOOK_PAT_GROUPS`, `lookPatGroupOf`)

### `pickscore.js`

- holds `keepOff` (a piece taken off stays pinned), `FOLLOW`, `slotPool`, `pickScores`, `fitOf`, `suggestClean` and the rules below
- ranks each piece by the outfit's score with it (`pickRec`, planner.js `planSim(...).peek(k, rec)`), memoized per day, slot, plan (`pickMemo`)
- `fitTag`: gap 0 Best, ≤4 Good, ≤12 Works; `TEST_PLAN` keeps `fitRule`
- same-named pieces get a second line (`pickSub`: brand, material, notes, else "2 of 2")
- combat boots only with camouflage pants (`handPool`; else history.js `combatAway` "Combat boots go with camouflage pants: pick those first."); other pants or a jacket remove them (`bootsOff`, from `pickRec` and history.js `pickItem`)
- a swap keeps hand-picked later slots (`keepHand`, before `bootsOff`), so `beltless` keeps a hand-picked belt
- suit jacket off: "The suit’s own pants" first (`suitPants`); history.js `swapSlot` pins the best other pants; today.js `setOff` drops `force.bot` when it goes back on
- the blouse is last, "Goes with camouflage pants", unless the pants are (`handOk`)

### `asm-keys.js`

- `ASM_CMV` (1, in every master and picture key) and `ASM_CM_KINDS` (zones, sleeves, lapels, `pxmm` per master), in `asmCmPrepCode`; imported by asm-worker.js after srgb.js; read by tests/asmcode.test.js, asmcolor.test.js, sharedmasters.test.js, tools/asm-cm-upload.js

### `asm-watch.js`

- paints the day's watch over the masters' steel Seiko (owner-approved mockups): `asmWatchPaint` in the watch square only, so Seiko looks keep keys and pixels
- from the master's light: case in its metal (`ASM_WATCH_TONES`), dial in its color, leather strap (scanned grain, edges, sheen, stitches) or bracelet in the case metal; rubber and NATO straps (`ASM_WATCH_STRAPS`) without the scan
- parts: `watch/<kind>.png` (R dial, G case, B strap; `ASM_WATCH_GEO`, open masters `ASM_WATCH_MASTER`), `watch/leather.jpg` (ambientCG Leather038, CC0)
- the worker half (`asmWatchPaint`, `asmWatchDo`, `asmWatchImg`, `asmWatchBlur`) names nothing of core.js; `tests/asmwatch.test.js`
- `asmWatchDo` steps: `asmWatchBox` (the square at the picture's size), `asmWatchRead` (linear pixels, masks), `asmWatchStrap`, `asmWatchMetalDo` (case, bracelet), `asmWatchDial`; `asmWatchHex`
- `tests/workersweep.test.js` paints 72 looks through the real worker on five masters: the only test of worker-only code

### `asm-pocket.js`

- pocket square painted on the finished picture (`asmPocketPaint`, `job.pocket`), outside the hashed lists: bump `ASM_POCKETV` when it changes
- `ASM_POCKETV` 2 (owner: "add more of a fold, it looks too cartoony"): folded strip, uneven top (`dv`), lit crease, layers, tucks, silk or matte (`J.silk`/`J.linen`); `pocketSvg` and `pocketMarks` match
- `ASM_POCKET_GEO`: welt top per master (open masters `ASM_POCKET_MASTER`); `ASM_POCKET_SHAPE` 27 px, lit by `ASM_POCKET_LIT`
- `asmPocketDo` steps: `asmPocketFrame` (corners, lines, fold line `topAt`), `asmPocketLight` (`kl`/`kr`), per pixel `asmPocketWelt` (shadow), `asmPocketFold` (shade, weave, sheen; `ASM_POCKET_CREASES`), `asmPocketCloth` (prints)

### `asm-gl.js`

#### Routing
- the per-look WebGL2 pass (approved after the iPhone bench): ~90 ms a look vs 0.45-1.5 s CPU
- `asmCmBuild` tries `asmGlTry(job, hit)`: covered → `{url, gl:true, ms, renderer}`, else null (`asmGlNot`) and CPU
- worker without WebGL2 (`asmGlProbe`): covered looks (`asmGlOnPage`) go through `asmRunPage`: worker preps and packs (`asmGlPrepOff`, `asmGlPack`, `asmGlGeoPack`), page draws (`asmGlPage`, `lite`), worker finishes (`asmGlFinOff`, `asmGlTail`)
- page uploads in steps (`asmGlUploadSlow`, `asmGlUploadSteps`), reads back without blocking (`asmGlRead`: fence, `readPixels` fallback)
- not covered after all or page draw failed: the worker's CPU paints (`{...job, gl:false}`)
- lost context: CPU for that look, retry after `ASM_GL_RETRY_MS` (60 s); no WebGL2 remembered (`asmGlNone`); an ordinary error keeps the context (`asmGlFail`) unless repeated within that time
- `asmGlRelease` (`WEBGL_lose_context`) in `asmGlLost`, `asmGlInit` size changes, `asmGlFree`
- switch (Settings, Outfit pictures, Advanced, owner only): "Graphics-chip painting" (`asmGlUI`, `asmGlSet`, `asm_gl` '0' = off), last route and time (`asmGlNote`)

#### Coverage
- `asmGlWhy(job, P)` ('' = covered, `asmGlCovers`): masters in `ASM_GL_KINDS`, every cloth but a tile jacket (cardigan); CPU when switch off, `job.look === false`, over `ASM_GL_MAX` (2880), no background
- bad input: missing pieces, tiles over `ASM_GL_TILE` (4096), grid over 8x8, soft herringbone, over `ASM_GL_CUFFS` (15) cuffs, long polylines, folds over a byte (`asmGlLegsOk`), waistcoat cloth unlike the jacket's (`asmGlSame`), patterned belt
- checks in order, first reason wins: the job's in `asmGlWhy`, then `asmGlWhyCloth` (`asmGlWhyTieShirt`, `asmGlWhyOuter`, `asmGlWhySuit`; `asmGlTileOk`), then `asmGlWhySetup(P, jk)`

#### CPU and GL agreement
- GL and CPU pictures share a key and asm-gl.js isn't hashed: keep them within 2 levels (`tests/asmgl.test.js`)
- randomness via `asmH32` (`Math.imul`, `>>> 0`; GLSL `asmGlHashGlsl`); cells via `asmCellV`/`asmCellT`, fading within `ASM_CELL_FADE` (.02 cell)
- sleeve parts in whole numbers (`asmTubePartQ`, `uQ`); tweed cells via float64 tables; polyline segments end where the next starts

#### Shader
- `uOut` is the jacket (jacket masters) or trousers (shirt masters), `uvC` its position; `uAA` = `ASM_CM_AA`; a striped jacket has no cloth look (`uJm.w`)
- the waistcoat uses the jacket's cloth; cloth read once a pixel, `outer()` lights each garment
- one program per master kind (`asmGlVar`, `asmGlUse`): one for all was 2x slower
- tile ties/shirts bilinear; cuffs in the lighting texture (`asmGlCuffs`, `uCu`); `polyAt`; tie clip and shirt buttons are CPU passes after read-back
- the shader is one template string per line: a `//` comment or ${...} cuts the rest of the line; `tests/asmgl.test.js` catches it

#### Textures
- master via `asmGlPack`/`asmGlUpload`, positions RG16UI (`asmGlUploadGeo`)
- `asmGlPack` steps: `asmGlPackChans`, `asmGlPackTab`, `asmGlButtons`, `asmGlPackKeep`, `asmGlPackGeo`
- `asmGlPaint` steps: `asmGlBg`, `asmGlOuter` (`asmGlCloth`), `asmGlColors`, `asmGlTileUniforms`, then `asmGlAtlas` and the draw; `asmGlHexLin`, `asmGlLum`, `asmGlLookOf`
- 16 units: tiles stacked (`asmGlAtlas`), linen and tweed share 14 (`G.clothK`), figure grid `uWg`, a tables texture for legs, `ASM_LIN`, polylines
- ~197-199 MB at 2048, ~230 MB with a waistcoat (`asmGlBytes`); SwiftShader 0.6-1.8 s a look

#### Tests
- `tests/asmgl.test.js`: each `LOOKS` row both ways at 512 in SwiftShader (max 2, mean under 0.1), no WebGL2, lost context, switch, routing, real worker's chip; `has` tags keep rows patterned; `ASMGL_SIZE` 2048/2880, `ASMGL_ONLY=<regexp>`; vest, open and shirt stand-ins derived from the two fixtures
- `lab/gl-bench.html` (iPhone bench) compares live asm-color.js and asm-gl.js; `tests/labbench.test.js` wants ≤2 levels

### `asm-kinds.js`

- new garments' masters (approved from the trace mockup): `ASM_NK` (tee, polo, henley, sweater, sweatshirt, hoodie, qzip on `shirt-open`; cardigan, chore on `suit-open`) with drawn buttons and a cloth family (`ASM_NK_MAT`); un-uploaded masters show the drawing
- knit (asm-cm-job.js `asmNkKnitTile`): stockinette Vs, 8 x 8 a tile (`ASM_NK_KNIT`), 3/3.8/4.6 mm by fiber; cable, stripe, heather
- jersey and fleece plain; Breton bands (`ASM_NK_STRIPE`, 12 mm), heather (`ASM_NK_HEATHER`); chore flat canvas
- cardigans paint on the CPU (jacket tile); tops and chore on the GPU
- `ASM_JF_BASES`: masters showing trousers (can take jeans' faded master)
- coat masters (owner approved round 7 of the overcoat mockup, 2026-12-02): `ASM_COAT` suit-coat, suit-open-coat, vest-coat (overcoat) and suit-rain, suit-open-rain, vest-rain (trench), each its base's zones plus 'coat'
- coat kinds join `ASM_NK` (non-enumerable, `coat` set) and `ASM_CM_KINDS` with `lit` (`ASM_COAT_LIT`): the base master's lit level and fold power for jacket, vest, shirt, so the suit in the opening paints as on a day without the coat
- the coat zone: CPU in `asmCmBuild` like any garment (look, lighting, `asmMelton`); GPU in asm-gl.js `coatC`, its share and light in the high half of the waistcoat texture (RGBA32UI) and a sixth program switch
- a coat's contact shadow on the suit comes from `asmCmLightPrep`'s `OVER` lists ('coat' over jacket, vest, shirt, tie)
- melton (asm-color.js `ASM_CM_MELTON`, `asmMelton`; GLSL `meltonC`): an overcoat's brushed surface from whole phone pixels and `asmH32`, the same on both painters; a raincoat is gabardine (`ASM_CM_MAT.gabardine`), no melton
- a coat painted from a close-up (`asmCuTile`) is painted on the CPU (`asmGlWhy` 'patterned coat'); `tests/coatpaint.test.js` (fixtures `tests/fixtures/cm/<coat kind>/`, made from the built masters)
- routing (asm-cm-job.js `asmCoatKind`, from `asmCmKindOf`): a planned overcoat or raincoat on a suit, suit-open or vest day takes that coat kind, always (the owner: no switch), once the manifest lists its master; vest-open, shirt days and casual outfits keep their kind
- the coat in the job (`asmNkJob` → `asmCoatCloth`: colour, `asmCmMat` 'coat', melton on an overcoat, a close-up's tile when it has one) and in the key (`asmCoatSig`); no pocket square on a coat day (the coat covers the breast pocket)
- coat masters are built on the owner's PC (C:\code\audit-2026-11-13\overcoat\tools\coat_masters.py, from the round-7 tracing) and uploaded with upload-coat-masters.ps1 there; `tests/coatroute.test.js`

### `asm-ocp.js`

- the blouse's master (owner's option A: his own photo, no generation): kind 'blouse' on open-shirt zones (`ASM_OCP_KINDS`): blouse 'dark', T-shirt the shirt zone, pants trousers; no watch, belt, sleeve parts, light map, solved positions
- blouse over a T-shirt, no tie, pants and belt; `asmOcpBase` gives the base outfit; `asmOcpPaint` adds the rank decal
- PERSONAL: never in the testers' list (tools/asm-cm-upload.js `PERSONAL`; testers get the drawing); not in the repo (`tests/fixtures/cm/blouse/` is a stand-in); `tests/ocpblouse.test.js`
- approved look: warm OCP, darker (owner: "still too washed out"), clean edges; built by the ocp-blouse tools on his PC

### `asm-color.js`

- holds `asmBuild` (asm-worker.js and assemble.js's no-worker path): paints or only warms; `asmBuildAfter(r, job)` adds watch, pocket square, OCP decal
- `asmCmCodeText` hashes each listed function's text (`String(fn)`) and constant's value: moving or reordering keeps the fingerprint
- at its end it adds `ASM_NK` and `ASM_OCP_KINDS` to `ASM_CM_KINDS`, `ASM_CM_BTN`, `ASM_GL_KINDS` as non-enumerable, so keys stay the same; it imports asm-kinds.js (`asmNkBase`) and asm-ocp.js (`asmOcpPaint`), which read nothing of it; `tests/garmentpaint.test.js` (its older build sets them on its shim HOOK)
- painter order: asm-keys, asm-watch, asm-pocket, asm-gl, asm-kinds, asm-ocp, asm-color, assemble, mannequin and poses, draw-tex, draw-accessories, draw-clothes, asm-cm-job, asm-look, draw, asm-cm-page, asm-today
- imported painter `let`s are set by their owners: `setAsmOut` (asm-look.js), `setAsmAheadOn` (assemble.js), `setAsmCmMf` (asm-cm-job.js), `setAsmCmWarming`, `setAsmCmMem` (asm-color.js), `setAsmGlState` (asm-gl.js)
- clears a stored `asm_cm` at load (asm-cm-page.js `asmCmSet` stays for tests)
- `tests/asmcolor.test.js` (512 px fixtures in `tests/fixtures/cm/`)

#### The painting
- `asmCmPrep` once per master (setup), `asmCmBuild` per outfit: per pixel the zones' Uint8 shares (sum 255) of cloth x light (over the zone's 75th percentile, white shirt 90th; ≤1.6, shirt 1.15); the median made garments too light
- skin, watch, buckle, dark details are the master's pixels (never greener than red or blue); skin never bluer than red
- above usual brightness cloth gains neutral light; past full, toward white keeping hue
- `asmCmKind(o)`: jacket+tie `suit` (`vest` with a waistcoat); jacket only `suit-open` (`vest-open` unused); tie only `shirt-tie`; neither `shirt-open` (needs `o.bot`, `o.belt`)
- shirt masters' sleeves carry the shirt weave; jacket masters' cuffs run it along the arm
- houndstooth, sharkskin, birdseye, nailhead in `suitCol` as `T.wv` (4x4 points a pixel)
- background: the picture darkened by the figure's shadow (`P.bgShadow`, `ASM_CM_BG_SHADOW` .22); else a flat `#E6E2DC` wall
- `ASM_CM_RIM` (24 px at 2048): jacket pixels near the wall join the adjacent sleeve or lapel
- one setup in memory (`asmCmMem`), others in IndexedDB packed (`asmCmPack`/`asmCmUnpack`: 145 MB → ~5 MB, 0.6 s vs 23 s); `diskCache` false skips it

- `asmCmItems`: the waistcoat zone is `o.vestOf || o.top` (an odd vest paints in its suit's cloth, its own `waistcoat:` key line; the GPU refuses it, `asmGlWhy` "waistcoat cloth not the jacket's", so it paints on the CPU); draw.js/mannequin.js fill `.fig-vest` with `vestSuit`

#### Cloth look and lighting (owner's choices from mockups)
- `ASM_CM_LOOK`, `ASM_CM_LIGHT`, `asmCmLightPrep`; a striped jacket (`c.suit.k`) keeps its cloth (`e.keep`) but is lit
- dark cloth (under .035) takes the full look; lighter keeps its color (`e.light`; owner: "the colors are good, I just need lighting fixes"), only large folds get contrast (`lgam` 1.3)
- full look: albedo between black wool (`ymin`, `chroma`) and white cotton (`cmax`), neutral sheen, bolder weave on dark, soft curve; `job.look === false` skips it
- lighting (`hit.lx`, 16-bit `P.lx`, packed): contact shadows, window from the left (`win`), lit edges, warm shadows, grain; trousers only fold light and belt/buckle shadows (`OVER`)
- silk tie: `ts` .018, `tsw` .2, `te` .2 (owner: too glossy); sheen by brightness (`asmTieSheenK`, `ASM_TIE_SHEEN_Y` .18, `ASM_TIE_SHEEN_MIN` .15), only where lit (`ASM_TIE_LIT`, `asmTieLit`)
- ribs softened (`ASM_CM_AA` .7 in `suitCol`; `job.aa`); fade `ASM_CM_AA_FADE` (.05, `asmAaK`) so float64 and float32 agree
- light map (record `light`, `job.light`): R form (under 1.63, overflow made black specks), G glow (`ASM_CM_GLOW`), B collar shadow (`ASM_CM_COLLAR`); old ramp `ASM_CM_WINK` (.8); ribs follow light (`ASM_CM_WLIGHT`, `asmCmWk`)
- folds open only on dark cloth (`asmCmFoldW`: full below .02, none from .05, ≤ `ASM_CM_FOLD_MAX` .55; `ASM_CM_FOLD` garments), mean restored `ASM_CM_FOLD_KEEP` (.8) (owner: it washed out mid gray); striped jackets none, keeping `ASM_STRIPE`'s shadow
- the owner judges depth and tone first: show a mid-tone look before calling a lighting change done
- `asmCmFinish` (`ASM_CM_FIN`, `asmCmFinPrep`, `hit.fin`): softened outline, room color on the edge, grain
- `ASM_CM_MAT` = [power, highlight] (`e.mp`, `uMatS`/`uMatT`): linen crisp matte, tweed/flannel soft, worsted slight sheen, silk tie shiny, knit/wool ties matte; velvet [1.2, 1.45], sheen [1, 1.3], tropical [1, 1], stretch [1, 1.2]
- filtered tile reads (`asmCmMips`, `asmCmRead`, `ASM_CM_MIPS` 4, `ASM_CM_LOD0` 2; `tileRead`/`tileLv`, levels in `asmGlAtlas`)

#### Buttons, hands, ties
- the button between finger and thumb (`dark` zone under 160 px) is horn in the jacket's color (`BL`/`BT`)
- shirt buttons drawn (`ASM_CM_BTN`, `asmCmButtons`), placed by eye per master (redo for a remade master); `asmCmBtnCol`: `ASM_CM_BTN_MIX` (.55) shirt into `ASM_CM_BTN_PEARL` (owner's pick); `ASM_CM_BTNV` in those keys
- `asmCmHandEdge`: within `ASM_CM_HAND_R` (6 px) of skin and shirt shares follow the master; skin over `ASM_CM_HAND_STRAY` (24 px) from a hand goes to the largest zone (owner: pinkish tie edge "looks terrible"); light pixels by the tie are shirt; below `ASM_CM_HAND_LIT` (150) no pixel gains skin; cool cuff pixels in the watch hull are shirt (`ASM_CM_CUFF_PX`, `ASM_CM_CUFF_STEP`); `tests/cmhandedge.test.js`
- the knot ends at the tie's neck (narrowest row in the top 30%)

#### Trousers and solved positions
- trousers lines follow the legs (owner: straight read as printed on): `asmLegsPrep` (`P.legs`, `ASM_LEG_SMOOTH` 40), `asmLegsAt` (cylinder about the fly, then creases: `ASM_LEG_BLEND` 140, `ASM_LEG_K` 1.15; `ASM_LEG_FOLD` 150, ≤ `ASM_LEG_FOLD_MAX` 4 px)
- solved positions (owner's pick; `asmGeoPrep`, `asmUvAt`): two PNGs per master, round((position+1024)*16) in red/green, blue the piece; patterns at solved positions (`uvAt`), body via `asmFlowAt`, `ASM_SLEEVE_FLOW` out; `asmCmRefit` refits sleeves creased over 15 deg; they match his sleeve stripe spacing within ~4% (cylinders 8-9% off)
- pieces: 1 body, 2 shirt front, 3 trousers, 10..39 sleeves, 40..59 lapels, 60..79 cuffs (jacket masters), 80 knot, 81 blade (`e.rep`); no shear on sleeves and tie (it hooked pinstripes)
- maps decoded at `ASM_GEO_PX` (2048), resampled by value; made on his PC (C:\code\watch-test\geo3d, Sapiens normals), uploaded as `uv-u.png`/`uv-v.png`; a remade master or mask needs new maps and light map

#### Setup key
- setup key: master record, `ASM_CMV`, `ASM_CM_PACKV`, `asmCmSrcSig` (hash of `asmCmPrepCode`: `asmCmHandEdge`, blur, tube helpers, `ASM_CM_RIM`, `ASM_LEG_K` ...); a change reworks every setup on every device
- the CPU/GPU agreement helpers are hashed: `asmH32`, `asmCellV`/`asmCellT`, `ASM_CELL_FADE`

### `assemble.js`

#### Role and switches
- the painter's base: cloth and geometry helpers (weaves, sleeves, body flow, linen, tweed, tie bar) and plumbing (worker, queue, idle release, kept-picture URLs, retries); looks paint on color-coded masters; without a master, photo or drawing
- `ASM_ON` (= not `ASM_TEST_OFF`): off, Today shows photo or drawing, nothing fetched or painted; tests run off unless `module.exports.assembled=true`
- `ASM_VER` (3) is in every key (`asmKey`), masters' too: never change it
- `ASM_SIZE` 2048; a larger `ASM_CM_SIZE` (tests: 512, or 2880 for `ASMGL_SIZE`) paints larger and scales down
- stored `asm_paint2`, `asm_none`, `asm_vest` are removed at start-up
- the owner: no picture made or paid for by itself (no month batch, no outfit photo made in the app); never add automatic paid generation back
- functions replaced elsewhere are `let`s with setters (`setAsmData`, `setAsmJpeg`, `setAsmAheadOn`), so internal calls reach the replacement

#### The worker
- `asmJob(o)` gathers data, `asmBuild(job)` paints in either thread, `asmRun(job, front)` queues, day on screen first (`asmQ`); `asmWorker` starts `asm-worker.js`
- no worker (`{ready:false}`, `asmWorkerDown`): paints on the page, nothing ahead (`asmOffPage`); `window.ASM_NO_WORKER` forces it in tests
- `asmPost(job, front, step, transfer)`; an `asmRunPage` step (`glPrep`, `glFin`) a stopped worker can't answer fails, and the page paints
- unanswered in `ASM_RUN_MS` (180 s, `asmStuck`): fails, worker replaced, queue continues; `tests/asmstuck.test.js`
- idle release (`asmIdleArm`, `asmIdleEnd`): the worker (~146 MB setup + 176 MB textures) goes `ASM_IDLE_MS` (150 s) after its last answer or once hidden (retried each second); not while painting, queued, building ahead, warming, in an `asmRunPage` step (`asmPageN`) or saving a setup (`st.saving`); `asmGlFree` with it; `asmW` null, next `asmRun` starts a new one
- kept pictures (meta `asm:out:<key>`, newest `ASM_KEEP` 150) are Blobs via object URL (`asmImgOf`)
- only the worker's answer (record or 404) marks a key tried (`asmTried`); failed downloads retry after `ASM_RETRY_MS` (30 s, `asmRetryAt`)
- a refused listed picture isn't fetched again until the list is reread (`asmPreNo`)

#### Shirt weaves (owner's choice from renders of his shirts)
- herringbone at Claude's count (`ASM_SHIRT_MM` 550 / `sett.tr`), 12 mm when at the cap (`ASM_TR_CAP` 80) or missing (`ASM_HB_TR` 45)
- figured weaves (dobby, basket, twill): repeat from the close-up (`asmTexMm`/`asmRepeatPx`, close-up `ASM_CLOSEUP_MM` 80 mm wide), ≥ `ASM_TEX_MIN_MM` 2.9 mm; counts capped (`cleanPattern`)
- end-on-end and unread weaves (oxford, twill, chambray): plain with a faint fleck (`{f:'fleck'}`); drawn larger, end-on-end read as pinstripe
- figured shirts (`asmMotif`, count `cr`) in color, two cells of `ASM_CLOSEUP_MM` / cr, never under the minimum (owner: "perfect")
- weave upright on the front, along the arm on cuffs (`asmShirtAngles`)
- `ASM_PX_MM` (3.2 px a mm at 2048) for the whole picture

#### Ties (owner's choice from his ties)
- asm-look.js `asmTieTile` renders the reading (`fabricDef`) without turn or sheen line, 3x3 tiles, middle read, in the reading's colors (tag colors turned pink lavender); no reading: tagged color; `asmTieSig` (with `ASM_TIEV`) in the key
- `asmStripeCount`: a striped tie's close-up gives direction and spacing; over a third off `cr`, repeats rescale; not for checks
- woven tie repeats across at most `ASM_TIE_TEX_MAX` (50, twill/herringbone; under 3 px they went flat) or `ASM_TIE_FIG_MAX` (22, figured)

#### Jacket cloths
- band readings (asm-look.js `asmSuitBands`: `v:2` sett with `tr`, `STRIPE_PATS`/`CHECK_PATS`) via `asmSuitTex`: repeat `ASM_SHIRT_MM / tr` mm, Claude's band colors from `patternSpec` (owner's choice)
- lines ≥ `ASM_LINE_PX` (4) at 2048, stripes `ASM_STRIPE_PX` (3) (4 made his pinstripe heavy); windowpane crossings full strength
- `ASM_STRIPE` (fit to his navy pinstripe): line 18% toward line color, 2 px blur, strength ±30% every 8 px, weave under it 8%; dark ground 40% saturation, steeper shading
- weave under bands (asm-look.js `asmClothOf`: linen, herringbone, twill): diagonals 4 px apart with flecks; herringbone columns half a repeat, else 8 mm
- linen (`asmLinen`, `asmLinenTile`): two-pixel threads with slubs, 5.5% spread
- plain twill (asm-look.js `asmSuitTwill`, `asmTwillTex`; `ASM_TWILL` amp .06, fleck .025, mix .22)
- the main color dominates (owner, 2026-12-01, audit D1-8-02): a second color lighter than the cloth is mixed in only until the cloth's mean rises `ASM_C2_DL` (6) L* (`asmC2Keep`), in `asmWorstedTile`, `asmTwillTex` and `asmMicroTex`; a small figure's own shading grows back as its mix shrinks; a darker second color keeps the full mix; `tests/asmtwill.test.js`
- a houndstooth's teeth are its pattern (owner, 2026-12-01: at 6 L* it went nearly solid): its own cap `ASM_C2_DL_HT` (22 L*) in `asmMicroTex`
- herringbone without bands (`asmSuitWeave`): `ASM_HB_MM` 5.4, `ASM_HB_RIB` 3.6, `ASM_HB_AMP` .28, `ASM_HB_FLECK` .16, `ASM_HB_YARN` .5, `ASM_HB_MOTTLE` .13, `ASM_HB_GRAIN` .1, `ASM_HB_FLOAT` .7/1.1, `ASM_HB_PBRK` .25, `ASM_HB_THIN`/`ASM_HB_BREAK`/`ASM_HB_SOFT` 0 (breaks read as stripes, soft edges as seams)
- `asmHbCw` snaps columns to whole half rib-spacings so Vs meet (5.4 = 3 x 1.8; owner saw stair-steps)
- tweed (asm-look.js `asmSuitTweed`, `asmTweedTex`, `asmTweedTile()` 512 px; checks keep the band painter): 2 px threads changing yarn every 1-3 px (`ASM_TWEED`), nubs, flecks in 1.8% (second color: Donegal); upright
- small figures (`ASM_MICRO`, `asmMicroGrid`; asm-look.js `asmMicroTex`, `asmMicroKind`): houndstooth, sharkskin a 2/2 twill of dark and light yarns; birdseye, nailhead drawn; tonal without a second color
- `ASM_SUITV` (7) is in `asmSuitSig`

#### Sleeves, body, lapels
- a sleeve is one tube (`asmSleeveSegs` on ≤512 px, `asmTubeAt`); past `ASM_CREASE_DEG` (30 deg) a crease (`asmTubePart`, `asmTubePartQ`), forearm in front; `asmTubeTabs` refits parts; less bent: `asmPolyAt`
- cylinders (`ASM_TUBE_K` 1.15) close stripes toward edges; `ASM_SLEEVE_FLOW`, `ASM_FORE_K` (1.15, nearer forearm larger) in `asmTubeAt`
- body stripes follow a flow from his target photo (`ASM_FLOW`, `asmBodyFlow`, `asmFlowAt`); lapels one straight part each

#### Tie bar
- drawn (`asmBarDraw`, owner's choice): `ASM_BAR_AT` (0.6) down the tie, square to it, from its left edge (owner: a clip doesn't float), `ASM_BAR_LEN` (0.8) wide, `ASM_BAR_MM` (5.5 mm) tall, polished, lit upper left, soft shadow; none with a waistcoat
- color (asm-look.js `asmBarRgb`): `ASM_METAL` for silver, white, grays, gold, rose gold, gunmetal, else enamel (`colOf`); `asmBarSig` (`ASM_BARV`) in the key

#### Tests
- `tests/assemble.test.js`, `tests/asmcloth.test.js`, `tests/asmweave.test.js`, `tests/asmtwill.test.js`, `tests/asmahead.test.js`, `tests/asmserverpic.test.js`, `tests/asmstuck.test.js`; `tests/asmrelease.test.js` (release, no WebGL2, GL error, buttons, swatch ids)

### `mannequin.js`

- Today's figure until the painted picture is ready, and Shop's (`figureSvg`): a traced vector mannequin per master, same pose and frame (owner's choice); `outfitMannequinSvg`, viewBox 390x390
- it and mq/*.js put `outfitMannequinSvg`, `mqData`, `MQ_RAW` on `self`, end with `export {}`; draw.js reads them
- `mq/<kind>.js`: `MQ_RAW` JSON parsed once by `mqData(kind)`; 29-40 KB gzip; in sw.js `ASSETS`
- `tools/mq-trace.py` (venv C:\code\geo3d\.venv) makes them from C:\code\watch-test\colormaster\out-<kind>\ (masks, `uv-u.png`, `light.png`, photo) and normals in C:\code\watch-test\geo3d\sapiens-2b\<kind>-cc\; rerun when a master or the background (asm-cm-job.js `asmCmBgKey`) changes, then bump `CACHE`
- poses: vest, suit (blazers too), `suit-open` (`.fig-open`), `shirt-tie`, `shirt-open`; `vest-open` uses vest with the tie area as shirt; a jacket without tie is `suit-open`
- outlines: Douglas-Peucker, Catmull-Rom with control points within a third of the segment (owner: "jagged spikes coming out of the neck"); `EDGE` 6 / `PAD` 16
- pieces: sleeves 14/15, 18/19, lapels 43/44, collar 45/46, cuffs 60-79 (60-89 without tie), knot/blade 80/81
- fills `suitB`, `suitL`/`suitR`, `shirt`, `tie`, per part `sp<i>`, `cuff<i>`, `tie<i>`, `leg<i>` (base `pants`, `FIG_SCALE` bot) at the part's stripe angle (legs by asm-color.js `asmLegsAt`); pinstripe jackets 1.6x
- striped jackets get the painter's lift (draw.js `figStripeLift`, `FIG_STRIPE_MIX` .3, `patternSpec.across`)
- shirt buttons where painted (`ASM_CM_BTN`, tracer `BTN`), `.fig-shirtbtn`, colored by `asmCmBtnCol` (`btnCol`; pearl 239, 236, 231 without asm-color.js); `.fig-belt`, `.fig-buckle` in 5 bands
- kept ids/classes: `bladeP`, `lapL`/`lapR`, `.fig-vest`, `.fig-clip`, `.fig-watch`, `.fig-skin`; no use element in a clipPath
- shading: one lossless 195 px WebP scaled smoothly, weighted by the figure share; no SVG blur
- office behind (`.fig-office`, pose `office`, 200 px JPEG; owner: no jarring switch); office false draws `bg`; wall shadow baked as the painter's (`bgShadow`, `ASM_CM_BG_SHADOW` .22; `wallShadow`)
- lit edges from `light.png` G and normals, collar shadow from B, seams from a difference of Gaussians, hand shadow from skin and watch masks
- hands in 9 tone bands (owner's choice); the watch is always the master's steel one in 7 bands (owner's rule)
- clip as the painter's (assemble.js `asmBarDraw`), never with a waistcoat; pocket square (`pocketSvg`, `fig-pocket`) at asm-pocket.js `asmPocketQuad`, print by draw.js `pocketDef`; jacket poses only
- `tests/mannequin.test.js` (fabrics, watch, clip, legs, buttons, clip paths, top rows, size, nearest pose, 150 ms); `KINDS` lists poses

### `draw-tex.js`

- texture tiles: `texPlainBand`, `TIE_TEX_K`/`TIE_DARK_L`/`TIE_DARK_X`, `texTones`, `texTileUrl`, `texTileSmooth`, camo and OCP tiles, `fabricDef`, `casualTile`; imports core.js, detect.js, bus.js; own `HOOK` line
- `fabricDef` builds `fabCtx` (colors, pattern, role flags, twill grain, `tile`, `usableSett` asked once) and hands it to the first family that applies, one line each, else `plainTile`
- reading families, in order: `ocpTile`, `camoTile`, `wovenReadTile` (herringbone/twill reading), `weaveReadTile` (figured bitmap), `motifReadTile` (`motifFigure`), `settReadTile`, `stripesReadTile`, `checkReadTile` (`bandRects`, `fabRot`); then `casualTile` for `HANDPICK_TYPES`
- generic families (`GENERIC_FAMILY`: pattern → helper): `stripeTile`, `shirtWeaveTile`, `weaveTile`, `checkTile`, `tieMotifTile`; `herringboneTile(F,…)` is shared
- `tests/fabricdef.test.js`: byte for byte as origin/main's over 270k pattern × type × role × context × reading × coloring calls (with and without a canvas), and V8 block coverage of every fabricDef block
- a `sett` draws first (bands, crossings at half opacity, angled for ties); 'fig' keeps the repeat's width share; no sheen line on read tie stripes and figures
- motifs: 2x2-cell tile (`corner`, `alternate-cells`), 45° for diagonals; figures from the bitmap, T*aspect cells
- plain wool 'fig' and 'dot' get a faint grain (`FINE_TWILL`), none under stripes or checks (testers read it as stripes)
- `fabricDef(…, flat)` (draw.js `swatchSVG(i, drawn, flat)`, `itemThumb(i, full, flat)`): plain cloth with no grain; the pattern sheet's tiles and large preview use it (colpick.js `renderPatPick`; audit D1-8-06: the Solid tile read as a stripe); painter calls never pass it; `tests/replay/scripts/D1-8-06.js`
- small swatches use `fabricDef(…,'dot')`: two band repeats, three motif cells, 2.5 weave repeats at 1.7× contrast; windowpane and jacket checks ~two panes
- `texTileSmooth` (owner's "Smooth + thread grain"): `TEX_SMOOTH_SIG` .32, `TEX_GRAIN` ±3.5%
- `casualTile` for `HANDPICK_TYPES`: Breton stripe, heather, cable; knit V-stitch (`CASUAL_KNIT`); 'dot' `CASUAL_DOT` .55
- `camoTileUrl`: `CAMO_PX` 320 px seamless PNG (null without canvas); a swatch ~one tile, the figure `tr` tiles across
- `ocpTileUrl` (`OCP_PX` 512): a drawn garment stands for `OCP_DRAW_MM` (560 mm)
- shirt textures in the tagged color (`texTones`: swing ×0.4, ≤7 L*, mean at the tag, white grounds slightly darker) as soft tiles (`texTileUrl`), ≥6 units a repeat on the figure
- herringbone/twill textures use woven tiles (`herringboneTile`), not Claude's bitmap; contrast from `rel`, swatch ≤20 column pairs; figured weaves keep the bitmap
- herringbone stripe plain bands from the bitmap (`texPlainBand`: constant columns; all 1 = satin) after each twill column (`herringboneTile(…, band)`); the worker prompt asks Claude to mark them
- without a canvas context `texTileUrl`/`texTileSmooth` return null and cache nothing (iPhones out of picture memory refuse canvases); `tests/canvasrefuse.test.js`
- `TIE_TEX_K` (2.6): tie weave swing over the shirt's, also in `fabricDef`'s twill branch; ties under `TIE_DARK_L` (20 L*) get `TIE_DARK_X` (1.55) × that for figured weaves (generic branch only)

### `draw-accessories.js`

- shoes, socks, belt, watch, combat boot; imports core.js; own `HOOK` line
- oxford (`SHOE_OX`) traced from his black calf pair; all styles but sneakers adapt it (owner's choice): `drawShoePair` (item, P, style), `SHOE_ST` paths (`drawShoeSide`)
- sneaker (`SHOE_SN`, `drawSneakerPair`; owner: "a normal pair of Nike sneakers"); combat boot (`SHOE_CB`, `drawCombatPair`; owner: "really nail the trace and detail"), sole `CB_SOLE_DARK` .14 darker, photo never committed; no maker's marks
- `--shoe-edge` in dark theme; belt (`BELT_D`, `drawBelt`) from his oxblood belt, buckle in `METAL_TONES`
- watch (`WATCH_D`, `drawWatchTraced`) from his steel chronograph, no name; follows `watchOpts` (metal, dial, strap, bezel, hands)
- `drawSock(color,P,toe,pat)`: mirrored pair (`matrix(-1 0 0 1 100 0)`, toes right; owner's choice), back sock 12% darker, toe and cuff in the toe color (`class="sock-toe"`); `SOCK_D` 0..100 box
- `sockPat(i)` (null = plain), `sockPatDef` tilted `SOCK_TILT` -20°, `sockClock` at `SOCK_CLOCK_AT`; draw.js `swatchSVG` draws the knit flat at 0.62

### `draw-clothes.js`

- `trouserMarks`, suit, blazer, raincoat, pants, shirt, casual tops, blouse (`OCP_RANK_SVG`, `.ltcol`), tie, coat; imports core.js, detect.js, draw-tex.js; own `HOOK` line
- photo-less items are traced from product pictures (owner's asks; tools not in the repo); compare new drawings beside the others at 260 px
- traced (owner's picks): suit (`SUIT_D`, `suitMarks`, `SUIT_FAB` .28), blazer (`BLAZER_D`, X=(x-835)*.052+50, Y=(y-40)*.052, `BLAZER_FAB` .26), coat (`COAT_D`, `COAT_FAB` .23), raincoat (`RAIN_D`, X=(x-742)*.0518+50, Y=(y-68)*.0518, `RAIN_FAB` .26), shirt (`SHIRT_D`, three buttons, `SHIRT_FAB` .55), tie (`TIE_D`, `TIE_FAB` 1), pants (`PANTS_D`, legs open below the crotch, `PANTS_FAB` .22)
- models' eyes (`figEyes`) measured from the photo (by eye they looked cross-eyed)
- jeans and chinos keep twill details; cargo (core.js `isCargo`) adds `cargoPockets` (`cargo-pocket`)
- `casualMarks`/`CASUAL_D` (mirrored by `casMir`): T-shirt, polo, henley, sweater, sweatshirt, hoodie, quarter-zip, cardigan, chore jacket
- blouse (`blouseMarks`, owner-approved): tapes from core.js `blouseTapes` (`BLOUSE_TAPES`), rank `OCP_RANK_SVG`; `i.rolled` rolls sleeves

### `asm-cm-job.js`

#### Kinds and jobs
- a look's painter job (`asmCmRoute`, `asmCmSig`, `asmCmJob`, `asmJob`, fingerprint list `asmCmCode`): master, cloth, tiles, new-garment and blouse jobs, watch and pocket, keys; with asm-look.js it reads only core, detect, draw, photo-keys and the painter (lab/gl-bench.html loads them)
- `asmKindOf(o)` (= `asmCmKindOf`, else `asmCmKind`): a casual top without jacket or tie on trousers and belt is its own kind; so is a cardigan or chore jacket over a dress shirt without tie; other casual outfits have no master; `figKind` keeps the base pose
- `asmJob(o)`: `asmCmJob` (blouse from the outfit without it, asm-ocp.js `asmOcpBase`), `asmNkJob` swaps records (`asmCmBaseJob`) and cloth (`asmNkCloth`), then `asmOcpJob`; the watch uses base geometry
- new kinds' keys add `nk` + `asmNkSig()` (`asmNkCode`): changes repaint only them
- jeans (`trouserKind` 'jeans') on `ASM_JF_BASES` paint on `master-jeans` (`asmJfKey`) once listed (`asmJfWants`); key adds `jf` + date

#### Routing
- `asmCmRoute` decides the painter (`{how, gap, why}`: flat, bands, twill, herringbone, tweed, tile, tie, look, cord, sucker, camo, or plain with gap 'reading'/'painter'); used by `asmCmJob`, the item sheet (`asmGapNote`) and Painted plain (`asmCmGaps`)
- camouflage on jacket, vest, pants or shirt routes `camo` (`asmCamoTex`, asm-color.js `ASM_CAMO` T 384, tile `ASM_SHIRT_MM` / tr): owner asked "why do they look different" when shirts drew pinkish
- other patterned shirts/trousers: one `fabricDef` repeat (`asmCmTile`, softened toward ground: shirts 45%, trousers 30%); solids and belts flat
- woven shirts (`asmWeave`) unsoftened, sized by `asmTexMm`, read 3x3 a pixel (`tile.fine`): softened, his white diamond looked plain
- herringbone shirts (`asmHbShirt`, owner: "every other column lighter"): `asmHbShirtLook` mean at `ASM_HB_SHIRT_Y` (.78) of the tag, second column +`ASM_HB_COL_LIFT` (.07) linear; tag `'/hbs'`; `tests/hbshirt.test.js`
- bandless herringbone jackets, own twill/herringbone patterns, and twill/herringbone/tweed trousers take jacket cloths; `asmCmWeaveTag` marks those keys
- knit ties (`asmKnitTile`, 14 Vs across), paisley ties (`asmPaisleyTile`, 2.6 across; cream on dark, aubergine on light without a second color)
- own patterns are painted (owner: "the painter must repaint the outfit using it"): weave or figure routes `look` (`asmLookSuit`, `ASM_LOOK.px`, `ASM_LOOK.amp[contrast]`); stripes/checks via `asmSuitBands` (`s.look`); tag `'/lk'` (`asmLookTag`)
- plain corduroy/seersucker without close-up routes `cord`/`sucker` (`asmPileKind`, `asmPileTile`, `ASM_PILE`: 12 wales/30 mm; 4 stripes/24 mm); tag `'/p'`; velvet only its light
- suit trousers (`o.suitBot`) take the jacket's band cloth at the master's scale (`lsc`), tag `/sc` (`asmCmTrSc`); lined cloth adds `/lg` + `ASM_LEGV`; `tests/takeoff.test.js`
- dark ties get `/tsh1` (`asmCmTieTag`)
- `ASM_NO_PAINTER`: only "other" on jackets and trousers; `tests/asmroute.test.js`: every `PATTERN_LIST` entry is in `PATS_BY` and every pattern is painted, waits for a reading, or is listed
- still flat: unread pinstripes, plain-weave melanges, trousers without a band reading
- `asmCmMat` picks `ASM_CM_MAT` from material, pattern name, description (velvet, sheen, tropical, stretch from material only)

#### Cloth from the close-up (owner: brown suits "just look bland")
- jacket, waistcoat or trousers routed `flat`, `twill`, `plain`, `herringbone` with a close-up (`asmCuWants`) paint a tile cut from it (`asmCuTile`, `asmCuTag`); stripes, checks, tweed, linen keep their painters
- worsted twill without close-up (suits, blazers, dress pants `asmCuWants` refuses, e.g. near-black): `asmWorstedTile` (owner's pick "strong"): ribs ~60° right (`ASM_WT` k 14,8 on 256, mm 24), uneven ribs, twist, fleck, amp 2.8; tag /wt1 (`asmWtTag`); herringbone, chinos, jeans keep asm-look.js `asmTwillTex`
- asm-color.js `asmCuPatch`: sharpest largest clean square on a 420 px copy (even light `ASM_CU.even`, no seam over `ASM_CU.edge`); paper = solid (`ASM_CU.solid`) brighter than `ASM_CU.paper` x 30th percentile; none clean: no tile
- `asmCuTile1`: 256 texels, light flattened at 1/`ASM_CU.flat` (18), wrapped (`asmCuWrap`), detail on the tagged color, `ASM_CU.zoom` (3) x life
- fine/worsted (`asmCuFine`) ≤ `ASM_CU.fine` (.5; owner: "half strength"); others raised to `ASM_CU.show`; darker than `ASM_CU.dark` refused (`asmCuDark`: his black suit lost its ribs)
- herringbone close-ups `ASM_CU.hb` (3) x life on body, lapels, waistcoat, `ASM_CU.hbs` (2) on sleeves (owner: "put the herringbone on triple"; `uSlv`)
- a new close-up or color repaints the item's looks; `ASM_CU` in `asmCmCode`; `tests/asmcu.test.js`

#### A figured shirt from its close-up (owner: "Build it with the strict confidence test")
- a `tile` shirt with a close-up (`asmCrWants`) gets one whole repeat cut from it when the finder is sure (`asmCrTile`, `asmCrTag`); else drawn (blended square edges double a regular figure)
- `asmCrTile1`: aligned cells (`ASM_CR.align`) averaged along rows, ground = tagged color, life size, ≤ `ASM_CR.TWmax` texels; usable by both painters
- finder (asm-color.js `asmCrFind`): lighting divided out, smoothed `ASM_CR.smooth` px, self-similarity to W/`ASM_CR.D` (4); every strong peak pair tried, the cell explaining most wins (smallest within `ASM_CR.near`), checked across alternate cells; sides kept within `ASM_CR.tilt` deg of level/upright (owner: "how come they turned the pattern sideways?")
- strict test: `per` ≥ `ASM_CR.per` (.6), `sd` ≥ `ASM_CR.sd` (.12); "White & grey & white dobby" and "Lavender & navy micro-print neat" pass, tone-on-tone fails; `tests/asmcr.test.js`

#### Keys and fingerprint
- `asmCmSig`: kind, `'p'` + `ASM_CM_PAINTV` + `asmCmCodeSig`, each garment's color, second and third colors, reading, spec, background and manifest dates, feature tags; `asmCmOutKey` hashes it
- `asmCmCodeSig` hashes everything in `asmCmCode` (closure of `asmCmJob`, `asmCmPrep`, `asmCmBuild` over asm-keys.js, assemble.js, asm-color.js, asm-look.js, asm-cm-job.js): any change repaints every look; now g8x03t (setups 14g16pr), computed
- `tests/asmcode.test.js` fails when a reached name is missing from `asmCmCode`/`asmCmPrepCode` (memo state on `SKIP`): add new helpers there
- `asmData` is in `asmCmCode`, not `asmCmPrepCode` (the worker swaps its decoder)
- srgb.js is in neither: the test pins it (`SRGB_PIN`); change only with a planned repaint (bump `ASM_CM_PAINTV`, update pin)
- unhashed: draw.js `fabricDef`; a repaint-worthy change there needs `ASM_CM_PAINTV` (9) or a look tag
- a repaint needs no ask when pixels match on all five routes (worker GPU, worker CPU, page draw, page CPU, page GPU); moving painter code needs that proof

#### Records, background, manifest
- `asmCmKey(kind, name)` = `asmKey('cm'+ASM_CMV+'/'+kind+'/'+name)`: master (2880 JPEG), `mask/<zone>` (2048 PNGs summing to white), sleeve and lapel parts
- background (owner: one blurred cream office): `asmCmBgKey()` = `asmCmKey('all','background')`, date in `asmCmSig`; `asmCmBgGet` once a session
- manifest `asmCmMfKey()` = `asmCmKey('all','manifest')`, signed `asm/cm-manifest {"keys":{<key>:<record date>}}`; dates go into look keys (`asmCmRev`, `mf:`) and setup keys (`job.rev`)
- solved positions and light map count once listed (`asmCmGeoKeys`, `asmCmLightKeys`): dates in keys, `asmCmJob` sends `job.geoU`, `job.geoV`, `job.gt`, `job.light`; `tests/geomaps.test.js`
- `asmCmJob` passes the chip switch as `job.gl`

#### Watch, pocket square, OCP
- `asmWatchJob` adds `job.watch` (and `asmWatchSig` to the key) only for a watch unlike the steel Seiko (`asmWatchPaints`: not silver, not white dial, or leather); works out `white`, `dial`, `dark`, `strap` on the page
- `asmPocketSig` (`pocket:`) only with a square and a jacket
- OCP pants (`isOcp`) take `asmOcpTex` (`ocpImage`, `OCP_CAMO.mm` 450 mm, ripstop `ASM_OCP_RIP`); bump core.js `OCP_V` on change
- his OCP cloth (personal `ASM_OCP_CLOTH`): once listed, `asmOcpPhotoTex` gives OCP pants that cloth to match the blouse, `asmOcpSig` adds `oc:` + date; testers (404) keep the made-up OCP
- listed but download failed (no `asmTried`): `asmOcpJob` gives no job, a later try paints; only 404 falls back; `tests/ocpcloth.test.js`
- blouse: no watch or pocket square; rank (`blouseTapes`, `OCP_RANKS`): `ASM_OCP_MASTER_RANK` ('maj') paints nothing (his own Major tab, owner's pick); others cover `ASM_OCP_BOX.tab` and draw `OCP_RANK_SVG` in `ASM_OCP_BOX.rank`, ink `ASM_OCP_INK` (`asmOcpDecal`); bump `ASM_OCP_DECV` on change; tapes as photographed (`tapeName`/`tapeService` only for the item drawing)

### `asm-look.js`

- cloth tiles, keys, kept pictures on the page: `asmKey`, `asmCmKey`, `asmCmUse`, `asmOutKey`, `setAsmOut`, `asmStamp`, `asmWants`, the worker list, cloth makers (rules under assemble.js)
- `asmTieFor` takes `s.tex`, `asmTieTile` draws it via `fabricDef(…,'asmtie')`; `TIE_TEX_K`, `ASM_TIE_TEX_MAX`, `ASM_TIE_FIG_MAX`, `TIE_DARK_L`, `TIE_DARK_X` in `asmTieSig`
- `asmDrawn()` (= photo-keys.js `picsDrawn`): with "Drawing only" `asmEnsure`, `asmAhead`, `asmSync` return at once, `renderAsmUI` hides Advanced; nothing downloaded or painted; `asmLoad` still reads kept pictures
- `asmCmUse(o)`: the kind when it and its base master are held (`asmCmHeld`), else null
- an outfit photo newer than its master wins (`asmFullWins`, owner's choice): `asmFor` null, `asmEnsure` no-op (treating it as "not made yet" looped redraws)
- keys carry everything painted from (`asmOutKey` = `asmCmOutKey`), so any device's picture is valid (`asmFresh`)
- Today keeps the outfit's last picture until the new one is here (`asmStale`; asm-today.js `asmShown`; owner: "I'm seeing it swap every time I swipe"): kept pictures carry `lid` (`asmLookId`: master + `comboKey`); building ahead and "is it painted" use exact `asmFor`; `tests/asmcolor.test.js`
- `asmGet`: one record (`GET /render?key=`, one download per key at a time); `asmGetOnce` marks tried only on the worker's answer
- `asmListGet` (photo-keys.js `workerList`: `GET /render?list=1` per `LIST_MS`, 10 min): which looks have worker pictures and which masters exist (`asmCmHeld`, `asm_cm_listed`)
- worker pictures used only when signed for current masters (`asmPreSigOk`); `tests/asmserverpic.test.js`

### `draw.js`

- `swatchSVG`, `pocketDef`, `itemThumb`, `figureSvg` and figure cloth; imports draw-tex.js, draw-accessories.js, draw-clothes.js last and re-exports them in its `export {…}` line (importers use draw.js); those three only declare and are outside the fingerprint and worker
- `lab/gl-bench.html` `PAGE` lists them before draw.js; `tests/garmentdraw.test.js` checks drawings byte for byte against origin/main's draw files joined
- `figureSvg` (o, prefix) poses by `figKind(o)` = `asmCmKind(o)`; no master: by pieces; missing pants #4A4E55, belt #3A2A22, shirt `FIG_NO_SHIRT`
- `FIG_SCALE`: top 1.6, shirt 1.7, tie 1.5, bot 1.6
- non-silver/gold cufflinks get an enamel face (`link-face`); a clip's swatch is its color
- `itemThumb` routes `i.type==='blazer'` and `i.type==='raincoat'`; `itemThumb(i,true)` is the full swatch
- `swatchSVG` shows the close-up for `swSrc` 'tex' (stats); else drawn from tags, never cut from the photo

#### The painter's cloth on the mannequin
- `figCloth` fills the jacket (shirt masters: pants) by `figWay`: drawn (stripes, checks, readings; shirts, ties), block (data:/blob: close-up with `asmCuWants`: `asmCuTile`), hb (`asmSuitWeave`), wt (darker than `FIG_DARK` .035, `asmWtWants`, no close-up: `asmWorstedTile`), lift (other dark: `figLiftHex`)
- `figLiftK`/`FIG_LIFT`: mean k x tagged (luminance .008 → 2.6, .023 → 1.5, .030 → 1.35, 1 from .035), not stripes
- hb: `figHbTile`/`FIG_HB` 24 x 48 ribs, swing .8, yarn .35
- block repeat = painter's (`T.mm` x `ASM_PX_MM` x `pxmm` x 390/2048); size by `figScale` (`#stage` ≤688, DPR ≤3), ≤256 texels, one JPEG (`figTileUrl`)
- one base pattern holds the image; pieces href it with `patternTransform` (`figCuSpec`; sleeves `slv`)
- `figureSvg` never waits: `figCuGet` builds on `requestIdleCallback` into `FIG_CU` (24, `figCuKey`, `FIG_CUV`, `ASM_CU.v`, `ASM_WT.v`); `asmCuMem` shared; today.js `figCuDone(id)` swaps Today's figure (`applyZoom`) or sets `todayStale` while Settings is open
- drawing only (`settings.pictures` 'drawn') builds blocks offline; `tests/mqcloth.test.js` (also `npm run test:webkit`)

### `asm-cm-page.js`

- the painter's page side: `asmCmEnsure` (downloads master, masks, parts only for looks without a worker picture), `asmCmGet`, `asmNkGet` (new kinds' base master, jeans' faded master), manifest, warming, Settings rows
- `asmCmMfGet` reads the manifest after each list reread (`asmListAt`) or once a session; held records older than listed are deleted (`asmCmMfApply`) and refetched; kept in `asm_cm_mf`
- `asmCmWarm` warms coming masters as setup-only jobs (`job.setupOnly`), once a session, not on save-data or 2G; `tests/masterspeed.test.js`
- Outfit pictures → Advanced: Pictures ahead (`asmCmUI`, `asmCmStatus`, `#cm-status`: "Next 60 days: X of N looks painted on this phone", `ASM_AHEAD` workdays via `asmFor`), "Painted plain", the chip switch
- "Painted plain" (`asmGapUI`) lists textured shirts with a close-up but no reading; "Read N patterns" (`asmReadAllTap`, `asmReadGaps`): one Claude call each, only on a tap
- `asmReadAllTap` and the switch (`data-act-change` `asmGlPick`) register via `if(typeof acts==='function')acts({…})` (no act.js in the worker)
- `asmCmSet('off')` (tests: `asm_cm` '0') turns masters off on this phone

### `asm-today.js`

- kept pictures on Today (`asmFor`, `asmEnsure`, `asmSync`, `renderAsmUI`)
- photos.js `renderFor(o)` returns `asmShown` first (`asmFor`, or `asmStale`); today.js `figureStage` calls `asmEnsure(o)`: `asmCmLook` (once a session), then asm-cm-page.js `asmCmEnsure`
- start-up reads only `asmLoad`'s `asm:out:` range (`ASM_OUT_RANGE`) and `loadRenders`' `render:` range
- kept records `{blob, stamp, t, pre}` (`asmKeepOut`), URLs revoked by `asmTrim`; base64 records become Blobs 5 s after start (`asmBlobUp`)
- a phone asks the worker for a look's picture before downloading a master (`asmGetPre`, `asmGetPre1`, once a session per look); nothing uploads new ones; existing ones stay usable while keys match
- building ahead (`asmAhead`, `ASM_AHEAD_WAIT` 1.2 s after the day on screen, `asmAheadSoon`): next `ASM_AHEAD` (60) days' workdays, nearest first; worker pictures first `ASM_AHEAD_N` (3) at a time, then the rest by master; restarts on Today redraw, skips painted, stops while hidden (checks `document.hidden` before `asmOffPage()`, which starts a worker); ends with `asmCmWarm`
- one pass at a time: a call during one (`asmAheadOn`) sets `asmAheadAgain`; `tests/asmaheadonce.test.js`
- a picture ready mid-touch waits for the finger to lift (`asmShow`, `asmTouchWatch`)
- `asmSync(true)` (Settings) clears tried keys, rereads list and manifest
- `renderAsmUI` shows `#asm-group` (hidden while `ASM_ON` is off), filled by `asmCmUI`

### `nav.js`

- the router (owner's choice): `show`, `pageIn`, `subOpen`, `subBack`, `openAdd`, `pagesOn`, `showWanted`, `pageBack`, `settingsClosed`, `PAGES`, `TABS` (Today, Wardrobe, Insights)
- reaches Settings via topics `page-showing`, `page-back`, `sub-opening`, `sub-back`; pages' parts via 'page-shown' slots (`slotsOf`: `npsLeave`, `setAddFor`, `closeShop`, `dropItem`, `renderWardrobe`, `statsShow`/`renderStats`, `packShow`, `setupYield`); Today via `today-draw`
- before Today is first drawn `show(t)` only notes the page (`pageWant`), shown by `showWanted()` once `pagesOn`; today.js `todayTabTap` handles the Today tab; `tests/tabload.test.js`
- Add is a Wardrobe sub-page (`openAdd`: + `#ward-add`, setup, pasted photo) with ‹ back (`SUBS`); `openAdd(type)` sets add-sheet.js `addFor` (`#add-for`, "Adding a belt: …"), cleared once used, by `openAdd()` and on leaving Add
- `pageIn` slides 28px from the tab's side with a fade, `PAGE_MS` 320; sub-pages rise 14px; tab marker `nav::before` by `--ti` (`.tab-none`); `tests/tabmove.test.js`
- `show(t)`: leaving Add calls `npsLeave`, `toastDrop`; `page-showing` closes Settings, then a 'sub' entry drops; What to buy closes only on tab change (`from!==t`; `tests/shopstay.test.js`); ends with `packShow(t)` (`#pack`)
- leaving Wardrobe empties `#wardrobe` (~4,900 elements at 107 items); `.gi` has `content-visibility:auto`
- the shown tab has `aria-current="page"`
- `.pback` calls `subBack()`; `subOpen()` (`openStats`/`openPack`/`openCare`) saves tab, scroll and Settings' open categories for back
- `tests/actsindex.test.js` watches `show`, `openAdd`, `subBack` (`VIA`)

### `fields.js`

- field rows shared by Add card and item sheet (`matLabel`, `fldRow`, `notesRow` and below)
- text fields (`WARD_FIELDS`, `WARD_MAX`): name 60, brand 40, material 40, notes 500; empty fields removed
- `wardSaveFields(q,it)` in `save()` copies card fields (typed via add-card.js `setQField`)
- Material (`matRow` (type, cur, on, ai)): None, `MATERIALS_BY`, own (`matsFor`), Other with "Which material?"; none for types without a list; `on` gives `data-act` attributes: add-card.js `matOn(q)` (`matCardPick`, `data-card`) or wardrobe.js `matOnItem(id)` (`matItemPick`, `data-id`), both via `matPicked`
- `matTidy` drops materials the type can't have (on type change and `saveCard`); `tests/cardid.test.js`
- a tagged material (tagging.js `takeMaterial`, `q.matAI`) shows a label (`.matai`) until set by hand (`q.matSet`)
- `optLab` labels a choice for summaries

### `checklist.js`

- the checklist design of item sheet and Add card (owner's mockup "2B Checklist"); exports `CK_OPEN`, `ckIsOpen`, `ckSec`, `ckToggle`, `ckChip`, `ckColSum`, `accRow`, `ckSure`, `cmpDrawn`, `cmpHtml`, `cmpMount`, `cmpLab`, `cmpDiff`, `cmpSteps`, `cmpDiffText`, `cmpMatchHtml`, `cmpPaper`, `cmpPaperLine`, `matchShadeQ`, `matchShadeE`
- sections `ckSec(scope, k, {mark, title, sum, body, open, id, cls})` with `ckMark` and a 62px header button; open state in memory (`CK_OPEN`; tests `CK_OPEN['*']=true`)
- comparison `cmpHtml(key, closeUp, drawnSvg, paper)`: close-up beside drawing (`cmpDrawn`, `CMP_DW` 640); tap overlaps (`cmpOv`, `cmpPaint`, `CMP`); slider, zoom, pinch, pan; touchstart stops propagation
- pictures cached `CMP_KEEP` (4) (`CMP_PIC`); `cmpMount` after each redraw; observers disconnect when gone
- Match close-up (`cmpMatchHtml`, `cmpDiff`, `cmpMatchGo`, `cmpMatchUndo`, `CMP_UNDO`); measured Lab (`cmpLab`, `CMP_LAB` by `texSig`; "Couldn’t measure the close-up."; `tests/cmpmeasure.test.js`)
- paper line (`cmpPaper`, `cmpPaperLine`, `CMP_ASKED`); item-photo.js `paperLine` replaces it after a new close-up
- data-act `ckHeadTap`, `cmpGoTap`, `cmpUndoTap`; pictures keep listeners (`cmpBind`); `tests/itemredesign.test.js`

### `sync-photos.js`

- holds `PH_MIN`/`PH_OLD`/`PH_RE`, `phHash`, `phIn`, `phOut`, `phBatch`, `isPh`, `isPhOld`, `phStrings`, `phMap`
- a photo is a `data:` string of `PH_MIN` (16384)+ chars, hashed as the first 20 hex of SHA-256 (`phHash`, as the worker); shorter stay inline (owner's option A); `PH_OLD` (256) refs still match (`isPhOld`)
- `phIn` takes photos by hash from the device or downloads them (`GET /sync?ph=…`, `PH_BATCH` 40)

### `weather.js`

- holds `unit`, `temp`, `wxChip`, `renderWxLoc`, `setUnits`, `setLocation`, `findCity`, `loadClimate`, `loadWeather`; registers `cityPick` (`data-i` into `cityFound`, set by `setCityFound` for setup.js)
- 16-day forecast; beyond, `loadClimate()` fills core.js `climate` from Open-Meteo's archive (`wx_norm`) for `dayClimate()`
- default units by country (`unit`, `unitCC`, `F_CC`: `cc`, the name's `, XX`, setup.js `tzCountry()`, language)
- city search: escaped; `cityLang` (Arabic → `language=ar`), `cityList` dedupes, `cityEnglish` stores English names with the typed one as `alt`; Enter in `#cfg-city` searches; `geoName` names "Use my location"; no match suggests English or a larger city; results and picks announced
- `setUnits`, `setLocation`, settings.js `setVestMode` don't await saving (closing at once can lose it on WebKit): tests wait for the stored value before reload or close

### `sync.js`

- holds the first pull, `syncNow`/`syncOnce`/`syncLite`, merging, the clock, the wipe question, timers and backup state (`setSyncStatus` → `emit('backup-changed')`, `syncPaused`, `nextUtcDay`, `tabBrowser`)
- `syncStart(onSynced)`, `startUp`'s first step, adds `visibilitychange`, `pagehide`, `online` listeners and starts the first sync
- `backedUpWords()` serves the setup's Connection step (`backed-up-words`)

#### Protocol
- `syncLite`: `GET /sync?lite=1&since=<sync_mark's version>` returns changed records, `dwph:<hash>` photos, tombstones, `idx`; `&v=<rev>:<saved>` when nothing changed here
- `POST /sync {baseRev, baseSaved, day, reason?, delta, photos}` sends records newer than `idx` and missing photos; anything `idx` claims but is missing here asks for `all` (a lost wardrobe returns); 409 retries, 400 `missing` sends photos, 422 `legacy` uses the full PUT `{baseRev, day, reason?, data}` (`data` last)
- the old-server path stays (owner's choice; needs server logs): `SYNC_OLD` (`SYNC_LITE` false); `SYNC_SEND_TEST` sets a test budget; `tests/backup-storage.test.js` runs two devices and an old app against `tests/fixtures/old-worker/worker-ef18d06.js`
- photos batch (`phBatch`, `SYNC_SEND_MAX` 16 MiB, ≤ `SYNC_BATCH_MAX` 40 rounds); 413 halves it (`syncSendMax`); still too big pauses to the next UTC day (`TOO_BIG_SYNC`); a roll-back's first batch keeps "Before the last roll-back" and ends `sync_restore`
- sample upload filter: kit-sample.js `kitShareFilter(st, remote, join)` with `syncJoinAt()`
- `syncNow` during a run returns one shared queued run (`syncAgain`)
- `syncPull()` = `syncOnce(true)`: fetches and merges the backup, uploads nothing (no KV write), sets no status, fails silently; a run already going serves it; kit-import.js uses it (D1-6-02)

#### Timing and limits
- testers back up on background/close or 15 min after the first change (`TESTER_SYNC_MS`, `syncDue`); the owner 2.5 s after a change
- daily limit pauses uploads to the next UTC day (`sync_pause`, `sync_pause_msg`); 429 `{error:'kv-limit'}` (worker.js `kvFull`): "Today's backups are used up…" (`backupFullMsg`, `pr.write`, `pr.all`); `tests/server-limits.test.js`
- 403 `invite off` ends syncing (`inviteEnded`, `localStorage.invite_ended`); 403 `forbidden token` also sets `localStorage.invite_lost`, so a new link offers to keep the wardrobe (account.js `connectFromLink`)
- errors show `message` before `error`; refusals handled once (`syncSaved`, `pauseTillTomorrow(msg)`)
- an unsent backup says so with the last time (`syncNetText`: "Not backed up: you're offline…", `syncWaiting`); `online` retries
- iOS Safari tab (`safariTab`: `homeIOS`, not `homeStandalone`) adds the Download backup hint while paused (`SAFARI_KEEP`)
- `last_sync`, pause, `syncJoinMark`, `sync_wait`, `syncDue` use `nowMs()`; `tests/syncwrite.test.js`
- `clockLearn` takes the gap from `x-now` (under `CLOCK_MIN` 3 s = 0); `clockTell` warns once at an hour+ (`clock_told`); `clockFix` pulls stamps over `CLOCK_AHEAD` (10 min) ahead back; `tests/clock.test.js`
- `clockText`: "Your phone’s clock is 2 hours behind. To fix it, turn on Set Automatically…" (no claim that changes are dated right: D1-6-01)

#### Merging
- a connected device saves nothing at start-up until the backup is merged (`afterPull`, `pulledYet`, `pullDone`): history, locks, arrivals, `texSwatches`, `recolourSpecSetts`, `upgradeCloseups`, `upgradePhotos`, `smallPhotos` (stale phones overwrote newer picks and revived deleted items)
- `syncOnce` calls `adoptBackupSettings`: without `last_sync` the backup's settings win per key (`setupDone` stays)
- locks are marked automatic (`lockOnly`, `base`): in merges (merge.js `dayWins`, worker/backup.js `mergeLite`) a newer automatic copy loses to an older changed one; `keptD` sends it up; `tests/staledevice.test.js`
- `applyMerged` checks deletions with merge.js `tombWins` (reports lost edits; item-view.js `itemSynced`) and writes items, days (`mergeItem(cur,it)`, `mergeDay(cur,d)`), settings (`mergeSettings(cur, merged)` in `atomic('meta','settings',…)`) only when changed; `tests/syncwrite.test.js`
- the "lacks" check ignores items outweighed by a local deletion (`dead`) and per-server omissions (`sync_off`)
- a roll-back on another phone since this one last synced (`remote.rolled` {rev, to?}, worker `rollMeta`): toast "Your wardrobe was rolled back to the start of Mon, Dec 7 on another phone." (a month: "…of December 2026…"; `before-restore`: "The last roll-back was undone on another phone."; no copy named: "…rolled back on another phone."), once per rev and server (`roll_seen`, `rollNew`/`rollTell`/`rollWords`), in place of `applyMerged`'s "deleted on another phone" toast that sync (D1-6-04; `tests/rollback.test.js`, replay D1-6-04, D1-6-04-old)
- another tab (D1-2-02): a change here (`scheduleSync`), a sync that merged changes (`applyMerged`) or `clockFix` sets localStorage `tab_saved` (`tabTell`, `TAB_MS` 150 ms); other tabs hear it, or an older app's backup (`sync_mark`), as a `storage` event and read the database again (`tabHeard`, `tabRefresh`, after their own running sync; a hidden tab when it comes back), shown as after a sync (`syncShow`); no server call; replay D1-2-02
- `syncRedraw` waits for the item sheet or picker (`syncLater`, `syncLaterRun`) and a finger on Today (`today-busy`); `syncSettingsRedraw` redraws open Settings
- "Delete everything" elsewhere (worker/account.js `handleAccount`, `WIPED_KEY`): `syncWiped` stops a phone synced before it (`WIPED_SYNC`) and asks "Back it up again" (`wipe_seen`) / "Not now" (`wipeLater`)

### `add-keep.js`

- Add cards kept across app closes (`ADDQ_PICS` and below)
- meta `addq` holds each card's form (`addCardRec`, no canvases or in-flight state), addpic:<id> its photo, sharp copy, close-up; written `ADDQ_SOON` (100 ms) after a change (`addKeepSoon`), at once when pictures are made, and on hidden/pagehide (`addWatch`); never during sample/import (kit.js `kitQuiet`) or before `addRestore` (safety.js `safetyStart`) reads them
- also kept at once on photo read, close-up reading start/end, pattern reading end, Try again, Stop, How many, field change (`queueMicrotask(addKeep)` in `setq`/`stepQty`) and before Confirm saves (not Save all)
- `addRevive` rebuilds canvases from kept pictures (no Show original); a card cut mid-reading says "The app was closed before this photo was read." with Try again; ids already in the wardrobe dropped; orphan addpic: records removed; toast "The N cards you hadn’t saved are back on Add." with Open; `tests/addcards.test.js`
- in-flight flags never kept (`ADDQ_SKIP`: `refining`, `patternReading`, `stopped`): cut readings become `refineCut`/`patternCut`, offering "Read the close-up again" (`refineAgain`) / "Read the pattern again" (`patternAgain`); Confirm and Save all work
- a restored close-up is `raw.tex` with `texDone` (`texGains`, `closeTagImg` won't correct twice)
- Undo of "Saved" (kit.js `kitUnsave`) restores, keeps (`addKeep`) and revives (`addRevive`) the cards before removing the items; a saved item's kept card is dropped; `tests/cardid.test.js`

### `migrate.js`

- start-up remakes (`upgradeCloseups`, `upgradePhotos`, `fixBlackBackdrops`, `recolourSpecSetts`), each once behind a localStorage flag, and the daily cap (`REMAKE_DAY` 10, `remakeLeft`, `remakeSpend`, localStorage `remake_day` {d, n})
- remakes keep the old color via `linMean64` (64x64 linear mean) and `matchMean` (per-channel gain 0.6-1.6)
- `upgradeCloseups` (`tex_up` '1536'): 640 close-ups remade at `TEX_MAX` from this device's sharp copy, kept under the new signature; toast with the count; `tests/sharpclose.test.js`
- `upgradePhotos` (`photo_up` '1536'): photos under `PH_MAX` whose sharp copy (`tagImgOf`) passes `cropSource`'s test are remade at `PH_MAX`; toast with the count; `tests/photoedit.test.js`
- connected phones (`syncNeedsPull`): `upgradePhotos` (2 per photo), `upgradeCloseups` (1), item-photo.js `smallPhotos` (1) stop at `REMAKE_DAY` a day (server writes); flags set only when nothing was held back, the toast says the rest follow; no limit unconnected
- `fixBlackBackdrops` (`black_bd`): a nearly all-black-edged photo (transparent cut-out saved as JPEG) gets its edge-joined black made white, unless the item is dark; uses the cap (`remakeLeft` under 2 waits, `remakeSpend(2)`); flag set once none left; `tests/photoedit.test.js`
- `recolourSpecSetts()` (`spec_recolour`, now '3', bumped per rule change) recolors saved Claude patterns from `patternSpec` and the close-up without calling Claude; fixtures `tests/fixtures/suit-pinstripe.jpg`, `tests/fixtures/suit-pinstripe-closeup.jpg`

### `item-photo.js`

- photo tools (`PH_MAX`, tools row, paper, Undo, replace, rotate, crop `startCrop`…`applyCrop`, close-up `replaceTexture`/`setTexture`) and editor state `phEdit` (getter; `setPhEdit` for itemsheet.js, reset per piece)
- registers `photoFile`, `photoRotate`, `photoCrop`, `photoCuRemove`, `photoCuFile`, `paperTipTap`, `cropDrag` (`data-act-pointerdown` on `#cropbox`, frame from act.js), `cropZoom`, `cropApply`, `cropDiscardTap`
- `smallPhotos` makes missing small copies at start-up within migrate.js's cap

#### Tools row
- editing never touches tags (`photoTools`, `setPhoto`)
- one row under the pictures, always shown (owner's option B): Replace · Rotate · Crop · Close-up (`.phtools`, `.ptbtn`, `.pt-replace`/`.pt-rotate`/`.pt-crop`/`.pt-closeup`), drawn icon (`PT_ICON`) over a label, 58 px; screen-reader names "Replace photo", "Rotate the photo a quarter turn clockwise", "Zoom and crop the photo", "Replace close-up" / "Add fabric close-up"; no photo: "Add photo" (+ Close-up); non-fabric: no Close-up; `tests/editphotosb.test.js`
- Close-up and Retake close-up (ui.js `closeupBtn`, `paperRetake`): touch → chooser (Take / Choose / Remove / Cancel); no touch → file window plus a quiet 44 px "Remove close-up" (`.ptmore .ptrm`)
- close-ups under `TEX_MIN_PX` (short side) refused with the Add card's message; `tests/ownnames.test.js`
- Replace keeps the old sharp copy: `rereadSett` reads it with the original `pbox`

#### Undo
- every change's toast has Undo: "Photo rotated.", "Photo replaced. …", "Photo cropped.", "Crop saved.", "Close-up added.", "Close-up removed."; `picUndo` runs `undoPhoto` if it's still the item's last change, else restores the picture itself; Replace/Rotate Undo also restore sharp copy and `pbox` (`photoUndoAct`)
- `setPic` takes toast text or `toast()` args, pushes Undo only for the editor's item; refuses black pictures (app.js `DEAD_MSG`) returning false, so photo, box and sharp copy stay

#### White paper
- hint "True color in 3 steps" (`paperHint` → measure.js `paperSteps(cloth)`, `.wbsteps`/`.wbstcard`; owner's choice A): Paper on an edge › Tap the paper › Take the photo, each a 40 px CSS drawing (`.wbpic`, `--cloth` from core.js `paperCloth(i)`)
- the card is one ~108 px button opening the tip (`paperTip` → kit.js `PAPER_CARD`; "Tips for a good close-up" opens the guide); `tests/closeupsheet.test.js`
- after a close-up change, a line tops Color & texture (`paperLine`, `#ivwb`, `.wbst`; while `phEdit.paper` is its `texSig`): "White paper found · Colors set from it.", "No white paper · Colors may be off." or "No white paper, and the light looks warm · Colors may come out yellower than the cloth.", the last two with Retake close-up; `tests/paperstatus.test.js`

#### Crop
- leaving crop without Apply keeps a changed frame (owner: "if I zoom and crop, but instead of hitting Apply I hit close, I want it to save"): Done, backdrop, header swipe, Back and Esc (leave the crop, sheet open), ‹ › (`cropKeep` → `applyCrop(id,true)`, "Crop saved." with Undo, `cropUndo`); untouched frames (`cropDirty`) do nothing; Cancel is "Discard" (`.cropdiscard`, `cropDiscard`); `tests/editorrework.test.js`, `tests/backgesture.test.js`
- `applyCrop` reads the frame and clears `phEdit.crop` before its first await
- `startCrop` scrolls the sheet to the top, where the frame replaces the summary

### `item-view.js`

- the sheet: `openItem`/`closeItem`, swipe down (`ivSwipe`, `ivDrag`), stepping, keys, Back entry; registers `itemCloseTap` (Done, backdrop), `itemStepTap` (`data-n`)
- an item opens `#item-view` over the Wardrobe (full width on phones from `--ivtop`: status bar height when notched, else 36 px; centered panel from 600 px) over `#item-backdrop`; the grid never moves
- the panel starts at max(4vh, var(--ivtop)) (at 4vh iOS took the grabber's pull); `--sat` on `:root` holds env(safe-area-inset-top) for tests (`tests/wardrobetap.test.js`)

#### Closing
- swipe down: by the header any time, content only at scroll top; decided on the first move; follows the finger, backdrop lightens; closes past a quarter or on a flick, else springs back (`closeItem`); while cropping header only (crop kept)
- mouse, trackpad, Pencil drag the header too (Pointer Events on `#ivhead`, 4 px dead zone); finger pointer events go to touch listeners
- also closes via Done (`.ivbar`), backdrop, phone Back (one entry, kind 'item': `histPush`/`histDrop`; a Back during our own step back runs when it lands, `backLand`), Esc (leaves a crop first); the photo doesn't close it
- Back in crop acts as Esc (`cropKeep`), sheet stays; next Back closes
- closing on another item than opened (`itemFrom`) scrolls the grid to it; focus returns to its box (`itemFocusBack`), else to the active chip

#### Stepping and state
- ‹ ›, sideways swipe (may start on a dropdown) and arrow keys step through the list on screen (`stepItem`, `wardList`); header shows type, name, "n of m"
- an item edited out of the list keeps its place in `wardList()` (`ivAt`); `tests/cardid.test.js`
- while open, header, main, nav are inert (`itemShown`), body class iv-on lifts toast and busy pill, `show()` of another tab drops it (`dropItem`); opening calls ui.js `layerOpen`
- follows syncs (`itemSynced` from sync.js `applyMerged`): redraws at once (`renderItem`) or after a typed field is left; deleted elsewhere: toast plus `.ivgone`, stays open, later edits report not kept (ui.js `itemGoneTell`, from `sete`, `togglePause`, wardrobe.js `setItemField`)

### `add-more.js`

- How many (`qtyRow`, `stepQty`, `qtyOf`), Bought on the way (`orderRow`, `setOrder`), the Arrives date (`arriveVal`, `setArrives`) and `checkArrivals`; registers `cardQty` (`data-d`), `cardOrder` (`data-on`: what the button said when drawn) and `cardArrives`
- How many (the owner's ask; shirts and socks, `QTY_TYPES`): a stepper above Confirm, 1 to `QTY_MAX` (12), changed in place; add-save.js `save` makes that many items, each its own id (deep copies; the server keeps a photo once by hash); one toast and Undo for all (kit.js `kitSaved(it,q,i,copies)`); `tests/addcards.test.js`
- bought, on the way: `save()` stores the item paused with an optional Arrives date; the grid tag reads "On the way · <date>"; the open item can change the date (itemsheet.js `setItemArrives`) or "It arrived: put in rotation"
- one Arrives rule for the Add card and the item sheet (`arriveVal`: '' / 'past' / the date; `ARRIVE_PAST`): a past date is refused; the item sheet's date field starts at today (`min`) and `setItemArrives` keeps the date it had; `tests/pickerfocus.test.js`
- `checkArrivals()` (start-up and today.js `newDayCheck`) puts items back in rotation the day after their date, with a toast; it also brings back pieces away being cleaned (`item.away`): `cleaned` = the date they were due back, said in the toast (care.js `careBackText`)

### `care.js`

- laundry and dry cleaning, kept light: counts from days worn; taps only when a piece goes out or returns
- away: `item.away` {why, since, back} with `item.paused` and `item.arrives`, so `inRotation(i, n)` and the planner need nothing new; while away the item sheet's Rotation card has no button ("Put back in rotation" would skip `cleaned`)
- `careSend(id, why, back)` (releases pinned days: `careRelease`, locks.js `careUnlock`; Undo `careUnsend`), `careSetBack(id, date)`, `careBack` (cleaned today); add-more.js `checkArrivals()` returns it the day after `away.back`
- `careCounts()`: per item, the days of stats.js `wornDays()` after `item.cleaned` (a wear that day isn't counted), cached as `cache.careW` (`planDirty()` recounts)
- `careState(i)` → {wears, limit, each, due, near, over}; core.js `careLimit(type)` = `settings.care[type]`, else `CARE_DEF` (suit 5, blazer 6, pants 4, shirt 1, …), else 0 = never; due at the limit, near one short (limits 3+); limit 1 (`each`) = washed every wear: never flagged one by one, one line per type with "All washed today" (`careCleanedType`)
- "Cleaned today" / "Washed today" (`careCleaned`) resets the count without sending the piece away, with Undo; `careLog(it, d)` keeps `item.cleans` (sorted, last `CARE_LOG` 100) from `careBack`, `careCleaned`, `careCleanedType`, `checkArrivals`; kit.js `KIT_NO_COPY` leaves it off a duplicate
- `careTop`/`careDayState`: a suit with jacket off counts as a suit day; the planner ignores cleaning limits on purpose (the owner's decision)
- item sheet `careCard(i)` (`#ivcare`, only `CARE_ABLE`, not on the way); grid `careTag(i)`, `careBadge(i)`
- Today: `careNote(o)` for odd pants; suits and blazers show a frame (`careFrame`); the banner (`#cband`, a div with role button) asks "Was it cleaned since you last wore it?" (`careBandTap`); its listener comes from `careBandSoon` (`actTaps` on the picture's frame), run by today-picture.js `swApply` after every draw, after `#today`'s own click listener, which stops nothing
- Settings: Laundry & cleaning is a fold (the owner's ask; `#sc-laundry`, `#care-in`, `careSum`, `openCare`, `renderCare`, `careLists()`); `renderCareUI` (`CARE_TYPES`, `setCareLimit` up to `CARE_MAX` 10, `setLaundryDays`), then cost.js `cpwSettingsUI`
- data-act: `laundryPick`, `careSendTap`, `careDoneTap`, `careBackDate`, `careBackTap`, `careTypeDone`, `careLimitsTap`, `careLimitPick`, `careDueTap`, `careBandTap`, `careBandKey`; `tests/care.test.js`

### `wardrobe.js`

- the Wardrobe's search, sort, item text fields and Delete with Undo; `ivOn(id)` writes `data-act` attributes
- its two after-pull calls, like calendar.js's, are `afterScripts(()=>whenPulled(…))`, and run before calendar.js's
- itemsheet.js `renderWardrobe` draws the bar and grid through `wardBar()` and `wardGrid` of `wardFresh`
#### Search and sort
- search (`wardBar`, `#wsearch`, `wardQ`): every word must match name, brand, notes, material, type, color names or pattern (`wardHay`, `wardMatch`; case/accents ignored), with the type chip; British words still match ("grey", "trousers"); material synonyms (`matSyn` from core.js `MAT_ALIAS`); Arabic normalized (`wardNorm`; `tests/ownnames.test.js`)
- typing redraws only grid and count (`wardSearch` → `wardRefresh`); a full redraw restores focus and caret (`wardKeep`/`wardBack`); `wardCount` "n of m items"; `wardClear` (× or Escape); no match: `#wnone` with "Clear search" / "Search all types"
- the search field stops Escape (`wardSearchKey`, `ev.stopPropagation()`) without `actsFirst`: no keydown listener sits between it and `document`, and the Escape listeners on `document` and `window` are added after act.js's
- sort (`#wsort`, `WARD_SORTS`, `setWardSort`, `localStorage.ward_sort`): By type (chip order), Newest, Most worn, Longest since worn, Color (`WARD_FAMS`, `WARD_FAM`, `lumCol`), A to Z; wear sorts use `wardWear` over `wornDays()` and show `.wwear`
- `wardView()` is the list on screen (memo `wardMemo`, cleared by `wardFresh`); item-view.js `wardList()` returns it for the sheet's ‹ › and swipes
- `wardFlt()`: 'fav' while fav.js `favWard` is set and a favorite exists, else `flt`
- `wardGrid(list)`: titles `itemTitle(i)`, pictures via photos.js `wardPic`, accessible names end with the tag (`giTag`/`giNote`)
#### Fields
- Details card: Name and Brand on top (`wardFieldsTop`), Material and Notes at the end (`wardFieldsEnd`, reported unused by ESLint; left in); the name titles the grid, sheet header, Today's list and picker; a watch's Details holds `WATCH_DETAILS_MAX` (120) letters
- the fields are ordinary item properties merged field by field; names lose bidi override and isolate characters on save (`setItemField`, fields.js `wardSaveFields`)
- `setItemField` saves on leave and 600 ms after typing (`itemFieldSoon`) without redrawing the sheet; typing is also kept in `localStorage.ward_pending` and flushed on `pagehide` (`wardFlush`); `wardPendingRestore` (`start-safety` hook) restores a killed edit only if the field is unchanged
- `setItemField` calls today-plan.js `planDirty()` for name and brand: Today's pieces card says them from the plan (D1-10-01)
- `matMigrate` (`MAT_RENAME`, the owner's wording): shirts with material exactly "nylon/spandex" or "nylon" become "performance stretch" via `putRaw` and `scheduleSync`, after `whenPulled` and from dress.js `dressSynced`
- `sockToeMigrate` (after the first pull and from dress.js `dressSynced`): sets `toeColor`, clears a plain sock's second and third colors, stamps only those fields; idempotent, the drawing byte for byte the same
#### Delete and Duplicate
- Delete (`rm` → `wardDelete` → `wardDeleteNow`) doesn't ask: toast "Deleted <name>" with Undo for `WARD_UNDO_MS` (8 s); `wardUndelete` restores it exactly with `updated` above the deletion and resaves day records changed meanwhile; `mergeState` lets a newer item beat its tombstone, so Undo wins everywhere
- `wardOnce`/`wardBusy` (400 ms) stop double taps on Delete and Duplicate (`wardDuplicate` → kit.js `kitDuplicate`)
- data-act: `wardSearchType`, `wardSearchKey`, `wardClearTap`, `wardSortPick`, `wardOpenTap`, `wardAllTap`, `itemFieldType`/`itemFieldDone` (`data-id`, `data-f`), `matItemPick`; `tests/wardrobe.test.js`

### `locale.js`

- `appLocale()` runs at load and makes dates with no or `[]` locale use `APP_LOC` (the phone's language when English, else en-US); cost.js imports `APP_LOC`

### `cost.js`

- cost per wear (the owner's ask), an ES module importing `APP_LOC` from locale.js: `item.price`, `item.bought`, synced field by field
- currency `cpwCur` (`settings.currency`, `CPW_CURS`, `CPW_REGION`, `CPW_EURO`, else USD); `cpwMoney(v, whole)`, `cpwParse`
- cleaning cost: `settings.cleanCost` = {type: a dry cleaning, load, perLoad (default 12)}, merged whole; a washed type (`careWashed`) costs load ÷ perLoad a wash (`cpwCleanCost`); empty = not counted
- cleanings (`cpwCleanings`): a type washed every wear (`cpwEvery` 1; `CPW_EVERY` socks 1) one per wear ('each'); else the recorded ones (`item.cleans` ∪ `item.cleaned`, up to today) plus ceil(earlier wears ÷ every) − 1 when those were more than one cleaning's worth ('rec' / 'mix'); none recorded: floor(wears ÷ every) ('est', "About 2 cleanings")
- wears `cpwWears` (`cache.cpwW`); `cpwOf(i)` = {price, wears, clean, total, per} or null without a price (never "$0")
- item sheet: Price (`#iv-price`, saved 700 ms after typing and on change) and Bought (`#iv-bought`) in `cpwBlock`, the line `cpwText` (`#cpw-line`), a hint under 10 wears (`cpwHint`, at most 15 more), "How it’s worked out" (`cpwHow`), summary `cpwSum`; `.cpwin` is one box painted `--field` (`tests/stylea11y.test.js`); Add card `cpwQRow`, `cpwQSet`, `cpwSaveFields` (copies of "How many" too)
- Insights: `cpwStatsCard` (`#st-cpw`) after Wear counts only with `CPW_MIN` (3) priced items: total spent, cleaning since Jan 1 (`cpwCleanYear`), Best value and Most per wear (3 each), Not worn yet; rows open the item (`cpwOpenItem`)
- data-act: `cpwPriceType`, `cpwPriceDone`, `cpwBoughtPick`, `cpwCardField`, `cpwCareTap`, `cpwRowTap`, `cpwCostDone`, `cpwCurPick`; `tests/costwear.test.js`

### `itemsheet.js`

- the Wardrobe page: the item page's body (`itemBody`), the summaries (`ivSummary`, `ivDetailSum`, `ivCareSum`), the edits (`sete`, `typeTidy`, `TYPE_FIELDS`, `patSummary`, `redetect`, `setItemArrives`, `togglePause`, `clearStripes`, `rm`), the swipe between type chips (`wardTypes`, `stepType`) and `renderWardrobe`
- registers `itemPick` (the dropdowns, `data-act-change`, the field in `data-f`), `itemDetails`, `itemReadPat` (`data-how` 'reread' or 'detect'), `itemGeneric`, `itemArrives`, `itemPause` (`data-want`), `itemDup`, `itemDelete` and the type chips' `wardChip` (`data-t`)
- a field's name is in `data-f`, not `data-k`: `data-k` alone finds a control again for `keepFocus`, and the same dropdown of another item must not take the focus
- app.js `setFlt` sets the type filter `flt`: the chips' handler, `stepType` and wardrobe.js's All chip call it
#### The item page
- the body (`itemBody`) is a checklist (the owner's approved redesign; checklist.js): a summary line (`ivSummary`: the photo or drawing, "In rotation" / "Out of rotation" / "On the way" and "Clean in N wears" / "Due for cleaning" pills, material · season), the sample note, then folding sections: Look & compare (fabrics, `#ivct`), Color (colpick.js `colRows`, Shade), Pattern (`EP`, Pattern layout and Read pattern from photo, the outfit pictures note), Material, Details (`.ivtags`), Planning & care (`.ivrot`: rotation, on the way, care.js `careCard`), Name & notes, Pictures (`.ivpics`), then Duplicate this item and Delete item side by side
- from 600 px the panel is min(900px, 96vw) wide with two columns (`.ivcols`): the summary and Look & compare (Pictures for non-fabrics) on the left, the rest on the right; under 600 px one column in that order
- Look & compare is first and opens by default: with a close-up the comparison, the match bar and Match close-up, the paper line, True color in 3 steps, Read color and texture; without one "Not yet · add a close-up to compare", the 3 steps, Read color and texture (the chooser first) and "Add close-up"; its mark is ✓ when the drawing matches the cloth, ! when off, ○ without a close-up; Planning & care opens (with !) when cleaning is due
- the "Color & texture" card (`#ivct`, `.ivct`): "Claude reads them from your close-up.", the paper line when it applies, "True color in 3 steps", then "Read color and texture from close-up" with its cost and the reading's done card (colpick-read.js `rdEditorBtn(i)`, `#iv-read`, `.ivrd .ivrdbtn`: full-width like Duplicate, no icon); with no close-up it opens the chooser, keeps the close-up (`replaceTexture`) and reads it; the 3 steps and the paper line are on `--bg`
- "True color in 3 steps" sits right above the Read button so it is seen before the tap (the owner's ask), on the first screen of a 390×844 phone; `tests/editorrework.test.js`
- the Shade row's own Match close-up is left out for fabrics (Look & compare has it)
- Pictures shows the photo beside the split swatch as plain pictures (add-card.js `photoPair`, no tap action: the owner's ask); `tests/itemsheet.test.js` checks nothing in the pair is tappable
- out of rotation: "Take out of rotation" / "Put back in rotation" (`togglePause` with want: already that way it only redraws and says so); taking it out releases upcoming days it was pinned to (`force`), the picker and "Suggest another" leave it out (pickscore.js `slotPool`, history.js `swapSlot`; correcting a past day still offers it), and its grid box is dimmed with an "Out of rotation" tag (`.gi.paused`, `.pausetag`)
- a type change drops what the new type has no field for (`typeTidy`, `TYPE_FIELDS`): season, metal, leather, cuffs, vest, kind, style, the watch's options, a material not in its list (a typed Other stays where the type has a list), a pattern reading on a type without patterns, and a color it can't show (colpick.js `colTidy`); a new metal type gets silver
- "Read pattern from photo" is offered only with a photo or close-up; without one the sheet says "Add a photo above to read its pattern from it." (`nopatpic`), and the Outfit pictures note (asm-cm-job.js `asmGapNote`) says to add a photo first
- the phone's Back with the color or pattern sheet up closes only that sheet: the sheet has no entry of its own; its `backOver` (colpick.js) closes it (a "New" sheet opened from the list goes back to the list first) and back.js puts back the entry Back took; a question, the close-up chooser or the reading sheet over it take their own Back; `tests/ownnames.test.js`
#### The Wardrobe grid
- `renderWardrobe` draws no header row (the owner: not needed): a visually hidden h2 "Wardrobe" and item count (`.vh`; `#wcount`, role status), then wardrobe.js `wardBar()`, the chips and the grid; an empty Wardrobe shows only its empty card
- swiping the grid or ←/→ steps through the type filters in chip order, skipping empty types (`stepType`/`wardTypes`); the type chips have aria-pressed
- Wardrobe boxes are one tap target (photo, type eyebrow `.gtype`, name) with no buttons; Delete (`.danger`) is in the item sheet; Add and the editor use one set of labels (Type, Color, Second color, Third color)

### `look.js`

- the New Look editor (beta, the owner's approved design); settings.js calls `renderLookSetting`; switch under Photo tagging → Beta features (`#beta-look`, visible to testers); `lookSet(on)` stores this phone only; off by default, and then the app is unchanged (every hook checks `lookOn()`)
- one Look section (`lookSection(src, it, i)`, `.cklook`) replaces Colors/Pattern/material rows; rows in fixed order (`lookNeed`, `LOOK_NEED0`/`LOOK_NEED2`, `LOOK_FOR2`/`LOOK_FOR3`, `LOOK_NOPAT`)
- opens unfolded on each item (`lookOpenFresh`); ✓ only after "Looks right" (`lookOk`, `lookCheck`); suggestions are chips (`lookChips`, `lookUse`, `lookAddChip`, `lookRestore`), kept on unchecked saves as `lookHint` (`lookHintOf`)
- pickers: Shade (`lookShadeHtml`; colpick.js `lookShadeOk`), Suggested (`lookSugCols`, `lookSugPats`); material/leather/metal/buckle via `renderLookPick` (`lookMatSw`, `lookMatGroups`, `lookNewAdd`; `LOOK_OTHER` '+other')
- "Also has" offers only the type's line colors (and own), no metal unless a metal type (`accChoices`)
- shirt material is its fiber; poplin shows "Cotton · saved as poplin" (no migration: the old UI, season and painter read the stored word)
- a listed leather is `item.leather` (the planner's `finish`), an own one `leatherOwn` beside it (calf when none); metals likewise `metalOwn` beside `item.metal`
- a tie clip: the planner reads its metal from its color (core.js `clipMetal`, planner-rules.js `enamelPref`), so a plain clip keeps the metal as `primaryColor` and in `item.metal`; an enamel clip keeps the enamel color, its metal in `item.metal` (`lookSetEnamel`, `lookSetMat`, `lookClipMetal`); `tests/lookbeta.test.js`
- the close-up step also takes sweaters, quarter-zips, cardigans, polos, socks, pocket squares, overcoats, raincoats (`LOOK_CU`); the painter reads close-ups only for jackets, pants and shirts
- own materials shared by group (`lookGroup`, own-lists.js `COL_GROUPS`, `settings.ownMaterials`; `lookOwnMatUI`)
- "Read with Claude" (`lookReadBox`, `lookRead`, `lookApplyRead`, `lookReadCost`, `LOOK_RD`) replaces Ask Claude
- beta fields are ignored by the old UI and planner, kept by `cleanRecord`; `tests/lookworker.test.js`

### `own-lists.js`

- own colors and patterns (`addCustomColor`, `addCustomPattern`, `newColHex`, `guessPatBase`, `renderCustomUI`, `removeCustom`) and own materials (`addOwnMaterial`, `removeOwnMaterial`, `matOffer`, `matGuessUse`, `renderOwnMatUI`)
- own colors/patterns live in `settings.custom` (synced), applied by core.js `applyCustom`; each has a base (`colBase`/`patBase`): the planner reads `planCol(i)`/`patOf(i)` so it behaves like the base, while drawings and brightness (`lumCol`) use the color's own shade
- an own pattern may carry `look` (Claude's drawing recipe from /describe), kept by `addCustomPattern` (`cleanLookApp`) and synced; `applyCustom` keeps it on `CUSTOM_PAT`
- "Add as a new color" opens on the shade Claude's name says when there is no close-up measurement (`newColHex`, `nameHex`: "dusty pink" → pink, the whole name then its words from the last), else the photo's measurement, else the tagged color
- Settings → Your colors & patterns lists them, removable when unused, has "+ New color" / "+ New pattern" (`#cust-newcol`, `#cust-newpat`, colpick.js `custNewTap` with `data-kind`) and draws each pattern with its look (`swatchSVG` on a sample item)
- Remove of an own color/pattern has one listener on `#custom-list` (`data-rm-kind`/`data-rm-key`); an own material's Remove is `ownMatRmTap` (`data-t`, `data-m`)
#### Own materials (the owner's approved design; `tests/ownmaterials.test.js`)
- Fabric & fit shows under Material the dashed offer (`matnew`, add-card.js `matExtras`) "None of the materials fit: Claude calls it cupro, <why> (<conf> confidence)." with "Add cupro as a material" (`matOffer`): it goes into the type's own list (`addOwnMaterial`, sorted, at most `OWN_MAT_MAX` 20 a type, saved and synced), is chosen as by hand (`matSet`, Fabric & fit checked), with the note "Now one of your materials: it’s in the list for every shirt you add, on all your devices." (`.matadded`, `q.matAdded`) and the toast "Cupro added to your shirt materials." with Undo
- core.js `ownMatName` (lower-case letters, spaces, hyphens, 2-24 characters, at most 3 words), `ownMats(type)`, `matsFor(type)` (the list + own: every dropdown, `matAlias` so import and search take an own one by name, `typeTidy`), `matTypeWord` / `matTypeOne` for the sentences
- tag requests send `ownMaterials`; no extra Claude call; the planner and painter know nothing of own materials: no season (`matSeason` ''), painted plain (`asmCmMat` reads only words it knows)
- Claude's low-confidence guess: a quiet line "Claude’s guess: wool · <why if 60 characters or less, else can’t be sure from a photo>" with "Use wool" (`.matguess`, `matGuessUse` → `setQField`, so chosen by hand)

### `colpick-new.js`

- "+ New color" / "+ New pattern or texture" (the owner's approved design): `#col-sheet` states (`colPick.newc`), `openColNew`/`renderColNew`, `openPatNew`/`renderPatNew`, back with `colNewBack`
- imports colpick.js back (inside functions); exports `cnLeft`, `cnHex`, `cnColBase`, `cnPatBase`, `cnDWord`, `CN_SUITING` to colpick-read.js
- "Describe it to Claude" (`describeAsk` → `POST /describe`): words ≤120, item kind/colors, `settings.custom`, the close-up when "Also show Claude my close-up" is ticked (`#cn-close`, `#pn-close`; `cnHasClose`, `cnPaperDefault`, `closeSet`) with `wb` from `paperCopy`
- reuse thresholds (the owner's choice): ΔE00 ≤ 3 "That's your X" first; 3–6 Claude's first; over 6 new by default; a listed pattern "Use X" first
- shade square + hue bar + hex kept in step (`cnSetHsv`, `cnLive`, `cnSlideUp`); the drawing follows live (`cnFigLive`, `cnDrawn` via stand-in key `cnprev`; patterns `cnWithPat` with `own-cnprev`)
- fields never redraw the sheet on change (`cnName`, `cnBaseLive`), so the first tap on "Add … and use it" works
- cost: owner cents (`describeEstimate`), tester lookups left (`cnLeft`); testers add colors and patterns too, in their own `settings.custom`
- `colNewAdd` adds and `cnDone` sets the field; `cnUseExisting`; `colNameTaken` refuses taken names (gray/grey alike); errors show in the sticky bar above the button (`.cnbarerr`)
- paper line (`cnPaperLine`) and light note (`cnLightNote`) with Retake (`cnRetake`, `cnRetakeHtml`, ui.js `closeupBtn`, `cnRetakeFile`)
- data-act: the cn/pn taps (`cnOpenTap`, `pnOpenTap`, `cnAskTap`, `cnAddTap`, `cnSqPress`, `cnHuePress`, `cnHexType`, `cnNameType`…); `tests/colnew.test.js`

### `colpick-read.js`

- "Read color and texture from close-up" (the owner's variant A): `rdRun` sends `POST /describe {what:'both'}`; `#rd-sheet` (z-index 1206, ui.js `LAYER_Q`) shows color, pattern and material cards (`rdColCard`, `rdPatCard`, `rdMatCard`) and "Use both"/"Use all" (`rdBar`, `rdBoth`)
- imports colpick-new.js and colpick.js (`accSet`, `cpSwipe`, `patChoices`, `patVar`); runs 'wardrobe-changed' (`rdRefresh`); its keydown is added in `rdEls`
- the same thresholds as New color; adds via `rdAddCol`/`rdAddPat` (an own one of that name is reused, a taken name gets " tone" / " weave"), sets via `rdSet`; nothing changes until a tap; when all cards are decided it closes with a toast and Undo, and `rdDoneHtml` (`#rd-done`) shows what changed; Undo restores `RD_COLF`/`RD_PATF` and removes an added color/pattern nothing else uses (`rdUndo`, `rdUndoAll`)
- warm-light / no-paper notes (`rdLightNote`) carry Retake close-up (`rdRetake`: replace, then read again); a failed half says so and the other stays usable
- material card: high/medium listed → Use; low → guess card; new → "Add … as a material" (`addOwnMaterial`); Use all never applies guesses or overwrites a set material (`rdMatMain`); `rdSetMat`; `tests/materials.test.js`
- cost `rdCost` (owner cents via `readEstimate`, tester 2 lookups); `rdOff` explains a grayed button
- closes by ×, backdrop, Escape, Back (`rdHist`); `rdEditorBtn` asks `lookOn()`
- data-act: `rdReadTap`, `rdKeepTap`, `rdChangeTap`, `rdUndoTap`, `rdUseTap`, `rdBothTap`, `rdCloseTap`, `rdAgainTap`, `rdUndoAllTap`, `rdRetakeFile`; `tests/closeupread.test.js`

### `colpick.js`

- colpick.js keeps the picker, Ask Claude, "Also has" (`accSet`, `accChoices`), `backOver`, `openCustomNew` (only it assigns `colPick`) and Escape; it imports colpick-new.js and colpick-read.js and re-exports their names
- `#col-sheet` (z-index 1201): the close-up or photo edge to edge with a big chip; item sheet behind inert (`layerInert`); focus returns to the opener on close
- the color and pattern fields are buttons with a chip and name (`colBtn(src,ref,k,v,lab)`, "Color: Mid gray"; `patBtn`, `EP`), not a `<select>`: the owner couldn't tell what the names looked like
- pickers show the traced drawing (`cpFig`): "As drawn" is `itemThumb(drawn)` without a photo; with one "Drawing" is a tab (`cpViews`/`cpSeg`); without a photo the drawing shows the color/pattern looked at (the owner's ask); `.cpfig` fits the height; `tests/colpick.test.js`
- order (the owner's ask): Ask Claude under the Close-up/Photo/Drawing switch, help line, own, the rest
- lists: "Closest to your close-up" (`nearestCols`; ≤4 ΔE very close, ≤8 close), then `COLOR_OPTS` by family (`colFamily`: hue 200-298 is a blue; lavender (302) and purple stay with the purples); patterns from `PATS_BY` in `PAT_GROUPS` (`renderPatPick`), camouflage under Figures
- "Your colors"/"Your patterns" come first (`.cnown`, dashed "+ New" `#cn-open`/`#pn-open`) and own ones also stay in their family (the owner's choice: both places); with none it is one slim line
- a tap previews; nothing is saved until "Use"/"Keep" (add-card.js `setq` or itemsheet.js `sete`); Escape closes the sheet only (capture-phase keydown)
- the sheet keeps an Add card by id (`colPick.ref`; `openColPick('q', <place>)` maps to the id); removing that card closes the sheet; `tests/cardid.test.js`
- redraws run under `keepFocus` (`renderColPick(keep)` → `colPickDraw`), except while a text field is focused (`cpTyping`, so the keyboard never pops back); family tiles carry `data-k="fam"` (`tile(c, extra, k)`); dropdowns follow `focusSafe`; `tests/colpickfocus.test.js`
- the Add card's offers open the new sheets: "Add as a new color" (Claude's `newColor`, or a close-up over `FAR_DE`) is `openColForm` → colpick-new.js `openColNew` with Claude's name and the measured shade; "Add this pattern" is `openPatForm` → `openPatNew` with Claude's words and `guessPatBase`
- Ask Claude (`colAskRun`, `colAskHtml`): needs a close-up and a connection (`NEED_CONN`), cost `benchEstimate(1)`, sends the tagger request with `freeColors:true` or `freePattern:true`, never both (worker grammar limit; worker.js drops `freeColors` if both); answers kept in memory per item (`colAsk`); the hint `cpAskHint` links to Pictures (`cpGoPics`)
- new suggestions: `colNewFor` (not built-in, not own, >ΔE00 2 from the pick) as "New · Claude's exact" (`NEW_COL`); `colAddNew` adds via own-lists.js `addCustomColor` (`groupOf`, `colBaseFor`); patterns `patNewFor`, `patAddNew` (`patNewBase`); "Use all N colors" (`colAskUseAll`, `colAllDiff`, `colAllOf`): the owner wanted all at once
- field rules (`colShows`, `colRows`, `colFieldLabel`): watch strap color (`strapBand`), sneakers "Sole", third color only for patterned cloth; a sock: Color and "Toe cap" always, Second for any pattern, Third for argyle, stripe, other (`SOCK_THIRD`; checklist.js `ckColSum` names the toe); `colTidy(it)` drops colors the type can't show (at `saveCard` and itemsheet.js `typeTidy`)
- own names are escaped (`esc`) on top of core.js `ownNameClean`; `tests/ownnames.test.js`
- swipe down closes it and the reading sheet (ui.js `sheetSwipe` via `cpSwipe(sheet, head, backdrop, on, close)`, `colSwipe`, grabber `SW_GRAB`), never from fields or `[role=slider]`; `tests/editorrework.test.js`
- the color/pattern and reading sheets are at most min(92vh, 100vh - var(--ivtop)) tall, below the status bar; without a close-up the photo and swatch shrink 7 px per px of text over 16 (`#col-sheet .cpcmp figure`, at least 84 px)
- from Settings: `openCustomNew(kind)` with a sample item (`CN_SAMPLE`); `colTarget()`
- data-act: `colBtnTap`, `cpTileTap`, `cpViewTap`, `cpUseTap`, `cpCloseTap`, `cpAskTap`, `cpAskAllTap`, `cpPicsTap`, `colBackdropTap`, `custNewTap`, `accDelTap`, `accAddTap`; no `actsFirst` needed; `tests/colpickacts.test.js`

### `dress.js`

- dress code switches (`renderDressUI`, `#cfg-dress`, `DRESS_ROWS`, `.dress-sw`): "Jackets (suits and blazers)" and "Ties"; `dressSwTap` (`data-k`) reads which way to turn from the switch's `aria-checked`
- `setDress` (k, on) redraws and saves `settings.dress`, then releases the locked week (days.js `clearLocks`); Today re-plans when Settings closes
- jackets off hides `#blazer-group` and `#vest-row` (`dress-hide`) with a note; `dressSummary()`; `dressWhyUnused(i)` for stats.js `whyUnused`
- `newSuitVest()`: "Matching vest" when `vestMode` is 'always' and jackets and ties are worn, else "No vest"; saved suits carry `vest:'yes'` or 'no'; new suits default to none
- `migrateVests()` (start-up and `dressSynced`): once per wardrobe, stored suits with no vest get `vest:'yes'` (stamped) and `settings.vestDef` is saved; with backup on only right after a good sync (until then core.js `hasVest` reads the old way); reads IndexedDB, not `items`
- an empty wardrobe isn't flagged at start-up; one with no suit is flagged on add (`dressNewItem`, from `save()` and `shopBought`)
- `dressSynced(m)` drops `settings.vestDef` and `settings.dress` from memory when the merged settings lack them (`onSyncedData` spreads)
- `tests/dress.test.js` (the default plan against `GOLD`, with `PLAN_SIG`, `WARD`); `tests/multi.test.js` expects no waistcoat by default; test wardrobes without `settings.vestDef` read suits with no `vest` value as three-piece

### `add-save.js`

- `cardReady`, `saveAll`, `saveAllOn`, `savedTitle`, `save`, `saveCard`, `recordTagResult`
- one save per card: Confirm calls `save('<card id>')` (`cardOf`: an id, or a place for the sample/import/tests); `q.saving` makes a second tap do nothing and switches Confirm off; `saveCard(q)` takes the card itself and returns true; `saveAll` runs once at a time (`saveAllOn`, the button reads "Saving…") over the cards by id, last first
- every handler finds the card by its id when tapped, never the place it had when drawn; element ids (qconf-<i>, qty-n-<i>, tagsw-q<i>, swatch-img-<i>) are still the place at the last redraw; `tests/cardid.test.js`
- "How many": the item and its copies are written in one `txs` on items transaction; every copy keeps the sharp tagging copy and the sharp close-up under its own id (`keepTagImg`/`keepCloseImg` for each)
- `saveCard` keeps the sharp close-up (add-ids.js `closeTagImg`) and drops a material the type can't have (fields.js `matTidy`)
- the Saved toast names the item (`savedTitle`: its name, else its colors with the type, "Saved: Grey suit."), through kit.js `kitSaved`; Undo of a Save all clears the "Saved N items" line (kit.js `kitUnsave`)
- corrections: saving an AI-tagged card records changed fields (`recordTagResult`: `settings.tagFixes`, last 60; `settings.tagStats` counts); the stats page shows the accuracy (tag-request.js `tagStatsCard`)
- `save()` wraps `saveCard` and says any storage failure (the card stays) instead of rejecting

### `tagging.js`

- Claude's answer onto the Add card (`takeExtras`, `takeMaterial`), tagging again from the close-up (`refineFromCloseup`, `refineApply`, `refineContradicts`, `undoRefine`, `refineAgain`, `patternAgain`) and the card's notes (`tagNotes`); the rest of photo tagging is tag-request.js, migrate.js, measure.js, own-lists.js, pattern-read.js and add-ids.js
- a changed card is announced with `emit('card-changed')` (bus.js); add.js redraws Add on it
- `takeExtras` -> `takeMaterial` fills Material only with a high or medium material on the type's list, only when Material is empty or still holds Claude's own earlier suggestion, never one chosen by hand (`q.matSet`), and marks it (`q.matAI`, said under the field by fields.js `matRow`); a new material (worker `new:true`) is kept as `q.matNew`, a listed one at low confidence as `q.matGuess`, neither filled; `tests/materials.test.js`
- adding a close-up tags again with both photos (`refineFromCloseup`): fields set by hand (`q.edited`, set by `setq`) stay, the rest take the new answer, and the card says what changed
- the close-up's answer never changes the type (offered as "Make it <type>", `q.refineType`); its colors and pattern are fitted to the card's type; a main color the close-up's measurement clearly contradicts (`refineContradicts`: measured 8+ ΔE nearer the old color) is kept and offered with "Use …" (`q.refineKept`); the changes have Undo (`undoRefine`, `q.refineUndo`)
- `refineFromCloseup` wraps reading, measuring and `refineApply` in tries, so a step that throws never leaves Confirm switched off; `tests/addcards.test.js`
- a failed tagging again says "Tagging again from the close-up didn’t work: <why>. The first tags stay." (`REFINE_FAIL` without a reason)
- with the invitation ended no "Read the close-up again" / "Read the pattern again" (`tagLive`)
- registers `tagRefineAgain`, `tagRefineUndo`, `tagPatternAgain`, `tagMeasUndo` (`data-f`), `tagNewCol`, `tagNewPat`; `tagNotes(q)` takes only the card, its buttons carry `cardAt(q)` and find the card with `cardIx(el)`
- taking Claude's own suggestion of a new color or pattern (`q.newColor` / `q.newPattern`) is not counted as a correction
- `confTxt` shows only the words medium and low

### `add-card.js`

- a field changed (`setq`, `setQField`, `shirtColFix`), `tagSwInner`, `photoPair`, the shade rows (`shadeRow`, `stepShadeQ`, `stepShadeE`; checklist.js `matchShadeQ`/`matchShadeE`), `cardSafe`/`plainCard`, the checklist (`CK_FIELD`, `matExtras`, `ckLr`, `ckCheck`, `addCkSecs`, `ckLeftLine`), `formCard`, `confBtn`, `busyCard`/`multiErrCard`/`errCard`/`typeCard`, `unreadNote`
- the card's controls carry its id as `data-card` (app.js `cardAt(q)`) and a handler finds the card's place with `cardIx(el)` (= `qAt(id)`); not `data-q`, which marks the card itself
- registers `cardSave` (Confirm), `cardMatOffer`, `cardMatGuess`, `cardCheck` (`data-sec`), `cardCuRemove`, `cardCuFile`, `cardRdStart`, `cardPatTile` (`data-v`), `cardTypePick` ("What is it?", `data-act-change`), `cardSel`, `cardSwatch`, `cardField` (`data-act-input`, `data-f`), `matCardPick`, `tagSet` (an offered type, color or pattern: `data-f`, `data-v`), `cardRetryTag`, and the shade row's `shadeStep` / `shadeMatch`
- `shadeRow` (o, src, id, canMatch): `src` 'q' (an Add card, `id` its id) or 'e' (the item page's item)
- each Add card is drawn on its own (`cardSafe`): a card that throws while drawn becomes `plainCard`, with Confirm, and is reported
- `MAT_ASK` (suits, blazers, pants) with no material: Fabric & fit's mark is "!" (it does not open first or count as unsure) and its summary "Material not set" (· Claude’s guess: wool, or · Claude calls it cupro); it never blocks Confirm
- the card shows confidence, one-tap runner-ups (`altColor`/`altPattern`), the measurement, and offers a new color (Claude's `newColor`, or ΔE over `FAR_DE`) or pattern (`newPattern`)
- the "As tagged" swatch (`tagSwInner`) splits with a close-up: drawn color left, the close-up right (`.swsplit .swtex`)
- the swatch box reads "Fabric swatch · From the photo / From the fabric close-up: zoom and move it to a clean patch of cloth", with Zoom, Left–right, Up–down
- the Vest choice (Add card and editor) shows "No vest" unless the suit has one (core.js `hasVest`); a belt's metal is "Buckle" on the card and in the item sheet
- an item card has a × top right (`.qx`, 44 px, aria-label "Close") doing what its Cancel / Skip does (`skipCard`), so a long card can be dropped without scrolling (the owner); `tests/wardrobetap.test.js`
- a photo added before the connection landed offers "Read it now" (`unreadNote`); with the invitation ended `unreadNote` and `typeCard` offer nothing (`isConnected()`)
#### The checklist (the owner's approved redesign)
- an item card (`formCard`, a list card or the no-photo sheet's) is a checklist: its title ("New item · check and confirm" and `savedTitle`, list cards only), "N of M checked" with a bar (`.ckprog`), then two columns from 600 px (`.ckcols`): the photo pair, Show original, "Claude filled these in. Check each part, or fix it.", `tagNotes` and Texture match on the left; Type, Colors, Pattern, Fabric & fit (Details for non-fabrics), More on the right
- `.ckprog` is a direct child of the card, position sticky (top 4 px on the page, 0 in `#nps-q`) with a soft bottom shadow, over both columns from 600 px
- sections come from `addCkSecs(q,i)` ({k, n counted, warn, mark, title, sum, body, open}); M counts Type, Colors (when the type has color rows), Pattern (fabrics), Fabric & fit (when the type has a field there) and Texture match once a close-up exists; More is not counted
- `q.checked` {tex, type, colors, pattern, fabric} (kept with the card, left out of `npsSig`): "Looks right" / "Fine as is" (`ckLr`, `.cklr`, aria-pressed, `ckCheck`) checks a section, folds it and opens the next unchecked one; a field changed by hand checks its section (`CK_FIELD` in `setq`, material in `setQField`)
- marks: checked ✓; unsure ! (`q.conf` below high, or for Colors a new-color offer or an automatic or flagged measurement; for Pattern a new-pattern offer; Texture match a drawing off the cloth); Fabric & fit ✦ while it holds Claude's material (`matAI`); else ○; unsure sections open first (else the first not checked); Texture match always opens
- Texture match before a close-up: "Not yet · add a close-up to compare", True color in 3 steps (measure.js `paperSteps`), then the primary "Add close-up and read color, texture & material" with its cost inside (`.ckreadadd`, colpick-read.js `rdStart` 'q': the chooser in mode 'read', then the reading; 2 lookups for testers) and under it the outlined "Add close-up" (`closeupBtn`, `.ckadd`, `addTexture`: re-tags)
- Texture match after: the comparison (checklist.js), the match bar with Match close-up / Undo (which also checks the section), the white-paper line with Retake close-up, Replace close-up (the chooser with Remove close-up on touch) and, without touch, Remove close-up (`.ckrm`), then Read color and texture (`rdAddBtn`, `rdCostLine`, `rdDoneHtml`) and Fine as is
- Pattern: Claude's pick (`q.aiTag.pattern`) and its second choice (`q.altPattern`) as drawn tiles (`.ckpt`, role radio, `swatchSVG`; "Your choice" when another is set), then "All patterns" (colpick.js `patBtn`)
- Fabric & fit: metal / buckle, cuffs, vest, season, kind, style, leather, the watch's fields, Material with Claude's suggestion (`matRow`, `q.matAI`: "Material suggested by Claude"), and the Fabric swatch zoom / position box (`.sw-box`)
- More: Name, Brand, Notes, Bought, on the way (`orderRow`) and How many (`qtyRow`)
- the footer "N left to check · you can still confirm" / "All M checked · ready to confirm" (`ckLeftLine`, `.ckleft`) over Confirm and Skip / Cancel; Confirm is never blocked by unchecked parts, only while Claude reads or it saves (`confBtn`)
- from 600 px a list card is wider than the page's 560 px column (min(100vw - 32px, 880px), centered)

### `add-sheet.js`

- `addManual`, Today's "Add one" type (`addFor`, `renderAddFor`) and the "Add without a photo" sheet (`npsOpen` … `npsSwipe`, `backOn` 'nps'); registers `npsCancelTap`, `addManualTap`, `npsCloseTap`
#### The Add page layout and its sheet (the owner's choice: variant A, icon 1)
- under One item / Several items a long full-width button "Add without a photo" / "Pick the type and colors yourself" (`#add-manual`, `.addlong`) with the hanger-and-pencil icon (`.aic`); "Other ways to add" keeps the link box and "Import from a spreadsheet" (`#add-import`) as its last row
- `addManual` opens its card in a bottom sheet, `#nps-sheet` / `#nps-backdrop`, inside `#add` so the card keeps Add's styles: grabber (`.nps-grab`), the icon and title in `.nps-head`, × (`.nps-x`), the card in `#nps-q`, Confirm and Cancel pinned in `#nps-bar` (Confirm keeps the id qconf-<i>)
- the sheet's card stays in `queue`; `npsId` says which card the sheet holds; `renderAdd` leaves it out of `#queue` and draws it with `npsDraw` → `formCard(q,i,true)` (no card ×, no `.btns`); a card no longer in the queue closes the sheet (`npsClose`)
- one card at a time: `addManual` while the sheet holds a card shows that card again; a second card for a test: `queue.unshift({id,err:'open'});errToHand(id)` (a list card)
- top `--ivtop`, from 600 px max(4vh, var(--ivtop)), at most 640 px wide and centered, slides up from below, z-index 1100/1101 (under the color, reading, close-up and kit sheets and questions)
- closing without saving (`npsCancel`): ×, Cancel, the backdrop, Escape, a swipe down (ui.js `sheetSwipe`: the header any time, the card while scrolled to the top) and Back (`npsBack`); a changed card (`npsSig` differs from `npsSnap`, taken at opening: the kept form and the close-up) asks "Discard this item?" (Keep editing / Discard, `askConfirm` danger); untouched it closes at once and the card goes
- Back: the sheet borrows Add's entry (`backBorrow('nps')`, kept in `npsWas`; `backOn` 'nps' → `npsBack`); on a changed card Back makes the entry again (`backPush('nps')`) for the question to borrow, so Back closes the question and the next asks again (`tests/backgesture.test.js`)
- the page around it is inert while it is up (`npsInert`: header, tab bar and `#add`'s other children); body class nps-on lifts the toast above its bar
- leaving Add with the sheet up (`show` → `npsLeave`) closes it; a changed card stays on Add as a list card, an untouched one goes; a card brought back by Undo or after a kill is a list card
- after Confirm the sheet closes and kit.js's "Saved: <name>." toast with Undo shows; `tests/addsheet.test.js`

### `add.js`

- the Add page: white balance and the card's pictures (`cardPics`, `texGains`, `toggleWb`), close-ups (`addTexture`, `dropTexture`), One item (`addFiles`, `stopRead`, `retryTag`), the double-tap guard (`ADD_CALM`), `errToHand`, `skipCard`, Several items (`addMulti`, `multiFail`, `multiAgain`, `countWord`), `measureGuess`, `addNoteText`, `renderAdd` and `addBackOnline`
- its parts: add-ids.js, add-keep.js, add-more.js, add-save.js, add-card.js, add-sheet.js (loaded before it), add-paste.js (after); they never call `renderAdd`: they `emit('card-changed')` and add.js redraws
- registers `cardWb`, `cardSkip` (×, Skip, Cancel, Dismiss), `cardStop`, `cardMultiAgain`, `cardByHand`, `saveAllTap`, `addPhotosPick`
- `renderAdd` doesn't close Settings (a reading returning would shut it mid-use); `show()` and `saveSettings` close it
#### One item
- Add asks "One item" (`#add-one`, `addFiles(files)`; paste and drag too) or "Several items" (`#add-group`, `addFiles` with true → `addMulti`); several photos as "One item" each get their card at once and are tagged `ADD_PAR` (3) at a time
- new cards (photo or by hand) go to the top and are scrolled into view (`addShowCard`, again when the first photo's card is read)
- an Add card keeps one close-up canvas (`q.raw.tex`, the larger of `TEX_MAX`/`CLOSE_MAX`); its item photo is made from its sharp copy (`raw.full`, `TAG_MAX`) shrunk to `PH_MAX` (`cardPics`), not the 800 px measuring copy `q.big`; Confirm lets go of the canvases (`q.raw`, `q.big`, `q.texCanvas`) once saved
- automatic white balance on new Add photos (measure.js `wbGains`, `applyWb`); a close-up takes its own paper's gains when it has paper, else its item photo's (`texGains`); Show original (`toggleWb`, originals kept in `q.raw` until saved); close-ups added later in the editor are not corrected; a restored card says "Colors corrected for the light." without Show original (`wbWas`)
- a close-up added through "Add close-up and read color, texture & material" skips the automatic re-tag (`addTexture(i,f,true)`; the owner: no second paid call)
- a photo card keeps its photo whatever the request does: only a file that can't be opened (`q.err` 'open') or is under `ADD_MIN_PX` (32; close-ups `TEX_MIN_PX` 200) is refused, with "Fill it in by hand" (`errToHand`) and Dismiss; WebKit's offline emulation also blocks blob pictures (a harness artifact)
- a card nobody read asks "What is it?" first (add-ids.js `needType`, add-card.js `typeCard`): no Confirm, Save all skips it and says so; choosing the type measures the color from the photo (`measureGuess`)
- back online, cards whose reading failed for want of a connection (`q.tagNet`) are read again by themselves (`addBackOnline`, the online event)
- a photo being read (One item, or Try again: `retryTag`) has Stop (`stopRead`, `q.abort`): the card keeps its photo with "You stopped the reading." (`STOPPED`) and Try again
- a double tap on Confirm: a trusted tap within `ADD_CALM` (450 ms) and 40 px of a Confirm tap whose card was saved is dropped (capture listener, armed in `saveCard`; any other tap ends it)
- Add's note while not connected (`addNoteText`): "Checking your invitation…" while account.js `inviteChecking`, "Your invitation is checked once you're back online…" while it waits offline, names an ended invitation, else "Photos won't be read automatically. Paste your invite link in Settings → Connection, or add items by hand."
#### Several items
- the photo's card has Cancel (an AbortController); a failure keeps the photo with the reason in plain words (`multiFail`: offline, the server's message, never a code; the server's "Try again later, or add the item by hand." is cut) and Try again (`multiAgain`) / Dismiss
- the summary counts pairs ("2 pairs of trousers", "4 watches", `countWord`), adds up photos picked together, says when the 40-item cap (`MULTI_CAP`) was reached, and leaves out a type the app doesn't plan (a hat, `oddWord`); Dismiss of the last photo clears the "Each item…" line
- the photo is kept before it is read (`multiPic`, a JPEG of the 2576 px copy; `multiErr` too); restored it says "This photo wasn't read. The app was closed before this photo was read." (`multiCut`) with Try again; one that failed for want of a connection (`multiNet`) is read again online; with the invitation ended no Try again (add-card.js `multiErrCard`)

### `sync-status.js`

- holds `showSyncStatus` (pinned on `backup-changed`) and `safariWord`: the Backup line keeps the last backup while the next runs
- "Backed up … · N items" counts the pieces a backup holds (`upNow`: not sample pieces he hasn't made his, kit-sample.js `kitSends`'s rule, inlined to keep the run order; D1-1-01)
- a "Backup failed: …" line adds "Your changes are safe on this phone." (`FAIL_SAFE`) unless the phone's storage failed (D1-7-03)

### `backupfile.js`

- holds `downloadBackup` (stores `backup_file_at` for kit.js `safariRemind`), `restoreBackup`, `restoreGone`
- Restore stamps the file's settings now (`stampAllSettings`); items and days merge; it names up to three pieces that stayed deleted (`restoreGone`) and counts items left out; whether Restore should become a roll-back is the owner's call

### `kit-sample.js`

- the sample wardrobe (`kitSampleLoad`, `KIT_SAMPLE`: 24 pieces): saved with `item.sample`; asks first when there are own pieces and no sample; jumps to the next workday (`goToday`); a double tap is ignored (`kitSampling`); it first adopts items another tab stored (`kitAdopt`)
- re-exported by kit.js; imports kit.js back (inside functions only); runs `wardrobe-changed`
- follows the dress code (`kitSampleCards`; `KIT_SAMPLE_NOJKT` two more pants without jackets); a tap adds only missing pieces (`kitSampleSig`: type, colors, pattern, cuffs)
- from the setup it finishes the setup once stored (`kitSampleDone` → `setupFinish(false)`)
- a sample piece is his (`kitEdited`) once edited in the item sheet (app.js `put` → `kitUserEdit` sets `item.sampleMine` while `editing` it) or kept (`kitKeepSample`, `kitSampleNote`); a stamp alone or a pause (itemsheet.js `togglePause` sets `kitNoMine` via `setKitNoMine`) doesn't
- `kitSampleMigrate` (start.js, `whenPulled`, once: `localStorage.kit_mine`) keeps as his the pieces the old rule counted (added before `KIT_MINE_CUT`, stamped over `KIT_EDIT_MS` after `added`/`sampleBase`: `kitOldMine`)
- the grid tags the others "Sample" (`kitSampleTag`); photos.js `missingItemPics` leaves them out
- Today's banner (`kitSampleBanner`, `#kit-sample`) shows while one he hasn't made his exists (`kitHasSample`), with Add my own and Remove the sample
#### Remove
- Remove (`kitSampleRemove`) deletes the sample pieces not his and takes them out of every day record in one transaction (`kitSampleDay`), releasing locks; `tests/sample.test.js`
- `kitSampleDay`: a past or worn day keeps everything, the sample's slots null and listed in `rec.gone` (planner.js `frozenOutfit`); a past day of only sample pieces becomes `rec.noOutfit` (no `ids`; `recordDays`, `planSim` and Insights skip it; Today `#nooutfit`); today and coming days lose sample pieces, lock and `force` and are replanned
- a day left with nothing of his gets stamp `KIT_YIELD` (1), so another phone's record wins the merge; connected, it syncs (up to `KIT_RM_SYNC` 8 s) before Today redraws
- Remove's Undo (`kitSampleUndo`, `kitRmUndo`, 8 s) restores pieces with a new stamp and days still as Remove left them (`wrote`), `KIT_YIELD` days with their old stamp
#### Never backed up
- `kitShareFilter` leaves out pieces not his (`kitSends`) from every upload; a day record goes up as `kitSampleDay(rec, off, tomorrow)` with its own stamp only when it holds something of his (`kitDayOwn`); sample-only and `KIT_YIELD` days never go up, and a whole-backup save sends the backup's own copy of them (`kitShareFilter(st, remote.data, join)`)
- except a "Didn't"/"Wore" or correction made after this phone joined the account (sync.js `syncJoinAt`, localStorage `sync_join` {k, at}, `syncJoinMark`): it goes up as `noOutfit`; sample-only days recorded after joining go up as `noOutfit` with `KIT_YIELD`, which merge.js `dayWins` lets win only over no record (`kitSentStamp` in `syncLite`)
- today and coming days go up once per change of his decisions (`kitSdSig`), not for app locks; `localStorage.sync_sd` {date: sig} is written by `kitShareDone`, kept `KIT_SD_DAYS` (60)
- data-act: `kitKeepTap` (`data-id`), `kitAddOwnTap`, `kitSampleRemoveTap`, `kitTourTap`, `kitSampleTap`, `kitSetupSampleTap`; `kitStartRow` writes handler names in full (`tests/acts.test.js` refuses built ones)

### `kit-import.js`

- the spreadsheet import (`kitImportOpen`: Add's `#add-import` via `importOpenTap`, and the empty Wardrobe): CSV/TSV file or pasted rows (`kitSplit`: tab, ; or , from the first 6 lines; `r.ln` keeps the pasted row number)
- re-exported by kit.js; imports kit.js back and `KIT_EDIT_MS`, `kitEdited` from kit-sample.js; opens via kit.js `setKit({…})`; runs `wardrobe-changed`
- the import is a bottom sheet (`kitBs`: `#kitsheet.kbs`, `#kit-backdrop`, `.kit-grab`, `KIT_TABLE` icon, swipe down via ui.js `sheetSwipe` in `kitImportSwipe`, `kitBsAway` slide-out); the tour and guides stay full screen (`kitBs(false)`)
#### Reading
- decoding (`kitDecode`): UTF-8, UTF-16 by BOM, else Windows-1252; an unreadable picked file says "This file couldn’t be read…" (`kitImportFile`); the paste field scrolls into view on focus (`kitPasteShow`)
- columns (`KIT_COLS`, Type and color required, any order, header in the first 6 rows; `kitHead`, `kitCols`); without headers the text is read as a list ("White shirt x3": `kitFree`, `kitReadList`) when half the lines name a type and a color
- each row: `kitRow(cells, line)` → {line, ok, card, probs, qty, given}; `given` limits what an update changes
- Description/Details/Item, Notes, name and type cells fill pattern (`kitPatWords`), pants kind, shoe style, three-piece, French cuffs, material when empty; leftover words (`kitLeft`) become the name or notes; the preview names unused columns (`.kit-cols`)
- Qty or "x3"/"3x" makes that many, at most `KIT_QTY_MAX` (12); Qty 0 skips the row
- types: `KIT_TYPE_WORDS`, `kitType` (plurals, everyday names, a known word among others, last word first), one-typo words of 5+ letters (`kitTypeNear`), Arabic (`kitNorm`)
- colors (`kitColour`): app names first, then own colors (`CUSTOM_COL`), then everyday names (`COL_ALIAS`), said as "read as …"; abbreviations (`KIT_COL_ABBR`), one-typo names (`kitNear`), Arabic with فاتح/غامق (`KIT_AR_COL`), partial reads said (`part`); a color the type lacks is moved by `fitCol` (said); several colors in one cell fill second/third; a plain sock's second color is read as its toe cap (add-save.js too, for a card without the field); a tagged card takes the worker's `toeColor` (app.js `sockTag`)
- a coat with the Look beta off (`kitPlainCoat`: look-base.js `LOOK_COATS`, not `lookHasPat`) imports plain and one color: a row's pattern, second and third colors are left out and said ("pattern “Herringbone” left out (coats show no pattern)", "second and third colors left out (coats show one color)"); `kitDupKey` matches such a coat without its second color (audit D1-8-05); `tests/replay/scripts/D1-8-05.js`
- patterns `kitPattern` (synonyms, own patterns `CUSTOM_PAT`; camo, multicam, ocp, woodland → camouflage); materials `kitMaterial` against `MATERIALS_BY` and core.js `matAlias`; a shirt weave in Material (`SHIRT_WEAVE_MAT`) becomes the pattern when plain; leather `kitLeather` (grains, nubuck/suede by style, braided, calf); metals `kitMetal` (gunmetal → 'other'), Metal/Buckle columns
- text fields cut to `WARD_MAX` in the preview, said
#### Preview and saving
- preview rows say what was left out and why; nothing saves until "Add N items"; "Download a template" (`KIT_TEMPLATE`, a `data:` link: a revoked blob can fail on iPhone)
- ticks (`kitImpTick`); `kitDupMark` leaves rows matching pieces already there unticked (`kitDupKey`; 3 rows with 1 there adds 2), sample pieces not his never match
- opening the sheet fetches the backup (`kitPullStart` → sync.js `syncPull`) and re-marks the rows when it lands (`kitRemark`: a row keeps its tick unless what it adds changed); `kitImportGo` waits for it up to `KIT_PULL_MS` (8 s) and, if rows changed, redraws instead of adding (D1-6-02: a phone not synced since another imported the same sheet doubled the wardrobe)
- re-run (the owner's decision 5): a row of the same type and colors with other pattern/name/details (`kitDiff` over `KIT_UPD`) is offered as an update (`x.upd`, `x.diff`, li `.upd`), each piece matched once; "Add as new" (`kitAsNew`)
- the button says "Add 3, update 7" (`kitAdds`, `kitUpds`), "Adding k of n…" over 40 rows; `kitImportGo` writes adds and updated copies (`kitApply`) in one transaction (`kitStore(list, prog, upd)`), keeping ids; `kitImpBusy` stops a double tap
- Undo lasts `KIT_IMP_UNDO_MS` (20 s) and restores updated pieces (`kitImpUndo` → `kitUnsave({its, qs, olds, kept})` → `kitDelMany(ids, olds)`); then "Take them out" (`kitUnimport`, `KIT_IMP_LAST`) for `KIT_IMP_KEEP_MS` (7 days), added pieces only, leaving pieces changed since (`kitLastImp`), syncing first when connected
- the Undo (`kitImpUndo`, D1-6-05) matches by id and acts only on pieces still at the stamp the import gave them (`at`); it first fetches the backup (`syncPull`, at most `KIT_PULL_MS`; no server write), so a piece renamed on another phone stays: "Undone: 3 items taken out. The one changed since stays." (all changed: "Not undone: the piece was changed since."); replay D1-6-05
- `kitFixOldImports` (`whenPulled`) turns colors stored as an own color's index into the color its name means, stamped to sync
- data-act: `kitUnimportTap`, `kitTemplateTap`, `kitFilePick`, `kitPasteFocus`, `kitPasteType`, `kitImpTap`, `kitTickPick` / `kitAsNewTap` (`data-k` = place in `kitImp.rows`), `importOpenTap`

### `kit.js`

- getting started (the owner's ask): one full-screen sheet (`#kitsheet`, z-index 2000, page inert, Escape closes, ← → step cards but not in the import sheet or while typing) for the tour, guides, Home Screen and import (`kitOpen`/`kitDraw`/`kitClose`/`kitGo`); `tests/kit.test.js`
- the sheet takes a history entry or borrows Add's (`kitHist` → back.js `backBorrow('kit')`, `kit.hist`): Back closes it like ✕, Add stays under the import sheet
- kit.js imports kit-sample.js then kit-import.js after its other imports and re-exports their names; exports `setKit`, `kitInert`, `kitHist`, `kitFail` for them
- its `window` keydown runs after ui.js's, safety.js's and colpick.js's; `beforeinstallprompt` and `appinstalled` are here
- it serves `kit-quiet` (`kitQuiet`, for add-keep.js) and `kit-user-edit` (`kitUserEdit`, for app.js `put`); hooks: `start-safety` (`safariRemind`), `sync-send` (`kitShareFilter`, `kitSentStamp`, `kitShareDone`)
- bulk writes are ONE IndexedDB transaction (`kitTx`, `kitStore`, `kitDelMany` with tombstones and day records): import, sample, their Undo and removal are all or nothing on a kill; items built like add-save.js `saveCard` (`kitItem`)
- Undo after Confirm (`kitSaved`, end of add-save.js `save`): "Saved: <name>." for `KIT_UNDO_MS` (8 s); saves within 1.5 s are one Undo; `kitQuiet` silences it (nothing sets it now); `kitUnsave` deletes (tombstones) and puts the cards back on Add in place
- Duplicate (`kitDuplicate`, `#iv-dup`, row `.ivdup` above Delete, which stays last): a deep copy with a new id and `added` now, without the `KIT_NO_COPY` fields (`paused`, `order`, `arrives`, `away`, `cleaned`, `cleans`, `sample`); opens the copy
#### Tour and guides
- the tour (`tourOpen(then, lastLabel)`, `TOUR_CARDS`): four drawn cards (score, close-up with white paper along an edge, Shade, patterns); seen on close (`localStorage.tour_seen`, core.js `tourSeen`); the score card follows the dress code (`kitWears`)
- the score card draws Today's six dials (`KP_DIALS`, green and amber rings) and one dial's reason, and says to tap the dials; the sample banner says "tap the dials"
- after the setup's "Add my first item" the tour comes first, says so (`kit.lead`, `.kit-lead`), and ends on "Add my first item"; ✕ or Escape go on to Add
- Next/Back within `KIT_TAP_MS` (350) of the last is dropped (`kitGo`, real clicks, read from `window.event`)
- offered again by "Take the 1-minute tour" (kit-sample.js `kitStartRow`) and About's "Take the tour" (`#tour-again`); `tourAgain`/`homeAgain` return to Settings → About on close
- the close-up guide (`kitCloseupGuide`, `GUIDE_CARD`): fill the screen with cloth, white paper along one edge outside the dashed middle, same light on both, tap the paper; opened by "Tips for a good close-up" (`kitGuideTap`) on the white-paper tip (`PAPER_CARD`, item-photo.js `paperTip`)
#### Home Screen and Safari
- Safari-only users (the owner's decision 2): the Home Screen step says once, when not connected, that Safari can clear unused data and the Home Screen app and Download backup protect it (`homeRisk`)
- `safariRemind` (5 s after start): an iPhone/iPad Safari tab, not connected, `SAFARI_MIN` (10)+ own items, never backed up (no `last_sync`, no `backup_file_at`): a Download backup toast at most every 30 days (`SAFARI_EVERY`, `localStorage.safari_remind`), not over another toast or the setup
- Add to Home Screen (the owner's ask): on iPhone/iPad in a browser tab (core.js `homeNeeded`: `homeIOS`, not `homeStandalone`; `DW_IOS`/`DW_STANDALONE` in tests) the setup's step after Welcome (`homeSteps(true)`) says why (full screen; iOS sends reminders only to Home Screen apps), the taps with drawn icons, and "do this before you set anything up" (separate storage)
- `homeSteps`: ⋯ → Share, Add to Home Screen (or View More), Open as Web App, Add; a connected tester gets "Copy my invitation link" (`homeCopy`, `homeTester`); `homeNote` covers connected / not connected with a wardrobe (stay in Safari, Download backup) / empty
- the steps name the browser (core.js `homeBrowser()`: CriOS, FxiOS, EdgiOS, else Safari; `DW_BROWSER` in tests; `homeShareStep`, core.js `homeShareShort`); `tests/homescreen.test.js`
- About's "Add to Home Screen" (`#home-again`, `homeOpen`) shows only where needed (`homeAbout`, run at load and by about.js; `#home-again[hidden]{display:none}`); account.js `homeScreenGuide` opens it, never over the setup
- Android (the owner's ask: an install button): `homeAndroid` (`DW_ANDROID`) makes the step "Install the app" (`homeStepsAndroid`); `beforeinstallprompt` is held (`homeEvt`) and an Install button (`.home-install`, `homeInstall`: `prompt()` once) replaces the menu steps (`.home-manual`) while an offer exists (`homeSync`); About's button reads "Install the app" (`homeLabel`); `[hidden]` needs `display:none!important` there
- data-act: `kitShut`, `kitBackTap`, `kitNextTap`, `kitGuideTap`, `homeInstallTap`, `homeCopyTap`, `tourAgainTap`, `homeAgainTap`

### `about.js`

- Settings → About (`#sc-about`, `renderAbout`, which also runs kit.js `homeAbout`): version, updates, feedback, deleting data, privacy note
- `appVersion()` (served `app-version`): `CACHE` in the cached `sw.js` (`swVersionOf`, `aboutReadVersion`), the version running
- `checkForUpdate` (start-up, after `ABOUT_FRONT_MS` in front, every `ABOUT_CHECK_MS`, the button): `aboutLatest` fetches `sw.js` no-store; a higher number is downloaded and Update offered once (`aboutToasted`, `aboutShow`); never reloads by itself
- `updateNow()` with a worker already waiting skips `reg.update()` (offline it failed with "Couldn’t download…": D1-2-01)
- the "new version" toast (`aboutOffer`) waits while a question (`#ask-sheet.on`, above the toast) is open, rechecking every `ABOUT_OFFER_WAIT` (2 s) (D1-2-03)
- `aboutTidy()` at start-up asks the controlling sw.js `{type:'tidy'}` (older versions' caches left by a relaunch takeover)
- `updateNow()` asks only while a photo on Add is being read (`busy`/`multiBusy`; add-keep.js `addKeep` keeps the other cards), sends {type:'skipWaiting'}, reloads on `controllerchange`, gives up after `ABOUT_INSTALL_MS` (45 s); `aboutAdopt()` lets a same-version waiting worker take over (`aboutAsk`)
- feedback: `sendFeedback` (`POST /feedback`, `x-app-token`, `aboutConn`), one at a time (`fbSending`), an empty tap within `FB_AGAIN_MS` (3 s) keeps "Thank you", 429 `kv-limit` names the reset (`aboutResetAt`), off after an ended invitation (`aboutLive`: `isConnected()`); `loadFeedback` lists `#fb-list` for the owner without bidi controls, asking `/me` only if `acctRole()` doesn't know
- refusals show the server's `message` (or older `error`), never a code like `kv-limit` (`aboutErrText`, `ABOUT_CODES`)
- a broken service worker (D1-3-07: an empty sw.js from the browser's update check installs, waits and takes over at the next start, with no fetch handler offline): `aboutSwGuard` (start-up, on `updatefound`, back in front) asks the waiting and active workers `{type:'version'}` (`aboutSwOk`: twice, `ABOUT_SW_ASK_MS` 4 s each); one that doesn't answer is broken, and `reg.update()` runs once `aboutLatest` reads a whole sw.js, every `ABOUT_SW_FIX_MS` (15 s), at most `ABOUT_SW_FIX_N` (40) a page
- the whole copy replaces a broken waiting worker, or waits behind a broken one in charge for the next start (`skipWaiting` mid-session didn't last past a WebKit restart); a server still sending the broken file can't be helped
- `aboutAdopt` and the guard ask a waiting worker for `ABOUT_SW_ASK_MS`: `aboutAsk`'s 1.5 s default could miss one still starting up
- the privacy note (`.about-fold`) names the server's owner, "a cloud hosting company" (never named), GitHub Pages, Anthropic, OpenAI, Open-Meteo, Nager.Date / Google
- the after-restart message: `sessionStorage.about_note` (`ABOUT_NOTE`), shown by `aboutStart()`
#### Deleting data
- `askDelete` (`#del-confirm`), `deleteMyData(server)` → `wipeDevice()` → reload
- `wipeDevice()` stops sync (`syncTimer`, `syncRun`) and `connReady`, sets `dbWiping`, closes `db` and `dbConn`, deletes the database (`ABOUT_DB`, `aboutDbDelete`) and checks it is gone (`aboutDbLeft`), then the `dw-keep-*` caches, online the service worker, and the app's keys (`ABOUT_KEYS`, `ABOUT_KEY_PREFIXES`), never `localStorage.clear()` (GitHub Pages sites share an origin); it returns whether the database is gone
- blocked by another tab it waits (`ABOUT_WIPE_WAIT` in `#del-status`); a failure clears nothing else and says so (`ABOUT_WIPE_FAIL`, `ABOUT_WIPE_FAIL_SERVER`) and the app keeps working; account.js keeps the old connection when the clear fails
- every new localStorage key goes in `ABOUT_KEYS` (`tour_seen`, `tex_up`, `photo_up`, `asm_gl`, `del_pending`…): `tests/about.test.js` fails otherwise
- "Delete everything": keeps `del_pending` {w, t}, clears `connKeep`, then `DELETE /account` (`aboutDeleteAccount`); 404 clears the device and says the server copy remains; other failures restore the connection; killed mid-way it finishes at the next start (`aboutResumeDelete` from `aboutStart()`; `connRestored` waits while it is set)
- 403 'forbidden token' (already deleted, a resumed delete, or a remembered tester code, `aboutKeptTester`) counts as deleted; 429 `kv-limit` says nothing was deleted and when to retry
- a tester's delete ends the invitation (the server deletes `invite:<hash>` first); an ended invitation offers only "Delete from this device"; device-only delete also removes the connection
- data-act: `updCheckTap`, `updNowTap`, `fbSendTap`, `delAskTap`, `delDeviceTap`, `delAllTap`, `delCancelTap` (the delete card's buttons); `tests/about.test.js` mocks `/me`, `/feedback`, `/account`

### `account.js`

- the invitation link and the Connection account box; `acct` (set with `setAcct`) and the role (`rememberRole`, `acctRole`, `isTester`, `applyRole`, kept per code in `acct_role`) are who.js's; `acctBase`, `acctCall`, `acctEsc`, `hasInviteHash` core.js's; `ENDED`, `endedAnswer`, `inviteEnded` app.js's
- it serves `invite-checking`, `acct-why`, `connect-link`, `acct-fail-text`, `limit-note`; its `invite-ended` hook draws sync-status.js `showSyncStatus` first, then `acctEndedUI` (one that throws doesn't stop the other; `tests/runorder.test.js`)
- registers, after `acctStart()`, `acctMyLinkTap`, `acctCreateTap`, `acctCopyTap`, `acctLinkFocus` (`data-act-focus`: the new link's field selects itself) and `acctPurgeTap` / `acctReissueTap` / `acctRevokeTap` (the invitation's id in `data-id`)
#### The invitation link
- the link is the app's address + #invite=<code>&w=<server>; `connectFromLink` stores `worker_url`/`app_token` only when `/me` accepts; `acctStart()` runs it at start-up; a refused link changes nothing; `#invite` leaves the address unless the server was unreachable
- `connectFromLink` decides only after storage is read: it awaits `connRestored` and counts the database (`acctLocal`: items, day records, sample pieces)
- one link at a time (`acctLinkRun`); from the address the outcome is a toast, from the paste fields (Settings `connPaste`, setup `setupConnect`) a line from `acctWhy` ('bad', 'refused' + `acctWhyMsg`, 'offline', 'kept') via `acctFailText()`
- an unreadable link says "That invitation link didn’t work…" (`INVITE_BAD`); trailing punctuation is ignored (`inviteParts`)
- a link opened in the tab already showing the app is read (`hashchange`); one whose server was unreachable stays in the address and is retried on `online` and on coming to the front (`acctRetryLink`)
- while it is checked (`inviteChecking`) Connection, its summary and the setup's Connection and All set say "Checking your invitation…"; `acctLinkDrawn()` redraws them and Add when it ends
- only the app's own server is followed (`acctOwnServer`): `APP_SERVERS` (the published worker; a self-hoster adds theirs), the origin already connected to, and for a page served from this computer `*.test` and loopback on the page's port + 1; any other w= is refused before anything is asked or sent (`INVITE_STRANGER`); a w= over `INVITE_W_MAX` (300) or with a name/password is unreadable
- a successful link clears `invite_ended`; `loadAccount` marks an ended invitation (`endedAnswer`) instead of "The server didn’t accept this connection"
- iPhone: a tester connecting in Safari (`iosInSafari`) gets `homeScreenGuide()` (once per phone, `homeTold`, `localStorage.home_told`; never when already connected with that code) and "Copy my invitation link" (`copyInviteLink`, `myInviteLink`), which says to keep the link: it brings the wardrobe back after the phone is cleared
#### Connecting and switching
- connecting (not switching) with sample pieces asks nothing and keeps them (the sample is never backed up: kit-sample.js `kitShareFilter`); a phone with pieces of its own (sample not counted) asks "Add this phone’s N pieces to …’s wardrobe?"
- switching codes with a local wardrobe asks, wipes (`wipeDevice`) and reloads; an empty phone asks "Switch this phone to …’s invitation?" (`acctSwitchEmptyText`) and drops `sync_mark`, `last_sync`, `sync_status`
- before a switch the server is asked about the old code (`GET /me` with it): 403 'invite off' or 'forbidden token', or `invite_ended`/`invite_lost` remembered, is an ended invitation: it asks "Back up this phone’s wardrobe with …’s invitation?" ("Keep it and back it up") and keeps the wardrobe instead of "Clear and switch"
- any other answer about the old code (5xx, 429, another 403) changes nothing and asks nothing (`ACCT_OLD_UNSURE`)
- the same account under a new code (`acctIdFor`: the account `id` kept in `acct_role`, or the old code's `/me`) switches silently, nothing cleared, toast "…: the same wardrobe as before" (the owner's decision 1)
- "Clear and switch" first backs up what no backup took (`acctPending`: `syncMark().sig` vs `stateSig`; `acctBackUpFirst` tries `ACCT_SYNC_TRIES` (3) times within `ACCT_SYNC_MS` (20 s)); still pending, the button reads "Clear, losing those changes" (`acctSwitchText`)
- on the owner's phone the switch question says how to come back (Settings → Connection → "I run the server", `acctComeBack`); afterwards `localStorage.acct_was_owner` keeps that button (ui.js `renderConnUI`, styles.css `body.tester:not(.srv-open) #adv-connection`)
- an address or code typed under Advanced, the first connection too, goes through the same questions (`acctTyped` from settings.js `saveSettings`), checked with `/me` before it is stored
#### The account box
- Connection's `#acct-box`: `renderAccountUI`, `loadAccount` (at most once in 3 s), drawn by `acctSettingsPart` from settings.js `renderSettingsExtras`; an old server (404/405 on `/me`) leaves it empty; testers see use against `ACCT_CAPS` (item pictures, photo readings, pattern readings, color & pattern lookups; `acctUse`) and no costs (settings.js `showCost()`)
- the owner invites (`createInvite`, `copyInvite`, `revokeInvite`, `purgeInvite`) and has "New link" per active tester (`reissueInvite`, POST /invites {reissue: id}): same wardrobe, shown once, the old link stops
- a daily limit shows the server's `message` (Add's `detail`, photos.js `renderItemPic`, `limitNote` for pattern reading); About's `#fb-help` says where feedback goes to testers only
- tests: `tests/accounts.test.js`, `tests/server-limits.test.js`, `tests/invite.test.js`

### `daysoff.js`

- holds `fetchHolidays`, `builtinHolidays`, `setHolidayCountry`, `toggleHoliday`, `refreshHolidays`, `addDayOff`, `renderDaysOffUI`, `renderFormalUI`, `addFormalDay`, `isoDate`
- the monthly refetch (`refreshHolidays`) syncs first, refetches only if needed, never offline
- Nager's regional holidays count when they cover half the regions (`nagerKeep`); `HOL_EN` countries use the local name
- Kuwait's holidays come from the phone when the server gives none: `HOL_DATED` (a copy of worker/holidays.js `BUILTIN_HOLIDAYS.kw`, dates and names) for its years (2026-2028), else computed (`HOL_FIXED`, `HOL_HIJRI`, `islamic-umalqura`); such a country isn't asked of Nager
- `HOL_DATED` is not Umm al-Qura: that calendar starts Shawwal 1448, Rajab 1449 and Shawwal 1449 a day before the crescent can be seen, so offline Eid and Isra and Mi’raj came a day early (audit D1-5-07); extend it together with the server's list; `tests/setup.test.js` checks they are equal; `tests/replay/scripts/D1-5-07.js`
- a country whose list fails is kept with an empty list and `fetched` 0 (retried next start); a picked country is stored at once before its list loads
- the server's 404 "no holiday list" is an answer (`e.none`): `fetched` is set to now, so it is asked again in a month, not at every start (audit D1-5-01)
- a network failure says "You’re offline: the list loads when you’re back online." (or that it tries again at the next start), without the advice to add days off by hand (`e.net`); the "tries again" line under the list hides while a message shows
- back online, a country still at `fetched` 0 is fetched (`holOnline` on `online` → `refreshHolidays`; audit D1-5-02)
- the window is every calendar year from a month back to 13 months ahead (`holYears`); `tests/setup.test.js`
- past holidays stay days off for good (`holPast`), also through "No public holidays" (`{country:'', list, skip, fetched:0}`); Settings lists only coming ones
- `tidy` keeps only holidays with a `YYYY-MM-DD` date and a cleaned name (`setStr`, 120 letters)
- a day off's name is at most `OFF_NAME_MAX` (40) letters (`offNameCut`); its chip wraps (`.fcht`); a past day off is refused, a range starting in the past starts today; other years' dates show the year (`yearDate`)
- holidays (`data-d`) and day-off × (`data-ds`) are read by one listener (`daysOffListen`); registers `occClear` (an occasion's ×, `data-day`)

### `setup.js`

- first-run setup (`#setup`, built by `setupEl()`): `setupStart()` opens it for an empty wardrobe with no recorded day and no `settings.setupDone`; with items `setupDone` is set in memory only (stored with the next settings change, avoiding a full sync)
- imports what it uses of weather.js, daysoff.js, kit.js (Home Screen step, tour, start row, sample, import), account.js and sync.js; kit.js imports `setupShown`, `setupFinish`, `setupSample`; account.js imports kit.js `kit`, `homeOpen` and setup.js `setupShown`, `setupConnDraw`
- steps `SETUP_STEPS` = `setupStepsNow()` from `SETUP_BASE` (welcome, week, wear, weather, connect, done, plus kit.js's Home Screen step after Welcome when needed), `SETUP_TITLES` (home a getter); `setupStep`, `setupGo`, `setupDraw`; Skip finishes at once
- steps store through the app's functions (`toggleDay`, `setUnits`, `setVestMode`, `setLocation`, `useMyLocation`, `findCity`); `setupSearch` uses `#cfg-city` and weather.js `cityFound`, `setupLocate` polls `settings.location`; an unfinished city search warns once on leaving (`setupCityOpen`, `cityWarned`)
- What you wear: `settings.dress` {jacket, tie} (`setupSetDress`, `setupDress`; missing = true; other keys kept), releasing locks (`clearLocks`); the vest row only with jackets and ties
- a new person who doesn't choose gets `vestMode='never'` (`setupFinish`, self-opened setup only) when the vest has no stamp (`setupVestChosen`: `setStampOf(settings,'vestMode')`); the stored default stays `auto`
- default workdays Sunday to Thursday (`settings.workdays` [0..4]): the owner's choice; the last step lists workdays Sunday first and asks for pants only with jackets on and no suit
- Connection: `setupConnected`, else an invite link field (`connectFromLink`); words from sync.js `backedUpWords`; not connected, Welcome (`#su-before`) and Connection say opening the link again brings the backup back; an ended invitation says so
- Welcome leaves `#su-before` out while a link is in the address or being checked (`setupLinkHere`); `setupConnDraw` redraws Welcome, Connection and All set when the link's check ends
- `setupFinish` stores `setupDone` (`saveUserSettings`) and the time zone's country with an empty list (`setupHolCountry`) before `setupHolidays` (`tzCountry`, `TZ_CC`) fetches; a country with no list is fetched again (daysoff.js `refreshHolidays`)
- "Run setup again" (`#setup-again`) → `setupOpen(true)`: Cancel instead of Skip (`setupCancel`) puts back `SETUP_UNDO` (workdays, blazer days, dress, vest, units, location) as at open (`setup.before`)
- a self-opened setup steps aside when items arrive or another tab opens (`setupYield`, nav.js `show()` via `page-shown`, and `setupToday`), except when connected at its own Connection step (`setup.joined`, `setup.busy`): then it goes to All set with the account's answers
- the page is inert while up (`setupInert`; z-index 980, under Settings); under `navigator.webdriver` it opens only with `SETUP_AUTO` (`setupAuto`)
- the step on screen is kept in `localStorage.setup_at` (`setupKeep`/`setupResume`: {k, again, before, vestSet}; removed by `setupClose`); a cut-off "Run setup again" reopens at start-up whatever `setupNo` says, or is dropped if it can't open then
- a tap at the closing tap's spot within `SETUP_TAP_MS` (350) is dropped (`setupTapGuard`, a capture listener on `document`); a double tap on Get started / Next / Back steps once (`setupGoDouble`); tests wait 400 ms between taps
- those guards and add.js `addCalm` time by `performance.now()`: by `Date.now()` a clock set back left the gear dead for hours (D1-6-03)
- Today's checklist (`setupToday`, rows `setupNeeds`): suit or blazer, shirt, tie, pants ("If no suit"), shoes; empty Wardrobe: `setupWardEmpty()` (`#wempty`)
- "Try a sample wardrobe" (`setupSample`) finishes the setup only once the sample is stored (kit-sample.js `kitSampleDone`); `setupOpen` closes a Home Screen sheet (kit.js `kitHomeClose`)
- the day rows and °C/°F are named groups; a step change is announced ("Step 3 of 7: …", `announce`) and focus stays on Next / Back
- data-act: `setupCancelTap`, `setupSkipTap`, `setupBackTap`, `setupNextTap` (passing the tap on for the double-tap guards), `setupDayTap` (`data-k`, `data-s`), `setupSwTap`, `setupVestPick`, `setupGeoTap`, `setupCityType`, `setupCityKey`, `setupFindTap`, `setupCityTap`, `setupUnitTap`, `setupLinkKey`, `setupConnectTap`, `setupAddTap`, `wemptyImportTap`, `wemptySampleTap`; none needs `actsFirst` (the capture guard holds a `data-act` click back)
- tests: `tests/setup.test.js`, `tests/kitsetup-taps.test.js` (real taps on setup, tour, import, sample, checklist)

### `shop.js`

- Insights starts with "What to buy" (`shopButton()`, `#shop-btn`), then the stats; the sheet: `#shop-sheet`/`#shop-backdrop`, `openShop`/`closeShop`/`renderShop`; Escape, backdrop, × or a tab change close it
- What to buy waits for enough wardrobe (`shopGate`, `SHOP_MIN`: 3 jackets, or 3 pants without jackets; 5 shirts; 4 ties when worn; 2 pairs of shoes, all in rotation): until then it says what to add (`openShop` returns)
- `analyzeWardrobe` and scorecard.js `rankWorker` use analysis-worker.js; if it can't start the work runs on the page (`onMain`, `rankW=false`)
- an unloadable module worker fires a plain `Event('error')` the page's listener never hears: both callers log it to `err_log` ("The background check (analysis-worker.js) didn’t start: it or a file it imports didn’t load") and call toast.js `loadFailed`; a throw at start is an `ErrorEvent` logged by the page
- sections: top picks (`shopGo`), one per category, occasions, hidden ideas; an idea folds to picture, name and first reason; open: reasons, `figureSvg` sample outfits, "Bought it", "Not for me"
- "Bought it" (`shopBought`) adds the piece on the way (`order`+`paused`, `arrives`) and rechecks; "Not for me" (`shopHide`) adds to `settings.shopSkip`; "Show again" uses `data-unhide`, read by one listener
- swipe down closes it (`shopSwipe`, installed once on open, `shopSwipeOn`): the header (`.shop-top-head`, grabber `shop-grab`) any time, content only at the top; past a quarter or a flick; `tests/shopswipe.test.js`
- the sheet starts 10px below the status bar so its grabber isn't in iOS's pull-down zone
- closing slides and fades (`visibility` after the transition; not `.on` = no pointer events); `renderShop` mid-swipe (`shopDrag`) waits for the finger (`shopStale`)
- summary words: "N color combinations", "N days with a warning"
- the result is kept (`meta` key `shop`: {sig, at, res}) while `shopSig` is unchanged and under a week old; sections stream in ({cat})
- `shopSig` signs items by what the planner reads (`shopPlanned`, `strip` less names, brand, notes, details, stamps) plus laundry days, dark shirts, jeans, holidays, days off (`offDays()`) and occasions from today; `|nojacket` / `|notie` last; `tests/shopstay.test.js`
- progress says time left after three checks with over 8 s left (`shopLeft`, `shopBusy.t0`)
- data-act taps (act.js), registered last: `shopOpenTap`, `shopCloseTap`, `shopAgainTap`, `shopGoTap`, `shopRecTap`, `shopFormTap`, `shopCancelTap`, `shopBoughtTap`, `shopHideTap`; key in `data-rec` (box keeps `data-key`)

### `stats.js`

- Insights (`#n-stats`, `openStats`/`renderStats`, `#stats`): nav.js `show('stats')` calls `statsShow` via `page-shown`; `buildStats()` counts days really worn (`wornDays()`) and the next six months planned (`plannedDays()`)
- it imports setup.js `setupNeeds`, shop.js `shopButton`, fav.js `favStatsCard`, cost.js `cpwStatsCard`, tag-request.js `tagStatsCard`, analysis.js `horizonKeys`, dress.js `dressWhyUnused`, kit.js `kitSampleLoad`
- `wornDays()` drops a planner warm-up day (a piece added over a day later) only when the app recorded it, not when `edited`/`worn`
- sections: 'Your scores', wear counts by type (folded), what costs points, color balance (an own color by its own name), pairings and rest, never-worn pieces with a reason, photo tagging
- 'Your scores' (`#st-trend`): the last `TREND_WEEKS` (8) worn weeks from `planStartDay`, each named by its first workday (`t.label`), plus averages and real mistakes
- six months are planned a week per idle slot (`statsPlan`, `STATS_SLICE` 7 days) from 4 s after start and on opening; `statsShow` waits with "Planning your next 6 months…" (`STATS_MONTHS` 6, `.st-wait`) unless `statsPlanned` (or `TEST_PLAN`)
- `plannedDays()` uses `statsDays` = `horizonKeys(today, SHOP_WEEKS)` so Insights and What to buy count the same days; `statsMonths` reaches its end
- a wardrobe that can't dress a day (`statsShort`) shows `#st-short` naming what's missing and no plan numbers
- pieces go by their own name exactly (`statName`, `statName1`, `statName2`); empty-wardrobe pages offer "Add your first item" and "Try a sample wardrobe" (`emptyAdd`)
- dress-code exclusions aren't "never worn" (`buildStats().unused`, `dressOut`); `tests/stats.test.js`
- `whyUnused`: jacket best outfits (`allOf`: `FIT_PANTS` (3) × `FIT_SHIRTS` (8) × ties; `withOf`), memoised (`fitMemo`, `fitMemoFor`, `fitSettingsSig`) until `cache`, item count or settings change; reasons: paused, on the way, away (with date), dress code; never "later than six months" for suiting pieces
- unfolding Wear counts fills only its rows (`statsToggle` → `statRowsHtml` from `statsLast`); `tests/planner-rules.test.js`
- 'Your scores' weeks are the user's work weeks from `weekStartDay()` (the first workday after the weekend; Sunday for Sun–Thu), this week last; not 7-day windows back from today (audit D1-5-04); pack.js imports `weekStartDay` too
- a Wear counts row not planned says why when it can: "at the cleaner’s" / "in the laundry" (+ "until" its date: `statAway`, audit D1-9-02), or shoes no belt matches "not planned: no belt goes with these" (`statNoBelt`; the owner, 2026-12-01: such shoes stay unplanned)
- `statsShort` is exported for pack.js
- data-act: `emptyAddTap`, `emptySampleTap`, `statsFold` (`data-act-toggle`), `statsDayTap` (`data-t`; month.js `openDay`)

### `fav.js`

- favorites (the owner's design "B · Wore pill"): by hand only; `settings.fav` {looks:[{j, sh, tie, at}], items:[id]}, merged entry by entry (`SET_SPLIT` 'fav'), cleaned by `favClean` (`ID_RE`)
- looks: `favLookFrom(o)`; planner-rules.js `favLookOf(o)`, `favKey`, `favLookKey`, `favLooks()`, `favItemSet()`, `isFavItem(id)`, `favRead`
- Today: a ♡ joined to the ✓ Wore pill (`favPillSeg`, from today.js `wornPill`) on today and past workdays not marked "Didn't"; a tap loves/un-loves the look (`favToggleLook`) with Undo; "This look last worn" shows ♥ (`favLastIcon`)
- the ⇄ picker's "Favorite looks" strip (`favStrip`) shows on a day not frozen once a favorite look's pieces are in rotation; a tap is history.js `wearFav(key)`: jacket, shirt, tie become `rec.force`, the rest rechosen, `rec.kind` for the other kind, skips/lock/pieces off cleared, `unlockClash`, Undo
- pieces: `favItemRow`, `favMark`, Wardrobe chip `favChip` (`favWard` written only by `favChipTap`/`favOff`)
- Insights `favStatsCard`; Why text `favWhy` (`FAV_RESTED` 10 days; scorecard.js `whyText`)
- `--fav`/`--favbg` on the favorites' own classes, not `:root`
- data-act: `favLookTap`, `favWearTap`, `favItemTap`, `favChipTap`; `tests/favorites.test.js`, `tests/favplan.test.js`

### `scorecard.js`

- holds the score card: dials, the rank worker, Why, swaps, the week's variety, the reroll row (`scoreCard`, `toggleScore`, `scoreOpen`, `dialsFor`, `dialHtml`, `rankFor`, `rankFill`)
- handlers: `scoreTap` (the card's head and its open panel), `scoreSwapsTap` (stops the tap), `scoreFixTap` (`data-slot`, `data-id`: stops the tap, then wears the piece)
#### Dials
- five dials (the owner's design): Harmony, Texture, Freshness, Variety, Occasion, 0-100, a ring with the number inside, in a `#sbox` fold box; no rank tile or badge; green at 80+, amber at 60+, red below (`dialTone`; `--sc-good`, `--sc-ok`, `--sc-low`, `--sc-bad`, `--sc-fill`)
- dials because one checklist score sat at 99-100 (the planner optimizes the same `rateOutfit` checks); `rateOutfit` stays for rules, planner, picker and Insights' average (an open question for the owner)
- a broken rule rings its dial red with "!" (`DIAL_OF_CHECK` in planner-dials.js: belt, shoes, patent, season, missing piece → Occasion; colors, shirt, tie, pants, socks → Harmony; patterns → Texture); a dial at 0 draws no arc (a lone red dot read as a broken rule); `tests/takeoff.test.js` (`sepnotes`)
- kept per day, outfit and plan (`dialMemo.c===cache`); Variety reads the PAIR_DAYS (10) workdays before (month.js `recentWork`, not-worn days left out); Freshness each type's cycle (`dialCycle`: pieces in rotation × 7 / the days a week that wear the type)
- the folded card is 76px plus border at any width (dial names `clamp(9px, 2.9vw, 10.5px)`); `tests/scoredials.test.js`
#### Unfolded
- rank line (`#srank`, "457th best of 507 outfits today · Top 91%"; no Top % with a broken rule), rules line (`.srules`, `failText`), Why (`#swhy`, `whyText`), swaps (`#sswaps`), "Why each dial" (`.sdl`), the week's variety, the Weather line (`wxLine`), the rules list (`.srl`, `DIAL_RULES`)
- Why: a broken rule and the swap that mends it; "Picked because the X had rested N days" when the outfit isn't the best look and Freshness ≥ 75; else the strongest dial's reason and, under 70, the weakest's
- the rest Why of a never-worn piece reads "Picked because the X hasn’t been worn yet." (`most.new`)
- the rank comes from analysis-worker.js (`rankFor` posts the day's pools by id, `rankWorker` keeps one worker, `rankMemo` per outfit and plan); the dials show at once and `rankFill` fills rank, Why and swaps when the answer comes (`#sbox.ranked`, `data-rk`); no Worker: a timeout
- the rank's pools (`rankPools`): each slot's pieces of the day's kind in rotation, no hand-pick pieces; `tests/advicefresh.test.js`
- swaps are rows "+N places · 7th best" (`.sfixbtn`, 48px) worn through `applyFix` → `pickItem`; with a broken rule "Fix it: …" (`.fix`); none on past, worn or unpickable days
- "This week's variety" (`weekVariety`, from `weekFirst`): Colors spread, No pairing repeats (100 less 30 a day repeating shirt color and tie within PAIR_DAYS), Suits spread (100 less 30 a jacket again); then "Weeks this month" (`.sweeks`); `weekMemo`
- parts slide in and bars fill (`mcIn`, `barIn`); folding lifts `#spanel .sli` and the swap rows (ui.js `boxFold`); no piece card under the score
#### Another outfit (the owner's placement B)
- the swaps' first row (`rerollHtml`, `.rrwrap` > `.rrrow` > `.rrbtn`, a dashed accent outline, ↻, "A whole new outfit"); after a tap "Another" and "(n+1) / n tried" with "Back to plan" (`.rrback`); drawn before the rank, and `rankFill` keeps the node when it reads the same (`data-s`)
- tap (`rerollTap`) = history.js `rerollWear(false)`; held `RR_HOLD` (500 ms) within `RR_SLOP` (10 px) = `rerollWear(true)` (`rerollDown` on `data-act-pointerdown`, the row fills meanwhile); the click after the lift is dropped (`rrHeld`, 3 s); `.rrbtn` has `-webkit-touch-callout:none`, `touch-action:manipulation`
- keyboard path: with own picks a line says "Keeps your picks · Replace them too" (`.rrhint`, `.rrall`, `rerollAllTap`); `tests/reroll.test.js` (`RR_SHOTS=<dir>` saves screenshots)

### `today-photofold.js`

- a photo opens and shuts like the boxes (`picOpen`/`picShut`, `.pfast`, `picBelow` by position, `picCards`), with the days' bounce and dip; `el._pa` holds its animations (`picStop`); decoded first (`picOpenReady`, ≤300 ms); opening a row shuts another at once (`picSnap`) keeping the row under the finger; `tests/folds.test.js`

### `today-picture.js`

- holds the swatch makers (`ovlPiece`, `ovlSuitPng`, `ovlHbShirt`, `ovlCuSuit`), double-tap zoom (`zoom`, `toggleZoom`, `applyZoom`: 2.5x on the spot, kept across redraws of the day, a drag pans) and a swatch up close (`swOpen`, `swApply`, `swTap`, `swClose`); `#mannequin-container` has `touch-action:manipulation`
#### Swatch makers
- source (`ovlPiece`, the owner's pick): a tie, or a plain or fine-woven suit or blazer with a precision swatch (`item.swatch`, `swSrc` 'tex'), shows that close-up (`ovlCloseup`); a band or motif reading or a stripe, check or motif pattern is drawn (`ovlDrawn`): a close-up hid patterns at 64px
- `ovlItem`: jacket or shirt stripes in Claude's colors (`patternSpec.across`), each at least `OVL_LINE` (0.1) of a repeat; `ovlSvg`: a tie's pattern at half size
- patterned jackets and those without a close-up are painted (`ovlSuitPng`): 260px PNG (`OVL_PX`), bands two repeats across, windowpane lines at least `OVL_CROSS` (.06) at `OVL_CROSS_A` (.75), grain (`ovlGrain`: twill, herringbone, linen, corduroy, seersucker, velvet, else plain) at `OVL_GRAIN` (2.2); cached (`OVL_SUITS`)
- a twill suit or blazer shows the painter's 256px block (`ovlCuSuit`, `asmCuTile`, `OVL_CU`; the owner's ask) where the painter takes it (`asmCmRoute` 'twill' and `asmCuWants`), else `ovlSuitOld`; `tests/twillswatch.test.js`
- a shirt is always drawn (the owner's pick); a figured weave via `ovlWeave` → draw-tex.js `texTileSmooth` (the owner's "Smooth + thread grain")
- a herringbone shirt uses the painter's cloth (`ovlHbShirt`: `asmCmTile`, every other column lighter, `OVL_HB_PAIRS` 5, `OVL_HB_PX` 512px; the owner's pick "D"), made async per look with a plain patch meanwhile (`data-hb`); `tests/hbswatch.test.js`
- placeholder ids come from counters (`ovlHbN`, `ovlCuN`), never the cache size; `tests/asmrelease.test.js`
#### A swatch up close (the owner's pick)
- tapping a swatch (`.ovsw`, `swTap`) shows it large top left (`.swlens`, 46%, no name), hides ✕ and ✓, zooms `SW_Z` (2.3) and moves the piece to `SW_AT` (70% across, 40% down), ringed (`.swring`); spots per master in `SW_SPOT` (`swKind`, `asmCmUse`)
- another swatch switches; the same one, a picture tap, double-tap zoom or another day close it (`swClose`, today.js `foldAll`); a redraw keeps it (`swApply` after `applyZoom`)
- while open, the small swatches stay 64px if room allows, else shrink and move just enough (the owner's ask): `.fig.photo` size container, `min(64px, max(36px, 18cqw - 16.7px))`, offset kept while `54cqw - 232px` allows; the open one's outline 1.5px white at 70% (the owner's pick)
- the frame is `overflow:clip` and `swApply` resets its scroll; `tests/swatchzoom.test.js`

### `pack.js`

- the packing list (`#pack-btn` in Settings, `packOpenTap`; the owner took the month's link out): `#pack`, shown via `packShow(t)` (`page-shown`), `openPack`/`renderPack`
- the trip (`packTrip()`, `localStorage.pack_trip` {a, b, j, s}: dates YYYY-MM-DD, max jackets and shoes, 0 = none) defaults to the next work week (`packDefault`, stats.js `weekStartDay`); a past trip yields to the default; at most `PACK_MAX` (31) days (`packSetDate`)
- `packDays(t, plan)`: each day's outfit from `planMonth` (`o` null on days off), drawn with `stackSVG`, `shortTop`/`shortRest`
- `packList(days, wear)` → {groups, worn, counts, total}: distinct pieces with days (`n`) in `TYPES` order (`PACK_TITLE`); a suit counts once; one belt per shoe color (`leatherGroup`); missing items are lines `x-belt-<group>`, `x-links`, `x-coat`
- `packCount` (`PACK_COUNTED`, `PACK_NOUN`); ticks and wear per trip in `localStorage.pack_marks` (newest `PACK_TRIPS` 8; `packMark`/`packSetMark`, `packTick`, `packWear`); `packWearDay` marks the first day's outfit (`packWornIds`)
- pack lighter (`packLight(t, base)`, memoised on `cache`): replans the trip on copied records (`packPlanOf(recs, end)`, like today.js `planWith`) with `packLightRecs(days, AJ, AS)` ruling out disallowed jackets/shoes (`rec.skip`), `rec.kind` switching when needed; hand picks and worn days first (`packTally`)
- up to `PACK_TRIES` (3) × 3 sets (`packSets`); `packRate`: scores, −50 hard check, −1000 incomplete (`packComplete`: no jacket needed per `needsJacket` is complete), −3000 per piece over
- nothing saves until "Keep this plan" (`packLock` → `packLockDays`: `rec.lock = lockIds(o)` and `rec.trip` on every live day); `packSaved`, `packLockState`; trip days survive `clearLocks()` and `replanFuture(true)`; `replanFuture()` and `packRelease` release them
- pieces not back by the first day (`packLate`) are left out (`packLateRecs`), said in `#pk-late`
- `packText(t, days, list)`; `packCopy` (clipboard, textarea fallback); `packShare` only with `navigator.share`
- data-act: `packOpenTap`, `packBackTap`, `packDatePick`, `packCapPick` (`data-which`), `packKeepTap`, `packNoCapTap`, `packTickPick`, `packWearTap` (`data-ix` into `packLines`, `data-on`), `packWearDayTap`, `packCopyTap`, `packShareTap`, `packReleaseTap`
- a wardrobe that can't dress a day (stats.js `statsShort`) shows `#pk-short` "Not a full outfit yet" naming what's missing, with no outfits, list or Keep (audit D1-9-01)
- `tests/pack.test.js`; `PACK_SHOTS=<folder>` screenshots

### `calendar.js`

- calendar import (the owner's ask: share a calendar subscription link once and the app sets up occasion days, trips and days off); `tests/calendar.test.js`, made-up fixtures only
- Settings → Calendar (`#sc-calendar`, `SET_CATS` 'calendar', for everyone): `renderCalUI` (from `renderSettingsExtras`) into `#cal-box`; summary `calSummary`
- not connected: `#cal-link` (webcal:// or https://) and Connect (`calConnect`: saved only when the server read it; off without a server connection)
- connected: the link masked to its host (`calMask`; never shown whole again), `calStatus`, Read now (`calRefresh`), Disconnect (`calDisconnect`, asks; days already set stay)
- `settings.calendar` {url, at} (synced; core.js `SET_CLEAN` keeps webcal/https up to 2048 characters); `settings.calSeen` {id: 'k'|'x'} merged entry by entry (`SET_SPLIT` 'obj')
- `localStorage.cal_last` {t, url (masked host), from, to, events, err, whole} is this phone's only (in `ABOUT_KEYS`), never the link
- read by itself at start-up (`whenPulled`) and on `visibilitychange` at most every `CAL_EVERY` (3 h) (`calAuto` → `calSync`)
#### Rules and applying
- `CAL_RULES` (first match wins): funeral/memorial, wedding/nikah, formal words → formal day, casual Friday/dress down → casual day, PTO/leave/vacation/OOO/day off (all-day only) → days off, trip/travel/flight/conference… → a trip when 2+ days or a flight
- a 2+ day event in another city than the weather location (`calHome`) is a trip; an outbound flight and the next within 21 days are one trip (`calFound`)
- the review list (`#cal-review`): ✓ (`calKeep`), ✕ (`calDismiss`), Undo (`calUndoSeen`: what was set stays)
- an occasion only on a workday (`calPlan`); a workday off gives its reason (`calOffWhy`: holiday name, or "your day off", which wins as in `offDays`)
- ✓ uses the app's functions: `setOccasion(occ, key(d))` per workday (at most 7), daysoff.js `dayOffAdd(from, to, title)`, pack.js `packSetTrip(a, b)` with a toast and Open
- Today's banner (`calBanner(sel)` in `renderToday`): "N new calendar events" with Review, or "Trip: <title> · Packing list"; nothing applies by itself
- the walkthrough (`calGuide('icloud'|'google'|'outlook')`, `CAL_GUIDES`): kit.js cards with drawn mock screens (`calScreen`; no screenshots of other companies' apps); `CAL_SHOTS=<folder> node tests/run.js calendar` saves them
#### Reading the feed
- the phone parses, the server only relays (the owner's design: parsing on the server exceeds the free plan's 10 ms CPU): `calFeed` → `POST /calendar/feed` (worker/calendar.js), parsed by cal-worker.js with calparse.js (the parser POST /calendar uses)
- all events of the 60-day window (`calWin()`) are kept, whatever the feed's size
- cal-worker.js is a module worker (`calWorker`) fed in pieces (`begin`, `part`, `read`); without Worker the page parses (`calHere`); a failed Worker read is refetched and parsed on the page
- the worker keeps the last copy in Cache Storage `dw-keep-cal` (keyed by a hash of the link; `etag`, `lm`, `tk` in its headers); 204 = unchanged; Disconnect sends {op:'forget'}
- a host with no ETag/Last-Modified sets whole in `cal_last` and is read at most every `CAL_EVERY_WHOLE` (12 h)
- a failed read uses the kept copy (`calKept`); a server without the relay (404/405) is asked via POST /calendar (`calFetch`)
- privacy line: "The server fetches the calendar when the app asks and keeps nothing; this phone reads it and uses only dates, titles and places."
- data-act: `calConnectTap`, `calReadTap`, `calOffTap`, `calGuideTap` (`data-g`), `calKeepTap` / `calDismissTap` / `calUndoTap` (the event's id in `data-id`, escaped with `esc`) and Today's `calReviewTap` / `calPackTap`
- `tests/calfeed.test.js` (feeds from `tests/calfeeds.js`; parser vs `tests/fixtures/calendar/main-calendar.js`); `tests/replay/scripts/CR-6-20.js` (port 9230) compares old and new app

### `uniform.js`

- the Uniform button (the owner's option A); today.js imports `uniBtn`, `piecesBox` wraps it in `.plegrow`
- `#unib` (38 px, 44 px tap), `UNI_ICON`, `uniOn`, tip `uniPress`; shows per `uniDay` (not formal days, weddings, funerals, or no-jacket days)
- `uniSet`: the blouse (OCP first), camouflage pants (core.js `camoPants`; OCP, cargo first), a T-shirt, combat boots; T-shirt, pants, boots, belt, socks and watch from the last day the blouse was worn (`uniLast`); else coyote/tan T-shirt, coyote boots, belt and socks nearest the boots' color, the day's watch
- `uniWear`: `rec.force` = the uniform plus the day's cufflinks, never a coat; `skip`, `lock`, `off`, `kind` dropped; `notAhead`, `unlockClash`; toast "Wearing your uniform today." with Undo (8 s)
- no coat with the uniform (the owner, 2026-12-02: "if I'm in uniform it won't add or suggest an overcoat"): core.js `uniWorn(o)` (the blouse with camouflage pants), however the uniform got there (the button, a hand pick, a favorite); planner.js `outfit()` passes `uni` to `chooseAccessories`, so no coat is chosen (a forced or locked one included) and `outfitNotes` asks for none; `frozenOutfit` drops a coat recorded with it; `rateWeather` doesn't mark it down; Pack's `x-coat` line and Today's Coat row skip it; a record from before that forces a coat with the uniform keeps the coat's id, ignored while the uniform is on; "Back to plan" (`uniPrev`) brings the day's coat back; `tests/uniform.test.js`, `tests/uniformsync.test.js`, `tests/replay/scripts/CR-7-01.js`
- a uniform day never takes a coat master (asm-cm-job.js `asmCoatKind` routes on `o.coat`, which the planner leaves null with the uniform, an old record forcing a coat included); `tests/uniform.test.js`
- `rec.uniPrev` (the day's record without `date`, `updated`, `fs`, `lockOnly`, `base`) is saved back by "Back to plan" and Undo (`uniRestore`), exactly as it was; no `uniPrev` (picked by hand) goes back to the plan; merged as one value (`dayFlat`), kept by `cleanDay`, dropped by `resetDay`/`setOccasion`; no planner reads it
- without the pieces (a tester) it asks (`askConfirm`, "Add a uniform to your wardrobe?") and adds the missing ones (`uniMissing`: OCP blouse, OCP cargo pants, coyote T-shirt, coyote combat boots, and a coyote canvas belt / coyote socks only if none suit) with kit.js `kitItem`/`kitStore`; Undo removes them (`kitDelMany`); they carry `uniAdded` (itemsheet.js `.ivuni` note); owned pieces out of rotation get a toast, never an offer
- testers' blouses are drawn, not painted (asm-ocp.js PERSONAL)
- data-act: `uniTap`, `uniPress`; `tests/uniform.test.js`, `tests/uniformsync.test.js`

### `today.js`

- Today is five files: today-plan.js, today.js, today-photofold.js, today-picture.js, today-gestures.js
- today.js holds `recordRun`, `planSnapCheck`, `wxPreload`, the pieces list (`slots`, `toggleRow`, `setOff`, `restWarn`, `piecesBox`, `toggleList`, `foldListTap`), the figure and tiles (`figureStage`, `pickPiece`, `swatchStack`, `wornBar`, `wornPill`, `toggleWorn`, `wxFit`, `wxMissing`), a new day (`newDayCheck`, `keepHome`, `goToday`), `renderToday`, `todaySay`, `foldAll`, `stepDay`, `planWith`
- handlers: `dayStepTap` (‹ ›, `data-n`), `wornTap`, `wxSetTap` and `wxRetryTap` (the weather links: they call, then `ev.preventDefault()`), `listTap` (the pieces box's head), `listFoldTap` (`foldListTap(ev)`), `rowTap` (`data-s`), `pickTap` (`data-s`), `offTap` (`data-slot`, `data-on`), `vestTap` (`data-on`), `addOneTap` (`data-type`), `tileTap` (`data-s`), `belowPicTap`, `swatchTap` (`data-s`), `figLoad` (the picture's `data-act-load`), `todayTabTap`
- `offTap` keeps its slot in `data-slot`, not `data-s`: with `data-s` the keyboard's focus would jump from − to the "Taken off" row's + after the redraw; a tile under the figure is found again by its `data-s` (`pickPiece`)
- Today's divs that take a tap (`rowTap`, `belowPicTap`, `listFoldTap`, scorecard.js `scoreTap` on the panel, `scoreSwapsTap`): `renderToday` calls `actTaps($('#today'))` right after writing the page, inside `keepFocus`'s draw; scorecard.js relies on that call
#### Layout
- the score, pieces and month cards share one size (76px folded, a 112px picture slot); Today is spaced by `--gap` (12px); tiles show a short 4:3 picture
- two columns only from 600px wide in landscape; upright it stacks, the picture (`.fig`) full width from 600px, at most 390px below; `tests/run.js`
- the date is "Thu, November 12" below 360px (`.dlong`/`.dshort`); the date heading's `aria-label` is the date alone
- with a wardrobe that can't dress a day, setup.js `setupToday` ("Get your first outfit") leads the stage; while month.js `wardShort()` holds, no score card, "last worn" or outfit count
- `todaySay` speaks another day or "Now: …" through `#sr-live` after each render, nothing on the first or unchanged drawing
- `foldAll` quiets the folds' scrolling through ui.js `setFoldQuiet`
#### Days
- `goToday()` from the Today tab; no "↩ Today" button (the owner's decision)
- a new calendar day (`newDayCheck`: visibilitychange or a minute timer) moves Today to `homeDay()` when it showed the old home day or a past day; a coming day stays; a Settings change moving the home day moves Today when Settings closes (`keepHome`); `tests/stats.test.js`
- a day before the wardrobe (`preWardrobe`): "No outfit: your wardrobe starts on …" (`#prewd`); a deleted piece on a past day: `goneNote` (`.gonenote`)
#### The picture
- no share button on the picture (the owner: "the user can just send a screenshot")
- "Drawing only" (`picsDrawn()`): always the traced mannequin on its office background (photos.js `renderFor` gives null), no swatches; `tests/drawnonly.test.js`
- cloth swatches bottom left (`swatchStack`, the owner's pick): jacket, shirt, tie top to bottom, worn pieces only, no rim or names, above ✕ (`.up`), hidden while zoomed, pictures only; 64px, radius 13px, 9px apart, shadow `0 2px 7px rgba(0,0,0,.28)`; they don't step up on today and past days (`swatchStack(o,false)`); `tests/todayswatch.test.js`
#### Weather and Worn
- no forecast within 16 days: "No forecast yet: tap to try again" (`wxMissing`, `.wxretry` → `loadWeather(true)`)
- `wxFit()` (after each render and from a ResizeObserver on `#today`) adds `.wxwrap` when weather or "Set location" would be cut, putting the pill under the text; "Set location" (`.wxl`, `.wxlk`) is padded to ~46 px tap height; the pill has `z-index:2`
- `wxPreload()` reads the kept forecast (`wx`, under 3 h) and climate (`wx_norm`) before the first drawing; weather.js `loadWeather` leaves the plan alone when the forecast is unchanged
- the Worn pill sits at the right of the weather line on today and past workdays (`wornPill`/`toggleWorn`, history.js `setWorn`; the owner's design): worn unless marked, "✓ Wore" with nothing recorded; a tap records `worn:false` ("✕ Didn't"), again clears it (never `worn:true`, which would freeze today); no pill on future days; `tests/today.test.js`
- `.wx.haspill`: a three-column grid with sides of `--wp` (68 px, 58 px under 360 px); "Set location" replaces the long text beside the pill
- no Worn pill while the wardrobe can't dress a day (month.js `wardShort()`)
- the pill is named "Wore this outfit" with `aria-pressed`; toasts "Marked as not worn: …" / "Marked as worn."
- the picture's "This look last worn …" (`wornBar`) is the jacket, shirt color and tie together (photos.js `lastWorn`)
#### The pieces list
- the folded pieces box (`piecesBox`, month.js `piecesLine`): a named jacket, trousers, shirt or tie by its name as typed (core.js `itemName`), the rest by color, escaped (`esc`); `tests/pieces.test.js`
- folded in `#ibox` (rows unfold into photos, `toggleRow`); a below-the-waist tile opens its photo in `#bbox` (`pickPiece`/`belowOpen`)
- `slots` omits Suit/Blazer and Tie / Tie clip rows the outfit lacks and the day doesn't need (`needsJacket`, `needsTie`), except while correcting a past day; a vest day has no tie clip row; the vest row (`vestRow`) is hidden on a day with no tie (`tests/takeoff.test.js`)
- rows show the drawn swatch even with a close-up (`swatchSVG(i,true)`), 40px squares (`#today .row .dot`)
- tapping an open photo, the open score breakdown, or the open list off its buttons folds it (`foldListTap`); a box folded with its top off screen scrolls back (ui.js `keepInView`)
- − beside the jacket and tie (`offBtn`, today and coming days) calls `setOff(slot, true)`: pins the rest (`force`, `kind`), sets `rec.off`; the row says "Taken off" with + (`offRow`, `setOff(slot, false)`); the suit's trousers row has no ⇄
- a casual jacket taken off is named by type on its "Taken off" row (`offTop`); a casual top hides the Tie and Tie clip rows (core.js `needsTie`)
- the Pocket square row (`pocketRow`, `pocketNone`): only with a jacket on and a square owned (or worn/taken off that day); ⇄ and − (`setOff('pocket')`); none planned: "Not today" with +
- the uniform blouse's Sleeves row (`rollRow`, `setRoll`: "Down"/"Rolled up" with ↑/↓, per day `rec.roll`, cleared by Reset day and an occasion; drawn rolled `rolledOf`) is off: `BLOUSE_ROLL_ON` false hides it and `setRoll` won't roll up; a rolled day can roll back
- `restWarn` (a jacket worn under `COOL` (3) days ago) says "Add more suits/blazers" only when fewer than `COOL` of that kind are in rotation; on a day the owner chose it, "You wore this suit N days ago too."
- a missing piece's row offers "Add one" (`.addone` → `openAdd(type)`, `addForSlot`); `ADD_HINT` "Add one with the + in the Wardrobe"
- the open pieces list ends with a legend for ⇄ and − (`.plegend`, `aria-hidden`)

### `month.js`

- handlers: `monthTap` (box head and "Fold away"), `dayCellTap` (`data-t`); `monthPlan` is a function, never read at load
- folded into `#mbox`; the open month has a `.foldbar` ("Fold away"), no arrows, hint or legend
- a sideways swipe in `#mpanel-in` (`st.month`) or mouse drag changes month, not day (`monthDrag`/`monthRelease`, `monthStep(n, from)`, `#mswipe`)
- unfold/fold without animating height (`monthUnfold`/`monthFold`, `.mfast`, ui.js `foldEdge`, the Reset card slides); folding scrolls first and sets `.mshut`; `monthStop` finishes an interrupted fold
- days filled in while idle (`monthFillSoon`, `monthFill`, `data-fill`); folded `#mpanel-in` is `inert`
- days drop in with a bounce (`mcDrop`, 12 ms apart, `.mdrop` only during an unfold, `monthDrop`) and lift out last-first on fold (`.mlift`, `mcLift`, `MONTH_LIFT` 8 ms, 280 ms each); `tests/month.test.js`
- `picfold`, `boxfold`, `monthunfold` also run on WebKit (`npm run test:webkit`), without the layout count

#### Days and cells
- `homeDay()`: today if a workday, else `nextWorkday`; `nextWorkday(d, dir)` is the one rule, up to `NEXT_CAP` (400) days, null with no workdays; `tests/todayedges.test.js`
- `dayOnly(d)`: a date's calendar day at midnight
- a past "✕ Didn't" day is a `skip` cell (`.mc.skip`); a past workday without outfit is `past`
- a patterned shirt is named by colors and pattern (`shirtWords`, in `piecesLine`, `shortRest`); a no-jacket day by its trousers (`shortTop`)
- selected day has `aria-current="date"`; week letters are `aria-hidden`
- marks (`dayMarks`, `cache.marks`): a shirt color and tie repeated within PAIR_DAYS (planner-dials.js `pairSeen`) get a 2px gold border (`--rep`, `stackSVG(o, cls, rep)`, `.strep`); a broken rule rings the day red (`.mc.bad`; five-day strip `.mli.bad`); not-worn days have none
- today's ring is ink (`var(--ink)`), not gold (owner: gold only ever means a repeat)

### `missed.js`

- handlers: `missNoTap`, `missPickTap`, `missOneTap` (`data-day`), `missOkTap`
- past workdays recorded because the app wasn't opened (after `firstReal`) are told once in a toast with "I didn't wear them" (`missedNote`/`missedTell`/`missedNotWorn`), only when the card isn't on screen; `tests/planner-rules.test.js`
- card under the month on the home day (`missedCard`/`missedOpen`, `#missbox`): `rec.auto` days of the last `MISSED_KEEP` (30), worn, uncorrected; "Keep as worn" hides them on this phone (localStorage `missed_ok`); `missedPut` adds it without redrawing Today
- shown on ≤`MISSED_DAYS` (3) days for the same missed days (`missedSeen`, localStorage `missed_seen`)
- with two or more days, "Choose days" (`missedPickToggle`, `missedPick`, `.missone`, `missedOne(k)`) marks one not worn

### `history.js`

- holds recording and correcting days (`recordDays`, `togglePastEdit`/`correctPast`), Suggest another (`swapSlot`), the picker (`openPicker`/`pickItem`/`closePicker`), occasions (`setOccasion`), Reset (`resetDay`, `resetCard`), the vest, `dropLearn`, Start the plan over (`replanFuture`), the plan rules check, `dayActions`, the reroll's record side, `whenPulled`; writes `swapMsg`, `picker`, `pastEdit`
- odd vests on Today: the Vest row's ⇄ (`pickTap` `data-s="vest"`, only on a vest day with choices) opens `vestPicker` (matching vest first, then `vestChoices(o)`: `oddVests` of suits in rotation that day); `pickItem('vest', id)` -> `setOddVest` (`rec.vest` true, `rec.vestOf`; the suit's own id clears it); `setVest(false)`, Reset and an occasion drop `rec.vestOf`; moving an outfit carries it
- the suit's item sheet lists "Vests that also work" under Details (itemsheet.js `oddVestList`)
- handlers: `pickItTap` (`data-slot`, `data-id`; empty `data-id` = "None: I didn't wear one"), `pickCloseTap`, `pickNextTap`, `resetTap`, `pastEditTap`
- a top-level `let` is assigned only in its own file; others call its setter (`tests/globals.test.js`)
- `whenPulled(f)`: `f` after the load event and first pull (sync.js `afterPull`)

#### Recording and correcting
- `recordDays` puts missed days (after missed.js `firstReal`) into `dayRecs` synchronously, saves after an `await null`, and runs before `renderToday` draws, so they count; days recorded only before `trueToday()`
- a past day whose record has no pieces (`ids`) is recorded with what it has, becoming history; `tests/weeklock.test.js`
- a pick on a worn day (`o.frozen`) corrects it to what was really worn (`correctPast`: `edited`, `worn:true`, real ids; calls `unlockClash(k, true)`), saying "Corrected."; `tests/planner-rules.test.js`

#### Picker and Suggest another
- ⇄ opens the picker (`openPicker`: every item for the slot, best first by `fitOf`); "Suggest another" is the cycling `swapSlot`, never landing on a real mistake while an unshown clean piece exists (pickscore.js `suggestClean`)
- on the tie, Suggest another also avoids a tie worn on the three workdays before while an unshown clean tie wasn't (`tieAgain`, audit D1-5-03)
- "Casual · pick by hand" (pickscore.js `handPool`, `handGroup`, `.pick-hand`): casual tops for the shirt, cardigan and chore jacket for the jacket, cargo pants for pants; unscored, never in Suggest another; a pick is `force[slot]`; row named by type (`slotLabel`); `tests/handpick.test.js`
- "Choose shoes" for plural words (`pluralWord`: shoes, pants, socks, cufflinks)
- a pocket square pick puts a taken-off square back (pickscore.js `pocketOn`)
- swaps, picks and corrections teach the planner nothing (owner's decision); picks and swaps show no message

#### Reset, occasions, day off
- Reset is its own card under the month (`resetCard`, `#rbox`, "↺ Reset") on a day the user changed; `resetDay` also drops `rec.kind` (pinned by a jacket taken off or a moved outfit); `tests/todayedges.test.js`
- an occasion clears the day's `kind` and `rec.off` (`setOccasion`; Calendar ✓ uses it), else a funeral or wedding stayed a blazer day; `tests/takeoff.test.js` (`offpins`)
- on the home day when today is a holiday or own day off, `dayActions` says "Today is National Day, a day off. This is Sunday's outfit." (`#offtoday`)

#### Re-planning
- Schedule → "Start the plan over" (`replanButton`, `#replan-btn`, `replanFuture()`; owner: "completely redo the plan, throwing out my locks and changes"), for everyone, asks first: today and later unworn days lose locks and changes (`dayChanged`: swaps, picks, vest, pieces taken off, suit or blazer); occasions, days off, worn days, the past stay
- its question says today's outfit may change though it shows ✓ Wore (owner kept "today too")
- a new `PLAN_RULES` (planner-rules.js) calls `replanFuture(true)`: only `rec.lock` after today and the app's recorded pieces (`rec.auto`) go; the owner's picks (force, skip, vest, `kind`, `off`) stay; toast "Your own picks were kept"; `tests/weeklock.test.js`
- the plan rules number is per phone: localStorage and meta `plan_rules` (`PLAN_RULES_KEY`, never synced; `planRulesNote` writes both); the database is read only when there's something to re-plan; `planRulesCheck` reads `settings.planRules` only when the phone has no number and never writes it; tests set `planRulesNote(n)`

#### Another outfit (reroll), record side
- shown (`rerollOk`) on today and coming changeable workdays (`canPick`), not formal days, weddings, funerals, uniform days (a blouse) or kept trips (`rec.trip`)
- `rerollWear`: the shown look joins `rec.reroll`; the record before the first tap is kept in `rec.rerollPrev`; lock and skips go; the owner's picks (`ownPicks`), `rec.off`, vest and occasion stay; `kind` stays only with a picked or removed jacket; then `notAhead`, `unlockClash`; toast "New outfit for today." with Undo (8 s), never the rank
- `rerollWear(true)` (long press) drops picks too: "New outfit for today, your picks replaced."
- "Back to plan" (`rerollBack`) restores `rec.rerollPrev`, then `unlockClash`; toast "Back to the planned outfit." with Undo; every Undo also runs `unlockClash`
- the owner's own picks are `rec.own` (`{slot: id}`), written by `pickItem` and `wearFav` via `ownSet`, counted only while `rec.force` pins the same piece (`ownPicks`); a pick also pins every other shown piece in `force`, not his choices
- `rec.reroll`, `rec.rerollPrev`, `rec.own` are plain day fields (merge.js `dayFlat`, core.js `cleanDay`, the worker's `dayWrong`); Reset, an occasion and Start the plan over drop them (`rerollDrop`); `dayChanged` counts `rec.reroll`; `moveRecs` leaves them on neither day

### `remind.js`

- registers `remindSwTap`, `careRemSwTap`, `remindTimePick` (`data-act-change`); a switch's handler reads its own `aria-checked`; `remindSwTap` calls `remindOn()` with no argument (else act.js's element is taken for a time)
- morning reminder: `#remind-box` (`.conn-only`), `remindOn`/`remindOff`, `remindTime`, `localStorage.remind`; drawn by `renderRemindUI` from `renderSettingsExtras`
- on: asks permission, subscribes, posts time, zone and coming workdays; iPhone Safari first asks to add to the Home Screen (Web Push only there, iOS 16.4+)
- `remindLines` (next 14 workdays, month.js `piecesLine`) kept by `remindKeep` in `dw-keep-remind` as remind.json for sw.js; `remindSoon` (served `remind-soon`, also from start.js `onSyncedData`) tells the server only on a change or once a day (`remind_sent`)
- going to the background writes the lines at once (`remindHidden`): iOS suspends pages within seconds
- subscription checked ~twice a day (`GET /push?endpoint=`, `REMIND_CHECK_MS` 12 h), resent if the server lost it; otherwise no KV write
- subscription gone: both reminders switch off with "Reminders stopped on this phone…" (`remindLost`); `tests/remind.test.js`
- sw.js `push` shows "Today’s outfit"; `notificationclick` opens the app; keep the title UTF-8
- in the iOS app (`remindLocal()`: core.js `nativePlugin('LocalNotifications')`; App Store run N5) no Web Push and no server: `remindKeep` schedules the kept lines as local notifications instead of writing Cache Storage (`localSchedule`: pending canceled, then the new ones; none = all canceled)
- `localNotes(lines, care, time, now)`: one a date of either kind within `REMIND_DAYS` (14) from today, at the chosen time, id = YYYYMMDD as a number, worded as sw.js's push ("Due for cleaning" alone, else "Today’s outfit" with the care line under); a time already gone is left out
- in the app: a switch turned on asks permission (`localAllow`; refused: stays off, "Notifications are off for this app…"); `remindRefresh` (start-up, `remindSoon`, a new time) schedules again; permission gone: `remindLost`; going to the background schedules at once (`remindHidden`)
- in the app the box is not `.conn-only` (shown unconnected) and has no Safari/Home Screen or "This browser can’t…" line; a tapped notification (`localNotificationActionPerformed`, `remindOpened`) clicks the Today tab (`#n-today`, today.js `todayTabTap`; no import of today.js) once `appReady`
- ios.yml's results step runs with `set -o pipefail`: piped into tee, smoke-report.js's exit 1 was lost and a failed step passed the run (47980586376)
- `tests/nativeremind.test.js` (both engines, a stand-in plugin, Notification and PushManager deleted as in WKWebView): `localNotes`, the switches by taps, a new time, a workday off, start-up, a tap to Today, off cancels all, permission refused and lost; the browser's box as before; native/smoke `reminders` checks the real plugin (no schedule: it would prompt)

### `snapshots.js`

- holds `loadSnapshots`, `snapLabel`, `snapLoading`, `SNAP_CAP`, `rollBack`, `rollBackState`, `rollSay`, `snapPreSetup`
- the worker keeps `snap:<YYYY-MM-DD>` (30 days) and `snap:<YYYY-MM>` (400 days) before the day's first change; `GET /sync?snaps=1`, `?snap=<id>`
- `snapLabel` names day and item count ("Mon, Nov 16, start of the day · 5 items"); an empty copy's question says it empties the wardrobe
- the list loads when Backup opens, once per page life, one request at a time; 429 `what:'list'` says `SNAP_CAP`
- a roll-back restamps above every copy and tombstones the rest, sends `reason:'restore'` (worker keeps `snap:before-restore`), marked first in `sync_restore` (sync.js `restoreWanted`/`restoreDone`); `rollSay` toasts with Undo (`rollBack({id, label})`); `tests/rollback.test.js`
- a roll-back whose upload failed says "Rolled back on this device (N items). The backup could not be updated yet: it gets the roll-back…"; why is the Sync line's (D1-7-02: it was said twice)
- a pre-setup copy (`snapPreSetup`) restores no settings
- `sync_restore_to` (the copy's id) is set with `sync_restore`; the restore POST sends it as `rollTo` (sync.js `restoreBody`; not the PUT: `BIG_HEAD`), so other phones say which copy (D1-6-04)

### `settings.js`

- an ES module importing every file whose category it draws, calling them in load order (`callEach`); first imports in order: daysoff, weather, safety, dress, migrate, item-photo, add, add-more, wardrobe, kit, setup, remind, sync (they hold the run order)
- holds `SET_CATS`, `setCatOpen`/`toggleCat`, `settingsSummaries`, `backupSummary`/`pausedUntil`, `weekFirst`, `scheduleWear`, `openSettings`/`closeSettings`/`saveSettings`, `setLock`, `todayDirty`, `refreshToday`, `saveUserSettings`, `showCost`, `renderSettingsExtras`, Outfit pictures (`renderPicturesUI`/`setPictures`/`picsSwitched`), `setVestMode`, `setDarkShirts`, `toggleDay`
- registers `dayTap` and `picsPick`: Workdays and Blazer days buttons (`data-list`, `data-i`) and the Outfit pictures choice (`data-act-change`)
- pins nav.js's `page-showing`, `page-back`, `sub-opening`, `sub-back`; serves `settings-open`, `settings-close`, `cat-toggle`, `settings-extras`, `refresh-today`
- `renderSettingsExtras` draws other files' parts (connection, occasions, days off, weather, dress code, own lists, care, costs), then its own, `settingsSummaries`, and last look, account (`acctSettingsPart`), calendar and reminder parts

#### The page
- full-screen (centered panel from 600px): sticky header with Done (`saveSettings`), then categories (`SET_CATS`: laundry, schedule, daysoff, calendar, weather, care, photos, tagging, backup, connection, about; `.scat`), each with a summary
- `openSettings('<key>')` opens and scrolls to a category (tests open it before clicking inside); opening runs its part (Laundry `renderCare`, Backup `loadSnapshots`, About `renderAbout`)
- a category unfolds in place; Settings never scrolls by itself (owner: "I want it to unfold and not scroll automatically at all"); `tests/settingsui.test.js`
- `openSettings` draws each part in a try; `saveSettings` closes even when storage fails, with a toast; a changed address or code goes through account.js `acctTyped`
- while open the page behind can't scroll (`setLock`, `html.set-lock`); opened over Add, Packing or Laundry it borrows that page's Back entry (`setOver='sub'`), returning it on close
- owner-only parts sit in "Advanced · For the person who runs the server" folds (`.adv`: `#adv-photos`, `#adv-connection`), closed whenever Settings opens (ui.js `advClose`); `#cfg-url` and `#cfg-token` (saved by Done) are under Connection
- tests open a fold first (`document.querySelector('#adv-connection .adv-head').click()`); Advanced sections other than Connection need the body's `owner` class
- a row whose dropdown doesn't fit beside its label wraps it to its own line
- About's Send is off while not connected
- nothing a tester reads says worker, Cloudflare, KV, token or benchmark ("the server", "Connect in ⚙ Settings first."); `tests/ui.test.js` checks all of Settings

#### Saving and redraws
- background redraws go through `refreshToday()`: with Settings open they mark `todayStale` (only via `todayDirty()`) and redraw on close; `viewStale` marks Wardrobe or stats for nav.js `settingsClosed`; workdays, blazer days, vest and units mark Today stale too
- only `saveUserSettings()` stamps settings, only for a user action; posts to BroadcastChannel `dw-settings` (`setChan`); a tab that heard a newer save (`setOther`) merges the stored copy first (`setSeen`, `mergeSettings`), else writes at once (`tests/setup.test.js`)
- `toggleDay` and `setDarkShirts` save before `clearLocks` (as dress.js `setDress`); the last workday can't be unticked

#### Categories
- "Your wardrobe": Packing list link (`.slinks`) and Laundry & cleaning, a fold (owner's ask): `#sc-laundry` (first in `SET_CATS`, head `#care-btn`), panel `#care-in` drawn by care.js `renderCare` on open and after a send or clean (`careRedraw`), line `#sum-laundry` ("1 due · 2 nearly due · 1 away", `careSum`); Today's "See what is due" (`openCare`) opens it; `tests/care.test.js`
- `weekFirst()`: Sun–Thu → Sunday, Mon–Fri → Monday (Schedule summary "Sun–Thu", month grid); `scheduleWear`: blazer days when jackets are worn, vest only with ties
- the Suit vest row hides when ties are off (dress.js `renderDressUI`), noting no vest without a tie
- Backup summary (`backupSummary`): "Paused until <time>" today or "Paused until tomorrow" (`pausedUntil`, by next 00:00 UTC), held, backing up photos, waiting for a connection, failed, invitation ended, "Backed up today · newer changes waiting" (`sync_wait`)

#### Outfit pictures
- `sc-photos` starts with "Today’s outfit" (`#pics-box`, `#cfg-pictures`, `renderPicturesUI`/`setPictures`, `PICS_HELP`; owner wanted to turn the painter off): "Painted pictures" (default) or "Drawing only", for everyone
- stored as `settings.pictures` ('drawn'; absent or 'painted' = painted), synced; a synced change calls `picsSwitched` (start.js `onSyncedData`)
- "Drawing only" hides the Advanced fold (asm-today.js `renderAsmUI` hides `#asm-group`; `#adv-photos:has(#asm-group[hidden])`) and the item sheet's "Outfit pictures: …" line (`asmGapNote`)
- back to painted: `picsSwitched` runs `asmSync`, `asmEnsure`, `schedulePrefetch` at once; Today shows it when Settings closes (`refreshToday` → `todayStale`)
- summary: "Drawing only", "Painted pictures", or "Painted pictures · needs a connection"

### `photos.js`

- privacy: outfit pictures never go to OpenAI; an item's photo and description only on a tap of Generate item pictures (`startItemPics`; error texts matched by `/Connect in|OPENAI_API_KEY|forbidden|Today’s limit/`)
- `wardPic` and `WARD_PIC_TYPES` sit beside `itemPic`
- registers `itemPicLoad` (`data-act-load` on an item picture: `picBg` with its `data-k`); a picture loading before its markup is in the document gets no call, and `picBg` runs on the next draw's load
- `lastWorn` counts every earlier day with recorded pieces unless marked "Didn't"

#### Kept outfit photos
- outfit photos are no longer made; kept ones still show (`renderFor`, by combination key) and sync (`GET`/`PUT /render`), unshrunk
- `prefetchRenders` downloads kept photos for this month and next, nearest first, after one `GET /render?list=1`; days not listed (`remoteList`, `remoteKeys`, `remoteListed`) aren't asked; while lists are paused nothing is asked singly (`remoteHold`)
- "Drawing only" (photo-keys.js `picsDrawn()`): `renderFor`, `fetchRemoteRender`, `prefetchRenders` ask nothing; kept pictures stay on the device; item pictures still download (`fetchItemPic`)

#### Item pictures
- product pictures (shoes, belts, socks, pants, coats, watches) described by `itemDesc()`, edited from the item's photo when there is one, saved as `render:c<16 hex>` on the worker's warm gray (`ITEM_BG`); old white backdrops toned to `PIC_BG` (`greyBackdrop`/`fixItemBackdrops`, flag `grey`)
- prompts name colors via `picCol` (`PIC_COL`, British "grey" names), not `colName`: `itemKey` hashes `itemDesc`, so other names would orphan every gray piece's picture; core.js `watchText(w, cn)` takes the namer too
- `itemDesc` adds pattern colors only for a patterned sock (plain sock keys unchanged)
- `POST /render` only for item pictures (`renderItemPic`, `{mode:'item'}`); app.js `busyLabelFor` shows "Making the item picture…"
- a batch stops at the first refusal (`e.stop`: 401/403/429/501/503) or an unstored picture (`stored:false`, kept `local`, uploaded later by `shareLocalPics`); the rest count "not made"; `fetchItemPic(i, true)` asks by key before paying; `tests/server-limits.test.js`
- the Generate question names a tester's daily limit from `/me` (`itemPicLimitText`, `itemPicsUsed`, `acct.me.used`; none left: `itemPicsUsedUp`); the owner sees none
- `wardRefresh`: a picture arriving while Wardrobe shows waits for Settings or the item sheet (`syncRedraw('wardrobe')`); `tests/itempics.test.js` (`wardpicwait`)

### `today-gestures.js`

- holds day swipes (`fly`, `flyGo`, `todayBusy`, `todayFree`, `todayCovered`) and moving an outfit (`outfitMove`, `moveRecs`, `showPlan`)
- a sideways swipe folds every box (today.js `foldAll`) and zooms out; reduced motion: no slide (ui.js `noMotion()`)
- quick swipes add up (`fly`); the day is drawn only with no finger down (drawing removed the touched element); `stepDay(n, from, times)`
- ← / → step only with nothing over Today (`todayCovered()`: Settings, picker, What to buy, `main[inert]`)
- `todayBusy()` (a swipe, held cell, move, undrawn fly-out) holds a sync's redraw; `todayFree()` runs it; `tests/todayedges.test.js`
- a long press (`MOVE_HOLD` 380 ms within `MOVE_SLOP` 8px) on today or a later unworn workday without occasion (`data-mv`) lifts its drawing (`.mv-ghost`; `#mpanel-in.mv-on` wiggles the rest); the original stays hidden (`.mv-held`); cell children take no pointer events (`#mpanel-in.mv-on .mc *`)
- dragging previews the re-planned month (`moveRecs` pins pieces and `kind` on the target; today.js `planWith` runs `buildPlan` on a copy, trimmed by `planTrim`); `showPlan` redraws changed cells (month.js `mvSig`) with FLIP; the drop saves both days and toasts Undo (`toast(text, ms, {label, fn})`)
- a record's `kind` fixes the jacket kind in `planSim`; taken-off pieces move too (`off`, `roll`, `force`, `o.offKind`); `tests/moveoutfit.test.js`, `tests/takeoff.test.js`

### `theme.js`

- dark by default (the owner, 2026-12-08, app and website): localStorage `theme` is 'dark', 'light' or 'auto' (follows the phone); no value or an unknown one is dark, so a person who never chose (who followed the phone before) is now dark; index.html's head script sets `data-theme` the same way before first paint (`savedTheme` in theme.js)
- `cycleTheme`: Dark → Light → the phone's own ('auto', saved, ◐ "Theme: follows the phone") → Dark, each with a toast naming the next tap; the button's markup starts as ☾ "Theme: dark"
- in the iPhone app `applyTheme` sets the status bar (SystemBars `setStyle`: DARK = light text, LIGHT, DEFAULT on auto); capacitor.config.json starts it `DARK`; the smoke check's `theme` step (`darkDefault`) fails ios.yml if a fresh install isn't dark
- dark mode's look is unchanged: the CSS pairs (`prefers-color-scheme:dark` and `[data-theme=dark]`) and draw.js `figBg` were not touched; `tests/theme.test.js`

### `start.js`

- `startUp` is the page's one global: index.html's last inline module imports every page file, then calls it (the head's catcher checks `window.startUp`); sets `window.startBusy` while running, `appReady` when done
- a new page file is imported in index.html's last module and listed in sw.js `ASSETS` and `tests/load-contract.json`, in load order
- load-time steps stay in their files, not `startUp`: moving one would register it after other files' load listeners and promise reactions
- at load it pins `backOn('sub', pageBack)` and `backOn('set', pageBack)` (nav.js `pageBack`), handlers `tabTap` (`data-page`), `wardAddTap`, `addBackTap`, `reloadTap`, and registers sw.js over http(s); tab handlers stay here so a tab tapped while loading counts (`tests/tabload.test.js`, `tests/modload.test.js`)

#### `startUp()` in order
- `window.startBusy`; sync.js `syncStart(onSyncedData)` (listeners, first sync 300 ms after `connRestored`); `loadStored` (items, days, settings, `PLAN_SNAP`); `applyStored` (`cleanStored`, `takeSettings`, `setSetSeen`, `applyCustom`, `wxPreload`, `homeDay()`, `planSnapUse`); `startChecks`; `setPagesOn(true)`; `show('today')`; `startJobs`; `showWanted()`; Settings if the gear was tapped while loading (`setWanted`)
- `startChecks`: `checkPlanRules` then `checkArrivals` after the pull, `migrateVests`, and after the pull `dropLearn`, `kitFixOldImports`, `kitSampleMigrate`
- `startJobs`: `setupStart`, `loadWeather`, `refreshHolidays`, `loadRenders` (and `asmLoad`) then `appReady` and `retryDone`, `asmSync`, `fixItemBackdrops`, after the pull `texSwatches`, `remakeAfterPull` then `smallPhotos`, then `safetyStart`; a fix-up that changed something calls `refreshToday`
- `retryDone` removes sessionStorage `dw_retry` and the `?dwretry=` mark (`history.replaceState`) where `appReady` is set
- start-up's picture-list request (`asmSync`) races an invitation link's `/me`: sent only if the link stored the connection first; left as is
- the gear tapped before Today is drawn is only noted (settings.js `setOpenTap`, `setWant`); Settings opens once Today is up (`setWanted()`) (opened at once it showed defaults and a change there overwrote the stored settings)
- `onSyncedData` takes a sync's days and settings, then `dressSynced`, `wardSynced`, `loadWeather`, `remindSoon`, and `picsSwitched` when "Drawing only" changed elsewhere

#### Failures
- `startFailed` gets any throw: once stores were read the wardrobe is kept (`startRead`, `startTook`), a 15 s toast says nothing was deleted, `errNote(e,'Start-up')`, stays on Today, still runs `safetyStart`; unreadable stores go to `storageDown`; a failing `cleanStored` runs each record through `cleanRecord`/`cleanDay` alone
- an undrawable Today is a plain card (`startPlain`: "Today couldn't be shown", Try again)
- `tests/shellfix.test.js`; a test reading the page while a script is held uses `waitForFunction` with `{polling: 50}` and, on WebKit, a click sent from the page

### `add-paste.js`

- pasted image or link, photo links (`fetchPhoto`, `addFromUrl`, `addLink`, `pasteFromClipboard`), drag & drop; registers `linkKey`, `pasteTap`, `linkAddTap`
- a paste or drop before Today is drawn is ignored (`pasteUp` = nav.js `pagesOn`); a drop still has its default prevented so the browser doesn't open the file

### `lab/gl-bench.html`

- loads page files via an import map (each `./x.js` mapped to its blob) so each runs once; exposes the painter exports gl-bench-run.js and gl-bench.js call, and core.js `items` (writes via `setWardrobe({items})`)
- its Worker's joined script (srgb, bus, asm-keys, assemble, asm-gl, asm-kinds, asm-ocp, asm-color, gl-bench-run.js, in order) drops `import`/`export` lines

### `analysis-worker.js`

- module worker importing merge.js, core.js, planner.js, analysis.js (`applyCustom`, `items`, `settings`, `todayDate`, `rankLooks`, `runAnalysis`), setting state via core.js setters; keeps `Object.assign(globalThis,globalThis.DW_MERGE)` (core.js reads merge.js names as globals)
- module workers need Safari 15 / iOS 15 (the app needs iOS 16.4)
- answers `{hello:1}` with `{hello:1}`: scorecard.js (`RANK_HELLO_MS`) and shop.js (`SHOP_HELLO_MS`), 8 s each, treat a worker that never answers (an empty file) as not loaded: noted, `loadFailed`, worked out on the page (D1-3-03); cal-worker.js likewise with `{op:'hello'}` (calendar.js `CAL_HELLO_MS`, D1-3-08)

### `asm-worker.js`

- module worker (`new Worker('asm-worker.js', {type: 'module'})`, in `ASSETS`) importing srgb.js and its eight files (asm-keys, assemble, asm-color, asm-gl, asm-watch, asm-pocket, asm-kinds, asm-ocp); no page file runs in it
- uses `asmBuild`, `asmCmPack`, `asmCmDiskPut`, `asmGlProbe`, `asmGlPrepOff`, `asmGlFinOff`; swaps in its decoder, encoder (OffscreenCanvas) and save counters via `setAsmData`, `setAsmJpeg` (assemble.js), `setAsmCmPack`, `setAsmCmDiskPut` (asm-color.js)
- worker files import only each other, srgb.js and bus.js (importing core.js, detect.js, photo-keys.js or app.js would run them in the worker)
- ready message says whether WebGL2 works (`gl`); a file that can't load fires `error` and the page paints (`asmWorkerDown`)
- `{id, job}` -> `{id, res}` or `{id, error}`; without WebGL2 also `{id, job, glPrep:{key, gk}}` (answered with transferred textures) and `{id, job, glFin:{o, ms, renderer}}`
- sends `{saving: n}` while setups are saving, so the idle release never cuts a save

### `sw.js`

- one version at a time: install caches every `ASSETS` file into `CACHE` (`cache:'no-cache'`, 304 for unchanged), then cache-first (network-first mixed versions after a release); add new app files to `ASSETS` and bump `CACHE`; `sw.js` is in `ASSETS`; `tests/assets.test.js`
- a new version waits for the next start or `{type:'skipWaiting'}` (about.js `updateNow`); `{type:'version'}` answers the version
- `cache:'no-store'` requests go to the network; a worker asked for with a query comes from the cache
- install and refresh keep only whole files (`fetchAll`, `fileOk`): a non-200, an empty body, or an HTML page (content-type, or `<` first) for a .js, .css, picture or manifest fails the whole download, so the install fails and a refresh keeps the cache (D1-3-01)
- `{type:'tidy'}` (about.js `aboutTidy`): deletes `dw-v<N>` and `-r` caches of older versions, and its own `-r` when no refresh runs; never a newer (waiting) version's or `dw-keep-*`
- `{type:'refresh'}` (start-up catcher's retry; answered on the port): newer `CACHE` → `{newer:true}`; else every file again with `cache:'reload'` into `CACHE+'-r'`, copied over only when all arrived → `{ok:true}`; offline or a file missing → `{ok:false}`, cache unchanged
- an `ASSETS` file asked for under another folder is served from cache by its path's end (mq/ files too)
- deep links go to the root (owner's OK; index.html at a deep path ran modules twice): a page under another folder answered 404 or nothing gets a 302 to `ROOT`, keeping query and `#…` (`#invite=` survives); existing pages (lab/gl-bench.html) unaffected
- `tests/sw.test.js` also: an empty sw.js from the browser's update check is replaced by a whole one and the next start offline is the app (`emptySw`); the earlier network-first worker's takeover checked part by part
- `tests/sw.test.js`: deep links online and offline (`__runs`: every script ran once), reload, bump, Update, waiting versions, takeover
- icons are 256-color palette PNGs; manifest `id` "./", separate `any`/`maskable`, theme_color #101820
- write `sw.` (typed `ServiceWorkerGlobalScope`), not `self.`: the type check's `self` lacks `clients`, `skipWaiting`, `registration`, `waitUntil`/`respondWith`

### `tools/visit-measure.js`

- measures Today's picture end to end on a phone against the real worker (iPhone screen, 4G, CPU 4x; first open, swipes, reopen, frame by frame: drawing or picture, and when), read-only on the server; needs DW_WORKER, DW_TOKEN and `--pages`; `--then` adds reopens served from other checkouts (a comment in a painter function there stands in for a painter change)

### `tools/asm-cm-upload.js`

- `npm run cm-upload` (--dir C:\code\watch-test\colormaster; `DW_WORKER`/`DW_TOKEN`; `--kinds`; `npm run cm-upload -- --bg <file>`) uploads records whose signature changed; run after any master, mask, part, map or background is remade, then phones repaint
- reserves its whole batch from the budget first (exit 4, nothing uploaded)
- writes the manifest (merged, only when a date changed) and the testers' shared list (`cm:shared`, `PUT /cm-shared`: manifest keys, manifest, background, minus `PERSONAL`), only when changed; run once after a deploy
- testers paint exactly as the owner: the worker answers their shared reads from his records
- knows the new kinds; uploads `colormaster-jeans-2880.png` as `master-jeans`, `light.png` as `light`, `uv-u.png`/`uv-v.png`
- masters are made on the owner's PC (C:\code\watch-test\colormaster); `suit-open` is composed from the suit and open-collar masters without a generator (owner's choice), collar points matched

### `tools/upload-budget.js`

- this PC's daily upload cap (owner: "limit the pc to only upload 300 items per day"): one ledger for all checkouts (`<home>\.dw-upload-budget.json`, lock file, UTC day; `DW_UPLOAD_LIMIT`, `DW_UPLOAD_LEDGER`); every PC upload calls `take` first, all or none
- `node tools/upload-budget.js --today <n>` sets today's limit (`--today off` removes; no argument prints count and limit; `limitNow`); the worker's daily write allowance still applies; `tests/uploadbudget.test.js`

### `tools/fill-material.js`

- `tools/fill-material.js --apply` saves approved materials; stamps come from core.js `itemFields`, so only `material` is restamped; `tests/fillmaterial.test.js`

### `tools/asc-metadata.js`

- fills in the App Store Connect record (app 6845582258, version 1.0) through the App Store Connect API from `native/store/listing.json` and `native/store/screenshots/<WxH>/01-05*.png`: app info name, subtitle, privacy URL, categories, age rating (all None/No), content rights, copyright, version texts, What's New, App Review details, screenshots, free price, all territories
- `.github/workflows/asc-metadata.yml`: "Run workflow" on main with `apply` = the changes, else a dry run (GETs only, the plan); then a Read-back step (`--read`); a pull request touching the files runs the dry run (continue-on-error, so read the `listing` job's conclusion)
- never submits, creates a review submission or releases (`NEVER` refuses those endpoints); never sends, reads out or prints the review phone; the key is a JWT (ES256) made from the secrets, never printed
- idempotent: a field already right isn't sent; a screenshot set holding the same files (name + MD5) in order, all COMPLETE, is left; else its screenshots are deleted and uploaded again
- Apple's refusal stops the run with Apple's status, code and detail; What's New alone is reported and skipped (Apple may refuse it on a first version); `tests/ascmeta.test.js` runs it against a stand-in App Store Connect
- Apple won't create App Review details without `contactPhone` (run 48623233018); that refusal is reported and the run goes on; once the owner saves the phone on the website, a re-run fills the rest in by PATCH and keeps the phone
- Apple refused What's New on version 1.0 (409 STATE_ERROR "Attribute 'whatsNew' cannot be edited at this time", run 48623233018): a first version has none
- iPhone Duo screenshots: `ScreenshotDisplayType` (appScreenshotSets) has no Duo type; the App Asset Library has one (`listing.json` `duo`): reference data `/v1/appAssetLibraryRefData` lists group `IPHONE_DUO_PROFILE` (display class `IPHONE_DUO`, inner and outer sizes in ONE group, at most 10), found by display class, not hard-coded
- Duo upload (`duoShots`): images in the app's asset library (`/v1/appAssetLibraryImages`, referenceName "<WxH> <file> <md5 first 12>" is the idempotence key, reused when already there), then placements (`/v1/appAssetLibraryPlacements`) on the version's localization, inner 01-05 then outer 01-05, then an ordering request; the read-back lists every localization's placements and the Duo group in full
- "Run workflow" input `only` = duo (`--only=duo`): just the Duo screenshots; no other field is read or sent (a full run would also PATCH App Review notes with the `[OWNER:` placeholder and What's New when they differ from Apple's)
- the asset library also shows the set-based screenshots: Apple lists them as `IPHONE_DYNAMIC_ISLAND_LARGE_PROFILE` / `_MEDIUM_PROFILE` placements (PR #748's dry run)

### `worker.js`

- Cloudflare Worker entry: `ROUTES`, `serve`, `corsFor`, fetch/queue/scheduled handlers, `export { RenderHub }`; every route's handler lives in an ES module in `worker/`
- modules import each other by name, in cycles (only functions cross at load); none imports worker.js; keep load-time tables in their own module (else the cycle's TDZ)
- Wrangler bundles them on deploy (`main = "worker.js"`; check: npx wrangler@4.158.0 deploy --dry-run --outdir <dir>)
- tests reading the worker's text use `require('./workersrc.js')()` (worker.js + every worker/ module); `tests/impact.js` records worker/ modules per function (`workerFile`, `workerFiles`) and follows a changed constant across them
- the type check's server scope (`tests/typecheck.js`) has no errors; worker types are JSDoc only (backup.js `SaveLock` typedef, pair tables as tuples), deployed code unchanged
- is the current worker live: `DELETE /render?key=not-a-key` with the app's Origin answers 405; deletes nothing

#### Routing and access
- every endpoint needs the owner's `APP_TOKEN` or a tester's invite code (`whoIs`, `worker/people.js`); `APP_TOKEN` unset: every route 403, tagging included
- `ROUTES` maps `'<METHOD> <path>'` to [handler(req, env, json, who, cors), text when APP_TOKEN is unset]; `fetch()` resolves the caller once and passes `who`; no handler checks the token; `'* /sync'` and `GET /fetch` are plain entries
- unknown address 404, wrong method 405 (`serve` runs `whoIs` first)
- a switched-off tester may still `DELETE /account` (`whoIs` returns `offWho`); every other route 403 "invite off"; a replaced code is refused everywhere, `DELETE /account` included (`deny` passes `replaced`)
- POST / is `handleTagOne` (`worker/tag.js`); token from the `x-app-token` header only, never a body `appToken`
- `fetch()` wraps `serve` in try/catch: a throw (KV over allowance, Durable Object restart) answers JSON 503 {error:'server', message} with CORS headers (`SERVER_DOWN`) and is logged; Cloudflare's 1101 page lacks CORS (app would show only "Failed to fetch")
- a KV write refused for the day (`kvFull` = items.js `kvLimit`) calls `noteKvFull`, answers 429 `kv-limit`: on `/sync` the backup sentence (changes kept on the phone), elsewhere `KV_FULL_OTHER` ("…used up, so nothing was changed. Try again after the daily reset"); `tests/backup-storage.test.js`
- `ALLOWED_ORIGIN` may list comma-separated origins: the match is echoed in `Access-Control-Allow-Origin` (Vary: Origin), others get 403
- CORS answers carry `Access-Control-Max-Age: 7200` (`corsFor`)
- the iOS app's origin `capacitor://localhost` (`NATIVE_ORIGIN`) is always allowed, whatever `ALLOWED_ORIGIN` lists; only its answers allow the `x-app-version` header, and carry `Vary: Origin` when a list is set; every other origin's answers are byte for byte as before
- `x-app-version` (sent only by the iOS app: the web version number, sw.js `CACHE`'s, e.g. `600` or `600.14`) is logged once a request (`app version <v> native|web <method> <path>`); nothing is stored, no KV call
- `MIN_APP_VERSION` (dashboard variable; unset or 0 = off): a request from `capacitor://localhost` whose `x-app-version` is below it, missing or not a number answers 426 {error:'update-app', message:"Update Daily Wardrobe from the App Store."} before any read (`tooOld`); preflights and `DELETE /account` are never refused; web requests (any other origin) never are
- **store builds stay answered:** the worker keeps answering iOS store builds up to 3 store releases back (they update days after a merge, some phones weeks later); a change older builds can't use must keep their path working, and `MIN_APP_VERSION` is raised only to retire a build older than that, with the owner's OK
- `tests/appversion.test.js` (Node): old-client compatibility (web app, origin list or none, and an older app with no Origin answered and writing exactly as with `MIN_APP_VERSION` unset; a build at the minimum gets the web app's answers and writes), the native origin with and without a list, the 426 cases and what is never refused

#### Cron, queue, limits
- `scheduled` (cron `*/15 * * * *`, wrangler.toml) runs `sendReminders` (`worker/remind.js`) each quarter hour and, in the 23:00 UTC one (`gcDue`), `photoGcQueue` (`worker/photostore.js`)
- `queue()` consumer (queue `wardrobe-renders`, binding `RENDER_QUEUE`; old outfit-photo names kept so bindings need no change): {gc} runs `runGc`, `{wipe}` runs `runWipe` (`worker/account.js`), anything else acked and dropped; one message an invocation (`max_batch_size` 1)
- a wipe refused for KV allowance resends itself delayed to just after 00:00 UTC (`resetDelay`); other wipe errors retry
- free plan limits shaping caps and list-free reads: 1,000 calls to Cloudflare services (KV, Durable Objects, queues) per invocation, 50 outside fetches, 1,000 KV writes and 1,000 lists a day for everyone
- not done (Low): Roll back (`?snap=`), an older app's `GET /sync` and the clean-up's `refsInUse` read one KV value per photo in one request, breaking above about 1,000 photos (~330 items with photo, small photo, close-up); a "lite" Roll back fetching photos with `?ph=` would fix it

#### Recorded requests
- `tests/serverrecord.js` runs ~660 fixed requests through worker.js in Node (every route as owner and tester, success and failure, Workers AI, both crons with their {gc} messages, queue wipes) against stand-ins (in-memory KV, a RenderHub per name, a queue, every outside host) and writes a deterministic trace (clock from 2026-12-01 09:00 UTC, fixed `Math.random`, `crypto.getRandomValues`, VAPID key; long values as length+hash) of every answer, call and log line
- `tests/serverrecord.test.js` (Node, ~8 s) compares it line by line with `tests/fixtures/server-record.json`, names the first difference, and checks every `ROUTES` key and POST / is asked as owner and tester
- a no-behavior refactor leaves the fixture alone; a deliberate change re-records (`node tests/serverrecord.js --write`), says what changed in its pull request and is shown to the owner first; node tests/serverrecord.js --root <checkout> --out <file> traces another checkout
- `tests/servercost.test.js` (Node) states today's tester costs: hub down → tester's counted calls and backups 503 (`busyBody`), owner's go ahead; a reading dropped (499) or timed out (504) after Claude, and /describe's 422, give the count back, /pattern's 422 keeps it; an unchanged POST /push rewrites `push:subs`; /holidays uncounted
- `tests/servercron.test.js` (Node): with the queue the 23:00 cron makes 1 KV call and one {gc} message a person (~50 KV calls each); without it the owner + 20 testers pass 1,000 calls in one invocation; a reminder run sends every due phone in one invocation (60 due: 60 fetches, over 50) with one `push:subs` write
- the open fixes (paid calls kept counted, unchanged reminder writes nothing, at most 45 pushes a run) each flip their check in those two files

#### Deploy
- merging worker code to `main` deploys it live: `.github/workflows/deploy-worker.yml` (Wrangler, `wrangler.toml`) runs when a merge changes `worker.js`, `worker/**`, `merge.js`, `calparse.js`, wrangler.toml or the workflow; ask before merging and show the owner any behavior change first
- it creates the queue if missing (token needs Queues edit); needs secret `CLOUDFLARE_API_TOKEN` and variables `CLOUDFLARE_ACCOUNT_ID` / `WARDROBE_KV_ID`, else a `::warning::` that the live worker wasn't updated (deploy by hand); `permissions: contents: read`
- its test step is `npm test`: on `main` it selects nothing when the merged branch was tested (map carries `main`'s fingerprint), else everything; a normal deploy runs no test and no browser
- "Which tests will run" (`node tests/run.js --changed --list`) decides: Chromium installed only when the answer isn't one of `tests/impact.js`'s two "nothing runs" sentences (`tests/deploy.test.js` checks they match); WebKit too when its `WebKit: …` line isn't "… do not run"
- browsers cached (`actions/cache`, `~/.cache/ms-playwright`), downloaded with three tries; system packages from the .deb cache (`tools/ci-browser-deps.sh`), apt only on a miss (2 min, 8 with WebKit; may warn); never `--with-deps` (mirror outages failed deploys); WebKit halves need its packages or `npm test` stops the deploy
- Run workflow with `check` (gh workflow run deploy-worker.yml --ref <branch> -f check=true -f only=<name>) tests and installs without deploying (Deploy step has `!inputs.check`), own concurrency group; `only` runs the files named like it with their WebKit halves
- whole history (`fetch-depth: 0`): garmentpaint.test.js reads an older commit with `git show`
- installs with `npm install --no-package-lock` (a runner-written `package-lock.json` would select everything)

### `worker/tag.js`

- tagging via the Claude API (secret `ANTHROPIC_API_KEY`, optional `CLAUDE_MODEL`), falling back to Workers AI binding `AI` (`tagWithWorkersAi`: any failure, licence step AI.run(model, {prompt:'agree'}) included, answers 502 and returns the tester's tag count)
- POST / is `handleTagOne(req, env, json, who)`: body by `readAiBody`, photo and close-up checked by `badPics` (whole base64 picture only, refused before spending)
- single tag: tagSchema(custom, true) adds confidence, `altColor`/`altPattern`, `newColor`/`newPattern` ({name, why} or null), `clothBox`; effort medium; optional `closeup` as second image; `measured`/`corrections` become prompt text (`measuredText`/`correctionsText`); `custom` checked by `cleanCustom`
- `/tag-many` (`handleTagMany`): several items in one photo, each with a confidence and a rough box in thousandths; the app crops each into its own Add card
- `readAiBody` (POST /, /tag-many, /pattern, /render): content-length over `AI_BODY_MAX` (15 MB) refused before reading, at most that read (`readCapped`), then JSON; /tag-many and /pattern run `badPics` before spending
- `PIC_RE` = picture sent to be read (jpeg, png, webp, gif, heic, heif); records.js `STORED_PIC_RE` = picture kept (jpeg, png, webp); deliberate difference

#### Claude calls
- cached (`tagWithClaude`): `system` = fixed instructions (`CLAUDE_SYSTEM` + `opts.prompt`: `TAG_INTRO` + `TAG_RULES` + `SINGLE_EXTRA` for one item, `MULTI_PROMPT`, `PATTERN_PROMPT`) with the first `cache_control`, then the owner's colors, patterns, corrections (`opts.owner`) with the second; photos and per-call text (`opts.text`: close-up note, light wording, measurement, picker extras, /pattern's item type) last
- `claudeCall` is the shared call (headers, fallback, retry, time limit, stop reasons, token log) for `tagWithClaude` and /describe; each logs input, cache read, cache written and output tokens
- 3-minute limit (`CLAUDE_MS`; 504); one retry on 429, 529 or 5xx after `retry-after` (max `CLAUDE_RETRY_MAX` 20 s) or `CLAUDE_RETRY_MS` (2 s; `env.CLAUDE_RETRY_MS` overrides, tests set 0); no retry on 4xx
- a dropped connection (`fetch` throws) is not retried (may be billed): 502, count returned, log "the connection dropped … not retried"
- POST /, /tag-many, /pattern pass `req.signal` (`opts.signal`): an app that closes gets 499 `CLIENT_GONE` and the count back (needs wrangler.toml `enable_request_signal`, default from the 2026-11-17 compatibility date)

#### Prompt and answers
- Claude gets the field rules without the JSON template (`TAG_RULES`, from "type —"; structured output); Workers AI reads `PROMPT` whole; its template lists `trouserKind` and `shoeStyle`
- light wording follows the optional `wb` boolean (`lightText`, `wbOf`): `true` = white-balanced (take colors as shown), `false` = as the camera took them (judge as neutral daylight, allowing for the cast), absent = allow for a cast only where clearly present; no other prompt text says how to judge colors
- `cleanTag` keeps `weave.repeatsAcross` up to 80, `confidence` (and `conf`) only high/medium/low, strips angle brackets, double quotes and backticks from other text; Workers AI answers too
- `measuredText` gives Claude the nearest measured color that is a listed or own key (`KEY_RE`: own keys may hold digits)
- prompt pieces (`promptFor(known)`: `PROMPT_HEAD`, `OPT_WORDS`, `colorText(known)`, `PROMPT_PATS`, `OPT_PAT_LINES`, `PROMPT_KINDS`, cargo, `PROMPT_TAIL`); `known` = `knownTypes(body)`, the optional types, kinds and flags named in `types` (core.js `TAG_TYPES`)

#### Optional types (older apps)
- new garments (`OPT_TYPES`: tee, polo, henley, sweater, sweatshirt, hoodie, qzip, cardigan, chore, blouse; `OPT_KINDS`: trouserKind cargo) only for an app naming them: POST / (tagSchema(…, known), `tagRules(known)`, `materialExtra(known)`), /tag-many (`multiPrompt(known)`), Workers AI (tagWithWorkersAi(env, image, known), `promptOf`); an older app reads an unknown type as a suit
- a known type adds its words, color row, pattern line, material row (`matTypes`); any new garment adds 'heather' and 'cable' to the pattern enum (`tagPatterns`: `PATTERN_KEYS` = `PATTERN_LIST` + `OPT_PATTERNS`; `PATTERN_LIST` stays the older enum)
- 'combat' and coyote only when the request names 'combat' (core.js `TAG_TYPES`; `OPT_FLAGS`, `knowsCombat`, `CB_COLS`, `COMBAT_LINE`)
- uniform blouse: `OPT_WORDS` describe a military uniform coat such as OCP (tapes over angled chest pockets, shoulder pockets; not a chore jacket); patterns camouflage, solid, other; materials nylon/cotton ripstop, cotton ripstop, cotton twill, polyester/cotton, cotton (equal to core.js)
- pocket square only when `types` names 'pocketsquare' (`PQ_TYPE`, `PQ_PATTERNS` in `promptFor`; `knownOf` accepts an old true/false flag); its colors, patterns (`border`) and materials are listed for every app (/describe takes it)
- sock patterns only for 'sockpat' (`OPT_FLAGS`, `knowsSock`): enum adds argyle, ribbed, clock; rules get `SOCK_PATTERNS`, second/third colors as the pattern's (`SOCK_SECOND`, `SOCK_THIRD`), socks leave the "solid" line (`SOCK_KINDS`), plus `toeColor` (`SOCK_TOE`; required plain string, `cleanToe` keeps a known key or 'none'; never an accent), single tag and /tag-many
- coat patterns only for 'coatpat' (`knowsCoat`; core.js sends it only while the Look beta is on): the kinds line loses "overcoat, raincoat: solid" (`COAT_KINDS`), gains `COAT_PATTERNS`; `tests/lookworker.test.js`
- accessory values for an app naming any new garment (`accOpts`): band rubber and nato, metal two-tone, leather nubuck and braided in schema (`ACC_ENUMS`) and rules (`ACC_METAL`, `ACC_LEATHER`, `ACC_BAND`); older apps and the picker's calls (`freeColors` / `freePattern`, near the schema limit) as before
- without `types` every request is byte-identical to an older app's (`PROMPT`, `TAG_RULES`, `MATERIAL_EXTRA`, `MULTI_PROMPT`, schemas): `tests/tagger.test.js` compares single tag, picker's two calls, /tag-many and Workers AI with `tests/fixtures/garmentworker-old.json` (`node tests/garmentworker-calls.js --write` only for a deliberate change to what older apps get)
- schema size with every new garment: plain tag 6020 characters (under the 6233 freeColors the API compiles); picker calls with them (freeColors 6357, freePattern 5937) not yet compiled by the API

#### Material
- the plain single tag (not `freeColors` / `freePattern`) asks for material {key, confidence, why} (`materialSchema(null)`: plain-string key, one schema for all types) with `MATERIAL_EXTRA` after `SINGLE_EXTRA` (`MATERIAL_RULES` and every type's list)
- `cleanMaterial(m, type, pats, closeup, own)` enforces tiers: plain to see (`MAT_SEES`) may be high; a good bet (`MAT_LIKELY`, plus silk, wool, cashmere, cotton on a tie) medium at most with close-up, low without; else low; socks always low; a key only repeating a pattern is `none`; no list → no material; polo "pique" → piqué; applied by cleanTag(t, {closeup, ownMaterials}); `tests/tagger.test.js`
- own and new materials (owner-approved): `MATERIAL_RULES` lets Claude name an unlisted material it can clearly tell (cupro); `cleanMaterial` passes it with `new:true` (an owner's own without), medium at most (socks low), if `matName` accepts: lower-case letters, spaces, hyphens, 2-24 characters, ≤3 words, not a pattern/weave word, a leather (`NOT_MAT_LEATHERS`; core.js `LEATHERS` = shoe leathers), a color key, a non-answer or prose (`NOT_MAT_PROSE`)
- the app sends `ownMaterials {type: [name]}` with the plain tag and the reader's 'both'; `cleanOwnMaterials` keeps listed types, ≤20 sanitized non-standard names each; `ownMaterialsText` puts them in the owner's cached text (not the picker's calls); old apps ignore `new`

### `worker/pattern.js`

- `/pattern` (`handlePattern`): woven pattern as data (`PATTERN_SCHEMA`/`PATTERN_PROMPT`, effort high): `across`/`along` bands {role, name, hex, w} (shares of a repeat), `stripeDirection`, `repeatsInCloseup`, `repeatsAcrossItem`, `paneAspect`, `ignored`, `description`; tidied by `cleanPattern`; 422 when none (count kept)
- motif: `layout:'motif'` with motif {grid: straight|diagonal, ground {name,hex}, figures [{shape (MOTIF_SHAPES), placement: cell|corner|alternate-cells, colours (1, or 2 alternating), centre (square-with-dot), sizePct}]}; `across`/`along` null; repeat counts count grid cells
- layout `camouflage` has no camo object: a sixth optional object (`PCAMO`) made the API refuse the schema ("The compiled grammar is too large"); the app reads camo colors from pixels; a `camo` object that comes is still cleaned; `tests/camouflage.test.js` checks no camo and ≤5 optional objects (tests stub Claude: try a schema change on the real API with one small text call)
- the `description` (/pattern) and the single tag's `weave` are one sentence naming weave and finish in a tailor's words, read by assemble.js `asmClothOf` / `asmLinen`, asm-color.js `asmCuFine` / `asmCmMat`, today.js `ovlGrain`, photos.js `lookSig` (comments in both prompts name them)
- logged as "pattern read by Claude" (`what`), not "tagged"

### `worker/tag-lists.js`

- leaf of the tagger's tables and enums: `TYPE_COLORS`, `OPT_TYPES`, `OPT_KINDS`, `PQ_TYPES`, `DIAL_COLS`, `COLOR_LIST`, `TYPE_LIST`, `PATTERN_LIST`, `OPT_PATTERNS`, `COLOR_HEX`, `PATTERN_BY_TYPE`, `MATERIALS_BY`, `MAT_SEES`, `MAT_LIKELY`, `MAT_LIKELY_BY`; tag.js re-exports them for describe.js, pattern.js and tests
- the lists always hold the new types (`TYPE_LIST`, `TYPE_COLORS`, `PATTERN_BY_TYPE`, `MATERIALS_BY`); /describe's tables, `MATERIAL_RULES` and its pattern enums list them for every app
- must equal core.js: `COLOR_HEX` = `COLORS`, `PATTERN_BY_TYPE` and `PATTERN_LIST` = `PATS_BY`, `TYPE_COLORS` / `DIAL_COLS` = `COLS_BY` / `DIAL_COLS` (`tests/colors.test.js`), `MATERIALS_BY` = `MATERIALS_BY` (`tests/materials.test.js`)
- tiers: `MAT_SEES` plain to see (linen, seersucker, corduroy, velvet, tweed, flannel, denim, jersey, grenadine, waxed cotton, hopsack, fleece, waffle knit, piqué, canvas, duck canvas, french terry…); `MAT_LIKELY` a good bet (slub cotton, loopback cotton, shetland wool…)

### `worker/patternbits.js`

- leaf for pattern.js and describe.js: `TEXTURE_KINDS`, `MOTIF_SHAPES`, `MOTIF_PLACES` (cell, corner, alternate-cells), `TEX_CONTRASTS` (faint, subtle, clear), bitmap cleaner `bitmapOf`; both schemas serialize the same

### `worker/describe.js`

- `POST /describe` (`handleDescribe`): {what:'colour'|'pattern'|'both', text, type, field, colours, pattern, custom, closeup?, wb?}; words trimmed, `<`/`>` removed, 1-120 characters (else 400), wrapped in `<description>`; `type` in `TYPE_LIST` (pattern only for types with patterns); body via links.js `readJson`, 16 MB
- model `env.CLAUDE_DESCRIBE_MODEL` or `DESCRIBE_MODEL` (owner's choice; tagging keeps `CLAUDE_MODEL`); color: effort low, max_tokens 4000; pattern: medium, 8000; adaptive thinking on (the model refuses it off), structured output, refusal fallback (fallbacks:'default'); tag.js `claudeCall`, no image required
- system text: fixed tables (`descTables`, built once from `COLOR_LIST`, `COLOR_HEX`, `TYPE_COLORS`, `PATTERN_LIST`, `PATTERN_BY_TYPE`; first cache point, ~2,100 tokens, over the 512 minimum), then the owner's colors (with bases) or patterns (`ownerText`, second cache point); item and words last
- `cleanDescribeColour`: a hex in the words wins, else Claude's must be `#rrggbb` (422); `plansAs` off the type's list → `baseFor` (core.js `colBaseFor`'s rule), never `own…`; `existing` off the type's and owner's lists → nearest by ΔE00, with `dE`; any kind but colour/several answers {kind, ask} only (still counted)
- `cleanDescribePattern`: `plansAs` in PATTERN_BY_TYPE[type] (else the words' guess, else other); a weave look answered `solid` → the type's first weave (`WEAVE_PREF`); `look` tidied by `cleanLook` (1/0 grids 2-16 each way, both tones; band roles and shares; ≤3 motif figures; `tr` 0.2-80); nothing drawable and plansAs other → 422
- tester lookups counted (`describe` cap, `spend` before, `unspend` on any non-200); plain words for testers (`PLAIN`)

#### 'both' and the Look beta
- `what:'both'` (`describeBoth`, the app's "Read color and texture from close-up"): color and pattern calls side by side (`Promise.all`), each with own tables, schema, effort, cleaner; answer {colour, pattern, model, lookups}, a failed half `{error, detail, status}`; both failing = one failed lookup (color half's status)
- no words needs a close-up: each half gets "the cloth in the close-up" (`NO_TEXT`) and `NO_TEXT_LINE`; no words and no close-up 400; a type without patterns 400 (unless `look`)
- the pattern half also gives the material (no third call): schema adds material {key, confidence, why} (`patternSchema(own, mats)`), the type's ownMaterials[type] in its owner text, cached text descTables().both (pattern tables + `BOTH_MATERIAL`); `pattern.material` is `cleanMaterial`'s; a single pattern lookup keeps its own schema
- a tester's 'both' counts 2 lookups (owner's decision; spend(…, 2) against per-tester and all-testers caps), each failed half returns 1; with 1 left: 429 short:true "Reading color and texture takes 2 lookups and you have 1 left today." (`BOTH_SHORT`), before Claude
- the Look beta's "Read with Claude" is 'both' with `look:true` (older apps never send it): `src:'photo'` = picture is the whole item (`lookPhoto`, `NO_TEXT_PHOTO`, `NO_TEXT_PHOTO_LINE`); `src:'closeup'` worded as the old reader
- `look:true` with a type without patterns (`LOOK_FINISH`: shoes, belt, watch, tieclip, cufflinks; else 400): color half + finish half (`finishRules()`, built at first call; `finishSchema`, effort low, 2000 tokens): `material` held to the type's keys (`cleanFinish`), watch `dial`, belt `buckle`; answer {colour, pattern:null, material, dial, buckle, model, lookups} (failed finish as finish:{error…}); still 2 lookups; `tests/lookworker.test.js`
- `tests/describe.test.js` (Claude mocked); `tools/describe-eval.js` holds 45 design cases with accept rules, not in npm test: needs `DW_WORKER`+`DW_TOKEN`, or `--direct` with `ANTHROPIC_API_KEY` (paid calls; ~$1 for `--runs 2`)

### `worker/colormath.js`

- leaf color arithmetic (`rgbLab`, `hexLab`, `dE00`) for describe.js (`hexLab as labHex`) and tools/describe-eval.js (`loadColormath`); core.js keeps the app's copy; `tests/colormath.test.js` checks identical numbers

### `worker/links.js`

- `GET /fetch` (`handleFetchImage`, `fetchLinked`) downloads photo links: public hosts only (`publicHost`: no IP in any spelling, no `localhost`, no single-label or `.local` / `.internal` / `.lan` / `.home` / .corp name), redirects followed by hand (≤5) and each checked, the share image checked the same way, reads capped (15 MB photo, 600 kB page)
- unreachable link (`fetch` throws): 502 "That link could not be reached…"
- tester links counted before fetching (`fetch`: 100 a day, 300 all testers); over it the sentence is in `error`, shown by add.js `fetchPhoto` ("Today’s limit of 100 photo links is used up…")
- only photo types (`IMG_TYPE`: jpeg, png, webp, gif, heic, heif, avif); SVG 415 "That link is not a photo."
- `readCapped` reads a stream to a cap; `readJson(req, limit)` answers `{body}`, `{over: true}` or `{bad: true}`; used by POST / and AI routes (`readAiBody`), /describe, /calendar, /calendar/feed, PUT /render, PUT /cm-shared, people.js `smallBody`, each with its own words and statuses

### `worker/render.js`

- `POST /render` (`handleRender`) makes item pictures only (`{mode:'item'}`, `worker/items.js`); anything else 410 "Outfit photos are no longer made", before the key check; no `OPENAI_API_KEY`: 501; body by `readAiBody`
- outfit photo generation and `/render-queue` / `/render-wait` are gone (owner: "remove the leftovers too"); kept outfit photos still go through `GET`/`PUT /render` (records.js)
- `RenderHub` (binding `RENDER_HUB`): one Durable Object per person (`hubOf(env, ns)`: `renders` owner, `renders:u:<id>:` tester): tester daily counts (`/use`, `/used`), "switched off" (`/off`, `/wipe`), the save lock, and in `renders:logs` the logs; old job records stay until that person's `/wipe` (unread)
- hubCall(hub, path, body) is the one JSON request to a hub (`https://hub` + path; POST with body, else GET), used by `useCount`, `usedOf`, `hubLog`, `saveLock`; `RenderHub`'s fetch reads caps.js `DAY_KEY` and `USE_RE` inside the call only (cycle)
- no new binding or migration: `RenderHub`, `RENDER_HUB` and the `v1` SQLite migration unchanged in wrangler.toml

#### Save lock
- `POST /lock {op:'take'}` → `{ok, tok, last}` or `{ok:false, busy}`; {op:'give', tok, ver} releases (holder's `tok` only), keeping `ver` = `{rev, saved}` as `last`; lease `LOCK_MS` (30 s) in memory, so a killed save blocks that person ≤30 s
- `{op:'hold', tok}` renews for the holder, {ok:false, lost:true} once another took it or it was given back
- `last` is handed to the next save for `LAST_MS` (2 min), memory only (KV may lag ~1 min elsewhere; an object is evicted only after >1 min idle); `/wipe` forgets it

#### Logs
- `logHub(env)` (`renders:logs`) keeps feedback and error reports: POST /log {op:'add'|'get'|'drop', kind:'fb'|'er', days, max, items | id}, a list per UTC day (`log:<kind>:<day>`), index `log:<kind>` = `{day: count}`, one op at a time (`serial`); separate from the owner's hub, so his `/wipe` keeps them

### `worker/items.js`

- item pictures (`renderItem`, `itemPhoto`): a product picture from a text description via OpenAI image generation, or an edit of the item's photo (`ref`), stored under the given key, made at once (old `queue:true` ignored); OpenAI limit 5 min (`OPENAI_MS`)
- key (`renderId`) and photo (`dataUrlToBlob`) checked before counting or paying: bad key or undecodable photo 400
- `kvLimit` is the one "day's KV writes used up" test (worker.js `kvFull`)
- a picture whose save is refused for KV writes is still returned (`stored:false`, `ITEM_LOCAL`: on that phone only), write count returned, item count kept; after that or any refused write (`noteKvFull`) the isolate answers item pictures 429 `kv-limit` (`ITEM_FULL`) before paying, until the next UTC day (`kvFullUntil`, WeakMap per KV binding; caps.js `nextUtcDay`)

### `worker/records.js`

- `GET /blob` (`getBlob`): raw bytes at `blob:<key>` (a master's setup packed for phones), the owner's for everyone (if a blob ever holds anything private, change this); older apps read them; `PUT /blob` gone (405)
- photos per outfit combination (photos.js `comboKey`) as `render:c<16 hex>` in KV (no expiry) and `meta`, never generated twice; GET/PUT `/render?key=` (`getRender`, `putRender`) share between devices; `GET /render?list=1` lists every kept key (failed list 503)
- per-date copies (`render:<YYYY-M-D>`) only via `GET /render?day=` (renderId(o, true)) for older apps, expiring by February 2027; `PUT /render` takes a combination key only; `DELETE /render` 405
- test keys (`c7e57`) expire after 7 days (`renderTtl`)
- `PUT /render` reads ≤4 MB (`RENDER_MAX`; else 413), keeps only a whole `data:image/jpeg|png|webp;base64` picture (`STORED_PIC_RE`), `sig` cut to 2,000 and `model` to 80 characters; `PUT /cm-shared` reads ≤200 KB
- a stamp `t` more than `RENDER_AHEAD` (10 min) past the server clock is kept as that limit; one stamped ahead before loses to any upload
- not done: `GET /render?list=1` is one KV list per app start per person (a read would need an index costing a write per photo); the app asks once per start, not again that day once refused (photos.js `workerList`)
- `recCheck` refuses a backup (PUT /sync in `putWhole`) or delta (POST /sync) holding a record the app doesn't make, by core.js `cleanRecord`'s shapes (plus `dwph:` references): 400 {error:'bad record', what, message:"The backup was not saved: it holds a record the app doesn’t make (…). Update the app and try again."}, backup count returned; backup photos must be whole pictures (`picBytesOk`); stored backups aren't rechecked

#### Masters shared with testers
- `cm:shared` = `{keys, t}` lists exactly the owner's master asset render keys; owner-only `GET`/`PUT /cm-shared` (`handleShared`); a PUT with the same keys writes nothing
- a tester's `GET /render?key=` falls back to the owner's `render:<key>` only with no own copy and the key in `cm:shared` (`sharedKeys`); nothing else falls back
- `cm:shared` read ≤ once a minute per isolate (`SHARED_MS`, `WeakMap` per KV binding); `PUT /cm-shared` updates that isolate at once
- a tester's `GET /render?list=1` adds the `cm:shared` keys (one cached read; counts once against `list`, fallback reads uncounted); a tester's `PUT /render` of a master key only shadows it for them
- `tests/sharedmasters.test.js` (with cm-upload and a tester's page painting against the real worker)

### `worker/holidays.js`

- `GET /holidays?country=XX` (`handleHolidays`): holidays from Google's public holiday calendars for countries Nager.Date lacks (app asks Nager.Date first); tester calls uncounted
- a calendar read up to `HOL_MAX` (2 MB, `readCapped`; larger → next name tried); each country's list (Google's, built-in or none) kept in memory `HOL_MS` (1 h) per KV binding (`holMemo`), not when a calendar was unreachable
- no calendar answers → `BUILTIN_HOLIDAYS` (source:'built-in'): Kuwait's fixed national days and Islamic holidays on expected dates, named "(expected)"; dated to end of 2028, extend yearly (`tests/server-limits.test.js` fails under ~10 months ahead)

### `worker/calendar.js`

- POST /calendar {url, tz, days?, fresh?} (`handleCalendar`): reads a subscription link for the app (no CORS in browsers) → {from, to, tz, events:[{id, title, start, end, allDay, time, location, days}], more}, today to `CAL_DAYS` (60) days ahead in the person's zone; owner or tester
- the link is a secret: POST body only (GET 405), never stored, logged or echoed (fixed error sentences `CAL_MSG`; failed fetch logs only "timeout"/"network"); descriptions, attendees and UIDs never leave the server (ids = `calHash` of UID and instance day)
- https on a public host only (`calUrl`: webcal:// and http:// as https://, links.js `publicHost`, no user:password), redirects by hand and checked (≤5), `CAL_MAX_BYTES` (6 MB), `CAL_FETCH_MS` (15 s); 401/403/404/410 → link no longer works; not BEGIN:VCALENDAR → 422
- no KV: answers cached in memory `CAL_CACHE_MS` (10 min, keyed by hash of who, link, zone, day; `fresh` skips), ≤`CAL_RATE_N` (6) real reads per person per 10 min per isolate (then last answer or 429 "read several times just now")
- parser `calparse.js` (root ES module shared with cal-worker.js; the deploy workflow runs for it): `calParse`, `calEvents` handle folded lines, escapes, all-day dates (DTEND exclusive), UTC, TZID (IANA, Outlook Windows names via `WIN_TZ`, else VTIMEZONE standard offset, else the person's zone) or floating, DURATION, cancelled left out, RRULE (DAILY–YEARLY, INTERVAL, COUNT, UNTIL, BYDAY with ordinals, BYMONTHDAY, BYMONTH), EXDATE, RECURRENCE-ID (moved instance keeps its day's id); a timed event under 24 h is its start day
- speed (free plan CPU): only `CAL_PROPS` parsed, non-repeating events outside the window dropped as read, zone offsets per quarter hour (`tzMemo`): 1.4 MB / 3,000 events ~8-13 ms warm

#### Feed relay
- POST /calendar/feed {url, tk?, etag?, lm?} (`handleCalFeed`): feed bytes streamed back unparsed (`text/calendar`, `x-cal-etag`, `x-cal-lm`, `x-cal-tk` exposed by CORS), 204 on the calendar's 304; same checks, redirects and count as POST /calendar, no KV, link never logged; `tests/calfeed.test.js`
- not an open proxy: only a body starting `BEGIN:VCALENDAR` is relayed (else 422, nothing of it); `x-cal-tk` = HMAC of who and link under the owner's secret (`calTicket`); a link without its ticket counts against `CAL_NEW_N` (4) per `CAL_NEW_MS` (1 h) per person per isolate
- over `CAL_FEED_MAX` (40 MB): 413 ("This calendar is too large to read…") when the length says so, else the read fails when passing it; never cut silently

### `worker/kvstore.js`

- leaf (imports nothing) for backup.js and photostore.js: `SYNC_KEY` (`wardrobe:v1`), `SYNC_NONE`, `kvMeta`, `storedVersion`, `syncVersion`, `BACKUP_MAX`, `PART_MAX`, `partKey`, `isParted`, `asBytes`, `readText`, `SNAP_DAY`/`SNAP_DAYS` (30)/`SNAP_MONTHS` (400), `PH_MIN`/`PH_OLD`/`PH_REF`/`PH_HEX`/`PH_TOKEN`, and by-reference `PV`, `phKey`, `isPv`, `pvMeta`, `asText`, `pvText`, `refsIn`, `refsOf`, `readPv`
- `{rev, saved}` is the key's KV metadata, so `?v=` and the PUT conflict check don't load the backup; `kvMeta(env, key)` uses getWithMetadata(key, {type:'stream'}) so `syncVersion` and `keepSnapshots` don't list KV; a KV without `getWithMetadata` (mocks) lists
- KV holds 25 MiB a value: a backup over `PART_MAX` (20 MiB) is kept in parts (first under the key with `parts:n` metadata, rest as `<key>~<rev>~<i>`, written before the key); `BACKUP_MAX` 48 MiB
- data strings under `PH_MIN` (16384; the 128 px JPEG swatch) stay inline (owner's option A for KV writes; same numbers in sync.js); an older app's small photos by reference in `photos` still taken (`PH_OLD` 256, backup.js `isPhotoOld`)
- an edited old item's swatch under `PH_MIN` goes inline, its old `ph:` left to the clean-up; PNG swatches already stored as `ph:` stay referenced
- not done (option B, not chosen): device-only `photoSm` needs saving without a new stamp and a merge keeping the local copy, else devices re-upload each other's items forever
- `tests/backup-storage.test.js` makes its "worker from before" by setting `PH_MIN` to 256 in `worker/kvstore.js`

### `worker/backup.js`

- `/sync` (`handleSync`, GET/POST/PUT; KV `WARDROBE`): `GET /sync?lite=1&since=` (`syncLiteGet`) reads only the small value; `GET /sync?ph=` (`syncPhotos`) returns photos; `POST /sync` (`syncLitePost`) merges the delta (`mergeLite`), keeps daily copies (`keepSnapshots`), writes once, nothing if nothing new; the app POSTs only after a `lite:1` answer; `putWhole` saves an older app's PUT; `loadAny` = `loadSync` for an inline backup
- imports photostore.js, never the reverse
- `mergeLite` = merge.js `mergeStateBy` with `MERGE_SERVER` (`num`, `lax`, `Date.now`, `drop: sampleOnly`); `liteSig` = `stateSig(s, true)`; imports `../merge.js` for its side effect and takes `stamp` (as `stampOf`), `mergeStateBy`, `stateSig` from `globalThis.DW_MERGE`; `tests/fieldmerge.test.js`, `tests/mergeshared.test.js`
- the owner's "Delete everything" keeps `wiped` = {at} (account.js `WIPED_KEY`); `syncLiteGet` sends it as `wiped` to the owner only, after the `same` answer
- wrong clocks: records, days, settings and deletion marks stamped over `CLOCK_AHEAD` (10 min) ahead are left out (`dropFuture`: `fsOver`, `kseOver`), so crafted future marks delete nothing; stored future stamps are read back at the save time (clampStamps(data, saved, saved+CLOCK_AHEAD), `fsClamp` with `fs.u` equal to it) in `syncLiteGet` and `syncLitePost` and stored so next save; sync.js `clockFix` is the app's side
- no sample piece the owner hasn't made his (`sampleOnly`: `sample` without `sampleMine`) is kept or served: left out of `GET ?lite` (`items`, `idx`), dropped by `mergeLite`; day records naming them stay
- a new `saved` ≥ previous + 1 (`nextSaved`); `POST /sync` whose `baseSaved` differs from the stored `saved` at the same rev (a fork) gets 409, then the app gets everything (`syncLiteGet`'s `all`) and sends what's missing; no `baseSaved` (or 0) taken as is
- the daily copy's day is the app's `day` unless over a day from the server's UTC date (`keepSnapshots`); multi-day tests use days around today; copies carry item count `n` in metadata, listed by `?snaps=1` (`listSnapshots`)
- a roll-back's save (`reason:'restore'`, POST or PUT) marks the backup's metadata `rb` = {rev, to?} (`rollMeta`; `to` = the app's `rollTo` if it matches a copy id); later saves carry it; `syncLiteGet` adds `rolled` = rb when `since`'s rev is below rb.rev; no KV read or write added; older apps ignore it; daily copies don't take it (explicit metadata) (D1-6-04; `tests/rollback.test.js` rollnote, `tests/serverrecord.js`'s last step)

#### Large and old backups
- parted backups: streamed part by part (`storedResponse`, `partedStream`), copied by daily copies (`copyStored`), old parts deleted by a new version (`dropParts`), "Delete everything" takes wardrobe:v1~… too
- a PUT over 20 MiB is never parsed whole (`putParted`, `BIG_HEAD`): sync.js sends `data` last so `baseRev` is in the first bytes (older app, data first: 413 "update the app"); saved only via `scanPhotos` and `putWhole` (record check, write budget); photos uncuttable or rest still over 20 MiB: 413; `tests/rollback.test.js`
- an inline backup (whole, or index form {"rev","saved","index","data"} via `readHead`/`loadSync`) is still read and converted to photos-stored-once at its next save

#### Counting
- tester backups: 30 a day (`EXTRA_CAPS` backup; 300 all testers), counted per save; over: 429 {what:'backup'} "Today’s 30 backups are used up. Your changes are kept on this phone and backed up tomorrow."; any answer that saved nothing (conflict, non-2xx, throw) returns it; a PUT body is parsed before counting (bad JSON 400, uncounted)
- new photos past the day's writes: those that fit are stored, then 429 {what:'backup', write:true} ("…N of M new photos are saved…", `writeBudget`); sync.js pauses to the next UTC day; stored ones skipped next time (`phThere`)

#### One save at a time
- `saveLock(env, ns)` takes the person's RenderHub lock after the body check and count, around the version read, check and write, in `syncLiteSave` and `handleSync`'s PUT (`putWhole`, `putParted`), released in a `finally`
- busy ~3 s (`LOCK_WAIT`) → 409 {error:'conflict', busy:true}; KV older than the hub's `last` (`lockStale`) → 409; apps answer every 409 by asking again, reading nothing from it
- long saves renew (`lk.hold()`, once `HOLD_MS` 10 s passed: after each photo put via photostore.js `putPhotos`' `keep`, and before daily copies and the backup write); lost lease → 409 busy, count and write returned (`leaseLost`), photos left to the clean-up; `tests/savelease.test.js`
- fails open: no `RENDER_HUB`, a throwing hub or unknown answer → save goes ahead unlocked
- costs no KV and 2 hub requests a save (more while waiting/renewing); a race writes 4 KV values for two saves
- `tests/savelock.test.js` (races, stale read, fork, hub down, no binding)

### `worker/photostore.js`

- photos stored once: each is its own KV value `<ns>ph:<hash>` (`phHash`; value = the photo's JSON string; metadata `{t}` = written) and the backup is `{"rev","saved","pv":1,"revs","data"}` with photos as `dwph:<hash>`, metadata `{rev, saved, pv:1}`; the owner's is ~137 KB (16.74 MB whole, 191 photos), about what a later save of the day writes
- a save writes only unstored photos (`putPhotos`; rewritten only when the clean-up has it in view, `ph:gc`'s `cand`/`gone`), photos first, then the small value; an older app's PUT has its photos hashed out by `splitPhotos`
- daily and monthly copies (`keepSnapshots`) copy the small value with `pv:1`, sharing photos
- old form rebuilt on request (`pvResponse`, 8 photos at a time, `{rev, saved, data}` only) for an older app's `GET /sync` and 409, `?snap=` (Roll back) and `putParted`'s 409; `?ph=` reads each photo's own key
- an inline backup converts at its next changing save: all photos stored, its daily copy written small (`storePhotos`), then the new version
- `scanPhotos` cuts a large PUT's photos from the bytes unparsed (a `"data:` string of `PH_MIN`+ characters without escapes, hashed over its bytes)
- never roll the worker back past this without converting backups back: an earlier worker would hand `dwph:` references to apps as photos (photos stay in `ph:`)
- `tests/backup-storage.test.js` (dedupe, older apps, conversion, clean-up safety, either deploy order for the inline swatch)

#### Nightly clean-up
- `gcSpace` per person deletes a photo only when no backup or kept copy refers to it (`refsInUse` reads every `pv` value; an incomplete list deletes nothing), so at two runs a day apart (`ph:gc` {cand: {hash: first seen}, gone}), with its `t` over a day old (`GC_AGE`); rereads each photo before deleting, holds the bytes, rereads backups after and restores any now referenced; ≤`GC_MAX` (200) a run
- also converts inline kept copies, `GC_SNAPS` (2) a run, monthly first, keeping expiry, once the backup is converted (`convertSnaps`); a photo it restores gets the invocation's time as `t`
- the 23:00 cron sends one queue message a person (owner's OK): `photoGcQueue` reads `invites:index` once (`gcSpaces`), sends {gc: ns, at: <cron time>} for the owner ('') and each tester; `runGc` cleans as of `at` (failures logged and acked; next night retries), ~50 KV calls each; without `RENDER_QUEUE` all run in the cron invocation (`photoGc`)

### `worker/people.js`

- `whoIs(env, token)` is the one place that says who is calling, from `x-app-token`: owner when the token's SHA-256 equals `APP_TOKEN`'s (`sha256Hex`, `sameText`; never `!==`) → id 'owner', role 'owner', ns '', caps null; tester when KV has `invite:<sha256 hex of the code>` = `{id, name, caps, created, off}` → role 'tester', ns `u:<id>:`, caps, hash; `off` → 403 'invite off'; replaced → 403 `replaced:true`, no `offWho`
- also holds the plain words (`plainFor`, `PLAIN`, `TECH_RE`), `smallBody`, `ownerOnly`, `INVITE_INDEX`, feedback and error reports; other modules import it only for who and plain words
- tester answers in plain words (`plainFor` in the router's `json`, `viewer` = who asked): an `error`, `detail` or `message` naming an API, provider, secret, binding, the worker, KV, billing or a dashboard (`TECH_RE`) becomes the route's plain sentence (`PLAIN`: photo, tag, pattern, sync, other; `error` → `server`), original logged; sentences written for people (limits, sizes) untouched; the owner sees everything

#### Storage per person
- every data key starts with `who.ns` (`<ns>wardrobe:v1`, `<ns>snap:`, `<ns>render:`, `<ns>ph:`, leftover `<ns>job:`/`<ns>jobfail:`/`<ns>jobrun:`); the owner's ns is empty, so his key names are unchanged (`tests/accounts.test.js`)
- keys in no namespace: `invite:<hash>`, `invites:index` (`INVITE_INDEX`, so `GET /invites` reads one document, no KV list), `feedback:log` and `errors:log` (old, read until they expire), `use:<id>:<day>` (counts without the Durable Object), `push:subs`
- `GET /render?list=1`, `/sync?snaps=1`, `?snap=` and Roll back see only the caller's keys, except the owner's masters in `cm:shared` (records.js)
- for the owner: once the dashboard shows no `job:` keys, `job:`/`jobfail:`/`jobrun:` can leave account.js `OWNER_FAMILIES` (3 KV lists per owner wipe) and `TECH_RE`'s `RENDER_` can go

#### Feedback
- `POST /feedback {text, version, where}` (`handleFeedback`) → `{ok:true}` (1–4,000 characters); `GET /feedback` (owner) → `{items:[{t, name, text, version, where}]}` newest first, last 180 days, ≤500
- feedback and error reports (`handleErrors`) go to render.js's logs object via `hubLog` (no KV write, no `write` count); old `feedback:log` / `errors:log` shown until they expire; without the binding (mocks) the KV document (`logItems`, `logAdd`)

#### Tests
- `tests/serverchecks.test.js`: server edge checks (concurrent log writes, refunds, stamps ahead, capped bodies, dead routes, no garbled characters in server files)
- `tests/accounts.test.js`: owner and two testers on one mocked KV, queue and hubs (isolation, caps, invitations, deletion, the app's invitation and limit messages)
- the owner's path: suites `sync`, `snapshots`, `render`, `render-sync`, `prefetch`, `paste`, `tagging`, `multi`

### `worker/caps.js`

- daily caps: `useCount`, `spend`, `spendEach`, `spendUpTo`, `unspend`, `countWrites`, `usedOf`, `limitBody`, `busyBody`, `utcDay`, `nextUtcDay` (next 00:00 UTC in ms), `INVITE_OFF`, `GET /me` (`handleMe`); imported by tag, pattern, describe, links, records, items, remind, backup
- `GET /me` → `{id, name, role, caps, used, day}` (`usedOf`; owner: `caps` null, `used` all 0)
- testers only (the owner is never counted), per UTC day (`utcDay`): `DEFAULT_CAPS` {tag:40, pattern:10, item:20, describe:40} (tag = POST / and /tag-many, pattern = /pattern, item = item pictures, describe = POST /describe color and pattern lookups, the owner's number); an invitation's `caps` override (`cleanCaps`); an old `photo` number is ignored
- first 7 days after the invitation (`FIRST_WEEK_MS`, `firstWeek`): AI limits, writes and lists doubled, not uploads, feedback, backups, reminder changes, error reports or photo links; `/me` gives `firstUntil`, shown in Connection
- `EXTRA_CAPS` protect KV writes, per tester a day: 60 photo uploads (`PUT /render`), 20 feedback, 30 backups, 20 reminder changes (`push`), 20 error reports, 100 photo links (`fetch`)
- every KV write a tester causes counts (`write`: 200 a day, 400 first week): each new `ph:` photo and the backup (`writeBudget` → `putPhotos`' `allow`), daily copies (`keepSnapshots` returns its writes, `countWrites`, never refused), `PUT /render`, reminder changes, item pictures; `spendEach` takes several counts or none, `spendUpTo` as many as are left
- KV lists count (`list`: 30 a day, 60 first week): `GET /render?list=1`, `/sync?snaps=1`
- all testers together (`ALL_CAPS`: tag 150, pattern 40, describe 150, item 60, upload 300, feedback 100, backup 300, push 200, errors 100, fetch 300, write 450 so the owner keeps over half the free plan's 1,000, list 150; JSON variable `TESTER_DAILY_TOTAL` overrides any), counted as tester `all` (hub `renders:u:all:` or KV `use:all:<day>`) after the tester's own; over it: refused in plain words (`all:true`), tester's count returned; also set budget limits on the OpenAI and Anthropic accounts (this bounds only testers)
- over a cap: 429 {error:'limit', what, cap, used, message, detail}, a plain sentence ("Today’s limit of 20 item pictures is used up. It starts again at midnight UTC.", `CAP_WORDS` names each cap); `detail` repeats it since tagging errors show `detail`
- `spend(env, who, what)` counts before the AI call, answers null or `{status, body}`; `unspend` returns both the tester's and `all` counts on failure
- counts live in the tester's `RenderHub` (`POST /use {what, n, cap, day}` → `{ok, used}`, stored as `use` = {day, n:{…}}; GET /used?day=): no KV write per AI call; without `RENDER_HUB`, `useCount` uses KV `use:<id>:<day>` (3-day TTL); hub down: counted calls 503 (`busyBody`)

### `worker/invites.js`

- owner only (`handleInvites` reads the list, then `invitesGet`, `invitesPost` or `invitesDelete`): `POST /invites {name, caps?}` → `{id, code, name}`, code 32 URL-safe characters from 24 random bytes, shown once, only its hash stored; `GET /invites` → {invites:[{id, name, caps, created, off, used}], day}; `MAX_INVITES` 30 active
- `DELETE /invites?id=` (Revoke) writes `invite:` with `off:true` first, then tells the hub (POST /off: `spend` answers 403 at once); other routes see it when KV does (≤1 min elsewhere)
- `POST /invites {reissue: id}`: new code, same account (`id`, backup, caps, first week); `invite:<new hash>` gets the record, `invite:<old hash>` becomes {replaced:true}, the entry takes the new `hash`, old ones in `prev`; 3 KV writes; switched off → 400; the old phone is told once "Your invitation link was replaced by a new one…" (sync.js `endedTold`)
- DELETE /invites?id=&purge=1: switches off, deletes everything under `u:<id>:` (queue finishes large ones), their feedback and today's count, removes them from the list; the code stays refused

### `worker/account.js`

- `DELETE /account {confirm:'delete'}` (`handleAccount`) → `{ok:true}`, only the caller's data: a tester's `u:<id>:` keys (photos too), `invite:` record and `invites:index` line, feedback and log entries (POST /log {op:'drop', id}), hub storage, push subscriptions (`dropPush`, `dropTesterExtras`, `dropPrev` for old codes); the owner's `OWNER_FAMILIES` only (backup, `snap:`, `render:`, `ph:`, `blob:`, `cm:shared`, retired `job:`, `jobfail:`, `jobrun:`), never `u:`, `invite:`, `invites:index`, feedback or error reports
- the owner's "Delete everything" leaves `wiped` = {at} (`WIPED_KEY`), which `wipeSome` never deletes
- `wipeSome(env, ns, budget)` deletes a part (`WIPE_NOW` 300 KV calls in the request, `WIPE_PART` 500 per queue message); the queue finishes the rest ({wipe:'owner'|'u:<id>:', n}, `runWipe`); without a queue the answer has `more:true` and the same call deletes the next part
- a tester's deletion writes `invites:index` first, then deletes `invite:<hash>` (refused there: nothing changed); after the code is gone a failure goes to the queue delayed to just after 00:00 UTC (`resetDelay`, ≤12 h), answering {ok:true, later:true}

### `worker/remind.js`

- `GET /push?endpoint=` → `{key, on, time}` (key null without VAPID keys); `POST /push {endpoint, time, tz, dates}` (`handlePush`) switches on or updates, `{endpoint, off:true}` off; one KV document `push:subs` (`PUSH_KEY`, `PUSH_MAX` 200); tester changes counted (`push`, 20 a day)
- `POST /push` changes only the caller's own subscription (same address and `x.ns === who.ns`)
- `sendReminders` (from `scheduled`): each phone whose local time (`localNow`) falls in the window, on a date the app gave, once a day (`last`), gets a bodyless push signed with VAPID (`vapidAuth`: ES256 JWT, `aud` = push service origin); 404/410 drops it
- the cron rereads `push:subs` just before writing and applies only its own changes (`last` for unchanged address and time, removal of gone ones): one extra read on a run that sent; a change in between can still be lost (no compare-and-swap)
- window (`dueDay`): the local clock from 15 min before to now, so 23:46–23:59 fires at the 23:45–00:00 run (for the day before), a skipped hour fires at the run jumping over it, a repeated hour sends once; `tests/workerfix.test.js`
- secrets `VAPID_PUBLIC_KEY` (base64url 65-byte public point), `VAPID_PRIVATE_KEY` (base64url 32-byte scalar), variable `VAPID_SUBJECT` (the app's https address); `tests/remind.test.js`

### `native/`

- the iOS app (plan: C:\code\appstore\PLAN.md): the web app's files in a Capacitor shell, served from `capacitor://localhost`; not served by GitHub Pages, not in sw.js `ASSETS`, so no `CACHE` rule; tests/impact.js `NATIVE`: a change here alone selects no test
- `native/package.json` (own `package-lock.json`, `npm ci` in native/) holds Capacitor 9 (core, ios, cli) and the plugins filesystem, share, local-notifications, splash-screen, geolocation; the root package.json is unchanged
- `native/capacitor.config.json`: appId `io.github.marshalneubauer.dailywardrobe`, appName "Daily Wardrobe", `webDir` www, `ios.contentInset` never, background #101820; Xcode scheme stays "App"; never set `server.url` (a "repackaged website" rejection)
- `node native/copy-web.js` copies exactly sw.js's `ASSETS` into native/www/ (git-ignored), writes `native-build.json` ({web, cache}), then `npx cap sync ios`; `--smoke` adds the smoke check, `--no-sync` copies only
- `native/ios/App/` is the Xcode project (Capacitor 9's SwiftUI template, Swift Package Manager, no CocoaPods), committed; `App/App/public`, `config.xml`, `capacitor.config.json` and `CapApp-SPM/symlinks` are made by `cap sync`
- `cap add ios` runs on Windows up to the plugin links (symlink EPERM): Package.swift's plugin list comes from the macOS runner's `cap sync` (the `ios-project` artifact); commit that file from the artifact when the plugins change
- Info.plist holds the usage strings (camera, photo library, photo library add, location when in use, and location always with the same text: the app asks only When In Use, but the geolocation library references requestAlwaysAuthorization, so Apple's scan wanted it, ITMS-90683) and `ITSAppUsesNonExemptEncryption` false; the camera ends the app without `NSCameraUsageDescription`; `native/ci/smoke-report.js` fails the run if one is missing
- launch screen: `LaunchScreen.storyboard`, #101820 with the `Splash` image (icon-512.png) centered at 160 pt; app icon `AppIcon-1024.png`, icon-512.png enlarged on the PC (HighQualityBicubic, 24-bit RGB, no alpha; the owner's OK and rights, 2026-12-08; made by C:\code\appstore\store\make-icon.ps1)
- `native/version.json` `marketing` is the store version (raise by hand per release); build number `<CACHE number>.<run number>`
- iPhone only (`TARGETED_DEVICE_FAMILY` 1; owner's D7): no iPad screenshots or layout review needed
- App Store Connect record "Daily Wardrobe Planner" (SKU dailywardrobe; "Daily Wardrobe" was taken), home-screen name `CFBundleDisplayName` "Daily Wardrobe"; individual team in the repo variable `APPLE_TEAM_ID`
- ios.yml `upload` (N7): key file in `$RUNNER_TEMP` (removed by an always() step, key and issuer IDs sed'ed out of the kept logs), an unsigned Release archive (a signed one needs a development profile, which Apple refuses to a team with no registered devices), the archive's checks in the summary (name, icon, launch screen, versions, encryption, iPhone only, a purpose string for each permission framework or API the binaries link, as Apple's scan does; a failed check fails the step), export signed automatically (`-allowProvisioningUpdates` and the API key) with destination upload, the signing from `DistributionSummary.plist`, then `native/ci/asc-build.js` (ES256 JWT from the same key) waits up to 30 min for the build's `processingState`
- the worker answers store builds up to 3 releases back (see `worker.js`, "store builds stay answered"); the app is to send `x-app-version` (its `CACHE` number) on every worker request in native mode only (not sent yet: App Store run N2); until it does, `MIN_APP_VERSION` must stay unset
- `.github/workflows/ios.yml`: `simulator` on pull requests touching native/ or the workflow and "Run workflow" (upload unchecked): `cap sync`, simulator build, `native/ci/smoke.sh`, summary; `upload` on tags `ios-v*` or "Run workflow" with upload: ends successfully doing nothing without `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8` and `APPLE_TEAM_ID`; `native/ExportOptions.plist` (app-store-connect, destination upload)
- a pull request's ios.yml run never fails on GitHub (the owner: "stop GitHub from emailing me when a test fails"): `devices` and `simulator` have `continue-on-error: ${{ github.event_name == 'pull_request' }}`, so the run ends successful while a failed job keeps its red X and summary; read the `simulator` job's conclusion (gh run view --json jobs), not the run's; "Run workflow" and `ios-v*` tags still fail and email
- the smoke check (`native/smoke/smoke.js`, `smoke-worker.js`; only in `--smoke` builds): after `appReady` checks the app's three module workers, WebGL2 on the page and in a worker, Cache Storage (relative and https keys), IndexedDB (objects and Blobs), storage, a photo through Add's file input (`HOOK.queue`), then lays a camera input under the screen for the workflow's tap (idb); writes Documents/dw-smoke.json (Filesystem plugin), a `DW-SMOKE` console line and an overlay; the `smoke` artifact keeps it with two screenshots and the logs
- found in the simulator (iOS 26.2, iPhone 17 Pro, run 47897030708): the app starts (`appReady` in ~0.25 s) on `capacitor://localhost`; no `navigator.serviceWorker`, so sw.js never registers; the user agent says "iPhone OS 18_7" (WebKit's frozen UA), `navigator.standalone` false
- asm-worker.js, analysis-worker.js and cal-worker.js start as module workers and answer; asm-worker.js reports `gl:true` (WebGL2 in OffscreenCanvas in the worker; Apple GPU, max texture 8192 in the simulator)
- Cache Storage exists, but a relative key (tag-request.js `new Request('tagimg/<id>')`, resolved to capacitor://) is refused ("Request url is not HTTP/HTTPS"); an https key works, on the page and in a worker: the kept sharp copies and other `caches` uses need https keys in native mode (N2)
- IndexedDB keeps objects and Blobs; localStorage and sessionStorage work; `navigator.storage.persist` exists (`persisted` false), quota about 10 GB
- Add's file input takes a photo (a card with its picture); `navigator.share` and the clipboard exist; `Notification` and `PushManager` don't (reminders need local notifications, N5)
- a file input's `click()` from code opens nothing (WebKit wants a real tap)
- a real tap (idb, run 47903364250) on a `capture="environment"` input opens iOS's menu, "Photo Library" and "Choose File" (no "Take Photo": the simulator has no camera), and the app keeps running; the camera itself is checked on a phone (N8)
- `window.Capacitor.Plugins` holds Filesystem, Geolocation, LocalNotifications, Share, SplashScreen and the built-ins (CapacitorCookies, CapacitorHttp, Console, SystemBars, WebView); a plain page script calls them with no bundler (the smoke check's `Filesystem.writeFile`)
- the splash screen hides itself 500 ms after launch (`launchAutoHide`; Capacitor logs that the page should call `SplashScreen.hide()`)
#### the iPhone Duo (N12)
- ios.yml's jobs run on GitHub's `xcode-27` runner with its newest Xcode 27 (27.2, iOS 27.2 SDK); macos-15 and macos-26 have Xcode 26 at most and no Duo simulator (run 47998031056)
- Apple's Prepare page (developer.apple.com/iphone-duo/prepare): an app built with the iOS 26 SDK runs on the Duo at a familiar iPhone size, centered on the inner display and left of the status bar outside; the iOS 27 SDK fills most of the inner display; 27.1 and later fill both, edge to edge
- the `iPhone Duo` simulator (iOS 27.1+, iPhone19,4) has two displays, 1398x2034 (outer, `--display=1`) and 2007x2853 (inner, `--display=3`); `simctl io screenshot` needs `--display` on it (smoke.sh `shot`); simctl has no fold or posture command, so CI runs on the outer display only
- in the app on the Duo's outer display (run 48002236908): viewport 466x678 CSS px at 3x, safe areas top 0, right 84 (the status bar and camera column), bottom 34, left 0; the inner display's viewport and insets are not measured (Safari 27.1 reports 669 wide upright, 951 in landscape)
- Info.plist needs no Duo key; Apple: the inner display ignores the supported orientations
- the smoke check's `layout` / `layoutToday` steps record viewport, scale, safe areas and whether the content column and tab bar fit (`layoutFits`); `SMOKE_DEVICE` picks the device type, the runtime is the newest that runs it (Xcode 27 adds a Duo-only runtime)
- a new iOS 27 simulator's notification service (SpringBoard's) answers no one, the app and system daemons alike, until 9-18 minutes after the simulator is created; then every waiting request answers in the same second (`notify.log` of runs 48029952496, 48055214470, 48069682552)
- it comes up a few seconds after ScreenTimeSettingsAgent first runs (SpringBoard logs "Managed profile was changed", then loads its notification store; run 48069682552); the host is short of memory meanwhile (about 100 MB free, compressor growing)
- so ios.yml boots the first simulator in the background before the build (`smoke.sh --boot <out>`: `udid.txt`, `created.txt`, `booted.txt`, `boot.done`, `boot.txt`), the Duo after it (two at once took 580 s to boot and one's service never answered; job `timeout-minutes` 80), and smoke.sh starts the app only once `notify.log` shows the service answering (`NOTIFY_UP`, up to `NOTIFY_WAIT` 1500 s from creation; `notify-ready.txt`, printed in the summary); not answering by then, the app starts anyway and the reminders step fails
- smoke.js still asks the service as the check starts (`notifyReady`, up to `NOTIFY_READY_MS` 300 s, `readyMs` in the summary), and the reminders step then wants each call within 100 s; ios.yml `SMOKE_WAIT` 480
- smoke.sh keeps the notification service's own log (`notify.log`: usernotificationsd and the UserNotifications subsystem)
- while it waits smoke.sh keeps the host's busiest processes once a minute (`load.txt`)
- App Store Duo screenshots (optional): 2007x2853 and 1398x2034, made by C:\code\appstore\store\make-screenshots.js with the outer display's insets
#### native mode in the web code (N2)
- core.js `isNative()` = `globalThis.Capacitor.isNativePlatform()` (false in browsers, workers and Node); `nativePlugin(name)` gives a plugin or null; `Capacitor` is in tests/bridge.test.js `GLOBALS`
- in the app `homeStandalone()` and `standaloneApp()` are true, so no Home Screen step, sheet, About button, Safari notes (account.js, sync-status.js, kit.js `safariRemind`) or the reminders' Home Screen line
- links people share use `appBase()`: `APP_PUBLIC` (https://marshalneubauer.github.io/DailyWardrobe/) in the app, the page's own address on the web (core.js `myInviteLink`, account.js `inviteLink`)
- Cache Storage keys go through core.js `keepKey(path)`: relative on http(s) as before, under `APP_PUBLIC` elsewhere (tag-request.js, remind.js); cal-worker.js `keyOf` has the same rule
- Download backup (backupfile.js `nativeBackup`) and the import template (kit-import.js `kitTemplateNative`) go through core.js `nativeSaveFile`: Filesystem `writeFile` to CACHE, then Share with `files`; a closed sheet keeps nothing (no `backup_file_at`)
- the Packing list's Share uses the Share plugin in the app (pack.js `packCanShare`)
- in the app every request to the server carries `x-app-version` (sw.js CACHE's number, the server's `MIN_APP_VERSION`): app.js wraps the page's fetch (core.js `toServer`: the request has `x-app-token` or goes to `worker_url`'s origin; `appVer`, `withAppVer`), asm-worker.js its own picture fetches (`asmFetch`, by its capacitor:// address); other sites and the web send nothing new; `<img>` loads can't carry it
- "Use my location" uses the Geolocation plugin in the app and keeps 2 decimals (coarse location for the App Privacy label); the web keeps 3
- About in the app (about.js): "Version N (build N.run)" from `native-build.json` (copy-web.js `build`, from `GITHUB_RUN_NUMBER`), no Check for updates, no Update, no update checks; the Privacy fold's "Privacy policy" link (`#about-policy`, hidden on the web)
- the start-up card in the app says "Something in this version is broken. Update the app from the App Store, or reinstall it. Your wardrobe is safe on this phone." (index.html's catcher reads `Capacitor`)
- the web app behaves as before outside the app; `tests/native.test.js` (both engines) stands a Capacitor with the three plugins in; the smoke check's `nativeMode` step checks the real app and fails the ios.yml run when it fails

### `privacy.html`, `support.html`

- the App Store's privacy policy and support URLs (GitHub Pages: /DailyWardrobe/privacy.html, /support.html; drafts and owner review in C:\code\appstore\store\); standalone pages with inline styles in the app's colors and type, light and dark; not in sw.js `ASSETS`, so no `CACHE` rule
- the policy names Anthropic (photo reading), OpenAI (only on Generate item pictures) and Cloudflare (the owner's choice, 2026-12-08; the app's own screens still say "a cloud hosting company"); no "Claude" in either page
- the seller's name, the public contact email and the effective date are the owner's (2026-12-08); no phone number goes in the repo

### `README.md`

- covers what the app is, joining by invite link, privacy, hosting (GitHub Pages + the Cloudflare Worker), running the tests

## Testing

`npm run test:all` (`node tests/run.js`) serves the repo, drives it in headless Chromium and checks rendering, swipe/layout on phone and iPhone Duo viewports, the planner against an independent rule checklist, belts/leather/metals, the outfit score, photo-less adding, pattern detection, and the worker with mocked bindings. Add a check for every behavior you change, in its feature's `tests/*.test.js` file.

#### Running tests
- `npm test` = `node tests/run.js --changed` (only tests a change can affect); `--changed --list` only says what would run; `npm run test:all` runs everything.
- `NO_IMPACT=1` turns recording off; `TEST_BASE` set to a commit compares with that commit.
- Docs-only changes (`*.md`) need no `npm test`: outside the fingerprint, and no test reads README.md.
- `npm run test:webkit` (`node tests/run.js --webkit`, or `TEST_BROWSER=webkit`) runs every test on Playwright's WebKit, no map, no selection; the owner uses only Safari on an iPhone, so run it after changes to touch, focus, storage or layout.
- Cloud containers lack WebKit: `node /opt/node-tools/node_modules/playwright/cli.js install webkit` then `… install-deps webkit`; a reclaimed container loses it.
- Linux WebKit is not iOS Safari (no safe areas, URL-bar resizing, momentum scrolling, ITP, 7-day storage eviction); the phone is the last check for those.
- `npm run gaps` (`tests/gaps.js`): top-level functions and `styles.css` rules no test reaches, from the committed map.
- In a worktree whose `node_modules` is a junction to the main checkout's, `npm install` replaces the junction: copy the package into the shared folder and restore the junction.

#### Both engines (`tests/webkit.js`)
- A Chromium+WebKit file takes `engines` from run.js (its `module.exports` function names `engines` and loops its [eng, launch] pairs), never `require('playwright').webkit.launch()`.
- `engines`: one shared WebKit per process with the fixed plan, painter off and the file's flags on every context, like Chromium; under `--webkit` only the WebKit half runs; WebKit contexts aren't recorded (CDP is Chromium's).
- `tests/webkit.js` stands in for Chromium-only parts: CORS-free mocks (headers added, preflights answered), CDP touches (synthetic touch events, a tap also clicks, no native scrolling), service workers blocked (one in control stops WebKit routing POST/PUT to mocks).
- Expected WebKit harness failures: native scrolling under a swipe (`shopswipe`, `wardrobetap`), `sw.test.js`, and "access control checks" from fake hosts asked from a Web Worker or sw.js.
- about.js's sw.js fetch cut by a reload is the WebKit page error "…/sw.js[?check=<n>] due to access control checks."; `tests/webkit.js` (`SW_CUT`, `quietSwCut`) drops exactly that from every WebKit page's `pageerror` and console-error listeners, so tests need no filter.
- **WebKit halves in `npm test` only for page changes** (owner's choice; `webkitWanted` in run.js): when the change touches a `sw.js` `ASSETS` file other than the compute-only `PURE` scripts (planner-rules.js, planner-dials.js, planner.js, core.js, analysis.js, analysis-worker.js, detect.js, srgb.js, merge.js, migrate.js, asm-worker.js, sw.js), or `tests/run.js`, `tests/webkit.js`, `tests/fixedplan.js`, `package.json`.
- Otherwise only an edited dual file's own WebKit half runs; `npm test` prints a "WebKit: …" line saying which and why; if the change is unknown, all run.
- `npm run test:all`, `npm run test:webkit` and runs by name always run WebKit halves; `TEST_WEBKIT=1` forces them in `npm test`, `TEST_WEBKIT=0` drops them from `npm test` and runs by name.

#### Service workers in tests
- The runner blocks service workers in every Chromium context it hands a test (`serviceWorkers:'block'` under the context's own options; built-in suites too), as `tests/webkit.js` does for WebKit.
- A service-worker test says `module.exports.serviceWorkers=true` (`sw.test.js`, with its own server).
- A test that holds, refuses or swaps a page file with a route (`ctx.route`, `page.route`) needs them blocked: a controlling sw.js answers from cache and the route never sees it.
- The test server (`tests/run.js` `server`) maps a folder address to its `index.html` by the address, not the joined path (Windows `path.join` ends in a backslash, `./` was 404); `tests/modload.test.js` checks `./` is served and no service worker registers.
- `tests/tabload.test.js` checks on each load that its held file (first after start.js's import graph in run order) reached its route once and was held.

#### Parallel runner
- `tests/run.js` gives every `tests/*.test.js` file one shared Chromium per worker process, a fresh context per file (a file's `chromium.launch()`/`close()` touch only its contexts); no test file launches its own browser (only `tests/replay` and tools tests spawn).
- Worker processes (`node tests/run.js --worker`): cores minus one, at most 16 (more starved the machine); `TEST_JOBS=<n>` sets it; `TEST_JOBS=1` runs serially in one process, printing as it goes.
- Each worker has its own server, Chromium (started eagerly), recorder and Node coverage, one test at a time; built-in suites are handed out like files.
- A test's lines print together when it finishes ("• name", then checks); the parent sums counts, writes `tests/impact.map` once at the end, prints the slowest files.
- Slowest tests start first, by last run's times (`dw-test-times.json` in node_modules/.cache, never committed).
- A dual file runs as two tests side by side: Chromium half under its name, WebKit half as `<file> · WebKit` (`DUAL`, `WK_HALF`, `RUNS` in run.js); the WebKit half has no map line and runs whenever its file is chosen (`withHalves`); under `--webkit` a file is one test.
- The Back checks are three files (`backgesture.test.js`: tabs and layers with nothing under; `backgesture-over.test.js`: over Settings and Add; `backgesture-item.test.js`: item sheet and nested stacks), each running its parts of `tests/backgesture-parts.js` (`run(parts, t)`, `PARTS`), so none is the cloud run's critical path.
- A dying worker fails its current test and is replaced; a file that can't load (syntax error) fails "threw" at once.
- A test over `TEST_FILE_TIMEOUT` seconds (900; 0 = none) fails "timed out after N s" with its output so far; its worker leaves (closing browsers) and is replaced; parallel runs only.
- An unhandled rejection fails the test it happened in, with its stack (`unhandledRejection`); one after its test ended is reported under the previous test's name.
- Every local test server takes its port through `listenSafe` (`tests/safeport.js`): a port on `UNSAFE_PORTS` (the Fetch standard's bad ports) is closed and another asked for.
- `tests/safeport.test.js` checks the list against Node's fetch and Chromium (asking `bad.invalid:<port>`), loads the app in a fresh page after, and checks no test or tool calls `listen(0)` itself or uses a listed fixed port.
- `tests/side.js`: `side(list, fn, n)` runs a test's independent pieces ≤n at a time, throwing the first error once all ended.
- `parts(t, [[name, part]…])` runs a joined file's parts side by side, each given `own(chromium)`, whose `close()` closes only that part's contexts; a throwing part reports `threw (<name>)`.
- Page tests mostly wait (`settle` on a sheet slide ~330 ms each; tap guards), so side by side pieces take the longest one's time; same checks, only output order changes.
- In use: editorrework's three sizes, wardrobetap's sizes, Add cards and parts, csp's painters and plants, and the parts of setup, a11y and addcards.
- `parts` only for parts that change nothing in Node itself (`globalThis.fetch`, `Date.now`, `process.env`, module state): invite, backup-storage, calendar, month, server-limits … stay sequential.
- Nor for frame-by-frame motion checks: `folds.test.js` failed "the calendar card moves smoothly" side by side; its parts run sequentially.

#### One test run at a time (`tests/testlock.js`)
- Owner's choice: every run that runs tests (`npm test`, `test:all`, `test:webkit`, by name; not `--list`) first takes `os.tmpdir()/dw-test.lock` (pid, start, worktree, branch; `TEST_LOCK_FILE` overrides), shared by all worktrees.
- A held lock: the run waits and says so ("waiting for the test run in <worktree> (<branch>, pid …, 4 min)"), checking every 3 s; never kill another session's run for it.
- A stale lock is taken over, said so: dead pid, untouched 5 min (holder touches every 15 s), or older than `TEST_LOCK_MAX_AGE` (90 min).
- After `TEST_LOCK_WAIT` minutes (5; 0 = don't wait), or if the lock can't be written, the run goes ahead with ≤8 at a time (`fallbackJobs`: fewer when other such runs exist, listed as `dw-test.lock.<pid>`).
- `TEST_LOCK=0` skips the lock and busy-machine cap; `TEST_JOBS=<n>` always sets the number; a nested run (`TEST_LOCK_HELD`) never waits for its parent.
- The lock goes on end, failure, Ctrl+C or kill; workers exit with their parent (`disconnect`), Playwright closing their browsers.
- Busy machine: just before tests start the runner samples processors 0.5 s (`busyCap`); over a third in use → idle cores less one (≥2), said so ("the machine is already busy (60% …): 11 at a time instead of 15").

#### Timing and flaky tests
- After a tap, wait with `settle` (passed to every test file), never a fixed `waitForTimeout`: returns once no animation runs and the scroll is still (4 frames; on WebKit also 2 frames ≥100 ms apart), waiting up to twice the ms given (`DEBUG_SETTLE=1` logs each).
- A test failing while others run reruns alone after the rest (`RETRY_MAX` 5 at most); only that run counts; the summary names it ("failed with other tests running, passed by itself") and ends "N flaky (passed on retry)".
- When so named, make the check wait for its condition (`settle`, `waitForFunction` on what the next check reads, a short polling loop, never a fixed time): tests must not need a quiet machine.
- Fixed sleeps only as part of a gesture (long press, touch-move pace, double tap gap) or to see that something does not happen.
- Speed budgets scale: `pace(page)` (`tests/pace.js`) times fixed page work (median of 7) against the owner's PC (`PACE_REF` 38 ms) giving a factor ≥1; allowed = budget × factor, both printed; used by mannequin (150 ms), scoredials (rank at 4x CPU, 900 ms), mqcloth (50 ms), ocpblouse (4000 ms), colnew, back.
- `holds(page, fn, arg, ms)` (`tests/pace.js`): true once the condition holds within ms (4 s), for layouts settling after a timer.
- Sync-request counting tests quiet the devices first (`tests/sync.test.js`: `quiet` = no sync running and `stateSig` unchanged over eight checks 120 ms apart, each after an idle moment (deferred writers wait for one, up to 600 ms); `settle` syncs both until they match; `hush` cancels a scheduled backup) and count one device's requests: a sync bringing changes redraws Today, which records the day (`recordRun` in today.js) and schedules a backup.
- `backup-storage`'s `quiet` also cancels a scheduled sync each look; daysoff's `__syncAs` waits for quiet and clears the timer; connrole's `idle` wants four looks 150 ms apart without sync (start-up's sync is 300 ms after `connRestored`), then cancels the scheduled one.
- Setting `items` or `dayRecs` in memory with a mock that can sync (`env` has `WARDROBE`): make the mock refuse `/sync` (503, as `itempics`, `queue`) unless testing sync, since the start-up sync (300 ms after the database opens) merges in what's saved.
- Set a page's worker with `addInitScript` before the one load, not on a first page then reload (its delayed start-up can run first).
- Clear stored state in an init script once (a sessionStorage mark) before the one load, not by reloading a starting page (wardrobe's `ward_sort`).
- `window.appReady` is set once kept photos are loaded (`loadRenders`, which resets `renders`) and every script ran (`afterDom`, DOMContentLoaded): put photos into `renders` after it.
- Date-dependent tests fix the clock (`watchmatch` failed on every 12th).
- A "short drag" must not be a flick: `monthswipe` paces its 40 px drag at 30 ms a move, as `monthRelease` turns the month for >30 px at >0.5 px/ms.
- Gestures take speed from `e.timeStamp`, not `Date.now()`; `tests/shopswipe.test.js` gives every CDP touch its own `timestamp`, so speed is load-independent.
- A test's "kill" (reload) first stops the page keeping anything (`addRestoreState='killed'`, `addcards`'s kill checks, `nu2fix2`'s `restart`): a reload lets the dying page's handler save, a kill never does.
- Toasts: uniform reads the words the moment it shows and focuses Undo, which keeps a toast up (`toastOff` in toast.js) as a finger would.
- A check after a tap waits for the stored change and its redraw together (`kitsetup-taps`: the item sheet redrew late on a loaded machine); pickerfocus waits for the old control to leave the page before its 500 ms; both give actions 20 s and loads 60 s (8 s ran out).
- picker.test draws Today until the day is recorded with its pieces and at rest (`recordRun`, idle moments; the recording waits for the first pull and a drawing) before a "nothing is saved" check, and compares the day record without its stamps; its past-day check waits for Nov 9's record, not 400 ms.
- `actsindex`'s `tap` and uniform's `press` give targets 20 s to be visible and still; errreport waits ≤5 s for the error to be marked sent; `sw.test.js`'s same-version takeover gives the earlier worker 20 s.
- `addsheet`'s `rise` reads the sheet's position the moment the page changes (MutationObserver, before any frame): busy WebKit draws a slide's first frame late.
- `retry.test.js`'s "no service worker" case has its own server (`swServer`) so earlier service workers can't take the broken copy; it counts core.js requests (`st.served`).
- calfeed's relay CPU budget (<5 ms a read) keeps the lowest of up to three readings and on a busy machine allows up to 3× the test's own reading of the same bytes.
- Reading stored settings after a sync: accept either device's newer stamp (safetysync), or read until caught up (dress, ≤5 s).
- `tools/upload-budget.js` treats EPERM/EACCES (a lock file being deleted on Windows) as a held lock.
- `csp.test.js` keeps its Node fetch stand-in for the whole test, as other worker tests do.
- Not settled: daysoff's "the holiday list refreshes after a month, after a sync" failed once on a busy cloud shard; its message prints `n`, `skip`, `fresh`, `synced` for next time.

#### The impact map and selection (`tests/impact.js`)
- While a test runs, `tests/impact.map` records every top-level function it runs (app scripts via CDP coverage, worker.js and worker/ in Node), every `styles.css` rule applied to an element, files its pages were served (`<loaded>`), and files it read or ran in a Web Worker (`<any>`).
- The recorder loads the worker in Node before any test (`prepare`) and credits what ran then to every test running any of it (Node loads a module once per process).
- Child processes too: the recorder patches `child_process` (`spawn`, `spawnSync`, `execFile`, `execFileSync`, `fork`), notes repo files on the command line, and gives Node children `tests/childrec.js` (`NODE_OPTIONS=--require`) to write the repo files read; subfolder files (`tools/*.js`, fixtures) enter as `<any>`.
- Chromium answers no coverage request while a load is pending and drops the old document's, so the recorder reads it just before `goto`/`reload` and before a page or context closes (`recorder`); other navigation loses earlier coverage.
- The map adds up per test, except a passing test's whole-file entries (`<any>`, `<loaded>`), which are this run's; gone names and tests are dropped (`save`); parallel and serial maps differ only in timer-fired functions (selects more).
- Helper modules a test requires from tests/ (`require('./webkit')` and theirs) are added from its source every run (`helpersOf`).
- `relOf` turns `\` into `/` so Windows `node_modules` paths stay out.
- `scan` blanks an ES module's `import …;` and `export … from …;` to spaces (offsets kept) before compiling, so worker.js, worker/*.js and module workers are read per function; an import-line edit is top-level code (`tests/impact.test.js`).
- A change = `git diff` against `origin/main` (committed, uncommitted, new files) turned into edited top-level functions and CSS rules (`jsImpact`, `cssImpact`); a test runs when it uses one, reads the file, was edited, or isn't mapped yet; comments and spacing select nothing.
- A changed top-level constant is followed by name to functions and constants naming it in scripts sharing its scope (`follow`; all worker files for the worker), and to test files naming it.
- A test file can exclude a name from that with `module.exports.ignoreNames=['CACHE']` (`namedBy`), as `impact.test.js` does (its `CACHE` lines are a made-up sw.js).
- Un-narrowable changes select every test loading the file: other top-level code, `index.html`, a new selector no plain rule covers, an `@media` condition, a script V8 can't parse.
- A top-level IIFE (`(()=>{…})()`) has its functions recorded and selected as units `<block>>name` (`units`, `kids`, `flat`); the block's own name (`@{<its first statement>}`) is its load-time code, so editing that, adding a listener, or adding/removing a block selects every test loading the file.
- A listener in a block is named after the code before it (`@el.addEventListenertouchmove`); two alike share a name (selects more).
- A new selector applies only where its last compound matches: if an old unconditional rule's plain selector asks no more than that compound (`.head` for `.sheet .head::before`), only tests that used that rule are selected (`within` in `cssImpact`); otherwise every test loading the sheet.
- A class inside `:not(…)` doesn't make a rule "for a new class"; `selNeeds` reads only what an element must have, outside brackets.
- A whole `@media` block added or removed counts as its rules; an edited condition is the whole stylesheet.
- A changed `@keyframes` selects only tests using a rule naming it (`kf` in `cssScan`); other at-rules (`@font-face`, an `@media` condition) are the whole stylesheet.
- After merging `main` in, `select` finds the branch's newest pre-merge commit whose fingerprint is in the map (`lastPass`) and runs tests selected by both the incoming change (`impactOf` from that commit) and the branch's own (from `origin/main`); a file changed on both sides (docs and map aside), or an incoming change selecting everything, runs the branch's whole selection.
- `FULL` (selects everything): `tests/run.js`, `tests/impact.js`, `tests/fixedplan.js`, `tests/childrec.js`, `tests/webkit.js`, `package.json`; also a missing map or missing `origin/main`.
- A change to any file the browser gets also runs the built-in suite "renders the outfit without errors"; `sw.js` is otherwise covered only by `tests/sw.test.js` (service-worker code isn't recorded).
- `npm test` fetches `origin/main` first (a cloud copy may be old and shallow, which would run everything).
- Fingerprint: a passing `npm test` (or whole suite; not by name) writes `# tested <hash>` into the map, hashing every file but the map, `*.md` and `LICENSE` (`fingerprint`).
- `select` trusts the map only when `origin/main`'s copy carries `origin/main`'s own fingerprint; otherwise says so and runs everything, re-recording and stamping.
- Push check `.githooks/pre-push`: `node tests/impact.js pre-push` (`prePush`: refuses an uncommitted map or stale `CACHE`, notes commits not passed by `npm test`), then `node tests/lint.js --changed`; every test run enables it (`installHook`: `git config core.hooksPath .githooks`, unless hooks are set otherwise).
- `tests/impact.test.js` checks selection in its own git repo with `core.autocrlf` off.

#### Fixed plan and assembled pictures off
- The fixed plan (`tests/fixedplan.js`) goes into every page of a test file (init script per context, `track`) unless it says `module.exports.realPlanner=true`; pages get `window.TEST_PLAN`, and the app's seams take outfits and score from it: `planMonth` (today-plan.js), `dialsFor` and `rankFor` (scorecard.js), `dayMarks` (month.js), `checkPlanRules` (history.js), stats.js and pickscore.js.
- Its outfits: each workday's pieces taken in turn from those in rotation (sorted by id, picked by day number), honoring day records as the planner does (frozen past days from `ids`, `force`, `skip`, `lock`, `kind`, casual day without jacket or tie, the day's `vest`); score always 94 with four checks.
- Why: with the real planner at every page test's start-up, any planner edit or `PLAN_RULES` bump selected nearly every test.
- `realPlanner` files check the planner's choices (`dress`, `occasions`, `weather`, `scorefix`, `replan`, `picker`, `weeklock`, `stats` …); tests calling the planner (`outfit`, `buildPlan`, `planWith`, `rateOutfit`) still run it and are selected by planner edits.
- A fixed-plan file checking one planner choice calls `buildPlan` (deeptaupe, khaki, rotation-pause): on `planMonth` the day-number pick can pass by chance.
- New tests get the fixed plan; checking which outfit, score or advice the planner gives needs `module.exports.realPlanner=true`.
- Built-in suites get it too, except `REAL_SUITES`: the two planner checklists, the outfit score, "renders the outfit without errors" (so a start-up-breaking planner change is caught).
- Assembled pictures off likewise: `tests/run.js` puts `window.ASM_TEST_OFF=true` in every test page (`ASM_OFF`, built-in suites too) unless `module.exports.assembled=true`; assemble.js starts `ASM_ON=!self.ASM_TEST_OFF` (`self`: asm-worker.js imports it, no `window`), and the app reaches the painter only via `asmLive()` (photos.js).
- Settings still calls `renderAsmUI` (hides the "Outfit pictures" group while off).
- A test's map entries for files it ran switched off are replaced, not added: `fixedOf(test)` in run.js gives planner-rules.js, planner-dials.js, planner.js (fixed plan) and assemble.js (pictures off), and `save` drops them first.
- Each test page also gets `INIT` from `tests/hook.js` (the HOOK root).

#### Static checkers
- ESLint (`npm run lint`, `eslint.config.mjs`, `tests/lint.js`): `no-undef`, `no-redeclare` (errors), `no-unused-vars` (warning); index.html's scripts are ES modules (all but merge.js, a classic `defer` script), linted with `sourceType: 'module'`; each Web Worker with the files it loads.
- The pre-push hook lints scripts the branch changed (`--changed`, as committed, ~1 s), refusing on an error; warnings only on touched lines; without ESLint it says so and passes.
- Type check: `npm run typecheck` (`tests/typecheck.js`, TypeScript pinned in `package.json`, ~4 s) runs tsc's checker over plain JavaScript with `tsconfig.json` (`allowJs`, `checkJs`, not strict, no emit); no hand-written types.
- Scopes read from sources each run: `page` (index.html's scripts, lib DOM), `asm` and `analysis` (each Web Worker and files, lib WebWorker), `sw` (sw.js), `server` (worker.js, worker/, merge.js via import); worker scopes and server count only their own files.
- Type errors held at 0: any fails; `tests/typecheck-baseline.json` stays all zeros, `--update` refuses to write with errors; `--list [file]` prints them.
- `types/globals.d.ts` is generated (`node tests/typecheck.js --update`): names put on window/self/globalThis that no script declares (`HOOK`, `TEST_PLAN`, `ASM_TEST_OFF`, test switches like `ASM_NO_WORKER`); fails while the committed copy differs.
- The `sw` scope reads an in-memory all-`any` copy (`types/globals.loose.d.ts`, never written; `loose` on the scope): a `typeof import` would pull page modules into sw.js's program.
- `npm run lint` ends with the type check; pre-push runs it when any script changed; it reads the working tree; without TypeScript it says so and passes.
- `tests/typecheck.test.js` checks the ratchet rule on made-up counts (Node only).
- `tests/scriptlist.js` (`scriptList(html)`, `scriptTags(html)`) is the one reader of index.html's script tags (eslint.config.mjs, `tests/typecheck.js`, `tests/globals.test.js`, `tests/deps.test.js`, `tests/assets.test.js`, `tests/bridge.test.js`): every `<script>` whose `src` ends in .js, any attributes in any order.
- `tests/modscope.js` `workerFiles` gives a Web Worker's files (`importScripts(…)`, or a module worker's `import './x.js'` lines, in order) to every checker.
- `tests/globals.test.js` (Node only): `ALLOW` is empty, so assigning another file's top-level name fails; call its owner's setter (`setWardrobe`, `planDirty`, `todayDirty`, `setSel` …).
- `tools/fill-material.js` and `tests/sourcerules.test.js` cut lines from app files by pattern (`^const …`): adding `export` before those lines needs their patterns changed.
- `tests/sourcerules.test.js` (Node only): every localStorage key the app names, directly or via a constant, is removed by Delete (about.js `ABOUT_KEYS` / `aboutOwnKey`); no `confirm`/`alert`/`prompt`; ui.js loaded and kept by sw.js.
- `about.test.js` reads `CACHE` from sw.js as served to the page, not with fs.

#### Dependency ledger (`tests/deps.test.js`)
- Node only, ~1 s (acorn + eslint-scope): finds which file uses which other file's names (read, call, `typeof` guard, assignment, import) and compares file-to-file edges with `tests/deps.json`.
- A new edge fails until added (`node tests/deps.test.js --update --add`, reason in the pull request); a vanished edge fails until removed (`node tests/deps.test.js --update`, never adds): the ledger only shrinks.
- `LEAVES` (merge.js, bus.js, srgb.js, back.js, locale.js) use no other file.
- `node tests/deps.test.js` prints cycles and files outside them; `--why a.js [b.js]` lists names a.js uses from each file.
- Two branches changing one line of `tests/deps.json`: take either side, then `node tests/deps.test.js --update`.

#### Globals and `HOOK` (`tests/bridge.test.js`)
- Node only; the app's files put on or read from the global object by name only `GLOBALS` (`startUp`, `appReady`, `startBusy`, `dwLoad`, the painter's `outfitMannequinSvg`/`mqData`/`MQ_RAW`, `DW_MERGE`, test switches, `HOOK`); no module puts a name on globalThis but start.js's `startUp`.
- Also fails on: a module tag without `import`/`export`; an import not a plain relative path to another `type="module"` page script (or a default, renamed or namespace import); a Web Worker that `importScripts` a module; a module missing from `sw.js` `ASSETS` under its tag's and imports' spelling.
- Tests reach the page through `HOOK` (`tests/hook.js`): each page module puts the names tests use on it in one statement, `globalThis.HOOK={__proto__:globalThis.HOOK||null` then its functions and constants and a getter/setter per `let`: a chain of plain objects, one per loaded module.
- Tests always spell it `HOOK.name` (the checker finds uses by that text), in page.evaluate functions and strings alike; a `let` tests assign has a setter (`HOOK.shopBusy=false` sets shop.js's own `let`); `'name' in HOOK` never throws.
- In every page the runner hands a test (`INIT`) and in a vm context after `vmHook(ctx)`, the chain ends in a root throwing ReferenceError for unknown names; the app's own chain ends in null.
- The app never reads `HOOK` (fails if a page script, worker, inline script or lab/ does); the statement is outside the paint fingerprint.
- bridge.test.js checks each HOOK statement: in a module, once, own names, `let` behind a getter, setter for what tests assign, every `HOOK.name` used is there, no unused name.
- No test or tool assigns or reads a module's name as a global (`BARE_READS_CHECK`); exceptions: replays and tests running an older build without HOOK (`READS_KEPT`, `OLD_BUILD`, `OLD_BUILD_WRITES`).
- `node tests/bridge.test.js --to-hook <file> [--write]` rewrites a file's global uses to `HOOK.name`, listing what it leaves for a person; `--reads` lists bare reads left per file.
- A use in a test's strings = code in a string passed to a code-running call (`RUNS_CODE`: page.evaluate, addInitScript, waitForFunction …) or kept in a list to run; not a file/host name, id or CLI flag (`notCode`), a string searched in another (`SEARCHED`), a call label passed to a helper (`CALL_LABEL`), a sentence or ok() message, code for Node's vm (`VM_RUN`), or a platform name (`platformAll`).
- Names reached by computed key (window[n], 'name' in window) aren't seen.
- `tests/appsrc.js` (`appSrc`, `asScript`): an app file as a plain script for Node vm tests, `import`/`export` blanked with spaces; default or renamed imports/exports throw.
- `tests/modtools.test.js` proves the checkers on a made-up app (`tests/fixtures/modtools`) with eslint.config.mjs's rules (imported with `?root=<folder>`) and `tests/typecheck.js` `check`.

#### Writing tests
- Files are grouped by feature (`planner-rules`, `planner-repeats`, `invite`, `server-limits`, `backup-storage`, `back`, `a11y`, `colors`, `folds`, `tagger` …): a new check goes in its feature's file, never one named after a fix round.
- In a joined file each old file is one part, body unchanged: `/* ---- was tests/<old>.test.js ---- */`, then `const <old>=async({…})=>{…}`; a throwing part reports `threw (<part>): …` and the rest still run.
- Join only files with the same `realPlanner` and `assembled`, none taking `engines`; planner rules on the fixed plan are `planner-pairs`, with the real planner `planner-rules`.
- Old worker versions tests sync against (`deltasync`, `photostore`) are fixtures (`tests/fixtures/old-worker/worker-<commit>.js`), not `git show` (shallow clones lack history).
- Tests reading the worker's text use `require('./workersrc.js')()` (worker.js + every worker/ module).
- `snapshots` lets both devices finish background syncs (`quiet`/`hush`) before the roll-back and before the other device's follow-up sync; a failure prints both wardrobes.

#### Writing a change the selector can narrow
- Check first: `node tests/run.js --changed --list` shows what changed and what it selects; "top-level code" or "the stylesheet as a whole" there means restructure.
- New behavior goes in a function called where it's used, not load-time code: `shopSwipe()` is called from `openShop()`, so only tests opening the sheet run it.
- Install a listener from such a function on first need (a flag like `shopSwipeOn` keeps it once), not a top-level `(()=>{…})()` or `document.addEventListener(…)`.
- Don't add calls to functions every test runs (`show()`, `renderToday()`, `closeShop()`): editing them selects everything; use the narrowest caller.
- A new top-level `const`/`let` is fine: followed by name to its users.
- Each new constant gets its own `const` line, never appended to const A=1,B=2;: a statement is one change, so every name on it counts as changed (in assemble.js a constant appended to the `ASM_VER` line selected 90 of 92, on its own line 2).
- Tuning sets read only together may share a line (herringbone `ASM_HB_<name>`): editing one counts as all.
- A new visual element gets its own class (`.shop-grab`), not a selector built from existing classes or a `::before` on an existing element: a never-seen class selects no existing test.
- New state for an existing element gets a new class (.x.new-state), not new declarations in its base rule: changing a rule that applies on every page (`#shop-sheet`, `body`, `.card`) selects every page test.

#### Replay tests (`tests/replay/run.js`)
- `npm run test:replay`: the audit's 84 bug replays (`tests/replay/scripts/W*.js`) and code review's `CR-<reviewer>-<nn>.js`, each starting its own lab (`tests/replay/harness/lab.js`: real worker.js on in-memory KV, Claude and OpenAI mocked) driving a WebKit iPhone 17 Pro (`tests/replay/harness/phone.js`); prints REPRODUCED (bug back) or NOT REPRODUCED (still fixed).
- Not in `npm test`, the nightly or any push check: needs WebKit, ~10 min with `--jobs` 8 on the owner's PC; run after a change near a fixed bug or before a release.
- `--only` W2-13- (prefix, or several comma-separated), `--jobs <n>` (script groups at once; default a quarter of threads, 2 to 8), `--app <dir>` (another copy), `--record-net`, `--no-retry`, `--list`.
- A verifier group's scripts share a lab port (verifier N: 9610+10×(N-1)) and run sequentially; each CR script is its own group and port (`groupOf`).
- Exits 1 on any REPRODUCED or NO VERDICT; a non-passing script reruns alone after the rest and is named flaky; logs, kv files, profiles, screenshots go to git-ignored `tests/replay/.work/`.
- The audit of 2026-12-01's replays are `D1-<verifier>-<n>.js` (helpers such as `_d1v3-lib.js`), in their verifier's port group like the W scripts.
- `D1-3-07.js`: sw.js empty on the update checks, healthy again while the phone stays open, then an offline cold start (about.js `aboutSwGuard`)
- D1-3-* and D1-2-01 (lane G1) start their labs on ports of their own (D1-3-*: 10400-10403, `_d1v3-lib.js` with a fault server for empty, HTML or stalled files; D1-2-01: 10406-10407), run in groups 3 and 2
- W2-19-09 (text-size cap at 150%) is kept on purpose by the owner: REPRODUCED expected, NOT REPRODUCED fails "kept behavior changed" (`KEPT`).
- Old builds replayed (26cd8b1, c4a549b, 7a28f96) are made with `git archive` into `.work/builds/<sha>` (`RP.old` in `tests/replay/harness/paths.js`); a shallow clone gives NO VERDICT: `git fetch --unshallow origin`.
- No owner photos: `tests/replay/harness/make-photos.js` draws 18 photo-sized stand-ins into `.work/photos`.
- Nothing leaves the machine (`tests/replay/harness/net.js`): Open-Meteo and Nager.Date replayed from `tests/replay/fixtures/net`; other non-127.0.0.1 requests refused and listed; a script's Node `fetch` to another host throws.
- Pages have two guards (a local proxy refusing all connections, an init script pointing both data services at a local replay server), since with the service worker in control WebKit sends cross-origin fetches past Playwright's routes.
- One replay run at a time per machine: `tests/replay/run.js` takes `dw-replay-ports.lock` in the temp folder and waits (all checkouts share lab ports).
- The 2026-12-01 audit's replays are `D1-<verifier>-<n>.js`, grouped and ported like W scripts; D1-4-01 to D1-4-04 (day one) share `_v4d1-lib.js`, port 9640, the phone and server set to Tue Dec 1 2026 09:00 Kuwait.
- `ph.started()` (phone.js) waits for appReady and the page's load event: the setup opens only at load (start.js `startJobs` → `afterScripts`), which can come seconds after appReady on a loaded machine
- `ph.skipSetup()` clicks Skip in the page in one step and waits for the setup to close; an invited phone's setup closes by itself when the account's wardrobe arrives (`setupYield`); used by `_verify6-lib.js`, `_verify12-lib.js`, `lib-verify17.js`
- `DW_REPLAY_PORT` with `DW_REPLAY_SCRATCH` runs a script on another lab port and scratch folder (`RP.port(own)` in paths.js; lib-verify5, _verify6-lib, _verify12-lib, lib-verify17 read it), so several copies run side by side outside the replay's ports, as H5's load test did (20 runs each, 5 at once beside 6 asmgl.test runs)
- a script waits for what a tap brings (a sync ended: `!HOOK.syncing && !HOOK.syncDue`; the setup's step changed: `HOOK.setup.at`; items in), never a longer fixed sleep: W1-5-04, W1-6-02, W1-6-06 and W2-12-01 lost taps or read too early on a loaded machine with fixed sleeps

#### On Windows
- The suite runs on Windows too (the owner's PC, C:\code\DailyWardrobe, 16 cores / 32 threads).
- `.gitattributes` checks text out as LF (`* text=auto eol=lf`): Git for Windows defaults `core.autocrlf=true`, and CRLF broke source checks looking for `\n`.
- A test making its own git repo turns `core.autocrlf` off in it.
- Read the executable bit from git (git ls-files -s: 100755), not `fs.statSync`.
- Windows PowerShell may block `npm`/`npx` by script policy: use npm.cmd / npx.cmd; install with npm.cmd install --no-package-lock.
