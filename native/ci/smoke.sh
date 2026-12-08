#!/usr/bin/env bash
# The iOS smoke check (.github/workflows/ios.yml, macOS runner): boots an iPhone simulator, installs the app built with
# `copy-web.js --smoke`, starts it and waits for the page's results (Documents/dw-smoke.json, written by native/smoke/smoke.js through
# the Filesystem plugin). Keeps the results, two screenshots, the app's console and system log in $OUT.
#   native/ci/smoke.sh <App.app> <out dir>
#   native/ci/smoke.sh --boot <out dir>   creates and boots the simulator only (the workflow starts it in the background before the
#     build), writes udid.txt, keeps the notification service's log in notify.log and writes booted.txt; a later run with the same
#     out dir uses that simulator
# A new iOS 27 simulator's notification service (SpringBoard's) answers no app, system ones included, until about 10 minutes after
# the simulator is created (runs 48029952496 and 48055214470: requests from the app, remindd and weatherd all answered in the same
# second, 9-11 minutes in). The app is started only once it answers (NOTIFY_WAIT, from the boot), and the wait is in notify-ready.txt.
set -uo pipefail
BOOT=0; if [ "${1:-}" = "--boot" ]; then BOOT=1; shift; APP=""; OUT="$1"; else APP="$1"; OUT="$2"; fi
BUNDLE=io.github.marshalneubauer.dailywardrobe; WAIT=${SMOKE_WAIT:-240}; NOTIFY_WAIT=${NOTIFY_WAIT:-1200}
mkdir -p "$OUT"
# the notification service answering: any process's "Got notification settings" or SpringBoard's own notification lines
NOTIFY_UP='Got notification settings|Got delivered notifications|SpringBoard\[[0-9:a-f]*\] \[com\.apple\.UserNotifications'

# --boot (in the background) leaves boot.done when it ends, booted or not
if [ "$BOOT" = 1 ]; then trap 'date +%s > "$OUT/boot.done"' EXIT; fi
if [ "$BOOT" = 1 ] || [ ! -e "$OUT/boot.txt" ]; then
# an iPhone (the newest Pro), or the device type SMOKE_DEVICE names (the workflow's second run: "iPhone Duo"), on the newest iOS runtime
# that runs it (Xcode 27 adds a runtime made for the Duo alone, iOS-27-2-iPhone19-4, which other iPhones can't use)
DT=$(xcrun simctl list devicetypes -j | node -e 'const d=JSON.parse(require("fs").readFileSync(0)).devicetypes.filter(d=>/^iPhone \d+/.test(d.name)&&!/(Plus|Max|mini|Air|e)$/.test(d.name.trim()));d.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));const pro=d.filter(x=>/Pro$/.test(x.name));console.log((pro.pop()||d.pop()).identifier)')
if [ -n "${SMOKE_DEVICE:-}" ]; then
  DT=$(xcrun simctl list devicetypes -j | SMOKE_DEVICE="$SMOKE_DEVICE" node -e 'const d=JSON.parse(require("fs").readFileSync(0)).devicetypes.find(d=>d.name===process.env.SMOKE_DEVICE);if(!d)process.exit(1);console.log(d.identifier)') || { echo "no device type named $SMOKE_DEVICE"; exit 1; }
fi
RT=$(xcrun simctl list runtimes available -j | DT="$DT" node -e 'const r=JSON.parse(require("fs").readFileSync(0)).runtimes.filter(r=>r.platform==="iOS"&&(r.supportedDeviceTypes||[]).some(t=>t.identifier===process.env.DT)).sort((a,b)=>a.version.localeCompare(b.version,undefined,{numeric:true}));const x=r.pop();if(!x)process.exit(1);console.log(x.identifier)') || { echo "no iOS runtime for $DT"; xcrun simctl list runtimes; exit 1; }
  echo "runtime $RT, device type $DT"
  date +%s > "$OUT/created.txt"
  UDID=$(xcrun simctl create dw-smoke "$DT" "$RT") || exit 1
  echo "$UDID" > "$OUT/udid.txt"
  echo "simulator $UDID"
  xcrun simctl boot "$UDID" || exit 1
  xcrun simctl bootstatus "$UDID" -b || true
  # the notification service apart (usernotificationsd and its subsystem; the app starts once it answers), at info level
  nohup xcrun simctl spawn "$UDID" log stream --level info --style compact --predicate 'process == "usernotificationsd" OR subsystem == "com.apple.UserNotifications"' > "$OUT/notify.log" 2>&1 &
  echo $! > "$OUT/notify.pid"
  # SpringBoard's own log until the app starts (what it is busy with while its notification service doesn't answer), at most 30 MB
  nohup sh -c "xcrun simctl spawn '$UDID' log stream --style compact --predicate 'process == \"SpringBoard\"' | head -c 30000000" > "$OUT/springboard.log" 2>&1 &
  echo $! > "$OUT/springboard.pid"
  date +%s > "$OUT/booted.txt"
  echo "booted after $(( $(cat "$OUT/booted.txt") - $(cat "$OUT/created.txt") )) s"
  [ "$BOOT" = 1 ] && exit 0
else
  # booted by an earlier --boot run (in the background, its output in boot.txt): wait for it
  T0=$(date +%s); while [ ! -e "$OUT/boot.done" ] && [ $(( $(date +%s) - T0 )) -lt 900 ]; do sleep 5; done
  cat "$OUT/boot.txt"
  [ -s "$OUT/booted.txt" ] || { echo "the simulator started in the background did not boot"; exit 1; }
  UDID=$(cat "$OUT/udid.txt"); echo "simulator $UDID (booted in the background $(( $(date +%s) - $(cat "$OUT/booted.txt") )) s ago)"
