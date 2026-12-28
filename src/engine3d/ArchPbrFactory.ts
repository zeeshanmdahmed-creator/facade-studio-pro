import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { getLibraryMaterial, getMaterialCanvas, getMaterialPbrCanvases, type LibraryMaterial } from '../lib/materialLibrary';
export type ArchSurfaceKind='stucco'|'concrete'|'wood'|'stone'|'brick'|'paving'|'metal'|'glass';
// v17.83 iPad efficiency: touch tiers use lighter unit geometry
// (bevel 300->108 tris, sphere 180->80, cylinder 64->48) — instancing
// cuts draw calls but not vertex shading, so this is a pure GPU win.
// Desktop geometry is byte-identical to before.
import { detectDeviceTier } from '../lib/deviceTier';
const TOUCH_GEO = detectDeviceTier() !== 'desktop';
export const UNIT_BEVEL_BOX=new RoundedBoxGeometry(1,1,1,TOUCH_GEO?1:2,0.025);
export const UNIT_SHARP_BOX=new THREE.BoxGeometry(1,1,1);
export const UNIT_CYLINDER=new THREE.CylinderGeometry(1,1,1,TOUCH_GEO?12:16);
export const UNIT_SPHERE=new THREE.IcosahedronGeometry(1,TOUCH_GEO?1:2);
/** Detail-0 sphere for grass pads/cores + tiny finials (v17.86 LOD). */
export const UNIT_SPHERE_LO=new THREE.IcosahedronGeometry(1,0);
/** 8-seg cylinder for small pipes/handles (v17.86 LOD). */
export const UNIT_CYLINDER_LO=new THREE.CylinderGeometry(1,1,1,8);
/** Touch tier flag shared with builders (lattice caps, glass, AO). */
export const TOUCH_TIER=TOUCH_GEO;
export const SHARED_ENGINE_GEOS=new Set<THREE.BufferGeometry>([UNIT_BEVEL_BOX,UNIT_SHARP_BOX,UNIT_CYLINDER,UNIT_SPHERE,UNIT_SPHERE_LO,UNIT_CYLINDER_LO]);
function noise(x:number,y:number,s:number){let h=Math.imul(x|0,374761393)^Math.imul(y|0,668265263)^Math.imul(s|0,2147483647);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296;}
function makeSmoothSampler(size:number,period:number,seed:number){
 const grid=new Float32Array(period*period);
 for(let py=0;py<period;py++)for(let px=0;px<period;px++)grid[py*period+px]=noise(px,py,seed);
 return(x:number,y:number)=>{
  const fx=(x/size)*period,fy=(y/size)*period;
  const ix=Math.floor(fx),iy=Math.floor(fy);
  const x0=((ix%period)+period)%period,y0=((iy%period)+period)%period;
  const x1=(x0+1)%period,y1=(y0+1)%period;
  const tx=fx-ix,ty=fy-iy;
  const ux=tx*tx*(3-2*tx),uy=ty*ty*(3-2*ty);
  const n00=grid[y0*period+x0],n10=grid[y0*period+x1];
  const n01=grid[y1*period+x0],n11=grid[y1*period+x1];
  const nx0=n00+(n10-n00)*ux,nx1=n01+(n11-n01)*ux;
  return nx0+(nx1-nx0)*uy;
 };
}
function normalCanvas(height:Float32Array,size:number,strength:number){
 const c=document.createElement('canvas');c.width=c.height=size;const ctx=c.getContext('2d')!;const img=ctx.createImageData(size,size);
 const sample=(x:number,y:number)=>height[(((y%size)+size)%size)*size+(((x%size)+size)%size)]/255;
 // 3x3 Sobel gradient; CanvasTexture has flipY=true so +dy points +V (upward normal).
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const tl=sample(x-1,y-1),t=sample(x,y-1),tr=sample(x+1,y-1);
  const l=sample(x-1,y),r=sample(x+1,y);
  const bl=sample(x-1,y+1),b=sample(x,y+1),br=sample(x+1,y+1);
  const dx=((tr+2*r+br)-(tl+2*l+bl))*0.25*strength;
  const dy=((bl+2*b+br)-(tl+2*t+tr))*0.25*strength;
  const inv=1/Math.hypot(dx,dy,1);
  const i=(y*size+x)*4;
  img.data[i]=(-dx*inv*0.5+0.5)*255;
  img.data[i+1]=(dy*inv*0.5+0.5)*255;
  img.data[i+2]=(inv*0.5+0.5)*255;
  img.data[i+3]=255;
 }
 ctx.putImageData(img,0,0);return c;
}

