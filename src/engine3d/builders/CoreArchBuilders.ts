import * as THREE from 'three';
import { DEFAULT_WALL_COLOR } from '../../lib/colors';
import {
  type CurtainStyle,
  ELEMENT_CATEGORY_BY_KIND,
  type FacadeElement,
  clampRecessDepthInches,
  clampRevealDepthInches,
  getDefaultDivisions,
  getDefaultRecessDepthInches,
  supportsRecessKind,
} from '../../lib/elements';
import {
  type FenestraStyle,
  createFenestraMesh,
  fenestraSeed,
} from '../../lib/archFenestra';
import {
  BRASS_COLOR,
  type BuildCtx,
  FRAME_COLOR,
  IN,
  METAL_COLOR,
  MULLION_COLOR,
  SLAB_COLOR,
  STONE_SILL_COLOR,
  WOOD_COLOR,
  addFenestra,
  addObj,
  archRingShape,
  archShape,
  archSpandrelShape,
  barBetween,
  barBetween3D,
  box,
  buildSpandrel,
  claddingMatFor,
  customColor,
  cylinder,
  elementDepthFt,
  extrudeShape,
  faceZFor,
  fenestraOn,
  flatMat,
  floorColorAt,
  floorFinishAt,
  floorMaterialAt,
  glassMat,
  glowMat,
  hasCurtainOverlay,
  isHoled,
  louverPanel,
  panelOpeningRects,
  panelSlab,
  perforatedPanel,
  railingGlassMat,
  roundSpandrelShape,
  shadeHex,
  shrub,
  sphere,
  subtractIntervals,
  texturedMat,
  wallMat,
} from '../archGeometryKernel';

// ---------------------------------------------------------------------------
// 1. Cladding & Panels (34 kinds — analytic cutouts via panelSlab)
// ---------------------------------------------------------------------------

