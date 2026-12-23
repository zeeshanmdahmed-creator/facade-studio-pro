/**
 * Reel export (v17.15): 9:16 vertical elevation reveal, free in-browser.
 * MediaRecorder on a 720x1280 canvas (1080x1920 starved MediaRecorder on phone/headless CPU) (MP4 where the browser supports it,
 * else WebM); PNG-sequence fallback when MediaRecorder is unavailable.
 * No paid AI, no server. Background: clean cream sheet (app background
 * unchanged — this is an export canvas, not the editor).
 */
import { elevationSvgToObjectUrl } from './exportPng';

export interface ReelResult { kind: 'video' | 'png-sequence'; mime: string; bytes: number; frames: number }

const W = 720, H = 1280, FPS = 30, DURATION_MS = 4000;

function drawFrame(ctx: CanvasRenderingContext2D, img: HTMLCanvasElement, t: number, title: string) {
  // t: 0..1 reveal progress (ease-out)
  const e = 1 - Math.pow(1 - t, 3);
  ctx.fillStyle = '#F7F3EA'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#1C2733'; ctx.fillRect(0, 0, W, 127);
  ctx.fillStyle = '#FFFFFF'; ctx.font = '700 36px system-ui, sans-serif';
  ctx.fillText(title.slice(0, 34) || 'Facade Elevation', 37, 61);
  ctx.font = '400 23px system-ui, sans-serif'; ctx.fillStyle = '#C9D4DE';
  ctx.fillText('Facade Studio Pro · by Zeeshan Ahmed', 37, 99);
  // Elevation fitted into the middle band, gentle scale settle 1.06 -> 1
  const bandY = 167, bandH = 947;
  const scale = Math.min(W / img.width, bandH / img.height) * (1.06 - 0.06 * e);
  const dw = img.width * scale, dh = img.height * scale;
  const dx = (W - dw) / 2, dy = bandY + (bandH - dh) / 2;
  ctx.save();
  // Reveal wipe bottom-up (building rises)
  ctx.beginPath(); ctx.rect(0, dy + dh * (1 - e), W, dh * e + 4); ctx.clip();
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(dx - 18, dy - 18, dw + 36, dh + 36);
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
  // Gold reveal line at the wipe edge
  if (t < 1) { ctx.fillStyle = '#C9A227'; ctx.fillRect(dx - 18, dy + dh * (1 - e) - 3, dw + 36, 6); }
  ctx.fillStyle = '#1C2733'; ctx.fillRect(0, H - 113, W, 113);
  ctx.fillStyle = '#FFFFFF'; ctx.font = '600 25px system-ui, sans-serif';
  ctx.fillText('Design · BOQ · 3D — one elevation', 37, H - 64);
  ctx.font = '400 20px system-ui, sans-serif'; ctx.fillStyle = '#C9D4DE';
  ctx.fillText('zeeshanmdahmed-creator.github.io/facade-studio-pro', 37, H - 32);
}

async function loadElevationImage(svg: SVGSVGElement): Promise<HTMLImageElement> {
  const url = elevationSvgToObjectUrl(svg);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not render elevation for reel'));
      img.src = url;
    });
  } finally { setTimeout(() => URL.revokeObjectURL(url), 2000); }
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function exportReel(
  svg: SVGSVGElement, title: string, basename: string,
  onProgress?: (pct: number) => void,
): Promise<ReelResult> {
  const rawImg = await loadElevationImage(svg);
  // Pre-rasterise once: drawing a large SVG image every frame starves
  // MediaRecorder of frames (short/broken duration in headless + phones).
  const img = document.createElement('canvas');
  img.width = Math.min(1080, rawImg.width || 1080);
  img.height = Math.round(img.width * ((rawImg.height || 700) / (rawImg.width || 1080)));
  img.getContext('2d')?.drawImage(rawImg, 0, 0, img.width, img.height);
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  const mime = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']
    .find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m));

  if (!mime || typeof canvas.captureStream !== 'function') {
    // PNG sequence fallback: 12 frames of the reveal.
    const frames = 12; let bytes = 0;
    for (let i = 0; i < frames; i++) {
      drawFrame(ctx, img, i / (frames - 1), title);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
      if (blob) { bytes += blob.size; downloadBlob(blob, `${basename}-reel-${String(i + 1).padStart(2, '0')}.png`); }
      onProgress?.(Math.round(((i + 1) / frames) * 100));
      await new Promise((r) => setTimeout(r, 250));
    }
    return { kind: 'png-sequence', mime: 'image/png', bytes, frames };
  }

  const stream = canvas.captureStream(FPS);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise<Blob>((resolve) => { rec.onstop = () => resolve(new Blob(chunks, { type: mime })); });
  rec.start(200);
  const start = performance.now();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const t = Math.min(1, (performance.now() - start) / DURATION_MS);
      drawFrame(ctx, img, t, title);
      onProgress?.(Math.round(t * 100));
      if (t < 1) requestAnimationFrame(tick); else resolve();
    };
    tick();
  });
  // Hold final frame briefly so the end card reads.
  await new Promise((r) => setTimeout(r, 600));
  rec.stop();
  const blob = await done;
  const ext = mime.includes('mp4') ? 'mp4' : 'webm';
  downloadBlob(blob, `${basename}-reel-9x16.${ext}`);
  return { kind: 'video', mime, bytes: blob.size, frames: Math.round((DURATION_MS / 1000) * FPS) };
}
