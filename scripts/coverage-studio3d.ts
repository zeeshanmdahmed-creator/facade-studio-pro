import * as THREE from 'three';
import { ELEMENT_CATEGORY_BY_KIND } from '../src/lib/elements';
import { OPENING_KINDS_HANDLED, buildOpeningDesign } from '../src/engine3d/designOpenings';
import { SURFACE_KINDS_HANDLED, buildSurfaceDesign } from '../src/engine3d/designSurfaces';
import { EXTRA_KINDS_HANDLED, buildExtraDesign } from '../src/engine3d/designExtras';
import { elBox, type DesignKit } from '../src/engine3d/designKit';
const kinds=Object.keys(ELEMENT_CATEGORY_BY_KIND) as (keyof typeof ELEMENT_CATEGORY_BY_KIND)[];
const handled=new Set<string>([...OPENING_KINDS_HANDLED,...SURFACE_KINDS_HANDLED,...EXTRA_KINDS_HANDLED]);
console.log('total kinds',kinds.length);
console.log('explicit handled',handled.size,'missing explicit',kinds.filter(k=>!handled.has(k)));
console.log('handled not in library',[...handled].filter(k=>!(k in ELEMENT_CATEGORY_BY_KIND)));
let count=0; const mat=new THREE.MeshStandardMaterial();
const kit:DesignKit={clay:false,box:()=>{count++},cyl:()=>{count++},sphere:()=>{count++},mat:()=>mat,led:()=>mat,
 extrude:()=>{count++},bar:()=>{count++}};
const empty:string[]=[]; const unrouted:string[]=[];
for(const kind of kinds){ count=0; const el:any={id:'t',kind,xInches:0,yInches:36,widthInches:72,heightInches:96,color:'#B5793B',secondaryColor:'#334155',accentColor:'#C9A24B',divisions:2};
 const b=elBox(el,26,2); const g=new THREE.Group(); const cat=ELEMENT_CATEGORY_BY_KIND[kind];
 const ok=buildOpeningDesign(kit,g,el,b,cat)||buildSurfaceDesign(kit,g,el,b,cat)||buildExtraDesign(kit,g,el,b,cat);
 if(!ok)unrouted.push(kind); if(count===0&&kind!=='architectural-sheet-frame')empty.push(kind);
}
console.log('unrouted',unrouted); console.log('zero-geometry',empty);
