/* Daily Wardrobe: the colour-coded painter's per-look pass (asmCmBuild, asm-color.js) on the graphics chip, WebGL2 (2026-11-14: the owner
   approved the port after an iPhone benchmark, lab/gl-bench.html: about 90 ms a look against 0.45-1.5 s for the CPU painter at 2048).
   Loaded after asm-color.js on the page and in asm-worker.js. asmCmBuild calls asmGlTry first; it paints the look here when
   asmGlCovers(job, P) says the look is covered and WebGL2 works, else returns null and the CPU painter paints it as before.

   Covered (stage 1; later stages extend asmGlWhy, the one coverage rule, and the shader):
     - the suit master ('suit') with the cloth look and lighting on (job.look !== false), a background picture (job.bg), at a phone's
       size or smaller (job.size <= ASM_SIZE; since stage 6 up to ASM_GL_MAX, the masters' 2880)
     - the jacket a solid colour, or a plain one- or two-colour twill (asmTwillTex: not herringbone, linen or tweed); dark cloths take the
       full look (ASM_CM_LOOK), lighter ones the folds' lighting, as on the CPU
     - (stage 2) a jacket read in bands (asmSuitTex: pinstripes, chalk stripes, windowpanes, checks in one or two colours): its tile uploaded
       as a texture and read at four points a pixel as asmCmAt does; a stripe's breakup (T.k, faded between stripes like asmCellV), its
       softness and minimum widths (already in the tile), its steeper shading on a dark ground, and no look or lighting (kept as it was);
       the twill or herringbone grain under it (asmClothOf, the herringbone's columns faded at their edges). Not linen (stage 3)
     - (stage 3) every other jacket cloth on the suit master: the standalone herringbone (asmTwillTex with yarn, floats, grain cells,
       mottle and the column break, each faded at its rib's and column's edge as on the CPU), tweed (asmTweedTile as an RG32F texture,
       sampled upright, its Donegal fleck in the second colour) and the small woven figures (asmMicroTex: the thread grid as uniforms,
       4x4 points a pixel, each crossing faded at its edge as asmCellT does)
     - (stage 4) the tie and the shirt read from their tiles (asmTieFor's bands, motifs, weaves, knit and paisley; asmCmTile's stripes,
       checks, motifs, woven and herringbone shirts): the tie at four points a pixel turned by its lean (a quarter turn more in the knot) or
       on its solved pieces 80/81; the shirt at its solved front (2) and cuffs (60..79), else upright or turned in a cuff (P.cuffAng), 3x3
       points a pixel when woven (tile.fine); the tiles stacked in one texture (asmGlAtlas); the clip and buttons drawn after read-back
     - (stage 5) every master: the waistcoat on the vest masters (the jacket's cloth, its own light, folds and contact shadow), suit-open
       and vest-open (no tie), the shirt masters (the trousers in the jacket's place, every cloth along the legs, asmLegsAt; a read
       trousers' tile; the belt flat, the buckle kept; the shirt's sleeves on their solved parts); the tweed's cell from a float64 table
     - the shirt and tie solid colours; skin, watch and the dark zone (the half-hidden button drawn as a horn button) as on the CPU
     - the background picture darkened by the figure's shadow and dithered; the lighting (ASM_CM_LIGHT)
     - the jacket's cloth positions as on the CPU (uvAt): the master's solved positions (job.geoU/geoV, asmGeoPrep: the body's through the
       stripe flow, sleeve parts and lapels as they are) where it has them, else the sleeves' tubes, the lapels' axes, the body's flow
   Random cloth details go through the same 32-bit integer hash and faded cells as the CPU (asmH32, asmCellV in asm-color.js), so the two
   pictures agree within 2 levels (tests/asmgl.test.js). The picture's key is the CPU's: the same look and code whichever painted it.

   The master-only arrays (shares, light, contact shadows, rim, sleeve cells, the kept zones' colours) are packed once per master on the
   CPU (asmGlPack) and uploaded as textures (asmGlUpload); each look sets a few uniforms, draws one full-screen triangle and reads the
   picture back. A lost context (webglcontextlost) paints on the CPU and tries the graphics chip again after ASM_GL_RETRY_MS. */
import {linSrgb8} from './srgb.js';
import {ASM_CM_KINDS} from './asm-keys.js';
import {ASM_FLOW,ASM_LIN,ASM_PX_MM,ASM_SIZE,ASM_TUBE_K,asmBarDraw,asmData,asmJpeg,asmLinenTile,asmTq,asmTqn,asmTqr,asmTweedTile} from './assemble.js';
import {ASM_CM_MELTON,ASM_CELL_FADE,ASM_CM_AA,ASM_CM_AA_CUT,ASM_CM_AA_FADE,ASM_CM_BG_SHADOW,ASM_CM_LIGHT,ASM_CM_LOD0,ASM_CM_LOOK,ASM_CM_MIPS,ASM_CM_U16,ASM_CM_WINK,ASM_CM_WLIGHT,ASM_TIE_LIT,asmCmButtons,asmCmCanvas,asmCmFinish,asmCmMips,asmCmMp,asmBuildAfter,asmCmSetup,asmTieSheenK} from './asm-color.js';
const ASM_GL_SEGS=7;   // body + two sleeves + two lapels (and room)
const ASM_GL_TILE=4096;   // a band tile larger than this either way stays on the CPU (asmSuitTex's are about 256 across)
const ASM_GL_CUFFS=15;   // (stage 4) turned shirt parts (P.cuffAng not 0) the shader takes: their index in the lighting texture's high byte
/* (stage 4) the master's turned shirt parts (asmCmPrep's P.cuff / P.cuffAng: a cuff's weave runs along the arm): each part's index into a
   short table of the turned ones (0 = upright: the front, a small part, no part) and the table's cos and sin, worked out here in float64 */
function asmGlCuffs(P){const ix=new Uint8Array(256),cs=[1,0];let n=0;if(P.cuff)P.cuffAng.forEach((a,i)=>{if(a&&i<255){n++;if(n<=ASM_GL_CUFFS){ix[i]=n;cs.push(Math.cos(a),Math.sin(a))}}});return {ix,cs,n}}
/* (stage 6) the largest picture painted on the chip: 2880, the masters' size (ASM_CM_SIZE, scaled to 2048 after, as on the CPU; the PC
   builder, removed 2026-11-16, painted there on its graphics card; tests/asmgl.test.js with ASMGL_SIZE=2880 does), one context; about 440 MB of textures there (twice 2048's, the solved positions as
   floats); a chip whose MAX_TEXTURE_SIZE is under the size has no context (asmGlContext) and the CPU paints */
const ASM_GL_MAX=2880;
let asmGlNot='';   // (stage 6) why the last asmGlTry returned null ('' after a picture), for debugging
const ASM_GL_RETRY_MS=60e3;  // after a lost context, the CPU paints this long before the graphics chip is tried again
const ASM_GL='asm_gl';   // localStorage: '0' = this phone paints every picture on the processor (Settings → Outfit pictures → Advanced)
const asmGlPref=()=>{try{return localStorage.getItem(ASM_GL)!=='0'}catch{return true}};
let asmGlState=null,asmGlNone=false,asmGlEver=false,asmGlRetry=0,asmGlPageOk=null,asmGlLast=null;
/* ---- coverage: the one rule for which looks the graphics chip paints ('' = covered, else why not). Without P only the job is looked at
   (the page's routing, before any setup); with the master's setup P its geometry and lighting too */
/* (stage 5) every master: the jacket masters (suit, vest; suit-open and vest-open have no tie) paint the jacket in the outer garment's
   place, the shirt masters (shirt-tie, shirt-open) the trousers there (their lines along the legs, asmLegsAt); a waistcoat is the jacket's
   own cloth (asmCmItems: the same item), a belt flat, a buckle a kept zone */
const ASM_GL_KINDS=new Set(['suit','vest','suit-open','vest-open','shirt-tie','shirt-open']);
/* (stage 5) two garments' cloth is the same (the waistcoat's is worked out from the jacket's item: the same values, maybe not the same
   object, and after a worker's structured clone never) */
function asmGlSame(a,b){if(a===b)return true;if(ArrayBuffer.isView(a)&&ArrayBuffer.isView(b)){if(/** @type {any} */(a).length!==/** @type {any} */(b).length)return false;for(let i=0;i</** @type {any} */(a).length;i++)if(a[i]!==b[i]&&!(a[i]!==a[i]&&b[i]!==b[i]))return false;return true}
  if(Array.isArray(a)&&Array.isArray(b))return a.length===b.length&&a.every((v,i)=>asmGlSame(v,b[i]));
  if(a&&b&&typeof a==='object'&&typeof b==='object'){const ka=Object.keys(a),kb=Object.keys(b);return ka.length===kb.length&&ka.every(k=>asmGlSame(a[k],b[k]))}return a!==a&&b!==b}
/* (stage 5) the trousers' fold shifts (asmLegsPrep's du, dv: 1/16 px, at most ASM_LEG_FOLD_MAX px) fit a byte each: packed two to a
   16-bit channel (asmGlPack); checked once per setup */
const asmGlLegsM=new WeakMap();
function asmGlLegsOk(P){const L=P.legs;if(!L)return true;let v=asmGlLegsM.get(L);if(v==null){v=true;for(let k=0;k<L.du.length&&v;k++)if(L.du[k]<-128||L.du[k]>127||L.dv[k]<-128||L.dv[k]>127)v=false;asmGlLegsM.set(L,v)}return v}
/* (H4, 2026-12-02) asmGlWhy is its checks in order, each step returning the first reason it finds ('' = none): the job's own
   (master, cloth look, size, background), the cloth's (asmGlWhyCloth: the garments, the tie's and shirt's tiles, the outer garment's,
   asmGlWhySuit for a jacket cloth), then with the setup P its geometry and lighting (asmGlWhySetup) */
function asmGlWhy(job,P){if(!job||!ASM_GL_KINDS.has(job.cm))return 'master '+(job&&job.cm);if(job.look===false)return 'cloth look off';
  if(!(job.size<=ASM_GL_MAX))return 'larger than the graphics chip paints';if(!job.bg)return 'no background picture';
  const Z=ASM_CM_KINDS[job.cm].zones,jk=Z.includes('jacket');
  return asmGlWhyCloth(Z,jk,job.cloth||{})||(P?asmGlWhySetup(P,jk):'')}
/* a tile the shader can read: its size, its colors (3 a texel) and no larger than ASM_GL_TILE either way */
const asmGlTileOk=(t,c)=>!!(t&&c&&t.TW>=1&&t.TH>=1&&c.length>=3*t.TW*t.TH&&t.TW<=ASM_GL_TILE&&t.TH<=ASM_GL_TILE);
/* the look's garments: each zone the master paints has its cloth; then the tie and shirt, then the outer garment */
function asmGlWhyCloth(Z,jk,cl){const oz=jk?'jacket':'trousers';
  for(const z of [oz,'shirt',...['tie','waistcoat','belt'].filter(z=>Z.includes(z))])if(!cl[z])return 'no '+z;
  // (2026-12-02) a coat (the coat kinds, asm-kinds.js ASM_COAT): its own flat cloth (and the melton surface); a coat painted from a
  // close-up or a tile is painted on the CPU
  if(Z.includes('coat')){const co=cl.coat;if(!co)return 'no coat';if(co.suit||co.tile||co.tie)return 'patterned coat'}
  return asmGlWhyTieShirt(cl.tie||{},cl.shirt)||asmGlWhyOuter(cl,oz,jk)}
/* (stage 4) a tie read from a tile (asmTieFor: bands, motifs, weaves; knit, paisley) and a shirt drawn from one (asmCmTile: stripes,
   checks, motifs, woven and herringbone shirts) are covered; a tie or shirt painted any other way (no route gives one today) is not */
function asmGlWhyTieShirt(ti,sh){if(ti.tile||ti.suit)return 'patterned tie';if(sh.suit||sh.tie)return 'patterned shirt';
  if(ti.tie&&!asmGlTileOk(ti.tie,ti.tie.c))return 'tie tile missing or too large';
  if(sh.tile&&(!asmGlTileOk(sh.tile,sh.tile.t||sh.tile.c)||!(sh.tile.mm>0)))return 'shirt tile missing, too large or without its size';
  return ''}
/* (stage 5) the outer garment: the jacket, or on the shirt masters the trousers (a read trousers' tile, asmCmTile, as well as the suit
   cloths); a belt is flat (asmCmRoute), a waistcoat the jacket's cloth */
function asmGlWhyOuter(cl,oz,jk){const ti=cl.tie||{},sh=cl.shirt,j=cl[oz];if(j.tie||(jk&&j.tile))return oz+' drawn from a tile';
  if(j.tile&&(!asmGlTileOk(j.tile,j.tile.t||j.tile.c)||!(j.tile.mm>0)||j.suit))return 'trousers tile missing, too large or without its size';
  if(cl.belt&&(cl.belt.suit||cl.belt.tile||cl.belt.tie))return 'patterned belt';
  if(cl.waistcoat&&!(cl.waistcoat.hex===j.hex&&asmGlSame(cl.waistcoat.suit,j.suit)&&!cl.waistcoat.tile&&!cl.waistcoat.tie))return 'waistcoat cloth not the jacket\'s';
  // the outer garment's, tie's and shirt's tiles share one texture, stacked (asmGlAtlas)
  if((j.suit&&(j.suit.TH||0)>1?j.suit.TH:j.tile?j.tile.TH:0)+(ti.tie?ti.tie.TH:0)+(sh.tile?sh.tile.TH:0)>ASM_GL_TILE)return 'tiles too large together';
  return j.suit?asmGlWhySuit(j.suit,oz):''}
/* (stage 2) a band tile (asmSuitTex: stripes, checks, windowpanes, one or two colours) with or without the stripe breakup (T.k), on
   no grain, the linen texture (asmLinenTile: a linen windowpane), or a plain twill or herringbone grain (asmClothOf: no yarn, floats,
   grain cells, mottle or breaks: those are stage 3's)
   (stage 3) the standalone herringbone (asmTwillTex: yarn, floats, grain cells, mottle, the column break), tweed (asmTweedTile, its
   Donegal fleck) and the small woven figures (asmMicroTex: houndstooth, sharkskin, birdseye, nailhead, a thread grid of at most 8x8)
   are covered; a herringbone's soft column edge (ASM_HB_SOFT, 0 today) is not */
function asmGlWhySuit(T,oz){const C=T.cloth,t=T.t||T.c;
  if(T.wv&&!(T.wv.N>=1&&T.wv.N<=8&&T.wv.g&&T.wv.g.length>=T.wv.N*T.wv.N))return oz+' small figure grid too large';
  if(!t||!(T.TW>=1&&T.TH>=1)||t.length<3*T.TW*T.TH)return oz+' cloth without its tile';
  if(T.TW>ASM_GL_TILE||T.TH>ASM_GL_TILE)return oz+' tile too large';
  if(C&&!T.linen&&((C.kind!=='twill'&&C.kind!=='herringbone')||C.soft))return oz+' cloth '+(C.soft?'herringbone with soft column edges':C.kind||'other');
  if(T.k!=null&&!(T.g&&T.blen>0&&T.mm>0))return oz+' stripe without its ground';
  if((T.TW>1||T.TH>1)&&!(T.mm>0))return oz+' tile without its size';
  return ''}
