import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { ElevationModel, ParapetStyle, WallFinish } from '../lib/elevation';
import { ELEMENT_CATEGORY_BY_KIND, type FacadeElement, type FacadeSide, clampRecessDepthInches, getDefaultRecessDepthInches, supportsRecessKind } from '../lib/elements';
import { elementDepthFt } from '../lib/elementSchema';
import { createFenestraPane, fenestraSeed, updateFenestraShared } from '../lib/archFenestra';
import { ArchPbrFactory, SHARED_ENGINE_GEOS, UNIT_BEVEL_BOX, UNIT_CYLINDER, UNIT_SHARP_BOX, UNIT_SPHERE, type ArchSurfaceKind } from './ArchPbrFactory';
import { elBox, type DesignKit } from './designKit';
import { buildOpeningDesign } from './designOpenings';
import { buildSurfaceDesign } from './designSurfaces';
import { buildExtraDesign } from './designExtras';
import { resolveParapet7, shadeHex, type ParapetColors } from '../lib/parapetDesigns';
const IN=1/12;
/** Projecting kinds sit proud of the wall — cutting a hole behind them
 * leaves an interior void visible through their side glass. */
const NON_CUT_KINDS=new Set(['box-bay-window','square-bay-window','oriel-window','corner-l-window','corner-window-wrap','skylight-window']);
/** Balconies whose opening is cut into the wall (back wall added engine-side). */
const CUT_BALCONY_KINDS=new Set(['balcony','recessed-balcony','recessed-balcony-wood-soffit','frame-box-balcony','double-height-balcony']);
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
function rectUnionLoops(rects:Rect[]):Pt[][]{
 const groups:Rect[][]=[];
 for(const r of rects){let g=groups.find(gr=>gr.some(o=>{
   const ox=Math.min(o.x1,r.x1)-Math.max(o.x0,r.x0),oy=Math.min(o.y1,r.y1)-Math.max(o.y0,r.y0);
   return ox>1e-6&&oy>1e-6;}));
  if(!g){g=[];groups.push(g);}g.push(r);}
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
export type ViewportCameraPreset='hero'|'street'|'front'|'aerial'|'ortho';
export type ViewportRenderStyle='photoreal'|'clay';
export interface ArchSceneInput{model:ElevationModel;elements:readonly FacadeElement[];floorColors:Record<number,string>;floorFinishes?:Record<number,WallFinish>;parapetStyle?:ParapetStyle;parapetColors?:ParapetColors;sideWidthsFeet?:Record<FacadeSide,number>;cornerSide?:'left'|'right'}
export interface ArchLightingState{timeOfDay:number;sunAzimuthDeg:number;style:ViewportRenderStyle;bloomEnabled:boolean;twoPointPerspective:boolean}
function finishToSurface(f?:WallFinish):ArchSurfaceKind{switch(f){case 'cement':case 'kota-stone':return 'concrete';case 'wooden-look':case 'hpl-wood':return 'wood';case 'stone':case 'sandstone':case 'travertine':case 'slate':case 'marble':case 'granite':return 'stone';case 'brick':case 'exposed-brick':return 'brick';case 'glass':return 'glass';default:return 'stucco';}}
export class ArchStudioEngine{
 private container:HTMLElement;private renderer:THREE.WebGLRenderer;private scene=new THREE.Scene();private skyScene=new THREE.Scene();private sky:Sky;private pmrem:THREE.PMREMGenerator;private envRT:THREE.WebGLRenderTarget|null=null;
 private perspCam:THREE.PerspectiveCamera;private orthoCam:THREE.OrthographicCamera;private activeCam:THREE.PerspectiveCamera|THREE.OrthographicCamera;private controls:OrbitControls;
 private composer:EffectComposer;private renderPass:RenderPass;private bloomPass:UnrealBloomPass;private outputPass:OutputPass;private fenestraWarm=0;
 private skyDome:THREE.Mesh<THREE.SphereGeometry,THREE.ShaderMaterial>;private sunLight:THREE.DirectionalLight;private hemiLight:THREE.HemisphereLight;private buildingGroup=new THREE.Group();private contextGroup=new THREE.Group();private ledMaterials:THREE.MeshStandardMaterial[]=[];
 private pbr:ArchPbrFactory;private dims={W:30,H:32,D:26};private lightState:ArchLightingState={timeOfDay:10.5,sunAzimuthDeg:-38,style:'photoreal',bloomEnabled:true,twoPointPerspective:true};
 private envIntensity=.04;private lastInput:ArchSceneInput|null=null;private lastPmrem=0;private pmremDirty=true;private flyAnim:{sp:THREE.Vector3;ep:THREE.Vector3;st:THREE.Vector3;et:THREE.Vector3;t0:number;dur:number}|null=null;private raf=0;private disposed=false;private small:boolean;
 constructor(container:HTMLElement){
  this.container=container;this.small=Math.min(window.innerWidth,window.innerHeight)<700;
  const w=Math.max(2,container.clientWidth),h=Math.max(2,container.clientHeight);
  this.renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:true});
  this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,this.small?1.5:2));this.renderer.setSize(w,h,false);
  this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.renderer.toneMapping=THREE.AgXToneMapping;this.renderer.toneMappingExposure=.5;this.renderer.outputColorSpace=THREE.SRGBColorSpace;
  Object.assign(this.renderer.domElement.style,{width:'100%',height:'100%',display:'block'});container.appendChild(this.renderer.domElement);
  this.pbr=new ArchPbrFactory(this.renderer.capabilities.getMaxAnisotropy());
  this.scene.fog=new THREE.FogExp2('#A8C8E8',0.0001);
  this.sky=new Sky();this.sky.scale.setScalar(1200);this.sky.visible=false;this.scene.add(this.sky);
  // Saturated gradient dome (old-3D look); Preetham Sky kept only as PMREM probe.
  this.skyDome=new THREE.Mesh(new THREE.SphereGeometry(900,32,16),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,
   uniforms:{top:{value:new THREE.Color('#2E7CD6')},mid:{value:new THREE.Color('#79B4E6')},bot:{value:new THREE.Color('#DCEEF8')}},
   vertexShader:'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
   fragmentShader:'uniform vec3 top;uniform vec3 mid;uniform vec3 bot;varying vec3 vP;void main(){float h=normalize(vP).y;vec3 c=h>0.18?mix(mid,top,smoothstep(0.18,0.65,h)):mix(bot,mid,smoothstep(-0.08,0.18,h));gl_FragColor=vec4(c,1.0);}'}));
  this.scene.add(this.skyDome);
  const probe=new Sky();probe.scale.setScalar(100);this.skyScene.add(probe);this.sky.userData.probeSky=probe;
  this.pmrem=new THREE.PMREMGenerator(this.renderer);this.pmrem.compileEquirectangularShader();
  this.perspCam=new THREE.PerspectiveCamera(28,w/h,.5,1600);this.orthoCam=new THREE.OrthographicCamera(-25,25,25,-25,.5,1600);this.activeCam=this.perspCam;
  this.controls=new OrbitControls(this.perspCam,this.renderer.domElement);this.controls.enableDamping=true;this.controls.dampingFactor=.075;this.controls.maxPolarAngle=Math.PI*.495;this.controls.minDistance=8;this.controls.maxDistance=240;
  this.controls.addEventListener('start',()=>{this.flyAnim=null;});
  this.sunLight=new THREE.DirectionalLight('#FFF3E0',3.6);this.sunLight.castShadow=true;const sm=this.small?1024:2048;this.sunLight.shadow.mapSize.set(sm,sm);this.sunLight.shadow.bias=-.00035;this.sunLight.shadow.normalBias=.02;this.sunLight.shadow.radius=3.4;this.scene.add(this.sunLight,this.sunLight.target);
  this.hemiLight=new THREE.HemisphereLight('#CFE6FC','#8A7A63',.5);this.scene.add(this.hemiLight);
  const rim=new THREE.DirectionalLight('#CFE4FA',.22);rim.position.set(-45,28,-40);this.scene.add(rim);
  this.scene.add(this.buildingGroup,this.contextGroup);
  const rt=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,samples:this.small?2:4});
  this.composer=new EffectComposer(this.renderer,rt);this.renderPass=new RenderPass(this.scene,this.activeCam);
  this.bloomPass=new UnrealBloomPass(new THREE.Vector2(w,h),.12,.35,1.25);
  this.outputPass=new OutputPass();this.composer.addPass(this.renderPass);this.composer.addPass(this.bloomPass);this.composer.addPass(this.outputPass);
  this.applyLighting(this.lightState,true);this.loop();
 }
 setSceneData(input:ArchSceneInput,force=false){
  if(!force&&input===this.lastInput&&this.buildingGroup.children.length)return; // duplicate mount build
  this.lastInput=input;this.clearGroup(this.buildingGroup);this.clearGroup(this.contextGroup);this.ledMaterials.length=0;
  const{model,elements,floorColors,floorFinishes}=input;
  const W=Math.max(10,model.plotWidthInches*IN),D=Math.max(16,Math.min(48,input.sideWidthsFeet?.left??Math.max(22,W*.85))),H=Math.max(12,model.totalHeightInches*IN);
  this.dims={W,H,D};const clay=this.lightState.style==='clay';
  this.buildSite(W,D,clay);
  const plinthH=Math.max(.25,model.plinthTopInches*IN);
  this.box(this.buildingGroup,this.pbr.getMaterial('concrete','#D5CEC0',{repeatX:W/10,clay}),0,0,0,W,plinthH,D+.15);
  const bySide=(side:FacadeSide)=>elements.filter(e=>(e.side??'front')===side);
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
   const wallMat=this.pbr.getMaterial(finishToSurface(floorFinishes?.[floor.index]),floorColors[floor.index]??'#F3EFE6',{repeatX:Math.max(1,fW/12),repeatY:Math.max(1,fClear/12),clay});
   this.perforatedWall(this.buildingGroup,wallMat,fLeft,fBot,frontZ,fW,fClear,wallT,cutOpenings(front,fBot,fClear));
   // Side/rear walls are perforated in their own local frames (same hole
   // logic), stopping behind the front wall so corner faces never coplanar.
   // Left x runs rear->front, right x front->rear, rear x from viewer's left.
   const leftG=new THREE.Group();leftG.rotation.y=-Math.PI/2;leftG.position.set(fLeft+wallT,0,0);
   this.perforatedWall(leftG,wallMat,0,fBot,wallT,Math.max(.5,frontZ-wallT),fClear,wallT,cutOpenings(bySide('left'),fBot,fClear));
   this.buildingGroup.add(leftG);
   const rightG=new THREE.Group();rightG.rotation.y=Math.PI/2;rightG.position.set(fLeft+fW-wallT,0,frontZ);
   this.perforatedWall(rightG,wallMat,wallT,fBot,wallT,Math.max(.5,frontZ-wallT),fClear,wallT,cutOpenings(bySide('right'),fBot,fClear));
   this.buildingGroup.add(rightG);
   const rearG=new THREE.Group();rearG.rotation.y=Math.PI;rearG.position.set(fLeft+fW,0,wallT);
   this.perforatedWall(rearG,wallMat,wallT,fBot,wallT,Math.max(.5,fW-wallT*2),fClear,wallT,cutOpenings(bySide('rear'),fBot,fClear));
   this.buildingGroup.add(rearG);
   const sLeft=floor.slabLeftInches*IN,sW=floor.slabWidthInches*IN,sProj=Math.max(.35,floor.slabFrontProjectionInches*IN);
   this.box(this.buildingGroup,this.pbr.getMaterial('concrete','#EFEAE0',{repeatX:sW/10,clay}),sLeft-.08,fBot+fClear,-.08,sW+.16,floor.slabThicknessInches*IN,frontZ+sProj+.08);
   if(floor.slabSoffit==='wood'&&sProj>.5)this.box(this.buildingGroup,this.pbr.getMaterial('wood','#9B6D43',{repeatX:sW/8,clay}),sLeft,fBot+fClear-.06,frontZ,sW,.07,sProj-.04);
  }
  this.buildParapet(input,W,D,clay);
  for(const side of['front','left','right','rear']as const)
   for(const el of bySide(side))this.buildElement(el,model,D,clay,bySide(side),input,side);
  const span=Math.max(W,H,D)*.92,cam=this.sunLight.shadow.camera;cam.left=-span;cam.right=span;cam.top=span;cam.bottom=-span;cam.near=2;cam.far=span*6;cam.updateProjectionMatrix();
  this.sunLight.target.position.set(W/2,H*.42,D*.5);this.applyLighting(this.lightState,true);
 }
 private perforatedWall(parent:THREE.Object3D,mat:THREE.Material,leftX:number,botY:number,frontZ:number,width:number,height:number,thickness:number,openings:FacadeElement[]){
  const shape=new THREE.Shape();shape.moveTo(leftX,botY);shape.lineTo(leftX+width,botY);shape.lineTo(leftX+width,botY+height);shape.lineTo(leftX,botY+height);shape.closePath();
  // Holes clipped to this floor band with a small .05ft edge clamp; small
  // openings (slits/vents) are still cut down to .25ft.
  const clip:Rect={x0:leftX+.05,y0:botY+.05,x1:leftX+width-.05,y1:botY+height-.05};
  interface Entry{el:FacadeElement;shape:HoleShape;rect:Rect;poly:Pt[]}
  const entries:Entry[]=[];
  for(const el of openings){
   const full:Rect={x0:el.xInches*IN,y0:el.yInches*IN,x1:(el.xInches+el.widthInches)*IN,y1:(el.yInches+el.heightInches)*IN};
   const kind=holeShapeOf(el);
   const poly=clipPolyToRect(shapeOutline(kind,full),clip);
   if(poly.length<3)continue;
   const rect:Rect={x0:Math.min(...poly.map(p=>p.x)),y0:Math.min(...poly.map(p=>p.y)),x1:Math.max(...poly.map(p=>p.x)),y1:Math.max(...poly.map(p=>p.y))};
   if(rect.x1-rect.x0<.25||rect.y1-rect.y0<.25)continue;
   entries.push({el,shape:kind,rect,poly});
  }
  // Rect holes merge only on true overlap (union outline, piers preserved);
  // shaped kinds (arch/circle/capsule) always keep their own shaped hole.
  // A shaped hole mostly inside an already-cut rect (arched window inside a
  // balcony opening) is dropped: overlapping holes break triangulation and
  // the rect cut already opens that area.
  const rectEntries=entries.filter(e=>e.shape==='rect');
  const shapedEntries=entries.filter(e=>e.shape!=='rect').filter(e=>{
   const area=(e.rect.x1-e.rect.x0)*(e.rect.y1-e.rect.y0);
   return !rectEntries.some(r=>{
    const ox=Math.min(r.rect.x1,e.rect.x1)-Math.max(r.rect.x0,e.rect.x0);
    const oy=Math.min(r.rect.y1,e.rect.y1)-Math.max(r.rect.y0,e.rect.y0);
    return ox>0&&oy>0&&ox*oy>area*.25;});});
  const holePolys:Pt[][]=[
   ...rectUnionLoops(rectEntries.map(e=>e.rect)),
   ...shapedEntries.map(e=>e.poly),
  ];
  for(const poly of holePolys){const hole=new THREE.Path();
   poly.forEach((p,i)=>i===0?hole.moveTo(p.x,p.y):hole.lineTo(p.x,p.y));
   hole.closePath();shape.holes.push(hole);}
  const geo=new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:false});
  const pos=geo.getAttribute('position'),uv=geo.getAttribute('uv');for(let i=0;i<pos.count;i++)uv.setXY(i,pos.getX(i)/12,pos.getY(i)/12);uv.needsUpdate=true;
  const mesh=new THREE.Mesh(geo,mat);mesh.position.z=frontZ-thickness;mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);
  // Jamb lining inset into rect openings, front face recessed .05 behind
  // the wall face so no lining face is coplanar with the wall (z-fight).
  for(const e of entries){if(e.shape!=='rect')continue;const r=e.rect,jw=.1,jz=frontZ-thickness+.02,jd=thickness-.07;
   this.box(parent,mat,r.x0-.02,r.y0-.02,jz,jw,(r.y1-r.y0)+.04,jd);
   this.box(parent,mat,r.x1-jw+.02,r.y0-.02,jz,jw,(r.y1-r.y0)+.04,jd);
   this.box(parent,mat,r.x0-.02,r.y1-jw+.02,jz,(r.x1-r.x0)+.04,jw,jd);
   if(r.y0>botY+.3)this.box(parent,mat,r.x0-.02,r.y0-.02,jz,(r.x1-r.x0)+.04,jw,jd);} // no sill strip across doorways
  // Balcony back wall: closes the see-through ring around the back slider.
  // Recessed loggias get it behind their slider; projecting cut balconies
  // just behind the wall plane.
  for(const e of entries){if(!CUT_BALCONY_KINDS.has(e.el.kind))continue;const r=e.rect;
   let z=frontZ-.36,d=.22;
   if(e.el.kind==='recessed-balcony'||e.el.kind==='recessed-balcony-wood-soffit'){
    const recIn=supportsRecessKind(e.el.kind)?clampRecessDepthInches(e.el.recessDepthInches??getDefaultRecessDepthInches(e.el.kind)):6;
    const rec=Math.max(1.6,Math.min(3.4,Math.max(.35,Math.min(3.4,recIn*IN))));
    z=frontZ-rec-.24;d=.2;}
   this.box(parent,mat,r.x0-.03,r.y0-.03,z,(r.x1-r.x0)+.06,(r.y1-r.y0)+.06,d);}
 }
 private wallZ(model:ElevationModel,D:number,y:number,h:number){const mid=y+h*.5;for(let i=model.floors.length-1;i>=0;i--)if(mid>=model.floors[i].floorLevelInches)return D-model.floors[i].frontSetbackInches*IN;return D;}
 private floorAt(model:ElevationModel,midYFt:number){let best=model.floors[0],bestDist=Infinity;
  for(const f of model.floors){const bot=f.floorLevelInches*IN,top=bot+f.clearHeightInches*IN;
   const dist=midYFt<bot?bot-midYFt:midYFt>top?midYFt-top:0;
   if(dist<bestDist){bestDist=dist;best=f;}}return best;}
 private kit(clay:boolean,openings:{x0:number;y0:number;x1:number;y1:number}[]=[]):DesignKit{return{clay,openings,
  box:(p,m,x,y,z,w,h,d,sharp)=>this.box(p,m,x,y,z,w,h,d,sharp),
  cyl:(p,m,cx,yb,cz,r,h)=>this.cyl(p,m,cx,yb,cz,r,h),
  sphere:(p,m,cx,cy,cz,r)=>this.sphere(p,m,cx,cy,cz,r),
  mat:(kind,hex,opts)=>this.pbr.getMaterial(kind,hex,{...opts,clay}),
  led:(hex?:string)=>this.led(hex),
  extrude:(p,m,shape,x,y,z,depth)=>{const mesh=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:Math.max(.02,depth),bevelEnabled:false,curveSegments:20}),m);mesh.position.set(x,y,z);mesh.castShadow=!m.transparent;mesh.receiveShadow=true;p.add(mesh);},
  bar:(p,m,x1,y1,x2,y2,z,t=.08,d=.12)=>{const len=Math.hypot(x2-x1,y2-y1);if(len<.02)return;const mesh=new THREE.Mesh(UNIT_SHARP_BOX,m);mesh.scale.set(len,t,d);mesh.position.set((x1+x2)/2,(y1+y2)/2,z+d/2);mesh.rotation.z=Math.atan2(y2-y1,x2-x1);mesh.castShadow=!m.transparent&&t>.09;mesh.receiveShadow=true;p.add(mesh);},
 };}
 private buildElement(el:FacadeElement,model:ElevationModel,D:number,clay:boolean,peers:readonly FacadeElement[],input:ArchSceneInput,side:FacadeSide='front'){
  const midY=(el.yInches+el.heightInches*.5)*IN,floor=this.floorAt(model,midY);
  const wallHex=(floor?input.floorColors[floor.index]:undefined)??'#F3EFE6';
  const baseZ=side==='front'?this.wallZ(model,D,el.yInches,el.heightInches):0;
  const cat=ELEMENT_CATEGORY_BY_KIND[el.kind];
  const g=new THREE.Group();g.name=`El_${el.kind}`;
  const b=elBox(el,baseZ,elementDepthFt(el),wallHex);
  const openings=peers.filter(o=>{if(o.id===el.id||NON_CUT_KINDS.has(o.kind))return false;const c=ELEMENT_CATEGORY_BY_KIND[o.kind];if(c!=='windows'&&c!=='doors'&&o.kind!=='recessed-balcony')return false;
   return o.xInches<el.xInches+el.widthInches&&o.xInches+o.widthInches>el.xInches&&o.yInches<el.yInches+el.heightInches&&o.yInches+o.heightInches>el.yInches;})
   .map(o=>({x0:Math.max(el.xInches,o.xInches)*IN,y0:Math.max(el.yInches,o.yInches)*IN,x1:Math.min(el.xInches+el.widthInches,o.xInches+o.widthInches)*IN,y1:Math.min(el.yInches+el.heightInches,o.yInches+o.heightInches)*IN}));
  const k=this.kit(clay,openings);
  const handled=buildOpeningDesign(k,g,el,b,cat)||buildSurfaceDesign(k,g,el,b,cat)||buildExtraDesign(k,g,el,b,cat);
  if(!handled){ // honest fallback, should not happen for 296 kinds
   this.box(g,this.pbr.getMaterial('concrete',b.col||'#EAE4D8',{clay}),b.x0,b.y0,baseZ,b.w,b.h,Math.max(.18,b.depth));
  }
  if(el.mirrored||el.flippedVertical){const cx=b.x0+b.w*.5,cy=b.y0+b.h*.5;g.scale.set(el.mirrored?-1:1,el.flippedVertical?-1:1,1);g.position.set(el.mirrored?cx*2:0,el.flippedVertical?cy*2:0,0);}
  if(side==='front'){this.buildingGroup.add(g);return;}
  // Side/rear elements built in local elevation coords, rotated onto their
  // wall plane (left x rear->front, right x front->rear, rear mirrored x).
  const fLeft=(floor?.leftInches??0)*IN,fW=(floor?.widthInches??model.plotWidthInches)*IN;
  const frontZ=D-(floor?.frontSetbackInches??0)*IN;
  const wrap=new THREE.Group();wrap.name=`Side_${side}_${el.kind}`;wrap.add(g);
  if(side==='left'){wrap.rotation.y=-Math.PI/2;wrap.position.set(fLeft,0,0);}
  else if(side==='right'){wrap.rotation.y=Math.PI/2;wrap.position.set(fLeft+fW,0,frontZ);}
  else{wrap.rotation.y=Math.PI;wrap.position.set(fLeft+fW,0,0);}
  this.buildingGroup.add(wrap);
 }
 private buildParapet(input:ArchSceneInput,W:number,D:number,clay:boolean){
  const{model}=input;if(model.parapetHeightInches<=0)return;
  const pLeft=model.topFloorLeftInches*IN,pW=model.topFloorWidthInches*IN,pH=model.parapetHeightInches*IN,pY=model.terraceLevelInches*IN;
  const pFrontZ=D-(model.floors[model.floors.length-1]?.frontSetbackInches??0)*IN;
  const style=input.parapetStyle??'simple',spec=resolveParapet7(style,input.parapetColors);
  const M=(kind:ArchSurfaceKind,hex:string)=>this.pbr.getMaterial(kind,hex,{clay,repeatX:Math.max(1,pW/10)});
  const g=this.buildingGroup;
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
     const m=new THREE.Mesh(new THREE.ExtrudeGeometry(sh,{depth,bevelEnabled:false,curveSegments:24}),mat);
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
   const pMat=M('stucco','#F3EFE6'),cop=M('concrete','#DFD9CC'),dark=M('metal','#2E3238');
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
   }else{ // simple
    solid(1);coping(pY+pH);
   }
   if(input.parapetColors?.light&&!clay)
    for(const f of[.18,.82])sconce(pLeft+pW*f,pY+pH*.55,pFrontZ+.02,input.parapetColors.light);
  }
  // Side/back parapet: height follows the style; runs stop behind the front
  // parapet and inside the back run so corner faces never overlap coplanar.
  const sideMat=M('stucco',spec?spec.wing:'#F3EFE6');
  const sideCop=M('concrete',spec?spec.coping:'#DFD9CC');
  const open=style==='roof-railing-parapet'||style==='ms-louvered-parapet';
  const sideH=spec?pH*.72:pH;
  const z0=.65,z1=Math.max(z0+.5,pFrontZ-.65);
  if(open){
   const dark=M('metal','#2E3238');
   for(const sx of[pLeft,pLeft+pW-.65]){
    this.box(g,sideMat,sx,pY,z0,.65,pH*.28,z1-z0);
    const n=Math.max(4,Math.round((z1-z0)/1.6));
    for(let i2=0;i2<=n;i2++)this.box(g,dark,sx+.28,pY+pH*.28,z0+i2*(z1-z0)/n-.04,.09,pH*.68,.08,true);
    this.box(g,dark,sx+.24,pY+pH-.08,z0,.16,.1,z1-z0,true);}
   this.box(g,sideMat,pLeft+.65,pY,0,pW-1.3,pH*.28,.65);
   const nb=Math.max(4,Math.round(pW/1.6));
   for(let i2=0;i2<=nb;i2++)this.box(g,dark,pLeft+.65+i2*(pW-1.3)/nb-.04,pY+pH*.28,.28,.08,pH*.68,.09,true);
   this.box(g,dark,pLeft+.65,pY+pH-.08,.24,pW-1.3,.1,.16,true);
  }else{
   this.box(g,sideMat,pLeft,pY,z0,.65,sideH,z1-z0);
   this.box(g,sideMat,pLeft+pW-.65,pY,z0,.65,sideH,z1-z0);
   this.box(g,sideMat,pLeft+.65,pY,0,pW-1.3,sideH,.65);
   this.box(g,sideCop,pLeft-.08,pY+sideH,z0-.08,.85,.14,z1-z0+.16);
   this.box(g,sideCop,pLeft+pW-.73,pY+sideH,z0-.08,.85,.14,z1-z0+.16);
   this.box(g,sideCop,pLeft+.57,pY+sideH,-.08,pW-1.14,.14,.85);
  }
 }
 private buildSite(W:number,D:number,clay:boolean){
  const ground=new THREE.Mesh(UNIT_SHARP_BOX,this.pbr.getMaterial('stucco',clay?'#ECEEF2':'#6F9250',{repeatX:40,repeatY:40,clay,roughness:.96}));
  ground.scale.set(520,.2,520);ground.position.set(W/2,-.1,D/2);ground.receiveShadow=true;this.contextGroup.add(ground);
  this.box(this.contextGroup,this.pbr.getMaterial('paving','#E3DED2',{repeatX:(W+14)/6,repeatY:3,clay}),-6,0,D,W+12,.14,14);
  this.box(this.contextGroup,this.pbr.getMaterial('concrete','#C9C4BA',{clay}),-80,0,D+14,W+160,.36,.7);
  this.box(this.contextGroup,this.pbr.getMaterial('concrete',clay?'#DDE1E7':'#32363D',{repeatX:28,repeatY:3,clay,roughness:.92}),-120,-.04,D+14.7,W+240,.12,24,true);
 }
 private led(hex?:string){const m=this.pbr.getEmissiveLedMaterial(2.8,hex);if(!this.ledMaterials.includes(m))this.ledMaterials.push(m);return m;}
 private box(parent:THREE.Object3D,mat:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number,sharp=false){
  if(w<=.01||h<=.01||d<=.01)return;const m=new THREE.Mesh(sharp?UNIT_SHARP_BOX:UNIT_BEVEL_BOX,mat);m.scale.set(w,h,d);m.position.set(x+w/2,y+h/2,z+d/2);
  // Shadow discipline: thin bars/strips (lattice, grooves, LED) don't cast —
  // hundreds of tiny casters cost a second full shadow pass for nothing.
  const sd=[w,h,d].sort((a,b)=>a-b);m.castShadow=!mat.transparent&&!(sd[0]<=.09&&sd[1]<=.12);
  m.receiveShadow=true;parent.add(m);}
 private cyl(parent:THREE.Object3D,mat:THREE.Material,cx:number,yBot:number,cz:number,r:number,h:number){const m=new THREE.Mesh(UNIT_CYLINDER,mat);m.scale.set(r,h,r);m.position.set(cx,yBot+h/2,cz);m.castShadow=r>.09;m.receiveShadow=true;parent.add(m);}
 private sphere(parent:THREE.Object3D,mat:THREE.Material,cx:number,cy:number,cz:number,r:number){const m=new THREE.Mesh(UNIT_SPHERE,mat);m.scale.setScalar(Math.max(.05,r));m.position.set(cx,cy,cz);m.castShadow=r>.09;m.receiveShadow=true;parent.add(m);}
 applyLighting(next:Partial<ArchLightingState>,force=false){
  const styleChanged=next.style!==undefined&&next.style!==this.lightState.style;
  this.lightState={...this.lightState,...next};
  if(styleChanged&&this.lastInput&&!force){this.setSceneData(this.lastInput,true);return;}
  const{timeOfDay,sunAzimuthDeg,style,bloomEnabled}=this.lightState,clay=style==='clay';
  const elev=Math.max(-9,Math.min(56,Math.sin(Math.PI*(timeOfDay-6.3)/13.2)*56));
  const sunDir=new THREE.Vector3().setFromSphericalCoords(1,THREE.MathUtils.degToRad(90-elev),THREE.MathUtils.degToRad(sunAzimuthDeg));
  const upd=(s:Sky)=>{const u=s.material.uniforms,golden=Math.max(0,1-Math.abs(elev-8)/16);u.turbidity.value=clay?1.5:1.7+golden*3.2;u.rayleigh.value=clay?.35:.95+golden*.8;u.mieCoefficient.value=.0025+golden*.004;u.mieDirectionalG.value=.82;u.sunPosition.value.copy(sunDir);};
  this.sky.visible=false;this.skyDome.visible=!clay;upd(this.sky);upd(this.sky.userData.probeSky as Sky);
  const{W,H,D}=this.dims,dist=Math.max(W,H,D)*3;
  this.sunLight.position.set(W/2+sunDir.x*dist,Math.max(4,H*.4+sunDir.y*dist),D/2+sunDir.z*dist);
  const warm=Math.max(0,Math.min(1,(24-elev)/22)),dusk=Math.max(0,Math.min(1,(5-elev)/9)),sinElev=Math.sin(THREE.MathUtils.degToRad(Math.max(0,elev)));
  if(clay){this.scene.background=new THREE.Color('#E8EDF3');this.scene.fog=null;this.sunLight.color.set('#FFFFFF');this.sunLight.intensity=3.6;this.hemiLight.color.set('#EEF2F7');this.hemiLight.groundColor.set('#B4BBC6');this.hemiLight.intensity=.85;this.renderer.toneMappingExposure=.85;this.envIntensity=.05;this.scene.environmentIntensity=.03;this.bloomPass.enabled=false;}
  else{this.scene.background=null;this.sunLight.color.copy(new THREE.Color('#FFF5E6').lerp(new THREE.Color('#FFB86C'),warm).lerp(new THREE.Color('#5A74A8'),dusk));this.sunLight.intensity=THREE.MathUtils.lerp(3.0*Math.max(.45,Math.min(1,.45+sinElev)),.5,dusk);
   this.hemiLight.color.set('#C9E2FC').lerp(new THREE.Color('#2B3C5E'),dusk);this.hemiLight.groundColor.set('#807462').lerp(new THREE.Color('#1A202C'),dusk);this.hemiLight.intensity=THREE.MathUtils.lerp(.38,.26,dusk);
   this.scene.fog=new THREE.FogExp2(new THREE.Color('#A8C8E8').lerp(new THREE.Color('#E8C3A4'),warm*.5).lerp(new THREE.Color('#192438'),dusk),.0001);
   {const u=this.skyDome.material.uniforms;
   u.top.value.copy(new THREE.Color('#2E7CD6').lerp(new THREE.Color('#4A7FB8'),warm).lerp(new THREE.Color('#101E3C'),dusk));
   u.mid.value.copy(new THREE.Color('#79B4E6').lerp(new THREE.Color('#E8A868'),warm*.85).lerp(new THREE.Color('#2A3C5E'),dusk));
   u.bot.value.copy(new THREE.Color('#DCEEF8').lerp(new THREE.Color('#FFD9A8'),warm).lerp(new THREE.Color('#3A4660'),dusk));}
   this.renderer.toneMappingExposure=THREE.MathUtils.lerp(.82,.8,dusk);this.envIntensity=THREE.MathUtils.lerp(.2,.08,dusk);this.scene.environmentIntensity=this.envIntensity;this.bloomPass.enabled=bloomEnabled&&!this.small;this.bloomPass.strength=.03+warm*.05+dusk*.42;this.bloomPass.threshold=2.2-dusk*1.5;}
  for(const m of this.ledMaterials)m.emissiveIntensity=.9+warm*1.6+dusk*3.2;
  this.fenestraWarm=clay?0:Math.max(warm*.65,dusk);
  updateFenestraShared(this.activeCam,this.fenestraWarm);this.pmremDirty=true;this.updateShift();
 }
 setCameraPreset(preset:ViewportCameraPreset,instant=false){
  const{W,H,D}=this.dims,target=new THREE.Vector3(W*.5,H*.42,D*.48);
  if(preset==='ortho'){this.activeCam=this.orthoCam;this.renderPass.camera=this.orthoCam;this.controls.object=this.orthoCam;this.controls.enableRotate=false;this.fitOrtho();this.orthoCam.position.set(W*.5,H*.46,D+110);this.controls.target.set(W*.5,H*.46,D*.5);this.controls.update();updateFenestraShared(this.orthoCam,this.fenestraWarm);return;}
  this.activeCam=this.perspCam;this.renderPass.camera=this.perspCam;this.controls.object=this.perspCam;this.controls.enableRotate=true;
  updateFenestraShared(this.perspCam,this.fenestraWarm);
  const cfg={hero:{az:-28,el:6,fov:28,mul:1.38,eye:0},street:{az:32,el:3,fov:26,mul:1.3,eye:5.8},front:{az:0,el:3,fov:28,mul:1.38,eye:0},aerial:{az:-36,el:40,fov:35,mul:1.35,eye:0}}[preset];
  this.perspCam.fov=cfg.fov;
  const cw=Math.max(2,this.container.clientWidth),ch=Math.max(2,this.container.clientHeight),aspect=cw/ch;
  this.perspCam.aspect=aspect;this.perspCam.updateProjectionMatrix();
  // Aspect-aware fit: portrait phones fit by width (horizontal fov), not
  // just height, so the facade is never clipped left/right.
  const az=THREE.MathUtils.degToRad(cfg.az),el=THREE.MathUtils.degToRad(cfg.el);
  const vTan=Math.tan(THREE.MathUtils.degToRad(cfg.fov*.5)),hTan=vTan*aspect;
  const projHalfW=(W/2)*Math.cos(az)+(D/2)*Math.abs(Math.sin(az))+1.5;
  const projHalfH=(H/2)*Math.cos(el)+(D/2)*Math.sin(el)+1.2;
  const dist=Math.max(projHalfH/vTan,projHalfW/hTan)*cfg.mul;
  const end=cfg.eye
   ?new THREE.Vector3(target.x+dist*Math.sin(az),cfg.eye,target.z+dist*Math.cos(az)) // street eye-level
   :new THREE.Vector3(target.x+dist*Math.sin(az)*Math.cos(el),Math.max(5.5,target.y+dist*Math.sin(el)),target.z+dist*Math.cos(az)*Math.cos(el));
  if(instant){this.flyAnim=null;this.perspCam.position.copy(end);this.controls.target.copy(target);this.controls.update();this.updateShift();return;}
  this.flyAnim={sp:this.perspCam.position.clone(),ep:end,st:this.controls.target.clone(),et:target,t0:performance.now(),dur:650};
 }
 private fitOrtho(aspectOverride?:number){const w=Math.max(2,this.container.clientWidth),h=Math.max(2,this.container.clientHeight),aspect=aspectOverride??w/h,halfH=Math.max(this.dims.H*.65,this.dims.W*.68/aspect);Object.assign(this.orthoCam,{left:-halfH*aspect,right:halfH*aspect,top:halfH,bottom:-halfH});this.orthoCam.updateProjectionMatrix();}
 private updateShift(){const w=Math.max(2,this.container.clientWidth),h=Math.max(2,this.container.clientHeight);if(this.activeCam===this.perspCam&&this.lightState.twoPointPerspective&&Math.abs(this.perspCam.position.y-this.controls.target.y)<16){this.perspCam.setViewOffset(w,h,0,Math.round(h*-.06),w,h);return;}this.perspCam.clearViewOffset();}
 resize(){if(this.disposed)return;const w=Math.max(2,this.container.clientWidth),h=Math.max(2,this.container.clientHeight);this.perspCam.aspect=w/h;this.perspCam.updateProjectionMatrix();this.fitOrtho();this.updateShift();this.renderer.setSize(w,h,false);this.composer.setSize(w,h);this.bloomPass.setSize(w,h);}
 capturePng(filename:string,width=2560,height=1440){
  const pw=this.container.clientWidth,ph=this.container.clientHeight,pr=this.renderer.getPixelRatio();
  try{this.renderer.setPixelRatio(1);
   // Snapshot framing matches the snapshot aspect for BOTH cameras, with
   // the two-point viewOffset cleared so the export isn't shifted.
   if(this.activeCam===this.orthoCam)this.fitOrtho(width/height);
   else{this.perspCam.aspect=width/height;this.perspCam.clearViewOffset();this.perspCam.updateProjectionMatrix();}
   this.renderer.setSize(width,height,false);this.composer.setSize(width,height);this.bloomPass.setSize(width,height);
   updateFenestraShared(this.activeCam,this.fenestraWarm);
   this.composer.render();
   const a=document.createElement('a');a.href=this.renderer.domElement.toDataURL('image/png');a.download=filename;document.body.appendChild(a);a.click();a.remove();}
  finally{this.renderer.setPixelRatio(pr);this.perspCam.aspect=pw/Math.max(1,ph);this.perspCam.updateProjectionMatrix();this.fitOrtho();this.renderer.setSize(pw,ph,false);this.composer.setSize(pw,ph);this.bloomPass.setSize(pw,ph);this.updateShift();}
 }
 private loop(){const tick=(now:number)=>{if(this.disposed)return;this.raf=requestAnimationFrame(tick);
  if(document.hidden)return; // paused while tab hidden; resumes next visible frame
  if(this.flyAnim){const raw=Math.min(1,(now-this.flyAnim.t0)/this.flyAnim.dur),k=1-Math.pow(1-raw,3);this.perspCam.position.lerpVectors(this.flyAnim.sp,this.flyAnim.ep,k);this.controls.target.lerpVectors(this.flyAnim.st,this.flyAnim.et,k);if(raw>=1)this.flyAnim=null;}
  this.controls.update();updateFenestraShared(this.activeCam,this.fenestraWarm);
  if(this.pmremDirty&&now-this.lastPmrem>=140){this.pmremDirty=false;this.lastPmrem=now;const prev=this.envRT;this.envRT=this.pmrem.fromScene(this.skyScene,.035);this.scene.environment=this.envRT.texture;this.scene.environmentIntensity=this.envIntensity;prev?.dispose();}
  this.composer.render();};this.raf=requestAnimationFrame(tick);}
 private clearGroup(group:THREE.Group){group.traverse(obj=>{const im=obj as THREE.InstancedMesh;if(im.isInstancedMesh)im.dispose();const mesh=obj as THREE.Mesh;if(mesh.isMesh&&mesh.geometry&&!SHARED_ENGINE_GEOS.has(mesh.geometry))mesh.geometry.dispose();const mat=mesh.material as THREE.Material|undefined;if(mat?.userData?.__fenestra)mat.dispose();});group.clear();}
 dispose(){if(this.disposed)return;this.disposed=true;cancelAnimationFrame(this.raf);
  this.clearGroup(this.buildingGroup);this.clearGroup(this.contextGroup);
  this.envRT?.dispose();this.pmrem.dispose();this.pbr.dispose();this.controls.dispose();
  this.bloomPass.dispose();this.outputPass.dispose();this.composer.dispose();
  for(const sky of[this.sky,this.sky.userData.probeSky as Sky|undefined]){
   if(!sky)continue;sky.geometry.dispose();
   const m=sky.material as THREE.ShaderMaterial;m.dispose();}
  this.scene.environment=null;this.renderer.dispose();this.renderer.forceContextLoss();
  this.renderer.domElement.remove();}
}
