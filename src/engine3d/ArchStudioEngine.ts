import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { expandInstancedMeshes } from '../lib/archInstancing';
import { exportGroupToSketchUp } from '../lib/exportSketchUp';
import { downloadWithSaveLink, showExportToast } from '../lib/exportToast';
import { detectDeviceTier, type DeviceTier } from '../lib/deviceTier';
/** Yield so progress UI paints before a heavy synchronous export step. */
const yieldUi=()=>new Promise<void>(r=>window.setTimeout(r,30));
const withTimeout=<T,>(p:Promise<T>,ms:number,label:string)=>Promise.race([p,new Promise<T>((_,rej)=>window.setTimeout(()=>rej(new Error(`${label} timed out after ${Math.round(ms/1000)}s — try again, or export OBJ instead`)),ms))]);
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { cutIntervalOnSide, elementInCutZone, footprintPolygon, innerPolygonEdges, parapetPolygon, slabGoverningFloor, slabPolygon, type ElevationModel, type ParapetStyle, type PlanPoint, type WallFinish } from '../lib/elevation';
import { ELEMENT_CATEGORY_BY_KIND, type FacadeElement, type FacadeSide, clampRecessDepthInches, getDefaultRecessDepthInches, isBalconyWallCutKind, isCompoundElementKind, supportsRecessKind } from '../lib/elements';
import { arrayCopies } from '../lib/dynamicProps';
import { buildParityOverlay } from './designParity';
import { elementDepthFt } from '../lib/elementSchema';
import { createFenestraPane, fenestraSeed, updateFenestraShared } from '../lib/archFenestra';
import { ArchPbrFactory, SHARED_ENGINE_GEOS, TOUCH_TIER, UNIT_BEVEL_BOX, UNIT_CYLINDER, UNIT_CYLINDER_LO, UNIT_SHARP_BOX, UNIT_SPHERE, UNIT_SPHERE_LO, type ArchSurfaceKind } from './ArchPbrFactory';
import { buildParapetBayRun, elBox, flushDesignBatch, getDesignBatchStats, type DesignKit } from './designKit';
import { buildOpeningDesign } from './designOpenings';
import { buildSurfaceDesign } from './designSurfaces';
import { buildExtraDesign } from './designExtras';
import { readStoredPremium, withPremiumRenderOverride } from '../lib/premiumLook';
import { buildPremiumTrim } from './designPremium';
import { ArchAoComposer } from '../lib/archAoComposer';
import { createArchHdriEquirectTexture } from '../lib/archHdriEnvironment';
import { buildAgavePlant, buildFountainGrass, buildNeemTree, buildPalmTree, buildShrubPlant, buildTropicalPlant } from '../lib/archPlants3d';
import { resolveParapet7, shadeHex, type ParapetColors } from '../lib/parapetDesigns';
import { effectiveTileFt, getLibraryMaterial, getMaterialCanvas, getMaterialPbrCanvases, type FloorMaterialAssignment } from '../lib/materialLibrary';
const IN=1/12;
/** Projecting kinds sit proud of the wall — cutting a hole behind them
 * leaves an interior void visible through their side glass. */
const NON_CUT_KINDS=new Set(['box-bay-window','square-bay-window','oriel-window','corner-l-window','corner-window-wrap','skylight-window']);
/** Balconies whose opening is cut into the wall (back wall added engine-side). */
const CUT_BALCONY_KINDS={has:(kind:string)=>isBalconyWallCutKind(kind as never)}; // v17.91 40/42 balconies cut (was 7)
/** See-through screens overlay balconies/windows by design (2D slats in
 *  front of the slider) — never cut them away where they overlap. */
const OVERLAY_SCREEN_KINDS=new Set(['wood-slat-slit-screen','timber-oculus-slat-screen','jaali-screen','diamond-jaali-panel','sandstone-jaali-panel','brick-jaali-panel','leaf-jaali-screen','geometric-laser-screen','perforated-metal-screen','metal-mesh-panel','timber-louver-shutters','voronoi-cnc-jali']);
function isWallCutKind(el:FacadeElement):boolean{
 if(NON_CUT_KINDS.has(el.kind))return false;
 const cat=ELEMENT_CATEGORY_BY_KIND[el.kind];
 return cat==='windows'||cat==='doors'||CUT_BALCONY_KINDS.has(el.kind);
}
type HoleShape='rect'|'arch'|'circle'|'capsule';
function holeShapeOf(el:FacadeElement):HoleShape{
 if(el.kind==='pill-arch-stone-window')return 'capsule';
 if(el.kind==='round-window'||el.style==='circular')return 'circle';
 if(el.kind==='arched-window'||el.kind==='arched-top-door'||el.kind==='arched-double-door'||el.style==='arch'||el.style==='arched')return 'arch';
 return 'rect';
}
interface Pt{x:number;y:number}
interface Rect{x0:number;y0:number;x1:number;y1:number}
/** Element silhouette outline (feet). Arch top is an ellipse arc
 * (rx=w/2, ry=archH) so wide/short arches never overshoot their box. */
function shapeOutline(shape:HoleShape,r:Rect):Pt[]{
 const w=r.x1-r.x0,h=r.y1-r.y0,cx=(r.x0+r.x1)/2,cy=(r.y0+r.y1)/2,pts:Pt[]=[];
 if(shape==='circle'){const rad=Math.min(w,h)/2;for(let i=0;i<40;i++){const a=i/40*Math.PI*2;pts.push({x:cx+Math.cos(a)*rad,y:cy+Math.sin(a)*rad});}return pts;}
 if(shape==='capsule'){
  if(w<=h){const rad=w/2;for(let i=0;i<=14;i++){const a=Math.PI+i/14*Math.PI;pts.push({x:cx+Math.cos(a)*rad,y:r.y0+rad+Math.sin(a)*rad});}
   for(let i=0;i<=14;i++){const a=i/14*Math.PI;pts.push({x:cx+Math.cos(a)*rad,y:r.y1-rad+Math.sin(a)*rad});}}
  else{const rad=h/2;for(let i=0;i<=14;i++){const a=-Math.PI/2+i/14*Math.PI;pts.push({x:r.x1-rad+Math.cos(a)*rad,y:cy+Math.sin(a)*rad});}
   for(let i=0;i<=14;i++){const a=Math.PI/2+i/14*Math.PI;pts.push({x:r.x0+rad+Math.cos(a)*rad,y:cy+Math.sin(a)*rad});}}
  return pts;}
 if(shape==='arch'){const ry=Math.min(w/2,h*.45),spring=r.y1-ry;
  pts.push({x:r.x0,y:r.y0},{x:r.x1,y:r.y0},{x:r.x1,y:spring});
  for(let i=1;i<24;i++){const a=i/24*Math.PI;pts.push({x:cx+Math.cos(a)*w/2,y:spring+Math.sin(a)*ry});}
  pts.push({x:r.x0,y:spring});return pts;}
 return[{x:r.x0,y:r.y0},{x:r.x1,y:r.y0},{x:r.x1,y:r.y1},{x:r.x0,y:r.y1}];
}
/** Sutherland-Hodgman clip of a polygon to a rect (per-floor hole split). */
function clipPolyToRect(poly:Pt[],c:Rect):Pt[]{
 let out=poly;
 const clip=(inside:(p:Pt)=>boolean,inter:(a:Pt,b:Pt)=>Pt)=>{
  const inp=out;out=[];if(!inp.length)return;
  let prev=inp[inp.length-1],prevIn=inside(prev);
  for(const cur of inp){const curIn=inside(cur);
   if(curIn){if(!prevIn)out.push(inter(prev,cur));out.push(cur);}
   else if(prevIn)out.push(inter(prev,cur));
   prev=cur;prevIn=curIn;}};
 const lerpX=(a:Pt,b:Pt,x:number)=>({x,y:a.y+(b.y-a.y)*((x-a.x)/((b.x-a.x)||1e-9))});
 const lerpY=(a:Pt,b:Pt,y:number)=>({x:a.x+(b.x-a.x)*((y-a.y)/((b.y-a.y)||1e-9)),y});
 clip(p=>p.x>=c.x0,(a,b)=>lerpX(a,b,c.x0));clip(p=>p.x<=c.x1,(a,b)=>lerpX(a,b,c.x1));
 clip(p=>p.y>=c.y0,(a,b)=>lerpY(a,b,c.y0));clip(p=>p.y<=c.y1,(a,b)=>lerpY(a,b,c.y1));
 return out;
}
/** True union outline(s) of overlapping rects — never a bounding box, so
 * piers between partly-overlapping openings are not cut away. Rects that
 * only touch at a point / do not overlap stay separate holes. */
export function rectUnionLoops(rects:Rect[]):Pt[][]{
 // Union-find grouping: a bridging rect merges both groups it overlaps,
 // regardless of arrival order (A,C,B used to leave overlapping loops).
 const parent=rects.map((_,i)=>i);
 const find=(i:number):number=>parent[i]===i?i:(parent[i]=find(parent[i]));
 for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){
  const a=rects[i],b=rects[j];
  const ox=Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0),oy=Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0);
  if(ox>1e-6&&oy>1e-6)parent[find(i)]=find(j);}
 const byRoot=new Map<number,Rect[]>();
 rects.forEach((r,i)=>{const root=find(i);if(!byRoot.has(root))byRoot.set(root,[]);byRoot.get(root)!.push(r);});
 const groups=[...byRoot.values()];
 const loops:Pt[][]=[];
 for(const gr of groups){
  if(gr.length===1){loops.push(shapeOutline('rect',gr[0]));continue;}
  const xs=[...new Set(gr.flatMap(r=>[r.x0,r.x1]))].sort((a,b)=>a-b);
  const ys=[...new Set(gr.flatMap(r=>[r.y0,r.y1]))].sort((a,b)=>a-b);
  const covered=(i:number,j:number)=>{const mx=(xs[i]+xs[i+1])/2,my=(ys[j]+ys[j+1])/2;
   return gr.some(r=>mx>r.x0&&mx<r.x1&&my>r.y0&&my<r.y1);};
  type Edge={a:Pt;b:Pt;used:boolean};const edges:Edge[]=[];
  const add=(ax:number,ay:number,bx:number,by:number)=>edges.push({a:{x:ax,y:ay},b:{x:bx,y:by},used:false});
  for(let i=0;i<xs.length-1;i++)for(let j=0;j<ys.length-1;j++){if(!covered(i,j))continue;
   if(j===0||!covered(i,j-1))add(xs[i],ys[j],xs[i+1],ys[j]);
   if(j===ys.length-2||!covered(i,j+1))add(xs[i+1],ys[j+1],xs[i],ys[j+1]);
   if(i===0||!covered(i-1,j))add(xs[i],ys[j+1],xs[i],ys[j]);
   if(i===xs.length-2||!covered(i+1,j))add(xs[i+1],ys[j],xs[i+1],ys[j+1]);}
  const key=(p:Pt)=>`${p.x.toFixed(4)},${p.y.toFixed(4)}`;
  for(const e0 of edges){if(e0.used)continue;const loop:Pt[]=[];let e:Edge|undefined=e0;
   while(e&&!e.used){e.used=true;loop.push(e.a);
    const nxt=edges.filter(c=>!c.used&&key(c.a)===key(e!.b));
    if(!nxt.length)break;
    const dx=e.b.x-e.a.x,dy=e.b.y-e.a.y;
    nxt.sort((p,q)=>{const cross=(c:Edge)=>(dx*(c.b.y-c.a.y)-dy*(c.b.x-c.a.x));
     return cross(q)-cross(p);});
    e=nxt[0];}
   if(loop.length>=4)loops.push(loop);}
 }
 return loops;
}
/** True union outline(s) of overlapping simple polygons (arch/circle/
 * capsule/rect mixes). Earcut fills overlapping or duplicate holes in, so
 * any overlapping cluster is unioned first: split every edge at crossings,
 * keep sub-edges with union interior on the left and exterior on the right
 * (duplicates dedupe, contained holes vanish, partial overlaps merge with
 * no filled patch over the glass), then trace the boundary loops. */
export function polyUnionLoops(input:Pt[][]):Pt[][]{
 const area=(poly:Pt[])=>{let a=0;for(let i=0;i<poly.length;i++){const q=poly[(i+1)%poly.length];a+=poly[i].x*q.y-q.x*poly[i].y;}return a/2;};
 const norm=(poly:Pt[])=>{const q=poly.filter((v,i)=>i===0||Math.hypot(v.x-poly[i-1].x,v.y-poly[i-1].y)>1e-7);
  if(q.length>1&&Math.hypot(q[0].x-q[q.length-1].x,q[0].y-q[q.length-1].y)<=1e-7)q.pop();
  return area(q)<0?q.reverse():q;};
 const polys=input.map(norm).filter(poly=>poly.length>=3&&Math.abs(area(poly))>1e-9);
 if(polys.length<=1)return polys;
 const pointIn=(pt:Pt,poly:Pt[])=>{let inside=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];
   const cross=(pt.x-a.x)*(b.y-a.y)-(pt.y-a.y)*(b.x-a.x);
   if(Math.abs(cross)<1e-9&&(pt.x-a.x)*(pt.x-b.x)+(pt.y-a.y)*(pt.y-b.y)<=1e-9)return true;
   if((a.y>pt.y)!==(b.y>pt.y)&&pt.x<a.x+(pt.y-a.y)/(b.y-a.y)*(b.x-a.x))inside=!inside;}
  return inside;};
 // Split parameters where segment c-d crosses / collinearly overlaps a-b.
 const splitTs=(a:Pt,b:Pt,c:Pt,d:Pt):number[]=>{
  const rx=b.x-a.x,ry=b.y-a.y,sx=d.x-c.x,sy=d.y-c.y,den=rx*sy-ry*sx,qx=c.x-a.x,qy=c.y-a.y;
  if(Math.abs(den)<1e-12){
   if(Math.abs(qx*ry-qy*rx)>1e-9)return[];
   const rr=rx*rx+ry*ry;if(rr<1e-18)return[];
   const t0=(qx*rx+qy*ry)/rr,t1=t0+(sx*rx+sy*ry)/rr;
   const lo=Math.max(0,Math.min(t0,t1)),hi=Math.min(1,Math.max(t0,t1));
   return hi<lo-1e-9?[]:[lo,hi].filter(t=>t>1e-9&&t<1-1e-9);}
  const t=(qx*sy-qy*sx)/den,u=(qx*ry-qy*rx)/den;
  return t<-1e-9||t>1+1e-9||u<-1e-9||u>1+1e-9?[]:[Math.max(0,Math.min(1,t))];};
 interface Seg{a:Pt;b:Pt;pi:number;splits:number[]}
 const segs:Seg[]=[];
 polys.forEach((poly,pi)=>{for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];
  if(Math.hypot(b.x-a.x,b.y-a.y)>=1e-9)segs.push({a,b,pi,splits:[0,1]});}});
 for(let i=0;i<segs.length;i++)for(let j=i+1;j<segs.length;j++){
  if(segs[i].pi===segs[j].pi)continue;
  segs[i].splits.push(...splitTs(segs[i].a,segs[i].b,segs[j].a,segs[j].b));
  segs[j].splits.push(...splitTs(segs[j].a,segs[j].b,segs[i].a,segs[i].b));}
 const key=(pt:Pt)=>`${Math.round(pt.x*1e5)},${Math.round(pt.y*1e5)}`;
 interface Edge{a:Pt;b:Pt;used:boolean}
 const edgeMap=new Map<string,Edge>();
 for(const seg of segs){
  const ts=[...new Set(seg.splits.map(t=>Math.round(t*1e9)/1e9))].sort((a,b)=>a-b);
  for(let k=0;k<ts.length-1;k++){
   const a={x:seg.a.x+(seg.b.x-seg.a.x)*ts[k],y:seg.a.y+(seg.b.y-seg.a.y)*ts[k]};
   const b={x:seg.a.x+(seg.b.x-seg.a.x)*ts[k+1],y:seg.a.y+(seg.b.y-seg.a.y)*ts[k+1]};
   const len=Math.hypot(b.x-a.x,b.y-a.y);if(len<1e-7)continue;
   const mx=(a.x+b.x)/2,my=(a.y+b.y)/2,nx=-(b.y-a.y)/len,ny=(b.x-a.x)/len,off=1e-5;
   const leftIn=polys.some(poly=>pointIn({x:mx+nx*off,y:my+ny*off},poly));
   const rightIn=polys.some(poly=>pointIn({x:mx-nx*off,y:my-ny*off},poly));
   if(!leftIn||rightIn)continue;
   const ek=key(a)+'>'+key(b);
   if(!edgeMap.has(ek))edgeMap.set(ek,{a,b,used:false});}}
 const edges=[...edgeMap.values()],byStart=new Map<string,Edge[]>();
 for(const e of edges){const k=key(e.a);if(!byStart.has(k))byStart.set(k,[]);byStart.get(k)!.push(e);}
 const loops:Pt[][]=[];
 for(const e0 of edges){
  if(e0.used)continue;
  const loop:Pt[]=[];let e:Edge|undefined=e0,guard=0;
  while(e&&!e.used&&guard++<10000){
   e.used=true;loop.push(e.a);
   const cands:Edge[]=(byStart.get(key(e.b))??[]).filter(c=>!c.used);
   if(!cands.length)break;
   if(cands.length===1){e=cands[0];continue;}
   // Keep the union face on the left: next edge clockwise from reverse.
   const rev=Math.atan2(e.a.y-e.b.y,e.a.x-e.b.x);let best=cands[0],bestScore=Infinity;
   for(const c of cands){const ang=Math.atan2(c.b.y-c.a.y,c.b.x-c.a.x);
    let cw=rev-ang;while(cw<=0)cw+=Math.PI*2;while(cw>Math.PI*2)cw-=Math.PI*2;
    if(cw<bestScore){bestScore=cw;best=c;}}
   e=best;}
  if(loop.length>=3&&Math.abs(area(loop))>1e-7)loops.push(loop);}
 return loops;
}
export type ViewportCameraPreset='hero'|'street'|'front'|'aerial'|'ortho'|'corner'|'gate'|'detail';
/** Studio 3D Pro (v17.78): unified best-of-both engine options. */
export interface ArchEngineOptions{unifiedPro?:boolean;premiumOn?:boolean;depthOn?:boolean;greeneryOn?:boolean}
export type ViewportRenderStyle='photoreal'|'clay';
export interface ArchSceneInput{model:ElevationModel;elements:readonly FacadeElement[];floorColors:Record<number,string>;floorFinishes?:Record<number,WallFinish>;floorMaterials?:Record<number,FloorMaterialAssignment>;parapetStyle?:ParapetStyle;parapetColors?:ParapetColors;sideWidthsFeet?:Record<FacadeSide,number>;cornerSide?:'left'|'right'}
export interface ArchLightingState{timeOfDay:number;sunAzimuthDeg:number;sunElevationDeg:number|null;sunIntensity:number;style:ViewportRenderStyle;bloomEnabled:boolean;twoPointPerspective:boolean;aoEnabled?:boolean;handRendered?:boolean}
/** California-clear solar curve (v17.61): sunrise 6:20, solar noon ~13:00,
 * sunset 19:40, peak elevation 57deg. Azimuth tracks the clock so 2:30 PM
 * reads as afternoon (sun swung west, raking light), not noon. */
export const sunElevationForHour=(h:number)=>Math.max(-6,Math.min(57,57*Math.sin(Math.PI*(h-6.33)/13.34)));
export const sunAzimuthForHour=(h:number)=>Math.max(-95,Math.min(95,(h-13)*13-5));
/** Dynamic-quality report for the viewport (bloom honesty / heavy badge). */
export interface ArchQualityInfo{tier:number;meshCount:number;casterCount:number;bloomTierOk:boolean;small:boolean;deviceTier?:DeviceTier}
/** Feet covered by ONE texture tile per surface kind — old-3D parity
 * (ThreeDPreview MATERIAL_PRESETS scaleFt, adjusted for the Studio factory
 * pattern density: brick tile has 16 courses/4 bricks, stone 12 courses,
 * wood 8 planks, paving 4 slabs — so brick 4.25ft tile = 3.2in course /
 * 12.75in brick, stone 6ft = 6in course, wood 5.5ft = 8.25in plank,
 * paving 8ft = 2ft slabs, matching old course/plank/slab sizes). */
const SURFACE_TILE_FT:Record<ArchSurfaceKind,number>={stucco:6,concrete:12,wood:5.5,stone:6,brick:4.25,paving:8,metal:4,glass:8};
/** Wall finish -> Studio surface kind + tile size + roughness, mirroring
 * old finishTextureKind/finishRoughness (marble/granite polished smooth,
 * kota large slabs, cement plaster — not ashlar blocks / concrete joints). */
function finishSurface(f?:WallFinish):{kind:ArchSurfaceKind;tileFt:number;roughness?:number}{
 switch(f){
  case 'wooden-look':case 'hpl-wood':return{kind:'wood',tileFt:SURFACE_TILE_FT.wood,roughness:.65};
  case 'brick':case 'exposed-brick':return{kind:'brick',tileFt:SURFACE_TILE_FT.brick,roughness:.9};
  case 'stone':case 'sandstone':case 'slate':return{kind:'stone',tileFt:6,roughness:.85};
  case 'travertine':return{kind:'stone',tileFt:8,roughness:.7};
  case 'kota-stone':return{kind:'paving',tileFt:8,roughness:.6};
  case 'marble':return{kind:'stucco',tileFt:8,roughness:.35};
  case 'granite':return{kind:'stucco',tileFt:6,roughness:.4};
  case 'fluted':return{kind:'wood',tileFt:1.25,roughness:.75};
  case 'cement':return{kind:'stucco',tileFt:6,roughness:.95};
  case 'glass':return{kind:'glass',tileFt:8,roughness:.12};
  default:return{kind:'stucco',tileFt:6,roughness:.92};}}