export function buildCladding(ctx: BuildCtx, el: FacadeElement): void {
  const D = faceZFor(ctx, el);
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const k = el.kind;
  const depth = elementDepthFt(el);
  const color = customColor(el, DEFAULT_WALL_COLOR);
  const z0 = D + 0.03;

  if (k === 'slim-strip') {
    panelSlab(ctx, flatMat(ctx, color, 0.6), el, x0, y0, z0, w, h, Math.max(depth, 0.22), 'SlimStrip');
    return;
  }

  if (k === 'parallel-strips') {
    const stripW = w * (6 / 36);
    const gapW = w * (9 / 36);
    for (let i = 0; i < 3; i++) {
      panelSlab(
        ctx,
        flatMat(ctx, color, 0.6),
        el,
        x0 + i * (stripW + gapW),
        y0,
        z0,
        stripW,
        h,
        Math.max(depth, 0.24),
        'ParallelStrip'
      );
    }
    return;
  }

  if (k === 'horizontal-groove' || k === 'thin-lines') {
    panelSlab(ctx, texturedMat(ctx, 'plaster', color, w, h, 0.9), el, x0, y0, z0, w, h, depth, 'GrooveField');
    const groove = flatMat(ctx, shadeHex(color, 0.45), 0.9);
    const lines = k === 'thin-lines' ? 3 : Math.max(4, Math.round(h / 1.05));
    const grooveHoles = panelOpeningRects(ctx, el);
    for (let i = 0; i < lines; i++) {
      const gy = y0 + (h * (i + 1)) / (lines + 1);
      const holes = grooveHoles
        .filter((r) => gy > r.y0 - 0.04 && gy < r.y1)
        .map((r) => [r.x0, r.x1] as const);
      for (const [sx0, sx1] of subtractIntervals(x0 + 0.06, x0 + w - 0.06, holes)) {
        box(ctx, groove, sx0, gy, z0 + depth, sx1 - sx0, 0.07, 0.04, {
          cast: false,
          bevel: false,
          name: 'GrooveLine',
        });
      }
    }
    return;
  }

  if (k === 'slotted-accent-strip') {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(w, 0);
    shape.lineTo(w, h);
    shape.lineTo(0, h);
    shape.closePath();
    const slot = Math.min(w * 0.52, 0.85);
    const n = Math.max(2, Math.floor(h / (slot * 2.1)));
    for (let i = 0; i < n; i++) {
      const sx = (w - slot) / 2;
      const sy = ((i + 0.5) * h) / n - slot / 2;
      const hole = new THREE.Path();
      hole.moveTo(sx, sy);
      hole.lineTo(sx + slot, sy);
      hole.lineTo(sx + slot, sy + slot);
      hole.lineTo(sx, sy + slot);
      hole.closePath();
      shape.holes.push(hole);
    }
    extrudeShape(ctx, flatMat(ctx, color, 0.6), shape, x0, y0, z0, Math.max(depth, 0.26), 'SlottedStripRealCutouts');
    return;
  }

  if (k === 'decorative-panel') {
    panelSlab(ctx, flatMat(ctx, color, 0.85), el, x0, y0, z0, w, h, Math.max(depth, 0.2), 'DecorativePanel');
    const leafCol = customColor(el, '#334155') === color ? '#334155' : shadeHex(color, 0.45);
    const cols = Math.max(1, Math.min(6, Math.round(w / 3)));
    const rows = Math.max(2, Math.min(14, Math.round(h / 2.5)));
    const cw = w / cols;
    const ch = h / rows;
    const leafMat = flatMat(ctx, leafCol, 0.8);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const mx = x0 + (c + 0.5) * cw;
        const base = y0 + r * ch + ch * 0.14;
        const tip = y0 + r * ch + ch * 0.84;
        const reach = cw * 0.42;
        box(ctx, leafMat, mx - 0.03, base, z0 + Math.max(depth, 0.2), 0.06, tip - base, 0.05, {
          cast: false,
          bevel: false,
          name: 'DecorativeStem',
        });
        for (const dir of [-1, 1]) {
          const shape = new THREE.Shape();
          shape.moveTo(0, 0);
          shape.quadraticCurveTo(dir * reach * 0.86, (tip - base) * 0.34, dir * reach, tip - base);
          shape.quadraticCurveTo(dir * reach * 0.16, (tip - base) * 0.86, 0, 0);
          extrudeShape(ctx, leafMat, shape, mx, base, z0 + Math.max(depth, 0.2), 0.05, 'DecorativeLeaf');
        }
      }
    }
    return;
  }

  if (
    k === 'jaali-screen' ||
    k === 'diamond-jaali-panel' ||
    k === 'leaf-jaali-screen' ||
    k === 'brick-jaali-panel' ||
    k === 'sandstone-jaali-panel' ||
    k === 'metal-mesh-panel'
  ) {
    const pattern =
      k === 'leaf-jaali-screen'
        ? 'leaf'
        : k === 'brick-jaali-panel'
          ? 'brick'
          : k === 'sandstone-jaali-panel'
            ? 'sandstone'
            : k === 'metal-mesh-panel'
              ? 'mesh'
              : k === 'diamond-jaali-panel'
                ? 'diamond-panel'
                : 'vbars';
    const lattice =
      k === 'diamond-jaali-panel'
        ? customColor(el, '#A9764F')
        : k === 'jaali-screen' || k === 'leaf-jaali-screen'
          ? customColor(el, '#F4F6F9')
          : k === 'brick-jaali-panel'
            ? customColor(el, '#9E3B33')
            : k === 'sandstone-jaali-panel'
              ? customColor(el, '#C9A479')
              : customColor(el, '#3A3F47');
    const frame = k === 'diamond-jaali-panel' ? (el.accentColor ?? '#6E452B') : lattice;
    perforatedPanel(ctx, x0, y0, D + 0.62, w, h, pattern, lattice, frame, 0.3);
    if (k === 'metal-mesh-panel') {
      box(ctx, flatMat(ctx, frame, 0.5, 0.6), x0, y0 + h / 2 - 0.07, D + 0.3, w, 0.14, 0.1, {
        name: 'MeshTransom',
      });
    }
    return;
  }

  if (k === 'horizontal-slat-panel') {
    const slatMat = texturedMat(ctx, 'wood', color, w, 0.4, 0.7);
    const slatHoles = panelOpeningRects(ctx, el);
    for (let sy = y0 + 0.24; sy < y0 + h - 0.2; sy += 0.52) {
      const holes = slatHoles
        .filter((r) => sy + 0.3 > r.y0 && sy < r.y1)
        .map((r) => [r.x0, r.x1] as const);
      for (const [sx0, sx1] of subtractIntervals(x0 + 0.14, x0 + w - 0.14, holes)) {
        const slat = box(ctx, slatMat, sx0, sy, z0 + 0.16, sx1 - sx0, 0.3, 0.12, {
          cast: false,
          bevel: false,
          name: 'Slat',
        });
        slat.rotation.x = -0.35;
      }
    }
    const chan = flatMat(ctx, METAL_COLOR, 0.42, 0.65);
    box(ctx, chan, x0, y0, z0 + 0.08, 0.16, h, 0.3, { name: 'SideChannel' });
    box(ctx, chan, x0 + w - 0.16, y0, z0 + 0.08, 0.16, h, 0.3, { name: 'SideChannel' });
    return;
  }

  // Standard cladding panels with 2D-matched joint divisions
  panelSlab(ctx, claddingMatFor(ctx, el), el, x0, y0, z0, w, h, depth, 'CladdingPanel');
  const wIn = el.widthInches;
  const hIn = el.heightInches;
  const clampN = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));
  const fz = z0 + depth;
  const dark = flatMat(ctx, shadeHex(color, 0.52), 0.9);
  const jt = 0.045;
  const jointHoles = panelOpeningRects(ctx, el);

  const vJoint = (jx: number, yA = y0, yB = y0 + h, mat: THREE.Material = dark) => {
    const holes = jointHoles
      .filter((r) => jx > r.x0 - jt && jx < r.x1 + jt)
      .map((r) => [r.y0, r.y1] as const);
    for (const [sy0, sy1] of subtractIntervals(yA, yB, holes)) {
      box(ctx, mat, jx - jt / 2, sy0, fz, jt, sy1 - sy0, 0.03, {
        cast: false,
        bevel: false,
        name: 'PanelLineV',
      });
    }
  };
  const hJoint = (jy: number, xA = x0, xB = x0 + w, mat: THREE.Material = dark) => {
    const holes = jointHoles
      .filter((r) => jy > r.y0 - jt && jy < r.y1 + jt)
      .map((r) => [r.x0, r.x1] as const);
    for (const [sx0, sx1] of subtractIntervals(xA, xB, holes)) {
      box(ctx, mat, sx0, jy - jt / 2, fz, sx1 - sx0, jt, 0.03, {
        cast: false,
        bevel: false,
        name: 'PanelLineH',
      });
    }
  };
  const grid = (cols: number, rows: number, mat: THREE.Material = dark) => {
    for (let c = 1; c < cols; c++) vJoint(x0 + (w * c) / cols, y0, y0 + h, mat);
    for (let r = 1; r < rows; r++) hJoint(y0 + (h * r) / rows, x0, x0 + w, mat);
  };

  if (k === 'cladding-panel' && h <= 3.6 && w >= 12) {
    const mould = flatMat(ctx, shadeHex(color, 0.8), 0.85);
    const bays = Math.max(3, Math.round(w / 4.6));
    for (let i = 0; i < bays; i++) {
      const bx = x0 + (w * i) / bays + 0.45;
      const bw = w / bays - 0.9;
      const by = y0 + h * 0.2;
      const bh = h * 0.6;
      box(ctx, mould, bx, by + bh, fz, bw, 0.08, 0.05, { cast: false, bevel: false, name: 'ParapetMoulding' });
      box(ctx, mould, bx, by, fz, bw, 0.08, 0.05, { cast: false, bevel: false, name: 'ParapetMoulding' });
      box(ctx, mould, bx, by, fz, 0.08, bh, 0.05, { cast: false, bevel: false, name: 'ParapetMoulding' });
      box(ctx, mould, bx + bw - 0.08, by, fz, 0.08, bh, 0.05, { cast: false, bevel: false, name: 'ParapetMoulding' });
    }
  } else if (k === 'cladding-panel') {
    const bt = Math.min(w * 0.12, h * 0.09, 0.375);
    panelSlab(
      ctx,
      flatMat(ctx, shadeHex(color, 0.97), 0.85),
      el,
      x0 + bt,
      y0 + bt,
      fz,
      w - bt * 2,
      h - bt * 2,
      0.025,
      'CladdingInnerField'
    );
    const joints = clampN(hIn / 28, 2, 5);
    const line = flatMat(ctx, shadeHex(color, 1.5), 0.85);
    for (let i = 1; i <= joints; i++) {
      const jy = y0 + bt + ((h - bt * 2) * i) / (joints + 1);
      box(ctx, line, x0 + bt, jy - 0.02, fz + 0.025, w - bt * 2, 0.04, 0.02, {
        cast: false,
        bevel: false,
        name: 'PanelLineH',
      });
    }
    const mitre = flatMat(ctx, shadeHex(color, 0.7), 0.85);
    barBetween(ctx, mitre, x0, y0, x0 + bt, y0 + bt, fz, 0.035, 0.02, 'PanelMitre');
    barBetween(ctx, mitre, x0 + w, y0, x0 + w - bt, y0 + bt, fz, 0.035, 0.02, 'PanelMitre');
    barBetween(ctx, mitre, x0, y0 + h, x0 + bt, y0 + h - bt, fz, 0.035, 0.02, 'PanelMitre');
    barBetween(ctx, mitre, x0 + w, y0 + h, x0 + w - bt, y0 + h - bt, fz, 0.035, 0.02, 'PanelMitre');
  } else if (k === 'acp-panel') {
    grid(clampN(wIn / 34, 2, 6), clampN(hIn / 28, 3, 10));
  } else if (k === 'cement-texture-panel') {
    grid(clampN(wIn / 36, 2, 6), clampN(hIn / 38, 2, 8));
  } else if (k === 'tile-cladding-panel') {
    grid(clampN(wIn / 18, 2, 10), clampN(hIn / 12, 3, 20));
  } else if (k === 'terracotta-panel') {
    grid(clampN(wIn / 28, 2, 6), clampN(hIn / 11, 4, 20));
  } else if (k === 'marble-panel' || k === 'granite-panel') {
    grid(clampN(wIn / 36, 2, 4), clampN(hIn / 38, 2, 5));
  } else if (k === 'kota-stone-panel') {
    grid(clampN(wIn / 24, 2, 5), clampN(hIn / 24, 3, 8));
  } else if (k === 'laminate-panel') {
    grid(clampN(wIn / 22, 2, 6), clampN(hIn / 48, 2, 4));
  } else if (k === 'concrete-board-panel') {
    grid(clampN(wIn / 34, 2, 4), clampN(hIn / 32, 3, 6));
  } else if (k === 'travertine-stone-panel') {
    grid(clampN(wIn / 28, 2, 8), clampN(hIn / 16, 2, 18));
  } else if (k === 'sandstone-panel') {
    const courses = clampN(hIn / 14, 5, 12);
    const cols = clampN(wIn / 24, 2, 8);
    for (let r = 1; r < courses; r++) hJoint(y0 + (h * r) / courses);
    for (let r = 0; r < courses; r++) {
      const off = r % 2 === 0 ? 0 : 0.5;
      for (let c = 1; c < cols; c++) {
        const jx = x0 + (w * (c + off)) / cols;
        if (jx < x0 + w - 0.05) {
          vJoint(jx, y0 + (h * r) / courses, y0 + (h * (r + 1)) / courses);
        }
      }
    }
  } else if (k === 'fluted-stone-panel' || k === 'wpc-wood-panel' || k === 'vertical-groove-panel') {
    const pitchIn = k === 'vertical-groove-panel' ? 7.5 : k === 'wpc-wood-panel' ? 3.8 : 3.6;
    const ribs = clampN(wIn / pitchIn, 3, 44);
    for (let c = 1; c < ribs; c++) vJoint(x0 + (w * c) / ribs);
    if (k === 'fluted-stone-panel') {
      const courses = clampN(hIn / 40, 2, 5);
      for (let r = 1; r < courses; r++) hJoint(y0 + (h * r) / courses);
    }
  } else if (k === 'wood-plank-cladding') {
    for (let c = 1; c < 5; c++) vJoint(x0 + (w * c) / 5);
  } else if (k === 'hpl-wood-plank-wall') {
    const planks = clampN(hIn / 8.5, 3, 28);
    for (let r = 1; r < planks; r++) hJoint(y0 + (h * r) / planks);
  } else if (k === 'shingle-panel') {
    const rows = clampN(hIn / 9, 8, 20);
    const cols = clampN(wIn / 12, 3, 8);
    for (let r = 1; r < rows; r++) hJoint(y0 + (h * r) / rows);
    for (let r = 0; r < rows; r++) {
      const off = r % 2 === 0 ? 0 : 0.5;
      for (let c = 1; c < cols; c++) {
        const jx = x0 + (w * (c + off)) / cols;
        if (jx < x0 + w - 0.05) {
          vJoint(jx, y0 + (h * r) / rows, y0 + (h * (r + 1)) / rows);
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 2. Curtains & Deep-Reveal Window
// ---------------------------------------------------------------------------

export function buildCurtainLayers3D(
  ctx: BuildCtx,
  x0: number,
  y0: number,
  w: number,
  h: number,
  backZ: number,
  glassZ: number,
  style: CurtainStyle,
  drapeColor: string
): void {
  const span = Math.max(0.08, glassZ - backZ);
  const zAt = (f: number) => backZ + span * f;
  const closed = style === 'drapes';
  const open = style === 'open-drapes';
  const showSheer = style === 'sheer' || style === 'sheer-drapes';
  const showDrapes = style !== 'sheer';
  const wall = flatMat(ctx, '#E8DCC8', 0.95);
  const accent = flatMat(ctx, '#7A5A3E', 0.9);

  box(ctx, wall, x0, y0, zAt(0), w, h, 0.03, { cast: false, bevel: false, name: 'InteriorBackWall' });
  box(ctx, flatMat(ctx, '#B49B78', 0.95), x0, y0, zAt(0.06), w * 0.14, h, 0.03, {
    cast: false,
    bevel: false,
    name: 'InteriorSideShade',
  });
  box(ctx, flatMat(ctx, '#A68B66', 0.95), x0 + w * 0.86, y0, zAt(0.06), w * 0.14, h, 0.03, {
    cast: false,
    bevel: false,
    name: 'InteriorSideShade',
  });

  if (!closed && w > 2.2 && h > 2.2) {
    box(ctx, accent, x0 + w * 0.38, y0 + h * 0.54, zAt(0.14), w * 0.24, h * 0.26, 0.04, {
      cast: false,
      bevel: false,
      name: 'InteriorPictureFrame',
    });
    box(ctx, flatMat(ctx, '#F2EBDD', 0.9), x0 + w * 0.4, y0 + h * 0.56, zAt(0.2), w * 0.2, h * 0.22, 0.03, {
      cast: false,
      bevel: false,
      name: 'InteriorPictureArt',
    });
    cylinder(ctx, accent, x0 + w / 2, y0 + h * 0.87, zAt(0.3), 0.02, 0.02, h * 0.13, 8, {
      cast: false,
      name: 'PendantStem',
    });
    cylinder(ctx, accent, x0 + w / 2, y0 + h * 0.8, zAt(0.3), 0.05, Math.min(0.34, w * 0.07), h * 0.07, 16, {
      cast: false,
      name: 'PendantShade',
    });
    sphere(ctx, glowMat(ctx), x0 + w / 2, y0 + h * 0.78, zAt(0.3), Math.min(0.11, w * 0.03), 'PendantBulb');

    const sofa = flatMat(ctx, '#8A6A4E', 0.98);
    box(ctx, sofa, x0 + w * 0.27, y0, zAt(0.18), w * 0.46, h * 0.24, 0.1, {
      cast: false,
      bevel: false,
      name: 'InteriorSofaBack',
    });
    box(ctx, flatMat(ctx, '#9C7C5C', 0.98), x0 + w * 0.3, y0 + h * 0.05, zAt(0.3), w * 0.18, h * 0.16, 0.06, {
      cast: false,
      bevel: false,
      name: 'InteriorSofaCushion',
    });
    box(ctx, flatMat(ctx, '#9C7C5C', 0.98), x0 + w * 0.52, y0 + h * 0.05, zAt(0.3), w * 0.18, h * 0.16, 0.06, {
      cast: false,
      bevel: false,
      name: 'InteriorSofaCushion',
    });
  }

  if (showSheer) {
    const folds = Math.max(6, Math.round(w / 0.34));
    for (let i = 0; i < folds; i++) {
      box(
        ctx,
        flatMat(ctx, i % 2 ? '#E9E2D4' : '#F7F2E7', 0.95),
        x0 + 0.06 + ((w - 0.12) * i) / folds,
        y0 + 0.05,
        zAt(0.55) + (i % 2 ? 0.015 : -0.015),
        ((w - 0.12) / folds) * 0.9,
        h - 0.16,
        0.03,
        { cast: false, bevel: false, name: 'SheerCurtain' }
      );
    }
  }

  if (showDrapes) {
    const drapeW = closed ? w * 0.52 : open ? Math.min(w * 0.17, 1.1) : Math.min(w * 0.23, 1.45);
    const drape = flatMat(ctx, drapeColor, 0.98);
    const drapeDark = flatMat(ctx, shadeHex(drapeColor, 0.72), 0.98);
    for (const side of [0, 1] as const) {
      const dx = side === 0 ? x0 : x0 + w - drapeW;
      const cols = 5;
      for (let i = 0; i < cols; i++) {
        const fx = dx + (drapeW * i) / cols;
        box(
          ctx,
          i % 2 ? drapeDark : drape,
          fx,
          y0 + h * 0.38,
          zAt(0.72) + (i % 2 ? 0.02 : 0),
          (drapeW / cols) * 0.92,
          h * 0.58,
          0.05,
          { cast: false, bevel: false, name: 'SideDrape' }
        );
        box(
          ctx,
          i % 2 ? drape : drapeDark,
          fx + drapeW * 0.04,
          y0 + 0.03,
          zAt(0.72),
          (drapeW / cols) * 0.92,
          h * 0.36,
          0.05,
          { cast: false, bevel: false, name: 'SideDrapeFlare' }
        );
      }
      if (!closed) {
        const tie = new THREE.Mesh(
          new THREE.TorusGeometry(Math.min(0.3, drapeW * 0.34), 0.035, 8, 20),
          drapeDark
        );
        tie.position.set(dx + drapeW / 2, y0 + h * 0.38, zAt(0.8));
        tie.rotation.y = Math.PI / 2;
        tie.name = 'DrapeTieback';
        addObj(ctx, tie);
      }
    }
  }

  const rodMat = flatMat(ctx, '#5C5245', 0.45, 0.6);
  const rod = cylinder(ctx, rodMat, x0 + w / 2, y0 + h - 0.14, zAt(0.86), 0.035, 0.035, w + 0.24, 12, {
    rotZ: Math.PI / 2,
    cast: false,
    name: 'CurtainRod',
  });
  rod.rotation.z = Math.PI / 2;
  sphere(ctx, rodMat, x0 - 0.14, y0 + h - 0.14, zAt(0.86), 0.07, 'CurtainFinial');
  sphere(ctx, rodMat, x0 + w + 0.14, y0 + h - 0.14, zAt(0.86), 0.07, 'CurtainFinial');
  const rings = Math.max(4, Math.min(12, Math.round(w / 0.7)));
  for (let i = 0; i < rings; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 6, 14), rodMat);
    ring.position.set(x0 + ((i + 0.5) / rings) * w, y0 + h - 0.14, zAt(0.86));
    ring.name = 'CurtainRing';
    addObj(ctx, ring);
  }
}

export function buildCurtainInterior(ctx: BuildCtx, el: FacadeElement): void {
  const F = faceZFor(ctx, el);
  const D = ctx.depth;
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const style = el.curtainStyle ?? 'sheer-drapes';
  const drapeColor = customColor(el, '#C9A27E');

  const overlapsGlazing = (ctx.elements ?? []).some((o) => {
    if (o.id === el.id) return false;
    const cat = ELEMENT_CATEGORY_BY_KIND[o.kind];
    if (cat !== 'windows' && o.kind !== 'balcony-glass-slider' && o.kind !== 'french-door') return false;
    const ox = Math.min(el.xInches + el.widthInches, o.xInches + o.widthInches) - Math.max(el.xInches, o.xInches);
    const oy = Math.min(el.yInches + el.heightInches, o.yInches + o.heightInches) - Math.max(el.yInches, o.yInches);
    return ox > el.widthInches * 0.4 && oy > el.heightInches * 0.4;
  });

  if (overlapsGlazing) {
    const glassZ = D - 0.58;
    if (fenestraOn(ctx)) {
      addFenestra(ctx, el, x0, y0, glassZ, w, h, style, drapeColor);
      return;
    }
    buildCurtainLayers3D(ctx, x0, y0, w, h, D - 0.76, glassZ, style, drapeColor);
    return;
  }

  if (fenestraOn(ctx)) {
    addFenestra(ctx, el, x0 + 0.05, y0 + 0.05, F + 0.3, w - 0.1, h - 0.1, style, drapeColor);
  } else {
    buildCurtainLayers3D(ctx, x0, y0, w, h, F + 0.03, F + 0.3, style, drapeColor);
    box(ctx, glassMat(ctx), x0 + 0.05, y0 + 0.05, F + 0.3, w - 0.1, h - 0.1, 0.05, {
      cast: false,
      bevel: false,
      name: 'CurtainGlass',
    });
  }
  const frame = flatMat(ctx, FRAME_COLOR, 0.36, 0.65);
  box(ctx, frame, x0 - 0.04, y0 + h - 0.16, F + 0.24, w + 0.08, 0.2, 0.22, { name: 'CurtainFrame' });
  box(ctx, frame, x0 - 0.04, y0 - 0.04, F + 0.24, w + 0.08, 0.2, 0.22, { name: 'CurtainFrame' });
  box(ctx, frame, x0 - 0.04, y0, F + 0.24, 0.2, h, 0.22, { name: 'CurtainFrame' });
  box(ctx, frame, x0 + w - 0.16, y0, F + 0.24, 0.2, h, 0.22, { name: 'CurtainFrame' });
  box(ctx, flatMat(ctx, STONE_SILL_COLOR, 0.7), x0 - 0.16, y0 - 0.16, F, w + 0.32, 0.18, 0.5, {
    name: 'CurtainSill',
  });
}

export function buildDeepRevealWindow(ctx: BuildCtx, el: FacadeElement): void {
  const F = faceZFor(ctx, el);
  const D = ctx.depth;
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const revealFt = clampRevealDepthInches(el.revealDepthInches ?? 9) * IN;
  const holed = isHoled(ctx, el);
  const glassZ = holed ? D - Math.min(revealFt, 0.72) : F + 0.14;
  const frontZ = holed ? F : F + Math.min(revealFt, 1.05);
  const inset = Math.max(0.18, Math.min(w * 0.2, h * 0.18, revealFt * 0.55));
  const ix = x0 + inset;
  const iy = y0 + inset * 0.85;
  const iw = Math.max(0.4, w - inset * 2);
  const ih = Math.max(0.4, h - inset * 1.7);
  const jambDepth = Math.max(0.12, frontZ - glassZ);

  const soffit = flatMat(ctx, '#6B5B47', 0.95);
  const jambL = flatMat(ctx, '#A08B6E', 0.95);
  const jambR = flatMat(ctx, '#EFE6D4', 0.9);
  const sillReveal = flatMat(ctx, '#D8CDB8', 0.9);

  box(ctx, soffit, x0, iy + ih, glassZ, w, Math.max(0.1, y0 + h - (iy + ih)), jambDepth, {
    name: 'RevealSoffit',
  });
  box(ctx, jambL, x0, y0, glassZ, inset, h, jambDepth, { name: 'RevealJambLeft' });
  box(ctx, jambR, x0 + w - inset, y0, glassZ, inset, h, jambDepth, { name: 'RevealJambRight' });
  box(ctx, sillReveal, x0, y0, glassZ, w, Math.max(0.1, iy - y0), jambDepth, { name: 'RevealSill' });

  if (!holed || F > D) {
    const surround = flatMat(ctx, '#F4EFE4', 0.85);
    box(ctx, surround, x0 - 0.06, y0 + h - 0.14, frontZ - 0.1, w + 0.12, 0.2, 0.14, { name: 'RevealSurround' });
    box(ctx, surround, x0 - 0.06, y0 - 0.06, frontZ - 0.1, w + 0.12, 0.2, 0.14, { name: 'RevealSurround' });
    box(ctx, surround, x0 - 0.06, y0, frontZ - 0.1, 0.2, h, 0.14, { name: 'RevealSurround' });
    box(ctx, surround, x0 + w - 0.14, y0, frontZ - 0.1, 0.2, h, 0.14, { name: 'RevealSurround' });
  }

  if (fenestraOn(ctx)) {
    addFenestra(ctx, el, ix + 0.06, iy + 0.06, glassZ + 0.02, iw - 0.12, ih - 0.12, el.curtainStyle ?? 'sheer-drapes');
  } else {
    const backZ = holed ? Math.max(D - 0.76, glassZ - 0.3) : F + 0.03;
    buildCurtainLayers3D(
      ctx,
      ix + 0.08,
      iy + 0.06,
      iw - 0.16,
      ih - 0.12,
      backZ,
      glassZ,
      el.curtainStyle ?? 'sheer-drapes',
      el.secondaryColor ?? '#C9A27E'
    );
    box(ctx, glassMat(ctx), ix + 0.06, iy + 0.06, glassZ, iw - 0.12, ih - 0.12, 0.05, {
      cast: false,
      bevel: false,
      name: 'DeepRevealGlass',
    });
  }

  const frame = flatMat(ctx, customColor(el, FRAME_COLOR), 0.36, 0.65);
  const fw = 0.2;
  box(ctx, frame, ix - 0.04, iy + ih - fw, glassZ + 0.02, iw + 0.08, fw + 0.04, 0.18, { name: 'DeepRevealFrame' });
  box(ctx, frame, ix - 0.04, iy - 0.04, glassZ + 0.02, iw + 0.08, fw + 0.04, 0.18, { name: 'DeepRevealFrame' });
  box(ctx, frame, ix - 0.04, iy, glassZ + 0.02, fw, ih, 0.18, { name: 'DeepRevealFrame' });
  box(ctx, frame, ix + iw - fw + 0.04, iy, glassZ + 0.02, fw, ih, 0.18, { name: 'DeepRevealFrame' });
  const divisions = Math.max(1, Math.min(6, el.divisions ?? 2));
  for (let i = 1; i < divisions; i++) {
    box(ctx, frame, ix + (iw * i) / divisions - 0.06, iy + 0.06, glassZ + 0.04, 0.12, ih - 0.12, 0.1, {
      cast: false,
      name: 'DeepRevealMullion',
    });
  }
  box(ctx, flatMat(ctx, STONE_SILL_COLOR, 0.7), x0 - 0.18, y0 - 0.18, frontZ - 0.34, w + 0.36, 0.2, 0.62, {
    name: 'DeepRevealSill',
  });
}

// ---------------------------------------------------------------------------
// 3. Windows (29 kinds + Inward Recess Tunnel synced to recessDepthInches)
// ---------------------------------------------------------------------------

export function buildRecessTunnel3D(
  ctx: BuildCtx,
  el: FacadeElement,
  frontZ: number,
  x0: number,
  y0: number,
  w: number,
  h: number
): number {
  const rawDepthIn = supportsRecessKind(el.kind)
    ? clampRecessDepthInches(el.recessDepthInches ?? getDefaultRecessDepthInches(el.kind))
    : 7;
  const depthFt = Math.min(Math.max(0.45, rawDepthIn * IN), Math.max(0.6, frontZ - 1.0));
  const backZ = frontZ - depthFt;
  const wallCol = floorColorAt(ctx, y0 + h * 0.5);
  const baseWall = wallCol === '#FFFFFF' ? '#EFEAE0' : wallCol;
  const jambMat = flatMat(ctx, shadeHex(baseWall, 0.88), 0.9);
  const isDeepBay = depthFt >= 1.35;
  const soffitMat = isDeepBay
    ? texturedMat(ctx, 'wood', '#8B5E38', w, depthFt, 0.68)
    : flatMat(ctx, shadeHex(baseWall, 0.82), 0.92);
  const floorMat = flatMat(ctx, isDeepBay ? '#C9BFA9' : STONE_SILL_COLOR, 0.78);
  const linerT = 0.14;

  box(ctx, soffitMat, x0, y0 + h - linerT, backZ, w, linerT, depthFt, { name: 'RecessSoffit' });
  box(ctx, jambMat, x0, y0, backZ, linerT, h, depthFt, { name: 'RecessJambL' });
  box(ctx, jambMat, x0 + w - linerT, y0, backZ, linerT, h, depthFt, { name: 'RecessJambR' });
  box(ctx, floorMat, x0, y0, backZ, w, linerT, depthFt, { name: 'RecessFloor' });

  if (isDeepBay && w >= 3.5) {
    const ledCount = Math.max(2, Math.min(4, Math.round(w / 4.5)));
    for (let i = 0; i < ledCount; i++) {
      const lx = x0 + ((i + 0.5) * w) / ledCount;
      cylinder(ctx, glowMat(ctx), lx, y0 + h - linerT - 0.04, backZ + depthFt * 0.52, 0.14, 0.14, 0.04, 12, {
        cast: false,
        name: 'RecessSoffitLed',
      });
    }
  }
  return backZ;
}

export function buildWindow(ctx: BuildCtx, el: FacadeElement): void {
  const F = faceZFor(ctx, el);
  const D = ctx.depth;
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const glass = glassMat(ctx);
  const frame = flatMat(ctx, FRAME_COLOR, 0.36, 0.65);
  const mullion = flatMat(ctx, MULLION_COLOR, 0.38, 0.6);
  const sillMat = flatMat(ctx, STONE_SILL_COLOR, 0.7);
  const revealMat = flatMat(ctx, '#D9CFBB', 0.95);

  if (el.kind === 'toilet-vent' || el.kind === 'louvered-ventilator') {
    const Zv = F;
    const fwv = Math.min(0.22, w * 0.14);
    box(ctx, frame, x0, y0 + h - fwv, Zv, w, fwv, 0.16, { name: 'Frame' });
    box(ctx, frame, x0, y0, Zv, w, fwv, 0.16, { name: 'Frame' });
    box(ctx, frame, x0, y0, Zv, fwv, h, 0.16, { name: 'Frame' });
    box(ctx, frame, x0 + w - fwv, y0, Zv, fwv, h, 0.16, { name: 'Frame' });
    const slatMat = flatMat(ctx, '#6B7280', 0.55, 0.35);
    const nSlats = Math.max(3, Math.min(8, Math.round(h / 0.42)));
    for (let i = 0; i < nSlats; i++) {
      const sy = y0 + ((i + 0.5) * h) / nSlats;
      const slat = box(ctx, slatMat, x0 + fwv, sy - 0.035, Zv + 0.02, w - fwv * 2, 0.07, 0.3, {
        cast: false,
        bevel: false,
        name: 'LouverSlat',
      });
      slat.rotation.x = -0.65;
    }
    perforatedPanel(ctx, x0 + fwv, y0 + fwv, Zv - 0.08, w - fwv * 2, h - fwv * 2, 'mesh', '#9AA3AD', '#9AA3AD', 0.08);
    return;
  }

  if (
    el.kind === 'box-bay-window' ||
    el.kind === 'square-bay-window' ||
    el.kind === 'oriel-window' ||
    el.kind === 'corner-l-window'
  ) {
    const depth = Math.max(0.4, elementDepthFt(el));
    const body = flatMat(ctx, customColor(el, DEFAULT_WALL_COLOR), 0.8);
    const panes = Math.max(
      1,
      Math.min(6, el.divisions ?? (el.kind === 'square-bay-window' || el.kind === 'corner-l-window' ? 2 : 3))
    );
    const frontGlass = (
      gx: number,
      gy: number,
      gw: number,
      gh: number,
      gz: number,
      withTransom: number | null
    ) => {
      if (fenestraOn(ctx)) {
        addFenestra(ctx, el, gx, gy, gz + 0.03, gw, gh, el.curtainStyle ?? 'sheer-drapes');
      } else {
        box(ctx, glass, gx, gy, gz, gw, gh, 0.06, { cast: false, bevel: false, name: 'BayGlass' });
      }
      for (let i = 1; i < panes; i++) {
        box(ctx, body, gx + (gw * i) / panes - 0.055, gy, gz, 0.11, gh, 0.1, {
          cast: false,
          name: 'BayMullion',
        });
      }
      if (withTransom !== null) {
        box(ctx, body, gx, gy + gh * withTransom - 0.05, gz, gw, 0.1, 0.1, {
          cast: false,
          name: 'BayTransom',
        });
      }
    };
    const angledCheek = (
      xWall: number,
      xFront: number,
      gy: number,
      gh: number,
      mat2: THREE.Material,
      name: string
    ) => {
      const len = Math.hypot(xFront - xWall, depth);
      const panel = box(ctx, mat2, 0, 0, 0, len, gh, 0.14, { name });
      panel.position.set((xWall + xFront) / 2, gy + gh / 2, F + depth / 2);
      panel.rotation.y = -Math.atan2(depth, xFront - xWall);
      return panel;
    };

    if (el.kind === 'box-bay-window') {
      const slabH = Math.min(h * 0.145, 5.5 * IN);
      const sillH = Math.min(h * 0.1, 4 * IN);
      const cheek = Math.min(w * 0.15, 8 * IN);
      const gy = y0 + sillH;
      const gh = Math.max(0.4, h - slabH - sillH);
      box(ctx, body, x0 - 1.5 * IN, y0 + h - slabH, F, w + 3 * IN, slabH, depth + 0.12, { name: 'BayTopSlab' });
      box(ctx, body, x0 - IN, y0, F, w + 2 * IN, sillH, depth + 0.08, { name: 'BaySillLedge' });
      angledCheek(x0, x0 + cheek, gy, gh, body, 'BayCheekLeft');
      angledCheek(x0 + w, x0 + w - cheek, gy, gh, body, 'BayCheekRight');
      frontGlass(x0 + cheek, gy, w - cheek * 2, gh, F + depth - 0.06, null);
      box(ctx, body, x0 + cheek - 0.07, gy, F + depth - 0.12, 0.14, gh, 0.14, { name: 'BayCornerPost' });
      box(ctx, body, x0 + w - cheek - 0.07, gy, F + depth - 0.12, 0.14, gh, 0.14, { name: 'BayCornerPost' });
      return;
    }

    if (el.kind === 'square-bay-window') {
      const capH = Math.max(4.6 * IN, h * 0.11);
      const sillH = Math.max(4.2 * IN, h * 0.1);
      const gy = y0 + sillH;
      const gh = Math.max(0.4, h - capH - sillH);
      box(ctx, body, x0, y0 + h - capH, F, w, capH, depth + 0.1, { name: 'BayCap' });
      box(ctx, body, x0, y0, F, w, sillH, depth + 0.1, { name: 'BaySill' });
      frontGlass(x0 + 0.14, gy, w - 0.28, gh, F + depth - 0.06, 0.75);
      for (const sx of [x0, x0 + w - 0.06]) {
        box(ctx, glass, sx, gy, F + 0.08, 0.06, gh, depth - 0.08, {
          cast: false,
          bevel: false,
          name: 'BaySideGlass',
        });
        box(ctx, body, sx - 0.02, gy + gh * 0.75 - 0.05, F + 0.08, 0.1, 0.1, depth - 0.08, {
          cast: false,
          name: 'BaySideTransom',
        });
      }
      box(ctx, body, x0 - 0.04, gy, F + depth - 0.14, 0.18, gh, 0.18, { name: 'BayCornerPost' });
      box(ctx, body, x0 + w - 0.14, gy, F + depth - 0.14, 0.18, gh, 0.18, { name: 'BayCornerPost' });
      return;
    }

    if (el.kind === 'oriel-window') {
      const hoodH = Math.max(4.6 * IN, h * 0.09);
      const corbelH = Math.max(9.5 * IN, h * 0.21);
      const apronH = Math.max(4.8 * IN, h * 0.1);
      const gy = y0 + corbelH + apronH;
      const gh = Math.max(0.4, h - hoodH - apronH - corbelH);
      box(ctx, body, x0, y0 + h - hoodH, F, w, hoodH, depth + 0.16, { name: 'OrielHood' });
      box(ctx, body, x0, y0 + corbelH, F, w, apronH, depth + 0.08, { name: 'OrielApron' });
      frontGlass(x0 + 0.14, gy, w - 0.28, gh, F + depth - 0.06, 0.74);
      for (const sx of [x0, x0 + w - 0.12]) {
        box(ctx, body, sx, gy, F, 0.12, gh, depth, { name: 'OrielCheek' });
      }
      const corbelW = Math.max(6.8 * IN, w * 0.17);
      for (const fx of [0.2, 0.8]) {
        const cx = x0 + w * fx - corbelW / 2;
        box(ctx, body, cx, y0 + corbelH * 0.66, F, corbelW, corbelH * 0.34, depth, { name: 'OrielCorbel' });
        box(ctx, body, cx + corbelW * 0.14, y0 + corbelH * 0.33, F, corbelW * 0.72, corbelH * 0.33, depth * 0.66, {
          name: 'OrielCorbel',
        });
        box(ctx, body, cx + corbelW * 0.3, y0, F, corbelW * 0.4, corbelH * 0.33, depth * 0.34, {
          name: 'OrielCorbel',
        });
      }
      return;
    }

    // corner-l-window
    const postW = Math.min(w * 0.085, 4.5 * IN);
    const returnW = Math.min(w * 0.28, (w - postW) * 0.34);
    const frontW = Math.max(0.5, w - postW - returnW);
    const sillH = Math.min(h * 0.07, 3 * IN);
    const gy = y0 + sillH;
    const gh = Math.max(0.4, h - sillH);
    const retDepth = Math.max(0.6, depth);
    frontGlass(x0 + 0.12, gy + 0.12, frontW - 0.12, gh - 0.24, F - 0.06, null);
    box(ctx, body, x0, y0 + h - 0.14, F - 0.1, frontW + postW, 0.14, 0.2, { name: 'CornerLFrame' });
    box(ctx, body, x0, gy, F - 0.1, frontW + postW, 0.14, 0.2, { name: 'CornerLFrame' });
    box(ctx, body, x0, gy, F - 0.1, 0.14, gh, 0.2, { name: 'CornerLFrame' });
    box(ctx, body, x0 + frontW, gy, F - 0.12, postW, gh, 0.24, { name: 'CornerLPost' });
    box(ctx, glass, x0 + frontW + postW - 0.03, gy + 0.12, F - retDepth, 0.06, gh - 0.24, retDepth, {
      cast: false,
      bevel: false,
      name: 'CornerLReturnGlass',
    });
    box(ctx, flatMat(ctx, '#EFE6D4', 0.95), x0 + frontW + postW - 0.24, gy + 0.16, F - retDepth + 0.1, 0.04, gh - 0.32, retDepth - 0.2, {
      cast: false,
      bevel: false,
      name: 'ReturnSheerBacking',
    });
    box(ctx, body, x0 + frontW + postW - 0.07, y0 + h - 0.14, F - retDepth, 0.14, 0.14, retDepth, {
      name: 'CornerLReturnFrame',
    });
    box(ctx, body, x0 + frontW + postW - 0.07, gy, F - retDepth, 0.14, 0.14, retDepth, {
      name: 'CornerLReturnFrame',
    });
    box(ctx, sillMat, x0 - 0.12, y0, F - 0.06, frontW + postW + 0.24, sillH, 0.34, { name: 'CornerLSill' });
    box(ctx, sillMat, x0 + frontW + postW - 0.17, y0, F - retDepth, 0.34, sillH, retDepth, {
      name: 'CornerLReturnSill',
    });
    return;
  }

  if (el.kind === 'round-window') {
    const r = Math.min(w, h) / 2;
    if (isHoled(ctx, el)) buildSpandrel(ctx, el, roundSpandrelShape(w, h), 'RoundSpandrel');
    if (fenestraOn(ctx)) {
      const disc = createFenestraMesh(new THREE.CircleGeometry(Math.max(0.2, r - 0.06), 36), {
        widthFt: w,
        heightFt: h,
        style: el.curtainStyle ?? 'open-interior',
        drapeColor: el.secondaryColor ?? '#C9A27E',
        seed: fenestraSeed(el.id, el.xInches, el.yInches),
      });
      disc.position.set(x0 + w / 2, y0 + h / 2, isHoled(ctx, el) ? D - 0.3 : F + 0.02);
      addObj(ctx, disc);
    } else {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.24, 28), glass);
      disc.rotation.x = Math.PI / 2;
      disc.position.set(x0 + w / 2, y0 + h / 2, isHoled(ctx, el) ? D - 0.3 : F + 0.02);
      disc.castShadow = false;
      disc.name = 'GlassDisc';
      addObj(ctx, disc);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.14, 10, 32), frame);
    ring.position.set(x0 + w / 2, y0 + h / 2, F + 0.04);
    ring.castShadow = true;
    ring.name = 'FrameRing';
    addObj(ctx, ring);
    return;
  }

  if (el.kind === 'ventilator-block') {
    perforatedPanel(ctx, x0, y0, F + 0.02, w, h, 'breeze', customColor(el, '#E8E0D0'), customColor(el, '#E8E0D0'), 0.3);
    box(ctx, frame, x0 - 0.05, y0 + h - 0.16, F + 0.08, w + 0.1, 0.16, 0.3, { name: 'Frame' });
    box(ctx, frame, x0 - 0.05, y0, F + 0.08, w + 0.1, 0.16, 0.3, { name: 'Frame' });
    return;
  }

  if (el.kind === 'arched-window' || el.style === 'arch') {
    const Z = F;
    if (isHoled(ctx, el)) buildSpandrel(ctx, el, archSpandrelShape(w, h), 'ArchSpandrel');
    if (fenestraOn(ctx)) {
      const aw = w - 0.3;
      const ah = h - 0.15;
      const geo = new THREE.ShapeGeometry(archShape(aw, ah), 24);
      geo.translate(-aw / 2, -ah / 2, 0);
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, pos.getX(i) / aw + 0.5, pos.getY(i) / ah + 0.5);
      }
      const pane = createFenestraMesh(geo, {
        widthFt: aw,
        heightFt: ah,
        style: el.curtainStyle ?? 'sheer-drapes',
        drapeColor: el.secondaryColor ?? '#C9A27E',
        seed: fenestraSeed(el.id, el.xInches, el.yInches),
      });
      pane.position.set(x0 + w / 2, y0 + 0.08 + ah / 2, Math.min(Z, D) - 0.14);
      addObj(ctx, pane);
    } else {
      extrudeShape(ctx, glass, archShape(w - 0.3, h - 0.15), x0 + 0.15, y0 + 0.08, Math.min(Z, D) - 0.2, 0.06, 'ArchGlass');
    }
    extrudeShape(ctx, frame, archRingShape(w + 0.12, h + 0.06, 0.3), x0 - 0.06, y0, Z + 0.04, 0.26, 'ArchFrame');
    const springY = y0 + Math.max(0, h - w / 2);
    box(ctx, mullion, x0 + 0.12, springY, Z - 0.1, w - 0.24, 0.11, 0.08, { cast: false, name: 'ArchTransom' });
    const divisions = el.divisions ?? getDefaultDivisions(el.kind, el.style) ?? 2;
    for (let i = 1; i < divisions; i++) {
      const mx = x0 + (w * i) / divisions;
      box(ctx, mullion, mx - 0.055, y0 + 0.1, Z - 0.1, 0.11, springY - y0 - 0.05, 0.08, {
        cast: false,
        name: 'Mullion',
      });
    }
    barBetween(ctx, mullion, x0 + w / 2, springY, x0 + w / 2, y0 + h - 0.2, Z - 0.1, 0.09, 0.07, 'ArchFanMuntin');
    box(ctx, sillMat, x0 - 0.2, y0 - 0.18, Z, w + 0.4, 0.22, 0.5, { name: 'Sill' });
    return;
  }

  if (el.kind === 'awning-window' || el.kind === 'hopper-window') {
    const awning = el.kind === 'awning-window';
    if (!isHoled(ctx, el)) {
      box(ctx, revealMat, x0, y0, F - 0.3, w, h, 0.08, { cast: false, bevel: false, name: 'Reveal' });
    }
    const fw2 = 0.26;
    box(ctx, frame, x0 - 0.05, y0 + h - fw2, F + 0.02, w + 0.1, fw2, 0.26, { name: 'Frame' });
    box(ctx, frame, x0 - 0.05, y0, F + 0.02, w + 0.1, fw2, 0.26, { name: 'Frame' });
    box(ctx, frame, x0 - 0.05, y0, F + 0.02, fw2, h, 0.26, { name: 'Frame' });
    box(ctx, frame, x0 + w - fw2 + 0.05, y0, F + 0.02, fw2, h, 0.26, { name: 'Frame' });
    const hingeY = awning ? y0 + h - 0.16 : y0 + 0.16;
    const sash = box(ctx, glass, x0 + 0.16, y0 + 0.16, F - 0.12, w - 0.32, h - 0.32, 0.07, {
      cast: false,
      bevel: false,
      name: 'SashGlass',
    });
    sash.position.set(x0 + w / 2, (y0 + h / 2 + hingeY) / 2 + (awning ? -0.02 : 0.02), F + 0.18);
    sash.rotation.x = awning ? 0.42 : -0.42;
    const stay = flatMat(ctx, METAL_COLOR, 0.4, 0.7);
    for (const sx of [x0 + 0.22, x0 + w - 0.22]) {
      const arm = box(ctx, stay, sx, awning ? y0 + 0.3 : y0 + h - 0.5, F + 0.05, 0.07, 0.9, 0.07, {
        cast: false,
        bevel: false,
        name: 'FrictionStay',
      });
      arm.rotation.x = awning ? 0.7 : -0.7;
    }
    box(ctx, stay, x0 + w / 2 - 0.4, awning ? y0 + 0.34 : y0 + h - 0.44, F + 0.34, 0.8, 0.09, 0.09, {
      cast: false,
      name: 'LatchHandle',
    });
    box(ctx, sillMat, x0 - 0.18, y0 - 0.18, F, w + 0.36, 0.2, 0.46, { name: 'Sill' });
    return;
  }

  if (el.kind === 'skylight-window') {
    const curb = flatMat(ctx, '#E8EDF3', 0.7);
    box(ctx, curb, x0 - 0.08, y0, F, w + 0.16, 0.34, 1.5, { name: 'SkylightCurb' });
    const pane = box(ctx, glass, x0 + 0.1, y0 + 0.3, F + 0.08, w - 0.2, 0.07, 1.34, {
      cast: false,
      bevel: false,
      name: 'SkylightGlass',
    });
    pane.rotation.x = -0.3;
    pane.position.y = y0 + h * 0.55;
    for (const fx of [0.33, 0.66]) {
      const bar = box(ctx, mullion, x0 + w * fx - 0.05, y0 + 0.3, F + 0.08, 0.1, 0.09, 1.34, {
        cast: false,
        name: 'GlazingBar',
      });
      bar.rotation.x = -0.3;
      bar.position.y = y0 + h * 0.55 + 0.05;
    }
    box(ctx, frame, x0 - 0.08, y0 + h - 0.24, F + 0.1, w + 0.16, 0.24, 0.3, { name: 'Frame' });
    return;
  }

  if (el.kind === 'corner-window-wrap') {
    const dir = ctx.side === 'right' ? -1 : 1;
    const frameW = Math.min(w * 0.08, h * 0.1, 2.5 * IN);
    const returnW = w * 0.18;
    const frontW = w - returnW;
    const retDepth = Math.max(0.6, elementDepthFt(el));
    const mainX = dir > 0 ? x0 : x0 + returnW;
    const postX = dir > 0 ? x0 + frontW : x0 + returnW;
    if (fenestraOn(ctx)) {
      addFenestra(ctx, el, mainX + frameW, y0 + frameW, F - 0.03, frontW - frameW * 2, h - frameW * 2, el.curtainStyle ?? 'sheer-drapes');
    } else {
      box(ctx, glass, mainX + frameW, y0 + frameW, F - 0.06, frontW - frameW * 2, h - frameW * 2, 0.06, {
        cast: false,
        bevel: false,
        name: 'Glass',
      });
    }
    box(ctx, frame, mainX + frontW / 2 - 0.04, y0 + frameW, F - 0.06, 0.08, h - frameW * 2, 0.09, {
      cast: false,
      name: 'CornerWrapMullion',
    });
    box(ctx, frame, mainX, y0 + h - frameW, F - 0.08, frontW, frameW, 0.18, { name: 'Frame' });
    box(ctx, frame, mainX, y0, F - 0.08, frontW, frameW, 0.18, { name: 'Frame' });
    box(ctx, frame, dir > 0 ? mainX : mainX + frontW - frameW, y0, F - 0.08, frameW, h, 0.18, { name: 'Frame' });
    box(ctx, frame, postX - 0.07, y0, F - 0.1, 0.14, h, 0.2, { name: 'CornerFoldPost' });
    box(ctx, glass, postX - 0.03, y0 + frameW, F - retDepth, 0.06, h - frameW * 2, retDepth, {
      cast: false,
      bevel: false,
      name: 'CornerReturnGlass',
    });
    box(ctx, flatMat(ctx, '#EFE6D4', 0.95), postX - 0.24, y0 + frameW + 0.04, F - retDepth + 0.1, 0.04, h - frameW * 2 - 0.08, retDepth - 0.2, {
      cast: false,
      bevel: false,
      name: 'ReturnSheerBacking',
    });
    box(ctx, frame, postX - 0.07, y0 + h - frameW, F - retDepth, 0.14, frameW, retDepth, { name: 'CornerReturnFrame' });
    box(ctx, frame, postX - 0.07, y0, F - retDepth, 0.14, frameW, retDepth, { name: 'CornerReturnFrame' });
    return;
  }

  // Standard, casement, sliding, ribbon, stair, French, stone-frame & grille windows
  const holed = isHoled(ctx, el);
  const Z = F;
  const backZ = holed ? buildRecessTunnel3D(ctx, el, Z, x0, y0, w, h) : Z;
  const glassZ = holed ? backZ + 0.14 : F + 0.14;
  const mullZ = holed ? backZ + 0.24 : F + 0.24;
  const frameZ = holed ? backZ + 0.1 : Z + 0.04;
  const frameDepth = holed ? Math.min(0.32, Math.max(0.24, Z - backZ)) : 0.3;
  const divisions =
    el.divisions ??
    getDefaultDivisions(el.kind, el.style) ??
    (el.kind === 'fixed-picture-window' || el.kind === 'slit-window' ? 1 : 2);
  const fw = 0.28;

  const curtainOverlay = hasCurtainOverlay(ctx, el);
  const useFenestra = fenestraOn(ctx) && !curtainOverlay;
  if (useFenestra) {
    const style: FenestraStyle =
      el.curtainStyle ?? (el.kind === 'fixed-picture-window' ? 'open-interior' : 'sheer-drapes');
    addFenestra(ctx, el, x0 + 0.12, y0 + 0.12, glassZ + 0.03, w - 0.24, h - 0.24, style);
  } else if (!(fenestraOn(ctx) && curtainOverlay)) {
    if (el.kind !== 'fixed-picture-window') {
      const folds = Math.max(6, Math.round(w / 0.42));
      const curtainZ = holed ? glassZ - 0.16 : F + 0.04;
      for (let i = 0; i < folds; i++) {
        box(
          ctx,
          flatMat(ctx, i % 2 ? '#E9E2D4' : '#F7F2E7', 0.95),
          x0 + 0.14 + ((w - 0.28) * i) / folds,
          y0 + 0.14,
          curtainZ,
          ((w - 0.28) / folds) * 0.92,
          h - 0.28,
          0.04,
          { cast: false, bevel: false, name: 'SheerCurtain' }
        );
      }
    } else if (!holed) {
      box(ctx, flatMat(ctx, '#2E3944', 0.35, 0.2), x0 + 0.12, y0 + 0.12, F + 0.03, w - 0.24, h - 0.24, 0.04, {
        cast: false,
        bevel: false,
        name: 'DarkGlazingBacking',
      });
    }
    box(ctx, glass, x0 + 0.12, y0 + 0.12, glassZ, w - 0.24, h - 0.24, 0.06, {
      cast: false,
      bevel: false,
      name: 'Glass',
    });
  }

  // Beveled anodized aluminum outer frame
  box(ctx, frame, x0 - 0.06, y0 + h - fw, frameZ, w + 0.12, fw, frameDepth, { name: 'Frame' });
  box(ctx, frame, x0 - 0.06, y0, frameZ, w + 0.12, fw, frameDepth, { name: 'Frame' });
  box(ctx, frame, x0 - 0.06, y0, frameZ, fw, h, frameDepth, { name: 'Frame' });
  box(ctx, frame, x0 + w - fw + 0.06, y0, frameZ, fw, h, frameDepth, { name: 'Frame' });

  if (divisions > 1) {
    for (let i = 1; i < divisions; i++) {
      const mx = x0 + (w * i) / divisions;
      box(ctx, mullion, mx - 0.055, y0 + 0.12, mullZ, 0.11, h - 0.24, 0.06, {
        cast: false,
        name: 'Mullion',
      });
    }
  }

  if (
    el.kind === 'casement-transom-window' ||
    el.kind === 'clerestory-window' ||
    el.kind === 'louvered-top-window'
  ) {
    const ty = el.kind === 'louvered-top-window' ? y0 + h * 0.72 : y0 + h * 0.68;
    box(ctx, mullion, x0 + 0.12, ty, mullZ, w - 0.24, 0.1, 0.08, { cast: false, name: 'Transom' });
    if (el.kind === 'louvered-top-window') {
      const slatMat = flatMat(ctx, '#6B7280', 0.55, 0.35);
      for (let sy = ty + 0.22; sy < y0 + h - 0.15; sy += 0.3) {
        const slat = box(ctx, slatMat, x0 + 0.18, sy, mullZ, w - 0.36, 0.06, 0.26, {
          cast: false,
          bevel: false,
          name: 'LouverSlat',
        });
        slat.rotation.x = -0.65;
      }
    }
  }

  if (el.kind === 'staircase-glazing') {
    for (let ty = y0 + 2.6; ty < y0 + h - 0.6; ty += 2.6) {
      box(ctx, mullion, x0 + 0.12, ty, mullZ, w - 0.24, 0.1, 0.06, { cast: false, name: 'StairTransom' });
    }
    barBetween(ctx, flatMat(ctx, '#7C8DA6', 0.9), x0 + 0.25, y0 + 0.4, x0 + w - 0.25, y0 + h * 0.62, glassZ - 0.1, 0.16, 0.05, 'StairFlight');
  }

  if (el.kind === 'slit-window' && h > 4) {
    for (let ty = y0 + h / 3; ty < y0 + h - 0.4; ty += h / 3) {
      box(ctx, mullion, x0 + 0.12, ty, mullZ, w - 0.24, 0.09, 0.06, { cast: false, name: 'SlitTransom' });
    }
  }

  if (el.kind === 'french-window') {
    for (let ty = y0 + h * 0.25; ty < y0 + h - 0.3; ty += h * 0.25) {
      box(ctx, frame, x0 + 0.14, ty, mullZ + 0.02, w - 0.28, 0.09, 0.05, {
        cast: false,
        name: 'FrenchMuntin',
      });
    }
    box(ctx, frame, x0 + 0.1, y0 + 0.28, mullZ, w - 0.2, 0.34, 0.08, { cast: false, name: 'KickRail' });
  }

  // Handles & locks
  const hw = flatMat(ctx, '#39424D', 0.4, 0.7);
  const nSash = Math.max(1, divisions);
  const isSliding =
    el.kind === 'four-track-sliding-window' ||
    el.style === 'sliding-2' ||
    el.style === 'sliding-3' ||
    el.kind === 'window';
  const isCasement =
    [
      'triple-casement-window',
      'tilt-and-turn-window',
      'casement-transom-window',
      'french-window',
      'stone-frame-window',
    ].includes(el.kind) || el.style === 'french-casement';

  if (isSliding && el.kind !== 'fixed-picture-window') {
    box(ctx, hw, x0 + w / 2 - 0.045, y0 + h * 0.46, mullZ + 0.16, 0.09, 0.5, 0.08, {
      cast: false,
      name: 'SlidingRecessedPull',
    });
    box(ctx, flatMat(ctx, '#334155', 0.45, 0.7), x0 + w / 2 - 0.14, y0 + h * 0.44 + 0.95, mullZ + 0.14, 0.28, 0.22, 0.1, {
      cast: false,
      name: 'SlidingLock',
    });
  }
  if (isCasement) {
    for (let i = 0; i < nSash; i++) {
      const hx = x0 + (w * (i + 0.86)) / nSash;
      box(ctx, hw, hx - 0.035, y0 + h * 0.44, mullZ + 0.14, 0.07, 0.42, 0.05, {
        cast: false,
        name: 'HandleBackplate',
      });
      box(ctx, hw, hx - 0.26, y0 + h * 0.44 + 0.32, mullZ + 0.2, 0.26, 0.06, 0.06, {
        cast: false,
        name: 'CasementLever',
      });
    }
  }

  // Projecting stone sill + optional stone lintel / surround / border
  const stoneFrame = el.kind === 'stone-frame-window';
  const projectedSill = el.kind === 'projected-stone-sill-window';
  const sillD = stoneFrame || projectedSill ? 0.62 : 0.45;
  const sillH = stoneFrame || projectedSill ? 0.3 : 0.22;
  box(ctx, sillMat, x0 - 0.2, y0 - sillH + 0.04, Z, w + 0.4, sillH, sillD, { name: 'Sill' });

  if (projectedSill) {
    const stoneCol = customColor(el, '#CBBFA9');
    const stoneMat = texturedMat(ctx, 'stone', stoneCol, w, 1, 0.85);
    box(ctx, stoneMat, x0 - 0.34, y0 + h + 0.06, Z + 0.02, w + 0.68, 0.52, 0.56, { name: 'StoneLintel' });
    for (const cx of [x0 + w * 0.16, x0 + w * 0.84]) {
      box(ctx, stoneMat, cx - 0.22, y0 - 0.72, Z + 0.04, 0.44, 0.5, 0.44, { name: 'SillCorbel' });
    }
  }

  if (stoneFrame) {
    const stoneCol = customColor(el, '#CBBFA9');
    const stoneMat = texturedMat(ctx, 'stone', stoneCol, w, h, 0.85);
    const bw = Math.max(0.45, Math.min(0.85, w * 0.16));
    box(ctx, stoneMat, x0 - bw, y0 - bw * 0.4, Z + 0.02, bw, h + bw * 1.4, 0.44, { name: 'StoneSurround' });
    box(ctx, stoneMat, x0 + w, y0 - bw * 0.4, Z + 0.02, bw, h + bw * 1.4, 0.44, { name: 'StoneSurround' });
    box(ctx, stoneMat, x0 - bw, y0 + h, Z + 0.02, w + bw * 2, bw, 0.44, { name: 'StoneSurround' });
    box(ctx, stoneMat, x0 - bw, y0 - bw, Z, w + bw * 2, bw * 0.6, 0.4, { name: 'StoneSurroundSill' });
  }

  if (!stoneFrame && el.borderStyle && el.borderStyle !== 'minimal') {
    const bw = el.borderStyle === 'thick' ? 0.42 : 0.5;
    const bMat =
      el.borderStyle === 'contrasting'
        ? flatMat(ctx, '#334155', 0.7)
        : flatMat(ctx, '#E8EDF3', 0.65);
    const bd = el.borderStyle === 'projecting' ? 0.52 : 0.36;
    box(ctx, bMat, x0 - bw, y0, Z, bw, h, bd, { name: 'BorderSurround' });
    box(ctx, bMat, x0 + w, y0, Z, bw, h, bd, { name: 'BorderSurround' });
    box(ctx, bMat, x0 - bw, y0 + h, Z, w + bw * 2, bw, bd, { name: 'BorderSurround' });
  }

  if (el.kind === 'grille-window' || el.style === 'safety-grill') {
    const bar = flatMat(ctx, METAL_COLOR, 0.4, 0.7);
    for (let gx = x0 + 0.5; gx < x0 + w - 0.3; gx += 0.55) {
      box(ctx, bar, gx, y0 + 0.15, Z + 0.05, 0.07, h - 0.3, 0.07, {
        cast: false,
        bevel: false,
        name: 'GrilleBar',
      });
    }
    for (const gy of [y0 + 0.22, y0 + h / 2, y0 + h - 0.3]) {
      box(ctx, bar, x0 + 0.12, gy, Z + 0.03, w - 0.24, 0.09, 0.09, {
        cast: false,
        bevel: false,
        name: 'GrilleRail',
      });
    }
  }
}

