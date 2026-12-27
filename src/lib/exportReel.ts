/**
 * Reel export (v17.74): clay -> real 3D-depth transition, true 9:16.
 *
 * v17.74 restores the clay-to-real sequence Zeeshan asked for: the reel
 * opens on a TRUE SketchUp Clay render of the same elevation (captured
 * by App.tsx switching finish, not a grayscale filter), holds, then an
 * ink wipe transitions to the real coloured 3D-depth elevation.
 *
 * Before, the landscape editor SVG was "contain"-fitted into a portrait
 * box, so the elevation itself stayed 16:9 with big white letterbox
 * bands above/below. Now the elevation is recomposed into a portrait
 * scene: we measure the building+ground bbox, open a 9:16 viewBox
 * window centred on the building (uniform scale, never stretched),
 * replace the landscape paper/background with a portrait backdrop
 * (sky/paper above, ground band below the ground line, both filling
 * the full frame), and overlay title/footer in the sky/ground zones.
 * 1080x1920, 6s/30fps ink wipe -> Ken Burns -> title. Editor canvas
 * and its background are never mutated.
 */
export interface ReelResult {
  kind: 'video' | 'png-poster';
  mime: string;
  bytes: number;
  frames: number;
  width: number;
  height: number;
  /** Width the building occupies in the 1080px-wide frame, 0..1. */
  buildingWidthFrac: number;
}

const W = 1080;
const H = 1920;
const FPS = 30;
const DURATION_MS = 10000; // 5 beats x 2s
const TOTAL = Math.round((FPS * DURATION_MS) / 1000);
const ease = (t: number) => {
  t = Math.max(0, Math.min(1, t));
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};

interface Palette {
  sky: [string, string, string];
  ground: string;
  groundLine: string;
  ink: string;
  sub: string;
  bar: string;
  grid: boolean;
  sun: boolean;
  dark: boolean;
}

function paletteFor(svg: SVGSVGElement): Palette {
  const bg = svg.dataset.background || 'default';
  const finish = svg.dataset.finishMode || '';
  switch (bg) {
    case 'day-sky':
      return { sky: ['#5FB2EC', '#A8D8F5', '#EAF7FF'], ground: '#9CC48A', groundLine: '#4E6B3E', ink: '#10233B', sub: '#33506E', bar: 'rgba(255,255,255,0.82)', grid: false, sun: true, dark: false };
    case 'sunset':
      return { sky: ['#2E2A5A', '#9B4A6B', '#F7C873'], ground: '#241F3D', groundLine: '#0F0C22', ink: '#FFFFFF', sub: '#F3D9C8', bar: 'rgba(24,18,48,0.72)', grid: false, sun: true, dark: true };
    case 'blueprint':
      return { sky: ['#14406E', '#14406E', '#10365E'], ground: '#0E2E52', groundLine: '#FFFFFF', ink: '#FFFFFF', sub: '#BFD6EE', bar: 'rgba(10,36,66,0.78)', grid: true, sun: false, dark: true };
    case 'white-sheet':
      return { sky: ['#FFFFFF', '#FFFFFF', '#F4F7FA'], ground: '#EDF1F5', groundLine: '#334155', ink: '#181C22', sub: '#64748B', bar: 'rgba(255,255,255,0.85)', grid: false, sun: false, dark: false };
    case 'technical-sheet':
      return { sky: ['#F6EEDC', '#F3EAD8', '#EFE3CB'], ground: '#E4D5B8', groundLine: '#5C5245', ink: '#2A2419', sub: '#6B5F4A', bar: 'rgba(250,245,232,0.85)', grid: true, sun: false, dark: false };
    case 'sketch-sheet':
      return { sky: ['#CFE6F2', '#EEF3E8', '#F7EFDC'], ground: '#B9CFA4', groundLine: '#5C5245', ink: '#22303A', sub: '#5A6B72', bar: 'rgba(255,255,255,0.8)', grid: false, sun: false, dark: false };
    default:
      if (finish === 'photoreal-daylight') {
        return { sky: ['#BFE0F2', '#E4F0F2', '#F7EFDC'], ground: '#C9CFC0', groundLine: '#4A5548', ink: '#16222E', sub: '#4A5B66', bar: 'rgba(255,255,255,0.82)', grid: false, sun: true, dark: false };
      }
      if (finish === 'sketchup-clay') {
        return { sky: ['#F2F4F7', '#ECEEF1', '#E2E6EC'], ground: '#D8DEE6', groundLine: '#475569', ink: '#1E293B', sub: '#64748B', bar: 'rgba(255,255,255,0.85)', grid: false, sun: false, dark: false };
      }
      return { sky: ['#FCF9F2', '#F7F2E6', '#F0E7D3'], ground: '#E7DCC2', groundLine: '#3E372C', ink: '#181C22', sub: '#6B6252', bar: 'rgba(252,249,242,0.85)', grid: true, sun: false, dark: false };
  }
}

