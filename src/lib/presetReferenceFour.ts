import type { MaterialSwatchId } from './colors';
import { computeElevationModel, ElevationModel } from './elevation';
import { CurtainStyle, ElementKind, ElementStyle, FacadeElement, FacadeSide, WindowBorderStyle, clampElementPosition, createElementId, getElementDefinition, getMaxElevationTopInches } from './elements';
import type { BuiltPresetElevation } from './presets';
interface S { side?:FacadeSide; kind:ElementKind; style?:ElementStyle; borderStyle?:WindowBorderStyle; divisions?:number; curtainStyle?:CurtainStyle; revealDepthInches?:number; color:string; materialFinish?:MaterialSwatchId; depthShadow?:number; x:number; y:number; w:number; h:number; }
function mat(specs:S[],model:ElevationModel,span:number):FacadeElement[]{const W=model.plotWidthInches;return specs.map(s=>{const d=getElementDefinition(s.kind);const sx=Math.round(s.x/span*W);const sw=Math.max(Math.min(d.minWidthInches,W),Math.round(s.w/span*W));const h=Math.min(getMaxElevationTopInches(model,s.kind),s.h);const c=clampElementPosition(sx,s.y,sw,h,model,s.kind);return{id:createElementId(),side:s.side??'front',kind:s.kind,...(s.style?{style:s.style}:{}),...(s.borderStyle?{borderStyle:s.borderStyle}:{}),...(s.divisions!==undefined?{divisions:s.divisions}:{}),...(s.curtainStyle?{curtainStyle:s.curtainStyle}:{}),...(s.revealDepthInches!==undefined?{revealDepthInches:s.revealDepthInches}:{}),...(s.materialFinish?{materialFinish:s.materialFinish}:{}),...(s.depthShadow!==undefined?{depthShadow:s.depthShadow}:{}),label:d.name,isCustomLabel:false,color:s.color,xInches:c.xInches,yInches:c.yInches,widthInches:Math.min(W-c.xInches,sw),heightInches:h};});}
const WHT='#F7F5F0',GRY='#C9C9C7',DGRY='#8E9299',CHR='#3B3F44',TEAK='#A37249',DOOR='#6E4527',STONE='#7A7D80';
function base(frontFt:number,depthFt:number,front:S[],rear:S[]=[],right:S[]=[],left:S[]=[]):BuiltPresetElevation{
 const fm=computeElevationModel(frontFt,1),sm=computeElevationModel(depthFt,1);
 return{sideWidthsFeet:{front:frontFt,rear:frontFt,left:depthFt,right:depthFt},activeSide:'front',cornerSide:'right',upperFloors:1,parapetStyle:'simple',floorColors:{0:WHT,1:WHT},floorFinishes:{0:'smooth',1:'smooth'},elements:[...mat(front,fm,frontFt*12),...mat(rear,fm,frontFt*12),...mat(right,sm,depthFt*12),...mat(left,sm,depthFt*12)]};}