// ---------------------------------------------------------------------------
// 4. Doors (23 kinds — vendor raised panels, hardware, shutters & sliders)
// ---------------------------------------------------------------------------

function raisedPanel(
  ctx: BuildCtx,
  leafColor: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number
): void {
  if (w < 0.3 || h < 0.3) return;
  const field = flatMat(ctx, shadeHex(leafColor, 0.74), 0.62);
  const mould = flatMat(ctx, shadeHex(leafColor, 0.88), 0.55);
  const raised = flatMat(ctx, shadeHex(leafColor, 1.04), 0.5);
  box(ctx, field, x, y, z, w, h, 0.035, { cast: false, bevel: false, name: 'DoorPanelField' });
  const t = Math.min(0.11, w * 0.14, h * 0.14);
  box(ctx, mould, x, y, z + 0.03, w, t, 0.05, { cast: false, name: 'WallPanelMoulding' });
  box(ctx, mould, x, y + h - t, z + 0.03, w, t, 0.05, { cast: false, name: 'WallPanelMoulding' });
  box(ctx, mould, x, y + t, z + 0.03, t, h - t * 2, 0.05, { cast: false, name: 'WallPanelMoulding' });
  box(ctx, mould, x + w - t, y + t, z + 0.03, t, h - t * 2, 0.05, { cast: false, name: 'WallPanelMoulding' });
  const ix = x + t + 0.07;
  const iy = y + t + 0.07;
  const iw = w - (t + 0.07) * 2;
  const ih = h - (t + 0.07) * 2;
  if (iw > 0.12 && ih > 0.12) {
    box(ctx, raised, ix, iy, z + 0.05, iw, ih, 0.055, { cast: false, name: 'RaisedPanel' });
  }
}