/* with the master's setup: its background shadow, lighting, turned cuffs, geometry and the trousers' folds */
function asmGlWhySetup(P,jk){
  if(!P.bgShadow)return 'no background shadow';if(!P.lx)return 'no lighting';
  if(P.cuff&&asmGlCuffs(P).n>ASM_GL_CUFFS)return 'too many turned cuffs';
  // the jacket masters need the jacket's geometry; the shirt masters' is the shirt's sleeves (or none: the CPU paints them upright too)
  const g=P.geo;if(jk?!g||g.gar!=='jacket':g&&g.gar!=='shirt')return 'no '+(jk?'jacket':'shirt')+' geometry';
  if(g){if(g.segs.length>ASM_GL_SEGS)return 'too many parts';
    // (stage 5) a polyline sleeve (one part, its points in the tables' rows, at most 256) is covered
    for(const s of g.segs)if(s.parts)for(const p of s.parts){if(p.poly&&(s.parts.length>1||p.poly.length/2>256||!p.cum))return 'polyline part';if(p.fd&&(p.fd.D.some(v=>v)||p.fd.G.some(v=>v)))return 'sleeve flow'}}
  if(!jk&&P.legs&&!asmGlLegsOk(P))return 'trousers folds too large';
  return ''}
const asmGlCovers=(job,P)=>!asmGlWhy(job,P);
/* ---- the context */
/* WebGL2 on an OffscreenCanvas (a Web Worker or the page), or on a page canvas; null where there is none */
function asmGlContext(S){
  let cv=null;try{cv=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(S,S):typeof document!=='undefined'?Object.assign(document.createElement('canvas'),{width:S,height:S}):null}catch{cv=null}
  if(!cv)return null;let gl=null;try{gl=cv.getContext('webgl2',{antialias:false,depth:false,stencil:false,alpha:true,premultipliedAlpha:false,preserveDrawingBuffer:false,powerPreference:'high-performance'})}catch{gl=null}
  if(!gl)return null;{const g=/** @type {any} */(gl);if(g.getParameter(g.MAX_TEXTURE_SIZE)<S)return null}
  // a lost context (the system took the graphics chip back, a phone under memory pressure): the CPU paints until the retry
  if(cv.addEventListener)cv.addEventListener('webglcontextlost',e=>{e.preventDefault();asmGlLost(gl)},false);
  return gl}
function asmGlLost(gl){if(asmGlState&&(!gl||asmGlState.gl===gl)){asmGlRelease(asmGlState);asmGlState=null;asmGlRetry=Date.now()+ASM_GL_RETRY_MS;console.warn('asm-gl: graphics context lost; painting on the processor for now')}}
/* (CR-8-03, 2026-11-17) let a GL state go for good: its textures, framebuffer and programs deleted and the context given back
   (WEBGL_lose_context), so its 176-230 MB at 2048 don't wait for garbage collection and a retry doesn't stack contexts. Used for a lost
   context, a repeated graphics error, a size change and the idle release (asmGlFree, assemble.js asmIdleEnd) */
function asmGlRelease(G){if(!G||!G.gl||G.freed)return;G.freed=true;const gl=G.gl;
  try{if(!gl.isContextLost()){for(const t of [...(G.tex||[]),...(G.gtex||[]),G.ttex,G.bgt,G.lint,G.out])if(t)gl.deleteTexture(t);if(G.fbo)gl.deleteFramebuffer(G.fbo);
      for(const p of new Set([G.prog,...Object.values(G.progs||{})]))if(p)gl.deleteProgram(p);const x=gl.getExtension('WEBGL_lose_context');if(x)x.loseContext()}}
  catch(e){console.warn('asm-gl: release',e)}
  G.tex=G.gtex=null;G.ttex=G.bgt=G.lint=G.out=G.fbo=G.prog=null;G.progs=null;G.key=G.gk=G.bgk=G.clothK=null}
/* (CR-8-01) the idle release on the page: its GL state (made only where the worker has no WebGL2, asmRunPage) */
function asmGlFree(){if(asmGlState){asmGlRelease(asmGlState);asmGlState=null}}
/* whether WebGL2 works here (the worker's ready message; the page's own when the worker has none) */
function asmGlProbe(){try{const cv=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(1,1):typeof document!=='undefined'?document.createElement('canvas'):null;const gl=cv&&cv.getContext('webgl2');
  if(!gl)return false;const x=gl.getExtension('WEBGL_lose_context');if(x)x.loseContext();return true}catch{return false}}
/* the page paints a covered look itself when the worker has no WebGL2 and the page has (asmRun, assemble.js) */
function asmGlOnPage(job,st){if(!job||!job.cm||!st||!st.ok||st.gl!==false||job.gl===false||!asmGlCovers(job))return false;
  if(asmGlPageOk===null)asmGlPageOk=asmGlProbe();return asmGlPageOk}
/* the GL state for a size (made once; null without WebGL2, after a lost context until the retry, or when the program won't build) */
function asmGlInit(S){const G=asmGlState;if(G&&G.S===S&&!G.gl.isContextLost())return G;if(asmGlNone||Date.now()<asmGlRetry)return null;
  if(G&&G.gl.isContextLost()){asmGlLost(G.gl);return null}   // (lost before its event arrived)
  if(G){asmGlRelease(G);asmGlState=null}   // (CR-8-03) another size: the old state is let go, not left to garbage collection
  const gl=asmGlContext(S);if(!gl){if(asmGlEver)asmGlRetry=Date.now()+ASM_GL_RETRY_MS;else asmGlNone=true;return null}
  try{asmGlState={gl,S,prog:asmGlProgram(gl),renderer:asmGlRenderer(gl)};asmGlEver=true}catch(e){console.warn('asm-gl',e);asmGlState=null;asmGlNone=true;return null}return asmGlState}
/* (tests) forget what was found out about WebGL2 here */
function asmGlReset(){asmGlState=null;asmGlNone=false;asmGlEver=false;asmGlRetry=0;asmGlPageOk=null}
/* the renderer's name (WEBGL_debug_renderer_info), for the bench and the tests */
function asmGlRenderer(gl){const x=gl.getExtension('WEBGL_debug_renderer_info');return x?gl.getParameter(x.UNMASKED_RENDERER_WEBGL)+' / '+gl.getParameter(x.UNMASKED_VENDOR_WEBGL):gl.getParameter(gl.RENDERER)}
/* ---- the master-only part, packed for the GPU (once per master; CPU). Replays asmCmBuild's per-pixel rules for the kept zones (skin,
   watch, dark: the master's colour or its clean neighbours', the chroma wall, the button) into one colour + the button's weight, since
   none of it depends on the look */
/* (H4, 2026-12-02) in named steps: the per-pixel channels (asmGlPackChans), the small tables (asmGlPackTab), the dark zone's button
   pieces (asmGlButtons), the kept zones' colors (asmGlPackKeep), the parts' geometry (asmGlPackGeo); the flow, rows and cuffs here */
function asmGlPack(P){const S=P.S,LX=P.lx,geo=P.geo;
  // (stage 5) the outer garment (z0): the jacket on the jacket masters, the trousers on the shirt masters
  const jk=ASM_CM_KINDS[P.kind].zones.includes('jacket'),z0=jk?'jacket':'trousers',cu=asmGlCuffs(P);
  const {a,s4,l1,l2,W}=asmGlPackChans(P,jk,z0,cu);
  // (stage 5) a polyline sleeve's points go in the tables' rows 3.. (asmGlPackTab), its row in the parts' table (asmGlPackGeo)
  const polys=geo?geo.segs.filter(g=>g.parts&&g.parts[0].poly).map(g=>g.parts[0]):[];
  const {tab,TWb,LG}=asmGlPackTab(P,jk,polys),keep=asmGlPackKeep(P,asmGlButtons(P)),{G,Q,tube,tw,th}=asmGlPackGeo(geo,polys);
  const F=ASM_FLOW,fl=geo&&geo.flow,flow=new Float32Array(2*F.nu*F.nv);if(fl)for(let i=0;i<F.nu*F.nv;i++){flow[2*i]=fl.D[i];flow[2*i+1]=fl.G[i]}
  const row=new Int32Array(2*S).fill(-1);if(LX.tl)for(let y=0;y<S;y++){row[2*y]=LX.tl[y];row[2*y+1]=LX.tr[y]}
  const cuCs=new Float32Array(4*8);cuCs.set(cu.cs.slice(0,32));
  return {S,a,s4,l1,l2,keep,G,Q,tube,tw,th,flow,fl:fl?[fl.mid,fl.hw,fl.ysh,1]:[0,1,0,0],row,sm:[LX.sm[z0]||0,LX.sm.shirt||0],cuCs,cuff:P.cuff?1:0,
    W,Wv:P.A.waistcoat?1:0,Wc:P.A.coat?1:0,smC:LX.sm.coat||0,smW:LX.sm.waistcoat||0,tab,TWb,THb:3+polys.length,out:jk?0:1,legs:LG?1:0,ly:LG?[LG.y0,LG.y1]:[0,0],garS:geo&&geo.gar==='shirt'?1:0}}
/* the per-pixel channels: shares (a), shading and the background's shadow (s4), the large folds' light and contact shadows (l1, l2), the
   part channel; and the waistcoat's (W) */
function asmGlPackChans(P,jk,z0,cu){const N=P.N,A=P.A,LX=P.lx,geo=P.geo,z8=new Uint8Array(N),z16=new Uint16Array(N);
  const sh=P.shade,a=new Uint8Array(4*N),s4=new Uint16Array(4*N),l1=new Uint16Array(4*N),l2=new Uint16Array(4*N);
  const ch=(dst,i,src)=>{if(!src)return;for(let k=0;k<N;k++)dst[4*k+i]=src[k]};
  ch(a,0,A[z0]||z8);ch(a,1,A.tie||z8);ch(a,2,A.background||z8);ch(a,3,A.shirt||z8);
  ch(s4,0,sh[z0]||z16);ch(s4,1,sh.tie||z16);ch(s4,2,sh.shirt||z16);ch(s4,3,P.bgShadow||z8);
  ch(l1,0,LX.smb[z0]||z16);ch(l1,1,LX.smb.shirt||z16);ch(l1,2,LX.ao[z0]||z16);ch(l1,3,LX.ao.shirt||z16);
  ch(l2,0,LX.ao.tie||z16);ch(l2,3,geo?geo.seg:z8);
  // the jacket masters: the jacket body's shadow under its sleeves and lapels, its lit rim; (stage 4) the shirt part's turn (asmGlCuffs)
  // in the part channel's high byte, beside the jacket part (under ASM_GL_SEGS) in its low one
  if(jk){ch(l2,1,LX.aob||z16);ch(l2,2,LX.rim||z16);if(P.cuff)for(let k=0;k<N;k++){const c=P.cuff[k];if(c<255&&cu.ix[c])l2[4*k+3]|=cu.ix[c]<<8}}
  // (stage 5) the shirt masters have neither (no jacket, no cuffs in a jacket's sleeve): the belt's light, the trousers' fold shifts (two
  // bytes, +128) and the belt's share in the part channel's high byte take their places
  else{ch(l2,1,sh.belt||z16);const L=P.legs;for(let k=0;k<N;k++){l2[4*k+2]=L?(L.du[k]+128)|((L.dv[k]+128)<<8):128|128<<8;if(A.belt)l2[4*k+3]|=A.belt[k]<<8}}
  // (stage 5) the waistcoat (vest masters): its share, light, large folds and contact shadow, one more texture
  let W=null;if(A.waistcoat&&!A.coat){W=new Uint16Array(4*N);ch(W,0,A.waistcoat);ch(W,1,sh.waistcoat||z16);ch(W,2,LX.smb.waistcoat||z16);ch(W,3,LX.ao.waistcoat||z16)}
  // (2026-12-02) a coat (the coat kinds): its share, light, large folds and contact shadow beside the waistcoat's in the same texture,
  // 32 bits a channel (the sampler units are all taken): the waistcoat's in the low bits (its share in the low byte), the coat's above
  if(A.coat){W=new Uint32Array(4*N);const wz=A.waistcoat,ws=sh.waistcoat,wl=LX.smb.waistcoat,wa=LX.ao.waistcoat,cs=sh.coat||z16,cb=LX.smb.coat||z16,ca=LX.ao.coat||z16;
    for(let k=0;k<N;k++){const j=4*k;W[j]=(wz?wz[k]:0)|(A.coat[k]<<8);W[j+1]=((ws?ws[k]:0)|(cs[k]<<16))>>>0;W[j+2]=((wl?wl[k]:0)|(cb[k]<<16))>>>0;W[j+3]=((wa?wa[k]:0)|(ca[k]<<16))>>>0}}
  return {a,s4,l1,l2,W}}
/* (stage 5) small tables (RGBA32F, max(S, 256) wide): row 0 the legs' fly and cylinder middles per row and floor(i / lsc) (the tweed's
   cell: lsc = 116/174 on the shirt masters is no power of two, and float32 could land in the next cell), row 1 the cylinders' radii,
   row 2 the sRGB-to-linear table (ASM_LIN)
   (stage 5) rows 3.. a polyline sleeve's points (asmPolyAt: an arm bent less than ASM_CREASE_DEG, the shirt masters' hanging arms):
   x, y and the length along it to there */
function asmGlPackTab(P,jk,polys){const S=P.S,L=ASM_LIN;
  const TWb=Math.max(S,256),tab=new Float32Array(4*TWb*(3+polys.length)),lsc=(S/ASM_SIZE)*ASM_CM_KINDS[P.kind].pxmm,LG=P.legs&&!jk?P.legs:null;
  for(let i=0;i<TWb;i++){tab[4*i+3]=Math.floor(i/lsc);if(LG&&i<S){tab[4*i]=LG.xf[i];tab[4*i+1]=LG.co[2*i];tab[4*i+2]=LG.co[2*i+1];tab[4*(TWb+i)]=LG.R[2*i];tab[4*(TWb+i)+1]=LG.R[2*i+1]}}
  for(let i=0;i<256;i++)tab[4*(2*TWb+i)]=L[i];
  polys.forEach((p,r)=>{for(let q=0;q<p.poly.length/2;q++)tab.set([p.poly[2*q],p.poly[2*q+1],p.cum[q],0],4*((3+r)*TWb+q))});
  return {tab,TWb,LG}}
/* the button pieces of the dark zone (asmCmBuild's BL/BT, as it is): each pixel's piece (BL, -1 none) and each piece's middle and
   radius (BT, null when it isn't a button's size) */
