/* Daily Wardrobe: the fabric tiles (procedural cloth patterns, fabricDef) that the drawings, swatches and the painter's cloth draw with;
   moved from draw.js unchanged (R2a, 2026-11-30), which imports and re-exports its names */
import {CAMO_V,COLORS,HANDPICK_TYPES,OCP_CAMO,OCP_V,accentOf,camoImage,colOf,hexRgb,labHex,lum,mix,ocpImage,patBase,rgbLab,thirdOf} from './core.js';
import {CAMO_TR,CHECK_PATS,STRIPE_PATS,usableSett} from './detect.js';

/* a herringbone stripe's plain band, read from Claude's one-repeat bitmap: columns the same all the way down (all 1: a shiny satin
   line; all 0: plain ground) are not twill. Its share of the repeat, and whether it shines; null for plain herringbone. */
function texPlainBand(grid){if(!grid||!grid.length)return null;const M=grid[0].length,u=[];
  for(let x=0;x<M;x++){const c=grid.map(r=>r[x]);if(c.every(v=>v===c[0]))u.push(c[0])}
  const share=u.length/M;return share>0&&share<=.5&&u.length<M?{share,light:u.filter(v=>v==='1').length>=u.length/2}:null}
/* a weave texture's two tones around the tagged colour: the ground cells and the raised ones (tagging.js texFromSpec). The swing is
   the close-up's, softened (a macro shot's raking light exaggerates the relief: the cloth itself reads only faintly textured)
   and capped, and the tones keep the cloth's average at the tagged colour, so a white shirt stays white. Raised threads that read
   darker swap the roles. Returns [ground, raised]. */
/* a tie's weave painted on the model (ctx 'asmtie', assemble.js asmTieTile): silk shows its raised weave far more than shirting; at the
   shirt's swing the owner's black tonal-check tie read about 3.5 L*, nearly flat beside its close-up (2026-11-13) */
const TIE_TEX_K=2.6;
/* a very dark tie's figured weave (L* under TIE_DARK_L) is drawn TIE_DARK_X stronger still: on the phone the owner's black tonal-check tie read
   as flat black at 2.6 (2026-11-13); twills and lighter ties keep 2.6 */
const TIE_DARK_L=20,TIE_DARK_X=1.55;
function texTones(b,t,k=1){const gl=rgbLab(...hexRgb(b)),g=t.grid.join(''),f1=[...g].filter(c=>c==='1').length/g.length,d=Math.max(2.5,Math.min(7,.4*t.rel*Math.max(gl[0],25)))*k;
  const sg=t.lighter?1:-1;let Lr=gl[0]+sg*d*(1-f1),Lg=gl[0]-sg*d*f1;const top=Math.max(Lr,Lg)-99.5;if(top>0){Lr-=top;Lg-=top}
  return [labHex([Lg,gl[1],gl[2]]),labHex([Lr,gl[1],gl[2]])]}
/* the bitmap as a small soft image (6 px a cell, each pixel the average of the cells around it, wrapping at the edges so the tile
   stays seamless): threads read woven, not as a staircase of squares. Cached; null without a DOM. */
const TEX_TILES=new Map();
function texTileUrl(grid,lo,hi){if(typeof document==='undefined')return null;const key=grid.join('/')+lo+hi;if(TEX_TILES.has(key))return TEX_TILES.get(key);
  // (a phone out of picture memory gives no context: null as without a DOM, nothing cached, so the next drawing tries again;
  // iOS refused one while an Add card was redrawn and Confirm stayed off, 2026-11-16)
  const M=grid[0].length,N=grid.length,S=6,W=M*S,H=N*S,r=2,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');if(!x)return null;const D=x.createImageData(W,H),A=hexRgb(lo),B=hexRgb(hi);
  const on=(px,py)=>grid[((Math.floor(py/S)%N)+N)%N][((Math.floor(px/S)%M)+M)%M]==='1'?1:0;
  for(let y=0;y<H;y++)for(let q=0;q<W;q++){let s=0,n=0;for(let dy=-r;dy<=r;dy+=1)for(let dx=-r;dx<=r;dx+=1){s+=on(q+dx,y+dy);n++}const w=s/n,i=4*(y*W+q);
    for(let k=0;k<3;k++)D.data[i+k]=Math.round(A[k]+(B[k]-A[k])*w);D.data[i+3]=255}
  x.putImageData(D,0,0);const url=c.toDataURL('image/png');if(TEX_TILES.size>40)TEX_TILES.clear();TEX_TILES.set(key,url);return url}
/* the same bitmap at higher fidelity, for Today's swatch overlay (the owner's choice, 2026-11-13: "Smooth + thread grain" from four
   mockups; the soft tile read blurry and a sharp one as pixel steps): 24 px a cell, blurred by a wrapping Gaussian TEX_SMOOTH_SIG of a cell
   and cut by a narrow smoothstep, so the figures' outlines are rounded and anti-aliased; then a faint diagonal thread grain (±TEX_GRAIN,
   a third of a cell apart). Cached; null without a DOM. */
const TEX_SMOOTH_S=24,TEX_SMOOTH_SIG=.32,TEX_GRAIN=.035;
function texTileSmooth(grid,lo,hi){if(typeof document==='undefined')return null;const key='s'+grid.join('/')+lo+hi;if(TEX_TILES.has(key))return TEX_TILES.get(key);
  const S=TEX_SMOOTH_S,M=grid[0].length,N=grid.length,W=M*S,H=N*S,f=new Float32Array(W*H),g=new Float32Array(W*H);
  for(let y=0;y<H;y++)for(let q=0;q<W;q++)f[y*W+q]=grid[Math.floor(y/S)][Math.floor(q/S)]==='1'?1:0;
  const sg=TEX_SMOOTH_SIG*S,R=Math.ceil(3*sg),k=[];for(let o=-R;o<=R;o++)k.push(Math.exp(-o*o/(2*sg*sg)));const ks=k.reduce((a,b)=>a+b);
  for(let y=0;y<H;y++)for(let q=0;q<W;q++){let s=0;for(let o=-R;o<=R;o++)s+=k[o+R]*f[y*W+((q+o)%W+W)%W];g[y*W+q]=s/ks}
  for(let y=0;y<H;y++)for(let q=0;q<W;q++){let s=0;for(let o=-R;o<=R;o++)s+=k[o+R]*g[(((y+o)%H+H)%H)*W+q];f[y*W+q]=s/ks}
  const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');if(!x)return null;const D=x.createImageData(W,H),A=hexRgb(lo),B=hexRgb(hi),P=Math.round(S/3);   // (no context: as texTileUrl)
  for(let y=0;y<H;y++)for(let q=0;q<W;q++){const t=Math.min(1,Math.max(0,(f[y*W+q]-.42)/.16)),w=t*t*(3-2*t),gr=1+TEX_GRAIN*(((q+y)%P)/P<.5?1:-1),i=4*(y*W+q);
    for(let j=0;j<3;j++)D.data[i+j]=Math.max(0,Math.min(255,Math.round((A[j]+(B[j]-A[j])*w)*gr)));D.data[i+3]=255}
  x.putImageData(D,0,0);const url=c.toDataURL('image/png');if(TEX_TILES.size>40)TEX_TILES.clear();TEX_TILES.set(key,url);return url}
