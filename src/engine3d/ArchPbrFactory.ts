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
const MAX_CACHED_MATERIALS=256;
export class ArchPbrFactory{
 private base=new Map<ArchSurfaceKind,Set3>();private cache=new Map<string,THREE.Material>();private aniso:number;private size:number;
 // Bounded LRU: Map insertion order = recency (hits re-insert). Evicted
 // materials are disposed; three re-initialises one if a live mesh still
 // references it, so eviction can never blank the scene.
 private cacheGet(key:string){const hit=this.cache.get(key);if(hit){this.cache.delete(key);this.cache.set(key,hit);}return hit;}
 private cacheSet(key:string,m:THREE.Material){this.cache.set(key,m);while(this.cache.size>MAX_CACHED_MATERIALS){const oldest=this.cache.keys().next().value as string;if(oldest===key)break;const ev=this.cache.get(oldest) as THREE.MeshStandardMaterial;this.cache.delete(oldest);for(const k of['map','normalMap','roughnessMap']as const){const t=ev[k];if(t&&![...this.base.values()].some(s=>s.map===t||s.normalMap===t||s.roughnessMap===t))t.dispose();}ev.dispose();}}
 constructor(maxAniso:number){this.aniso=Math.min(8,Math.max(1,maxAniso));this.size=Math.min(window.innerWidth,window.innerHeight)<700?256:512;}
 private tex(canvas:HTMLCanvasElement,color:boolean){const t=new THREE.CanvasTexture(canvas);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=this.aniso;t.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace;return t;}
 private getSet(kind:ArchSurfaceKind):Set3{
  const hit=this.base.get(kind);if(hit)return hit;const size=this.size;
  const ac=document.createElement('canvas');ac.width=ac.height=size;const a=ac.getContext('2d')!;
  const rc=document.createElement('canvas');rc.width=rc.height=size;const r=rc.getContext('2d')!;
  const height=new Uint8ClampedArray(size*size);let strength=2;
  a.fillStyle='#f2f2f0';a.fillRect(0,0,size,size);r.fillStyle='#d0d0d0';r.fillRect(0,0,size,size);
  if(kind==='wood'){const planks=8,ph=size/planks;for(let p=0;p<planks;p++){const y0=p*ph,shade=205+Math.round((noise(p,3,41)-.5)*36);a.fillStyle=`rgb(${shade},${shade*.94|0},${shade*.87|0})`;a.fillRect(0,y0,size,ph);for(let y=y0;y<y0+ph;y++){const f=Math.sin(y*.7+p*2.1)*.5+.5;a.fillStyle=`rgba(65,38,16,${.03+f*.09})`;a.fillRect(0,y,size,1);for(let x=0;x<size;x++)height[y*size+x]=y===y0?35:160+f*45;}a.fillStyle='rgba(42,24,10,.55)';a.fillRect(0,y0,size,2);}strength=2.6;}
  else if(kind==='stone'||kind==='brick'||kind==='paving'){
   a.fillStyle=kind==='brick'?'#cfcac0':'#5a564f';a.fillRect(0,0,size,size);height.fill(45);
   const rows=kind==='paving'?4:kind==='brick'?16:12,rowH=size/rows;
   for(let row=0;row<rows;row++){let x=kind==='brick'?(row%2)*-size/8:0,col=0;while(x<size){const w=kind==='paving'?size/4:kind==='brick'?size/4:70*(size/512)+noise(row,col,73)*110*(size/512);const tone=185+Math.round((noise(row,col,97)-.5)*55);a.fillStyle=`rgb(${tone},${tone*.97|0},${tone*.93|0})`;a.fillRect(x+2,row*rowH+2,Math.max(2,w-3),Math.max(2,rowH-3));for(let y=Math.max(0,row*rowH|0);y<Math.min(size,(row+1)*rowH);y++)for(let xx=Math.max(0,x|0);xx<Math.min(size,x+w);xx++)height[y*size+xx]=185+(noise(xx>>1,y>>1,5)-.5)*30;x+=w;col++;}}
   strength=kind==='stone'?4.2:3.2;
  }else if(kind==='glass'){r.fillStyle='#101010';r.fillRect(0,0,size,size);for(let y=0;y<size;y++)for(let x=0;x<size;x++)height[y*size+x]=128+Math.sin(x/size*Math.PI*4)*Math.cos(y/size*Math.PI*2)*16;strength=.25;}
  else if(kind==='metal'){r.fillStyle='#5c5c5c';r.fillRect(0,0,size,size);for(let y=0;y<size;y++){const v=120+noise(0,y,53)*25;for(let x=0;x<size;x++)height[y*size+x]=v;}strength=.45;}
  else{const img=a.getImageData(0,0,size,size);for(let y=0;y<size;y++)for(let x=0;x<size;x++){const v=noise(x>>2,y>>2,7)*.5+noise(x>>4,y>>4,19)*.5;const i=(y*size+x)*4;const lum=kind==='concrete'?212+(v-.5)*28:236+(v-.5)*18;img.data[i]=img.data[i+1]=img.data[i+2]=lum;img.data[i+3]=255;height[y*size+x]=140+(v-.5)*70;}a.putImageData(img,0,0);
   if(kind==='concrete'){a.strokeStyle='rgba(70,68,64,.38)';a.lineWidth=2;a.beginPath();a.moveTo(0,size/2);a.lineTo(size,size/2);a.moveTo(size/2,0);a.lineTo(size/2,size);a.stroke();}strength=kind==='concrete'?2:1.1;}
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
   m=new THREE.MeshStandardMaterial({color:hex,map:scaled(b.map),normalMap:scaled(b.normalMap),normalScale:new THREE.Vector2(kind==='stone'||kind==='brick'?1.15:kind==='wood'?.85:.45,kind==='stone'||kind==='brick'?1.15:kind==='wood'?.85:.45),roughnessMap:scaled(b.roughnessMap),roughness:opts?.roughness??(kind==='metal'?.34:kind==='wood'?.62:kind==='paving'?.82:.86),metalness:opts?.metalness??(kind==='metal'?.72:.02),envMapIntensity:kind==='metal'?.9:.55});}
  this.cacheSet(key,m);return m;
 }
 getEmissiveLedMaterial(intensity=2.8,hex?:string){const custom=hex&&/^#[0-9a-f]{6}$/i.test(hex)?hex:'';const glow=custom||'#FFBE6B';const key=`led|${intensity}|${glow.toUpperCase()}`;let m=this.cacheGet(key) as THREE.MeshStandardMaterial|undefined;if(!m){m=new THREE.MeshStandardMaterial({color:custom||'#FFF4D8',emissive:new THREE.Color(glow),emissiveIntensity:intensity,roughness:.25});this.cacheSet(key,m);}return m;}
 dispose(){const baseTex=new Set<THREE.Texture>();for(const s of this.base.values()){baseTex.add(s.map);baseTex.add(s.normalMap);baseTex.add(s.roughnessMap);}for(const m of this.cache.values()){const s=m as THREE.MeshStandardMaterial;for(const k of['map','normalMap','roughnessMap']as const){const t=s[k];if(t&&!baseTex.has(t))t.dispose();}m.dispose();}baseTex.forEach(t=>t.dispose());this.cache.clear();this.base.clear();}
}
