/**
 * Procedural Offscreen <canvas> Seamless Texture Baker for 2D SVG <defs>
 *
 * Generates realistic architectural material tiles (irregular cleft stone veneer,
 * dark grey slate, rich warm teak wood grain, brushed charcoal ACP, board-formed
 * concrete, exterior stucco, cold-press watercolor paper, soft daylight sky,
 * vertical teak slats, exposed brick, terracotta breeze blocks, and concrete stipple)
 * once in memory as base64 PNG data URLs.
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
  teakVerticalSlats: string;
  exposedBrick: string;
  terracottaBreeze: string;
  concreteStipple: string;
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
    const v = rnd() > 0.5 ? 250 : 32;
    ctx.fillStyle = `rgba(${v},${v},${v},${(alpha * (0.4 + rnd() * 0.6)).toFixed(3)})`;
    ctx.fillRect(rnd() * w, rnd() * h, 0.9 + rnd() * 1.2, 0.9 + rnd() * 1.2);
  }
}

/** 1. Irregular Hand-Selected Ashlar Stone Veneer (warm grey/taupe, sunlit bevels, thin mortar) */
function bakeStoneVeneer(): string {
  const pair = makeCanvas(256, 256);
  if (!pair) return '';
  const { canvas, ctx } = pair;
  const rnd = mulberry32(1017);

  // Clean recessed mortar bed matching bright daylight 3D stone joints (darkened for crispness)
  ctx.fillStyle = '#7A7369';
  ctx.fillRect(0, 0, 256, 256);

  const rowHeights = [22, 30, 18, 34, 24, 32, 20, 28, 22, 26]; // sums to 256
  const palette = [
    [218, 213, 203],
    [200, 194, 184],
    [226, 221, 212],
    [186, 180, 170],
    [208, 202, 192],
    [176, 170, 160],
  ];

  let y = 0;
  for (let r = 0; r < rowHeights.length; r++) {
    const rh = rowHeights[r];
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
      const jitter = Math.floor((rnd() - 0.5) * 12);
      const R = Math.min(244, Math.max(130, base[0] + jitter));
      const G = Math.min(240, Math.max(126, base[1] + jitter));
      const B = Math.min(232, Math.max(120, base[2] + jitter));

      const grad = ctx.createLinearGradient(cx, y, cx, y + rh);
      grad.addColorStop(0, `rgb(${Math.min(255, R + 10)},${Math.min(255, G + 10)},${Math.min(255, B + 8)})`);
      grad.addColorStop(0.55, `rgb(${R},${G},${B})`);
      grad.addColorStop(1, `rgb(${Math.max(85, R - 16)},${Math.max(80, G - 16)},${Math.max(74, B - 14)})`);

      ctx.fillStyle = grad;
      ctx.fillRect(cx + 0.85, y + 0.85, Math.max(2, bw - 1.7), Math.max(2, rh - 1.7));

      // Split-face cleft veins inside stone block
      ctx.strokeStyle = `rgba(74,68,60,${(0.11 + rnd() * 0.12).toFixed(2)})`;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      const vy = y + rh * (0.32 + rnd() * 0.36);
      ctx.moveTo(cx + 3, vy);
      ctx.quadraticCurveTo(cx + bw * 0.5, vy + (rnd() - 0.5) * 5, cx + bw - 3, vy + (rnd() - 0.5) * 2.5);
      ctx.stroke();

      // Sunlit top bevel highlight + crisp bottom undercut (increased contrast)
      ctx.fillStyle = 'rgba(255,253,247,0.5)';
      ctx.fillRect(cx + 0.85, y + 0.85, Math.max(2, bw - 1.7), 1.1);
      ctx.fillStyle = 'rgba(42,38,32,0.35)';
      ctx.fillRect(cx + 0.85, y + rh - 2.0, Math.max(2, bw - 1.7), 1.2);

      cx += bw;
    }
    y += rh;
  }

  addMicroGrain(ctx, 256, 256, rnd, 2200, 0.065);
  return canvas.toDataURL('image/png');
}

