/**
 * Procedural Offscreen <canvas> Seamless Texture Baker for 2D SVG <defs>
 *
 * Generates realistic architectural material tiles (irregular cleft stone veneer,
 * dark grey slate, rich warm teak wood grain, brushed charcoal ACP, board-formed
 * concrete, exterior stucco, cold-press watercolor paper, and soft daylight sky
 * with clouds) once in memory as base64 PNG data URLs.
 *
 * Embedded directly into SVG <pattern><image href="data:image/png;base64,..."/></pattern>
 * so live canvas dragging stays at 60 fps and PNG/SVG/A3 exports stay 100% identical
 * and offline-capable with zero external asset files.
 */

export interface Arch2dTextureSet {
  stoneVeneer: string;
  slateStone: string;
  teakWood: string;
  acpCharcoal: string;
  concrete: string;
  stucco: string;
  watercolorPaper: string;
  daylightSky: string;
}

let cachedTextures: Arch2dTextureSet | null = null;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(
  width: number,
  height: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return { canvas, ctx };
}

function addMicroGrain(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rnd: () => number,
  count: number,
  alpha: number
): void {
  for (let i = 0; i < count; i++) {
    const v = rnd() > 0.5 ? 250 : 28;
    ctx.fillStyle = `rgba(${v},${v},${v},${(alpha * (0.4 + rnd() * 0.6)).toFixed(3)})`;
    ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 1.4, 1 + rnd() * 1.4);
  }
}