/* a camouflage's tile as a small seamless image (core.js camoField: its blotches in its colours, CAMO_PX pixels a side), edges softened by a
   one-pixel wrapping blend so they don't read as pixel steps when scaled up. Cached in TEX_TILES; null without a DOM or a canvas (a phone
   out of picture memory, 2026-11-16) */
const CAMO_PX=320;   // (v2: a larger tile holds more, smaller blotches at the same sharpness)
function camoTileUrl(c){if(typeof document==='undefined'||!c||!Array.isArray(c.cols)||c.cols.length<2)return null;const key='c'+CAMO_V+c.cols.join('')+c.shares.join(',')+c.seed;if(TEX_TILES.has(key))return TEX_TILES.get(key);
  const N=CAMO_PX,im=camoImage(N,c.cols,c.shares,c.seed),cv=document.createElement('canvas');cv.width=cv.height=N;const x=cv.getContext('2d');if(!x)return null;
  const D=x.createImageData(N,N);for(let j=0;j<N*N;j++){D.data[4*j]=im[3*j];D.data[4*j+1]=im[3*j+1];D.data[4*j+2]=im[3*j+2];D.data[4*j+3]=255}   // (core.js camoImage: soft edges, cloth grain)
  x.putImageData(D,0,0);const url=cv.toDataURL('image/png');if(TEX_TILES.size>40)TEX_TILES.clear();TEX_TILES.set(key,url);return url}
/* the OCP tile (core.js ocpImage, OCP_PX a side) as an image, cached like the camouflage's; null without a DOM or a canvas. OCP_DRAW_MM: what
   the drawings' garment body (about 45 units of the 100) stands for on the cloth, so a tile is drawn at its real share of the garment */
const OCP_PX=512,OCP_DRAW_MM=560;
function ocpTileUrl(se){if(typeof document==='undefined'||!se||!se.camo)return null;const key='o'+OCP_V+'/'+se.camo.seed;if(TEX_TILES.has(key))return TEX_TILES.get(key);
  const N=OCP_PX,im=ocpImage(N,se.camo.seed),cv=document.createElement('canvas');cv.width=cv.height=N;const x=cv.getContext('2d');if(!x)return null;
  const D=x.createImageData(N,N);for(let j=0;j<N*N;j++){D.data[4*j]=im[3*j];D.data[4*j+1]=im[3*j+1];D.data[4*j+2]=im[3*j+2];D.data[4*j+3]=255}
  x.putImageData(D,0,0);const url=cv.toDataURL('image/png');if(TEX_TILES.size>40)TEX_TILES.clear();TEX_TILES.set(key,url);return url}
/* Pattern tile per garment role. Scale differs by role so a pinstripe suit and a striped shirt read correctly.
   The first rule of FABRIC_RULES that holds draws the tile: a reading of the item's own cloth first (OCP, camouflage, Claude's woven or
   figured weave, a motif, a sett), then Claude's stripes and checks, the casual garments' cloth, the pattern's generic tile; else plain cloth.
   Each family has its own helper, handed the setup every family shares (fabCtx). */
function fabricDef(id,item,role,ctx){const F=fabCtx(id,item,role,ctx);
  for(const [when,draw] of FABRIC_RULES)if(when(F))return draw(F);
  return plainTile(F)}
/* what every family draws with: the item's colors (b main, a accent, c third else accent), its pattern, the role's flags, the generic twill
   grain, the tile wrapper and the item's readings (se: detect.js usableSett, asked once; st: Claude's stripes) */
function fabCtx(id,item,role,ctx){
  const b=colOf(item),a=accentOf(item),t3=thirdOf(item),c=t3||a,p=patBase(item.pattern)||'solid',wool=role==='top'||role==='bot';
  const dk='#000',lt='#fff',ink=lum(b)>.5?'#000':'#fff';
  /* a plain wool's twill grain. On Today's figure ('fig') and in the small swatches ('dot') the generic grain (a line every 2.8 units, 4.5
     on the figure) read as a diagonal stripe on a plain suit (2026-11-15, the new-user audit: three testers took their solid navy suit for
     a striped one): there it is a fine, faint grain (FINE_TWILL: the tile in units, its opacity) and nothing under a stripe or check, as
     the owner keeps texture below the point where it reads as a pattern (the painter's twill ribs .16 → .06, the suit drawing's cloth at
     0.28 scale); elsewhere (the drawings, the item sheet's swatch) as before */
  const fineCtx=ctx==='fig'||ctx==='dot',twill=fineCtx?'':`<path d="M-2,2 L2,-2 M0,4 L4,0 M2,6 L6,2" stroke="${ink}" stroke-opacity="${wool?.07:.04}" stroke-width=".6"/>`;
  const tile=(w,h,body,tf='')=>`<pattern id="${id}" patternUnits="userSpaceOnUse" width="${w}" height="${h}"${tf?` patternTransform="${tf}"`:''}><rect width="${w}" height="${h}" fill="${b}"/>${body}</pattern>`;
  const fine=role==='shirt'||role==='tie';
  /* layouts read from the item's photo take precedence over the generic tiles */
  const st=item.stripes;
  /* a sett read in full color (detect.js analyzeSett): its own band colors and the lines that cross them. The repeat is
     sized from what was seen: in a swatch at least one whole repeat shows; on the figure the repeat keeps its share of the
     item's width (sett.tw, or Claude's repeats across). */
  const se=usableSett(item);
  return {id,item,role,ctx,b,a,t3,c,p,wool,dk,lt,ink,fineCtx,twill,tile,fine,st,se}}