function asmGlButtons(P){const S=P.S,N=P.N,A=P.A;
  let BL=null;const BT=[];if(A.dark){BL=new Int32Array(N).fill(-1);const st=[];
    for(let s0=0;s0<N;s0++){if(A.dark[s0]<=96||BL[s0]>=0)continue;const id=BT.length;let n=0,sx=0,sy=0,x0=1e9,x1=-1,y0=1e9,y1=-1;st.push(s0);BL[s0]=id;
      while(st.length){const q=st.pop(),x=q%S,y=(q-x)/S;n++;sx+=x;sy+=y;if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
        for(const nb of [q-1,q+1,q-S,q+S])if(nb>=0&&nb<N&&BL[nb]<0&&A.dark[nb]>96&&Math.abs(nb%S-x)<=1){BL[nb]=id;st.push(nb)}}
      BT.push(n>20&&x1-x0<160&&y1-y0<160?{cx:sx/n,cy:sy/n,R:Math.max(x1-x0,y1-y0)/2+2}:null)}
    for(let k=0;k<N;k++)if(A.dark[k]&&BL[k]<0){const x=k%S;for(let r=1;r<=3&&BL[k]<0;r++)for(const nb of [k-r,k+r,k-r*S,k+r*S])if(nb>=0&&nb<N&&BL[nb]>=0&&Math.abs(nb%S-x)<=r){BL[k]=BL[nb];break}}}
  return {BL,BT}}
/* the kept zones (skin, watch, buckle, dark): the master's color or its clean neighbors' (P.keep), the chroma wall; a button's light
   as a weight in the fourth channel (its color is the look's jacket) */
function asmGlPackKeep(P,{BL,BT}){const S=P.S,N=P.N,A=P.A,L=ASM_LIN,M=P.M,CLEAN=248;
  const keep=new Float32Array(4*N),c=[0,0,0];
  for(const z of ['skin','watch','buckle','dark']){if(!A[z]||P.names.indexOf(z)<0)continue;const K=P.keep[z],I=K.I;let p=0;
    for(let k=0;k<N;k++){const a8=A[z][k];if(!a8)continue;const al=a8/255,x=k%S,y=(k-x)/S,j=4*k;while(p<I.length&&I[p]<k)p++;
      if(a8<CLEAN&&p<I.length&&I[p]===k){c[0]=K.C[3*p];c[1]=K.C[3*p+1];c[2]=K.C[3*p+2]}else{c[0]=L[M[j]];c[1]=L[M[j+1]];c[2]=L[M[j+2]]}
      if(z==='skin'&&c[2]>c[0]*.92)c[2]=c[0]*.92;if(c[1]>Math.max(c[0],c[2]))c[1]=Math.max(c[0],c[2]);
      const bt=z==='dark'&&BL&&BL[k]>=0?BT[BL[k]]:null;
      if(bt){const dx=(x+.5-bt.cx)/bt.R,dy=(y+.5-bt.cy)/bt.R,d=Math.hypot(dx,dy);let L0=.016+.05*Math.pow(Math.max(0,1-Math.hypot(dx+.3,dy+.35)/.75),2);
        if(d>.74&&d<.96)L0+=.03*(1-Math.abs(d-.85)/.11);for(const [hx,hy] of [[-.2,-.2],[.2,-.2],[-.2,.2],[.2,.2]]){const hd=Math.hypot(dx-hx,dy-hy);if(hd<.12)L0*=.15+.85*hd/.12}
        const Lm=.2126*c[0]+.7152*c[1]+.0722*c[2],shd=Math.min(1,Math.max(.35,Lm/.02));keep[j+3]+=al*L0*shd;continue}   // the colour (the jacket's) is the look's: weight here
      keep[j]+=al*c[0];keep[j+1]+=al*c[1];keep[j+2]+=al*c[2]}}
  return keep}
/* the geometry: per part a row of (middle, half width) along it (tube, tw x th)
   (Q: the crease's choice of part in whole numbers, asmTubePartQ's: the crease point and direction, the two thresholds, each part's
   point and normal) */
function asmGlPackGeo(geo,polys){
  const G=new Float32Array(4*ASM_GL_SEGS*9),Q=new Int32Array(4*ASM_GL_SEGS*4),rows=[];let tw=1;
  if(geo)geo.segs.forEach((g,si)=>{const b=4*si*9;
    if(g.parts){G[b]=1;G[b+1]=g.parts.length;const k=g.crease;
      if(g.parts[0].poly){G[b+3]=g.parts[0].poly.length/2;G[b+4]=3+polys.indexOf(g.parts[0])}   // (stage 5) a polyline: its points, its row
      if(k){G[b+2]=1;G.set([k.x,k.y,k.mx,k.my],b+4);G.set([k.r0,k.r1,0,0],b+8);
      const U=g.parts[0],L=g.parts[1]||U;Q.set([asmTq(k.x),asmTq(k.y),asmTqn(k.mx),asmTqn(k.my),asmTqr(k.r0),asmTqr(k.r1),0,0,
        asmTq(U.x),asmTq(U.y),asmTqn(U.nx),asmTqn(U.ny),asmTq(L.x),asmTq(L.y),asmTqn(L.nx),asmTqn(L.ny)],16*si)}
      g.parts.forEach((p,pi)=>{const o=b+12+12*pi;G.set([p.x,p.y,p.dx,p.dy],o);G.set([p.nx,p.ny,p.fd?p.fd.k:1,p.t?1:0],o+4);
        if(p.t){G.set([p.t.a0,p.t.bs,p.t.n,rows.length],o+8);rows.push(p.t);tw=Math.max(tw,p.t.n)}})}
    else if(si&&g.cs!=null){G[b]=2;G.set([g.cs,g.sn,g.cx,g.cy],b+4)}});
  const tube=new Float32Array(2*tw*Math.max(1,rows.length));rows.forEach((t,r)=>{for(let i=0;i<t.n;i++){tube[2*(r*tw+i)]=t.c[i];tube[2*(r*tw+i)+1]=t.R[i]}});
  return {G,Q,tube,tw,th:Math.max(1,rows.length)}}
/* ---- the shaders */
const asmGlF=v=>{const s=String(+v);return /[.e]/.test(s)?s:s+'.0'};
/* asmH32 and asmCellV (asm-color.js) in GLSL: the same bits from the same cells; a later stage's cloth uses these too */
function asmGlHashGlsl(){const F=asmGlF(ASM_CELL_FADE);return `
uint h32(int i,int j,uint a,uint b){return (uint(i)*a)^(uint(j)*b);}
float cellV(float u,float v,uint a,uint b,uint m){float fi=floor(u),fj=floor(v),fu=u-fi,fv=v-fj,F=${F};int i=int(fi),j=int(fj);
  int di=fu<F?-1:(fu>1.-F?1:0),dj=fv<F?-1:(fv>1.-F?1:0);float h00=float(h32(i,j,a,b)%m);if(di==0&&dj==0)return h00;
  float wu=di<0?(F-fu)/(2.*F):(di>0?(fu-1.+F)/(2.*F):0.),wv=dj<0?(F-fv)/(2.*F):(dj>0?(fv-1.+F)/(2.*F):0.);
  return (h00*(1.-wu)+float(h32(i+di,j,a,b)%m)*wu)*(1.-wv)+(float(h32(i,j+dj,a,b)%m)*(1.-wu)+float(h32(i+di,j+dj,a,b)%m)*wu)*wv;}
// floor(v/3) for a whole v exactly (a shader's division may land a hair under a whole number)
float fdiv3(float v){float r=floor(v+.5);return abs(v-r)<1e-3&&r>=0.?float(int(r)/3):floor(v/3.);}`}
/* the fragment shader: asmCmBuild's per-pixel loop for the covered zones (constants written in from the app's) */
/* (stage 5) one program per kind of master (asmGlVar: the outer garment, a waistcoat, the shirt's sleeves, the legs' table, polyline
   sleeves), those switches written in as constants: SwiftShader runs every branch of a program, so the trousers', waistcoat's and
   polylines' code in every program made a suit-master look twice as slow (1.0-1.7 s -> 2.4-2.7 s at 2048); a phone's chip skips them
   either way but keeps fewer registers busy */
