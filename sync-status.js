/* Daily Wardrobe: what Backup & sync says (split from sync.js, 2026-11-17): the status line. Loaded right after sync.js since the
   restructure S3b (2026-11-26), which moved the backup's state (the status, the pause until the next UTC day, the words for an offline
   server and for Connection and the setup) into sync.js and an ended invitation into who.js; this file draws the line from them. */
import {on} from './bus.js';
import {$,inviteOver,items,syncUrl} from './core.js';
import {backupSummary} from './settings.js';
import {WIPED_SYNC,safariTab,syncPaused,syncWaiting,tabBrowser} from './sync.js';
import {ENDED} from './app.js';
/* the pieces a backup holds: the sample's pieces never go up unless he changed one (kit-sample.js kitSends, the same rule; importing it here
   would move kit-sample.js's files ahead in the run order). D1-1-01: the line counted every piece, "29 items" with 5 on the server */
const upNow=i=>!i.sample||!!i.sampleMine;
/* a backup already made is said while the next one runs: synced() clears sync_status while `syncing` is still true, and this line read
   "Not backed up yet." under a summary saying "Backed up today" (audit 2026-11-13) */
function showSyncStatus(){const sum=$('#sum-backup');if(sum)try{sum.textContent=backupSummary(localStorage.getItem('worker_url'))}catch{}   // the Backup category's summary follows (it read "Backed up today" while offline)
  const el=$('#sync-status');if(!el)return;const last=+localStorage.getItem('last_sync')||0,st=localStorage.getItem('sync_status')||'';
  if(inviteOver()){el.textContent=ENDED;return}   // not "Backed up …": nothing backs up any more
  // backups paused (the day's saves used up): said, not hidden behind the last backup's time (2026-11-14: the owner saw only "Backed up 10:28"
  // and a Sync now that did nothing)
  const lastTxt=last?` Last backed up ${new Date(last).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}.`:'';
  if(syncPaused()){el.textContent=(localStorage.getItem('sync_pause_msg')||'Today’s backups are used up.')+lastTxt;return}
  // offline or unreachable: said, with the last backup's time
  if(syncWaiting(st)||st===WIPED_SYNC||/^Backing up/.test(st)){el.textContent=st+lastTxt;return}   // (and photos going up in batches: how many are left)
  if(last&&!/failed|turn on/i.test(st)){const n=items.filter(upNow).length;el.textContent=`Backed up ${new Date(last).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})} · ${n} item${n===1?'':'s'}${/^Syncing/.test(st)?' · syncing…':''}`}
  else el.textContent=st?(/^Backup failed/.test(st)&&!/storage/i.test(st)?st.replace(/([^.!?…])$/,'$1.')+FAIL_SAFE:st):(syncUrl()?'Not backed up yet.':'Not connected.'+safariWord())}
/* a failed backup loses nothing on the phone: said (D1-7-03: "Backup failed: The server had a problem just now." and no more); not when
   the phone's own storage is what failed */
const FAIL_SAFE=' Your changes are safe on this phone.';
/* not connected, in a Safari tab: why the backup file matters (decision 2 for W1-11-04; the setup's Home Screen step said it once) */
const safariWord=()=>safariTab()?` ${tabBrowser()} can clear a website’s data when it isn’t opened for about a week or the phone runs short of space: Download backup now and then keeps a copy in Files.`:'';
globalThis.HOOK={__proto__:globalThis.HOOK||null,showSyncStatus};
/* the notice board (bus.js): what this file does when Settings announces it (settings.js no longer names this file) */
on('backup-changed',()=>showSyncStatus());   // the backup's status changed (sync.js)
export {showSyncStatus};