export class ArchStudioEngine{
 private container:HTMLElement;private renderer:THREE.WebGLRenderer;private scene=new THREE.Scene();private skyScene=new THREE.Scene();private sky:Sky;private pmrem:THREE.PMREMGenerator;private envRT:THREE.WebGLRenderTarget|null=null;
 private perspCam:THREE.PerspectiveCamera;private orthoCam:THREE.OrthographicCamera;private activeCam:THREE.PerspectiveCamera|THREE.OrthographicCamera;private controls:OrbitControls;
 private composer:EffectComposer;private renderPass:RenderPass;private bloomPass:UnrealBloomPass;private outputPass:OutputPass;private fenestraWarm=0;
 private skyDome:THREE.Mesh<THREE.SphereGeometry,THREE.ShaderMaterial>;private sunLight:THREE.DirectionalLight;private hemiLight:THREE.HemisphereLight;private buildingGroup=new THREE.Group();private contextGroup=new THREE.Group();private zones:Record<string,THREE.Group>={};private rimLight:THREE.DirectionalLight|null=null;private washMats:THREE.MeshBasicMaterial[]=[];private pmremDirtyAt=0;private triCount=0;private transparentCount=0;private ledMaterials:THREE.MeshStandardMaterial[]=[];
 private pbr:ArchPbrFactory;private dims={W:30,H:32,D:26,rearW:30};private sideDims={left:26,right:26,rear:30};private cornerSide:'left'|'right'='left';private qualityTier=0;private meshCount=0;private casterCount=0;private lastPresetMul=1.12;private framedDist=0;private viewShiftFrac=1;private shadowDirty=true;onQualityChange:((q:ArchQualityInfo)=>void)|null=null;private lightState:ArchLightingState={timeOfDay:14.5,sunAzimuthDeg:15,sunElevationDeg:null,sunIntensity:1,style:'photoreal',bloomEnabled:true,twoPointPerspective:true};
 private envIntensity=.04;private unifiedPro=false;private premiumOn=true;private depthOn=true;private greeneryOn=true;private aoComposer:ArchAoComposer|null=null;private hdriTex:THREE.DataTexture|null=null;private sunDirWorld=new THREE.Vector3(0,1,0);private libraryWallMats=new Map<string,THREE.MeshStandardMaterial>();private lastInput:ArchSceneInput|null=null;private lastPmrem=0;private pmremDirty=true;private flyAnim:{sp:THREE.Vector3;ep:THREE.Vector3;st:THREE.Vector3;et:THREE.Vector3;t0:number;dur:number}|null=null;private raf=0;private disposed=false;private small:boolean;private deviceTier:DeviceTier;private needsFrame=true;private perfScale=1;private slowFrames=0;private fastFrames=0;private lastFrameAt=0;
 constructor(container:HTMLElement,options:ArchEngineOptions={}){
  this.container=container;this.unifiedPro=!!options.unifiedPro;this.premiumOn=options.premiumOn!==false;this.depthOn=options.depthOn!==false;this.greeneryOn=options.greeneryOn!==false;this.deviceTier=detectDeviceTier();this.small=this.deviceTier==='phone';
  const w=Math.max(2,container.clientWidth),h=Math.max(2,container.clientHeight);
  this.renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:this.deviceTier==='desktop'});
  this.renderer.setPixelRatio(this.dprCap());this.renderer.setSize(w,h,false);
  this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFShadowMap; /* r187: PCFSoft deprecated (warning) */ this.renderer.shadowMap.autoUpdate=false;this.renderer.shadowMap.needsUpdate=true;this.renderer.localClippingEnabled=true;this.renderer.toneMapping=THREE.NeutralToneMapping; /* v17.82: AgX greyed cream/muted reds vs 2D; Neutral preserves hue */ this.renderer.toneMappingExposure=this.unifiedPro?1.16:1.05;this.renderer.outputColorSpace=THREE.SRGBColorSpace;
  Object.assign(this.renderer.domElement.style,{width:'100%',height:'100%',display:'block',touchAction:'none'});container.appendChild(this.renderer.domElement);
  this.pbr=new ArchPbrFactory(this.renderer.capabilities.getMaxAnisotropy(),this.deviceTier);
  this.scene.fog=null; // v17.61: no fog, ever (Zeeshan)
  this.sky=new Sky();this.sky.scale.setScalar(1200);this.sky.visible=false;this.scene.add(this.sky);
  // Saturated gradient dome (old-3D look); Preetham Sky kept only as PMREM probe.
  // v17.90 softer California sky + cheap procedural cloud wisps
  // (direction-noise bands, no texture, no fog).
  this.skyDome=new THREE.Mesh(new THREE.SphereGeometry(900,32,16),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,
   uniforms:{top:{value:new THREE.Color('#3A86D6')},mid:{value:new THREE.Color('#86C2F2')},bot:{value:new THREE.Color('#DFF2FF')},uCloud:{value:1}},
   vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
   fragmentShader:'uniform vec3 top;uniform vec3 mid;uniform vec3 bot;uniform float uCloud;varying vec3 vP;void main(){vec3 d=normalize(vP);float h=d.y;vec3 c=h>0.16?mix(mid,top,smoothstep(0.16,0.62,h)):mix(bot,mid,smoothstep(-0.06,0.16,h));float w=sin(d.x*7.0+d.z*3.0+sin(d.z*11.0)*1.4)*sin(d.z*5.0-d.x*2.0+sin(d.x*9.0)*1.2);float cl=smoothstep(0.55,0.95,w)*smoothstep(0.05,0.28,h)*(1.0-smoothstep(0.55,0.9,h));c=mix(c,vec3(0.98,0.99,1.0),cl*0.16*uCloud);gl_FragColor=vec4(c,1.0);}'}));
  this.scene.add(this.skyDome);
  const probe=new Sky();probe.scale.setScalar(100);this.skyScene.add(probe);this.sky.userData.probeSky=probe;
  this.pmrem=new THREE.PMREMGenerator(this.renderer);this.pmrem.compileEquirectangularShader();
  this.perspCam=new THREE.PerspectiveCamera(28,w/h,.5,1600);this.orthoCam=new THREE.OrthographicCamera(-25,25,25,-25,.5,1600);this.activeCam=this.perspCam;
  this.controls=new OrbitControls(this.perspCam,this.renderer.domElement);this.controls.enableDamping=true;this.controls.dampingFactor=.075;this.controls.maxPolarAngle=Math.PI*.495;this.controls.minDistance=8;this.controls.maxDistance=240;
  this.controls.addEventListener('start',()=>{this.flyAnim=null;this.needsFrame=true;});this.controls.addEventListener('change',()=>{this.needsFrame=true;});if(this.deviceTier!=='desktop'){this.controls.touches={ONE:THREE.TOUCH.ROTATE,TWO:THREE.TOUCH.DOLLY_PAN};this.controls.rotateSpeed=.9;}
  this.sunLight=new THREE.DirectionalLight('#FFF3E0',3.6);this.sunLight.castShadow=true;const sm=this.deviceTier==='desktop'?2048:1024;this.sunLight.shadow.mapSize.set(sm,sm);this.sunLight.shadow.bias=-.0003;this.sunLight.shadow.normalBias=.014;this.sunLight.shadow.radius=1.15; /* v17.90 tighter contact shadow */this.scene.add(this.sunLight,this.sunLight.target);
  this.hemiLight=new THREE.HemisphereLight('#DCEEFF','#B49B78',.74); /* warm ground bounce lifts shaded side */this.scene.add(this.hemiLight);
  const rim=new THREE.DirectionalLight('#CFE4FA',.3);rim.position.set(-45,28,-40);this.rimLight=rim;this.scene.add(rim);this.contextGroup.name='Context';this.contextGroup.userData.__batchZone='context';
  this.scene.add(this.buildingGroup,this.contextGroup);
  const rt=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,samples:this.deviceTier==='desktop'?4:2});
  this.composer=new EffectComposer(this.renderer,rt);this.renderPass=new RenderPass(this.scene,this.activeCam);
  this.bloomPass=new UnrealBloomPass(new THREE.Vector2(w,h),.12,.35,1.25);
  this.outputPass=new OutputPass();this.composer.addPass(this.renderPass);this.composer.addPass(this.bloomPass);this.composer.addPass(this.outputPass);
  if(this.unifiedPro){try{this.aoComposer=new ArchAoComposer(this.renderer,this.scene,this.activeCam,{halfRes:this.deviceTier!=='desktop',mode:'n8ao',bloom:true,pop:1.52,aoIntensity:2.5,aoRadius:1.32}); /* v17.90 grade/AO up: recess + contact depth */}catch{this.aoComposer=null;}}
  this.applyLighting(this.lightState,true);this.loop();
 }
 setSceneData(input:ArchSceneInput,force=false){
  // Pro: Premium trim geometry requires Premium AND Depth (exports carry
  // the built scene, so GLB/SKP/OBJ respect both switches). Existing
  // Studio 3D keeps its exact prior semantics (override = null).
  if(this.unifiedPro)return withPremiumRenderOverride(this.premiumOn,()=>this.setSceneDataInner(input,force),this.depthOn);
  return this.setSceneDataInner(input,force);
 }
 /** Update Pro switches; rebuilds only when geometry-affecting state flips. */
 setProOptions(next:ArchEngineOptions,rebuildScene=true){
  const rebuild=(next.premiumOn!==undefined&&next.premiumOn!==this.premiumOn)||(next.depthOn!==undefined&&next.depthOn!==this.depthOn)||(next.greeneryOn!==undefined&&next.greeneryOn!==this.greeneryOn);
  if(next.premiumOn!==undefined)this.premiumOn=next.premiumOn;
  if(next.depthOn!==undefined)this.depthOn=next.depthOn;
  if(next.greeneryOn!==undefined)this.greeneryOn=next.greeneryOn;
  if(rebuildScene&&rebuild&&this.lastInput)this.setSceneData(this.lastInput,true);
  this.shadowDirty=true;this.needsFrame=true;
 }
 private setSceneDataInner(input:ArchSceneInput,force=false){
  if(!force&&input===this.lastInput&&this.buildingGroup.children.length)return; // duplicate mount build
  this.lastInput=input;this.clearGroup(this.buildingGroup);this.clearGroup(this.contextGroup);this.ledMaterials.length=0;this.washMats.length=0;
  // v17.86 cross-parent batch zones: one root per facade side + context.
  this.zones={};for(const zn of['front','left','right','rear']){const zg=new THREE.Group();zg.name='Zone_'+zn;zg.userData.__batchZone=zn;this.zones[zn]=zg;this.buildingGroup.add(zg);}
  const{model,elements,floorColors,floorFinishes,floorMaterials}=input;
  const W=Math.max(10,model.plotWidthInches*IN),H=Math.max(12,model.totalHeightInches*IN);
  // Depth from BOTH side widths (max, so neither side's elements float past
  // the rear corner); rear width honoured for the rear wall/elements below;
  // cornerSide drives hero/aerial side + the builders' corner wrap side.
  const sw=input.sideWidthsFeet,pos=(v?:number)=>typeof v==='number'&&Number.isFinite(v)&&v>0?v:undefined;
  const leftW=pos(sw?.left),rightW=pos(sw?.right),rearW=pos(sw?.rear)??W;
  this.cornerSide=input.cornerSide==='right'?'right':'left';
  const sideDepth=Math.max(leftW??0,rightW??0,(this.cornerSide==='right'?rightW:leftW)??0);
  const D=sideDepth>0?Math.min(120,Math.max(8,sideDepth)):Math.max(22,W*.85);
  this.sideDims={left:leftW??D,right:rightW??D,rear:rearW};
  this.dims={W,H,D,rearW};const clay=this.lightState.style==='clay';
  this.buildSite(W,D,clay,input.elements);
  const plinthH=Math.max(.25,model.plinthTopInches*IN),plinthW=Math.max(W,rearW);
  const plinthMat=this.pbr.getMaterial('concrete','#D5CEC0',{repeatX:plinthW/SURFACE_TILE_FT.concrete,repeatY:Math.max(.25,plinthH/SURFACE_TILE_FT.concrete),clay});
  if(model.floors[0]&&model.floors[0].footprintShape!=='rectangle')
   this.polySlab(this.zones.front,plinthMat,footprintPolygon(model.floors[0],D*12),0,plinthH,'PlinthPolygon');
  else this.box(this.zones.front,plinthMat,(W-plinthW)/2,0,0,plinthW,plinthH,D+.15);
  // v17.94: building elements inside a cut void are not built in 3D
  // (2D clips + warns); compound/gate elements live in the open gap.
  const bySide=(side:FacadeSide)=>elements.filter(e=>(e.side??'front')===side&&
   (isCompoundElementKind(e.kind)||!elementInCutZone(e,model.floors,side,W*12,D*12)));
  const front=bySide('front');const wallT=.78;
  // Openings assigned per floor by vertical OVERLAP (not midpoint), so tall
  // staircase glazing / double-height balconies are clipped into every
  // floor they cross instead of being buried behind one floor's wall.
  const cutOpenings=(list:readonly FacadeElement[],fBot:number,fClear:number)=>list.filter(el=>{
   if(!isWallCutKind(el))return false;
   const y0=el.yInches*IN,y1=(el.yInches+el.heightInches)*IN;
   return y1>fBot+.01&&y0<fBot+fClear-.01;});
  for(const floor of model.floors){
   const fLeft=floor.leftInches*IN,fW=floor.widthInches*IN,fBot=floor.floorLevelInches*IN,fClear=floor.clearHeightInches*IN,frontZ=D-floor.frontSetbackInches*IN;
   // Texture scale per FOOT, independent of wall size: perforated-wall UV
   // is feet/12, so repeat 12/tileFt gives one tile per tileFt feet on
   // front, side and rear alike (was fW/12 x fClear/12 — tile size grew/
   // shrank with the building and stretched between floors).
   const fin=finishSurface(floorFinishes?.[floor.index]);
   const wallRepeat=12/fin.tileFt;
   // Material Library assignment wins over the finish surface (exact old-3D
   // texture source); clay overrides both. The same wallMat instance feeds
   // front, side and rear perforated walls below.
   const assignment=floorMaterials?.[floor.index];
   const wallMat=(!clay&&assignment?this.libraryWallMaterial(assignment):null)
    ??this.pbr.getMaterial(fin.kind,floorColors[floor.index]??'#F3EFE6',{repeatX:wallRepeat,repeatY:wallRepeat,roughness:fin.roughness,clay});
   // Reveals/jambs/back panels/fillers: plain tinted stucco (old flatMat),
   // not the wall pattern squeezed into a 0.1ft jamb box.
   const revealMat=this.pbr.getMaterial('stucco',floorColors[floor.index]??'#F3EFE6',{repeatX:1,repeatY:1,roughness:fin.roughness,clay});
   // v17.94 cut trim per side: wall stops at the notch/slant void.
   const trim=(iv:{start:number;end:number}|null,x0:number,w:number,axisFt:number)=>{
    if(!iv)return{x0,w};
    if(iv.start<=1)return{x0:iv.end*IN,w:Math.max(.5,x0+w-iv.end*IN)};
    return{x0,w:Math.max(.5,Math.min(w,iv.start*IN-x0))};};
   const frontTrim=trim(cutIntervalOnSide(floor,'front',W*12,D*12),fLeft,fW,W);
   const leftTrim=trim(cutIntervalOnSide(floor,'left',W*12,D*12),0,Math.max(.5,frontZ-wallT),D);
   const rightTrim=trim(cutIntervalOnSide(floor,'right',W*12,D*12),wallT,Math.max(.5,frontZ-wallT),D);
   this.perforatedWall(this.zones.front,wallMat,frontTrim.x0,fBot,frontZ,frontTrim.w,fClear,wallT,cutOpenings(front,fBot,fClear),0,revealMat);
   // Side/rear walls are perforated in their own local frames (same hole
   // logic), stopping behind the front wall so corner faces never coplanar.
   // Left x runs rear->front, right x front->rear, rear x from viewer's left.
   // Left elevation x runs rear->front: anchor its FRONT corner at the front
   // wall when the left width is shorter than the building depth.
   const leftOff=Math.max(0,D-this.sideDims.left);
   const leftG=new THREE.Group();leftG.rotation.y=-Math.PI/2;leftG.position.set(fLeft+wallT,0,0);
   this.perforatedWall(leftG,wallMat,leftTrim.x0,fBot,wallT,leftTrim.w,fClear,wallT,cutOpenings(bySide('left'),fBot,fClear),leftOff,revealMat);
   this.zones.left.add(leftG);
   const rightG=new THREE.Group();rightG.rotation.y=Math.PI/2;rightG.position.set(fLeft+fW-wallT,0,frontZ);
   this.perforatedWall(rightG,wallMat,rightTrim.x0,fBot,wallT,rightTrim.w,fClear,wallT,cutOpenings(bySide('right'),fBot,fClear),0,revealMat);
   this.zones.right.add(rightG);
   // Rear width honoured: rear wall spans rearW (scaled by this floor's
   // setback proportion), centred on the floor; corner fillers close the
   // gap/overhang against the side walls when rear != front width.
   const rearFloorW=Math.max(2,rearW*(fW/W)),rearLeft=fLeft+(fW-rearFloorW)/2;
   const rearG=new THREE.Group();rearG.rotation.y=Math.PI;rearG.position.set(rearLeft+rearFloorW,0,wallT);
   const rearIv=cutIntervalOnSide(floor,'rear',W*12,D*12);
   const rearScale=rearFloorW/Math.max(1,rearW);
   const rearTrim=rearIv?trim({start:rearIv.start*rearScale,end:rearIv.end*rearScale},wallT,Math.max(.5,rearFloorW-wallT*2),rearFloorW)
    :{x0:wallT,w:Math.max(.5,rearFloorW-wallT*2)};
   this.perforatedWall(rearG,wallMat,rearTrim.x0,fBot,wallT,rearTrim.w,fClear,wallT,cutOpenings(bySide('rear'),fBot,fClear),0,revealMat);
   this.zones.rear.add(rearG);
   // v17.94 L return/back walls or slant diagonal wall (inner polygon
   // edges) — the void itself stays empty, no wall/slab across it.
   if(floor.footprintShape!=='rectangle'){
    const poly=footprintPolygon(floor,D*12);
    for(const e of innerPolygonEdges(poly,floor.leftInches,floor.rightInches,0,D*12-floor.frontSetbackInches))
     this.edgeBox(this.zones.front,wallMat,e.a.x*IN,e.a.z*IN,e.b.x*IN,e.b.z*IN,fBot,fClear,wallT,
      floor.footprintShape==='slant-cut'?'SlantDiagonalWall':'NotchReturnWall');}
   if(Math.abs(rearFloorW-fW)>.1){
    this.box(this.zones.front,revealMat,Math.min(fLeft,rearLeft),fBot,0,Math.abs(rearLeft-fLeft),fClear,wallT);
    this.box(this.zones.front,revealMat,Math.min(fLeft+fW,rearLeft+rearFloorW),fBot,0,Math.abs(rearLeft-fLeft),fClear,wallT);}
   // v17.90 blank-wall dressing, every side incl. front, per floor:
   // panelled fields ONLY in free bays (segmented around this floor's
   // elements — never overlapping a window/balcony/door), slab band
   // segmented the same way, skirting on GF only (was repeated every
   // floor), .12ft relief with a real shadow gap (groove face .05
   // behind panel face — the old .003 offset z-fought), stronger
   // value separation, corner piers so edges read built. No invented
   // openings: 2D=3D element truth untouched.
   const occupiedFor=(side:FacadeSide,yA:number,yB:number)=>{
    const iv:[number,number][]=[];
    for(const el of bySide(side)){
     if(ELEMENT_CATEGORY_BY_KIND[el.kind]==='gates-compound')continue;
     const ey0=el.yInches*IN,ey1=(el.yInches+el.heightInches)*IN;
     if(ey1<yA||ey0>yB)continue;
     let ex0=el.xInches*IN,ex1=(el.xInches+el.widthInches)*IN;
     if(side==='left'){ex0+=leftOff;ex1+=leftOff;}
     if(side==='rear'){const sc=rearFloorW/Math.max(1,rearW);ex0*=sc;ex1*=sc;}
     iv.push([ex0,ex1]);}
    return iv;};
   const freeSegs=(x0:number,width:number,occ:[number,number][],pad:number)=>{
    const sorted=occ.map(([a,b])=>[a-pad,b+pad]as[number,number]).sort((a,b)=>a[0]-b[0]);
    const segs:[number,number][]=[];let cur=x0;
    for(const[a,b]of sorted){if(a>cur)segs.push([cur,Math.min(a,x0+width)]);cur=Math.max(cur,b);}
    if(cur<x0+width)segs.push([cur,x0+width]);
    return segs.filter(([a,b])=>b-a>.4);};
   const dressBlank=(grp:THREE.Group,side:FacadeSide,x0:number,width:number,faceZ:number)=>{
    if(width<5||fClear<6)return;
    const base=floorColors[floor.index]??'#F3EFE6';
    const panelMat=this.pbr.getMaterial('stucco',shadeHex(base,.03),{clay,roughness:fin.roughness});
    const grooveMat=this.pbr.getMaterial('stucco',shadeHex(base,-.38),{clay,roughness:.95});
    const bandMat=this.pbr.getMaterial('concrete','#F2EDE2',{clay});
    const pierMat=this.pbr.getMaterial('stone',shadeHex(base,-.12),{clay,roughness:.85});
    const skirtMat=this.pbr.getMaterial('stone',shadeHex(base,-.45),{clay,roughness:.9});
    const py=fBot+(floor.index===0?.95:.7),ph=fClear-(floor.index===0?1.95:1.7);
    const occPanel=occupiedFor(side,py,py+ph);
    const occW=occPanel.reduce((a,[u,v])=>a+Math.max(0,Math.min(v,x0+width)-Math.max(u,x0)),0);
    if(side!=='front'||(occW>width*.15&&occW<width*.75)) /* blank front: band/piers only, no invented panels */
     for(const[fa,fb]of freeSegs(x0,width,occPanel,.45)){
      if(fb-fa<3)continue;
      const n=Math.max(1,Math.min(6,Math.round((fb-fa)/6.5))),bw=(fb-fa)/n;
      for(let i=0;i<n;i++){
       const bx=fa+i*bw,px=bx+.38,pw=bw-.76;if(pw<1.2)continue;
       this.box(grp,panelMat,px,py,faceZ,pw,ph,.12,true);
       this.box(grp,grooveMat,px,py+ph-.1,faceZ+.12,pw,.1,.035,true);
       this.box(grp,grooveMat,px,py,faceZ+.12,pw,.1,.035,true);
       this.box(grp,grooveMat,px,py,faceZ+.12,.1,ph,.035,true);
       this.box(grp,grooveMat,px+pw-.1,py,faceZ+.12,.1,ph,.035,true);
       if(i>0)this.box(grp,grooveMat,bx-.04,py-.15,faceZ+.02,.08,ph+.3,.05,true);}}
    // Slab band + shadow groove, segmented around tall elements.
    const bandY=fBot+fClear-.54;
    for(const[fa,fb]of freeSegs(x0,width,occupiedFor(side,bandY,bandY+.32),.18)){
     this.box(grp,bandMat,fa,bandY,faceZ,fb-fa,.32,.14);
     this.box(grp,grooveMat,fa,bandY-.1,faceZ+.03,fb-fa,.07,.05,true);}
    // Corner piers (full floor height) where the corner is free.
    const occAll=occupiedFor(side,fBot,fBot+fClear);
    for(const px of[x0,x0+width-.55])
     if(!occAll.some(([a,b])=>a<px+.75&&b>px-.2))
      this.box(grp,pierMat,px,fBot,faceZ,.55,fClear,.12);
    // Skirting: GF only.
    if(floor.index===0)
     for(const[fa,fb]of freeSegs(x0,width,occupiedFor(side,fBot,fBot+.55),.15))
      this.box(grp,skirtMat,fa,fBot,faceZ,fb-fa,.55,.1);};
   dressBlank(leftG,'left',leftTrim.x0,leftTrim.w,wallT);
   dressBlank(rightG,'right',rightTrim.x0,rightTrim.w,wallT);
   dressBlank(rearG,'rear',rearTrim.x0,rearTrim.w,wallT);
   dressBlank(this.zones.front,'front',frontTrim.x0,frontTrim.w,frontZ);
   // v17.90 slab = the MODEL slab (slabLeft/slabWidth: union of this +
   // above floor + side overhang — was centred/clamped to floor width,
   // ignoring slabLeft). Top slab capped inside the parapet line
   // (+.15 lip max) so it never sticks out past the parapet.
   const isTop=floor.index===model.floors.length-1;
   let sLeft=floor.slabLeftInches*IN,sRight=floor.slabRightInches*IN;
   let sProj=Math.min(2.2,Math.max(.35,floor.slabFrontProjectionInches*IN));
   if(isTop&&model.parapetHeightInches>0){
    const pL=model.topFloorLeftInches*IN,pR=pL+model.topFloorWidthInches*IN;
    sLeft=Math.max(sLeft,pL-.15);sRight=Math.min(sRight,pR+.15);sProj=Math.min(sProj,.15);}
   const sW=Math.max(.5,sRight-sLeft),slabT=floor.slabThicknessInches*IN;
   const slabMat=this.pbr.getMaterial('concrete','#EFEAE0',{repeatX:sW/SURFACE_TILE_FT.concrete,repeatY:Math.max(.25,slabT/SURFACE_TILE_FT.concrete),clay});
   const fasciaMat=this.pbr.getMaterial('stone','#A99B82',{clay,roughness:.8});
   const gov=slabGoverningFloor(floor,model.floors[floor.index+1]);
   if(gov){
    // v17.94 polygon slab: extruded footprint, cut exactly as plan —
    // no terrace slab spanning the notch/slant void.
    const slabFloor=isTop&&model.parapetHeightInches>0
     ?{...floor,slabFrontProjectionInches:Math.min(floor.slabFrontProjectionInches,2),slabSideOverhangInches:Math.min(floor.slabSideOverhangInches,2)}
     :floor;
    const poly=slabPolygon(slabFloor,model.floors[floor.index+1],D*12);
    this.polySlab(this.zones.front,slabMat,poly,fBot+fClear,slabT,'SlabPolygon');
    // Fascia contrast edge follows the whole polygon perimeter,
    // stopping/turning at the cut instead of spanning it.
    for(let i2=0;i2<poly.length;i2++){
     const a=poly[i2],b=poly[(i2+1)%poly.length];
     this.edgeBox(this.zones.front,fasciaMat,a.x*IN,a.z*IN,b.x*IN,b.z*IN,fBot+fClear+slabT-.17,.17,.09,'SlabFasciaPolygon');}
    if(sProj>.35&&!isTop){ // soffit underside follows the same polygon
     const woodSoffit=floor.slabSoffit==='wood';
     this.polySlab(this.zones.front,this.pbr.getMaterial(woodSoffit?'wood':'concrete',woodSoffit?'#9B6D43':'#E3DCCB',{repeatX:sW/SURFACE_TILE_FT.wood,repeatY:Math.max(.25,sProj/SURFACE_TILE_FT.wood),clay}),poly,fBot+fClear-.06,.07,'SlabSoffitPolygon');}
   }else{
    this.box(this.zones.front,slabMat,sLeft,fBot+fClear,0,sW,slabT,frontZ+sProj);
    this.box(this.zones.front,fasciaMat,sLeft,fBot+fClear+slabT-.17,frontZ+sProj-.07,sW,.17,.09,true);
    this.box(this.zones.front,fasciaMat,sLeft,fBot+fClear+slabT-.17,0,.09,.17,frontZ+sProj,true);
    this.box(this.zones.front,fasciaMat,sRight-.09,fBot+fClear+slabT-.17,0,.09,.17,frontZ+sProj,true);
    if(sProj>.35){ // v17.64 slab depth: soffit underside + AO shadow strip on wall below slab
     const woodSoffit=floor.slabSoffit==='wood';
     this.box(this.zones.front,this.pbr.getMaterial(woodSoffit?'wood':'concrete',woodSoffit?'#9B6D43':'#E3DCCB',{repeatX:sW/SURFACE_TILE_FT.wood,repeatY:Math.max(.25,sProj/SURFACE_TILE_FT.wood),clay}),sLeft,fBot+fClear-.06,frontZ,sW,.07,sProj-.04);
     this.box(this.zones.front,this.pbr.getMaterial('stucco','#4A4238',{roughness:.95,clay}),sLeft+.03,fBot+fClear-.34,frontZ+.005,sW-.06,.28,.03);
     if(woodSoffit){const dn=Math.max(2,Math.min(8,Math.round(sW/4)));for(let i=0;i<dn;i++)this.cyl(this.zones.front,this.led(),sLeft+(sW*(i+.5))/dn,fBot+fClear-.11,frontZ+sProj*.55,.14,.045);}}
   }
  }
  this.buildParapet(input,W,D,clay);
  // Dedupe: exact duplicates on one side build once (last wins, as in 2D);
  // a sharedCornerId piece with identical kind/box on two sides is one
  // physical piece (BOQ counts it once) — build the front/corner-side copy
  // only. Different-kind shared pieces (front wrap + side band) both build.
  const dropped=new Set<FacadeElement>(),exactSeen=new Map<string,FacadeElement>();
  const allEls=(['front','left','right','rear']as const).flatMap(side=>bySide(side).map(el=>({el,side})));
  for(const{el,side}of allEls){
   const k=[side,el.kind,el.xInches,el.yInches,el.widthInches,el.heightInches,el.style??'',el.mirrored?1:0,el.flippedVertical?1:0].join('|');
   const prev=exactSeen.get(k);if(prev)dropped.add(prev);exactSeen.set(k,el);}
  const sidePrio=(side:FacadeSide)=>side==='front'?0:side===this.cornerSide?1:side==='rear'?3:2;
  const sharedSeen=new Map<string,FacadeSide>();
  for(const{el,side}of[...allEls].sort((a,b)=>sidePrio(a.side)-sidePrio(b.side))){
   if(!el.sharedCornerId||dropped.has(el))continue;
   const k=[el.sharedCornerId,el.kind,el.yInches,el.heightInches,el.widthInches].join('|');
   const prevSide=sharedSeen.get(k);
   if(prevSide&&prevSide!==side)dropped.add(el);else if(!prevSide)sharedSeen.set(k,side);}
  for(const{el,side}of allEls)if(!dropped.has(el))this.buildElement(el,model,D,clay,bySide(side),input,side);
  const span=Math.max(W,H,D)*.92,cam=this.sunLight.shadow.camera;cam.left=-span;cam.right=span;cam.top=span;cam.bottom=-span;cam.near=2;cam.far=span*6;cam.updateProjectionMatrix();
  this.sunLight.target.position.set(W/2,H*.42,D*.5);
  this.shadowDirty=true;this.needsFrame=true;this.applyDynamicQuality();this.applyLighting(this.lightState,true);
 }
 /** Material Library wall material — SAME source as old 3D
  *  (ThreeDPreview libraryWallMaterial): the shared getMaterialCanvas
  *  albedo + getMaterialPbrCanvases normal/roughness, tint-or-white,
  *  roughness/normalStrength from the LibraryMaterial, rotation
  *  -rotationDeg about centre (.5,.5), anisotropy capped at 16.
  *  Repeat parity: old walls had 0..1 UV across wFt x hFt and repeat
  *  wFt/tileWidthFt x hFt/tileHeightFt (effectiveTileFt = tile x clamped
  *  scale), i.e. one tile per tileFt feet. Perforated-wall UV here is
  *  feet/12 on every side, so repeat 12/tileFt lands the identical tile
  *  size in feet, independent of wall size. Cached by id+scale+rot+tint;
  *  textures are per-material CanvasTextures over the SHARED library
  *  canvases — disposing them (engine dispose) frees GPU copies only and
  *  never touches the shared canvases. Null (unknown id / no canvas)
  *  falls back to the finishSurface material. */
 private libraryWallMaterial(assignment:FloorMaterialAssignment):THREE.MeshStandardMaterial|null{
  const libMat=getLibraryMaterial(assignment.materialId);
  if(!libMat)return null;
  const key=`${libMat.id}|${assignment.scale}|${assignment.rotationDeg}|${assignment.tintHex??''}`;
  const hit=this.libraryWallMats.get(key);if(hit)return hit;
  const albedo=getMaterialCanvas(libMat.id),pbr=getMaterialPbrCanvases(libMat.id);
  if(!albedo||!pbr)return null;
  const tile=effectiveTileFt(libMat,assignment);
  const aniso=Math.min(16,Math.max(1,this.renderer.capabilities.getMaxAnisotropy()));
  const tex=(canvas:HTMLCanvasElement,srgb:boolean)=>{
   const t=new THREE.CanvasTexture(canvas);
   t.wrapS=t.wrapT=THREE.RepeatWrapping;
   t.repeat.set(12/tile.widthFt,12/tile.heightFt);
   t.center.set(.5,.5);
   t.rotation=THREE.MathUtils.degToRad(-assignment.rotationDeg);
   t.anisotropy=aniso;
   t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;
   return t;};
  const m=new THREE.MeshStandardMaterial({
   color:assignment.tintHex??'#FFFFFF',
   map:tex(albedo,true),
   normalMap:tex(pbr.normal,false),
   normalScale:new THREE.Vector2(libMat.normalStrength,libMat.normalStrength),
   roughnessMap:tex(pbr.roughness,false),
   roughness:libMat.roughness,
   metalness:0,
   envMapIntensity:libMat.roughness<.45?.85:.42});
  m.userData.__exactHex=assignment.tintHex??libMat.baseHex;
  m.userData.__libraryMaterialId=libMat.id;
  this.libraryWallMats.set(key,m);
  return m;
 }
 private perforatedWall(parent:THREE.Object3D,mat:THREE.Material,leftX:number,botY:number,frontZ:number,width:number,height:number,thickness:number,openings:FacadeElement[],xOffset=0,revealMat?:THREE.Material){
  const shape=new THREE.Shape();shape.moveTo(leftX,botY);shape.lineTo(leftX+width,botY);shape.lineTo(leftX+width,botY+height);shape.lineTo(leftX,botY+height);shape.closePath();
  // Holes clipped to this floor band with a small .05ft edge clamp; small
  // openings (slits/vents) are still cut down to .25ft.
  const clip:Rect={x0:leftX+.05,y0:botY+.05,x1:leftX+width-.05,y1:botY+height-.05};
  interface Entry{el:FacadeElement;shape:HoleShape;rect:Rect;poly:Pt[]}
  const entries:Entry[]=[];
  for(const el of openings){
   const full:Rect={x0:el.xInches*IN+xOffset,y0:el.yInches*IN,x1:(el.xInches+el.widthInches)*IN+xOffset,y1:(el.yInches+el.heightInches)*IN};
   const kind=holeShapeOf(el);
   const poly=clipPolyToRect(shapeOutline(kind,full),clip);
   if(poly.length<3)continue;
   const rect:Rect={x0:Math.min(...poly.map(p=>p.x)),y0:Math.min(...poly.map(p=>p.y)),x1:Math.max(...poly.map(p=>p.x)),y1:Math.max(...poly.map(p=>p.y))};
   if(rect.x1-rect.x0<.08||rect.y1-rect.y0<.08)continue; // v17.91 small openings cut (was .25ft skip)
   entries.push({el,shape:kind,rect,poly});
  }
  // Earcut fills overlapping/duplicate holes in (duplicate round window =
  // solid wall), so: dedupe identical shaped holes, cluster every entry by
  // bbox overlap (union-find, order-independent), then union each cluster —
  // rect-only via rectUnionLoops (piers preserved), shaped/mixed via
  // polyUnionLoops (true outline, no filled patch, no extra pier cut).
  const seenShaped=new Set<string>();
  const uniq=entries.filter(e=>{
   if(e.shape==='rect')return true;
   const k=e.shape+'|'+[e.rect.x0,e.rect.y0,e.rect.x1,e.rect.y1].map(v=>v.toFixed(3)).join(',');
   if(seenShaped.has(k))return false;seenShaped.add(k);return true;});
  const ufParent=uniq.map((_,i)=>i);
  const find=(i:number):number=>ufParent[i]===i?i:(ufParent[i]=find(ufParent[i]));
  for(let i=0;i<uniq.length;i++)for(let j=i+1;j<uniq.length;j++){
   const a=uniq[i].rect,b=uniq[j].rect;
   const ox=Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0),oy=Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0);
   if(ox>1e-6&&oy>1e-6)ufParent[find(i)]=find(j);}
  const clusters=new Map<number,Entry[]>();
  uniq.forEach((e,i)=>{const root=find(i);if(!clusters.has(root))clusters.set(root,[]);clusters.get(root)!.push(e);});
  const holePolys:Pt[][]=[];
  for(const cluster of clusters.values()){
   if(cluster.length===1)holePolys.push(cluster[0].poly);
   else if(cluster.every(e=>e.shape==='rect'))holePolys.push(...rectUnionLoops(cluster.map(e=>e.rect)));
   else holePolys.push(...polyUnionLoops(cluster.map(e=>e.poly)));}
  for(const poly of holePolys){const hole=new THREE.Path();
   poly.forEach((p,i)=>i===0?hole.moveTo(p.x,p.y):hole.lineTo(p.x,p.y));
   hole.closePath();shape.holes.push(hole);}
  const geo=new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:false});
  const pos=geo.getAttribute('position'),uv=geo.getAttribute('uv');for(let i=0;i<pos.count;i++)uv.setXY(i,pos.getX(i)/12,pos.getY(i)/12);uv.needsUpdate=true; // UV in feet/12 on every side: with repeat 12/tileFt the texture scale per foot is identical front/side/rear
  const mesh=new THREE.Mesh(geo,mat);mesh.position.z=frontZ-thickness;mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);
  // Jamb lining inset into rect openings, front face recessed .05 behind
  // the wall face so no lining face is coplanar with the wall (z-fight).
  const seenJamb=new Set<string>();
  for(const e of entries){if(e.shape!=='rect')continue;const r=e.rect,jw=.1,jz=frontZ-thickness+.02,jd=thickness-.07;
   const jk=[r.x0,r.y0,r.x1,r.y1].map(v=>v.toFixed(3)).join(',');if(seenJamb.has(jk))continue;seenJamb.add(jk);
   this.box(parent,revealMat??mat,r.x0-.02,r.y0-.02,jz,jw,(r.y1-r.y0)+.04,jd);
   this.box(parent,revealMat??mat,r.x1-jw+.02,r.y0-.02,jz,jw,(r.y1-r.y0)+.04,jd);
   this.box(parent,revealMat??mat,r.x0-.02,r.y1-jw+.02,jz,(r.x1-r.x0)+.04,jw,jd);
   if(r.y0>botY+.3)this.box(parent,revealMat??mat,r.x0-.02,r.y0-.02,jz,(r.x1-r.x0)+.04,jw,jd);} // no sill strip across doorways
  // Balcony back wall: closes the see-through ring around the back slider.
  // Recessed loggias get it behind their slider; projecting cut balconies
  // just behind the wall plane.
  const seenPanel=new Set<string>();
  for(const e of entries){if(!CUT_BALCONY_KINDS.has(e.el.kind))continue;const r=e.rect;
   const pk=e.el.kind+'|'+[r.x0,r.y0,r.x1,r.y1].map(v=>v.toFixed(3)).join(',');if(seenPanel.has(pk))continue;seenPanel.add(pk);
   let z=frontZ-.36,d=.22;
   if(e.el.kind==='recessed-balcony'||e.el.kind==='recessed-balcony-wood-soffit'||e.el.kind==='tpl-balcony-recessed-niche'){
    // Same clamp as the builder (designOpenings recessed-balcony): explicit
    // recess 0.4-6ft so the 72in slider stays visible in front of this
    // panel; untouched default 1.6-3.4ft.
    const explicit=e.el.recessDepthInches!==undefined;
    const recIn=supportsRecessKind(e.el.kind)?clampRecessDepthInches(e.el.recessDepthInches??getDefaultRecessDepthInches(e.el.kind)):(explicit?clampRecessDepthInches(e.el.recessDepthInches as number):6);
    const recFt=Math.max(0,Math.min(6,recIn*IN));
    const rec=explicit?Math.max(.4,Math.min(6,recFt)):Math.max(1.6,Math.min(3.4,Math.max(recFt,1.6)));
    z=frontZ-rec-.24;d=.2;}
   this.box(parent,revealMat??mat,r.x0-.03,r.y0-.03,z,(r.x1-r.x0)+.06,(r.y1-r.y0)+.06,d);}
 }
 private wallZ(model:ElevationModel,D:number,y:number,h:number){const mid=y+h*.5;for(let i=model.floors.length-1;i>=0;i--)if(mid>=model.floors[i].floorLevelInches)return D-model.floors[i].frontSetbackInches*IN;return D;}
 private floorAt(model:ElevationModel,midYFt:number){let best=model.floors[0],bestDist=Infinity;
  for(const f of model.floors){const bot=f.floorLevelInches*IN,top=bot+f.clearHeightInches*IN;
   const dist=midYFt<bot?bot-midYFt:midYFt>top?midYFt-top:0;
   if(dist<bestDist){bestDist=dist;best=f;}}return best;}
 private kit(clay:boolean,openings:{x0:number;y0:number;x1:number;y1:number}[]=[]):DesignKit{
  const kit:DesignKit={clay,openings,
  box:(p,m,x,y,z,w,h,d,sharp)=>this.box(p,m,x,y,z,w,h,d,sharp),
  cyl:(p,m,cx,yb,cz,r,h)=>this.cyl(p,m,cx,yb,cz,r,h),
  sphere:(p,m,cx,cy,cz,r)=>this.sphere(p,m,cx,cy,cz,r),
  mat:(kind,hex,opts)=>this.pbr.getMaterial(kind,hex,{...opts,clay}),
  led:(hex?:string)=>this.led(hex),
  extrude:(p,m,shape,x,y,z,depth,opts)=>{const geo=new THREE.ExtrudeGeometry(shape,{depth:Math.max(.02,depth),bevelEnabled:false,curveSegments:opts?.curveSegments??(TOUCH_TIER?12:20)});const mesh=new THREE.Mesh(geo,m);mesh.position.set(x,y,z);geo.computeBoundingBox();const bs=geo.boundingBox!.getSize(new THREE.Vector3());mesh.castShadow=opts?.castShadow??(!m.transparent&&depth>.09&&bs.x*bs.y>.25);mesh.receiveShadow=true;p.add(mesh);},
  bar:(p,m,x1,y1,x2,y2,z,t=.08,d=.12)=>{const len=Math.hypot(x2-x1,y2-y1);if(len<.02)return;const mesh=new THREE.Mesh(UNIT_SHARP_BOX,m);mesh.scale.set(len,t,d);mesh.position.set((x1+x2)/2,(y1+y2)/2,z+d/2);mesh.rotation.z=Math.atan2(y2-y1,x2-x1);mesh.castShadow=!m.transparent&&t>=.12&&len>.5;mesh.receiveShadow=true;p.add(mesh);},
  };
  // Surfaces builders read kit.cornerSide (field landing in designKit);
  // assign through a widened type so this compiles before/after it lands.
  (kit as DesignKit&{cornerSide?:'left'|'right'}).cornerSide=this.cornerSide;
  return kit;}
 private buildElement(el:FacadeElement,model:ElevationModel,D:number,clay:boolean,peers:readonly FacadeElement[],input:ArchSceneInput,side:FacadeSide='front'){
  if((el.dynamicArray??1)>1){for(const copy of arrayCopies(el))this.buildElement(copy,model,D,clay,peers,input,side);return;}
  const midY=(el.yInches+el.heightInches*.5)*IN,floor=this.floorAt(model,midY);
  const wallHex=(floor?input.floorColors[floor.index]:undefined)??'#F3EFE6';
  const cat=ELEMENT_CATEGORY_BY_KIND[el.kind];
  // v17.64: cut only around peers drawn AFTER this element (on top in
  // 2D). Before, ANY overlapping balcony/window deleted cladding/slat
  // screens placed over it — the missing 1F slat screen + wood cladding.
  // See-through screens overlay balconies regardless of order.
  const elIdx=peers.indexOf(el);
  const openings=peers.filter((o,oi)=>{if(o.id===el.id||NON_CUT_KINDS.has(o.kind))return false;const c=ELEMENT_CATEGORY_BY_KIND[o.kind];if(c!=='windows'&&c!=='doors'&&c!=='balconies'&&c!=='balcony-templates')return false;
   if(OVERLAY_SCREEN_KINDS.has(el.kind))return false; // screen overlays glass/balcony, gaps see through
   if(elIdx>=0&&oi<elIdx&&!OVERLAY_SCREEN_KINDS.has(el.kind))return false;
   return o.xInches<el.xInches+el.widthInches&&o.xInches+o.widthInches>el.xInches&&o.yInches<el.yInches+el.heightInches&&o.yInches+o.heightInches>el.yInches;})
   .map(o=>({x0:Math.max(el.xInches,o.xInches)*IN,y0:Math.max(el.yInches,o.yInches)*IN,x1:Math.min(el.xInches+el.widthInches,o.xInches+o.widthInches)*IN,y1:Math.min(el.yInches+el.heightInches,o.yInches+o.heightInches)*IN}));
  const buildOne=(baseZ:number)=>{
   const g=new THREE.Group();g.name=`El_${el.kind}`;
   const b=elBox(el,baseZ,elementDepthFt(el),wallHex);
   // v17.90 shared site truth for builders/premium (see designKit ElBox).
   const topSetback=(model.floors[model.floors.length-1]?.frontSetbackInches??0)*IN;
   b.terraceY=model.terraceLevelInches*IN;
   b.maxPlanDepth=Math.max(.8,D-topSetback-.65);
   b.compoundZ=side==='front'?D+12.6:12.6;
   {const yA=el.yInches*IN,yB=(el.yInches+el.heightInches)*IN;
    const hit=model.floors.filter(f=>f.floorLevelInches*IN<yB&&(f.floorLevelInches+f.clearHeightInches)*IN>yA);
    const use=hit.length?hit:(floor?[floor]:[]);
    if(use.length){
     const y0=Math.min(...use.map(f=>f.floorLevelInches*IN));
     const y1=Math.max(...use.map(f=>(f.floorLevelInches+f.clearHeightInches)*IN));
     if(side==='front')b.bounds={x0:Math.min(...use.map(f=>f.leftInches*IN)),x1:Math.max(...use.map(f=>f.rightInches*IN)),y0,y1};
     else if(side==='rear')b.bounds={x0:0,x1:this.sideDims.rear,y0,y1};
     else b.bounds={x0:0,x1:this.sideDims[side],y0,y1};}}
   const k=this.kit(clay,openings);
   const handled=buildOpeningDesign(k,g,el,b,cat)||buildSurfaceDesign(k,g,el,b,cat)||buildExtraDesign(k,g,el,b,cat);
   if(!handled){console.error(`[FacadeStudio] No Studio 3D builder for kind "${el.kind}" — generic box fallback (parity bug)`);this.box(g,this.pbr.getMaterial('concrete',b.col||'#EAE4D8',{clay}),b.x0,b.y0,baseZ,b.w,b.h,Math.max(.18,b.depth));}
   // Premium ALL elements (v17.79): subtype-aware trim geometry.
   // Premium and Depth are independent in Pro: Depth Off compresses
   // projection/AO but premium material/hardware detail still reads.
   if(readStoredPremium()&&el.kind!=='window'){
    buildPremiumTrim(k,g,el,b,cat,{depthOn:!this.unifiedPro||this.depthOn,clay});
   }
   buildParityOverlay(k,g,el,b,cat); // v17.91 explicit-control parity (exports carry it)
   // Corner kinds wrap left/right inside the builder itself (wrapLeft in
   // designOpenings, fed by kit.cornerSide) — the engine must NOT mirror
   // them again (double-flip). Only the user's explicit mirrored /
   // flippedVertical toggles flip the built group here.
   if(el.mirrored||el.flippedVertical){const cx=b.x0+b.w*.5,cy=b.y0+b.h*.5;g.scale.set(el.mirrored?-1:1,el.flippedVertical?-1:1,1);g.position.set(el.mirrored?cx*2:0,el.flippedVertical?cy*2:0,0);}
   return g;};
  if(side==='front'){
   // Tall element across floors with different front setbacks: build one
   // clipped segment per floor band, each at that floor's wall plane, so
   // the upper part neither floats proud of a setback wall nor buries in it.
   const y0=el.yInches,y1=el.yInches+el.heightInches;
   const cuts=[y0,...model.floors.map(f=>f.floorLevelInches).filter(y=>y>y0+.5&&y<y1-.5),y1].sort((a,b)=>a-b);
   const segs:{bot:number;top:number;frontZ:number}[]=[];
   for(let i=0;i<cuts.length-1;i++){
    const bot=cuts[i],top=cuts[i+1];if(top-bot<.5)continue;
    const f=this.floorAt(model,(bot+top)/2*IN);
    segs.push({bot:bot*IN,top:top*IN,frontZ:D-(f?.frontSetbackInches??0)*IN});}
   const distinct=new Set(segs.map(seg=>seg.frontZ.toFixed(3)));
   if(segs.length<=1||distinct.size<=1){this.zones.front.add(buildOne(this.wallZ(model,D,el.yInches,el.heightInches)));return;}
   for(const seg of segs){const g=buildOne(seg.frontZ);g.userData.__batchLocalOnly=true;flushDesignBatch();this.clipGroupY(g,seg.bot,seg.top);this.zones.front.add(g);}
   return;}
  // Side/rear elements built in local elevation coords, rotated onto their
  // wall plane (left x rear->front, right x front->rear, rear mirrored x).
  const fLeft=(floor?.leftInches??0)*IN,fW=(floor?.widthInches??model.plotWidthInches)*IN;
  const frontZ=D-(floor?.frontSetbackInches??0)*IN;
  const wrap=new THREE.Group();wrap.name=`Side_${side}_${el.kind}`;wrap.add(buildOne(0));
  // v17.90 side/rear span clamp: an element wider than its wall (or
  // past the front/rear corner) scales into the span instead of
  // overflowing into air; rear elements scale rearFloorW/rearW so
  // they match the rear wall actually built.
  const ex0=el.xInches*IN,ex1=(el.xInches+el.widthInches)*IN;
  let spanX=1;
  if(side==='left'){wrap.rotation.y=-Math.PI/2;wrap.position.set(fLeft,0,Math.max(0,D-this.sideDims.left));
   const span=Math.max(1,this.sideDims.left-(D-frontZ));if(ex1>span)spanX=span/Math.max(.1,ex1);}
  else if(side==='right'){wrap.rotation.y=Math.PI/2;wrap.position.set(fLeft+fW,0,frontZ);
   const span=Math.max(1,Math.min(this.sideDims.right,frontZ));if(ex1>span)spanX=span/Math.max(.1,ex1);}
  else{const rearFloorW=Math.max(2,this.sideDims.rear*(fW/Math.max(1,model.plotWidthInches*IN)));
   wrap.rotation.y=Math.PI;wrap.position.set(fLeft+(fW-rearFloorW)/2+rearFloorW,0,0);
   spanX=rearFloorW/Math.max(1,this.sideDims.rear);
   if(ex1*spanX>rearFloorW)spanX=rearFloorW/Math.max(.1,ex1);}
  if(spanX!==1)wrap.scale.x=spanX;
  if(ex0<0){const sh=-ex0*spanX; // shift into span along local +x world axis
   if(side==='left')wrap.position.z+=sh;else if(side==='right')wrap.position.z-=sh;else wrap.position.x-=sh;}
  this.zones[side].add(wrap);
 }
 /** Clip a front element segment to its floor band (world Y planes).
  * Materials are cloned so shared cache materials stay unclipped; fenestra
  * shared uniforms and LED tracking are re-linked on the clones. */
 private clipGroupY(g:THREE.Group,bot:number,top:number){
  const planes=[new THREE.Plane(new THREE.Vector3(0,-1,0),top),new THREE.Plane(new THREE.Vector3(0,1,0),-bot)];
  const cloneMat=(m:THREE.Material)=>{
   const c=m.clone();c.clippingPlanes=planes;c.clipShadows=true;
   c.userData={...m.userData,__engineClone:true};
   const cu=(c as THREE.ShaderMaterial).uniforms,mu=(m as THREE.ShaderMaterial).uniforms;
   if(cu&&mu)for(const key of['uOrtho','uWarm','uDaylight'])if(cu[key]&&mu[key])cu[key]=mu[key];
   if(this.ledMaterials.includes(m as THREE.MeshStandardMaterial))this.ledMaterials.push(c as THREE.MeshStandardMaterial);
   return c;};
  g.traverse(obj=>{const mesh=obj as THREE.Mesh;if(!mesh.isMesh)return;
   mesh.material=Array.isArray(mesh.material)?mesh.material.map(cloneMat):cloneMat(mesh.material);});
 }
 private buildParapet(input:ArchSceneInput,W:number,D:number,clay:boolean){
  const{model}=input;if(model.parapetHeightInches<=0)return;
  const pLeft=model.topFloorLeftInches*IN,pW=model.topFloorWidthInches*IN,pH=model.parapetHeightInches*IN,pY=model.terraceLevelInches*IN;
  const pFrontZ=D-(model.floors[model.floors.length-1]?.frontSetbackInches??0)*IN;
  const style=input.parapetStyle??'simple',spec=resolveParapet7(style,input.parapetColors);
  const M=(kind:ArchSurfaceKind,hex:string)=>this.pbr.getMaterial(kind,hex,{clay,repeatX:Math.max(.25,pW/SURFACE_TILE_FT[kind]),repeatY:Math.max(.25,2.5/SURFACE_TILE_FT[kind])});
  const g=this.zones.front;
  // v17.94 cut top floor: parapet follows the footprint perimeter and
  // stops/turns at the notch/slant — never spans the void. Clean
  // segmented runs + coping (styled motifs return on rectangle roofs).
  const topFloor=model.floors[model.floors.length-1];
  if(topFloor&&topFloor.footprintShape!=='rectangle'){
   const poly=parapetPolygon(topFloor,D*12);
   const cx=poly.reduce((a,q)=>a+q.x,0)/poly.length*IN,cz=poly.reduce((a,q)=>a+q.z,0)/poly.length*IN;
   const wallH=spec?pH*.72:pH;
   const wallMat=M('stucco',spec?spec.wing:'#F3EFE6'),copMat=M('concrete',spec?spec.coping:'#CFC2A8');
   for(let i2=0;i2<poly.length;i2++){
    const a=poly[i2],b=poly[(i2+1)%poly.length];
    this.edgeBox(g,wallMat,a.x*IN,a.z*IN,b.x*IN,b.z*IN,pY,wallH,.65,'ParapetPolygon',{x:cx,z:cz});
    if(style==='layered-cornice'){
     this.edgeBox(g,copMat,a.x*IN,a.z*IN,b.x*IN,b.z*IN,pY+wallH-.42,.16,.8,'ParapetCorniceTier',{x:cx,z:cz});
     this.edgeBox(g,wallMat,a.x*IN,a.z*IN,b.x*IN,b.z*IN,pY+wallH-.24,.1,.72,'ParapetCorniceTier',{x:cx,z:cz});}
    this.edgeBox(g,copMat,a.x*IN,a.z*IN,b.x*IN,b.z*IN,pY+wallH,.15,.85,'ParapetCopingPolygon',{x:cx,z:cz});}
   return;
  }
  // Depth ladder (front faces, ft from pFrontZ) so no two parapet faces are
  // coplanar: wing 0, wing panel +.03, pier +.07, plinth +.11,
  // centre frame +.12, coping +.14/+.16, centre inset +.20, motifs +.26.
  const sconce=(cx:number,cy:number,z:number,hex?:string)=>{
   if(clay)return;
   this.box(g,M('metal','#232830'),cx-.11,cy-.18,z,.22,.36,.14,true);
   this.box(g,this.led(hex),cx-.09,cy+.16,z+.02,.18,.05,.1,true);
   this.box(g,this.led(hex),cx-.09,cy-.21,z+.02,.18,.05,.1,true);};
  if(spec){
   const wingH=pH*.72,pierH=pH*.88,pierW=pW*.085,cx0=pLeft+pW*.33,cw=pW*.34;
   const acc=M('metal',spec.accent),midX=cx0+cw/2,lightHex=spec.light;
   const wings:[number,number][]=[[pLeft+pierW,cx0-(pLeft+pierW)],[cx0+cw,pLeft+pW-pierW-(cx0+cw)]];
   for(const[wx,ww]of wings){
    if(ww<=.1)continue;
    this.box(g,M('stucco',spec.wing),wx,pY,pFrontZ-.65,ww,wingH,.65);
    const ix=wx+ww*.07,iw=ww*.86,iy=pY+wingH*.14,ih=wingH*.68;
    if(spec.detail==='slat-wings'||spec.detail==='wood-slat-centre'){
     this.box(g,M('metal',shadeHex(spec.accent,-.55)),ix,iy,pFrontZ-.02,iw,ih,.05,true);
     for(let i2=0;i2<6;i2++)this.box(g,M('wood',shadeHex(spec.accent,-.25)),ix+iw*.05,iy+ih*(.1+i2*.15),pFrontZ+.03,iw*.9,ih*.07,.06,true);
    }else{
     this.box(g,M('stucco',spec.wing),ix,iy,pFrontZ-.02,iw,ih,.05,true);
     const grooves=spec.detail==='stone-centre'?4:3;
     for(let i2=0;i2<grooves;i2++)this.box(g,M('concrete',spec.groove),ix+iw*.08,iy+ih*(.18+.64*i2/Math.max(1,grooves-1)),pFrontZ+.03,iw*.84,.045,.04,true);
    }
    if(spec.detail==='wood-slits'||spec.detail==='arch-diamond'){
     const left=wx<pLeft+pW/2;
     this.box(g,M('wood',spec.centre),left?wx+ww*.04:wx+ww*.78,pY+wingH*.2,pFrontZ+.03,ww*.18,wingH*.56,.07,true);
    }
    if(spec.detail==='gold-bars'){
     this.box(g,acc,wx+ww*.42,pY+wingH*.34,pFrontZ+.03,ww*.16,wingH*.3,.08,true);
     this.box(g,M('stucco',shadeHex(spec.centre,-.15)),wx+ww*.45,pY+wingH*.38,pFrontZ+.11,ww*.1,wingH*.22,.05,true);
    }
    this.box(g,M('concrete',spec.coping),wx-.06,pY+wingH,pFrontZ-.74,ww+.12,.15,.88);
   }
   // Piers at 2D width (8.5% of width) with coping + sconce + detail strips
   for(const px of[pLeft,pLeft+pW-pierW]){
    this.box(g,M('stucco',spec.pier),px,pY,pFrontZ-.72,pierW,pierH,.79);
    this.box(g,M('concrete',spec.detail==='gold-bars'?spec.accent:spec.coping),px-.06,pY+pierH,pFrontZ-.8,pierW+.12,.14,.95);
    if(spec.detail==='slat-wings')for(const f of[.3,.5,.7])
     this.box(g,M('stucco',shadeHex(spec.pier,-.45)),px+pierW*f-.03,pY+pierH*.25,pFrontZ+.07,.06,pierH*.5,.04,true);
    if(spec.detail==='gold-tree')for(const f of[.25,.45,.65])
     this.box(g,acc,px+pierW*f,pY+pierH*.18,pFrontZ+.07,Math.max(.05,pierW*.09),pierH*.62,.04,true);
    if(spec.detail==='stone-centre')for(const f of[.3,.55,.8])
     this.box(g,M('concrete',spec.groove),px+pierW*f-.025,pY+pH*.12,pFrontZ+.07,.05,pierH*.68,.04,true);
    sconce(px+pierW/2,pY+pierH*.58,pFrontZ+.07,lightHex);
   }
   // Raised centre: frame proud of wings, inset panel proud of frame
   this.box(g,M('stucco',spec.centreFrame),cx0-.12,pY,pFrontZ-.78,cw+.24,pH,.9);
   const ix=cx0+cw*.1,iw=cw*.8,iy=pY+pH*.12,ih=pH*.72;
   const centreKind:ArchSurfaceKind=/wood|slat/.test(spec.detail)?'wood':/stone/.test(spec.detail)?'stone':'metal';
   this.box(g,M(spec.detail==='arch-diamond'?'stucco':centreKind,spec.detail==='arch-diamond'?spec.centreFrame:spec.centre),ix,iy,pFrontZ-.6,iw,ih,.8);
   const mz=pFrontZ+.2; // motif front plane base
   if(spec.detail==='wood-slits'){ // 01: slits shaded from spec centre
    for(const f of[.38,.5,.62])this.box(g,M('wood',shadeHex(spec.centre,-.55)),cx0+cw*f-cw*.02,iy+ih*.08,mz,cw*.04,ih*.84,.06,true);
    sconce(midX,pY+pH*.7,mz,lightHex);
   }else if(spec.detail==='slat-wings'){ // 02: groove lines + accent bars
    for(let i2=0;i2<4;i2++)this.box(g,M('concrete',spec.groove),ix+iw*.08,iy+ih*(.18+.64*i2/3),mz,iw*.84,.045,.04,true);
    for(const f of[.32,.5,.68])this.box(g,acc,midX-cw*.07,pY+pH*(1-f)-pH*.035,mz+.02,cw*.14,pH*.07,.06,true);
   }else if(spec.detail==='arch-diamond'){ // 03: accent-backed arch, visible contrast
    const archMesh=(aw:number,ah:number,mat:THREE.Material,z:number,depth:number)=>{
     const ry=Math.min(aw/2,ah*.42),spring=ah-ry,sh=new THREE.Shape();
     sh.moveTo(0,0);sh.lineTo(aw,0);sh.lineTo(aw,spring);
     sh.absellipse(aw/2,spring,aw/2,ry,0,Math.PI,false);sh.lineTo(0,0);
     const m=new THREE.Mesh(new THREE.ExtrudeGeometry(sh,{depth,bevelEnabled:false,curveSegments:TOUCH_TIER?12:24}),mat);
     m.position.set(midX-aw/2,pY+pH*.1,z);m.castShadow=m.receiveShadow=true;g.add(m);};
    archMesh(cw*.6,pH*.76,acc,mz,.08);
    archMesh(cw*.6-.14,pH*.76-.08,M('wood',spec.centre),mz+.08,.08);
    const dia=new THREE.Shape();dia.moveTo(0,pH*.13);dia.lineTo(cw*.09,0);dia.lineTo(0,-pH*.13);dia.lineTo(-cw*.09,0);dia.closePath();
    const dm=new THREE.Mesh(new THREE.ExtrudeGeometry(dia,{depth:.07,bevelEnabled:false}),M('metal',shadeHex(spec.accent,.55)));
    dm.position.set(midX,pY+pH*.53,mz+.16);dm.castShadow=true;g.add(dm);
    for(const fx of[cx0+cw*.08,cx0+cw*.87])this.box(g,acc,fx,iy,mz,cw*.05,ih,.06,true);
   }else if(spec.detail==='gold-tree'){ // 04
    this.box(g,acc,midX-.05,pY+pH*.14,mz,.1,pH*.44,.06,true);
    for(const d of[-1,1]){const br=new THREE.Mesh(UNIT_SHARP_BOX,acc);br.scale.set(cw*.24,.08,.06);br.position.set(midX+d*cw*.1,pY+pH*.58,mz+.03);br.rotation.z=d*.58;br.castShadow=true;g.add(br);}
    for(const f of[-.2,-.1,0,.1,.2])this.box(g,acc,midX+cw*f-.07,pY+pH*(.72-Math.abs(f)*.3),mz,.14,.14,.06,true);
    for(const fx of[cx0+cw*.04,cx0+cw*.925])this.box(g,acc,fx,iy,mz,cw*.035,ih,.06,true);
   }else if(spec.detail==='stone-centre'){ // 05: row-shaded stone tiles, not checker
    for(let rI=0;rI<4;rI++)for(let cI=0;cI<3;cI++)
     this.box(g,M('stone',shadeHex(spec.centre,rI%2?.18:-.12)),ix+(iw/3)*cI+.04,iy+(ih/4)*rI+.04,mz,iw/3-.08,ih/4-.08,.1);
    sconce(cx0+cw*.16,pY+pH*.55,mz+.1,lightHex);sconce(cx0+cw*.84,pY+pH*.55,mz+.1,lightHex);
   }else if(spec.detail==='wood-slat-centre'){ // 06: centre-shaded slats, not half-black
    for(let i2=0;i2<9;i2++)this.box(g,M('wood',shadeHex(spec.centre,i2%2?-.15:.15)),ix+(iw/9)*i2+.03,iy,mz,iw/9-.06,ih,.1);
    sconce(midX,pY+pH*.58,mz+.1,lightHex);
   }else{ // 07: three gold bars
    for(const f of[.38,.5,.62])this.box(g,acc,cx0+cw*f-cw*.025,iy+ih*.12,mz,cw*.05,ih*.76,.07,true);
   }
   this.box(g,M('concrete',spec.coping),cx0-.2,pY+pH,pFrontZ-.86,cw+.4,.17,1.02);
   // Plinth across the full width (2D: 9% band, coping shaded)
   this.box(g,M('concrete',shadeHex(spec.coping,-.25)),pLeft,pY,pFrontZ-.7,pW,pH*.09,.81);
  }else{
   const pMat=M('stucco','#F3EFE6'),cop=M('concrete','#CFC2A8'),dark=M('metal','#2E3238'); /* v17.90 coping contrast edge */
   const solid=(hFrac:number,depth=.65,mat:THREE.Material=pMat,x=pLeft,w=pW,y=pY)=>
    this.box(g,mat,x,y,pFrontZ-depth,w,pH*hFrac,depth);
   const coping=(y:number,over=.1,depth=.9,h=.16)=>this.box(g,cop,pLeft-over,y,pFrontZ-depth+.13,pW+over*2,h,depth);
   if(style==='roof-railing-parapet'){
    solid(.28);
    const n=Math.max(6,Math.min(40,Math.round(pW/1.4)));
    for(let i2=0;i2<=n;i2++)this.box(g,dark,pLeft+i2*pW/n-.04,pY+pH*.28,pFrontZ-.36,.08,pH*.68,.08,true);
    this.box(g,dark,pLeft,pY+pH-.08,pFrontZ-.4,pW,.1,.16,true);
    this.box(g,dark,pLeft,pY+pH*.62,pFrontZ-.38,pW,.07,.12,true);
   }else if(style==='ms-louvered-parapet'){
    solid(.26);
    const n=Math.max(4,Math.min(24,Math.round(pW/2.4)));
    for(let i2=0;i2<=n;i2++)this.box(g,dark,pLeft+i2*pW/n-.05,pY+pH*.26,pFrontZ-.38,.1,pH*.7,.12,true);
    const rows=Math.max(3,Math.round(pH*.64/.38)),slatMat=M('metal','#565E68');
    for(let rI=0;rI<rows;rI++){const slat=new THREE.Mesh(UNIT_SHARP_BOX,slatMat);
     slat.scale.set(pW-.15,.045,.3);slat.position.set(pLeft+pW/2,pY+pH*.32+(pH*.6)*(rI+.5)/rows,pFrontZ-.32);
     slat.rotation.x=.65;slat.receiveShadow=true;g.add(slat);} // outer edge down, lit top face
    this.box(g,dark,pLeft,pY+pH-.08,pFrontZ-.42,pW,.12,.24,true);
   }else if(style==='cutout'){
    // Small square holes in a solid parapet (vs the large slots below)
    const sh=new THREE.Shape();sh.moveTo(pLeft,pY);sh.lineTo(pLeft+pW,pY);sh.lineTo(pLeft+pW,pY+pH);sh.lineTo(pLeft,pY+pH);sh.closePath();
    const hole=Math.min(.45,pH*.3),n=Math.max(3,Math.min(18,Math.floor(pW/1.7)));
    for(let i2=0;i2<n;i2++){const hx=pLeft+(i2+.5)*pW/n-hole/2,hy=pY+pH*.55-hole/2;
     const hp=new THREE.Path();hp.moveTo(hx,hy);hp.lineTo(hx+hole,hy);hp.lineTo(hx+hole,hy+hole);hp.lineTo(hx,hy+hole);hp.closePath();sh.holes.push(hp);}
    const mesh=new THREE.Mesh(new THREE.ExtrudeGeometry(sh,{depth:.65,bevelEnabled:false}),pMat);
    mesh.position.z=pFrontZ-.65;mesh.castShadow=mesh.receiveShadow=true;g.add(mesh);
    coping(pY+pH);
   }else if(style==='parapet-with-cutout'){
    solid(.3);this.box(g,pMat,pLeft,pY+pH*.72,pFrontZ-.65,pW,pH*.28,.65);
    const n=Math.max(3,Math.min(9,Math.round(pW/4)));
    for(let i2=0;i2<=n;i2++)this.box(g,pMat,pLeft+i2*pW/n-.18,pY+pH*.3,pFrontZ-.65,.36,pH*.42,.65);
    coping(pY+pH);
   }else if(style==='three-block'){
    solid(.6);
    for(const f of[.03,.4,.77]){
     this.box(g,M('stucco','#E7DFCF'),pLeft+pW*f,pY,pFrontZ-.8,pW*.2,pH,.8);
     this.box(g,cop,pLeft+pW*f-.06,pY+pH,pFrontZ-.88,pW*.2+.12,.15,.95);}
   }else if(style==='layered-cornice'){
    solid(.55,.6);
    this.box(g,pMat,pLeft-.09,pY+pH*.55,pFrontZ-.72,pW+.18,pH*.2,.72);
    this.box(g,cop,pLeft-.16,pY+pH*.75,pFrontZ-.86,pW+.32,pH*.17,.86);
    this.box(g,cop,pLeft-.2,pY+pH*.92,pFrontZ-.95,pW+.4,pH*.1,.95);
   }else if(style==='decorative'){
    solid(1);
    const n=Math.max(3,Math.min(8,Math.round(pW/4.5))),pw=pW/n;
    for(let i2=0;i2<n;i2++){const px=pLeft+i2*pw+pw*.16,pwid=pw*.68,py=pY+pH*.2,ph=pH*.52;
     this.box(g,cop,px,py+ph,pFrontZ,pwid,.09,.07,true);this.box(g,cop,px,py,pFrontZ,pwid,.09,.07,true);
     this.box(g,cop,px,py,pFrontZ,.09,ph,.07,true);this.box(g,cop,px+pwid-.09,py,pFrontZ,.09,ph,.07,true);}
    const dent=Math.max(8,Math.min(60,Math.round(pW/.6)));
    for(let i2=0;i2<dent;i2++)this.box(g,cop,pLeft+(i2+.5)*pW/dent-.11,pY+pH*.84,pFrontZ,.22,pH*.1,.12,true);
    coping(pY+pH);
   }else if(style==='horizontal-bands'){
    solid(1);
    for(const f of[.3,.55,.8])this.box(g,dark,pLeft,pY+pH*f,pFrontZ,pW,.06,.04,true);
    for(const f of[.42,.67])this.box(g,cop,pLeft-.05,pY+pH*f,pFrontZ-.72,pW+.1,.12,.79);
    coping(pY+pH);
   }else if(style==='terrace-parapet-coping'){
    solid(.9);
    this.box(g,cop,pLeft-.14,pY+pH*.9,pFrontZ-.92,pW+.28,.13,1.02);
    this.box(g,cop,pLeft-.2,pY+pH*.9+.13,pFrontZ-1.0,pW+.4,.13,1.12);
   }else{ // simple: v17.86 shared bay-module builder (segmented coping)
    buildParapetBayRun(this.kit(clay),g,{x:pLeft,y:pY,z:pFrontZ-.65,w:pW,h:pH+.16,wall:pMat,coping:cop,dark,depth:.65});
   }
   if(input.parapetColors?.light&&!clay)
    for(const f of[.18,.82])sconce(pLeft+pW*f,pY+pH*.55,pFrontZ+.02,input.parapetColors.light);
  }
  // Side/back parapet: height follows the style; runs stop behind the front
  // parapet and inside the back run so corner faces never overlap coplanar.
  const sideMat=M('stucco',spec?spec.wing:'#F3EFE6');
  const sideCop=M('concrete',spec?spec.coping:'#CFC2A8');
  const open=style==='roof-railing-parapet'||style==='ms-louvered-parapet';
  const sideH=spec?pH*.72:pH;
  const z0=.65,z1=Math.max(z0+.5,pFrontZ-.65);
  if(open){
   // v17.90 open parapet: side/back match front height+style, rails
   // run THROUGH the corners (extended to front/back rail planes)
   // with corner posts — no corner gaps. Louver style gets side/back
   // slat rows like the front; railing style gets the mid rail.
   const dark=M('metal','#2E3238'),louver=style==='ms-louvered-parapet';
   const railTopY=pY+pH-.08,railMidY=pY+pH*.62;
   for(const sx of[pLeft,pLeft+pW-.65]){
    this.box(g,sideMat,sx,pY,z0,.65,pH*.28,z1-z0);
    const n=Math.max(4,Math.round((z1-z0)/1.4));
    for(let i2=0;i2<=n;i2++)this.box(g,dark,sx+.28,pY+pH*.28,z0+i2*(z1-z0)/n-.04,.09,pH*.68,.08,true);
    this.box(g,dark,sx+.24,railTopY,.24,.16,.1,pFrontZ-.48,true);
    if(louver){const rows=Math.max(3,Math.round(pH*.64/.38)),slatMat=M('metal','#565E68');
     for(let rI=0;rI<rows;rI++){const slat=new THREE.Mesh(UNIT_SHARP_BOX,slatMat);
      slat.scale.set(.3,.045,Math.max(.5,z1-z0-.15));slat.position.set(sx+.32,pY+pH*.32+(pH*.6)*(rI+.5)/rows,(z0+z1)/2);
      slat.rotation.z=.65;slat.receiveShadow=true;g.add(slat);}}
    else this.box(g,dark,sx+.26,railMidY,.3,.12,.07,pFrontZ-.6,true);}
   this.box(g,sideMat,pLeft+.65,pY,0,pW-1.3,pH*.28,.65);
   const nb=Math.max(4,Math.round(pW/1.4));
   for(let i2=0;i2<=nb;i2++)this.box(g,dark,pLeft+.65+i2*(pW-1.3)/nb-.04,pY+pH*.28,.28,.08,pH*.68,.09,true);
   this.box(g,dark,pLeft+.24,railTopY,.24,pW-.48,.1,.16,true);
   if(louver){const rows=Math.max(3,Math.round(pH*.64/.38)),slatMat=M('metal','#565E68');
    for(let rI=0;rI<rows;rI++){const slat=new THREE.Mesh(UNIT_SHARP_BOX,slatMat);
     slat.scale.set(Math.max(.5,pW-1.45),.045,.3);slat.position.set(pLeft+pW/2,pY+pH*.32+(pH*.6)*(rI+.5)/rows,.32);
     slat.rotation.x=-.65;slat.receiveShadow=true;g.add(slat);}}
   else this.box(g,dark,pLeft+.3,railMidY,.26,pW-.6,.07,.12,true);
   // Corner posts closing all four corners, full rail height.
   for(const cx of[pLeft+.24,pLeft+pW-.4])for(const cz of[.24,pFrontZ-.4])
    this.box(g,dark,cx,pY+pH*.28,cz,.16,pH*.72,.16,true);
  }else{
   // v17.86 same bay module on side/back runs (joints/coping/plinth).
   // v17.89 clip fix: bay run local +x must map INTO the footprint
   // (z0..z1 along depth). The old +PI/2 rotation at z0 mapped +x to
   // -z, so both side runs shot ~28ft past the rear wall (Zeeshan's
   // screenshot: floating grey bands). Left: R_y(-90) +x->+z, panel
   // face -x outward. Right: R_y(+90) +x->-z anchored at z1, panel
   // face +x outward. Back run flush to rear edge (z 0...65).
   const bayKit=this.kit(clay),bayDark=M('metal','#2E3238');
   const leftSg=new THREE.Group();leftSg.position.set(pLeft,0,z0);leftSg.rotation.y=-Math.PI/2;g.add(leftSg);
   buildParapetBayRun(bayKit,leftSg,{x:0,y:pY,z:-.65,w:z1-z0,h:sideH+.14,wall:sideMat,coping:sideCop,dark:bayDark,depth:.65});
   const rightSg=new THREE.Group();rightSg.position.set(pLeft+pW,0,z1);rightSg.rotation.y=Math.PI/2;g.add(rightSg);
   buildParapetBayRun(bayKit,rightSg,{x:0,y:pY,z:-.65,w:z1-z0,h:sideH+.14,wall:sideMat,coping:sideCop,dark:bayDark,depth:.65});
   const bg=new THREE.Group();bg.position.set(pLeft+pW-.65,0,0);bg.rotation.y=Math.PI;g.add(bg);
   buildParapetBayRun(bayKit,bg,{x:0,y:pY,z:-.65,w:pW-1.3,h:sideH+.14,wall:sideMat,coping:sideCop,dark:bayDark,depth:.65});
  }
 }
 /** OBJ + MTL export (v17.52) for Blender etc. Writes the Studio
  *  building in metres, one named object per top-level element/wall,
  *  materials with colours (Kd), opacity and emissive in the .mtl.
  *  Clipped tall-element segments are triangle-filtered to their floor
  *  band so no duplicate full-height copies land in the file. */
 async downloadObj(baseName:string,onProgress?:(stage:string)=>void):Promise<{vertices:number;faces:number;materials:number;objects:number}>{
  const base=(baseName||'facade').replace(/\.obj$/i,'');
  this.exportDepth++;
  try{
   onProgress?.('Preparing Studio 3D model…');await yieldUi();
   this.buildingGroup.updateMatrixWorld(true);this.contextGroup.updateMatrixWorld(true);
   const FT_TO_M=.3048;
   interface MatInfo{name:string;kd:[number,number,number];opacity:number;roughness:number;metalness:number;emissive:[number,number,number]|null}
   const matByKey=new Map<string,MatInfo>();
   const matName=(mat:THREE.Material):string=>{
    const std=mat as THREE.MeshStandardMaterial;
    const exact=typeof mat.userData?.__exactHex==='string'?mat.userData.__exactHex:null;
    const col=exact?new THREE.Color(exact):(std.color?std.color.clone():new THREE.Color('#CCCCCC'));
    const opacity=typeof std.opacity==='number'?std.opacity:1;
    const emissive=std.emissive&&std.emissiveIntensity>0&&mat.userData?.__archLed
     ?std.emissive.clone().multiplyScalar(Math.min(1,std.emissiveIntensity/3)):null;
    const key=[col.getHexString(),opacity.toFixed(2),emissive?emissive.getHexString():''].join('|');
    let info=matByKey.get(key);
    if(!info){
     const srgb=col.clone().convertLinearToSRGB(); // MTL Kd is sRGB; THREE colour is linear working space
     info={name:`mat_${col.getHexString()}${opacity<.99?'_glass':''}_${matByKey.size+1}`,
      kd:[srgb.r,srgb.g,srgb.b],opacity,
      roughness:typeof std.roughness==='number'?std.roughness:.9,
      metalness:typeof std.metalness==='number'?std.metalness:0,
      emissive:emissive?[emissive.r,emissive.g,emissive.b]:null};
     matByKey.set(key,info);}
    return info.name;};
   const objLines:string[]=[
    '# Facade Studio Pro — Studio 3D OBJ export',
    '# Units: metres. Companion material file: '+base+'.mtl',
    'mtllib '+base+'.mtl'];
   let vBase=0,vtBase=0,vnBase=0,faceCount=0,objectCount=0;
   const v=new THREE.Vector3(),n=new THREE.Vector3(),nm=new THREE.Matrix3();
   const fmt=(x:number)=>{const s=x.toFixed(4);return s==='-0.0000'?'0.0000':s;};
   // v17.62: landscape (grass/paving/curb/road) exports too, ground
   // clamped like GLB. Flush designKit batch queue after cloning (see
   // prepareStudioExportGroup) or batchable meshes never become children.
   const buildingClones=this.buildingGroup.children.map(c=>c.clone(true));
   const landscapeClones=this.contextGroup.children.map(c=>c.clone(true));
   flushDesignBatch();
   for(const cl of landscapeClones){const mesh=cl as THREE.Mesh;if(!mesh.isMesh)continue;const s=mesh.scale;
    if(s.x>180&&s.z>180){cl.name='Landscape_Grass_Ground';s.x=180;s.z=180;}
    else if(Math.abs(s.z-14)<.01)cl.name='Landscape_Paving_Apron';
    else if(Math.abs(s.z-.7)<.01)cl.name='Landscape_Road_Curb';
    else if(Math.abs(s.z-16)<.01)cl.name='Landscape_Road';
    cl.updateMatrixWorld(true);}
   const exportChildren=[...buildingClones,...landscapeClones];
   for(const child of exportChildren){
    expandInstancedMeshes(child as THREE.Group);child.updateMatrixWorld(true);
    const meshes:THREE.Mesh[]=[];
    child.traverse(obj=>{const mesh=obj as THREE.Mesh;if(mesh.isMesh&&mesh.geometry&&mesh.visible&&!mesh.userData?.__proContextOnly)meshes.push(mesh);});
    if(!meshes.length)continue;
    const objName=(child.name||`part_${objectCount+1}`).replace(/[^A-Za-z0-9_.-]+/g,'_');
    let wroteObject=false;
    for(const mesh of meshes){
     const geo=mesh.geometry,pos=geo.getAttribute('position');
     if(!pos)continue;
     const nor=geo.getAttribute('normal'),uv=geo.getAttribute('uv');
     const index=geo.getIndex();
     const triCount=index?Math.floor(index.count/3):Math.floor(pos.count/3);
     const mats=Array.isArray(mesh.material)?mesh.material:[mesh.material];
     const groups=geo.groups&&geo.groups.length?geo.groups:[{start:0,count:index?index.count:pos.count,materialIndex:0}];
     nm.getNormalMatrix(mesh.matrixWorld);
     const flip=mesh.matrixWorld.determinant()<0;
     // Vertices first (shared by this mesh's faces), faces per group.
     const startV=vBase,startVt=vtBase,startVn=vnBase;
     for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld).multiplyScalar(FT_TO_M);
      objLines.push(`v ${fmt(v.x)} ${fmt(v.y)} ${fmt(v.z)}`);
      if(uv)objLines.push(`vt ${fmt(uv.getX(i))} ${fmt(uv.getY(i))}`);
      if(nor){n.fromBufferAttribute(nor,i).applyMatrix3(nm).normalize();
       objLines.push(`vn ${fmt(n.x)} ${fmt(n.y)} ${fmt(n.z)}`);}
     }
     vBase+=pos.count;if(uv)vtBase+=pos.count;if(nor)vnBase+=pos.count;
     const idxAt=(k:number)=>index?index.getX(k):k;
     const worldY=(vi:number)=>{v.fromBufferAttribute(pos,vi).applyMatrix4(mesh.matrixWorld);return v;};
     for(const group of groups){
      const mat=mats[Math.min(group.materialIndex??0,mats.length-1)]??mats[0];
      const planes=(mat as THREE.Material)?.clippingPlanes??null;
      const triStart=Math.floor(group.start/3),triEnd=Math.min(triCount,Math.floor((group.start+group.count)/3));
      let wroteMat=false;
      for(let t=triStart;t<triEnd;t++){
       const a=idxAt(t*3),b=idxAt(t*3+1),c=idxAt(t*3+2);
       if(planes&&planes.length){
        const ca=worldY(a).clone(),cb=worldY(b).clone(),cc=worldY(c).clone();
        const centroid=ca.add(cb).add(cc).multiplyScalar(1/3);
        if(planes.some(pl=>pl.distanceToPoint(centroid)<-.02))continue;}
       if(!wroteObject){objLines.push(`o ${objName}`);wroteObject=true;objectCount++;}
       if(!wroteMat){objLines.push(`usemtl ${matName(mat)}`);wroteMat=true;}
       const ref=(vi:number)=>{const id=startV+vi+1;
        return uv&&nor?`${id}/${startVt+vi+1}/${startVn+vi+1}`:nor?`${id}//${startVn+vi+1}`:uv?`${id}/${startVt+vi+1}`:`${id}`;};
       objLines.push(flip?`f ${ref(a)} ${ref(c)} ${ref(b)}`:`f ${ref(a)} ${ref(b)} ${ref(c)}`);
       faceCount++;}
     }
    }
   }
   const mtlLines:string[]=['# Facade Studio Pro materials (colours; textures stay in the app / GLB)'];
   for(const info of matByKey.values()){
    mtlLines.push(`newmtl ${info.name}`);
    mtlLines.push(`Ka ${info.kd.map(x=>fmt(x*.25)).join(' ')}`);
    mtlLines.push(`Kd ${info.kd.map(fmt).join(' ')}`);
    const spec=Math.max(0,Math.min(1,(1-info.roughness)*.6+info.metalness*.3));
    mtlLines.push(`Ks ${fmt(spec)} ${fmt(spec)} ${fmt(spec)}`);
    mtlLines.push(`Ns ${fmt(Math.max(2,(1-info.roughness)*220))}`);
    if(info.emissive)mtlLines.push(`Ke ${info.emissive.map(fmt).join(' ')}`);
    mtlLines.push(`d ${fmt(info.opacity)}`);
    mtlLines.push('illum 2','');
   }
   onProgress?.('Writing OBJ + MTL…');await yieldUi();
   const objBlob=new Blob([objLines.join('\n')+'\n'],{type:'text/plain'});
   const mtlBlob=new Blob([mtlLines.join('\n')+'\n'],{type:'text/plain'});
   // Auto-download OBJ; MTL via the toast Save link (browsers block the
   // second automatic download, which looked like a stuck export).
   const url=URL.createObjectURL(objBlob);const a=document.createElement('a');
   a.href=url;a.download=base+'.obj';document.body.appendChild(a);a.click();a.remove();
   window.setTimeout(()=>URL.revokeObjectURL(url),8000);
   showExportToast(`${base}.obj ready — tap Save MTL too (both files go together).`,{links:[{label:'Save OBJ',blob:objBlob,filename:base+'.obj'},{label:'Save MTL',blob:mtlBlob,filename:base+'.mtl'}]});
   const stats={vertices:vBase,faces:faceCount,materials:matByKey.size,objects:objectCount};
   (window as unknown as{__objStatus?:string}).__objStatus=
    `done vertices=${stats.vertices} faces=${stats.faces} materials=${stats.materials} objects=${stats.objects}`;
   return stats;
  }finally{
   this.exportDepth--;

  }
 }

 /** Studio 3D is the ONLY model-export source (v17.58, Zeeshan): GLB,
  *  SKP and OBJ all write this buildingGroup as built. The old 3D
  *  tab is view-only. Clone + sanitise so the live scene is untouched:
  *  instances expanded, lines/sprites/invisible dropped, fenestra
  *  shader -> warm curtain standard material, and floor-band clipping
  *  planes BAKED by triangle filtering (same rule as OBJ) so tall
  *  elements never export as duplicate full-height copies. */
 private exportDepth=0; // >0: render loop paused so export gets the CPU (v17.59)
 private jpegTexCache=new Map<string,THREE.Texture>();
 private prepareStudioExportGroup():{group:THREE.Group;meshCount:number;materialCount:number;textureCount:number;triangles:number}{
  // v17.62: building + exact landscape (contextGroup: grass ground,
  // paving apron, curb, road; trees/plants/compound are elements and
  // already ride in buildingGroup). Only the 520ft backdrop ground is
  // clamped to 180ft so Twinmotion framing/bounds stay usable.
  const group=new THREE.Group();group.name=this.unifiedPro?'Studio 3D Pro Model':'Studio 3D Model';
  const building=this.buildingGroup.clone(true) as THREE.Group;building.name='Building';
  const landscape=this.contextGroup.clone(true) as THREE.Group;landscape.name='Landscape';
  group.add(building,landscape);
  // CRITICAL (v17.62): designKit patches Object3D.add — batchable cloned
  // meshes are QUEUED, not children, until a microtask flush. Without
  // flushing here, traverse/sanitise missed 112 meshes and they flushed
  // back mid-export with original near-white-texture materials = grey
  // in Twinmotion. Flush now, then expand instances, then sanitise.
  flushDesignBatch();
  for(const child of landscape.children){
   const mesh=child as THREE.Mesh;if(!mesh.isMesh)continue;
   const s=mesh.scale;
   if(s.x>180&&s.z>180){mesh.name='Landscape Grass Ground';s.x=180;s.z=180;}
   else if(Math.abs(s.z-14)<.01)mesh.name='Landscape Paving Apron';
   else if(Math.abs(s.z-.7)<.01)mesh.name='Landscape Road Curb';
   else if(Math.abs(s.z-16)<.01)mesh.name='Landscape Road';}
  expandInstancedMeshes(group);
  // v17.83: wall-wash light cones are view-only, never exported geometry
  {const wash:THREE.Object3D[]=[];group.traverse(o=>{if(o.name==='__wash')wash.push(o);});
   for(const o of wash)o.parent?.remove(o);}
  group.updateMatrixWorld(true);
  const curtain=new THREE.MeshStandardMaterial({color:'#E8DCC4',roughness:.6,metalness:0,side:THREE.DoubleSide});
  curtain.name='Studio3D Curtain';
  const matCache=new Map<THREE.Material,THREE.Material>();
  const exportJpegTexture=(t:THREE.Texture):THREE.Texture=>{
   // Dedupe clones sharing image+repeat (v17.60): factory clones a
   // texture per repeat variant and GLTFExporter embeds each clone's
   // image separately — that was most of the 13.7 MB preset GLB.
   const img=t.image as {width?:number;height?:number}|undefined;
   const key=`${t.source?.uuid??img?.width}|${t.repeat.x.toFixed(3)}|${t.repeat.y.toFixed(3)}|${t.offset.x}|${t.offset.y}|${t.rotation}`;
   const hit=this.jpegTexCache.get(key);if(hit)return hit;
   const c=t.clone();c.userData={...t.userData,mimeType:'image/jpeg'};c.needsUpdate=true;this.jpegTexCache.set(key,c);return c;};
  // v17.62 grey-in-Twinmotion fix: Studio albedo maps are near-white
  // neutral detail tinted ONLY by material.color. glTF carries that as
  // baseColorFactor x baseColorTexture, but Twinmotion's importer drops
  // the factor when a texture is present -> every textured part landed
  // grey/white. Bake the tint INTO the exported texture pixels (same
  // approach SKP already used) and set factor white, so colour survives
  // any importer. Cached per source image + tint.
  const bakedCache=new Map<string,THREE.Texture>();
  const bakeTint=(t:THREE.Texture,color:THREE.Color,opaque:boolean):THREE.Texture=>{
   const srgb=color.clone().convertLinearToSRGB();
   if(srgb.r>.995&&srgb.g>.995&&srgb.b>.995)return opaque?exportJpegTexture(t):t;
   const img=t.image as HTMLCanvasElement|undefined;
   if(!img||!img.width)return t;
   const key=`${t.source?.uuid??img.width}|${color.getHexString()}|${t.repeat.x.toFixed(3)}|${t.repeat.y.toFixed(3)}|${t.offset.x}|${t.offset.y}|${t.rotation}|${opaque?'jpg':'png'}`;
   const hit=bakedCache.get(key);if(hit)return hit;
   const size=Math.min(320,img.width,img.height);
   const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
   const ctx=canvas.getContext('2d',{willReadFrequently:true})!;
   ctx.drawImage(img,0,0,size,size);
   const data=ctx.getImageData(0,0,size,size),px=data.data;
   for(let i=0;i<px.length;i+=4){px[i]*=srgb.r;px[i+1]*=srgb.g;px[i+2]*=srgb.b;}
   ctx.putImageData(data,0,0);
   const out=new THREE.CanvasTexture(canvas);
   out.wrapS=t.wrapS;out.wrapT=t.wrapT;out.repeat.copy(t.repeat);out.offset.copy(t.offset);
   out.center.copy(t.center);out.rotation=t.rotation;out.anisotropy=t.anisotropy;
   out.colorSpace=THREE.SRGBColorSpace;
   if(opaque)out.userData={mimeType:'image/jpeg'};
   out.needsUpdate=true;bakedCache.set(key,out);return out;};
  let matSeq=0;const usedNames=new Set<string>();
  const uniqueName=(base:string)=>{let n=base||'Studio3D Material';if(usedNames.has(n))n=`${n} ${++matSeq}`;usedNames.add(n);return n;};
  const sanitize=(m:THREE.Material):THREE.Material=>{
   const hit=matCache.get(m);if(hit)return hit;
   let out:THREE.Material;
   if(m.userData?.__fenestra||(m as THREE.ShaderMaterial).isShaderMaterial){out=curtain;}
   else if((m as THREE.MeshStandardMaterial).isMeshStandardMaterial&&!(m as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial){
    const c=(m as THREE.MeshStandardMaterial).clone();c.clippingPlanes=null;c.clipShadows=false;
    // Export-only slimming (v17.59): roughness maps are near-constant and
    // cost a full PNG encode each; opaque colour maps go JPEG. This is
    // what made GLB feel stuck (2.9 MB / many 1024px PNGs on a laptop).
    c.roughnessMap=null;
    if(c.map){const opaque=!c.transparent&&!(c.alphaTest>0);c.userData.__bakedHex=c.color.getHexString(THREE.SRGBColorSpace);c.map=bakeTint(c.map,c.color,opaque);c.color=new THREE.Color('#FFFFFF');}
    c.metalness=Math.min(c.metalness,.25); // painted metal, not bare metal: high metalness reads grey without env
    // v17.60 PBR: per-pixel normal maps are noisy PNGs (~400 KB each at
    // 384px, 19 MB preset GLB); JPEG normals keep relief at a fraction.
    if(c.normalMap)c.normalMap=exportJpegTexture(c.normalMap);
    delete c.userData.__suOriginal;delete c.userData.__exactOriginal;
    c.name=uniqueName(c.name||`Studio3D ${(m as THREE.MeshStandardMaterial).color.getHexString()}`);out=c;}
   else{const src=m as THREE.MeshStandardMaterial;
    const srcColor=src.color?src.color.clone():new THREE.Color('#CCCCCC');
    const c=new THREE.MeshStandardMaterial({color:src.map?new THREE.Color('#FFFFFF'):srcColor,
     map:src.map?bakeTint(src.map,srcColor,!src.transparent&&!(src.alphaTest>0)):null,normalMap:src.normalMap?exportJpegTexture(src.normalMap):null,roughness:typeof src.roughness==='number'?src.roughness:.9,
     metalness:Math.min(typeof src.metalness==='number'?src.metalness:0,.25),transparent:!!src.transparent,
     opacity:typeof src.opacity==='number'?src.opacity:1,side:src.side,alphaTest:src.alphaTest||0,
     emissive:src.emissive?src.emissive.clone():new THREE.Color('#000000'),
     emissiveIntensity:src.emissiveIntensity??1});
    if(src.map)c.userData.__bakedHex=srcColor.getHexString(THREE.SRGBColorSpace);
    c.name=uniqueName(src.name||`Studio3D ${srcColor.getHexString()}`);out=c;}
   matCache.set(m,out);return out;};
  const remove:THREE.Object3D[]=[];let meshCount=0,triangles=0;
  group.traverse(obj=>{if(obj.userData?.__proContextOnly)remove.push(obj);});
  const textures=new Set<THREE.Texture>();
  group.traverse(obj=>{
   if(obj!==group&&!obj.visible){remove.push(obj);return;}
   if((obj as THREE.Line).isLine||(obj as THREE.Sprite).isSprite||(obj as THREE.Points).isPoints){remove.push(obj);return;}
   const mesh=obj as THREE.Mesh;if(!mesh.isMesh)return;
   const geo=mesh.geometry,pos=geo?.getAttribute('position');
   if(!pos){remove.push(mesh);return;}
   const origMats=Array.isArray(mesh.material)?mesh.material:[mesh.material];
   const planes=origMats.flatMap(m=>m?.clippingPlanes??[]);
   if(planes.length){
    const g=geo.clone();const index=g.getIndex();
    const groups=g.groups&&g.groups.length?g.groups:[{start:0,count:index?index.count:pos.count,materialIndex:0}];
    const kept:number[]=[];const newGroups:{start:number;count:number;materialIndex:number}[]=[];
    const v=new THREE.Vector3(),centroid=new THREE.Vector3();
    for(const gr of groups){
     const start=kept.length;
     for(let i=gr.start;i+2<gr.start+gr.count;i+=3){
      const ids=[0,1,2].map(k=>index?index.getX(i+k):i+k);
      centroid.set(0,0,0);
      for(const id of ids){v.fromBufferAttribute(pos,id).applyMatrix4(mesh.matrixWorld);centroid.add(v);}
      centroid.multiplyScalar(1/3);
      if(planes.some(pl=>pl.distanceToPoint(centroid)<-.02))continue;
      kept.push(ids[0],ids[1],ids[2]);}
     if(kept.length>start)newGroups.push({start,count:kept.length-start,materialIndex:gr.materialIndex??0});}
    if(!kept.length){remove.push(mesh);g.dispose();return;}
    g.setIndex(kept);g.groups=newGroups;mesh.geometry=g;}
   mesh.material=Array.isArray(mesh.material)?mesh.material.map(sanitize):sanitize(mesh.material);
   const mats=Array.isArray(mesh.material)?mesh.material:[mesh.material];
   for(const m of mats){const std=m as THREE.MeshStandardMaterial;
    // Count every slot GLTFExporter writes (map + normal + emissive +
    // ao + bump; metal/rough combine into ONE texture). Counting only
    // .map under-reported the status (105 vs 157 in the file).
    for(const t of[std.map,std.normalMap,std.emissiveMap,std.aoMap,std.bumpMap])if(t)textures.add(t);
    if(std.metalnessMap||std.roughnessMap)textures.add((std.metalnessMap??std.roughnessMap) as THREE.Texture);}
   if(!mesh.name)mesh.name=(mesh.parent&&mesh.parent!==group&&mesh.parent.name)?mesh.parent.name:'Studio3D Part';
   meshCount++;
   const idx=mesh.geometry.getIndex();
   triangles+=Math.floor((idx?idx.count:mesh.geometry.getAttribute('position').count)/3);});
  for(const o of remove)o.parent?.remove(o);
  group.updateMatrixWorld(true);
  return{group,meshCount,materialCount:new Set(matCache.values()).size,textureCount:textures.size,triangles};}
 private async withExportPause<T>(fn:()=>Promise<T>):Promise<T>{
  this.exportDepth++;
  try{return await fn();}
  finally{this.exportDepth--;}}
 private downloadBlob(blob:Blob,filename:string){downloadWithSaveLink(blob,filename);}
 /** GLB (Twinmotion/Blender) from Studio 3D, metres, textures embedded. */
 async downloadGlb(fileName:string,onProgress?:(stage:string)=>void):Promise<{bytes:number;meshCount:number;materialCount:number;textureCount:number;triangles:number}>{
  const w=window as unknown as{__glbStatus?:string};w.__glbStatus='started:Studio3D';
  try{
   return await this.withExportPause(async()=>{
    onProgress?.('Preparing Studio 3D model…');await yieldUi();
    const prep=this.prepareStudioExportGroup();
    prep.group.scale.setScalar(.3048);prep.group.updateMatrixWorld(true);
    onProgress?.(`Encoding GLB (${prep.meshCount} parts, textures capped 320px)…`);await yieldUi();
    const result=await withTimeout(new GLTFExporter().parseAsync(prep.group,{binary:true,maxTextureSize:320}),90000,'GLB export');
    onProgress?.('Saving GLB…');
    const buffer=result as ArrayBuffer;
    this.downloadBlob(new Blob([buffer],{type:'model/gltf-binary'}),fileName||'facade-studio3d.glb');
    // Authoritative texture count = textures array in the exported GLB's
    // JSON chunk (exporter dedupes/variants differ from scene counting).
    let glbTextureCount=prep.textureCount;
    try{const dv=new DataView(buffer);
     if(dv.getUint32(0,true)===0x46546c67){const jsonLen=dv.getUint32(12,true);
      const json=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,jsonLen))) as{textures?:unknown[]};
      if(Array.isArray(json.textures))glbTextureCount=json.textures.length;}}catch{/* keep prep count */}
    const stats={bytes:buffer.byteLength,meshCount:prep.meshCount,materialCount:prep.materialCount,textureCount:glbTextureCount,triangles:prep.triangles};
    w.__glbStatus=`done:Studio3D ${stats.meshCount} meshes,${stats.materialCount} materials,${stats.textureCount} textures,${stats.triangles} triangles,${stats.bytes} bytes`;
    return stats;});}
  catch(err){const msg=err instanceof Error?err.message:String(err);w.__glbStatus=`error:Studio3D ${msg}`;showExportToast(`GLB export failed: ${msg}`,{error:true});throw err;}}
 /** SketchUp Free .skp from Studio 3D, real inches, groups preserved. */
 async downloadSkp(fileName:string,onProgress?:(stage:string)=>void):Promise<{bytes:number;meshCount:number;faceCount:number;groupCount:number;materialCount:number;textureCount:number}>{
  const w=window as unknown as{__skpStatus?:string};w.__skpStatus='started:Studio3D';
  try{
   return await this.withExportPause(async()=>{
    onProgress?.('Preparing Studio 3D model…');await yieldUi();
    const prep=this.prepareStudioExportGroup();
    const title=(fileName||'facade-studio3d').replace(/\.skp$/i,'').replace(/[-_]+/g,' ');
    const{blob,stats}=await withTimeout(exportGroupToSketchUp(prep.group,title,ph=>{w.__skpStatus=`phase:Studio3D ${ph}`;onProgress?.(`Writing SKP — ${ph}…`);}),180000,'SKP export');
    onProgress?.('Saving SKP…');
    this.downloadBlob(blob,fileName||'facade-studio3d.skp');
    w.__skpStatus=`done:Studio3D ${stats.meshCount} meshes,${stats.faceCount} faces,${stats.groupCount} groups,${stats.materialCount} materials,${stats.textureCount} textures,${stats.bytes} bytes,boundsFt=${stats.boundsFt.map(n=>n.toFixed(2)).join('x')}`;
    return stats;});}
  catch(err){const msg=err instanceof Error?err.message:String(err);w.__skpStatus=`error:Studio3D ${msg}`;showExportToast(`SKP export failed: ${msg}`,{error:true});throw err;}}
 private buildSite(W:number,D:number,clay:boolean,elements:readonly FacadeElement[]=[]) {
  const pro=this.unifiedPro&&!clay;
  // v17.90 site: ONE compound line (compoundZ=D+12.6, shared with
  // buildGate/premium via ElBox.compoundZ), compound wall ALWAYS built
  // (was suppressed when a gate existed, so gates floated; also absent
  // in clay/non-Pro/greenery-off), narrower road, richer ground,
  // rear/side paving + compound returns, trees out of the facade
  // sightline, neighbour/hedge/tree-line horizon (context-only).
  const compoundZ=D+12.6,lx=-5,rx=W+5,rearZ=-6.5;
  const ground=new THREE.Mesh(UNIT_SHARP_BOX,this.pbr.getMaterial('stucco',clay?'#ECEEF2':pro?'#75975A':'#6F9250',{repeatX:110,repeatY:110,clay,roughness:.97}));
  ground.scale.set(380,.2,380);ground.position.set(W/2,-.1,D/2);ground.receiveShadow=true;ground.name='Landscape Grass Ground';this.contextGroup.add(ground);
  const M=(kind:ArchSurfaceKind,hex:string,roughness=.92)=>this.pbr.getMaterial(kind,hex,{clay,roughness});
  const markContext=(o:THREE.Object3D)=>o.traverse(c=>{c.userData.__proContextOnly=true;});
  // Driveway apron (building -> compound -> curb) + paving grooves
  // offset clear of the apron top (no z-fight).
  this.box(this.contextGroup,this.pbr.getMaterial('paving',pro?'#D8D0BE':'#E3DED2',{repeatX:(W+12)/SURFACE_TILE_FT.paving,repeatY:14/SURFACE_TILE_FT.paving,clay}),-6,0,D,W+12,.14,14);
  if(!clay)for(let gz=D+1.75;gz<D+13.5;gz+=1.75)
   this.box(this.contextGroup,M('concrete','#B4A98F',.9),-6,.145,gz,W+12,.02,.07,true);
  // Rear + side paving inside the compound returns.
  this.box(this.contextGroup,this.pbr.getMaterial('paving','#D3C9B2',{repeatX:(W+10)/SURFACE_TILE_FT.paving,repeatY:6.5/SURFACE_TILE_FT.paving,clay}),lx,0,rearZ,W+10,.12,6.5);
  this.box(this.contextGroup,M('paving','#D8CFBA',.9),lx,0,0,5,.1,D);
  this.box(this.contextGroup,M('paving','#D8CFBA',.9),W,0,0,5,.1,D);
  // Curb, narrower road (16ft, was 24), far curb + sidewalk + verge.
  this.box(this.contextGroup,this.pbr.getMaterial('concrete','#C9C4BA',{repeatX:(W+140)/SURFACE_TILE_FT.concrete,repeatY:.25,clay}),-70,0,D+14,W+140,.36,.7);
  this.box(this.contextGroup,this.pbr.getMaterial('concrete',clay?'#DDE1E7':'#32363D',{repeatX:(W+170)/SURFACE_TILE_FT.concrete,repeatY:16/SURFACE_TILE_FT.concrete,clay,roughness:.92}),-85,-.04,D+14.7,W+170,.12,16,true);
  this.box(this.contextGroup,M('concrete','#C9C4BA',.9),-70,0,D+30.7,W+140,.34,.7);
  this.box(this.contextGroup,M('paving','#CFC6B0',.92),-70,0,D+31.4,W+140,.16,4.2);
  if(!clay)for(let x=-60;x<W+60;x+=10)
   this.box(this.contextGroup,M('concrete','#E8E2D2',.8),x,.09,D+22.4,3.2,.03,.28,true);
  // ---- Compound wall: segments fill everything EXCEPT gate spans,
  // piers at segment ends, side returns + rear wall enclose the plot.
  const wall=M('stone','#E4DCC8',.85),cop=M('concrete','#B9AE97',.8);
  const gateSpans=elements
   .filter(e=>(e.side??'front')==='front'&&ELEMENT_CATEGORY_BY_KIND[e.kind]==='gates-compound'&&e.kind!=='checkered-ramp-steps')
   .map(e=>({a:Math.max(lx,e.xInches*IN),b:Math.min(rx,(e.xInches+e.widthInches)*IN),
     z:e.projectionInches!==undefined?D+Math.max(0,Math.min(16,e.projectionInches*IN)):compoundZ}))
   .filter(g=>g.b-g.a>.3).sort((a,b)=>a.a-b.a);
  const spans=gateSpans.length?gateSpans:[{a:W/2-Math.min(13,Math.max(9,W*.38))/2,b:W/2+Math.min(13,Math.max(9,W*.38))/2,z:compoundZ}];
  const segs:[number,number][]=[];let cur=lx;
  for(const g of spans){if(g.a>cur)segs.push([cur,g.a]);cur=Math.max(cur,g.b);}
  if(cur<rx)segs.push([cur,rx]);
  const pierXs=new Set<number>([lx,rx-.55]);
  for(const[a,b]of segs){if(b-a<.4)continue;
   this.box(this.contextGroup,wall,a,0,compoundZ,b-a,3.1,.65);
   this.box(this.contextGroup,cop,a-.12,3.1,compoundZ-.12,b-a+.24,.22,.9);
   pierXs.add(a);pierXs.add(b-.55);}
  for(const px of pierXs){
   this.box(this.contextGroup,wall,px,0,compoundZ-.18,.55,3.85,1.0);
   this.box(this.contextGroup,cop,px-.1,3.85,compoundZ-.28,.75,.22,1.2);}
  // Returns from compound line to an explicitly-projected gate line.
  for(const g of spans)if(Math.abs(g.z-compoundZ)>1)
   for(const gx of[g.a,g.b-.5]){
    const z0=Math.min(g.z,compoundZ),z1=Math.max(g.z,compoundZ);
    this.box(this.contextGroup,wall,gx,0,z0,.5,3.1,z1-z0);
    this.box(this.contextGroup,cop,gx-.08,3.1,z0,.66,.2,z1-z0);}
  // Side returns + rear compound wall.
  for(const sx of[lx,rx-.65]){
   this.box(this.contextGroup,wall,sx,0,rearZ,.65,3.1,compoundZ-rearZ);
   this.box(this.contextGroup,cop,sx-.12,3.1,rearZ-.1,.9,.22,compoundZ-rearZ+.2);}
  this.box(this.contextGroup,wall,lx,0,rearZ,W+10,3.1,.65);
  this.box(this.contextGroup,cop,lx-.12,3.1,rearZ-.12,W+10.24,.22,.9);
  for(const px of[lx,rx-.55]){
   this.box(this.contextGroup,wall,px,0,rearZ-.18,.55,3.85,1.0);
   this.box(this.contextGroup,cop,px-.1,3.85,rearZ-.28,.75,.22,1.2);}
  // Contact shadow at the plinth (context-only, never exported).
  if(pro&&this.depthOn){
   const csMat=new THREE.MeshBasicMaterial({color:'#1E2A18',transparent:true,opacity:.2,depthWrite:false});
   const cs=(x:number,z:number,w:number,d:number)=>{const m=new THREE.Mesh(UNIT_SHARP_BOX,csMat);
    m.scale.set(w,.03,d);m.position.set(x+w/2,.16,z+d/2);m.renderOrder=2;m.name='ContactShadow';
    m.userData.__proContextOnly=true;this.contextGroup.add(m);};
   cs(-1.2,D-.2,W+2.4,1.7);cs(-1.4,-.2,1.4,D+.2);cs(W,-.2,1.4,D+.2);cs(-1.2,-1.5,W+2.4,1.5);}
  if(!pro)return;
  // ---- Studio 3D Pro landscape dressing. Near dressing exports;
  // distant backdrop is context-only (marked, export-stripped).
  // Mowing stripes beside the building only (never under the apron).
  for(let i=0;i<7;i++){
   const hex=i%2?'#7C9A5E':'#8CA96E';
   this.box(this.contextGroup,M('stucco',hex,.98),-24.2+i*2.6,.015,rearZ,2.6,.05,D-rearZ-.5);
   this.box(this.contextGroup,M('stucco',hex,.98),W+6.4+i*2.6,.015,rearZ,2.6,.05,D-rearZ-.5);
  }
  if(this.greeneryOn){
   // Hedge rows inside the compound corners
   for(const hx of[-3.6,W+.6])for(let i=0;i<4;i++){
    const sh=buildShrubPlant(1.05,17+i+(hx>0?40:0));sh.position.set(hx+i*1.55,1.0,D+11.2);sh.name='Pro Hedge Shrub';this.contextGroup.add(sh);}
   // Planter beds flanking the entrance apron
   for(const side of[-1,1]as const){
    const bx=side<0?-4.6:W+1.2;
    this.box(this.contextGroup,M('stone','#CBBFA4',.85),bx,.14,D+8.2,3.4,.85,3.6);
    this.box(this.contextGroup,M('stucco','#4A3B2C',1),bx+.18,.92,D+8.38,3.04,.14,3.24);
    const ag=buildAgavePlant(1.05,side<0?7:9);ag.position.set(bx+.85,1.0,D+9.1);ag.name='Pro Planter Agave';this.contextGroup.add(ag);
    const gr=buildFountainGrass(1.35,side<0?11:13);gr.position.set(bx+2.45,1.0,D+10.4);gr.name='Pro Planter Grass';this.contextGroup.add(gr);
    const tr=buildTropicalPlant(1.15,side<0?19:23);tr.position.set(bx+1.7,1.0,D+11.0);tr.name='Pro Planter Tropical';this.contextGroup.add(tr);
   }
   // Street trees OUT of the facade sightline, fuller canopies.
   const neem=buildNeemTree(Math.min(21,Math.max(15,this.dims.H*.55)),9,31);neem.position.set(-27,0,D+2);neem.name='Pro Neem Tree';this.contextGroup.add(neem);
   const palm=buildPalmTree(Math.min(24,Math.max(17,this.dims.H*.62)),9,37);palm.position.set(W+27,0,D+2);palm.name='Pro Palm Tree';this.contextGroup.add(palm);
   const neem2=buildNeemTree(16,10,41);neem2.position.set(W+22,0,D-10);neem2.name='Pro Side Tree';this.contextGroup.add(neem2);
   const neem3=buildNeemTree(15,10,43);neem3.position.set(-21,0,-4);neem3.name='Pro Side Tree L';this.contextGroup.add(neem3);
  }
  // Distant context only (never exported): neighbour masses with
  // pitched roofs + windows, hedge rows and a tree line closing the
  // horizon on rear/sides/across-road. Distinct material hexes so
  // auto-batching never mixes backdrop into exported site buckets.
  const backdrop=new THREE.Group();backdrop.name='Pro Distant Context';
  backdrop.userData.__batchLocalOnly=true; // batch inside backdrop so context-marking covers instanced buckets
  const nWall=M('stucco','#E9E2D2',.94),nWall2=M('stucco','#DFDCD2',.94),
   nRoof=M('brick','#B08A74',.9),nRoof2=M('concrete','#9AA0A4',.9),nWin=M('glass','#6A7680',.4); /* desaturated distant context */
  const neighbour=(cx:number,cz:number,w:number,h:number,d:number,mat:THREE.Material,roof:THREE.Material)=>{
   this.box(backdrop,mat,cx-w/2,0,cz-d/2,w,h,d);
   for(const sd of[-1,1]){const slab=new THREE.Mesh(UNIT_SHARP_BOX,roof);
    slab.scale.set(w*.58,.35,d+1.2);slab.position.set(cx+sd*w*.24,h+w*.13,cz);
    slab.rotation.z=-sd*.52;slab.receiveShadow=true;backdrop.add(slab);}
   const cols=Math.max(2,Math.round(w/6));
   for(let i=0;i<cols;i++)for(const fy of[.32,.66])
    this.box(backdrop,nWin,cx-w/2+(i+.5)*w/cols-1,h*fy,cz+d/2,2,2.6,.15,true);};
  neighbour(-92,-34,24,12,18,nWall,nRoof);
  neighbour(W+94,-30,26,13,18,nWall2,nRoof2);
  neighbour(-30,-78,28,12,18,nWall2,nRoof);
  neighbour(W+34,-80,24,14,18,nWall,nRoof2);
  neighbour(-96,D+88,26,12,18,nWall2,nRoof2);
  neighbour(W+100,D+90,28,13,18,nWall,nRoof);
  if(this.greeneryOn){
   for(let i=0;i<9;i++){const t=buildNeemTree(13+(i%3)*2.5,9,61+i*3);t.position.set(-64+i*((W+128)/8),0,-30-(i%2)*6);backdrop.add(t);}
   for(let i=0;i<4;i++){
    const t1=buildNeemTree(12+(i%2)*3,8,91+i*3);t1.position.set(-34,0,-24+i*16);backdrop.add(t1);
    const t2=buildNeemTree(12+((i+1)%2)*3,8,101+i*3);t2.position.set(W+34,0,-20+i*16);backdrop.add(t2);}
   for(let i=0;i<10;i++){const sh=buildShrubPlant(1.6,201+i);sh.position.set(-45+i*((W+90)/9),1.4,-24);backdrop.add(sh);}
   for(let i=0;i<6;i++){
    const s1=buildShrubPlant(1.5,231+i);s1.position.set(-28,1.3,-18+i*13);backdrop.add(s1);
    const s2=buildShrubPlant(1.5,241+i);s2.position.set(W+28,1.3,-14+i*13);backdrop.add(s2);}
  }
  // Backdrop is distant context: quarter leaf instances, no shadows.
  backdrop.traverse(o=>{const mesh=o as THREE.Mesh;if(!mesh.isMesh)return;mesh.castShadow=false;
   const im=o as THREE.InstancedMesh;if(im.isInstancedMesh&&im.count>8){
    const keep=Math.max(4,Math.ceil(im.count/4)),m4=new THREE.Matrix4(),col=new THREE.Color();
    for(let i2=0;i2<keep;i2++){im.getMatrixAt(i2*4,m4);im.setMatrixAt(i2,m4);
     if(im.instanceColor){im.getColorAt(i2*4,col);im.setColorAt(i2,col);}}
    im.count=keep;im.instanceMatrix.needsUpdate=true;if(im.instanceColor)im.instanceColor.needsUpdate=true;}});
  this.contextGroup.add(backdrop);
  flushDesignBatch(); // queued backdrop boxes must exist before marking
  markContext(backdrop);
 }
 private led(hex?:string){const m=this.pbr.getEmissiveLedMaterial(2.8,hex);if(!this.ledMaterials.includes(m))this.ledMaterials.push(m);return m;}
 private box(parent:THREE.Object3D,mat:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number,sharp=false){
  if(w<=.01||h<=.01||d<=.01)return;
  // v17.86 small-part LOD: bevel on a thin strip is sub-pixel tris.
  const sd0=[w,h,d].sort((a,b)=>a-b);const useSharp=sharp||(sd0[0]<.1&&sd0[1]<.35);
  const m=new THREE.Mesh(useSharp?UNIT_SHARP_BOX:UNIT_BEVEL_BOX,mat);m.scale.set(w,h,d);m.position.set(x+w/2,y+h/2,z+d/2);
  if(mat.transparent)m.renderOrder=4; // rail/window glass after fenestra, depthWrite off in material
  // Shadow discipline: thin bars/strips (lattice, grooves, LED) don't cast —
  // hundreds of tiny casters cost a second full shadow pass for nothing.
  const sd=[w,h,d].sort((a,b)=>a-b);m.castShadow=!mat.transparent&&sd[1]>.12&&!(sd[0]<=.07&&sd[1]<=.22)&&sd[1]*sd[2]>.06;
  m.receiveShadow=true;parent.add(m);}
 /** v17.94 extruded plan polygon (inches, x west->east, z rear->front)
  *  as a horizontal slab/plinth between yBot and yBot+h (feet). The cut
  *  void contains NO geometry — slab follows the footprint exactly. */
 private polySlab(parent:THREE.Object3D,mat:THREE.Material,poly:readonly PlanPoint[],yBot:number,h:number,name='SlabPolygon'){
  if(poly.length<3||h<=.01)return;
  const shape=new THREE.Shape();
  poly.forEach((q,i)=>i===0?shape.moveTo(q.x*IN,q.z*IN):shape.lineTo(q.x*IN,q.z*IN));
  shape.closePath();
  const geo=new THREE.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false});
  geo.rotateX(Math.PI/2); // shape (x,zPlan) -> world (x, -extrude, zPlan)
  const pos=geo.getAttribute('position'),uv=geo.getAttribute('uv');
  if(uv)for(let i=0;i<pos.count;i++)uv.setXY(i,pos.getX(i)/12,pos.getZ(i)/12);
  const mesh=new THREE.Mesh(geo,mat);mesh.name=name;mesh.position.y=yBot+h;
  mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);}
 /** Wall/parapet/fascia box along a plan edge (feet), thickness centred
  *  on the edge or inset toward `toward` (polygon centroid). */
 private edgeBox(parent:THREE.Object3D,mat:THREE.Material,ax:number,az:number,bx:number,bz:number,y:number,h:number,th:number,name='CutEdgeWall',toward?:{x:number;z:number}){
  const len=Math.hypot(bx-ax,bz-az);if(len<.05||h<=.01)return;
  let mx=(ax+bx)/2,mz=(az+bz)/2;
  if(toward){const nx=-(bz-az)/len,nz=(bx-ax)/len;const sgn=(toward.x-mx)*nx+(toward.z-mz)*nz>=0?1:-1;mx+=nx*sgn*th/2;mz+=nz*sgn*th/2;}
  const m=new THREE.Mesh(UNIT_SHARP_BOX,mat);m.name=name;m.scale.set(len,h,th);
  m.position.set(mx,y+h/2,mz);m.rotation.y=-Math.atan2(bz-az,bx-ax);
  m.castShadow=true;m.receiveShadow=true;parent.add(m);}
 private cyl(parent:THREE.Object3D,mat:THREE.Material,cx:number,yBot:number,cz:number,r:number,h:number){const m=new THREE.Mesh(r<.09?UNIT_CYLINDER_LO:UNIT_CYLINDER,mat);m.scale.set(r,h,r);m.position.set(cx,yBot+h/2,cz);m.castShadow=!mat.transparent&&r>.12&&h>.25;m.receiveShadow=true;parent.add(m);}
 private sphere(parent:THREE.Object3D,mat:THREE.Material,cx:number,cy:number,cz:number,r:number){const m=new THREE.Mesh(r<.16?UNIT_SPHERE_LO:UNIT_SPHERE,mat);m.scale.setScalar(Math.max(.05,r));m.position.set(cx,cy,cz);m.castShadow=!mat.transparent&&r>.14;m.receiveShadow=true;parent.add(m);}
 private dprCap(){const cap=(this.deviceTier==='phone'?[1.5,1.25,1,1]:this.deviceTier==='tablet'?[1.35,1.25,1.1,1]:[2,1.5,1.25,1])[this.qualityTier];return Math.max(.8,Math.min(window.devicePixelRatio||1,cap)*this.perfScale);}
 /** Dynamic quality by mesh count: shadow map / DPR / bloom scale down on
  * heavy scenes, and a caster-discipline pass strips tiny/transparent
  * casters (incl. direct builder meshes that bypass the kit rules). */
 private applyDynamicQuality(){
  flushDesignBatch(); // v17.79: queued batch meshes must exist before counting casters/meshes
  let meshes=0,tris=0,transparent=0;
  const count=(root:THREE.Group)=>root.traverse(obj=>{const mesh=obj as THREE.Mesh;if(!mesh.isMesh)return;meshes++;
   const geo=mesh.geometry;if(geo){const idx=geo.getIndex();const per=idx?idx.count/3:(geo.getAttribute('position')?.count??0)/3;
    tris+=per*((mesh as THREE.InstancedMesh).isInstancedMesh?(mesh as THREE.InstancedMesh).count:1);}
   if((mesh.material as THREE.Material)?.transparent)transparent++;
   if(obj.name==='__wash'&&mesh.material&&!Array.isArray(mesh.material))this.washMats.push(mesh.material as THREE.MeshBasicMaterial);});
  this.washMats.length=0;
  count(this.buildingGroup);count(this.contextGroup);
  this.meshCount=meshes;this.triCount=Math.round(tris);this.transparentCount=transparent;
  // v17.86 quality by draws + triangles + transparent overdraw, not draws alone.
  this.qualityTier=meshes>2300||tris>1400000?3:meshes>1500||tris>850000||transparent>260?2:meshes>800||tris>450000||transparent>140?1:0;
  const strict=this.qualityTier>=2||this.deviceTier!=='desktop';
  const discipline=(root:THREE.Group)=>root.traverse(obj=>{
   const mesh=obj as THREE.Mesh;if(!mesh.isMesh||!mesh.castShadow)return;
   const mat=mesh.material as THREE.Material;
   if(mat?.transparent){mesh.castShadow=false;return;}
   const geo=mesh.geometry;if(!geo)return;
   if(!geo.boundingBox)geo.computeBoundingBox();
   const bs=geo.boundingBox!.getSize(new THREE.Vector3());
   const sd=[Math.abs(mesh.scale.x)*bs.x,Math.abs(mesh.scale.y)*bs.y,Math.abs(mesh.scale.z)*bs.z].sort((a,b)=>a-b);
   if(sd[1]<=.12||(sd[0]<=.07&&sd[1]<=.22)||(strict&&((sd[1]<=.2&&sd[2]<3)||(sd[0]<=.1&&sd[1]<=.3))))mesh.castShadow=false;});
  discipline(this.buildingGroup);discipline(this.contextGroup);
  let casters=0;
  const countCasters=(root:THREE.Group)=>root.traverse(obj=>{const mesh=obj as THREE.Mesh;if(mesh.isMesh&&mesh.castShadow)casters++;});
  countCasters(this.buildingGroup);countCasters(this.contextGroup);
  this.casterCount=casters;
  const sm=(this.deviceTier==='phone'?[1024,1024,512,512]:this.deviceTier==='tablet'?[1024,1024,1024,512]:[2048,1024,1024,512])[this.qualityTier];
  if(this.sunLight.shadow.mapSize.x!==sm){
   this.sunLight.shadow.mapSize.set(sm,sm);
   this.sunLight.shadow.map?.dispose();this.sunLight.shadow.map=null;this.shadowDirty=true;}
  const w=Math.max(2,this.container.clientWidth),h=Math.max(2,this.container.clientHeight);
  this.renderer.setPixelRatio(this.dprCap());this.renderer.setSize(w,h,false);
  this.composer.setPixelRatio(this.dprCap());this.composer.setSize(w,h);this.bloomPass.setSize(w,h);this.aoComposer?.setSize(w,h);
  this.onQualityChange?.({tier:this.qualityTier,meshCount:this.meshCount,casterCount:this.casterCount,bloomTierOk:true /* v17.85 bloom runs every tier, scaled on heavy scenes */,small:this.small,deviceTier:this.deviceTier});
  (window as unknown as{__archQuality?:unknown}).__archQuality={tier:this.qualityTier,draws:this.meshCount,casters:this.casterCount,triangles:this.triCount,transparent:this.transparentCount,batch:getDesignBatchStats()};
 }
 applyLighting(next:Partial<ArchLightingState>,force=false){
  const styleChanged=next.style!==undefined&&next.style!==this.lightState.style;
  this.lightState={...this.lightState,...next};
  if(styleChanged&&this.lastInput&&!force){this.setSceneData(this.lastInput,true);return;}
  const{timeOfDay,sunAzimuthDeg,sunElevationDeg,sunIntensity,style,bloomEnabled,aoEnabled,handRendered}=this.lightState,clay=style==='clay';
  const elev=sunElevationDeg??sunElevationForHour(timeOfDay);
  const sunDir=new THREE.Vector3().setFromSphericalCoords(1,THREE.MathUtils.degToRad(90-elev),THREE.MathUtils.degToRad(sunAzimuthDeg));this.sunDirWorld.copy(sunDir);
  const upd=(sky:Sky)=>{const u=sky.material.uniforms,golden=Math.max(0,1-Math.abs(elev-10)/18);u.turbidity.value=clay?1.2:1.15+golden*2.4;u.rayleigh.value=clay?.3:.75+golden*.9;u.mieCoefficient.value=.0012+golden*.0035;u.mieDirectionalG.value=.8;u.sunPosition.value.copy(sunDir);};
  this.sky.visible=false;this.skyDome.visible=!clay;upd(this.sky);upd(this.sky.userData.probeSky as Sky);
  const{W,H,D}=this.dims,dist=Math.max(W,H,D)*3;
  this.sunLight.position.set(W/2+sunDir.x*dist,Math.max(4,H*.4+sunDir.y*dist),D/2+sunDir.z*dist);
  const warm=Math.max(0,Math.min(1,(30-elev)/26)),dusk=Math.max(0,Math.min(1,(9-elev)/11)),sinElev=Math.sin(THREE.MathUtils.degToRad(Math.max(0,elev)));
  this.scene.fog=null; // v17.61: fog removed entirely, all styles/times
  if(clay){this.scene.background=new THREE.Color('#DFE6EF');this.sunLight.color.set('#FFFFFF');
   this.sunLight.intensity=THREE.MathUtils.lerp(3.0,2.7,sinElev)*sunIntensity;this.hemiLight.color.set('#EEF2F7');this.hemiLight.groundColor.set('#9AA4B2');this.hemiLight.intensity=THREE.MathUtils.lerp(.55,.4,sinElev);this.renderer.toneMappingExposure=THREE.MathUtils.lerp(.86,.76,sinElev);this.envIntensity=.02;this.scene.environmentIntensity=.02;this.bloomPass.enabled=false;this.aoComposer?.setBloom(0);}
  else{this.scene.background=null;
   // California-clear: neutral-warm sun, deep blue sky, strong sky/ground
   // bounce so shade stays readable, no haze wash. Colour temp warms only
   // as elevation genuinely drops (golden/dusk), not at 2:30 PM.
   this.sunLight.color.copy(new THREE.Color('#FFF6EA').lerp(new THREE.Color('#FFB066'),warm).lerp(new THREE.Color('#5A74A8'),dusk));
   this.sunLight.intensity=THREE.MathUtils.lerp(2.9*Math.pow(Math.max(.04,sinElev),.35),.55,dusk)*sunIntensity;
   this.hemiLight.color.copy(new THREE.Color('#D6EBFF').lerp(new THREE.Color('#2B3C5E'),dusk));this.hemiLight.groundColor.copy(new THREE.Color('#9A8B74').lerp(new THREE.Color('#1A202C'),dusk));this.hemiLight.intensity=THREE.MathUtils.lerp(.5,.28,dusk);
   {const u=this.skyDome.material.uniforms;
   u.top.value.copy(new THREE.Color('#3A86D6').lerp(new THREE.Color('#4A7DB0'),warm).lerp(new THREE.Color('#0D1B36'),dusk));
   u.mid.value.copy(new THREE.Color('#86C2F2').lerp(new THREE.Color('#E8A868'),warm*.8).lerp(new THREE.Color('#24365A'),dusk));
   u.bot.value.copy(new THREE.Color('#DFF2FF').lerp(new THREE.Color('#FFD9A8'),warm).lerp(new THREE.Color('#33415E'),dusk));
   if(u.uCloud)u.uCloud.value=1-dusk;}
   this.renderer.toneMappingExposure=this.unifiedPro?THREE.MathUtils.lerp(1.18,1.02,dusk):THREE.MathUtils.lerp(1.08,.96,dusk);this.envIntensity=this.unifiedPro?THREE.MathUtils.lerp(.7,.24,dusk):THREE.MathUtils.lerp(.42,.14,dusk); /* v17.90 env up, exposure down = contrast not wash */this.scene.environmentIntensity=this.envIntensity;this.bloomPass.enabled=!this.unifiedPro&&bloomEnabled&&this.deviceTier==='desktop'&&this.qualityTier<2;this.bloomPass.strength=(.02+warm*.04+dusk*.4)*(this.qualityTier===1?.7:1);this.bloomPass.threshold=2.6-dusk*1.6;
   if(this.unifiedPro){this.hemiLight.color.copy(new THREE.Color('#FFF3DE').lerp(new THREE.Color('#2B3C5E'),dusk));this.hemiLight.groundColor.copy(new THREE.Color('#C4A87E').lerp(new THREE.Color('#1A202C'),dusk));this.hemiLight.intensity=THREE.MathUtils.lerp(.58,.32,dusk);this.sunLight.intensity*=1.16;
    // Depth Off = flat: no AO/contact depth, softer shadow presence.
    this.aoComposer?.setAoEnabled(this.depthOn&&aoEnabled!==false);this.aoComposer?.setHandRendered(!!handRendered);this.aoComposer?.setBloom(bloomEnabled?(.95+warm*.45+dusk*1.25)*(this.qualityTier>=3?.6:this.qualityTier===2?.8:1):0,1.08-warm*.15-dusk*.33,.72+dusk*.18);}}
   // v17.85: visible bloom all tiers (touch = fewer mip levels)
  for(const m of this.ledMaterials)m.emissiveIntensity=clay?.4:2.7+warm*1.1+dusk*2.6; // v17.85 LEDs must cross bloom threshold even at 2:30pm
  // v17.86 wash cones scale with dusk (invisible-ish at noon, glow at dusk);
  // rim light tracks opposite the sun so glass/edges keep a cool rim.
  for(const m of this.washMats)m.opacity=(m.userData.__washBase??(m.userData.__washBase=m.opacity))*(clay?0:.3+warm*.55+dusk*1.9);
  if(this.rimLight){this.rimLight.position.set(W/2-sunDir.x*70,26+H*.25,D/2-sunDir.z*70);this.rimLight.intensity=clay?.12:.3+warm*.25+dusk*.5;
   this.rimLight.color.copy(new THREE.Color('#CFE4FA').lerp(new THREE.Color('#8FA8D8'),dusk));}
  this.fenestraWarm=clay?0:Math.max(warm*.65,dusk);
  updateFenestraShared(this.activeCam,this.fenestraWarm);if(!this.pmremDirty)this.pmremDirtyAt=performance.now();this.pmremDirty=true;this.shadowDirty=true;this.needsFrame=true;this.updateShift();
 }
 /** Vertical frame interval (feet): headroom above dims.H (parapet
  * motifs / pergola / trees sit above the parapet top) down to just
  * below the GF plinth. Presets frame THIS interval, not 0..H, so the
  * top is never clipped and the GF base stays visible. */
 private frameInterval(){const H=this.dims.H,top=H+Math.max(3.5,H*.11),bottom=-1.8;
  return{top,bottom,mid:(top+bottom)/2,half:(top-bottom)/2};}
 /** Overlay insets of the Studio viewport (ArchViewport3D): slim top
  * toolbar row, taller Sun panel at the bottom. The building must fit
  * the usable band between them, centred in that band (shiftPx up). */
 private overlayInsets(){const ch=Math.max(2,this.container.clientHeight);
  const top=Math.min(80,Math.max(56,ch*.08)),bottom=Math.min(176,Math.max(124,ch*.175));
  return{top,bottom,usable:Math.max(.55,(ch-top-bottom)/ch),shiftPx:(bottom-top)/2};}
 /** Zero OrbitControls' private damping residual so a preset fly lands
  * exactly on its framing instead of drifting after arrival (B2). */
 private clearOrbitResidual(){const c=this.controls as unknown as{_sphericalDelta?:THREE.Spherical;_panOffset?:THREE.Vector3;_scale?:number};
  c._sphericalDelta?.set(0,0,0);c._panOffset?.set(0,0,0);if(typeof c._scale==='number')c._scale=1;}
 /** Distance that fits the frame interval at a given aspect/orbit
  * direction. usable<1 reserves the overlay band (viewport presets /
  * resize refit); usable=1 is the bare fit (snapshot capture). */
 private fitDistance(aspect:number,az:number,el:number,fov:number,mul:number,usable=1){
  const{W,D,rearW}=this.dims,frame=this.frameInterval();
  const vTan=Math.tan(THREE.MathUtils.degToRad(fov*.5)),hTan=vTan*Math.max(.2,aspect);
  const projHalfW=(Math.max(W,rearW)/2)*Math.abs(Math.cos(az))+(D/2)*Math.abs(Math.sin(az))+1.5;
  const depthHalf=(W/2)*Math.abs(Math.sin(az))+(D/2)*Math.abs(Math.cos(az));
  const projHalfH=frame.half*Math.cos(el)+depthHalf*Math.sin(Math.abs(el))+.6;
  return Math.max(projHalfH/vTan/Math.max(.4,usable),projHalfW/hTan)*mul;
 }
 setCameraPreset(preset:ViewportCameraPreset,instant=false){
  const{W,H,D}=this.dims,frame=this.frameInterval(),insets=this.overlayInsets();
  this.clearOrbitResidual(); // kill orbit momentum before the fly (B2)
  if(preset==='ortho'){this.activeCam=this.orthoCam;this.renderPass.camera=this.orthoCam;this.aoComposer?.setCamera(this.orthoCam);this.controls.object=this.orthoCam;this.controls.enableRotate=false;this.viewShiftFrac=1;this.fitOrtho();this.orthoCam.position.set(W*.5,frame.mid,D+110);this.controls.target.set(W*.5,frame.mid,D*.5);this.controls.update();this.clearOrbitResidual();this.needsFrame=true;updateFenestraShared(this.orthoCam,this.fenestraWarm);return;}
  this.activeCam=this.perspCam;this.renderPass.camera=this.perspCam;this.aoComposer?.setCamera(this.perspCam);this.controls.object=this.perspCam;this.controls.enableRotate=true;
  updateFenestraShared(this.perspCam,this.fenestraWarm);
  const cfg={hero:{az:-28,el:6,fov:28,mul:.95,eye:0,usable:insets.usable},street:{az:32,el:3,fov:26,mul:1.0,eye:5.8,usable:insets.usable},front:{az:0,el:3,fov:28,mul:.98,eye:0,usable:insets.usable},aerial:{az:-36,el:40,fov:35,mul:1.18,eye:0,usable:1},corner:{az:34,el:8,fov:27,mul:.96,eye:0,usable:insets.usable},gate:{az:10,el:2,fov:30,mul:.86,eye:5.4,usable:insets.usable},detail:{az:-18,el:10,fov:24,mul:.58,eye:0,usable:1}}[preset]; /* v17.90 building-dominant framing (was small in flat context) */
  // Hero/aerial view from the project's corner side.
  if((preset==='hero'||preset==='aerial'||preset==='detail')&&this.cornerSide==='right')cfg.az=Math.abs(cfg.az); if(preset==='corner'&&this.cornerSide==='right')cfg.az=-Math.abs(cfg.az);
  this.lastPresetMul=cfg.mul;this.viewShiftFrac=preset==='aerial'?.5:1;
  // Target = frame-interval centre (street keeps a lower eye-level
  // target); the old H*.42 target pushed the parapet into the toolbar.
  const target=new THREE.Vector3(W*.5,preset==='street'?H*.4:frame.mid,D*.48);
  this.perspCam.fov=cfg.fov;
  const cw=Math.max(2,this.container.clientWidth),ch=Math.max(2,this.container.clientHeight),aspect=cw/ch;
  this.perspCam.aspect=aspect;this.perspCam.updateProjectionMatrix();
  // Aspect-aware fit: portrait phones fit by width (horizontal fov), not
  // just height, so the facade is never clipped left/right. Vertical fit
  // is divided by the usable band so headroom clears the top toolbar
  // and the GF clears the Sun panel.
  const az=THREE.MathUtils.degToRad(cfg.az),el=THREE.MathUtils.degToRad(cfg.el);
  const vTan=Math.tan(THREE.MathUtils.degToRad(cfg.fov*.5)),hTan=vTan*aspect;
  const projHalfW=(Math.max(W,this.dims.rearW)/2)*Math.abs(Math.cos(az))+(D/2)*Math.abs(Math.sin(az))+1.5;
  const depthHalf=(W/2)*Math.abs(Math.sin(az))+(D/2)*Math.abs(Math.cos(az));
  const projHalfH=Math.max(frame.top-target.y,target.y-frame.bottom)*Math.cos(el)+depthHalf*Math.sin(Math.abs(el))+.6;
  const dist=Math.max(projHalfH/vTan/cfg.usable,projHalfW/hTan)*cfg.mul;
  const end=cfg.eye
   ?new THREE.Vector3(target.x+dist*Math.sin(az),cfg.eye,target.z+dist*Math.cos(az)) // street eye-level
   :new THREE.Vector3(target.x+dist*Math.sin(az)*Math.cos(el),Math.max(5.5,target.y+dist*Math.sin(el)),target.z+dist*Math.cos(az)*Math.cos(el));
  this.framedDist=end.distanceTo(target);
  if(instant){this.flyAnim=null;this.perspCam.position.copy(end);this.controls.target.copy(target);this.controls.update();this.clearOrbitResidual();this.needsFrame=true;this.updateShift();return;}
  this.flyAnim={sp:this.perspCam.position.clone(),ep:end,st:this.controls.target.clone(),et:target,t0:performance.now(),dur:650};
  this.updateShift();
 }
 private fitOrtho(aspectOverride?:number,forCapture=false){const w=Math.max(2,this.container.clientWidth),h=Math.max(2,this.container.clientHeight),aspect=aspectOverride??w/h,frame=this.frameInterval(),insets=this.overlayInsets();
  const usable=forCapture?1:insets.usable;
  const halfH=Math.max(frame.half/usable,(Math.max(this.dims.W,this.dims.rearW)/2+2)/aspect)*1.03;
  Object.assign(this.orthoCam,{left:-halfH*aspect,right:halfH*aspect,top:halfH,bottom:-halfH});
  // Centre the frame interval in the usable band (shift up past the Sun
  // panel); captures get no shift — there are no overlays in a PNG.
  if(forCapture)this.orthoCam.clearViewOffset();
  else this.orthoCam.setViewOffset(w,h,0,Math.round(insets.shiftPx*this.viewShiftFrac),w,h);
  this.orthoCam.updateProjectionMatrix();}
 private updateShift(){const w=Math.max(2,this.container.clientWidth),h=Math.max(2,this.container.clientHeight);
  // Positive view-offset Y moves the scene UP on screen, into the usable
  // band between toolbar and Sun panel. The old -0.06h shift pushed the
  // building DOWN, parking the GF behind the Sun panel (B1).
  if(this.activeCam===this.perspCam&&this.lightState.twoPointPerspective&&Math.abs(this.perspCam.position.y-this.controls.target.y)<20){this.perspCam.setViewOffset(w,h,0,Math.round(this.overlayInsets().shiftPx*this.viewShiftFrac),w,h);return;}this.perspCam.clearViewOffset();}
 resize(){
  if(this.disposed)return;
  const w=Math.max(2,this.container.clientWidth),h=Math.max(2,this.container.clientHeight);
  const oldAspect=this.perspCam.aspect,aspect=w/h;
  const wasSmall=this.small;const wasTier=this.deviceTier;
  this.deviceTier=detectDeviceTier();this.small=this.deviceTier==='phone';this.needsFrame=true;
  this.perspCam.aspect=aspect;this.perspCam.updateProjectionMatrix();
  this.fitOrtho();
  // Refit framing on aspect change (phone rotate): preserve orbit direction
  // and target, rescale distance for the new aspect — but only when the
  // user is near the framed distance, never yank a zoomed-in detail view.
  if(this.activeCam===this.perspCam&&this.framedDist>0&&oldAspect>0&&Math.abs(aspect-oldAspect)/oldAspect>.02&&!this.flyAnim){
   const offset=this.perspCam.position.clone().sub(this.controls.target),dist=offset.length();
   if(dist>=this.framedDist*.82&&dist>1){
    const az=Math.atan2(offset.x,offset.z),el=Math.asin(Math.max(-1,Math.min(1,offset.y/dist)));
    const usable=this.overlayInsets().usable;
    const ratio=this.framedDist/Math.max(1,this.fitDistance(oldAspect,az,el,this.perspCam.fov,this.lastPresetMul,usable));
    const newDist=this.fitDistance(aspect,az,el,this.perspCam.fov,this.lastPresetMul,usable)*ratio;
    this.perspCam.position.copy(this.controls.target).addScaledVector(offset.normalize(),newDist);
    this.framedDist=newDist;this.controls.update();}}
  this.updateShift();
  this.renderer.setPixelRatio(this.dprCap());this.renderer.setSize(w,h,false);
  this.composer.setPixelRatio(this.dprCap());this.composer.setSize(w,h);this.bloomPass.setSize(w,h);this.aoComposer?.setSize(w,h);
  if(wasSmall!==this.small||wasTier!==this.deviceTier){this.applyDynamicQuality();this.applyLighting(this.lightState,true);}
 }
 capturePng(filename:string,width=2560,height=1440){
  const pw=Math.max(2,this.container.clientWidth),ph=Math.max(2,this.container.clientHeight),pr=this.renderer.getPixelRatio();
  // Ultrawide/oversize safe: cap total pixels + dimension, keep aspect.
  const scale=Math.min(1,4096/Math.max(width,height),Math.sqrt((3840*2160)/Math.max(1,width*height)));
  const sw=Math.max(320,Math.round(width*scale)),sh=Math.max(320,Math.round(height*scale));
  const savedPos=this.perspCam.position.clone(),savedTarget=this.controls.target.clone();
  try{this.renderer.setPixelRatio(1);this.composer.setPixelRatio(1);
   // Snapshot framing matches the snapshot aspect for BOTH cameras, with
   // the two-point viewOffset cleared so the export isn't shifted.
   // Perspective: refit distance to the snapshot aspect (16:9 default)
   // along the current orbit direction, so a portrait phone doesn't export
   // a small building and a narrow export doesn't clip it.
   if(this.activeCam===this.orthoCam)this.fitOrtho(sw/sh,true);
   else{
    const offset=savedPos.clone().sub(savedTarget),dist=Math.max(1,offset.length());
    const az=Math.atan2(offset.x,offset.z),el=Math.asin(Math.max(-1,Math.min(1,offset.y/dist)));
    const curAspect=pw/ph;
    const ratio=this.framedDist>0?this.framedDist/Math.max(1,this.fitDistance(curAspect,az,el,this.perspCam.fov,this.lastPresetMul,this.overlayInsets().usable)):1;
    const fitDist=this.fitDistance(sw/sh,az,el,this.perspCam.fov,this.lastPresetMul,1)*ratio;
    this.perspCam.position.copy(savedTarget).addScaledVector(offset.normalize(),fitDist);
    this.perspCam.aspect=sw/sh;this.perspCam.clearViewOffset();this.perspCam.updateProjectionMatrix();}
   this.renderer.setSize(sw,sh,false);this.composer.setSize(sw,sh);this.bloomPass.setSize(sw,sh);
   updateFenestraShared(this.activeCam,this.fenestraWarm);
   if(this.shadowDirty){this.renderer.shadowMap.needsUpdate=true;this.shadowDirty=false;}
   if(this.unifiedPro&&this.aoComposer&&this.lightState.style!=='clay'){this.aoComposer.setSize(sw,sh);this.aoComposer.render(this.skyDome.material);}
   else this.composer.render();
   const a=document.createElement('a');a.href=this.renderer.domElement.toDataURL('image/png');a.download=filename;document.body.appendChild(a);a.click();a.remove();}
  finally{this.perspCam.position.copy(savedPos);this.controls.target.copy(savedTarget);this.clearOrbitResidual();this.controls.update();this.clearOrbitResidual();
   this.renderer.setPixelRatio(pr);this.composer.setPixelRatio(pr);
   this.perspCam.aspect=pw/ph;this.perspCam.updateProjectionMatrix();this.fitOrtho();
   this.renderer.setSize(pw,ph,false);this.composer.setSize(pw,ph);this.bloomPass.setSize(pw,ph);this.aoComposer?.setSize(pw,ph);this.updateShift();}
 }
 private loop(){const tick=(now:number)=>{if(this.disposed)return;this.raf=requestAnimationFrame(tick);
  if(document.hidden||this.exportDepth>0){this.lastFrameAt=0;return;} // hidden tab / export: no GPU work
  // Reapply the lens shift during/after the fly: orbiting high can clear
  // it (updateShift gate), and arrival must restore the usable-band shift
  // or the GF drops behind the Sun panel (B1/B2).
  if(this.flyAnim){const raw=Math.min(1,(now-this.flyAnim.t0)/this.flyAnim.dur),k=1-Math.pow(1-raw,3);this.perspCam.position.lerpVectors(this.flyAnim.sp,this.flyAnim.ep,k);this.controls.target.lerpVectors(this.flyAnim.st,this.flyAnim.et,k);this.clearOrbitResidual();this.updateShift();if(raw>=1){this.flyAnim=null;this.clearOrbitResidual();this.updateShift();}this.needsFrame=true;}
  const camMoved=this.controls.update();
  const pmremDue=this.pmremDirty&&now-this.lastPmrem>=(this.deviceTier==='desktop'?140:260)&&now-this.pmremDirtyAt>=(this.deviceTier==='desktop'?0:180); // v17.86 sun-drag PMREM debounce (touch)
  // Render on demand (v17.63): a static scene costs zero GPU frames.
  // Continuous 60fps compositing heated/throttled iPads and drained
  // phones even when nothing moved. Damping/fly/lighting/scene/resize
  // all set needsFrame (controls 'change' included).
  if(!this.needsFrame&&!camMoved&&!pmremDue&&!this.shadowDirty){this.lastFrameAt=0;return;}
  updateFenestraShared(this.activeCam,this.fenestraWarm);
  if(this.shadowDirty){this.renderer.shadowMap.needsUpdate=true;this.shadowDirty=false;}
  if(pmremDue){this.pmremDirty=false;this.lastPmrem=now;const prev=this.envRT;
   if(this.unifiedPro&&this.lightState.style!=='clay'){
    // Old-3D procedural HDRI sky (sun disc/clouds/horizon bounce) as the
    // Pro environment — glass/metal reflect a real sky, not a room/void.
    const elev=this.lightState.sunElevationDeg??sunElevationForHour(this.lightState.timeOfDay);
    const mode=elev<9?'dusk':elev<20?'golden-hour':'day';
    const{texture}=createArchHdriEquirectTexture({sunDirection:{x:this.sunDirWorld.x,y:this.sunDirWorld.y,z:this.sunDirWorld.z},width:this.deviceTier==='desktop'?1024:512,lightingMode:mode});
    texture.mapping=THREE.EquirectangularReflectionMapping;
    this.envRT=this.pmrem.fromEquirectangular(texture);this.hdriTex?.dispose();this.hdriTex=texture;
   }else this.envRT=this.pmrem.fromScene(this.skyScene,.035);
   this.scene.environment=this.envRT.texture;this.scene.environmentIntensity=this.envIntensity;prev?.dispose();}
  this.needsFrame=false;
  if(this.unifiedPro&&this.aoComposer&&this.lightState.style!=='clay')this.aoComposer.render(this.skyDome.material);
  else this.composer.render();
  // Adaptive degrade on touch tiers: sustained slow frames step the
  // pixel ratio down (floor 0.8 effective), headroom steps it back up.
  if(this.deviceTier!=='desktop'){
   if(this.lastFrameAt){const dt=now-this.lastFrameAt;
    if(dt>34){this.slowFrames++;this.fastFrames=0;}else if(dt<18){this.fastFrames++;this.slowFrames=0;}else{this.slowFrames=0;this.fastFrames=0;}
    if(this.slowFrames>=45&&this.perfScale>.66){this.perfScale=Math.max(.66,this.perfScale*.85);this.slowFrames=0;this.resize();}
    else if(this.fastFrames>=300&&this.perfScale<1){this.perfScale=Math.min(1,this.perfScale*1.12);this.fastFrames=0;this.resize();}}
   this.lastFrameAt=now;}};this.raf=requestAnimationFrame(tick);}
 private clearGroup(group:THREE.Group){group.traverse(obj=>{const im=obj as THREE.InstancedMesh;if(im.isInstancedMesh)im.dispose();const mesh=obj as THREE.Mesh;if(mesh.isMesh&&mesh.geometry&&!SHARED_ENGINE_GEOS.has(mesh.geometry))mesh.geometry.dispose();
  const mats=Array.isArray(mesh.material)?mesh.material:[mesh.material as THREE.Material|undefined];
  for(const mat of mats)if(mat?.userData?.__fenestra||mat?.userData?.__engineClone)mat.dispose();});group.clear();}
 dispose(){if(this.disposed)return;this.disposed=true;cancelAnimationFrame(this.raf);
  this.clearGroup(this.buildingGroup);this.clearGroup(this.contextGroup);
  this.envRT?.dispose();this.pmrem.dispose();this.pbr.dispose();this.controls.dispose();
  // Library wall materials: dispose our CanvasTextures + materials only —
  // the underlying canvases are the shared materialLibrary cache and must
  // survive for 2D / old 3D / the next engine mount.
  for(const m of this.libraryWallMats.values()){m.map?.dispose();m.normalMap?.dispose();m.roughnessMap?.dispose();m.dispose();}
  this.libraryWallMats.clear();
  this.bloomPass.dispose();this.outputPass.dispose();this.composer.dispose();this.aoComposer?.dispose();this.hdriTex?.dispose();
  for(const sky of[this.sky,this.sky.userData.probeSky as Sky|undefined]){
   if(!sky)continue;sky.geometry.dispose();
   const m=sky.material as THREE.ShaderMaterial;m.dispose();}
  this.scene.environment=null;this.renderer.dispose();this.renderer.forceContextLoss();
  this.renderer.domElement.remove();}
}
