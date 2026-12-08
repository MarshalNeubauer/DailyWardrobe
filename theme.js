/* Daily Wardrobe: the theme (Dark, Light, the phone's own), applied at load
   (An ES module since 2026-11-23, loaded in index.html's order like the other scripts; split out of settings.js on 2026-11-17.) */
/* ---- theme: Dark (the default since 2026-12-08, the owner's decision) → Light → the phone's own (auto) → Dark; saved per device.
   localStorage 'theme': 'dark', 'light' or 'auto'; no value (or an unknown one) is dark. index.html's head script applies it before
   the first paint the same way. ---- */
import {$,isNative,nativePlugin} from './core.js';
import {toast} from './toast.js';
import {cap1} from './app.js';
import {renderToday} from './today.js';
import {acts} from './act.js';
const THEMES={auto:['◐','follows the phone'],light:['☀︎','light'],dark:['☾','dark']};
const savedTheme=()=>{let t=null;try{t=localStorage.getItem('theme')}catch{}return t==='light'||t==='auto'?t:'dark'};
const phoneDark=()=>{try{return matchMedia('(prefers-color-scheme: dark)').matches}catch{return false}};
/* the iPhone app's status bar: light text on the dark theme, dark text on the light one, the phone's own on auto (capacitor.config.json
   starts it light-on-dark, so the launch matches the default) */
function barStyle(t){if(!isNative())return;const SB=nativePlugin('SystemBars');if(!SB||typeof SB.setStyle!=='function')return;
  try{Promise.resolve(SB.setStyle({style:t==='dark'?'DARK':t==='light'?'LIGHT':'DEFAULT'})).catch(()=>{})}catch{}}
function applyTheme(t){
  if(t!=='light'&&t!=='auto')t='dark';
  if(t==='auto')delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=t;
  const b=$('#theme-btn');if(b){b.textContent=THEMES[t][0];b.setAttribute('aria-label','Theme: '+THEMES[t][1]);b.title='Theme: '+THEMES[t][1]+' (tap to change)'}
  barStyle(t);
  if(window.appReady&&$('#today')&&!$('#today').hidden&&$('.fig'))renderToday();   // the figure fades into the page colour
}
/* each tap says where it is and what the next tap does: Dark → Light → the phone's own → Dark. On a light phone the step from Light
   to the phone's own shows no change, so its line names what the phone shows now */
function cycleTheme(){
  const cur=savedTheme(),next=cur==='dark'?'light':cur==='light'?'auto':'dark';
  try{localStorage.setItem('theme',next)}catch{}
  applyTheme(next);
  toast(next==='auto'?`The theme follows the phone (${phoneDark()?'dark':'light'} now). Tap again for dark.`:`${cap1(next)} theme. Tap again for ${next==='dark'?'light':'the phone’s own'}.`,3500)
}
applyTheme(savedTheme());
try{matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(window.appReady&&!$('#today').hidden&&$('.fig'))renderToday()})}catch{}
/* the markup's handler (act.js): the header's theme button */
function themeTap(){cycleTheme()}
/* no bridge since T2 phase 3 (2026-11-25): only the tests call these (a11y, actsindex, modload, through HOOK); a module imports them */
/* the tests' access point (tests/hook.js): the names only the tests use; the app never reads HOOK */
globalThis.HOOK={__proto__:globalThis.HOOK||null,applyTheme,cycleTheme,themeTap};
export {applyTheme,cycleTheme,themeTap};
acts({themeTap});