const STRIPE_CHECK_PATS=[...STRIPE_PATS,...CHECK_PATS];
/* the families in the order they are tried: [when, draw] */
const FABRIC_RULES=[
  [F=>F.se&&F.se.ocp,ocpTile],
  [F=>F.se&&F.se.camo,camoTile],
  [F=>F.se&&F.se.tex&&F.p!=='solid'&&(F.se.tex.kind==='herringbone'||F.se.tex.kind==='twill'),wovenReadTile],
  [F=>F.se&&F.se.tex&&F.p!=='solid',weaveReadTile],
  [F=>F.se&&F.se.motif&&F.p!=='solid',motifReadTile],
  [F=>F.se&&F.se.v===2&&F.se.bands&&F.se.bands.length>1&&F.p!=='solid',settReadTile],
  [F=>F.st&&(!F.st.kind||F.st.kind==='stripes')&&STRIPE_CHECK_PATS.includes(F.p)&&F.st.b&&F.st.b.length>1,stripesReadTile],
  [F=>F.st&&F.st.kind==='check'&&CHECK_PATS.includes(F.p),checkReadTile],
  [F=>HANDPICK_TYPES.includes(F.item.type),F=>casualTile(F.tile,F.item,F.p,F.ctx,F.b)],   // the casual garments' own cloth (2026-11-16)
  [F=>GENERIC_FAMILY.has(F.p),F=>GENERIC_FAMILY.get(F.p)(F)]];
/* herringbone: columns of steep twill lines whose slant alternates, with a half-step break at each column edge */
/* k: contrast (1 as drawn generically; more where the drawing is small, or for the photo generator) */
/* band: a herringbone stripe's plain band ({w: its width, light: a satin sheen}), after every twill column: slant one way, band,
   slant the other way, band (each V split by a band, as on the user's pink shirt); without it the columns meet at a break line */
function herringboneTile(F,cw,lineDeg,tf,k=1,band){const {dk,lt,tile}=F;
  const t=Math.tan(lineDeg*Math.PI/180),sv=+(cw*.55).toFixed(3),bw=band?+band.w.toFixed(3):0,W=2*cw+2*bw,kmax=Math.ceil(t*cw/sv)+2,o=v=>Math.min(1,v*k).toFixed(3);
  const fam=(dir,off)=>{let d='';for(let k=-kmax;k<=kmax;k++){const y0=k*sv+off;d+=dir>0?`M0,${(y0+t*cw).toFixed(3)} L${cw},${y0.toFixed(3)} `:`M0,${y0.toFixed(3)} L${cw},${(y0+t*cw).toFixed(3)} `}return d};
  const col=(dir,off)=>`<path d="${fam(dir,off)}" stroke="${lt}" stroke-opacity="${o(.17)}" stroke-width="${(sv*.38).toFixed(3)}"/><path d="${fam(dir,off+sv/2)}" stroke="${dk}" stroke-opacity="${o(.2)}" stroke-width="${(sv*.3).toFixed(3)}"/>`;
  const brk=Math.max(.24,cw*.06),f=v=>(+v).toFixed(3),edge=x=>`<rect x="${f(x-brk/2)}" width="${f(brk)}" height="${sv}" fill="${dk}" opacity="${o(.16)}"/>`;
  const plain=x=>bw?`<rect x="${f(x)}" width="${f(bw)}" height="${sv}" fill="${band.light?lt:dk}" opacity="${o(band.light?.14:.05)}"/>`:'';
  const x2=cw+bw;   // where the second column starts
  return tile(W,sv,`<svg width="${cw}" height="${sv}" overflow="hidden">${col(1,0)}</svg>${plain(cw)}<svg x="${f(x2)}" width="${cw}" height="${sv}" overflow="hidden">${col(-1,sv/2)}</svg>${plain(x2+cw)}`+
    edge(cw)+edge(x2+cw)+(bw?edge(x2)+edge(W):''),tf)}
/* a reading's angle: ties keep the photographed angle; garments snap to vertical/horizontal */
const fabAngle=(F,x)=>F.role==='tie'?x:Math.round(x/90)*90,fabRot=(F,x)=>{const r=fabAngle(F,x);return r?`rotate(${r})`:''};
/* Claude's stripe bands (p, s, t: the item's main, accent and third colors) as rects across T, H long */
function bandRects(F,bands,T,H,vertical,skipP){const {b}=F,col={p:b,s:F.a,t:F.c};let x=0;return bands.map(([r,f])=>{const w=f*T,x0=x;x+=w;if(skipP&&r==='p')return '';
  return vertical?`<rect x="${x0.toFixed(3)}" width="${(w+.05).toFixed(3)}" height="${H}" fill="${col[r]||b}"${skipP?' opacity=".55"':''}/>`:`<rect y="${x0.toFixed(3)}" height="${(w+.05).toFixed(3)}" width="${H}" fill="${col[r]||b}"/>`}).join('')}
/* OCP (detect.js ocpSett, 2026-11-17): its own finer pattern (core.js ocpImage) at the cloth's own scale: a drawing's garment is about
   OCP_DRAW_MM wide, so a tile is OCP_CAMO.mm of it; Today's figure as the generic camouflage (tr); a small swatch shows a third of a tile */
function ocpTile(F){const {se,ctx,role,b}=F;
  const f2=v=>+v.toFixed(3),T=ctx==='dot'?40:ctx==='dia'?100:ctx==='fig'?Math.max(12,(role==='shirt'?180:200)/Math.max(.5,se.tr)):f2(OCP_CAMO.mm/OCP_DRAW_MM*(F.item.type==='pants'?52:45)),url=ocpTileUrl(se);
  return `<pattern id="${F.id}" patternUnits="userSpaceOnUse" width="${f2(T)}" height="${f2(T)}"><rect width="${f2(T)}" height="${f2(T)}" fill="${se.camo.cols[0]||b}"/>${url?`<image href="${url}" width="${f2(T)}" height="${f2(T)}" preserveAspectRatio="none"/>`:''}</pattern>`}
/* camouflage (detect.js: its own reading, else camoLook): one tile of its blotches. In a small swatch about one tile, on the figure
   se.tr tiles across the item, elsewhere a tile per close-up width (se.cr) */