function asmGlFrag(v='00000'){const LK=ASM_CM_LOOK,LI=ASM_CM_LIGHT,F=ASM_FLOW,f=asmGlF,V=String(v).split('').map(Number);
  return `#version 300 es
precision highp float;precision highp int;precision highp usampler2D;precision highp isampler2D;
uniform usampler2D uA,uSh,uL1,uL2,uBG,uGR,uGeoI,uW;uniform sampler2D uKeep,uTube,uFlow,uGeo,uTile,uTab;uniform isampler2D uRow;
// (stage 5) the master: the outer garment (0 the jacket, 1 the trousers), the legs' table there, a waistcoat (uW), the shirt's sleeves
// (geo.gar 'shirt'); the legs' first and last row; the waistcoat's mean light; the belt's colour; a read trousers' tile (has one, repeat)
const int uOut=${V[0]|0},uWc=${V[1]|0},uGarS=${V[2]|0},uLegs=${V[3]|0},uPoly=${V[4]|0},uCt=${V[5]|0};
// (2026-12-02) a coat (uCt): its flat colour, its look (full look, folds' lighting, melton, lit), the look's lift and boost, its material,
// its zone mean light
uniform vec3 uCo,uMatC;uniform vec4 uCoM,uCoL;uniform float uSmC;uniform ivec2 uLy;uniform float uSmW;uniform vec3 uBelt;uniform vec4 uOT;
uniform int uS,uHasGeo,uGeo16;uniform vec4 uG[${ASM_GL_SEGS*9}];uniform ivec4 uQ[${ASM_GL_SEGS*4}];uniform vec4 uFl;uniform vec2 uSm;
uniform vec3 uJ,uJ2,uSt,uTi,uBtn,uSg;uniform vec4 uJm;uniform vec4 uJl;uniform vec4 uSlv;uniform vec4 uTw;uniform vec4 uSl;uniform vec3 uMatO,uMatS,uMatT;uniform float uWin,uTieK,uLs,uAA;
uniform ivec4 uTT;uniform vec4 uRep,uSk,uCl;   // the band tile (TW, TH, has a tile, has the stripe breakup); its repeat, the breakup, the grain
uniform sampler2D uLinT;uniform int uLinen,uLinN;uniform float uLsc;   // the linen texture (asmLinenTile, uLinN square), on a linen cloth
// (stage 3) the herringbone's extras: yarn, float, float length, grain; mottle, thin, break, pair break. A tweed (uLinT holds asmTweedTile's
// r and f then): has a second colour, its mix. A small woven figure: N (0 = none), thread width, swing, mix toward the second colour; the grid
uniform vec4 uHb1,uHb2;uniform int uTweed;uniform vec4 uTd;uniform vec3 uTc2;uniform vec4 uWv;uniform vec4 uWg[16];uniform vec3 uWc2;
// (stage 4) the tiles' places in uTile (x, y, width, height: 0 jacket, 1 tie, 2 shirt); the tie's tile (has one, the knot's last row), its
// repeat, its turns (the blade's cos/sin, the knot's; on the solved pieces 80/81 the pattern's own); the shirt's (has one), its repeat,
// fine (3x3 points), has turned parts; the turned parts' cos/sin, two to a vec4 (entry 0 upright)
uniform ivec4 uTO[15];uniform ivec2 uTie;uniform vec2 uTr,uTs;uniform vec4 uTa;uniform int uShT;uniform vec4 uShR;uniform vec4 uCu[8];
out vec4 oC;
const float PI=3.14159265358979;
float lum(vec3 c){return .2126*c.r+.7152*c.g+.0722*c.b;}
float lin(uint v){return texelFetch(uTab,ivec2(int(v),2),0).r;}   // (stage 5: ASM_LIN in the tables' row 2)
${asmGlHashGlsl()}
// --- uvAt (asmTubePart, asmTubeRaw, asmTubeAt, asmFlowAt, asmUvAt)
vec2 tubeRaw(int o,vec2 P){vec4 a=uG[o],n=uG[o+1];vec2 d=P-a.xy;return vec2(dot(d,n.xy),dot(d,a.zw));}
// which part (asmTubePartQ): in whole numbers, the point in 1/16 px, so the choice is the CPU's exactly
int tubePart(int si,int b,vec2 P){int U=b+3,L=b+6;if(uG[b].z<.5)return U;int q=4*si;ivec2 I=ivec2(floor(P*16.+.5));ivec4 k=uQ[q],pu=uQ[q+2],pl=uQ[q+3];ivec2 th=uQ[q+1].xy;
  ivec2 d=I-k.xy;if(d.x*k.z+d.y*k.w>0){ivec2 e=I-pl.xy;return e.x*pl.z+e.y*pl.w<th.y?U:L;}ivec2 e=I-pu.xy;return e.x*pu.z+e.y*pu.w<th.x?L:U;}
// (stage 5) a polyline part (asmPolyAt): the nearest point's [across (signed), along]; a segment's end taken as the next one's start exactly,
// so a point in the fan beyond a bend ties exactly as on the CPU and the first segment wins on both
vec2 polyAt(int row,int n,vec2 P){float best=1e30;vec2 r=vec2(0.);
  for(int q=0;q<n-1;q++){vec4 A=texelFetch(uTab,ivec2(q,row),0),B=texelFetch(uTab,ivec2(q+1,row),0);vec2 a=A.xy,d=B.xy-a;float l2=dot(d,d);if(l2==0.)l2=1.;
    float t=clamp(dot(P-a,d)/l2,0.,1.);vec2 pp=t<=0.?a:(t>=1.?B.xy:a+d*t),e=P-pp;float d2=dot(e,e);
    if(d2<best){best=d2;float l=sqrt(l2);r=vec2(((P.x-a.x)*d.y-(P.y-a.y)*d.x)/l,A.z+t*l);}}
  return r;}
vec2 tubeAt(int si,int b,vec2 P){int o=tubePart(si,b,P);vec2 r=uPoly==1&&uG[b].w>.5?polyAt(int(uG[b+1].x),int(uG[b].w),P):tubeRaw(o,P);vec4 q=uG[o+1];if(q.w<.5)return r;vec4 t=uG[o+2];float n=t.z;
  float f=clamp((r.y-t.x)/t.y-.5,0.,n-1.);float i=floor(f),j=min(n-1.,i+1.),w=f-i;int row=int(t.w);
  vec2 ci=texelFetch(uTube,ivec2(int(i),row),0).xy,cj=texelFetch(uTube,ivec2(int(j),row),0).xy;float c=ci.x*(1.-w)+cj.x*w,Rh=ci.y*(1.-w)+cj.y*w,R=Rh*${f(ASM_TUBE_K)};
  float x=(r.x-c)/R,ax=abs(x);float u=ax<.95?R*asin(x):sign(x)*R*(1.2532+(ax-.95)*3.2026);return vec2(u,r.y)/q.z;}
vec2 flowAt(vec2 P){float u=(P.x-uFl.x)/uFl.y,au=abs(u);float x=au/${f(F.d)},y=((P.y-uFl.z)/uFl.y-(${f(F.v0)}))/${f(F.d)};x=min(x,${f(F.nu-1)});y=clamp(y,0.,${f(F.nv-1)});
  int i=min(${F.nu-2},int(x)),j=min(${F.nv-2},int(y));float fx=x-float(i),fy=y-float(j);
  vec2 a=texelFetch(uFlow,ivec2(i,j),0).xy,b=texelFetch(uFlow,ivec2(i+1,j),0).xy,c=texelFetch(uFlow,ivec2(i,j+1),0).xy,d=texelFetch(uFlow,ivec2(i+1,j+1),0).xy;
  vec2 v=a*(1.-fx)*(1.-fy)+b*fx*(1.-fy)+c*(1.-fx)*fy+d*fx*fy;return vec2(P.x-(u<0.?-1.:1.)*uFl.y*v.x,P.y+uFl.y*v.y);}
// the solved cloth position (asmUvAt): from the four pixel centres around P that belong to the same piece r as the pixel p
// (the positions as the maps hold them, 16-bit (value+1024)*16, at a phone's 2048; floats at another size)
vec2 geoV(ivec2 c){return uGeo16==1?vec2(texelFetch(uGeoI,c,0).xy)/16.-1024.:texelFetch(uGeo,c,0).xy;}
vec2 geoAt(ivec2 p,uint r,vec2 P){vec2 q=P-.5,f0=floor(q),fq=q-f0;ivec2 b=ivec2(f0);vec2 s=vec2(0.);float sw=0.;
  for(int j=0;j<2;j++)for(int i=0;i<2;i++){ivec2 c=b+ivec2(i,j);if(c.x<0||c.y<0||c.x>=uS||c.y>=uS)continue;if(texelFetch(uGR,c,0).r!=r)continue;
    float w=(i==1?fq.x:1.-fq.x)*(j==1?fq.y:1.-fq.y);s+=w*geoV(c);sw+=w;}
  return sw>1e-6?s/sw:geoV(p);}
// without a solved position: the sleeves' tubes, the lapels' axes, the body's flow
vec2 uvFall(int si,vec2 P){int b=si*9;float ty=uG[b].x;if(ty>.5&&ty<1.5)return tubeAt(si,b,P);
  if(ty>1.5){vec4 g=uG[b+1];return vec2((P.x-g.z)*g.x+(P.y-g.w)*g.y,(P.y-g.w)*g.x-(P.x-g.z)*g.y);}return uFl.w>.5?flowAt(P):P;}
// (the jacket's: the body solved, then through the stripe flow; sleeve parts 10..39 and lapels 40..59 solved in the painter's own frames;
// else uvFall: since stage 5 written into uvC below)
// (stage 4) a shirt pixel on piece r: the front in the V (2, off the jacket's parts) and the cuffs (60..79) solved, else as the jacket's
// (stage 5) on the shirt masters its sleeve parts (10..39) too
vec2 uvShirt(int si,vec2 P,ivec2 p,uint r){if((r==2u&&si==0)||(r>=60u&&r<80u)||(uGarS==1&&r>=10u&&r<40u))return geoAt(p,r,P);return uvFall(si,P);}
// (stage 5) the trousers (asmLegsAt): across = cloth from the fly on the hips' and legs' cylinders, along = the row, both moved by the
// pixel's fold shift (two bytes in the lighting texture's z, +128, in 1/16 px); or their solved positions (piece 3) with the same shift
vec2 legsD(ivec2 p){uint v=texelFetch(uL2,p,0).z;return vec2(float(int(v&255u)-128),float(int(v>>8u)-128))/16.;}
vec2 legsAt(vec2 P,ivec2 p){int y=clamp(int(floor(P.y)),uLy.x,uLy.y);vec4 a=texelFetch(uTab,ivec2(y,0),0),b=texelFetch(uTab,ivec2(y,1),0);
  bool s=!(P.x<a.x);float t=abs(P.x-a.x),co=s?a.z:a.y,R=s?b.y:b.x,q=(t-co)/R;
  float u=q>.95?co+R*(${f(Math.asin(.95))}+(q-.95)*${f(1/Math.sqrt(1-.95*.95))}):(q<-.95?co+R*(${f(-Math.asin(.95))}+(q+.95)*${f(1/Math.sqrt(1-.95*.95))}):co+R*asin(q));
  return vec2(s?u:-u,P.y)+legsD(p);}
// the outer garment's cloth position: the jacket's (and the waistcoat's, uvAt) or the trousers'; written once with each step appearing
// once (a shader's functions are inlined at every call: two whole paths per call made the program too large for SwiftShader)
vec2 uvC(int si,vec2 P,ivec2 p){uint r=uHasGeo==1?texelFetch(uGR,p,0).r:0u;bool tr=uOut==1;
  bool sv=tr?r==3u:((r==1u&&uFl.w>.5&&si==0)||(r>=10u&&r<60u));vec2 c=sv?geoAt(p,r,P):P;
  if(tr&&uLegs==1)return sv?c+legsD(p):legsAt(P,p);
  if(sv&&(tr||r!=1u))return c;
  int b=si*9;float ty=uG[b].x;if(!sv&&ty>.5&&ty<1.5)return tubeAt(si,b,P);
  if(!sv&&ty>1.5){vec4 g=uG[b+1];return vec2((P.x-g.z)*g.x+(P.y-g.w)*g.y,(P.y-g.w)*g.x-(P.x-g.z)*g.y);}
  return uFl.w>.5?flowAt(c):c;}
// --- the look and the lighting (lookBase, lookAfter, lxF, lxPost)
float matS(float s,vec3 m){return (s<1.?pow(max(s,0.),m.x):1.+(s-1.)*m.y)*m.z;}
vec3 tone(vec3 c){vec3 v=pow(max(c,0.),vec3(1./2.2)),w=1.-v,v2=v*v;v=v+${f(LK.toe)}*w*w*w-${f(LK.sh)}*v2*v2;return pow(max(v,0.),vec3(2.2));}   // (cubes written out: GLSL's pow is undefined below 0)
vec3 lookAfter(vec3 c,float s,bool shirt,int x,int y,bool plain,float tw,float bo){
  if(plain&&!shirt){float u=float(x)/uLs,v=float(y)/uLs;float h=float(h32(int(floor((u+v)/2.)),int(fdiv3(v)),73856093u,19349663u)%1024u)/512.-1.;
    tw=1.+${f(LK.grain)}*bo*(.6*cos(2.*PI*fract((u+v)/4.))+.5*h);c*=tw;}
  float t=clamp((s-${f(LK.s0)})/(${f(LK.s1-LK.s0)}),0.,1.);c+=${f(LK.sheen)}*t*t*(3.-2.*t)*(shirt?.25:1.)*max(0.,1.+${f(LK.sk)}*(tw-1.));return tone(c);}
vec3 lookBase(vec3 b,float lift){float y=lum(b);if(y<lift)b+=lift-y;float m=max(b.r,max(b.g,b.b));if(m>${f(LK.cmax)})b*=${f(LK.cmax)}/m;return b;}
vec3 post(vec3 c,int z,uint k,int x,ivec2 tr,float s,float rim){float h=0.,sl=min(s,1.3);if(z==0)h+=${f(LI.rim)}*rim*sl;
  if(z==1&&tr.x>=0){float w=float(tr.y-tr.x);if(w>4.){float u=((float(x-tr.x))/w-${f(LI.tp)})/${f(LI.tsw)};h+=${f(LI.ts)}*uTieK*exp(-u*u)*sl*clamp((s-${f(ASM_TIE_LIT[0])})/${f(ASM_TIE_LIT[1])},0.,${f(ASM_TIE_LIT[2])});}}c+=h;
  float S=float(uS),d=clamp(1.-s/.85,0.,1.),l=clamp((s-.95)/.5,0.,1.)*(1.-float(x)/S),y0=lum(c);
  c.r*=1.+${f(LI.warm)}*d*.9-${f(LI.cool)}*l*.5;c.g*=1.+${f(LI.warm)}*d*.15;c.b*=1.-${f(LI.warm)}*d*.9+${f(LI.cool)}*l*1.2;float y1=lum(c);if(y1>0.)c*=y0/y1;
  float h1=float(h32(int(k),int(k>>7u),2246822519u,3266489917u))/4294967296.,h2=float(h32(int(k+977u),int(k>>3u),2654435761u,1u))/4294967296.;return c*(1.+${f(LI.grain)}*(h1+h2-1.));}
// a garment's flat colour (lookBase if dark), times its light (above 1: neutral light), then the look's after-part
vec3 flatC(vec3 base,float s,bool look,float lift,float bo,bool shirt,int x,int y){if(look)base=lookBase(base,lift);vec3 c;
  if(s<=1.)c=base*s;else c=base+(s-1.)*lum(base);if(look)c=lookAfter(c,s,shirt,x,y,true,1.,bo);return c;}
// (2026-12-02) a heavy wool coat's brushed surface (asm-color.js asmMelton): a felted fibre along a turning diagonal, a nap lifting lit cloth
float hFb(int i,int j){return float(h32(i,j,2654435761u,2246822519u)%1024u)/512.-1.;}
float hNp(int i,int j){return float(h32(i,j,1103515245u,12345u)%2048u)/1024.-1.;}
vec3 meltonC(vec3 c,int x,int y,float s){float u0=float(x)/uLs,v0=float(y)/uLs;int u=int(floor(u0)),v=int(floor(v0)),d=(h32(u>>4,v>>4,374761393u,668265263u)&1u)!=0u?-1:1;
  float n=(hFb(u,v)+hFb(u+d,v+1)+hFb(u-d,v-1))/3.,a=u0/${f(ASM_CM_MELTON.m)},b=v0/${f(ASM_CM_MELTON.m)},i0=floor(a),j0=floor(b),fa=a-i0,fb=b-j0,sa=fa*fa*(3.-2.*fa),sb=fb*fb*(3.-2.*fb);int i=int(i0),j=int(j0);
  float vn=(hNp(i,j)*(1.-sa)+hNp(i+1,j)*sa)*(1.-sb)+(hNp(i,j+1)*(1.-sa)+hNp(i+1,j+1)*sa)*sb,lt=clamp((s-${f(ASM_CM_MELTON.s0)})/${f(ASM_CM_MELTON.s1-ASM_CM_MELTON.s0)},0.,1.);
  return c*(1.+${f(ASM_CM_MELTON.fib)}*n)+${f(ASM_CM_MELTON.nap)}*lt*(.6+.4*vn)*lum(c);}
// (2026-12-02) the coat: its light s (the material's folds, a lighter cloth's large folds sl around the zone mean), its contact shadow ao,
// the window; its flat colour (the full look on a dark cloth), the melton surface, the lighting's after-part (no rim, no sheen band)
vec3 coatC(int x,int y,uint k,ivec2 tr,float s,float sl,float ao){bool look=uCoM.x>.5;s=matS(s,uMatC);
  if(uCoM.y>.5&&uSmC>0.){if(sl>.01)s=uSmC*pow(sl/uSmC,${f(LK.lgam)})*(s/sl);}
  if(uCoM.w>.5){s*=1.-${f(LI.ak)}*ao/${f(ASM_CM_U16)};s*=1.+uWin*(look?${f(LI.wd)}:1.)*(1.-2.*float(x)/float(uS));}
  vec3 c=flatC(uCo,s,look,uCoL.x,uCoL.y,false,x,y);if(uCoM.z>.5)c=meltonC(c,x,y,s);if(uCoM.w>.5)c=post(c,2,k,x,tr,s,0.);return c;}
// the app's suit cloth (suitCol): a band tile read at four points a pixel (asmCmAt: bilinear, wrapping), or a 1x1 tile's colour
// (stage 4) tile t of the three stacked in uTile (uTO[t]: its place and size)
// (2026-11-14) filtered reads (asm-color.js asmCmRead): uTO[5t+L] is tile t's level L (0 the tile, 1..4 its halvings, asmCmMips); tileRead:
// the n x n points of one pixel (in repeats, row by row) -> their mean, from the level whose texels are as far apart as the points
vec3 tileLv(int ix,float u,float v);
vec3 tileAt(int t,float u,float v){return tileLv(t*5,u,v);}
vec3 tileRead(int t,vec2 q[9],int n){int m=n-1,N=n*n;ivec4 o=uTO[t*5];float ax=abs(q[m].x-q[0].x),ay=abs(q[n*m].x-q[0].x),bx=abs(q[m].y-q[0].y),by=abs(q[n*m].y-q[0].y);
  float fp=max(max(ax,ay)*float(o.z),max(bx,by)*float(o.w))/float(m),lod=fp>${f(ASM_CM_LOD0)}?min(log2(fp/${f(ASM_CM_LOD0)}),${f(ASM_CM_MIPS)}):0.;vec3 a=vec3(0.),b=vec3(0.);
  int l0=int(floor(lod)),l1=l0<${ASM_CM_MIPS}?l0+1:l0;float fr=lod-float(l0);
  for(int i=0;i<9;i++){if(i<N){a+=tileLv(t*5+l0,q[i].x,q[i].y);if(lod>0.)b+=tileLv(t*5+l1,q[i].x,q[i].y);}}
  return (lod>0.?a*(1.-fr)+b*fr:a)/float(N);}
vec3 tileLv(int ix,float u,float v){ivec4 o=uTO[ix];int TW=o.z,TH=o.w;float x=(u-floor(u))*float(TW)-.5,y=(v-floor(v))*float(TH)-.5,x0=floor(x),y0=floor(y),fx=x-x0,fy=y-y0;
  int i0=(int(x0)+TW)%TW+o.x,i1=(int(x0)+1+TW)%TW+o.x,j0=(int(y0)+TH)%TH+o.y,j1=(int(y0)+1+TH)%TH+o.y;
  return (texelFetch(uTile,ivec2(i0,j0),0).rgb*(1.-fx)+texelFetch(uTile,ivec2(i1,j0),0).rgb*fx)*(1.-fy)+(texelFetch(uTile,ivec2(i0,j1),0).rgb*(1.-fx)+texelFetch(uTile,ivec2(i1,j1),0).rgb*fx)*fy;}
// (stage 4) the tie read from its tile (asmCmBuild's tie: four points a pixel, turned by the blade's lean and the pattern's angle, a quarter
// turn more in the knot; on the solved knot (80) and blade (81) their positions, turned by the pattern's angle only)
vec3 tieBase(int x,int y,ivec2 p){float X=float(x),Y=float(y);uint r=uHasGeo==1?texelFetch(uGR,p,0).r:0u;bool tr=r==80u||r==81u;
  vec2 cs=tr?uTs:(y<uTie.y?uTa.zw:uTa.xy);vec2 Q[9];
  for(int a=0;a<2;a++)for(int e=0;e<2;e++){vec2 q=vec2(X+(float(e)+.5)/2.,Y+(float(a)+.5)/2.);if(tr)q=geoAt(p,r,q);Q[a*2+e]=vec2((q.x*cs.x+q.y*cs.y)/uTr.x,(q.y*cs.x-q.x*cs.y)/uTr.y);}
  return tileRead(1,Q,2);}
// (stage 4) the shirt read from its tile (asmCmBuild's shirt): on its solved pieces 2x2 points a pixel (3x3 woven, tile.fine) at their
// positions; else a woven shirt 3x3 points, turned in a cuff; else one point, turned in a cuff; the turn's cos/sin from uCu
vec2 cuCs(int c){vec4 v=uCu[c>>1];return (c&1)!=0?v.zw:v.xy;}
vec3 shirtBase(int x,int y,ivec2 p,int si,int cu){float X=float(x),Y=float(y),rp=uShR.x,rv=uShR.y;vec3 b=vec3(0.);uint r=uHasGeo==1?texelFetch(uGR,p,0).r:0u;
  if(uGarS==1||r==2u||(r>=60u&&r<80u)){int n=uShR.z>.5?3:2;float fn=float(n);vec2 Q[9];   // (stage 5: every shirt pixel on the shirt masters, as on the CPU)
    for(int a=0;a<3;a++)for(int e=0;e<3;e++){if(a<n&&e<n){vec2 c=uvShirt(si,vec2(X+(float(e)+.5)/fn,Y+(float(a)+.5)/fn),p,r);Q[a*n+e]=vec2(c.x/rp,c.y/rv);}}return tileRead(2,Q,n);}
  vec2 cs=cuCs(cu);
  if(uShR.z>.5){vec2 Q[9];for(int a=0;a<3;a++)for(int e=0;e<3;e++){float Xs=X+(float(e)+.5)/3.,Ys=Y+(float(a)+.5)/3.;Q[a*3+e]=vec2((Xs*cs.x+Ys*cs.y)/rp,(Ys*cs.x-Xs*cs.y)/rv);}return tileRead(2,Q,3);}
  if(uShR.w>.5){float Xs=X+.5,Ys=Y+.5;return tileAt(2,(Xs*cs.x+Ys*cs.y)/rp,(Ys*cs.x-Xs*cs.y)/rv);}
  return tileAt(2,(X+.5)/rp,(Y+.5)/rv);}
// the linen's light at (u, v) texels, faded at each texel's edge (asmCellT)
float linAt(int a,int b){int T=uLinN;return texelFetch(uLinT,ivec2(((a%T)+T)%T,((b%T)+T)%T),0).r;}
float cellT(float u,float v){float fi=floor(u),fj=floor(v),fu=u-fi,fv=v-fj,F=${f(ASM_CELL_FADE)};int i=int(fi),j=int(fj);
  int di=fu<F?-1:(fu>1.-F?1:0),dj=fv<F?-1:(fv>1.-F?1:0);float h00=linAt(i,j);if(di==0&&dj==0)return h00;
  float wu=di<0?(F-fu)/(2.*F):(di>0?(fu-1.+F)/(2.*F):0.),wv=dj<0?(F-fv)/(2.*F):(dj>0?(fv-1.+F)/(2.*F):0.);
  return (h00*(1.-wu)+linAt(i+di,j)*wu)*(1.-wv)+(linAt(i,j+dj)*(1.-wu)+linAt(i+di,j+dj)*wu)*wv;}
// the stripe breakup's value for stripe i, cell j
float hS(int i,int j){return float(h32(i,j,374761393u,668265263u)%2048u)/1024.-1.;}
// (stage 3) i mod n, never negative (GLSL leaves % of a negative number undefined)
int imod(int i,int n){return i>=0?i%n:(n-1)-((-i-1)%n);}
// a herringbone's break for column cc (ASM_HB_BREAK on odd columns, else ASM_HB_PBRK: each pair of columns, one V, shifted from the next)
float boOf(int cc){return uHb2.z!=0.&&(cc&1)!=0?uHb2.z*uTw.x:(uHb2.w!=0.?uHb2.w*uTw.x*floor(float(cc)*.5):0.);}
// a rib of the grain for column cc (a herringbone's odd columns run the other way): four points a pixel (C.ss) or the pixel's middle
float ribAt(int si,float X,float Y,ivec2 p,vec2 c,int cc){float d=(cc&1)!=0?-1.:1.,pitch=uTw.x,ph=0.,b=boOf(cc);
  if(uCl.y>.5){for(int a=0;a<2;a++)for(int e=0;e<2;e++){vec2 s=uvC(si,vec2(X+(float(e)+.5)/2.,Y+(float(a)+.5)/2.),p);ph+=cos(2.*PI*fract((s.y+d*s.x+b)/pitch))/4.;}}
  else ph=cos(2.*PI*fract((c.y+d*c.x+b)/pitch));return ph;}
// the yarn breakup and raised floats of rib r0 in column cc (al: the position along the rib)
float hYarn(int r0,int s,int cc){return float((h32(r0,s,2246822519u,3266489917u)^h32(cc,0,668265263u,0u))%1024u)/1024.;}
float yn1(int r0,int cc,float al){float y=1.,pitch=uTw.x;
  if(uHb1.x>0.){float t=al/(pitch*1.7),s0=floor(t),f=t-s0,fs=f*f*(3.-2.*f);int s=int(s0);y=1.-uHb1.x/2.+uHb1.x*(hYarn(r0,s,cc)*(1.-fs)+hYarn(r0,s+1,cc)*fs);}
  if(uHb1.y>0.){float hf=float(h32(r0,cc,374761393u,668265263u)%4096u)/4096.,s=al/(pitch*uHb1.z)+hf*7.,f=s-floor(s),sn=sin(PI*f);y*=1.-uHb1.y+uHb1.y*sn*sn;}return y;}
// ... with the rib's index faded into its neighbour's within ASM_CELL_FADE of its edge (as asmCellV)
float ynOf(vec2 c,int cc){float d=(cc&1)!=0?-1.:1.,q=(c.y+d*c.x+boOf(cc))/uTw.x+.5,rf=floor(q),fq=q-rf,F=${f(ASM_CELL_FADE)},al=c.y-d*c.x;int r=int(rf);
  int di=fq<F?-1:(fq>1.-F?1:0);float v=yn1(r,cc,al);if(di==0)return v;float w=di<0?(F-fq)/(2.*F):(fq-1.+F)/(2.*F);return v*(1.-w)+yn1(r+di,cc,al)*w;}
// the woollen mottle: value noise (asm-color.js's vn)
float hM(int i,int j){return float(h32(i,j,1597334677u,3812015801u)%2048u)/1024.-1.;}
float vnz(float u,float v){float i0=floor(u),j0=floor(v),fu=u-i0,fv=v-j0,su=fu*fu*(3.-2.*fu),sv=fv*fv*(3.-2.*fv);int i=int(i0),j=int(j0);
  return (hM(i,j)*(1.-su)+hM(i+1,j)*su)*(1.-sv)+(hM(i,j+1)*(1.-su)+hM(i+1,j+1)*su)*sv;}
// a small woven figure's thread crossing (a, b), wrapping, and read at (u, v) crossings faded at each edge (asmCellT)
float wgAt(int a,int b){int N=int(uWv.x),k=imod(b,N)*N+imod(a,N);return uWg[k>>2][k&3];}
float cellG(float u,float v){float fi=floor(u),fj=floor(v),fu=u-fi,fv=v-fj,F=${f(ASM_CELL_FADE)};int i=int(fi),j=int(fj);
  int di=fu<F?-1:(fu>1.-F?1:0),dj=fv<F?-1:(fv>1.-F?1:0);float h00=wgAt(i,j);if(di==0&&dj==0)return h00;
  float wu=di<0?(F-fu)/(2.*F):(di>0?(fu-1.+F)/(2.*F):0.),wv=dj<0?(F-fv)/(2.*F):(dj>0?(fv-1.+F)/(2.*F):0.);
  return (h00*(1.-wu)+wgAt(i+di,j)*wu)*(1.-wv)+(wgAt(i,j+dj)*(1.-wu)+wgAt(i+di,j+dj)*wu)*wv;}
// ribs squeezed finer than the picture can show, softened (ASM_CM_AA, #360; asmAaK): a Gaussian pixel's response at the rib's cycles per
// pixel against its response where the cloth faces the camera; a step into another piece (past ASM_CM_AA_CUT) is left alone, faded
float aaOf(vec2 da,vec2 db,int cc){if(uAA<=0.)return 1.;float d=(cc&1)!=0?-1.:1.,pitch=uTw.x,gx=(da.y+d*da.x)/pitch,gy=(db.y+d*db.x)/pitch,g2=gx*gx+gy*gy,g0=1./pitch;
  float f=g2>g0*g0?exp(-2.*uAA*uAA*(g2-g0*g0)):1.,t=(g2-${f(ASM_CM_AA_CUT)}+${f(ASM_CM_AA_FADE)})/${f(2*ASM_CM_AA_FADE)};return t<=0.?f:(t>=1.?1.:f+(1.-f)*t);}
// (stage 5) the cloth alone, without the garment's light: its colour (times its weave's lift) and the factor its light takes (sh: a tweed's
// or linen's threads), so the jacket and the waistcoat share one reading of it; outer() applies each one's light (and a stripe's ground curve)
vec3 suit(int si,int x,int y,ivec2 p,out float tw,out float sh){float X=float(x),Y=float(y),FD=${f(ASM_CELL_FADE)};vec3 cm=vec3(0.);sh=1.;
  if(uTT.z==1){vec2 Q[9];for(int a=0;a<2;a++)for(int e=0;e<2;e++){vec2 s=uvC(si,vec2(X+(float(e)+.5)/2.,Y+(float(a)+.5)/2.),p);Q[a*2+e]=vec2(s.x/uRep.x,s.y/uRep.y);}cm=4.*tileRead(0,Q,2);if(uSlv.w!=1.&&(si==1||si==2))cm=4.*uSlv.xyz+(cm-4.*uSlv.xyz)*uSlv.w;}else cm=4.*uJ;
  tw=1.;vec2 c=uvC(si,vec2(X+.5,Y+.5),p);
  // a stripe's breakup (T.k): each stripe its own strength along its length, faded between stripes (asmCellV's rule) and smoothly along
  if(uTT.w==1){float su=c.x/uRep.x-uRep.z+.5,fi=floor(su),fu=su-fi;int i=int(fi),di=fu<FD?-1:(fu>1.-FD?1:0);float wu=di<0?(FD-fu)/(2.*FD):(di>0?(fu-1.+FD)/(2.*FD):0.);
    float tt=c.y/uRep.w,jf=floor(tt),f0=tt-jf,fs=f0*f0*(3.-2.*f0);int j=int(jf);float n0=hS(i,j),n1=hS(i,j+1);
    if(di!=0){n0=n0*(1.-wu)+hS(i+di,j)*wu;n1=n1*(1.-wu)+hS(i+di,j+1)*wu;}
    float nz=max(0.,1.+uSk.y*(n0*(1.-fs)+n1*fs));cm=4.*uSg+(cm-4.*uSg)*uSk.x*nz;}
  // a linen cloth: its threads' light (before any grain, as on the CPU); else the grain under it (asmClothOf / asmTwillTex): a twill's
  // ribs, or a herringbone's in columns, their fleck (asmCellV), a second colour
  // (stage 3) a tweed: sampled upright in the picture at whole picture pixels over the cloth's scale (a power of two on the suit master,
  // so the same cell as the CPU's), its flecks in the second colour
  // (stage 5) the cell from the tables' row 0 (floor(i / lsc) worked out in float64, as on the CPU)
  if(uTweed==1){int T=uLinN,u=int(texelFetch(uTab,ivec2(x,0),0).w),v=int(texelFetch(uTab,ivec2(y,0),0).w);vec2 rf=texelFetch(uLinT,ivec2(imod(u,T),imod(v,T)),0).rg;sh*=rf.x;
    if(uTd.x>.5&&rf.y!=0.)cm=cm*(1.-uTd.y)+4.*uTc2*uTd.y;}
  else if(uLinen==1)sh*=cellT(c.x/uLsc,c.y/uLsc);
  else if(uCl.x>.5){float cw=uCl.z,off=uCl.w;int col=uCl.x>1.5&&cw>0.?int(floor((c.x-off)/cw)):0;float d=(col&1)!=0?-1.:1.;vec2 da=vec2(0.),db=vec2(0.);
    if(uAA>0.){da=uvC(si,vec2(X+1.,Y+.5),p)-uvC(si,vec2(X,Y+.5),p);db=uvC(si,vec2(X+.5,Y+1.),p)-uvC(si,vec2(X+.5,Y),p);}
    float ph=ribAt(si,X,Y,p,c,col)*aaOf(da,db,col),fk=cellV((c.x+d*c.y)/2.,c.y/3.,73856093u,19349663u,1024u);
    // a herringbone's column faded into the next within ASM_CELL_FADE of its edge (as on the CPU)
    if(cw>0.){float fx=(c.x-off)/cw-float(col);if(fx<FD||fx>1.-FD){int nb=fx<FD?col-1:col+1;float w=fx<FD?(FD-fx)/(2.*FD):(fx-1.+FD)/(2.*FD),d2=(nb&1)!=0?-1.:1.;
      ph=ph*(1.-w)+ribAt(si,X,Y,p,c,nb)*aaOf(da,db,nb)*w;fk=fk*(1.-w)+cellV((c.x+d2*c.y)/2.,c.y/3.,73856093u,19349663u,1024u)*w;}}
    // (stage 3) the standalone herringbone's yarn breakup and floats (faded at the rib's and the column's edge), grain cells, mottle
    float yn=1.,mo=0.;bool yf=uHb1.x>0.||uHb1.y>0.;if(yf)yn=ynOf(c,col);
    if(yf&&cw>0.){float fx=(c.x-off)/cw-float(col);if(fx<FD||fx>1.-FD){int nb=fx<FD?col-1:col+1;float w=fx<FD?(FD-fx)/(2.*FD):(fx-1.+FD)/(2.*FD);yn=yn*(1.-w)+ynOf(c,nb)*w;}}
    if(uHb1.w>0.){float gs=${f(.6*ASM_PX_MM)}*uLs,gv=cellV(c.x/gs,c.y/gs,2654435761u,2246822519u,4096u)/4096.;yn*=1.-uHb1.w+2.*uHb1.w*pow(gv,1.6);}
    if(uHb2.x>0.){float m1=${f(4*ASM_PX_MM)}*uLs,m2=${f(11*ASM_PX_MM)}*uLs;mo=uHb2.x*(.55*vnz(c.x/m1,c.y/m1)+.45*vnz(c.x/m2+17.3,c.y/m2+5.1));}
    float pr=uHb2.y!=0.?2.*((ph+1.)/2.)*((ph+1.)/2.)-.75:ph;
    tw=1.+mo+uTw.y*pr*yn+uTw.z*(fk/512.-1.);if(uTw.w>0.){float m=uTw.w*(1.+ph)/2.;cm=cm*(1.-m)+4.*uJ2*m;}}
  // (stage 3) a small woven figure (asmMicroTex): its thread grid along the cloth, 4x4 points a pixel from three positions
  if(uWv.x>0.){float tp=uWv.y,v=0.;vec2 p0=uvC(si,vec2(X,Y),p),px=uvC(si,vec2(X+1.,Y),p),py=uvC(si,vec2(X,Y+1.),p);
    for(int a=0;a<4;a++)for(int e=0;e<4;e++){float fx=(float(e)+.5)/4.,fy=(float(a)+.5)/4.,u=p0.x+(px.x-p0.x)*fx+(py.x-p0.x)*fy,w=p0.y+(px.y-p0.y)*fx+(py.y-p0.y)*fy;v+=cellG(u/tp,w/tp);}
    v/=16.;tw*=1.+uWv.z*v;if(uWv.w>0.){float m=uWv.w*(1.-v)/2.;cm=cm*(1.-m)+4.*uWc2*m;}}
  return cm/4.*pow(max(0.,tw),2.2);}
// (stage 5) a read trousers' tile (asmCmTile): along the legs at 2x2 points a pixel, else upright at the pixel's middle
vec3 trTile(int si,int x,int y,ivec2 p){float X=float(x),Y=float(y);vec3 b=vec3(0.);
  if(uLegs==1){vec2 Q[9];for(int a=0;a<2;a++)for(int e=0;e<2;e++){vec2 c=uvC(si,vec2(X+(float(e)+.5)/2.,Y+(float(a)+.5)/2.),p);Q[a*2+e]=vec2(c.x/uOT.y,c.y/uOT.z);}return tileRead(0,Q,2);}
  return tileAt(0,(X+.5)/uOT.y,(Y+.5)/uOT.z);}
// the outer garment (z 0: the jacket or the trousers) and (stage 5) the waistcoat, in the same cloth: its light s, large folds sl and their
// zone mean sm, contact shadow ao (and the jacket body's under its sleeves, aob), lit rim; the cloth read once for both (cb: suit()'s colour
// or a read trousers' tile, tw its weave, shm its light's factor)
// (uJm: the full look, the folds' lighting, the suit cloth, lit; a striped jacket (T.k) is kept as it was: neither look nor lighting)
vec3 outer(int x,int y,uint k,ivec2 tr,float s,float sl,float sm,float ao,float aob,float rim,vec3 cb,float tw,float shm){bool look=uJm.x>.5,lit=uJm.w>.5;s=matS(s,uMatO);
  if(uJm.y>.5&&sm>0.){if(sl>.01)s=sm*pow(sl/sm,${f(LK.lgam)})*(s/sl);}
  if(lit){float v=max(ao,aob);s*=1.-${f(LI.ak)}*v/${f(ASM_CM_U16)};s*=1.+uWin*(look?${f(LI.wd)}:1.)*(1.-2.*float(x)/float(uS));}
  // (a stripe's dark ground: its steeper shading, T.gain and T.gam)
  vec3 c;if(uJm.z>.5){c=cb*((uTT.w==1?uSk.z*pow(max(s,0.),uSk.w):s)*shm);if(tw!=1.&&tw>0.)c*=pow((1.+clamp(${f(ASM_CM_WLIGHT[0])}+${f(ASM_CM_WLIGHT[1])}*s,${f(ASM_CM_WLIGHT[0])},${f(ASM_CM_WLIGHT[2])})*(tw-1.))/tw,2.2);   // the weave by the light (ASM_CM_WLIGHT)
    
    if(look){float bo=uJl.y,t2=1.+bo*(tw-1.);if(bo>1.)c*=max(0.,1.+(bo-1.)*2.2*(tw-1.));float yy=lum(c),fl=uJl.x*pow(min(s,1.),${f(LK.fp)});
      if(yy<fl)c+=(fl-yy)*max(0.,1.+${f(LK.wk)}*(t2-1.));c=lookAfter(c,s,false,x,y,false,t2,bo);}}
  else if(uOut==1&&uOT.x>.5)c=flatC(cb,s,false,0.,1.,false,x,y);
  else c=flatC(uJ,s,look,uJl.x,uJl.y,false,x,y);
  if(lit)c=post(c,0,k,x,tr,s,rim);return c;}
void main(){int x=int(gl_FragCoord.x),y=int(gl_FragCoord.y);ivec2 p=ivec2(x,y);uint k=uint(y*uS+x);
  uvec4 A=texelFetch(uA,p,0),SH=texelFetch(uSh,p,0),L1=texelFetch(uL1,p,0),L2=texelFetch(uL2,p,0);vec4 K=texelFetch(uKeep,p,0);
  vec3 sum=vec3(0);float S=float(uS);ivec2 tr=texelFetch(uRow,ivec2(y,0),0).xy;int si=int(L2.w&255u),cu=uOut==1?0:int(L2.w>>8u);
  // the jacket (z 0; the jacket body's shadow under its sleeves and its rim) or (stage 5) the trousers
  // (stage 5) and the waistcoat (the jacket's cloth; no body shadow, no rim), only in the vest masters' program (uWc a constant)
  uvec4 W0=uWc==1||uCt==1?texelFetch(uW,p,0):uvec4(0u),W=uCt==1?uvec4(W0.x&255u,W0.y&65535u,W0.z&65535u,W0.w&65535u):W0;vec3 cb=vec3(0.);float ctw=1.,shm=1.;   // (2026-12-02: with a coat, the waistcoat's half)
  if(A.x>0u||W.x>0u){if(uJm.z>.5)cb=suit(si,x,y,p,ctw,shm);else if(uOut==1&&uOT.x>.5)cb=trTile(si,x,y,p);}
  if(A.x>0u)sum+=float(A.x)/255.*outer(x,y,k,tr,float(SH.x)/40000.,float(L1.x)/40000.,uSm.x,float(L1.z),uOut==0&&si==0?float(L2.y):0.,uOut==0?float(L2.z)/${f(ASM_CM_U16)}:0.,cb,ctw,shm);
  if(W.x>0u)sum+=float(W.x)/255.*outer(x,y,k,tr,float(W.y)/40000.,float(W.z)/40000.,uSmW,float(W.w),0.,0.,cb,ctw,shm);
  // (2026-12-02) the coat (the coat kinds): the high half of the waistcoat's texture
  if(uCt==1){uint ca=(W0.x>>8u)&255u;if(ca>0u)sum+=float(ca)/255.*coatC(x,y,k,tr,float(W0.y>>16u)/40000.,float(W0.z>>16u)/40000.,float(W0.w>>16u));}
  // (stage 5) the belt (shirt masters): flat, neither look nor lighting
  if(uOut==1){uint bs=L2.w>>8u;if(bs>0u)sum+=float(bs)/255.*flatC(uBelt,float(L2.y)/40000.,false,0.,1.,false,x,y);}
  // the tie (z 1): its flat colour or (stage 4) its tile, its edges darker
  if(A.y>0u){float s=matS(float(SH.y)/40000.,uMatT);s*=1.-${f(LI.ak)}*float(L2.x)/${f(ASM_CM_U16)};s*=1.+uWin*(1.-2.*float(x)/S);
    if(tr.x>=0){float w=float(tr.y-tr.x);if(w>4.){float t=float(x-tr.x)/w;s*=1.-${f(LI.te)}*pow(abs(t-.5)*2.,3.);}}
    sum+=float(A.y)/255.*post(flatC(uTie.x==1?tieBase(x,y,p):uTi,s,false,0.,1.,false,x,y),1,k,x,tr,s,0.);}
  // the background picture (z 2): as it is, darker by the figure's shadow, dithered
  if(A.z>0u){float s=1.-${f(ASM_CM_BG_SHADOW)}*float(SH.w)/255.,h=float((k*2654435761u)%1024u)/1024.;uvec4 B=texelFetch(uBG,p,0);
    vec3 lo=vec3(lin(B.r),lin(B.g),lin(B.b)),hi=vec3(lin(min(B.r+1u,255u)),lin(min(B.g+1u,255u)),lin(min(B.b+1u,255u)));sum+=float(A.z)/255.*(lo+(hi-lo)*h)*s;}
  // the shirt (z 3)
  if(A.w>0u){float s=matS(float(SH.z)/40000.,uMatS);bool look=uSl.x>.5;
    if(uSl.y>.5&&uSm.y>0.){float sl=float(L1.y)/40000.;if(sl>.01)s=uSm.y*pow(sl/uSm.y,${f(LK.lgam)})*(s/sl);}
    s*=1.-${f(LI.ak)}*float(L1.w)/${f(ASM_CM_U16)};s*=1.+uWin*(look?${f(LI.wd)}:1.)*(1.-2.*float(x)/S);
    sum+=float(A.w)/255.*post(flatC(uShT==1?shirtBase(x,y,p,si,cu):uSt,s,look,uSl.z,uSl.w,true,x,y),3,k,x,tr,s,0.);}   // (stage 4: or its tile)
  // skin, watch, dark (packed once per master), the button in the jacket's colour
  sum+=K.rgb+K.a*uBtn;
  float m=max(sum.r,max(sum.g,sum.b));if(m>1.){float w=min(1.,(m-1.)/m);sum=sum/m+(1.-sum/m)*w;}
  vec3 v=clamp(sum,0.,1.);v=mix(12.92*v,1.055*pow(v,vec3(1./2.4))-.055,step(vec3(.0031308),v));oC=vec4(v,1.);}`}
