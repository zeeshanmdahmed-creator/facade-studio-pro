/**
 * Generates a standards-compliant AutoCAD R12 (AC1009) DXF file of the front elevation
 * drawn at true 1:1 architectural scale in inches (X = left to right, Y = ground level up).
 *
 * Layers (Stage 11 — exactly four, classified from the element schema):
 * - WALL: Ground datum + hatch, plinth, floor walls, 6" RCC slab bands,
 *   parapet walls and parapet architectural detailing
 * - OPENINGS: Windows, doors, balconies, and arches (schema categories
 *   windows / doors / balconies, with styles & mirror state)
 * - ELEMENTS: Every other schema category — projections, fins, louvers,
 *   jaali, columns, cladding, roof elements, gates, extras
 * - TEXT: Floor labels, BOQ mark labels (W1, D1...), custom element
 *   labels, dimension chains/datum levels, drawing sheet title note
 */

import {
  ElevationModel,
  ParapetStyle,
  formatDatumLevel,
  formatFeetToFeetInches,
  formatInches,
} from './elevation';
import { ELEMENT_MARK_PREFIX } from './boq';
import { getElementSchema } from './elementSchema';
import {
  DEFAULT_BALCONY_RAILING_STYLE,
  DEFAULT_WINDOW_BORDER_STYLE,
  FacadeElement,
  clampDivisions,
  getStyleDefinition,
} from './elements';

interface DxfLayerDef {
  name: string;
  color: number; // AutoCAD ACI colour index
  linetype: 'CONTINUOUS' | 'DASHED';
}

export const DXF_LAYER_NAMES = ['WALL', 'OPENINGS', 'ELEMENTS', 'TEXT'] as const;
export type DxfLayerName = (typeof DXF_LAYER_NAMES)[number];

const DXF_LAYERS: readonly DxfLayerDef[] = [
  { name: 'WALL', color: 7, linetype: 'CONTINUOUS' },
  { name: 'OPENINGS', color: 5, linetype: 'CONTINUOUS' },
  { name: 'ELEMENTS', color: 3, linetype: 'CONTINUOUS' },
  { name: 'TEXT', color: 7, linetype: 'CONTINUOUS' },
];

/**
 * DXF layer for an element, classified from the shared element schema
 * category — the same schema the vector PDF sheets draw from.
 */
export function dxfLayerForElement(el: FacadeElement): DxfLayerName {
  const { category } = getElementSchema(el);
  return category === 'windows' || category === 'doors' || category === 'balconies'
    ? 'OPENINGS'
    : 'ELEMENTS';
}

const VALID_DXF_LAYERS = new Set<string>(DXF_LAYER_NAMES);
function normalizeDxfLayer(layer: string): DxfLayerName {
  return VALID_DXF_LAYERS.has(layer) ? (layer as DxfLayerName) : 'ELEMENTS';
}

class DxfBuilder {
  private readonly entities: string[] = [];
  private minX = Infinity;
  private minY = Infinity;
  private maxX = -Infinity;
  private maxY = -Infinity;

  private fmt(n: number): string {
    const clean = Math.abs(n) < 1e-6 ? 0 : n;
    return Number(clean.toFixed(4)).toString();
  }

  private sanitizeText(text: string): string {
    return text
      .replace(/×/g, 'x')
      .replace(/·/g, '-')
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/[^\x20-\x7E]/g, '');
  }

  private track(x: number, y: number): void {
    if (x < this.minX) this.minX = x;
    if (x > this.maxX) this.maxX = x;
    if (y < this.minY) this.minY = y;
    if (y > this.maxY) this.maxY = y;
  }

  line(
    layer: string,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    linetype?: 'CONTINUOUS' | 'DASHED'
  ): void {
    this.track(x1, y1);
    this.track(x2, y2);
    const parts = [
      '0',
      'LINE',
      '8',
      normalizeDxfLayer(layer),
      ...(linetype ? ['6', linetype] : []),
      '10',
      this.fmt(x1),
      '20',
      this.fmt(y1),
      '30',
      '0',
      '11',
      this.fmt(x2),
      '21',
      this.fmt(y2),
      '31',
      '0',
    ];
    this.entities.push(parts.join('\r\n'));
  }

  rect(
    layer: string,
    x: number,
    y: number,
    w: number,
    h: number,
    linetype?: 'CONTINUOUS' | 'DASHED'
  ): void {
    if (w <= 0 || h <= 0) return;
    this.line(layer, x, y, x + w, y, linetype);
    this.line(layer, x + w, y, x + w, y + h, linetype);
    this.line(layer, x + w, y + h, x, y + h, linetype);
    this.line(layer, x, y + h, x, y, linetype);
  }

  circle(layer: string, cx: number, cy: number, r: number): void {
    if (r <= 0) return;
    this.track(cx - r, cy - r);
    this.track(cx + r, cy + r);
    const parts = [
      '0',
      'CIRCLE',
      '8',
      normalizeDxfLayer(layer),
      '10',
      this.fmt(cx),
      '20',
      this.fmt(cy),
      '30',
      '0',
      '40',
      this.fmt(r),
    ];
    this.entities.push(parts.join('\r\n'));
  }

  arc(
    layer: string,
    cx: number,
    cy: number,
    r: number,
    startAngleDeg: number,
    endAngleDeg: number
  ): void {
    if (r <= 0) return;
    this.track(cx - r, cy - r);
    this.track(cx + r, cy + r);
    const parts = [
      '0',
      'ARC',
      '8',
      normalizeDxfLayer(layer),
      '10',
      this.fmt(cx),
      '20',
      this.fmt(cy),
      '30',
      '0',
      '40',
      this.fmt(r),
      '50',
      this.fmt(startAngleDeg),
      '51',
      this.fmt(endAngleDeg),
    ];
    this.entities.push(parts.join('\r\n'));
  }

  ellipticalArc(layer: string, cx: number, cy: number, rx: number, ry: number, startAngleDeg = 0, endAngleDeg = 180, segments = 24): void {
    if (rx <= 0 || ry <= 0) return;
    if (Math.abs(rx - ry) < 0.05) { this.arc(layer, cx, cy, rx, startAngleDeg, endAngleDeg); return; }
    const startRad = (startAngleDeg * Math.PI) / 180;
    const endRad = (endAngleDeg * Math.PI) / 180;
    let prevX = cx + Math.cos(startRad) * rx;
    let prevY = cy + Math.sin(startRad) * ry;
    for (let i = 1; i <= segments; i++) {
      const a = startRad + ((endRad - startRad) * i) / segments;
      const nx = cx + Math.cos(a) * rx;
      const ny = cy + Math.sin(a) * ry;
      this.line(layer, prevX, prevY, nx, ny);
      prevX = nx; prevY = ny;
    }
  }

  /**
   * Adds DXF TEXT entity.
   * alignH: 0 = left, 1 = center, 2 = right
   * alignV: 0 = baseline, 2 = middle
   */
  text(
    layer: string,
    x: number,
    y: number,
    height: number,
    content: string,
    alignH: 0 | 1 | 2 = 0,
    alignV: 0 | 2 = 0
  ): void {
    const clean = this.sanitizeText(content);
    if (!clean) return;
    this.track(x, y);
    this.track(x, y + height);

    const parts = [
      '0',
      'TEXT',
      '8',
      normalizeDxfLayer(layer),
      '10',
      this.fmt(x),
      '20',
      this.fmt(y),
      '30',
      '0',
      '40',
      this.fmt(height),
      '1',
      clean,
    ];

    if (alignH !== 0 || alignV !== 0) {
      parts.push(
        '72',
        String(alignH),
        '73',
        String(alignV),
        '11',
        this.fmt(x),
        '21',
        this.fmt(y),
        '31',
        '0'
      );
    }

    this.entities.push(parts.join('\r\n'));
  }

  /** Draws a 45-degree architectural dimension tick centered at (x, y). */
  archTick(layer: string, x: number, y: number, halfSize = 4): void {
    this.line(layer, x - halfSize, y - halfSize, x + halfSize, y + halfSize);
  }

  build(): string {
    const extMinX = Number.isFinite(this.minX) ? this.minX - 24 : -120;
    const extMinY = Number.isFinite(this.minY) ? this.minY - 24 : -60;
    const extMaxX = Number.isFinite(this.maxX) ? this.maxX + 24 : 480;
    const extMaxY = Number.isFinite(this.maxY) ? this.maxY + 24 : 480;

    const lines: string[] = [
      // HEADER
      '0',
      'SECTION',
      '2',
      'HEADER',
      '9',
      '$ACADVER',
      '1',
      'AC1009',
      '9',
      '$INSUNITS',
      '70',
      '1',
      '9',
      '$LUNITS',
      '70',
      '4',
      '9',
      '$LUPREC',
      '70',
      '4',
      '9',
      '$MEASUREMENT',
      '70',
      '0',
      '9',
      '$EXTMIN',
      '10',
      this.fmt(extMinX),
      '20',
      this.fmt(extMinY),
      '30',
      '0',
      '9',
      '$EXTMAX',
      '10',
      this.fmt(extMaxX),
      '20',
      this.fmt(extMaxY),
      '30',
      '0',
      '0',
      'ENDSEC',

      // TABLES (LTYPE + LAYER)
      '0',
      'SECTION',
      '2',
      'TABLES',
      '0',
      'TABLE',
      '2',
      'LTYPE',
      '70',
      '2',
      '0',
      'LTYPE',
      '2',
      'CONTINUOUS',
      '70',
      '0',
      '3',
      'Solid line',
      '72',
      '65',
      '73',
      '0',
      '40',
      '0.0',
      '0',
      'LTYPE',
      '2',
      'DASHED',
      '70',
      '0',
      '3',
      'Dashed __ __ __',
      '72',
      '65',
      '73',
      '2',
      '40',
      '9.0',
      '49',
      '6.0',
      '49',
      '-3.0',
      '0',
      'ENDTAB',

      '0',
      'TABLE',
      '2',
      'LAYER',
      '70',
      String(DXF_LAYERS.length),
    ];

    for (const layer of DXF_LAYERS) {
      lines.push(
        '0',
        'LAYER',
        '2',
        layer.name,
        '70',
        '0',
        '62',
        String(layer.color),
        '6',
        layer.linetype
      );
    }

    lines.push('0', 'ENDTAB', '0', 'ENDSEC');

    // ENTITIES
    lines.push('0', 'SECTION', '2', 'ENTITIES');
    if (this.entities.length > 0) {
      lines.push(...this.entities);
    }
    lines.push('0', 'ENDSEC', '0', 'EOF', '');

    return lines.join('\r\n');
  }
}

function drawParapetToDxf(
  dxfIn: DxfBuilder,
  plotW: number,
  terraceY: number,
  parapetTopY: number,
  parapetStyle: ParapetStyle,
  parapetLeftX = 0
): void {
  const dxf = {
    rect: (layer: string, x: number, y: number, w: number, h: number) => dxfIn.rect(layer, x + parapetLeftX, y, w, h),
    line: (layer: string, x1: number, y1: number, x2: number, y2: number) => dxfIn.line(layer, x1 + parapetLeftX, y1, x2 + parapetLeftX, y2),
  };
  const parapetH = parapetTopY - terraceY;
  const copingH = Math.min(4, parapetH * 0.14);

  if (parapetStyle === 'roof-railing-parapet') {
    const railingH = parapetH * 0.48;
    const midCopingH = Math.max(3, parapetH * 0.11);
    const dwarfH = Math.max(4, parapetH - railingH - midCopingH);
    const copingY = terraceY + dwarfH;
    const handrailH = Math.max(2.4, railingH * 0.14);
    const botRailY = copingY + midCopingH + railingH * 0.16;
    // Lower masonry dwarf parapet wall + mid coping sill
    dxf.rect('WALL', 0, terraceY, plotW, dwarfH);
    dxf.rect('WALL', -2, copingY, plotW + 4, midCopingH);
    // Upper MS handrail & lower runner bar
    dxf.rect('WALL', 0, parapetTopY - handrailH, plotW, handrailH);
    dxf.line('WALL', 0, botRailY, plotW, botRailY);
    // Vertical MS stanchion posts & infill balusters
    const postCount = Math.max(3, Math.min(12, Math.round(plotW / 40) + 1));
    const postXs: number[] = [];
    for (let i = 0; i < postCount; i++) {
      const px = 2 + ((plotW - 4) * i) / (postCount - 1);
      postXs.push(px);
      dxf.line('WALL', px, copingY + midCopingH, px, parapetTopY - handrailH);
    }
    for (let i = 0; i < postXs.length - 1; i++) {
      const x1 = postXs[i];
      const x2 = postXs[i + 1];
      for (let b = 1; b <= 4; b++) {
        const bx = x1 + ((x2 - x1) * b) / 5;
        dxf.line('WALL', bx, botRailY, bx, parapetTopY - handrailH);
      }
    }
    return;
  }

  // Main parapet wall outline
  dxf.rect('WALL', 0, terraceY, plotW, parapetH);

  // Coping cap line near top
  dxf.line('WALL', -2, parapetTopY, plotW + 2, parapetTopY);
  dxf.line('WALL', -2, parapetTopY - copingH, plotW + 2, parapetTopY - copingH);
  dxf.line('WALL', -2, parapetTopY, -2, parapetTopY - copingH);
  dxf.line('WALL', plotW + 2, parapetTopY, plotW + 2, parapetTopY - copingH);

  if (parapetStyle.startsWith('parapet-design-')) {
    // Designs 01-07: wings 72%, piers 88%, central panel 33%-67% (2D=3D).
    const wingTop = terraceY + parapetH * 0.72;
    const pierTop = terraceY + parapetH * 0.88;
    const pierW = plotW * 0.085;
    dxf.line('WALL', 0, wingTop, plotW * 0.33, wingTop);
    dxf.line('WALL', plotW * 0.67, wingTop, plotW, wingTop);
    dxf.rect('WALL', 0, terraceY, pierW, pierTop - terraceY);
    dxf.rect('WALL', plotW - pierW, terraceY, pierW, pierTop - terraceY);
    dxf.rect('WALL', plotW * 0.33, terraceY, plotW * 0.34, parapetH);
    dxf.rect('WALL', plotW * 0.364, terraceY + parapetH * 0.12, plotW * 0.272, parapetH * 0.72);
  } else   if (parapetStyle === 'layered-cornice') {
    const step1Y = parapetTopY - copingH - 4;
    const step2Y = parapetTopY - copingH - 9;
    dxf.line('WALL', -4, step1Y, plotW + 4, step1Y);
    dxf.line('WALL', -4, parapetTopY - copingH, -4, step1Y);
    dxf.line('WALL', plotW + 4, parapetTopY - copingH, plotW + 4, step1Y);
    dxf.line('WALL', -1.5, step2Y, plotW + 1.5, step2Y);
  } else if (parapetStyle === 'decorative') {
    const inset = 6;
    const panelBottom = terraceY + 5;
    const panelTop = parapetTopY - copingH - 5;
    if (panelTop > panelBottom + 4 && plotW > 36) {
      const panelCount = Math.max(2, Math.min(8, Math.round(plotW / 72)));
      const gap = 8;
      const totalGaps = gap * (panelCount - 1) + inset * 2;
      const panelW = (plotW - totalGaps) / panelCount;
      if (panelW >= 12) {
        for (let i = 0; i < panelCount; i++) {
          const px = inset + i * (panelW + gap);
          dxf.rect('WALL', px, panelBottom, panelW, panelTop - panelBottom);
        }
      }
    }
  } else if (parapetStyle === 'horizontal-bands') {
    const bandCount = 3;
    const usableH = parapetH - copingH - 6;
    for (let i = 1; i <= bandCount; i++) {
      const by = terraceY + (usableH * i) / (bandCount + 1);
      dxf.line('WALL', 0, by, plotW, by);
    }
  } else if (parapetStyle === 'three-block') {
    const innerH = Math.max(4, parapetH - copingH);
    const blockSize = Math.max(4, Math.min(innerH * 0.64, plotW * 0.12));
    const blockY = terraceY + (innerH - blockSize) / 2;
    const blockPositions = [0.22, 0.5, 0.78];
    for (const ratio of blockPositions) {
      const bx = plotW * ratio - blockSize / 2;
      dxf.rect('WALL', bx, blockY, blockSize, blockSize);
    }
  } else if (parapetStyle === 'cutout') {
    const innerH = Math.max(4, parapetH - copingH);
    const sqSize = Math.max(4, Math.min(innerH * 0.5, 14));
    const sidePad = Math.max(sqSize * 0.9, 14);
    const usableW = Math.max(sqSize, plotW - sidePad * 2);
    const targetPitch = Math.max(sqSize * 2.1, 28);
    const count = Math.max(
      3,
      Math.min(24, Math.floor((usableW + (targetPitch - sqSize)) / targetPitch))
    );
    const gap = count > 1 ? (usableW - count * sqSize) / (count - 1) : 0;
    const cutY = terraceY + (innerH - sqSize) / 2;
    for (let i = 0; i < count; i++) {
      const cutX =
        count === 1 ? (plotW - sqSize) / 2 : sidePad + i * (sqSize + gap);
      dxf.rect('WALL', cutX, cutY, sqSize, sqSize);
    }
  } else if (parapetStyle === 'ms-louvered-parapet') {
    const baseH = Math.min(2.5, parapetH * 0.11);
    const postW = Math.min(2.8, plotW * 0.03);
    const innerH = Math.max(4, parapetH - copingH - baseH);
    const bays = Math.max(2, Math.min(10, Math.round(plotW / 48)));
    const bayW = Math.max(4, (plotW - postW * (bays + 1)) / bays);
    dxf.rect('WALL', 0, terraceY, plotW, baseH);
    for (let i = 0; i <= bays; i++) {
      dxf.rect('WALL', i * (bayW + postW), terraceY + baseH, postW, innerH);
    }
    const slats = Math.max(4, Math.min(10, Math.round(innerH / 3.4)));
    for (let b = 0; b < bays; b++) {
      const bx = postW + b * (bayW + postW);
      for (let s = 1; s < slats; s++) {
        const sy = terraceY + baseH + (innerH * s) / slats;
        dxf.line('WALL', bx, sy, bx + bayW, sy);
      }
    }
  } else if (parapetStyle === 'terrace-parapet-coping') {
    const baseH = Math.min(3.0, parapetH * 0.11);
    const bodyH = Math.max(4, parapetH - copingH - baseH);
    dxf.rect('WALL', 0, terraceY, plotW, baseH);
    const bays = Math.max(2, Math.min(8, Math.round(plotW / 52)));
    const padX = Math.max(5, plotW * 0.035);
    const padY = Math.max(3, bodyH * 0.18);
    const gapX = padX * 0.75;
    const bayW = Math.max(4, (plotW - padX * 2 - gapX * (bays - 1)) / bays);
    const bayH = Math.max(2, bodyH - padY * 2);
    for (let i = 0; i < bays; i++) {
      dxf.rect(
        'WALL',
        padX + i * (bayW + gapX),
        terraceY + baseH + padY,
        bayW,
        bayH
      );
    }
  } else if (parapetStyle === 'parapet-with-cutout') {
    const baseH = Math.min(3.0, parapetH * 0.11);
    const bodyH = Math.max(4, parapetH - copingH - baseH);
    dxf.rect('WALL', 0, terraceY, plotW, baseH);
    const cutoutCount = Math.max(2, Math.min(8, Math.round(plotW / 46)));
    const sidePierW = Math.max(6, plotW * 0.055);
    const midPierW = Math.max(5.5, plotW * 0.048);
    const cutW = Math.max(
      8,
      (plotW - sidePierW * 2 - midPierW * (cutoutCount - 1)) / cutoutCount
    );
    const cutY = terraceY + baseH + bodyH * 0.26;
    const cutH = Math.max(5, bodyH * 0.52);
    for (let i = 0; i < cutoutCount; i++) {
      dxf.rect(
        'WALL',
        sidePierW + i * (cutW + midPierW),
        cutY,
        cutW,
        cutH
      );
    }
  }
}

