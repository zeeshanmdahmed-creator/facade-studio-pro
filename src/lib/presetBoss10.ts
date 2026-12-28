// v17.81 — 10 brand-new boss-grammar presets (Zeeshan, 28 Dec 2026).
// Stacked picture-frame balconies over a recessed pale ground floor, <=3 large
// colour zones, one full-height vertical tie, X-beam washers, white box windows.
// All geometry is placed from the existing 320-element library (Premium/Depth
// toggles apply as normal); nothing here is a recolour of an existing preset.
import { computeElevationModel, type ParapetStyle, type WallFinish } from './elevation';
import {
  clampElementPosition, createElementId, getElementDefinition,
  type ElementKind, type FacadeElement,
} from './elements';
import type { BuiltPresetElevation } from './presets';

export const BOSS10_IDS = [
  'boss-navy-groove-frame-g2', 'boss-ochre-voronoi-g1', 'boss-twin-arch-ivory-g2',
  'boss-niche-rental-g3', 'boss-tpost-charcoal-g2', 'boss-slotted-sage-g3',
  'boss-crimson-framebox-g1', 'boss-mustard-jaali-g2', 'boss-terracotta-stepbox-g4',
  'boss-mono-circle-slot-g1',
] as const;
export type Boss10Id = (typeof BOSS10_IDS)[number];

const FY = [18, 144, 270, 396, 522]; // GF, F1..F4 floor levels (plinth 18 + 126/floor)
const IVORY = '#F6F1E7', WHITE = '#FFFFFF', INK = '#23272E', BRONZE = '#B5895E', WOOD = '#8A5A38';

interface Ctx {
  els: FacadeElement[];
  mk: (kind: ElementKind, xf: number, y: number, wf: number, h: number, extra?: Partial<FacadeElement>) => void;
  band: (y: number, color: string, h?: number) => void;
}

function ctx(plotWidthFeet: number, upperFloors: number): Ctx {
  const model = computeElevationModel(plotWidthFeet, upperFloors);
  const baseW = Math.max(18, plotWidthFeet) * 12;
  const els: FacadeElement[] = [];
  const mk: Ctx['mk'] = (kind, xf, y, wf, h, extra = {}) => {
    const def = getElementDefinition(kind);
    const w = Math.max(def.minWidthInches, Math.round(baseW * wf));
    const hh = Math.max(def.minHeightInches, Math.round(h));
    const c = clampElementPosition(Math.round(baseW * xf), Math.round(y), w, hh, model, kind);
    els.push({
      ...extra, id: createElementId(), kind, side: 'front', label: def.name,
      isCustomLabel: false, color: extra.color ?? WHITE,
      xInches: c.xInches, yInches: c.yInches, widthInches: w, heightInches: hh,
    });
  };
  const band: Ctx['band'] = (y, color, h = 9) => mk('horizontal-band', 0, y, 1, h, { color, depthShadow: 70 });
  return { els, mk, band };
}

function done(upperFloors: number, parapetStyle: ParapetStyle, floorColors: Record<number, string>,
  floorFinishes: Record<number, WallFinish>, c: Ctx): BuiltPresetElevation {
  return { upperFloors, parapetStyle, floorColors, floorFinishes, elements: c.els };
}
const finishes = (n: number, f: WallFinish): Record<number, WallFinish> =>
  Object.fromEntries(Array.from({ length: n + 1 }, (_, i) => [i, f]));
const colours = (n: number, col: string): Record<number, string> =>
  Object.fromEntries(Array.from({ length: n + 1 }, (_, i) => [i, col]));