// datums G+1: gf18 f1 144 slab270 parapet309
export function buildRefFourSideStoneWood(w:number){const F=Math.max(w,30);
 const front:S[]=[
  {kind:'stacked-stone-panel',color:STONE,materialFinish:'stone-cladding-grey',x:0,y:0,w:118,h:130,depthShadow:60},
  {kind:'slit-window',color:CHR,x:52,y:42,w:22,h:66,depthShadow:54},
  {kind:'entrance-wood-sconce-panel',color:TEAK,materialFinish:'wood-teak',x:118,y:18,w:150,h:112,depthShadow:40},
  {kind:'flush-grooved-door',color:DOOR,materialFinish:'wood-teak',x:150,y:18,w:46,h:90,depthShadow:54},
  {kind:'balcony-glass-slider',color:CHR,divisions:2,x:204,y:18,w:92,h:96,depthShadow:56},
  {kind:'wall-light',color:CHR,x:126,y:78,w:12,h:12},{kind:'wall-light',color:CHR,x:302,y:78,w:12,h:12},
  {kind:'entrance-steps',color:GRY,x:118,y:0,w:190,h:20,depthShadow:48},
  {kind:'planter-box',color:STONE,x:0,y:0,w:118,h:28},{kind:'planter-box',color:STONE,x:250,y:0,w:110,h:24},
  {kind:'cantilever-slab-leds',color:CHR,materialFinish:'charcoal',x:0,y:130,w:F*12,h:16,depthShadow:86},
  {kind:'hpl-wood-plank-wall',color:TEAK,materialFinish:'wood-teak',x:14,y:146,w:56,h:112,depthShadow:48},
  {kind:'slit-window',color:CHR,x:86,y:160,w:20,h:84,depthShadow:56},
  {kind:'frame-box-balcony',color:WHT,x:118,y:144,w:220,h:124,depthShadow:82},
  {kind:'balcony-glass-slider',color:CHR,divisions:2,x:150,y:156,w:140,h:94,depthShadow:60},
  {kind:'terrace-glass-planter-railing',color:CHR,x:124,y:148,w:208,h:40,depthShadow:32},
  {kind:'cantilever-slab-leds',color:CHR,materialFinish:'charcoal',x:0,y:266,w:F*12,h:18,depthShadow:90},
  {kind:'cladding-panel',color:DGRY,materialFinish:'slate-grey',x:6,y:284,w:110,h:26,depthShadow:48},
  {kind:'ms-horizontal-railing',color:CHR,x:220,y:284,w:130,h:24},
  {kind:'solar-water-heater',color:WHT,x:150,y:309,w:62,h:30,depthShadow:36}];
 const rear:S[]=[
  {kind:'wall-base-mass',color:GRY,x:0,y:0,w:230,h:144,depthShadow:36},
  {kind:'slit-window',color:CHR,x:30,y:52,w:22,h:54},{kind:'window',style:'sliding-2',borderStyle:'projecting',color:CHR,x:84,y:46,w:96,h:60,depthShadow:60},
  {kind:'door',style:'standard',color:WHT,x:196,y:18,w:36,h:88},
  {kind:'external-staircase',color:WHT,x:238,y:0,w:118,h:126,depthShadow:64},
  {kind:'cladding-panel',color:WHT,x:0,y:144,w:230,h:126,depthShadow:60},
  {kind:'slit-window',color:CHR,x:30,y:180,w:22,h:54},{kind:'window',style:'sliding-2',borderStyle:'projecting',color:CHR,x:84,y:176,w:96,h:60,depthShadow:60},
  {kind:'frame-box-balcony',color:GRY,x:230,y:144,w:126,h:122,depthShadow:72},
  {kind:'door',style:'standard',color:DOOR,x:248,y:156,w:36,h:88},{kind:'frameless-glass-railing',color:CHR,x:234,y:148,w:118,h:38},
  {kind:'cantilever-slab-projection',color:CHR,x:60,y:266,w:296,h:16,depthShadow:80},
  {kind:'solar-water-heater',color:WHT,x:220,y:309,w:62,h:30}];
 const right:S[]=[
  {kind:'stacked-stone-panel',color:STONE,materialFinish:'stone-cladding-grey',x:180,y:0,w:58,h:292,depthShadow:66},
  {kind:'entrance-wood-sconce-panel',color:GRY,x:10,y:18,w:170,h:112},{kind:'flush-grooved-door',color:DOOR,x:70,y:18,w:46,h:90},
  {kind:'slit-window',color:CHR,x:132,y:40,w:22,h:66},{kind:'entrance-steps',color:GRY,x:20,y:0,w:140,h:20},
  {kind:'frame-box-balcony',color:WHT,x:6,y:144,w:176,h:124,depthShadow:80},
  {kind:'balcony-glass-slider',color:CHR,divisions:2,x:42,y:156,w:112,h:92},{kind:'terrace-glass-planter-railing',color:CHR,x:12,y:148,w:164,h:38},
  {kind:'wall-base-mass',color:GRY,x:238,y:0,w:170,h:144},{kind:'window',style:'sliding-2',borderStyle:'projecting',color:CHR,x:272,y:46,w:100,h:60},
  {kind:'cladding-panel',color:WHT,x:238,y:144,w:170,h:126},{kind:'hpl-wood-plank-wall',color:TEAK,x:254,y:170,w:46,h:76},
  {kind:'window',style:'sliding-2',borderStyle:'projecting',color:CHR,x:308,y:170,w:72,h:62},
  {kind:'solar-water-heater',color:WHT,x:270,y:309,w:62,h:30}];
 const left:S[]=[
  {kind:'stacked-stone-panel',color:STONE,x:16,y:0,w:140,h:108},{kind:'slit-window',color:CHR,x:120,y:34,w:22,h:66},
  {kind:'compound-wall',color:WHT,x:180,y:0,w:228,h:64,depthShadow:44},
  {kind:'door',style:'standard',color:DOOR,x:318,y:18,w:38,h:88},{kind:'external-staircase',color:WHT,x:250,y:0,w:110,h:104,depthShadow:60},
  {kind:'cladding-panel',color:WHT,x:6,y:144,w:290,h:126,depthShadow:64},
  {kind:'window',style:'standard',borderStyle:'minimal',color:CHR,x:120,y:190,w:30,h:34},
  {kind:'window',style:'standard',borderStyle:'minimal',color:CHR,x:172,y:190,w:30,h:34},
  {kind:'window',style:'sliding-2',borderStyle:'minimal',color:CHR,x:218,y:188,w:46,h:38},
  {kind:'frame-box-balcony',color:WHT,x:296,y:144,w:106,h:122},{kind:'balcony-glass-slider',color:CHR,divisions:1,x:320,y:156,w:54,h:88},
  {kind:'terrace-glass-planter-railing',color:CHR,x:302,y:148,w:94,h:38},
  {kind:'ms-horizontal-railing',color:CHR,x:180,y:282,w:180,h:24},{kind:'solar-water-heater',color:WHT,x:44,y:309,w:62,h:30}];
 const tag=(a:S[],side:FacadeSide)=>a.map(s=>({...s,side}));
 return base(F,34,tag(front,'front'),tag(rear,'rear'),tag(right,'right'),tag(left,'left'));}