function leverHandle(
  ctx: BuildCtx,
  x: number,
  y: number,
  z: number,
  dir: 1 | -1,
  metal: THREE.Material
): void {
  box(ctx, metal, x - 0.09, y - 0.52, z, 0.18, 1.05, 0.045, { cast: false, name: 'HandleBackplate' });
  cylinder(ctx, metal, x, y + 0.28, z + 0.08, 0.11, 0.11, 0.09, 16, { rotX: Math.PI / 2, cast: false, name: 'HandleRose' });
  box(ctx, metal, dir > 0 ? x : x - 0.62, y + 0.23, z + 0.14, 0.62, 0.09, 0.09, { cast: false, name: 'LeverHandle' });
  box(ctx, metal, dir > 0 ? x + 0.55 : x - 0.62, y + 0.1, z + 0.14, 0.09, 0.2, 0.09, { cast: false, name: 'LeverReturn' });
  cylinder(ctx, metal, x, y - 0.28, z + 0.05, 0.065, 0.065, 0.06, 12, { rotX: Math.PI / 2, cast: false, name: 'KeyCylinder' });
}

function pullHandle(
  ctx: BuildCtx,
  x: number,
  y: number,
  z: number,
  len: number,
  metal: THREE.Material
): void {
  cylinder(ctx, metal, x, y, z + 0.22, 0.055, 0.055, len, 14, { name: 'PullHandle' });
  for (const fy of [y + 0.18, y + len - 0.18]) {
    cylinder(ctx, metal, x, fy, z + 0.1, 0.045, 0.045, 0.24, 12, { rotX: Math.PI / 2, cast: false, name: 'PullHandleFoot' });
    cylinder(ctx, metal, x, fy, z + 0.02, 0.1, 0.1, 0.05, 14, { rotX: Math.PI / 2, cast: false, name: 'PullHandleBoss' });
  }
}

function doorHinges(
  ctx: BuildCtx,
  x: number,
  y0: number,
  h: number,
  z: number,
  metal: THREE.Material
): void {
  for (const fy of [0.14, 0.5, 0.86]) {
    box(ctx, metal, x - 0.02, y0 + h * fy - 0.19, z - 0.03, 0.16, 0.38, 0.035, {
      cast: false,
      bevel: false,
      name: 'HingeLeaf',
    });
  }
}

function glazedLeafFrame(
  ctx: BuildCtx,
  frameMat: THREE.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  opts?: { midRailY?: number; kickH?: number }
): void {
  const st = Math.min(0.34, w * 0.16);
  box(ctx, frameMat, x, y, z, st, h, 0.16, { name: 'DoorStile' });
  box(ctx, frameMat, x + w - st, y, z, st, h, 0.16, { name: 'DoorStile' });
  box(ctx, frameMat, x + st, y + h - 0.34, z, w - st * 2, 0.34, 0.16, { name: 'DoorTopRail' });
  const kick = opts?.kickH ?? 0.85;
  box(ctx, frameMat, x + st, y, z, w - st * 2, kick, 0.16, { name: 'DoorKickRail' });
  if (opts?.midRailY !== undefined) {
    box(ctx, frameMat, x + st, y + opts.midRailY, z, w - st * 2, 0.3, 0.16, { name: 'DoorMidRail' });
  }
}

