/* The smoke check's own module worker (copy-web.js --smoke puts it in www/; never in a store build). It proves, inside a Web Worker
   started from capacitor://localhost: a module import (srgb.js, an app file), OffscreenCanvas with WebGL2, Cache Storage and IndexedDB.
   Answers one message: the results. */
import {srgbLin} from './srgb.js';
const out={imports:typeof srgbLin==='function',origin:self.location.origin,href:self.location.href};
const tryIt=async(name,fn)=>{try{out[name]=await fn()}catch(e){out[name]={error:String(e&&e.message||e)}}};
onmessage=async()=>{
  await tryIt('offscreen2d',()=>{const c=new OffscreenCanvas(4,4),x=c.getContext('2d');x.fillStyle='#123456';x.fillRect(0,0,4,4);return Array.from(x.getImageData(0,0,1,1).data).join(',')});
  await tryIt('webgl2',()=>{if(typeof OffscreenCanvas==='undefined')return {ok:false,why:'no OffscreenCanvas'};
    const c=new OffscreenCanvas(8,8),gl=c.getContext('webgl2');if(!gl)return {ok:false,why:'getContext webgl2 null'};
    gl.clearColor(0.2,0.4,0.6,1);gl.clear(gl.COLOR_BUFFER_BIT);const px=new Uint8Array(4);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
    const dbg=gl.getExtension('WEBGL_debug_renderer_info');
    return {ok:true,px:Array.from(px).join(','),renderer:dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
      maxTex:gl.getParameter(gl.MAX_TEXTURE_SIZE),units:gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS),float:!!gl.getExtension('EXT_color_buffer_float')}});
  await tryIt('caches',async()=>{if(!self.caches)return {ok:false,why:'no self.caches'};const c=await caches.open('dw-keep-smoke-w');
    const k='https://dw.invalid/smoke-w';await c.put(k,new Response('w'));const r=await c.match(k);await caches.delete('dw-keep-smoke-w');return {ok:!!r&&(await r.text())==='w'}});
  await tryIt('indexedDB',()=>new Promise((res,rej)=>{if(!self.indexedDB){res({ok:false,why:'no indexedDB'});return}
    const q=indexedDB.open('dw-smoke-w',1);q.onupgradeneeded=()=>q.result.createObjectStore('s');q.onerror=()=>rej(q.error);
    q.onsuccess=()=>{const db=q.result,t=db.transaction('s','readwrite');t.objectStore('s').put({v:7},'k');
      t.oncomplete=()=>{const g=db.transaction('s').objectStore('s').get('k');g.onsuccess=()=>{db.close();indexedDB.deleteDatabase('dw-smoke-w');res({ok:g.result&&g.result.v===7})};g.onerror=()=>rej(g.error)};
      t.onerror=()=>rej(t.error)}}));
  await tryIt('createImageBitmap',async()=>{const c=new OffscreenCanvas(2,2);c.getContext('2d').fillRect(0,0,2,2);const b=await c.convertToBlob({type:'image/jpeg'});const bm=await createImageBitmap(b);return {ok:bm.width===2}});
  await tryIt('fileReaderSync',()=>typeof FileReaderSync!=='undefined');
  postMessage(out)};
