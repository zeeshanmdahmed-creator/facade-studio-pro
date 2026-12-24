/** 3D Look / Depth (v17.17): 30 elements, front+return+dark back/shadow. */
import type { ReactNode } from 'react';
import type { ElementKind } from '../lib/elements';
export const DEPTH30_KINDS: readonly ElementKind[] = [
 'jharokha-balcony','deep-verandah-colonnade','eggcrate-brise-soleil','angled-fin-array','void-cube-frame','offset-stacked-box','glass-penthouse-box','chhatri-pavilion','barrel-vault-roof','dormer-window','octagonal-turret','double-skin-brick-screen','mashrabiya-screen-box','pooja-niche','tulsi-vrindavan','otta-sitout-platform','torana-gateway-arch','paving-apron','rangoli-threshold','overhanging-branch-frame','neighbour-silhouettes','dappled-tree-shadow','scooter-silhouette','open-casement-shutter','safety-grill-box','retractable-fabric-awning','shopfront-signboard','utility-louver-tower','glass-lift-tower','window-seat-box'];
const INK='#3A352E',WOOD='#A9713F',WOODD='#7C4F2A',DARK='#2E343B',GLASS='#5B6B72',GREEN='#5E8C4A',GREENL='#93BC74',CREAM='#F3EDE2',STONE='#C9B99B',BRICK='#A8543C',TERRA='#B55D45';
type P={x:number;y:number;w:number;h:number;c:string};
const sh=(p:P,o=0.2)=>(<g pointerEvents="none"><rect x={p.x+p.w*0.02} y={p.y+p.h-1} width={p.w*0.98} height={Math.max(2.5,Math.min(7,p.h*0.045))} fill="#241E16" fillOpacity={o}/><rect x={p.x+p.w*0.05} y={p.y+p.h+1.5} width={p.w*0.94} height={Math.max(2,Math.min(5,p.h*0.03))} fill="#241E16" fillOpacity={o*0.45}/></g>);
const box3=(p:P,t=0.1,back='#4A4238')=>{const ix=p.w*t,iy=p.h*t,bx=p.x+ix,by=p.y+iy,bw=p.w-ix*2,bh=p.h-iy*2;return <g>
 <rect x={bx} y={by} width={bw} height={bh} fill={back}/>
 <polygon points={`${bx},${by} ${bx+bw},${by} ${bx+bw},${by+bh*0.26} ${bx+bw*0.34},${by+bh*0.42} ${bx},${by+bh}`} fill="#1A1612" fillOpacity={0.28}/>
 <polygon points={`${p.x},${p.y} ${bx},${by} ${bx},${by+bh} ${p.x},${p.y+p.h}`} fill={p.c}/><polygon points={`${p.x},${p.y} ${bx},${by} ${bx},${by+bh} ${p.x},${p.y+p.h}`} fill="#241E16" fillOpacity={0.34}/>
 <polygon points={`${p.x+p.w},${p.y} ${bx+bw},${by} ${bx+bw},${by+bh} ${p.x+p.w},${p.y+p.h}`} fill={p.c}/><polygon points={`${p.x+p.w},${p.y} ${bx+bw},${by} ${bx+bw},${by+bh} ${p.x+p.w},${p.y+p.h}`} fill="#241E16" fillOpacity={0.14}/>
 <polygon points={`${p.x},${p.y} ${p.x+p.w},${p.y} ${bx+bw},${by} ${bx},${by}`} fill={WOOD}/><polygon points={`${p.x},${p.y} ${p.x+p.w},${p.y} ${bx+bw},${by} ${bx},${by}`} fill="#241E16" fillOpacity={0.28}/>
 <polygon points={`${p.x},${p.y+p.h} ${p.x+p.w},${p.y+p.h} ${bx+bw},${by+bh} ${bx},${by+bh}`} fill="#D8CDB8"/>
 <polyline points={`${p.x+1},${p.y+p.h-1} ${p.x+1},${p.y+1} ${p.x+p.w-1},${p.y+1}`} fill="none" stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={0.9}/>
 <rect x={p.x} y={p.y} width={p.w} height={p.h} fill="none" stroke={INK} strokeWidth={1.4}/></g>};