interface PortraitScene {
  url: string;
  buildingWidthFrac: number;
  /** Building bbox in 1080x1920 frame px (for label leaders). */
  rect: { x: number; y: number; w: number; h: number };
}

/**
 * Clone the live SVG into a 9:16 portrait scene and return it as an
 * object URL. The clone's viewBox is a portrait window centred on the
 * building; a fresh portrait backdrop fills that whole window.
 */
export interface ReelMeasure { minX: number; minY: number; maxX: number; maxY: number; groundY: number; }

function buildPortraitSceneSvg(svg: SVGSVGElement, pal: Palette, measure?: ReelMeasure): PortraitScene {
  const svgW = Number(svg.getAttribute('width')) || 1000;
  const svgH = Number(svg.getAttribute('height')) || 700;

  // Measure building + ground (tagged in ElevationCanvas), or use the
  // measurement captured while that finish was live — clay/flat layouts
  // shift margins, and per-scene measurement keeps the building the
  // same size/position in frame through every beat transition.
  let minX = 0, minY = 0, maxX = svgW, maxY = svgH, groundY = svgH * 0.88;
  if (measure) {
    ({ minX, minY, maxX, maxY, groundY } = measure);
  } else {
    const tagged = svg.querySelectorAll('[data-reel-content]');
    if (tagged.length) {
      minX = Infinity; minY = Infinity; maxX = -Infinity; maxY = -Infinity;
      tagged.forEach((el) => {
        try {
          const b = (el as SVGGraphicsElement).getBBox();
          if (!b.width || !b.height) return;
          minX = Math.min(minX, b.x); minY = Math.min(minY, b.y);
          maxX = Math.max(maxX, b.x + b.width); maxY = Math.max(maxY, b.y + b.height);
          if ((el as HTMLElement).dataset.reelContent === 'ground') groundY = b.y + b.height - 4;
        } catch { /* ignore unmeasurable group */ }
      });
      if (!isFinite(minX)) { minX = 0; minY = 0; maxX = svgW; maxY = svgH; }
    }
  }
  const contentW = Math.max(10, maxX - minX);
  const contentH = Math.max(10, maxY - minY);
  const cx = (minX + maxX) / 2;

  // Uniform scale: building ~92% of frame width, but never taller than
  // the zone between title (top) and footer (bottom). No distortion.
  const scale = Math.min((W * 0.92) / contentW, 1360 / contentH);
  const winW = W / scale;
  const winH = H / scale;
  const winX = cx - winW / 2;
  // Content top sits below the title zone; short/wide buildings centre
  // vertically with sky above and ground below filling the frame.
  const contentTopPx = Math.max(225, Math.min(460, (H - contentH * scale) / 2 - 30));
  const winY = minY - contentTopPx / scale;

  const cloned = svg.cloneNode(true) as SVGSVGElement;
  cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  cloned.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  cloned.setAttribute('width', String(W));
  cloned.setAttribute('height', String(H));
  cloned.setAttribute('viewBox', `${winX} ${winY} ${winW} ${winH}`);
  cloned.setAttribute('preserveAspectRatio', 'xMidYMid meet');

  // Strip editor chrome that must not appear in the reel: landscape
  // backdrop/paper/grid, chosen-background layer (replaced below),
  // dimension labels, annotations, sheet footer, export-excluded UI.
  cloned.querySelectorAll(
    '[data-reel-backdrop],[data-background-2d],[data-sheet-exclude],' +
    '[data-export-exclude="true"],[data-interactive-annotations],' +
    'g[font-family*="IBM Plex Mono"]'
  ).forEach((n) => n.remove());
  // Bottom plot-width dimension group (its <g> carries no mono attr).
  cloned.querySelectorAll('text').forEach((t) => {
    if (t.textContent?.trim() !== 'Plot Width') return;
    let node: Element | null = t;
    while (node && node.parentElement !== (cloned as Element)) node = node.parentElement;
    node?.remove();
  });
  // Ambient full-canvas tint rects would leave a landscape-edged slab.
  cloned.querySelectorAll(':scope > rect').forEach((r) => {
    if (Number(r.getAttribute('width')) >= svgW * 0.95) r.remove();
  });

  // Portrait backdrop filling the entire 9:16 window: sky/paper above
  // the ground line, ground band below it, extended to every edge.
  const NS = 'http://www.w3.org/2000/svg';
  const mk = (tag: string, attrs: Record<string, string | number>) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  };
  const backdrop = mk('g', { 'data-reel-portrait-backdrop': 'true', 'pointer-events': 'none' });
  const defs = mk('defs', {});
  const grad = mk('linearGradient', { id: 'reel-sky', x1: 0, y1: 0, x2: 0, y2: 1 });
  grad.append(
    mk('stop', { offset: '0%', 'stop-color': pal.sky[0] }),
    mk('stop', { offset: '55%', 'stop-color': pal.sky[1] }),
    mk('stop', { offset: '100%', 'stop-color': pal.sky[2] })
  );
  defs.appendChild(grad);
  if (pal.grid) {
    const pat = mk('pattern', { id: 'reel-grid', width: 24 / scale * 2, height: 24 / scale * 2, patternUnits: 'userSpaceOnUse' });
    pat.appendChild(mk('path', {
      d: `M ${48 / scale} 0 H 0 V ${48 / scale}`, fill: 'none',
      stroke: pal.dark ? '#FFFFFF' : '#8A7A5C',
      'stroke-opacity': pal.dark ? 0.16 : 0.14, 'stroke-width': 1 / scale,
    }));
    defs.appendChild(pat);
  }
  backdrop.appendChild(defs);
  backdrop.appendChild(mk('rect', { x: winX, y: winY, width: winW, height: winH, fill: 'url(#reel-sky)' }));
  if (pal.grid) backdrop.appendChild(mk('rect', { x: winX, y: winY, width: winW, height: winH, fill: 'url(#reel-grid)' }));
  if (pal.sun) {
    const sunX = winX + winW * 0.84, sunY = winY + winH * 0.1, sunR = winW * 0.045;
    backdrop.appendChild(mk('circle', { cx: sunX, cy: sunY, r: sunR * 1.7, fill: '#FFF3C4', 'fill-opacity': 0.35 }));
    backdrop.appendChild(mk('circle', { cx: sunX, cy: sunY, r: sunR, fill: '#FFF3C4' }));
  }
  // Ground band + full-width ground line.
  backdrop.appendChild(mk('rect', {
    x: winX, y: groundY, width: winW, height: Math.max(0, winY + winH - groundY), fill: pal.ground,
  }));
  backdrop.appendChild(mk('line', {
    x1: winX, y1: groundY, x2: winX + winW, y2: groundY,
    stroke: pal.groundLine, 'stroke-width': 2.4 / scale,
  }));
  // Insert behind everything except <style>/<defs>.
  const firstContent = [...cloned.children].find(
    (c) => c.tagName !== 'style' && c.tagName !== 'defs'
  );
  cloned.insertBefore(backdrop, firstContent ?? null);

  const svgString = new XMLSerializer().serializeToString(cloned);
  const url = URL.createObjectURL(new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' }));
  return { url, buildingWidthFrac: (contentW * scale) / W, rect: { x: (minX - winX) * scale, y: contentTopPx, w: contentW * scale, h: contentH * scale } };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export interface ReelFrames {
  clay: HTMLCanvasElement;
  flat: HTMLCanvasElement;
  real: HTMLCanvasElement;
  hero: HTMLCanvasElement;
  rect: { x: number; y: number; w: number; h: number };
}

const BEATS = [
  { label: '1 · CLAY MODEL', color: 'rgba(71,85,105,0.94)' },
  { label: '2 · FLAT 2D ELEVATION', color: 'rgba(120,90,40,0.94)' },
  { label: '3 · 3D DEPTH ELEVATION', color: 'rgba(29,78,216,0.94)' },
  { label: '4 · DESIGN DETAILS', color: 'rgba(13,110,90,0.94)' },
  { label: '5 · FINAL DESIGN', color: 'rgba(160,60,20,0.94)' },
];

function drawFrame(
  ctx: CanvasRenderingContext2D,
  frames: ReelFrames,
  t: number,
  title: string,
  pal: Palette
) {
  // 10s, 5 beats x 2s (Zeeshan): clay -> flat 2D (no depth) -> 3D depth
  // -> labels/leaders -> final hero. Image changes every 2 seconds;
  // each change is a 0.45s ink wipe so it reads as one transformation.
  const sec = t * 10;
  const beat = Math.min(4, Math.floor(sec / 2));
  const beatT = (sec - beat * 2) / 2; // 0..1 inside beat
  const imgs = [frames.clay, frames.flat, frames.real, frames.real, frames.hero];
  const zoom = 1.015 + 0.05 * ease(beatT) + (beat === 4 ? 0.03 * ease(beatT) : 0);
  const pan = (beat % 2 === 0 ? 1 : -1) * Math.sin(beatT * Math.PI) * 12;
  const dw = W * zoom, dh = H * zoom;
  const dx = (W - dw) / 2 - pan, dy = (H - dh) / 2;
  ctx.fillStyle = pal.sky[1];
  ctx.fillRect(0, 0, W, H);
  const trans = beat === 0 ? 1 : ease(Math.min(1, (sec - beat * 2) / 0.45));
  if (trans < 1) {
    ctx.drawImage(imgs[beat - 1], dx, dy, dw, dh);
    const wipeX = W * trans;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, Math.max(0, wipeX), H); ctx.clip();
    ctx.drawImage(imgs[beat], dx, dy, dw, dh);
    ctx.restore();
    ctx.strokeStyle = '#1D4ED8'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(wipeX, 0); ctx.lineTo(wipeX, H); ctx.stroke();
  } else {
    ctx.drawImage(imgs[beat], dx, dy, dw, dh);
  }
  // Beat 4: leader labels pointing at the building (fade/slide in).
  if (beat === 3) {
    const a = Math.min(1, Math.max(0, (beatT - 0.15) / 0.3));
    const r = frames.rect;
    const pts: Array<[string, number, number, number]> = [
      ['Parapet & slab band', r.x + r.w * 0.72, r.y + r.h * 0.04, 1],
      ['Balcony with depth', r.x + r.w * 0.3, r.y + r.h * 0.34, -1],
      ['Cladding & texture', r.x + r.w * 0.82, r.y + r.h * 0.55, 1],
      ['Entrance & gate', r.x + r.w * 0.35, r.y + r.h * 0.9, -1],
    ];
    ctx.globalAlpha = a;
    ctx.font = '700 25px system-ui,sans-serif';
    for (const [label, px, py, side] of pts) {
      const lx = side > 0 ? Math.min(W - 330, px + 90) : Math.max(36, px - 330);
      ctx.strokeStyle = '#0D6E5A'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(lx + (side > 0 ? 0 : 294), py - 26); ctx.stroke();
      ctx.fillStyle = '#0D6E5A';
      ctx.beginPath(); ctx.arc(px, py, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.94)';
      roundRect(ctx, lx, py - 58, 294, 46, 12); ctx.fill();
      ctx.fillStyle = '#12332B'; ctx.textAlign = 'center';
      ctx.fillText(label, lx + 147, py - 27);
    }
    ctx.globalAlpha = 1;
  }
  // Beat 5: warm hero glow.
  if (beat === 4) {
    const g = ctx.createRadialGradient(W * 0.8, H * 0.16, 40, W * 0.8, H * 0.16, 720);
    g.addColorStop(0, `rgba(255,214,140,${0.34 * Math.min(1, beatT * 2)})`);
    g.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  const titleAlpha = 1 - Math.pow(1 - Math.min(1, t / 0.05), 4);
  ctx.globalAlpha = titleAlpha;
  ctx.fillStyle = pal.bar;
  roundRect(ctx, 56, 64, W - 112, 132, 24); ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = pal.sub; ctx.font = '600 23px system-ui,sans-serif';
  ctx.fillText('ARCHITECTURAL FRONT ELEVATION', W / 2, 116);
  ctx.fillStyle = pal.ink; ctx.font = '700 46px system-ui,sans-serif';
  ctx.fillText((title || 'Facade Elevation').toUpperCase().slice(0, 30), W / 2, 170);

  // Beat label pill (changes every 2s — constant attention).
  const phase = BEATS[beat].label;
  ctx.font = '700 27px system-ui,sans-serif';
  const pw = ctx.measureText(phase).width + 60;
  ctx.fillStyle = BEATS[beat].color;
  roundRect(ctx, (W - pw) / 2, H - 330, pw, 56, 28); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center';
  ctx.fillText(phase, W / 2, H - 293);
  // Beat dots.
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i === beat ? '#1D4ED8' : 'rgba(24,28,34,0.25)';
    ctx.beginPath(); ctx.arc(W / 2 + (i - 2) * 34, H - 356, i === beat ? 8 : 6, 0, Math.PI * 2); ctx.fill();
  }

  ctx.fillStyle = pal.bar;
  roundRect(ctx, 56, H - 252, W - 112, 148, 24); ctx.fill();
  ctx.textAlign = 'left';
  ctx.fillStyle = pal.ink; ctx.font = '700 34px system-ui,sans-serif';
  ctx.fillText('FACADE STUDIO PRO', 92, H - 182);
  ctx.fillStyle = pal.sub; ctx.font = '500 23px system-ui,sans-serif';
  ctx.fillText('2D CAD · 3D Visualization · BOQ & Detailing', 92, H - 140);
  ctx.textAlign = 'right';
  ctx.fillStyle = pal.dark ? '#9CC4F2' : '#1D4ED8'; ctx.font = '600 24px monospace';
  ctx.fillText('9:16 REEL', W - 92, H - 182);
  ctx.fillStyle = pal.dark ? 'rgba(255,255,255,0.25)' : 'rgba(24,28,34,0.14)';
  roundRect(ctx, 56, H - 72, W - 112, 7, 4); ctx.fill();
  ctx.fillStyle = '#1D4ED8';
  if (t > 0) { roundRect(ctx, 56, H - 72, (W - 112) * t, 7, 4); ctx.fill(); }
  ctx.globalAlpha = 1;
}

