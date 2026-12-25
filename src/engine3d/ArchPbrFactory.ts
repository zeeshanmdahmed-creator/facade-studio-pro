import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export type ArchSurfaceKind='stucco'|'concrete'|'wood'|'stone'|'brick'|'paving'|'metal'|'glass';
export const UNIT_BEVEL_BOX=new RoundedBoxGeometry(1,1,1,2,0.025);
export const UNIT_SHARP_BOX=new THREE.BoxGeometry(1,1,1);
export const UNIT_CYLINDER=new THREE.CylinderGeometry(1,1,1,16);
export const UNIT_SPHERE=new THREE.IcosahedronGeometry(1,2);
export const SHARED_ENGINE_GEOS=new Set<THREE.BufferGeometry>([UNIT_BEVEL_BOX,UNIT_SHARP_BOX,UNIT_CYLINDER,UNIT_SPHERE]);
function noise(x:number,y:number,s:number){let h=Math.imul(x|0,374761393)^Math.imul(y|0,668265263)^Math.imul(s|0,2147483647);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296;}
function normalCanvas(height:Uint8ClampedArray,size:number,strength:number){
 const c=document.createElement('canvas');c.width=c.height=size;const ctx=c.getContext('2d')!;const img=ctx.createImageData(size,size);
 const sample=(x:number,y:number)=>height[(((y%size)+size)%size)*size+(((x%size)+size)%size)]/255;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const dx=(sample(x+1,y)-sample(x-1,y))*strength,dy=(sample(x,y+1)-sample(x,y-1))*strength;const inv=1/Math.hypot(dx,dy,1);const i=(y*size+x)*4;img.data[i]=(-dx*inv*.5+.5)*255;img.data[i+1]=(-dy*inv*.5+.5)*255;img.data[i+2]=(inv*.5+.5)*255;img.data[i+3]=255;}
 ctx.putImageData(img,0,0);return c;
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
 private base=new Map<ArchSurfaceKind,Set3>();private cache=new Map<string,THREE.Material>();private aniso:number;private size:number;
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
 constructor(maxAniso:number){this.aniso=Math.min(16,Math.max(1,maxAniso));this.size=Math.min(window.innerWidth,window.innerHeight)<700?512:1024;}
 private tex(canvas:HTMLCanvasElement,color:boolean){const t=new THREE.CanvasTexture(canvas);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=this.aniso;t.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace;return t;}
 private getSet(kind:ArchSurfaceKind):Set3{
  const hit=this.base.get(kind);if(hit)return hit;const size=this.size,u=size/512;
  const ac=document.createElement('canvas');ac.width=ac.height=size;const a=ac.getContext('2d')!;
  const height=new Uint8ClampedArray(size*size);let strength=2;
  // Texture parity with old 3D (ThreeDPreview canvasTexture +
  // materialLibrary): near-white albedo so material.color tints
  // faithfully, LOW per-block tone contrast, thin joints, fine speckle
  // grain — the old Studio patterns used tone 185+-27 on near-black
  // mortar with normalScale 1.15, which read as chunky pixel tiles.
  // Pattern densities are unchanged (brick 16 courses x 4, stone 12
  // courses, wood 8 planks, paving 4x4) because engine/builders set
  // repeat from those counts (SURFACE_TILE_FT true-scale tiles).
  const fillH=(x:number,y:number,w:number,h:number,v:number)=>{
   const x0=Math.max(0,Math.round(x)),x1=Math.min(size,Math.round(x+w));
   const y0=Math.max(0,Math.round(y)),y1=Math.min(size,Math.round(y+h));
   for(let yy=y0;yy<y1;yy++)height.fill(v,yy*size+x0,yy*size+x1);};
  // Sequential PRNG for scatter placement: noise(i,seed,s1) vs
  // noise(i,seed,s2) are correlated and speckle lands on diagonal
  // dotted lines (verified on a baked contact sheet).
  const prng=(seed:number)=>{let a2=(seed*2654435761)>>>0;
   return()=>{a2=(a2+0x6d2b79f5)|0;let t=Math.imul(a2^(a2>>>15),1|a2);
    t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};};
  const speckle=(n:number,seed:number,alpha:number,dark=true)=>{
   const rnd=prng(seed);
   for(let i=0;i<n;i++){const x=rnd()*size,y=rnd()*size;
    const v=dark?70+rnd()*80:215+rnd()*40;
    a.fillStyle=`rgba(${v|0},${v|0},${(v-5)|0},${alpha})`;
    const r=(0.6+rnd()*1.6)*u;a.fillRect(x,y,r,r);}};
  a.fillStyle='#EFEAE0';a.fillRect(0,0,size,size);height.fill(150);
  if(kind==='wood'){
   // Rich grain like old wood/vwood + library teak: warm plank tones,
   // many dark wavy grain strokes, dark joint + highlight lip.
   const planks=8,ph=size/planks;
   for(let p=0;p<planks;p++){const y0=p*ph;
    const shade=198+Math.round((noise(p,3,41)-.5)*44);
    a.fillStyle=`rgb(${shade},${shade*.93|0},${shade*.84|0})`;a.fillRect(0,y0,size,ph);
    fillH(0,y0,size,ph,168);
    for(let g=0;g<15;g++){const gy=y0+(0.08+noise(p,g,61)*0.84)*ph;
     const cycles=1+Math.floor(noise(p,g,67)*3),phase=noise(p,g,71)*6.28,amp=(1+noise(p,g,73)*2.4)*u;
     const dark=g%4!==0;
     a.strokeStyle=dark?`rgba(58,34,14,${.16+noise(p,g,79)*.26})`:`rgba(255,238,210,${.14+noise(p,g,83)*.14})`;
     a.lineWidth=(0.7+noise(p,g,89)*1.2)*u;a.beginPath();
     for(let x=0;x<=size;x+=16*u){const y=gy+Math.sin(x/size*6.283*cycles+phase)*amp;
      if(x===0)a.moveTo(x,y);else a.lineTo(x,y);}
     a.stroke();}
    if(noise(p,7,97)>.45){const kx=noise(p,9,101)*size,ky=y0+ph*(0.3+noise(p,11,103)*0.4);
     for(let rI=4;rI>0;rI--){a.strokeStyle=`rgba(52,30,12,${.34-rI*.05})`;a.lineWidth=1.1*u;
      a.beginPath();a.ellipse(kx,ky,rI*3.2*u,rI*1.7*u,0,0,6.283);a.stroke();}}
    a.fillStyle='rgba(255,240,214,.30)';a.fillRect(0,y0+2*u,size,2*u);
    a.fillStyle='rgba(38,22,9,.78)';a.fillRect(0,y0,size,2.6*u);fillH(0,y0,size,2.6*u,60);}
   speckle(Math.round(900*u*u),5,.05);strength=2.2;
  }else if(kind==='brick'||kind==='stone'||kind==='paving'){
   // Coursed blocks: brick fine courses w/ pale mortar (whitewash reads
   // white, red reads red — tint does the work), stone long ashlar
   // slabs w/ soft mid mortar, paving large slabs. Seamless partitions.
   const rows=kind==='brick'?16:kind==='stone'?12:4,rowH=size/rows;
   a.fillStyle=kind==='brick'?'#D9D2C2':kind==='stone'?'#8B8478':'#9A968C';
   a.fillRect(0,0,size,size);height.fill(72);
   // ~6 blocks/row: 10-14in ashlar blocks on 6in courses (old ashlar
   // 86x42px on a 6ft tile), not long brick-like strips.
   const stoneParts=[[.18,.15,.20,.14,.17,.16],[.15,.19,.14,.18,.16,.18],[.20,.14,.17,.15,.19,.15],[.16,.17,.15,.20,.14,.18]];
   for(let row=0;row<rows;row++){const y=row*rowH;
    const widths=kind==='brick'?[.25,.25,.25,.25]
     :kind==='paving'?[.25,.25,.25,.25]:stoneParts[row%stoneParts.length];
    let x=kind==='paving'?0:(row%2?-.5:0)*(kind==='stone'?size*.09:size*.125);
    for(let col=0;col<widths.length+1;col++){
     const w=widths[col%widths.length]*size;
     const vary=kind==='brick'?34:kind==='stone'?28:22;
     let tone=(kind==='brick'?216:kind==='stone'?212:222)+Math.round((noise(row,col,97)-.5)*vary);
     if(kind==='brick'&&noise(row,col,107)>.9)tone-=34; // occasional burnt brick
     const warm=kind==='paving'?0.985:0.965;
     for(const dx of[0,-size,size]){const bx=x+dx;if(bx+w<0||bx>size)continue;
      const grad=a.createLinearGradient(bx,y,bx,y+rowH);
      grad.addColorStop(0,`rgb(${Math.min(248,tone+13)},${Math.min(246,(tone+13)*warm)|0},${Math.min(242,(tone+13)*warm*warm)|0})`);
      grad.addColorStop(.55,`rgb(${tone},${tone*warm|0},${tone*warm*warm|0})`);
      grad.addColorStop(1,`rgb(${tone-16},${(tone-16)*warm|0},${(tone-16)*warm*warm|0})`);
      a.fillStyle=grad;
      const inset=(kind==='brick'?1.3:1.8)*u;
      a.fillRect(bx+inset,y+inset,Math.max(2,w-inset*2),Math.max(2,rowH-inset*2));
      a.fillStyle='rgba(255,252,244,.34)';a.fillRect(bx+inset,y+inset,Math.max(2,w-inset*2),2*u);
      a.fillStyle='rgba(24,20,14,.20)';a.fillRect(bx+inset,y+rowH-inset-2.2*u,Math.max(2,w-inset*2),2.2*u);
      fillH(bx+inset,y+inset,w-inset*2,rowH-inset*2,168+((tone-200)>>2));}
     x+=w;}}
   speckle(Math.round((kind==='paving'?1600:2200)*u*u),kind==='brick'?13:17,.055);
   speckle(Math.round(700*u*u),19,.05,false);
   strength=kind==='stone'?2.6:2.2;
  }else if(kind==='glass'){
   for(let y=0;y<size;y++)for(let x=0;x<size;x++)height[y*size+x]=128+Math.sin(x/size*Math.PI*4)*Math.cos(y/size*Math.PI*2)*16;
   strength=.25;
  }else if(kind==='metal'){
   // Fine horizontal brushing, low contrast.
   for(let y=0;y<size;y++){const v=225+Math.round((noise(0,y>>1,53)-.5)*26);
    a.fillStyle=`rgb(${v},${v},${v-3})`;a.fillRect(0,y,size,1);
    height.fill(140+Math.round((noise(0,y>>1,59)-.5)*36),y*size,(y+1)*size);}
   strength=.5;
  }else{
   // stucco (plaster/cement AND marble/granite via engine mapping) and
   // concrete: smooth low-contrast field, soft blotches, faint marble
   // veining (reads as veins on grey marble, as trowel wisps on
   // plaster), fine speckle. Old marble: veins alpha ~.28 on smooth
   // field, roughness .35; old plaster: speckle only.
   const img=a.getImageData(0,0,size,size);
   for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const v=noise(x>>3,y>>3,7)*.55+noise(x>>5,y>>5,19)*.45;
    const i=(y*size+x)*4,lum=(kind==='concrete'?222:238)+(v-.5)*(kind==='concrete'?20:13);
    img.data[i]=lum;img.data[i+1]=lum-2;img.data[i+2]=lum-7;img.data[i+3]=255;
    height[y*size+x]=150+(v-.5)*36;}
   a.putImageData(img,0,0);
   {const rnd=prng(113);
   for(let i=0;i<18;i++){const cx=rnd()*size,cy=rnd()*size;
    const rx=(40+rnd()*110)*u,ry=rx*(0.35+rnd()*0.5);
    a.fillStyle=i%2?`rgba(255,255,252,${.03+rnd()*.04})`:`rgba(120,118,110,${.025+rnd()*.035})`;
    const rot=rnd()*3.14;
    for(const dx of[-size,0,size])for(const dy of[-size,0,size]){
     a.beginPath();a.ellipse(cx+dx,cy+dy,rx,ry,rot,0,6.283);a.fill();}}}
   if(kind==='stucco'){
    const rnd=prng(157);
    for(let i=0;i<7;i++){let x=rnd()*size,y=rnd()*size;
     let ang=rnd()*6.283;const pts:[number,number][]=[];
     for(let sIdx=0;sIdx<18;sIdx++){pts.push([x,y]);ang+=(rnd()-.5)*.85;
      x+=Math.cos(ang)*(14+rnd()*22)*u;y+=Math.sin(ang)*(14+rnd()*22)*u;}
     a.strokeStyle=`rgba(105,112,122,${.06+rnd()*.07})`;
     a.lineWidth=(0.7+rnd()*1.1)*u;
     for(const dx of[-size,0,size])for(const dy of[-size,0,size]){
      a.beginPath();pts.forEach(([px,py],pi)=>{if(pi===0)a.moveTo(px+dx,py+dy);else a.lineTo(px+dx,py+dy);});a.stroke();}}}
   if(kind==='concrete'){
    // Faint formwork joints (old fair-face concrete, tile 12ft).
    a.strokeStyle='rgba(80,78,72,.22)';a.lineWidth=1.6*u;a.beginPath();
    a.moveTo(0,size/2);a.lineTo(size,size/2);a.moveTo(size/2,0);a.lineTo(size/2,size);a.stroke();
    fillH(0,size/2-1,size,2,105);fillH(size/2-1,0,2,size,105);}
   speckle(Math.round(4200*u*u),43,.06);speckle(Math.round(1400*u*u),47,.05,false);
   strength=kind==='concrete'?1.2:.9;
  }
  // Roughness derived from height like old derivedMaps: joints/grain
  // (low height) read rougher, polished fields smoother. Flat before.
  const rc=document.createElement('canvas');rc.width=rc.height=size;const r=rc.getContext('2d')!;
  const rImg=r.createImageData(size,size);
  const roughBase=kind==='glass'?18:kind==='metal'?95:225;
  for(let i=0;i<size*size;i++){
   const rough=Math.max(40,Math.min(255,roughBase+(150-height[i])*.55));
   const o=i*4;rImg.data[o]=rImg.data[o+1]=rImg.data[o+2]=rough;rImg.data[o+3]=255;}
  r.putImageData(rImg,0,0);
  const set={map:this.tex(ac,true),normalMap:this.tex(normalCanvas(height,size,strength),false),roughnessMap:this.tex(rc,false)};
  this.base.set(kind,set);return set;
 }
 getMaterial(kind:ArchSurfaceKind,hex:string,opts?:{repeatX?:number;repeatY?:number;clay?:boolean;roughness?:number;metalness?:number}):THREE.MeshStandardMaterial{
  const clay=!!opts?.clay,rx=Math.max(.25,Math.round((opts?.repeatX??1)*4)/4),ry=Math.max(.25,Math.round((opts?.repeatY??1)*4)/4);
  const key=clay?`clay|${kind==='glass'?'glass':'solid'}`:`${kind}|${(hex||'').toUpperCase()}|${rx}|${ry}|r${opts?.roughness??''}|m${opts?.metalness??''}`;
  const hit=this.cacheGet(key) as THREE.MeshStandardMaterial|undefined;if(hit)return hit;
  let m:THREE.MeshStandardMaterial;
  if(clay)m=new THREE.MeshStandardMaterial({color:kind==='glass'?'#A7B2BE':'#F3F4F6',roughness:kind==='glass'?.12:.88,transparent:kind==='glass',opacity:kind==='glass'?.55:1});
  else if(kind==='glass')m=new THREE.MeshPhysicalMaterial({color:hex||'#223342',transparent:true,opacity:.42,roughness:opts?.roughness??.05,metalness:opts?.metalness??.06,clearcoat:1,clearcoatRoughness:.04,normalMap:this.getSet(kind).normalMap,normalScale:new THREE.Vector2(.08,.08),envMapIntensity:1.1,side:THREE.DoubleSide,depthWrite:false});
  else{const b=this.getSet(kind);const scaled=(t:THREE.CanvasTexture)=>{if(rx===1&&ry===1)return t;const c=t.clone();c.repeat.set(rx,ry);c.needsUpdate=true;return c;};
   // Normal/roughness defaults mirror old MATERIAL_PRESETS (brick
   // .85/.9, stone .8/.85, wood .4/.7, paving .4/.95, plaster .25/.92,
   // concrete .45/.9) instead of the old flat 1.15 relief that made
   // every block read as a chunky pixel tile.
   const nScale=kind==='brick'?.8:kind==='stone'?.75:kind==='wood'?.45:kind==='paving'?.4:kind==='concrete'?.4:kind==='metal'?.25:.3;
   m=new THREE.MeshStandardMaterial({color:hex,map:scaled(b.map),normalMap:scaled(b.normalMap),normalScale:new THREE.Vector2(nScale,nScale),roughnessMap:scaled(b.roughnessMap),roughness:opts?.roughness??(kind==='metal'?.38:kind==='wood'?.68:kind==='paving'?.92:kind==='brick'?.9:kind==='stone'?.87:kind==='concrete'?.9:.93),metalness:opts?.metalness??(kind==='metal'?.72:.02),envMapIntensity:kind==='metal'?.9:.45});}
  // Markers let designKit's auto-batcher recognise Studio materials (and
  // keep LED strips out of batches: their intensity is animated live).
  m.userData.__archPbr=true;
  this.cacheSet(key,m);return m;
 }
 getEmissiveLedMaterial(intensity=2.8,hex?:string){const custom=hex&&/^#[0-9a-f]{6}$/i.test(hex)?hex:'';const glow=custom||'#FFBE6B';const key=`led|${intensity}|${glow.toUpperCase()}`;let m=this.cacheGet(key) as THREE.MeshStandardMaterial|undefined;if(!m){m=new THREE.MeshStandardMaterial({color:custom||'#FFF4D8',emissive:new THREE.Color(glow),emissiveIntensity:intensity,roughness:.25});m.userData.__archPbr=true;m.userData.__archLed=true;this.cacheSet(key,m);}return m;}
 dispose(){const baseTex=new Set<THREE.Texture>();for(const s of this.base.values()){baseTex.add(s.map);baseTex.add(s.normalMap);baseTex.add(s.roughnessMap);}for(const m of this.cache.values()){const s=m as THREE.MeshStandardMaterial;for(const k of['map','normalMap','roughnessMap']as const){const t=s[k];if(t&&!baseTex.has(t))t.dispose();}m.dispose();}baseTex.forEach(t=>t.dispose());this.cache.clear();this.base.clear();this.touched.clear();this.prevTouched.clear();}
}
