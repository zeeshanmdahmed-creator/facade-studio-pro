/** Phase 6 Step 27: 1080x1920 9:16 reel, 6s/30fps ink wipe -> Ken Burns -> title. Export canvas only; editor background unchanged. */
import { elevationSvgToObjectUrl } from './exportPng';
export interface ReelResult { kind: 'video' | 'png-poster'; mime: string; bytes: number; frames: number }
const W=1080,H=1920,FPS=30,DURATION_MS=6000,TOTAL=Math.round(FPS*DURATION_MS/1000);
const ease=(t:number)=>{t=Math.max(0,Math.min(1,t));return t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2};
function drawFrame(ctx:CanvasRenderingContext2D,color:HTMLCanvasElement,ink:HTMLCanvasElement,t:number,title:string){
 ctx.fillStyle='#F7F5EF';ctx.fillRect(0,0,W,H);
 ctx.strokeStyle='#D6CFC2';ctx.lineWidth=3;ctx.strokeRect(36,36,W-72,H-72);
 const sx=56,sy=230,sw=W-112,sh=1280;
 ctx.textAlign='center';ctx.fillStyle='#64748B';ctx.font='600 22px system-ui,sans-serif';
 ctx.fillText('ARCHITECTURAL FRONT ELEVATION',W/2,118);
 ctx.fillStyle='#181C22';ctx.font='700 44px system-ui,sans-serif';
 ctx.fillText((title||'Facade Elevation').toUpperCase().slice(0,32),W/2,174);
 const zoom=t<.72?1+.11*ease(t/.72):1.11-.08*ease((t-.72)/.28);
 const pan=Math.sin(t*Math.PI)*24;
 const base=Math.min(sw/color.width,sh/color.height);
 const dw=color.width*base*zoom,dh=color.height*base*zoom;
 const dx=sx+(sw-dw)/2-pan,dy=sy+(sh-dh)/2;
 ctx.save();ctx.beginPath();ctx.rect(sx,sy,sw,sh);ctx.clip();
 ctx.fillStyle='#FFFFFF';ctx.fillRect(sx,sy,sw,sh);
 const wipe=ease(Math.min(1,t/.34)),wipeX=sx+sw*wipe;
 if(wipe<1){ctx.drawImage(ink,dx,dy,dw,dh);ctx.save();ctx.beginPath();ctx.rect(sx,sy,Math.max(0,wipeX-sx),sh);ctx.clip();ctx.drawImage(color,dx,dy,dw,dh);ctx.restore();
  ctx.strokeStyle='#1D4ED8';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(wipeX,sy+12);ctx.lineTo(wipeX,sy+sh-12);ctx.stroke();}
 else ctx.drawImage(color,dx,dy,dw,dh);
 ctx.restore();ctx.strokeStyle='#1E242B';ctx.lineWidth=2.5;ctx.strokeRect(sx,sy,sw,sh);
 ctx.globalAlpha=1-Math.pow(1-Math.min(1,t/.18),4);
 ctx.fillStyle='#181C22';ctx.fillRect(sx,1556,sw,3);ctx.textAlign='left';ctx.font='700 32px system-ui,sans-serif';
 ctx.fillText('FACADE STUDIO PRO',sx,1620);ctx.fillStyle='#64748B';ctx.font='500 22px system-ui,sans-serif';
 ctx.fillText('2D CAD · 3D Visualization · BOQ & Detailing',sx,1660);
 ctx.textAlign='right';ctx.fillStyle='#1D4ED8';ctx.font='600 24px monospace';ctx.fillText('9:16 REEL',sx+sw,1620);
 ctx.fillStyle='#E2DDD2';ctx.fillRect(sx,1760,sw,6);ctx.fillStyle='#1D4ED8';ctx.fillRect(sx,1760,sw*t,6);ctx.globalAlpha=1;
}
function download(blob:Blob,name:string){const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}
export async function exportReel(svg:SVGSVGElement,title:string,basename:string,onProgress?:(pct:number)=>void):Promise<ReelResult>{
 const url=elevationSvgToObjectUrl(svg);
 let raw:HTMLImageElement;
 try{raw=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('Could not render elevation for reel'));i.src=url})}finally{setTimeout(()=>URL.revokeObjectURL(url),2000)}
 const scale=Math.min(2.5,2200/Math.max(raw.width||1000,raw.height||700));
 const cw=Math.max(1,Math.round((raw.width||1000)*scale)),ch=Math.max(1,Math.round((raw.height||700)*scale));
 const color=document.createElement('canvas');color.width=cw;color.height=ch;
 const cctx=color.getContext('2d');if(cctx){cctx.fillStyle='#F7F5EF';cctx.fillRect(0,0,cw,ch);cctx.drawImage(raw,0,0,cw,ch)}
 const ink=document.createElement('canvas');ink.width=cw;ink.height=ch;
 const ictx=ink.getContext('2d');if(ictx){ictx.fillStyle='#F7F5EF';ictx.fillRect(0,0,cw,ch);ictx.filter='grayscale(100%) contrast(125%) brightness(104%)';ictx.drawImage(raw,0,0,cw,ch);ictx.filter='none'}
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
 const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas 2D unavailable');
 const mime=['video/mp4;codecs=avc1.42E01E','video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm']
  .find(m=>typeof MediaRecorder!=='undefined'&&MediaRecorder.isTypeSupported(m));
 if(!mime||typeof canvas.captureStream!=='function'){
  drawFrame(ctx,color,ink,1,title);onProgress?.(100);
  const blob=await new Promise<Blob|null>(r=>canvas.toBlob(r,'image/png'));
  if(blob)download(blob,`${basename}-reel-9x16.png`);
  return{kind:'png-poster',mime:'image/png',bytes:blob?.size??0,frames:1};
 }
 const stream=canvas.captureStream(FPS);
 const rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:6_000_000});
 const chunks:Blob[]=[];rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
 const done=new Promise<Blob>(res=>{rec.onstop=()=>res(new Blob(chunks,{type:mime}))});
 rec.start(250);const t0=performance.now();
 for(let f=0;f<=TOTAL;f++){drawFrame(ctx,color,ink,f/TOTAL,title);onProgress?.(Math.round(f/TOTAL*100));
  const wait=Math.max(4,Math.round(t0+(f+1)*(1000/FPS)-performance.now()));
  await new Promise(r=>setTimeout(r,wait));}
 rec.stop();const blob=await done;stream.getTracks().forEach(t=>t.stop());
 download(blob,`${basename}-reel-9x16.${mime.includes('mp4')?'mp4':'webm'}`);
 return{kind:'video',mime,bytes:blob.size,frames:TOTAL};
}