const glass=(x:number,y:number,w:number,h:number,panes=3)=><g><rect x={x} y={y} width={w} height={h} fill={GLASS}/><rect x={x} y={y} width={w} height={h} fill="#C8A87E" fillOpacity={0.25}/>
 {Array.from({length:panes},(_,i)=><polygon key={i} points={`${x+w*(i+0.15)/panes},${y+h} ${x+w*(i+0.55)/panes},${y} ${x+w*(i+0.8)/panes},${y} ${x+w*(i+0.4)/panes},${y+h}`} fill="#fff" fillOpacity={0.18}/>)}
 {Array.from({length:panes-1},(_,i)=><rect key={'m'+i} x={x+w*(i+1)/panes-1} y={y} width={2} height={h} fill={INK}/>)}
 <rect x={x} y={y} width={w} height={h} fill="none" stroke={INK} strokeWidth={1.4}/></g>;
const foliage=(x:number,y:number,w:number,n=7)=><g>{Array.from({length:n},(_,i)=><g key={i}><circle cx={x+w*(i+0.5)/n} cy={y-((i*7)%9)} r={Math.max(4,w/n*0.55)} fill={i%2?GREEN:'#527A3E'}/><circle cx={x+w*(i+0.35)/n} cy={y-4-((i*7)%9)} r={Math.max(2,w/n*0.28)} fill={GREENL}/></g>)}</g>;
const cols=(p:P,n:number,top:number,bot:number)=>Array.from({length:n},(_,i)=>{const cx=p.x+p.w*(i+0.5)/n,cw=Math.max(3,p.w*0.045);return <g key={i}><rect x={cx-cw/2} y={top} width={cw} height={bot-top} fill={CREAM} stroke={INK} strokeWidth={0.8}/><rect x={cx} y={top} width={cw/2} height={bot-top} fill="#241E16" fillOpacity={0.18}/></g>});
export function Depth30ElementSvg({kind,x,y,width:w,height:h,color}:{kind:ElementKind;x:number;y:number;width:number;height:number;color:string}):ReactNode{
 const p:P={x,y,w,h,c:color||CREAM};const cx=x+w/2;
 switch(kind){
 case 'jharokha-balcony':return <g data-element-shape={kind}>{sh(p)}{box3({...p,y:y+h*0.18,h:h*0.62},0.12,'#6B5638')}
  <path d={`M${x} ${y+h*0.2} Q${cx} ${y-h*0.08} ${x+w} ${y+h*0.2} L${x+w*0.92} ${y+h*0.24} Q${cx} ${y+h*0.02} ${x+w*0.08} ${y+h*0.24}Z`} fill={TERRA} stroke={INK}/>
  {glass(x+w*0.18,y+h*0.32,w*0.64,h*0.34,3)}
  {[0.25,0.5,0.75].map((f,i)=><polygon key={i} points={`${x+w*f-w*0.07},${y+h*0.8} ${x+w*f+w*0.07},${y+h*0.8} ${x+w*f},${y+h}`} fill={STONE} stroke={INK}/>)}</g>;
 case 'deep-verandah-colonnade':return <g data-element-shape={kind}>{sh(p)}<rect x={x+w*0.08} y={y+h*0.16} width={w*0.84} height={h*0.8} fill="#4A4238"/>
  {glass(x+w*0.38,y+h*0.34,w*0.24,h*0.62,2)}<polygon points={`${x},${y+h*0.16} ${x+w},${y+h*0.16} ${x+w*0.92},${y} ${x+w*0.08},${y}`} fill={WOOD}/>
  <rect x={x} y={y+h*0.14} width={w} height={h*0.07} fill={p.c} stroke={INK}/>{cols(p,4,y+h*0.21,y+h*0.96)}
  <polygon points={`${x},${y+h} ${x+w},${y+h} ${x+w*0.92},${y+h*0.94} ${x+w*0.08},${y+h*0.94}`} fill="#D8CDB8"/></g>;
 case 'eggcrate-brise-soleil':{const cN=Math.max(3,Math.round(w/28)),rN=Math.max(3,Math.round(h/28)),shOff=Math.max(3,Math.min(9,Math.min(w,h)*0.055));return <g data-element-shape={kind}>{glass(x+w*0.06,y+h*0.05,w*0.88,h*0.9,3)}
  {Array.from({length:cN+1},(_,i)=><rect key={'vs'+i} x={x+w*i/cN+2} y={y+2} width={shOff} height={h-4} fill="#1C1915" fillOpacity={0.28}/>)}
  {Array.from({length:rN+1},(_,i)=><rect key={'hs'+i} x={x+2} y={y+h*i/rN+2} width={w-4} height={shOff} fill="#1C1915" fillOpacity={0.34}/>)}
  {Array.from({length:cN+1},(_,i)=><g key={'v'+i}><rect x={x+w*i/cN-2} y={y} width={5} height={h} fill={p.c} stroke={INK} strokeWidth={0.7}/><rect x={x+w*i/cN+1} y={y} width={2} height={h} fill="#241E16" fillOpacity={0.28}/></g>)}
  {Array.from({length:rN+1},(_,i)=><g key={'h'+i}><rect x={x} y={y+h*i/rN-2} width={w} height={5} fill={p.c} stroke={INK} strokeWidth={0.7}/><rect x={x} y={y+h*i/rN+1} width={w} height={2} fill="#241E16" fillOpacity={0.32}/></g>)}</g>}
 case 'angled-fin-array':{const n=Math.max(5,Math.round(w/18));return <g data-element-shape={kind}>{glass(x+w*0.05,y+h*0.05,w*0.9,h*0.9,3)}
  {Array.from({length:n},(_,i)=><g key={i}><polygon points={`${x+w*(i+0.15)/n},${y+h} ${x+w*(i+0.75)/n},${y} ${x+w*(i+0.95)/n},${y} ${x+w*(i+0.35)/n},${y+h}`} fill={WOOD} stroke={INK} strokeWidth={0.7}/><polygon points={`${x+w*(i+0.75)/n},${y} ${x+w*(i+0.95)/n},${y} ${x+w*(i+0.35)/n},${y+h} ${x+w*(i+0.2)/n},${y+h}`} fill="#241E16" fillOpacity={0.3}/></g>)}</g>}
 case 'void-cube-frame':return <g data-element-shape={kind}>{sh(p)}{box3(p,0.16,'#5B6B72')}{foliage(x+w*0.25,y+h*0.82,w*0.5,5)}
  <circle cx={cx} cy={y+h*0.38} r={Math.min(w,h)*0.11} fill="#FFE2B0"/></g>;
 case 'offset-stacked-box':return <g data-element-shape={kind}>{sh(p)}
  <rect x={x} y={y+h*0.52} width={w*0.78} height={h*0.48} fill={STONE} stroke={INK}/>{glass(x+w*0.1,y+h*0.62,w*0.5,h*0.3,2)}
  <rect x={x+w*0.2} y={y+h*0.48} width={w*0.8} height={h*0.07} fill="#241E16" fillOpacity={0.35}/>
  <rect x={x+w*0.22} y={y} width={w*0.78} height={h*0.5} fill={p.c} stroke={INK}/><rect x={x+w*0.86} y={y} width={w*0.14} height={h*0.5} fill="#241E16" fillOpacity={0.2}/>
  {glass(x+w*0.34,y+h*0.12,w*0.42,h*0.3,2)}</g>;
 case 'glass-penthouse-box':return <g data-element-shape={kind}>{sh(p)}
  <polygon points={`${x},${y+h} ${x+w},${y+h} ${x+w*0.9},${y+h*0.78} ${x+w*0.1},${y+h*0.78}`} fill="#CBBFA9"/>
  {glass(x+w*0.16,y+h*0.14,w*0.68,h*0.64,3)}<rect x={x+w*0.1} y={y+h*0.06} width={w*0.8} height={h*0.08} fill={p.c} stroke={INK}/>
  <rect x={x} y={y+h*0.82} width={w} height={h*0.05} fill={DARK}/>{foliage(x+w*0.08,y+h*0.82,w*0.84,8)}</g>;
 case 'chhatri-pavilion':return <g data-element-shape={kind}>{sh(p)}<rect x={x+w*0.18} y={y+h*0.42} width={w*0.64} height={h*0.54} fill="#4A4238"/>
  {cols(p,3,y+h*0.42,y+h*0.96)}<path d={`M${x+w*0.08} ${y+h*0.42} Q${cx} ${y-h*0.18} ${x+w*0.92} ${y+h*0.42}Z`} fill={TERRA} stroke={INK}/>
  <path d={`M${cx} ${y+h*0.02} Q${x+w*0.78} ${y+h*0.2} ${x+w*0.92} ${y+h*0.42} L${cx} ${y+h*0.42}Z`} fill="#241E16" fillOpacity={0.22}/>
  <circle cx={cx} cy={y+h*0.03} r={Math.max(2,w*0.03)} fill={WOODD}/></g>;
 case 'barrel-vault-roof':return <g data-element-shape={kind}>{sh(p)}<path d={`M${x} ${y+h*0.85} Q${cx} ${y-h*0.55} ${x+w} ${y+h*0.85}Z`} fill={p.c} stroke={INK}/>
  <path d={`M${cx} ${y+h*0.12} Q${x+w*0.85} ${y+h*0.3} ${x+w} ${y+h*0.85} L${cx} ${y+h*0.85}Z`} fill="#241E16" fillOpacity={0.18}/>
  {[0.25,0.5,0.75].map((f,i)=><path key={i} d={`M${x+w*f} ${y+h*0.85} Q${x+w*f} ${y+h*0.25} ${cx} ${y+h*0.14}`} fill="none" stroke={INK} strokeOpacity={0.35}/>)}
  <rect x={x} y={y+h*0.83} width={w} height={h*0.1} fill={WOOD}/></g>;
 case 'dormer-window':return <g data-element-shape={kind}>{sh(p)}<polygon points={`${x},${y+h} ${x+w*0.18},${y+h*0.3} ${x+w*0.18},${y+h}`} fill={STONE}/>
  <polygon points={`${x+w},${y+h} ${x+w*0.82},${y+h*0.3} ${x+w*0.82},${y+h}`} fill="#241E16" fillOpacity={0.25}/>
  <rect x={x+w*0.18} y={y+h*0.3} width={w*0.64} height={h*0.7} fill={p.c} stroke={INK}/>{glass(x+w*0.3,y+h*0.42,w*0.4,h*0.48,2)}
  <polygon points={`${x+w*0.08},${y+h*0.32} ${cx},${y} ${x+w*0.92},${y+h*0.32}`} fill={TERRA} stroke={INK}/></g>;
 case 'octagonal-turret':return <g data-element-shape={kind}>{sh(p)}
  <polygon points={`${x+w*0.08},${y+h} ${x+w*0.08},${y+h*0.3} ${x+w*0.34},${y+h*0.3} ${x+w*0.34},${y+h}`} fill={STONE}/>
  <rect x={x+w*0.34} y={y+h*0.3} width={w*0.32} height={h*0.7} fill={p.c} stroke={INK}/>
  <polygon points={`${x+w*0.66},${y+h} ${x+w*0.66},${y+h*0.3} ${x+w*0.92},${y+h*0.3} ${x+w*0.92},${y+h}`} fill="#241E16" fillOpacity={0.28}/>
  {glass(x+w*0.42,y+h*0.42,w*0.16,h*0.3,1)}<polygon points={`${x+w*0.02},${y+h*0.32} ${cx},${y} ${x+w*0.98},${y+h*0.32}`} fill={TERRA} stroke={INK}/></g>;
 case 'double-skin-brick-screen':{const cN=Math.max(4,Math.round(w/20)),rN=Math.max(5,Math.round(h/20)),airGap=Math.max(2.5,Math.min(6,w*0.035));return <g data-element-shape={kind}>{glass(x+w*0.06,y+h*0.05,w*0.88,h*0.9,3)}
  {Array.from({length:rN},(_,r)=>Array.from({length:cN},(_,c)=>(r+c)%2===0?<rect key={'bs'+r+'-'+c} x={x+w*c/cN+1+airGap} y={y+h*r/rN+1+airGap} width={w/cN-2} height={h/rN-2} fill="#1C1814" fillOpacity={0.34}/>:null))}
  {Array.from({length:rN},(_,r)=>Array.from({length:cN},(_,c)=>(r+c)%2===0?<g key={r+'-'+c}><rect x={x+w*c/cN+1} y={y+h*r/rN+1} width={w/cN-2} height={h/rN-2} fill={BRICK} stroke={INK} strokeWidth={0.6}/><line x1={x+w*c/cN+1.5} y1={y+h*r/rN+1.8} x2={x+w*(c+1)/cN-1.5} y2={y+h*r/rN+1.8} stroke="#F3D2C1" strokeOpacity={0.45} strokeWidth={0.7}/></g>:null))}</g>}
 case 'mashrabiya-screen-box':{const colsN=Math.max(4,Math.round(w/22)),rowsN=Math.max(5,Math.round(h/22)),off=Math.max(2.5,Math.min(5.5,w*0.035)),cw=w*0.8/colsN,ch=h*0.8/rowsN,sx=x+w*0.1,sy=y+h*0.1;
  const lattice=(dx:number,dy:number,stroke:string,op:number,sw:number)=>(<g stroke={stroke} strokeOpacity={op} strokeWidth={sw} fill="none">{Array.from({length:rowsN},(_,r)=>Array.from({length:colsN},(_,c)=>{const lx=sx+c*cw+dx,ly=sy+r*ch+dy;return <polygon key={r+'-'+c} points={`${lx+cw/2},${ly} ${lx+cw},${ly+ch/2} ${lx+cw/2},${ly+ch} ${lx},${ly+ch/2}`}/>;}))}</g>);
  return <g data-element-shape={kind}>{sh(p)}{box3(p,0.13,'#3E3428')}{lattice(off,off,'#16120E',0.55,Math.max(1.5,w*0.018))}{lattice(0,0,WOOD,0.96,Math.max(1.6,w*0.019))}</g>}
 case 'pooja-niche':return <g data-element-shape={kind}>{sh(p)}<path d={`M${x+w*0.12} ${y+h} L${x+w*0.12} ${y+h*0.35} Q${cx} ${y-h*0.1} ${x+w*0.88} ${y+h*0.35} L${x+w*0.88} ${y+h}Z`} fill={p.c} stroke={INK}/>
  <path d={`M${x+w*0.24} ${y+h*0.92} L${x+w*0.24} ${y+h*0.4} Q${cx} ${y+h*0.05} ${x+w*0.76} ${y+h*0.4} L${x+w*0.76} ${y+h*0.92}Z`} fill="#3E3428"/>
  <rect x={x+w*0.2} y={y+h*0.78} width={w*0.6} height={h*0.06} fill={STONE}/><ellipse cx={cx} cy={y+h*0.72} rx={w*0.13} ry={h*0.05} fill={TERRA}/>
  <circle cx={cx} cy={y+h*0.62} r={Math.max(3,w*0.09)} fill="#FFD9A0"/><circle cx={cx} cy={y+h*0.62} r={Math.max(1.5,w*0.04)} fill="#FFF3D6"/></g>;
 case 'tulsi-vrindavan':return <g data-element-shape={kind}>{sh(p)}{foliage(x+w*0.15,y+h*0.3,w*0.7,6)}
  <polygon points={`${x+w*0.22},${y+h*0.34} ${x+w*0.78},${y+h*0.34} ${x+w*0.68},${y+h} ${x+w*0.32},${y+h}`} fill={TERRA} stroke={INK}/>
  <polygon points={`${cx},${y+h*0.34} ${x+w*0.78},${y+h*0.34} ${x+w*0.68},${y+h} ${cx},${y+h}`} fill="#241E16" fillOpacity={0.22}/>
  <path d={`M${x+w*0.4} ${y+h*0.78} L${x+w*0.4} ${y+h*0.58} Q${cx} ${y+h*0.48} ${x+w*0.6} ${y+h*0.58} L${x+w*0.6} ${y+h*0.78}Z`} fill="#3E3428"/></g>;
 case 'otta-sitout-platform':return <g data-element-shape={kind}>{sh(p)}<rect x={x+w*0.1} y={y+h*0.2} width={w*0.8} height={h*0.55} fill="#4A4238"/>
  {glass(x+w*0.4,y+h*0.3,w*0.2,h*0.45,1)}<polygon points={`${x},${y+h*0.2} ${x+w*0.55},${y} ${x+w},${y+h*0.2}`} fill={TERRA} stroke={INK}/>
  {cols(p,3,y+h*0.2,y+h*0.75)}<polygon points={`${x},${y+h} ${x+w},${y+h} ${x+w*0.9},${y+h*0.75} ${x+w*0.1},${y+h*0.75}`} fill="#D8CDB8" stroke={INK}/>
  <rect x={x} y={y+h*0.92} width={w} height={h*0.08} fill={STONE}/></g>;
 case 'torana-gateway-arch':return <g data-element-shape={kind}>{sh(p)}{foliage(x+w*0.25,y+h*0.92,w*0.5,6)}
  <path d={`M${x+w*0.08} ${y+h} L${x+w*0.08} ${y+h*0.38} Q${cx} ${y-h*0.12} ${x+w*0.92} ${y+h*0.38} L${x+w*0.92} ${y+h} L${x+w*0.76} ${y+h} L${x+w*0.76} ${y+h*0.42} Q${cx} ${y+h*0.08} ${x+w*0.24} ${y+h*0.42} L${x+w*0.24} ${y+h}Z`} fill={p.c} stroke={INK}/>
  <path d={`M${x+w*0.76} ${y+h} L${x+w*0.76} ${y+h*0.42} Q${cx} ${y+h*0.08} ${x+w*0.24} ${y+h*0.42} L${x+w*0.24} ${y+h}`} fill="none" stroke="#241E16" strokeOpacity={0.35} strokeWidth={Math.max(2,w*0.02)}/></g>;
 case 'paving-apron':return <g data-element-shape={kind}><polygon points={`${x},${y+h} ${x+w},${y+h} ${x+w*0.88},${y} ${x+w*0.12},${y}`} fill="#CBBFA9" stroke={INK}/>
  {[0.25,0.5,0.75].map((f,i)=><line key={'h'+i} x1={x+w*(0.12-0.12*f)} y1={y+h*f} x2={x+w*(0.88+0.12*f)} y2={y+h*f} stroke={INK} strokeOpacity={0.35}/>)}
  {[0.2,0.4,0.6,0.8].map((f,i)=><line key={'v'+i} x1={x+w*(0.12+0.76*f)} y1={y} x2={x+w*f} y2={y+h} stroke={INK} strokeOpacity={0.35}/>)}
  <rect x={x} y={y+h*0.92} width={w} height={h*0.08} fill={STONE}/></g>;
 case 'rangoli-threshold':return <g data-element-shape={kind}><rect x={x+w*0.1} y={y} width={w*0.8} height={h*0.22} fill={STONE}/>
  <ellipse cx={cx} cy={y+h*0.62} rx={w*0.46} ry={h*0.34} fill="#FFF8EC" stroke={TERRA}/>
  <ellipse cx={cx} cy={y+h*0.62} rx={w*0.32} ry={h*0.23} fill="none" stroke={GREEN}/><ellipse cx={cx} cy={y+h*0.62} rx={w*0.16} ry={h*0.11} fill="#F2C14E"/>
  {Array.from({length:8},(_,i)=><circle key={i} cx={cx+Math.cos(i*Math.PI/4)*w*0.39} cy={y+h*0.62+Math.sin(i*Math.PI/4)*h*0.28} r={Math.max(1.5,w*0.02)} fill={TERRA}/>)}</g>;
 case 'overhanging-branch-frame':return <g data-element-shape={kind}><path d={`M${x} ${y} Q${x+w*0.45} ${y+h*0.35} ${x+w*0.85} ${y+h*0.18}`} fill="none" stroke={WOODD} strokeWidth={Math.max(3,h*0.07)}/>
  {foliage(x,y+h*0.28,w*0.95,9)}{foliage(x+w*0.1,y+h*0.55,w*0.55,6)}</g>;
 case 'neighbour-silhouettes':return <g data-element-shape={kind}>
  <rect x={x} y={y+h*0.25} width={w*0.3} height={h*0.75} fill="#D8D3C8"/><rect x={x+w*0.7} y={y+h*0.15} width={w*0.3} height={h*0.85} fill="#CFC8BC"/>
  <rect x={x+w*0.34} y={y+h*0.08} width={w*0.32} height={h*0.92} fill={p.c} stroke={INK}/>{glass(x+w*0.42,y+h*0.3,w*0.16,h*0.35,1)}
  <rect x={x+w*0.3} y={y+h*0.08} width={w*0.04} height={h*0.92} fill="#241E16" fillOpacity={0.2}/><rect x={x+w*0.66} y={y+h*0.08} width={w*0.04} height={h*0.92} fill="#241E16" fillOpacity={0.2}/></g>;
 case 'dappled-tree-shadow':return <g data-element-shape={kind}>{Array.from({length:14},(_,i)=><ellipse key={i} cx={x+w*((i*37)%90+5)/100} cy={y+h*((i*53)%85+8)/100} rx={w*(0.06+(i%3)*0.025)} ry={h*(0.05+(i%4)*0.02)} fill="#2E4030" fillOpacity={0.2} transform={`rotate(${(i*29)%50-25} ${x+w*((i*37)%90+5)/100} ${y+h*((i*53)%85+8)/100})`}/>)}</g>;
 case 'scooter-silhouette':return <g data-element-shape={kind}>{sh(p,0.22)}
  <circle cx={x+w*0.2} cy={y+h*0.78} r={h*0.17} fill={DARK}/><circle cx={x+w*0.82} cy={y+h*0.78} r={h*0.17} fill={DARK}/>
  <circle cx={x+w*0.2} cy={y+h*0.78} r={h*0.07} fill="#D8DEE2"/><circle cx={x+w*0.82} cy={y+h*0.78} r={h*0.07} fill="#D8DEE2"/>
  <path d={`M${x+w*0.14} ${y+h*0.78} Q${x+w*0.2} ${y+h*0.42} ${x+w*0.42} ${y+h*0.5} L${x+w*0.68} ${y+h*0.5} Q${x+w*0.88} ${y+h*0.55} ${x+w*0.86} ${y+h*0.78} L${x+w*0.68} ${y+h*0.72} L${x+w*0.36} ${y+h*0.72}Z`} fill={p.c==='#FFFFFF'?'#B55D45':p.c} stroke={INK}/>
  <rect x={x+w*0.36} y={y+h*0.36} width={w*0.34} height={h*0.12} rx={h*0.05} fill={DARK}/>
  <path d={`M${x+w*0.78} ${y+h*0.52} L${x+w*0.86} ${y+h*0.2}`} stroke={DARK} strokeWidth={Math.max(2,w*0.025)}/><circle cx={x+w*0.88} cy={y+h*0.18} r={h*0.07} fill="#D8DEE2" stroke={INK}/></g>;
 case 'open-casement-shutter':return <g data-element-shape={kind}>{sh(p)}<rect x={x+w*0.3} y={y+h*0.08} width={w*0.62} height={h*0.84} fill="#3E3428" stroke={INK}/>
  {glass(x+w*0.58,y+h*0.16,w*0.28,h*0.68,1)}
  <polygon points={`${x+w*0.3},${y+h*0.12} ${x+w*0.52},${y+h*0.24} ${x+w*0.52},${y+h*0.92} ${x+w*0.3},${y+h*0.92}`} fill="#1A1510" fillOpacity={0.34}/>
  <polygon points={`${x+w*0.3},${y+h*0.08} ${x+w*0.02},${y+h*0.2} ${x+w*0.02},${y+h*0.84} ${x+w*0.3},${y+h*0.92}`} fill={WOOD} stroke={INK}/>
  <line x1={x+w*0.02} y1={y+h*0.2} x2={x+w*0.02} y2={y+h*0.84} stroke={WOODD} strokeWidth={2.2}/>
  {[0.3,0.5,0.7].map((f,i)=><line key={i} x1={x+w*0.05} y1={y+h*(f+0.08)} x2={x+w*0.28} y2={y+h*f} stroke={WOODD}/>)}</g>;
 case 'safety-grill-box':return <g data-element-shape={kind}>{sh(p)}{box3(p,0.14,'#5B6B72')}
  {Array.from({length:5},(_,i)=><line key={'v'+i} x1={x+w*(i+1)/6} y1={y+h*0.05} x2={x+w*(i+1)/6} y2={y+h*0.95} stroke={DARK} strokeWidth={Math.max(1.6,w*0.022)}/>)}
  {[0.33,0.66].map((f,i)=><line key={'h'+i} x1={x+w*0.05} y1={y+h*f} x2={x+w*0.95} y2={y+h*f} stroke={DARK} strokeWidth={Math.max(1.6,h*0.02)}/>)}</g>;
 case 'retractable-fabric-awning':return <g data-element-shape={kind}><polygon points={`${x+w*0.06},${y+h*0.55} ${x+w*0.94},${y+h*0.55} ${x+w*0.86},${y+h} ${x+w*0.14},${y+h}`} fill="#241E16" fillOpacity={0.16}/>
  <polygon points={`${x},${y+h*0.55} ${x+w},${y+h*0.55} ${x+w*0.9},${y} ${x+w*0.1},${y}`} fill={TERRA} stroke={INK}/>
  {[0.25,0.5,0.75].map((f,i)=><polygon key={i} points={`${x+w*f},${y+h*0.55} ${x+w*(f+0.12)},${y+h*0.55} ${x+w*(f+0.08)},${y} ${x+w*(f-0.02)},${y}`} fill="#FFF3D6" fillOpacity={0.75}/>)}
  <rect x={x} y={y+h*0.52} width={w} height={h*0.16} fill={WOODD}/>
  <line x1={x+w*0.08} y1={y+h*0.6} x2={x+w*0.16} y2={y+h} stroke={DARK}/><line x1={x+w*0.92} y1={y+h*0.6} x2={x+w*0.84} y2={y+h} stroke={DARK}/></g>;
 case 'shopfront-signboard':return <g data-element-shape={kind}>{sh(p)}<rect x={x} y={y} width={w} height={h*0.24} fill={DARK} stroke={INK}/>
  <text x={cx+2} y={y+h*0.17+2} textAnchor="middle" fontSize={Math.max(8,h*0.13)} fontWeight={700} fill="#241E16">SHOP</text>
  <text x={cx} y={y+h*0.17} textAnchor="middle" fontSize={Math.max(8,h*0.13)} fontWeight={700} fill="#FFE2B0">SHOP</text>
  {glass(x+w*0.06,y+h*0.32,w*0.56,h*0.62,2)}<rect x={x+w*0.68} y={y+h*0.32} width={w*0.26} height={h*0.62} fill="#8B949B" stroke={INK}/>
  {[0.45,0.6,0.75].map((f,i)=><line key={i} x1={x+w*0.68} y1={y+h*f} x2={x+w*0.94} y2={y+h*f} stroke={INK} strokeOpacity={0.4}/>)}
  <rect x={x} y={y+h*0.94} width={w} height={h*0.06} fill="#D8DEE2" fillOpacity={0.7}/></g>;
 case 'utility-louver-tower':return <g data-element-shape={kind}>{sh(p)}<rect x={x+w*0.14} y={y+h*0.08} width={w*0.58} height={h*0.92} fill={p.c} stroke={INK}/>
  <polygon points={`${x+w*0.72},${y+h*0.08} ${x+w*0.92},${y+h*0.16} ${x+w*0.92},${y+h} ${x+w*0.72},${y+h}`} fill="#241E16" fillOpacity={0.28}/>
  {Array.from({length:9},(_,i)=><rect key={i} x={x+w*0.2} y={y+h*(0.14+i*0.09)} width={w*0.46} height={h*0.045} fill={DARK}/>)}
  <rect x={x+w*0.06} y={y} width={w*0.88} height={h*0.08} fill={STONE} stroke={INK}/></g>;
 case 'glass-lift-tower':return <g data-element-shape={kind}>{sh(p)}{glass(x+w*0.16,y+h*0.1,w*0.56,h*0.9,1)}
  <rect x={x+w*0.24} y={y+h*0.52} width={w*0.4} height={h*0.34} fill="#FFE2B0" fillOpacity={0.75} stroke={INK}/>
  <polygon points={`${x+w*0.72},${y+h*0.1} ${x+w*0.92},${y+h*0.18} ${x+w*0.92},${y+h} ${x+w*0.72},${y+h}`} fill={GLASS}/><polygon points={`${x+w*0.72},${y+h*0.1} ${x+w*0.92},${y+h*0.18} ${x+w*0.92},${y+h} ${x+w*0.72},${y+h}`} fill="#241E16" fillOpacity={0.3}/>
  <rect x={x+w*0.08} y={y} width={w*0.84} height={h*0.1} fill={p.c} stroke={INK}/></g>;
 case 'window-seat-box':return <g data-element-shape={kind}>{sh(p)}{box3(p,0.13,'#5B6B72')}{glass(x+w*0.16,y+h*0.14,w*0.68,h*0.5,3)}
  <polygon points={`${x+w*0.08},${y+h*0.78} ${x+w*0.92},${y+h*0.78} ${x+w*0.84},${y+h*0.64} ${x+w*0.16},${y+h*0.64}`} fill="#C8A87E" stroke={INK}/>
  <rect x={x+w*0.3} y={y+h*0.56} width={w*0.16} height={h*0.12} rx={3} fill={TERRA}/><rect x={x+w*0.54} y={y+h*0.56} width={w*0.16} height={h*0.12} rx={3} fill={GREEN}/></g>;
 default:return null;
 }
}