/** 1. Irregular Hand-Selected Ashlar Stone Veneer (warm grey/taupe, sunlit bevels, dark mortar) */
function bakeStoneVeneer(): string {
  const pair = makeCanvas(256, 256);
  if (!pair) return '';
  const { canvas, ctx } = pair;
  const rnd = mulberry32(1017);

  // Recessed dark mortar bed
  ctx.fillStyle = '#5B554D';
  ctx.fillRect(0, 0, 256, 256);

  const rowHeights = [22, 30, 18, 34, 24, 32, 20, 28, 22, 26]; // sums to 256
  const palette = [
    [214, 209, 199],
    [194, 188, 177],
    [224, 219, 210],
    [178, 172, 161],
    [205, 199, 189],
    [166, 160, 150],
  ];

  let y = 0;
  for (let r = 0; r < rowHeights.length; r++) {
    const rh = rowHeights[r];
    // Partition 256px cleanly into 3–5 irregular stone widths
    let x = 0;
    const blocks: number[] = [];
    while (x < 256) {
      const rem = 256 - x;
      const bw = rem < 62 ? rem : Math.min(rem - 28, 34 + Math.floor(rnd() * 58));
      blocks.push(bw);
      x += bw;
    }

    let cx = 0;
    for (let b = 0; b < blocks.length; b++) {
      const bw = blocks[b];
      const base = palette[Math.floor(rnd() * palette.length)];
      const jitter = Math.floor((rnd() - 0.5) * 14);
      const R = Math.min(242, Math.max(120, base[0] + jitter));
      const G = Math.min(238, Math.max(116, base[1] + jitter));
      const B = Math.min(230, Math.max(110, base[2] + jitter));

      const grad = ctx.createLinearGradient(cx, y, cx, y + rh);
      grad.addColorStop(0, `rgb(${Math.min(255, R + 12)},${Math.min(255, G + 12)},${Math.min(255, B + 10)})`);
      grad.addColorStop(0.55, `rgb(${R},${G},${B})`);
      grad.addColorStop(1, `rgb(${Math.max(70, R - 20)},${Math.max(66, G - 20)},${Math.max(60, B - 18)})`);

      ctx.fillStyle = grad;
      ctx.fillRect(cx + 1, y + 1, Math.max(2, bw - 2), Math.max(2, rh - 2));

      // Split-face cleft veins inside stone block
      ctx.strokeStyle = `rgba(74,68,60,${(0.14 + rnd() * 0.14).toFixed(2)})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      const vy = y + rh * (0.32 + rnd() * 0.36);
      ctx.moveTo(cx + 3, vy);
      ctx.quadraticCurveTo(cx + bw * 0.5, vy + (rnd() - 0.5) * 6, cx + bw - 3, vy + (rnd() - 0.5) * 3);
      ctx.stroke();

      // Sunlit top bevel highlight
      ctx.fillStyle = 'rgba(255,253,247,0.42)';
      ctx.fillRect(cx + 1, y + 1, Math.max(2, bw - 2), 1.4);

      // Deep bottom undercut shadow
      ctx.fillStyle = 'rgba(42,38,32,0.34)';
      ctx.fillRect(cx + 1, y + rh - 2.4, Math.max(2, bw - 2), 1.6);

      cx += bw;
    }
    y += rh;
  }

  addMicroGrain(ctx, 256, 256, rnd, 2200, 0.08);
  return canvas.toDataURL('image/png');
}

/** 2. Dark Grey Architectural Slate / Dry-Stack Cladding (Ref 4-Side Sheet & Fachada) */
function bakeSlateStone(): string {
  const pair = makeCanvas(256, 192);
  if (!pair) return '';
  const { canvas, ctx } = pair;
  const rnd = mulberry32(2029);

  ctx.fillStyle = '#363A3F';
  ctx.fillRect(0, 0, 256, 192);

  const rh = 16;
  for (let row = 0; row < 12; row++) {
    const y = row * rh;
    let x = 0;
    while (x < 256) {
      const rem = 256 - x;
      const bw = rem < 54 ? rem : Math.min(rem - 24, 32 + Math.floor(rnd() * 64));
      const v = 92 + Math.floor(rnd() * 38);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(x + 0.8, y + 0.8, Math.max(2, bw - 1.6), rh - 1.6);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(x + 0.8, y + 0.8, Math.max(2, bw - 1.6), 1.2);
      ctx.fillStyle = 'rgba(18,20,24,0.38)';
      ctx.fillRect(x + 0.8, y + rh - 2, Math.max(2, bw - 1.6), 1.4);
      x += bw;
    }
  }
  addMicroGrain(ctx, 256, 192, rnd, 1600, 0.08);
  return canvas.toDataURL('image/png');
}

/** 3. Rich Warm Teak Horizontal Planks with Organic Cathedral Grain */
function bakeTeakWood(): string {
  const pair = makeCanvas(256, 128);
  if (!pair) return '';
  const { canvas, ctx } = pair;
  const rnd = mulberry32(3041);

  const plankCount = 8;
  const ph = 128 / plankCount;
  const hues = [
    [174, 124, 78],
    [156, 108, 66],
    [183, 134, 88],
    [146, 98, 59],
    [168, 120, 76],
    [162, 113, 70],
  ];

  for (let i = 0; i < plankCount; i++) {
    const y = i * ph;
    const c = hues[i % hues.length];
    const grad = ctx.createLinearGradient(0, y, 0, y + ph);
    grad.addColorStop(0, `rgb(${c[0] + 10},${c[1] + 8},${c[2] + 6})`);
    grad.addColorStop(0.5, `rgb(${c[0]},${c[1]},${c[2]})`);
    grad.addColorStop(1, `rgb(${c[0] - 16},${c[1] - 12},${c[2] - 10})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, 256, ph);

    // Organic longitudinal wood grain fibers
    for (let g = 0; g < 6; g++) {
      const gy = y + 2 + rnd() * (ph - 4);
      const isDark = g % 2 === 0;
      ctx.strokeStyle = isDark
        ? `rgba(68,39,17,${(0.14 + rnd() * 0.16).toFixed(2)})`
        : `rgba(242,208,166,${(0.12 + rnd() * 0.12).toFixed(2)})`;
      ctx.lineWidth = 0.65 + rnd() * 0.6;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      for (let gx = 32; gx <= 256; gx += 32) {
        ctx.lineTo(gx, gy + (rnd() - 0.5) * 1.8);
      }
      ctx.stroke();
    }

    // Crisp V-groove plank shadow + upper highlight
    ctx.fillStyle = 'rgba(54,31,14,0.72)';
    ctx.fillRect(0, y + ph - 1.2, 256, 1.2);
    ctx.fillStyle = 'rgba(252,226,192,0.28)';
    ctx.fillRect(0, y + 0.8, 256, 0.8);

    // Subtle staggered butt joint
    const jx = Math.floor(((i * 79 + 37) % 210) + 20);
    ctx.fillStyle = 'rgba(62,36,16,0.38)';
    ctx.fillRect(jx, y, 1, ph);
  }

  addMicroGrain(ctx, 256, 128, rnd, 900, 0.05);
  return canvas.toDataURL('image/png');
}