const ASM_GL_VERT=`#version 300 es
void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}`;
/* (stage 5) the program's variant for a packed master, and the program for it (built once per context and variant) */
const asmGlVar=pk=>[pk.out,pk.Wv!=null?pk.Wv:pk.W?1:0,pk.garS,pk.legs,pk.THb>3?1:0].join('')+(pk.Wc?'1':'');   // (2026-12-02: a coat's program has a sixth switch)
function asmGlUse(G,v){if(!G.progs){G.progs={};if(G.prog)G.progs[G.pv||'00000']=G.prog}let p=G.progs[v];if(!p)p=G.progs[v]=asmGlProgram(G.gl,v);G.prog=p;G.pv=v;return p}
function asmGlProgram(gl,v){const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw new Error('shader: '+gl.getShaderInfoLog(o));return o};
  const p=gl.createProgram();gl.attachShader(p,sh(gl.VERTEX_SHADER,ASM_GL_VERT));gl.attachShader(p,sh(gl.FRAGMENT_SHADER,asmGlFrag(v)));gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error('link: '+gl.getProgramInfoLog(p));return p}
/* ---- textures */
/* one texture, nearest, from a typed array */
function asmGlTex(gl,unit,w,h,ifmt,fmt,type,data){const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.texStorage2D(gl.TEXTURE_2D,1,ifmt,w,h);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,w,h,fmt,type,data);return t}
/* the master's textures (once per master): 16+32+32+32+32 MB at 2048 (the kept zones' colours half floats since stage 2: 64 -> 32 MB,
   within a tenth of a level), plus the background and the output, 16 MB each */