export function buildDoor(ctx: BuildCtx, el: FacadeElement): void {
  const F = faceZFor(ctx, el);
  const D = ctx.depth;
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;

  if (el.kind === 'rolling-shutter' || el.kind === 'sectional-garage-door') {
    const grey = customColor(el, '#DDE3EA');
    const curtain = texturedMat(ctx, 'shutter', grey, w, h, 0.45);
    const trim = flatMat(ctx, shadeHex(grey, 0.88), 0.5, 0.45);
    const dark = flatMat(ctx, '#475569', 0.5, 0.5);
    const hoodH = Math.min(1.1, h * 0.14);
    const trackW = Math.min(0.35, w * 0.06);
    const bottomH = Math.min(0.45, h * 0.07);

    box(ctx, curtain, x0 + trackW, y0 + bottomH, F - 0.12, w - trackW * 2, h - hoodH - bottomH, 0.14, {
      bevel: false,
      name: 'ShutterCurtain',
    });
    box(ctx, trim, x0, y0 + h - hoodH, F - 0.1, w, hoodH, 0.75, { name: 'ShutterHood' });
    box(ctx, dark, x0, y0 + h - hoodH - 0.09, F + 0.55, w, 0.09, 0.1, { cast: false, name: 'ShutterHoodLip' });
    for (let sy = y0 + bottomH + 0.42; sy < y0 + h - hoodH - 0.15; sy += 0.42) {
      box(ctx, trim, x0 + trackW, sy, F + 0.02, w - trackW * 2, 0.055, 0.05, {
        cast: false,
        bevel: false,
        name: 'ShutterSlatRib',
      });
    }
    cylinder(ctx, dark, x0 + w / 2, y0 + bottomH * 0.55, F + 0.32, 0.11, 0.11, 0.08, 14, {
      rotX: Math.PI / 2,
      cast: false,
      name: 'ShutterLock',
    });
    box(ctx, trim, x0, y0, F - 0.05, trackW, h - hoodH, 0.4, { name: 'ShutterTrack' });
    box(ctx, trim, x0 + w - trackW, y0, F - 0.05, trackW, h - hoodH, 0.4, { name: 'ShutterTrack' });
    box(ctx, flatMat(ctx, shadeHex(grey, 1.06), 0.45, 0.4), x0 + trackW, y0, F - 0.02, w - trackW * 2, bottomH, 0.3, {
      name: 'ShutterBottomRail',
    });
    for (const hx of [x0 + w * 0.32, x0 + w * 0.68]) {
      box(ctx, dark, hx - 0.35, y0 + bottomH * 0.42, F + 0.3, 0.7, 0.09, 0.09, {
        cast: false,
        name: 'ShutterHandle',
      });
    }
    if (el.kind === 'sectional-garage-door') {
      for (let i = 1; i < 4; i++) {
        box(ctx, dark, x0 + trackW, y0 + (h * i) / 4, F + 0.04, w - trackW * 2, 0.07, 0.05, {
          cast: false,
          bevel: false,
        });
      }
      const nWin = Math.max(2, Math.floor(w / 2.2));
      for (let i = 0; i < nWin; i++) {
        const wx = x0 + ((i + 0.5) * w) / nWin;
        box(ctx, glassMat(ctx), wx - 0.55, y0 + h - hoodH - 1.15, F + 0.04, 1.1, 0.7, 0.05, {
          cast: false,
          bevel: false,
          name: 'GarageWindow',
        });
      }
    }
    return;
  }

  if (el.kind === 'arched-top-door' || el.kind === 'arched-double-door' || el.style === 'arched') {
    const leafCol = customColor(el, WOOD_COLOR);
    const leafMat = texturedMat(ctx, 'teak', leafCol, w, h, 0.65);
    const frameMat = flatMat(ctx, shadeHex(leafCol, 0.72), 0.6);
    const springY = y0 + Math.max(0, h - w / 2);
    if (isHoled(ctx, el)) buildSpandrel(ctx, el, archSpandrelShape(w, h), 'ArchSpandrel');
    extrudeShape(ctx, leafMat, archShape(w - 0.24, h - 0.12), x0 + 0.12, y0 + 0.04, Math.min(F, D) - 0.18, 0.14, 'ArchedLeaf');
    extrudeShape(ctx, frameMat, archRingShape(w, h, 0.32), x0, y0, F + 0.04, 0.28, 'ArchCasing');
    box(ctx, frameMat, x0 + 0.12, springY, F - 0.02, w - 0.24, 0.16, 0.1, { cast: false, name: 'ArchTransom' });
    if (el.kind === 'arched-top-door') {
      const fanShape = new THREE.Shape();
      fanShape.absarc(0, 0, w / 2 - 0.3, 0, Math.PI, false);
      fanShape.lineTo(-(w / 2 - 0.3), 0);
      extrudeShape(ctx, glassMat(ctx), fanShape, x0 + w / 2, springY + 0.16, F - 0.04, 0.06, 'FanlightGlass');
      for (const a of [0.5, 1.05, 1.57, 2.09, 2.64]) {
        barBetween(
          ctx,
          frameMat,
          x0 + w / 2,
          springY + 0.16,
          x0 + w / 2 + Math.cos(a) * (w / 2 - 0.34),
          springY + 0.16 + Math.sin(a) * (w / 2 - 0.34),
          F + 0.04,
          0.08,
          0.06,
          'FanMuntin'
        );
      }
    }
    const leaves = el.kind === 'arched-double-door' ? 2 : 1;
    for (let i = 0; i < leaves; i++) {
      const lx = x0 + 0.34 + (i * (w - 0.68)) / leaves;
      const lw = (w - 0.68) / leaves - 0.16;
      raisedPanel(ctx, leafCol, lx, y0 + h * 0.42, F - 0.02, lw, Math.max(0.5, springY - y0 - h * 0.42 - 0.34));
      raisedPanel(ctx, leafCol, lx, y0 + 0.42, F - 0.02, lw, h * 0.26);
    }
    if (leaves === 2) {
      box(ctx, frameMat, x0 + w / 2 - 0.07, y0 + 0.06, F - 0.04, 0.14, springY - y0 - 0.06, 0.16, {
        name: 'MeetingStile',
      });
    }
    const brass = flatMat(ctx, BRASS_COLOR, 0.32, 0.88);
    if (leaves === 2) {
      pullHandle(ctx, x0 + w / 2 - 0.34, y0 + h * 0.34, F + 0.02, h * 0.3, brass);
      pullHandle(ctx, x0 + w / 2 + 0.34, y0 + h * 0.34, F + 0.02, h * 0.3, brass);
    } else {
      leverHandle(ctx, x0 + w - 0.62, y0 + 3.05, F + 0.04, -1, brass);
    }
    doorHinges(ctx, x0 + 0.3, y0, springY - y0, F + 0.02, brass);
    if (leaves === 2) doorHinges(ctx, x0 + w - 0.3, y0, springY - y0, F + 0.02, brass);
    return;
  }

  if (el.kind === 'bi-fold-door') {
    const leafCol = customColor(el, WOOD_COLOR);
    const leafMat = texturedMat(ctx, 'teak', leafCol, w, h, 0.65);
    const frameMat = flatMat(ctx, shadeHex(leafCol, 0.72), 0.6);
    if (!isHoled(ctx, el)) {
      box(ctx, flatMat(ctx, '#5A6B7D', 0.95), x0, y0, F - 0.3, w, h, 0.08, { cast: false, bevel: false, name: 'Reveal' });
    }
    box(ctx, frameMat, x0, y0 + h - 0.3, F + 0.04, w, 0.3, 0.3, { name: 'TrackRail' });
    const leaves = Math.max(2, el.divisions ?? 3);
    const leafW = w / leaves;
    for (let i = 0; i < leaves; i++) {
      const leaf = box(ctx, leafMat, 0, 0, 0, leafW - 0.1, h - 0.5, 0.12, { name: 'BiFoldLeaf' });
      const fold = i % 2 === 0 ? 0.14 : -0.14;
      leaf.position.set(x0 + leafW * (i + 0.5), y0 + h / 2 - 0.12, F - 0.05 + Math.abs(fold) * 0.32);
      leaf.rotation.y = fold;
      raisedPanel(ctx, leafCol, x0 + leafW * i + 0.24, y0 + h * 0.52, F + 0.1, leafW - 0.48, h * 0.34);
      raisedPanel(ctx, leafCol, x0 + leafW * i + 0.24, y0 + 0.5, F + 0.1, leafW - 0.48, h * 0.34);
      if (i > 0) doorHinges(ctx, x0 + leafW * i, y0 + 0.25, h - 0.8, F + 0.14, flatMat(ctx, BRASS_COLOR, 0.32, 0.88));
    }
    box(ctx, flatMat(ctx, BRASS_COLOR, 0.35, 0.85), x0 + w - 0.55, y0 + 3, F + 0.42, 0.09, 0.9, 0.09, {
      cast: false,
      name: 'PullHandle',
    });
    return;
  }

  if (el.kind === 'pocket-sliding-door') {
    const leafCol = customColor(el, WOOD_COLOR);
    const leafMat = texturedMat(ctx, 'teak', leafCol, w, h, 0.65);
    const frameMat = flatMat(ctx, shadeHex(leafCol, 0.72), 0.6);
    if (!isHoled(ctx, el)) {
      box(ctx, flatMat(ctx, '#5A6B7D', 0.95), x0, y0, F - 0.3, w, h, 0.08, {
        cast: false,
        bevel: false,
        name: 'PocketReveal',
      });
    }
    box(ctx, frameMat, x0, y0 + h - 0.26, F + 0.06, w, 0.26, 0.3, { name: 'SlidingTrack' });
    for (const rx of [x0 + w * 0.3, x0 + w * 0.72]) {
      cylinder(ctx, flatMat(ctx, METAL_COLOR, 0.4, 0.7), rx, y0 + h - 0.42, F + 0.2, 0.16, 0.16, 0.1, 14, {
        rotX: Math.PI / 2,
        cast: false,
        name: 'RollerCarriage',
      });
    }
    box(ctx, leafMat, x0 + 0.3, y0 + 0.08, F - 0.1, w - 0.6, h - 0.44, 0.17, { name: 'PocketLeaf' });
    raisedPanel(ctx, leafCol, x0 + 0.58, y0 + h * 0.54, F + 0.08, w - 1.16, h * 0.3);
    raisedPanel(ctx, leafCol, x0 + 0.58, y0 + 0.5, F + 0.08, w - 1.16, h * 0.32);
    box(ctx, frameMat, x0, y0, F + 0.02, 0.3, h, 0.26, { name: 'PocketJamb' });
    box(ctx, frameMat, x0 + w - 0.3, y0, F + 0.02, 0.3, h, 0.26, { name: 'PocketJamb' });
    box(ctx, flatMat(ctx, shadeHex(leafCol, 0.5), 0.7), x0 + 0.34, y0 + 0.2, F + 0.1, 0.07, h - 0.7, 0.05, {
      cast: false,
      bevel: false,
      name: 'PocketGroove',
    });
    box(ctx, flatMat(ctx, BRASS_COLOR, 0.35, 0.85), x0 + w * 0.52, y0 + 3, F + 0.08, 0.3, 0.55, 0.06, {
      cast: false,
      name: 'PocketPull',
    });
    return;
  }

  if (el.kind === 'door-with-sidelights' || el.kind === 'double-foyer-entrance') {
    const leafCol = customColor(el, el.kind === 'double-foyer-entrance' ? '#5E3E29' : WOOD_COLOR);
    const leafMat = texturedMat(ctx, 'teak', leafCol, w, h, 0.55);
    const frameMat = flatMat(ctx, shadeHex(leafCol, 0.72), 0.55);
    const brass = flatMat(ctx, BRASS_COLOR, 0.32, 0.88);
    const holedSL = isHoled(ctx, el);
    const leafZSL = holedSL ? D - 0.55 : F + 0.16;

    box(ctx, frameMat, x0, y0, F + 0.04, 0.3, h, 0.3, { name: 'Frame' });
    box(ctx, frameMat, x0 + w - 0.3, y0, F + 0.04, 0.3, h, 0.3, { name: 'Frame' });
    box(ctx, frameMat, x0, y0 + h - 0.3, F + 0.04, w, 0.3, 0.3, { name: 'Frame' });

    const transomH = el.kind === 'double-foyer-entrance' ? h * 0.16 : 0;
    const doorTop = y0 + h - 0.3 - transomH;
    if (transomH > 0) {
      box(ctx, glassMat(ctx), x0 + 0.3, doorTop + 0.14, leafZSL + 0.08, w - 0.6, transomH - 0.14, 0.06, {
        cast: false,
        bevel: false,
        name: 'TransomGlass',
      });
      box(ctx, frameMat, x0 + 0.3, doorTop, F + 0.04, w - 0.6, 0.16, 0.28, { name: 'TransomRail' });
      for (let i = 1; i < 4; i++) {
        box(ctx, frameMat, x0 + (w * i) / 4 - 0.05, doorTop + 0.14, leafZSL + 0.14, 0.1, transomH - 0.14, 0.06, {
          cast: false,
          name: 'TransomMuntin',
        });
      }
    }

    const sideW = Math.min(w * 0.22, 1.6);
    const jamb = 0.22;
    const centerX = x0 + 0.3 + sideW + jamb;
    const centerW = w - 0.6 - (sideW + jamb) * 2;
    const doorH = doorTop - y0 - 0.1;

    for (const sx of [x0 + 0.3, x0 + w - 0.3 - sideW]) {
      box(ctx, glassMat(ctx), sx, y0 + 0.14, leafZSL + 0.08, sideW, doorH - 0.14, 0.06, {
        cast: false,
        bevel: false,
        name: 'SidelightGlass',
      });
      for (let i = 1; i < 3; i++) {
        box(ctx, frameMat, sx, y0 + (doorH * i) / 3, leafZSL + 0.14, sideW, 0.1, 0.06, {
          cast: false,
          name: 'SidelightRail',
        });
      }
      box(ctx, frameMat, sx === x0 + 0.3 ? sx + sideW : sx - jamb, y0, F + 0.04, jamb, doorH + 0.1, 0.28, {
        name: 'SidelightJamb',
      });
    }

    const leavesSL = el.kind === 'double-foyer-entrance' ? 2 : 1;
    const leafW = centerW / leavesSL;
    for (let i = 0; i < leavesSL; i++) {
      const lx = centerX + i * leafW;
      box(ctx, leafMat, lx + 0.04, y0 + 0.1, leafZSL, leafW - 0.08, doorH - 0.1, 0.17, { name: 'Leaf' });
      raisedPanel(ctx, leafCol, lx + 0.3, y0 + doorH * 0.54, leafZSL + 0.18, leafW - 0.6, doorH * 0.34);
      raisedPanel(ctx, leafCol, lx + 0.3, y0 + 0.5, leafZSL + 0.18, leafW - 0.6, doorH * 0.34);
    }
    if (leavesSL === 2) {
      pullHandle(ctx, centerX + centerW / 2 - 0.34, y0 + doorH * 0.32, leafZSL + 0.2, doorH * 0.3, brass);
      pullHandle(ctx, centerX + centerW / 2 + 0.34, y0 + doorH * 0.32, leafZSL + 0.2, doorH * 0.3, brass);
      doorHinges(ctx, centerX + 0.1, y0 + 0.1, doorH - 0.2, leafZSL + 0.2, brass);
      doorHinges(ctx, centerX + centerW - 0.1, y0 + 0.1, doorH - 0.2, leafZSL + 0.2, brass);
    } else {
      leverHandle(ctx, centerX + centerW - 0.55, y0 + 3.05, leafZSL + 0.2, -1, brass);
      doorHinges(ctx, centerX + 0.1, y0 + 0.1, doorH - 0.2, leafZSL + 0.2, brass);
    }
    box(ctx, flatMat(ctx, STONE_SILL_COLOR, 0.7), x0, y0, F - 0.05, w, 0.14, 0.55, { name: 'Threshold' });
    if (y0 < 3) {
      const stepMat = flatMat(ctx, STONE_SILL_COLOR, 0.8);
      box(ctx, stepMat, x0, -0.5, D, w, 0.5, 1.4, { cast: false, name: 'Step' });
      box(ctx, stepMat, x0, 0, D, w, 0.5, 0.9, { name: 'Step' });
    }
    return;
  }

  if (el.kind === 'steel-security-door') {
    const steelCol = customColor(el, '#3F4756');
    const steel = flatMat(ctx, steelCol, 0.42, 0.72);
    const holedSS = isHoled(ctx, el);
    const leafZSS = holedSS ? D - 0.5 : F + 0.16;

    box(ctx, steel, x0, y0, F + 0.04, 0.3, h, 0.3, { name: 'Frame' });
    box(ctx, steel, x0 + w - 0.3, y0, F + 0.04, 0.3, h, 0.3, { name: 'Frame' });
    box(ctx, steel, x0, y0 + h - 0.3, F + 0.04, w, 0.3, 0.3, { name: 'Frame' });
    box(ctx, steel, x0 + 0.34, y0 + 0.1, leafZSS, 0.24, h - 0.5, 0.14, { name: 'DoorStile' });
    box(ctx, steel, x0 + w - 0.58, y0 + 0.1, leafZSS, 0.24, h - 0.5, 0.14, { name: 'DoorStile' });
    box(ctx, steel, x0 + 0.34, y0 + h - 0.62, leafZSS, w - 0.68, 0.24, 0.14, { name: 'DoorTopRail' });
    box(ctx, steel, x0 + 0.34, y0 + h * 0.44, leafZSS, w - 0.68, 0.3, 0.14, { name: 'DoorMidRail' });
    perforatedPanel(ctx, x0 + 0.58, y0 + h * 0.48, leafZSS + 0.02, w - 1.16, h * 0.44, 'mesh', '#C7CED8', '#C7CED8', 0.1);
    perforatedPanel(ctx, x0 + 0.58, y0 + h * 0.2, leafZSS + 0.02, w - 1.16, h * 0.2, 'mesh', '#C7CED8', '#C7CED8', 0.1);
    box(ctx, flatMat(ctx, shadeHex(steelCol, 1.18), 0.45, 0.65), x0 + 0.4, y0 + 0.12, leafZSS + 0.02, w - 0.8, h * 0.14, 0.08, {
      name: 'KickPlate',
    });
    leverHandle(ctx, x0 + w - 0.72, y0 + 3.05, leafZSS + 0.16, -1, flatMat(ctx, BRASS_COLOR, 0.32, 0.88));
    doorHinges(ctx, x0 + 0.42, y0 + 0.1, h - 0.6, leafZSS + 0.16, steel);
    box(ctx, flatMat(ctx, STONE_SILL_COLOR, 0.7), x0, y0, F - 0.05, w, 0.14, 0.55, { name: 'Threshold' });
    return;
  }

  // Remaining glazed & timber doors (slider, French, pivot, teak, flush, Dutch, louvered, 6-panel, vision-slit)
  const isGlass =
    el.kind === 'glass-panel-door' ||
    el.kind === 'french-door' ||
    el.kind === 'balcony-glass-slider' ||
    el.kind === 'glass-pivot-door' ||
    el.style === 'glass-slider';
  const leafColor = customColor(el, WOOD_COLOR);
  const leaf = isGlass ? glassMat(ctx) : texturedMat(ctx, 'vwood', leafColor, w, h, 0.65);
  const frame = flatMat(ctx, shadeHex(leafColor, 0.72), 0.55);
  const holed = isHoled(ctx, el);
  const leafZ = holed ? D - 0.55 : F + 0.16;

  if (isGlass && fenestraOn(ctx) && !hasCurtainOverlay(ctx, el)) {
    addFenestra(ctx, el, x0 + 0.3, y0 + 0.1, leafZ + 0.09, w - 0.6, h - 0.42, el.curtainStyle ?? 'sheer-drapes');
  } else {
    if (isGlass) {
      const folds = Math.max(6, Math.round(w / 0.45));
      for (let i = 0; i < folds; i++) {
        box(
          ctx,
          flatMat(ctx, i % 2 ? '#DDD3BE' : '#EFE7D6', 0.95),
          x0 + 0.36 + ((w - 0.72) * i) / folds,
          y0 + 0.16,
          leafZ - 0.22,
          ((w - 0.72) / folds) * 0.9,
          h - 0.6,
          0.04,
          { cast: false, bevel: false, name: 'SliderCurtain' }
        );
      }
    }
    box(ctx, leaf, x0 + 0.3, y0 + 0.1, leafZ, w - 0.6, h - 0.42, 0.17, {
      bevel: !isGlass,
      cast: !isGlass,
      name: 'Leaf',
    });
  }

  const fw = 0.3;
  box(ctx, frame, x0, y0 + h - fw, F + 0.04, w, fw, 0.3, { name: 'Frame' });
  box(ctx, frame, x0, y0, F + 0.04, fw, h, 0.3, { name: 'Frame' });
  box(ctx, frame, x0 + w - fw, y0, F + 0.04, fw, h, 0.3, { name: 'Frame' });

  if (holed) {
    const jambMat = flatMat(ctx, shadeHex(leafColor, 0.8), 0.65);
    const jDepth = Math.max(0.1, F - leafZ);
    box(ctx, jambMat, x0 + 0.3, y0, leafZ, 0.08, h - 0.3, jDepth, { cast: false, bevel: false, name: 'JambReturn' });
    box(ctx, jambMat, x0 + w - 0.38, y0, leafZ, 0.08, h - 0.3, jDepth, { cast: false, bevel: false, name: 'JambReturn' });
    box(ctx, jambMat, x0 + 0.3, y0 + h - 0.38, leafZ, w - 0.6, 0.08, jDepth, { cast: false, bevel: false, name: 'HeadReturn' });
  }
  box(ctx, flatMat(ctx, STONE_SILL_COLOR, 0.7), x0, y0, F - 0.05, w, 0.14, 0.55, { name: 'Threshold' });

  if (el.kind === 'louvered-door') {
    const slatMat = flatMat(ctx, shadeHex(leafColor, 0.85), 0.65);
    for (let sy = y0 + 0.55; sy < y0 + h - 0.45; sy += 0.42) {
      if (Math.abs(sy - (y0 + h * 0.46)) < 0.3) continue;
      const slat = box(ctx, slatMat, x0 + 0.32, sy, leafZ + 0.16, w - 0.64, 0.07, 0.3, {
        cast: false,
        bevel: false,
        name: 'DoorLouver',
      });
      slat.rotation.x = -0.6;
    }
    box(ctx, frame, x0 + 0.14, y0 + h * 0.44, leafZ + 0.14, w - 0.28, 0.34, 0.1, { cast: false, name: 'LockRail' });
  } else if (el.kind === 'dutch-door') {
    const midY = y0 + h * 0.52;
    box(ctx, glassMat(ctx), x0 + 0.34, midY + 0.34, leafZ + 0.16, w - 0.68, h - (midY - y0) - 0.72, 0.06, {
      cast: false,
      bevel: false,
      name: 'DutchGlass',
    });
    box(ctx, frame, x0 + w / 2 - 0.05, midY + 0.3, leafZ + 0.2, 0.1, h - (midY - y0) - 0.64, 0.06, {
      cast: false,
      name: 'DutchMuntin',
    });
    box(ctx, frame, x0 + 0.3, midY + (h - (midY - y0)) / 2, leafZ + 0.2, w - 0.6, 0.1, 0.06, {
      cast: false,
      name: 'DutchMuntin',
    });
    box(ctx, frame, x0 + 0.1, midY, leafZ + 0.12, w - 0.2, 0.3, 0.16, { name: 'DutchMidRail' });
    raisedPanel(ctx, leafColor, x0 + 0.5, y0 + 0.5, leafZ + 0.18, w - 1.0, midY - y0 - 1.05);
  } else if (el.kind === 'flush-grooved-door') {
    const groove = flatMat(ctx, shadeHex(leafColor, 0.55), 0.7);
    for (let i = 1; i <= 4; i++) {
      box(ctx, groove, x0 + 0.24, y0 + (h * i) / 5, leafZ + 0.15, w - 0.48, 0.07, 0.05, {
        cast: false,
        bevel: false,
        name: 'Groove',
      });
    }
    box(ctx, flatMat(ctx, BRASS_COLOR, 0.35, 0.85), x0 + w - 0.55, y0 + h * 0.36, leafZ + 0.24, 0.09, h * 0.3, 0.09, {
      cast: false,
      name: 'PullHandle',
    });
  } else if (el.kind === 'six-panel-door') {
    const rows: [number, number][] = [
      [0.72, 0.2],
      [0.36, 0.3],
      [0.08, 0.2],
    ];
    for (const [ry, rh] of rows) {
      for (const cx of [0.14, 0.54]) {
        raisedPanel(ctx, leafColor, x0 + w * cx, y0 + h * ry, leafZ + 0.18, w * 0.32, h * rh);
      }
    }
  } else if (el.kind === 'vision-slit-door') {
    box(ctx, glassMat(ctx), x0 + w * 0.62, y0 + h * 0.18, leafZ + 0.16, w * 0.16, h * 0.64, 0.06, {
      cast: false,
      bevel: false,
      name: 'VisionSlit',
    });
    box(ctx, frame, x0 + w * 0.62 - 0.07, y0 + h * 0.18 - 0.07, leafZ + 0.14, w * 0.16 + 0.14, 0.07, 0.05, { cast: false });
    box(ctx, frame, x0 + w * 0.62 - 0.07, y0 + h * 0.82, leafZ + 0.14, w * 0.16 + 0.14, 0.07, 0.05, { cast: false });
    box(ctx, flatMat(ctx, BRASS_COLOR, 0.35, 0.85), x0 + w * 0.86, y0 + h * 0.36, leafZ + 0.24, 0.09, h * 0.28, 0.09, {
      cast: false,
      name: 'PullHandle',
    });
  } else if (el.kind === 'royal-teak-door' || el.kind === 'carved-teak-door') {
    const arch = flatMat(ctx, shadeHex(leafColor, 0.78), 0.6);
    box(ctx, arch, x0, y0, F + 0.06, 0.34, h, 0.36, { name: 'Architrave' });
    box(ctx, arch, x0 + w - 0.34, y0, F + 0.06, 0.34, h, 0.36, { name: 'Architrave' });
    box(ctx, arch, x0, y0 + h - 0.34, F + 0.06, w, 0.34, 0.36, { name: 'Architrave' });
    box(ctx, flatMat(ctx, shadeHex(leafColor, 0.62), 0.6), x0 + 0.34, y0, F + 0.1, 0.12, h - 0.34, 0.3, {
      cast: false,
      name: 'ArchitraveStep',
    });
    box(ctx, flatMat(ctx, shadeHex(leafColor, 0.62), 0.6), x0 + w - 0.46, y0, F + 0.1, 0.12, h - 0.34, 0.3, {
      cast: false,
      name: 'ArchitraveStep',
    });
    raisedPanel(ctx, leafColor, x0 + 0.62, y0 + h * 0.56, leafZ + 0.18, w - 1.24, h * 0.32);
    raisedPanel(ctx, leafColor, x0 + 0.62, y0 + 0.5, leafZ + 0.18, w - 1.24, h * 0.3);
    const diamond = new THREE.Shape();
    const dw = Math.min(w * 0.3, 1.1);
    diamond.moveTo(0, dw);
    diamond.lineTo(dw * 0.72, 0);
    diamond.lineTo(0, -dw);
    diamond.lineTo(-dw * 0.72, 0);
    diamond.closePath();
    extrudeShape(ctx, flatMat(ctx, BRASS_COLOR, 0.4, 0.7), diamond, x0 + w / 2, y0 + h * 0.74, leafZ + 0.22, 0.07, 'Medallion');
    pullHandle(ctx, x0 + w - 0.72, y0 + h * 0.3, leafZ + 0.2, h * 0.34, flatMat(ctx, BRASS_COLOR, 0.32, 0.88));
  } else if (el.kind === 'glass-panel-door') {
    glazedLeafFrame(ctx, frame, x0 + 0.3, y0 + 0.1, leafZ + 0.02, w - 0.6, h - 0.42, {
      midRailY: h * 0.32,
      kickH: h * 0.32,
    });
    raisedPanel(ctx, leafColor, x0 + 0.72, y0 + 0.42, leafZ + 0.2, w - 1.44, h * 0.2);
  } else if (el.kind === 'french-door') {
    const leafW = (w - 0.6) / 2;
    glazedLeafFrame(ctx, frame, x0 + 0.3, y0 + 0.1, leafZ + 0.02, leafW, h - 0.42, { kickH: 0.85 });
    glazedLeafFrame(ctx, frame, x0 + 0.3 + leafW, y0 + 0.1, leafZ + 0.02, leafW, h - 0.42, { kickH: 0.85 });
    for (let ty = y0 + h * 0.28; ty < y0 + h - 0.55; ty += h * 0.22) {
      box(ctx, frame, x0 + 0.62, ty, leafZ + 0.2, w - 1.24, 0.09, 0.06, { cast: false, name: 'FrenchMuntin' });
    }
    box(ctx, frame, x0 + w / 2 - 0.09, y0 + 0.1, leafZ + 0.16, 0.18, h - 0.42, 0.1, {
      cast: false,
      name: 'MeetingStile',
    });
  } else if (el.kind === 'balcony-glass-slider' || el.style === 'glass-slider') {
    const divisions = el.divisions ?? getDefaultDivisions(el.kind, el.style) ?? 3;
    for (let i = 1; i < divisions; i++) {
      const mx = x0 + (w * i) / divisions;
      box(ctx, frame, mx - 0.07, y0 + 0.36, leafZ + 0.2 + (i % 2) * 0.09, 0.14, h - 0.72, 0.08, {
        cast: false,
        name: 'SliderStile',
      });
    }
  } else if (el.kind === 'pivot-door' || el.kind === 'glass-pivot-door' || el.style === 'pivot') {
    const pivotX = x0 + w * 0.22;
    const pin = flatMat(ctx, METAL_COLOR, 0.4, 0.7);
    for (const py of [y0 + 0.18, y0 + h - 0.42]) {
      cylinder(ctx, pin, pivotX, py, leafZ + 0.22, 0.17, 0.17, 0.12, 16, {
        rotX: Math.PI / 2,
        cast: false,
        name: 'PivotPin',
      });
    }
    box(ctx, flatMat(ctx, shadeHex(leafColor, 0.6), 0.7), pivotX - 0.035, y0 + 0.3, leafZ + 0.16, 0.07, h - 0.6, 0.05, {
      cast: false,
      bevel: false,
      name: 'PivotGroove',
    });
    if (el.kind === 'glass-pivot-door') {
      glazedLeafFrame(ctx, frame, x0 + 0.3, y0 + 0.1, leafZ + 0.02, w - 0.6, h - 0.42, { kickH: 0.7 });
    } else {
      raisedPanel(ctx, leafColor, pivotX + 0.45, y0 + h * 0.54, leafZ + 0.18, w - (pivotX - x0) - 1.15, h * 0.34);
      raisedPanel(ctx, leafColor, pivotX + 0.45, y0 + 0.5, leafZ + 0.18, w - (pivotX - x0) - 1.15, h * 0.34);
    }
    box(ctx, flatMat(ctx, BRASS_COLOR, 0.35, 0.85), x0 + w - 0.55, y0 + h * 0.32, leafZ + 0.26, 0.09, h * 0.36, 0.09, {
      cast: false,
      name: 'PullHandle',
    });
  } else if (!isGlass) {
    const divisions = el.divisions ?? getDefaultDivisions(el.kind, el.style) ?? 1;
    const pw = (w - 0.6) / Math.max(1, divisions);
    for (let i = 0; i < divisions; i++) {
      const lx = x0 + 0.3 + i * pw;
      raisedPanel(ctx, leafColor, lx + 0.3, y0 + h * 0.52, leafZ + 0.18, pw - 0.6, h * 0.36);
      raisedPanel(ctx, leafColor, lx + 0.3, y0 + 0.5, leafZ + 0.18, pw - 0.6, h * 0.32);
      if (i > 0) {
        box(ctx, frame, lx - 0.07, y0 + 0.1, leafZ + 0.14, 0.14, h - 0.42, 0.08, {
          cast: false,
          name: 'MeetingStile',
        });
      }
    }
  } else {
    const mullion = flatMat(ctx, MULLION_COLOR, 0.5, 0.4);
    const divisions = el.divisions ?? 2;
    for (let i = 1; i < divisions; i++) {
      const mx = x0 + (w * i) / divisions;
      box(ctx, mullion, mx - 0.06, y0 + 0.1, leafZ + 0.18, 0.12, h - 0.2, 0.07, {
        cast: false,
        name: 'Mullion',
      });
    }
  }

  const brass = flatMat(ctx, BRASS_COLOR, 0.32, 0.88);
  const divisions = el.divisions ?? getDefaultDivisions(el.kind, el.style) ?? 1;
  const hasOwnPull =
    el.kind === 'flush-grooved-door' ||
    el.kind === 'vision-slit-door' ||
    el.kind === 'royal-teak-door' ||
    el.kind === 'carved-teak-door' ||
    el.kind === 'pivot-door' ||
    el.kind === 'glass-pivot-door' ||
    el.style === 'pivot';

  if (!hasOwnPull) {
    if (divisions >= 2 && el.kind !== 'balcony-glass-slider' && el.style !== 'glass-slider') {
      leverHandle(ctx, x0 + w / 2 - 0.42, y0 + 3.05, leafZ + 0.2, -1, brass);
      leverHandle(ctx, x0 + w / 2 + 0.42, y0 + 3.05, leafZ + 0.2, 1, brass);
    } else if (el.kind === 'balcony-glass-slider' || el.style === 'glass-slider') {
      box(ctx, brass, x0 + w / 2 - 0.08, y0 + 2.7, leafZ + 0.3, 0.16, 0.85, 0.07, {
        cast: false,
        name: 'SliderPull',
      });
    } else {
      leverHandle(ctx, x0 + w - 0.72, y0 + 3.05, leafZ + 0.2, -1, brass);
    }
  }

  const hinged =
    el.kind !== 'balcony-glass-slider' &&
    el.style !== 'glass-slider' &&
    el.kind !== 'pivot-door' &&
    el.kind !== 'glass-pivot-door' &&
    el.style !== 'pivot';
  if (hinged) {
    doorHinges(ctx, x0 + 0.38, y0 + 0.1, h - 0.55, leafZ + 0.2, brass);
    if (divisions >= 2) doorHinges(ctx, x0 + w - 0.38, y0 + 0.1, h - 0.55, leafZ + 0.2, brass);
  }

  if (y0 < 3 || el.kind === 'door-with-steps') {
    const stepMat = flatMat(ctx, STONE_SILL_COLOR, 0.8);
    box(ctx, stepMat, x0, -0.5, D, w, 0.5, 1.4, { cast: false, name: 'Step' });
    box(ctx, stepMat, x0, 0, D, w, 0.5, 0.9, { name: 'Step' });
  }
}