/** 4. Matte Brushed Dark Grey Charcoal ACP Panels */
function bakeAcpCharcoal(): string {
  const pair = makeCanvas(192, 168);
  if (!pair) return '';
  const { canvas, ctx } = pair;
  const rnd = mulberry32(4057);

  ctx.fillStyle = '#474B50';
  ctx.fillRect(0, 0, 192, 168);

  // Subtle tonal shift between adjacent cassettes
  ctx.fillStyle = 'rgba(255,255,255,0.035)';
  ctx.fillRect(0, 0, 96, 84);
  ctx.fillStyle = 'rgba(0,0,0,0.055)';
  ctx.fillRect(96, 84, 96, 84);

  // Fine horizontal brushed metallic grain
  for (let y = 0; y < 168; y += 2) {
    ctx.fillStyle =
      y % 4 === 0
        ? `rgba(255,255,255,${(0.015 + rnd() * 0.025).toFixed(3)})`
        : `rgba(15,17,20,${(0.025 + rnd() * 0.035).toFixed(3)})`;
    ctx.fillRect(0, y, 192, 1);
  }

  // Shadow-gap express seams
  ctx.fillStyle = '#222529';
  ctx.fillRect(0, 83, 192, 2);
  ctx.fillRect(95, 0, 2, 168);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, 85, 192, 0.8);
  ctx.fillRect(97, 0, 0.8, 168);

  addMicroGrain(ctx, 192, 168, rnd, 700, 0.04);
  return canvas.toDataURL('image/png');
}