function asmGlUpload(G,pk){for(const f of asmGlUploadSteps(G,pk))f();G.gl.finish()}
/* (CR-8-02) the same upload in steps with a pause between (the page's, asmGlPage: one block of about 270 ms at phone speed became
   pieces of at most about 130) */
async function asmGlUploadSlow(G,pk){for(const f of asmGlUploadSteps(G,pk)){f();await new Promise(r=>setTimeout(r,0))}}
function asmGlUploadSteps(G,pk){const gl=G.gl,S=pk.S,T=[];
  T.push(()=>{asmGlUse(G,asmGlVar(pk));gl.useProgram(G.prog);
    for(const t of G.tex||[])gl.deleteTexture(t);G.tex=[];
    // (stage 5) the output is only attached to the framebuffer (bound to no sampler unit), so unit 15 is free for the tables
    if(!G.fbo){G.out=gl.createTexture();gl.activeTexture(gl.TEXTURE15);gl.bindTexture(gl.TEXTURE_2D,G.out);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,S,S);
      G.fbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,G.fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,G.out,0);gl.bindTexture(gl.TEXTURE_2D,null)}});
  const tx=(...a)=>T.push(()=>{G.tex.push(asmGlTex(gl,...a))});
  tx(0,S,S,gl.RGBA8UI,gl.RGBA_INTEGER,gl.UNSIGNED_BYTE,pk.a);tx(1,S,S,gl.RGBA16UI,gl.RGBA_INTEGER,gl.UNSIGNED_SHORT,pk.s4);
  tx(2,S,S,gl.RGBA16UI,gl.RGBA_INTEGER,gl.UNSIGNED_SHORT,pk.l1);tx(3,S,S,gl.RGBA16UI,gl.RGBA_INTEGER,gl.UNSIGNED_SHORT,pk.l2);
  tx(5,S,S,gl.RGBA16F,gl.RGBA,gl.FLOAT,pk.keep);
  // (stage 5) the waistcoat on unit 6 (a 1x1 stand-in without one; ASM_LIN moved into the tables), the tables on unit 15
  if(pk.W&&pk.Wc)tx(6,S,S,gl.RGBA32UI,gl.RGBA_INTEGER,gl.UNSIGNED_INT,pk.W);else if(pk.W)tx(6,S,S,gl.RGBA16UI,gl.RGBA_INTEGER,gl.UNSIGNED_SHORT,pk.W);else tx(6,1,1,gl.RGBA16UI,gl.RGBA_INTEGER,gl.UNSIGNED_SHORT,new Uint16Array(4));
  tx(7,pk.tw,pk.th,gl.RG32F,gl.RG,gl.FLOAT,pk.tube);
  tx(8,ASM_FLOW.nu,ASM_FLOW.nv,gl.RG32F,gl.RG,gl.FLOAT,pk.flow);tx(9,S,1,gl.RG32I,gl.RG_INTEGER,gl.INT,pk.row);
  tx(15,pk.TWb,pk.THb,gl.RGBA32F,gl.RGBA,gl.FLOAT,pk.tab);
  T.push(()=>{const u=n=>gl.getUniformLocation(G.prog,n);gl.useProgram(G.prog);asmGlUniforms(G,pk,u)});return T}
function asmGlUniforms(G,pk,u){const gl=G.gl,S=pk.S;
  [['uA',0],['uSh',1],['uL1',2],['uL2',3],['uBG',4],['uKeep',5],['uW',6],['uTube',7],['uFlow',8],['uRow',9],['uGeo',10],['uGR',11],['uTile',12],['uGeoI',13],['uLinT',14],['uTab',15]].forEach(([n,i])=>gl.uniform1i(u(n),i));
  gl.uniform1i(u('uS'),S);gl.uniform4fv(u('uG'),pk.G);gl.uniform4iv(u('uQ'),pk.Q);gl.uniform4fv(u('uFl'),pk.fl);gl.uniform2fv(u('uSm'),pk.sm);
  gl.uniform4fv(u('uCu'),pk.cuCs);G.cuff=pk.cuff;   // (stage 4) the turned shirt parts' cos/sin; whether the master has its shirt's parts
  gl.uniform2iv(u('uLy'),pk.ly);gl.uniform1f(u('uSmW'),pk.smW);gl.uniform1f(u('uSmC'),pk.smC||0);   // (stage 5: the outer garment, waistcoat, shirt sleeves, legs and polylines are the program's constants, asmGlVar)
  // the master's texture memory (bytes), for the tests' report: these, the background and the output
  G.masterBytes=S*S*(4+8+8+8+8+(pk.W?pk.Wc?16:8:0)+4+4)+8*pk.tw*pk.th+8*ASM_FLOW.nu*ASM_FLOW.nv+8*S+16*pk.TWb*pk.THb;
  G.bgk=null}
/* (tests, the report) the textures held now, in bytes: the master's, its solved positions, the look's tiles and cloth texture */
const asmGlBytes=G=>G?{master:G.masterBytes||0,geo:G.geoBytes||0,tiles:G.tileBytes||0,cloth:G.clothBytes||0,all:(G.masterBytes||0)+(G.geoBytes||0)+(G.tileBytes||0)+(G.clothBytes||0)}:null;
/* the master's solved cloth positions (asmGeoPrep's {U, V, R} at the painting's size), or none (1x1 stand-ins, uHasGeo 0) */
/* (stage 2) at the maps' own size (a phone's 2048) every position is a whole number of 1/16 px from -1024: kept as the maps' 16-bit values
   (RG16UI, 16 MB at 2048 against 32 MB of floats), read back exactly; at any other size (resampled) as floats */
/* (CR-8-02) packed on the CPU first (asmGlGeoPack: {g16, h or f, R}, or null without positions at this size), so a worker without WebGL2
   can pack them for the page */