function camoTile(F){const {se,ctx,role,b}=F;
  const T=ctx==='dot'?16:ctx==='dia'?100:ctx==='fig'?Math.max(12,(role==='shirt'?180:200)/Math.max(.5,se.tr||CAMO_TR)):Math.max(30,Math.min(120,100/Math.max(.9,se.cr||1))),f2=v=>+v.toFixed(3),url=camoTileUrl(se.camo);
  return `<pattern id="${F.id}" patternUnits="userSpaceOnUse" width="${f2(T)}" height="${f2(T)}"><rect width="${f2(T)}" height="${f2(T)}" fill="${se.camo.cols[0]||b}"/>${url?`<image href="${url}" width="${f2(T)}" height="${f2(T)}" preserveAspectRatio="none"/>`:''}</pattern>`}
/* Claude's herringbone or twill reading: a small bitmap of one repeat can't hold them (a herringbone's one V, tiled, joins into
   horizontal zigzags, where the cloth has columns of dense twill lines turning at each column edge), so these are drawn with the
   woven tiles, kept to the measured contrast; Claude's bitmap stays for figured weaves (diamond dobby, birdseye, honeycomb). A swatch
   shows at most 20 column pairs: Claude's count can be the chevrons along a column (60 for the user's blue shirt), not the columns. */
function wovenReadTile(F){const {se,ctx,role}=F;
  const k=(ctx==='dot'?2.2:ctx==='dia'?3:ctx==='asmtie'?TIE_TEX_K:1)*Math.max(.8,Math.min(ctx==='dot'||ctx==='dia'?1.6:1.2,(se.tex.rel||.1)/.1));
  if(se.tex.kind==='herringbone'){const band=texPlainBand(se.tex.grid),cw=ctx==='dot'?16/6:ctx==='dia'?200/24:ctx==='fig'?(role==='shirt'?1.3:2.2):Math.max(2.5,Math.min(5,50/Math.max(.9,se.cr||8)));return herringboneTile(F,cw,55,'',k,band&&{w:2*cw*band.share/(1-band.share),light:band.light})}
  const s=ctx==='dot'?16/5:ctx==='dia'?200/30:3,o=v=>Math.min(1,v*k).toFixed(3);
  return F.tile(s,s,`<path d="M0,${s} L${s},0" stroke="#000" stroke-opacity="${o(.14)}" stroke-width="${(s*.23).toFixed(3)}"/><path d="M-1,1 L1,-1 M${s-1},${s+1} L${s+1},${s-1}" stroke="#fff" stroke-opacity="${o(.08)}" stroke-width="${(s*.17).toFixed(3)}"/>`)}
/* a weave texture read by Claude (tagging.js texFromSpec): its one-repeat bitmap in the tagged color, the raised cells lighter
   (or darker) by the swing measured in the close-up; on a near-white ground the ground cells go darker instead. In a swatch as
   many repeats as the close-up shows; on the figure no finer than 6 units a repeat (finer only shimmers). */
function weaveReadTile(F){const {se,ctx,b}=F;
  const g=se.tex.grid,M=g[0].length,N=g.length,T=ctx==='dot'?16/2.5:ctx==='dia'?200/14:ctx==='fig'?Math.max(6,Math.min(40,180/Math.max(.5,se.tr||100))):Math.max(4,Math.min(60,100/Math.max(.9,se.cr||8)));
  const Tv=T*(se.tex.aspect||N/M),f2=v=>+v.toFixed(3),[lo,hi]=texTones(b,se.tex,ctx==='fig'?.8:ctx==='dia'?2.5:ctx==='dot'?1.7:ctx==='asmtie'?TIE_TEX_K*(rgbLab(...hexRgb(b))[0]<TIE_DARK_L?TIE_DARK_X:1):1),url=texTileUrl(g,lo,hi);
  const body=url?`<image href="${url}" width="${f2(T)}" height="${f2(Tv)}" preserveAspectRatio="none"/>`:g.map((row,y)=>[...row].map((v,x)=>v==='1'?`<rect x="${f2(x*T/M)}" y="${f2(y*T/M)}" width="${f2(T/M+.02)}" height="${f2(T/M+.02)}"/>`:'').join('')).join('');
  return `<pattern id="${F.id}" patternUnits="userSpaceOnUse" width="${f2(T)}" height="${f2(Tv)}"><rect width="${f2(T)}" height="${f2(Tv)}" fill="${lo}"/>${url?body:`<g fill="${hi}">${body}</g>`}</pattern>`}
/* a motif read by Claude (tagging.js motifFromSpec): its figures on a grid two cells square (so two colors can alternate like a
   checkerboard), turned 45° for a diagonal grid. Scaled like a sett: in a swatch as many cells as the close-up shows, on the
   figure as many as fit across the item. */
function motifReadTile(F){const {se,ctx,role,b}=F,m=se.motif;
  const T=ctx==='dot'?16/3:ctx==='fig'?Math.max(1.5,Math.min(40,(role==='tie'?29:role==='shirt'?180:200)/Math.max(.5,se.tr||8))):Math.max(3,Math.min(80,100/Math.max(.9,se.cr||1)));
  const f2=v=>+v.toFixed(3);
  // a cell is T wide and Tv tall (columns further apart than the figures are stacked: Tv < T); with an offset every other row
  // is shifted half a cell. The tile is two cells each way; a figure is drawn again a tile's width away where it crosses an edge.
  const Tv=T*(m.aspect||1),W2=2*T,H2=2*Tv;
  let body='';
  for(const f of m.figs){const corner=f.place==='corner',n=corner?3:2;
    for(let i=0;i<n;i++)for(let j=0;j<n;j++){const alt=(i+j)%2;if(f.place==='alternate-cells'&&alt)continue;
      const col=f.cols[f.cols.length>1?alt:0],y=(corner?j:j+.5)*Tv,x=(corner?i:i+.5)*T+(m.off&&j%2?T/2:0);
      body+=motifFigure(f,x,y,col,T,b,m);if(x+f.size*T/2>W2)body+=motifFigure(f,x-W2,y,col,T,b,m)}}
  // (no tie sheen line here: repeated every tile and turned with the pattern, it showed as faint light bands across the swatch)
  return `<pattern id="${F.id}" patternUnits="userSpaceOnUse" width="${f2(W2)}" height="${f2(H2)}"${se.a?` patternTransform="rotate(${se.a})"`:''}><rect width="${f2(W2)}" height="${f2(H2)}" fill="${m.ground}"/>${body}</pattern>`}
