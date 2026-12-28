import { useEffect, useRef, useState } from 'react';
import { Box, Camera, Moon, Sparkles, Sun, Sunrise, Sunset, X } from 'lucide-react';
import type { ElevationModel, ParapetStyle, WallFinish } from '../lib/elevation';
import type { FacadeElement, FacadeSide } from '../lib/elements';
import type { ParapetColors } from '../lib/parapetDesigns';
import type { FloorMaterialAssignment } from '../lib/materialLibrary';
import { showExportToast } from '../lib/exportToast';
import { usePremiumLook } from '../lib/premiumLook';
import { useDepth2D } from '../lib/depth2d';
import { ArchStudioEngine, sunAzimuthForHour, sunElevationForHour, type ArchQualityInfo, type ViewportCameraPreset, type ViewportRenderStyle } from '../engine3d/ArchStudioEngine';
export interface ArchViewport3DProps{model:ElevationModel;elements:readonly FacadeElement[];floorColors:Record<number,string>;floorFinishes?:Record<number,WallFinish>;floorMaterials?:Record<number,FloorMaterialAssignment>;parapetStyle?:ParapetStyle;parapetColors?:ParapetColors;sideWidthsFeet?:Record<FacadeSide,number>;cornerSide?:'left'|'right';projectName?:string;objExportRequest?:number;onObjExported?:()=>void;glbFileName?:string;glbExportRequest?:number;onGlbExported?:()=>void;skpFileName?:string;skpExportRequest?:number;onSkpExported?:()=>void;onClose:()=>void;variant?:'studio'|'pro'}
const TIMES=[{label:'Morning',hour:8.8,icon:Sunrise},{label:'Midday',hour:12.6,icon:Sun},{label:'Afternoon',hour:14.5,icon:Sun},{label:'Golden',hour:18.3,icon:Sunset},{label:'Dusk',hour:19.4,icon:Moon}]as const;
const CAMS:{id:ViewportCameraPreset;label:string}[]=[{id:'hero',label:'Hero'},{id:'street',label:'Street'},{id:'front',label:'Front'},{id:'ortho',label:'Ortho'},{id:'aerial',label:'Aerial'}];
const PRO_CAMS:{id:ViewportCameraPreset;label:string}[]=[{id:'hero',label:'Hero'},{id:'corner',label:'Corner'},{id:'gate',label:'Gate'},{id:'street',label:'Street'},{id:'front',label:'Front'},{id:'detail',label:'Detail'},{id:'ortho',label:'Ortho'},{id:'aerial',label:'Aerial'}];
const fmt=(h:number)=>{const hrs=Math.floor(h),mins=Math.round((h-hrs)*60);return`${hrs%12===0?12:hrs%12}:${String(mins).padStart(2,'0')} ${hrs>=12?'PM':'AM'}`;};
export function ArchViewport3D({model,elements,floorColors,floorFinishes,floorMaterials,parapetStyle,parapetColors,sideWidthsFeet,cornerSide,projectName='facade-studio',objExportRequest=0,onObjExported,glbFileName,glbExportRequest=0,onGlbExported,skpFileName,skpExportRequest=0,onSkpExported,onClose,variant='studio'}:ArchViewport3DProps){
 const pro=variant==='pro';
 const hostRef=useRef<HTMLDivElement>(null),engineRef=useRef<ArchStudioEngine|null>(null),onCloseRef=useRef(onClose);onCloseRef.current=onClose;const[engineReady,setEngineReady]=useState(0);
 const framedRef=useRef(false),sceneSigRef=useRef<unknown[]|null>(null),sceneBuiltRef=useRef(0);
 const[camera,setCamera]=useState<ViewportCameraPreset>('hero'),[time,setTime]=useState(14.5),[az,setAz]=useState(15),[elevOverride,setElevOverride]=useState<number|null>(null),[sunIntensity,setSunIntensity]=useState(1),[style,setStyle]=useState<ViewportRenderStyle>('photoreal'),[bloom,setBloom]=useState(true);const[hand,setHand]=useState(()=>{try{return localStorage.getItem('facade-hand-rendered-v1')==='on';}catch{return false;}});
 const[quality,setQuality]=useState<ArchQualityInfo|null>(null);const handledObjRef=useRef(0);const handledGlbRef=useRef(0);const handledSkpRef=useRef(0);const[exportBusy,setExportBusy]=useState<'glb'|'skp'|'obj'|null>(null);const[exportStage,setExportStage]=useState('');const pendingRef=useRef<{kind:'glb'|'skp'|'obj';timer:number;notify?:()=>void}|null>(null);const mountedRef=useRef(true);
 const[premiumOn,setPremiumOn]=usePremiumLook();const[depthOn,setDepthOn]=useDepth2D();const[aoOn,setAoOn]=useState(true);const[greeneryOn,setGreeneryOn]=useState(true); // Bloom runs on every device (v17.85); only clay disables it.
 const bloomOffReason=style==='clay'?'clay':null; // v17.85 bloom on phone/tablet/desktop, efficient mip levels on touch
 useEffect(()=>{mountedRef.current=true;const el=hostRef.current;if(!el)return;const engine=new ArchStudioEngine(el,{unifiedPro:pro,premiumOn,depthOn,greeneryOn:true});engineRef.current=engine;engine.onQualityChange=setQuality;const ro=new ResizeObserver(()=>engine.resize());ro.observe(el);
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape')onCloseRef.current();};window.addEventListener('keydown',key);
  setEngineReady(v=>v+1);
  return()=>{mountedRef.current=false;window.removeEventListener('keydown',key);ro.disconnect();
   const pend=pendingRef.current;pendingRef.current=null;
   if(pend){window.clearTimeout(pend.timer);pend.notify?.();showExportToast(`${pend.kind.toUpperCase()} export cancelled — you left ${pro?'Studio 3D Pro':'Studio 3D'} before it started. Tap Export → ${pend.kind.toUpperCase()} again.`);}
   engine.dispose();engineRef.current=null;framedRef.current=false;sceneSigRef.current=null;};},[]);
 useEffect(()=>{const e=engineRef.current;if(!e)return;
  const sig=[model,elements,floorColors,floorFinishes,floorMaterials,parapetStyle,parapetColors,sideWidthsFeet,cornerSide,premiumOn,depthOn,greeneryOn];
  const prev=sceneSigRef.current;
  if(prev&&prev.length===sig.length&&prev.every((v,i)=>v===sig[i]))return; // mount/ready re-run: don't build twice
  sceneSigRef.current=sig;
  if(pro)e.setProOptions({premiumOn,depthOn,greeneryOn},false);e.setSceneData({model,elements,floorColors,floorFinishes,floorMaterials,parapetStyle,parapetColors,sideWidthsFeet,cornerSide});sceneBuiltRef.current=Date.now();
  // Frame only on first load — later scene edits must preserve the user's
  // orbit; explicit preset buttons call setCameraPreset themselves.
  if(!framedRef.current){framedRef.current=true;e.setCameraPreset(camera,true);}
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[model,elements,floorColors,floorFinishes,floorMaterials,parapetStyle,parapetColors,sideWidthsFeet,cornerSide,engineReady,premiumOn,depthOn,greeneryOn,pro]);
 useEffect(()=>{engineRef.current?.applyLighting({timeOfDay:time,sunAzimuthDeg:az,sunElevationDeg:elevOverride,sunIntensity,style,bloomEnabled:bloom,twoPointPerspective:true,aoEnabled:aoOn,handRendered:hand&&style!=='clay'});try{localStorage.setItem('facade-hand-rendered-v1',hand?'on':'off');}catch{}},[time,az,elevOverride,sunIntensity,style,bloom,engineReady,aoOn,hand]);
 const pickTime=(h:number)=>{setTime(h);setAz(Math.round(sunAzimuthForHour(h)));setElevOverride(null);};
 const elevShown=Math.round(elevOverride??sunElevationForHour(time));
 const objBase=()=>`${projectName.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'')||'facade'}-facade`;
 const runExport=async(kind:'glb'|'skp'|'obj')=>{
  const engine=engineRef.current;
  if(!engine){showExportToast(`${kind.toUpperCase()} export failed: Studio 3D engine not ready — reopen Studio 3D and retry.`,{error:true});return;}
  if(mountedRef.current){setExportBusy(kind);setExportStage(`Preparing ${kind.toUpperCase()}…`);}
  const prog=(stage:string)=>{if(mountedRef.current)setExportStage(stage);};
  try{
   if(kind==='glb')await engine.downloadGlb(glbFileName||`${objBase()}.glb`,prog);
   else if(kind==='skp')await engine.downloadSkp(skpFileName||`${objBase()}.skp`,prog);
   else await engine.downloadObj(objBase(),prog);
  }catch{/* engine already toasted the error */}
  finally{if(mountedRef.current){setExportBusy(null);setExportStage('');}}};
 const scheduleExport=(kind:'glb'|'skp'|'obj',notify?:()=>void)=>{
  // Export-menu requests mount Studio first: wait for the scene build to
  // settle (autosave/preset elements land after first paint) or the file
  // would contain walls only. The notify ALWAYS fires (finally / unmount)
  // so the App busy flag can never stick greyed (v17.58 bug).
  const timer=window.setTimeout(()=>{
   if(pendingRef.current?.timer===timer)pendingRef.current=null;
   void runExport(kind).finally(()=>notify?.());
  },900);
  pendingRef.current={kind,timer,notify};
  if(mountedRef.current){setExportBusy(kind);setExportStage(`Preparing ${kind.toUpperCase()} — building Studio 3D scene…`);}};
 useEffect(()=>{if(!objExportRequest||objExportRequest===handledObjRef.current)return;
  handledObjRef.current=objExportRequest;scheduleExport('obj',onObjExported);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[objExportRequest,engineReady]);
 useEffect(()=>{if(!glbExportRequest||glbExportRequest===handledGlbRef.current)return;
  handledGlbRef.current=glbExportRequest;scheduleExport('glb',onGlbExported);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[glbExportRequest,engineReady]);
 useEffect(()=>{if(!skpExportRequest||skpExportRequest===handledSkpRef.current)return;
  handledSkpRef.current=skpExportRequest;scheduleExport('skp',onSkpExported);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[skpExportRequest,engineReady]);
 return(<div className="absolute inset-0 z-30 bg-[#0F131A] overflow-hidden select-none">
  <div ref={hostRef} className="w-full h-full"/>
  <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
   <div className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-slate-900/80 backdrop-blur-md border border-white/10 p-1 shadow-lg">
    {(pro?PRO_CAMS:CAMS).map(c=><button key={c.id} type="button" onClick={()=>{setCamera(c.id);engineRef.current?.setCameraPreset(c.id,false);}} className={`h-7 px-2.5 sm:px-3 rounded-full text-[11px] font-semibold ${camera===c.id?'bg-white text-slate-900':'text-slate-300 hover:text-white hover:bg-white/10'}`}>{c.label}</button>)}
   </div>
   {pro&&<div className="pointer-events-auto inline-flex flex-wrap items-center gap-1 rounded-full bg-gradient-to-r from-amber-500/90 to-blue-700/90 backdrop-blur-md border border-white/20 p-1 shadow-lg" aria-label="Studio 3D Pro unified controls">
     <span className="px-2 text-[11px] font-extrabold tracking-wide text-white">Studio 3D Pro</span>
     <button type="button" aria-pressed={premiumOn} onClick={()=>setPremiumOn(!premiumOn)} title="Premium trim geometry in Pro view and GLB/SKP/OBJ exports" className={`h-7 px-2 rounded-full text-[11px] font-semibold ${premiumOn?'bg-white text-slate-900':'bg-slate-900/60 text-slate-300'}`}>Premium {premiumOn?'On':'Off'}</button>
     <button type="button" aria-pressed={depthOn} onClick={()=>setDepthOn(!depthOn)} title="Depth: AO/contact depth and premium depth trim. Off = flat look, exports follow" className={`h-7 px-2 rounded-full text-[11px] font-semibold ${depthOn?'bg-white text-slate-900':'bg-slate-900/60 text-slate-300'}`}>Depth {depthOn?'On':'Off'}</button>
     <button type="button" aria-pressed={aoOn} onClick={()=>setAoOn(v=>!v)} title="N8AO contact shading from old 3D" className={`h-7 px-2 rounded-full text-[11px] font-semibold ${aoOn?'bg-white text-slate-900':'bg-slate-900/60 text-slate-300'}`}>AO {aoOn?'On':'Off'}</button>
     <button type="button" aria-pressed={hand} disabled={style==='clay'} onClick={()=>setHand(v=>!v)} title="Hand Rendered: watercolour wash, paper grain, ink edges over exact 3D (snapshot respects it)" className={`h-7 px-2 rounded-full text-[11px] font-semibold disabled:opacity-50 ${hand&&style!=='clay'?'bg-white text-slate-900':'bg-slate-900/60 text-slate-300'}`}>Hand Rendered {hand&&style!=='clay'?'On':'Off'}</button>
     <button type="button" aria-pressed={greeneryOn} onClick={()=>setGreeneryOn(v=>!v)} title="Old-3D landscape dressing: compound, hedge, planters, sculpted trees" className={`h-7 px-2 rounded-full text-[11px] font-semibold ${greeneryOn?'bg-white text-slate-900':'bg-slate-900/60 text-slate-300'}`}>Greenery {greeneryOn?'On':'Off'}</button>
    </div>}
   <div className="pointer-events-auto inline-flex items-center gap-1.5">
    <div className="inline-flex items-center rounded-full bg-slate-900/80 backdrop-blur-md border border-white/10 p-1">
     {(['photoreal','clay']as const).map(s=><button key={s} type="button" onClick={()=>setStyle(s)} className={`h-7 px-2.5 rounded-full text-[11px] font-semibold capitalize ${style===s?'bg-[#1D4ED8] text-white':'text-slate-300'}`}>{s}</button>)}
    </div>
    <button type="button" disabled={!!bloomOffReason} aria-disabled={!!bloomOffReason} onClick={()=>setBloom(b=>!b)} title={bloomOffReason?'Bloom is off in clay style':'Toggle LED bloom glow (lights, washers, LED strips)'} className={`h-9 px-3 rounded-full backdrop-blur-md border text-[11px] font-semibold inline-flex items-center gap-1.5 ${bloomOffReason?'bg-slate-900/60 border-white/10 text-slate-500 cursor-not-allowed':bloom?'bg-amber-400/20 border-amber-300/40 text-amber-200':'bg-slate-900/80 border-white/10 text-slate-400'}`}><Sparkles className="w-3.5 h-3.5"/><span className={bloomOffReason?'':'hidden sm:inline'}>{bloomOffReason?`Bloom off · ${bloomOffReason}`:`Bloom ${bloom?'On':'Off'}`}</span></button>
    <button type="button" disabled={!!exportBusy} onClick={()=>void runExport('glb')} title="Download GLB for Twinmotion (Studio 3D model, metres, textures embedded)" className="h-9 px-3.5 rounded-full bg-slate-900/80 backdrop-blur-md border border-white/10 text-slate-100 text-[11px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"><Box className="w-3.5 h-3.5"/><span>{exportBusy==='glb'?'GLB…':'GLB'}</span></button>
    <button type="button" disabled={!!exportBusy} onClick={()=>void runExport('skp')} title="Download for SketchUp Free (.skp) — Studio 3D model" className="h-9 px-3.5 rounded-full bg-slate-900/80 backdrop-blur-md border border-white/10 text-slate-100 text-[11px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"><Box className="w-3.5 h-3.5"/><span>{exportBusy==='skp'?'SKP…':'SKP'}</span></button>
    <button type="button" disabled={!!exportBusy} onClick={()=>void runExport('obj')} title="Download OBJ + MTL for Blender (Studio 3D model, metres, colours in .mtl)" className="h-9 px-3.5 rounded-full bg-slate-900/80 backdrop-blur-md border border-white/10 text-slate-100 text-[11px] font-semibold inline-flex items-center gap-1.5"><Box className="w-3.5 h-3.5"/><span>{exportBusy==='obj'?'OBJ…':'OBJ'}</span></button>
    <button type="button" onClick={()=>engineRef.current?.capturePng(`${projectName.toLowerCase().replace(/[^a-z0-9]+/g,'-')||'facade'}-${pro?'studio3dpro':'studio3d'}-${style}.png`,2560,1440)} className="h-9 px-3.5 rounded-full bg-white text-slate-900 text-[11px] font-semibold inline-flex items-center gap-1.5 shadow-lg"><Camera className="w-3.5 h-3.5"/><span className="hidden sm:inline">Snapshot HD</span></button>
    <button type="button" onClick={()=>onCloseRef.current()} aria-label="Back to 2D elevation" className="h-9 w-9 rounded-full bg-slate-900/80 backdrop-blur-md border border-white/10 text-slate-200 inline-flex items-center justify-center"><X className="w-4 h-4"/></button>
   </div>
  </div>
  {exportBusy&&<div role="status" className="pointer-events-none absolute bottom-40 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2.5 rounded-full bg-slate-900/90 backdrop-blur-md border border-amber-300/40 px-4 py-2.5 shadow-2xl text-[12px] font-semibold text-slate-100"><span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-amber-300/30 border-t-amber-300"/>{exportStage||`Preparing ${exportBusy.toUpperCase()}…`}</div>}
  {quality&&quality.tier>=2&&<div className="pointer-events-none absolute bottom-24 left-3 rounded-full bg-slate-900/80 backdrop-blur-md border border-white/10 px-3 py-1.5 text-[10px] font-medium text-slate-300">Heavy scene · {quality.meshCount.toLocaleString()} meshes · quality scaled for smoothness</div>}
  <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 w-[min(94%,700px)]">
   <div className="pointer-events-auto rounded-2xl bg-slate-900/85 backdrop-blur-md border border-white/10 px-4 py-2.5 shadow-2xl flex flex-col gap-2 text-slate-200">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
     <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300"><Sun className="w-3.5 h-3.5"/>Sun</span>
     <div className="inline-flex items-center gap-1">{TIMES.map(p=><button key={p.label} type="button" onClick={()=>pickTime(p.hour)} className={`h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 ${Math.abs(time-p.hour)<.05?'bg-amber-400 text-slate-950 font-semibold':'bg-white/5 text-slate-300'}`}><p.icon className="w-3 h-3"/><span className="hidden sm:inline">{p.label}</span></button>)}</div>
     <span className="font-mono text-amber-300 text-[11px]">{fmt(time)}</span>
    </div>
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1.5">
     <label className="flex items-center gap-1.5 text-[11px]"><span className="text-slate-400 text-[10px] w-14 shrink-0">Time</span><input type="range" min={6.2} max={20.2} step={.1} value={time} onChange={e=>pickTime(Number(e.target.value))} className="w-full accent-amber-400" aria-label="Time of day"/></label>
     <label className="flex items-center gap-1.5 text-[11px]"><span className="text-slate-400 text-[10px] w-14 shrink-0">Azimuth {Math.round(az)}°</span><input type="range" min={-130} max={130} step={1} value={az} onChange={e=>setAz(Number(e.target.value))} className="w-full accent-amber-400" aria-label="Sun azimuth"/></label>
     <label className="flex items-center gap-1.5 text-[11px]"><span className="text-slate-400 text-[10px] w-14 shrink-0">Elevation {elevShown}°</span><input type="range" min={2} max={80} step={1} value={elevShown} onChange={e=>setElevOverride(Number(e.target.value))} className="w-full accent-amber-400" aria-label="Sun elevation"/></label>
     <label className="flex items-center gap-1.5 text-[11px]"><span className="text-slate-400 text-[10px] w-14 shrink-0">Intensity {sunIntensity.toFixed(2)}×</span><input type="range" min={0.3} max={1.8} step={.05} value={sunIntensity} onChange={e=>setSunIntensity(Number(e.target.value))} className="w-full accent-amber-400" aria-label="Sun intensity"/></label>
    </div>
    {elevOverride!==null&&<div className="flex items-center gap-2 text-[10px] text-slate-400"><span>Elevation manual</span><button type="button" onClick={()=>setElevOverride(null)} className="h-5 px-2 rounded-full bg-white/10 text-slate-200 font-semibold">Auto elevation</button></div>}
   </div>
  </div>
 </div>);
}