// ---------------------------------------------------------------------------
// 5. Balconies (21 kinds — beveled slabs, railings & variant dressings)
// ---------------------------------------------------------------------------

export function buildBalcony(ctx: BuildCtx, el: FacadeElement): void {
  const D = faceZFor(ctx, el);
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const isJuliet = el.kind === 'juliet-balcony';
  const isRecessed = el.kind === 'recessed-balcony';
  const depth =
    el.projectionInches !== undefined
      ? Math.max(0.2, el.projectionInches / 12)
      : isJuliet
        ? 0.9
        : isRecessed
          ? 0.15
          : 3;

  const wallColor = floorColorAt(ctx, y0 + 0.5);
  const slabMat = flatMat(ctx, SLAB_COLOR, 0.6);
  const frontWallMat = wallMat(
    ctx,
    wallColor === '#FFFFFF' ? '#EFE7D8' : wallColor,
    floorFinishAt(ctx, y0 + 0.5),
    w,
    1,
    floorMaterialAt(ctx, y0 + 0.5)
  );
  const metal = flatMat(ctx, METAL_COLOR, 0.4, 0.7);
  const glass = railingGlassMat(ctx);
  const railing =
    el.kind === 'terrace-balcony'
      ? 'parapet-wall'
      : el.kind === 'jaali-front-balcony'
        ? 'jaali'
        : (el.railingStyle ?? 'glass');
  const railTop = Math.min(y0 + 3.5, y0 + h - 0.4);
  const frontZ = isRecessed ? D - 2.4 : D + depth;
  const frontW =
    el.kind === 'privacy-screen-balcony'
      ? w * 0.7
      : el.kind === 'ac-ledge-balcony'
        ? w * 0.68
        : w;
  const suppressStraightFront = el.kind === 'curved-balcony' || el.kind === 'bay-balcony';

  if (!isRecessed && !isJuliet) {
    box(ctx, slabMat, x0, y0, D, w, 0.5, depth, { name: 'Slab' });
    box(ctx, flatMat(ctx, shadeHex(SLAB_COLOR, 0.88), 0.65), x0, y0, D + depth - 0.35, w, 0.5, 0.35, {
      name: 'SlabFascia',
    });
    cylinder(ctx, flatMat(ctx, '#E8E4DA', 0.6), x0 + w - 0.45, y0 - 0.55, D + depth - 0.28, 0.09, 0.09, 0.6, 10, {
      cast: false,
      name: 'RainSpout',
    });
  }

  const railBase = y0 + 0.5;
  if (railing === 'parapet-wall') {
    box(ctx, frontWallMat, x0, railBase, frontZ - 0.4, w, railTop - railBase, 0.4, { name: 'FrontWall' });
    box(ctx, slabMat, x0 - 0.05, railTop, frontZ - 0.5, w + 0.1, 0.22, 0.6, { name: 'Coping' });
  } else if (railing === 'ss') {
    box(ctx, frontWallMat, x0, railBase, frontZ - 0.4, frontW, 1, 0.4, { name: 'FrontWall' });
    const ssMat = flatMat(ctx, '#B9C2CC', 0.32, 0.85);
    for (let px = x0; px <= x0 + frontW + 0.01; px += 3.4) {
      const cx = Math.min(px, x0 + frontW);
      cylinder(ctx, ssMat, cx, railBase + 1, frontZ - 0.2, 0.09, 0.09, railTop - railBase - 1, 12, {
        name: 'SsPost',
      });
    }
    for (let i = 1; i <= 4; i++) {
      const ry = railBase + 1 + ((railTop - railBase - 1) * i) / 4.6;
      const pipe = cylinder(ctx, ssMat, x0 + frontW / 2, ry - 0.05, frontZ - 0.2, 0.055, 0.055, frontW - 0.1, 10, {
        rotZ: Math.PI / 2,
        cast: false,
        name: 'SsPipe',
      });
      pipe.rotation.z = Math.PI / 2;
    }
    box(ctx, ssMat, x0, railTop - 0.12, frontZ - 0.28, frontW, 0.12, 0.16, { name: 'Handrail' });
  } else if (railing === 'ms-steel') {
    box(ctx, frontWallMat, x0, railBase, frontZ - 0.4, w, 1, 0.4, { name: 'FrontWall' });
    for (let bx = x0 + 0.3; bx < x0 + w - 0.15; bx += 0.55) {
      box(ctx, metal, bx, railBase + 1, frontZ - 0.28, 0.09, railTop - railBase - 1.15, 0.09, {
        cast: false,
        bevel: false,
        name: 'Bar',
      });
    }
    box(ctx, metal, x0, railTop - 0.28, frontZ - 0.32, w, 0.14, 0.14, { name: 'Handrail' });
    box(ctx, metal, x0, railBase + 1.7, frontZ - 0.3, w, 0.1, 0.1, { name: 'MidRail' });
  } else if (railing === 'jaali') {
    const bays = Math.max(3, Math.min(5, Math.round(w / 3)));
    for (let b = 0; b < bays; b++) {
      const bx = x0 + (w * b) / bays;
      perforatedPanel(
        ctx,
        bx + 0.12,
        railBase + 0.1,
        frontZ - 0.3,
        w / bays - 0.24,
        railTop - railBase - 0.24,
        'diamond',
        customColor(el, '#EDEDEA'),
        customColor(el, '#EDEDEA'),
        0.22
      );
      box(ctx, metal, bx, railBase, frontZ - 0.32, 0.16, railTop - railBase, 0.26, { name: 'JaaliBayPost' });
    }
    box(ctx, metal, x0 + w - 0.16, railBase, frontZ - 0.32, 0.16, railTop - railBase, 0.26, { name: 'JaaliBayPost' });
    box(ctx, metal, x0, railTop - 0.12, frontZ - 0.28, w, 0.14, 0.24, { name: 'Handrail' });
    box(ctx, metal, x0, railBase, frontZ - 0.28, w, 0.12, 0.24, { name: 'BottomRail' });
  } else if (isJuliet) {
    box(ctx, slabMat, x0 - 0.05, y0 + 0.1, D, w + 0.1, 0.28, 0.62, { name: 'JulietSill' });
    box(ctx, glass, x0 + 0.12, y0 + 0.42, D + 0.42, w - 0.24, railTop - y0 - 0.55, 0.06, {
      cast: false,
      bevel: false,
      name: 'JulietGlassGuard',
    });
    for (let bx = x0 + 0.35; bx < x0 + w - 0.2; bx += 0.52) {
      box(ctx, metal, bx, y0 + 0.42, D + 0.52, 0.07, railTop - y0 - 0.6, 0.07, {
        cast: false,
        bevel: false,
        name: 'JulietPicket',
      });
    }
    box(ctx, metal, x0, railTop - 0.12, D + 0.38, w, 0.1, 0.16, { name: 'Handrail' });
  } else if (el.kind === 'cantilever-balcony') {
    box(ctx, glass, x0 + 0.12, railBase + 0.18, frontZ - 0.14, w - 0.24, railTop - railBase - 0.3, 0.07, {
      cast: false,
      bevel: false,
      name: 'FramelessGlass',
    });
    const spigotMat = flatMat(ctx, '#B9C2CC', 0.3, 0.85);
    for (let px = x0 + 0.8; px < x0 + w - 0.4; px += 2.2) {
      box(ctx, spigotMat, px - 0.16, railBase, frontZ - 0.3, 0.32, 0.5, 0.34, { name: 'GlassSpigot' });
    }
    box(ctx, spigotMat, x0, railTop - 0.1, frontZ - 0.18, w, 0.09, 0.12, { name: 'Handrail' });
    box(ctx, glass, x0 + 0.04, railBase + 0.18, D + 0.1, 0.07, railTop - railBase - 0.3, depth - 0.25, {
      cast: false,
      bevel: false,
      name: 'GlassSidePanel',
    });
    box(ctx, glass, x0 + w - 0.11, railBase + 0.18, D + 0.1, 0.07, railTop - railBase - 0.3, depth - 0.25, {
      cast: false,
      bevel: false,
      name: 'GlassSidePanel',
    });
  } else if (!suppressStraightFront) {
    box(ctx, frontWallMat, x0, railBase, frontZ - 0.4, frontW, 1, 0.4, { name: 'FrontWall' });
    box(ctx, slabMat, x0 - 0.04, railBase + 1, frontZ - 0.46, frontW + 0.08, 0.12, 0.52, { name: 'FrontWallCoping' });
    box(ctx, glass, x0 + 0.12, railBase + 1.12, frontZ - 0.14, frontW - 0.24, railTop - railBase - 1.22, 0.07, {
      cast: false,
      bevel: false,
      name: 'GlassRailing',
    });
    box(ctx, metal, x0 + 0.08, railBase + 1.1, frontZ - 0.2, frontW - 0.16, 0.12, 0.18, {
      cast: false,
      name: 'GlassBottomChannel',
    });
    for (let px = x0; px <= x0 + frontW + 0.01; px += 3.2) {
      box(ctx, metal, Math.min(px, x0 + frontW) - 0.04, railBase + 1.12, frontZ - 0.16, 0.08, railTop - railBase - 1.17, 0.08, {
        name: 'Post',
      });
    }
    box(ctx, metal, x0, railTop - 0.1, frontZ - 0.18, frontW, 0.09, 0.12, { name: 'Handrail' });

    if (depth > 0.6) {
      box(ctx, glass, x0 + 0.04, railBase + 1, D + 0.1, 0.07, railTop - railBase - 1.1, depth - 0.25, {
        cast: false,
        bevel: false,
        name: 'GlassSidePanel',
      });
      box(ctx, glass, x0 + w - 0.11, railBase + 1, D + 0.1, 0.07, railTop - railBase - 1.1, depth - 0.25, {
        cast: false,
        bevel: false,
        name: 'GlassSidePanel',
      });
      box(ctx, metal, x0, railTop - 0.14, D + 0.1, 0.16, 0.13, depth - 0.1, { name: 'SideHandrail' });
      box(ctx, metal, x0 + w - 0.16, railTop - 0.14, D + 0.1, 0.16, 0.13, depth - 0.1, { name: 'SideHandrail' });
      box(ctx, frontWallMat, x0, railBase, D + 0.06, 0.34, 1, depth - 0.12, { name: 'SideFrontWall' });
      box(ctx, frontWallMat, x0 + w - 0.34, railBase, D + 0.06, 0.34, 1, depth - 0.12, { name: 'SideFrontWall' });
      box(ctx, slabMat, x0 - 0.03, railBase + 1, D + 0.03, 0.42, 0.12, depth - 0.06, { name: 'SideWallCoping' });
      box(ctx, slabMat, x0 + w - 0.39, railBase + 1, D + 0.03, 0.42, 0.12, depth - 0.06, { name: 'SideWallCoping' });
    }
  }

  // Variant balcony dressings
  if (el.kind === 'planter-edge-balcony') {
    box(ctx, texturedMat(ctx, 'terracotta', '#B55D45', w, 1, 0.9), x0, railBase + 0.55, frontZ - 0.55, w, 0.9, 0.95, {
      name: 'PlanterTrough',
    });
    const leaf = flatMat(ctx, '#5C8A46', 0.95);
    for (let px = x0 + 0.7; px < x0 + w - 0.3; px += 1.4) {
      sphere(ctx, leaf, px, railBase + 1.65, frontZ - 0.1, 0.55, 'PlanterShrub');
    }
  }

  if (el.kind === 'pergola-top-balcony' || el.kind === 'pergola-planter-balcony') {
    const wood = texturedMat(ctx, 'wood', WOOD_COLOR, w, 0.5, 0.7);
    const topY = y0 + h - 0.4;
    for (const px of [x0 + 0.2, x0 + w - 0.2]) {
      box(ctx, wood, px - 0.12, railBase, frontZ - 0.25, 0.24, topY - railBase, 0.24, { name: 'PergolaPost' });
    }
    for (let sx = x0; sx < x0 + w; sx += 1.1) {
      box(ctx, wood, sx, topY, D + 0.1, 0.5, 0.25, depth + 0.2, { name: 'PergolaRafter' });
    }
    box(ctx, wood, x0, topY + 0.25, frontZ - 0.25, w, 0.22, 0.3, { name: 'PergolaBeam' });
  }

  if (el.kind === 'curved-balcony') {
    const seg = 9;
    for (let i = 0; i < seg; i++) {
      const t0 = i / seg;
      const t1 = (i + 1) / seg;
      const bow = (t: number) => Math.sin(t * Math.PI) * 0.85;
      const gx0 = x0 + w * t0;
      const gx1 = x0 + w * t1;
      const gz0 = frontZ + bow(t0);
      const gz1 = frontZ + bow(t1);
      const segLen = Math.hypot(gx1 - gx0, gz1 - gz0);
      const rotY = -Math.atan2(gz1 - gz0, gx1 - gx0);
      const panel = box(ctx, glass, 0, 0, 0, segLen, railTop - railBase - 1.2, 0.06, {
        cast: false,
        bevel: false,
        name: 'CurvedGlass',
      });
      panel.position.set((gx0 + gx1) / 2, railBase + 1.1 + (railTop - railBase - 1.2) / 2, (gz0 + gz1) / 2);
      panel.rotation.y = rotY;
      barBetween(ctx, metal, gx0, railTop - 0.06, gx1, railTop - 0.06, gz0, 0.1, 0.1, 'CurvedHandrail');
      const wallSeg = box(ctx, frontWallMat, 0, 0, 0, segLen, 1.1, 0.36, { name: 'CurvedFrontWall' });
      wallSeg.position.set((gx0 + gx1) / 2, railBase + 0.55, (gz0 + gz1) / 2 - 0.18);
      wallSeg.rotation.y = rotY;
      const fascia = box(ctx, slabMat, 0, 0, 0, segLen, 0.5, 0.3, { name: 'CurvedSlabEdge' });
      fascia.position.set((gx0 + gx1) / 2, y0 + 0.25, (gz0 + gz1) / 2 - 0.1);
      fascia.rotation.y = rotY;
    }
  }

  if (el.kind === 'corner-balcony' || el.kind === 'glass-corner-balcony') {
    const dir = ctx.side === 'right' ? -1 : 1;
    const retD = Math.min(6, depth + 3);
    const slabX = dir > 0 ? x0 + w - 0.4 : x0 - 2.8;
    const glassX = dir > 0 ? x0 + w + 2.55 : x0 - 2.62;
    const postX = dir > 0 ? x0 + w - 0.08 : x0 - 0.1;
    box(ctx, slabMat, slabX, y0, D - retD + depth, 3.2, 0.5, retD, { name: 'CornerReturnSlab' });
    box(ctx, glass, glassX, railBase + 1.1, D - retD + depth + 0.15, 0.07, railTop - railBase - 1.2, retD - 0.3, {
      cast: false,
      bevel: false,
      name: 'CornerReturnGlass',
    });
    box(ctx, metal, glassX - 0.05, railTop - 0.12, D - retD + depth + 0.1, 0.14, 0.12, retD - 0.2, {
      name: 'CornerReturnRail',
    });
    box(ctx, metal, postX, railBase, frontZ - 0.2, 0.18, railTop - railBase, 0.18, { name: 'CornerPost' });
    box(ctx, frontWallMat, slabX, railBase, D - retD + depth, 3.2, 1, 0.4, { name: 'CornerReturnWall' });
  }

  if (el.kind === 'privacy-screen-balcony') {
    const sw = w * 0.3;
    perforatedPanel(
      ctx,
      x0 + w - sw,
      railBase,
      frontZ - 0.32,
      sw,
      h - 0.9,
      'diamond',
      customColor(el, '#EDEDEA'),
      customColor(el, '#EDEDEA'),
      0.22
    );
    box(ctx, metal, x0 + w - sw - 0.06, railBase, frontZ - 0.3, 0.14, h - 0.8, 0.26, { name: 'ScreenPost' });
    box(ctx, metal, x0 + w - sw, railBase + h - 0.92, frontZ - 0.3, sw, 0.14, 0.26, { name: 'ScreenRail' });
  }

  if (el.kind === 'double-height-balcony') {
    const pier = wallMat(ctx, wallColor, floorFinishAt(ctx, y0 + 0.5), 1, h, floorMaterialAt(ctx, y0 + 0.5));
    box(ctx, pier, x0 - 0.55, y0, D, 0.55, h, depth, { name: 'PortalPier' });
    box(ctx, pier, x0 + w, y0, D, 0.55, h, depth, { name: 'PortalPier' });
    box(ctx, slabMat, x0 - 0.55, y0 + h / 2, D, w + 1.1, 0.5, depth, { name: 'MidSlabBand' });
    const upBase = y0 + h / 2 + 0.5;
    box(ctx, frontWallMat, x0, upBase, frontZ - 0.4, w, 1, 0.4, { name: 'UpperFrontWall' });
    box(ctx, glass, x0 + 0.12, upBase + 1.1, frontZ - 0.14, w - 0.24, Math.max(0.6, y0 + h - upBase - 1.5), 0.07, {
      cast: false,
      bevel: false,
      name: 'UpperGlassRailing',
    });
    box(ctx, metal, x0, y0 + h - 0.42, frontZ - 0.18, w, 0.1, 0.13, { name: 'UpperHandrail' });
    for (let px = x0; px <= x0 + w + 0.01; px += 3.2) {
      box(ctx, metal, Math.min(px, x0 + w) - 0.04, upBase + 1.1, frontZ - 0.16, 0.08, Math.max(0.5, y0 + h - upBase - 1.55), 0.08, {
        name: 'UpperPost',
      });
    }
    box(ctx, glass, x0 + 0.04, upBase + 1, D + 0.1, 0.07, Math.max(0.5, y0 + h - upBase - 1.5), depth - 0.25, {
      cast: false,
      bevel: false,
      name: 'UpperGlassSide',
    });
    box(ctx, glass, x0 + w - 0.11, upBase + 1, D + 0.1, 0.07, Math.max(0.5, y0 + h - upBase - 1.5), depth - 0.25, {
      cast: false,
      bevel: false,
      name: 'UpperGlassSide',
    });
  }

  if (el.kind === 'bay-balcony') {
    for (const sideSign of [-1, 1]) {
      const cheek = box(ctx, glass, 0, 0, 0, 2.1, railTop - railBase - 1.2, 0.06, {
        cast: false,
        bevel: false,
        name: 'BayCheekGlass',
      });
      cheek.position.set(x0 + w / 2 + sideSign * (w / 2 - 0.75), railBase + 1.1 + (railTop - railBase - 1.2) / 2, frontZ + 0.42);
      cheek.rotation.y = sideSign * 0.72;
      const cheekWall = box(ctx, frontWallMat, 0, 0, 0, 2.1, 1.1, 0.36, { name: 'BayCheekWall' });
      cheekWall.position.set(x0 + w / 2 + sideSign * (w / 2 - 0.75), railBase + 0.55, frontZ + 0.24);
      cheekWall.rotation.y = sideSign * 0.72;
      const railSeg = box(ctx, metal, 0, 0, 0, 2.1, 0.1, 0.14, { name: 'BayHandrail' });
      railSeg.position.set(x0 + w / 2 + sideSign * (w / 2 - 0.75), railTop - 0.08, frontZ + 0.42);
      railSeg.rotation.y = sideSign * 0.72;
    }
    box(ctx, slabMat, x0 + w * 0.22, y0, frontZ - 0.2, w * 0.56, 0.5, 1.05, { name: 'BaySlabNose' });
    box(ctx, glass, x0 + w * 0.24, railBase + 1.1, frontZ + 0.72, w * 0.52, railTop - railBase - 1.2, 0.07, {
      cast: false,
      bevel: false,
      name: 'BayFrontGlass',
    });
    box(ctx, frontWallMat, x0 + w * 0.24, railBase, frontZ + 0.4, w * 0.52, 1.1, 0.36, { name: 'BayFrontWall' });
    box(ctx, metal, x0 + w * 0.24, railTop - 0.14, frontZ + 0.66, w * 0.52, 0.1, 0.14, { name: 'BayHandrail' });
    box(ctx, slabMat, x0 + w * 0.16, y0 + h - 0.55, D, w * 0.68, 0.45, depth + 0.85, { name: 'BaySoffit' });
  }

  if (el.kind === 'ac-ledge-balcony') {
    const lw = w * 0.32;
    const lx = x0 + w - lw;
    box(ctx, slabMat, lx, railBase, D, lw, 0.32, depth, { name: 'AcLedge' });
    box(ctx, flatMat(ctx, '#D7DBDE', 0.6, 0.2), lx + 0.35, railBase + 0.32, frontZ - 1.7, lw - 0.7, 2.1, 1.15, {
      name: 'AcUnit',
    });
    cylinder(ctx, flatMat(ctx, '#2B3138', 0.9), lx + lw / 2, railBase + 1.35, frontZ - 0.5, 0.62, 0.62, 0.08, 20, {
      rotX: Math.PI / 2,
      cast: false,
      name: 'AcFanRecess',
    });
    louverPanel(ctx, lx + 0.12, railBase + 0.32, frontZ - 0.42, lw - 0.24, 2.3, '#9AA3AD', 0.18);
  }

  if (el.kind === 'terrace-balcony') {
    box(ctx, texturedMat(ctx, 'terracotta', '#B55D45', w, 1, 0.9), x0 + 0.4, railTop - 1.15, frontZ - 0.12, w - 0.8, 0.95, 0.85, {
      name: 'TerracePlanter',
    });
    for (let px = x0 + 1.1; px < x0 + w - 0.6; px += 1.7) {
      shrub(ctx, px, railTop + 0.28, frontZ + 0.28, 0.62);
    }
    const pier = wallMat(ctx, wallColor, floorFinishAt(ctx, y0 + 0.5), 1, h, floorMaterialAt(ctx, y0 + 0.5));
    box(ctx, pier, x0 - 0.5, y0, D, 0.5, h, depth, { name: 'EndPilaster' });
    box(ctx, pier, x0 + w, y0, D, 0.5, h, depth, { name: 'EndPilaster' });
  }

  if (el.kind === 'recessed-balcony') {
    const sideWall = wallMat(ctx, wallColor, floorFinishAt(ctx, y0 + 0.5), 1, h, floorMaterialAt(ctx, y0 + 0.5));
    box(ctx, sideWall, x0 - 0.6, y0, D - 3, 0.6, h, 3.15, { name: 'LoggiaSideWall' });
    box(ctx, sideWall, x0 + w, y0, D - 3, 0.6, h, 3.15, { name: 'LoggiaSideWall' });
    box(ctx, slabMat, x0 - 0.6, y0 + h - 0.55, D - 3, w + 1.2, 0.55, 3.15, { name: 'LoggiaSoffit' });
    box(ctx, slabMat, x0 - 0.6, y0, D - 3, w + 1.2, 0.5, 3.15, { name: 'LoggiaSlab' });
  }

  if (el.kind === 'storage-box-balcony') {
    box(ctx, texturedMat(ctx, 'wood', WOOD_COLOR, 3, 1.6, 0.7), x0 + 0.35, railBase, D + 0.35, 3.1, 1.55, 1.5, {
      name: 'StorageBenchBox',
    });
    box(ctx, flatMat(ctx, shadeHex(WOOD_COLOR, 0.8), 0.7), x0 + 0.28, railBase + 1.55, D + 0.28, 3.24, 0.16, 1.64, {
      name: 'StorageLid',
    });
  }

  if (el.kind === 'swing-balcony') {
    const seatY = railBase + 1.55;
    const seatX = x0 + w / 2;
    box(ctx, texturedMat(ctx, 'wood', WOOD_COLOR, 3.4, 0.4, 0.7), seatX - 1.7, seatY, D + depth / 2 - 0.55, 3.4, 0.22, 1.1, {
      name: 'SwingSeat',
    });
    box(ctx, texturedMat(ctx, 'wood', WOOD_COLOR, 3.4, 1.2, 0.7), seatX - 1.7, seatY + 0.22, D + depth / 2 - 0.72, 3.4, 1.15, 0.16, {
      name: 'SwingBack',
    });
    const chain = flatMat(ctx, METAL_COLOR, 0.4, 0.7);
    for (const cx of [seatX - 1.55, seatX + 1.55]) {
      for (const cz of [D + depth / 2 - 0.62, D + depth / 2 + 0.42]) {
        barBetween3D(ctx, chain, cx, seatY + 0.2, cz, cx, y0 + h - 0.35, cz, 0.055, 'SwingChain');
      }
    }
    box(ctx, slabMat, seatX - 1.85, y0 + h - 0.45, D + depth / 2 - 0.85, 3.7, 0.22, 1.55, { name: 'SwingSoffit' });
  }

  if (el.kind === 'bar-counter-balcony') {
    box(ctx, texturedMat(ctx, 'wood', WOOD_COLOR, w, 0.4, 0.6), x0 + 0.5, railTop - 0.32, frontZ - 1.05, w - 1, 0.18, 0.95, {
      name: 'BarCounter',
    });
    for (const sx of [x0 + w * 0.34, x0 + w * 0.66]) {
      cylinder(ctx, flatMat(ctx, METAL_COLOR, 0.4, 0.7), sx, railBase, frontZ - 1.75, 0.09, 0.09, 2.15, 12, {
        name: 'StoolLeg',
      });
      cylinder(ctx, texturedMat(ctx, 'wood', WOOD_COLOR, 1, 0.3, 0.65), sx, railBase + 2.15, frontZ - 1.75, 0.52, 0.52, 0.18, 18, {
        name: 'StoolSeat',
      });
    }
  }

  if (el.kind === 'french-door-balcony' || el.kind === 'juliet-balcony') {
    const hasPlacedOpening = (ctx.elements ?? []).some((o) => {
      if (o.id === el.id) return false;
      const cat = ELEMENT_CATEGORY_BY_KIND[o.kind];
      if (cat !== 'windows' && cat !== 'doors') return false;
      return (
        o.xInches < el.xInches + el.widthInches &&
        o.xInches + o.widthInches > el.xInches &&
        o.yInches < el.yInches + el.heightInches &&
        o.yInches + o.heightInches > el.yInches
      );
    });
    if (!hasPlacedOpening) {
      const doorW = Math.min(w * 0.62, 6);
      const dx = x0 + (w - doorW) / 2;
      box(ctx, glassMat(ctx), dx + 0.14, railBase + 0.1, D + 0.04, doorW - 0.28, h - 1.1, 0.06, {
        cast: false,
        bevel: false,
        name: 'FrenchDoorGlass',
      });
      const dFrame = flatMat(ctx, FRAME_COLOR, 0.38, 0.6);
      box(ctx, dFrame, dx, railBase, D + 0.02, 0.24, h - 0.7, 0.14, { name: 'FrenchDoorFrame' });
      box(ctx, dFrame, dx + doorW - 0.24, railBase, D + 0.02, 0.24, h - 0.7, 0.14, { name: 'FrenchDoorFrame' });
      box(ctx, dFrame, dx + doorW / 2 - 0.07, railBase, D + 0.04, 0.14, h - 0.7, 0.12, { name: 'MeetingStile' });
      for (let ty = railBase + (h - 0.7) * 0.25; ty < y0 + h - 0.9; ty += (h - 0.7) * 0.25) {
        box(ctx, dFrame, dx + 0.16, ty, D + 0.11, doorW - 0.32, 0.09, 0.05, {
          cast: false,
          bevel: false,
          name: 'FrenchMuntin',
        });
      }
      for (const fx of [0.25, 0.75]) {
        box(ctx, dFrame, dx + doorW * fx - 0.045, railBase + 0.1, D + 0.11, 0.09, h - 0.9, 0.05, {
          cast: false,
          bevel: false,
          name: 'FrenchMuntinV',
        });
      }
      for (const fx of [0.06, 0.54]) {
        box(ctx, flatMat(ctx, shadeHex(FRAME_COLOR, 1.12), 0.6), dx + doorW * fx, railBase + 0.14, D + 0.08, doorW * 0.4, 1.15, 0.06, {
          cast: false,
          name: 'FrenchKickPanel',
        });
      }
    }
  }

  if (el.kind === 'hanging-planter-balcony') {
    for (const fx of [0.2, 0.5, 0.8]) {
      const px = x0 + w * fx;
      box(ctx, texturedMat(ctx, 'terracotta', '#B55D45', 1.6, 0.9, 0.9), px - 0.8, railTop - 1.15, frontZ - 0.62, 1.6, 0.85, 0.72, {
        name: 'HangingPlanter',
      });
      shrub(ctx, px, railTop - 0.05, frontZ - 0.28, 0.58);
      barBetween(ctx, metal, px - 0.6, railTop - 0.3, px - 0.6, railTop - 0.02, frontZ - 0.3, 0.05, 0.05, 'Hanger');
      barBetween(ctx, metal, px + 0.6, railTop - 0.3, px + 0.6, railTop - 0.02, frontZ - 0.3, 0.05, 0.05, 'Hanger');
    }
  }

  if (el.kind === 'pergola-planter-balcony') {
    box(ctx, texturedMat(ctx, 'terracotta', '#B55D45', w, 1, 0.9), x0, railBase, frontZ - 1.1, w, 0.9, 1.0, {
      name: 'PlanterEdge',
    });
    for (let px = x0 + 0.8; px < x0 + w - 0.4; px += 1.5) {
      shrub(ctx, px, railBase + 1.2, frontZ - 0.6, 0.55);
    }
  }

  if (el.kind === 'balcony' && (el.frameStyle ?? 'thick') !== 'thin') {
    const frameMatB = wallMat(ctx, wallColor, floorFinishAt(ctx, y0 + 0.5), 1, h, floorMaterialAt(ctx, y0 + 0.5));
    const ft = (el.frameStyle ?? 'thick') === 'thick' ? 0.62 : 0.4;
    const fz = el.frameStyle === 'recessed' ? D - 0.4 : D;
    box(ctx, frameMatB, x0 - ft, y0, fz, ft, h, 0.7, { name: 'BalconyFrame' });
    box(ctx, frameMatB, x0 + w, y0, fz, ft, h, 0.7, { name: 'BalconyFrame' });
    box(ctx, frameMatB, x0 - ft, y0 + h - ft, fz, w + ft * 2, ft, 0.7, { name: 'BalconyFrame' });
    if (el.frameStyle === 'double-layer') {
      box(ctx, slabMat, x0 - ft - 0.28, y0, fz + 0.1, 0.26, h, 0.5, { name: 'BalconyFrameOuter' });
      box(ctx, slabMat, x0 + w + ft + 0.02, y0, fz + 0.1, 0.26, h, 0.5, { name: 'BalconyFrameOuter' });
      box(ctx, slabMat, x0 - ft - 0.28, y0 + h + 0.02, fz + 0.1, w + ft * 2 + 0.56, 0.26, 0.5, {
        name: 'BalconyFrameOuter',
      });
    }
  }
}

