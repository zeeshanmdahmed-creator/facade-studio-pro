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
import { resolveParapet7, type ParapetColors } from '../lib/parapetDesigns';
const IN=1/12;
export type ViewportCameraPreset='hero'|'street'|'front'|'aerial'|'ortho';
export type ViewportRenderStyle='photoreal'|'clay';
export interface ArchSceneInput{model:ElevationModel;elements:readonly FacadeElement[];floorColors:Record<number,string>;floorFinishes?:Record<number,WallFinish>;parapetStyle?:ParapetStyle;parapetColors?:ParapetColors;sideWidthsFeet?:Record<FacadeSide,number>;cornerSide?:'left'|'right'}
export interface ArchLightingState{timeOfDay:number;sunAzimuthDeg:number;style:ViewportRenderStyle;bloomEnabled:boolean;twoPointPerspective:boolean}
function finishToSurface(f?:WallFinish):ArchSurfaceKind{switch(f){case 'cement':case 'kota-stone':return 'concrete';case 'wooden-look':case 'hpl-wood':return 'wood';case 'stone':case 'sandstone':case 'travertine':case 'slate':case 'marble':case 'granite':return 'stone';case 'brick':case 'exposed-brick':return 'brick';case 'glass':return 'glass';default:return 'stucco';}}
export class ArchStudioEngine{
 private container:HTMLElement;private renderer:THREE.WebGLRenderer;private scene=new THREE.Scene();private skyScene=new THREE.Scene();private sky:Sky;private pmrem:THREE.PMREMGenerator;private envRT:THREE.WebGLRenderTarget|null=null;
 private perspCam:THREE.PerspectiveCamera;private orthoCam:THREE.OrthographicCamera;private activeCam:THREE.PerspectiveCamera|THREE.OrthographicCamera;private controls:OrbitControls;
 private composer:EffectComposer;private renderPass:RenderPass;private bloomPass:UnrealBloomPass;
 private sunLight:THREE.DirectionalLight;private hemiLight:THREE.HemisphereLight;private buildingGroup=new THREE.Group();private contextGroup=new THREE.Group();private ledMaterials:THREE.MeshStandardMaterial[]=[];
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
  this.scene.fog=new THREE.FogExp2('#C7D8EA',0.00035);
  this.sky=new Sky();this.sky.scale.setScalar(1200);this.scene.add(this.sky);
  const probe=new Sky();probe.scale.setScalar(100);this.skyScene.add(probe);this.sky.userData.probeSky=probe;
  this.pmrem=new THREE.PMREMGenerator(this.renderer);this.pmrem.compileEquirectangularShader();
  this.perspCam=new THREE.PerspectiveCamera(28,w/h,.5,1600);this.orthoCam=new THREE.OrthographicCamera(-25,25,25,-25,.5,1600);this.activeCam=this.perspCam;
  this.controls=new OrbitControls(this.perspCam,this.renderer.domElement);this.controls.enableDamping=true;this.controls.dampingFactor=.075;this.controls.maxPolarAngle=Math.PI*.495;this.controls.minDistance=8;this.controls.maxDistance=240;
  this.controls.addEventListener('start',()=>{this.flyAnim=null;});
  this.sunLight=new THREE.DirectionalLight('#FFF3E0',3.6);this.sunLight.castShadow=true;const sm=this.small?1024:2048;this.sunLight.shadow.mapSize.set(sm,sm);this.sunLight.shadow.bias=-.00035;this.sunLight.shadow.normalBias=.02;this.sunLight.shadow.radius=3.4;this.scene.add(this.sunLight,this.sunLight.target);
  this.hemiLight=new THREE.HemisphereLight('#CFE6FC','#8A7A63',.5);this.scene.add(this.hemiLight);
  const rim=new THREE.DirectionalLight('#CFE4FA',.4);rim.position.set(-45,28,-40);this.scene.add(rim);
  this.scene.add(this.buildingGroup,this.contextGroup);
  const rt=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,samples:this.small?2:4});
  this.composer=new EffectComposer(this.renderer,rt);this.renderPass=new RenderPass(this.scene,this.activeCam);
  this.bloomPass=new UnrealBloomPass(new THREE.Vector2(w,h),.12,.35,1.25);
  this.composer.addPass(this.renderPass);this.composer.addPass(this.bloomPass);this.composer.addPass(new OutputPass());
  this.applyLighting(this.lightState,true);this.loop();
 }
 setSceneData(input:ArchSceneInput){
  this.lastInput=input;this.clearGroup(this.buildingGroup);this.clearGroup(this.contextGroup);this.ledMaterials.length=0;
  const{model,elements,floorColors,floorFinishes}=input;
  const W=Math.max(10,model.plotWidthInches*IN),D=Math.max(16,Math.min(48,input.sideWidthsFeet?.left??Math.max(22,W*.85))),H=Math.max(12,model.totalHeightInches*IN);
  this.dims={W,H,D};const clay=this.lightState.style==='clay';
  this.buildSite(W,D,clay);
  const plinthH=Math.max(.25,model.plinthTopInches*IN);
  this.box(this.buildingGroup,this.pbr.getMaterial('concrete','#D5CEC0',{repeatX:W/10,clay}),0,0,0,W,plinthH,D+.15);
  const front=elements.filter(e=>(e.side??'front')==='front');const wallT=.78;
  for(const floor of model.floors){
   const fLeft=floor.leftInches*IN,fW=floor.widthInches*IN,fBot=floor.floorLevelInches*IN,fClear=floor.clearHeightInches*IN,frontZ=D-floor.frontSetbackInches*IN;
   const wallMat=this.pbr.getMaterial(finishToSurface(floorFinishes?.[floor.index]),floorColors[floor.index]??'#F3EFE6',{repeatX:Math.max(1,fW/12),repeatY:Math.max(1,fClear/12),clay});
   const openings=front.filter(el=>{const cat=ELEMENT_CATEGORY_BY_KIND[el.kind];if(cat!=='windows'&&cat!=='doors'&&el.kind!=='balcony'&&el.kind!=='recessed-balcony'&&el.kind!=='recessed-balcony-wood-soffit'&&el.kind!=='frame-box-balcony')return false;const mid=(el.yInches+el.heightInches*.5)*IN;return mid>=fBot&&mid<=fBot+fClear;});
   this.perforatedWall(wallMat,fLeft,fBot,frontZ,fW,fClear,wallT,openings);
   this.box(this.buildingGroup,wallMat,fLeft,fBot,0,wallT,fClear,frontZ);
   this.box(this.buildingGroup,wallMat,fLeft+fW-wallT,fBot,0,wallT,fClear,frontZ);
   this.box(this.buildingGroup,wallMat,fLeft,fBot,0,fW,fClear,wallT);
   const sLeft=floor.slabLeftInches*IN,sW=floor.slabWidthInches*IN,sProj=Math.max(.35,floor.slabFrontProjectionInches*IN);
   this.box(this.buildingGroup,this.pbr.getMaterial('concrete','#EFEAE0',{repeatX:sW/10,clay}),sLeft-.08,fBot+fClear,-.08,sW+.16,floor.slabThicknessInches*IN,frontZ+sProj+.08);
   if(floor.slabSoffit==='wood'&&sProj>.5)this.box(this.buildingGroup,this.pbr.getMaterial('wood','#9B6D43',{repeatX:sW/8,clay}),sLeft,fBot+fClear-.06,frontZ,sW,.07,sProj-.04);
  }
  this.buildParapet(input,W,D,clay);
  for(const el of front)this.buildElement(el,model,D,clay,front);
  const span=Math.max(W,H,D)*.92,cam=this.sunLight.shadow.camera;cam.left=-span;cam.right=span;cam.top=span;cam.bottom=-span;cam.near=2;cam.far=span*6;cam.updateProjectionMatrix();
  this.sunLight.target.position.set(W/2,H*.42,D*.5);this.applyLighting(this.lightState,true);
 }
 private perforatedWall(mat:THREE.Material,leftX:number,botY:number,frontZ:number,width:number,height:number,thickness:number,openings:FacadeElement[]){
  const shape=new THREE.Shape();shape.moveTo(leftX,botY);shape.lineTo(leftX+width,botY);shape.lineTo(leftX+width,botY+height);shape.lineTo(leftX,botY+height);shape.closePath();
  const rects:{x0:number;y0:number;x1:number;y1:number}[]=[];
  for(const el of openings){const x0=Math.max(leftX+.18,el.xInches*IN),x1=Math.min(leftX+width-.18,(el.xInches+el.widthInches)*IN),y0=Math.max(botY+.04,el.yInches*IN),y1=Math.min(botY+height-.16,(el.yInches+el.heightInches)*IN);
   if(x1-x0<.8||y1-y0<.8)continue;rects.push({x0,y0,x1,y1});}
  // Merge overlapping/adjacent openings into union holes so a window placed
  // over/near another opening still gets one clean cut with wall piers beside it.
  let merged=true;
  while(merged){merged=false;
   for(let i=0;i<rects.length&&!merged;i++)for(let j=i+1;j<rects.length;j++){
    const a=rects[i],b=rects[j];
    if(a.x0<b.x1+.08&&a.x1>b.x0-.08&&a.y0<b.y1+.08&&a.y1>b.y0-.08){
     rects[i]={x0:Math.min(a.x0,b.x0),y0:Math.min(a.y0,b.y0),x1:Math.max(a.x1,b.x1),y1:Math.max(a.y1,b.y1)};
     rects.splice(j,1);merged=true;break;}}}
  for(const r of rects){const hole=new THREE.Path();hole.moveTo(r.x0,r.y0);hole.lineTo(r.x1,r.y0);hole.lineTo(r.x1,r.y1);hole.lineTo(r.x0,r.y1);hole.closePath();shape.holes.push(hole);}
  const geo=new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:false});
  const pos=geo.getAttribute('position'),uv=geo.getAttribute('uv');for(let i=0;i<pos.count;i++)uv.setXY(i,pos.getX(i)/12,pos.getY(i)/12);uv.needsUpdate=true;
  const mesh=new THREE.Mesh(geo,mat);mesh.position.z=frontZ-thickness;mesh.castShadow=mesh.receiveShadow=true;this.buildingGroup.add(mesh);
  // Wall jamb lining around each opening: piers/reveals beside the window,
  // closing any slit between the cut hole and the window frame.
  for(const r of rects){const jw=.14,jz=frontZ-thickness;
   this.box(this.buildingGroup,mat,r.x0-jw,r.y0,jz,jw,r.y1-r.y0,thickness);
   this.box(this.buildingGroup,mat,r.x1,r.y0,jz,jw,r.y1-r.y0,thickness);
   this.box(this.buildingGroup,mat,r.x0-jw,r.y1,jz,(r.x1-r.x0)+jw*2,jw,thickness);
   this.box(this.buildingGroup,mat,r.x0-jw,r.y0-jw,jz,(r.x1-r.x0)+jw*2,jw,thickness);}
 }
 private wallZ(model:ElevationModel,D:number,y:number,h:number){const mid=y+h*.5;for(let i=model.floors.length-1;i>=0;i--)if(mid>=model.floors[i].floorLevelInches)return D-model.floors[i].frontSetbackInches*IN;return D;}
 private kit(clay:boolean,openings:{x0:number;y0:number;x1:number;y1:number}[]=[]):DesignKit{return{clay,openings,
  box:(p,m,x,y,z,w,h,d,sharp)=>this.box(p,m,x,y,z,w,h,d,sharp),
  cyl:(p,m,cx,yb,cz,r,h)=>this.cyl(p,m,cx,yb,cz,r,h),
  sphere:(p,m,cx,cy,cz,r)=>this.sphere(p,m,cx,cy,cz,r),
  mat:(kind,hex,opts)=>this.pbr.getMaterial(kind,hex,{...opts,clay}),
  led:()=>this.led(),
  extrude:(p,m,shape,x,y,z,depth)=>{const mesh=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:Math.max(.02,depth),bevelEnabled:false,curveSegments:20}),m);mesh.position.set(x,y,z);mesh.castShadow=!m.transparent;mesh.receiveShadow=true;p.add(mesh);},
  bar:(p,m,x1,y1,x2,y2,z,t=.08,d=.12)=>{const len=Math.hypot(x2-x1,y2-y1);if(len<.02)return;const mesh=new THREE.Mesh(UNIT_SHARP_BOX,m);mesh.scale.set(len,t,d);mesh.position.set((x1+x2)/2,(y1+y2)/2,z+d/2);mesh.rotation.z=Math.atan2(y2-y1,x2-x1);mesh.castShadow=!m.transparent;mesh.receiveShadow=true;p.add(mesh);},
 };}
 private buildElement(el:FacadeElement,model:ElevationModel,D:number,clay:boolean,front:readonly FacadeElement[]=[]){
  if(el.kind==='architectural-sheet-frame')return;
  const baseZ=this.wallZ(model,D,el.yInches,el.heightInches);
  const cat=ELEMENT_CATEGORY_BY_KIND[el.kind];
  const g=new THREE.Group();g.name=`El_${el.kind}`;
  const b=elBox(el,baseZ,elementDepthFt(el));
  const NON_CUT=new Set(['box-bay-window','square-bay-window','oriel-window','corner-l-window','corner-window-wrap','skylight-window']);
  const openings=front.filter(o=>{if(o.id===el.id||NON_CUT.has(o.kind))return false;const c=ELEMENT_CATEGORY_BY_KIND[o.kind];if(c!=='windows'&&c!=='doors'&&o.kind!=='recessed-balcony')return false;
   return o.xInches<el.xInches+el.widthInches&&o.xInches+o.widthInches>el.xInches&&o.yInches<el.yInches+el.heightInches&&o.yInches+o.heightInches>el.yInches;})
   .map(o=>({x0:Math.max(el.xInches,o.xInches)*IN,y0:Math.max(el.yInches,o.yInches)*IN,x1:Math.min(el.xInches+el.widthInches,o.xInches+o.widthInches)*IN,y1:Math.min(el.yInches+el.heightInches,o.yInches+o.heightInches)*IN}));
  const k=this.kit(clay,openings);
  const handled=buildOpeningDesign(k,g,el,b,cat)||buildSurfaceDesign(k,g,el,b,cat)||buildExtraDesign(k,g,el,b,cat);
  if(!handled){ // honest fallback, should not happen for 296 kinds
   this.box(g,this.pbr.getMaterial('concrete',b.col||'#EAE4D8',{clay}),b.x0,b.y0,baseZ,b.w,b.h,Math.max(.18,b.depth));
  }
  if(el.mirrored||el.flippedVertical){const cx=b.x0+b.w*.5,cy=b.y0+b.h*.5;g.scale.set(el.mirrored?-1:1,el.flippedVertical?-1:1,1);g.position.set(el.mirrored?cx*2:0,el.flippedVertical?cy*2:0,0);}
  this.buildingGroup.add(g);
 }
 private buildParapet(input:ArchSceneInput,W:number,D:number,clay:boolean){
  const{model}=input;if(model.parapetHeightInches<=0)return;
  const pLeft=model.topFloorLeftInches*IN,pW=model.topFloorWidthInches*IN,pH=model.parapetHeightInches*IN,pY=model.terraceLevelInches*IN;
  const pFrontZ=D-(model.floors[model.floors.length-1]?.frontSetbackInches??0)*IN;
  const style=input.parapetStyle??'simple',spec=resolveParapet7(style,input.parapetColors);
  const M=(kind:ArchSurfaceKind,hex:string)=>this.pbr.getMaterial(kind,hex,{clay,repeatX:Math.max(1,pW/10)});
  const g=this.buildingGroup;
  if(spec){
   const wingH=pH*.72,pierH=pH*.88,cx0=pLeft+pW*.33,cw=pW*.34;
   // wings + piers + raised centre (33-67%) per shared 2D spec
   this.box(g,M('stucco',spec.wing),pLeft,pY,pFrontZ-.65,pW*.33,wingH,.65);
   this.box(g,M('stucco',spec.wing),pLeft+pW*.67,pY,pFrontZ-.65,pW*.33,wingH,.65);
   const grooves=Math.max(4,Math.min(18,Math.round(pW/2.2)));
   for(let i=0;i<grooves;i++){const gx=pLeft+(i+.5)*pW/grooves;if(gx>cx0-.3&&gx<cx0+cw+.3)continue;this.box(g,M('metal',spec.groove),gx-.035,pY+.12,pFrontZ-.02,.07,wingH-.24,.08,true);}
   this.box(g,M('stucco',spec.pier),pLeft,pY,pFrontZ-.78,Math.max(.7,pW*.045),pierH,.85);
   this.box(g,M('stucco',spec.pier),pLeft+pW-Math.max(.7,pW*.045),pY,pFrontZ-.78,Math.max(.7,pW*.045),pierH,.85);
   this.box(g,M('stucco',spec.centreFrame),cx0-.14,pY,pFrontZ-.8,cw+.28,pH,.9);
   const centreKind:ArchSurfaceKind=/wood|slat/.test(spec.detail)?'wood':/stone/.test(spec.detail)?'stone':'metal';
   this.box(g,M(centreKind,spec.centre),cx0,pY+.1,pFrontZ-.62,cw,pH-.2,.72);
   const acc=M('metal',spec.accent),midX=cx0+cw/2;
   if(spec.detail==='arch-diamond'){
    const aw=cw*.58,ah=pH*.72,r=Math.min(aw/2,ah*.48),sy=ah-r,sh=new THREE.Shape();
    sh.moveTo(0,0);sh.lineTo(aw,0);sh.lineTo(aw,sy);sh.absarc(aw/2,sy,r,0,Math.PI,false);sh.lineTo(0,0);
    const m=new THREE.Mesh(new THREE.ExtrudeGeometry(sh,{depth:.12,bevelEnabled:false,curveSegments:20}),M('wood',spec.centre));
    m.position.set(midX-aw/2,pY+pH*.1,pFrontZ+.02);m.castShadow=m.receiveShadow=true;g.add(m);
    const dia=new THREE.Shape();dia.moveTo(0,pH*.2);dia.lineTo(cw*.1,0);dia.lineTo(0,-pH*.2);dia.lineTo(-cw*.1,0);dia.closePath();
    const dm=new THREE.Mesh(new THREE.ExtrudeGeometry(dia,{depth:.09,bevelEnabled:false}),acc);
    dm.position.set(midX,pY+pH*.52,pFrontZ+.16);dm.castShadow=true;g.add(dm);
    if(!clay)for(const fx of[cx0+cw*.07,cx0+cw*.88])this.box(g,this.led(),fx,pY+pH*.12,pFrontZ+.1,cw*.045,pH*.72,.05,true);
   }else if(spec.detail==='gold-tree'){
    this.box(g,acc,midX-.05,pY+pH*.14,pFrontZ+.08,.1,pH*.5,.07,true);
    for(const d of[-1,1]){const br=new THREE.Mesh(UNIT_SHARP_BOX,acc);br.scale.set(cw*.24,.08,.07);br.position.set(midX+d*cw*.1,pY+pH*.58,pFrontZ+.11);br.rotation.z=d*.58;br.castShadow=true;g.add(br);}
    for(const f of[-.2,-.1,0,.1,.2])this.box(g,acc,midX+cw*f-.07,pY+pH*(.72-Math.abs(f)*.3),pFrontZ+.08,.14,.14,.07,true);
    for(const fx of[cx0+cw*.04,cx0+cw*.92])this.box(g,acc,fx,pY+pH*.12,pFrontZ+.08,cw*.04,pH*.72,.07,true);
   }else if(spec.detail==='stone-centre'){
    for(let rI=0;rI<4;rI++)for(let cI=0;cI<3;cI++)
     this.box(g,M('stone',rI%2?spec.centre:spec.accent),cx0+cw*.1+(cw*.8/3)*cI+.04,pY+pH*.12+(pH*.72/4)*rI+.04,pFrontZ+.02,cw*.8/3-.08,pH*.72/4-.08,.12);
    if(!clay)for(const fx of[cx0+cw*.16,cx0+cw*.84])this.box(g,this.led(),fx-.08,pY+pH*.5,pFrontZ+.16,.16,.24,.08,true);
   }else if(spec.detail==='wood-slat-centre'){
    for(let i=0;i<9;i++)this.box(g,M('wood',i%2?spec.accent:spec.centre),cx0+cw*.1+(cw*.8/9)*i+.03,pY+pH*.12,pFrontZ+.02,cw*.8/9-.06,pH*.72,.14);
    if(!clay)this.box(g,this.led(),midX-.08,pY+pH*.52,pFrontZ+.18,.16,.24,.08,true);
   }else if(spec.detail==='wood-slits'){
    for(const f of[.38,.5,.62])this.box(g,M('metal','#22262C'),cx0+cw*f-cw*.02,pY+pH*.18,pFrontZ+.1,cw*.04,pH*.64,.07,true);
    if(!clay)this.box(g,this.led(),midX-.08,pY+pH*.62,pFrontZ+.16,.16,.22,.08,true);
   }else if(spec.detail==='slat-wings'){
    for(let i=0;i<4;i++)this.box(g,M('concrete',spec.groove),cx0+cw*.14,pY+pH*(.28+i*.16),pFrontZ+.1,cw*.72,.05,.05,true);
    for(const f of[.32,.5,.68])this.box(g,acc,midX-cw*.08,pY+pH*(1-f)-pH*.035,pFrontZ+.1,cw*.16,pH*.07,.07,true);
   }else{const bars=5;for(let i=0;i<bars;i++)this.box(g,acc,cx0+cw*(i+1)/(bars+1)-.045,pY+pH*.16,pFrontZ+.08,.09,pH*.68,.09,true);}
   // Wing detail + pier sconces (all Design 01-07)
   for(const[wx,ww]of[[pLeft,pW*.33],[pLeft+pW*.67,pW*.33]]as const){
    if(spec.detail==='slat-wings'||spec.detail==='wood-slat-centre'){
     this.box(g,M('metal',spec.groove),wx+ww*.07,pY+wingH*.14,pFrontZ-.02,ww*.86,wingH*.68,.08,true);
     for(let i=0;i<6;i++)this.box(g,M('wood',spec.accent),wx+ww*.1,pY+wingH*(.2+i*.1),pFrontZ+.05,ww*.8,wingH*.055,.09,true);
    }else for(let i=0;i<3;i++)this.box(g,M('concrete',spec.groove),wx+ww*.12,pY+wingH*(.28+i*.22),pFrontZ+.01,ww*.76,.05,.04,true);
    if(spec.detail==='gold-bars')this.box(g,acc,wx+ww*.41,pY+wingH*.32,pFrontZ+.01,ww*.18,wingH*.34,.1,true);
   }
   if(!clay)for(const px of[pLeft+Math.max(.7,pW*.045)/2,pLeft+pW-Math.max(.7,pW*.045)/2]){
    this.box(g,M('metal','#232830'),px-.11,pY+pH*.44,pFrontZ+.1,.22,.36,.14,true);
    this.box(g,this.led(),px-.09,pY+pH*.44+.34,pFrontZ+.12,.18,.05,.1,true);
    this.box(g,this.led(),px-.09,pY+pH*.44-.03,pFrontZ+.12,.18,.05,.1,true);
   }
   if(!clay){const led=this.led();for(const f of[.18,.5,.82])this.cyl(g,led,pLeft+pW*f,pY+wingH-.28,pFrontZ+.06,.11,.05);}
   this.box(g,M('concrete',spec.coping),pLeft-.1,pY+wingH,pFrontZ-.78,pW*.33+.1,.15,.9);
   this.box(g,M('concrete',spec.coping),pLeft+pW*.67,pY+wingH,pFrontZ-.78,pW*.33+.1,.15,.9);
   this.box(g,M('concrete',spec.coping),cx0-.2,pY+pH,pFrontZ-.9,cw+.4,.17,1.05);
  }else{
   const pMat=M('stucco','#F3EFE6'),cop=M('concrete','#DFD9CC'),dark=M('metal','#2E3238');
   if(style==='roof-railing-parapet'||style==='ms-louvered-parapet'){
    this.box(g,pMat,pLeft,pY,pFrontZ-.6,pW,pH*.28,.6);
    const n=Math.max(8,Math.min(48,Math.round(pW/.55)));
    for(let i=0;i<n;i++)this.box(g,dark,pLeft+(i+.5)*pW/n-.04,pY+pH*.28,pFrontZ-.35,.08,pH*.66,.1,true);
    this.box(g,dark,pLeft,pY+pH-.1,pFrontZ-.42,pW,.12,.24);
   }else if(style==='cutout'||style==='parapet-with-cutout'){
    this.box(g,pMat,pLeft,pY,pFrontZ-.65,pW,pH*.3,.65);this.box(g,pMat,pLeft,pY+pH*.72,pFrontZ-.65,pW,pH*.28,.65);
    const n=Math.max(3,Math.min(9,Math.round(pW/4)));
    for(let i=0;i<=n;i++)this.box(g,pMat,pLeft+i*pW/n-.18,pY+pH*.3,pFrontZ-.65,.36,pH*.42,.65);
    this.box(g,cop,pLeft-.1,pY+pH,pFrontZ-.78,pW+.2,.16,.9);
   }else{
    this.box(g,pMat,pLeft,pY,pFrontZ-.65,pW,pH,.65);
    if(style==='layered-cornice'||style==='decorative'||style==='horizontal-bands'){for(const f of[.32,.58,.84])this.box(g,cop,pLeft-.06,pY+pH*f,pFrontZ-.72,pW+.12,.13,.8);}
    if(style==='three-block'){for(const f of[.08,.42,.76])this.box(g,M('stucco','#E7DFCF'),pLeft+pW*f,pY,pFrontZ-.82,pW*.16,pH*1.04,.85);}
    this.box(g,cop,pLeft-.1,pY+pH,pFrontZ-.78,pW+.2,.18,.9);
   }
  }
  const sideMat=M('stucco',spec?spec.wing:'#F3EFE6');
  this.box(g,sideMat,pLeft,pY,0,.65,pH*.82,pFrontZ);
  this.box(g,sideMat,pLeft+pW-.65,pY,0,.65,pH*.82,pFrontZ);
  this.box(g,sideMat,pLeft,pY,0,pW,pH*.82,.65);
  this.box(g,M('concrete',spec?spec.coping:'#DFD9CC'),pLeft-.08,pY+pH*.82,-.08,pW+.16,.14,.85);
 }
 private buildSite(W:number,D:number,clay:boolean){
  const ground=new THREE.Mesh(UNIT_SHARP_BOX,this.pbr.getMaterial('stucco',clay?'#ECEEF2':'#96A089',{repeatX:40,repeatY:40,clay,roughness:.96}));
  ground.scale.set(520,.2,520);ground.position.set(W/2,-.1,D/2);ground.receiveShadow=true;this.contextGroup.add(ground);
  this.box(this.contextGroup,this.pbr.getMaterial('paving','#D8D4CA',{repeatX:(W+14)/6,repeatY:3,clay}),-6,0,D,W+12,.14,14);
  this.box(this.contextGroup,this.pbr.getMaterial('concrete','#C9C4BA',{clay}),-80,0,D+14,W+160,.36,.7);
  this.box(this.contextGroup,this.pbr.getMaterial('concrete',clay?'#DDE1E7':'#32363D',{repeatX:28,repeatY:3,clay,roughness:.92}),-120,-.04,D+14.7,W+240,.12,24,true);
 }
 private led(){const m=this.pbr.getEmissiveLedMaterial(2.8);if(!this.ledMaterials.includes(m))this.ledMaterials.push(m);return m;}
 private box(parent:THREE.Object3D,mat:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number,sharp=false){
  if(w<=.01||h<=.01||d<=.01)return;const m=new THREE.Mesh(sharp?UNIT_SHARP_BOX:UNIT_BEVEL_BOX,mat);m.scale.set(w,h,d);m.position.set(x+w/2,y+h/2,z+d/2);m.castShadow=!mat.transparent;m.receiveShadow=true;parent.add(m);}
 private cyl(parent:THREE.Object3D,mat:THREE.Material,cx:number,yBot:number,cz:number,r:number,h:number){const m=new THREE.Mesh(UNIT_CYLINDER,mat);m.scale.set(r,h,r);m.position.set(cx,yBot+h/2,cz);m.castShadow=m.receiveShadow=true;parent.add(m);}
 private sphere(parent:THREE.Object3D,mat:THREE.Material,cx:number,cy:number,cz:number,r:number){const m=new THREE.Mesh(UNIT_SPHERE,mat);m.scale.setScalar(Math.max(.05,r));m.position.set(cx,cy,cz);m.castShadow=m.receiveShadow=true;parent.add(m);}
 applyLighting(next:Partial<ArchLightingState>,force=false){
  const styleChanged=next.style!==undefined&&next.style!==this.lightState.style;
  this.lightState={...this.lightState,...next};
  if(styleChanged&&this.lastInput&&!force){this.setSceneData(this.lastInput);return;}
  const{timeOfDay,sunAzimuthDeg,style,bloomEnabled}=this.lightState,clay=style==='clay';
  const elev=Math.max(-9,Math.min(56,Math.sin(Math.PI*(timeOfDay-6.3)/13.2)*56));
  const sunDir=new THREE.Vector3().setFromSphericalCoords(1,THREE.MathUtils.degToRad(90-elev),THREE.MathUtils.degToRad(sunAzimuthDeg));
  const upd=(s:Sky)=>{const u=s.material.uniforms,golden=Math.max(0,1-Math.abs(elev-8)/16);u.turbidity.value=clay?1.5:4.5+golden*6;u.rayleigh.value=clay?.35:4.2+golden*.6;u.mieCoefficient.value=.004+golden*.006;u.mieDirectionalG.value=.82;u.sunPosition.value.copy(sunDir);};
  this.sky.visible=!clay;upd(this.sky);upd(this.sky.userData.probeSky as Sky);
  const{W,H,D}=this.dims,dist=Math.max(W,H,D)*3;
  this.sunLight.position.set(W/2+sunDir.x*dist,Math.max(4,H*.4+sunDir.y*dist),D/2+sunDir.z*dist);
  const warm=Math.max(0,Math.min(1,(24-elev)/22)),dusk=Math.max(0,Math.min(1,(5-elev)/9)),sinElev=Math.sin(THREE.MathUtils.degToRad(Math.max(0,elev)));
  if(clay){this.scene.background=new THREE.Color('#E8EDF3');this.scene.fog=null;this.sunLight.color.set('#FFFFFF');this.sunLight.intensity=3.6;this.hemiLight.color.set('#EEF2F7');this.hemiLight.groundColor.set('#B4BBC6');this.hemiLight.intensity=.85;this.renderer.toneMappingExposure=.85;this.envIntensity=.05;this.scene.environmentIntensity=.03;this.bloomPass.enabled=false;}
  else{this.scene.background=null;this.sunLight.color.copy(new THREE.Color('#FFF5E6').lerp(new THREE.Color('#FFB86C'),warm).lerp(new THREE.Color('#5A74A8'),dusk));this.sunLight.intensity=THREE.MathUtils.lerp(4.6*Math.max(.45,Math.min(1,.45+sinElev)),.5,dusk);
   this.hemiLight.color.set('#C9E2FC').lerp(new THREE.Color('#2B3C5E'),dusk);this.hemiLight.groundColor.set('#807462').lerp(new THREE.Color('#1A202C'),dusk);this.hemiLight.intensity=THREE.MathUtils.lerp(.42,.3,dusk);
   this.scene.fog=new THREE.FogExp2(new THREE.Color('#C7D8EA').lerp(new THREE.Color('#E8C3A4'),warm*.65).lerp(new THREE.Color('#192438'),dusk),.00035);
   this.renderer.toneMappingExposure=THREE.MathUtils.lerp(.55,.72,dusk);this.envIntensity=THREE.MathUtils.lerp(.05,.02,dusk);this.scene.environmentIntensity=this.envIntensity;this.bloomPass.enabled=bloomEnabled&&!this.small;this.bloomPass.strength=.03+warm*.05+dusk*.42;this.bloomPass.threshold=2.2-dusk*1.5;}
  for(const m of this.ledMaterials)m.emissiveIntensity=.9+warm*1.6+dusk*3.2;
  updateFenestraShared(this.activeCam,Math.max(warm*.65,dusk));this.pmremDirty=true;this.updateShift();
 }
 setCameraPreset(preset:ViewportCameraPreset,instant=false){
  const{W,H,D}=this.dims,target=new THREE.Vector3(W*.5,H*.42,D*.48),radius=.5*Math.hypot(W,H,D);
  if(preset==='ortho'){this.activeCam=this.orthoCam;this.renderPass.camera=this.orthoCam;this.controls.object=this.orthoCam;this.controls.enableRotate=false;this.fitOrtho();this.orthoCam.position.set(W*.5,H*.46,D+110);this.controls.target.set(W*.5,H*.46,D*.5);this.controls.update();return;}
  this.activeCam=this.perspCam;this.renderPass.camera=this.perspCam;this.controls.object=this.perspCam;this.controls.enableRotate=true;
  const cfg={hero:{az:-28,el:6,fov:28,mul:.98},street:{az:32,el:3,fov:26,mul:.95},front:{az:0,el:3,fov:28,mul:.98},aerial:{az:-36,el:40,fov:35,mul:1.05}}[preset];
  this.perspCam.fov=cfg.fov;this.perspCam.updateProjectionMatrix();
  const dist=radius/Math.sin(THREE.MathUtils.degToRad(cfg.fov*.5))*cfg.mul,az=THREE.MathUtils.degToRad(cfg.az),el=THREE.MathUtils.degToRad(cfg.el);
  const end=new THREE.Vector3(target.x+dist*Math.sin(az)*Math.cos(el),Math.max(5.5,target.y+dist*Math.sin(el)),target.z+dist*Math.cos(az)*Math.cos(el));
  if(instant){this.flyAnim=null;this.perspCam.position.copy(end);this.controls.target.copy(target);this.controls.update();this.updateShift();return;}
  this.flyAnim={sp:this.perspCam.position.clone(),ep:end,st:this.controls.target.clone(),et:target,t0:performance.now(),dur:650};
 }
 private fitOrtho(){const w=Math.max(2,this.container.clientWidth),h=Math.max(2,this.container.clientHeight),aspect=w/h,halfH=Math.max(this.dims.H*.65,this.dims.W*.68/aspect);Object.assign(this.orthoCam,{left:-halfH*aspect,right:halfH*aspect,top:halfH,bottom:-halfH});this.orthoCam.updateProjectionMatrix();}
 private updateShift(){const w=Math.max(2,this.container.clientWidth),h=Math.max(2,this.container.clientHeight);if(this.activeCam===this.perspCam&&this.lightState.twoPointPerspective&&Math.abs(this.perspCam.position.y-this.controls.target.y)<16){this.perspCam.setViewOffset(w,h,0,Math.round(h*-.06),w,h);return;}this.perspCam.clearViewOffset();}
 resize(){if(this.disposed)return;const w=Math.max(2,this.container.clientWidth),h=Math.max(2,this.container.clientHeight);this.perspCam.aspect=w/h;this.perspCam.updateProjectionMatrix();this.fitOrtho();this.updateShift();this.renderer.setSize(w,h,false);this.composer.setSize(w,h);this.bloomPass.setSize(w,h);}
 capturePng(filename:string,width=2560,height=1440){
  const pw=this.container.clientWidth,ph=this.container.clientHeight,pr=this.renderer.getPixelRatio();
  try{this.renderer.setPixelRatio(1);this.perspCam.aspect=width/height;this.perspCam.updateProjectionMatrix();this.renderer.setSize(width,height,false);this.composer.setSize(width,height);this.bloomPass.setSize(width,height);this.composer.render();
   const a=document.createElement('a');a.href=this.renderer.domElement.toDataURL('image/png');a.download=filename;document.body.appendChild(a);a.click();a.remove();}
  finally{this.renderer.setPixelRatio(pr);this.perspCam.aspect=pw/Math.max(1,ph);this.perspCam.updateProjectionMatrix();this.renderer.setSize(pw,ph,false);this.composer.setSize(pw,ph);this.bloomPass.setSize(pw,ph);this.updateShift();}
 }
 private loop(){const tick=(now:number)=>{if(this.disposed)return;this.raf=requestAnimationFrame(tick);
  if(this.flyAnim){const raw=Math.min(1,(now-this.flyAnim.t0)/this.flyAnim.dur),k=1-Math.pow(1-raw,3);this.perspCam.position.lerpVectors(this.flyAnim.sp,this.flyAnim.ep,k);this.controls.target.lerpVectors(this.flyAnim.st,this.flyAnim.et,k);if(raw>=1)this.flyAnim=null;}
  this.controls.update();
  if(this.pmremDirty&&now-this.lastPmrem>=140){this.pmremDirty=false;this.lastPmrem=now;const prev=this.envRT;this.envRT=this.pmrem.fromScene(this.skyScene,.035);this.scene.environment=this.envRT.texture;this.scene.environmentIntensity=this.envIntensity;prev?.dispose();}
  this.composer.render();};this.raf=requestAnimationFrame(tick);}
 private clearGroup(group:THREE.Group){group.traverse(obj=>{const im=obj as THREE.InstancedMesh;if(im.isInstancedMesh)im.dispose();const mesh=obj as THREE.Mesh;if(mesh.isMesh&&mesh.geometry&&!SHARED_ENGINE_GEOS.has(mesh.geometry))mesh.geometry.dispose();const mat=mesh.material as THREE.Material|undefined;if(mat?.userData?.__fenestra)mat.dispose();});group.clear();}
 dispose(){if(this.disposed)return;this.disposed=true;cancelAnimationFrame(this.raf);this.clearGroup(this.buildingGroup);this.clearGroup(this.contextGroup);this.envRT?.dispose();this.pmrem.dispose();this.pbr.dispose();this.controls.dispose();this.composer.dispose();this.renderer.dispose();this.renderer.domElement.remove();}
}