function drawElementToDxf(
  dxf: DxfBuilder,
  el: FacadeElement,
  balconyPart: 'all' | 'recess' | 'railing' = 'all'
): void {
  const x0 = el.xInches;
  const y0 = el.yInches;
  const w = el.widthInches;
  const h = el.heightInches;
  const mirrored = Boolean(el.mirrored);

  // Mirror-aware local X coordinate mapper (0 = left edge of element, w = right edge)
  const gx = (lx: number) => (mirrored ? x0 + w - lx : x0 + lx);
  const gy = (ly: number) => y0 + ly;
  const gline = (
    layer: string,
    lx1: number,
    ly1: number,
    lx2: number,
    ly2: number,
    linetype?: 'CONTINUOUS' | 'DASHED'
  ) => {
    dxf.line(layer, gx(lx1), gy(ly1), gx(lx2), gy(ly2), linetype);
  };
  const grect = (
    layer: string,
    lx: number,
    ly: number,
    rw: number,
    rh: number,
    linetype?: 'CONTINUOUS' | 'DASHED'
  ) => {
    const xA = gx(lx);
    const xB = gx(lx + rw);
    dxf.rect(layer, Math.min(xA, xB), gy(ly), Math.abs(xB - xA), rh, linetype);
  };

  if (el.kind === 'window') {
    const layer = 'OPENINGS';
    const styleId = getStyleDefinition('window', el.style)?.id ?? 'standard';
    const borderStyle = el.borderStyle ?? DEFAULT_WINDOW_BORDER_STYLE;

    // Optional architectural window border surround
    if (borderStyle === 'projecting') {
      grect(layer, -3.5, -3.5, w + 7, h + 7);
      grect(layer, -1.5, -1.5, w + 3, h + 3);
    } else if (borderStyle === 'thick') {
      grect(layer, -3, -3, w + 6, h + 6);
    } else if (borderStyle === 'contrasting') {
      grect(layer, -2.5, -2.5, w + 5, h + 5);
    } else if (borderStyle === 'minimal') {
      grect(layer, -1, -1, w + 2, h + 2);
    }

    if (styleId === 'circular') {
      const r = Math.min(w, h) / 2;
      const cx = x0 + w / 2;
      const cy = y0 + h / 2;
      dxf.circle(layer, cx, cy, r);
      if (r > 4) {
        dxf.circle(layer, cx, cy, r - 2.5);
        dxf.line(layer, cx - (r - 2.5), cy, cx + (r - 2.5), cy);
        dxf.line(layer, cx, cy - (r - 2.5), cx, cy + (r - 2.5));
      }
    } else if (styleId === 'arch') {
      const rx = w / 2;
      const ry = Math.min(w / 2, h * 0.44);
      const springY = Math.max(0, h - ry);
      const cx = x0 + rx;
      const paneCount = el.divisions ? clampDivisions(el.divisions) : 2;
      gline(layer, 0, 0, w, 0);
      gline(layer, 0, 0, 0, springY);
      gline(layer, w, 0, w, springY);
      dxf.ellipticalArc(layer, cx, y0 + springY, rx, ry, 0, 180);
      if (rx > 4 && ry > 4) {
        dxf.ellipticalArc(layer, cx, y0 + springY, rx - 3, ry - 3, 0, 180);
        gline(layer, 3, springY, w - 3, springY);
        for (let i = 1; i < paneCount; i++) { const mx = 3 + ((w - 6) * i) / paneCount; gline(layer, mx, 3, mx, springY); }
      }
    } else {
      const frame = Math.min(3, Math.min(w, h) * 0.12);
      grect(layer, 0, 0, w, h);
      if (w > frame * 2 + 2 && h > frame * 2 + 2) {
        grect(layer, frame, frame, w - frame * 2, h - frame * 2);
      }

      const defaultPanes = styleId === 'sliding-3' ? 3 : styleId === 'tall-stair' ? (w >= 34 ? 2 : 1) : 2;
      const paneCount = el.divisions ? clampDivisions(el.divisions) : defaultPanes;
      const innerW = Math.max(2, w - frame * 2);
      for (let i = 1; i < paneCount; i++) { const mx = frame + (innerW * i) / paneCount; gline(layer, mx, frame, mx, h - frame); }
      if (styleId === 'french-casement') {
        gline(layer, frame, h * 0.33, w - frame, h * 0.33);
        gline(layer, frame, h * 0.66, w - frame, h * 0.66);
        gline(layer, frame, frame, w / 2, h / 2, 'DASHED');
        gline(layer, frame, h - frame, w / 2, h / 2, 'DASHED');
        gline(layer, w - frame, frame, w / 2, h / 2, 'DASHED');
        gline(layer, w - frame, h - frame, w / 2, h / 2, 'DASHED');
      } else if (styleId === 'safety-grill') {
        const barSpacing = 5;
        for (let by = frame + barSpacing; by < h - frame - 1; by += barSpacing) {
          gline(layer, frame, by, w - frame, by);
        }
      } else if (styleId === 'tall-stair') {
        const transoms = Math.max(2, Math.round(h / 30));
        for (let i = 1; i < transoms; i++) {
          const ty = frame + ((h - frame * 2) * i) / transoms;
          gline(layer, frame, ty, w - frame, ty);
        }
      }
    }
  } else if (el.kind === 'door') {
    const layer = 'OPENINGS';
    const styleId = getStyleDefinition('door', el.style)?.id ?? 'standard';
    const frame = Math.min(3, w * 0.1);

    if (styleId === 'arched') {
      const r = w / 2;
      const springY = Math.max(0, h - r);
      const cx = x0 + w / 2;
      gline(layer, 0, 0, w, 0);
      gline(layer, 0, 0, 0, springY);
      gline(layer, w, 0, w, springY);
      dxf.arc(layer, cx, y0 + springY, r, 0, 180);
      if (r > 4) {
        dxf.arc(layer, cx, y0 + springY, r - frame, 0, 180);
        gline(layer, frame, 0, frame, springY);
        gline(layer, w - frame, 0, w - frame, springY);
        gline(layer, frame, springY, w - frame, springY);
      }
      dxf.circle(layer, gx(w - frame - 5), gy(h * 0.42), 1.4);
    } else {
      grect(layer, 0, 0, w, h);
      if (w > frame * 2 + 2 && h > frame + 2) {
        grect(layer, frame, 0, w - frame * 2, h - frame);
      }

      if (styleId === 'double') {
        gline(layer, w / 2, 0, w / 2, h - frame);
        dxf.circle(layer, gx(w / 2 - 4), gy(h * 0.44), 1.3);
        dxf.circle(layer, gx(w / 2 + 4), gy(h * 0.44), 1.3);
      } else if (styleId === 'glass-slider') {
        const panels = w >= 84 ? 3 : 2;
        for (let i = 1; i < panels; i++) {
          const px = (w * i) / panels;
          gline(layer, px, 0, px, h - frame);
        }
        gline(layer, frame + 4, h * 0.45, frame + 4, h * 0.58);
      } else if (styleId === 'pivot') {
        gline(layer, frame + w * 0.14, 0, frame + w * 0.14, h - frame, 'DASHED');
        gline(layer, w - frame - 6, h * 0.34, w - frame - 6, h * 0.62);
      } else {
        // Standard single door: two recessed panels + handle
        const pw = w - frame * 2 - 8;
        if (pw > 6) {
          grect(layer, frame + 4, h * 0.5, pw, h * 0.38);
          grect(layer, frame + 4, 8, pw, h * 0.36);
        }
        dxf.circle(layer, gx(w - frame - 5), gy(h * 0.44), 1.4);
      }
    }
  } else if (el.kind === 'balcony') {
    const layer = 'OPENINGS';
    const railingStyle = el.railingStyle ?? DEFAULT_BALCONY_RAILING_STYLE;
    const frameStyle = el.frameStyle ?? 'thick';

    // Exact architectural railing proportions (3'-6" total = 1'-0" solid upstand + 2'-6" railing)
    const totalRailingH = Math.min(h * 0.72, 42);
    const solidWallH = Math.min(totalRailingH * 0.45, 12);

    // 1. Outer facade frame & clear opening bounds (local coords: y = 0 at floor, y = h at top)
    let openX = 0;
    let openW = w;
    let openH = h;

    if (frameStyle === 'thick') {
      const t = Math.min(w * 0.11, h * 0.08, 5);
      openX = t;
      openW = Math.max(6, w - t * 2);
      openH = Math.max(6, h - t);
    } else if (frameStyle === 'double-layer') {
      const t1 = Math.min(w * 0.075, h * 0.055, 3.6);
      const t2 = Math.min(w * 0.06, h * 0.045, 2.8);
      openX = t1 + t2;
      openW = Math.max(6, w - (t1 + t2) * 2);
      openH = Math.max(6, h - (t1 + t2));
    }

    if (balconyPart !== 'railing') {
      grect(layer, 0, 0, w, h);
      if (frameStyle === 'thick') {
        grect(layer, openX, 0, openW, openH);
      } else if (frameStyle === 'double-layer') {
        const t1 = Math.min(w * 0.075, h * 0.055, 3.6);
        grect(layer, t1, 0, Math.max(8, w - t1 * 2), Math.max(8, h - t1));
        grect(layer, openX, 0, openW, openH);
      }

      // 2. Recessed loggia ceiling soffit, left/right side reveals, and inset back wall
      const isDeepRecess = frameStyle === 'recessed';
      const upperOpenH = Math.max(4, openH - totalRailingH);
      const soffitH = Math.min(
        upperOpenH * (isDeepRecess ? 0.34 : 0.25),
        isDeepRecess ? 12.5 : 8.5
      );
      const revealW = Math.min(
        openW * (isDeepRecess ? 0.16 : 0.11),
        isDeepRecess ? 9 : 6
      );
      const backX = openX + revealW;
      const backW = Math.max(2, openW - revealW * 2);
      const backTopY = Math.max(totalRailingH, openH - soffitH);

      // Mitered soffit-to-reveal corner lines
      gline(layer, openX, openH, backX, backTopY);
      gline(layer, openX + openW, openH, backX + backW, backTopY);
      // Inset back wall top ceiling line and left/right vertical reveal junctions
      gline(layer, backX, backTopY, backX + backW, backTopY);
      gline(layer, backX, 0, backX, backTopY);
      gline(layer, backX + backW, 0, backX + backW, backTopY);
    }

    // 3. Front-plane railing across the full opening width (in front of back wall & reveals)
    if (balconyPart !== 'recess') {
      const railX = openX;
      const railW = openW;

      if (railingStyle === 'parapet-wall') {
        grect(layer, railX, 0, railW, totalRailingH);
        if (totalRailingH >= 6) {
          gline(layer, railX, totalRailingH - 2.5, railX + railW, totalRailingH - 2.5);
        }
      } else {
        // Bottom 1'-0" solid upstand wall
        grect(layer, railX, 0, railW, solidWallH);
        // Top handrail at 3'-6"
        gline(layer, railX, totalRailingH, railX + railW, totalRailingH);
        // Side end lines of railing
        gline(layer, railX, solidWallH, railX, totalRailingH);
        gline(layer, railX + railW, solidWallH, railX + railW, totalRailingH);

        if (railingStyle === 'glass') {
          const panels = Math.max(2, Math.round(railW / 36));
          for (let i = 1; i < panels; i++) {
            const px = railX + (railW * i) / panels;
            gline(layer, px, solidWallH, px, totalRailingH);
          }
        } else if (railingStyle === 'ss') {
          const rails = 4;
          for (let i = 1; i <= rails; i++) {
            const ry = solidWallH + ((totalRailingH - solidWallH) * i) / (rails + 1);
            gline(layer, railX, ry, railX + railW, ry);
          }
          const posts = Math.max(2, Math.round(railW / 36));
          for (let i = 1; i < posts; i++) {
            const px = railX + (railW * i) / posts;
            gline(layer, px, solidWallH, px, totalRailingH);
          }
        } else if (railingStyle === 'ms-steel') {
          const spacing = 5;
          for (let bx = railX + spacing; bx < railX + railW - 2; bx += spacing) {
            gline(layer, bx, solidWallH, bx, totalRailingH);
          }
        }
      }
    }
  } else if (el.kind === 'toilet-vent') {
    const layer = 'OPENINGS';
    grect(layer, 0, 0, w, h);
    const slats = Math.max(3, Math.floor(h / 4));
    for (let i = 1; i < slats; i++) {
      const sy = (h * i) / slats;
      gline(layer, 2, sy, w - 2, sy);
    }
  } else if (el.kind === 'exhaust-fan') {
    const layer = 'OPENINGS';
    const cx = x0 + w / 2;
    const cy = y0 + h / 2;
    const outerR = Math.min(w, h) / 2; // 6" radius = exact 12" diameter at default size
    const frameT = Math.max(0.75, outerR * 0.16);
    const recessR = Math.max(1, outerR - frameT);
    const hubR = Math.max(0.8, recessR * 0.22);

    // True AutoCAD CIRCLE entities: outer frame, dark recessed opening, 3 concentric grille rings, centre hub
    dxf.circle(layer, cx, cy, outerR);
    dxf.circle(layer, cx, cy, recessR);
    dxf.circle(layer, cx, cy, recessR * 0.78);
    dxf.circle(layer, cx, cy, recessR * 0.56);
    dxf.circle(layer, cx, cy, recessR * 0.36);
    dxf.circle(layer, cx, cy, hubR);

    // 8 radial grille spokes from hub cap to recessed opening rim
    for (let deg = 0; deg < 360; deg += 45) {
      const rad = (deg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      dxf.line(
        layer,
        cx + cos * hubR,
        cy + sin * hubR,
        cx + cos * recessR,
        cy + sin * recessR
      );
    }
  } else if (el.kind === 'box-bay-window') {
    const layer = 'OPENINGS';
    const slabH = Math.min(6, h * 0.14);
    const sillH = Math.min(4.5, h * 0.1);
    const cheekW = Math.min(8, w * 0.15);
    const frameT = Math.min(2.5, Math.min(w, h) * 0.06);
    const paneCount = clampDivisions(el.divisions ?? 3);

    // Top projecting slab & bottom projecting sill
    grect(layer, -1.5, h - slabH, w + 3, slabH);
    grect(layer, -1, 0, w + 2, sillH);
    // Outer bay box + side return cheeks
    grect(layer, 0, sillH, w, Math.max(2, h - slabH - sillH));
    grect(layer, cheekW, sillH, Math.max(2, w - cheekW * 2), Math.max(2, h - slabH - sillH));
    // Perspective cheek diagonals
    const insetY = Math.min(3.5, (h - slabH - sillH) * 0.1);
    gline(layer, 0, h - slabH, cheekW, h - slabH - insetY);
    gline(layer, w, h - slabH, w - cheekW, h - slabH - insetY);
    gline(layer, 0, sillH, cheekW, sillH + insetY);
    gline(layer, w, sillH, w - cheekW, sillH + insetY);

    // Inner recessed glazed frame & vertical mullions
    const gx0 = cheekW + frameT;
    const gy0 = sillH + frameT;
    const gw = Math.max(2, w - (cheekW + frameT) * 2);
    const gh = Math.max(2, h - slabH - sillH - frameT * 2);
    grect(layer, gx0, gy0, gw, gh);
    for (let i = 1; i < paneCount; i++) {
      const mx = gx0 + (gw * i) / paneCount;
      gline(layer, mx, gy0, mx, gy0 + gh);
    }
  } else if (el.kind === 'corner-l-window') {
    const layer = 'OPENINGS';
    const postW = Math.min(4.5, w * 0.085);
    const returnW = Math.min(w * 0.28, (w - postW) * 0.34);
    const frontW = Math.max(6, w - postW - returnW);
    const postX = frontW;
    const returnX = postX + postW;
    const sillH = Math.min(3, h * 0.07);
    const taperY = Math.min(6, h * 0.12);
    const frameT = Math.min(2.8, Math.min(frontW, h) * 0.1);
    const paneCount = clampDivisions(el.divisions ?? 2);

    // Front wing frame + sill + corner mullion post
    grect(layer, 0, 0, frontW + postW, sillH);
    grect(layer, 0, sillH, frontW + postW, h - sillH);
    grect(layer, postX, sillH, postW, h - sillH);

    // Front wing glazing + vertical mullions
    const gx0 = frameT;
    const gy0 = sillH + frameT;
    const gw = Math.max(2, frontW - frameT);
    const gh = Math.max(2, h - sillH - frameT * 2);
    grect(layer, gx0, gy0, gw, gh);
    for (let i = 1; i < paneCount; i++) {
      const mx = gx0 + (gw * i) / paneCount;
      gline(layer, mx, gy0, mx, gy0 + gh);
    }

    // Angled side-return wing outline & mid transom
    gline(layer, returnX, h, w, h - taperY);
    gline(layer, w, h - taperY, w, sillH + taperY);
    gline(layer, w, sillH + taperY, returnX, sillH);
    gline(layer, returnX, 0, w, taperY);
    gline(layer, w, taperY, w, sillH + taperY);
    gline(layer, returnX, sillH + (h - sillH) * 0.5, w, sillH + (h - sillH) * 0.5);
  } else if (el.kind === 'staircase-glazing') {
    const layer = 'OPENINGS';
    const frameT = Math.min(3, Math.min(w, h) * 0.12);
    const colCount = clampDivisions(el.divisions ?? 2);
    const rowCount = Math.max(3, Math.min(8, Math.round(h / 28)));
    grect(layer, 0, 0, w, h);
    const gw = Math.max(2, w - frameT * 2);
    const gh = Math.max(4, h - frameT * 2);
    grect(layer, frameT, frameT, gw, gh);
    for (let c = 1; c < colCount; c++) {
      const mx = frameT + (gw * c) / colCount;
      gline(layer, mx, frameT, mx, h - frameT);
    }
    for (let r = 1; r < rowCount; r++) {
      const ty = frameT + (gh * r) / rowCount;
      gline(layer, frameT, ty, w - frameT, ty);
    }
  } else if (el.kind === 'louvered-ventilator') {
    const layer = 'OPENINGS';
    const frameT = Math.min(2.5, Math.min(w, h) * 0.14);
    grect(layer, 0, 0, w, h);
    const iw = Math.max(2, w - frameT * 2);
    const ih = Math.max(2, h - frameT * 2);
    grect(layer, frameT, frameT, iw, ih);
    const slats = Math.max(4, Math.min(9, Math.round(ih / 3)));
    for (let i = 1; i < slats; i++) {
      const sy = frameT + (ih * i) / slats;
      gline(layer, frameT + 1.5, sy, w - frameT - 1.5, sy);
    }
  } else if (el.kind === 'royal-teak-door') {
    const layer = 'OPENINGS';
    const frameT = Math.min(3.8, w * 0.1);
    const leafCount = clampDivisions(el.divisions ?? 1);
    grect(layer, 0, 0, w, h);
    const iw = Math.max(4, w - frameT * 2);
    const ih = Math.max(6, h - frameT);
    grect(layer, frameT, 0, iw, ih);
    const leafW = iw / leafCount;
    for (let i = 0; i < leafCount; i++) {
      const lx = frameT + i * leafW;
      if (i > 0) gline(layer, lx, 0, lx, ih);
      const pad = Math.min(5, leafW * 0.16);
      const pw = Math.max(2, leafW - pad * 2);
      const upperY = ih * 0.44;
      const upperH = ih * 0.46;
      const lowerY = ih * 0.08;
      const lowerH = ih * 0.3;
      grect(layer, lx + pad, upperY, pw, upperH);
      grect(layer, lx + pad, lowerY, pw, lowerH);
      // Carved diamond medallion in upper panel
      const midX = lx + leafW / 2;
      const midY = upperY + upperH / 2;
      const drx = pw * 0.28;
      const dry = upperH * 0.25;
      gline(layer, midX, midY + dry, midX + drx, midY);
      gline(layer, midX + drx, midY, midX, midY - dry);
      gline(layer, midX, midY - dry, midX - drx, midY);
      gline(layer, midX - drx, midY, midX, midY + dry);
    }
    // Brass pull handle(s)
    if (leafCount === 1) {
      grect(layer, frameT + iw - 5.5, ih * 0.42, 2.2, 11);
    } else {
      grect(layer, frameT + iw / 2 - 4.8, ih * 0.42, 2, 11);
      grect(layer, frameT + iw / 2 + 2.8, ih * 0.42, 2, 11);
    }
  } else if (el.kind === 'double-foyer-entrance') {
    const layer = 'OPENINGS';
    const frameT = Math.min(3.2, w * 0.05);
    const iw = Math.max(6, w - frameT * 2);
    const ih = Math.max(6, h - frameT);
    const transomH = Math.min(12, ih * 0.16);
    const doorH = Math.max(6, ih - transomH - 2);
    const sideW = iw * 0.21;
    const centerX = frameT + sideW + 2;
    const centerW = Math.max(6, iw - (sideW + 2) * 2);
    const leafCount = clampDivisions(el.divisions ?? 2);

    grect(layer, 0, 0, w, h);
    // Transom fanlight at top
    grect(layer, frameT, doorH + 2, iw, transomH);
    gline(layer, frameT + sideW + 1, doorH + 2, frameT + sideW + 1, doorH + 2 + transomH);
    gline(layer, frameT + iw - sideW - 1, doorH + 2, frameT + iw - sideW - 1, doorH + 2 + transomH);
    // Left & right glazed sidelights with 3 stacked panes
    grect(layer, frameT, 0, sideW, doorH);
    grect(layer, frameT + iw - sideW, 0, sideW, doorH);
    for (let p = 1; p < 3; p++) {
      const py = (doorH * p) / 3;
      gline(layer, frameT, py, frameT + sideW, py);
      gline(layer, frameT + iw - sideW, py, frameT + iw, py);
    }
    // Central foyer leaves + recessed panels + handles
    grect(layer, centerX, 0, centerW, doorH);
    const leafW = centerW / leafCount;
    for (let i = 0; i < leafCount; i++) {
      const lx = centerX + i * leafW;
      if (i > 0) gline(layer, lx, 0, lx, doorH);
      const pad = Math.min(4.5, leafW * 0.18);
      if (leafW > pad * 2 + 2) {
        grect(layer, lx + pad, doorH * 0.48, leafW - pad * 2, doorH * 0.4);
        grect(layer, lx + pad, doorH * 0.08, leafW - pad * 2, doorH * 0.32);
      }
    }
    if (leafCount >= 2) {
      gline(layer, centerX + centerW / 2 - 3.5, doorH * 0.38, centerX + centerW / 2 - 3.5, doorH * 0.62);
      gline(layer, centerX + centerW / 2 + 3.5, doorH * 0.38, centerX + centerW / 2 + 3.5, doorH * 0.62);
    }
  } else if (el.kind === 'balcony-glass-slider') {
    const layer = 'OPENINGS';
    const sideW = Math.min(2.5, w * 0.05);
    const trackH = Math.min(4.5, h * 0.08);
    const headH = Math.min(3.5, h * 0.065);
    const iw = Math.max(4, w - sideW * 2);
    const ih = Math.max(6, h - trackH - headH);
    const panelCount = clampDivisions(el.divisions ?? 3);

    grect(layer, 0, 0, w, h);
    // Visible top & bottom multi-track rails
    grect(layer, 0, 0, w, trackH);
    gline(layer, 0, trackH * 0.33, w, trackH * 0.33);
    gline(layer, 0, trackH * 0.66, w, trackH * 0.66);
    grect(layer, sideW, h - headH, iw, headH);
    gline(layer, sideW, h - headH * 0.5, sideW + iw, h - headH * 0.5);

    // Sliding glass door panels
    grect(layer, sideW, trackH, iw, ih);
    const panelW = iw / panelCount;
    for (let i = 0; i < panelCount; i++) {
      const px = sideW + i * panelW;
      if (i > 0) gline(layer, px, trackH, px, trackH + ih);
      const sash = Math.min(2, panelW * 0.1);
      if (panelW > sash * 2 + 2 && ih > sash * 2 + 2) {
        grect(layer, px + sash, trackH + sash, panelW - sash * 2, ih - sash * 2);
      }
    }
  } else if (el.kind === 'ms-vertical-railing') {
    const layer = 'ELEMENTS';
    const railH = Math.min(3, h * 0.12);
    const botH = Math.min(2.2, h * 0.09);
    const postW = Math.min(2.4, w * 0.06);
    grect(layer, -1, h - railH, w + 2, railH);
    grect(layer, 0, 0, w, botH);
    grect(layer, 0, botH, postW, Math.max(2, h - railH - botH));
    grect(layer, w - postW, botH, postW, Math.max(2, h - railH - botH));
    const subY = h - railH - Math.min(2.5, h * 0.08);
    gline(layer, postW, subY, w - postW, subY);
    const innerW = Math.max(4, w - postW * 2);
    const count = Math.max(3, Math.floor(innerW / 5));
    const step = innerW / (count + 1);
    for (let i = 1; i <= count; i++) {
      const bx = postW + step * i;
      gline(layer, bx, botH, bx, subY);
    }
  } else if (el.kind === 'ms-horizontal-railing') {
    const layer = 'ELEMENTS';
    const topH = Math.min(3, h * 0.12);
    const postW = Math.min(2.6, w * 0.06);
    const spans = Math.max(2, Math.min(6, Math.round(w / 48)));
    grect(layer, -1, h - topH, w + 2, topH);
    for (let i = 0; i <= spans; i++) {
      const px = i === 0 ? 0 : i === spans ? w - postW : ((w - postW) * i) / spans;
      grect(layer, px, 0, postW, Math.max(2, h - topH));
    }
    const pipes = Math.max(3, Math.min(6, Math.round(h / 8.5)));
    for (let i = 1; i <= pipes; i++) {
      const py = 3 + ((h - topH - 3) * i) / (pipes + 1);
      gline(layer, 0, py, w, py);
    }
  } else if (el.kind === 'ss-pipe-railing') {
    const layer = 'ELEMENTS';
    const topH = Math.min(2.8, h * 0.115);
    const neckH = Math.min(2.0, h * 0.065);
    const postW = Math.min(2.2, w * 0.05);
    const flangeH = Math.min(2.0, h * 0.07);
    const spans = Math.max(2, Math.min(6, Math.round(w / 38)));
    grect(layer, -1, h - topH, w + 2, topH);
    const postH = Math.max(2, h - topH - neckH - flangeH);
    for (let i = 0; i <= spans; i++) {
      const px =
        i === 0 ? 2 : i === spans ? w - postW - 2 : 2 + ((w - postW - 4) * i) / spans;
      grect(layer, px, flangeH, postW, postH);
      grect(layer, px - 1, 0, postW + 2, flangeH);
      gline(layer, px + postW / 2, flangeH + postH, px + postW / 2, h - topH);
    }
    const pipes = Math.max(3, Math.min(5, Math.round(h / 9.5)));
    const zoneBot = Math.min(4, h * 0.11);
    const zoneTop = h - topH - neckH - 1.5;
    for (let i = 0; i < pipes; i++) {
      const py = zoneBot + ((zoneTop - zoneBot) * (i + 0.5)) / pipes;
      gline(layer, 0, py, w, py);
    }
  } else if (el.kind === 'frameless-glass-railing') {
    const layer = 'ELEMENTS';
    const shoeH = Math.min(4.0, h * 0.14);
    const glassH = Math.max(4, h - shoeH);
    const panels = Math.max(2, Math.min(6, Math.round(w / 34)));
    const panelW = w / panels;
    grect(layer, 0, 0, w, shoeH);
    for (let i = 0; i < panels; i++) {
      const gx = i * panelW;
      grect('OPENINGS', gx + 0.25, shoeH, Math.max(2, panelW - 0.5), glassH);
      const spW = Math.min(2.5, panelW * 0.14);
      const spH = Math.min(4.0, glassH * 0.18);
      grect(layer, gx + panelW * 0.18 - spW / 2, shoeH, spW, spH);
      grect(layer, gx + panelW * 0.82 - spW / 2, shoeH, spW, spH);
    }
  } else if (el.kind === 'stone-baluster-railing') {
    const layer = 'ELEMENTS';
    const topCapH = Math.min(4.2, h * 0.14);
    const topMouldH = topCapH * 0.42;
    const botCurbH = Math.min(4.8, h * 0.16);
    const pierW = Math.min(7.5, w * 0.11);
    const innerH = Math.max(4, h - topCapH - topMouldH - botCurbH);
    const hasCenter = w >= 90;
    grect(layer, -1.5, h - topCapH, w + 3, topCapH);
    grect(layer, 0, h - topCapH - topMouldH, w, topMouldH);
    grect(layer, -1, 0, w + 2, botCurbH);
    const piers = hasCenter ? [0, w / 2 - pierW / 2, w - pierW] : [0, w - pierW];
    for (const px of piers) {
      grect(layer, px, botCurbH, pierW, Math.max(4, h - topCapH - botCurbH));
    }
    const bays = hasCenter
      ? [
          { startX: pierW, endX: w / 2 - pierW / 2 },
          { startX: w / 2 + pierW / 2, endX: w - pierW },
        ]
      : [{ startX: pierW, endX: w - pierW }];
    for (const bay of bays) {
      const bayW = Math.max(4, bay.endX - bay.startX);
      const count = Math.max(2, Math.min(20, Math.round(bayW / 8.2)));
      const step = bayW / count;
      for (let i = 0; i < count; i++) {
        const cx = bay.startX + step * (i + 0.5);
        const bw = Math.min(step * 0.52, 4.4);
        const nw = bw * 0.48;
        grect(layer, cx - bw / 2, botCurbH, bw, innerH * 0.16);
        grect(layer, cx - bw / 2, botCurbH + innerH * 0.86, bw, innerH * 0.14);
        grect(layer, cx - nw / 2, botCurbH + innerH * 0.16, nw, innerH * 0.7);
      }
    }
  } else if (el.kind === 'wooden-slat-railing') {
    const layer = 'ELEMENTS';
    const topH = Math.min(3.2, h * 0.12);
    const botH = Math.min(2.2, h * 0.085);
    const postW = Math.min(2.6, w * 0.055);
    const spans = Math.max(2, Math.min(5, Math.round(w / 48)));
    grect(layer, -1, h - topH, w + 2, topH);
    grect(layer, 0, 0, w, botH);
    for (let i = 0; i <= spans; i++) {
      const px = i === 0 ? 0 : i === spans ? w - postW : ((w - postW) * i) / spans;
      grect(layer, px, botH, postW, Math.max(2, h - topH - botH));
    }
    const zoneH = Math.max(4, h - topH - botH);
    const slats = Math.max(4, Math.min(8, Math.round(zoneH / 5.2)));
    const pitch = zoneH / slats;
    const slatH = Math.max(1.8, pitch * 0.62);
    for (let i = 0; i < slats; i++) {
      const sy = botH + i * pitch + (pitch - slatH) / 2;
      grect(layer, postW * 0.5, sy, Math.max(4, w - postW), slatH);
    }
  } else if (el.kind === 'ms-square-tube-railing') {
    const layer = 'ELEMENTS';
    const topH = Math.min(2.8, h * 0.11);
    const botH = Math.min(2.2, h * 0.085);
    const botClear = Math.min(2.4, h * 0.075);
    const postW = Math.min(3.0, w * 0.055);
    const tubeW = Math.min(2.0, postW * 0.72);
    const spans = Math.max(2, Math.min(5, Math.round(w / 42)));
    grect(layer, -1.2, h - topH, w + 2.4, topH);
    grect(layer, 0, botClear, w, botH);
    const postXs: number[] = [];
    for (let i = 0; i <= spans; i++) {
      const px = i === 0 ? 0 : i === spans ? w - postW : ((w - postW) * i) / spans;
      postXs.push(px);
      grect(layer, px, 0, postW, Math.max(4, h - topH));
    }
    const innerBot = botClear + botH;
    const innerH = Math.max(4, h - topH - innerBot);
    for (let b = 0; b < spans; b++) {
      const bStart = postXs[b] + postW;
      const bW = Math.max(2, postXs[b + 1] - bStart);
      const tubes = Math.max(3, Math.min(10, Math.round(bW / 6.2)));
      const step = bW / (tubes + 1);
      for (let t = 1; t <= tubes; t++) {
        grect(layer, bStart + step * t - tubeW / 2, innerBot, tubeW, innerH);
      }
    }
  } else if (el.kind === 'wire-rope-railing') {
    const layer = 'ELEMENTS';
    const topH = Math.min(2.4, h * 0.095);
    const postW = Math.min(2.2, w * 0.045);
    const flangeH = Math.min(2.0, h * 0.065);
    const botClear = Math.min(4.0, h * 0.12);
    const spans = Math.max(2, Math.min(6, Math.round(w / 38)));
    grect(layer, -1, h - topH, w + 2, topH);
    for (let i = 0; i <= spans; i++) {
      const px = i === 0 ? 2 : i === spans ? w - postW - 2 : 2 + ((w - postW - 4) * i) / spans;
      grect(layer, px, flangeH, postW, Math.max(3, h - topH - flangeH));
      grect(layer, px - 1, 0, postW + 2, flangeH);
    }
    const zoneTop = h - topH - Math.max(3, h * 0.09);
    for (let i = 0; i < 5; i++) {
      const wy = botClear + ((zoneTop - botClear) * i) / 4;
      gline(layer, 2 + postW / 2, wy, w - 2 - postW / 2, wy);
    }
  } else if (el.kind === 'perforated-sheet-railing') {
    const layer = 'ELEMENTS';
    const topH = Math.min(2.6, h * 0.105);
    const botH = Math.min(2.2, h * 0.085);
    const botClear = Math.min(2.0, h * 0.065);
    const postW = Math.min(2.6, w * 0.05);
    const bays = Math.max(2, Math.min(4, Math.round(w / 44)));
    grect(layer, -1.2, h - topH, w + 2.4, topH);
    grect(layer, 0, botClear, w, botH);
    const postXs: number[] = [];
    for (let i = 0; i <= bays; i++) {
      const px = i === 0 ? 0 : i === bays ? w - postW : ((w - postW) * i) / bays;
      postXs.push(px);
      grect(layer, px, 0, postW, Math.max(4, h - topH));
    }
    const innerBot = botClear + botH;
    const panelH = Math.max(4, h - topH - innerBot);
    for (let b = 0; b < bays; b++) {
      const pX = postXs[b] + postW;
      const pW = Math.max(4, postXs[b + 1] - pX);
      grect(layer, pX, innerBot, pW, panelH);
      const cols = Math.max(4, Math.min(10, Math.round((pW - 4) / 5.5)));
      const rows = Math.max(3, Math.min(7, Math.round((panelH - 4) / 5.5)));
      const sx = (pW - 4) / cols;
      const sy = (panelH - 4) / rows;
      const hr = Math.min(sx, sy) * 0.24;
      for (let r = 0; r < rows; r++) {
        const offset = r % 2 === 1 ? sx * 0.5 : 0;
        const rCols = r % 2 === 1 ? Math.max(1, cols - 1) : cols;
        const cy = innerBot + 2 + (r + 0.5) * sy;
        for (let c = 0; c < rCols; c++) {
          const cx = pX + 2 + (c + 0.5) * sx + offset;
          dxf.circle(layer, gx(cx), gy(cy), hr);
        }
      }
    }
  } else if (el.kind === 'diagonal-cross-railing') {
    const layer = 'ELEMENTS';
    const topH = Math.min(2.6, h * 0.105);
    const botH = Math.min(2.2, h * 0.085);
    const botClear = Math.min(2.2, h * 0.07);
    const postW = Math.min(2.6, w * 0.052);
    const bays = Math.max(2, Math.min(5, Math.round(w / 36)));
    grect(layer, -1.2, h - topH, w + 2.4, topH);
    grect(layer, 0, botClear, w, botH);
    const postXs: number[] = [];
    for (let i = 0; i <= bays; i++) {
      const px = i === 0 ? 0 : i === bays ? w - postW : ((w - postW) * i) / bays;
      postXs.push(px);
      grect(layer, px, 0, postW, Math.max(4, h - topH));
    }
    const innerBot = botClear + botH;
    const innerTop = h - topH;
    for (let b = 0; b < bays; b++) {
      const xL = postXs[b] + postW;
      const xR = postXs[b + 1];
      gline(layer, xL, innerBot, xR, innerTop);
      gline(layer, xL, innerTop, xR, innerBot);
      dxf.circle(layer, gx((xL + xR) / 2), gy((innerBot + innerTop) / 2), 1.4);
    }
  } else if (el.kind === 'glass-handrail-railing') {
    const layer = 'ELEMENTS';
    const topH = Math.min(2.8, h * 0.11);
    const gasketH = 1.0;
    const shoeH = Math.min(5.2, h * 0.17);
    const glassH = Math.max(4, h - topH - gasketH - shoeH);
    const panels = Math.max(2, Math.min(6, Math.round(w / 34)));
    const panelW = w / panels;
    grect(layer, -1.2, h - topH, w + 2.4, topH);
    grect(layer, 0, h - topH - gasketH, w, gasketH);
    grect(layer, 0, 0, w, shoeH);
    for (let i = 0; i < panels; i++) {
      const px = i * panelW;
      grect('OPENINGS', px + 0.25, shoeH, Math.max(2, panelW - 0.5), glassH);
    }
  } else if (el.kind === 'cnc-jaali-rail') {
    const layer = 'ELEMENTS';
    const railH = Math.min(3, h * 0.12);
    const botH = Math.min(2.4, h * 0.09);
    const frameW = Math.min(2.6, w * 0.06);
    const innerW = Math.max(4, w - frameW * 2);
    const innerH = Math.max(4, h - railH - botH);
    grect(layer, -1, h - railH, w + 2, railH);
    grect(layer, 0, 0, w, botH);
    grect(layer, 0, botH, w, innerH);
    grect(layer, frameW, botH, innerW, innerH);
    const cols = Math.max(3, Math.min(18, Math.round(innerW / 10)));
    const rows = Math.max(2, Math.min(6, Math.round(innerH / 10)));
    const cw = innerW / cols;
    const ch = innerH / rows;
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const mx = frameW + (c + 0.5) * cw;
        const my = botH + (r + 0.5) * ch;
        const rx = cw * 0.34;
        const ry = ch * 0.34;
        gline(layer, mx, my + ry, mx + rx, my);
        gline(layer, mx + rx, my, mx, my - ry);
        gline(layer, mx, my - ry, mx - rx, my);
        gline(layer, mx - rx, my, mx, my + ry);
      }
    }
  } else if (el.kind === 'roof-pergola-canopy') {
    const layer = 'ELEMENTS';
    const rafterH = Math.min(7.5, h * 0.16);
    const beamH = Math.min(7, h * 0.15);
    const colW = Math.min(6.5, w * 0.085);
    const overhang = Math.min(9, w * 0.09);
    const colH = Math.max(2, h - rafterH - beamH);
    grect(layer, overhang, 0, colW, colH);
    grect(layer, w - overhang - colW, 0, colW, colH);
    grect(layer, overhang * 0.35, colH, Math.max(6, w - overhang * 0.7), beamH);
    const count = Math.max(4, Math.min(28, Math.floor(w / 9.5)));
    const rw = Math.min(4.5, (w / count) * 0.42);
    const step = count > 1 ? (w - rw) / (count - 1) : 0;
    for (let i = 0; i < count; i++) {
      grect(layer, i * step, h - rafterH, rw, rafterH);
    }
  } else if (el.kind === 'staircase-mumty-room') {
    const layer = 'ELEMENTS';
    const copingH = Math.min(6.5, h * 0.13);
    const overhang = Math.min(4.5, w * 0.075);
    const roomW = Math.max(6, w - overhang * 2);
    const roomH = Math.max(6, h - copingH);
    grect(layer, overhang, 0, roomW, roomH);
    grect(layer, 0, roomH, w, copingH);
    const doorW = Math.min(34, roomW * 0.38);
    const doorH = Math.min(74, roomH * 0.78);
    const doorX = overhang + roomW * 0.14;
    grect('OPENINGS', doorX, 0, doorW, doorH);
    const winW = Math.min(18, roomW * 0.22);
    const winH = Math.min(48, roomH * 0.56);
    const winX = overhang + roomW - roomW * 0.14 - winW;
    grect('OPENINGS', winX, doorH - winH, winW, winH);
    gline('OPENINGS', winX, doorH - winH * 0.66, winX + winW, doorH - winH * 0.66);
    gline('OPENINGS', winX, doorH - winH * 0.33, winX + winW, doorH - winH * 0.33);
  } else if (el.kind === 'overhead-water-tank-stand') {
    const layer = 'ELEMENTS';
    const standH = h * 0.32;
    const platH = Math.min(3.5, h * 0.06);
    const tankH = Math.max(8, h - standH - platH);
    const insetX = w * 0.08;
    const bodyW = Math.max(6, w - insetX * 2);
    const domeH = Math.min(bodyW * 0.35, tankH * 0.24);
    const barrelH = Math.max(4, tankH - domeH);
    const legW = Math.min(4, w * 0.08);
    const legLX = insetX + bodyW * 0.08;
    const legRX = insetX + bodyW * 0.92 - legW;
    // Stand legs + X cross-bracing + support platform
    grect(layer, legLX, 0, legW, standH);
    grect(layer, legRX, 0, legW, standH);
    gline(layer, legLX + legW, 0, legRX, standH);
    gline(layer, legRX, 0, legLX + legW, standH);
    gline(layer, w / 2, 0, w / 2, standH);
    grect(layer, insetX * 0.35, standH, w - insetX * 0.7, platH);
    // Cylindrical tank body + ribs + domed top + manhole cap
    const tankBaseY = standH + platH;
    grect(layer, insetX, tankBaseY, bodyW, barrelH);
    gline(layer, insetX, tankBaseY + barrelH * 0.33, insetX + bodyW, tankBaseY + barrelH * 0.33);
    gline(layer, insetX, tankBaseY + barrelH * 0.66, insetX + bodyW, tankBaseY + barrelH * 0.66);
    dxf.ellipticalArc(layer, x0 + w / 2, y0 + tankBaseY + barrelH, bodyW / 2, domeH, 0, 180);
    const lidW = Math.min(14, bodyW * 0.32);
    grect(layer, (w - lidW) / 2, h - 3, lidW, 3);
  } else if (el.kind === 'ms-wood-sliding-gate') {
    const layer = 'OPENINGS';
    const trackH = Math.min(4, h * 0.08);
    const gateH = Math.max(8, h - trackH);
    const frameT = Math.min(3.5, w * 0.04, gateH * 0.09);
    grect(layer, 0, trackH, w, gateH);
    grect(layer, frameT, trackH + frameT, Math.max(2, w - frameT * 2), Math.max(2, gateH - frameT * 2));
    // Ground sliding track & 2 roller wheels
    grect(layer, -2, 0, w + 4, Math.max(1.2, trackH * 0.45));
    dxf.circle(layer, gx(w * 0.14), gy(trackH * 0.65), Math.max(1.2, trackH * 0.35));
    dxf.circle(layer, gx(w * 0.86), gy(trackH * 0.65), Math.max(1.2, trackH * 0.35));
    // Bay dividers + horizontal wood slats
    const bays = Math.max(2, Math.min(5, Math.round(w / 48)));
    const innerW = Math.max(4, w - frameT * 2);
    const bayW = innerW / bays;
    for (let b = 1; b < bays; b++) {
      gline(layer, frameT + b * bayW, trackH + frameT, frameT + b * bayW, h - frameT);
    }
    const slatStep = 5.5;
    for (let sy = trackH + frameT + slatStep; sy < h - frameT - 1; sy += slatStep) {
      gline(layer, frameT, sy, w - frameT, sy);
    }
  } else if (el.kind === 'royal-double-swing-gate') {
    const layer = 'OPENINGS';
    const archRise = Math.min(h * 0.2, w * 0.14);
    const shoulderY = h - archRise;
    const kickH = Math.min(h * 0.26, 20);
    const midBandY = kickH + Math.max(6, h * 0.13);
    const halfW = w / 2;
    // Outer stiles, central meeting stiles, kickplate & mid rail
    gline(layer, 0, 0, 0, shoulderY);
    gline(layer, w, 0, w, shoulderY);
    gline(layer, 0, 0, w, 0);
    gline(layer, halfW - 1, 0, halfW - 1, h);
    gline(layer, halfW + 1, 0, halfW + 1, h);
    gline(layer, 0, kickH, w, kickH);
    gline(layer, 0, midBandY, w, midBandY);
    // Arched crown chord segments (left & right leaves)
    const segs = 10;
    for (let s = 0; s < segs; s++) {
      const u1 = s / segs;
      const u2 = (s + 1) / segs;
      const y1 = shoulderY + archRise * Math.sin(u1 * (Math.PI / 2));
      const y2 = shoulderY + archRise * Math.sin(u2 * (Math.PI / 2));
      gline(layer, u1 * halfW, y1, u2 * halfW, y2);
      gline(layer, w - u1 * halfW, y1, w - u2 * halfW, y2);
    }
    // Vertical pickets + central decorative medallion circles on each leaf
    const barStep = 6;
    for (let bx = barStep; bx < halfW - 3; bx += barStep) {
      const u = bx / halfW;
      const topY = shoulderY + archRise * Math.sin(u * (Math.PI / 2));
      gline(layer, bx, kickH, bx, topY);
      gline(layer, w - bx, kickH, w - bx, topY);
    }
    const medR = Math.min(halfW * 0.22, (shoulderY - midBandY) * 0.28);
    if (medR > 2) {
      const medY = (shoulderY + midBandY) / 2;
      dxf.circle(layer, gx(halfW * 0.5), gy(medY), medR);
      dxf.circle(layer, gx(w - halfW * 0.5), gy(medY), medR);
    }
  } else if (el.kind === 'pedestrian-wicket-gate') {
    const layer = 'OPENINGS';
    const frameT = Math.min(3, w * 0.12, h * 0.06);
    const headerH = Math.min(h * 0.18, 12);
    const kickH = Math.min(h * 0.25, 18);
    const midY = (h - frameT - headerH + kickH) * 0.45;
    grect(layer, 0, 0, w, h);
    grect(layer, frameT, kickH, Math.max(2, w - frameT * 2), Math.max(2, h - frameT - headerH - kickH));
    gline(layer, 0, kickH, w, kickH);
    gline(layer, 0, midY, w, midY);
    gline(layer, 0, h - frameT - headerH, w, h - frameT - headerH);
    // Horizontal header slats
    for (let i = 1; i <= 3; i++) {
      const sy = h - frameT - (headerH * i) / 4;
      gline(layer, frameT, sy, w - frameT, sy);
    }
    // Vertical picket bars
    const spacing = 5;
    for (let bx = frameT + spacing; bx < w - frameT - 1; bx += spacing) {
      gline(layer, bx, kickH, bx, h - frameT - headerH);
    }
  } else if (el.kind === 'compound-wall-panel') {
    const layer = 'ELEMENTS';
    const copingH = Math.min(5.5, h * 0.16);
    const plinthH = Math.min(6, h * 0.15);
    const bodyH = Math.max(4, h - copingH - plinthH);
    grect(layer, 0, 0, w, plinthH);
    grect(layer, 0, plinthH, w, bodyH);
    grect(layer, -1.5, h - copingH, w + 3, copingH);
    const padX = Math.min(9, w * 0.1);
    const padY = Math.min(7, bodyH * 0.16);
    if (w > padX * 2 + 4 && bodyH > padY * 2 + 4) {
      grect(layer, padX, plinthH + padY, w - padX * 2, bodyH - padY * 2);
    }
  } else if (el.kind === 'gate-pillar-led-lamp') {
    const layer = 'ELEMENTS';
    const lampH = Math.min(18, h * 0.24);
    const pillarH = Math.max(10, h - lampH);
    const capH = Math.min(6, pillarH * 0.14);
    const baseH = Math.min(9, pillarH * 0.14);
    grect(layer, -1.2, 0, w + 2.4, baseH);
    grect(layer, 0, baseH, w, Math.max(2, pillarH - capH - baseH));
    grect(layer, -2, pillarH - capH, w + 4, capH);
    // Recessed shaft panel
    if (w >= 8 && pillarH - capH - baseH > 12) {
      grect(layer, w * 0.22, baseH + 4, w * 0.56, pillarH - capH - baseH - 8);
    }
    // Top LED lamp pedestal + glowing box + overhanging hood
    const lampW = Math.min(12, w * 0.78);
    const lampX = (w - lampW) / 2;
    const pedH = lampH * 0.18;
    const hoodH = lampH * 0.22;
    grect('ELEMENTS', lampX + lampW * 0.15, pillarH, lampW * 0.7, pedH);
    grect('ELEMENTS', lampX, pillarH + pedH, lampW, Math.max(2, lampH - pedH - hoodH));
    grect('ELEMENTS', lampX - 1.5, h - hoodH, lampW + 3, hoodH);
  } else if (el.kind === 'wall-base-mass') {
    const layer = 'ELEMENTS';
    const returnW = Math.min(5, w * 0.08);
    const copingH = Math.min(4, h * 0.08);
    const baseH = Math.min(4, h * 0.07);
    grect(layer, 0, 0, w, h);
    gline(layer, w - returnW, 0, w - returnW, h);
    gline(layer, 0, h - copingH, w, h - copingH);
    gline(layer, 0, baseH, w, baseH);
  } else if (el.kind === 'c-channel-box-band') {
    const layer = 'ELEMENTS';
    const bandT = Math.min(9, w * 0.16, h * 0.16);
    grect(layer, 0, 0, w, h);
    if (w > bandT * 2 + 2 && h > bandT * 2 + 2) {
      grect(layer, bandT, bandT, w - bandT * 2, h - bandT * 2);
      gline(layer, 0, 0, bandT, bandT);
      gline(layer, w, 0, w - bandT, bandT);
      gline(layer, 0, h, bandT, h - bandT);
      gline(layer, w, h, w - bandT, h - bandT);
    }
  } else if (el.kind === 'cantilever-slab-leds') {
    const layer = 'ELEMENTS';
    const fasciaH = Math.max(4, h * 0.56);
    const soffitH = Math.max(2, h * 0.22);
    const inset = Math.min(4, w * 0.04);
    grect(layer, 0, h - fasciaH, w, fasciaH);
    gline(layer, 0, h - fasciaH, inset, h - fasciaH - soffitH);
    gline(layer, w, h - fasciaH, w - inset, h - fasciaH - soffitH);
    gline('ELEMENTS', inset, h - fasciaH - soffitH, w - inset, h - fasciaH - soffitH);
    const ledCount = Math.max(3, Math.min(12, Math.round(w / 28)));
    const spanW = Math.max(4, w - inset * 2);
    for (let i = 0; i < ledCount; i++) {
      const lx = inset + ((i + 0.5) * spanW) / ledCount;
      dxf.circle('ELEMENTS', gx(lx), gy(h - fasciaH - soffitH * 0.5), 1.4);
    }
  } else if (el.kind === 'vertical-ms-louver-fins') {
    const layer = 'ELEMENTS';
    const chanH = Math.min(3, h * 0.08);
    grect(layer, 0, 0, w, chanH);
    grect(layer, 0, h - chanH, w, chanH);
    const count = Math.max(3, Math.min(36, Math.floor(w / 4.2)));
    const slotW = w / count;
    const finW = Math.max(1.2, slotW * 0.45);
    const offX = (slotW - finW) / 2;
    for (let i = 0; i < count; i++) {
      grect(layer, i * slotW + offX, chanH, finW, Math.max(2, h - chanH * 2));
    }
  } else if (el.kind === 'hpl-wood-plank-wall') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const plankH = 8.5;
    let row = 0;
    for (let py = plankH; py < h - 1; py += plankH) {
      gline(layer, 0, py, w, py);
      const frac = ((row * 37 + 19) % 62 + 19) / 100;
      gline(layer, w * frac, Math.max(0, py - plankH), w * frac, py);
      row += 1;
    }
  } else if (el.kind === 'travertine-stone-panel') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const rowH = 16;
    const cols = Math.max(2, Math.min(8, Math.round(w / 28)));
    const colW = w / cols;
    let rowIdx = 0;
    for (let ry = 0; ry < h - 0.5; ry += rowH) {
      const nextY = Math.min(h, ry + rowH);
      if (ry > 0) gline(layer, 0, ry, w, ry);
      const offset = rowIdx % 2 === 1 ? colW * 0.5 : 0;
      for (let c = 1; c <= cols; c++) {
        const vx = c * colW - offset;
        if (vx > 1 && vx < w - 1) {
          gline(layer, vx, ry, vx, nextY);
        }
      }
      rowIdx += 1;
    }
  } else if (el.kind === 'exposed-brick-panel') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const courseH = 4.5;
    const brickW = 10;
    let rowIdx = 0;
    for (let ry = 0; ry < h - 0.5; ry += courseH) {
      const nextY = Math.min(h, ry + courseH);
      if (ry > 0) gline(layer, 0, ry, w, ry);
      const offset = rowIdx % 2 === 1 ? brickW * 0.5 : 0;
      for (let bx = brickW - offset; bx < w - 0.5; bx += brickW) {
        if (bx > 0.5) {
          gline(layer, bx, ry, bx, nextY);
        }
      }
      rowIdx += 1;
    }
  } else if (el.kind === 'random-rubble-stone-panel') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const rows = Math.max(3, Math.min(20, Math.round(h / 12)));
    const cols = Math.max(2, Math.min(12, Math.round(w / 15)));
    const rowH = h / rows;
    const colW = w / cols;
    const jitter = (r: number, c: number, axis: number): number => {
      const seed = Math.sin(r * 127.1 + c * 311.7 + axis * 74.7) * 43758.5453;
      return seed - Math.floor(seed) - 0.5;
    };
    const pts: Array<Array<{ px: number; py: number }>> = [];
    for (let r = 0; r <= rows; r++) {
      const rowPts: Array<{ px: number; py: number }> = [];
      for (let c = 0; c <= cols; c++) {
        const jx = c === 0 || c === cols ? 0 : jitter(r, c, 1) * colW * 0.42;
        const jy = r === 0 || r === rows ? 0 : jitter(r, c, 2) * rowH * 0.36;
        rowPts.push({
          px: Math.max(0, Math.min(w, c * colW + jx)),
          py: Math.max(0, Math.min(h, r * rowH + jy)),
        });
      }
      pts.push(rowPts);
    }
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (r > 0 && r < rows) {
          gline(layer, pts[r][c].px, pts[r][c].py, pts[r][c + 1].px, pts[r][c + 1].py);
        }
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 1; c < cols; c++) {
        gline(layer, pts[r][c].px, pts[r][c].py, pts[r + 1][c].px, pts[r + 1][c].py);
      }
    }
  } else if (el.kind === 'wpc-wood-panel') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const count = Math.max(4, Math.min(44, Math.round(w / 3.8)));
    const slotW = w / count;
    const grooveW = Math.max(0.8, slotW * 0.34);
    const ribW = Math.max(1, slotW - grooveW);
    for (let i = 0; i < count; i++) {
      const rx = i * slotW + grooveW / 2;
      grect(layer, rx, 0.5, ribW, Math.max(2, h - 1));
    }
  } else if (el.kind === 'acp-panel') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const cols = Math.max(2, Math.min(6, Math.round(w / 34)));
    const rows = Math.max(3, Math.min(10, Math.round(h / 28)));
    const joint = 1.0;
    const cellW = (w - joint * (cols + 1)) / cols;
    const cellH = (h - joint * (rows + 1)) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        grect(
          layer,
          joint + c * (cellW + joint),
          joint + r * (cellH + joint),
          Math.max(2, cellW),
          Math.max(2, cellH)
        );
      }
    }
  } else if (el.kind === 'cement-texture-panel') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const cols = Math.max(2, Math.min(6, Math.round(w / 36)));
    const rows = Math.max(2, Math.min(8, Math.round(h / 38)));
    const cellW = w / cols;
    const cellH = h / rows;
    for (let c = 1; c < cols; c++) {
      gline(layer, c * cellW, 0, c * cellW, h);
    }
    for (let r = 1; r < rows; r++) {
      gline(layer, 0, r * cellH, w, r * cellH);
    }
    const tieR = 0.85;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = c * cellW;
        const cy = r * cellH;
        const padX = Math.max(4, cellW * 0.18);
        const padY = Math.max(4, cellH * 0.2);
        dxf.circle(layer, x0 + (el.mirrored ? w - (cx + padX) : cx + padX), y0 + cy + padY, tieR);
        dxf.circle(layer, x0 + (el.mirrored ? w - (cx + cellW - padX) : cx + cellW - padX), y0 + cy + padY, tieR);
        dxf.circle(layer, x0 + (el.mirrored ? w - (cx + padX) : cx + padX), y0 + cy + cellH - padY, tieR);
        dxf.circle(layer, x0 + (el.mirrored ? w - (cx + cellW - padX) : cx + cellW - padX), y0 + cy + cellH - padY, tieR);
      }
    }
  } else if (el.kind === 'vertical-groove-panel') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const segments = Math.max(3, Math.min(24, Math.round(w / 7.5)));
    const segW = w / segments;
    for (let i = 1; i < segments; i++) {
      const gx = i * segW;
      gline(layer, gx - 0.3, 0, gx - 0.3, h);
      gline(layer, gx + 0.3, 0, gx + 0.3, h);
    }
  } else if (el.kind === 'horizontal-slat-panel') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const railW = Math.min(2.2, w * 0.06);
    grect(layer, 0, 0, railW, h);
    grect(layer, w - railW, 0, railW, h);
    const innerW = Math.max(4, w - railW * 2);
    const count = Math.max(5, Math.min(48, Math.round(h / 4.2)));
    const pitch = h / count;
    const slatH = Math.max(1.5, pitch * 0.62);
    for (let i = 0; i < count; i++) {
      const sy = i * pitch + (pitch - slatH) / 2;
      grect(layer, railW, sy, innerW, slatH);
    }
  } else if (el.kind === 'tile-cladding-panel') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const cols = Math.max(2, Math.min(10, Math.round(w / 18)));
    const rows = Math.max(3, Math.min(20, Math.round(h / 12)));
    const colW = w / cols;
    const rowH = h / rows;
    for (let c = 1; c < cols; c++) {
      gline(layer, c * colW, 0, c * colW, h);
    }
    for (let r = 1; r < rows; r++) {
      gline(layer, 0, r * rowH, w, r * rowH);
    }
  } else if (el.kind === 'terracotta-panel') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const cols = Math.max(2, Math.min(6, Math.round(w / 28)));
    const rows = Math.max(4, Math.min(20, Math.round(h / 11)));
    const trackW = 0.8;
    const rowGap = 0.6;
    const tileW = (w - trackW * (cols + 1)) / cols;
    const tileH = (h - rowGap * (rows + 1)) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        grect(
          layer,
          trackW + c * (tileW + trackW),
          rowGap + r * (tileH + rowGap),
          Math.max(2, tileW),
          Math.max(1.5, tileH)
        );
      }
    }
  } else if (el.kind === 'fluted-stone-panel') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const ribs = Math.max(6, Math.min(36, Math.round(w / 3.6)));
    const ribW = w / ribs;
    for (let i = 1; i < ribs; i++) {
      const rx = i * ribW;
      gline(layer, rx, 0, rx, h);
      gline(layer, rx + ribW * 0.35, 0, rx + ribW * 0.35, h);
    }
    const courses = Math.max(2, Math.min(5, Math.round(h / 40)));
    for (let i = 1; i < courses; i++) {
      gline(layer, 0, (h * i) / courses, w, (h * i) / courses);
    }
  } else if (el.kind === 'stacked-stone-panel') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const rows = Math.max(7, Math.min(32, Math.round(h / 4.2)));
    const rowH = h / rows;
    const patterns: readonly (readonly number[])[] = [
      [0.34, 0.26, 0.40],
      [0.22, 0.44, 0.34],
      [0.42, 0.24, 0.34],
      [0.28, 0.32, 0.22, 0.18],
      [0.36, 0.38, 0.26],
      [0.19, 0.35, 0.28, 0.18],
    ];
    for (let r = 0; r < rows; r++) {
      const ry = r * rowH;
      if (r > 0) gline(layer, 0, ry, w, ry);
      const pat = patterns[r % patterns.length];
      let cx = 0;
      for (let c = 0; c < pat.length - 1; c++) {
        cx += w * pat[c];
        gline(layer, cx, ry, cx, ry + rowH);
      }
    }
  } else if (el.kind === 'brick-jaali-panel') {
    const layer = 'ELEMENTS';
    const frameW = Math.min(3.5, w * 0.06);
    const innerW = Math.max(6, w - frameW * 2);
    const innerH = Math.max(8, h - frameW * 2);
    grect(layer, 0, 0, w, h);
    grect(layer, frameW, frameW, innerW, innerH);
    const cols = Math.max(3, Math.min(8, Math.round(innerW / 12)));
    const rows = Math.max(5, Math.min(14, Math.round(innerH / 12)));
    const cellW = innerW / cols;
    const cellH = innerH / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = frameW + (c + 0.5) * cellW;
        const cy = frameW + (r + 0.5) * cellH;
        const rx = cellW * 0.33;
        const ry = cellH * 0.33;
        gline(layer, cx, cy - ry, cx + rx, cy);
        gline(layer, cx + rx, cy, cx, cy + ry);
        gline(layer, cx, cy + ry, cx - rx, cy);
        gline(layer, cx - rx, cy, cx, cy - ry);
      }
    }
  } else if (el.kind === 'marble-panel') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const cols = Math.max(2, Math.min(4, Math.round(w / 36)));
    const rows = Math.max(2, Math.min(5, Math.round(h / 38)));
    const slabW = w / cols;
    const slabH = h / rows;
    for (let c = 1; c < cols; c++) gline(layer, c * slabW, 0, c * slabW, h);
    for (let r = 1; r < rows; r++) gline(layer, 0, r * slabH, w, r * slabH);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const sx = c * slabW;
        const sy = r * slabH;
        const flip = (r + c) % 2 === 1;
        if (flip) {
          gline(layer, sx + slabW * 0.14, sy + slabH * 0.84, sx + slabW * 0.52, sy + slabH * 0.48);
          gline(layer, sx + slabW * 0.52, sy + slabH * 0.48, sx + slabW * 0.86, sy + slabH * 0.16);
        } else {
          gline(layer, sx + slabW * 0.86, sy + slabH * 0.84, sx + slabW * 0.48, sy + slabH * 0.46);
          gline(layer, sx + slabW * 0.48, sy + slabH * 0.46, sx + slabW * 0.14, sy + slabH * 0.16);
        }
      }
    }
  } else if (el.kind === 'granite-panel') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const cols = Math.max(2, Math.min(4, Math.round(w / 36)));
    const rows = Math.max(2, Math.min(5, Math.round(h / 38)));
    const slabW = w / cols;
    const slabH = h / rows;
    for (let c = 1; c < cols; c++) gline(layer, c * slabW, 0, c * slabW, h);
    for (let r = 1; r < rows; r++) gline(layer, 0, r * slabH, w, r * slabH);
    const dots: readonly [number, number][] = [
      [0.18, 0.22],
      [0.52, 0.18],
      [0.80, 0.28],
      [0.32, 0.52],
      [0.70, 0.58],
      [0.24, 0.82],
      [0.64, 0.84],
    ];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const sx = c * slabW;
        const sy = r * slabH;
        for (const [nx, ny] of dots) {
          dxf.circle(layer, gx(sx + nx * slabW), gy(sy + ny * slabH), 0.75);
        }
      }
    }
  } else if (el.kind === 'metal-mesh-panel') {
    const layer = 'ELEMENTS';
    const frameT = Math.min(2.5, w * 0.07);
    const innerW = Math.max(4, w - frameT * 2);
    const innerH = Math.max(4, h - frameT * 2);
    grect(layer, 0, 0, w, h);
    grect(layer, frameT, frameT, innerW, innerH);
    const transoms = Math.max(1, Math.min(3, Math.round(innerH / 42) - 1));
    for (let i = 1; i <= transoms; i++) {
      const ty = frameT + (innerH * i) / (transoms + 1);
      gline(layer, frameT, ty, w - frameT, ty);
    }
    const step = 6;
    for (let d = -innerW + step * 0.5; d < innerH; d += step) {
      const u1 = Math.max(0, -d);
      const u2 = Math.min(innerW, innerH - d);
      if (u2 > u1 + 0.3) {
        gline(layer, frameT + u1, frameT + u1 + d, frameT + u2, frameT + u2 + d);
      }
    }
    for (let s = step * 0.5; s < innerW + innerH; s += step) {
      const u1 = Math.max(0, s - innerH);
      const u2 = Math.min(innerW, s);
      if (u2 > u1 + 0.3) {
        gline(layer, frameT + u1, frameT + s - u1, frameT + u2, frameT + s - u2);
      }
    }
  } else if (el.kind === 'sloped-tile-roof') {
    const layer = 'ELEMENTS';
    const ridgeH = Math.min(4.5, h * 0.1);
    const eaveH = Math.min(5.2, h * 0.12);
    const hipInset = Math.min(w * 0.16, h * 0.45);
    const slopeTopY = h - ridgeH;
    const slopeBotY = eaveH;
    const slopeH = Math.max(4, slopeTopY - slopeBotY);
    const topL = hipInset;
    const topR = w - hipInset;
    // Eave fascia + top ridge bar + sloped trapezoid outline
    grect(layer, -1, 0, w + 2, eaveH);
    grect(layer, topL - 1, slopeTopY, Math.max(4, topR - topL + 2), ridgeH);
    gline(layer, 0, slopeBotY, topL, slopeTopY);
    gline(layer, w, slopeBotY, topR, slopeTopY);
    // Horizontal overlapping tile courses
    const courses = Math.max(3, Math.min(14, Math.round(slopeH / 7.5)));
    for (let i = 1; i < courses; i++) {
      const t = i / courses;
      const cy = slopeBotY + slopeH * t;
      const lx = topL * t;
      const rx = w - (w - topR) * t;
      gline(layer, lx, cy, rx, cy);
    }
    // Vertical tile ribs
    const ribs = Math.max(4, Math.min(32, Math.round(w / 7.2)));
    for (let i = 1; i < ribs; i++) {
      const rx = (i * w) / ribs;
      let yEnd = slopeTopY;
      if (rx < topL && hipInset > 0.1) {
        yEnd = slopeBotY + slopeH * (rx / hipInset);
      } else if (rx > topR && hipInset > 0.1) {
        yEnd = slopeBotY + slopeH * ((w - rx) / hipInset);
      }
      if (yEnd > slopeBotY + 0.5) {
        gline(layer, rx, slopeBotY, rx, yEnd);
      }
    }
  } else if (el.kind === 'gable-roof-section') {
    const layer = 'ELEMENTS';
    const vergeT = Math.min(7, h * 0.16);
    const eaveH = Math.min(5.5, h * 0.14);
    const overhang = Math.min(6, w * 0.06);
    const innerL = overhang + vergeT * 0.85;
    const innerR = w - overhang - vergeT * 0.85;
    const innerApexY = h - vergeT * 1.15;
    // Eave fascia + outer gable slopes + inner gable triangle + gable louver vent
    grect(layer, overhang * 0.35, 0, Math.max(8, w - overhang * 0.7), eaveH);
    gline(layer, 0, eaveH, w / 2, h);
    gline(layer, w / 2, h, w, eaveH);
    gline(layer, innerL, eaveH, w / 2, innerApexY);
    gline(layer, w / 2, innerApexY, innerR, eaveH);
    const ventR = Math.min((innerApexY - eaveH) * 0.2, w * 0.075);
    const ventCy = eaveH + (innerApexY - eaveH) * 0.48;
    dxf.circle(layer, gx(w / 2), gy(ventCy), ventR);
    gline(layer, w / 2 - ventR * 0.8, ventCy, w / 2 + ventR * 0.8, ventCy);
  } else if (el.kind === 'hip-roof-section') {
    const layer = 'ELEMENTS';
    const ridgeH = Math.min(4.5, h * 0.11);
    const eaveH = Math.min(5.0, h * 0.12);
    const ridgeInset = w * 0.31;
    const ridgeL = ridgeInset;
    const ridgeR = w - ridgeInset;
    const frontL = w * 0.12;
    const frontR = w - w * 0.12;
    const slopeTop = h - ridgeH;
    const slopeBot = eaveH;
    grect(layer, -1.5, 0, w + 3, eaveH);
    grect(layer, ridgeL - 1.5, slopeTop, Math.max(4, ridgeR - ridgeL + 3), ridgeH);
    // Outer slopes + angled front hip ridge lines
    gline(layer, 0, slopeBot, ridgeL, slopeTop);
    gline(layer, w, slopeBot, ridgeR, slopeTop);
    gline(layer, frontL, slopeBot, ridgeL, slopeTop);
    gline(layer, frontR, slopeBot, ridgeR, slopeTop);
    // Horizontal tile courses across hipped planes
    const courses = Math.max(4, Math.min(12, Math.round((slopeTop - slopeBot) / 7.5)));
    for (let i = 1; i < courses; i++) {
      const t = i / courses;
      const cy = slopeTop - (slopeTop - slopeBot) * t;
      const lx = ridgeL * (1 - t);
      const rx = ridgeR + (w - ridgeR) * t;
      gline(layer, lx, cy, rx, cy);
    }
  } else if (el.kind === 'roof-terrace-planter') {
    const layer = 'ELEMENTS';
    const plantH = h * 0.42;
    const rimH = Math.min(3.5, h * 0.14);
    const baseH = Math.min(2.5, h * 0.1);
    const troughTop = h - plantH - rimH;
    grect(layer, -1.5, troughTop, w + 3, rimH);
    grect(layer, 0, baseH, w, Math.max(4, troughTop - baseH));
    grect(layer, 0, 0, w, baseH);
    const tufts = Math.max(6, Math.min(14, Math.round(w / 14)));
    const span = w * 0.9;
    const step = span / tufts;
    for (let i = 0; i < tufts; i++) {
      const cx = gx(w * 0.05 + step * (i + 0.5));
      dxf.arc(layer, cx, gy(h - plantH), Math.min(step * 0.52, plantH * 0.72), 0, 180);
    }
  } else if (el.kind === 'solar-water-heater') {
    const layer = 'ELEMENTS';
    const ventH = Math.min(4.5, h * 0.09);
    const tankH = Math.min(14, h * 0.28);
    const tankBot = h - ventH - tankH;
    const tankPad = w * 0.06;
    const tankW = Math.max(10, w - tankPad * 2);
    const colInset = w * 0.09;
    const colW = Math.max(10, w - colInset * 2);
    const colBot = Math.max(6, h * 0.16);
    const colH = Math.max(6, tankBot - colBot);
    // Horizontal cylindrical storage tank + vent pipe
    grect(layer, tankPad, tankBot, tankW, tankH);
    gline(layer, tankPad + tankW * 0.78, h - ventH, tankPad + tankW * 0.78, h);
    // Collector frame & parallel evacuated tubes
    grect(layer, colInset, colBot, colW, colH);
    const tubes = Math.max(8, Math.min(18, Math.round(colW / 4.2)));
    for (let i = 1; i < tubes; i++) {
      const tx = colInset + (colW * i) / tubes;
      gline(layer, tx, colBot, tx, tankBot);
    }
    // A-frame support legs
    gline(layer, tankPad + tankW * 0.12, tankBot, w * 0.08, 0);
    gline(layer, tankPad + tankW * 0.88, tankBot, w * 0.92, 0);
    gline(layer, w * 0.08, 1.5, w * 0.92, 1.5);
  } else if (el.kind === 'roof-access-hatch') {
    const layer = 'ELEMENTS';
    const lidH = Math.min(6.5, h * 0.22);
    const flangeH = Math.min(3.6, h * 0.12);
    const over = Math.min(4, w * 0.08);
    const curbW = Math.max(8, w - over * 2);
    const curbH = Math.max(8, h - lidH - flangeH);
    const pad = Math.min(curbW, curbH) * 0.16;
    grect(layer, 0, h - lidH, w, lidH);
    grect(layer, over, flangeH, curbW, curbH);
    grect(layer, over + pad, flangeH + pad, Math.max(4, curbW - pad * 2), Math.max(4, curbH - pad * 2));
    grect(layer, 0, 0, w, flangeH);
    // Front locking handle
    const hw = curbW * 0.26;
    grect(layer, w / 2 - hw / 2, flangeH + curbH * 0.52, hw, Math.max(2, curbH * 0.09));
  } else if (el.kind === 'beam-projection') {
    const layer = 'ELEMENTS';
    const topRevealH = Math.max(1.5, h * 0.14);
    const soffitH = Math.max(2.5, h * 0.24);
    const fasciaH = Math.max(2, h - topRevealH - soffitH);
    const corbelW = Math.min(w * 0.1, 7);
    // Main projecting fascia & soffit return
    grect(layer, 0, soffitH, w, topRevealH + fasciaH);
    grect(layer, corbelW * 0.35, 0, Math.max(4, w - corbelW * 0.7), soffitH);
    gline(layer, 0, h - topRevealH, w, h - topRevealH);
    gline(layer, corbelW * 0.5, soffitH + fasciaH * 0.28, w - corbelW * 0.5, soffitH + fasciaH * 0.28);
    // End corbel chamfers & joint ticks
    gline(layer, 0, soffitH, 0, soffitH * 0.15);
    gline(layer, 0, soffitH * 0.15, corbelW * 0.55, soffitH * 0.15);
    gline(layer, corbelW * 0.55, soffitH * 0.15, corbelW, soffitH);
    gline(layer, w, soffitH, w, soffitH * 0.15);
    gline(layer, w, soffitH * 0.15, w - corbelW * 0.55, soffitH * 0.15);
    gline(layer, w - corbelW * 0.55, soffitH * 0.15, w - corbelW, soffitH);
    gline(layer, corbelW, soffitH, corbelW, h - topRevealH);
    gline(layer, w - corbelW, soffitH, w - corbelW, h - topRevealH);
  } else if (el.kind === 'pilaster') {
    const layer = 'ELEMENTS';
    const sideW = Math.min(w * 0.14, 1.8);
    const capH = Math.min(h * 0.085, 7);
    const baseH = Math.min(h * 0.09, 8);
    const neckH = capH * 0.34;
    const shaftH = Math.max(4, h - capH - baseH);
    const faceW = Math.max(3, w - sideW * 2);
    const insetX = Math.max(2, faceW * 0.22);
    const insetY = Math.max(3, shaftH * 0.045);
    // Outer shaft, top cap, and base plinth
    grect(layer, 0, baseH, w, shaftH);
    grect(layer, sideW, baseH, faceW, shaftH);
    grect(layer, 0, h - (capH - neckH), w, capH - neckH);
    grect(layer, sideW, h - capH, faceW, neckH);
    grect(layer, sideW, baseH * 0.62, faceW, baseH * 0.38);
    grect(layer, 0, 0, w, baseH * 0.62);
    // Recessed vertical panel & flutes
    if (faceW - insetX * 2 > 2 && shaftH - insetY * 2 > 4) {
      const pw = faceW - insetX * 2;
      const ph = shaftH - insetY * 2;
      grect(layer, sideW + insetX, baseH + insetY, pw, ph);
      gline(layer, sideW + insetX + pw * 0.35, baseH + insetY, sideW + insetX + pw * 0.35, baseH + insetY + ph);
      gline(layer, sideW + insetX + pw * 0.65, baseH + insetY, sideW + insetX + pw * 0.65, baseH + insetY + ph);
    }
  } else if (el.kind === 'column-capital') {
    const layer = 'ELEMENTS';
    const abacusH = h * 0.3;
    const echinusH = h * 0.38;
    const ringH = h * 0.14;
    const seatH = Math.max(1.5, h - abacusH - echinusH - ringH);
    const echTop = w * 0.04;
    const echBot = w * 0.16;
    const ringIn = w * 0.13;
    const seatIn = w * 0.19;
    // Top abacus slab
    grect(layer, 0, h - abacusH, w, abacusH);
    gline(layer, 0, h - abacusH * 0.52, w, h - abacusH * 0.52);
    // Flared echinus trapezoid
    const echTopY = h - abacusH;
    const echBotY = seatH + ringH;
    gline(layer, echTop, echTopY, echBot, echBotY);
    gline(layer, w - echTop, echTopY, w - echBot, echBotY);
    gline(layer, echBot, echBotY, w - echBot, echBotY);
    gline(layer, w * 0.33, echTopY, w * 0.36, echBotY);
    gline(layer, w * 0.67, echTopY, w * 0.64, echBotY);
    // Astragal necking ring & bottom shaft seat collar
    grect(layer, ringIn, seatH, Math.max(4, w - ringIn * 2), ringH);
    grect(layer, seatIn, 0, Math.max(4, w - seatIn * 2), seatH);
  } else if (el.kind === 'plinth-band') {
    const layer = 'ELEMENTS';
    const copingH = Math.max(2.5, h * 0.2);
    const toeH = Math.max(2, h * 0.14);
    const bodyH = Math.max(4, h - copingH - toeH);
    const midY = toeH + bodyH * 0.5;
    grect(layer, 0, h - copingH, w, copingH);
    grect(layer, 0, toeH, w, bodyH);
    grect(layer, 0, 0, w, toeH);
    gline(layer, 0, midY, w, midY);
    const numBlocks = Math.max(2, Math.round(w / 24));
    const bw = w / numBlocks;
    for (let i = 1; i < numBlocks; i++) {
      const jx = i * bw;
      gline(layer, jx, midY, jx, toeH + bodyH);
    }
    for (let i = 0; i < numBlocks; i++) {
      const jx = (i + 0.5) * bw;
      if (jx > 1 && jx < w - 1) {
        gline(layer, jx, toeH, jx, midY);
      }
    }
  } else if (el.kind === 'corner-pillar-groove') {
    const layer = 'ELEMENTS';
    const capH = Math.min(h * 0.095, 8.5);
    const baseH = Math.min(h * 0.11, 10);
    const capTopH = capH * 0.58;
    const baseBotH = baseH * 0.6;
    const capOver = Math.min(w * 0.08, 1.6);
    const shaftW = Math.max(6, w - capOver * 2);
    const shaftH = Math.max(8, h - capH - baseH);
    const returnW = Math.max(2.5, shaftW * 0.16);
    const frontW = Math.max(4, shaftW - returnW);
    const groovePadY = Math.max(4, shaftH * 0.045);
    const grooveH = Math.max(4, shaftH - groovePadY * 2);
    const grooveW = Math.max(1.2, frontW * 0.095);
    // Stepped cap, shaft, corner return line, and stepped base
    grect(layer, 0, h - capTopH, w, capTopH);
    grect(layer, capOver * 0.55, h - capH, shaftW + capOver * 0.9, capH - capTopH);
    grect(layer, capOver, baseH, shaftW, shaftH);
    gline(layer, capOver + frontW, baseH, capOver + frontW, baseH + shaftH);
    grect(layer, capOver * 0.55, baseBotH, shaftW + capOver * 0.9, baseH - baseBotH);
    grect(layer, 0, 0, w, baseBotH);
    // 3 vertical architectural grooves
    gline(layer, capOver, baseH + groovePadY, capOver + frontW, baseH + groovePadY);
    gline(layer, capOver, baseH + groovePadY + grooveH, capOver + frontW, baseH + groovePadY + grooveH);
    for (const frac of [0.26, 0.5, 0.74]) {
      grect(layer, capOver + frontW * frac - grooveW / 2, baseH + groovePadY, grooveW, grooveH);
    }
  } else if (el.kind === 'hopper-window') {
    const layer = 'OPENINGS';
    const frameT = Math.min(w * 0.08, h * 0.12, 2.6);
    const sashT = frameT * 0.62;
    const gx = frameT + sashT;
    const gy = frameT + sashT;
    const gw = Math.max(4, w - gx * 2);
    const gh = Math.max(4, h - gy * 2);
    grect(layer, 0, 0, w, h);
    grect(layer, frameT, frameT, Math.max(4, w - frameT * 2), Math.max(4, h - frameT * 2));
    grect(layer, gx, gy, gw, gh);
    // Upward inverted-V hopper swing lines (bottom-hung)
    gline(layer, gx, gy, gx + gw / 2, gy + gh);
    gline(layer, gx + gw / 2, gy + gh, gx + gw, gy);
    // Bottom hinge strip
    grect(layer, frameT + (w - frameT * 2) * 0.12, frameT, (w - frameT * 2) * 0.76, frameT * 0.65);
  } else if (el.kind === 'tilt-and-turn-window') {
    const layer = 'OPENINGS';
    const frameT = Math.min(w * 0.085, h * 0.075, 2.8);
    const sashT = frameT * 0.65;
    const gx = frameT + sashT;
    const gy = frameT + sashT;
    const gw = Math.max(4, w - gx * 2);
    const gh = Math.max(4, h - gy * 2);
    grect(layer, 0, 0, w, h);
    grect(layer, frameT, frameT, Math.max(4, w - frameT * 2), Math.max(4, h - frameT * 2));
    grect(layer, gx, gy, gw, gh);
    // Turn triangle (pointing to right handle)
    gline(layer, gx, gy + gh, gx + gw, gy + gh / 2);
    gline(layer, gx + gw, gy + gh / 2, gx, gy);
    // Tilt inverted-V (pointing to top center)
    gline(layer, gx, gy, gx + gw / 2, gy + gh);
    gline(layer, gx + gw / 2, gy + gh, gx + gw, gy);
  } else if (el.kind === 'oriel-window') {
    const layer = 'OPENINGS';
    const hoodH = h * 0.09;
    const corbelH = h * 0.21;
    const apronH = h * 0.1;
    const bodyH = Math.max(6, h - hoodH - apronH - corbelH);
    const bayIn = w * 0.04;
    const bayW = Math.max(8, w - bayIn * 2);
    const frameT = Math.min(bayW * 0.055, 2.5);
    const paneCount = clampDivisions(el.divisions ?? 3);
    // Hood cornice cap, glazed bay body, apron, and mullions
    grect(layer, 0, h - hoodH, w, hoodH);
    grect(layer, bayIn, corbelH + apronH, bayW, bodyH);
    grect(layer, bayIn + frameT, corbelH + apronH + frameT, Math.max(4, bayW - frameT * 2), Math.max(4, bodyH - frameT * 2));
    const gw = Math.max(4, bayW - frameT * 2);
    const gh = Math.max(4, bodyH - frameT * 2);
    const gBot = corbelH + apronH + frameT;
    gline(layer, bayIn + frameT, gBot + gh * 0.74, bayIn + frameT + gw, gBot + gh * 0.74);
    for (let i = 1; i < paneCount; i++) {
      const mx = bayIn + frameT + (gw * i) / paneCount;
      gline(layer, mx, gBot, mx, gBot + gh);
    }
    grect(layer, bayIn * 0.4, corbelH, w - bayIn * 0.8, apronH);
    // Twin supporting corbel brackets below apron
    const cw = bayW * 0.17;
    for (const frac of [0.2, 0.8]) {
      const cx = bayIn + bayW * frac - cw / 2;
      gline('ELEMENTS', cx, corbelH, cx + cw * 0.5, 0);
      gline('ELEMENTS', cx + cw, corbelH, cx + cw * 0.5, 0);
      gline('ELEMENTS', cx, corbelH, cx + cw, corbelH);
    }
  } else if (el.kind === 'clerestory-window') {
    const layer = 'OPENINGS';
    const headH = Math.max(2, h * 0.16);
    const sillH = Math.max(2, h * 0.16);
    const jambW = Math.min(w * 0.04, 2.5);
    const gw = Math.max(4, w - jambW * 2);
    const gh = Math.max(3, h - headH - sillH);
    const paneCount = clampDivisions(el.divisions ?? 4);
    grect(layer, 0, 0, w, h);
    grect(layer, jambW, sillH, gw, gh);
    for (let i = 1; i < paneCount; i++) {
      const mx = jambW + (gw * i) / paneCount;
      gline(layer, mx, sillH, mx, sillH + gh);
    }
  } else if (el.kind === 'square-bay-window') {
    const layer = 'OPENINGS';
    const capH = h * 0.11;
    const sillH = h * 0.1;
    const bodyH = Math.max(6, h - capH - sillH);
    const sideW = w * 0.16;
    const postW = Math.max(2, w * 0.042);
    const frameT = Math.min(bodyH * 0.07, 2.2);
    const frontX = sideW + postW * 0.5;
    const frontW = Math.max(4, w - sideW * 2 - postW);
    const frontPanes = clampDivisions(el.divisions ?? 2);
    // Flat square cap, base sill, body, and 90-degree corner posts
    grect(layer, 0, h - capH, w, capH);
    grect(layer, 0, 0, w, sillH);
    grect(layer, 0, sillH, w, bodyH);
    grect(layer, sideW - postW * 0.5, sillH, postW, bodyH);
    grect(layer, w - sideW - postW * 0.5, sillH, postW, bodyH);
    // Side return glazing & flat front glazing + transom
    const gBot = sillH + frameT;
    const gh = Math.max(3, bodyH - frameT * 2);
    grect(layer, frameT * 0.6, gBot, Math.max(2, sideW - postW * 0.5 - frameT * 0.6), gh);
    grect(layer, frontX, gBot, frontW, gh);
    grect(layer, w - sideW + postW * 0.5, gBot, Math.max(2, sideW - postW * 0.5 - frameT * 0.6), gh);
    gline(layer, frameT * 0.6, gBot + gh * 0.75, w - frameT * 0.6, gBot + gh * 0.75);
    for (let i = 1; i < frontPanes; i++) {
      const mx = frontX + (frontW * i) / frontPanes;
      gline(layer, mx, gBot, mx, gBot + gh);
    }
  } else if (el.kind === 'pivot-door') {
    const layer = 'OPENINGS';
    const frameT = Math.min(w * 0.075, h * 0.035, 2.8);
    const leafW = Math.max(6, w - frameT * 2);
    const leafH = Math.max(12, h - frameT);
    const pivotX = frameT + leafW * 0.22;
    const handleX = frameT + leafW * 0.84;
    grect(layer, 0, 0, w, h);
    grect(layer, frameT, 0, leafW, leafH);
    // Offset vertical pivot axis & pivot pins
    gline(layer, pivotX, 0, pivotX, leafH);
    grect(layer, pivotX - leafW * 0.04, 0, leafW * 0.08, frameT * 0.85);
    grect(layer, pivotX - leafW * 0.04, leafH - frameT * 0.85, leafW * 0.08, frameT * 0.85);
    // Tall vertical pull bar handle
    gline(layer, handleX, leafH * 0.18, handleX, leafH * 0.84);
  } else if (el.kind === 'bi-fold-door') {
    const layer = 'OPENINGS';
    const trackH = Math.max(2.5, h * 0.045);
    const jambW = Math.min(w * 0.045, 2.6);
    const innerW = Math.max(6, w - jambW * 2);
    const innerH = Math.max(10, h - trackH);
    const leafCount = Math.max(2, clampDivisions(el.divisions ?? 3));
    const leafW = innerW / leafCount;
    grect(layer, 0, 0, w, h);
    grect(layer, 0, h - trackH, w, trackH);
    for (let i = 0; i < leafCount; i++) {
      const lx = jambW + i * leafW;
      grect(layer, lx, 0, leafW, innerH);
      const isEven = i % 2 === 0;
      const xPeak = isEven ? lx + leafW : lx;
      const xBase = isEven ? lx : lx + leafW;
      // Folding V-lines per leaf
      gline(layer, xBase, innerH * 0.12, xPeak, innerH * 0.5);
      gline(layer, xPeak, innerH * 0.5, xBase, innerH * 0.88);
    }
  } else if (el.kind === 'pocket-sliding-door') {
    const layer = 'OPENINGS';
    const trackH = Math.max(3, h * 0.055);
    const jambW = Math.min(w * 0.085, 2.8);
    const leafW = Math.max(6, w - jambW * 2);
    const leafH = Math.max(12, h - trackH);
    grect(layer, 0, 0, w, h);
    grect(layer, 0, h - trackH, w, trackH);
    grect(layer, jambW, 0, leafW, leafH);
    // Wall-pocket entry line & sliding arrow
    gline(layer, jambW + 2, 0, jambW + 2, leafH);
    const ay = leafH * 0.66;
    gline(layer, jambW + leafW * 0.72, ay, jambW + leafW * 0.24, ay);
    gline(layer, jambW + leafW * 0.24, ay, jambW + leafW * 0.35, ay + 2.5);
    gline(layer, jambW + leafW * 0.24, ay, jambW + leafW * 0.35, ay - 2.5);
    // Recessed pocket pull
    grect(layer, jambW + leafW * 0.82, leafH * 0.46, Math.max(1.8, leafW * 0.09), leafH * 0.11);
  } else if (el.kind === 'six-panel-door') {
    const layer = 'OPENINGS';
    const frameT = Math.min(w * 0.09, h * 0.04, 3);
    const leafW = Math.max(6, w - frameT * 2);
    const leafH = Math.max(12, h - frameT);
    const stileW = leafW * 0.14;
    const midW = leafW * 0.1;
    const colW = Math.max(2, (leafW - stileW * 2 - midW) / 2);
    const botRail = leafH * 0.11;
    const lockRail = leafH * 0.095;
    const railGap = leafH * 0.055;
    const topRail = leafH * 0.08;
    const availH = Math.max(6, leafH - topRail - railGap - lockRail - botRail);
    const r3H = availH * 0.36;
    const r2H = availH * 0.45;
    const r1H = availH * 0.19;
    const r3Y = botRail;
    const r2Y = r3Y + r3H + lockRail;
    const r1Y = r2Y + r2H + railGap;
    grect(layer, 0, 0, w, h);
    grect(layer, frameT, 0, leafW, leafH);
    for (const [ry, rh] of [[r3Y, r3H], [r2Y, r2H], [r1Y, r1H]]) {
      grect(layer, frameT + stileW, ry, colW, rh);
      grect(layer, frameT + stileW + colW + midW, ry, colW, rh);
    }
  } else if (el.kind === 'vision-slit-door') {
    const layer = 'OPENINGS';
    const frameT = Math.min(w * 0.09, h * 0.04, 3);
    const leafW = Math.max(6, w - frameT * 2);
    const leafH = Math.max(12, h - frameT);
    const slitW = Math.max(4, leafW * 0.18);
    const slitH = leafH * 0.74;
    const slitX = frameT + leafW * 0.28;
    const slitY = leafH * 0.15;
    grect(layer, 0, 0, w, h);
    grect(layer, frameT, 0, leafW, leafH);
    grect(layer, slitX, slitY, slitW, slitH);
    // Vertical pull handle
    gline(layer, frameT + leafW * 0.82, leafH * 0.39, frameT + leafW * 0.82, leafH * 0.63);
  } else if (el.kind === 'picket-gate') {
    const layer = 'ELEMENTS';
    const postW = Math.min(w * 0.05, 4.5);
    const railH = h * 0.08;
    const tipH = h * 0.11;
    const innerW = Math.max(8, w - postW * 2);
    const topRailY = h - h * 0.24 - railH;
    const botRailY = h - h * 0.78 - railH;
    // Outer hanging posts & two horizontal rails
    grect(layer, 0, 0, postW, h - tipH * 0.35);
    grect(layer, w - postW, 0, postW, h - tipH * 0.35);
    grect(layer, postW, topRailY, innerW, railH);
    grect(layer, postW, botRailY, innerW, railH);
    // Pointed vertical pickets
    const count = Math.max(8, Math.min(18, Math.round(innerW / 5.5)));
    const slotW = innerW / count;
    const pw = slotW * 0.62;
    for (let i = 0; i < count; i++) {
      const px = postW + i * slotW + (slotW - pw) / 2;
      const shoulderY = h - tipH;
      gline(layer, px, 2, px, shoulderY);
      gline(layer, px, shoulderY, px + pw / 2, h);
      gline(layer, px + pw / 2, h, px + pw, shoulderY);
      gline(layer, px + pw, shoulderY, px + pw, 2);
      gline(layer, px, 2, px + pw, 2);
    }
    gline(layer, w / 2, 2, w / 2, h - tipH);
  } else if (el.kind === 'mesh-gate') {
    const layer = 'ELEMENTS';
    const tubeW = Math.min(w * 0.04, 3.2);
    const midPostW = tubeW * 0.9;
    const cx = w / 2;
    const innerH = Math.max(8, h - tubeW * 2);
    // Tubular perimeter frame, center meeting stiles & horizontal mid rail
    grect(layer, 0, 0, w, h);
    grect(layer, tubeW, tubeW, Math.max(4, cx - midPostW - tubeW), innerH);
    grect(layer, cx + midPostW, tubeW, Math.max(4, w - tubeW - (cx + midPostW)), innerH);
    grect(layer, tubeW, h * 0.5 - tubeW * 0.42, w - tubeW * 2, tubeW * 0.85);
    // Diamond wire mesh diagonals inside left & right bays
    const step = 8;
    const drawMesh = (rx: number, rw: number) => {
      for (let c = -rw + step * 0.5; c < innerH; c += step) {
        const xs = Math.max(0, -c);
        const xe = Math.min(rw, innerH - c);
        if (xe > xs + 0.5) gline(layer, rx + xs, tubeW + xs + c, rx + xe, tubeW + xe + c);
      }
      for (let d = step * 0.5; d < rw + innerH; d += step) {
        const xs = Math.max(0, d - innerH);
        const xe = Math.min(rw, d);
        if (xe > xs + 0.5) gline(layer, rx + xs, tubeW + d - xs, rx + xe, tubeW + d - xe);
      }
    };
    drawMesh(tubeW, Math.max(4, cx - midPostW - tubeW));
    drawMesh(cx + midPostW, Math.max(4, w - tubeW - (cx + midPostW)));
  } else if (el.kind === 'cantilever-gate') {
    const layer = 'ELEMENTS';
    const clearH = h * 0.13;
    const beamH = h * 0.085;
    const topH = h * 0.06;
    const postW = w * 0.028;
    const splitX = w * 0.7;
    const bodyBot = clearH + beamH;
    const bodyTop = h - topH;
    // Main span frame + heavy bottom cantilever C-rail
    grect(layer, 0, clearH, w, beamH);
    grect(layer, 0, bodyTop, splitX, topH);
    grect(layer, 0, clearH, postW, h - clearH);
    grect(layer, splitX - postW, clearH, postW, h - clearH);
    gline(layer, 0, (bodyBot + bodyTop) / 2, splitX, (bodyBot + bodyTop) / 2);
    // Vertical pickets in main span
    const spanW = Math.max(8, splitX - postW * 2);
    const bars = Math.max(7, Math.min(18, Math.round(spanW / 6)));
    for (let i = 1; i <= bars; i++) {
      const bx = postW + (spanW * i) / (bars + 1);
      gline(layer, bx, bodyBot, bx, bodyTop);
    }
    // Triangular counterbalance tail truss + twin pedestal carriages (no driveway ground track)
    gline(layer, splitX - postW * 0.5, h - topH * 0.5, w - postW * 0.5, bodyBot);
    gline(layer, (splitX + w) / 2, bodyBot, (splitX + w) / 2, (bodyBot + h) / 2);
    gline(layer, splitX, bodyBot, (splitX + w) / 2, (bodyBot + h) / 2);
    for (const px of [splitX + w * 0.05, w - w * 0.08]) {
      grect(layer, px - w * 0.02, 0, w * 0.04, clearH);
    }
  } else if (el.kind === 'garden-gate') {
    const layer = 'ELEMENTS';
    const stileW = w * 0.12;
    const railH = h * 0.1;
    const innerW = Math.max(6, w - stileW * 2);
    const botRailY = h * 0.12;
    const topRailY = h - h * 0.14 - railH;
    // Outer stiles, planks, horizontal rails & Z-frame diagonal brace
    grect(layer, 0, 0, stileW, h);
    grect(layer, w - stileW, 0, stileW, h);
    grect(layer, stileW, h * 0.02, innerW, h * 0.94);
    for (let i = 1; i < 6; i++) {
      const px = stileW + (innerW * i) / 6;
      gline(layer, px, h * 0.02, px, h * 0.96);
    }
    grect(layer, stileW, topRailY, innerW, railH);
    grect(layer, stileW, botRailY, innerW, railH);
    gline(layer, stileW, botRailY + railH, stileW + innerW - railH * 0.8, topRailY);
    gline(layer, stileW + railH * 0.8, botRailY + railH, stileW + innerW, topRailY);
  } else if (el.kind === 'recessed-balcony') {
    const layer = 'ELEMENTS';
    const sideWallW = Math.min(w * 0.14, 10);
    const revealW = Math.min(w * 0.08, 6);
    const topLintelH = Math.min(h * 0.1, 7.5);
    const soffitDepthH = Math.min(h * 0.075, 6);
    const slabH = Math.min(h * 0.09, 7);
    const railH = Math.min(h * 0.42, 42);
    const openW = Math.max(8, w - sideWallW * 2);
    // Outer recessed walls, lintel & bottom slab
    grect(layer, 0, h - topLintelH, w, topLintelH);
    grect(layer, 0, slabH, sideWallW, h - topLintelH - slabH);
    grect(layer, w - sideWallW, slabH, sideWallW, h - topLintelH - slabH);
    grect(layer, 0, 0, w, slabH);
    // Deep-reveal side walls & recessed ceiling soffit lines
    gline(layer, sideWallW, h - topLintelH, sideWallW + revealW, h - topLintelH - soffitDepthH);
    gline(layer, w - sideWallW, h - topLintelH, w - sideWallW - revealW, h - topLintelH - soffitDepthH);
    gline(layer, sideWallW + revealW, h - topLintelH - soffitDepthH, w - sideWallW - revealW, h - topLintelH - soffitDepthH);
    gline(layer, sideWallW + revealW, slabH, sideWallW + revealW, h - topLintelH - soffitDepthH);
    gline(layer, w - sideWallW - revealW, slabH, w - sideWallW - revealW, h - topLintelH - soffitDepthH);
    // Recessed 3-panel door & inset glass railing
    const doorX = sideWallW + revealW + 4;
    const doorW = Math.max(6, openW - revealW * 2 - 8);
    const doorH = Math.max(8, h - topLintelH - soffitDepthH - slabH - 4);
    grect(layer, doorX, slabH, doorW, doorH);
    gline(layer, doorX + doorW / 3, slabH, doorX + doorW / 3, slabH + doorH);
    gline(layer, doorX + (doorW * 2) / 3, slabH, doorX + (doorW * 2) / 3, slabH + doorH);
    grect(layer, sideWallW, slabH, openW, Math.max(4, railH - slabH));
    grect(layer, sideWallW, railH - 2, openW, 2);
  } else if (el.kind === 'jaali-front-balcony') {
    const layer = 'ELEMENTS';
    const topCapH = Math.min(h * 0.08, 5.5);
    const slabH = Math.min(h * 0.11, 8);
    const railH = Math.min(h * 0.44, 42);
    const handrailH = 2.4;
    const jaaliH = Math.max(6, railH - slabH - handrailH);
    // Top cap & bottom slab
    grect(layer, 0, h - topCapH, w, topCapH);
    grect(layer, 0, 0, w, slabH);
    // Recessed sliding door behind
    const doorPad = w * 0.1;
    const doorH = Math.max(8, h - topCapH - slabH - 6);
    grect(layer, doorPad, slabH, w - doorPad * 2, doorH);
    gline(layer, doorPad + (w - doorPad * 2) / 3, railH, doorPad + (w - doorPad * 2) / 3, slabH + doorH);
    gline(layer, doorPad + ((w - doorPad * 2) * 2) / 3, railH, doorPad + ((w - doorPad * 2) * 2) / 3, slabH + doorH);
    // Full-width CNC jaali railing with 3 diamond-lattice bays
    grect(layer, 0, slabH, w, jaaliH);
    grect(layer, 0, slabH + jaaliH, w, handrailH);
    const bays = 3;
    const postW = Math.max(2.5, w * 0.025);
    const bayW = (w - postW * (bays + 1)) / bays;
    for (let b = 0; b < bays; b++) {
      const bx = postW + b * (bayW + postW);
      grect(layer, bx, slabH + 2, bayW, Math.max(4, jaaliH - 4));
      const cols = 3;
      const rows = 2;
      const cw = bayW / cols;
      const ch = Math.max(4, jaaliH - 4) / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cx = bx + (c + 0.5) * cw;
          const cy = slabH + 2 + (r + 0.5) * ch;
          gline(layer, cx, cy - ch * 0.45, cx + cw * 0.45, cy);
          gline(layer, cx + cw * 0.45, cy, cx, cy + ch * 0.45);
          gline(layer, cx, cy + ch * 0.45, cx - cw * 0.45, cy);
          gline(layer, cx - cw * 0.45, cy, cx, cy - ch * 0.45);
        }
      }
    }
  } else if (el.kind === 'terrace-balcony') {
    const layer = 'ELEMENTS';
    const endPierW = Math.min(w * 0.08, 8);
    const parapetH = Math.min(h * 0.44, 42);
    const copingH = 3.5;
    const slabH = Math.min(h * 0.09, 7);
    const doorPad = endPierW + w * 0.04;
    const doorW = Math.max(10, w - doorPad * 2);
    const doorH = Math.max(8, h - parapetH - h * 0.1);
    // Wide 4-panel glazed doors behind parapet
    grect(layer, doorPad, parapetH, doorW, doorH);
    for (const frac of [0.25, 0.5, 0.75]) {
      gline(layer, doorPad + doorW * frac, parapetH, doorPad + doorW * frac, parapetH + doorH);
    }
    // Solid parapet wall + end pilasters + coping + bottom slab
    grect(layer, 0, 0, w, slabH);
    grect(layer, 0, slabH, w, parapetH - slabH - copingH);
    grect(layer, 0, slabH, endPierW, parapetH - slabH - copingH);
    grect(layer, w - endPierW, slabH, endPierW, parapetH - slabH - copingH);
    grect(layer, -1.5, parapetH - copingH, w + 3, copingH);
    // Integrated front terrace planter box + CAD foliage arcs
    const pMargin = Math.max(endPierW * 1.15, w * 0.11);
    const pW = Math.max(10, w - pMargin * 2);
    const pH = Math.min((parapetH - slabH - copingH) * 0.72, 18);
    const pTopY = parapetH + 1.5;
    grect(layer, pMargin, pTopY - pH, pW, pH - 2.5);
    grect(layer, pMargin - 1.5, pTopY - 2.5, pW + 3, 2.5);
    const tufts = Math.max(6, Math.min(12, Math.round(pW / 14)));
    const step = (pW * 0.9) / tufts;
    for (let i = 0; i < tufts; i++) {
      const cx = pMargin + pW * 0.05 + step * (i + 0.5);
      dxf.arc(layer, gx(cx), gy(pTopY), Math.min(step * 0.55, 7), 0, 180);
    }
  } else if (el.kind === 'pergola-planter-balcony') {
    const layer = 'ELEMENTS';
    const rafterH = Math.min(h * 0.085, 6.8);
    const girderH = Math.min(h * 0.06, 4.8);
    const overhang = Math.min(w * 0.065, 4.5);
    const postW = Math.min(w * 0.068, 4.8);
    const planterH = Math.min(h * 0.19, 17);
    const railH = Math.min(h * 0.44, 42);
    const innerLeft = overhang + postW;
    const innerW = Math.max(8, w - (overhang + postW) * 2);
    // Overhanging pergola rafters + tie girder + twin corner posts
    const rafCount = Math.max(6, Math.min(16, Math.round(w / 10)));
    const rafW = (w / rafCount) * 0.42;
    const rafStep = (w - rafW) / (rafCount - 1);
    for (let i = 0; i < rafCount; i++) {
      grect(layer, i * rafStep, h - rafterH, rafW, rafterH);
    }
    grect(layer, overhang * 0.35, h - rafterH - girderH, w - overhang * 0.7, girderH);
    grect(layer, overhang, planterH, postW, h - rafterH - girderH - planterH);
    grect(layer, w - overhang - postW, planterH, postW, h - rafterH - girderH - planterH);
    // Recessed sliding door behind & glass railing
    const doorPad = innerW * 0.07;
    grect(layer, innerLeft + doorPad, planterH, innerW - doorPad * 2, h - rafterH - girderH - planterH - 4);
    gline(layer, innerLeft + innerW / 2, planterH, innerLeft + innerW / 2, h - rafterH - girderH - 4);
    grect(layer, innerLeft, planterH, innerW, Math.max(4, railH - planterH));
    grect(layer, innerLeft, railH - 2, innerW, 2);
    // Bottom front-edge planter box + CAD greenery foliage arcs
    const pOuterX = overhang * 0.35;
    const pOuterW = w - overhang * 0.7;
    grect(layer, pOuterX, 0, pOuterW, planterH - 2.5);
    grect(layer, pOuterX - 1.5, planterH - 2.5, pOuterW + 3, 2.5);
    const tufts = Math.max(5, Math.min(10, Math.round(pOuterW / 14)));
    const step = (pOuterW * 0.88) / tufts;
    for (let i = 0; i < tufts; i++) {
      const cx = pOuterX + pOuterW * 0.06 + step * (i + 0.5);
      dxf.arc(layer, gx(cx), gy(planterH), Math.min(step * 0.55, 6.5), 0, 180);
    }
  } else if (el.kind === 'cast-iron-ornate-railing') {
    const layer = 'ELEMENTS';
    const postW = Math.min(w * 0.055, 3.2);
    const spearH = Math.min(h * 0.17, 5.5);
    const railH = Math.min(h * 0.065, 2.0);
    const friezeH = Math.min(h * 0.16, 5.5);
    const botClear = Math.min(h * 0.075, 2.5);
    const topRailBot = h - spearH - railH;
    const friezeBot = topRailBot - friezeH - railH;
    // End newel posts with finial circles & horizontal rails
    grect(layer, 0, 0, postW, h - spearH + 1);
    grect(layer, w - postW, 0, postW, h - spearH + 1);
    dxf.circle(layer, gx(postW / 2), gy(h - spearH + postW * 0.8), postW * 0.5);
    dxf.circle(layer, gx(w - postW / 2), gy(h - spearH + postW * 0.8), postW * 0.5);
    grect(layer, 0, topRailBot, w, railH);
    grect(layer, 0, friezeBot, w, railH);
    grect(layer, 0, botClear, w, railH);
    // Vertical pickets with spearhead diamonds & frieze rings
    const innerW = Math.max(8, w - postW * 2);
    const pickets = Math.max(5, Math.min(20, Math.floor(innerW / 6.2)));
    const step = innerW / (pickets + 1);
    for (let i = 0; i < pickets; i++) {
      const px = postW + step * (i + 1);
      gline(layer, px, botClear + railH, px, h - spearH);
      gline(layer, px, h, px + 1.5, h - spearH / 2);
      gline(layer, px + 1.5, h - spearH / 2, px, h - spearH);
      gline(layer, px, h - spearH, px - 1.5, h - spearH / 2);
      gline(layer, px - 1.5, h - spearH / 2, px, h);
    }
    for (let i = 0; i < pickets - 1; i++) {
      const cx = postW + step * (i + 1.5);
      dxf.circle(layer, gx(cx), gy(friezeBot + railH + friezeH / 2), Math.min(step * 0.32, friezeH * 0.35));
    }
  } else if (el.kind === 'wood-ms-hybrid-railing') {
    const layer = 'ELEMENTS';
    const woodH = Math.min(h * 0.14, 3.6);
    const neckH = Math.min(h * 0.065, 2.0);
    const subH = Math.min(h * 0.065, 1.8);
    const botH = Math.min(h * 0.08, 2.2);
    const botClear = Math.min(h * 0.07, 2.2);
    const postW = Math.min(w * 0.048, 2.4);
    const subY = h - woodH - neckH - subH;
    // Wooden top handrail + MS sub-rail + MS bottom rail
    grect(layer, -1, h - woodH, w + 2, woodH);
    grect(layer, 1, subY, w - 2, subH);
    grect(layer, 1, botClear, w - 2, botH);
    const spans = Math.max(2, Math.min(4, Math.round(w / 44)));
    for (let i = 0; i <= spans; i++) {
      const px = i === 0 ? 1 : i === spans ? w - postW - 1 : ((w - postW) * i) / spans;
      grect(layer, px, 0, postW, subY + subH);
      grect(layer, px + postW * 0.25, subY + subH, postW * 0.5, neckH);
      if (i < spans) {
        const nextPx = i + 1 === spans ? w - postW - 1 : ((w - postW) * (i + 1)) / spans;
        const bayW = Math.max(4, nextPx - (px + postW));
        const bars = Math.max(4, Math.min(10, Math.round(bayW / 5.2)));
        const step = bayW / (bars + 1);
        for (let b = 0; b < bars; b++) {
          const bx = px + postW + step * (b + 1);
          gline(layer, bx, botClear + botH, bx, subY);
        }
      }
    }
  } else if (el.kind === 'glass-posts-railing') {
    const layer = 'ELEMENTS';
    const topH = Math.min(h * 0.095, 2.4);
    const stemH = Math.min(h * 0.06, 2.0);
    const postW = Math.min(w * 0.05, 2.6);
    const baseH = Math.min(h * 0.065, 2.2);
    const postTop = h - topH - stemH;
    grect(layer, -1, h - topH, w + 2, topH);
    const bays = Math.max(2, Math.min(5, Math.round(w / 36)));
    for (let i = 0; i <= bays; i++) {
      const px = i === 0 ? 1.5 : i === bays ? w - postW - 1.5 : ((w - postW) * i) / bays;
      grect(layer, px - 1.2, 0, postW + 2.4, baseH);
      grect(layer, px, baseH, postW, postTop - baseH);
      grect(layer, px + postW * 0.3, postTop, postW * 0.4, stemH);
      if (i < bays) {
        const nextPx = i + 1 === bays ? w - postW - 1.5 : ((w - postW) * (i + 1)) / bays;
        const gx1 = px + postW + 1.8;
        const gw = Math.max(4, nextPx - 1.8 - gx1);
        const gBot = baseH + h * 0.13;
        const gH = Math.max(6, postTop - h * 0.08 - gBot);
        grect(layer, gx1, gBot, gw, gH);
        // Side glass clamps
        for (const cy of [gBot + gH * 0.18, gBot + gH * 0.78]) {
          grect(layer, px + postW, cy, 2.0, 2.6);
          grect(layer, nextPx - 2.0, cy, 2.0, 2.6);
        }
      }
    }
  } else if (el.kind === 'ms-flat-bar-railing') {
    const layer = 'ELEMENTS';
    const topH = Math.min(h * 0.075, 1.8);
    const midH = Math.min(h * 0.055, 1.4);
    const botH = Math.min(h * 0.065, 1.6);
    const botClear = Math.min(h * 0.07, 2.2);
    const postW = Math.min(w * 0.042, 2.2);
    const flatW = Math.min(postW * 0.56, 1.2);
    const midY = botClear + botH + (h - topH - botClear - botH) * 0.78;
    grect(layer, -1, h - topH, w + 2, topH);
    grect(layer, 0, midY, w, midH);
    grect(layer, 0, botClear, w, botH);
    const spans = Math.max(2, Math.min(4, Math.round(w / 44)));
    for (let i = 0; i <= spans; i++) {
      const px = i === 0 ? 0 : i === spans ? w - postW : ((w - postW) * i) / spans;
      grect(layer, px, 0, postW, h - topH);
      if (i < spans) {
        const nextPx = i + 1 === spans ? w - postW : ((w - postW) * (i + 1)) / spans;
        const bayW = Math.max(4, nextPx - (px + postW));
        const bars = Math.max(4, Math.min(12, Math.round(bayW / 4.6)));
        const step = bayW / (bars + 1);
        for (let b = 0; b < bars; b++) {
          const bx = px + postW + step * (b + 1) - flatW / 2;
          grect(layer, bx, botClear + botH, flatW, h - topH - botClear - botH);
        }
      }
    }
  } else if (el.kind === 'chain-link-railing') {
    const layer = 'ELEMENTS';
    const topH = Math.min(h * 0.095, 2.4);
    const botH = Math.min(h * 0.08, 2.0);
    const botClear = Math.min(h * 0.065, 2.0);
    const postW = Math.min(w * 0.048, 2.4);
    const meshBot = botClear + botH;
    const meshH = Math.max(6, h - topH - meshBot);
    grect(layer, -1, h - topH, w + 2, topH);
    grect(layer, 0, botClear, w, botH);
    const bays = Math.max(2, Math.min(4, Math.round(w / 44)));
    const pitch = 4.6;
    for (let i = 0; i <= bays; i++) {
      const px = i === 0 ? 0 : i === bays ? w - postW : ((w - postW) * i) / bays;
      grect(layer, px, 0, postW, h - topH);
      if (i < bays) {
        const nextPx = i + 1 === bays ? w - postW : ((w - postW) * (i + 1)) / bays;
        const bx = px + postW;
        const bw = Math.max(4, nextPx - bx);
        for (let c = -bw; c <= meshH; c += pitch) {
          const x1 = Math.max(0, -c);
          const x2 = Math.min(bw, meshH - c);
          if (x2 > x1 + 0.1) gline(layer, bx + x1, meshBot + x1 + c, bx + x2, meshBot + x2 + c);
        }
        for (let c = 0; c <= bw + meshH; c += pitch) {
          const x1 = Math.max(0, c - meshH);
          const x2 = Math.min(bw, c);
          if (x2 > x1 + 0.1) gline(layer, bx + x1, meshBot + c - x1, bx + x2, meshBot + c - x2);
        }
      }
    }
  } else if (el.kind === 'sandstone-panel') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const courses = Math.max(5, Math.min(10, Math.round(h / 14)));
    const courseH = h / courses;
    const blocks = Math.max(2, Math.min(4, Math.round(w / 28)));
    const blockW = w / blocks;
    for (let r = 0; r < courses; r++) {
      const ry = r * courseH;
      if (r > 0) gline(layer, 0, ry, w, ry);
      const offset = r % 2 === 0 ? 0 : 0.45;
      for (let b = 0; b <= blocks; b++) {
        const bx = (b + offset) * blockW;
        if (bx > 2 && bx < w - 2) gline(layer, bx, ry, bx, ry + courseH);
      }
    }
  } else if (el.kind === 'kota-stone-panel') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const cols = Math.max(2, Math.min(5, Math.round(w / 24)));
    const rows = Math.max(3, Math.min(8, Math.round(h / 24)));
    for (let c = 1; c < cols; c++) gline(layer, (w * c) / cols, 0, (w * c) / cols, h);
    for (let r = 1; r < rows; r++) gline(layer, 0, (h * r) / rows, w, (h * r) / rows);
  } else if (el.kind === 'laminate-panel') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const cols = Math.max(2, Math.min(6, Math.round(w / 22)));
    const rows = Math.max(2, Math.min(4, Math.round(h / 48)));
    const gap = 1.6;
    const colW = w / cols;
    const rowH = h / rows;
    for (let c = 0; c < cols; c++) {
      const sx = c * colW + (c === 0 ? 0 : gap / 2);
      const sw = Math.max(2, colW - (c === 0 || c === cols - 1 ? gap / 2 : gap));
      for (let r = 0; r < rows; r++) {
        const sy = r * rowH + (r === 0 ? 0 : gap * 0.35);
        const sh = Math.max(2, rowH - (r === 0 || r === rows - 1 ? gap * 0.35 : gap * 0.7));
        grect(layer, sx, sy, sw, sh);
      }
    }
  } else if (el.kind === 'concrete-board-panel') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const cols = Math.max(2, Math.min(4, Math.round(w / 34)));
    const rows = Math.max(3, Math.min(6, Math.round(h / 32)));
    const gap = 1.5;
    const cellW = w / cols;
    const cellH = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const bx = c * cellW + (c === 0 ? 0 : gap / 2);
        const by = r * cellH + (r === 0 ? 0 : gap / 2);
        const bw = Math.max(3, cellW - (c === 0 || c === cols - 1 ? gap / 2 : gap));
        const bh = Math.max(3, cellH - (r === 0 || r === rows - 1 ? gap / 2 : gap));
        grect(layer, bx, by, bw, bh);
        const padX = Math.max(2.5, bw * 0.08);
        const padY = Math.max(2.5, bh * 0.1);
        for (const rx of [bx + padX, bx + bw * 0.5, bx + bw - padX]) {
          for (const ry of [by + padY, by + bh * 0.5, by + bh - padY]) {
            dxf.circle(layer, gx(rx), gy(ry), 0.75);
          }
        }
      }
    }
  } else if (el.kind === 'shingle-panel') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const rows = Math.max(8, Math.min(18, Math.round(h / 9)));
    const rowH = h / rows;
    const cols = Math.max(3, Math.min(8, Math.round(w / 12)));
    const shingleW = w / cols;
    for (let r = 0; r < rows; r++) {
      const ry = r * rowH;
      if (r > 0) gline(layer, 0, ry, w, ry);
      const offset = r % 2 === 0 ? 0 : shingleW * 0.5;
      for (let c = 0; c <= cols; c++) {
        const cx = c * shingleW + offset;
        if (cx > 1.5 && cx < w - 1.5) gline(layer, cx, ry, cx, ry + rowH);
      }
    }
  } else if (el.kind === 'chimney') {
    const layer = 'ELEMENTS';
    const hoodH = Math.max(4, h * 0.085);
    const flueGapH = Math.max(4, h * 0.08);
    const crownH = Math.max(3.5, h * 0.075);
    const apronH = Math.max(3.5, h * 0.075);
    const stackInset = Math.max(2, w * 0.1);
    const stackW = Math.max(4, w - stackInset * 2);
    const stackH = Math.max(4, h - hoodH - flueGapH - crownH - apronH);
    const crownY = apronH + stackH;
    const eaveY = h - hoodH;
    // Base flared flashing apron
    gline(layer, 0, 0, w, 0);
    gline(layer, 0, 0, stackInset, apronH);
    gline(layer, w, 0, w - stackInset, apronH);
    gline(layer, stackInset, apronH, w - stackInset, apronH);
    // Masonry stack shaft + brick courses
    grect(layer, stackInset, apronH, stackW, stackH);
    const rows = Math.max(6, Math.min(16, Math.round(stackH / 4.5)));
    const rowH = stackH / rows;
    for (let r = 1; r < rows; r++) {
      gline(layer, stackInset, apronH + r * rowH, stackInset + stackW, apronH + r * rowH);
    }
    // Overhanging chimney crown
    grect(layer, stackInset * 0.3, crownY, w - stackInset * 0.6, crownH);
    // Flue pipe & hood support legs
    const flueW = stackW * 0.44;
    grect(layer, stackInset + (stackW - flueW) / 2, crownY + crownH, flueW, flueGapH);
    gline(layer, stackInset + stackW * 0.16, crownY + crownH, stackInset + stackW * 0.16, eaveY);
    gline(layer, stackInset + stackW * 0.84, crownY + crownH, stackInset + stackW * 0.84, eaveY);
    // Pitched rain hood cap
    gline(layer, 0, eaveY, w / 2, h);
    gline(layer, w / 2, h, w, eaveY);
    gline(layer, 0, eaveY, w, eaveY);
  } else if (el.kind === 'roof-vent') {
    const layer = 'ELEMENTS';
    const apronH = h * 0.16;
    const neckH = h * 0.22;
    const neckW = w * 0.52;
    const neckX = (w - neckW) / 2;
    const capH = Math.max(2, h * 0.08);
    const headH = Math.max(6, h - apronH - neckH - capH * 0.45);
    const headCy = apronH + neckH + headH * 0.5;
    const headR = Math.min(w * 0.45, headH * 0.5);
    // Base roof flashing apron
    gline(layer, 0, 0, w, 0);
    gline(layer, 0, 0, neckX, apronH);
    gline(layer, w, 0, neckX + neckW, apronH);
    gline(layer, neckX, apronH, neckX + neckW, apronH);
    // Cylindrical throat neck
    grect(layer, neckX, apronH, neckW, neckH);
    // Bulbous turbine head + vertical vane lines + top cap
    dxf.circle(layer, gx(w / 2), gy(headCy), headR);
    for (const rel of [-0.6, -0.3, 0, 0.3, 0.6]) {
      const vx = w / 2 + rel * headR * 0.85;
      const dy = Math.sqrt(Math.max(0, headR * headR - (vx - w / 2) * (vx - w / 2)));
      gline(layer, vx, headCy - dy, vx, headCy + dy);
    }
    const capW = w * 0.48;
    grect(layer, (w - capW) / 2, h - capH, capW, capH);
  } else if (el.kind === 'terrace-shade-sail') {
    const layer = 'ELEMENTS';
    const poleW = Math.max(3, w * 0.026);
    const leftX = Math.max(4, w * 0.05);
    const rearX = w * 0.54;
    const rightX = w - Math.max(4, w * 0.05) - poleW;
    const leftTopY = h * 0.86;
    const rearTopY = h * 0.97;
    const rightTopY = h * 0.64;
    // 3 vertical terrace steel poles
    grect(layer, leftX, 0, poleW, leftTopY);
    grect(layer, rearX, 0, poleW * 0.72, rearTopY);
    grect(layer, rightX, 0, poleW, rightTopY);
    // Triangular tensioned fabric shade sail
    const p1x = leftX + poleW * 0.5;
    const p2x = rearX + poleW * 0.36;
    const p3x = rightX + poleW * 0.5;
    gline(layer, p1x, leftTopY, p2x, rearTopY);
    gline(layer, p2x, rearTopY, p3x, rightTopY);
    gline(layer, p3x, rightTopY, p1x, leftTopY);
    // Internal seam lines to center
    const cx = (p1x + p2x + p3x) / 3;
    const cy = (leftTopY + rearTopY + rightTopY) / 3;
    gline(layer, p1x, leftTopY, cx, cy);
    gline(layer, p2x, rearTopY, cx, cy);
    gline(layer, p3x, rightTopY, cx, cy);
  } else if (el.kind === 'guard-room') {
    const layer = 'ELEMENTS';
    const roofH = Math.max(5, h * 0.11);
    const plinthH = Math.max(3.5, h * 0.075);
    const overhang = Math.max(3, w * 0.065);
    const bodyW = Math.max(8, w - overhang * 2);
    const bodyH = Math.max(8, h - roofH - plinthH);
    // Roof canopy slab, masonry body, base plinth
    grect(layer, 0, h - roofH, w, roofH);
    grect(layer, overhang, plinthH, bodyW, bodyH);
    grect(layer, overhang * 0.75, 0, bodyW + overhang * 0.5, plinthH);
    // Entry door + vision pane
    const doorW = bodyW * 0.34;
    const doorH = bodyH * 0.78;
    const doorX = overhang + bodyW * 0.08;
    grect('OPENINGS', doorX, plinthH, doorW, doorH);
    grect('OPENINGS', doorX + doorW * 0.12, plinthH + doorH * 0.52, doorW * 0.76, doorH * 0.36);
    // Watch window + center mullion + sill
    const winW = bodyW * 0.42;
    const winH = bodyH * 0.34;
    const winX = overhang + bodyW * 0.5;
    const winY = plinthH + bodyH * 0.42;
    grect('OPENINGS', winX, winY, winW, winH);
    gline('OPENINGS', winX + winW / 2, winY, winX + winW / 2, winY + winH);
    gline(layer, winX - 2, winY, winX + winW + 2, winY);
  } else if (el.kind === 'car-porch') {
    const layer = 'ELEMENTS';
    const fasciaH = Math.max(7, h * 0.16);
    const beamH = Math.max(3.5, h * 0.065);
    const colW = Math.max(5.5, w * 0.085);
    const overhang = Math.max(4.5, w * 0.06);
    const colH = Math.max(8, h - fasciaH);
    const leftX = overhang;
    const rightX = w - overhang - colW;
    // Flat canopy slab + underside beam + twin columns
    grect(layer, 0, h - fasciaH, w, fasciaH);
    grect(layer, leftX + colW, colH - beamH, Math.max(4, rightX - (leftX + colW)), beamH);
    grect(layer, leftX, 0, colW, colH);
    grect(layer, rightX, 0, colW, colH);
  } else if (el.kind === 'parking-shed') {
    const layer = 'ELEMENTS';
    const sheetThick = Math.max(4.5, h * 0.095);
    const slopeDrop = h * 0.16;
    const leftTopY = h;
    const rightTopY = h - slopeDrop;
    const leftBotY = leftTopY - sheetThick;
    const rightBotY = rightTopY - sheetThick;
    const postW = Math.max(3.5, w * 0.045);
    const overhang = Math.max(5, w * 0.075);
    const leftX = overhang;
    const rightX = w - overhang - postW;
    const slopeAtX = (px: number) =>
      leftBotY + (rightBotY - leftBotY) * (px / Math.max(1, w));
    const leftPostTop = slopeAtX(leftX + postW / 2);
    const rightPostTop = slopeAtX(rightX + postW / 2);
    // Sloped corrugated roof sheet outline + ribs
    gline(layer, 0, leftTopY, w, rightTopY);
    gline(layer, 0, leftBotY, w, rightBotY);
    gline(layer, 0, leftBotY, 0, leftTopY);
    gline(layer, w, rightBotY, w, rightTopY);
    for (let i = 1; i <= 10; i++) {
      const t = i / 11;
      const rx = w * t;
      gline(layer, rx, leftBotY + (rightBotY - leftBotY) * t, rx, leftTopY + (rightTopY - leftTopY) * t);
    }
    // Support posts + diagonal knee-braces
    grect(layer, leftX, 0, postW, leftPostTop);
    grect(layer, rightX, 0, postW, rightPostTop);
    const braceSpan = Math.max(9, w * 0.12);
    const braceDrop = Math.max(9, h * 0.16);
    gline(layer, leftX + postW, leftPostTop - braceDrop, leftX + postW + braceSpan, slopeAtX(leftX + postW + braceSpan));
    gline(layer, rightX, rightPostTop - braceDrop, rightX - braceSpan, slopeAtX(rightX - braceSpan));
  } else if (el.kind === 'ac-grill-enclosure') {
    const layer = 'ELEMENTS';
    const lugW = Math.max(2, w * 0.04);
    const boxW = Math.max(8, w - lugW * 2);
    const frameT = Math.max(3, Math.min(boxW, h) * 0.11);
    const innerX = lugW + frameT;
    const innerY = frameT;
    const innerW = Math.max(4, boxW - frameT * 2);
    const innerH = Math.max(4, h - frameT * 2);
    // Outer frame + inner aperture + horizontal louvers + center mullion
    grect(layer, lugW, 0, boxW, h);
    grect(layer, innerX, innerY, innerW, innerH);
    const slats = Math.max(6, Math.min(12, Math.round(innerH / 3.6)));
    for (let i = 1; i < slats; i++) {
      const sy = innerY + (innerH * i) / slats;
      gline(layer, innerX, sy, innerX + innerW, sy);
    }
    gline(layer, innerX + innerW / 2, innerY, innerX + innerW / 2, innerY + innerH);
  } else if (el.kind === 'electrical-meter-box') {
    const layer = 'ELEMENTS';
    const hoodH = Math.max(3, h * 0.08);
    const conduitH = Math.max(4, h * 0.1);
    const hoodOver = Math.max(1.5, w * 0.06);
    const cabW = Math.max(6, w - hoodOver * 2);
    const cabH = Math.max(8, h - hoodH - conduitH);
    // Sloped weather hood, cabinet body, inner hinged door, viewing glass, conduits
    gline(layer, 0, conduitH + cabH, hoodOver, h);
    gline(layer, hoodOver, h, hoodOver + cabW, h);
    gline(layer, hoodOver + cabW, h, w, conduitH + cabH);
    gline(layer, 0, conduitH + cabH, w, conduitH + cabH);
    grect(layer, hoodOver, conduitH, cabW, cabH);
    const pad = Math.max(2, cabW * 0.09);
    const doorW = Math.max(4, cabW - pad * 2);
    const doorH = Math.max(4, cabH - pad * 2);
    grect(layer, hoodOver + pad, conduitH + pad, doorW, doorH);
    const viewW = doorW * 0.64;
    const viewH = doorH * 0.28;
    const viewX = hoodOver + pad + (doorW - viewW) / 2;
    const viewY = conduitH + pad + doorH * 0.58;
    grect('OPENINGS', viewX, viewY, viewW, viewH);
    const pipeW = Math.max(2, cabW * 0.11);
    grect(layer, hoodOver + cabW * 0.26 - pipeW / 2, 0, pipeW, conduitH);
    grect(layer, hoodOver + cabW * 0.74 - pipeW / 2, 0, pipeW, conduitH);
  } else if (el.kind === 'cantilever-slab-projection') {
    const layer = 'ELEMENTS';
    const fasciaH = Math.max(6, h * 0.34);
    const rootH = Math.max(4, h * 0.22);
    const taperInset = Math.max(10, w * 0.14);
    const fasciaBotY = h - fasciaH;
    // Projecting top fascia slab
    grect(layer, 0, fasciaBotY, w, fasciaH);
    // Tapered chamfered underside soffit
    gline(layer, 0, fasciaBotY, taperInset, rootH);
    gline(layer, w, fasciaBotY, w - taperInset, rootH);
    gline(layer, taperInset, rootH, w - taperInset, rootH);
    // Inner bearing root band
    grect(layer, taperInset, 0, Math.max(6, w - taperInset * 2), rootH);
  } else if (el.kind === 'drop-beam') {
    const layer = 'ELEMENTS';
    const beamH = Math.max(6, h * 0.56);
    const corbelTopW = Math.max(9, w * 0.15);
    const corbelBotW = Math.max(5, corbelTopW * 0.58);
    const beamBotY = h - beamH;
    // Main dropped beam web
    grect(layer, 0, beamBotY, w, beamH);
    // Left stepped/chamfered corbel
    gline(layer, 0, beamBotY, 0, 0);
    gline(layer, 0, 0, corbelBotW, 0);
    gline(layer, corbelBotW, 0, corbelTopW, beamBotY);
    // Right stepped/chamfered corbel
    gline(layer, w, beamBotY, w, 0);
    gline(layer, w, 0, w - corbelBotW, 0);
    gline(layer, w - corbelBotW, 0, w - corbelTopW, beamBotY);
  } else if (el.kind === 'architrave-band') {
    const layer = 'ELEMENTS';
    const crownH = Math.max(3, h * 0.28);
    const bedH = Math.max(2.5, h * 0.22);
    const midH = Math.max(2, h - crownH - bedH);
    const stepIn1 = Math.max(2.5, w * 0.028);
    const stepIn2 = stepIn1 * 1.9;
    const earW = Math.max(4.5, w * 0.055);
    // Top crown, mid fascia, lower bed moulding + end-return joints
    grect(layer, 0, h - crownH, w, crownH);
    grect(layer, stepIn1, bedH, Math.max(4, w - stepIn1 * 2), midH);
    grect(layer, stepIn2, 0, Math.max(4, w - stepIn2 * 2), bedH);
    gline(layer, stepIn1 + earW, bedH, stepIn1 + earW, bedH + midH);
    gline(layer, w - stepIn1 - earW, bedH, w - stepIn1 - earW, bedH + midH);
  } else if (el.kind === 'stone-quoin-corner') {
    const layer = 'ELEMENTS';
    const courses = Math.max(6, Math.min(14, Math.round(h / 12)));
    const gap = Math.max(1.2, h * 0.01);
    const courseH = Math.max(2, (h - gap * (courses - 1)) / courses);
    const shortW = w * 0.62;
    for (let i = 0; i < courses; i++) {
      const by = i * (courseH + gap);
      const bw = i % 2 === 0 ? w : shortW;
      grect(layer, 0, by, bw, courseH);
      const bev = Math.min(2, Math.min(bw, courseH) * 0.16);
      if (bw > bev * 2.5 && courseH > bev * 2.5) {
        grect(layer, bev, by + bev, bw - bev * 2, courseH - bev * 2);
      }
    }
  } else if (el.kind === 'continuous-lintel-band') {
    const layer = 'ELEMENTS';
    const bevelH = Math.max(1.8, h * 0.22);
    const dripH = Math.max(1.5, h * 0.2);
    grect(layer, 0, 0, w, h);
    gline(layer, 0, h - bevelH, w, h - bevelH);
    gline(layer, 0, dripH, w, dripH);
    const joints = Math.max(3, Math.min(10, Math.round(w / 60)));
    for (let i = 1; i <= joints; i++) {
      const jx = (w * i) / (joints + 1);
      gline(layer, jx, dripH, jx, h - bevelH);
    }
  } else if (el.kind === 'bicycle-stand') {
    const layer = 'ELEMENTS';
    const baseH = Math.min(3.0, h * 0.13);
    const railH = Math.min(2.4, h * 0.11);
    const legW = Math.min(2.0, w * 0.045);
    const innerLeft = legW * 1.4;
    const innerW = Math.max(6, w - legW * 2.8);
    const slotCount = Math.max(3, Math.min(7, Math.round(w / 16)));
    const bayW = innerW / slotCount;
    const slotGap = Math.min(2.8, bayW * 0.24);
    const hoopTopY = h - railH;
    const hoopH = Math.max(4, hoopTopY - baseH);
    const tieY = baseH + hoopH * 0.32;
    // Top rail & base channel bar
    grect(layer, 0, h - railH, w, railH);
    grect(layer, 0, 0, w, baseH);
    // Outer vertical frame legs
    grect(layer, legW * 0.35, baseH, legW, hoopH);
    grect(layer, w - legW * 1.35, baseH, legW, hoopH);
    // Horizontal wheel-guide tie bar
    gline(layer, legW * 1.35, tieY, w - legW * 1.35, tieY);
    for (let i = 0; i < slotCount; i++) {
      const cx = innerLeft + bayW * (i + 0.5);
      const halfW = Math.min(bayW * 0.34, Math.max(slotGap * 0.9, bayW * 0.3));
      const archTop = hoopTopY - hoopH * 0.14;
      gline(layer, cx - halfW, baseH, cx - halfW, archTop);
      gline(layer, cx - halfW, archTop, cx + halfW, archTop);
      gline(layer, cx + halfW, archTop, cx + halfW, baseH);
      // Paired wheel-slot cradle bars
      const cradleTop = tieY + hoopH * 0.22;
      gline(layer, cx - slotGap * 0.5, baseH, cx - slotGap * 0.5, cradleTop);
      gline(layer, cx + slotGap * 0.5, baseH, cx + slotGap * 0.5, cradleTop);
      gline(layer, cx - slotGap * 0.5, cradleTop, cx + slotGap * 0.5, cradleTop);
    }
  } else if (el.kind === 'outdoor-bench') {
    const layer = 'ELEMENTS';
    const armW = Math.min(3.2, w * 0.085);
    const legW = Math.max(1.5, armW * 0.62);
    const seatBottom = h * 0.3;
    const seatH = h * 0.14;
    const seatTop = seatBottom + seatH;
    const armBottom = h * 0.58;
    const armH = h * 0.085;
    const backTop = h * 0.96;
    const backBottom = seatTop + h * 0.08;
    const backZoneH = Math.max(4, backTop - backBottom);
    const slatGap = backZoneH * 0.12;
    const slatH = (backZoneH - slatGap * 2) / 3;
    // Vertical side stiles & front legs
    grect(layer, armW * 0.9, 0, legW, backTop);
    grect(layer, w - armW * 0.9 - legW, 0, legW, backTop);
    grect(layer, armW * 0.25, 0, legW, armBottom);
    grect(layer, w - armW * 0.25 - legW, 0, legW, armBottom);
    // Side armrests
    grect(layer, 0, armBottom, armW * 1.4, armH);
    grect(layer, w - armW * 1.4, armBottom, armW * 1.4, armH);
    // Lower tie stretcher
    gline(layer, armW * 0.9 + legW, h * 0.14, w - armW * 0.9 - legW, h * 0.14);
    // Horizontal seat plank
    grect(layer, armW * 0.35, seatBottom, w - armW * 0.7, seatH);
    // Three backrest slats
    for (let i = 0; i < 3; i++) {
      const sy = backBottom + i * (slatH + slatGap);
      grect(layer, armW * 0.65, sy, w - armW * 1.3, slatH);
    }
  } else if (el.kind === 'dustbin-enclosure') {
    const layer = 'ELEMENTS';
    const lidH = Math.min(4.5, h * 0.11);
    const plinthH = Math.min(2.5, h * 0.065);
    const overhang = Math.min(1.5, w * 0.045);
    const bodyW = Math.max(8, w - overhang * 2);
    const bodyH = Math.max(10, h - lidH - plinthH);
    const frameT = Math.min(2.5, bodyW * 0.09);
    const doorX = overhang + frameT;
    const doorY = plinthH + frameT;
    const doorW = Math.max(4, bodyW - frameT * 2);
    const doorH = Math.max(6, bodyH - frameT * 2);
    // Sloped top flip lid & top handle
    gline(layer, overhang * 0.5, h, w - overhang * 0.5, h);
    gline(layer, w - overhang * 0.5, h, w, h - lidH);
    gline(layer, w, h - lidH, 0, h - lidH);
    gline(layer, 0, h - lidH, overhang * 0.5, h);
    grect(layer, w * 0.38, h - lidH * 0.52, w * 0.24, lidH * 0.28);
    // Main cabinet carcass & recessed louvered door
    grect(layer, overhang, plinthH, bodyW, bodyH);
    grect(layer, doorX, doorY, doorW, doorH);
    const louverPadX = doorW * 0.11;
    const louverW = Math.max(3, doorW - louverPadX * 2);
    const louverTop = doorY + doorH * 0.91;
    const louverH = doorH * 0.66;
    const louverBottom = louverTop - louverH;
    grect(layer, doorX + louverPadX, louverBottom, louverW, louverH);
    const louverCount = Math.max(7, Math.min(14, Math.round(louverH / 2.2)));
    for (let i = 1; i < louverCount; i++) {
      const ly = louverBottom + (louverH * i) / louverCount;
      gline(layer, doorX + louverPadX, ly, doorX + louverPadX + louverW, ly);
    }
    // Base feet
    const footW = bodyW * 0.14;
    grect(layer, overhang + bodyW * 0.06, 0, footW, plinthH);
    grect(layer, overhang + bodyW - bodyW * 0.06 - footW, 0, footW, plinthH);
  } else if (el.kind === 'clothes-drying-stand') {
    const layer = 'ELEMENTS';
    const wingW = w * 0.22;
    const deckLeft = wingW;
    const deckRight = w - wingW;
    const deckW = Math.max(6, deckRight - deckLeft);
    const wingTipY = h * 0.95;
    const deckY = h * 0.73;
    const lowerShelfY = h * 0.32;
    const legInset = deckW * 0.12;
    const leftLegTopX = deckLeft + legInset;
    const rightLegTopX = deckRight - legInset;
    const leftFootX = deckLeft + legInset * 0.25;
    const rightFootX = deckRight - legInset * 0.25;
    // X-frame scissor legs
    gline(layer, leftLegTopX, deckY, rightFootX, 0);
    gline(layer, rightLegTopX, deckY, leftFootX, 0);
    // Lower drying shelf & rods
    const shelfL = leftLegTopX + (rightLegTopX - leftLegTopX) * 0.08;
    const shelfR = rightLegTopX - (rightLegTopX - leftLegTopX) * 0.08;
    for (let i = 0; i < 3; i++) {
      gline(layer, shelfL, lowerShelfY - i * h * 0.038, shelfR, lowerShelfY - i * h * 0.038);
    }
    // Fold-out wing arms & stay struts
    gline(layer, deckLeft, deckY, 0, wingTipY);
    gline(layer, deckRight, deckY, w, wingTipY);
    gline(layer, deckLeft + legInset * 0.9, deckY - h * 0.18, wingW * 0.42, wingTipY - (wingTipY - deckY) * 0.42);
    gline(layer, deckRight - legInset * 0.9, deckY - h * 0.18, w - wingW * 0.42, wingTipY - (wingTipY - deckY) * 0.42);
    // Parallel horizontal drying rods across upper deck & wings
    const rodCount = 5;
    for (let i = 0; i < rodCount; i++) {
      const frac = i / (rodCount - 1);
      const ry = wingTipY - frac * (wingTipY - deckY);
      const rxL = frac * deckLeft;
      const rxR = w - frac * (w - deckRight);
      gline(layer, rxL, ry, rxR, ry);
    }
  } else if (el.kind === 'storage-box-balcony') {
    const layer = 'ELEMENTS';
    const topSlabH = Math.min(h * 0.09, 7);
    const slabH = Math.min(h * 0.095, 7.5);
    const sideW = Math.min(w * 0.08, 6);
    const openW = Math.max(10, w - sideW * 2);
    const openH = Math.max(10, h - topSlabH - slabH);
    const railH = Math.min(h * 0.42, 42);
    // Outer shell: top slab, bottom slab, side walls
    grect(layer, 0, h - topSlabH, w, topSlabH);
    grect(layer, 0, 0, w, slabH);
    grect(layer, 0, slabH, sideW, openH);
    grect(layer, w - sideW, slabH, sideW, openH);
    // Built-in storage bench box along left side wall
    const boxW = openW * 0.36;
    const boxH = openH * 0.25;
    const lidH = boxH * 0.14;
    grect(layer, sideW, slabH, boxW, boxH);
    grect(layer, sideW, slabH + boxH, boxW + 1, lidH);
    gline(layer, sideW + boxW * 0.5, slabH, sideW + boxW * 0.5, slabH + boxH);
    // Back 2-panel glazed door to the right of storage box
    const doorX = sideW + boxW + openW * 0.05;
    const doorW = Math.max(6, w - sideW - doorX - openW * 0.06);
    const doorH = Math.max(8, openH * 0.92);
    grect(layer, doorX, slabH, doorW, doorH);
    gline(layer, doorX + doorW * 0.5, slabH, doorX + doorW * 0.5, slabH + doorH);
    // Front glass railing & top handrail
    grect(layer, sideW, slabH, openW, Math.max(4, railH - slabH));
    grect(layer, sideW, railH - 2, openW, 2);
  } else if (el.kind === 'swing-balcony') {
    const layer = 'ELEMENTS';
    const topSlabH = Math.min(h * 0.09, 7);
    const slabH = Math.min(h * 0.095, 7.5);
    const sideW = Math.min(w * 0.075, 5.5);
    const openW = Math.max(10, w - sideW * 2);
    const openH = Math.max(10, h - topSlabH - slabH);
    const railH = Math.min(h * 0.42, 42);
    // Outer shell
    grect(layer, 0, h - topSlabH, w, topSlabH);
    grect(layer, 0, 0, w, slabH);
    grect(layer, 0, slabH, sideW, openH);
    grect(layer, w - sideW, slabH, sideW, openH);
    // Recessed 3-panel door
    const doorPad = openW * 0.1;
    const doorW = openW - doorPad * 2;
    const doorH = openH * 0.92;
    grect(layer, sideW + doorPad, slabH, doorW, doorH);
    gline(layer, sideW + doorPad + doorW / 3, slabH, sideW + doorPad + doorW / 3, slabH + doorH);
    gline(layer, sideW + doorPad + (doorW * 2) / 3, slabH, sideW + doorPad + (doorW * 2) / 3, slabH + doorH);
    // Hanging swing seat + twin ceiling suspension chains
    const swingW = openW * 0.46;
    const swingL = w * 0.5 - swingW * 0.5;
    const swingSeatY = railH + openH * 0.03;
    const swingSeatH = openH * 0.065;
    const swingBackH = openH * 0.17;
    const ceilY = h - topSlabH;
    gline(layer, swingL + 2, ceilY, swingL + 2, swingSeatY);
    gline(layer, swingL + swingW - 2, ceilY, swingL + swingW - 2, swingSeatY);
    grect(layer, swingL, swingSeatY - swingSeatH, swingW, swingSeatH);
    grect(layer, swingL + 2, swingSeatY, swingW - 4, swingBackH);
    // Front glass railing & top handrail
    grect(layer, sideW, slabH, openW, Math.max(4, railH - slabH));
    grect(layer, sideW, railH - 2, openW, 2);
  } else if (el.kind === 'bar-counter-balcony') {
    const layer = 'ELEMENTS';
    const topSlabH = Math.min(h * 0.09, 7);
    const slabH = Math.min(h * 0.095, 7.5);
    const sideW = Math.min(w * 0.075, 5.5);
    const openW = Math.max(10, w - sideW * 2);
    const openH = Math.max(10, h - topSlabH - slabH);
    const railH = Math.min(h * 0.43, 43);
    const barH = 3.2;
    // Outer shell
    grect(layer, 0, h - topSlabH, w, topSlabH);
    grect(layer, 0, 0, w, slabH);
    grect(layer, 0, slabH, sideW, openH);
    grect(layer, w - sideW, slabH, sideW, openH);
    // Back sliding door
    const doorPad = openW * 0.1;
    const doorW = openW - doorPad * 2;
    const doorH = openH * 0.92;
    grect(layer, sideW + doorPad, slabH, doorW, doorH);
    // Two high bar stools behind railing
    const stoolW = openW * 0.16;
    const stoolSeatY = railH - barH - (railH - slabH) * 0.18;
    for (const frac of [0.32, 0.68]) {
      const scx = sideW + openW * frac;
      const sl = scx - stoolW * 0.5;
      grect(layer, sl, stoolSeatY, stoolW, openH * 0.035);
      grect(layer, sl + stoolW * 0.08, stoolSeatY + openH * 0.05, stoolW * 0.84, openH * 0.05);
      gline(layer, sl + stoolW * 0.18, stoolSeatY, sl + stoolW * 0.04, slabH);
      gline(layer, sl + stoolW * 0.82, stoolSeatY, sl + stoolW * 0.96, slabH);
      gline(layer, sl + stoolW * 0.08, slabH + (railH - slabH) * 0.25, sl + stoolW * 0.92, slabH + (railH - slabH) * 0.25);
    }
    // Front glass balustrade & thick ledge bar counter top
    grect(layer, sideW, slabH, openW, Math.max(4, railH - barH - slabH));
    grect(layer, sideW - 1, railH - barH, openW + 2, barH);
  } else if (el.kind === 'french-door-balcony') {
    const layer = 'ELEMENTS';
    const topSlabH = Math.min(h * 0.09, 7);
    const slabH = Math.min(h * 0.095, 7.5);
    const sideW = Math.min(w * 0.08, 6);
    const openW = Math.max(10, w - sideW * 2);
    const openH = Math.max(10, h - topSlabH - slabH);
    const railH = Math.min(h * 0.4, 40);
    // Outer shell
    grect(layer, 0, h - topSlabH, w, topSlabH);
    grect(layer, 0, 0, w, slabH);
    grect(layer, 0, slabH, sideW, openH);
    grect(layer, w - sideW, slabH, sideW, openH);
    // Full-height multi-pane double French doors at back wall
    const doorW = openW * 0.72;
    const doorX = w * 0.5 - doorW * 0.5;
    const doorH = openH * 0.96;
    grect(layer, doorX, slabH, doorW, doorH);
    const leafW = doorW * 0.5;
    const kickH = doorH * 0.18;
    gline(layer, doorX + leafW, slabH, doorX + leafW, slabH + doorH);
    for (let leaf = 0; leaf < 2; leaf++) {
      const lx = doorX + leaf * leafW;
      // Kick panel top line & vertical center muntin
      gline(layer, lx, slabH + kickH, lx + leafW, slabH + kickH);
      gline(layer, lx + leafW * 0.5, slabH + kickH, lx + leafW * 0.5, slabH + doorH);
      for (let r = 1; r < 4; r++) {
        const hy = slabH + kickH + ((doorH - kickH) * r) / 4;
        gline(layer, lx, hy, lx + leafW, hy);
      }
    }
    // Front glass railing & top handrail
    grect(layer, sideW, slabH, openW, Math.max(4, railH - slabH));
    grect(layer, sideW, railH - 2, openW, 2);
  } else if (el.kind === 'lift-headroom') {
    const layer = 'ELEMENTS';
    const copingH = Math.min(6.5, h * 0.12);
    const overhang = Math.min(4.5, w * 0.08);
    const plinthH = Math.min(2.8, h * 0.045);
    const shaftW = Math.max(6, w - overhang * 2);
    const shaftH = Math.max(8, h - copingH - plinthH);
    grect(layer, 0, h - copingH, w, copingH);
    grect(layer, overhang, plinthH, shaftW, shaftH);
    grect(layer, overhang - 1, 0, shaftW + 2, plinthH);
    // Upper exhaust louver vent
    const louverW = shaftW * 0.56;
    const louverH = shaftH * 0.16;
    const louverX = overhang + (shaftW - louverW) / 2;
    const louverY = plinthH + shaftH - shaftH * 0.1 - louverH;
    grect(layer, louverX, louverY, louverW, louverH);
    for (let i = 1; i <= 4; i++) {
      const ly = louverY + (louverH * i) / 5;
      gline(layer, louverX, ly, louverX + louverW, ly);
    }
    // Lower service access door
    const doorW = shaftW * 0.48;
    const doorH = shaftH * 0.52;
    const doorX = overhang + (shaftW - doorW) / 2;
    grect('OPENINGS', doorX, plinthH, doorW, doorH);
  } else if (el.kind === 'curtain-interior') {
    // Curtains + interior behind glass: rod, sheer folds, side drapes.
    const layer = 'OPENINGS';
    grect(layer, 0, 0, w, h);
    gline(layer, -1, h - 2.5, w + 1, h - 2.5);
    const foldStep = Math.max(3, w / 14);
    for (let fx = foldStep; fx < w - 1; fx += foldStep) {
      gline(layer, fx, 1, fx, h - 3);
    }
    grect(layer, 0, 0, w * 0.2, h - 2.5);
    grect(layer, w * 0.8, 0, w * 0.2, h - 2.5);
  } else if (el.kind === 'deep-reveal-window') {
    // Deep reveal: outer opening, reveal step, inner frame + mullions.
    const layer = 'OPENINGS';
    const depth = Math.min(14, Math.max(4, el.revealDepthInches ?? 9));
    const r = Math.min(w * 0.2, h * 0.18, depth * 0.5);
    grect(layer, 0, 0, w, h);
    grect(layer, r * 0.5, r * 0.42, w - r, h - r * 0.85);
    grect(layer, r, r * 0.85, w - r * 2, h - r * 1.7);
    const cols = Math.max(1, Math.min(6, el.divisions ?? 2));
    for (let i = 1; i < cols; i++) {
      gline(layer, r + ((w - r * 2) * i) / cols, r * 0.85, r + ((w - r * 2) * i) / cols, h - r * 0.85);
    }
    gline(layer, -2, 0, w + 2, 0);
  } else if (el.kind === 'ac-outdoor-unit') {
    const layer = 'ELEMENTS';
    const bracketH = h * 0.14;
    const boxH = Math.max(4, h - bracketH);
    const bracketW = w * 0.06;
    const fanAreaW = w * 0.68;
    const fanCxLocal = fanAreaW * 0.5;
    const fanCyLocal = bracketH + boxH * 0.46;
    const fanR = Math.min(fanAreaW * 0.4, boxH * 0.39);
    // Main condenser box + twin bottom brackets
    grect(layer, 0, bracketH, w, boxH);
    grect(layer, w * 0.14, 0, bracketW, bracketH);
    grect(layer, w * 0.86 - bracketW, 0, bracketW, bracketH);
    gline(layer, fanAreaW, bracketH, fanAreaW, h);
    // Circular condenser fan guard + crossbars
    const fanCxAbs = x0 + (el.mirrored ? w - fanCxLocal : fanCxLocal);
    dxf.circle(layer, fanCxAbs, y0 + fanCyLocal, fanR);
    dxf.circle(layer, fanCxAbs, y0 + fanCyLocal, fanR * 0.65);
    dxf.circle(layer, fanCxAbs, y0 + fanCyLocal, fanR * 0.22);
    gline(layer, fanCxLocal - fanR, fanCyLocal, fanCxLocal + fanR, fanCyLocal);
    gline(layer, fanCxLocal, fanCyLocal - fanR, fanCxLocal, fanCyLocal + fanR);
    // Right intake louver slots
    const panelW = w - fanAreaW;
    for (let i = 0; i < 4; i++) {
      const sy = bracketH + boxH * (0.22 + i * 0.12);
      gline(layer, fanAreaW + panelW * 0.18, sy, w - panelW * 0.18, sy);
    }
    // Stage 5: valve caps + refrigerant/drain pipes + bracket struts
    dxf.circle(layer, x0 + (el.mirrored ? w * 0.22 : w * 0.78), y0 + bracketH + boxH * 0.1, Math.max(0.8, panelW * 0.09));
    dxf.circle(layer, x0 + (el.mirrored ? w * 0.1 : w * 0.9), y0 + bracketH + boxH * 0.1, Math.max(0.8, panelW * 0.09));
    gline(layer, w - 1, bracketH + boxH * 0.16, w + 2.5, bracketH * 0.4);
    gline(layer, w - 2.5, bracketH + boxH * 0.1, w + 1.2, bracketH * 0.25);
    gline(layer, w * 0.14 + bracketW / 2, 0, w * 0.14 + bracketW * 2.1, bracketH);
    gline(layer, w * 0.86 - bracketW / 2, 0, w * 0.86 - bracketW * 2.1, bracketH);
  } else if (el.kind === 'cctv-camera') {
    const layer = 'ELEMENTS';
    const plateW = w * 0.16;
    const plateH = h * 0.44;
    const plateX = w * 0.06;
    const plateY = h * 0.22;
    const camX = w * 0.34;
    const camW = w * 0.52;
    const camH = h * 0.32;
    const camY = h * 0.44;
    grect(layer, plateX, plateY, plateW, plateH);
    grect(layer, camX, camY, camW, camH);
    grect(layer, camX + camW, camY + camH * 0.09, w * 0.085, camH * 0.82);
    gline(layer, camX, camY + camH + h * 0.04, camX + camW + w * 0.11, camY + camH + h * 0.04);
    gline(layer, plateX + plateW, plateY + plateH * 0.5, camX + camW * 0.32, camY - h * 0.18);
    gline(layer, camX + camW * 0.32, camY - h * 0.18, camX + camW * 0.42, camY);
  } else if (el.kind === 'letter-box') {
    const layer = 'ELEMENTS';
    const lidH = h * 0.14;
    const bodyH = Math.max(4, h - lidH);
    const padX = w * 0.12;
    const innerW = Math.max(2, w - padX * 2);
    grect(layer, 0, 0, w, bodyH);
    // Sloped overhanging rain lid
    gline(layer, -1, bodyH, w + 1, bodyH);
    gline(layer, -1, bodyH, 0.5, h);
    gline(layer, w + 1, bodyH, w - 0.5, h);
    gline(layer, 0.5, h, w - 0.5, h);
    // Mail drop slot + nameplate + lockable door + keyhole
    grect(layer, padX, bodyH * 0.75, innerW, bodyH * 0.11);
    grect(layer, w * 0.21, bodyH * 0.56, w * 0.58, bodyH * 0.11);
    grect(layer, padX, bodyH * 0.08, innerW, bodyH * 0.4);
    dxf.circle(layer, x0 + w / 2, y0 + bodyH * 0.36, Math.min(w, h) * 0.045);
  } else if (el.kind === 'rainwater-pipe') {
    const layer = 'ELEMENTS';
    const pipeW = Math.max(2, w * 0.62);
    const pipeX = (w - pipeW) / 2;
    const hopperH = Math.min(h * 0.14, w * 1.45);
    const shoeH = Math.min(h * 0.11, w * 1.15);
    const shaftBottom = shoeH;
    const shaftTop = h - hopperH;
    const shaftH = Math.max(4, shaftTop - shaftBottom);
    // Vertical shaft
    grect(layer, pipeX, shaftBottom, pipeW, shaftH);
    // Top collector hopper funnel
    gline(layer, 0, h, w, h);
    gline(layer, 0, h, pipeX, shaftTop);
    gline(layer, w, h, pipeX + pipeW, shaftTop);
    // Pipe clamps along shaft
    const clampCount = Math.max(2, Math.min(8, Math.round(shaftH / 30)));
    for (let i = 1; i <= clampCount; i++) {
      const cy = shaftBottom + (shaftH * i) / (clampCount + 1);
      grect(layer, w * 0.04, cy - 0.8, w * 0.92, 1.6);
    }
    // Bottom discharge elbow shoe
    gline(layer, pipeX, shaftBottom, w * 0.14, 0);
    gline(layer, pipeX + pipeW, shaftBottom, w, 0);
    gline(layer, w * 0.14, 0, w, 0);
  } else if (el.kind === 'sunshade-chajja') {
    const layer = 'ELEMENTS';
    const topSlopeH = h * 0.3;
    const fasciaH = h * 0.42;
    const soffitH = Math.max(1.5, h - topSlopeH - fasciaH);
    const topInset = Math.min(w * 0.06, 4.5);
    const soffitInset = Math.min(w * 0.05, 4.0);
    const bracketW = Math.min(w * 0.08, 4.5);
    // Sloped top apron
    gline(layer, topInset, h, w - topInset, h);
    gline(layer, topInset, h, 0, h - topSlopeH);
    gline(layer, w - topInset, h, w, h - topSlopeH);
    // Front fascia face + drip groove
    grect(layer, 0, soffitH, w, fasciaH);
    gline(layer, 1, soffitH + fasciaH * 0.24, w - 1, soffitH + fasciaH * 0.24);
    // Underside soffit + twin side corbel brackets
    gline(layer, 0, soffitH, soffitInset, 0);
    gline(layer, w, soffitH, w - soffitInset, 0);
    gline(layer, soffitInset, 0, w - soffitInset, 0);
    gline(layer, soffitInset + bracketW, soffitH, soffitInset + bracketW * 0.55, 0);
    gline(layer, w - soffitInset - bracketW, soffitH, w - soffitInset - bracketW * 0.55, 0);
  } else if (el.kind === 'ventilator-block') {
    const layer = 'OPENINGS';
    const borderT = Math.min(w * 0.07, h * 0.07, 2.2);
    const innerW = Math.max(4, w - borderT * 2);
    const innerH = Math.max(4, h - borderT * 2);
    const cols = Math.max(1, Math.min(6, Math.round(w / 12)));
    const rows = Math.max(1, Math.min(6, Math.round(h / 12)));
    const cellW = innerW / cols;
    const cellH = innerH / rows;
    grect(layer, 0, 0, w, h);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = borderT + c * cellW;
        const cy = borderT + r * cellH;
        const midX = cx + cellW / 2;
        const midY = cy + cellH / 2;
        const rx = cellW * 0.28;
        const ry = cellH * 0.28;
        grect(layer, cx, cy, cellW, cellH);
        gline(layer, midX, midY + ry, midX + rx, midY);
        gline(layer, midX + rx, midY, midX, midY - ry);
        gline(layer, midX, midY - ry, midX - rx, midY);
        gline(layer, midX - rx, midY, midX, midY + ry);
      }
    }
  } else if (el.kind === 'skylight') {
    const layer = 'ELEMENTS';
    const curbH = h * 0.18;
    const ridgeH = h * 0.08;
    const topInset = Math.min(w * 0.18, h * 0.34);
    const ridgeX1 = topInset;
    const ridgeX2 = w - topInset;
    const glazeTopY = h - ridgeH;
    const bayCount = Math.max(2, Math.min(6, Math.round(w / 16)));
    // Base curb + ridge cap
    grect(layer, 0, 0, w, curbH);
    grect(layer, ridgeX1, glazeTopY, Math.max(4, ridgeX2 - ridgeX1), ridgeH);
    // Angled skylight hip edges + purlin transom
    gline(layer, 0, curbH, ridgeX1, glazeTopY);
    gline(layer, w, curbH, ridgeX2, glazeTopY);
    gline(layer, topInset * 0.5, (curbH + glazeTopY) / 2, w - topInset * 0.5, (curbH + glazeTopY) / 2);
    // Glazing mullions
    for (let i = 1; i < bayCount; i++) {
      const t = i / bayCount;
      gline(layer, w * t, curbH, ridgeX1 + (ridgeX2 - ridgeX1) * t, glazeTopY);
    }
  } else if (el.kind === 'solar-panel') {
    const layer = 'ELEMENTS';
    const standH = h * 0.22;
    const panelH = Math.max(8, h - standH);
    const frameT = Math.min(w * 0.04, panelH * 0.08, 2.4);
    const innerW = Math.max(4, w - frameT * 2);
    const innerH = Math.max(4, panelH - frameT * 2);
    const cols = Math.max(4, Math.min(12, Math.round(innerW / 10)));
    const rows = Math.max(3, Math.min(8, Math.round(innerH / 10)));
    // Rooftop tilt-mount legs + tie bar
    const legFracs = w >= 50 ? [0.16, 0.5, 0.84] : [0.18, 0.82];
    gline(layer, w * 0.14, standH * 0.58, w * 0.86, standH * 0.58);
    for (const frac of legFracs) {
      const lx = w * frac;
      grect(layer, lx - 1, 1.5, 2, Math.max(2, standH - 1.5));
      grect(layer, lx - 2.5, 0, 5, 1.5);
    }
    // Outer frame + inner cell grid
    grect(layer, 0, standH, w, panelH);
    grect(layer, frameT, standH + frameT, innerW, innerH);
    for (let c = 1; c < cols; c++) {
      const gx = frameT + (innerW * c) / cols;
      gline(layer, gx, standH + frameT, gx, h - frameT);
    }
    for (let r = 1; r < rows; r++) {
      const gy = standH + frameT + (innerH * r) / rows;
      gline(layer, frameT, gy, w - frameT, gy);
    }
  } else if (el.kind === 'awning-window') {
    const layer = 'OPENINGS';
    const frameT = Math.min(2.8, w * 0.08, h * 0.1);
    const sashT = frameT * 0.62;
    const innerW = Math.max(4, w - frameT * 2);
    const innerH = Math.max(4, h - frameT * 2);
    const gx = frameT + sashT;
    const gy = frameT + sashT;
    const gw = Math.max(2, innerW - sashT * 2);
    const gh = Math.max(2, innerH - sashT * 2);
    // Outer frame, inner sash, glass perimeter
    grect(layer, 0, 0, w, h);
    grect(layer, frameT, frameT, innerW, innerH);
    grect(layer, gx, gy, gw, gh);
    // Top hinge bar
    grect(layer, frameT + innerW * 0.12, h - frameT - frameT * 0.65, innerW * 0.76, frameT * 0.65);
    // Top-hung awning V-swing symbol meeting at bottom center
    gline(layer, gx, gy + gh, gx + gw / 2, gy);
    gline(layer, gx + gw, gy + gh, gx + gw / 2, gy);
    // Twin side friction-stay arms
    const armOff = Math.max(1.5, gw * 0.06);
    gline(layer, gx + armOff, gy + gh * 0.86, gx + armOff * 2.1, gy + gh * 0.28);
    gline(layer, gx + gw - armOff, gy + gh * 0.86, gx + gw - armOff * 2.1, gy + gh * 0.28);
  } else if (el.kind === 'fixed-picture-window') {
    const layer = 'OPENINGS';
    const frameT = Math.min(2.8, w * 0.06, h * 0.07);
    const beadT = frameT * 0.42;
    grect(layer, 0, 0, w, h);
    grect(layer, frameT, frameT, Math.max(4, w - frameT * 2), Math.max(4, h - frameT * 2));
    grect(
      layer,
      frameT + beadT,
      frameT + beadT,
      Math.max(2, w - (frameT + beadT) * 2),
      Math.max(2, h - (frameT + beadT) * 2)
    );
  } else if (el.kind === 'casement-transom-window') {
    const layer = 'OPENINGS';
    const frameT = Math.min(2.6, w * 0.07, h * 0.06);
    const innerW = Math.max(4, w - frameT * 2);
    const innerH = Math.max(8, h - frameT * 2);
    const transomBarH = Math.min(4.2, innerH * 0.06);
    const transomGlassH = Math.max(3, innerH * 0.24);
    const casementH = Math.max(4, innerH - transomGlassH - transomBarH);
    const panes = el.divisions ? clampDivisions(el.divisions) : 2;
    const paneW = innerW / panes;
    grect(layer, 0, 0, w, h);
    // Upper fixed transom glass + transom bar
    grect(layer, frameT, frameT + casementH + transomBarH, innerW, transomGlassH);
    grect(layer, frameT, frameT + casementH, innerW, transomBarH);
    // Lower casement panes
    for (let i = 0; i < panes; i++) {
      const px = frameT + i * paneW;
      grect(layer, px, frameT, paneW, casementH);
      grect(layer, px + 1.2, frameT + 1.2, Math.max(2, paneW - 2.4), Math.max(2, casementH - 2.4));
    }
  } else if (el.kind === 'ribbon-strip-window') {
    const layer = 'OPENINGS';
    const frameT = Math.min(2.4, w * 0.03, h * 0.14);
    const innerW = Math.max(6, w - frameT * 2);
    const innerH = Math.max(3, h - frameT * 2);
    const panes = el.divisions ? clampDivisions(el.divisions) : 4;
    const mullionW = Math.min(3.0, frameT * 0.85);
    const paneW = Math.max(1.5, (innerW - Math.max(0, panes - 1) * mullionW) / panes);
    grect(layer, 0, 0, w, h);
    for (let i = 0; i < panes; i++) {
      const px = frameT + i * (paneW + mullionW);
      grect(layer, px, frameT, paneW, innerH);
    }
  } else if (el.kind === 'projected-stone-sill-window') {
    const layer = 'OPENINGS';
    const lintelH = h * 0.11;
    const sillH = h * 0.12;
    const corbelH = h * 0.045;
    const overhang = Math.min(6, w * 0.07);
    const winX = overhang;
    const winW = Math.max(6, w - overhang * 2);
    const winY = corbelH + sillH;
    const winH = Math.max(6, h - lintelH - sillH - corbelH);
    const frameT = Math.min(2.2, winW * 0.08, winH * 0.08);
    const panes = el.divisions ? clampDivisions(el.divisions) : 2;
    const innerW = Math.max(4, winW - frameT * 2);
    const innerH = Math.max(4, winH - frameT * 2);
    const paneW = innerW / panes;
    const corbelW = Math.max(3, winW * 0.14);
    // Projecting lintel band at top
    grect(layer, 0, h - lintelH, w, lintelH);
    // Projecting stone sill + twin underside corbel lugs
    grect(layer, 0, corbelH, w, sillH);
    grect(layer, winX + winW * 0.04, 0, corbelW, corbelH);
    grect(layer, winX + winW * 0.96 - corbelW, 0, corbelW, corbelH);
    // Flush window frame + glazed panes
    grect(layer, winX, winY, winW, winH);
    for (let i = 0; i < panes; i++) {
      const px = winX + frameT + i * paneW;
      grect(layer, px, winY + frameT, paneW, innerH);
      grect(layer, px + 1, winY + frameT + 1, Math.max(1.5, paneW - 2), Math.max(1.5, innerH - 2));
    }
  } else if (el.kind === 'dutch-door') {
    const layer = 'OPENINGS';
    const frameT = Math.min(3, w * 0.09, h * 0.04);
    const leafW = Math.max(4, w - frameT * 2);
    const leafH = Math.max(10, h - frameT);
    const ledgeH = Math.min(4.8, leafH * 0.045);
    const splitY = leafH * 0.51;
    const upperY = splitY;
    const upperH = Math.max(4, leafH - upperY);
    const lowerH = Math.max(4, splitY - ledgeH);
    const padX = Math.max(2.5, leafW * 0.14);
    grect(layer, 0, 0, w, h);
    grect(layer, frameT, 0, leafW, leafH);
    // Horizontal mid-rail ledge
    grect(layer, frameT - 0.5, splitY - ledgeH, leafW + 1, ledgeH);
    // Upper 2x2 glazed pane
    const gx = frameT + padX;
    const gy = upperY + upperH * 0.12;
    const gw = Math.max(3, leafW - padX * 2);
    const gh = Math.max(3, upperH * 0.76);
    grect(layer, gx, gy, gw, gh);
    gline(layer, gx + gw / 2, gy, gx + gw / 2, gy + gh);
    gline(layer, gx, gy + gh / 2, gx + gw, gy + gh / 2);
    // Lower recessed panel
    grect(layer, frameT + padX, lowerH * 0.12, Math.max(3, leafW - padX * 2), Math.max(3, lowerH * 0.76));
  } else if (el.kind === 'flush-grooved-door') {
    const layer = 'OPENINGS';
    const frameT = Math.min(3, w * 0.09, h * 0.04);
    const leafW = Math.max(4, w - frameT * 2);
    const leafH = Math.max(10, h - frameT);
    const inset = Math.max(2, leafW * 0.06);
    grect(layer, 0, 0, w, h);
    grect(layer, frameT, 0, leafW, leafH);
    // 4 horizontal decorative grooves
    for (const frac of [0.27, 0.44, 0.61, 0.78]) {
      const gy = leafH * frac;
      gline(layer, frameT + inset, gy, frameT + leafW - inset, gy);
    }
    // Vertical pull handle
    const hx = frameT + leafW - Math.max(3, leafW * 0.14);
    gline(layer, hx, leafH * 0.38, hx, leafH * 0.64);
  } else if (el.kind === 'steel-security-door') {
    const layer = 'OPENINGS';
    const frameT = Math.min(3, w * 0.09, h * 0.04);
    const leafW = Math.max(4, w - frameT * 2);
    const leafH = Math.max(10, h - frameT);
    const stileW = Math.max(2.5, leafW * 0.11);
    const kickH = Math.max(10, leafH * 0.24);
    const midRailH = Math.max(3, leafH * 0.065);
    const midRailY = leafH * 0.53 - midRailH;
    const meshX = frameT + stileW;
    const meshW = Math.max(3, leafW - stileW * 2);
    const topRailH = Math.max(3, leafH * 0.055);
    grect(layer, 0, 0, w, h);
    grect(layer, frameT, 0, leafW, leafH);
    // Solid kick plate + horizontal mid-rail
    grect(layer, frameT, 0, leafW, kickH);
    grect(layer, frameT, midRailY, leafW, midRailH);
    // Upper & lower mesh bays with X cross-grid
    const lowerMeshH = Math.max(3, midRailY - kickH);
    const upperMeshY = midRailY + midRailH;
    const upperMeshH = Math.max(3, leafH - topRailH - upperMeshY);
    grect(layer, meshX, kickH, meshW, lowerMeshH);
    gline(layer, meshX, kickH, meshX + meshW, kickH + lowerMeshH);
    gline(layer, meshX + meshW, kickH, meshX, kickH + lowerMeshH);
    grect(layer, meshX, upperMeshY, meshW, upperMeshH);
    gline(layer, meshX, upperMeshY, meshX + meshW, upperMeshY + upperMeshH);
    gline(layer, meshX + meshW, upperMeshY, meshX, upperMeshY + upperMeshH);
  } else if (el.kind === 'louvered-door') {
    const layer = 'OPENINGS';
    const frameT = Math.min(2.8, w * 0.1, h * 0.04);
    const leafW = Math.max(4, w - frameT * 2);
    const leafH = Math.max(10, h - frameT);
    const stileW = Math.max(2.5, leafW * 0.14);
    const topRailH = Math.max(3, leafH * 0.06);
    const botRailH = Math.max(4, leafH * 0.085);
    const midRailH = Math.max(3, leafH * 0.05);
    const midRailY = leafH * 0.5 - midRailH / 2;
    const lx = frameT + stileW;
    const lw = Math.max(3, leafW - stileW * 2);
    grect(layer, 0, 0, w, h);
    grect(layer, frameT, 0, leafW, leafH);
    grect(layer, frameT, midRailY, leafW, midRailH);
    // Lower louver bay
    const lowH = Math.max(4, midRailY - botRailH);
    grect(layer, lx, botRailH, lw, lowH);
    const lowCount = Math.max(5, Math.min(16, Math.round(lowH / 3.2)));
    for (let i = 1; i < lowCount; i++) {
      const sy = botRailH + (lowH * i) / lowCount;
      gline(layer, lx, sy, lx + lw, sy);
    }
    // Upper louver bay
    const upY = midRailY + midRailH;
    const upH = Math.max(4, leafH - topRailH - upY);
    grect(layer, lx, upY, lw, upH);
    const upCount = Math.max(5, Math.min(16, Math.round(upH / 3.2)));
    for (let i = 1; i < upCount; i++) {
      const sy = upY + (upH * i) / upCount;
      gline(layer, lx, sy, lx + lw, sy);
    }
  } else if (el.kind === 'arched-top-door') {
    const layer = 'OPENINGS';
    const frameT = Math.min(3, w * 0.09, h * 0.04);
    const rx = w / 2;
    const ry = Math.min(w / 2, h * 0.28);
    const outerR = ry;
    const springY = h - ry;
    const leafR = Math.max(2, ry - frameT);
    const cx = x0 + w / 2;
    const leafW = Math.max(4, w - frameT * 2);
    // Outer arched door frame
    gline(layer, 0, 0, w, 0);
    gline(layer, 0, 0, 0, springY);
    gline(layer, w, 0, w, springY);
    dxf.ellipticalArc(layer, cx, y0 + springY, rx, ry, 0, 180);
    // Inner leaf + glazed arch fanlight
    gline(layer, frameT, 0, frameT, springY);
    gline(layer, w - frameT, 0, w - frameT, springY);
    dxf.ellipticalArc(layer, cx, y0 + springY, Math.max(2, rx - frameT), Math.max(2, ry - frameT), 0, 180);
    gline(layer, frameT, springY, w - frameT, springY);
    const railH = Math.max(3, springY * 0.06);
    gline(layer, frameT, springY - railH, w - frameT, springY - railH);
    // Radial fanlight muntins
    for (const deg of [45, 90, 135]) {
      const rad = (deg * Math.PI) / 180;
      gline(layer, w / 2, springY, w / 2 - Math.cos(rad) * leafR, springY + Math.sin(rad) * leafR);
    }
    // Twin recessed lower panels
    const bodyH = Math.max(8, springY - railH);
    const padX = Math.max(3, leafW * 0.14);
    const padY = Math.max(3, bodyH * 0.08);
    const gapY = Math.max(3.5, bodyH * 0.09);
    const panelH = Math.max(3, (bodyH - padY * 2 - gapY) / 2);
    const panelW = Math.max(3, leafW - padX * 2);
    grect(layer, frameT + padX, padY, panelW, panelH);
    grect(layer, frameT + padX, padY + panelH + gapY, panelW, panelH);
  } else if (el.kind === 'laser-cut-jaali-gate') {
    const layer = 'OPENINGS';
    const frameT = Math.min(3, w * 0.04, h * 0.06);
    const bottomH = Math.max(6, h * 0.16);
    const gapW = 1.5;
    const leafW = Math.max(6, (w - gapW) / 2);
    const panelH = Math.max(4, h - frameT - bottomH);
    for (let li = 0; li < 2; li++) {
      const lx = li === 0 ? 0 : leafW + gapW;
      const ix = lx + frameT;
      const iw = Math.max(4, leafW - frameT * 2);
      grect(layer, lx, 0, leafW, h);
      grect(layer, lx, 0, leafW, bottomH);
      grect(layer, ix, bottomH, iw, panelH);
      const cols = Math.max(2, Math.min(6, Math.round(iw / 12)));
      const rows = Math.max(2, Math.min(6, Math.round(panelH / 12)));
      const cw = iw / cols;
      const ch = panelH / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cx = ix + c * cw;
          const cy = bottomH + r * ch;
          const mx = cx + cw / 2;
          const my = cy + ch / 2;
          gline(layer, mx, cy + ch, cx + cw, my);
          gline(layer, cx + cw, my, mx, cy);
          gline(layer, mx, cy, cx, my);
          gline(layer, cx, my, mx, cy + ch);
        }
      }
    }
  } else if (el.kind === 'wooden-plank-gate') {
    const layer = 'OPENINGS';
    const frameT = Math.min(3, w * 0.04, h * 0.06);
    const gapW = 1.5;
    const leafW = Math.max(6, (w - gapW) / 2);
    const braceH = Math.max(3, h * 0.065);
    for (let li = 0; li < 2; li++) {
      const lx = li === 0 ? 0 : leafW + gapW;
      const ix = lx + frameT;
      const iw = Math.max(4, leafW - frameT * 2);
      const ih = Math.max(4, h - frameT * 2);
      grect(layer, lx, 0, leafW, h);
      grect(layer, ix, frameT, iw, ih);
      const planks = Math.max(5, Math.min(14, Math.round(iw / 6)));
      for (let p = 1; p < planks; p++) {
        const px = ix + (iw * p) / planks;
        gline(layer, px, frameT, px, h - frameT);
      }
      // Twin horizontal MS braces
      grect(layer, lx, h * 0.22, leafW, braceH);
      grect(layer, lx, h * 0.7, leafW, braceH);
    }
  } else if (el.kind === 'corrugated-sheet-gate') {
    const layer = 'OPENINGS';
    const frameT = Math.min(2.8, w * 0.045, h * 0.06);
    const gapW = 1.5;
    const leafW = Math.max(6, (w - gapW) / 2);
    const midBarH = Math.max(2.5, h * 0.055);
    for (let li = 0; li < 2; li++) {
      const lx = li === 0 ? 0 : leafW + gapW;
      const ix = lx + frameT;
      const iw = Math.max(4, leafW - frameT * 2);
      const ih = Math.max(4, h - frameT * 2);
      grect(layer, lx, 0, leafW, h);
      grect(layer, ix, frameT, iw, ih);
      const ribs = Math.max(6, Math.min(20, Math.round(iw / 4)));
      for (let r = 1; r < ribs; r++) {
        const rx = ix + (iw * r) / ribs;
        gline(layer, rx, frameT, rx, h - frameT);
      }
      grect(layer, lx, h * 0.5 - midBarH / 2, leafW, midBarH);
    }
  } else if (el.kind === 'telescopic-sliding-gate') {
    const layer = 'OPENINGS';
    const trackH = Math.max(4, h * 0.085);
    const gateH = Math.max(8, h - trackH);
    const frameT = Math.min(2.6, w * 0.03, gateH * 0.06);
    const overlapW = Math.max(8, w * 0.12);
    const leafW = (w + overlapW) / 2;
    const rearX = 0;
    const frontX = w - leafW;
    const stepOff = Math.max(1.8, gateH * 0.03);
    // Dual ground tracks + roller wheels
    gline(layer, 0, 0, w, 0);
    gline(layer, 0, trackH * 0.45, w, trackH * 0.45);
    const wheelR = Math.max(1.5, trackH * 0.34);
    for (const wx of [
      rearX + leafW * 0.14,
      rearX + leafW * 0.86,
      frontX + leafW * 0.14,
      frontX + leafW * 0.86,
    ]) {
      const absX = x0 + (el.mirrored ? w - wx : wx);
      dxf.circle(layer, absX, y0 + trackH - wheelR, wheelR);
    }
    // Rear leaf + Front overlapping leaf
    grect(layer, rearX, trackH, leafW, gateH);
    grect(layer, frontX, trackH, leafW, Math.max(6, gateH - stepOff));
    const drawBars = (lx: number, lh: number) => {
      const iw = Math.max(4, leafW - frameT * 2);
      const ih = Math.max(4, lh - frameT * 2);
      const count = Math.max(5, Math.min(14, Math.round(iw / 6)));
      grect(layer, lx + frameT, trackH + frameT, iw, ih);
      for (let i = 1; i < count; i++) {
        const bx = lx + frameT + (iw * i) / count;
        gline(layer, bx, trackH + frameT, bx, trackH + frameT + ih);
      }
    };
    drawBars(rearX, gateH);
    drawBars(frontX, Math.max(6, gateH - stepOff));
  } else if (el.kind === 'arched-top-gate') {
    const layer = 'OPENINGS';
    const archRise = Math.max(10, h * 0.24);
    const sideH = h - archRise;
    const halfW = w / 2;
    const gapW = 1.5;
    const frameT = Math.min(3, w * 0.035, h * 0.05);
    const kickH = Math.max(8, sideH * 0.26);
    const archTopAt = (px: number) => {
      const u = Math.min(1, Math.abs(px - halfW) / Math.max(1, halfW));
      return h - archRise * u * u;
    };
    // Bottom kick panels + side stiles + center meeting stiles
    grect(layer, 0, 0, Math.max(4, halfW - gapW / 2), kickH);
    grect(layer, halfW + gapW / 2, 0, Math.max(4, halfW - gapW / 2), kickH);
    gline(layer, 0, 0, 0, sideH);
    gline(layer, w, 0, w, sideH);
    gline(layer, halfW - gapW / 2, 0, halfW - gapW / 2, h);
    gline(layer, halfW + gapW / 2, 0, halfW + gapW / 2, h);
    gline(layer, 0, sideH, halfW - gapW / 2, sideH);
    gline(layer, halfW + gapW / 2, sideH, w, sideH);
    // Smooth segmented arched top rail across both leaves
    const segs = 12;
    for (let i = 0; i < segs; i++) {
      const x1 = (w * i) / segs;
      const x2 = (w * (i + 1)) / segs;
      gline(layer, x1, archTopAt(x1), x2, archTopAt(x2));
    }
    // Vertical picket bars trimmed to arch curve
    const barsPerLeaf = Math.max(5, Math.min(12, Math.round((halfW - frameT * 2) / 6)));
    for (let li = 0; li < 2; li++) {
      const sX = li === 0 ? frameT : halfW + gapW / 2 + frameT;
      const eX = li === 0 ? halfW - gapW / 2 - frameT : w - frameT;
      const step = Math.max(2, eX - sX) / (barsPerLeaf + 1);
      for (let i = 1; i <= barsPerLeaf; i++) {
        const bx = sX + step * i;
        gline(layer, bx, kickH, bx, archTopAt(bx));
      }
    }
  } else if (el.kind === 'triple-casement-window') {
    const layer = 'OPENINGS';
    const sillH = Math.min(3, h * 0.09);
    const bodyH = Math.max(6, h - sillH);
    const frameT = Math.min(3, w * 0.08, bodyH * 0.1);
    const panes = el.divisions ? clampDivisions(el.divisions) : 3;
    grect(layer, -1.5, 0, w + 3, sillH);
    grect(layer, 0, sillH, w, bodyH);
    const innerW = Math.max(4, w - frameT * 2);
    const innerH = Math.max(4, bodyH - frameT * 2);
    const paneW = innerW / panes;
    for (let i = 0; i < panes; i++) {
      const px = frameT + i * paneW;
      grect(layer, px + 1, sillH + frameT + 1, Math.max(2, paneW - 2), Math.max(2, innerH - 2));
      if (i > 0) {
        gline(layer, px, sillH + frameT, px, h - frameT);
      }
    }
  } else if (el.kind === 'four-track-sliding-window') {
    const layer = 'OPENINGS';
    const frameT = Math.min(3, w * 0.06, h * 0.1);
    const panes = el.divisions ? clampDivisions(el.divisions) : 4;
    grect(layer, 0, 0, w, h);
    grect(layer, frameT, frameT, Math.max(4, w - frameT * 2), Math.max(4, h - frameT * 2));
    const innerW = Math.max(4, w - frameT * 2);
    const innerH = Math.max(4, h - frameT * 2);
    const paneW = innerW / panes;
    for (let i = 0; i < panes; i++) {
      const px = frameT + i * paneW;
      grect(layer, px + 0.8, frameT + 0.8, Math.max(2, paneW - 1.6), Math.max(2, innerH - 1.6));
      if (i > 0) {
        gline(layer, px, frameT, px, h - frameT);
      }
    }
  } else if (el.kind === 'arched-window') {
    const layer = 'OPENINGS';
    const sillH = Math.min(3, h * 0.08);
    const bodyH = Math.max(8, h - sillH);
    const rx = w / 2;
    const ry = Math.min(w / 2, bodyH * 0.44);
    const outerR = ry;
    const springY = h - ry;
    const frameT = Math.min(3, w * 0.12, ry * 0.35);
    const innerR = Math.max(2, ry - frameT);
    const cx = x0 + w / 2;
    grect(layer, -1.5, 0, w + 3, sillH);
    gline(layer, 0, sillH, 0, springY);
    gline(layer, w, sillH, w, springY);
    dxf.ellipticalArc(layer, cx, y0 + springY, rx, ry, 0, 180);
    gline(layer, frameT, sillH + frameT, frameT, springY);
    gline(layer, w - frameT, sillH + frameT, w - frameT, springY);
    gline(layer, frameT, sillH + frameT, w - frameT, sillH + frameT);
    gline(layer, frameT, springY, w - frameT, springY);
    dxf.ellipticalArc(layer, cx, y0 + springY, Math.max(2, rx - frameT), Math.max(2, ry - frameT), 0, 180);
    const panes = el.divisions ? clampDivisions(el.divisions) : 2;
    const innerW = Math.max(4, w - frameT * 2);
    for (let i = 1; i < panes; i++) {
      const mx = frameT + (innerW * i) / panes;
      gline(layer, mx, sillH + frameT, mx, springY);
    }
    gline(layer, w / 2, springY, w / 2, springY + innerR);
  } else if (el.kind === 'round-window') {
    const layer = 'OPENINGS';
    const r = Math.min(w, h) / 2;
    const cx = x0 + w / 2;
    const cy = y0 + h / 2;
    const ringT = Math.min(3.5, r * 0.28);
    dxf.circle(layer, cx, cy, r);
    if (r - ringT > 1) {
      dxf.circle(layer, cx, cy, r - ringT);
    }
    if (r - ringT * 1.45 > 1) {
      dxf.circle(layer, cx, cy, r - ringT * 1.45);
    }
  } else if (el.kind === 'slit-window') {
    const layer = 'OPENINGS';
    const sillH = Math.min(2.5, h * 0.05);
    const bodyH = Math.max(6, h - sillH);
    const frameT = Math.min(2.2, w * 0.24, bodyH * 0.06);
    grect(layer, -1, 0, w + 2, sillH);
    grect(layer, 0, sillH, w, bodyH);
    const innerW = Math.max(2, w - frameT * 2);
    const innerH = Math.max(4, bodyH - frameT * 2);
    grect(layer, frameT, sillH + frameT, innerW, innerH);
    const hDivs = Math.max(2, Math.min(5, Math.round(h / 24)));
    for (let i = 1; i < hDivs; i++) {
      const ty = sillH + frameT + (innerH * i) / hDivs;
      gline(layer, frameT, ty, w - frameT, ty);
    }
    const panes = el.divisions ? clampDivisions(el.divisions) : 1;
    for (let i = 1; i < panes; i++) {
      const mx = frameT + (innerW * i) / panes;
      gline(layer, mx, sillH + frameT, mx, h - frameT);
    }
  } else if (el.kind === 'french-window') {
    const layer = 'OPENINGS';
    const outerT = Math.min(3, w * 0.08, h * 0.05);
    const kickH = Math.min(10, h * 0.14);
    const leaves = el.divisions ? clampDivisions(el.divisions) : 2;
    grect(layer, 0, 0, w, h);
    const innerW = Math.max(4, w - outerT * 2);
    const leafW = innerW / leaves;
    const glassH = Math.max(4, h - outerT * 2 - kickH);
    for (let i = 0; i < leaves; i++) {
      const lx = outerT + i * leafW;
      grect(layer, lx, 0, leafW, h - outerT);
      grect(layer, lx + 1.8, kickH, Math.max(2, leafW - 3.6), glassH);
      for (let r = 1; r < 4; r++) {
        const my = kickH + (glassH * r) / 4;
        gline(layer, lx + 1.8, my, lx + leafW - 1.8, my);
      }
    }
  } else if (el.kind === 'stone-frame-window') {
    const layer = 'OPENINGS';
    const stoneT = Math.min(6, w * 0.19, h * 0.19);
    grect('ELEMENTS', 0, 0, w, h);
    gline('ELEMENTS', 0, 0, stoneT, stoneT);
    gline('ELEMENTS', w, 0, w - stoneT, stoneT);
    gline('ELEMENTS', 0, h, stoneT, h - stoneT);
    gline('ELEMENTS', w, h, w - stoneT, h - stoneT);
    const ww = Math.max(6, w - stoneT * 2);
    const wh = Math.max(6, h - stoneT * 2);
    grect(layer, stoneT, stoneT, ww, wh);
    const sashT = Math.min(2, ww * 0.1, wh * 0.1);
    const iw = Math.max(4, ww - sashT * 2);
    const ih = Math.max(4, wh - sashT * 2);
    const panes = el.divisions ? clampDivisions(el.divisions) : 2;
    const pw = iw / panes;
    for (let i = 0; i < panes; i++) {
      const px = stoneT + sashT + i * pw;
      grect(layer, px + 0.8, stoneT + sashT + 0.8, Math.max(2, pw - 1.6), Math.max(2, ih - 1.6));
      if (i > 0) {
        gline(layer, px, stoneT + sashT, px, stoneT + wh - sashT);
      }
    }
  } else if (el.kind === 'grille-window') {
    const layer = 'OPENINGS';
    const sillH = Math.min(2.5, h * 0.08);
    const bodyH = Math.max(6, h - sillH);
    const frameT = Math.min(2.8, w * 0.1, bodyH * 0.1);
    grect(layer, -1.5, 0, w + 3, sillH);
    grect(layer, 0, sillH, w, bodyH);
    const innerW = Math.max(4, w - frameT * 2);
    const innerH = Math.max(4, bodyH - frameT * 2);
    grect(layer, frameT, sillH + frameT, innerW, innerH);
    const vBars = Math.max(4, Math.min(14, Math.round(innerW / 5.5)));
    for (let i = 1; i <= vBars; i++) {
      const vx = frameT + (innerW * i) / (vBars + 1);
      gline(layer, vx, sillH + frameT, vx, h - frameT);
    }
    const hBars = Math.max(2, Math.min(8, Math.round(innerH / 10)));
    for (let i = 1; i <= hBars; i++) {
      const hy = sillH + frameT + (innerH * i) / (hBars + 1);
      gline(layer, frameT, hy, w - frameT, hy);
    }
  } else if (el.kind === 'glass-panel-door') {
    const layer = 'OPENINGS';
    const frameT = Math.min(2.6, w * 0.12, h * 0.05);
    const leafW = Math.max(4, w - frameT * 2);
    const leafH = Math.max(8, h - frameT);
    const stileW = Math.max(3, leafW * 0.14);
    const topH = Math.max(3.5, leafH * 0.075);
    const kickH = Math.max(12, leafH * 0.24);
    grect(layer, 0, 0, w, h);
    grect(layer, frameT, 0, leafW, leafH);
    const gw = Math.max(2, leafW - stileW * 2);
    const gh = Math.max(4, leafH - topH - kickH);
    grect(layer, frameT + stileW, kickH, gw, gh);
    dxf.circle(layer, gx(w - frameT - stileW * 0.55), gy(h * 0.46), 1.3);
  } else if (el.kind === 'french-door') {
    const layer = 'OPENINGS';
    const outerT = Math.min(2.6, w * 0.075, h * 0.045);
    const leaves = el.divisions ? clampDivisions(el.divisions) : 2;
    grect(layer, 0, 0, w, h);
    const innerW = Math.max(6, w - outerT * 2);
    const innerH = Math.max(8, h - outerT);
    const leafW = innerW / leaves;
    const stileW = Math.max(2.2, Math.min(leafW * 0.14, 3.2));
    const botH = Math.max(4, innerH * 0.085);
    for (let i = 0; i < leaves; i++) {
      const lx = outerT + i * leafW;
      grect(layer, lx, 0, leafW, innerH);
      grect(layer, lx + stileW, botH, Math.max(2, leafW - stileW * 2), Math.max(4, innerH - stileW - botH));
    }
  } else if (el.kind === 'door-with-sidelights') {
    const layer = 'OPENINGS';
    const outerT = Math.min(2.5, w * 0.055, h * 0.045);
    const mullionW = Math.max(2.2, outerT);
    const innerW = Math.max(8, w - outerT * 2);
    const innerH = Math.max(8, h - outerT);
    const sideW = Math.max(6, Math.min(innerW * 0.22, 13));
    const centerX = outerT + sideW + mullionW;
    const centerW = Math.max(6, innerW - sideW * 2 - mullionW * 2);
    grect(layer, 0, 0, w, h);
    // Left & right sidelights
    for (const sx of [outerT, w - outerT - sideW]) {
      grect(layer, sx, 0, sideW, innerH);
      grect(layer, sx + 1.5, innerH * 0.14, Math.max(2, sideW - 3), Math.max(4, innerH * 0.82));
    }
    // Central main door + two decorative panels
    grect(layer, centerX, 0, centerW, innerH);
    const padX = Math.max(3.5, centerW * 0.14);
    const padY = Math.max(4, innerH * 0.08);
    const panelH = Math.max(4, (innerH - padY * 3) / 2);
    if (centerW > padX * 2 + 2) {
      grect(layer, centerX + padX, padY, centerW - padX * 2, panelH);
      grect(layer, centerX + padX, padY * 2 + panelH, centerW - padX * 2, panelH);
    }
    dxf.circle(layer, gx(centerX + centerW - padX * 0.55), gy(innerH * 0.48), 1.3);
  } else if (el.kind === 'door-with-steps') {
    const layer = 'OPENINGS';
    const stepsH = Math.min(12, h * 0.22);
    const stepH = stepsH / 2;
    const doorH = Math.max(10, h - stepsH);
    const insetX = Math.min(3.5, w * 0.1);
    const doorW = Math.max(6, w - insetX * 2);
    const frameT = Math.min(2.4, doorW * 0.12, doorH * 0.05);
    // Two entrance steps below door
    grect('ELEMENTS', 0, 0, w, stepH);
    grect('ELEMENTS', insetX * 0.5, stepH, Math.max(4, w - insetX), stepH);
    // Main door above steps
    grect(layer, insetX, stepsH, doorW, doorH);
    grect(layer, insetX + frameT, stepsH, Math.max(4, doorW - frameT * 2), Math.max(6, doorH - frameT));
    const padX = Math.max(3, (doorW - frameT * 2) * 0.15);
    const padY = Math.max(3.5, (doorH - frameT) * 0.08);
    const panelH = Math.max(3, (doorH - frameT - padY * 3) / 2);
    if (doorW - frameT * 2 > padX * 2 + 2) {
      grect(layer, insetX + frameT + padX, stepsH + padY, doorW - frameT * 2 - padX * 2, panelH);
      grect(layer, insetX + frameT + padX, stepsH + padY * 2 + panelH, doorW - frameT * 2 - padX * 2, panelH);
    }
    dxf.circle(layer, gx(insetX + doorW - frameT - padX * 0.5), gy(stepsH + doorH * 0.46), 1.3);
  } else if (el.kind === 'sectional-garage-door') {
    const layer = 'OPENINGS';
    const frameT = Math.min(3, w * 0.045, h * 0.06);
    const sealH = Math.max(2, h * 0.032);
    const iw = Math.max(6, w - frameT * 2);
    const ih = Math.max(8, h - frameT - sealH);
    const sections = Math.max(4, Math.min(6, Math.round(ih / 18)));
    const secH = ih / sections;
    const cols = Math.max(3, Math.min(6, Math.round(iw / 28)));
    const colW = iw / cols;
    const padX = Math.max(2.5, colW * 0.14);
    const padY = Math.max(2, secH * 0.2);
    grect(layer, 0, 0, w, h);
    grect(layer, frameT, 0, iw, sealH);
    for (let r = 0; r < sections; r++) {
      const sy = sealH + r * secH;
      grect(layer, frameT, sy, iw, secH);
      for (let c = 0; c < cols; c++) {
        const cx = frameT + c * colW + padX;
        grect(layer, cx, sy + padY, Math.max(2, colW - padX * 2), Math.max(2, secH - padY * 2));
      }
    }
  } else if (el.kind === 'bi-fold-gate') {
    const layer = 'OPENINGS';
    const trackH = Math.min(3, h * 0.08);
    const gateH = Math.max(8, h - trackH);
    const frameT = Math.min(2.6, w * 0.035, gateH * 0.09);
    const kickH = Math.min(gateH * 0.25, 15);
    const leafW = w / 4;
    grect(layer, -2, 0, w + 4, Math.max(1.2, trackH * 0.5));
    for (let i = 0; i < 4; i++) {
      const lx = i * leafW;
      grect(layer, lx, trackH, leafW, gateH);
      grect(layer, lx, trackH, leafW, kickH);
      gline(layer, lx, trackH + kickH + (gateH - kickH) * 0.48, lx + leafW, trackH + kickH + (gateH - kickH) * 0.48);
      for (let bx = lx + frameT + 5.5; bx < lx + leafW - frameT - 1; bx += 5.5) {
        gline(layer, bx, trackH + kickH, bx, h - frameT);
      }
      // Dashed architectural fold lines
      const foldApexX = i === 0 || i === 2 ? lx + leafW : lx;
      const foldBaseX = i === 0 || i === 2 ? lx : lx + leafW;
      gline(layer, foldBaseX, trackH + frameT, foldApexX, trackH + gateH * 0.5, 'DASHED');
      gline(layer, foldBaseX, h - frameT, foldApexX, trackH + gateH * 0.5, 'DASHED');
    }
  } else if (el.kind === 'sliding-gate') {
    const layer = 'OPENINGS';
    const trackH = Math.min(4, h * 0.1);
    const gateH = Math.max(8, h - trackH);
    const frameT = Math.min(3, w * 0.04, gateH * 0.1);
    const kickH = Math.min(gateH * 0.25, 15);
    // Ground sliding track line + 2 roller wheels
    gline(layer, -6, 0, w + 6, 0);
    dxf.circle(layer, gx(w * 0.15), gy(trackH * 0.45), Math.max(1.4, trackH * 0.35));
    dxf.circle(layer, gx(w * 0.85), gy(trackH * 0.45), Math.max(1.4, trackH * 0.35));
    // Single-leaf frame, mid rail, kickplate & vertical bars
    grect(layer, 0, trackH, w, gateH);
    grect(layer, 0, trackH, w, kickH);
    gline(layer, 0, trackH + kickH + (gateH - kickH) * 0.5, w, trackH + kickH + (gateH - kickH) * 0.5);
    for (let bx = frameT + 6; bx < w - frameT - 1; bx += 6) {
      gline(layer, bx, trackH + kickH, bx, h - frameT);
    }
    // Slide direction arrow
    const arrowY = trackH + kickH * 0.5;
    const half = Math.min(18, w * 0.18);
    gline(layer, w / 2 - half, arrowY, w / 2 + half, arrowY);
    gline(layer, w / 2 + half - 4, arrowY + 2.5, w / 2 + half, arrowY);
    gline(layer, w / 2 + half - 4, arrowY - 2.5, w / 2 + half, arrowY);
  } else if (el.kind === 'double-swing-gate') {
    const layer = 'OPENINGS';
    const postW = Math.min(5.5, w * 0.08);
    const postX = (w - postW) / 2;
    const leafW = Math.max(4, (w - postW) / 2);
    const frameT = Math.min(2.6, leafW * 0.1, h * 0.09);
    const kickH = Math.min(h * 0.25, 15);
    const midY = kickH + (h - kickH) * 0.5;
    // Centre post + cap
    grect(layer, postX, 0, postW, h);
    grect(layer, postX - 1.5, h - 2.5, postW + 3, 3.5);
    // Left & right symmetrical leaves
    for (const lx of [0, postX + postW]) {
      grect(layer, lx, 0, leafW, h);
      grect(layer, lx, 0, leafW, kickH);
      gline(layer, lx, midY, lx + leafW, midY);
      for (let bx = lx + frameT + 5.8; bx < lx + leafW - frameT - 1; bx += 5.8) {
        gline(layer, bx, kickH, bx, h - frameT);
      }
    }
  } else if (el.kind === 'cantilever-balcony') {
    const layer = 'OPENINGS';
    const slabH = Math.min(8, h * 0.12);
    const railH = Math.min(42, h * 0.44);
    const handrailH = 2.2;
    const doorPad = Math.max(8, w * 0.1);
    const doorTopY = h - Math.max(8, h * 0.14);
    const doorW = Math.max(8, w - doorPad * 2);
    // Sliding glass door behind
    grect(layer, doorPad, slabH, doorW, Math.max(8, doorTopY - slabH));
    gline(layer, doorPad + doorW / 3, slabH, doorPad + doorW / 3, doorTopY);
    gline(layer, doorPad + (doorW * 2) / 3, slabH, doorPad + (doorW * 2) / 3, doorTopY);
    // Cantilevered bottom slab fascia
    grect('ELEMENTS', -2, 0, w + 4, slabH);
    // Glass balustrade + top handrail
    grect(layer, 0, slabH, w, Math.max(4, railH - slabH - handrailH));
    grect(layer, -1.5, railH - handrailH, w + 3, handrailH);
    const panels = Math.max(3, Math.min(6, Math.round(w / 34)));
    for (let i = 1; i < panels; i++) {
      const px = (w * i) / panels;
      gline(layer, px, slabH, px, railH - handrailH);
    }
  } else if (el.kind === 'juliet-balcony') {
    const layer = 'OPENINGS';
    const sillH = Math.min(3.5, h * 0.06);
    const doorH = Math.max(10, h - sillH);
    const outerT = Math.min(2.6, w * 0.08, h * 0.045);
    const guardH = Math.min(42, doorH * 0.56);
    // Sill ledge & full-height double French door frame
    grect('ELEMENTS', -3, 0, w + 6, sillH);
    grect(layer, 0, sillH, w, doorH);
    grect(layer, outerT, sillH, Math.max(4, w - outerT * 2), Math.max(6, doorH - outerT));
    gline(layer, w / 2, sillH, w / 2, h - outerT);
    // Shallow front Juliet guard railing
    grect(layer, -2, sillH, w + 4, guardH);
    gline(layer, -2.5, sillH + guardH - 2, w + 2.5, sillH + guardH - 2);
    const pickets = Math.max(5, Math.min(12, Math.round(w / 7)));
    for (let i = 1; i <= pickets; i++) {
      const px = -2 + ((w + 4) * i) / (pickets + 1);
      gline(layer, px, sillH, px, sillH + guardH - 2);
    }
  } else if (el.kind === 'planter-edge-balcony') {
    const layer = 'OPENINGS';
    const planterH = Math.min(18, h * 0.2);
    const rimH = Math.max(2.5, planterH * 0.18);
    const railH = Math.min(42, h * 0.44);
    const handrailH = 2.2;
    const doorPad = Math.max(8, w * 0.1);
    const doorTopY = h - Math.max(8, h * 0.14);
    const doorW = Math.max(8, w - doorPad * 2);
    // Backdrop sliding doors
    grect(layer, doorPad, planterH, doorW, Math.max(8, doorTopY - planterH));
    gline(layer, doorPad + doorW / 3, planterH, doorPad + doorW / 3, doorTopY);
    gline(layer, doorPad + (doorW * 2) / 3, planterH, doorPad + (doorW * 2) / 3, doorTopY);
    // Glass balustrade above planter
    grect(layer, 0, planterH, w, Math.max(4, railH - planterH - handrailH));
    grect(layer, -1.5, railH - handrailH, w + 3, handrailH);
    // Integrated front planter trough + coping rim + foliage arcs
    grect('ELEMENTS', 0, 0, w, Math.max(3, planterH - rimH));
    grect('ELEMENTS', -2, planterH - rimH, w + 4, rimH);
    const tufts = Math.max(5, Math.min(11, Math.round(w / 14)));
    const span = w * 0.9;
    const step = span / tufts;
    for (let i = 0; i < tufts; i++) {
      const cx = gx(w * 0.05 + step * (i + 0.5));
      dxf.arc('ELEMENTS', cx, gy(planterH), Math.min(step * 0.52, 7), 0, 180);
    }
  } else if (el.kind === 'corner-balcony') {
    const layer = 'OPENINGS';
    const postW = Math.min(4.5, w * 0.06);
    const returnW = Math.min(w * 0.28, (w - postW) * 0.32);
    const frontW = Math.max(10, w - postW - returnW);
    const postX = frontW;
    const returnX = postX + postW;
    const taperY = Math.min(7, h * 0.08);
    const slabH = Math.min(8, h * 0.12);
    const topH = Math.min(6, h * 0.1);
    const railH = Math.min(42, h * 0.44);
    // Front canopy, corner post, bottom slab & glass railing
    grect('ELEMENTS', 0, h - topH, frontW + postW, topH);
    grect('ELEMENTS', postX, slabH, postW, Math.max(4, h - topH - slabH));
    grect('ELEMENTS', 0, 0, frontW + postW, slabH);
    grect(layer, 0, slabH, frontW + postW, Math.max(4, railH - slabH));
    // Front recessed sliding door
    const doorPad = Math.max(6, frontW * 0.1);
    const doorW = Math.max(6, frontW - doorPad * 2);
    grect(layer, doorPad, slabH, doorW, Math.max(8, h - topH - 5 - slabH));
    gline(layer, doorPad + doorW / 2, slabH, doorPad + doorW / 2, h - topH - 5);
    // Angled side-return wing (canopy, glass railing & bottom slab)
    gline('ELEMENTS', returnX, h, w, h - taperY);
    gline('ELEMENTS', w, h - taperY, w, h - taperY - topH);
    gline('ELEMENTS', w, h - taperY - topH, returnX, h - topH);
    gline(layer, returnX, railH, w, railH + taperY * 0.55);
    gline(layer, w, railH + taperY * 0.55, w, slabH + taperY * 0.55);
    gline('ELEMENTS', returnX, slabH, w, slabH + taperY * 0.55);
    gline('ELEMENTS', returnX, 0, w, taperY * 0.55);
    gline('ELEMENTS', w, taperY * 0.55, w, slabH + taperY * 0.55);
  } else if (el.kind === 'pergola-top-balcony') {
    const layer = 'OPENINGS';
    const rafterH = Math.min(7, h * 0.09);
    const girderH = Math.min(5, h * 0.065);
    const topTotal = rafterH + girderH;
    const overhang = Math.min(5, w * 0.07);
    const postW = Math.min(5, w * 0.07);
    const slabH = Math.min(7.5, h * 0.11);
    const railH = Math.min(42, h * 0.42);
    const innerL = overhang + postW;
    const innerSpan = Math.max(8, w - innerL * 2);
    // Pergola overhanging rafters + girder + corner posts
    grect('ELEMENTS', overhang * 0.35, h - topTotal, Math.max(6, w - overhang * 0.7), girderH);
    const count = Math.max(6, Math.min(18, Math.round(w / 10)));
    const rw = Math.max(3, (w / count) * 0.42);
    const step = count > 1 ? (w - rw) / (count - 1) : 0;
    for (let i = 0; i < count; i++) {
      grect('ELEMENTS', i * step, h - rafterH, rw, rafterH);
    }
    grect('ELEMENTS', overhang, slabH, postW, Math.max(4, h - topTotal - slabH));
    grect('ELEMENTS', w - overhang - postW, slabH, postW, Math.max(4, h - topTotal - slabH));
    // Bottom balcony slab + glass balustrade + recessed glazed door
    grect('ELEMENTS', overhang * 0.4, 0, Math.max(6, w - overhang * 0.8), slabH);
    grect(layer, innerL, slabH, innerSpan, Math.max(4, railH - slabH));
    const doorPad = Math.max(4, innerSpan * 0.07);
    grect(layer, innerL + doorPad, slabH, Math.max(6, innerSpan - doorPad * 2), Math.max(8, h - topTotal - 4 - slabH));
    gline(layer, w / 2, slabH, w / 2, h - topTotal - 4);
  } else if (el.kind === 'curved-balcony') {
    const layer = 'OPENINGS';
    const slabH = Math.min(8, h * 0.11);
    const bowDepth = Math.min(9, h * 0.085);
    const railH = Math.min(42, h * 0.44);
    const handrailH = 2.2;
    const doorPad = Math.max(8, w * 0.12);
    const doorTopY = h - Math.max(8, h * 0.13);
    const doorW = Math.max(8, w - doorPad * 2);
    // Recessed 3-panel sliding door behind curved balcony
    grect(layer, doorPad, slabH, doorW, Math.max(8, doorTopY - slabH));
    gline(layer, doorPad + doorW / 3, slabH, doorPad + doorW / 3, doorTopY);
    gline(layer, doorPad + (doorW * 2) / 3, slabH, doorPad + (doorW * 2) / 3, doorTopY);
    // Curved slab edge, glass balustrade, and top handrail approximated with smooth polylines
    const segments = 16;
    const bowAt = (baseY: number, t: number) => baseY - 2 * t * (1 - t) * bowDepth;
    const slabBaseY = bowDepth * 0.5;
    const slabTopBaseY = slabBaseY + slabH;
    const glassTopBaseY = railH - handrailH + bowDepth * 0.35;
    const railTopBaseY = railH + bowDepth * 0.35;
    for (let i = 0; i < segments; i++) {
      const t0 = i / segments;
      const t1 = (i + 1) / segments;
      const x0s = w * t0;
      const x1s = w * t1;
      gline('ELEMENTS', x0s, bowAt(slabBaseY, t0), x1s, bowAt(slabBaseY, t1));
      gline('ELEMENTS', x0s, bowAt(slabTopBaseY, t0), x1s, bowAt(slabTopBaseY, t1));
      gline(layer, x0s, bowAt(glassTopBaseY, t0), x1s, bowAt(glassTopBaseY, t1));
      gline(layer, x0s, bowAt(railTopBaseY, t0), x1s, bowAt(railTopBaseY, t1));
    }
    // Side verticals + foreshortened glass seams
    gline('ELEMENTS', 0, slabBaseY, 0, slabTopBaseY);
    gline('ELEMENTS', w, slabBaseY, w, slabTopBaseY);
    gline(layer, 0, slabTopBaseY, 0, railTopBaseY);
    gline(layer, w, slabTopBaseY, w, railTopBaseY);
    for (const t of [0.12, 0.28, 0.5, 0.72, 0.88]) {
      gline(layer, w * t, bowAt(slabTopBaseY, t), w * t, bowAt(glassTopBaseY, t));
    }
  } else if (el.kind === 'privacy-screen-balcony') {
    const layer = 'OPENINGS';
    const slabH = Math.min(8, h * 0.11);
    const topCapH = Math.min(5.5, h * 0.08);
    const railH = Math.min(42, h * 0.44);
    const handrailH = 2.2;
    const screenW = Math.max(18, w * 0.28);
    const openW = Math.max(10, w - screenW);
    const screenX = openW;
    const screenH = Math.max(8, h - slabH - topCapH);
    const screenFrameT = Math.min(3, screenW * 0.09);
    // Top cap & bottom slab fascia
    grect('ELEMENTS', 0, h - topCapH, w, topCapH);
    grect('ELEMENTS', 0, 0, w, slabH);
    // Left open bay recessed sliding door & glass railing
    const doorPad = Math.max(6, openW * 0.08);
    const doorW = Math.max(6, openW - doorPad * 2);
    const doorTopY = h - topCapH - Math.max(4, h * 0.06);
    grect(layer, doorPad, slabH, doorW, Math.max(8, doorTopY - slabH));
    gline(layer, doorPad + doorW / 2, slabH, doorPad + doorW / 2, doorTopY);
    grect(layer, 0, slabH, openW, Math.max(4, railH - slabH - handrailH));
    grect(layer, 0, railH - handrailH, openW, handrailH);
    const gPanels = Math.max(2, Math.min(4, Math.round(openW / 32)));
    for (let i = 1; i < gPanels; i++) {
      const px = (openW * i) / gPanels;
      gline(layer, px, slabH, px, railH - handrailH);
    }
    // Right side full-height CNC jaali privacy screen
    grect('ELEMENTS', screenX, slabH, screenW, screenH);
    const jInX = screenX + screenFrameT;
    const jInY = slabH + screenFrameT;
    const jInW = Math.max(4, screenW - screenFrameT * 2);
    const jInH = Math.max(6, screenH - screenFrameT * 2);
    grect('ELEMENTS', jInX, jInY, jInW, jInH);
    const jCols = Math.max(2, Math.min(4, Math.round(jInW / 10)));
    const jRows = Math.max(4, Math.min(10, Math.round(jInH / 12)));
    const cw = jInW / jCols;
    const ch = jInH / jRows;
    for (let r = 0; r < jRows; r++) {
      for (let c = 0; c < jCols; c++) {
        const cx = jInX + (c + 0.5) * cw;
        const cy = jInY + (r + 0.5) * ch;
        const rx = cw * 0.46;
        const ry = ch * 0.46;
        gline('ELEMENTS', cx, cy - ry, cx + rx, cy);
        gline('ELEMENTS', cx + rx, cy, cx, cy + ry);
        gline('ELEMENTS', cx, cy + ry, cx - rx, cy);
        gline('ELEMENTS', cx - rx, cy, cx, cy - ry);
      }
    }
  } else if (el.kind === 'double-height-balcony') {
    const layer = 'OPENINGS';
    const pierW = Math.min(w * 0.12, 8);
    const topFasciaH = Math.min(h * 0.06, 9);
    const botSlabH = Math.min(h * 0.06, 9);
    const midSlabH = Math.min(h * 0.065, 10);
    const innerX = pierW;
    const innerW = Math.max(8, w - pierW * 2);
    const midSlabBotY = h * 0.5 - midSlabH / 2;
    const midSlabTopY = midSlabBotY + midSlabH;
    const railH = Math.min(40, (midSlabBotY - botSlabH) * 0.44);
    const handrailH = 2.0;
    // Outer portal piers, top canopy, mid-slab band, bottom slab
    grect('ELEMENTS', 0, 0, pierW, h);
    grect('ELEMENTS', w - pierW, 0, pierW, h);
    grect('ELEMENTS', 0, h - topFasciaH, w, topFasciaH);
    grect('ELEMENTS', 0, midSlabBotY, w, midSlabH);
    grect('ELEMENTS', 0, 0, w, botSlabH);
    // Lower and upper balcony openings + glass railings
    const tiers: [number, number][] = [
      [botSlabH, midSlabBotY],
      [midSlabTopY, h - topFasciaH],
    ];
    for (const [tierBot, tierTop] of tiers) {
      const tierH = Math.max(8, tierTop - tierBot);
      const doorPad = Math.max(4, innerW * 0.06);
      const doorW = Math.max(6, innerW - doorPad * 2);
      const doorTopY = tierTop - Math.max(4, tierH * 0.08);
      grect(layer, innerX + doorPad, tierBot, doorW, Math.max(6, doorTopY - tierBot));
      gline(layer, innerX + doorPad + doorW / 3, tierBot, innerX + doorPad + doorW / 3, doorTopY);
      gline(layer, innerX + doorPad + (doorW * 2) / 3, tierBot, innerX + doorPad + (doorW * 2) / 3, doorTopY);
      const rH = Math.min(railH, tierH * 0.46);
      grect(layer, innerX, tierBot, innerW, Math.max(3, rH - handrailH));
      grect(layer, innerX, tierBot + rH - handrailH, innerW, handrailH);
      const panels = Math.max(3, Math.min(5, Math.round(innerW / 32)));
      for (let i = 1; i < panels; i++) {
        const px = innerX + (innerW * i) / panels;
        gline(layer, px, tierBot, px, tierBot + rH - handrailH);
      }
    }
  } else if (el.kind === 'bay-balcony') {
    const layer = 'OPENINGS';
    const sideW = w * 0.22;
    const leftX = sideW;
    const rightX = w - sideW;
    const taperY = Math.min(8, h * 0.08);
    const slabH = Math.min(8, h * 0.11);
    const topCapH = Math.min(5.5, h * 0.075);
    const railH = Math.min(42, h * 0.44);
    const handrailH = 2.2;
    // Recessed 3-panel sliding door behind bay
    const doorPad = Math.max(6, sideW * 0.55);
    const doorW = Math.max(8, w - doorPad * 2);
    const doorTopY = h - topCapH - Math.max(5, h * 0.06);
    grect(layer, doorPad, slabH, doorW, Math.max(8, doorTopY - slabH));
    gline(layer, doorPad + doorW / 3, slabH, doorPad + doorW / 3, doorTopY);
    gline(layer, doorPad + (doorW * 2) / 3, slabH, doorPad + (doorW * 2) / 3, doorTopY);
    // Upper 3-face bay canopy fascia
    const outerTop = h - taperY * 0.65;
    grect('ELEMENTS', leftX, h - topCapH, rightX - leftX, topCapH);
    gline('ELEMENTS', 0, outerTop, leftX, h);
    gline('ELEMENTS', 0, outerTop - topCapH, leftX, h - topCapH);
    gline('ELEMENTS', 0, outerTop, 0, outerTop - topCapH);
    gline('ELEMENTS', rightX, h, w, outerTop);
    gline('ELEMENTS', rightX, h - topCapH, w, outerTop - topCapH);
    gline('ELEMENTS', w, outerTop, w, outerTop - topCapH);
    // 3-face angled bottom slab fascia
    grect('ELEMENTS', leftX, 0, rightX - leftX, slabH);
    gline('ELEMENTS', 0, taperY, leftX, 0);
    gline('ELEMENTS', 0, taperY + slabH, leftX, slabH);
    gline('ELEMENTS', 0, taperY, 0, taperY + slabH);
    gline('ELEMENTS', rightX, 0, w, taperY);
    gline('ELEMENTS', rightX, slabH, w, taperY + slabH);
    gline('ELEMENTS', w, taperY, w, taperY + slabH);
    // 3-face angled glass railing & mitered top handrail
    const outerRailTop = railH + taperY * 0.72;
    grect(layer, leftX, slabH, rightX - leftX, Math.max(4, railH - slabH - handrailH));
    grect(layer, leftX, railH - handrailH, rightX - leftX, handrailH);
    gline(layer, w / 2, slabH, w / 2, railH - handrailH);
    gline(layer, 0, outerRailTop, leftX, railH);
    gline(layer, 0, outerRailTop - handrailH, leftX, railH - handrailH);
    gline(layer, 0, taperY + slabH, 0, outerRailTop);
    gline(layer, rightX, railH, w, outerRailTop);
    gline(layer, rightX, railH - handrailH, w, outerRailTop - handrailH);
    gline(layer, w, taperY + slabH, w, outerRailTop);
  } else if (el.kind === 'ac-ledge-balcony') {
    const layer = 'OPENINGS';
    const slabH = Math.min(8, h * 0.11);
    const railH = Math.min(42, h * 0.44);
    const handrailH = 2.2;
    const acBayW = Math.max(24, w * 0.32);
    const openW = Math.max(10, w - acBayW);
    const acBayX = openW;
    // Left recessed sliding door & glass balustrade
    const doorPad = Math.max(6, openW * 0.08);
    const doorW = Math.max(6, openW - doorPad * 2);
    const doorTopY = h - Math.max(7, h * 0.12);
    grect(layer, doorPad, slabH, doorW, Math.max(8, doorTopY - slabH));
    gline(layer, doorPad + doorW / 2, slabH, doorPad + doorW / 2, doorTopY);
    grect(layer, 0, slabH, openW, Math.max(4, railH - slabH - handrailH));
    const gPanels = Math.max(2, Math.min(4, Math.round(openW / 32)));
    for (let i = 1; i < gPanels; i++) {
      const px = (openW * i) / gPanels;
      gline(layer, px, slabH, px, railH - handrailH);
    }
    // Right AC outdoor condenser unit on ledge
    const acPad = Math.max(3, acBayW * 0.1);
    const acUnitW = Math.max(6, acBayW - acPad * 2);
    const acUnitH = Math.min(22, h * 0.28);
    const acUnitX = acBayX + acPad;
    const acUnitBotY = railH - acUnitH * 0.28;
    grect('ELEMENTS', acUnitX, acUnitBotY, acUnitW, acUnitH);
    const fanR = Math.min(acUnitH * 0.36, acUnitW * 0.26);
    dxf.circle(
      'ELEMENTS',
      gx(acUnitX + acUnitW * 0.36),
      gy(acUnitBotY + acUnitH * 0.5),
      fanR
    );
    gline('ELEMENTS', acUnitX + acUnitW * 0.72, acUnitBotY + acUnitH * 0.14, acUnitX + acUnitW * 0.72, acUnitBotY + acUnitH * 0.86);
    // Right louvered enclosure below railing line
    const lH = Math.max(4, railH - slabH - handrailH);
    grect('ELEMENTS', acBayX, slabH, acBayW, lH);
    const slats = Math.max(5, Math.min(10, Math.round(lH / 4)));
    for (let i = 1; i < slats; i++) {
      const sy = slabH + (lH * i) / slats;
      gline('ELEMENTS', acBayX + 2, sy, acBayX + acBayW - 2, sy);
    }
    // Continuous top handrail + divider post + bottom slabs
    grect(layer, -1.5, railH - handrailH, w + 3, handrailH);
    gline('ELEMENTS', acBayX, slabH, acBayX, railH);
    grect('ELEMENTS', -1.8, 0, openW + 1.8, slabH);
    grect('ELEMENTS', acBayX, slabH * 0.14, acBayW + 1.8, slabH * 0.86);
  } else if (el.kind === 'rolling-shutter') {
    const layer = 'OPENINGS';
    grect(layer, 0, 0, w, h);
    const hoodH = Math.min(12, h * 0.14);
    grect(layer, 0, h - hoodH, w, hoodH);
    for (let sy = 5; sy < h - hoodH; sy += 5) {
      gline(layer, 2, sy, w - 2, sy);
    }
  } else if (el.kind === 'arch') {
    const layer = 'OPENINGS';
    const pierW = Math.min(w * 0.18, 12);
    const innerR = Math.max(4, w / 2 - pierW);
    const outerR = w / 2;
    const springY = Math.max(0, h - outerR);
    const cx = x0 + w / 2;

    gline(layer, 0, 0, 0, springY);
    gline(layer, w, 0, w, springY);
    dxf.arc(layer, cx, y0 + springY, outerR, 0, 180);
    gline(layer, pierW, 0, pierW, springY);
    gline(layer, w - pierW, 0, w - pierW, springY);
    dxf.arc(layer, cx, y0 + springY, innerR, 0, 180);
    gline(layer, 0, 0, pierW, 0);
    gline(layer, w - pierW, 0, w, 0);
  } else if (el.kind === 'main-gate' || el.kind === 'wicket-gate') {
    const layer = 'OPENINGS';
    grect(layer, 0, 0, w, h);
    if (el.kind === 'main-gate') {
      gline(layer, w / 2, 0, w / 2, h);
    }
    const spacing = 6;
    for (let gxPos = spacing; gxPos < w - 2; gxPos += spacing) {
      gline(layer, gxPos, 4, gxPos, h - 4);
    }
    gline(layer, 0, h * 0.25, w, h * 0.25);
  } else if (el.kind === 'staircase-mumty') {
    const layer = 'ELEMENTS';
    const roofH = Math.min(6, h * 0.1);
    grect(layer, 0, 0, w, h - roofH);
    grect(layer, -3, h - roofH, w + 6, roofH);
    const doorW = Math.min(36, w * 0.42);
    const doorH = Math.min(h - roofH - 8, 72);
    if (doorW > 10 && doorH > 18) {
      const doorX = (w - doorW) / 2;
      grect('OPENINGS', doorX, 0, doorW, doorH);
      dxf.circle('OPENINGS', gx(doorX + doorW - 5), gy(doorH * 0.44), 1.4);
    }
  } else if (el.kind === 'overhead-water-tank') {
    const layer = 'ELEMENTS';
    const domeH = Math.min(w * 0.35, h * 0.28);
    const bodyH = Math.max(4, h - domeH);
    grect(layer, 0, 0, w, bodyH);
    gline(layer, 0, bodyH * 0.33, w, bodyH * 0.33);
    gline(layer, 0, bodyH * 0.66, w, bodyH * 0.66);
    dxf.ellipticalArc(layer, x0 + w / 2, y0 + bodyH, w / 2, domeH, 0, 180);
    const lidW = Math.min(14, w * 0.32);
    grect(layer, (w - lidW) / 2, h - 3, lidW, 3);
  } else if (el.kind === 'square-column' || el.kind === 'round-column' || el.kind === 'gate-pillar') {
    const layer = 'ELEMENTS';
    const capH = Math.min(6, h * 0.1);
    const baseH = Math.min(6, h * 0.1);
    grect(layer, -1.5, 0, w + 3, baseH);
    grect(layer, 0, baseH, w, Math.max(2, h - capH - baseH));
    grect(layer, -1.5, h - capH, w + 3, capH);
    if (el.kind === 'round-column' && w >= 8) {
      gline(layer, w * 0.25, baseH, w * 0.25, h - capH);
      gline(layer, w * 0.5, baseH, w * 0.5, h - capH);
      gline(layer, w * 0.75, baseH, w * 0.75, h - capH);
    }
  } else if (el.kind === 'vertical-fin') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    if (w >= 6) {
      gline(layer, w * 0.35, 0, w * 0.35, h);
    }
  } else if (el.kind === 'parallel-strips' || el.kind === 'thin-lines') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const count = el.kind === 'parallel-strips' ? 4 : 3;
    for (let i = 1; i < count; i++) {
      const sy = (h * i) / count;
      gline(layer, 0, sy, w, sy);
    }
  } else if (el.kind === 'decorative-rafters' || el.kind === 'pergola') {
    const layer = 'ELEMENTS';
    const beamH = Math.min(6, h * 0.35);
    grect(layer, 0, 0, w, beamH);
    grect(layer, 0, beamH, w, h - beamH);
    const spacing = 8;
    for (let px = spacing; px < w - 2; px += spacing) {
      gline(layer, px, beamH, px, h);
    }
  } else if (el.kind === 'plinth-steps') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const steps = Math.max(2, Math.round(h / 6));
    for (let i = 1; i < steps; i++) {
      const sy = (h * i) / steps;
      gline(layer, 0, sy, w, sy);
    }
  } else if (el.kind === 'cladding-panel') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const rowStep = 18;
    for (let cy = rowStep; cy < h - 4; cy += rowStep) {
      gline(layer, 0, cy, w, cy);
    }
  } else if (el.kind === 'slotted-accent-strip') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    const sqSize = Math.max(3, Math.min(w * 0.56, 6));
    const padY = Math.max(4, sqSize * 0.75);
    const usableH = Math.max(sqSize, h - padY * 2);
    const targetPitch = Math.max(sqSize * 1.75, 11);
    const count = Math.max(
      2,
      Math.min(20, Math.floor((usableH + (targetPitch - sqSize)) / targetPitch))
    );
    const gap = count > 1 ? (usableH - count * sqSize) / (count - 1) : 0;
    const cutoutX = (w - sqSize) / 2;
    for (let i = 0; i < count; i++) {
      const cy = count === 1 ? (h - sqSize) / 2 : padY + i * (sqSize + gap);
      grect(layer, cutoutX, cy, sqSize, sqSize);
    }
  } else if (el.kind === 'jaali-screen') {
    const layer = 'ELEMENTS';
    const frameT = Math.min(w * 0.14, h * 0.08, 2.8);
    grect(layer, 0, 0, w, h);
    const innerW = Math.max(4, w - frameT * 2);
    const innerH = Math.max(4, h - frameT * 2);
    grect(layer, frameT, frameT, innerW, innerH);
    const cols = Math.max(2, Math.min(10, Math.round(innerW / 9)));
    const rows = Math.max(2, Math.min(18, Math.round(innerH / 9)));
    const cellW = innerW / cols;
    const cellH = innerH / rows;
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const cx0 = frameT + c * cellW;
        const cy0 = frameT + r * cellH;
        const midX = cx0 + cellW / 2;
        const midY = cy0 + cellH / 2;
        gline(layer, midX, cy0, cx0 + cellW, midY);
        gline(layer, cx0 + cellW, midY, midX, cy0 + cellH);
        gline(layer, midX, cy0 + cellH, cx0, midY);
        gline(layer, cx0, midY, midX, cy0);
      }
    }
  } else if (el.kind === 'nameplate-plaque') {
    const layer = 'ELEMENTS';
    const inset = Math.min(w * 0.12, h * 0.18, 1.5);
    grect(layer, 0, 0, w, h);
    grect(layer, inset, inset, Math.max(2, w - inset * 2), Math.max(2, h - inset * 2));
    gline(layer, inset + (w - inset * 2) * 0.2, h * 0.58, w - inset - (w - inset * 2) * 0.2, h * 0.58);
    gline(layer, inset + (w - inset * 2) * 0.32, h * 0.35, w - inset - (w - inset * 2) * 0.32, h * 0.35);
  } else if (el.kind === 'planter-box') {
    const layer = 'ELEMENTS';
    const boxH = Math.max(8, h * 0.52);
    const rimH = Math.min(2.2, boxH * 0.28);
    const foliageH = Math.max(4, h - boxH);
    grect(layer, 1, 0, Math.max(2, w - 2), Math.max(2, boxH - rimH));
    grect(layer, 0, boxH - rimH, w, rimH);
    const tuftCount = Math.max(3, Math.min(7, Math.round(w / 13)));
    const padX = w * 0.08;
    const spanW = Math.max(4, w - padX * 2);
    const tuftStep = spanW / tuftCount;
    for (let i = 0; i < tuftCount; i++) {
      const cx = gx(padX + tuftStep * (i + 0.5));
      const r = Math.min(tuftStep * 0.52, foliageH * (i % 2 === 0 ? 0.85 : 0.68));
      dxf.arc(layer, cx, y0 + boxH, r, 0, 180);
    }
  } else if (el.kind === 'decorative-panel') {
    const layer = 'ELEMENTS';
    const frameT = Math.min(w * 0.14, h * 0.06, 2.4);
    grect(layer, 0, 0, w, h);
    const innerW = Math.max(4, w - frameT * 2);
    const innerH = Math.max(6, h - frameT * 2);
    grect(layer, frameT, frameT, innerW, innerH);
    const midX = w / 2;
    const padY = Math.max(4, Math.min(innerH * 0.07, 6));
    const usableH = Math.max(6, innerH - padY * 2);
    gline(layer, midX, frameT + padY * 0.7, midX, h - frameT - padY * 0.7);
    const rowCount = Math.max(2, Math.min(16, Math.round(usableH / 16)));
    const stepY = usableH / rowCount;
    const leafReachX = Math.max(2.5, (innerW / 2) * 0.8);
    for (let r = 0; r < rowCount; r++) {
      // In DXF Y-up coordinates, baseY is lower and tipY is higher on the stem
      const rowBot = frameT + padY + r * stepY;
      const baseY = rowBot + stepY * 0.16;
      const tipY = rowBot + stepY * 0.86;
      const dy = tipY - baseY;
      for (const dir of [-1, 1]) {
        const tipX = midX + dir * leafReachX;
        const outerMidX = midX + dir * leafReachX * 0.66;
        const outerMidY = baseY + dy * 0.34;
        const innerMidX = midX + dir * leafReachX * 0.34;
        const innerMidY = baseY + dy * 0.68;
        gline(layer, midX, baseY, outerMidX, outerMidY);
        gline(layer, outerMidX, outerMidY, tipX, tipY);
        gline(layer, tipX, tipY, innerMidX, innerMidY);
        gline(layer, innerMidX, innerMidY, midX, baseY);
        gline(layer, midX, baseY, midX + dir * leafReachX * 0.68, baseY + dy * 0.76);
      }
    }
  } else if (el.kind === 'drop-wall') {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    if (h >= 6) {
      const dripH = Math.min(2.5, h * 0.22);
      const topReveal = Math.min(2.2, h * 0.18);
      gline(layer, 0, dripH, w, dripH);
      gline(layer, 0, h - topReveal, w, h - topReveal);
    }
  } else if (el.kind === 'leaf-jaali-screen') {
    const layer = 'ELEMENTS';
    const frameT = Math.min(w * 0.14, h * 0.08, 2.8);
    grect(layer, 0, 0, w, h);
    const innerW = Math.max(4, w - frameT * 2);
    const innerH = Math.max(4, h - frameT * 2);
    grect(layer, frameT, frameT, innerW, innerH);
    const cols = Math.max(1, Math.min(8, Math.round(innerW / 13)));
    const rows = Math.max(2, Math.min(16, Math.round(innerH / 13)));
    const cellW = innerW / cols;
    const cellH = innerH / rows;
    for (let c = 0; c < cols; c++) {
      const stemX = frameT + (c + 0.5) * cellW;
      gline(layer, stemX, frameT, stemX, h - frameT);
      const reachX = cellW * 0.48;
      for (let r = 0; r < rows; r++) {
        const cy0 = frameT + r * cellH;
        const baseY = cy0 + cellH * 0.14;
        const tipY = cy0 + cellH * 0.84;
        const dy = tipY - baseY;
        for (const dir of [-1, 1]) {
          const tipX = stemX + dir * reachX;
          const outerMidX = stemX + dir * reachX * 0.66;
          const outerMidY = baseY + dy * 0.34;
          const innerMidX = stemX + dir * reachX * 0.34;
          const innerMidY = baseY + dy * 0.68;
          gline(layer, stemX, baseY, outerMidX, outerMidY);
          gline(layer, outerMidX, outerMidY, tipX, tipY);
          gline(layer, tipX, tipY, innerMidX, innerMidY);
          gline(layer, innerMidX, innerMidY, stemX, baseY);
        }
      }
    }
  } else if (el.kind === 'gate-transom-grille') {
    const layer = 'ELEMENTS';
    const frameT = Math.min(Math.max(2.2, 2.2), w * 0.06, h * 0.14);
    grect(layer, 0, 0, w, h);
    const innerW = Math.max(4, w - frameT * 2);
    const innerH = Math.max(4, h - frameT * 2);
    grect(layer, frameT, frameT, innerW, innerH);
    const barCount = Math.max(3, Math.floor(innerW / 4.5));
    const barStep = innerW / (barCount + 1);
    for (let i = 1; i <= barCount; i++) {
      const bx = frameT + barStep * i;
      gline(layer, bx, frameT, bx, h - frameT);
    }
  } else if (
    el.kind === 'wall-light' ||
    el.kind === 'up-down-light' ||
    el.kind === 'concealed-light' ||
    el.kind === 'balcony-ceiling-light'
  ) {
    const layer = 'ELEMENTS';
    grect(layer, 0, 0, w, h);
    if (el.kind === 'wall-light' || el.kind === 'balcony-ceiling-light') {
      dxf.circle(layer, x0 + w / 2, y0 + h / 2, Math.min(w, h) * 0.35);
    }
  } else if (el.kind === 'staircase-interior-glazing') {
    const layer = 'OPENINGS'; const frameT = Math.min(3, w * 0.05);
    const cols = Math.max(2, Math.min(4, el.divisions ?? Math.round(w / 28)));
    const rows = Math.max(3, Math.min(7, Math.round(h / 42)));
    grect(layer, 0, 0, w, h); grect(layer, frameT, frameT, Math.max(4, w - frameT * 2), Math.max(6, h - frameT * 2));
    for (let c = 1; c < cols; c++) gline(layer, frameT + ((w - frameT * 2) * c) / cols, frameT, frameT + ((w - frameT * 2) * c) / cols, h - frameT);
    for (let r = 1; r < rows; r++) gline(layer, frameT, frameT + ((h - frameT * 2) * r) / rows, w - frameT, frameT + ((h - frameT * 2) * r) / rows);
    gline(layer, frameT + 6, frameT + 6, w - frameT - 6, h * 0.48, 'DASHED');
    gline(layer, w - frameT - 6, h * 0.52, frameT + 6, h - frameT - 6, 'DASHED');
  } else if (el.kind === 'timber-oculus-slat-screen') {
    const layer = 'ELEMENTS'; const outerR = Math.min(w, h) * 0.34;
    const innerR = Math.max(2, outerR - Math.min(w, h) * 0.065); const cx = w * 0.5, cy = h * 0.5;
    grect(layer, 0, 0, w, h); dxf.circle(layer, gx(cx), gy(cy), outerR); dxf.circle(layer, gx(cx), gy(cy), innerR);
    const count = Math.max(8, Math.min(24, Math.round(w / 5)));
    for (let i = 1; i < count; i++) { const sx = (w * i) / count; const dx = Math.abs(sx - cx);
      if (dx >= outerR) gline(layer, sx, 0, sx, h);
      else { const chord = Math.sqrt(Math.max(0, outerR * outerR - dx * dx)); gline(layer, sx, 0, sx, cy - chord); gline(layer, sx, cy + chord, sx, h); } }
  } else if (el.kind === 'angled-bifold-shutters') {
    const layer = 'ELEMENTS'; const leaves = Math.max(4, Math.min(8, el.divisions ?? Math.round(w / 22))); const bayW = w / leaves;
    grect(layer, 0, 0, w, h);
    for (let i = 0; i < leaves; i++) { const lx = i * bayW; grect(layer, lx + 1, 2, Math.max(2, bayW - 2), Math.max(4, h - 4));
      for (let sy = 8; sy < h - 6; sy += 5) gline(layer, lx + 2, sy, lx + bayW - 2, sy); }
  } else if (el.kind === 'curved-rcc-c-frame') {
    const layer = 'ELEMENTS'; const bandT = Math.max(6, Math.min(w, h) * 0.125);
    grect(layer, 0, 0, w, h); grect(layer, bandT, bandT, Math.max(6, w - bandT * 2), Math.max(6, h - bandT * 2));
  } else if (el.kind === 'interlocking-l-frame-band') {
    const layer = 'ELEMENTS'; const legT = Math.max(6, Math.min(w * 0.11, 12));
    const headT = Math.max(6, Math.min(h * 0.075, 13)); const midY = h * 0.52;
    grect(layer, 0, h - headT, w, headT); grect(layer, 0, 0, legT, h);
    grect(layer, w - legT, midY, legT, h - midY); grect(layer, legT, midY - headT * 0.75, w - legT, headT * 0.75);
    grect(layer, 0, 0, w * 0.58, headT);

  } else if (el.kind === 'arched-portal-compound-gate') {
    const layer = 'OPENINGS'; const pierW = Math.max(8, w * 0.13); const headH = Math.max(8, h * 0.16);
    const ow = Math.max(8, w - pierW * 2); const oh = Math.max(8, h - headH); const r = Math.min(ow * 0.28, oh * 0.32);
    grect('ELEMENTS', 0, 0, w, h);
    gline(layer, pierW, 0, pierW, oh - r); gline(layer, pierW + ow, 0, pierW + ow, oh - r);
    dxf.ellipticalArc(layer, gx(pierW + ow * 0.5), gy(oh - r), ow * 0.5, r, 0, 180);
    gline(layer, pierW + ow * 0.5, 0, pierW + ow * 0.5, oh);
    gline(layer, pierW, oh * 0.46, pierW + ow, oh * 0.46);
    for (let bx = pierW + 5; bx < pierW + ow - 2; bx += 5) gline(layer, bx, 0, bx, oh - r * 0.35);
  } else if (el.kind === 'cascading-balcony-planter') {
    const layer = 'ELEMENTS'; const troughH = Math.max(10, h * 0.54);
    grect(layer, 0, 0, w, troughH); grect(layer, -1, troughH - 2, w + 2, 2);
    const tufts = Math.max(4, Math.min(10, Math.round(w / 14)));
    for (let i = 0; i < tufts; i++) { const cx = (w * (i + 0.5)) / tufts;
      dxf.arc(layer, gx(cx), gy(troughH), Math.min((w / tufts) * 0.45, h - troughH), 0, 180);
      gline(layer, cx, troughH, cx, -troughH * 0.45, 'DASHED'); }
  } else if (el.kind === 'pill-arch-stone-window') {
    const layer = 'OPENINGS'; grect('ELEMENTS', 0, 0, w, h);
    const winW = w * 0.48, winH = h * 0.64; const wx = (w - winW) * 0.5, wy = h * 0.16; const r = winW * 0.5;
    gline(layer, wx, wy, wx + winW, wy); gline(layer, wx, wy, wx, wy + winH - r);
    gline(layer, wx + winW, wy, wx + winW, wy + winH - r);
    dxf.ellipticalArc(layer, gx(wx + r), gy(wy + winH - r), r, r, 0, 180);
    gline(layer, wx, wy + winH * 0.22, wx + winW, wy + winH * 0.22);
  } else if (el.kind === 'perspective-driveway-apron') {
    const layer = 'ELEMENTS'; const apronH = h * 0.24;
    grect(layer, 0, 0, w, apronH);
    for (let i = 1; i < 8; i++) gline(layer, (w * i) / 8, 0, (w * i) / 8, apronH);
    grect(layer, w * 0.16, apronH * 0.5, w * 0.68, h * 0.68);
  } else if (el.kind === 'architectural-sheet-frame') {
    const pad = Math.max(4, Math.min(w, h) * 0.022); const titleH = Math.min(h * 0.11, 28);
    grect('TEXT', 0, 0, w, h); grect('TEXT', pad, pad, w - pad * 2, h - pad * 2);
    grect('TEXT', pad, pad, w - pad * 2, titleH);
    gline('TEXT', pad + (w - pad * 2) * 0.34, pad, pad + (w - pad * 2) * 0.34, pad + titleH);
    gline('TEXT', pad + (w - pad * 2) * 0.74, pad, pad + (w - pad * 2) * 0.74, pad + titleH);
    dxf.text('TEXT', gx(w * 0.5), gy(pad + titleH * 0.5), Math.min(6, titleH * 0.35), 'FRONT ELEVATION', 1, 2);

  } else {
    // Remaining architectural elements: horizontal-band, cornice, slim-strip,
    // horizontal-groove, compound-wall
    grect('ELEMENTS', 0, 0, w, h);
    if (el.kind === 'cornice' && h >= 4) {
      gline('ELEMENTS', -2, h * 0.65, w + 2, h * 0.65);
    }
  }

  // Export user's custom label cleanly on TEXT layer (avoid duplicating during balcony recess pass)
  if (el.isCustomLabel && el.label.trim() && balconyPart !== 'recess') {
    const textH = Math.max(3, Math.min(6, h * 0.22));
    dxf.text('TEXT', x0 + w / 2, y0 + h / 2, textH, el.label.trim(), 1, 2);
  }
}