// ---------------------------------------------------------------------------
// 6. Railings (19 kinds — GPU-instanced bars, glass panels & balusters)
// ---------------------------------------------------------------------------

export function buildRailing(ctx: BuildCtx, el: FacadeElement): void {
  const D = faceZFor(ctx, el);
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const metal = flatMat(ctx, METAL_COLOR, 0.4, 0.7);
  const steel = flatMat(ctx, '#B9C2CC', 0.32, 0.85);
  const glass = railingGlassMat(ctx);
  const k = el.kind;
  const z = D + 0.18;

  const posts = (mat2: THREE.Material, step = 3.2, pw = 0.14, name = 'Post') => {
    for (let px = x0; px <= x0 + w + 0.01; px += step) {
      const cx = Math.min(px, x0 + w);
      box(ctx, mat2, cx - pw / 2, y0, z - pw / 2, pw, h, pw, { name });
      box(ctx, mat2, cx - pw * 1.15, y0, z - pw * 1.15, pw * 2.3, 0.07, pw * 2.3, {
        cast: false,
        name: 'PostBasePlate',
      });
    }
  };
  const handrail = (mat2: THREE.Material, hh = 0.14, dd = 0.2) => {
    box(ctx, mat2, x0 - 0.04, y0 + h - hh, z - dd / 2, w + 0.08, hh, dd, { name: 'Handrail' });
    for (const ex of [x0 - 0.06, x0 + w + 0.02]) {
      box(ctx, mat2, ex, y0 + h - hh - 0.02, z - dd / 2 - 0.02, 0.08, hh + 0.04, dd + 0.04, {
        cast: false,
        name: 'HandrailEndCap',
      });
    }
  };
  const bottomRail = (mat2: THREE.Material) => {
    box(ctx, mat2, x0, y0 + 0.06, z - 0.07, w, 0.13, 0.14, { name: 'BottomRail' });
  };

  if (k === 'frameless-glass-railing') {
    box(ctx, glass, x0 + 0.06, y0 + 0.22, z - 0.035, w - 0.12, h - 0.3, 0.07, {
      cast: false,
      bevel: false,
      name: 'GlassPanel',
    });
    box(ctx, steel, x0, y0, z - 0.14, w, 0.24, 0.28, { name: 'BaseShoe' });
    const panelCount = Math.max(2, Math.min(6, Math.round(w / 3.2)));
    for (let pi = 1; pi < panelCount; pi++) {
      const px = x0 + (w * pi) / panelCount;
      box(ctx, flatMat(ctx, '#E8EEF4', 0.6), px - 0.035, y0 + 0.24, z - 0.05, 0.07, h - 0.34, 0.1, {
        cast: false,
        bevel: false,
        name: 'GlassPanelJoint',
      });
    }
    for (let px = x0 + 0.7; px < x0 + w - 0.3; px += 1.8) {
      box(ctx, steel, px - 0.14, y0 + 0.24, z - 0.16, 0.28, 0.42, 0.32, { cast: false, name: 'Spigot' });
    }
    return;
  }

  if (k === 'glass-handrail-railing' || k === 'glass-posts-railing') {
    box(ctx, glass, x0 + 0.06, y0 + 0.2, z - 0.035, w - 0.12, h - 0.52, 0.07, {
      cast: false,
      bevel: false,
      name: 'GlassPanel',
    });
    if (k === 'glass-handrail-railing') {
      box(ctx, steel, x0, y0, z - 0.15, w, 0.22, 0.3, { name: 'BaseChannel' });
    }
    const glassPanels = Math.max(2, Math.min(6, Math.round(w / 3.2)));
    for (let pi = 1; pi < glassPanels; pi++) {
      const px = x0 + (w * pi) / glassPanels;
      box(ctx, flatMat(ctx, '#E8EEF4', 0.6), px - 0.035, y0 + 0.22, z - 0.05, 0.07, h - 0.56, 0.1, {
        cast: false,
        bevel: false,
        name: 'GlassPanelJoint',
      });
    }
    if (k === 'glass-posts-railing') {
      posts(steel, 3.2, 0.15, 'GlassPost');
      for (let px = x0 + 1.6; px < x0 + w - 0.3; px += 3.2) {
        box(ctx, steel, px - 0.16, y0 + h * 0.55, z - 0.13, 0.32, 0.2, 0.26, { cast: false, name: 'DClamp' });
      }
    }
    handrail(steel, 0.15, 0.24);
    return;
  }

  if (k === 'cnc-jaali-rail' || k === 'terracotta-jaali-railing') {
    const railBays = Math.max(2, Math.min(6, Math.round(w / 3.4)));
    for (let b = 0; b < railBays; b++) {
      const bx = x0 + (w * b) / railBays;
      const col = k === 'terracotta-jaali-railing' ? '#B55D45' : customColor(el, '#EDEDEA');
      perforatedPanel(
        ctx,
        bx + 0.14,
        y0 + 0.18,
        z - 0.16,
        w / railBays - 0.28,
        h - 0.42,
        k === 'terracotta-jaali-railing' ? 'sandstone' : 'diamond',
        col,
        col,
        0.22,
        false
      );
    }
    handrail(metal);
    bottomRail(metal);
    posts(metal, 3.4, 0.14);
    return;
  }

  if (k === 'perforated-sheet-railing') {
    const col = customColor(el, '#D8DDE3');
    perforatedPanel(ctx, x0 + 0.08, y0 + 0.16, z - 0.12, w - 0.16, h - 0.4, 'perforated', col, col, 0.14);
    handrail(metal);
    bottomRail(metal);
    posts(metal, 3.4, 0.14);
    return;
  }

  if (k === 'chain-link-railing') {
    perforatedPanel(ctx, x0 + 0.06, y0 + 0.14, z - 0.08, w - 0.12, h - 0.36, 'mesh', '#C7CED8', '#C7CED8', 0.1);
    handrail(steel, 0.12, 0.16);
    bottomRail(steel);
    posts(steel, 3.4, 0.15);
    return;
  }

  if (k === 'stone-baluster-railing') {
    const stone = texturedMat(ctx, 'stone', customColor(el, '#E4DCCB'), 2, h, 0.85);
    box(ctx, stone, x0 - 0.06, y0 + h - 0.3, z - 0.3, w + 0.12, 0.3, 0.6, { name: 'CopingHandrail' });
    box(ctx, stone, x0 - 0.04, y0, z - 0.26, w + 0.08, 0.34, 0.52, { name: 'PlinthCurb' });
    const pierCount = Math.max(2, Math.round(w / 7) + 1);
    const pierXs = Array.from({ length: pierCount }, (_, i) => x0 + 0.3 + ((w - 0.6) * i) / (pierCount - 1));
    for (const px of pierXs) {
      box(ctx, stone, px - 0.3, y0, z - 0.3, 0.6, h - 0.3, 0.6, { name: 'StonePier' });
      box(ctx, stone, px - 0.38, y0 + h - 0.52, z - 0.38, 0.76, 0.24, 0.76, { name: 'PierCap' });
    }
    for (let bx = x0 + 0.95; bx < x0 + w - 0.7; bx += 0.78) {
      if (pierXs.some((px) => Math.abs(px - bx) < 0.55)) continue;
      cylinder(ctx, stone, bx, y0 + 0.34, z, 0.17, 0.2, 0.22, 12, { name: 'BalusterFoot' });
      cylinder(ctx, stone, bx, y0 + 0.56, z, 0.13, 0.24, h - 1.35, 12, { name: 'Baluster' });
      cylinder(ctx, stone, bx, y0 + h - 0.79, z, 0.19, 0.14, 0.24, 12, { name: 'BalusterNeck' });
    }
    return;
  }

  if (k === 'wooden-slat-railing') {
    const wood = texturedMat(ctx, 'wood', customColor(el, WOOD_COLOR), w, 0.4, 0.7);
    handrail(wood, 0.22, 0.3);
    bottomRail(wood);
    posts(flatMat(ctx, shadeHex(WOOD_COLOR, 0.75), 0.7), 3.4, 0.16);
    for (let sy = y0 + 0.42; sy < y0 + h - 0.5; sy += 0.52) {
      box(ctx, wood, x0 + 0.1, sy, z - 0.07, w - 0.2, 0.34, 0.13, { cast: false, name: 'WoodSlat' });
    }
    return;
  }

  if (k === 'bamboo-railing') {
    const bamboo = flatMat(ctx, '#C8A96A', 0.8);
    const node = flatMat(ctx, '#A8894F', 0.8);
    for (let bx = x0 + 0.24; bx < x0 + w - 0.1; bx += 0.44) {
      cylinder(ctx, bamboo, bx, y0, z, 0.1, 0.1, h - 0.16, 12, { cast: false, name: 'BambooPole' });
      for (let ny = y0 + h * 0.3; ny < y0 + h - 0.3; ny += h * 0.3) {
        cylinder(ctx, node, bx, ny, z, 0.12, 0.12, 0.09, 12, { cast: false, name: 'BambooNode' });
      }
    }
    handrail(node, 0.16, 0.26);
    bottomRail(node);
    return;
  }

  if (k === 'ms-horizontal-railing' || k === 'ss-pipe-railing' || k === 'wire-rope-railing') {
    const mat2 = k === 'ms-horizontal-railing' ? metal : steel;
    posts(mat2, 3.4, k === 'ss-pipe-railing' ? 0.16 : 0.14, 'Stanchion');
    handrail(mat2, 0.15, 0.2);
    const rows =
      k === 'wire-rope-railing'
        ? 5
        : k === 'ss-pipe-railing'
          ? Math.max(3, Math.min(5, Math.round(h / 0.8)))
          : Math.max(3, Math.min(6, Math.round(h / 0.62)));
    for (let i = 1; i <= rows; i++) {
      const ry = y0 + (h * i) / (rows + 1);
      const rPipe = k === 'wire-rope-railing' ? 0.035 : 0.055;
      cylinder(ctx, mat2, x0 + w / 2, ry - 0.045, z, rPipe, rPipe, w - 0.1, 12, {
        rotZ: Math.PI / 2,
        cast: false,
        name: k === 'wire-rope-railing' ? 'WireRope' : 'HorizontalPipe',
      });
    }
    if (k === 'wire-rope-railing') {
      for (let i = 1; i <= rows; i++) {
        const ry = y0 + (h * i) / (rows + 1);
        for (const tx of [x0 + 0.22, x0 + w - 0.22]) {
          box(ctx, steel, tx - 0.14, ry - 0.06, z - 0.06, 0.28, 0.12, 0.12, { cast: false, name: 'Turnbuckle' });
        }
      }
    }
    return;
  }

  if (k === 'diagonal-cross-railing') {
    posts(metal, 3.4, 0.15, 'Stanchion');
    handrail(metal);
    bottomRail(metal);
    const bays = Math.max(1, Math.round(w / 3.4));
    for (let b = 0; b < bays; b++) {
      const bx0 = x0 + (w * b) / bays + 0.12;
      const bx1 = x0 + (w * (b + 1)) / bays - 0.12;
      barBetween(ctx, metal, bx0, y0 + 0.24, bx1, y0 + h - 0.3, z - 0.05, 0.11, 0.09, 'DiagonalBrace');
      barBetween(ctx, metal, bx0, y0 + h - 0.3, bx1, y0 + 0.24, z - 0.05, 0.11, 0.09, 'DiagonalBrace');
    }
    return;
  }

  if (k === 'cast-iron-ornate-railing') {
    handrail(metal, 0.16, 0.22);
    box(ctx, metal, x0, y0 + h * 0.72, z - 0.06, w, 0.11, 0.12, { cast: false, name: 'FriezeRail' });
    box(ctx, metal, x0, y0 + h * 0.24, z - 0.06, w, 0.11, 0.12, { cast: false, name: 'FriezeRailLower' });
    bottomRail(metal);
    for (const px of [x0 + 0.14, x0 + w - 0.14]) {
      box(ctx, metal, px - 0.14, y0, z - 0.14, 0.28, h, 0.28, { name: 'NewelPost' });
      sphere(ctx, metal, px, y0 + h + 0.16, z, 0.21, 'BallFinial');
    }
    for (let bx = x0 + 0.55; bx < x0 + w - 0.35; bx += 0.52) {
      box(ctx, metal, bx, y0 + 0.16, z - 0.045, 0.09, h - 0.42, 0.09, {
        cast: false,
        bevel: false,
        name: 'Picket',
      });
      const spear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 4), metal);
      spear.position.set(bx + 0.045, y0 + h - 0.12, z);
      spear.rotation.y = Math.PI / 4;
      spear.name = 'SpearFinial';
      addObj(ctx, spear);
    }
    for (let cx = x0 + 1.1; cx < x0 + w - 0.7; cx += 2.1) {
      for (const dir of [-1, 1]) {
        const scroll = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.055, 8, 20, Math.PI * 1.45), metal);
        scroll.position.set(cx + dir * 0.36, y0 + h * 0.42, z);
        scroll.rotation.z = dir > 0 ? 0.4 : Math.PI - 0.4;
        scroll.name = 'ScrollVolute';
        addObj(ctx, scroll);
      }
    }
    return;
  }

  if (k === 'wood-ms-hybrid-railing') {
    const wood = texturedMat(ctx, 'wood', customColor(el, WOOD_COLOR), w, 0.4, 0.65);
    handrail(wood, 0.24, 0.34);
    posts(metal, 3.4, 0.14);
    bottomRail(metal);
    for (let bx = x0 + 0.4; bx < x0 + w - 0.2; bx += 0.52) {
      box(ctx, metal, bx, y0 + 0.16, z - 0.045, 0.09, h - 0.55, 0.09, {
        cast: false,
        bevel: false,
        name: 'Bar',
      });
    }
    for (let px = x0 + 0.4; px < x0 + w; px += 3.4) {
      box(ctx, metal, px - 0.09, y0 + h - 0.42, z - 0.09, 0.18, 0.2, 0.18, {
        cast: false,
        name: 'SaddleBracket',
      });
    }
    return;
  }

  // ms-vertical-railing / ms-square-tube-railing / ms-flat-bar-railing
  const profile =
    k === 'ms-square-tube-railing'
      ? { bw: 0.17, bd: 0.17, step: 0.62 }
      : k === 'ms-flat-bar-railing'
        ? { bw: 0.2, bd: 0.055, step: 0.55 }
        : { bw: 0.09, bd: 0.09, step: 0.5 };
  posts(metal, 3.4, k === 'ms-square-tube-railing' ? 0.2 : 0.15, 'Post');
  handrail(metal, k === 'ms-flat-bar-railing' ? 0.11 : 0.15, k === 'ms-flat-bar-railing' ? 0.3 : 0.2);
  bottomRail(metal);
  if (k === 'ms-flat-bar-railing') {
    box(ctx, metal, x0, y0 + h * 0.52, z - 0.1, w, 0.1, 0.2, { cast: false, name: 'MidStrap' });
  }
  for (let bx = x0 + 0.35; bx < x0 + w - 0.2; bx += profile.step) {
    box(ctx, metal, bx, y0 + 0.16, z - profile.bd / 2, profile.bw, h - 0.36, profile.bd, {
      cast: false,
      bevel: false,
      name: 'Bar',
    });
  }
}