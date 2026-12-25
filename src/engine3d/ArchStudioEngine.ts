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
const IN=1/12;
export type ViewportCameraPreset='hero'|'street'|'front'|'aerial'|'ortho';
export type ViewportRenderStyle='photoreal'|'clay';
export interface ArchSceneInput{model:ElevationModel;elements:readonly FacadeElement[];floorColors:Record<number,string>;floorFinishes?:Record<number,WallFinish>;parapetStyle?:ParapetStyle;sideWidthsFeet?:Record<FacadeSide,number>;cornerSide?:'left'|'right'}
export interface ArchLightingState{timeOfDay:number;sunAzimuthDeg:number;style:ViewportRenderStyle;bloomEnabled:boolean;twoPointPerspective:boolean}
function finishToSurface(f?:WallFinish):ArchSurfaceKind{switch(f){case 'cement':case 'kota-stone':return 'concrete';case 'wooden-look':case 'hpl-wood':return 'wood';case 'stone':case 'sandstone':case 'travertine':case 'slate':case 'marble':case 'granite':return 'stone';case 'brick':case 'exposed-brick':return 'brick';case 'glass':return 'glass';default:return 'stucco';}}
export class ArchStudioEngine{
 private container:HTMLElement;private renderer:THREE.WebGLRenderer;private scene=new THREE.Scene();private skyScene=new THREE.Scene();private sky:Sky;private pmrem:THREE.PMREMGenerator;private envRT:THREE.WebGLRenderTarget|null=null;
 private perspCam:THREE.PerspectiveCamera;private orthoCam:THREE.OrthographicCamera;private activeCam:THREE.PerspectiveCamera|THREE.OrthographicCamera;private controls:OrbitControls;
 private composer:EffectComposer;private renderPass:RenderPass;private bloomPass:UnrealBloomPass;
 private sunLight:THREE.DirectionalLight;private hemiLight:THREE.HemisphereLight;private buildingGroup=new THREE.Group();private contextGroup=new THREE.Group();private ledMaterials:THREE.MeshStandardMaterial[]=[];
 private pbr:ArchPbrFactory;private dims={W:30,H:32,D:26};private lightState:ArchLightingState={timeOfDay:10.5,sunAzimuthDeg:-38,style:'photoreal',bloomEnabled:true,twoPointPerspective:true};
 private lastInput:ArchSceneInput|null=null;private lastPmrem=0;private pmremDirty=true;private flyAnim:{sp:THREE.Vector3;ep:THREE.Vector3;st:THREE.Vector3;et:THREE.Vector3;t0:number;dur:number}|null=null;private raf=0;private disposed=false;private small:boolean;
 constructor(container:HTMLElement){
  this.container=container;this.small=Math.min(window.innerWidth,window.innerHeight)<700;
  const w=Math.max(2,container.clientWidth),h=Math.max(2,container.clientHeight);
  this.renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:true});
  this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,this.small?1.5:2));this.renderer.setSize(w,h,false);
  this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.renderer.toneMapping=THREE.AgXToneMapping;this.renderer.toneMappingExposure=1.05;this.renderer.outputColorSpace=THREE.SRGBColorSpace;
  Object.assign(this.renderer.domElement.style,{width:'100%',height:'100%',display:'block'});container.appendChild(this.renderer.domElement);
  this.pbr=new ArchPbrFactory(this.renderer.capabilities.getMaxAnisotropy());
  this.scene.fog=new THREE.FogExp2('#DCE6EF',0.0022);
  this.sky=new Sky();this.sky.scale.setScalar(1200);this.scene.add(this.sky);
  const probe=new Sky();probe.scale.setScalar(100);this.skyScene.add(probe);this.sky.userData.probeSky=probe;
  this.pmrem=new THREE.PMREMGenerator(this.renderer);this.pmrem.compileEquirectangularShader();
  this.perspCam=new THREE.PerspectiveCamera(28,w/h,.5,1600);this.orthoCam=new THREE.OrthographicCamera(-25,25,25,-25,.5,1600);this.activeCam=this.perspCam;
  this.controls=new OrbitControls(this.perspCam,this.renderer.domElement);this.controls.enableDamping=true;this.controls.dampingFactor=.075;this.controls.maxPolarAngle=Math.PI*.495;this.controls.minDistance=8;this.controls.maxDistance=240;
  this.controls.addEventListener('start',()=>{this.flyAnim=null;});
  this.sunLight=new THREE.DirectionalLight('#FFF3E0',3.4);this.sunLight.castShadow=true;const sm=this.small?1024:2048;this.sunLight.shadow.mapSize.set(sm,sm);this.sunLight.shadow.bias=-.00035;this.sunLight.shadow.normalBias=.03;this.sunLight.shadow.radius=2.4;this.scene.add(this.sunLight,this.sunLight.target);
  this.hemiLight=new THREE.HemisphereLight('#C6DFFA','#7D7262',.68);this.scene.add(this.hemiLight);
  const rim=new THREE.DirectionalLight('#BFD9F6',.32);rim.position.set(-45,28,-40);this.scene.add(rim);
  this.scene.add(this.buildingGroup,this.contextGroup);
  const rt=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,samples:this.small?2:4});
  this.composer=new EffectComposer(this.renderer,rt);this.renderPass=new RenderPass(this.scene,this.activeCam);
  this.bloomPass=new UnrealBloomPass(new THREE.Vector2(w,h),.28,.45,1.15);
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
   const openings=front.filter(el=>{const cat=ELEMENT_CATEGORY_BY_KIND[el.kind];if(cat!=='windows'&&cat!=='doors'&&el.kind!=='balcony')return false;const mid=(el.yInches+el.heightInches*.5)*IN;return mid>=fBot&&mid<=fBot+fClear;});
   this.perforatedWall(wallMat,fLeft,fBot,frontZ,fW,fClear,wallT,openings);
   this.box(this.buildingGroup,wallMat,fLeft,fBot,0,wallT,fClear,frontZ);
   this.box(this.buildingGroup,wallMat,fLeft+fW-wallT,fBot,0,wallT,fClear,frontZ);
   this.box(this.buildingGroup,wallMat,fLeft,fBot,0,fW,fClear,wallT);
   const sLeft=floor.slabLeftInches*IN,sW=floor.slabWidthInches*IN,sProj=Math.max(.35,floor.slabFrontProjectionInches*IN);
   this.box(this.buildingGroup,this.pbr.getMaterial('concrete','#EFEAE0',{repeatX:sW/10,clay}),sLeft-.08,fBot+fClear,-.08,sW+.16,floor.slabThicknessInches*IN,frontZ+sProj+.08);
   if(floor.slabSoffit==='wood'&&sProj>.5)this.box(this.buildingGroup,this.pbr.getMaterial('wood','#9B6D43',{repeatX:sW/8,clay}),sLeft,fBot+fClear-.06,frontZ,sW,.07,sProj-.04);
  }
  if(model.parapetHeightInches>0){
   const pLeft=model.topFloorLeftInches*IN,pW=model.topFloorWidthInches*IN,pH=model.parapetHeightInches*IN,pY=model.terraceLevelInches*IN,pFrontZ=D-(model.floors[model.floors.length-1]?.frontSetbackInches??0)*IN;
   const pMat=this.pbr.getMaterial('stucco','#F3EFE6',{repeatX:pW/12,clay}),cop=this.pbr.getMaterial('concrete','#DFD9CC',{clay});
   this.box(this.buildingGroup,pMat,pLeft,pY,pFrontZ-.65,pW,pH,.65);this.box(this.buildingGroup,pMat,pLeft,pY,0,.65,pH,pFrontZ);
   this.box(this.buildingGroup,pMat,pLeft+pW-.65,pY,0,.65,pH,pFrontZ);this.box(this.buildingGroup,pMat,pLeft,pY,0,pW,pH,.65);
   this.box(this.buildingGroup,cop,pLeft-.1,pY+pH,pFrontZ-.78,pW+.2,.18,.9);
  }
  for(const el of front)this.buildElement(el,model,D,clay);
  const span=Math.max(W,H,D)*.92,cam=this.sunLight.shadow.camera;cam.left=-span;cam.right=span;cam.top=span;cam.bottom=-span;cam.near=2;cam.far=span*6;cam.updateProjectionMatrix();
  this.sunLight.target.position.set(W/2,H*.42,D*.5);this.applyLighting(this.lightState,true);
 }
 private perforatedWall(mat:THREE.Material,leftX:number,botY:number,frontZ:number,width:number,height:number,thickness:number,openings:FacadeElement[]){
  const shape=new THREE.Shape();shape.moveTo(leftX,botY);shape.lineTo(leftX+width,botY);shape.lineTo(leftX+width,botY+height);shape.lineTo(leftX,botY+height);shape.closePath();
  const accepted:{x0:number;y0:number;x1:number;y1:number}[]=[];
  for(const el of openings){const x0=Math.max(leftX+.18,el.xInches*IN),x1=Math.min(leftX+width-.18,(el.xInches+el.widthInches)*IN),y0=Math.max(botY+.04,el.yInches*IN),y1=Math.min(botY+height-.16,(el.yInches+el.heightInches)*IN);
   if(x1-x0<.8||y1-y0<.8||accepted.some(a=>x0<a.x1+.08&&x1>a.x0-.08&&y0<a.y1+.08&&y1>a.y0-.08))continue;accepted.push({x0,y0,x1,y1});
   const hole=new THREE.Path();hole.moveTo(x0,y0);hole.lineTo(x1,y0);hole.lineTo(x1,y1);hole.lineTo(x0,y1);hole.closePath();shape.holes.push(hole);}
  const geo=new THREE.ExtrudeGeometry(shape,{depth:thickness,bevelEnabled:false});
  const pos=geo.getAttribute('position'),uv=geo.getAttribute('uv');for(let i=0;i<pos.count;i++)uv.setXY(i,pos.getX(i)/12,pos.getY(i)/12);uv.needsUpdate=true;
  const mesh=new THREE.Mesh(geo,mat);mesh.position.z=frontZ-thickness;mesh.castShadow=mesh.receiveShadow=true;this.buildingGroup.add(mesh);
 }
 private wallZ(model:ElevationModel,D:number,y:number,h:number){const mid=y+h*.5;for(let i=model.floors.length-1;i>=0;i--)if(mid>=model.floors[i].floorLevelInches)return D-model.floors[i].frontSetbackInches*IN;return D;}
 private buildElement(el:FacadeElement,model:ElevationModel,D:number,clay:boolean){
  const x0=el.xInches*IN,y0=el.yInches*IN,w=Math.max(.2,el.widthInches*IN),h=Math.max(.2,el.heightInches*IN),baseZ=this.wallZ(model,D,el.yInches,el.heightInches);
  const cat=ELEMENT_CATEGORY_BY_KIND[el.kind],kind=String(el.kind),depth=elementDepthFt(el),col=el.color&&el.color.toUpperCase()!=='#FFFFFF'?el.color:'';
  if(kind==='architectural-sheet-frame'||kind==='dappled-tree-shadow')return;
  const g=new THREE.Group();g.name=`El_${el.kind}`;
  const metal=this.pbr.getMaterial('metal',col||'#272C33',{clay}),glass=this.pbr.getMaterial('glass','#233544',{clay}),railGlass=this.pbr.getMaterial('glass','#A4C8DC',{clay});
  const wood=this.pbr.getMaterial('wood',col||'#9E6E42',{repeatX:Math.max(1,w/6),repeatY:Math.max(1,h/6),clay});
  const stone=this.pbr.getMaterial('stone',col||'#C6B9A3',{repeatX:Math.max(1,w/5),repeatY:Math.max(1,h/5),clay});
  const brick=this.pbr.getMaterial('brick',col||'#A6523A',{repeatX:Math.max(1,w/5),repeatY:Math.max(1,h/5),clay});
  const rcc=this.pbr.getMaterial('concrete',col||'#EAE4D8',{repeatX:Math.max(1,w/10),repeatY:Math.max(1,h/10),clay});
  if(cat==='windows'||cat==='doors'){
   const recIn=supportsRecessKind(el.kind)?clampRecessDepthInches(el.recessDepthInches??getDefaultRecessDepthInches(el.kind)):8;
   const rec=Math.min(Math.max(.5,recIn*IN),3.2),backZ=baseZ-rec,fT=.2;
   const jamb=this.pbr.getMaterial('stucco','#E2DCD0',{clay});
   this.box(g,rec>=1.2?wood:jamb,x0,y0+h-.12,backZ,w,.12,rec);this.box(g,jamb,x0,y0,backZ,.12,h,rec);this.box(g,jamb,x0+w-.12,y0,backZ,.12,h,rec);
   this.box(g,stone,x0-.08,y0-.08,backZ,w+.16,.14,rec+.18);
   if(rec>=1.2&&w>=3.2&&!clay){const led=this.led();for(const f of[.3,.7])this.cyl(g,led,x0+w*f,y0+h-.15,backZ+rec*.55,.14,.04);}
   if(cat==='doors'&&!/glass|slider|french|pivot/.test(kind)){
    this.box(g,metal,x0,y0,backZ+.05,fT,h,.3);this.box(g,metal,x0+w-fT,y0,backZ+.05,fT,h,.3);this.box(g,metal,x0,y0+h-fT,backZ+.05,w,fT,.3);
    this.box(g,wood,x0+fT,y0,backZ+.08,w-fT*2,h-fT,.2);
    this.cyl(g,this.pbr.getMaterial('metal','#C8A464',{clay}),x0+w-fT-.35,y0+h*.42,backZ+.34,.04,h*.36);
   }else{
    const cols=Math.max(1,Math.min(5,el.divisions??(w>8?3:w>4.5?2:1))),rows=/staircase/.test(kind)?Math.max(3,Math.round(h/3.5)):1;
    this.box(g,metal,x0,y0+h-fT,backZ+.08,w,fT,.28);this.box(g,metal,x0,y0,backZ+.08,w,fT,.28);this.box(g,metal,x0,y0,backZ+.08,fT,h,.28);this.box(g,metal,x0+w-fT,y0,backZ+.08,fT,h,.28);
    for(let c=1;c<cols;c++)this.box(g,metal,x0+w*c/cols-.06,y0,backZ+.1,.12,h,.24);
    for(let r=1;r<rows;r++)this.box(g,metal,x0,y0+h*r/rows-.06,backZ+.1,w,.12,.24);
    if(!clay){const pane=createFenestraPane({widthFt:Math.max(.4,w-fT*2),heightFt:Math.max(.4,h-fT*2),style:el.curtainStyle??'sheer-drapes',seed:fenestraSeed(el.id,el.xInches,el.yInches)});pane.position.set(x0+w*.5,y0+h*.5,backZ+.12);g.add(pane);}
    else this.box(g,glass,x0+fT,y0+fT,backZ+.14,w-fT*2,h-fT*2,.05,true);
   }
  }else if(cat==='balconies'||/frame-box|curved-rcc-c-frame|interlocking-l-frame/.test(kind)){
   const fT=Math.max(.42,Math.min(w,h)*.085),proj=Math.max(2.2,depth),frame=/interlocking/.test(kind)?metal:rcc;
   this.box(g,frame,x0,y0+h-fT,baseZ,w,fT,proj);this.box(g,frame,x0,y0,baseZ,w,fT,proj);this.box(g,frame,x0,y0,baseZ,fT,h,proj);
   if(!/interlocking/.test(kind))this.box(g,frame,x0+w-fT,y0,baseZ,fT,h,proj);
   else{this.box(g,frame,x0+fT,y0+h*.48,baseZ,w-fT,fT*.8,proj);this.box(g,frame,x0+w-fT,y0+h*.48,baseZ,fT,h*.52,proj);}
   this.box(g,wood,x0+fT,y0+h-fT-.07,baseZ,w-fT*2,.08,proj-.06);
   if(!clay){const led=this.led();for(const f of[.28,.72])this.cyl(g,led,x0+w*f,y0+h-fT-.1,baseZ+proj*.55,.16,.05);}
   if(cat==='balconies'){const railH=Math.min(3.5,h*.36);this.box(g,railGlass,x0+fT,y0+fT,baseZ+proj-.14,w-fT*2,railH,.06,true);this.box(g,metal,x0+fT,y0+fT+railH,baseZ+proj-.18,w-fT*2,.12,.16);}
  }else if(cat==='railings-parapet'||cat==='gates-compound'||/gate|slat|louver|shutter|screen|jaali|pergola/.test(kind)){
   const mat=/wood|timber|bifold|oculus/.test(kind)?wood:/stone|brick|terracotta/.test(kind)?stone:metal;
   const zFace=cat==='gates-compound'?D+6.2:baseZ+.08;
   if(/glass/.test(kind)){this.box(g,railGlass,x0,y0+.2,zFace,w,h-.32,.06,true);this.box(g,metal,x0,y0+h-.12,zFace-.04,w,.12,.16);this.box(g,metal,x0,y0,zFace-.04,w,.2,.18);}
   else{const count=Math.max(6,Math.min(36,Math.round(w*2.6))),step=w/count,barW=Math.max(.06,step*.42),slatD=/shutter|louver|fin/.test(kind)?Math.max(.35,depth*.7):.18;
    this.box(g,mat,x0,y0+h-.14,zFace,w,.14,slatD+.06);this.box(g,mat,x0,y0,zFace,w,.14,slatD+.06);
    for(let i=0;i<count;i++)this.box(g,mat,x0+i*step+(step-barW)*.5,y0,zFace,barW,h,slatD,true);}
  }else if(/planter|tree|shrub|plant|bougainvillea/.test(kind)){
   const leaf=this.pbr.getMaterial('stucco','#4B6B44',{clay,roughness:.92}),troughH=/planter/.test(kind)?h*.52:0;
   if(troughH>0)this.box(g,wood,x0,y0,baseZ,w,troughH,Math.max(1.1,depth));
   const blobs=Math.max(3,Math.min(9,Math.round(w/1.4)));
   for(let i=0;i<blobs;i++)this.sphere(g,leaf,x0+(i+.5)*w/blobs,y0+troughH+Math.min(1.6,h*.35),baseZ+Math.max(.6,depth*.55),Math.min(.85,w/blobs*.75));
  }else{
   const mat=/brick/.test(kind)?brick:/stone|travertine|marble|granite|quoin/.test(kind)?stone:/wood|hpl|wpc|laminate/.test(kind)?wood:/driveway|apron|paving/.test(kind)?this.pbr.getMaterial('paving',col||'#DCD7CD',{repeatX:w/5,repeatY:2,clay}):/charcoal|acp|metal/.test(kind)?metal:rcc;
   const apron=/driveway|apron|paving|step/.test(kind);
   this.box(g,mat,x0,y0,apron?D+.05:baseZ,w,/driveway|apron|paving/.test(kind)?.16:h,Math.max(.18,depth));
  }
  if(el.mirrored||el.flippedVertical){const cx=x0+w*.5,cy=y0+h*.5;g.scale.set(el.mirrored?-1:1,el.flippedVertical?-1:1,1);g.position.set(el.mirrored?cx*2:0,el.flippedVertical?cy*2:0,0);}
  this.buildingGroup.add(g);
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
  const elev=Math.sin(Math.max(-.15,Math.min(1.15,(timeOfDay-6)/13))*Math.PI)*62;
  const sunDir=new THREE.Vector3().setFromSphericalCoords(1,THREE.MathUtils.degToRad(90-elev),THREE.MathUtils.degToRad(sunAzimuthDeg));
  const upd=(s:Sky)=>{const u=s.material.uniforms,golden=Math.max(0,1-Math.abs(elev-8)/16);u.turbidity.value=clay?1.5:2.8+golden*5.5;u.rayleigh.value=clay?.35:1.35+golden*1.4;u.mieCoefficient.value=.0045+golden*.004;u.mieDirectionalG.value=.82;u.sunPosition.value.copy(sunDir);};
  this.sky.visible=!clay;upd(this.sky);upd(this.sky.userData.probeSky as Sky);
  const{W,H,D}=this.dims,dist=Math.max(W,H,D)*3;
  this.sunLight.position.set(W/2+sunDir.x*dist,Math.max(4,H*.4+sunDir.y*dist),D/2+sunDir.z*dist);
  const warm=Math.max(0,Math.min(1,(16-elev)/18)),dusk=Math.max(0,Math.min(1,(6-elev)/10));
  if(clay){this.scene.background=new THREE.Color('#FFFFFF');this.scene.fog=null;this.sunLight.color.set('#FFFFFF');this.sunLight.intensity=2.6;this.hemiLight.color.set('#EEF2F7');this.hemiLight.groundColor.set('#B4BBC6');this.hemiLight.intensity=.95;this.renderer.toneMappingExposure=1.04;this.bloomPass.enabled=false;}
  else{this.scene.background=null;this.sunLight.color.copy(new THREE.Color('#FFF5E6').lerp(new THREE.Color('#FFB86C'),warm).lerp(new THREE.Color('#5A74A8'),dusk));this.sunLight.intensity=THREE.MathUtils.lerp(3.4,.55,dusk);
   this.hemiLight.color.set('#C9E2FC').lerp(new THREE.Color('#2B3C5E'),dusk);this.hemiLight.groundColor.set('#807462').lerp(new THREE.Color('#1A202C'),dusk);this.hemiLight.intensity=THREE.MathUtils.lerp(.72,.35,dusk);
   this.scene.fog=new THREE.FogExp2(new THREE.Color('#DDE8F2').lerp(new THREE.Color('#E8C3A4'),warm*.65).lerp(new THREE.Color('#192438'),dusk),.002);
   this.renderer.toneMappingExposure=THREE.MathUtils.lerp(1.04,1.18,dusk);this.bloomPass.enabled=bloomEnabled&&!this.small;this.bloomPass.strength=.22+dusk*.32;}
  for(const m of this.ledMaterials)m.emissiveIntensity=1.4+warm*2.4+dusk*3.8;
  updateFenestraShared(this.activeCam,Math.max(warm*.65,dusk));this.pmremDirty=true;this.updateShift();
 }
 setCameraPreset(preset:ViewportCameraPreset,instant=false){
  const{W,H,D}=this.dims,target=new THREE.Vector3(W*.5,H*.42,D*.48),radius=.5*Math.hypot(W,H,D);
  if(preset==='ortho'){this.activeCam=this.orthoCam;this.renderPass.camera=this.orthoCam;this.controls.object=this.orthoCam;this.controls.enableRotate=false;this.fitOrtho();this.orthoCam.position.set(W*.5,H*.46,D+110);this.controls.target.set(W*.5,H*.46,D*.5);this.controls.update();return;}
  this.activeCam=this.perspCam;this.renderPass.camera=this.perspCam;this.controls.object=this.perspCam;this.controls.enableRotate=true;
  const cfg={hero:{az:-28,el:6,fov:28,mul:1.25},street:{az:32,el:3,fov:26,mul:1.18},front:{az:0,el:3,fov:28,mul:1.2},aerial:{az:-36,el:40,fov:35,mul:1.32}}[preset];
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
  if(this.pmremDirty&&now-this.lastPmrem>=140){this.pmremDirty=false;this.lastPmrem=now;const prev=this.envRT;this.envRT=this.pmrem.fromScene(this.skyScene,.035);this.scene.environment=this.envRT.texture;this.scene.environmentIntensity=this.lightState.style==='clay'?.35:.78;prev?.dispose();}
  this.composer.render();};this.raf=requestAnimationFrame(tick);}
 private clearGroup(group:THREE.Group){group.traverse(obj=>{const mesh=obj as THREE.Mesh;if(mesh.isMesh&&mesh.geometry&&!SHARED_ENGINE_GEOS.has(mesh.geometry))mesh.geometry.dispose();const mat=mesh.material as THREE.Material|undefined;if(mat?.userData?.__fenestra)mat.dispose();});group.clear();}
 dispose(){if(this.disposed)return;this.disposed=true;cancelAnimationFrame(this.raf);this.clearGroup(this.buildingGroup);this.clearGroup(this.contextGroup);this.envRT?.dispose();this.pmrem.dispose();this.pbr.dispose();this.controls.dispose();this.composer.dispose();this.renderer.dispose();this.renderer.domElement.remove();}
}