export function buildRefWhiteGreySlab(w:number){const F=Math.max(w,30);const front:S[]=[
 {kind:'square-column',color:WHT,x:36,y:0,w:24,h:144,depthShadow:60},{kind:'square-column',color:WHT,x:150,y:0,w:22,h:144,depthShadow:56},
 {kind:'window',style:'french-casement',color:'#2E2118',x:82,y:48,w:40,h:72,depthShadow:54},
 {kind:'flush-grooved-door',color:'#3A2A20',x:182,y:18,w:48,h:96,depthShadow:56},
 {kind:'window',style:'french-casement',color:'#2E2118',x:240,y:48,w:42,h:72,depthShadow:54},
 {kind:'horizontal-groove',color:'#969CA3',x:300,y:0,w:60,h:304,depthShadow:66},
 {kind:'entrance-steps',color:GRY,x:150,y:0,w:130,h:20,depthShadow:48},
 {kind:'cantilever-slab-projection',color:WHT,x:0,y:134,w:F*12,h:13,depthShadow:88},
 {kind:'cladding-panel',color:WHT,x:96,y:144,w:204,h:124,depthShadow:42},
 {kind:'window',style:'french-casement',color:'#2E2118',x:132,y:168,w:46,h:78,depthShadow:54},
 {kind:'cladding-panel',color:CHR,x:196,y:156,w:42,h:100,depthShadow:44},
 {kind:'window',style:'french-casement',color:'#2E2118',x:244,y:168,w:50,h:78,depthShadow:54},
 {kind:'cantilever-slab-projection',color:WHT,x:0,y:236,w:170,h:14,depthShadow:84},
 {kind:'cantilever-slab-projection',color:WHT,x:24,y:264,w:300,h:13,depthShadow:88},
 {kind:'cladding-panel',color:WHT,x:150,y:280,w:130,h:30,depthShadow:52},
 {kind:'cantilever-slab-projection',color:DGRY,x:120,y:304,w:240,h:14,depthShadow:80}];
 return base(F,34,front);}
export function buildRefClayCompound(w:number){const F=Math.max(w,36);const front:S[]=[
 {kind:'wall-base-mass',color:'#565D66',x:30,y:18,w:360,h:112,depthShadow:30},
 {kind:'door',style:'standard',color:'#6B7280',x:86,y:18,w:42,h:90},{kind:'door',style:'standard',color:'#6B7280',x:150,y:18,w:42,h:90},
 {kind:'window',style:'sliding-3',borderStyle:'minimal',color:CHR,x:216,y:30,w:120,h:92,depthShadow:58},
 {kind:'door',style:'standard',color:WHT,x:348,y:18,w:36,h:90},
 {kind:'cantilever-slab-projection',color:WHT,x:30,y:130,w:390,h:16,depthShadow:86},
 {kind:'frame-box-balcony',color:WHT,x:44,y:144,w:180,h:124,depthShadow:78},
 {kind:'window',style:'sliding-2',borderStyle:'minimal',color:CHR,x:70,y:168,w:76,h:80},{kind:'door',style:'standard',color:'#6B7280',x:158,y:156,w:40,h:92},
 {kind:'frameless-glass-railing',color:CHR,x:48,y:150,w:172,h:38},
 {kind:'frame-box-balcony',color:WHT,x:224,y:144,w:196,h:124,depthShadow:80},
 {kind:'window',style:'sliding-3',borderStyle:'minimal',color:CHR,x:248,y:176,w:112,h:66},{kind:'door',style:'standard',color:'#6B7280',x:368,y:156,w:40,h:92},
 {kind:'cladding-panel',color:WHT,x:224,y:144,w:196,h:44,depthShadow:60},
 {kind:'cladding-panel',color:WHT,x:150,y:268,w:150,h:42,depthShadow:56},
 {kind:'window',style:'standard',borderStyle:'minimal',color:CHR,x:196,y:282,w:30,h:22},
 {kind:'frameless-glass-railing',color:CHR,x:44,y:282,w:100,h:24},
 {kind:'vertical-ms-louver-fins',color:WHT,x:356,y:272,w:52,h:64,depthShadow:70},
 {kind:'compound-wall',color:WHT,x:30,y:0,w:220,h:58,depthShadow:48},
 {kind:'ms-horizontal-railing',color:CHR,x:86,y:58,w:150,h:22},
 {kind:'gate-pillar',color:WHT,x:250,y:0,w:26,h:72},{kind:'sliding-gate',color:WHT,x:278,y:0,w:140,h:64,depthShadow:52},
 {kind:'gate-pillar',color:WHT,x:420-26,y:0,w:26,h:72}];
 return base(F,36,front);}