export function buildElevationDxf(
  model: ElevationModel,
  parapetStyle: ParapetStyle,
  elements: FacadeElement[],
  sideLabel = 'FRONT ELEVATION'
): string {
  const dxf = new DxfBuilder();
  const plotW = model.plotWidthInches;
  const totalH = model.totalHeightInches;
  const minLeft = Math.min(0, model.minLeftInches);
  const maxRight = Math.max(plotW, model.maxRightInches);

  const groundExtend = 36;
  dxf.line('WALL', minLeft - groundExtend, 0, maxRight + groundExtend, 0);
  for (let hx = minLeft - groundExtend + 6; hx <= maxRight + groundExtend - 6; hx += 12) {
    dxf.line('WALL', hx, 0, hx - 6, -8);
  }

  if (model.plinthTopInches > 0) {
    dxf.rect('WALL', 0, 0, plotW, model.plinthTopInches);
    dxf.text('TEXT', plotW / 2, model.plinthTopInches / 2, 4.5, 'PLINTH', 1, 2);
  }

  for (const floor of model.floors) {
    dxf.rect('WALL', floor.leftInches, floor.floorLevelInches, floor.widthInches, floor.clearHeightInches);
    dxf.rect('WALL', floor.slabLeftInches, floor.ceilingLevelInches, floor.slabWidthInches, floor.slabThicknessInches);
    dxf.text('TEXT', floor.leftInches + floor.widthInches / 2, floor.floorLevelInches + floor.clearHeightInches / 2, 6, floor.name.toUpperCase(), 1, 2);
  }

  if (model.parapetHeightInches > 0) {
    drawParapetToDxf(dxf, model.topFloorWidthInches, model.terraceLevelInches, model.parapetTopInches, parapetStyle, model.topFloorLeftInches);
  }

  // 5. Placed openings & architectural elements (to scale)
  // Pass 1: Recessed balcony openings, soffits, side reveals & back walls behind other elements
  for (const el of elements) {
    if (el.kind === 'balcony') {
      drawElementToDxf(dxf, el, 'recess');
    }
  }
  // Pass 2: All non-balcony elements in exact user drawing order
  for (const el of elements) {
    if (el.kind !== 'balcony') {
      drawElementToDxf(dxf, el);
    }
  }
  // Pass 3: Front-plane balcony railings in front of overlapping elements
  for (const el of elements) {
    if (el.kind === 'balcony') {
      drawElementToDxf(dxf, el, 'railing');
    }
  }

  // 5b. BOQ mark labels on TEXT, from the element schema bounds, once
  // per element (W1, D1, B1... — same numbering as the BOQ schedule:
  // bottom-to-top, left-to-right, per kind).
  {
    const ordered = [...elements].sort((a, b) => {
      const dy = Math.round(a.yInches) - Math.round(b.yInches);
      if (dy !== 0) return dy;
      const dx = Math.round(a.xInches) - Math.round(b.xInches);
      if (dx !== 0) return dx;
      return a.id.localeCompare(b.id);
    });
    const counters = new Map<string, number>();
    for (const el of ordered) {
      const schema = getElementSchema(el);
      const n = (counters.get(el.kind) ?? 0) + 1;
      counters.set(el.kind, n);
      const mark = `${ELEMENT_MARK_PREFIX[el.kind]}${n}`;
      const textH = Math.max(3, Math.min(6, schema.bounds.heightInches * 0.16));
      const belowY = schema.bounds.yInches - textH - 2;
      const labelY = belowY >= 3 ? belowY : schema.bounds.yInches + schema.bounds.heightInches + textH * 0.7 + 2;
      dxf.text('TEXT', schema.bounds.centerXInches, labelY, textH, mark, 1, 2);
    }
  }

  // 6. Left-side datum level markers
  const datumX = minLeft - 18;
  const drawDatum = (y: number, label: string) => {
    dxf.line('TEXT', datumX, y, minLeft - 4, y);
    dxf.text('TEXT', datumX - 4, y, 4.5, label, 2, 2);
  };

  drawDatum(0, `${formatDatumLevel(0)} GL`);
  for (const floor of model.floors) {
    drawDatum(
      floor.floorLevelInches,
      `${formatDatumLevel(floor.floorLevelInches)} ${floor.code}`
    );
  }
  drawDatum(
    model.terraceLevelInches,
    `${formatDatumLevel(model.terraceLevelInches)} TERRACE`
  );
  if (model.parapetHeightInches > 0) drawDatum(model.parapetTopInches, `${formatDatumLevel(model.parapetTopInches)} PARAPET`);

  // 7. Right-side inner dimension chain (Plinth, Floor clear heights, Slabs, Parapet)
  const innerDimX = maxRight + 24;
  const chainLevels: number[] = model.plinthTopInches > 0 ? [0, model.plinthTopInches] : [0];
  for (const floor of model.floors) {
    chainLevels.push(floor.ceilingLevelInches, floor.slabTopInches);
  }
  chainLevels.push(model.parapetTopInches);

  dxf.line('TEXT', innerDimX, -4, innerDimX, model.parapetTopInches + 4);
  for (const y of chainLevels) {
    dxf.line('TEXT', maxRight + 4, y, innerDimX + 6, y);
    dxf.archTick('TEXT', innerDimX, y, 3.5);
  }

  // Segment labels along inner chain
  if (model.plinthTopInches > 0) dxf.text('TEXT', innerDimX + 8, model.plinthTopInches / 2, 4, formatInches(model.plinthTopInches), 0, 2);
  for (const floor of model.floors) {
    dxf.text(
      'TEXT',
      innerDimX + 8,
      floor.floorLevelInches + floor.clearHeightInches / 2,
      4.5,
      formatInches(floor.clearHeightInches),
      0,
      2
    );
    dxf.text(
      'TEXT',
      innerDimX + 8,
      floor.ceilingLevelInches + floor.slabThicknessInches / 2,
      3.2,
      formatInches(floor.slabThicknessInches),
      0,
      2
    );
  }
  if (model.parapetHeightInches > 0) dxf.text('TEXT', innerDimX + 8, model.terraceLevelInches + model.parapetHeightInches / 2, 4.2, formatInches(model.parapetHeightInches), 0, 2);

  // 8. Right-side outer total height dimension line (GL to Parapet Top)
  const outerDimX = innerDimX + 44;
  dxf.line('TEXT', innerDimX + 34, 0, outerDimX + 6, 0);
  dxf.line(
    'TEXT',
    innerDimX + 34,
    model.parapetTopInches,
    outerDimX + 6,
    model.parapetTopInches
  );
  dxf.line('TEXT', outerDimX, -5, outerDimX, model.parapetTopInches + 5);
  dxf.archTick('TEXT', outerDimX, 0, 4.5);
  dxf.archTick('TEXT', outerDimX, model.parapetTopInches, 4.5);
  dxf.text(
    'TEXT',
    outerDimX + 8,
    model.parapetTopInches / 2,
    5.5,
    `${formatInches(totalH)} TOTAL`,
    0,
    2
  );

  // 9. Bottom plot width dimension line
  const widthDimY = -28;
  dxf.line('TEXT', 0, -10, 0, widthDimY - 6);
  dxf.line('TEXT', plotW, -10, plotW, widthDimY - 6);
  dxf.line('TEXT', -5, widthDimY, plotW + 5, widthDimY);
  dxf.archTick('TEXT', 0, widthDimY, 4.5);
  dxf.archTick('TEXT', plotW, widthDimY, 4.5);
  dxf.text(
    'TEXT',
    plotW / 2,
    widthDimY - 10,
    5.5,
    `${formatFeetToFeetInches(model.plotWidthFeet)} PLOT WIDTH`,
    1,
    2
  );

  // 10. Sheet title note
  dxf.text(
    'TEXT',
    plotW / 2,
    widthDimY - 24,
    5,
    `${sideLabel} - ${model.buildingCode} - ${formatFeetToFeetInches(model.plotWidthFeet)} W x ${formatInches(totalH)} H (SCALE 1:1 INCHES)`,
    1,
    2
  );

  return dxf.build();
}

export function exportElevationToDxf(
  model: ElevationModel,
  parapetStyle: ParapetStyle,
  elements: FacadeElement[],
  filename: string
): void {
  const dxfContent = buildElevationDxf(model, parapetStyle, elements);
  const blob = new Blob([dxfContent], {
    type: 'application/dxf;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);

  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