function asmGlGeoPack(uv,S){if(!uv||uv.U.length!==S*S)return null;const N=S*S,h=new Uint16Array(2*N);let ok=true;
  for(let k=0;k<N&&ok;k++){const a=uv.U[k]*16+16384,b=uv.V[k]*16+16384;if(a!==Math.round(a)||b!==Math.round(b)||a<0||b<0||a>65535||b>65535)ok=false;else{h[2*k]=a;h[2*k+1]=b}}
  if(ok)return {g16:1,h,R:uv.R};const f=new Float32Array(2*N);for(let k=0;k<N;k++){f[2*k]=uv.U[k];f[2*k+1]=uv.V[k]}return {g16:0,f,R:uv.R}}
function asmGlUploadGeo(G,g){const gl=G.gl,S=G.S;gl.useProgram(G.prog);for(const t of G.gtex||[])gl.deleteTexture(t);
  const z32=()=>asmGlTex(gl,10,1,1,gl.RG32F,gl.RG,gl.FLOAT,new Float32Array(2)),z16=()=>asmGlTex(gl,13,1,1,gl.RG16UI,gl.RG_INTEGER,gl.UNSIGNED_SHORT,new Uint16Array(2));
  if(g){G.gtex=g.g16?[z32(),asmGlTex(gl,13,S,S,gl.RG16UI,gl.RG_INTEGER,gl.UNSIGNED_SHORT,g.h)]:[asmGlTex(gl,10,S,S,gl.RG32F,gl.RG,gl.FLOAT,g.f),z16()];
    G.gtex.push(asmGlTex(gl,11,S,S,gl.R8UI,gl.RED_INTEGER,gl.UNSIGNED_BYTE,g.R))}
  else G.gtex=[z32(),z16(),asmGlTex(gl,11,1,1,gl.R8UI,gl.RED_INTEGER,gl.UNSIGNED_BYTE,new Uint8Array(1))];
  G.geoBytes=g?S*S*(g.g16?4:8)+S*S:0;
  gl.uniform1i(gl.getUniformLocation(G.prog,'uHasGeo'),g?1:0);gl.uniform1i(gl.getUniformLocation(G.prog,'uGeo16'),g&&g.g16?1:0)}
/* (stage 4) the look's tiles, [jacket, tie, shirt] (each {c: linear RGB, TW, TH} or null), stacked in one RGBA32F texture on unit 12 (the
   sampler units 0..14 were all taken): each one's place and size in uTO; about 1 MB a tile */
function asmGlAtlas(G,ts){const gl=G.gl;let W0=1,W1=1,H=0;const ms=ts.map(t=>t?asmCmMips(t):null),bh=m=>Math.max(m[0].TH,m.slice(1).reduce((a,l)=>a+l.TH,0));
  for(const m of ms)if(m){W0=Math.max(W0,m[0].TW);W1=Math.max(W1,m[1].TW);H+=bh(m)}H=Math.max(1,H);
  // (2026-11-14) each tile with its halvings (asm-color.js asmCmMips) stacked to its right: uTO[5i+L] = level L of tile i
  const W=W0+W1,f=new Float32Array(4*W*H),to=new Int32Array(60);let y=0;
  const put=(l,x0,y0)=>{for(let r=0;r<l.TH;r++)for(let x=0;x<l.TW;x++){const s=3*(r*l.TW+x),d=4*((y0+r)*W+x0+x);f[d]=l.c[s];f[d+1]=l.c[s+1];f[d+2]=l.c[s+2]}};
  ms.forEach((m,i)=>{if(!m){for(let L=0;L<5;L++)to.set([0,0,1,1],4*(5*i+L));return}let yy=y;
    m.forEach((l,L)=>{if(!L){put(l,0,y);to.set([0,y,l.TW,l.TH],20*i)}else{put(l,W0,yy);to.set([W0,yy,l.TW,l.TH],4*(5*i+L));yy+=l.TH}});y+=bh(m)});
  if(G.ttex)gl.deleteTexture(G.ttex);G.ttex=asmGlTex(gl,12,W,H,gl.RGBA32F,gl.RGBA,gl.FLOAT,f);G.tileBytes=16*W*H;
  gl.uniform4iv(gl.getUniformLocation(G.prog,'uTO'),to)}
/* ---- one look */
/* its pixels on the GPU -> Uint8ClampedArray (RGBA, rows top-down, as asmCmBuild's before its buttons, clip and JPEG) */
/* (H4, 2026-12-02) in named steps: the background (asmGlBg), the outer garment (asmGlOuter, its cloth asmGlCloth), the shirt's and
   tie's colors and materials (asmGlColors), their tiles (asmGlTileUniforms), then the stacked tiles, the draw and the read-back */
let asmGlPaint=async function asmGlPaint(G,job,P){const gl=G.gl,S=P.S,u=n=>gl.getUniformLocation(G.prog,n);gl.useProgram(G.prog);
  await asmGlBg(G,job,S);
  const cl=job.cloth,jk=ASM_CM_KINDS[job.cm].zones.includes('jacket'),OZ=cl[jk?'jacket':'trousers'];
  const {J,T,tc,tile,TT}=asmGlOuter(G,job,P,u,jk,OZ);
  gl.uniform1f(u('uAA'),ASM_CM_AA&&job.aa!==false?Math.PI*(typeof job.aa==='number'?job.aa:ASM_CM_AA):0);   // (asmCmBuild's rule: job.aa false = off, a number = the bench's strength)
  asmGlColors(G,P,u,cl,jk,OZ,J);
  const {TI,SH}=asmGlTileUniforms(G,P,u,cl);
  asmGlAtlas(G,[tile?{c:tc,TW:T.TW,TH:T.TH}:TT?{c:TT.t||TT.c,TW:TT.TW,TH:TT.TH}:null,TI?{c:TI.c,TW:TI.TW,TH:TI.TH}:null,SH?{c:SH.t||SH.c,TW:SH.TW,TH:SH.TH}:null]);
  gl.bindFramebuffer(gl.FRAMEBUFFER,G.fbo);gl.viewport(0,0,S,S);gl.drawArrays(gl.TRIANGLES,0,3);
  return asmGlRead(gl,S)};
/* a '#rrggbb' color in linear light (ASM_LIN), its luminance, and the cloth look's lift and boost for it (asmCmBuild's) */
const asmGlHexLin=h=>{h=String(h).replace('#','');return [0,2,4].map(k=>ASM_LIN[parseInt(h.slice(k,k+2),16)||0])};
const asmGlLum=v=>.2126*v[0]+.7152*v[1]+.0722*v[2];
const asmGlLookOf=f=>{const LK=ASM_CM_LOOK,mx=Math.max(...f),mn=Math.min(...f),sat=mx>0?(mx-mn)/mx:0,y=asmGlLum(f);return {lift:LK.ymin*(1-LK.chroma*Math.min(1,sat/.7)),boost:1+LK.dk*Math.max(0,1-y/LK.dy)}};
/* the background picture (kept while the same one comes back) */
async function asmGlBg(G,job,S){const gl=G.gl;
  const bk=job.bgt+'|'+S;if(G.bgk!==bk){const d=(await asmData(job.bg,S)).data;if(G.bgt)gl.deleteTexture(G.bgt);G.bgt=asmGlTex(gl,4,S,S,gl.RGBA8UI,gl.RGBA_INTEGER,gl.UNSIGNED_BYTE,new Uint8Array(d.buffer,d.byteOffset,d.byteLength));G.bgk=bk}}
/* the jacket: a striped one (T.k) is kept as it was (no look, no lighting: asmCmBuild's e.keep), a dark cloth takes the full look, a lighter
   one its folds' lighting
   (stage 5) on the shirt masters the trousers take the jacket's place: their folds' lighting only, whatever their colour (asmCmBuild) */
function asmGlOuter(G,job,P,u,jk,OZ){const gl=G.gl,S=P.S,LK=ASM_CM_LOOK,cl=job.cloth;
  const J=asmGlHexLin(OZ.hex),T=OZ.suit,keep=!!(T&&T.k!=null),jl=jk&&!keep&&asmGlLum(J)<LK.dark?asmGlLookOf(J):null;
  const tc=T?(T.t||T.c):null,tile=!!(T&&(T.TW>1||T.TH>1)),TT=!jk&&!T&&OZ.tile?OZ.tile:null;
  // (stage 5) a read trousers' tile (asmCmTile), its repeat in mm at the master's px per mm
  if(TT){const rep=TT.mm*P.pxmm;gl.uniform4f(u('uOT'),1,rep,rep*TT.TH/TT.TW,0)}else gl.uniform4f(u('uOT'),0,1,1,0);
  gl.uniform3fv(u('uBelt'),cl.belt?asmGlHexLin(cl.belt.hex):[0,0,0]);
  gl.uniform3fv(u('uJ'),T?[tc[0],tc[1],tc[2]]:J);gl.uniform4f(u('uJm'),jl?1:0,jl||keep?0:1,T?1:0,1);gl.uniform1f(u('uWin'),ASM_CM_LIGHT.win*(job.light?ASM_CM_WINK:1));gl.uniform4f(u('uJl'),jl?jl.lift:0,jl?jl.boost:1,0,0);{const sv=jk&&T&&T.slv!=null&&T.c?T.slv:1;gl.uniform4f(u('uSlv'),sv!==1?T.c[0]:0,sv!==1?T.c[1]:0,sv!==1?T.c[2]:0,sv)}
  if(G.ttex){gl.deleteTexture(G.ttex);G.ttex=null}
  asmGlCloth(G,job,S,u,T,keep,tile);
  return {J,T,tc,tile,TT}}
/* the outer garment's cloth (T, asmSuitTex and the other jacket cloths): its tile's size and repeat, a stripe's breakup, the grain under it,
   a linen or tweed texture, the herringbone's extras and a small figure's thread grid; without one, none of them */
function asmGlCloth(G,job,S,u,T,keep,tile){const gl=G.gl;
  if(T){const C=T.cloth,lsc=S/ASM_SIZE*ASM_CM_KINDS[job.cm].pxmm,rep=(T.mm||1)*ASM_PX_MM*lsc,TW=T.TW,TH=T.TH;
    // the band tile (asmSuitTex: about 256 px a repeat, linear floats), 4 channels; a 1x1 tile's colour is uJ
    // (stage 4: one of up to three tiles stacked in one texture, asmGlAtlas below)
    gl.uniform4i(u('uTT'),tile?TW:1,tile?TH:1,tile?1:0,keep?1:0);gl.uniform4f(u('uRep'),rep,rep*TH/TW,T.loff||0,(T.blen||1)*lsc);
    gl.uniform4f(u('uSk'),keep?T.k:0,keep?T.brk:0,keep?T.gain:1,keep?T.gam:1);gl.uniform3fv(u('uSg'),keep?T.g:[0,0,0]);
    gl.uniform4f(u('uCl'),C&&C.kind==='herringbone'?2:C&&C.kind==='twill'?1:0,C&&C.ss?1:0,C&&C.cw?C.cw*lsc:0,C&&C.off?C.off*lsc:0);
    // a linen cloth: the linen texture (256 x 256 light factors, the same on every device); (stage 3) a tweed: asmTweedTile's 512 x 512
    // light factors and flecks (RG32F, 2 MB); one at a time on unit 14, uploaded when the cloth changes
    const ck=T.tweed?'tweed':T.linen?'linen':null;
    if(ck&&G.clothK!==ck){if(G.lint)gl.deleteTexture(G.lint);
      if(ck==='linen'){const ln=asmLinenTile();G.lint=asmGlTex(gl,14,ln.T,ln.T,gl.R32F,gl.RED,gl.FLOAT,ln.r);G.linN=ln.T;G.clothBytes=4*ln.T*ln.T}
      else{const td=asmTweedTile(),n=td.T*td.T,rf=new Float32Array(2*n);for(let q=0;q<n;q++){rf[2*q]=td.r[q];rf[2*q+1]=td.f[q]}G.lint=asmGlTex(gl,14,td.T,td.T,gl.RG32F,gl.RG,gl.FLOAT,rf);G.linN=td.T;G.clothBytes=8*n}
      G.clothK=ck}
    gl.uniform1i(u('uLinen'),T.linen&&!T.tweed?1:0);gl.uniform1i(u('uLinN'),G.linN||1);gl.uniform1f(u('uLsc'),lsc);
    gl.uniform1i(u('uTweed'),T.tweed?1:0);gl.uniform4f(u('uTd'),T.tweed&&T.c2?1:0,T.fmix||0,0,0);gl.uniform3fv(u('uTc2'),T.tweed&&T.c2?[T.c2[0],T.c2[1],T.c2[2]]:[0,0,0]);
    gl.uniform4f(u('uTw'),C?(C.pitch||4)*lsc:4,C?C.amp:0,C&&C.fleck!=null?C.fleck:.08,C&&C.c2?C.mix:0);gl.uniform3fv(u('uJ2'),C&&C.c2||[0,0,0]);
    // (stage 3) the herringbone's extras (asmTwillTex), and a small woven figure's thread grid (asmMicroTex)
    gl.uniform4f(u('uHb1'),C&&C.yarn||0,C&&C.float||0,C&&C.floatL||1,C&&C.grain||0);gl.uniform4f(u('uHb2'),C&&C.mottle||0,C&&C.thin?1:0,C&&C.brk||0,C&&C.pbrk||0);
    const W=T.wv,wg=new Float32Array(64);if(W)wg.set(W.g.subarray?W.g.subarray(0,W.N*W.N):W.g.slice(0,W.N*W.N));
    gl.uniform4f(u('uWv'),W?W.N:0,W?W.thr*ASM_PX_MM*lsc:1,W?W.amp:0,W&&W.c2?W.mix:0);gl.uniform4fv(u('uWg'),wg);gl.uniform3fv(u('uWc2'),W&&W.c2?[W.c2[0],W.c2[1],W.c2[2]]:[0,0,0])}
  else{gl.uniform4i(u('uTT'),1,1,0,0);gl.uniform1i(u('uLinen'),0);gl.uniform1i(u('uTweed'),0);gl.uniform4f(u('uWv'),0,1,0,0)}
  if(!G.lint){G.lint=asmGlTex(gl,14,1,1,gl.R32F,gl.RED,gl.FLOAT,new Float32Array([1]));G.linN=0;G.clothK=null;G.clothBytes=0}}   // (a stand-in until a linen or tweed cloth comes)