export function buildRefWatercolorBrick(w:number){const F=Math.max(w,36);const front:S[]=[
 {kind:'charcoal-grid-panel',color:'#4A4D52',x:30,y:144,w:132,h:148,depthShadow:62},
 {kind:'wood-slat-slit-screen',color:TEAK,materialFinish:'wood-teak',x:48,y:160,w:58,h:96,depthShadow:56},
 {kind:'fixed-picture-window',color:CHR,x:112,y:166,w:62,h:84,depthShadow:58},
 {kind:'exposed-brick-panel',color:'#D8D5CE',x:180,y:144,w:240,h:148,depthShadow:58},
 {kind:'jaali-screen',color:CHR,x:198,y:162,w:64,h:88,depthShadow:56},
 {kind:'fixed-picture-window',color:CHR,divisions:2,x:268,y:162,w:88,h:88,depthShadow:58},
 {kind:'window',style:'standard',borderStyle:'minimal',color:CHR,x:398-36,y:182,w:26,h:42},
 {kind:'wood-slat-slit-screen',color:TEAK,x:48,y:18,w:52,h:112,depthShadow:54},
 {kind:'sectional-garage-door',color:'#2B2E33',x:104,y:18,w:70,h:96,depthShadow:56},
 {kind:'fixed-picture-window',color:CHR,x:184,y:18,w:54,h:112,depthShadow:56},
 {kind:'wall-base-mass',color:'#22252A',x:232,y:18,w:188,h:112,depthShadow:48},
 {kind:'door',style:'standard',color:WHT,x:252,y:18,w:42,h:96,depthShadow:52},
 {kind:'ribbon-strip-window',color:CHR,divisions:2,x:312,y:76,w:72,h:24,depthShadow:52},
 {kind:'cantilever-slab-projection',color:CHR,x:24,y:132,w:402,h:14,depthShadow:84},
 {kind:'window',style:'standard',borderStyle:'minimal',color:CHR,x:398,y:196,w:18,h:24}];
 return base(F,36,front);}

export function buildRefOptB23(w:number){const F=23;const front:S[]=[
 {kind:'stacked-stone-panel',color:STONE,materialFinish:'stone-cladding-grey',x:0,y:18,w:128,h:112,depthShadow:56},
 {kind:'jaali-screen',color:'#5C4F42',x:14,y:36,w:30,h:58,depthShadow:50},
 {kind:'window',style:'sliding-2',borderStyle:'minimal',color:CHR,x:56,y:42,w:62,h:48,depthShadow:54},
 {kind:'curtain-interior',curtainStyle:'sheer-drapes',color:'#A9714B',x:59,y:45,w:56,h:42,depthShadow:40},
 {kind:'ac-outdoor-unit',color:'#F4EEE1',x:66,y:96,w:36,h:24,depthShadow:58},
 {kind:'door',divisions:2,color:'#9A5B2E',materialFinish:'wood-teak',x:178,y:18,w:62,h:84,depthShadow:54},
 {kind:'compound-wall-panel',color:WHT,x:0,y:0,w:118,h:38,depthShadow:48},
 {kind:'picket-gate',color:'#24272B',x:118,y:0,w:52,h:60,depthShadow:52},
 {kind:'compound-wall-panel',color:WHT,x:170,y:0,w:106,h:38,depthShadow:48},
 {kind:'frame-box-balcony',color:'#EFE9DA',x:6,y:144,w:132,h:124,depthShadow:82},
 {kind:'vision-slit-door',color:'#8A5A33',materialFinish:'wood-teak',x:38,y:156,w:36,h:92},
 {kind:'arched-window',color:CHR,x:86,y:168,w:34,h:52,depthShadow:54},
 {kind:'frameless-glass-railing',color:CHR,x:14,y:150,w:116,h:38},
 {kind:'deep-reveal-window',divisions:2,curtainStyle:'open-drapes',revealDepthInches:11,color:CHR,x:146,y:168,w:44,h:76,depthShadow:72},
 {kind:'fixed-picture-window',color:CHR,divisions:3,x:198,y:176,w:62,h:76,depthShadow:56},
 {kind:'jaali-front-balcony',color:CHR,x:196,y:144,w:66,h:34,depthShadow:52},
 {kind:'cladding-panel',color:'#EFE9DA',x:0,y:270,w:276,h:39,depthShadow:48}];
 return base(F,20,front);}