/** Shared GF: recessed entry + gate + ramp/steps + planter + X washer. */
function ground(c: Ctx, accent: string, gate: ElementKind = 'ms-wood-sliding-gate') {
  c.mk('checkered-ramp-steps', 0.04, 0, 0.40, 30, { color: WHITE, secondaryColor: INK, accentColor: BRONZE });
  c.mk(gate, 0.05, 0, 0.38, 78, { color: INK, divisions: 2 });
  c.mk('compound-wall-panel', 0.46, 0, 0.16, 66, { color: IVORY });
  c.mk('flush-grooved-door', 0.66, 18, 0.13, 92, { color: WOOD, recessDepthInches: 18 });
  c.mk('window', 0.83, 54, 0.14, 54, { color: WHITE, divisions: 2, borderStyle: 'projecting' });
  c.mk('x-beam-wall-washer', 0.60, 66, 0.07, 44, { color: INK, secondaryColor: '#FFD98A', accentColor: '#FFF3D6' });
  c.mk('planter-box', 0.82, 0, 0.15, 30, { color: accent });
  c.mk('house-number-plaque', 0.48, 74, 0.10, 20, { color: INK });
}

export function buildBoss10Preset(id: Boss10Id, plotWidthFeet: number): BuiltPresetElevation {
  switch (id) {
    case 'boss-navy-groove-frame-g2': {
      const c = ctx(plotWidthFeet, 2); ground(c, '#16233F');
      for (const fy of [FY[1], FY[2]]) {
        c.band(fy - 9, WHITE);
        c.mk('tpl-balcony-navy-groove', 0.05, fy, 0.55, 120, { color: '#16233F', secondaryColor: IVORY, accentColor: BRONZE, divisions: 3, railingStyle: 'glass', recessDepthInches: 48 });
        c.mk('cladding-panel', 0.64, fy, 0.13, 120, { color: '#16233F' });
        c.mk('window', 0.80, fy + 36, 0.16, 58, { color: WHITE, divisions: 2, borderStyle: 'projecting' });
        c.mk('x-beam-wall-washer', 0.66, fy + 40, 0.08, 46, { color: INK, secondaryColor: '#FFD98A' });
      }
      c.mk('roof-pergola-canopy', 0.08, FY[2] + 126, 0.42, 36, { color: INK });
      return done(2, 'horizontal-bands', colours(2, IVORY), finishes(2, 'smooth'), c);
    }
    case 'boss-ochre-voronoi-g1': {
      const c = ctx(plotWidthFeet, 1);
      c.mk('arched-top-gate', 0.05, 0, 0.34, 84, { color: WOOD, divisions: 2 });
      c.mk('compound-wall-panel', 0.42, 0, 0.20, 66, { color: '#EFE3CC' });
      c.mk('arched-double-door', 0.68, 18, 0.16, 96, { color: WOOD, divisions: 2, recessDepthInches: 18 });
      c.mk('pill-arch-stone-window', 0.87, 48, 0.11, 66, { color: '#C5B8A2' });
      c.band(FY[1] - 9, '#C9973F');
      c.mk('tpl-balcony-ochre-voronoi', 0.05, FY[1], 0.52, 120, { color: '#C9973F', secondaryColor: IVORY, accentColor: WOOD, divisions: 3, railingStyle: 'glass', recessDepthInches: 48 });
      c.mk('voronoi-cnc-jali', 0.61, FY[1], 0.20, 120, { color: IVORY, secondaryColor: INK, accentColor: '#C9973F' });
      c.mk('scalloped-twin-arch-fascia', 0.61, FY[1] + 96, 0.34, 24, { color: IVORY, secondaryColor: WOOD, accentColor: '#FFD98A' });
      c.mk('window', 0.85, FY[1] + 30, 0.12, 54, { color: WHITE, divisions: 1, borderStyle: 'thick' });
      c.mk('cascading-balcony-planter', 0.08, FY[1] + 2, 0.44, 30, { color: BRONZE });
      return done(1, 'decorative', colours(1, '#F7F0DF'), finishes(1, 'smooth'), c);
    }
    case 'boss-twin-arch-ivory-g2': {
      const c = ctx(plotWidthFeet, 2); ground(c, '#C5B8A2', 'arched-portal-compound-gate');
      [FY[1], FY[2]].forEach((fy, i) => {
        c.band(fy - 9, WHITE);
        const x = i === 0 ? 0.06 : 0.40; // staggered picture frames
        c.mk('tpl-balcony-twin-arch', x, fy, 0.52, 120, { color: IVORY, secondaryColor: WOOD, accentColor: '#FFD98A', divisions: 3, railingStyle: 'glass', recessDepthInches: 48 });
        const solidX = i === 0 ? 0.62 : 0.06;
        c.mk('circle-cutout-pilaster', solidX, fy, 0.07, 120, { color: IVORY, secondaryColor: '#8A7A68', accentColor: BRONZE });
        c.mk('window', solidX + 0.10, fy + 36, 0.16, 58, { color: WHITE, divisions: 2, borderStyle: 'projecting' });
        c.mk('x-beam-wall-washer', solidX + 0.11, fy + 72, 0.07, 40, { color: INK, secondaryColor: '#FFD98A' });
      });
      return done(2, 'layered-cornice', colours(2, IVORY), finishes(2, 'smooth'), c);
    }
    case 'boss-niche-rental-g3': {
      const c = ctx(plotWidthFeet, 3);
      c.mk('rolling-shutter', 0.05, 18, 0.34, 96, { color: '#8E9299', divisions: 1 });
      c.mk('shopfront-signboard', 0.05, 114, 0.34, 24, { color: '#5E1F2E' });
      c.mk('flush-grooved-door', 0.46, 18, 0.12, 92, { color: WOOD, recessDepthInches: 12 });
      c.mk('window', 0.64, 54, 0.15, 54, { color: WHITE, divisions: 2, borderStyle: 'projecting' });
      c.mk('window', 0.83, 54, 0.14, 54, { color: WHITE, divisions: 2, borderStyle: 'projecting' });
      for (const fy of [FY[1], FY[2], FY[3]]) {
        c.band(fy - 9, WHITE);
        c.mk('tpl-balcony-niche-bar', 0.05, fy, 0.50, 120, { color: IVORY, secondaryColor: INK, accentColor: BRONZE, divisions: 3, railingStyle: 'ms-steel', recessDepthInches: 42 });
        c.mk('cladding-panel', 0.59, fy, 0.12, 120, { color: '#5E1F2E' }); // maroon groove tie
        c.mk('window', 0.75, fy + 36, 0.20, 58, { color: WHITE, divisions: 3, borderStyle: 'projecting' });
        c.mk('toilet-vent', 0.60, fy + 84, 0.10, 24, { color: WHITE });
      }
      return done(3, 'three-block', colours(3, '#F3EDE0'), finishes(3, 'smooth'), c);
    }
    case 'boss-tpost-charcoal-g2': {
      const c = ctx(plotWidthFeet, 2); ground(c, '#33383F', 'vertical-bar-compound-gate');
      for (const fy of [FY[1], FY[2]]) {
        c.band(fy - 9, '#33383F');
        c.mk('tpl-balcony-t-post-glass', 0.05, fy, 0.54, 120, { color: IVORY, secondaryColor: '#24333F', accentColor: INK, divisions: 3, railingStyle: 'glass', recessDepthInches: 48 });
        c.mk('cladding-panel', 0.63, fy, 0.15, 120, { color: '#33383F' }); // charcoal groove tie
        c.mk('slit-window', 0.82, fy + 24, 0.06, 78, { color: INK, divisions: 1 });
        c.mk('window', 0.90, fy + 42, 0.09, 48, { color: WHITE, divisions: 1, borderStyle: 'contrasting' });
      }
      c.mk('terrace-glass-planter-railing', 0.55, FY[2] + 126, 0.40, 36, { color: '#24333F' });
      return done(2, 'horizontal-bands', { 0: '#E9E7E1', 1: '#E9E7E1', 2: '#E2E0D9' }, finishes(2, 'cement'), c);
    }
    case 'boss-slotted-sage-g3': {
      const c = ctx(plotWidthFeet, 3); ground(c, '#7E8C6A');
      c.mk('staircase-interior-glazing', 0.84, 18, 0.13, 366, { color: INK, divisions: 3, recessDepthInches: 12 });
      for (const fy of [FY[1], FY[2], FY[3]]) {
        c.band(fy - 9, WHITE);
        c.mk('tpl-balcony-slotted-pier', 0.05, fy, 0.50, 120, { color: IVORY, secondaryColor: INK, accentColor: BRONZE, divisions: 3, railingStyle: 'glass', recessDepthInches: 48 });
        c.mk('cladding-panel', 0.59, fy, 0.12, 120, { color: '#7E8C6A' }); // sage groove tie
        c.mk('window', 0.74, fy + 36, 0.08, 58, { color: WHITE, divisions: 1, borderStyle: 'projecting' });
        c.mk('hanging-planter', 0.10, fy + 84, 0.16, 30, { color: '#5F7A52' });
      }
      return done(3, 'simple', colours(3, '#F2F0E6'), finishes(3, 'smooth'), c);
    }
    case 'boss-crimson-framebox-g1': {
      const c = ctx(plotWidthFeet, 1);
      c.mk('checkered-ramp-steps', 0.05, 0, 0.42, 30, { color: WHITE, secondaryColor: INK, accentColor: BRONZE });
      c.mk('laser-cut-jaali-gate', 0.06, 0, 0.36, 78, { color: INK, divisions: 2 });
      c.mk('compound-wall-panel', 0.46, 0, 0.18, 66, { color: IVORY });
      c.mk('carved-teak-door', 0.70, 18, 0.14, 96, { color: WOOD, divisions: 2, recessDepthInches: 18 });
      c.mk('window', 0.87, 54, 0.11, 54, { color: WHITE, divisions: 1, borderStyle: 'projecting' });
      c.band(FY[1] - 9, '#9E2B35', 12);
      c.mk('tpl-balcony-frame-box', 0.08, FY[1], 0.54, 120, { color: '#9E2B35', divisions: 3, railingStyle: 'glass', recessDepthInches: 48 });
      c.mk('cladding-panel', 0.66, FY[1], 0.13, 120, { color: '#9E2B35' }); // crimson groove tie
      c.mk('circle-cutout-pilaster', 0.82, FY[1], 0.07, 120, { color: IVORY, secondaryColor: '#8A7A68', accentColor: BRONZE });
      c.mk('window', 0.90, FY[1] + 36, 0.09, 54, { color: WHITE, divisions: 1, borderStyle: 'projecting' });
      c.mk('x-beam-wall-washer', 0.68, FY[1] + 44, 0.08, 44, { color: INK, secondaryColor: '#FFD98A' });
      return done(1, 'cutout', colours(1, IVORY), finishes(1, 'smooth'), c);
    }
    case 'boss-mustard-jaali-g2': {
      const c = ctx(plotWidthFeet, 2); ground(c, '#C9973F', 'wood-steel-combo-gate');
      [FY[1], FY[2]].forEach((fy, i) => {
        c.band(fy - 9, WHITE);
        if (i === 0) {
          c.mk('tpl-balcony-planter', 0.05, fy, 0.52, 120, { color: IVORY, divisions: 3, railingStyle: 'glass', recessDepthInches: 48 });
          c.mk('voronoi-cnc-jali', 0.61, fy, 0.22, 120, { color: '#C9973F', secondaryColor: INK, accentColor: IVORY });
          c.mk('window', 0.86, fy + 36, 0.12, 58, { color: WHITE, divisions: 1, borderStyle: 'projecting' });
        } else {
          c.mk('cladding-panel', 0.05, fy, 0.14, 120, { color: '#C9973F' }); // mustard groove tie
          c.mk('window', 0.22, fy + 36, 0.16, 58, { color: WHITE, divisions: 2, borderStyle: 'projecting' });
          c.mk('tpl-balcony-ochre-voronoi', 0.42, fy, 0.52, 120, { color: '#C9973F', secondaryColor: IVORY, accentColor: WOOD, divisions: 3, railingStyle: 'glass', recessDepthInches: 48 });
        }
      });
      c.mk('roof-pergola-canopy', 0.45, FY[2] + 126, 0.45, 36, { color: WOOD });
      return done(2, 'simple', colours(2, '#F7F1E2'), finishes(2, 'smooth'), c);
    }
    case 'boss-terracotta-stepbox-g4': {
      const c = ctx(plotWidthFeet, 4);
      c.mk('rolling-shutter', 0.04, 18, 0.30, 96, { color: '#8E9299', divisions: 1 });
      c.mk('rolling-shutter', 0.36, 18, 0.30, 96, { color: '#7C828A', divisions: 1 });
      c.mk('shopfront-signboard', 0.04, 114, 0.62, 24, { color: '#B55D45' });
      c.mk('flush-grooved-door', 0.72, 18, 0.12, 92, { color: WOOD, recessDepthInches: 12 });
      c.mk('window', 0.87, 54, 0.11, 54, { color: WHITE, divisions: 1, borderStyle: 'projecting' });
      [FY[1], FY[2], FY[3], FY[4]].forEach((fy, i) => {
        c.band(fy - 9, WHITE);
        const tpl = i % 2 === 0 ? 'tpl-balcony-niche-bar' : 'tpl-balcony-t-post-glass';
        c.mk(tpl as ElementKind, 0.05, fy, 0.50, 120, { color: IVORY, secondaryColor: INK, accentColor: BRONZE, divisions: 3, railingStyle: 'glass', recessDepthInches: 45 });
        c.mk('cladding-panel', 0.59, fy, 0.13, 120, { color: '#B55D45' }); // terracotta groove tie
        c.mk('window', 0.76, fy + 36, 0.20, 58, { color: WHITE, divisions: 3, borderStyle: 'projecting' });
        if (i % 2 === 1) c.mk('x-beam-wall-washer', 0.61, fy + 44, 0.08, 44, { color: INK, secondaryColor: '#FFD98A' });
      });
      return done(4, 'three-block', colours(4, '#F4EEE2'), finishes(4, 'smooth'), c);
    }
    case 'boss-mono-circle-slot-g1': {
      const c = ctx(plotWidthFeet, 1);
      c.mk('checkered-ramp-steps', 0.04, 0, 0.44, 32, { color: WHITE, secondaryColor: INK, accentColor: BRONZE });
      c.mk('sectional-garage-door', 0.06, 0, 0.36, 84, { color: INK, divisions: 1 });
      c.mk('compound-wall-panel', 0.46, 0, 0.18, 66, { color: WHITE });
      c.mk('glass-pivot-door', 0.70, 18, 0.14, 96, { color: INK, divisions: 1, recessDepthInches: 18 });
      c.mk('round-window', 0.88, 62, 0.10, 42, { color: WHITE, divisions: 1 });
      c.band(FY[1] - 9, INK, 12);
      c.mk('circle-cutout-pilaster', 0.05, FY[1], 0.07, 120, { color: WHITE, secondaryColor: INK, accentColor: BRONZE });
      c.mk('tpl-balcony-t-post-glass', 0.15, FY[1], 0.50, 120, { color: WHITE, secondaryColor: '#24333F', accentColor: INK, divisions: 3, railingStyle: 'glass', recessDepthInches: 48 });
      c.mk('slotted-ladder-pier', 0.68, FY[1], 0.07, 120, { color: WHITE, secondaryColor: INK, accentColor: BRONZE });
      c.mk('cladding-panel', 0.78, FY[1], 0.12, 120, { color: '#33383F' }); // charcoal groove tie
      c.mk('window', 0.91, FY[1] + 36, 0.08, 54, { color: WHITE, divisions: 1, borderStyle: 'contrasting' });
      return done(1, 'horizontal-bands', colours(1, WHITE), finishes(1, 'smooth'), c);
    }
  }
}