/** 5. Board-Formed Architectural Cast Concrete */
function bakeConcrete(): string {
  const pair = makeCanvas(192, 144);
  if (!pair) return '';
  const { canvas, ctx } = pair;
  const rnd = mulberry32(5077);

  ctx.fillStyle = '#DDD9D0';
  ctx.fillRect(0, 0, 192, 144);

  // Soft cloudy aggregate mottling
  for (let i = 0; i < 36; i++) {
    const x = rnd() * 192;
    const y = rnd() * 144;
    const r = 10 + rnd() * 28;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    const dark = rnd() > 0.45;
    grad.addColorStop(0, dark ? 'rgba(110,104,95,0.09)' : 'rgba(255,254,250,0.14)');
    grad.addColorStop(1, 'rgba(110,104,95,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle formwork seams + form-tie pinholes
  ctx.fillStyle = 'rgba(115,109,99,0.22)';
  ctx.fillRect(0, 72, 192, 1);
  ctx.fillRect(96, 0, 1, 144);
  for (const [px, py] of [
    [16, 16],
    [80, 16],
    [112, 88],
    [176, 88],
  ]) {
    ctx.fillStyle = 'rgba(90,84,76,0.42)';
    ctx.beginPath();
    ctx.arc(px, py, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  addMicroGrain(ctx, 192, 144, rnd, 1400, 0.06);
  return canvas.toDataURL('image/png');
}

/** 6. Fine Warm Exterior Stucco Plaster */
function bakeStucco(): string {
  const pair = makeCanvas(160, 160);
  if (!pair) return '';
  const { canvas, ctx } = pair;
  const rnd = mulberry32(6091);

  ctx.fillStyle = '#F2EFE8';
  ctx.fillRect(0, 0, 160, 160);

  for (let i = 0; i < 24; i++) {
    const x = rnd() * 160;
    const y = rnd() * 160;
    const r = 12 + rnd() * 26;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(160,152,138,0.05)');
    grad.addColorStop(1, 'rgba(160,152,138,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  addMicroGrain(ctx, 160, 160, rnd, 1800, 0.05);
  return canvas.toDataURL('image/png');
}

/** 7. Cold-Pressed Watercolor / Archival Paper Grain */
function bakeWatercolorPaper(): string {
  const pair = makeCanvas(192, 192);
  if (!pair) return '';
  const { canvas, ctx } = pair;
  const rnd = mulberry32(7103);

  ctx.fillStyle = '#F5F2EA';
  ctx.fillRect(0, 0, 192, 192);

  // Subtle woven fiber tooth
  for (let y = 0; y < 192; y += 3) {
    ctx.fillStyle = `rgba(182,174,158,${(0.03 + rnd() * 0.04).toFixed(3)})`;
    ctx.fillRect(0, y, 192, 1);
  }
  for (let x = 0; x < 192; x += 3) {
    ctx.fillStyle = `rgba(182,174,158,${(0.025 + rnd() * 0.035).toFixed(3)})`;
    ctx.fillRect(x, 0, 1, 192);
  }
  addMicroGrain(ctx, 192, 192, rnd, 2600, 0.065);
  return canvas.toDataURL('image/png');
}

/** 8. Soft Photoreal Daylight Sky with Wispy Clouds (for Photoreal Daylight 2D mode) */
function bakeDaylightSky(): string {
  const pair = makeCanvas(512, 280);
  if (!pair) return '';
  const { canvas, ctx } = pair;
  const rnd = mulberry32(8117);

  const sky = ctx.createLinearGradient(0, 0, 0, 280);
  sky.addColorStop(0, '#78ACE2');
  sky.addColorStop(0.42, '#A7CBEF');
  sky.addColorStop(0.76, '#D6E8F8');
  sky.addColorStop(1, '#F1F6FA');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 512, 280);

  // Soft layered sunlit clouds
  const cloudBands = [
    { cx: 110, cy: 76, rx: 115, ry: 22, a: 0.42 },
    { cx: 330, cy: 62, rx: 145, ry: 26, a: 0.36 },
    { cx: 215, cy: 124, rx: 165, ry: 24, a: 0.48 },
    { cx: 430, cy: 112, rx: 120, ry: 22, a: 0.38 },
    { cx: 70, cy: 156, rx: 130, ry: 20, a: 0.44 },
    { cx: 360, cy: 168, rx: 155, ry: 22, a: 0.46 },
  ];
  for (const c of cloudBands) {
    for (let k = 0; k < 5; k++) {
      const ox = c.cx + (rnd() - 0.5) * c.rx * 0.9;
      const oy = c.cy + (rnd() - 0.5) * c.ry * 0.8;
      const rad = c.ry * (1.2 + rnd() * 1.1);
      const g = ctx.createRadialGradient(ox, oy, 0, ox, oy, rad * 2.2);
      g.addColorStop(0, `rgba(255,255,255,${c.a})`);
      g.addColorStop(0.55, `rgba(255,255,255,${(c.a * 0.45).toFixed(2)})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.save();
      ctx.scale(2.1, 0.72);
      ctx.beginPath();
      ctx.arc(ox / 2.1, oy / 0.72, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  return canvas.toDataURL('image/png');
}

/**
 * Returns the cached procedural 2D texture set (baked once per browser session).
 */
export function getArch2dTextures(): Arch2dTextureSet {
  if (cachedTextures) return cachedTextures;
  cachedTextures = {
    stoneVeneer: bakeStoneVeneer(),
    slateStone: bakeSlateStone(),
    teakWood: bakeTeakWood(),
    acpCharcoal: bakeAcpCharcoal(),
    concrete: bakeConcrete(),
    stucco: bakeStucco(),
    watercolorPaper: bakeWatercolorPaper(),
    daylightSky: bakeDaylightSky(),
  };
  return cachedTextures;
}