/** 2. Dark Grey Architectural Slate / Dry-Stack Cladding */
function bakeSlateStone(): string {
  const pair = makeCanvas(256, 192);
  if (!pair) return '';
  const { canvas, ctx } = pair;
  const rnd = mulberry32(2029);

  ctx.fillStyle = '#383C41';
  ctx.fillRect(0, 0, 256, 192);

  const rh = 16;
  for (let row = 0; row < 12; row++) {
    const y = row * rh;
    let x = 0;
    while (x < 256) {
      const rem = 256 - x;
      const bw = rem < 54 ? rem : Math.min(rem - 24, 32 + Math.floor(rnd() * 64));
      const v = 96 + Math.floor(rnd() * 34);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(x + 0.7, y + 0.7, Math.max(2, bw - 1.4), rh - 1.4);
      ctx.strokeStyle = `rgba(40,44,50,${(0.14 + rnd() * 0.14).toFixed(2)})`;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      const sy = y + rh * (0.35 + rnd() * 0.3);
      ctx.moveTo(x + 2, sy);
      ctx.lineTo(x + bw - 2, sy + (rnd() - 0.5) * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(x + 0.7, y + 0.7, Math.max(2, bw - 1.4), 1.0);
      ctx.fillStyle = 'rgba(18,20,24,0.34)';
      ctx.fillRect(x + 0.7, y + rh - 1.8, Math.max(2, bw - 1.4), 1.1);
      x += bw;
    }
  }
  addMicroGrain(ctx, 256, 192, rnd, 1600, 0.07);
  return canvas.toDataURL('image/png');
}

/** 3. Rich Warm Teak Horizontal Planks with Seamless Organic Wood Grain */
function bakeTeakWood(): string {
  const pair = makeCanvas(256, 128);
  if (!pair) return '';
  const { canvas, ctx } = pair;
  const rnd = mulberry32(3041);

  const plankCount = 8;
  const ph = 128 / plankCount;
  const hues = [
    [176, 126, 80],
    [160, 112, 69],
    [184, 135, 89],
    [152, 104, 64],
    [170, 122, 78],
    [164, 115, 72],
  ];

  for (let i = 0; i < plankCount; i++) {
    const y = i * ph;
    const c = hues[i % hues.length];
    const grad = ctx.createLinearGradient(0, y, 0, y + ph);
    grad.addColorStop(0, `rgb(${c[0] + 8},${c[1] + 6},${c[2] + 5})`);
    grad.addColorStop(0.5, `rgb(${c[0]},${c[1]},${c[2]})`);
    grad.addColorStop(1, `rgb(${c[0] - 12},${c[1] - 9},${c[2] - 7})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, 256, ph);

    // Seamless periodic longitudinal wood grain fibers
    for (let g = 0; g < 8; g++) {
      const gy = y + 1.8 + rnd() * (ph - 3.6);
      const isDark = g % 3 !== 0;
      const cyc = 1 + Math.floor(rnd() * 3);
      const phs = rnd() * Math.PI * 2;
      const amp = 0.5 + rnd() * 1.1;
      ctx.strokeStyle = isDark
        ? `rgba(50,25,10,${(0.18 + rnd() * 0.18).toFixed(2)})`
        : `rgba(245,214,174,${(0.15 + rnd() * 0.15).toFixed(2)})`;
      ctx.lineWidth = 0.55 + rnd() * 0.55;
      ctx.beginPath();
      for (let gx = 0; gx <= 256; gx += 8) {
        const yy = gy + Math.sin((gx / 256) * Math.PI * 2 * cyc + phs) * amp;
        if (gx === 0) ctx.moveTo(gx, yy);
        else ctx.lineTo(gx, yy);
      }
      ctx.stroke();
    }

    // Subtle wrap-safe cathedral arch
    const ax = rnd() * 256;
    const ay = y + ph * (0.35 + rnd() * 0.3);
    ctx.strokeStyle = 'rgba(64,37,15,0.18)';
    ctx.lineWidth = 0.65;
    for (const dx of [-256, 0, 256]) {
      for (const r of [6, 11]) {
        ctx.beginPath();
        ctx.ellipse(ax + dx, ay, r * 2.2, r * 0.28, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Fine crisp V-groove plank shadow + upper highlight (darkened for crispness)
    ctx.fillStyle = 'rgba(40,20,10,0.85)';
    ctx.fillRect(0, y + ph - 0.95, 256, 0.95);
    ctx.fillStyle = 'rgba(252,228,196,0.35)';
    ctx.fillRect(0, y + 0.7, 256, 0.75);

    // Subtle staggered butt joint
    const jx = Math.floor(((i * 79 + 37) % 210) + 20);
    ctx.fillStyle = 'rgba(62,36,16,0.45)';
    ctx.fillRect(jx, y, 0.9, ph);
  }

  addMicroGrain(ctx, 256, 128, rnd, 850, 0.045);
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

  // Thin shadow-gap express seams
  ctx.fillStyle = '#222529';
  ctx.fillRect(0, 83.2, 192, 1.5);
  ctx.fillRect(95.2, 0, 1.5, 168);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, 84.7, 192, 0.7);
  ctx.fillRect(96.7, 0, 0.7, 168);

  addMicroGrain(ctx, 192, 168, rnd, 700, 0.04);
  return canvas.toDataURL('image/png');
}

/** 5. Board-Formed Architectural Cast Concrete (seamless wrap blotches) */
function bakeConcrete(): string {
  const w = 192;
  const h = 144;
  const pair = makeCanvas(w, h);
  if (!pair) return '';
  const { canvas, ctx } = pair;
  const rnd = mulberry32(5077);

  ctx.fillStyle = '#DFDBD2';
  ctx.fillRect(0, 0, w, h);

  // Wrap-safe cloudy aggregate mottling
  for (let i = 0; i < 36; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = 10 + rnd() * 28;
    const dark = rnd() > 0.45;
    for (const dx of [-w, 0, w]) {
      for (const dy of [-h, 0, h]) {
        if (x + dx < -r || x + dx > w + r || y + dy < -r || y + dy > h + r) continue;
        const grad = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        grad.addColorStop(0, dark ? 'rgba(110,104,95,0.085)' : 'rgba(255,254,250,0.13)');
        grad.addColorStop(1, 'rgba(110,104,95,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Subtle formwork seams + form-tie pinholes
  ctx.fillStyle = 'rgba(115,109,99,0.20)';
  ctx.fillRect(0, 72, w, 0.9);
  ctx.fillRect(96, 0, 0.9, h);
  for (const [px, py] of [
    [16, 16],
    [80, 16],
    [112, 88],
    [176, 88],
  ]) {
    ctx.fillStyle = 'rgba(90,84,76,0.38)';
    ctx.beginPath();
    ctx.arc(px, py, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  addMicroGrain(ctx, w, h, rnd, 1400, 0.055);
  return canvas.toDataURL('image/png');
}

/** 6. Fine Warm Exterior Stucco Plaster (seamless wrap mottling) */
function bakeStucco(): string {
  const s = 160;
  const pair = makeCanvas(s, s);
  if (!pair) return '';
  const { canvas, ctx } = pair;
  const rnd = mulberry32(6091);

  ctx.fillStyle = '#F4F1EA';
  ctx.fillRect(0, 0, s, s);

  for (let i = 0; i < 24; i++) {
    const x = rnd() * s;
    const y = rnd() * s;
    const r = 12 + rnd() * 26;
    for (const dx of [-s, 0, s]) {
      for (const dy of [-s, 0, s]) {
        if (x + dx < -r || x + dx > s + r || y + dy < -r || y + dy > s + r) continue;
        const grad = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        grad.addColorStop(0, 'rgba(160,152,138,0.045)');
        grad.addColorStop(1, 'rgba(160,152,138,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  addMicroGrain(ctx, s, s, rnd, 1800, 0.045);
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

/** 8. Soft Photoreal Daylight Sky with Wispy Clouds */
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

/** 9. Vertical Fluted Teak/WPC Cladding Slats */
function bakeTeakVerticalSlats(): string {
  const pair = makeCanvas(256, 128);
  if (!pair) return '';
  const { canvas, ctx } = pair;
  const rnd = mulberry32(9123);

  const slatWidth = 16;
  const slatCount = 256 / slatWidth;
  const baseColor = [168, 118, 74];

  for (let i = 0; i < slatCount; i++) {
    const x = i * slatWidth;
    const jitter = Math.floor((rnd() - 0.5) * 16);
    const r = Math.min(255, Math.max(0, baseColor[0] + jitter));
    const g = Math.min(255, Math.max(0, baseColor[1] + jitter));
    const b = Math.min(255, Math.max(0, baseColor[2] + jitter));

    // Base slat color
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(x, 0, slatWidth, 128);

    // Vertical wood grain
    for (let v = 0; v < 4; v++) {
      const vx = x + 2 + rnd() * (slatWidth - 4);
      ctx.strokeStyle = rnd() > 0.5 
        ? `rgba(50,25,10,${(0.1 + rnd() * 0.15).toFixed(2)})`
        : `rgba(255,220,180,${(0.1 + rnd() * 0.1).toFixed(2)})`;
      ctx.lineWidth = 0.5 + rnd() * 0.5;
      ctx.beginPath();
      ctx.moveTo(vx, 0);
      ctx.lineTo(vx + (rnd() - 0.5) * 2, 128);
      ctx.stroke();
    }

    // Left chamfer highlight
    ctx.fillStyle = 'rgba(255,235,200,0.35)';
    ctx.fillRect(x, 0, 1.5, 128);

    // Right recessed shadow channel (1.2px)
    ctx.fillStyle = 'rgba(30,15,5,0.85)';
    ctx.fillRect(x + slatWidth - 1.5, 0, 1.5, 128);
  }

  addMicroGrain(ctx, 256, 128, rnd, 600, 0.04);
  return canvas.toDataURL('image/png');
}

/** 10. Exposed Architectural Terracotta Brickwork (Running Bond) */
function bakeExposedBrick(): string {
  const pair = makeCanvas(256, 256);
  if (!pair) return '';
  const { canvas, ctx } = pair;
  const rnd = mulberry32(10234);

  // Warm-grey lime mortar background
  ctx.fillStyle = '#B0A89F';
  ctx.fillRect(0, 0, 256, 256);

  const rowH = 16;
  const brickW = 48;
  const colors = [
    [180, 70, 50],
    [160, 60, 45],
    [190, 80, 55],
    [170, 65, 48]
  ];

  for (let y = 0; y < 256; y += rowH) {
    const offset = (y / rowH) % 2 === 0 ? 0 : -(brickW / 2);
    for (let x = offset; x < 256; x += brickW) {
      const base = colors[Math.floor(rnd() * colors.length)];
      const j = Math.floor((rnd() - 0.5) * 15);
      const r = Math.min(255, Math.max(0, base[0] + j));
      const g = Math.min(255, Math.max(0, base[1] + j));
      const b = Math.min(255, Math.max(0, base[2] + j));

      // Brick face
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x + 1.5, y + 1.5, brickW - 3, rowH - 3);

      // Kiln speckling
      for (let s = 0; s < 8; s++) {
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(0,0,0,0.15)' : 'rgba(255,255,255,0.15)';
        ctx.fillRect(x + 2 + rnd() * (brickW - 5), y + 2 + rnd() * (rowH - 5), 1, 1);
      }

      // Top edge highlight
      ctx.fillStyle = 'rgba(255,200,180,0.25)';
      ctx.fillRect(x + 1.5, y + 1.5, brickW - 3, 1);
      
      // Bottom shadow
      ctx.fillStyle = 'rgba(40,15,10,0.3)';
      ctx.fillRect(x + 1.5, y + rowH - 2.5, brickW - 3, 1);
    }
  }

  addMicroGrain(ctx, 256, 256, rnd, 1500, 0.05);
  return canvas.toDataURL('image/png');
}

/** 11. Terracotta Breeze-Block Jaali Grid */
function bakeTerracottaBreeze(): string {
  const pair = makeCanvas(256, 256);
  if (!pair) return '';
  const { canvas, ctx } = pair;
  const rnd = mulberry32(11345);

  ctx.fillStyle = '#C87A5B';
  ctx.fillRect(0, 0, 256, 256);

  const cellSize = 64;
  for (let y = 0; y < 256; y += cellSize) {
    for (let x = 0; x < 256; x += cellSize) {
      // Outer rim bevels
      ctx.fillStyle = 'rgba(255,220,200,0.25)';
      ctx.fillRect(x, y, cellSize, 2);
      ctx.fillStyle = 'rgba(60,20,10,0.3)';
      ctx.fillRect(x, y + cellSize - 2, cellSize, 2);
      ctx.fillRect(x + cellSize - 2, y, 2, cellSize);

      // Inner void
      const pad = 12;
      const vx = x + pad;
      const vy = y + pad;
      const vw = cellSize - pad * 2;
      
      // Deep shadowed central void
      ctx.fillStyle = '#2A1A15';
      ctx.fillRect(vx, vy, vw, vw);

      // Inner 3D return cheeks
      ctx.fillStyle = 'rgba(0,0,0,0.4)'; // Top inner shadow
      ctx.beginPath();
      ctx.moveTo(vx, vy); ctx.lineTo(vx + vw, vy); ctx.lineTo(vx + vw - 4, vy + 4); ctx.lineTo(vx + 4, vy + 4);
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.15)'; // Bottom inner highlight
      ctx.beginPath();
      ctx.moveTo(vx, vy + vw); ctx.lineTo(vx + vw, vy + vw); ctx.lineTo(vx + vw - 4, vy + vw - 4); ctx.lineTo(vx + 4, vy + vw - 4);
      ctx.fill();

      ctx.fillStyle = 'rgba(0,0,0,0.2)'; // Right inner shadow
      ctx.beginPath();
      ctx.moveTo(vx + vw, vy); ctx.lineTo(vx + vw, vy + vw); ctx.lineTo(vx + vw - 4, vy + vw - 4); ctx.lineTo(vx + vw - 4, vy + 4);
      ctx.fill();
    }
  }

  addMicroGrain(ctx, 256, 256, rnd, 1200, 0.06);
  return canvas.toDataURL('image/png');
}

/** 12. Fine Architectural Concrete Plaster (Stipple) */
function bakeConcreteStipple(): string {
  const pair = makeCanvas(256, 256);
  if (!pair) return '';
  const { canvas, ctx } = pair;
  const rnd = mulberry32(12456);

  ctx.fillStyle = '#E0DCD3';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle panel seam lines
  ctx.fillStyle = 'rgba(120,115,105,0.15)';
  ctx.fillRect(0, 127.5, 256, 1);
  ctx.fillRect(127.5, 0, 1, 256);

  // Form-tie dots
  ctx.fillStyle = 'rgba(100,95,85,0.25)';
  const dots = [[32, 32], [224, 32], [32, 224], [224, 224]];
  for (const [dx, dy] of dots) {
    ctx.beginPath();
    ctx.arc(dx, dy, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine aggregate stippling tailored for Architectural Ink
  for (let i = 0; i < 4000; i++) {
    const v = rnd() > 0.5 ? 255 : 40;
    ctx.fillStyle = `rgba(${v},${v},${v},${(0.03 + rnd() * 0.05).toFixed(3)})`;
    ctx.fillRect(rnd() * 256, rnd() * 256, 1, 1);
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
    teakVerticalSlats: bakeTeakVerticalSlats(),
    exposedBrick: bakeExposedBrick(),
    terracottaBreeze: bakeTerracottaBreeze(),
    concreteStipple: bakeConcreteStipple(),
  };
  return cachedTextures;
}