/* one of a motif's figures at (x, y), f.size of a cell T wide, in col */
function motifFigure(f,x,y,col,T,b,m){const f2=v=>+v.toFixed(3),s=f.size*T,h=s/2;
  switch(f.shape){
    case 'square':return `<rect x="${f2(x-h)}" y="${f2(y-h)}" width="${f2(s)}" height="${f2(s)}" rx="${f2(s*.1)}" fill="${col}"/>`;
    case 'square-with-dot':{const d=s*.34;return `<rect x="${f2(x-h)}" y="${f2(y-h)}" width="${f2(s)}" height="${f2(s)}" rx="${f2(s*.1)}" fill="${col}"/><rect x="${f2(x-d/2)}" y="${f2(y-d/2)}" width="${f2(d)}" height="${f2(d)}" fill="${f.centre||b}"/>`}
    case 'diamond':return `<path d="M${f2(x)},${f2(y-h)} L${f2(x+h)},${f2(y)} L${f2(x)},${f2(y+h)} L${f2(x-h)},${f2(y)} Z" fill="${col}"/>`;
    case 'ring':return `<circle cx="${f2(x)}" cy="${f2(y)}" r="${f2(h*.8)}" fill="none" stroke="${col}" stroke-width="${f2(s*.2)}"/>`;
    case 'cross':{const w=s*.3;return `<rect x="${f2(x-w/2)}" y="${f2(y-h)}" width="${f2(w)}" height="${f2(s)}" fill="${col}"/><rect x="${f2(x-h)}" y="${f2(y-w/2)}" width="${f2(s)}" height="${f2(w)}" fill="${col}"/>`}
    case 'flower':{const r=s*.26,o=s*.24;return [[o,0],[-o,0],[0,o],[0,-o]].map(([u,v])=>`<circle cx="${f2(x+u)}" cy="${f2(y+v)}" r="${f2(r)}" fill="${col}"/>`).join('')+`<circle cx="${f2(x)}" cy="${f2(y)}" r="${f2(r*.7)}" fill="${f.centre||m.ground}"/>`}
    case 'figure':{   // Claude's bitmap of the figure, its own proportions, s wide; each row's runs of 1 drawn as one rect
      const B=f.bmp||['1'],C=B[0].length,R=B.length,px=s/C,top=y-R*px/2,left=x-h;let o='';
      B.forEach((row,r)=>{let k=0;while(k<C){if(row[k]!=='1'){k++;continue}let e=k;while(e<C&&row[e]==='1')e++;
        o+=`<rect x="${f2(left+k*px)}" y="${f2(top+r*px)}" width="${f2((e-k)*px+.02)}" height="${f2(px+.02)}" fill="${col}"/>`;k=e}});return o}
    default:return `<circle cx="${f2(x)}" cy="${f2(y)}" r="${f2(h)}" fill="${col}"/>`}}
/* a sett read in full color (detect.js analyzeSett): its bands, and the lines that cross them when they run within 20° of across */
function settReadTile(F){const {se,ctx,role}=F;
  const across=se.tr||(se.tw?1/se.tw:1.5),T=ctx==='dot'?8:ctx==='fig'?Math.max(2,Math.min(60,(role==='tie'?29:role==='shirt'?180:200)/across)):Math.max(14,Math.min(110,100/Math.max(.9,se.cr||1)));
  const cx=se.cross&&Math.abs(Math.abs(se.cross.d)-90)<=20?se.cross:null,Tv=cx?T*(cx.r||1):T;
  const minW=ctx==='fig'?.35:ctx==='dot'?.5:.6;   // a windowpane's or pinstripe's hairline stays visible
  let x=0;const main=se.bands.map(([h,f])=>{const w=f*T,x0=x;x+=w;return `<rect x="${x0.toFixed(3)}" width="${(Math.max(w,minW)+.06).toFixed(3)}" height="${Tv.toFixed(3)}" fill="${h}"/>`}).join('');
  let y=0;const over=cx?cx.bands.map(([h,f])=>{const w=f*Tv,y0=y;y+=w;return h?`<rect y="${y0.toFixed(3)}" height="${(Math.max(w,minW)+.06).toFixed(3)}" width="${T.toFixed(3)}" fill="${h}" opacity=".5"/>`:''}).join(''):'';
  // (no tie sheen line: one per repeat, turned 45° with the stripes it lay almost level, light grey bands across the owner's
  // navy & white & grey stripe tie in the item sheet, 2026-11-12)
  return `<pattern id="${F.id}" patternUnits="userSpaceOnUse" width="${T.toFixed(3)}" height="${Tv.toFixed(3)}"${fabRot(F,se.a)?` patternTransform="${fabRot(F,se.a)}"`:''}>${main}${over}</pattern>`}
/* Claude's stripes (item.stripes): its bands across a role-sized repeat, over the wool's twill */
function stripesReadTile(F){const {st,role}=F;
  const T=role==='tie'?8:role==='shirt'?5:10;
  return F.tile(T,T,(F.wool?F.twill:'')+bandRects(F,st.b,T,T,true,false),fabRot(F,st.a))}
/* Claude's woven check: weft bands underneath, warp bands over them at partial opacity so crossings mix */
function checkReadTile(F){const {st,role}=F;
  const T=role==='tie'?8:role==='shirt'?6:14,Tv=T*(st.r||1);
  return F.tile(T,Tv,(F.wool?F.twill:'')+bandRects(F,st.v,Tv,T,false,false)+bandRects(F,st.b,T,Tv,true,true),fabRot(F,st.a))}
