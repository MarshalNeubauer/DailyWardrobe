/* Daily Wardrobe: the notice board. How a file reaches one it may not import (tests/load-contract.json's rules: a lower layer calling
   up, a later tag) without naming it. Every page file loads or the app doesn't start (all or nothing, A1/A2, 2026-11-28), so an import
   and a direct call are used wherever the rules allow one; what is left here is listed, with its reason, in CLAUDE.md (bus.js).

   Topics: a file announces what happened, and whoever pinned for it acts.
     on(topic, fn)          pin fn for topic (the same fn twice is pinned once)
     emit(topic, ...args)   call each pinned fn with args, in pin order (the order the files ran in), and say how many; one that throws
                            doesn't stop the others; once all have run, the first error is thrown on to the announcer
   Sockets: a file serves a function under a name, another calls it.
     serve(name, fn)        offer fn under name (the last one served is the one asked; a non-function serves nothing)
     ask(name, ...args)     call what is served under name and give back its answer; undefined when nothing is served yet
     askFor                 ask under a second name, for a file that also uses app.js's own ask() (the server request)
     served(name)           whether anything is served under name
     need(name, ...args)    as ask, but throws a ReferenceError when nothing is served (a call with no other way)
     needFn(name)           for a name handed on as a value (nav.js's router): throws at once when nothing is served, else gives a
                            fn that asks the socket
   Hooks: a feature registers its parts for a moment that a lower file runs.
     register(feature, hooks)  {moment: fn}, as its file's last statement; its first register sets its place (the order files ran in)
     runHooks(name, ...args)   call each registered feature's hook for name in that order and give back their answers; one that
                               throws doesn't stop the others, the first error is thrown on (as emit)
     slotsOf(name)             each feature's hook answers an object of named parts ({setupYield}); slotsOf joins them, and the
                               caller calls each part where it belongs (P.setupYield?.()), so the order and layout don't hang on the run order
   SET_META: merge.js's table of the settings' stamps (the same text), for core.js.
   tests/bus.test.js lists every topic (TOPICS), socket (SOCKETS) and moment (HOOKS) with the files on each side; types/sockets.d.ts
   (written by tools/sockets-dts.js) types every call (npm run typecheck). This file reads no other file and keeps nothing on the page. */
/** @typedef {import('./types/sockets.js').Sockets} Sockets */
/** @typedef {import('./types/sockets.js').Needs} Needs */
/** @typedef {import('./types/sockets.js').Hooks} Hooks */
const BOARD=new Map();   // topic -> [fn], in pin order
function on(topic,fn){let l=BOARD.get(topic);if(!l)BOARD.set(topic,l=[]);if(!l.includes(fn))l.push(fn)}
function emit(topic,...args){const l=BOARD.get(topic);if(!l)return 0;let err,bad=false,n=0;
  for(const fn of [...l]){n++;try{fn(...args)}catch(e){if(!bad){bad=true;err=e}}}
  if(bad)throw err;return n}
const SOCKETS=new Map();   // name -> fn
/** @template {keyof Sockets} K @param {K} name @param {Sockets[K]} fn */
function serve(name,fn){if(typeof fn==='function')SOCKETS.set(name,fn)}
/** @template {keyof Sockets} K @param {K} name @param {import('./types/sockets.js').Args<Sockets[K]>} args @returns {ReturnType<Sockets[K]>|undefined} */
function ask(name,...args){const fn=SOCKETS.get(name);return fn?fn(...args):undefined}
/** @param {keyof Sockets} name */
function served(name){return SOCKETS.has(name)}
/** @template {keyof Needs} K @param {K} name @param {import('./types/sockets.js').Args<Needs[K]>} args @returns {ReturnType<Needs[K]>} */
function need(name,...args){const fn=SOCKETS.get(name);if(!fn)throw new ReferenceError(name+' is not served');return fn(...args)}
/** @template {keyof Needs} K @param {K} name @returns {Needs[K]} */
function needFn(name){if(!SOCKETS.has(name))throw new ReferenceError(name+' is not served');return /** @type {any} */((...args)=>ask(/** @type {any} */(name),...args))}
const askFor=ask;   // the same, for a file that also uses app.js's own ask() (the server request): colpick.js
const HOOKS=[];   // [feature, {name: fn}], in the order the features first registered (their load order)
/** @param {string} feature @param {Partial<Hooks>} hooks */
function register(feature,hooks){const h=HOOKS.find(x=>x[0]===feature);if(h)Object.assign(h[1],hooks);else HOOKS.push([feature,{...hooks}])}
/** @template {keyof Hooks} K @param {K} name @param {import('./types/sockets.js').Args<Hooks[K]>} args @returns {ReturnType<Hooks[K]>[]} */
function runHooks(name,...args){const out=[];let err,bad=false;
  for(const [,h] of [...HOOKS]){const fn=h[name];if(typeof fn!=='function')continue;try{out.push(fn(...args))}catch(e){if(!bad){bad=true;err=e}}}
  if(bad)throw err;return out}
/** @template {keyof import('./types/sockets.js').Slots} K @param {K} name @returns {Partial<import('./types/sockets.js').Slots[K]>} */
function slotsOf(name){const P={};for(const a of runHooks(/** @type {any} */(name)))if(a&&typeof a==='object')Object.assign(P,a);return /** @type {any} */(P)}
/* the settings' stamps, never a setting (merge.js's SET_META, the same table): core.js cleanSettings and takeSettings skip them, also when
   merge.js didn't load (the restructure S6h, 2026-11-27: its 404 failed start-up and the stored settings weren't applied) */
const SET_META=['updated','ks','kh','kse','khe'];
export {on,emit,serve,ask,askFor,served,need,needFn,register,runHooks,slotsOf,SET_META};