function download(blob: Blob, name: string) {
  const u = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = u; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 4000);
}

export interface ReelScenes {
  /** Detached clone of the elevation in its real (coloured) finish. */
  realSvg: SVGSVGElement;
  /** Detached clone of the same elevation in SketchUp Clay finish. */
  claySvg: SVGSVGElement;
  /** Same elevation, real finish, Depth OFF (flat pure 2D). */
  flatSvg?: SVGSVGElement;
  realMeasure?: ReelMeasure;
  clayMeasure?: ReelMeasure;
  flatMeasure?: ReelMeasure;
}

async function loadSceneImage(scene: PortraitScene): Promise<HTMLImageElement> {
  try {
    return await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('Could not render elevation for reel'));
      i.src = scene.url;
    });
  } finally {
    setTimeout(() => URL.revokeObjectURL(scene.url), 2000);
  }
}

export async function exportReel(
  svg: SVGSVGElement,
  title: string,
  basename: string,
  onProgress?: (pct: number) => void,
  scenes?: ReelScenes
): Promise<ReelResult> {
  const pal = paletteFor(scenes?.realSvg ?? svg);
  const clayPal = paletteFor(scenes?.claySvg ?? svg);
  // Both scenes share the live SVG's measured building bbox, so clay and
  // real align pixel-for-pixel through the wipe. Without captured scenes
  // (fallback), clay is a grayscale copy of the real render.
  const scene = buildPortraitSceneSvg(scenes?.realSvg ?? svg, pal, scenes?.realMeasure);
  const raw = await loadSceneImage(scene);
  const color = document.createElement('canvas'); color.width = W; color.height = H;
  const cctx = color.getContext('2d');
  if (cctx) { cctx.fillStyle = pal.sky[1]; cctx.fillRect(0, 0, W, H); cctx.drawImage(raw, 0, 0, W, H); }
  const ink = document.createElement('canvas'); ink.width = W; ink.height = H;
  const ictx = ink.getContext('2d');
  if (ictx && scenes) {
    const clayScene = buildPortraitSceneSvg(scenes.claySvg, clayPal, scenes.clayMeasure);
    const clayRaw = await loadSceneImage(clayScene);
    ictx.fillStyle = clayPal.sky[1]; ictx.fillRect(0, 0, W, H);
    ictx.drawImage(clayRaw, 0, 0, W, H);
  } else if (ictx) {
    ictx.fillStyle = pal.sky[1]; ictx.fillRect(0, 0, W, H);
    ictx.filter = 'grayscale(100%) contrast(125%) brightness(104%)';
    ictx.drawImage(raw, 0, 0, W, H);
    ictx.filter = 'none';
  }
  // Flat (Depth OFF) + hero (warm colourway grade of real) frames.
  const flat = document.createElement('canvas'); flat.width = W; flat.height = H;
  const fctx = flat.getContext('2d');
  if (fctx && scenes?.flatSvg) {
    const flatRaw = await loadSceneImage(buildPortraitSceneSvg(scenes.flatSvg, pal, scenes.flatMeasure));
    fctx.fillStyle = pal.sky[1]; fctx.fillRect(0, 0, W, H);
    fctx.drawImage(flatRaw, 0, 0, W, H);
  } else if (fctx) {
    fctx.drawImage(color, 0, 0);
  }
  const hero = document.createElement('canvas'); hero.width = W; hero.height = H;
  const hctx = hero.getContext('2d');
  if (hctx) {
    hctx.filter = 'saturate(1.18) contrast(1.05) brightness(1.03)';
    hctx.drawImage(color, 0, 0);
    hctx.filter = 'none';
  }
  const reelFrames: ReelFrames = { clay: ink, flat, real: color, hero, rect: scene.rect };
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  const poster = async (): Promise<ReelResult> => {
    drawFrame(ctx, reelFrames, 1, title, pal);
    onProgress?.(100);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
    if (blob) download(blob, `${basename}-reel-9x16.png`);
    return {
      kind: 'png-poster', mime: 'image/png', bytes: blob?.size ?? 0, frames: 1,
      width: W, height: H, buildingWidthFrac: scene.buildingWidthFrac,
    };
  };

  const mime = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
    .find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m));
  if (!mime || typeof canvas.captureStream !== 'function') return poster();

  // Manual frame capture: each drawn frame is pushed explicitly, which
  // records reliably even where timed captureStream drops frames.
  const stream = canvas.captureStream(0);
  const track = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack | undefined;
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise<Blob>((res) => { rec.onstop = () => res(new Blob(chunks, { type: mime })); });
  rec.start(250);
  const t0 = performance.now();
  for (let f = 0; f <= TOTAL; f++) {
    drawFrame(ctx, reelFrames, f / TOTAL, title, pal);
    track?.requestFrame?.();
    onProgress?.(Math.round((f / TOTAL) * 100));
    const wait = Math.max(4, Math.round(t0 + (f + 1) * (1000 / FPS) - performance.now()));
    await new Promise((r) => setTimeout(r, wait));
  }
  rec.stop();
  const blob = await done;
  stream.getTracks().forEach((t) => t.stop());
  // Never hand over an empty/broken video: fall back to the poster.
  if (blob.size < 10000) return poster();
  download(blob, `${basename}-reel-9x16.${mime.includes('mp4') ? 'mp4' : 'webm'}`);
  return {
    kind: 'video', mime, bytes: blob.size, frames: TOTAL,
    width: W, height: H, buildingWidthFrac: scene.buildingWidthFrac,
  };
}