/* --- the patterns' generic tiles, one helper per family --- */
/* stripes */
function stripeTile(F){const {tile,a,c,t3,twill,role}=F;
  switch(F.p){
    case 'pinstripe':
      if(F.fine)return t3?tile(6,3,`<rect width=".5" height="3" fill="${a}" opacity=".9"/><rect x="3" width=".5" height="3" fill="${c}" opacity=".9"/>`):tile(3,3,`<rect width=".5" height="3" fill="${a}" opacity=".9"/>`);
      return t3?tile(16,4,`${twill}<rect width=".55" height="4" fill="${a}" opacity=".85"/><rect x="8" width=".55" height="4" fill="${c}" opacity=".85"/>`):tile(8,4,`${twill}<rect width=".55" height="4" fill="${a}" opacity=".85"/>`);
    case 'chalk-stripe':
      return t3?tile(24,4,`${twill}<rect x="-.2" width="1.4" height="4" fill="${a}" opacity=".38"/><rect x="11.8" width="1.4" height="4" fill="${c}" opacity=".38"/>`):tile(12,4,`${twill}<rect x="-.2" width="1.4" height="4" fill="${a}" opacity=".38"/><rect x=".2" width=".6" height="4" fill="${a}" opacity=".3"/>`);
    case 'stripe':
      if(role==='tie')return t3?tile(13,13,`<rect width="4.5" height="13" fill="${a}"/><rect x="6.5" width="1.6" height="13" fill="${c}"/><rect x="10" width="1.6" height="13" fill="${c}"/>`,'rotate(40)')
                              :tile(12,12,`<rect width="4" height="12" fill="${a}"/><rect x="6" width="1" height="12" fill="${a}" opacity=".7"/>`,'rotate(40)');
      if(role==='shirt')return t3?tile(8,4,`<rect width="1.4" height="4" fill="${a}" opacity=".85"/><rect x="4" width="1.4" height="4" fill="${c}" opacity=".85"/>`):tile(4,4,`<rect width="1.4" height="4" fill="${a}" opacity=".85"/>`);
      return t3?tile(16,4,`${twill}<rect width=".6" height="4" fill="${a}" opacity=".8"/><rect x="8" width=".6" height="4" fill="${c}" opacity=".8"/>`):tile(8,4,`${twill}<rect width=".6" height="4" fill="${a}" opacity=".8"/>`);
    default:   // 'fine-stripe'
      return t3?tile(4,2,`<rect width=".3" height="2" fill="${a}" opacity=".85"/><rect x="2" width=".3" height="2" fill="${c}" opacity=".85"/>`):tile(2,2,`<rect width=".3" height="2" fill="${a}" opacity=".85"/>`)}}
/* dress-shirt weaves and textures (tone on tone; a second color, if tagged, shows in the weave) */
function shirtWeaveTile(F){const {tile,item,b,dk,lt,role}=F;
  switch(F.p){
    case 'end-on-end':{const c2=item.secondaryColor&&COLORS[item.secondaryColor]||mix(b,'#fff',.5);
      return tile(1,1,`<rect width=".5" height="1" fill="${c2}" opacity=".6"/>`)}
    case 'chambray':
      return tile(1.4,1.4,`<rect x=".1" width=".5" height="1.4" fill="${dk}" opacity=".06"/><rect y=".7" width="1.4" height=".35" fill="${lt}" opacity=".24"/>`);
    case 'pinpoint':
      return tile(1.2,1.2,`<rect width=".6" height=".6" fill="${lt}" opacity=".18"/><rect x=".6" y=".6" width=".6" height=".6" fill="${lt}" opacity=".18"/>`);
    case 'royal-oxford':
      return tile(3,3,`<rect width="1.5" height="1.5" fill="${lt}" opacity=".26"/><rect x="1.5" y="1.5" width="1.5" height="1.5" fill="${lt}" opacity=".26"/><path d="M0,.75 H1.5 M1.5,2.25 H3 M2.25,0 V1.5 M.75,1.5 V3" stroke="${dk}" stroke-opacity=".1" stroke-width=".3"/>`);
    case 'dobby':{const m=item.secondaryColor&&COLORS[item.secondaryColor];
      return tile(4,4,`<path d="M2,.9 L3.1,2 L2,3.1 L.9,2 Z" fill="${m||(lum(b)>.6?dk:lt)}" opacity="${m?.5:.08}"/><circle cx="2" cy="2" r=".35" fill="${lt}" opacity=".35"/>`)}
    case 'woven':{const w2=item.secondaryColor&&COLORS[item.secondaryColor];
      // two-tone basket weave (e.g. a navy tie with bright blue threads): small raised squares of the second color on the base
      if(w2){const s=role==='tie'?1.6:1.2,q=s/2,k=.7,o=(1-k)/2;const sq=(x,y,f,op)=>`<rect width="${q*k}" height="${q*k}" x="${x+q*o}" y="${y+q*o}" rx="${q*.2}" fill="${f}" opacity="${op}"/>`;
        return tile(s,s,sq(0,0,w2,.55)+sq(q,q,w2,.55)+sq(q,0,dk,.4)+sq(0,q,dk,.4))}
      return tile(2,2,`<path d="M0,.5 H2 M0,1.5 H2" stroke="${dk}" stroke-opacity=".07" stroke-width=".35"/><path d="M.5,0 V2 M1.5,0 V2" stroke="${lt}" stroke-opacity=".2" stroke-width=".35"/>`)}
    case 'textured':
      return tile(5,5,[[.6,.8,1.4],[2.8,.4,1],[1.6,2.4,1.2],[3.6,2.9,1.3],[.4,3.9,.9],[2.4,4.3,1.1]].map(([x,y,w],k)=>`<rect x="${x}" y="${y}" width="${w}" height=".35" rx=".17" fill="${k%2?dk:lt}" opacity="${k%2?.07:.24}"/>`).join(''));
    default:   // 'fine-texture'
      return tile(1.6,1.6,`<circle cx=".4" cy=".4" r=".22" fill="${lt}" opacity=".22"/><circle cx="1.2" cy="1.2" r=".22" fill="${dk}" opacity=".07"/>`)}}
/* weaves (read as near-solid at a distance) */
function weaveTile(F){const {tile,a,c,b,dk,lt,twill,role}=F;
  switch(F.p){
    case 'herringbone':
      return herringboneTile(F,role==='tie'?1.6:role==='shirt'?1.3:2.2,55,'');
    case 'birdseye':
      return tile(3,3,`<circle cx=".75" cy=".75" r=".55" fill="${a}" opacity=".45"/><circle cx="2.25" cy="2.25" r=".55" fill="${a}" opacity=".45"/><circle cx=".75" cy=".75" r=".2" fill="${b}"/><circle cx="2.25" cy="2.25" r=".2" fill="${b}"/>`);
    case 'nailhead':
      return tile(2.6,2.6,`<rect x=".9" y=".9" width=".7" height=".7" fill="${a}" opacity=".5"/>`);
    case 'sharkskin':
      return tile(2,2,`<path d="M0,2 L2,0" stroke="${lt}" stroke-opacity=".18" stroke-width=".55"/><path d="M-1,1 L1,-1 M1,3 L3,1" stroke="${dk}" stroke-opacity=".22" stroke-width=".55"/>`);
    case 'twill':case 'texture':
      return tile(3,3,`<path d="M0,3 L3,0" stroke="#000" stroke-opacity=".14" stroke-width=".7"/><path d="M-1,1 L1,-1 M2,4 L4,2" stroke="#fff" stroke-opacity=".08" stroke-width=".5"/>`);
    case 'oxford':
      return tile(2,2,`<rect width="1" height="1" fill="${lt}" opacity=".22"/><rect x="1" y="1" width="1" height="1" fill="${lt}" opacity=".22"/>`);
    case 'knit':
      return tile(3,2.4,`<path d="M0,0 L1.5,1.2 L3,0" fill="none" stroke="${dk}" stroke-opacity=".28" stroke-width=".55"/><path d="M0,1.2 L1.5,2.4 L3,1.2" fill="none" stroke="${lt}" stroke-opacity=".12" stroke-width=".45"/>`);
    default:{   // 'tweed'
      const fleck=[[1,2,a],[6,1,lt],[3,7,'#000'],[8,5,c],[5,4,lt],[9,9,'#000'],[2,9,c],[7,8,a]];
      return tile(10,10,`${twill}${fleck.map(([x,y,c])=>`<rect x="${x}" y="${y}" width="1.1" height=".5" fill="${c}" opacity=".35" transform="rotate(${(x*37)%60-30} ${x} ${y})"/>`).join('')}`)}}}