/* the shirt's and tie's colors (a dark shirt takes the cloth look), the tie's sheen, the three garments' materials (asmCmMp), the button's */
function asmGlColors(G,P,u,cl,jk,OZ,J){const gl=G.gl,S=P.S,LK=ASM_CM_LOOK;
  const St=asmGlHexLin(cl.shirt.hex),sl=asmGlLum(St)<LK.dark?asmGlLookOf(St):null;gl.uniform3fv(u('uSt'),St);gl.uniform4f(u('uSl'),sl?1:0,sl?0:1,sl?sl.lift:0,sl?sl.boost:1);
  const Ti=cl.tie?asmGlHexLin(cl.tie.hex):[0,0,0];gl.uniform3fv(u('uTi'),Ti);gl.uniform1f(u('uTieK'),asmTieSheenK(asmGlLum(Ti))*(cl.tie&&Array.isArray(cl.tie.mat)?cl.tie.mat[1]:1));{const mo=asmCmMp(P,jk?'jacket':'trousers',OZ,J),ms=asmCmMp(P,'shirt',cl.shirt,St),mt=cl.tie?asmCmMp(P,'tie',cl.tie,Ti):[1,1,1];gl.uniform3f(u('uMatO'),mo[0],mo[1],mo[2]);gl.uniform3f(u('uMatS'),ms[0],ms[1],ms[2]);gl.uniform3f(u('uMatT'),mt[0],mt[1],mt[2])}gl.uniform1f(u('uLs'),S/ASM_SIZE);
  const Lf=Math.max(1e-4,asmGlLum(J));gl.uniform3fv(u('uBtn'),J.map(v=>v/Lf*.6+.4));
  // (2026-12-02) a coat: its color, look (asmCmBuild's: the full look on a dark cloth, else the folds' lighting), melton, material
  if(cl.coat){const Co=asmGlHexLin(cl.coat.hex),cm=asmGlLum(Co)<LK.dark?asmGlLookOf(Co):null,mc=asmCmMp(P,'coat',cl.coat,Co);gl.uniform3fv(u('uCo'),Co);gl.uniform4f(u('uCoM'),cm?1:0,cm?0:1,cl.coat.melton?1:0,1);
    gl.uniform4f(u('uCoL'),cm?cm.lift:0,cm?cm.boost:1,0,0);gl.uniform3f(u('uMatC'),mc[0],mc[1],mc[2])}}
/* (stage 4) the tie read from its tile (asmCmBuild's e.tie: only with the master's tie geometry, else its colour): its repeat (the count
   across the blade, twice the size for a motif), the turns' cos and sin worked out here in float64 (blade, knot; the pattern's own on the
   solved pieces 80/81); the shirt read from its tile (asmCmTile, its repeat in mm at the master's px per mm). Returns both tiles (or null) */
function asmGlTileUniforms(G,P,u,cl){const gl=G.gl;
  const tg=P.tieGeo,TI=tg&&cl.tie&&cl.tie.tie?cl.tie.tie:null,SH=cl.shirt.tile||null;
  if(TI){const rep=(TI.motif?2:1)*tg.bw/Math.max(.5,TI.across||1.5),a=TI.ang||0,tb=tg.lean+a,tk=tb+Math.PI/2;gl.uniform2i(u('uTie'),1,tg.yk);
    gl.uniform2f(u('uTr'),rep,rep*TI.TH/TI.TW);gl.uniform4f(u('uTa'),Math.cos(tb),Math.sin(tb),Math.cos(tk),Math.sin(tk));gl.uniform2f(u('uTs'),Math.cos(a),Math.sin(a))}
  else gl.uniform2i(u('uTie'),0,0);
  if(SH){const rep=SH.mm*P.pxmm;gl.uniform1i(u('uShT'),1);gl.uniform4f(u('uShR'),rep,rep*SH.TH/SH.TW,SH.fine?1:0,G.cuff?1:0)}else gl.uniform1i(u('uShT'),0);
  return {TI,SH}}
/* (CR-8-02, 2026-11-17) the drawn pixels read back without holding the thread: into a pixel buffer, a fence, polled with short timers
   until the chip is done, then copied out. A plain readPixels waits for the whole draw (and, the first time, the program's build): on the
   page that was one block of 1.5-4 s on a slow chip. The same bytes either way; where fences are missing, the plain read */
const ASM_GL_WAIT_MS=60e3;
async function asmGlRead(gl,S){const n=4*S*S,o=new Uint8Array(n);
  if(typeof gl.fenceSync!=='function'||typeof gl.getBufferSubData!=='function'){gl.readPixels(0,0,S,S,gl.RGBA,gl.UNSIGNED_BYTE,o);return new Uint8ClampedArray(o.buffer)}
  const b=gl.createBuffer();gl.bindBuffer(gl.PIXEL_PACK_BUFFER,b);gl.bufferData(gl.PIXEL_PACK_BUFFER,n,gl.STREAM_READ);
  gl.readPixels(0,0,S,S,gl.RGBA,gl.UNSIGNED_BYTE,0);const f=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);gl.flush();
  try{const t0=Date.now();for(let w=1;;w=Math.min(2*w,32)){const s=gl.clientWaitSync(f,0,0);if(s===gl.ALREADY_SIGNALED||s===gl.CONDITION_SATISFIED)break;
      if(s===gl.WAIT_FAILED||gl.isContextLost()||Date.now()-t0>ASM_GL_WAIT_MS)throw new Error('graphics chip did not finish');await new Promise(r=>setTimeout(r,w))}
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,o)}
  finally{if(!gl.isContextLost()){gl.deleteSync(f);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);gl.deleteBuffer(b)}}
  return new Uint8ClampedArray(o.buffer)}
/* asmCmBuild's first step: the look on the graphics chip -> {url, gl:true, ms}, or null (not covered, no WebGL2, a lost context: the CPU
   paints it). hit is asmCmSetup's (the master's setup and solved positions) */
/* the finished pixels (S x S, RGBA) -> the picture's JPEG: over a phone's size (2880) scaled to 2048 exactly as asmCmBuild scales
   the CPU's picture */
async function asmGlEncode(o,S){let img=new ImageData(o,S,S);
  if(S>ASM_SIZE){const big=asmCmCanvas(S,S);big.getContext('2d').putImageData(img,0,0);const sm=asmCmCanvas(ASM_SIZE,ASM_SIZE),x=sm.getContext('2d',{willReadFrequently:true});
    x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';x.drawImage(big,0,0,ASM_SIZE,ASM_SIZE);img=x.getImageData(0,0,ASM_SIZE,ASM_SIZE)}
  return asmJpeg(img)}
/** @param {*} job @param {*} hit */ async function asmGlTry(job,hit){const P=hit.P;if(!P.lx&&hit.lx)P.lx=hit.lx;const why=asmGlWhy(job,P);asmGlNot=why;if(why)return null;
  const G=asmGlInit(P.S);if(!G){asmGlNot='no WebGL2 context at '+P.S;return null}
  try{const t0=performance.now();
    const o=await asmGlDraw(G,job,P,hit.key,()=>asmGlPack(P),hit.key+'|'+(hit.gk||''),()=>asmGlGeoPack(hit.uv,P.S));
    const ms=Math.round(performance.now()-t0);asmGlErr=null;
    return {url:await asmGlTail(o,job,hit),gl:true,ms,renderer:G.renderer}}
  catch(e){asmGlFail(G,e);return null}}
/* the look's pixels on the chip; the master's textures (pk) and solved positions (geo) are uploaded first when the state holds another
   master's: both are given as functions, so they are only packed then (the packed arrays are let go once uploaded) */
async function asmGlDraw(G,job,P,key,pk,gk,geo,slow){
  if(G.key!==key){G.key=null;const x=pk();if(!x)throw Object.assign(new Error('the master\'s textures were not sent'),{again:true});if(slow)await asmGlUploadSlow(G,x);else asmGlUpload(G,x);G.key=key;G.gk=null}
  if(G.gk!==gk){G.gk=null;asmGlUploadGeo(G,geo());G.gk=gk}
  const o=await asmGlPaint(G,job,P);if(G.gl.isContextLost())throw new Error('graphics context lost while painting');return o}
/* after read-back, as on the CPU: the shirt's buttons (ASM_CM_BTN), the tie clip, the figure seated in the room (ASM_CM_FIN), then the
   JPEG (stage 6: over a phone's size, 2880, scaled to 2048 exactly as asmCmBuild scales the CPU's picture) */
async function asmGlTail(o,job,hit){const P=hit.P,S=P.S,L=ASM_LIN,N=P.N;
  const hx=String(job.cloth.shirt.hex).replace('#','');
  if(P.A.shirt)asmCmButtons(o,P,[0,2,4].map(k=>L[parseInt(hx.slice(k,k+2),16)||0]),L,linSrgb8);   // (srgb.js)
  if(job.bar&&P.A.tie){const tm=new Uint8Array(N);for(let k=0;k<N;k++)tm[k]=P.A.tie[k]>127?1:0;asmBarDraw(o,tm,S,job.bar,null)}
  asmCmFinish(o,hit);
  return asmGlEncode(o,S)}
/* (CR-8-03, 2026-11-17) a painting that failed on the chip: that look is painted on the CPU. Only a lost context (or the same error again
   within ASM_GL_RETRY_MS, with no picture made between) lets the state go (asmGlLost: released, the chip retried after ASM_GL_RETRY_MS); one ordinary error (a bad tile,
   a bug in one look's cloth) keeps the context, and what may have been half uploaded is uploaded again with the next look */
let asmGlErr=null;
function asmGlFail(G,e){const m=String(e&&e.message||e).slice(0,200),now=Date.now();asmGlNot='graphics error: '+m;
  if(G.gl.isContextLost()||(asmGlErr&&asmGlErr.m===m&&now-asmGlErr.t<ASM_GL_RETRY_MS)){asmGlErr=null;console.warn('asm-gl: painting on the processor instead',e);asmGlLost(G.gl);return}
  asmGlErr={m,t:now};G.key=G.gk=G.bgk=G.clothK=null;console.warn('asm-gl: this look on the processor; the graphics chip is kept',e)}
/* ---- (CR-8-02, 2026-11-17) a worker without WebGL2 (an iPhone on iOS 16.4-16.x: OffscreenCanvas but no WebGL in a worker): the page
   painted these looks itself, and its first look of a master worked the setup out on the page (about 25 s with the app frozen at phone
   speed) and kept a second copy of it there. Now the worker does every CPU part and the page only uploads and draws (assemble.js
   asmRunPage): 1. the worker sets the master up (its CPU, or the copy on disk) and packs its textures (asmGlPrepOff), sent to the page
   (transferred, not copied) only when the page's state holds another master; 2. the page uploads them and draws the look (asmGlPage) with a
   small part of the setup (lite: its size, folds and tie geometry); 3. the worker finishes the read-back pixels as asmGlTail does
   (asmGlFinOff). The setup lives only in the worker */
async function asmGlPrepOff(job,have){const hit=await asmCmSetup(job),P=hit.P;if(!P.lx&&hit.lx)P.lx=hit.lx;const why=asmGlWhy(job,P);if(why)return {res:{why},tr:[]};
  const gk=hit.key+'|'+(hit.gk||''),res={key:hit.key,gk,lite:{kind:P.kind,S:P.S,N:P.N,pxmm:P.pxmm,tieGeo:P.tieGeo,fold:P.fold}},tr=[];have=have||{};
  if(have.key!==hit.key){res.pk=asmGlPack(P);for(const v of Object.values(res.pk))if(ArrayBuffer.isView(v))tr.push(v.buffer)}
  if(have.key!==hit.key||have.gk!==gk){const g=asmGlGeoPack(hit.uv,P.S);res.geo=g&&{g16:g.g16,h:g.h,f:g.f,R:g.R.slice()};if(g)tr.push((g.h||g.f).buffer)}   // (R is the worker's own: copied)
  return {res,tr}}
/** @param {*} [job] @param {*} [prep] */ let asmGlPage=async function asmGlPage(job,prep){const G=asmGlInit(prep.lite.S);if(!G){asmGlNot='no WebGL2 context at '+prep.lite.S;return null}
  try{const t0=performance.now();
    const o=await asmGlDraw(G,job,prep.lite,prep.key,()=>prep.pk,prep.gk,()=>{if(!('geo' in prep))throw Object.assign(new Error('the solved positions were not sent'),{again:true});return prep.geo},true);
    prep.pk=prep.geo=null;asmGlErr=null;return {o,ms:Math.round(performance.now()-t0),renderer:G.renderer}}
  catch(e){if(e&&e.again)return {again:true};asmGlFail(G,e);return null}};
async function asmGlFinOff(job,fin){const hit=await asmCmSetup(job);return asmBuildAfter({url:await asmGlTail(fin.o,job,hit),gl:true,ms:fin.ms,renderer:fin.renderer},job)}
/* ---- Settings → Outfit pictures → Advanced (owner only): "Graphics-chip painting", this phone's switch, and how the last picture
   painted here was made */
function asmGlUI(b){if(!b)return;let g=document.getElementById('gl-box');if(!g){g=document.createElement('div');g.id='gl-box';b.appendChild(g)}
  g.innerHTML=`<label class="srow">Graphics-chip painting <select id="cfg-gl" data-act-change="asmGlPick"><option value="on">On</option><option value="off">Off</option></select></label><p class="shelp" id="gl-status" role="status"></p>`;
  /** @type {HTMLInputElement} */(document.getElementById('cfg-gl')).value=asmGlPref()?'on':'off';asmGlStatus()}
function asmGlStatus(){const el=document.getElementById('gl-status');if(!el)return;
  const last=asmGlLast?` Last picture painted on this phone: ${asmGlLast.gl?'graphics chip':'processor'}${asmGlLast.ms!=null?`, ${asmGlLast.ms} ms`:''}.`:'';
  el.textContent=(asmGlPref()?'On: every outfit picture this phone paints is painted on the graphics chip (about ten times faster, the same picture within 2 levels); the processor paints only where the graphics chip is unavailable.'
    :'Off on this phone: every picture painted here uses the processor, as before.')+last}
function asmGlSet(v){try{if(v==='off')localStorage.setItem(ASM_GL,'0');else localStorage.removeItem(ASM_GL)}catch{}asmGlStatus()}
/* a picture came back from the painter (asmRun): remember which way it was made, for the line above */
function asmGlNote(r){if(!r||!('gl' in r))return;asmGlLast={gl:!!r.gl,ms:r.ms!=null?r.ms:null};asmGlStatus()}
/* (assemble.js imports asmGlFree, asmGlNote, asmGlOnPage, asmGlPage and asmGlState, A8 2026-11-28; asm-color.js's asmCmBuild imports
   asmGlTry since N6: the files import each other, and none reads another at load); setAsmGlState for lab/gl-bench-run.js */
const setAsmGlState=v=>{asmGlState=v};
/* the tests' access point (tests/hook.js): the names only the tests use; the app never reads HOOK */
globalThis.HOOK={__proto__:globalThis.HOOK||null,asmGlBytes,asmGlCuffs,asmGlInit,asmGlReset,get asmGlRetry(){return asmGlRetry},set asmGlRetry(v){asmGlRetry=v},asmGlSet,get asmGlPage(){return asmGlPage},set asmGlPage(v){asmGlPage=v},get asmGlPaint(){return asmGlPaint},set asmGlPaint(v){asmGlPaint=v},asmGlFree,asmGlNote,asmGlOnPage,asmGlProbe,get asmGlState(){return asmGlState},set asmGlState(v){asmGlState=v},asmGlUI,asmGlWhy};
export {setAsmGlState,asmGlCuffs,asmGlPref,ASM_GL_KINDS,asmGlWhy,asmGlFree,asmGlProbe,asmGlOnPage,asmGlInit,asmGlReset,asmGlBytes,asmGlTry,asmGlPrepOff,asmGlFinOff,asmGlUI,asmGlSet,asmGlNote,asmGlState,asmGlRetry,asmGlPaint,asmGlPage,asmGlContext,asmGlProgram,asmGlRenderer,asmGlPack,asmGlUpload,asmGlUploadGeo,asmGlNot};