// --- PBR pack (Zeeshan upload 25 Dec 2026, adapted) -----------------------
// Library canvases retain picker colours for 2D. Remove the mean colour
// once for tintable Three materials, preserving only reflectance detail,
// so material.color (the element colour) tints faithfully in Studio 3D
// while the SAME pattern drives 2D, old 3D and Studio (exact parity).
function neutralMap(src: HTMLCanvasElement) {
  const out = document.createElement('canvas');
  out.width = src.width; out.height = src.height;
  const image = src.getContext('2d')!.getImageData(0,0,src.width,src.height);
  const a = image.data;
  let sum = 0;
  for (let i=0;i<a.length;i+=4) sum += (a[i]+2*a[i+1]+a[i+2])*0.25;
  const mean = sum/(a.length/4);
  for (let i=0;i<a.length;i+=4) {
    const delta = (a[i]+2*a[i+1]+a[i+2])*0.25-mean;
    a[i] = a[i+1] = a[i+2] = Math.max(108,216+delta*1.5); // v17.90: stronger grain contrast (washed grey vs 2D)
  }
  out.getContext('2d')!.putImageData(image,0,0);
  return out;
}
const LIBRARY_DEFAULTS: Partial<Record<ArchSurfaceKind,string>> = {
  brick:'brick-red', stone:'stone-laterite-rubble', wood:'wood-teak-plank',
  paving:'paving-granite-slab', stucco:'plaster-ivory-stucco', concrete:'concrete-fair-face',
};
// Project in feet after instance and model transforms. Adjacent pieces
// of a wall share a phase even when an opening splits the geometry, so
// brick/stone courses run continuous across piers. Texture repeat is
// still set on the maps as the export (GLB/SKP) fallback.
function projectFeet(m: THREE.MeshStandardMaterial, tile: LibraryMaterial) {
  m.customProgramCacheKey = () => 'archFeet-v1';
  m.onBeforeCompile = shader => {
    shader.uniforms.archTileFt = { value: new THREE.Vector2(tile.tileWidthFt,tile.tileHeightFt) };
    shader.vertexShader = 'varying vec3 archFeet;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', `
      #include <project_vertex>
      vec4 archPosition = vec4(transformed,1.0);
      #ifdef USE_BATCHING
        archPosition = batchingMatrix * archPosition;
      #endif
      #ifdef USE_INSTANCING
        archPosition = instanceMatrix * archPosition;
      #endif
      archFeet = (modelMatrix * archPosition).xyz;`);
    shader.fragmentShader = 'varying vec3 archFeet;\nuniform vec2 archTileFt;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', `
      vec3 archFace = abs(cross(dFdx(archFeet),dFdy(archFeet)));
      vec2 archUv = (archFace.y > max(archFace.x,archFace.z) ? archFeet.xz :
                    (archFace.x > archFace.z ? archFeet.zy : archFeet.xy)) / archTileFt;
      #define vMapUv archUv
      #define vNormalMapUv archUv
      #define vRoughnessMapUv archUv
      #include <map_fragment>`);
  };
}
interface Set3{map:THREE.CanvasTexture;normalMap:THREE.CanvasTexture;roughnessMap:THREE.CanvasTexture}
// 4-side presets touch well over 256 distinct materials in one build
// (audit C13); 1024 covers a full live scene so the LRU only ever evicts
// materials from earlier scenes, never ones the current build is using.
const MAX_CACHED_MATERIALS=1024;
// Safety valve only: a single build touching more distinct materials than
// this evicts untouched LRU entries immediately instead of growing forever.
const HARD_MAX_CACHED_MATERIALS=4096;
export class ArchPbrFactory{
 private base=new Map<string,Set3>();private cache=new Map<string,THREE.Material>();private aniso:number;private size:number;
 // Burst-pinned LRU: Map insertion order = recency (hits re-insert).
 // getMaterial calls arrive in one synchronous burst per scene build, so
 // eviction is deferred to a microtask trim after the burst: materials
 // touched by the just-finished build (the live scene) and by the build
 // before it are pinned and never disposed; only older untouched entries
 // are evicted down to the cap. If the live set itself exceeds the cap the
 // cache stays over cap until a later build touches fewer materials —
 // disposing a live material would force recompile/re-upload jank (C13).
 private touched=new Set<string>();private prevTouched=new Set<string>();private trimScheduled=false;
 private touch(key:string){this.touched.add(key);if(!this.trimScheduled){this.trimScheduled=true;queueMicrotask(()=>{this.trimScheduled=false;this.trim();});}}
 private evict(key:string){const ev=this.cache.get(key) as THREE.MeshStandardMaterial|undefined;if(!ev)return;this.cache.delete(key);for(const k of['map','normalMap','roughnessMap']as const){const t=ev[k];if(t&&![...this.base.values()].some(s=>s.map===t||s.normalMap===t||s.roughnessMap===t))t.dispose();}ev.dispose();}
 private trim(){while(this.cache.size>MAX_CACHED_MATERIALS){let victim:string|undefined;for(const key of this.cache.keys()){if(!this.touched.has(key)&&!this.prevTouched.has(key)){victim=key;break;}}if(victim===undefined)break;this.evict(victim);}this.prevTouched=this.touched;this.touched=new Set();}
 private cacheGet(key:string){const hit=this.cache.get(key);if(hit){this.cache.delete(key);this.cache.set(key,hit);this.touch(key);}return hit;}
 private cacheSet(key:string,m:THREE.Material){this.cache.set(key,m);this.touch(key);while(this.cache.size>HARD_MAX_CACHED_MATERIALS){let victim:string|undefined;for(const k of this.cache.keys()){if(k!==key&&!this.touched.has(k)){victim=k;break;}}if(victim===undefined)break;this.evict(victim);}}
 // Old-3D texture resolution/anisotropy parity (ThreeDPreview: 1024
 // desktop / 512 small, anisotropy 16). Base sets bake lazily per kind.
 constructor(maxAniso:number,tier?:string){const touch=tier?tier!=='desktop':Math.min(window.innerWidth,window.innerHeight)<700;this.aniso=Math.min(touch?8:16,Math.max(1,maxAniso));this.size=touch?512:1024;}
 private tex(canvas:HTMLCanvasElement,color:boolean){const t=new THREE.CanvasTexture(canvas);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=this.aniso;t.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace;return t;}
 private getSet(kind:ArchSurfaceKind,tile?:LibraryMaterial):Set3{
  const baseKey=tile?.id??kind;
  const hit=this.base.get(baseKey);if(hit)return hit;
  if(tile){
   const src=getMaterialCanvas(tile.id),data=getMaterialPbrCanvases(tile.id);
   if(src&&data){
    const set={map:this.tex(neutralMap(src),true),normalMap:this.tex(data.normal,false),roughnessMap:this.tex(data.roughness,false)};
    this.base.set(baseKey,set);return set;
   }
  }const size=this.size,u=size/512;
  const ac=document.createElement('canvas');ac.width=ac.height=size;const a=ac.getContext('2d')!;
  const height=new Float32Array(size*size);let strength=2;
  // Texture parity with old 3D (ThreeDPreview canvasTexture +
  // materialLibrary): near-white albedo so material.color tints
  // faithfully, LOW per-block tone contrast, thin joints, fine speckle
  // grain. Pattern densities are unchanged (brick 16 courses x 4,
  // stone 12 courses, wood 8 planks, paving 4x4) because engine/builders
  // set repeat from those counts (SURFACE_TILE_FT true-scale tiles).
  const fillH=(x:number,y:number,w:number,h:number,v:number)=>{
   const x0=Math.max(0,Math.round(x)),x1=Math.min(size,Math.round(x+w));
   const y0=Math.max(0,Math.round(y)),y1=Math.min(size,Math.round(y+h));
   for(let yy=y0;yy<y1;yy++)height.fill(v,yy*size+x0,yy*size+x1);};
  const fillBevelH=(x:number,y:number,w:number,h:number,v:number,bevelPx:number)=>{
   const x0=Math.max(0,Math.round(x)),x1=Math.min(size,Math.round(x+w));
   const y0=Math.max(0,Math.round(y)),y1=Math.min(size,Math.round(y+h));
   const bv=Math.max(1,Math.round(bevelPx));
   for(let yy=y0;yy<y1;yy++){
    const dy=Math.min(yy-y0,y1-1-yy);
    for(let xx=x0;xx<x1;xx++){
     const d=Math.min(dy,xx-x0,x1-1-xx);
     const t=d>=bv?1:(d+0.5)/bv;
     height[yy*size+xx]=height[yy*size+xx]+(v-height[yy*size+xx])*(0.42+0.58*t);
    }
   }
  };
  const prng=(seed:number)=>{let a2=(seed*2654435761)>>>0;
   return()=>{a2=(a2+0x6d2b79f5)|0;let t=Math.imul(a2^(a2>>>15),1|a2);
    t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};};
  const speckle=(n:number,seed:number,alpha:number,dark=true,maxR=1.3)=>{
   const rnd=prng(seed);
   for(let i=0;i<n;i++){const x=rnd()*size,y=rnd()*size;
    const v=dark?85+rnd()*70:220+rnd()*35;
    a.fillStyle=`rgba(${v|0},${v|0},${(v-4)|0},${alpha*(0.45+rnd()*0.55)})`;
    const r=(0.45+rnd()*maxR)*u;a.fillRect(x,y,r,r);}};
  a.fillStyle='#F2EFE7';a.fillRect(0,0,size,size);height.fill(152);
  if(kind==='wood'){
   const planks=8,ph=size/planks;
   const nFine=makeSmoothSampler(size,48,211);
   for(let p=0;p<planks;p++){const y0=p*ph;
    const shade=210+Math.round((noise(p,3,41)-.5)*26);
    const grad=a.createLinearGradient(0,y0,0,y0+ph);
    grad.addColorStop(0,`rgb(${Math.min(242,shade+5)},${Math.min(234,(shade+5)*.93)|0},${Math.min(222,(shade+5)*.85)|0})`);
    grad.addColorStop(0.5,`rgb(${shade},${shade*.93|0},${shade*.85|0})`);
    grad.addColorStop(1,`rgb(${shade-9},${(shade-9)*.93|0},${(shade-9)*.85|0})`);
    a.fillStyle=grad;a.fillRect(0,y0,size,ph);
    // Gentle plank crown + fine longitudinal wood fiber height
    const iy0=Math.round(y0),iy1=Math.min(size,Math.round(y0+ph));
    for(let yy=iy0;yy<iy1;yy++){
     const v=(yy-y0)/ph;
     const crown=Math.sin(v*Math.PI)*6;
     const baseH=164+crown;
     for(let xx=0;xx<size;xx++){
      const fiber=Math.sin(v*Math.PI*14+nFine(xx,yy)*3.5)*2.5;
      height[yy*size+xx]=baseH+fiber;
     }
    }
    // Rich multi-frequency longitudinal wood grain fibers (seamless integer cycles)
    for(let g=0;g<24;g++){const gy=y0+(0.05+noise(p,g,61)*0.90)*ph;
     const cycles=1+Math.floor(noise(p,g,67)*4),phase=noise(p,g,71)*6.283,amp=(0.7+noise(p,g,73)*1.9)*u;
     const cycles2=cycles*2+1,amp2=amp*0.35;
     const dark=g%4!==0;
     a.strokeStyle=dark?`rgba(62,36,15,${.10+noise(p,g,79)*.18})`:`rgba(255,244,224,${.11+noise(p,g,83)*.12})`;
     a.lineWidth=(0.55+noise(p,g,89)*0.95)*u;a.beginPath();
     for(let x=0;x<=size;x+=8*u){const phs=x/size*6.283;
      const y=gy+Math.sin(phs*cycles+phase)*amp+Math.sin(phs*cycles2+phase*1.7)*amp2;
      if(x===0)a.moveTo(x,y);else a.lineTo(x,y);}
     a.stroke();}
    // Subtle cathedral growth-ring arches wrapped horizontally
    for(let k=0;k<2;k++){if(noise(p,k+7,97)>.35){
     const kx=noise(p,k+9,101)*size,ky=y0+ph*(0.28+noise(p,k+11,103)*0.44);
     for(const dx of[-size,0,size]){
      for(let rI=4;rI>0;rI--){a.strokeStyle=`rgba(58,33,13,${.17-rI*.025})`;a.lineWidth=0.85*u;
       a.beginPath();a.ellipse(kx+dx,ky,rI*14*u,rI*2.1*u,0,0,6.283);a.stroke();}
     }
    }}
    // Fine wood vessel pores
    const rndP=prng(500+p*17);
    for(let i=0;i<36;i++){
     const px=rndP()*size,py=y0+3*u+rndP()*(ph-6*u),plen=(4+rndP()*12)*u;
     a.fillStyle=`rgba(48,27,11,${0.12+rndP()*0.14})`;
     a.fillRect(px,py,plen,0.75*u);
    }
    // Staggered plank butt-joint
    const jx=((noise(p,13,127)*0.68+0.16)*size);
    a.fillStyle='rgba(44,25,10,0.42)';a.fillRect(jx,y0,1.1*u,ph);
    fillH(jx-0.5*u,y0,1.4*u,ph,110);
    // Crisp thin V-groove + bevel lip
    a.fillStyle='rgba(255,244,226,.26)';a.fillRect(0,y0+1.3*u,size,1.2*u);
    a.fillStyle='rgba(42,24,10,.62)';a.fillRect(0,y0,size,1.35*u);
    fillH(0,y0,size,1.2*u,84);fillH(0,y0+1.2*u,size,1.1*u,124);}
   speckle(Math.round(700*u*u),5,.04,true,0.9);strength=2.0;
  }else if(kind==='brick'||kind==='stone'||kind==='paving'){
   const rows=kind==='brick'?16:kind==='stone'?12:4,rowH=size/rows;
   const nStone=makeSmoothSampler(size,24,313);
   // Pale neutral mortar so whitewash/cream reads bright and rich tones tint faithfully
   a.fillStyle=kind==='brick'?'#DFD8CA':kind==='stone'?'#BCB5A8':'#B8B3A8';
   a.fillRect(0,0,size,size);
   for(let y=0;y<size;y++)for(let x=0;x<size;x++)height[y*size+x]=74+(nStone(x,y)-0.5)*14;
   const stoneParts=[[.18,.15,.20,.14,.17,.16],[.15,.19,.14,.18,.16,.18],[.20,.14,.17,.15,.19,.15],[.16,.17,.15,.20,.14,.18]];
   const inset=(kind==='brick'?1.05:kind==='stone'?1.25:1.35)*u;
   const bevel=(kind==='brick'?1.6:kind==='stone'?2.1:1.9)*u;
   for(let row=0;row<rows;row++){const y=row*rowH;
    const widths=kind==='brick'?[.25,.25,.25,.25]
     :kind==='paving'?[.25,.25,.25,.25]:stoneParts[row%stoneParts.length];
    let x=kind==='paving'?0:(row%2?-.5:0)*(kind==='stone'?size*.09:size*.125);
    for(let col=0;col<widths.length+1;col++){
     const w=widths[col%widths.length]*size;
     const vary=kind==='brick'?24:kind==='stone'?22:16;
     let tone=(kind==='brick'?222:kind==='stone'?220:228)+Math.round((noise(row,col,97)-.5)*vary);
     if(kind==='brick'&&noise(row,col,107)>.91)tone-=26;
     const warm=kind==='paving'?0.988:0.972;
     for(const dx of[0,-size,size]){const bx=x+dx;if(bx+w<0||bx>size)continue;
      const bw=Math.max(2,w-inset*2),bh=Math.max(2,rowH-inset*2);
      const grad=a.createLinearGradient(bx,y,bx,y+rowH);
      grad.addColorStop(0,`rgb(${Math.min(249,tone+9)},${Math.min(247,(tone+9)*warm)|0},${Math.min(243,(tone+9)*warm*warm)|0})`);
      grad.addColorStop(.52,`rgb(${tone},${tone*warm|0},${tone*warm*warm|0})`);
      grad.addColorStop(1,`rgb(${tone-12},${(tone-12)*warm|0},${(tone-12)*warm*warm|0})`);
      a.fillStyle=grad;
      a.fillRect(bx+inset,y+inset,bw,bh);
      // Natural internal surface texture per block
      if(kind==='stone'){
       for(let sLine=0;sLine<2;sLine++){
        const sy=y+inset+bh*(0.28+noise(row*11+col,sLine,131)*0.48);
        a.strokeStyle=`rgba(72,66,56,${0.06+noise(row,col+sLine,137)*0.07})`;
        a.lineWidth=0.8*u;a.beginPath();
        a.moveTo(bx+inset+2*u,sy);
        a.quadraticCurveTo(bx+w*0.5,sy+(noise(row,col,139)-0.5)*4*u,bx+w-inset-2*u,sy+(noise(row,col,149)-0.5)*2.5*u);
        a.stroke();
       }
      }else if(kind==='brick'){
       for(let wLine=0;wLine<3;wLine++){
        const wy=y+inset+bh*(0.22+wLine*0.28);
        a.strokeStyle=`rgba(95,82,68,${0.04+noise(row,col+wLine,151)*0.04})`;
        a.lineWidth=0.7*u;a.beginPath();
        a.moveTo(bx+inset+u,wy);a.lineTo(bx+w-inset-u,wy);a.stroke();
       }
      }
      a.fillStyle='rgba(255,252,246,.28)';a.fillRect(bx+inset,y+inset,bw,1.25*u);
      a.fillStyle='rgba(28,22,16,.14)';a.fillRect(bx+inset,y+rowH-inset-1.35*u,bw,1.35*u);
      fillBevelH(bx+inset,y+inset,bw,bh,172+((tone-210)*0.22),bevel);}
     x+=w;}}
   // Modulate face height gently with smooth stone noise for organic daylight relief
   for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    if(height[y*size+x]>110)height[y*size+x]+=(nStone(x,y)-0.5)*(kind==='stone'?14:8);
   }
   speckle(Math.round((kind==='paving'?1500:2100)*u*u),kind==='brick'?13:17,.045,true,1.1);
   speckle(Math.round(650*u*u),19,.04,false,1.0);
   strength=kind==='stone'?2.4:kind==='brick'?2.0:1.8;
  }else if(kind==='glass'){
   for(let y=0;y<size;y++)for(let x=0;x<size;x++)height[y*size+x]=128+Math.sin(x/size*Math.PI*4)*Math.cos(y/size*Math.PI*2)*14;
   strength=.20;
  }else if(kind==='metal'){
   const nMetal=makeSmoothSampler(size,16,53);
   for(let y=0;y<size;y++){
    const v=228+Math.round((noise(0,y>>1,53)-.5)*16);
    a.fillStyle=`rgb(${v},${v},${v-2})`;a.fillRect(0,y,size,1);
    for(let x=0;x<size;x++){
     height[y*size+x]=142+(noise(0,y>>1,59)-0.5)*22+(nMetal(x,y)-0.5)*12;
    }
   }
   const rndM=prng(271);
   for(let i=0;i<240;i++){
    const bx=rndM()*size,by=rndM()*size,bl=(40+rndM()*140)*u;
    a.fillStyle=i%2?`rgba(255,255,255,${0.03+rndM()*0.04})`:`rgba(90,94,102,${0.03+rndM()*0.04})`;
    for(const dx of[-size,0,size])a.fillRect(bx+dx,by,bl,0.9*u);
   }
   strength=.45;
  }else{
   // Smooth periodic multi-octave noise eliminates 8x8/32x32 blockiness on plaster/marble/concrete.
   const nCoarse=makeSmoothSampler(size,8,7);
   const nMid=makeSmoothSampler(size,24,19);
   const nFine=makeSmoothSampler(size,64,37);
   const img=a.getImageData(0,0,size,size);
   for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const v=nCoarse(x,y)*.50+nMid(x,y)*.34+nFine(x,y)*.16;
    const i=(y*size+x)*4,lum=(kind==='concrete'?224:240)+(v-.5)*(kind==='concrete'?18:11);
    img.data[i]=lum;img.data[i+1]=lum-1.5;img.data[i+2]=lum-5;img.data[i+3]=255;
    height[y*size+x]=152+(v-.5)*32;}
   a.putImageData(img,0,0);
   {const rnd=prng(113);
   for(let i=0;i<22;i++){const cx=rnd()*size,cy=rnd()*size;
    const rx=(38+rnd()*105)*u,ry=rx*(0.35+rnd()*0.5);
    a.fillStyle=i%2?`rgba(255,255,252,${.035+rnd()*.04})`:`rgba(128,125,116,${.022+rnd()*.03})`;
    const rot=rnd()*3.14;
    for(const dx of[-size,0,size])for(const dy of[-size,0,size]){
     a.beginPath();a.ellipse(cx+dx,cy+dy,rx,ry,rot,0,6.283);a.fill();}}}
   if(kind==='stucco'){
    const rnd=prng(157);
    for(let i=0;i<8;i++){let x=rnd()*size,y=rnd()*size;
     let ang=rnd()*6.283;const pts:[number,number][]=[];
     for(let sIdx=0;sIdx<22;sIdx++){pts.push([x,y]);ang+=(rnd()-.5)*.78;
      x+=Math.cos(ang)*(12+rnd()*20)*u;y+=Math.sin(ang)*(12+rnd()*20)*u;}
     // Soft mineral vein aura + delicate inner vein (seamless 9-tile wrap)
     for(const dx of[-size,0,size])for(const dy of[-size,0,size]){
      a.strokeStyle=`rgba(115,120,128,${.028+rnd()*.025})`;
      a.lineWidth=(2.4+rnd()*2.2)*u;
      a.beginPath();pts.forEach(([px,py],pi)=>{if(pi===0)a.moveTo(px+dx,py+dy);else a.lineTo(px+dx,py+dy);});a.stroke();
      a.strokeStyle=`rgba(95,102,112,${.06+rnd()*.06})`;
      a.lineWidth=(0.6+rnd()*0.75)*u;
      a.beginPath();pts.forEach(([px,py],pi)=>{if(pi===0)a.moveTo(px+dx,py+dy);else a.lineTo(px+dx,py+dy);});a.stroke();
     }
    }
   }
   if(kind==='concrete'){
    a.strokeStyle='rgba(84,82,76,.18)';a.lineWidth=1.2*u;a.beginPath();
    a.moveTo(0,size/2);a.lineTo(size,size/2);a.moveTo(size/2,0);a.lineTo(size/2,size);a.stroke();
    fillH(0,size/2-0.8*u,size,1.6*u,116);fillH(size/2-0.8*u,0,1.6*u,size,116);
    for(const[tx,ty]of[[size*.25,size*.25],[size*.75,size*.25],[size*.25,size*.75],[size*.75,size*.75]]){
     a.fillStyle='rgba(86,84,78,.28)';a.beginPath();a.arc(tx,ty,3.2*u,0,6.283);a.fill();
    }
   }
   speckle(Math.round(3800*u*u),43,.045,true,1.05);speckle(Math.round(1300*u*u),47,.04,false,0.95);
   strength=kind==='concrete'?1.1:.8;
  }
  const rc=document.createElement('canvas');rc.width=rc.height=size;const r=rc.getContext('2d')!;
  const rImg=r.createImageData(size,size);
  const roughBase=kind==='glass'?18:kind==='metal'?92:224;
  for(let i=0;i<size*size;i++){
   const rough=Math.max(40,Math.min(255,roughBase+(152-height[i])*.58));
   const o=i*4;rImg.data[o]=rImg.data[o+1]=rImg.data[o+2]=rough;rImg.data[o+3]=255;}
  r.putImageData(rImg,0,0);
  const set={map:this.tex(ac,true),normalMap:this.tex(normalCanvas(height,size,strength),false),roughnessMap:this.tex(rc,false)};
  this.base.set(baseKey,set);return set;
 }
 getMaterial(kind:ArchSurfaceKind,hex:string,opts?:{repeatX?:number;repeatY?:number;clay?:boolean;roughness?:number;metalness?:number;libraryId?:string;opacity?:number}):THREE.MeshStandardMaterial{
  const clay=!!opts?.clay,rx=Math.max(.25,Math.round((opts?.repeatX??1)*4)/4),ry=Math.max(.25,Math.round((opts?.repeatY??1)*4)/4);
  const tile=kind==='glass'||kind==='metal'?undefined:(getLibraryMaterial(opts?.libraryId)??getLibraryMaterial(LIBRARY_DEFAULTS[kind])??undefined);
  const key=clay?`clay|${kind==='glass'?'glass':'solid'}|o${opts?.opacity??''}`:`${tile?.id??kind}|${kind}|${(hex||'').toUpperCase()}|${rx}|${ry}|r${opts?.roughness??''}|m${opts?.metalness??''}|o${opts?.opacity??''}`;
  const hit=this.cacheGet(key) as THREE.MeshStandardMaterial|undefined;if(hit)return hit;
  let m:THREE.MeshStandardMaterial;
  if(clay)m=new THREE.MeshStandardMaterial({color:kind==='glass'?'#A7B2BE':'#F3F4F6',roughness:kind==='glass'?.12:.88,transparent:kind==='glass',opacity:kind==='glass'?(opts?.opacity??.55):1,depthWrite:kind!=='glass'});
  else if(kind==='glass'){const touch=detectDeviceTier()!=='desktop';
   // v17.86: tablet/phone KEEP clearcoat reflections (Zeeshan asked) at a
   // cheaper physical tier — clearcoat .55 / rough .12 / env 1.15 / ior
   // 1.52 / specular .9 — instead of dropping to plain standard glass.
   m=new THREE.MeshPhysicalMaterial({color:hex||'#16324A',transparent:true,opacity:opts?.opacity??.5,roughness:opts?.roughness??.05,metalness:opts?.metalness??.06,clearcoat:touch?.55:1,clearcoatRoughness:touch?.12:.04,ior:1.52,specularIntensity:touch?.9:1,normalMap:this.getSet(kind).normalMap,normalScale:new THREE.Vector2(.05,.05),envMapIntensity:touch?1.4:1.3,side:THREE.DoubleSide,depthWrite:false});}
  else{const b=this.getSet(kind,tile);const scaled=(t:THREE.CanvasTexture)=>{if(rx===1&&ry===1)return t;const c=t.clone();c.repeat.set(rx,ry);c.needsUpdate=true;return c;};
   const nScale=tile?1:kind==='brick'?.65:kind==='stone'?.65:kind==='wood'?.42:kind==='paving'?.38:kind==='concrete'?.36:kind==='metal'?.22:.25;
   const effRough=opts?.roughness??tile?.roughness??(kind==='metal'?.35:kind==='wood'?.65:kind==='paving'?.88:kind==='brick'?.88:kind==='stone'?.85:kind==='concrete'?.89:.91);
   // Library roughnessMap already carries tile.roughness; Three
   // multiplies map x material, so apply only the ratio.
   const roughFactor=tile?effRough/tile.roughness:effRough;
   const envInt=kind==='metal'?1.15:effRough<0.5?.92:.74; // v17.90 env lift: materials not washed grey
   m=new THREE.MeshStandardMaterial({color:hex,map:scaled(b.map),normalMap:scaled(b.normalMap),normalScale:new THREE.Vector2(nScale,nScale),roughnessMap:scaled(b.roughnessMap),roughness:roughFactor,metalness:opts?.metalness??(kind==='metal'?.78:.02),envMapIntensity:envInt});
   if(tile)projectFeet(m,tile);}
  // Markers let designKit's auto-batcher recognise Studio materials (and
  // keep LED strips out of batches: their intensity is animated live).
  m.userData.__archPbr=true;
  this.cacheSet(key,m);return m;
 }
 getEmissiveLedMaterial(intensity=2.8,hex?:string){const custom=hex&&/^#[0-9a-f]{6}$/i.test(hex)?hex:'';const glow=custom||'#FFBE6B';const key=`led|${intensity}|${glow.toUpperCase()}`;let m=this.cacheGet(key) as THREE.MeshStandardMaterial|undefined;if(!m){m=new THREE.MeshStandardMaterial({color:custom||'#FFF4D8',emissive:new THREE.Color(glow),emissiveIntensity:intensity,roughness:.25});m.userData.__archPbr=true;m.userData.__archLed=true;this.cacheSet(key,m);}return m;}
 dispose(){const baseTex=new Set<THREE.Texture>();for(const s of this.base.values()){baseTex.add(s.map);baseTex.add(s.normalMap);baseTex.add(s.roughnessMap);}for(const m of this.cache.values()){const s=m as THREE.MeshStandardMaterial;for(const k of['map','normalMap','roughnessMap']as const){const t=s[k];if(t&&!baseTex.has(t))t.dispose();}m.dispose();}baseTex.forEach(t=>t.dispose());this.cache.clear();this.base.clear();this.touched.clear();this.prevTouched.clear();}
}