/* checks */
function checkTile(F){const {tile,item,a,c,b,ink,twill,role,ctx}=F;
  switch(F.p){
    case 'houndstooth':{
      /* classic construction: 2x2 block = solid dark, solid light, and two diagonally striped quadrants forming the teeth */
      const st=`<path d="M-1,1 L1,-1 M-1,3 L3,-1 M-1,5 L5,-1 M1,5 L5,1 M3,5 L5,3" stroke="${a}" stroke-width=".72"/>`;
      return tile(8,8,`<rect width="4" height="4" fill="${a}"/><svg x="4" y="0" width="4" height="4">${st}</svg><svg x="0" y="4" width="4" height="4">${st}</svg>`,role==='shirt'?'scale(.32)':F.fine?'scale(.6)':'scale(.85)');
    }
    case 'glen-check':
      return tile(16,16,`<path d="M0,1 H8 M0,3 H8 M0,5 H8 M0,7 H8 M9,8 V16 M11,8 V16 M13,8 V16 M15,8 V16" stroke="${ink}" stroke-opacity=".18" stroke-width=".8"/><path d="M8,0 L16,8 M10,0 L16,6 M12,0 L16,4 M8,2 L14,8 M8,4 L12,8 M0,8 L8,16 M0,10 L6,16 M0,12 L4,16 M2,8 L8,14 M4,8 L8,12" stroke="${ink}" stroke-opacity=".14" stroke-width=".6"/><rect x="15.4" width=".6" height="16" fill="${a}" opacity=".7"/><rect y="15.4" width="16" height=".6" fill="${c}" opacity=".7"/>`);
    case 'windowpane':
      // a small swatch shows about two panes (at 18 one pane filled the square and read as plain, 2026-11-15)
      if(ctx==='dot')return tile(7,7,`<rect width=".6" height="7" fill="${a}" opacity=".85"/><rect width="7" height=".6" fill="${c}" opacity=".85"/>`);
      return tile(18,18,`${twill}<rect width=".7" height="18" fill="${a}" opacity=".8"/><rect width="18" height=".7" fill="${c}" opacity=".8"/>`);
    case 'gingham':
      return tile(6,6,`<rect width="3" height="6" fill="${a}" opacity=".45"/><rect width="6" height="3" fill="${c}" opacity=".45"/>`);
    case 'tattersall':{
      const c2=item.tertiaryColor&&COLORS[item.tertiaryColor]||mix(a,b,.4);
      return tile(8,8,`<rect width=".6" height="8" fill="${a}"/><rect width="8" height=".6" fill="${a}"/><rect x="4" width=".6" height="8" fill="${c2}"/><rect y="4" width="8" height=".6" fill="${c2}"/>`);
    }
    case 'tonal-check':{const t2=c!==b?c:a!==b?a:mix(b,'#fff',.18);
      // glen-check structure in two close shades: blocks of fine checks alternating with blocks of fine lines, a faint overcheck
      const q=[0,1,2,3];return tile(8,8,q.map(y=>q.map(x=>(x+y)%2?'':`<rect x="${x}" y="${y}" width="1" height="1" fill="${t2}" opacity=".6"/><rect x="${x+4}" y="${y+4}" width="1" height="1" fill="${t2}" opacity=".6"/>`).join('')).join('')+
        q.map(y=>`<rect x="4" y="${y+.35}" width="4" height=".35" fill="${t2}" opacity=".5"/><rect x="${y+.35}" y="4" width=".35" height="4" fill="${t2}" opacity=".5"/>`).join('')+
        `<rect width=".3" height="8" fill="${t2}" opacity=".35"/><rect width="8" height=".3" fill="${t2}" opacity=".35"/>`,role==='tie'?'rotate(45)':'')}
    default:   // 'check'
      if(role==='shirt')return tile(6,6,`<rect width="3" height="6" fill="${a}" opacity=".45"/><rect width="6" height="3" fill="${c}" opacity=".45"/>`);
      if(role==='tie')return tile(6,6,`<rect width="2" height="6" fill="${a}" opacity=".6"/><rect width="6" height="2" fill="${c}" opacity=".6"/>`,'rotate(45)');
      if(ctx==='dot')return tile(8,8,`<rect width=".6" height="8" fill="${a}" opacity=".8"/><rect width="8" height=".6" fill="${a}" opacity=".8"/><rect x="4" width=".4" height="8" fill="${c}" opacity=".5"/><rect y="4" width="8" height=".4" fill="${c}" opacity=".5"/>`);
      return tile(16,16,`${twill}<rect width=".7" height="16" fill="${a}" opacity=".75"/><rect width="16" height=".7" fill="${a}" opacity=".75"/><rect x="8" width=".4" height="16" fill="${c}" opacity=".45"/><rect y="8" width="16" height=".4" fill="${c}" opacity=".45"/>`)}}