fi
# the notification service answering before the app starts (see the top); a service that never answers still fails the reminders step
C0=$(cat "$OUT/created.txt"); up=0; L0=0
while [ $(( $(date +%s) - C0 )) -lt "$NOTIFY_WAIT" ]; do
  if grep -Eq "$NOTIFY_UP" "$OUT/notify.log" 2>/dev/null; then up=1; break; fi
  # the host's busiest processes once a minute while waiting (load.txt)
  if [ $(( $(date +%s) - L0 )) -ge 60 ]; then L0=$(date +%s); { echo "== $(date -u +%H:%M:%S) $(( L0 - C0 )) s"; top -l 2 -s 1 -n 12 -o cpu -stats pid,command,cpu,mem 2>&1 | tail -n 20; } >> "$OUT/load.txt"; fi
  sleep 5
done
kill $(cat "$OUT/springboard.pid" 2>/dev/null) 2>/dev/null || true
if [ "$up" = 1 ]; then echo "notification service answering $(( $(date +%s) - C0 )) s after the simulator was created" | tee "$OUT/notify-ready.txt"
else echo "notification service NOT answering $(( $(date +%s) - C0 )) s after the simulator was created" | tee "$OUT/notify-ready.txt"; fi
xcrun simctl list devices | grep "$UDID" | tee "$OUT/device.txt"
# the device's displays as the simulator reports them (the Duo has two), and the simctl commands on offer (a fold or posture command?)
xcrun simctl io "$UDID" enumerate > "$OUT/displays.txt" 2>&1 || true
{ xcrun simctl help; echo "== simctl help ui"; xcrun simctl help ui; echo "== simctl help io"; xcrun simctl help io; } > "$OUT/simctl-help.txt" 2>&1 || true

# a screenshot; the iPhone Duo has two screens and simctl asks which ("Cannot choose between 2 displays": --display=1 the outer
# 1398x2034, --display=3 the inner 2007x2853 in Xcode 27.2): then one per display, named <shot>-display<N>.png; errors in shots.txt
shot(){ local e; e=$(xcrun simctl io "$UDID" screenshot "$1" 2>&1) && return 0; echo "$e" >> "$OUT/shots.txt"
  for N in $(echo "$e" | sed -n 's/.*--display=\([0-9][0-9]*\).*/\1/p'); do xcrun simctl io "$UDID" screenshot --display="$N" "${1%.png}-display$N.png" >> "$OUT/shots.txt" 2>&1; done; true; }
xcrun simctl install "$UDID" "$APP" || exit 1
# what the installed app says about itself (the usage strings must be there: the camera crashes the app without its string)
/usr/libexec/PlistBuddy -c Print "$APP/Info.plist" > "$OUT/Info.plist.txt" 2>&1 || true

# the system log (WebKit's and the app's lines) and the app's own console (Capacitor prints the page's console.log there in a Debug build)
xcrun simctl spawn "$UDID" log stream --level debug --style compact --predicate 'process == "App" OR process CONTAINS "WebContent" OR process CONTAINS "com.apple.WebKit"' > "$OUT/system.log" 2>&1 &
LOGPID0=$!
LOGPID=$(cat "$OUT/notify.pid" 2>/dev/null || echo "")
xcrun simctl launch --console-pty --terminate-running-process "$UDID" "$BUNDLE" > "$OUT/console.log" 2>&1 &
APPPID=$!

DATA=$(xcrun simctl get_app_container "$UDID" "$BUNDLE" data)
echo "app data: $DATA"
RES="$DATA/Documents/dw-smoke.json"
T0=$(date +%s); got=0
while [ $(( $(date +%s) - T0 )) -lt "$WAIT" ]; do
  if [ -s "$RES" ]; then got=1; break; fi
  sleep 2
done
echo "results after $(( $(date +%s) - T0 )) s: $got"
# the app as it is (Today), before the page lays its results over it 8 s later
shot "$OUT/screen-0-app.png"
sleep 10
shot "$OUT/screen-1-results.png"
if [ "$got" = 1 ]; then cp "$RES" "$OUT/dw-smoke.json"; fi
# the smoke check lays a camera input under the whole screen after its results: a real tap (idb, when the workflow could install it)
# shows what opens, the simulator having no camera
sleep 4
if command -v idb >/dev/null 2>&1; then
  { idb connect "$UDID" && idb ui tap --udid "$UDID" 201 600 && echo "tapped"; } > "$OUT/tap.txt" 2>&1 || echo "tap failed" >> "$OUT/tap.txt"
else echo "no idb: not tapped" > "$OUT/tap.txt"; fi
cat "$OUT/tap.txt"
sleep 5
shot "$OUT/screen-2-camera.png"
sleep 2
# the app's storage after the run (what WebKit keeps where, for the native-mode work)
( cd "$DATA" && find . -maxdepth 6 | head -n 200 ) > "$OUT/container.txt" 2>&1 || true

kill "$APPPID" $LOGPID "$LOGPID0" 2>/dev/null || true
xcrun simctl terminate "$UDID" "$BUNDLE" 2>/dev/null || true
xcrun simctl shutdown "$UDID" 2>/dev/null || true
grep -h "DW-SMOKE" "$OUT/console.log" "$OUT/system.log" | cut -c1-400 | head -n 20 || true
[ "$got" = 1 ]