/* tie motifs */
function tieMotifTile(F){const {tile,a,c,t3,b,role}=F;
  switch(F.p){
    case 'polka-dot':{
      const s=role==='tie'?9:role==='shirt'?5:10,r=role==='tie'?1.4:role==='shirt'?.7:.9;
      return tile(s,s,`<circle cx="${s/4}" cy="${s/4}" r="${r}" fill="${a}"/><circle cx="${s*3/4}" cy="${s*3/4}" r="${r}" fill="${c}"/>`);
    }
    case 'foulard':{
      const m=`<path d="M0,-1.8 L1.8,0 L0,1.8 L-1.8,0 Z" fill="${a}"/><circle r=".6" fill="${t3||b}"/>`;
      return tile(8,8,`<g transform="translate(2,2)">${m}</g><g transform="translate(6,6)">${m}</g>`);
    }
    default:{   // 'paisley'
      const drop=`<path d="M0,-3.2 C2.6,-3.2 3.2,0 1.6,2 C0.4,3.4 -2.4,3.2 -2.6,1 C-2.8,-1 -1.2,-1.4 -0.6,-0.6 C0.2,0.4 -1.2,1 -1.4,0.4" fill="none" stroke="${a}" stroke-width=".7"/><circle cx="0.3" cy="0.2" r=".6" fill="${c}"/>`;
      return tile(14,14,`<g transform="translate(4,4)">${drop}</g><g transform="translate(11,11) rotate(180)">${drop}</g>`)}}}
/* which family draws each pattern's generic tile */
const GENERIC_FAMILY=new Map(/** @type {Array<[string[],function(*):string]>} */([
  [['pinstripe','chalk-stripe','stripe','fine-stripe'],stripeTile],
  [['end-on-end','chambray','pinpoint','royal-oxford','dobby','woven','textured','fine-texture'],shirtWeaveTile],
  [['herringbone','birdseye','nailhead','sharkskin','twill','texture','oxford','knit','tweed'],weaveTile],
  [['houndstooth','glen-check','windowpane','gingham','tattersall','tonal-check','check'],checkTile],
  [['polka-dot','foulard','paisley'],tieMotifTile]]).flatMap(([ps,draw])=>ps.map(p=>[p,draw])));
/* no pattern drawn: a plain wool's twill grain (faint and fine on the figure and in the small swatches), else plain cloth */
function plainTile(F){const {wool,fineCtx,ctx,ink,tile}=F;
  if(wool&&fineCtx){const [s,o]=FINE_TWILL[ctx],w=(s*.3).toFixed(3);
    return tile(s,s,`<path d="M0,${s} L${s},0 M${-s/2},${s/2} L${s/2},${-s/2} M${s/2},${s*1.5} L${s*1.5},${s/2}" stroke="${ink}" stroke-opacity="${o}" stroke-width="${w}"/>`)}
  return wool?tile(4,4,F.twill):tile(4,4,'')}
const FINE_TWILL={fig:[1.25,.045],dot:[1.6,.05]};
/* the casual garments' cloth (2026-11-16): sizes in the 100-unit drawing (fabricDef's own tile), a small swatch ('dot') at CASUAL_DOT of
   them. A sweater, quarter-zip or cardigan shows a faint knit (rows of V stitches); a chore jacket a faint canvas; jersey and fleece are
   plain. stripe: Breton stripes across, in the second colour (else navy on a light top, off-white on a dark one); heather: light and
   dark flecks of the main colour; cable: upright twisted ropes a shade lighter, with a purl line between */
const CASUAL_KNIT=['sweater','qzip','cardigan'],CASUAL_DOT=.55;
function casualTile(tile,item,p,ctx,b){const k=ctx==='dot'?CASUAL_DOT:1,tf=k!==1?`scale(${k})`:'',lt=mix(b,'#fff',.3),dk=mix(b,'#000',.32),dark=lum(b)<.25;
  const knit=CASUAL_KNIT.includes(item.type),vs=(w,h)=>{let d='';for(let y=0;y<h-.01;y+=1.4)for(let x=0;x<w-.01;x+=1.6)d+=`M${+x.toFixed(2)},${+y.toFixed(2)} l.8,.9 l.8,-.9 `;
    return `<path d="${d}" fill="none" stroke="${dark?'#fff':'#000'}" stroke-opacity="${dark?.1:.14}" stroke-width=".32"/>`};
  if(p==='stripe'){const s=item.secondaryColor&&COLORS[item.secondaryColor]||(lum(b)>.55?COLORS.navy:COLORS.white);return tile(6.4,7,`<rect y="4.2" width="6.4" height="2.6" fill="${s}"/>${knit?vs(6.4,7):''}`,tf)}
  if(p==='heather'){const F=[[.4,.6,1],[2.6,.2,0],[4.6,1.1,1],[1.5,2,0],[3.6,2.6,1],[5.3,3.1,0],[.3,3.6,0],[2.4,4.2,1],[4.4,4.7,0],[1.2,5.3,1],[3.2,5.8,0],[5.5,5.5,1],[.9,1.3,0],[4,.6,0]];
    return tile(6.4,6.4,F.map(([x,y,l])=>`<rect x="${x}" y="${y}" width=".9" height=".32" rx=".16" fill="${l?lt:dk}" opacity=".5"/>`).join('')+(knit?vs(6.4,6.4):''),tf)}
  if(p==='cable'){const rl=mix(b,'#fff',.2),re=mix(b,'#000',.35),rope='M2.2,0 C2.2,1.8 5.8,2.2 5.8,4 C5.8,5.8 2.2,6.2 2.2,8 M5.8,0 C5.8,1.8 2.2,2.2 2.2,4 C2.2,5.8 5.8,6.2 5.8,8';
    return tile(9.6,8,`<path d="${rope}" fill="none" stroke="${re}" stroke-opacity=".7" stroke-width="2.1"/><path d="${rope}" fill="none" stroke="${rl}" stroke-width="1.3"/><path d="M8.6,0 V8" stroke="${re}" stroke-opacity=".5" stroke-width=".5"/>`,tf)}
  if(knit)return tile(6.4,5.6,vs(6.4,5.6),tf);
  if(item.type==='chore')return tile(1.6,1.6,`<rect width=".8" height=".8" fill="${dark?'#fff':'#000'}" opacity=".06"/><rect x=".8" y=".8" width=".8" height=".8" fill="${dark?'#fff':'#000'}" opacity=".06"/>`,tf);
  return tile(4,4,'',tf)}

/* the tests' access point (tests/hook.js): the names only the tests use; the app never reads HOOK */
globalThis.HOOK={__proto__:globalThis.HOOK||null,TEX_TILES,camoTileUrl,TIE_DARK_X,TIE_TEX_K,fabricDef,texPlainBand,texTileSmooth,texTileUrl,texTones};
export {texPlainBand,TIE_TEX_K,TIE_DARK_L,TIE_DARK_X,texTones,TEX_TILES,texTileUrl,texTileSmooth,camoTileUrl,fabricDef};
