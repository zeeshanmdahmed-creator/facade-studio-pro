import * as THREE from 'three';
import { DEFAULT_WALL_COLOR } from '../../lib/colors';
import type { FacadeElement } from '../../lib/elements';
import { buildBougainvillea, buildNeemTree, buildPalmTree, buildShrubPlant, buildTropicalPlant } from '../../lib/archPlants3d';
import {
  type BuildCtx, BRASS_COLOR, FRAME_COLOR, IN, METAL_COLOR, MULLION_COLOR, SKIN_FT, SLAB_COLOR, STONE_SILL_COLOR, WOOD_COLOR,
  addFenestra, addObj, addPlant, archRingShape, archShape, archSpandrelShape, barBetween, barBetween3D, box, buildSpandrel,
  claddingMatFor, customColor, cylinder, elementDepthFt, extrudeShape, faceZFor, fenestraOn, flatMat, floorColorAt,
  floorFinishAt, floorMaterialAt, glassMat, glowMat, hasCurtainOverlay, isHoled, louverPanel, mat, mulberry, panelSlab,
  perforatedPanel, plantsOn, railingGlassMat, registerLedMaterial, roundSpandrelShape, shadeHex, shrub, soffitLedMat,
  sphere, subtractIntervals, texturedMat, tiled, wallMat, withGroup,
} from '../archGeometryKernel';

export function buildGateCompound(ctx: BuildCtx, el: FacadeElement): void {
  const D = ctx.depth;
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const k = el.kind;
  const z = D + 2.1;

  if (k === 'gate-transom-grille') {
    // Framed grille panel above the gate: slim vertical bars in a frame.
    const metal = flatMat(ctx, METAL_COLOR, 0.45, 0.7);
    box(ctx, metal, x0, y0 + h - 0.22, z, w, 0.22, 0.18, { name: 'TransomFrame' });
    box(ctx, metal, x0, y0, z, w, 0.22, 0.18, { name: 'TransomFrame' });
    box(ctx, metal, x0, y0, z, 0.22, h, 0.18, { name: 'TransomFrame' });
    box(ctx, metal, x0 + w - 0.22, y0, z, 0.22, h, 0.18, { name: 'TransomFrame' });
    for (let px = x0 + 0.55; px < x0 + w - 0.3; px += 0.55) {
      box(ctx, metal, px, y0 + 0.15, z + 0.02, 0.08, h - 0.3, 0.08, { cast: false, name: 'TransomBar' });
    }
    return;
  }
  if (k === 'gate-pillar' || k === 'gate-pillar-led-lamp') {
    const pillarCol = el.color && el.color !== '#FFFFFF' ? el.color : '#EDE9DF';
    box(ctx, texturedMat(ctx, 'plaster', pillarCol, w, h, 0.9), x0, y0, z - 0.3, w, h, 1.1, { name: 'Pillar' });
    // Recessed panel moulding on the pillar face (2D panel lines).
    const mould = flatMat(ctx, shadeHex(pillarCol, 0.82), 0.85);
    const mx = x0 + w * 0.18;
    const mw = w * 0.64;
    box(ctx, mould, mx, y0 + h * 0.78, z + 0.84, mw, 0.09, 0.07, { cast: false });
    box(ctx, mould, mx, y0 + h * 0.18, z + 0.84, mw, 0.09, 0.07, { cast: false });
    box(ctx, mould, mx, y0 + h * 0.18, z + 0.84, 0.09, h * 0.6, 0.07, { cast: false });
    box(ctx, mould, mx + mw - 0.09, y0 + h * 0.18, z + 0.84, 0.09, h * 0.6, 0.07, { cast: false });
    // Stepped cap.
    box(ctx, flatMat(ctx, SLAB_COLOR, 0.6), x0 - 0.15, y0 + h, z - 0.45, w + 0.3, 0.28, 1.4, { name: 'PillarCap' });
    box(ctx, flatMat(ctx, '#E2E8F0', 0.6), x0 - 0.05, y0 + h + 0.28, z - 0.35, w + 0.1, 0.16, 1.2, { name: 'PillarCapStep' });
    box(ctx, flatMat(ctx, '#94A3B8', 0.85), x0 - 0.08, y0 + h - 0.1, z + 0.92, w + 0.16, 0.06, 0.05, { cast: false, name: 'PillarCapDrip' });
    box(ctx, flatMat(ctx, shadeHex(pillarCol, 0.78), 0.9), x0 - 0.08, y0, z - 0.38, w + 0.16, 0.42, 1.26, { name: 'PillarBaseSkirting' });
    if (k === 'gate-pillar-led-lamp') {
      // Lantern fixture: dark housing + amber glowing core + cap (2D lamp).
      const housing = flatMat(ctx, '#2B2F36', 0.5, 0.5);
      const glow = mat(ctx, 'lamp-glow', () => new THREE.MeshStandardMaterial({
        color: '#FFC766', emissive: '#FFB347', emissiveIntensity: 1.6, roughness: 0.4,
      }));
      const lx = x0 + w / 2;
      const lz = z + 0.25;
      box(ctx, housing, lx - 0.34, y0 + h + 0.44, lz - 0.34, 0.68, 0.12, 0.68, { name: 'LampBase' });
      box(ctx, glow, lx - 0.26, y0 + h + 0.56, lz - 0.26, 0.52, 0.62, 0.52, { cast: false, name: 'LampGlow' });
      for (const [ox, oz] of [[-0.32, -0.32], [0.24, -0.32], [-0.32, 0.24], [0.24, 0.24]] as const) {
        box(ctx, housing, lx + ox, y0 + h + 0.56, lz + oz, 0.08, 0.62, 0.08, { cast: false });
      }
      box(ctx, housing, lx - 0.42, y0 + h + 1.18, lz - 0.42, 0.84, 0.14, 0.84, { name: 'LampCap' });
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), housing);
      finial.position.set(lx, y0 + h + 1.42, lz);
      finial.name = 'LampFinial';
      addObj(ctx, finial);
    }
    return;
  }
  if (k === 'compound-wall' || k === 'compound-wall-panel') {
    const wallCol = customColor(el, '#E8E4DA');
    box(ctx, texturedMat(ctx, 'plaster', wallCol, w, h, 0.95), x0, y0 + 0.34, z - 0.3, w, h - 0.34, 0.75, {
      name: 'CompoundWall',
    });
    box(ctx, flatMat(ctx, shadeHex(wallCol, 0.78), 0.9), x0 - 0.06, y0, z - 0.36, w + 0.12, 0.34, 0.87, {
      name: 'WallPlinth',
    });
    box(ctx, flatMat(ctx, SLAB_COLOR, 0.6), x0 - 0.12, y0 + h, z - 0.42, w + 0.24, 0.3, 0.99, {
      name: 'WallCoping',
    });
    box(ctx, flatMat(ctx, '#94A3B8', 0.85), x0 + 0.08, y0 + h - 0.1, z + 0.55, w - 0.16, 0.06, 0.05, { cast: false, name: 'CopingDripGroove' });
    for (let jx = x0 + 8; jx < x0 + w - 0.5; jx += 8) {
      box(ctx, flatMat(ctx, '#94A3B8', 0.85), jx - 0.03, y0 + h + 0.02, z + 0.55, 0.06, 0.26, 0.05, { cast: false, name: 'CopingJoint' });
      box(ctx, flatMat(ctx, shadeHex(wallCol, 0.72), 0.9), jx - 0.035, y0 + 0.4, z + 0.45, 0.07, h - 0.5, 0.04, { cast: false, name: 'WallPanelJoint' });
    }
    if (k === 'compound-wall-panel') {
      // Recessed panel moulding frame(s) on the wall face.
      const mould = flatMat(ctx, shadeHex(wallCol, 0.8), 0.85);
      const bays = Math.max(1, Math.round(w / 6));
      for (let i = 0; i < bays; i++) {
        const bx = x0 + (w * i) / bays + 0.55;
        const bw = w / bays - 1.1;
        const by = y0 + h * 0.24;
        const bh = h * 0.52;
        box(ctx, mould, bx, by + bh, z + 0.47, bw, 0.09, 0.05, { cast: false, name: 'WallPanelMoulding' });
        box(ctx, mould, bx, by, z + 0.47, bw, 0.09, 0.05, { cast: false, name: 'WallPanelMoulding' });
        box(ctx, mould, bx, by, z + 0.47, 0.09, bh, 0.05, { cast: false, name: 'WallPanelMoulding' });
        box(ctx, mould, bx + bw - 0.09, by, z + 0.47, 0.09, bh, 0.05, { cast: false, name: 'WallPanelMoulding' });
      }
    }
    return;
  }
  // Gates: kind-faithful infill, tracks, braces and ornament (2D look).
  const metal = flatMat(ctx, METAL_COLOR, 0.45, 0.75);
  const darkMetal = flatMat(ctx, '#2F3644', 0.45, 0.7);
  const wood = texturedMat(ctx, 'wood', el.color && el.color !== '#FFFFFF' ? el.color : WOOD_COLOR, w, h, 0.7);
  const vwood = texturedMat(ctx, 'vwood', el.color && el.color !== '#FFFFFF' ? el.color : WOOD_COLOR, w, h, 0.7);
  const brass = flatMat(ctx, BRASS_COLOR, 0.35, 0.85);
  const SWING_GATES = new Set(['main-gate','double-swing-gate','wicket-gate','pedestrian-wicket-gate','garden-gate','picket-gate','wooden-plank-gate','ms-designer-gate','wood-steel-combo-gate','arched-top-gate','royal-double-swing-gate']);
  const frameGate = (gx: number, gw: number, gz: number, mat2: THREE.Material = metal) => {
    box(ctx, mat2, gx, y0, gz, 0.32, h, 0.24, { name: 'GatePost' });
    box(ctx, mat2, gx + gw - 0.32, y0, gz, 0.32, h, 0.24, { name: 'GatePost' });
    box(ctx, mat2, gx, y0 + h - 0.3, gz, gw, 0.3, 0.2, { name: 'GateTopRail' });
    box(ctx, mat2, gx, y0 + 0.08, gz, gw, 0.3, 0.2, { name: 'GateBottomRail' });
    // Vendor hardware on every framed leaf: post caps, three barrel
    // hinges with leaf plates on both stiles, weld collars at rails.
    for (const px of [gx + 0.16, gx + gw - 0.16]) {
      box(ctx, mat2, px - 0.2, y0 + h, gz - 0.02, 0.4, 0.1, 0.28, { cast: false, name: 'GatePostCap' });
      for (const fy of SWING_GATES.has(k) ? [0.16, 0.5, 0.84] : []) {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.52, 14), mat2);
        barrel.position.set(px, y0 + h * fy, gz + 0.3);
        barrel.name = 'GateHinge';
        addObj(ctx, barrel);
        box(ctx, mat2, px - 0.16, y0 + h * fy - 0.22, gz + 0.24, 0.32, 0.44, 0.05, { cast: false, name: 'GateHingeLeaf' });
      }
    }
    for (const wy of [y0 + 0.38, y0 + h - 0.34]) {
      box(ctx, mat2, gx + 0.3, wy, gz + 0.2, 0.12, 0.12, 0.06, { cast: false, name: 'WeldCollar' });
      box(ctx, mat2, gx + gw - 0.42, wy, gz + 0.2, 0.12, 0.12, 0.06, { cast: false, name: 'WeldCollar' });
    }
  };
  const gateLock = (lx: number, gz: number) => {
    // Lock box + lever + key cylinder + drop bolt to ground socket.
    box(ctx, darkMetal, lx - 0.22, y0 + h * 0.42, gz + 0.24, 0.44, 0.95, 0.16, { cast: false, name: 'GateLockBox' });
    box(ctx, brass, lx - 0.5, y0 + h * 0.42 + 0.62, gz + 0.44, 0.55, 0.09, 0.09, { cast: false, name: 'GateLever' });
    const key = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.07, 14), brass);
    key.rotation.x = Math.PI / 2;
    key.position.set(lx, y0 + h * 0.42 + 0.3, gz + 0.42);
    key.name = 'GateKeyCylinder';
    addObj(ctx, key);
    cylinder(ctx, darkMetal, lx, y0 + 0.02, gz + 0.32, 0.055, 0.055, h * 0.4, 10, { cast: false, name: 'DropBolt' });
    box(ctx, darkMetal, lx - 0.16, y0 - 0.04, gz + 0.16, 0.32, 0.1, 0.32, { cast: false, name: 'DropBoltSocket' });
  };
  const bars = (gx: number, gw: number, gz: number, step = 0.55, mat2: THREE.Material = metal) => {
    for (let px = gx + 0.5; px < gx + gw - 0.32; px += step) {
      box(ctx, mat2, px, y0 + 0.36, gz + 0.03, 0.1, h - 0.68, 0.1, {
        cast: false,
        name: 'GateBar',
      });
    }
  };
  const kickplate = (gx: number, gw: number, gz: number, mat2: THREE.Material = darkMetal) => {
    box(ctx, mat2, gx + 0.34, y0 + 0.36, gz + 0.02, gw - 0.68, Math.min(1.5, h * 0.24), 0.09, {
      cast: false,
      name: 'Kickplate',
    });
  };
  const trackAndRollers = (gx: number, gw: number, gz: number) => {
    box(ctx, darkMetal, gx - 0.4, y0 - 0.06, gz - 0.16, gw + 0.8, 0.14, 0.5, {
      cast: false,
      name: 'SlidingTrack',
    });
    for (const rx of [gx + gw * 0.18, gx + gw * 0.82]) {
      const roller = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.14, 16),
        darkMetal
      );
      roller.rotation.x = Math.PI / 2;
      roller.position.set(rx, y0 + 0.2, gz + 0.1);
      roller.name = 'GateRoller';
      addObj(ctx, roller);
      box(ctx, darkMetal, rx - 0.08, y0 + 0.2, gz + 0.22, 0.16, 0.62, 0.1, { cast: false, name: 'RollerBracket' });
    }
    for (const ex of [gx - 0.42, gx + gw + 0.18]) {
      box(ctx, darkMetal, ex, y0 + 0.08, gz - 0.12, 0.24, 0.42, 0.42, { cast: false, name: 'TrackEndStop' });
    }
    for (let bx = gx + 0.6; bx < gx + gw - 0.3; bx += 2.2) {
      cylinder(ctx, flatMat(ctx, '#6B7280', 0.35, 0.85), bx, y0 + 0.08, gz + 0.12, 0.045, 0.045, 0.08, 8, { cast: false, name: 'TrackBolt' });
    }
  };

  if (k === 'laser-cut-jaali-gate') {
    frameGate(x0, w, z, darkMetal);
    const kickH = Math.min(1.5, h * 0.24);
    for (const leafX of [x0 + 0.36, x0 + w / 2 + 0.14]) {
      const leafW = w / 2 - 0.5;
      // No backing plate: laser-cut gaps are genuinely see-through.
      perforatedPanel(ctx, leafX, y0 + 0.36 + kickH, z + 0.02, leafW, h - 0.72 - kickH, 'diamond', '#4A5568', '#4A5568', 0.16);
    }
    box(ctx, darkMetal, x0 + w / 2 - 0.11, y0, z + 0.04, 0.22, h, 0.2, { name: 'MeetingStile' });
    kickplate(x0, w, z + 0.1);
    gateLock(x0 + w / 2 + 0.45, z);
    return;
  }
  if (k === 'corrugated-sheet-gate') {
    frameGate(x0, w, z, darkMetal);
    const sheet = flatMat(ctx, customColor(el, '#AEB6BF'), 0.5, 0.55);
    box(ctx, sheet, x0 + 0.34, y0 + 0.36, z + 0.02, w - 0.68, h - 0.68, 0.05, { name: 'CorrugatedSheet' });
    // Real ribbed profile: raised strips proud of the sheet (2D ribs).
    for (let rx = x0 + 0.55; rx < x0 + w - 0.55; rx += 0.42) {
      box(ctx, sheet, rx, y0 + 0.36, z + 0.07, 0.2, h - 0.68, 0.12, { cast: false, name: 'CorrugatedRib' });
    }
    box(ctx, darkMetal, x0 + 0.3, y0 + h * 0.52, z + 0.14, w - 0.6, 0.18, 0.08, {
      cast: false,
      name: 'StiffenerBar',
    });
    box(ctx, darkMetal, x0 + w / 2 - 0.1, y0, z + 0.06, 0.2, h, 0.16, { name: 'MeetingStile' });
    gateLock(x0 + w / 2 + 0.45, z);
    return;
  }
  if (k === 'mesh-gate') {
    frameGate(x0, w, z, darkMetal);
    perforatedPanel(ctx, x0 + 0.34, y0 + 0.36, z + 0.02, w - 0.68, h - 0.68, 'mesh', '#C7CED8', '#C7CED8', 0.1);
    box(ctx, darkMetal, x0 + 0.3, y0 + h * 0.52, z + 0.12, w - 0.6, 0.16, 0.08, {
      cast: false,
      name: 'BraceBar',
    });
    box(ctx, darkMetal, x0 + w / 2 - 0.1, y0, z + 0.05, 0.2, h, 0.16, { name: 'MeetingStile' });
    gateLock(x0 + w / 2 + 0.45, z);
    return;
  }
  if (k === 'arched-top-gate' || k === 'royal-double-swing-gate') {
    // Curved arched crown: bars trimmed to the arch + arched top rail.
    const archH = Math.min(1.5, h * 0.22);
    const springY = y0 + h - archH;
    box(ctx, darkMetal, x0, y0, z, 0.34, h - archH * 0.4, 0.26, { name: 'GatePost' });
    box(ctx, darkMetal, x0 + w - 0.34, y0, z, 0.34, h - archH * 0.4, 0.26, { name: 'GatePost' });
    box(ctx, darkMetal, x0 + w / 2 - 0.13, y0, z + 0.02, 0.26, h, 0.22, { name: 'MeetingStile' });
    box(ctx, darkMetal, x0, y0 + 0.08, z, w, 0.3, 0.2, { name: 'GateBottomRail' });
    for (let px = x0 + 0.55; px < x0 + w - 0.4; px += 0.5) {
      // Per-leaf parabolic arch peaking at the meeting stile (2D).
      const leafT = px < x0 + w / 2 ? (px - x0) / (w / 2) : 1 - (px - x0 - w / 2) / (w / 2);
      const topAt = springY + leafT * leafT * (2 - leafT) * archH * 0.5 + leafT * archH * 0.5;
      box(ctx, darkMetal, px, y0 + 0.36, z + 0.04, 0.1, topAt - y0 - 0.4, 0.1, {
        cast: false,
        name: 'GateBar',
      });
      if (k === 'royal-double-swing-gate') {
        const spear = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.32, 4), darkMetal);
        spear.position.set(px + 0.05, topAt + 0.1, z + 0.09);
        spear.rotation.y = Math.PI / 4;
        spear.name = 'FinialSpear';
        addObj(ctx, spear);
      }
    }
    const seg = 14;
    for (let i = 0; i < seg; i++) {
      const t0 = i / seg;
      const t1 = (i + 1) / seg;
      const archAt = (t: number) => {
        const lt = t < 0.5 ? t * 2 : 1 - (t - 0.5) * 2;
        return springY + lt * lt * (2 - lt) * archH * 0.5 + lt * archH * 0.5;
      };
      barBetween(
        ctx,
        darkMetal,
        x0 + w * t0,
        archAt(t0),
        x0 + w * t1,
        archAt(t1),
        z + 0.02,
        0.2,
        0.16,
        'ArchedTopRail'
      );
    }
    kickplate(x0, w, z + 0.08);
    if (k === 'royal-double-swing-gate') {
      const ringCount = Math.max(3, Math.min(6, Math.round(w / 3)));
      for (let ri = 0; ri < ringCount; ri++) {
        const cx = x0 + (w * (ri + 0.5)) / ringCount;
        for (const dir of [-1, 1]) {
          const scroll = new THREE.Mesh(
            new THREE.TorusGeometry(0.42, 0.06, 8, 20, Math.PI * 1.45),
            darkMetal
          );
          scroll.position.set(cx + dir * 0.44, y0 + h * 0.52, z + 0.14);
          scroll.rotation.z = dir > 0 ? 0.4 : Math.PI - 0.4;
          scroll.name = 'Scrollwork';
          addObj(ctx, scroll);
        }
      }
      for (const hx of [x0 + w / 2 - 0.42, x0 + w / 2 + 0.42]) {
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), brass);
        knob.position.set(hx, y0 + h * 0.44, z + 0.3);
        knob.name = 'Handle';
        addObj(ctx, knob);
      }
    }
    return;
  }
  if (k === 'picket-gate') {
    // Pointed pickets rising above two backing rails.
    box(ctx, wood, x0, y0 + h * 0.68, z - 0.08, w, 0.24, 0.14, { name: 'BackingRail' });
    box(ctx, wood, x0, y0 + h * 0.24, z - 0.08, w, 0.24, 0.14, { name: 'BackingRail' });
    for (let px = x0 + 0.14; px < x0 + w - 0.2; px += 0.44) {
      box(ctx, vwood, px, y0 + 0.12, z, 0.2, h - 0.42, 0.11, { name: 'Picket' });
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 4), vwood);
      tip.position.set(px + 0.1, y0 + h - 0.12, z + 0.055);
      tip.rotation.y = Math.PI / 4;
      tip.scale.z = 0.4;
      tip.name = 'PicketTip';
      addObj(ctx, tip);
    }
    box(ctx, darkMetal, x0 + w / 2 - 0.07, y0, z + 0.12, 0.14, h, 0.1, {
      cast: false,
      name: 'MeetingSeam',
    });
    for (const px of [x0 - 0.14, x0 + w - 0.14]) {
      box(ctx, wood, px, y0, z - 0.1, 0.28, h + 0.15, 0.28, { name: 'PicketPost' });
      box(ctx, wood, px - 0.06, y0 + h + 0.15, z - 0.16, 0.4, 0.14, 0.4, { name: 'PicketPostCap' });
    }
    for (const hy of [y0 + h * 0.78, y0 + h * 0.22]) {
      box(ctx, darkMetal, x0 + 0.1, hy, z + 0.14, 0.95, 0.15, 0.06, { cast: false, name: 'StrapHinge' });
    }
    box(ctx, darkMetal, x0 + w - 0.85, y0 + h * 0.52, z + 0.16, 0.6, 0.12, 0.08, { cast: false, name: 'ThumbLatch' });
    return;
  }
  if (k === 'garden-gate') {
    // Timber planks + ledges + signature Z diagonal brace.
    for (let px = x0 + 0.14; px < x0 + w - 0.5; px += 0.66) {
      box(ctx, vwood, px, y0 + 0.12, z, 0.56, h - 0.24, 0.12, { name: 'GardenPlank' });
    }
    box(ctx, wood, x0 + 0.08, y0 + h - 0.62, z + 0.14, w - 0.16, 0.34, 0.1, { name: 'LedgeRail' });
    box(ctx, wood, x0 + 0.08, y0 + 0.3, z + 0.14, w - 0.16, 0.34, 0.1, { name: 'LedgeRail' });
    barBetween(ctx, wood, x0 + 0.35, y0 + 0.55, x0 + w - 0.35, y0 + h - 0.85, z + 0.16, 0.34, 0.09, 'ZBrace');
    for (const hy of [y0 + h * 0.78, y0 + h * 0.22]) {
      box(ctx, darkMetal, x0 + 0.06, hy, z + 0.2, 1.15, 0.16, 0.07, {
        cast: false,
        name: 'StrapHinge',
      });
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 8, 20), darkMetal);
    ring.position.set(x0 + w - 0.55, y0 + h * 0.52, z + 0.3);
    ring.name = 'ThumbRing';
    addObj(ctx, ring);
    return;
  }
  if (k === 'wooden-plank-gate') {
    frameGate(x0, w, z, darkMetal);
    for (let px = x0 + 0.42; px < x0 + w - 0.75; px += 0.68) {
      box(ctx, vwood, px, y0 + 0.36, z + 0.03, 0.58, h - 0.68, 0.12, { name: 'WoodPlank' });
}
for (const ry of [y0 + h * 0.3, y0 + h * 0.7]) {
box(ctx, darkMetal, x0 + 0.34, ry, z + 0.17, w - 0.68, 0.22, 0.08, { cast: false, name: 'CrossBrace' });
}
box(ctx, darkMetal, x0 + w / 2 - 0.11, y0, z + 0.06, 0.22, h, 0.18, { name: 'MeetingStile' });
gateLock(x0 + w / 2 + 0.45, z);
return;
}

if (k === 'ms-wood-sliding-gate' || k === 'wood-steel-combo-gate') {
frameGate(x0, w, z, darkMetal);
if (k === 'ms-wood-sliding-gate') {
const bayCount = Math.max(2, Math.min(5, Math.round(w / 3.2)));
for (let b = 0; b < bayCount; b++) {
const bx = x0 + (w * b) / bayCount;
for (let py = y0 + 0.55; py < y0 + h - 0.65; py += 0.78) {
box(ctx, wood, bx + 0.24, py, z + 0.04, w / bayCount - 0.48, 0.62, 0.12, { name: 'WoodPlankPanel' });
}
if (b > 0) box(ctx, darkMetal, bx - 0.1, y0, z + 0.08, 0.2, h, 0.16, { name: 'BayPost' });
}
box(ctx, darkMetal, x0 + 0.2, y0 + h + 0.12, z + 0.1, w - 0.4, 0.14, 0.18, { name: 'TopGuideBar' });
trackAndRollers(x0, w, z);
box(ctx, flatMat(ctx, '#B9C2CC', 0.32, 0.85), x0 + w - 0.72, y0 + h * 0.36, z + 0.3, 0.1, h * 0.3, 0.1, {
cast: false,
name: 'PullHandle',
});
} else {
for (let px = x0 + 0.42; px < x0 + w / 2 - 0.55; px += 0.66) {
box(ctx, vwood, px, y0 + 0.36, z + 0.03, 0.56, h - 0.68, 0.12, { name: 'WoodPlank' });
}
for (let bi = 0; bi < 5; bi++) {
const bx = x0 + w / 2 + ((w / 2) * (bi + 0.5)) / 5;
box(ctx, darkMetal, bx - 0.05, y0 + 0.36, z + 0.03, 0.1, h - 0.68, 0.1, {
cast: false,
bevel: false,
name: 'GateBar',
});
}
box(ctx, darkMetal, x0 + w / 2 - 0.11, y0, z + 0.04, 0.22, h, 0.2, { name: 'MeetingStile' });
}
return;
}

if (k === 'ms-designer-gate') {
frameGate(x0, w, z, darkMetal);
bars(x0, w, z, 0.52, darkMetal);
const dw = Math.min(w * 0.2, 1.7);
const dh = Math.min(h * 0.3, 2.2);
const cx = x0 + w / 2;
const cy = y0 + h / 2;
barBetween(ctx, brass, cx, cy + dh, cx + dw, cy, z + 0.16, 0.13, 0.09, 'DesignerDiamond');
barBetween(ctx, brass, cx + dw, cy, cx, cy - dh, z + 0.16, 0.13, 0.09, 'DesignerDiamond');
barBetween(ctx, brass, cx, cy - dh, cx - dw, cy, z + 0.16, 0.13, 0.09, 'DesignerDiamond');
barBetween(ctx, brass, cx - dw, cy, cx, cy + dh, z + 0.16, 0.13, 0.09, 'DesignerDiamond');
return;
}

if (k === 'sliding-gate' || k === 'telescopic-sliding-gate' || k === 'cantilever-gate') {
if (k === 'telescopic-sliding-gate') {
frameGate(x0, w * 0.62, z + 0.34, darkMetal);
bars(x0, w * 0.62, z + 0.34, 0.52, darkMetal);
frameGate(x0 + w * 0.42, w * 0.58, z, darkMetal);
bars(x0 + w * 0.42, w * 0.58, z, 0.52, darkMetal);
trackAndRollers(x0, w * 0.62, z + 0.34);
trackAndRollers(x0 + w * 0.42, w * 0.58, z);
return;
}
if (k === 'cantilever-gate') {
const spanW = w * 0.7;
frameGate(x0, spanW, z, darkMetal);
bars(x0, spanW, z, 0.52, darkMetal);
box(ctx, darkMetal, x0, y0 + 0.02, z - 0.08, w, 0.42, 0.4, { name: 'CantileverBeam' });
const tailX = x0 + spanW;
box(ctx, darkMetal, tailX, y0 + h - 0.3, z, w - spanW, 0.3, 0.2, { name: 'TailTopRail' });
barBetween(ctx, darkMetal, tailX + 0.15, y0 + h - 0.45, x0 + w - 0.2, y0 + 0.45, z + 0.02, 0.16, 0.12, 'TailBrace');
for (const px of [tailX + (w - spanW) * 0.3, tailX + (w - spanW) * 0.75]) {
box(ctx, darkMetal, px - 0.32, y0 - 0.35, z - 0.22, 0.64, 0.55, 0.6, { name: 'RollerPedestal' });
for (const rz of [z - 0.12, z + 0.14]) {
cylinder(ctx, darkMetal, px, y0 + 0.32, rz, 0.17, 0.17, 0.1, 14, {
rotX: Math.PI / 2,
cast: false,
name: 'CarriageRoller',
});
}
}
box(ctx, darkMetal, x0 + w - 0.32, y0, z, 0.32, h, 0.24, { name: 'TailPost' });
return;
}
frameGate(x0, w, z, darkMetal);
bars(x0, w, z, 0.52, darkMetal);
box(ctx, darkMetal, x0 + 0.3, y0 + h * 0.54, z + 0.12, w - 0.6, 0.16, 0.08, { cast: false, name: 'MidRail' });
kickplate(x0, w, z + 0.06);
trackAndRollers(x0, w, z);
gateLock(x0 + w - 0.75, z);
cylinder(ctx, darkMetal, x0 + w - 0.35, y0 + h - 0.55, z + 0.32, 0.16, 0.16, 0.12, 14, {
rotX: Math.PI / 2,
cast: false,
name: 'TopGuideRoller',
});
return;
}

if (k === 'bi-fold-gate') {
const leaves = 4;
const leafW = w / leaves;
for (let i = 0; i < leaves; i++) {
const fold = i % 2 === 0 ? 0.55 : -0.55;
const leafGroup = new THREE.Group();
leafGroup.position.set(x0 + leafW * (i + 0.5), y0, z + Math.abs(fold) * 0.4);
leafGroup.rotation.y = fold;
(ctx.currentGroup ?? ctx.group).add(leafGroup);
const saved = ctx.currentGroup;
ctx.currentGroup = leafGroup;
box(ctx, darkMetal, -leafW / 2 + 0.07, 0, -0.07, 0.14, h, 0.14, { name: 'BiFoldStile' });
box(ctx, darkMetal, leafW / 2 - 0.21, 0, -0.07, 0.14, h, 0.14, { name: 'BiFoldStile' });
box(ctx, darkMetal, -leafW / 2 + 0.07, h - 0.3, -0.07, leafW - 0.14, 0.3, 0.14, { name: 'BiFoldRail' });
box(ctx, darkMetal, -leafW / 2 + 0.07, 0.08, -0.07, leafW - 0.14, 0.3, 0.14, { name: 'BiFoldRail' });
box(ctx, darkMetal, -leafW / 2 + 0.2, 0.38, -0.03, leafW - 0.4, Math.min(1.5, h * 0.24), 0.08, {
cast: false,
name: 'Kickplate',
});
for (let bx = -leafW / 2 + 0.45; bx < leafW / 2 - 0.25; bx += 0.5) {
box(ctx, darkMetal, bx - 0.045, 0.38, -0.045, 0.09, h - 0.85, 0.09, {
cast: false,
bevel: false,
name: 'GateBar',
});
}
ctx.currentGroup = saved;
}
trackAndRollers(x0, w, z + 0.2);
return;
}

// main-gate / double-swing-gate / wicket-gate / pedestrian-wicket-gate
const doubleLeaf = k === 'main-gate' || k === 'double-swing-gate';
frameGate(x0, w, z, darkMetal);
if (k === 'pedestrian-wicket-gate') {
for (let px = x0 + 0.5; px < x0 + w - 0.32; px += 0.52) {
box(ctx, darkMetal, px, y0 + 0.36, z + 0.03, 0.1, h - 1.75, 0.1, {
cast: false,
bevel: false,
name: 'GateBar',
});
}
for (let sy = y0 + h - 1.25; sy < y0 + h - 0.45; sy += 0.3) {
box(ctx, darkMetal, x0 + 0.34, sy, z + 0.14, w - 0.68, 0.17, 0.07, {
cast: false,
bevel: false,
name: 'HeaderSlat',
});
}
} else {
bars(x0, w, z, 0.52, darkMetal);
}
kickplate(x0, w, z + 0.06);
if (doubleLeaf) {
box(ctx, darkMetal, x0 + w / 2 - 0.13, y0, z + 0.04, 0.26, h, 0.22, { name: 'MeetingStile' });
if (k === 'double-swing-gate') {
box(ctx, darkMetal, x0 + w / 2 - 0.24, y0, z - 0.04, 0.48, h, 0.3, { name: 'CentrePost' });
box(ctx, darkMetal, x0 + 0.32, y0 + h * 0.44, z + 0.1, w - 0.64, 0.2, 0.1, { cast: false, name: 'LockRail' });
}
box(ctx, darkMetal, x0 + w / 2 - 0.2, y0 + h, z - 0.02, 0.4, 0.22, 0.34, { name: 'CentrePostCap' });
for (const hx of [x0 + w / 2 - 0.45, x0 + w / 2 + 0.45]) {
box(ctx, brass, hx - 0.05, y0 + h * 0.42, z + 0.28, 0.1, 0.85, 0.1, { cast: false, name: 'Handle' });
}
} else {
box(ctx, brass, x0 + w - 0.68, y0 + h * 0.46, z + 0.26, 0.1, 0.7, 0.1, { cast: false, name: 'Handle' });
}
gateLock(doubleLeaf ? x0 + w / 2 + 0.62 : x0 + w - 0.85, z);
}

// ---------------------------------------------------------------------------
// 3. Structural & Projections (27 kinds)
// ---------------------------------------------------------------------------

export function buildStructural(ctx: BuildCtx, el: FacadeElement): void {
const D = faceZFor(ctx, el);
const x0 = el.xInches * IN;
const y0 = el.yInches * IN;
const w = el.widthInches * IN;
const h = el.heightInches * IN;
const depth = elementDepthFt(el);
const k = el.kind;
const color = customColor(el, DEFAULT_WALL_COLOR);
const wall = wallMat(ctx, color, undefined, w, h);
const trim = flatMat(ctx, SLAB_COLOR, 0.6);
const z0 = D + 0.03;

if (k === 'round-column') {
const r = w / 2;
cylinder(ctx, wall, x0 + r, y0 + 0.3, D + depth / 2 + 0.1, r, r, h - 0.6, 20, { name: 'RoundColumn' });
box(ctx, trim, x0 - 0.12, y0 + h - 0.32, z0, w + 0.24, 0.32, depth + 0.3, { name: 'Capital' });
box(ctx, trim, x0 - 0.12, y0, z0, w + 0.24, 0.32, depth + 0.3, { name: 'ColumnBase' });
return;
}

if (k === 'square-column' || k === 'pilaster') {
box(ctx, wall, x0, y0 + 0.32, z0, w, h - 0.64, depth, { name: k === 'pilaster' ? 'Pilaster' : 'SquareColumn' });
box(ctx, trim, x0 - 0.14, y0 + h - 0.34, z0, w + 0.28, 0.34, depth + 0.22, { name: 'Capital' });
box(ctx, trim, x0 - 0.14, y0, z0, w + 0.28, 0.34, depth + 0.22, { name: 'ColumnBase' });
box(ctx, flatMat(ctx, shadeHex(color, 0.7), 0.9), x0 + w * 0.14, y0 + 0.62, z0 + depth, w * 0.72, 0.07, 0.05, {
cast: false,
bevel: false,
name: 'ColumnPanelMoulding',
});
box(ctx, flatMat(ctx, shadeHex(color, 0.7), 0.9), x0 + w * 0.14, y0 + h - 0.72, z0 + depth, w * 0.72, 0.07, 0.05, {
cast: false,
bevel: false,
name: 'ColumnPanelMoulding',
});
if (k === 'pilaster') {
const flute = flatMat(ctx, shadeHex(color, 0.72), 0.85);
for (const fx of [0.36, 0.64]) {
box(ctx, flute, x0 + w * fx - 0.04, y0 + 0.7, z0 + depth, 0.08, h - 1.4, 0.05, {
cast: false,
bevel: false,
name: 'PilasterFlute',
});
}
}
return;
}

if (k === 'column-capital') {
box(ctx, trim, x0 - 0.16, y0 + h - 0.3, z0, w + 0.32, 0.3, depth + 0.36, { name: 'Abacus' });
cylinder(ctx, wall, x0 + w / 2, y0 + h * 0.34, D + depth / 2 + 0.08, w * 0.52, w * 0.3, h * 0.42, 16, {
name: 'Echinus',
});
cylinder(ctx, trim, x0 + w / 2, y0 + h * 0.26, D + depth / 2 + 0.08, w * 0.34, w * 0.34, 0.16, 16, {
name: 'AstragalRing',
});
cylinder(ctx, wall, x0 + w / 2, y0, D + depth / 2 + 0.08, w * 0.3, w * 0.3, h * 0.26, 16, { name: 'SeatCollar' });
return;
}

if (k === 'arch') {
extrudeShape(ctx, flatMat(ctx, shadeHex(color, 0.82), 0.85), archRingShape(w - 0.5, h - 0.25, 0.28), x0 + 0.25, y0, z0, 0.14, 'ArchReveal');
extrudeShape(ctx, wall, archRingShape(w, h, Math.min(0.62, w * 0.16)), x0, y0, z0 + 0.12, depth, 'ArchFrame');
const springY = y0 + Math.max(0, h - w / 2);
box(ctx, trim, x0 - 0.08, springY - 0.16, z0 + 0.1, 0.78, 0.32, depth + 0.12, { name: 'Impost' });
box(ctx, trim, x0 + w - 0.7, springY - 0.16, z0 + 0.1, 0.78, 0.32, depth + 0.12, { name: 'Impost' });
box(ctx, trim, x0 + w / 2 - 0.26, y0 + h - 0.72, z0 + depth + 0.1, 0.52, 0.78, 0.16, { name: 'Keystone' });
return;
}

if (k === 'sunshade-chajja') {
const slab = box(ctx, trim, x0, y0 + h - 0.42, D, w, 0.3, 2.0, { name: 'ChajjaSlab' });
slab.rotation.x = 0.16;
slab.position.y = y0 + h - 0.3;
box(ctx, flatMat(ctx, shadeHex(SLAB_COLOR, 0.82), 0.7), x0, y0 + h - 0.78, D + 1.72, w, 0.34, 0.24, {
name: 'ChajjaFascia',
});
for (const cx of [x0 + w * 0.12, x0 + w * 0.88]) {
barBetween3D(ctx, trim, cx, y0, D + 0.1, cx, y0 + h - 0.55, D + 1.45, 0.3, 'ChajjaCorbel');
}
return;
}

if (k === 'cantilever-slab-projection' || k === 'cantilever-slab-leds') {
box(ctx, trim, x0, y0 + h - 0.5, D, w, 0.5, 2.3, { name: 'CantileverSlab' });
const haunch = box(ctx, flatMat(ctx, shadeHex(SLAB_COLOR, 0.88), 0.7), x0, y0, D, w, 0.34, 2.1, {
name: 'HaunchedSoffit',
});
haunch.rotation.x = -0.34;
haunch.position.set(x0 + w / 2, y0 + h - 0.78, D + 1.05);
if (k === 'cantilever-slab-projection') {
box(ctx, wall, x0, y0 + h * 0.42, D + 2.02, w, h * 0.58 - 0.5, 0.28, { name: 'CantileverFascia' });
box(ctx, trim, x0, y0, D, w, 0.3, 0.5, { name: 'RootBand' });
}
if (k === 'cantilever-slab-leds') {
box(ctx, glowMat(ctx), x0 + 0.25, y0 + h - 0.62, D + 2.02, w - 0.5, 0.09, 0.12, {
cast: false,
bevel: false,
name: 'LedStrip',
});
for (let px = x0 + w / 6; px < x0 + w - 0.3; px += w / 3) {
cylinder(ctx, glowMat(ctx), px, y0 + h - 0.72, D + 1.5, 0.14, 0.2, 0.12, 12, { cast: false, name: 'LedSpot' });
}
}
return;
}

if (k === 'vertical-ms-louver-fins') {
const metal = flatMat(ctx, customColor(el, METAL_COLOR), 0.4, 0.7);
box(ctx, metal, x0, y0 + h - 0.24, z0, w, 0.24, 0.95, { name: 'HeaderChannel' });
box(ctx, metal, x0, y0, z0, w, 0.24, 0.95, { name: 'HeaderChannel' });
for (let fx = x0 + 0.12; fx < x0 + w - 0.1; fx += 0.6) {
box(ctx, metal, fx, y0 + 0.2, z0 + 0.06, 0.12, h - 0.4, 0.85, { bevel: false, name: 'LouverFin' });
}
return;
}

if (k === 'decorative-rafters') {
const wood = texturedMat(ctx, 'wood', customColor(el, '#E8EDF3'), 0.6, h, 0.7);
box(ctx, wood, x0, y0 + h - 0.34, z0, w, 0.34, 0.5, { name: 'RafterBeam' });
for (let rx = x0 + 0.15; rx < x0 + w - 0.3; rx += 1.2) {
box(ctx, wood, rx, y0, z0, 0.5, h - 0.3, 1.15, { name: 'RafterTail' });
}
return;
}

if (k === 'pergola') {
const wood = texturedMat(ctx, 'wood', customColor(el, '#EAEFF5'), w, 0.5, 0.7);
for (const px of [x0 + 0.2, x0 + w - 0.2]) {
box(ctx, wood, px - 0.15, y0, D + 2.0, 0.3, h, 0.3, { name: 'PergolaPost' });
}
box(ctx, wood, x0, y0 + h - 0.62, D + 1.85, w, 0.34, 0.4, { name: 'PergolaBeam' });
for (let sx = x0; sx < x0 + w; sx += 1.2) {
box(ctx, wood, sx, y0 + h - 0.3, D, 0.55, 0.3, 2.5, { name: 'PergolaRafter' });
}
return;
}

if (k === 'plinth-steps') {
const stepMat = texturedMat(ctx, 'stone', '#D8D2C4', w, 0.5, 0.85);
const steps = 3;
for (let i = 0; i < steps; i++) {
box(ctx, stepMat, x0, y0, D + (steps - 1 - i) * 0.95, w, (h * (i + 1)) / steps, 0.95, { name: 'PlinthStep' });
}
return;
}

if (k === 'horizontal-band' || k === 'continuous-lintel-band') {
box(ctx, wall, x0, y0, z0, w, h, depth, { name: 'Band' });
return;
}

if (k === 'cornice' || k === 'architrave-band') {
const tiers = 3;
for (let i = 0; i < tiers; i++) {
const th2 = h / tiers;
box(ctx, i === tiers - 1 ? trim : wall, x0 - i * 0.09, y0 + i * th2, z0, w + i * 0.18, th2, depth + i * 0.18, {
name: 'CorniceTier',
});
}
if (k === 'architrave-band') {
for (const ex of [x0, x0 + w - 0.3]) {
box(ctx, trim, ex, y0, z0, 0.3, h, depth + 0.2, { name: 'ArchitraveEar' });
}
}
return;
}

if (k === 'vertical-fin') {
box(ctx, wall, x0, y0, z0, w, h, Math.max(depth, 0.9), { name: 'VerticalFin' });
box(ctx, trim, x0 - 0.04, y0 + h - 0.14, z0, w + 0.08, 0.14, Math.max(depth, 0.9) + 0.1, {
cast: false,
name: 'FinCap',
});
return;
}

if (k === 'drop-wall') {
box(ctx, wall, x0, y0, z0, w, h, depth, { name: 'DropWall' });
box(ctx, flatMat(ctx, shadeHex(color, 0.62), 0.9), x0, y0 + h - 0.22, z0 + depth, w, 0.22, 0.05, {
cast: false,
bevel: false,
name: 'SoffitShadow',
});
box(ctx, trim, x0, y0, z0, w, 0.18, depth + 0.14, { name: 'DropWallLip' });
return;
}

if (k === 'wall-base-mass') {
const m = claddingMatFor(ctx, el);
box(ctx, m, x0, y0 + 0.3, z0, w, h - 0.3, Math.max(depth, 1.1), { name: 'WallBaseMass' });
box(ctx, trim, x0 - 0.1, y0 + h - 0.24, z0, w + 0.2, 0.24, Math.max(depth, 1.1) + 0.24, { name: 'CopingTrim' });
box(ctx, flatMat(ctx, shadeHex(color, 0.7), 0.9), x0, y0, z0, w, 0.3, Math.max(depth, 1.1) + 0.1, {
name: 'BaseReveal',
});
return;
}

if (k === 'c-channel-box-band') {
const band = Math.min(0.85, Math.min(w, h) * 0.16);
const frameMat = flatMat(ctx, customColor(el, '#A6ABB0'), 0.55, 0.25);
const fd = Math.max(depth, 0.85);
box(ctx, frameMat, x0, y0 + h - band, z0, w, band, fd, { name: 'BoxBandTop' });
box(ctx, frameMat, x0, y0, z0, w, band, fd, { name: 'BoxBandBottom' });
box(ctx, frameMat, x0, y0 + band, z0, band, h - band * 2, fd, { name: 'BoxBandSide' });
box(ctx, frameMat, x0 + w - band, y0 + band, z0, band, h - band * 2, fd, { name: 'BoxBandSide' });
const inner = flatMat(ctx, shadeHex(color, 0.72), 0.7);
box(ctx, inner, x0 + band, y0 + h - band - 0.16, z0 + fd - 0.2, w - band * 2, 0.16, 0.2, {
cast: false,
name: 'BoxBandSoffit',
});
return;
}

if (k === 'beam-projection' || k === 'drop-beam') {
const beamMat = k === 'drop-beam' ? flatMat(ctx, customColor(el, '#9AA3AD'), 0.85) : wall;
const beamDepth = k === 'drop-beam' ? depth + 0.75 : depth + 0.35;
box(ctx, beamMat, x0, y0 + 0.34, z0, w, h - 0.34, beamDepth, { name: 'BeamFascia' });
box(ctx, flatMat(ctx, shadeHex(color, 0.8), 0.85), x0, y0 + h - 0.18, z0 + depth + 0.35, w, 0.12, 0.05, {
cast: false,
bevel: false,
name: 'SlabReveal',
});
for (const cx of [x0 + w * 0.08, x0 + w * 0.92]) {
if (k === 'drop-beam') {
box(ctx, beamMat, cx - 0.3, y0, z0, 0.6, 0.34, beamDepth - 0.25, { name: 'SteppedCorbel' });
box(ctx, beamMat, cx - 0.24, y0 + 0.34, z0, 0.48, 0.34, beamDepth - 0.1, { name: 'SteppedCorbel' });
} else {
barBetween3D(ctx, wall, cx, y0, z0 + 0.1, cx, y0 + 0.72, z0 + depth + 0.2, 0.42, 'BeamCorbel');
}
}
return;
}

if (k === 'plinth-band') {
const ashlar = texturedMat(ctx, 'stone', color, w, h, 0.9);
box(ctx, ashlar, x0, y0 + 0.34, z0, w, h - 0.58, depth, { name: 'PlinthBand' });
box(ctx, trim, x0 - 0.06, y0 + h - 0.26, z0, w + 0.12, 0.26, depth + 0.2, { name: 'PlinthCoping' });
box(ctx, flatMat(ctx, shadeHex(color, 0.58), 0.95), x0, y0, z0, w, 0.34, depth + 0.08, { name: 'SkirtingToe' });
return;
}

if (k === 'corner-pillar-groove') {
box(ctx, wall, x0, y0 + 0.36, z0, w, h - 0.72, Math.max(depth, 0.85), { name: 'CornerPillar' });
box(ctx, trim, x0 - 0.14, y0 + h - 0.38, z0, w + 0.28, 0.38, Math.max(depth, 0.85) + 0.24, { name: 'PillarCap' });
box(ctx, trim, x0 - 0.14, y0, z0, w + 0.28, 0.36, Math.max(depth, 0.85) + 0.24, { name: 'PillarBase' });
const groove = flatMat(ctx, shadeHex(color, 0.5), 0.9);
for (const fx of [0.28, 0.5, 0.72]) {
box(ctx, groove, x0 + w * fx - 0.05, y0 + 0.6, z0 + Math.max(depth, 0.85), 0.1, h - 1.2, 0.05, {
cast: false,
bevel: false,
name: 'PillarGroove',
});
}
return;
}

if (k === 'stone-quoin-corner') {
const stone = texturedMat(ctx, 'stone', customColor(el, '#D8C6A8'), 1.6, 0.8, 0.9);
const rows = Math.max(3, Math.round(h / 0.95));
for (let i = 0; i < rows; i++) {
const bh = h / rows;
const long = i % 2 === 0;
box(ctx, stone, x0, y0 + i * bh + 0.04, z0, long ? w : w * 0.62, bh - 0.08, Math.max(depth, 0.5), {
name: 'QuoinBlock',
});
box(
ctx,
stone,
ctx.side === 'right' ? x0 : x0 + w - 0.42,
y0 + i * bh + 0.04,
z0,
0.42,
bh - 0.08,
Math.max(depth, 0.5) + (long ? 0.55 : 1.05),
{ name: 'QuoinReturn' }
);
}
return;
}

if (k === 'corner-column-cladding') {
const clad = claddingMatFor(ctx, el);
box(ctx, clad, x0, y0, z0, w, h - 0.55, Math.max(depth, 0.55), { name: 'CornerColumnWrap' });
box(ctx, clad, ctx.side === 'right' ? x0 : x0 + w - 0.4, y0, z0, 0.4, h - 0.55, Math.max(depth, 0.55) + 1.15, {
name: 'CornerReturn',
});
box(ctx, trim, x0 - 0.12, y0 + h - 0.55, z0, w + 0.24, 0.55, Math.max(depth, 0.55) + 0.24, { name: 'CapitalBand' });
return;
}

if (k === 'stepped-parapet-band') {
for (let i = 0; i < 3; i++) {
const sw = w / 3;
const sh = h * (0.45 + i * 0.275);
box(ctx, wall, x0 + i * sw, y0, z0, sw, sh, Math.max(depth, 0.55), { name: 'ParapetStep' });
box(ctx, trim, x0 + i * sw - 0.05, y0 + sh - 0.16, z0, sw + 0.1, 0.16, Math.max(depth, 0.55) + 0.16, {
name: 'StepCoping',
});
}
return;
}

box(ctx, wall, x0, y0, z0, w, h, depth, { name: 'Projection' });
}

// ---------------------------------------------------------------------------
// 4. Extras (22 kinds — lighting, utilities, canopies, street furniture)
// ---------------------------------------------------------------------------

export function buildExtra(ctx: BuildCtx, el: FacadeElement): void {
const D = ctx.depth;
const x0 = el.xInches * IN;
const y0 = el.yInches * IN;
const w = el.widthInches * IN;
const h = el.heightInches * IN;
const k = el.kind;
const color = customColor(el, DEFAULT_WALL_COLOR);
const metal = flatMat(ctx, METAL_COLOR, 0.42, 0.7);
const z0 = D + 0.03;

if (k === 'rainwater-pipe') {
cylinder(ctx, flatMat(ctx, color, 0.6, 0.2), x0 + w / 2, y0 + 0.55, D + 0.32, 0.17, 0.17, h - 0.9, 12, {
name: 'Downpipe',
});
box(ctx, flatMat(ctx, shadeHex(color, 0.8), 0.65), x0 + w / 2 - 0.42, y0 + h - 0.75, D + 0.05, 0.84, 0.75, 0.62, {
name: 'HopperHead',
});
const shoe = cylinder(ctx, flatMat(ctx, color, 0.6, 0.2), x0 + w / 2, y0 + 0.1, D + 0.55, 0.17, 0.17, 0.95, 12, {
name: 'PipeShoe',
});
shoe.rotation.x = 0.7;
shoe.position.set(x0 + w / 2, y0 + 0.38, D + 0.52);
return;
}

if (k === 'exhaust-fan') {
const Fz = faceZFor(ctx, el);
const cx = x0 + w / 2;
const cy = y0 + h / 2;
const R = Math.min(w, h) / 2;
const frameMat = flatMat(ctx, customColor(el, '#F1F5F9'), 0.55, 0.15);
const grilleMat = flatMat(ctx, '#8A94A3', 0.45, 0.55);
cylinder(ctx, flatMat(ctx, '#1F242B', 0.95), cx, cy, Fz + 0.06, R * 0.86, R * 0.86, 0.1, 20, {
rotX: Math.PI / 2,
cast: false,
name: 'FanRecess',
});
const bladeMat = flatMat(ctx, '#4B5563', 0.7, 0.2);
for (let i = 0; i < 5; i++) {
const a = (i / 5) * Math.PI * 2;
const blade = box(ctx, bladeMat, 0, 0, 0, R * 0.34, R * 0.62, 0.04, { cast: false, bevel: false, name: 'FanBlade' });
blade.position.set(cx + Math.cos(a) * R * 0.42, cy + Math.sin(a) * R * 0.42, Fz + 0.14);
blade.rotation.z = a + 0.7;
}
for (const ratio of [0.78, 0.56, 0.36]) {
const ring = new THREE.Mesh(new THREE.TorusGeometry(R * 0.86 * ratio, Math.max(0.025, R * 0.035), 8, 32), grilleMat);
ring.position.set(cx, cy, Fz + 0.22);
ring.name = 'FanGrilleRing';
addObj(ctx, ring);
}
for (let i = 0; i < 8; i++) {
const a = (i / 8) * Math.PI * 2;
const spoke = box(ctx, grilleMat, 0, 0, 0, R * 0.86, Math.max(0.04, R * 0.05), 0.04, {
cast: false,
bevel: false,
name: 'FanSpoke',
});
spoke.position.set(cx + Math.cos(a) * R * 0.43, cy + Math.sin(a) * R * 0.43, Fz + 0.22);
spoke.rotation.z = a;
}
const frame = new THREE.Mesh(new THREE.TorusGeometry(R * 0.93, R * 0.09, 10, 36), frameMat);
frame.position.set(cx, cy, Fz + 0.16);
frame.castShadow = true;
frame.name = 'FanFrameRing';
addObj(ctx, frame);
cylinder(ctx, flatMat(ctx, '#374151', 0.55, 0.3), cx, cy, Fz + 0.22, R * 0.2, R * 0.2, 0.16, 16, {
rotX: Math.PI / 2,
cast: false,
name: 'FanHub',
});
return;
}

if (k === 'ac-outdoor-unit') {
const Fz = faceZFor(ctx, el);
const bodyCol = customColor(el, '#EDE6D6');
const body = flatMat(ctx, bodyCol, 0.6, 0.2);
const shade = flatMat(ctx, shadeHex(bodyCol, 0.82), 0.65, 0.2);
const bracketH = Math.min(0.42, h * 0.16);
const boxY = y0 + bracketH;
const boxH = Math.max(0.5, h - bracketH);
const bodyZ = Fz + 0.22;
const bodyD = 1.02;
const frontZ = bodyZ + bodyD;

box(ctx, body, x0, boxY, bodyZ, w, boxH, bodyD, { name: 'AcUnit' });
box(ctx, shade, x0 - 0.05, boxY + boxH - 0.14, bodyZ - 0.04, w + 0.1, 0.16, bodyD + 0.1, { name: 'AcTopLid' });
const fanCx = x0 + w * 0.34;
const fanCy = boxY + boxH * 0.5;
const acR = Math.min(w * 0.27, boxH * 0.4);
cylinder(ctx, flatMat(ctx, '#2B3138', 0.9), fanCx, fanCy, frontZ + 0.02, acR, acR, 0.08, 20, {
  rotX: Math.PI / 2,
  cast: false,
  name: 'AcFanRecess',
});
const bladeMat = flatMat(ctx, '#4B5563', 0.7, 0.25);
for (let i = 0; i < 3; i++) {
  const a = (i / 3) * Math.PI * 2 + 0.5;
  const blade = box(ctx, bladeMat, 0, 0, 0, acR * 0.42, acR * 0.85, 0.04, {
    cast: false,
    bevel: false,
    name: 'AcFanBlade',
  });
  blade.position.set(fanCx + Math.cos(a) * acR * 0.48, fanCy + Math.sin(a) * acR * 0.48, frontZ + 0.07);
  blade.rotation.z = a + 0.65;
}
for (const ratio of [0.82, 0.58, 0.34]) {
  const ring = new THREE.Mesh(new THREE.TorusGeometry(acR * ratio, 0.028, 8, 28), flatMat(ctx, '#7C8794', 0.5, 0.4));
  ring.position.set(fanCx, fanCy, frontZ + 0.12);
  ring.name = 'AcGrilleRing';
  addObj(ctx, ring);
}
for (const deg of [0, 45, 90, 135]) {
  const a = (deg * Math.PI) / 180;
  barBetween(
    ctx,
    flatMat(ctx, '#7C8794', 0.5, 0.4),
    fanCx - Math.cos(a) * acR,
    fanCy - Math.sin(a) * acR,
    fanCx + Math.cos(a) * acR,
    fanCy + Math.sin(a) * acR,
    frontZ + 0.12,
    0.045,
    0.04,
    'AcGrilleSpoke'
  );
}
cylinder(ctx, shade, fanCx, fanCy, frontZ + 0.1, acR * 0.2, acR * 0.2, 0.14, 14, {
  rotX: Math.PI / 2,
  cast: false,
  name: 'AcFanHub',
});
box(ctx, shade, x0 + w * 0.68, boxY + 0.06, frontZ - 0.02, 0.05, boxH - 0.24, 0.05, { cast: false, bevel: false, name: 'AcServiceSeam' });
box(ctx, shade, x0 + w * 0.74, boxY + boxH * 0.72, frontZ, w * 0.2, boxH * 0.14, 0.04, { cast: false, bevel: false, name: 'AcRatingPlate' });
for (let i = 0; i < 3; i++) {
  box(ctx, flatMat(ctx, '#6B7280', 0.6, 0.3), x0 + w * 0.74, boxY + boxH * (0.42 + i * 0.1), frontZ, w * 0.2, 0.05, 0.04, {
    cast: false,
    bevel: false,
    name: 'AcIntakeSlot',
  });
}
for (const fx of [0.78, 0.9]) {
  cylinder(ctx, metal, x0 + w * fx, boxY + 0.2, frontZ + 0.05, 0.085, 0.085, 0.14, 12, {
    rotX: Math.PI / 2,
    cast: false,
    name: 'AcValveCap',
  });
}
barBetween3D(ctx, metal, x0 + w - 0.12, boxY + 0.24, frontZ - 0.2, x0 + w + 0.16, y0 + 0.12, Fz + 0.3, 0.09, 'AcRefrigerantPipe');
barBetween3D(ctx, flatMat(ctx, '#C9C2B2', 0.8), x0 + w - 0.24, boxY + 0.16, frontZ - 0.3, x0 + w + 0.05, y0 + 0.06, Fz + 0.2, 0.07, 'AcDrainPipe');
for (const bx of [x0 + w * 0.14, x0 + w * 0.86]) {
  box(ctx, metal, bx - 0.16, y0 + 0.04, Fz + 0.02, 0.32, bracketH + 0.34, 0.08, { name: 'AcWallPlate' });
  box(ctx, metal, bx - 0.07, y0 + bracketH - 0.08, Fz + 0.06, 0.14, 0.1, bodyD + 0.18, { name: 'AcBracketArm' });
  barBetween3D(ctx, metal, bx, y0 + 0.06, Fz + 0.12, bx, y0 + bracketH - 0.04, frontZ - 0.14, 0.11, 'AcBracket');
  box(ctx, flatMat(ctx, '#2B2620', 0.9), bx - 0.18, boxY - 0.07, bodyZ + 0.24, 0.36, 0.08, 0.6, { cast: false, name: 'AcFootPad' });
}
return;
}

if (k === 'ac-grill-enclosure') {
box(ctx, flatMat(ctx, '#D7DBDE', 0.65, 0.2), x0 + 0.25, y0 + 0.3, D + 0.2, w - 0.5, h - 0.75, 0.95, {
name: 'AcUnitBehindGrill',
});
louverPanel(ctx, x0, y0 + 0.18, D + 1.3, w, h - 0.36, customColor(el, '#9AA3AD'), 0.16);
for (const sx of [x0, x0 + w - 0.12]) {
for (let sy = y0 + 0.45; sy < y0 + h - 0.3; sy += 0.42) {
box(ctx, flatMat(ctx, customColor(el, '#9AA3AD'), 0.6, 0.35), sx, sy, D + 0.15, 0.12, 0.07, 1.2, {
cast: false,
bevel: false,
name: 'GrillSideBlade',
});
}
}
box(ctx, metal, x0 - 0.06, y0 + h - 0.2, D + 0.08, w + 0.12, 0.2, 1.42, { name: 'GrillTop' });
return;
}

if (k === 'cctv-camera') {
box(ctx, flatMat(ctx, '#E8EDF3', 0.55), x0 + w / 2 - 0.22, y0 + h * 0.55, D + 0.03, 0.44, 0.7, 0.14, { name: 'CameraMount' });
barBetween3D(ctx, metal, x0 + w / 2, y0 + h * 0.72, D + 0.15, x0 + w / 2, y0 + h * 0.5, D + 0.85, 0.11, 'CameraArm');
const body = cylinder(ctx, flatMat(ctx, '#F1F5F9', 0.5, 0.1), x0 + w / 2, y0 + h * 0.3, D + 0.95, 0.21, 0.24, 0.95, 14, {
name: 'CameraBody',
});
body.rotation.x = Math.PI / 2.35;
body.position.set(x0 + w / 2, y0 + h * 0.42, D + 1.0);
const lens = cylinder(ctx, flatMat(ctx, '#14181E', 0.35, 0.4), x0 + w / 2, y0 + h * 0.42 - 0.3, D + 1.42, 0.15, 0.15, 0.08, 14, {
cast: false,
name: 'CameraLens',
});
lens.rotation.x = Math.PI / 2.35;
lens.position.set(x0 + w / 2, y0 + h * 0.42 - 0.3, D + 1.42);
return;
}

if (k === 'wall-light') {
box(ctx, flatMat(ctx, customColor(el, '#F4F6F9'), 0.55, 0.3), x0 + w * 0.14, y0 + h * 0.14, D + 0.05, w * 0.72, h * 0.72, 0.42, {
name: 'LightHousing',
});
box(ctx, glowMat(ctx), x0 + w * 0.26, y0 + h * 0.26, D + 0.47, w * 0.48, h * 0.48, 0.08, {
cast: false,
bevel: false,
name: 'LightLens',
});
return;
}

if (k === 'up-down-light') {
box(ctx, metal, x0 + w / 2 - 0.3, y0 + h * 0.42, D + 0.03, 0.6, h * 0.16, 0.3, { name: 'SconceMount' });
cylinder(ctx, flatMat(ctx, '#2F3644', 0.45, 0.7), x0 + w / 2, y0 + h * 0.18, D + 0.48, 0.24, 0.24, h * 0.64, 16, {
name: 'SconceBody',
});
cylinder(ctx, glowMat(ctx), x0 + w / 2, y0 + h * 0.82, D + 0.48, 0.19, 0.19, 0.07, 16, { cast: false, name: 'UpGlow' });
cylinder(ctx, glowMat(ctx), x0 + w / 2, y0 + h * 0.12, D + 0.48, 0.19, 0.19, 0.07, 16, { cast: false, name: 'DownGlow' });
return;
}

if (k === 'concealed-light') {
box(ctx, flatMat(ctx, shadeHex(color, 0.7), 0.9), x0, y0 + h * 0.3, z0, w, h * 0.4, 0.3, { name: 'CoveChannel' });
box(ctx, glowMat(ctx), x0 + 0.12, y0 + h * 0.44, z0 + 0.3, w - 0.24, 0.1, 0.07, {
cast: false,
bevel: false,
name: 'LedStrip',
});
return;
}

if (k === 'balcony-ceiling-light') {
cylinder(ctx, metal, x0 + w / 2, y0 + h - 0.35, D + 0.8, 0.07, 0.07, 0.35, 12, { name: 'Stem' });
cylinder(ctx, flatMat(ctx, '#F1F5F9', 0.55), x0 + w / 2, y0 + h - 0.62, D + 0.8, 0.52, 0.34, 0.3, 16, {
name: 'CeilingDisc',
});
cylinder(ctx, glowMat(ctx), x0 + w / 2, y0 + h - 0.7, D + 0.8, 0.4, 0.4, 0.08, 16, { cast: false, name: 'DownGlow' });
return;
}

if (k === 'nameplate-plaque' || k === 'house-number-plaque') {
const plaqueCol = k === 'house-number-plaque' ? '#2B2F36' : customColor(el, '#8A6B4A');
const plaqueMat =
k === 'house-number-plaque' ? flatMat(ctx, plaqueCol, 0.45, 0.4) : texturedMat(ctx, 'wood', plaqueCol, w, h, 0.65);
box(ctx, plaqueMat, x0, y0, D + 0.16, w, h, 0.16, { name: 'Plaque' });
const stud = flatMat(ctx, '#B9C2CC', 0.35, 0.85);
for (const [sx, sy] of [
[x0 + 0.22, y0 + h - 0.22],
[x0 + w - 0.22, y0 + h - 0.22],
[x0 + 0.22, y0 + 0.22],
[x0 + w - 0.22, y0 + 0.22],
]) {
cylinder(ctx, stud, sx, sy, D + 0.36, 0.07, 0.07, 0.12, 12, { rotX: Math.PI / 2, cast: false, name: 'StandoffStud' });
}
const engrave = flatMat(ctx, k === 'house-number-plaque' ? '#E8C87A' : '#F2E8D5', 0.6);
if (k === 'house-number-plaque') {
box(ctx, engrave, x0 + w * 0.3, y0 + h * 0.28, D + 0.32, 0.16, h * 0.44, 0.05, { cast: false, bevel: false, name: 'Numeral' });
box(ctx, engrave, x0 + w * 0.56, y0 + h * 0.28, D + 0.32, w * 0.2, 0.16, 0.05, { cast: false, bevel: false, name: 'Numeral' });
box(ctx, engrave, x0 + w * 0.56, y0 + h * 0.48, D + 0.32, w * 0.2, 0.14, 0.05, { cast: false, bevel: false, name: 'Numeral' });
box(ctx, engrave, x0 + w * 0.56, y0 + h * 0.66, D + 0.32, w * 0.2, 0.14, 0.05, { cast: false, bevel: false, name: 'Numeral' });
} else {
for (let i = 0; i < 3; i++) {
box(ctx, engrave, x0 + w * 0.18, y0 + h * (0.68 - i * 0.22), D + 0.32, w * (0.64 - i * 0.12), 0.09, 0.05, {
cast: false,
bevel: false,
name: 'EngravedLine',
});
}
}
return;
}

if (k === 'planter-box' || k === 'wall-mounted-planter') {
if (k === 'wall-mounted-planter') {
const troughMat = texturedMat(ctx, 'terracotta', customColor(el, '#B55D45'), w, h, 0.9);
box(ctx, troughMat, x0, y0 + h * 0.18, D + 0.25, w, h * 0.42, 0.95, { name: 'WallTrough' });
box(ctx, flatMat(ctx, '#4A3826', 1), x0 + 0.12, y0 + h * 0.6, D + 0.37, w - 0.24, 0.12, 0.71, {
cast: false,
bevel: false,
name: 'Soil',
});
for (const bx of [x0 + w * 0.15, x0 + w * 0.85]) {
barBetween3D(ctx, metal, bx, y0 + h * 0.02, D + 0.1, bx, y0 + h * 0.3, D + 0.95, 0.09, 'TroughBracket');
}
for (let px = x0 + 0.7; px < x0 + w - 0.4; px += 1.3) {
shrub(ctx, px, y0 + h * 0.82, D + 0.72, 0.58);
}
} else {
const potMat = texturedMat(ctx, 'terracotta', '#B55D45', w, h, 0.9);
box(ctx, potMat, x0, y0, z0 + 0.2, w, h * 0.72, 1.25, { name: 'PlanterBox' });
box(ctx, flatMat(ctx, '#4A3826', 1), x0 + 0.14, y0 + h * 0.72, z0 + 0.34, w - 0.28, 0.14, 0.97, {
cast: false,
bevel: false,
name: 'Soil',
});
for (let px = x0 + 0.7; px < x0 + w - 0.4; px += 1.35) {
shrub(ctx, px, y0 + h * 0.72 + 0.5, z0 + 0.82, 0.6);
}
}
return;
}

if (k === 'guard-room') {
const roomD = 4.2;
box(ctx, wallMat(ctx, color, undefined, w, h), x0, y0 + 0.4, D - 0.6, w, h - 1.0, roomD, { name: 'GuardRoom' });
box(ctx, flatMat(ctx, '#3A3F47', 0.65), x0 - 0.4, y0 + h - 0.6, D - 1.0, w + 0.8, 0.4, roomD + 0.8, {
name: 'GuardRoofSlab',
});
box(ctx, flatMat(ctx, shadeHex(color, 0.75), 0.9), x0 - 0.15, y0, D - 0.75, w + 0.3, 0.4, roomD + 0.3, {
name: 'Plinth',
});
const frontZ = D - 0.6 + roomD;
const doorW = Math.min(2.6, w * 0.3);
box(ctx, flatMat(ctx, '#E8EDF3', 0.65), x0 + 0.35, y0 + 0.4, frontZ + 0.04, doorW, h - 2.2, 0.15, { name: 'GuardDoor' });
box(ctx, glassMat(ctx), x0 + 0.35 + doorW * 0.18, y0 + h * 0.52, frontZ + 0.19, doorW * 0.64, h * 0.26, 0.06, {
cast: false,
bevel: false,
name: 'GuardDoorGlass',
});
const winX = x0 + 0.35 + doorW + 0.4;
const winW = Math.max(1.2, x0 + w - 0.35 - winX);
box(ctx, glassMat(ctx), winX, y0 + h * 0.52, frontZ + 0.03, winW, h * 0.3, 0.1, {
cast: false,
bevel: false,
name: 'GuardWindow',
});
box(ctx, flatMat(ctx, FRAME_COLOR, 0.55), winX + winW / 2 - 0.06, y0 + h * 0.52, frontZ + 0.1, 0.12, h * 0.3, 0.07, {
cast: false,
name: 'WindowMullion',
});
return;
}

if (k === 'car-porch' || k === 'parking-shed') {
const post = flatMat(ctx, METAL_COLOR, 0.45, 0.6);
const canopyD = 7.2;
for (const [px, pz] of [
[x0 + 0.3, D + canopyD],
[x0 + w - 0.3, D + canopyD],
]) {
box(ctx, post, px - 0.17, y0, pz - 0.17, 0.34, h, 0.34, { name: 'PorchPost' });
}
if (k === 'car-porch') {
box(ctx, flatMat(ctx, SLAB_COLOR, 0.6), x0 - 0.35, y0 + h - 0.42, D - 0.2, w + 0.7, 0.42, canopyD + 0.7, {
name: 'PorchSlab',
});
box(ctx, glowMat(ctx), x0 + w / 2 - 1.4, y0 + h - 0.12, D + canopyD / 2, 2.8, 0.1, 0.5, {
cast: false,
bevel: false,
name: 'PorchLight',
});
} else {
const sheet = texturedMat(ctx, 'corrugated', customColor(el, '#AEB6BF'), w, 3, 0.5);
const roof = box(ctx, sheet, x0, y0 + h, D - 0.2, w, 0.16, canopyD + 0.6, { name: 'ShedRoof' });
roof.rotation.z = 0.1;
roof.position.set(x0 + w / 2, y0 + h + 0.25, D + canopyD / 2);
}
return;
}

if (k === 'letter-box') {
const bodyCol = customColor(el, '#3E4A56');
box(ctx, flatMat(ctx, bodyCol, 0.5, 0.5), x0, y0, D + 0.18, w, h, 0.85, { name: 'LetterBox' });
const lid = box(ctx, flatMat(ctx, shadeHex(bodyCol, 1.15), 0.5, 0.5), x0 - 0.08, y0 + h, D + 0.12, w + 0.16, 0.14, 1.0, {
name: 'LetterBoxLid',
});
lid.rotation.x = 0.22;
box(ctx, flatMat(ctx, '#14181E', 0.7), x0 + w * 0.16, y0 + h * 0.76, D + 1.03, w * 0.68, 0.16, 0.06, {
cast: false,
bevel: false,
name: 'MailSlot',
});
box(ctx, flatMat(ctx, shadeHex(bodyCol, 0.82), 0.55, 0.5), x0 + w * 0.14, y0 + h * 0.14, D + 1.03, w * 0.72, h * 0.48, 0.06, {
cast: false,
name: 'RetrievalDoor',
});
cylinder(ctx, flatMat(ctx, '#B9C2CC', 0.35, 0.85), x0 + w / 2, y0 + h * 0.52, D + 1.1, 0.11, 0.11, 0.08, 12, {
rotX: Math.PI / 2,
cast: false,
name: 'Lock',
});
return;
}

if (k === 'electrical-meter-box') {
const cabMat = flatMat(ctx, '#8A919C', 0.55, 0.4);
box(ctx, cabMat, x0, y0, D + 0.14, w, h, 0.62, { name: 'MeterCabinet' });
box(ctx, flatMat(ctx, '#F4F6F8', 0.6), x0 + w * 0.2, y0 + h * 0.58, D + 0.76, w * 0.6, h * 0.3, 0.06, {
cast: false,
name: 'MeterDial',
});
cylinder(ctx, flatMat(ctx, '#2B3138', 0.6), x0 + w / 2, y0 + h * 0.73, D + 0.82, Math.min(w, h) * 0.16, Math.min(w, h) * 0.16, 0.05, 16, {
rotX: Math.PI / 2,
cast: false,
name: 'DialFace',
});
box(ctx, flatMat(ctx, '#5B6572', 0.6), x0 + w * 0.12, y0 + h * 0.14, D + 0.76, w * 0.76, h * 0.34, 0.05, {
cast: false,
name: 'CabinetDoor',
});
box(ctx, flatMat(ctx, shadeHex('#8A919C', 0.8), 0.55, 0.4), x0 - 0.1, y0 + h - 0.22, D + 0.06, w + 0.2, 0.22, 0.86, {
name: 'MeterHood',
});
const tri = new THREE.Shape();
tri.moveTo(0, 0);
tri.lineTo(0.44, 0);
tri.lineTo(0.22, 0.4);
tri.closePath();
extrudeShape(ctx, flatMat(ctx, '#E8B93C', 0.6), tri, x0 + w / 2 - 0.22, y0 + h * 0.2, D + 0.8, 0.05, 'WarningTriangle');
for (const cx of [x0 + w * 0.3, x0 + w * 0.7]) {
cylinder(ctx, flatMat(ctx, '#E8EDF3', 0.6), cx, y0 + 0.04, D + 0.3, 0.09, 0.09, h * 0.14, 12, {
cast: false,
name: 'Conduit',
});
}
return;
}

if (k === 'bicycle-stand') {
const hoopMat = flatMat(ctx, customColor(el, '#3A3F47'), 0.4, 0.7);
box(ctx, hoopMat, x0, y0 + h - 0.16, D + 0.95, w, 0.16, 0.16, { name: 'TopRail' });
box(ctx, hoopMat, x0, y0 + h * 0.42, D + 0.95, w, 0.12, 0.12, { cast: false, name: 'TieBar' });
box(ctx, metal, x0, y0, D + 0.8, w, 0.14, 0.42, { name: 'BaseChannel' });
for (const lx of [x0 + 0.2, x0 + w - 0.2]) {
box(ctx, hoopMat, lx - 0.08, y0, D + 0.9, 0.16, h, 0.16, { name: 'StandLeg' });
}
const hoops = Math.max(2, Math.round(w / 2.4));
for (let i = 0; i < hoops; i++) {
const hx = x0 + ((i + 0.5) * w) / hoops;
const hoop = new THREE.Mesh(new THREE.TorusGeometry(Math.min(0.85, h * 0.36), 0.07, 10, 24, Math.PI), hoopMat);
hoop.position.set(hx, y0 + h * 0.42, D + 1.02);
hoop.name = 'BikeHoop';
addObj(ctx, hoop);
}
return;
}

if (k === 'outdoor-bench') {
const slat = texturedMat(ctx, 'wood', WOOD_COLOR, w, 0.4, 0.7);
for (let sz = D + 0.35; sz < D + 1.75; sz += 0.42) {
box(ctx, slat, x0, y0 + h * 0.48, sz, w, 0.16, 0.34, { name: 'BenchSeatSlat' });
}
for (let i = 0; i < 3; i++) {
const back = box(ctx, slat, x0, y0 + h * (0.62 + i * 0.15), D + 0.22, w, h * 0.11, 0.13, { name: 'BenchBackSlat' });
back.rotation.x = -0.16;
}
for (const lx of [x0 + 0.35, x0 + w - 0.35]) {
box(ctx, metal, lx - 0.09, y0, D + 0.4, 0.18, h * 0.48, 1.35, { name: 'BenchLeg' });
box(ctx, metal, lx - 0.09, y0 + h * 0.48, D + 0.28, 0.18, h * 0.52, 0.16, { name: 'BenchBackPost' });
box(ctx, slat, lx - 0.14, y0 + h * 0.72, D + 0.35, 0.28, 0.13, 1.45, { name: 'Armrest' });
}
return;
}

if (k === 'dustbin-enclosure') {
const col = customColor(el, '#8A6B4A');
const slatMat = texturedMat(ctx, 'vwood', col, w, h, 0.75);
box(ctx, slatMat, x0, y0 + 0.3, D + 0.2, w, h - 0.75, 1.5, { name: 'BinCabinet' });
louverPanel(ctx, x0 + 0.14, y0 + 0.44, D + 1.68, w - 0.28, h - 1.05, shadeHex(col, 0.85), 0.14);
box(ctx, slatMat, x0 - 0.08, y0 + h - 0.45, D + 0.12, w + 0.16, 0.3, 1.66, { name: 'FlipLid' });
box(ctx, metal, x0 + w / 2 - 0.45, y0 + h - 0.72, D + 1.82, 0.9, 0.1, 0.1, { cast: false, name: 'LidHandle' });
for (const fx of [x0 + 0.25, x0 + w - 0.25]) {
box(ctx, metal, fx - 0.09, y0, D + 1.45, 0.18, 0.3, 0.18, { name: 'CabinetFoot' });
}
return;
}

if (k === 'clothes-drying-stand') {
for (const lx of [x0 + 0.25, x0 + w - 0.25]) {
barBetween3D(ctx, metal, lx, y0, D + 0.35, lx, y0 + h, D + 1.55, 0.09, 'StandLeg');
barBetween3D(ctx, metal, lx, y0, D + 1.55, lx, y0 + h, D + 0.35, 0.09, 'StandLeg');
}
for (let rz = D + 0.4; rz <= D + 1.55; rz += 0.29) {
cylinder(ctx, flatMat(ctx, '#B9C2CC', 0.35, 0.8), x0 + w / 2, y0 + h - 0.06, rz, 0.04, 0.04, w - 0.4, 12, {
rotZ: Math.PI / 2,
cast: false,
name: 'DryingRod',
});
}
return;
}

box(ctx, flatMat(ctx, color, 0.85), x0, y0, z0, w, h, elementDepthFt(el), { name: 'Extra' });
}

// ---------------------------------------------------------------------------
// 5. Corner Villa Pack (16 kinds)
// ---------------------------------------------------------------------------

function leafMats(ctx: BuildCtx): THREE.Material[] {
return [
flatMat(ctx, '#2F5D2E', 0.98),
flatMat(ctx, '#3E7C3A', 0.98),
flatMat(ctx, '#558F43', 0.98),
flatMat(ctx, '#74AC58', 0.98),
];
}

function tropicalPlantAt(ctx: BuildCtx, x: number, y: number, z: number, s: number, seed: number): void {
if (plantsOn(ctx)) {
addPlant(ctx, buildTropicalPlant(s, seed), x, y, z);
return;
}
const rnd = mulberry(seed);
const leaves = leafMats(ctx);
const stem = flatMat(ctx, '#4A6B35', 0.95);
for (let i = 0; i < 7; i++) {
const ang = (i / 7) * Math.PI * 2 + rnd() * 0.5;
const tilt = 0.35 + rnd() * 0.55;
const len = (2.1 + rnd() * 1.1) * s;
const tipX = x + Math.cos(ang) * tilt * len * 0.55;
const tipZ = z + Math.sin(ang) * tilt * len * 0.55;
const tipY = y + len;
barBetween3D(ctx, stem, x, y, z, tipX, tipY - len * 0.35, tipZ, 0.07 * s, 'TropicalStem');
const leaf = sphere(ctx, leaves[i % leaves.length], tipX, tipY - len * 0.18, tipZ, 0.62 * s, 'TropicalLeaf');
leaf.scale.set(0.58 * s, 1.95 * s, 0.18 * s);
leaf.rotation.set(Math.sin(ang) * tilt, ang, -Math.cos(ang) * tilt);
}
const heart = sphere(ctx, leaves[1], x, y + 1.15 * s, z, 0.55 * s, 'TropicalHeart');
heart.scale.set(0.8 * s, 1.25 * s, 0.8 * s);
}

function stonePillarAt(
ctx: BuildCtx,
x: number,
y: number,
z: number,
size: number,
h: number,
stoneColor: string
): void {
const white = flatMat(ctx, '#FFFFFF', 0.85);
const stone = texturedMat(ctx, 'stacked', stoneColor, size, h * 0.56, 0.92);
const baseH = h * 0.18;
const stoneH = h * 0.56;
box(ctx, white, x - 0.09, y, z - 0.09, size + 0.18, 0.22, size + 0.18, { name: 'PillarBase' });
box(ctx, white, x, y, z, size, baseH, size, { name: 'PillarWhiteBase' });
box(ctx, stone, x - 0.05, y + baseH, z - 0.05, size + 0.1, stoneH, size + 0.1, { name: 'PillarStoneBand' });
box(ctx, white, x, y + baseH + stoneH, z, size, h - baseH - stoneH, size, { name: 'PillarWhiteTop' });
box(ctx, white, x - 0.09, y + h - 0.22, z - 0.09, size + 0.18, 0.22, size + 0.18, { name: 'PillarCapital' });
}

function corbelAt(
ctx: BuildCtx,
cx: number,
yTop: number,
zWall: number,
w: number,
h: number,
proj: number,
material: THREE.Material
): void {
box(ctx, material, cx - w / 2, yTop - h * 0.16, zWall, w, h * 0.16, proj, { name: 'CorbelCap' });
for (let i = 0; i < 3; i++) {
const sy = yTop - h * 0.16 - ((i + 1) * h * 0.62) / 3;
const depth = proj * (1 - (i + 1) * 0.22);
const sw = w * (1 - (i + 1) * 0.14);
box(ctx, material, cx - sw / 2, sy, zWall, sw, (h * 0.62) / 3, depth, { name: 'CorbelStep' });
}
box(ctx, material, cx - w * 0.2, yTop - h, zWall, w * 0.4, h * 0.22, proj * 0.34, { name: 'CorbelFoot' });
}

export function buildCornerVilla(ctx: BuildCtx, el: FacadeElement): void {
const D = ctx.depth;
const W = ctx.model.plotWidthInches * IN;
const x0 = el.xInches * IN;
const y0 = el.yInches * IN;
const w = el.widthInches * IN;
const h = el.heightInches * IN;
const k = el.kind;
const white = flatMat(ctx, '#FFFFFF', 0.85);
const blackMetal = flatMat(ctx, '#14181F', 0.42, 0.65);
const brownTrim = flatMat(ctx, '#6B4226', 0.65);
const elSide = ctx.side ?? el.side ?? 'front';
const onSide = elSide !== 'front';
const frontDir = elSide === 'left' ? 1 : -1;
const frontHasKind = (ctx.allElements ?? []).some((o) => (o.side ?? 'front') === 'front' && o.kind === k);

if (
!onSide &&
ctx.cornerSide === 'right' &&
['sloped-canopy-roof', 'corner-wrap-balcony', 'planter-bed', 'lawn-strip', 'road-curb'].includes(k)
) {
const mirror = new THREE.Group();
mirror.name = 'CornerReturnMirror';
mirror.scale.x = -1;
mirror.position.x = W;
(ctx.currentGroup ?? ctx.group).add(mirror);
const prev = ctx.currentGroup;
ctx.currentGroup = mirror;
try {
buildCornerVilla(
{ ...ctx, cornerSide: 'left' },
{ ...el, xInches: W * 12 - el.xInches - el.widthInches }
);
} finally {
ctx.currentGroup = prev;
}
return;
}

if (onSide) {
if (k === 'sloped-canopy-roof') {
const proj = el.projectionInches !== undefined ? Math.max(0.5, el.projectionInches / 12) : 6.5;
const backZ = D - 2.2;
const frontZ = D + proj;
const backY = y0 + h;
const frontY = y0 + Math.max(0.4, h * 0.12);
const run = frontZ - backZ;
const drop = backY - frontY;
const ang = Math.atan2(drop, run);
const slopeLen = Math.hypot(run, drop) + 0.5;
const roofMat = texturedMat(ctx, 'plaster', customColor(el, '#F2EFE9'), w, slopeLen, 0.8);
const slab = box(ctx, roofMat, 0, 0, 0, w + 0.6, 0.34, slopeLen, { name: 'SideCanopySlab' });
slab.position.set(x0 + w / 2, (backY + frontY) / 2, (backZ + frontZ) / 2);
slab.rotation.x = ang;
const soffit = box(ctx, white, 0, 0, 0, w + 0.45, 0.1, slopeLen - 0.35, { name: 'SideCanopySoffit' });
soffit.position.set(x0 + w / 2, (backY + frontY) / 2 - 0.24, (backZ + frontZ) / 2);
soffit.rotation.x = ang;
const fascia = box(ctx, brownTrim, 0, 0, 0, w + 0.64, 0.42, 0.22, { name: 'SideCanopyTrim' });
fascia.position.set(x0 + w / 2, frontY - 0.05, frontZ + 0.12);
fascia.rotation.x = ang;
for (const ex of [x0 - 0.3, x0 + w + 0.3]) {
barBetween3D(ctx, brownTrim, ex, backY + 0.12, backZ - 0.1, ex, frontY + 0.05, frontZ + 0.2, 0.24, 'SideCanopySideTrim');
}
box(ctx, brownTrim, x0 - 0.3, backY - 0.05, backZ - 0.35, w + 0.6, 0.3, 0.4, { name: 'SideCanopyRidgeTrim' });
const rim = flatMat(ctx, '#1F2937', 0.6, 0.3);
for (const lz of [D + 1.6, D + 4.4]) {
const ly = backY - drop * ((lz - backZ) / run) - 0.34;
for (let lx = x0 + 2.4; lx < x0 + w - 1; lx += 5.2) {
cylinder(ctx, rim, lx, ly - 0.05, lz, 0.17, 0.17, 0.09, 12, { rotX: ang, cast: false, name: 'SideCanopyLightRim' });
cylinder(ctx, glowMat(ctx), lx, ly - 0.11, lz, 0.11, 0.11, 0.05, 12, { rotX: ang, cast: false, name: 'SideCanopyDownlight' });
}
}
return;
}

if (k === 'corner-wrap-balcony') {
  const proj = el.projectionInches !== undefined ? Math.max(0.5, el.projectionInches / 12) : 4.5;
  const frontZ = D + proj;
  const bandH = Math.min(1.9, h * 0.17);
  const slabTop = y0 + bandH + 0.3;
  const railTop = slabTop + 3.15;
  const mustard = texturedMat(ctx, 'plaster', customColor(el, '#C9973F'), w, bandH, 0.85);
  const tileFloor = texturedMat(ctx, 'tile', '#D8D5CE', w, proj, 0.8);
  box(ctx, tileFloor, x0, y0 + bandH, D, w, 0.3, proj, { cast: false, name: 'SideWrapFloor' });
  box(ctx, mustard, x0 - 0.06, y0, frontZ - 0.62, w + 0.12, bandH, 0.68, { name: 'SideMustardBand' });
  box(ctx, white, x0 - 0.1, y0 - 0.28, frontZ - 0.72, w + 0.2, 0.28, 0.82, { name: 'SideBandSoffit' });
  const endX = frontDir > 0 ? x0 + w - 0.62 : x0;
  box(ctx, mustard, endX, y0, D, 0.62, bandH, proj, { name: 'SideMustardEndBand' });
  const corbelMat = flatMat(ctx, '#EDE6D6', 0.85);
  for (let cx = x0 + 2; cx < x0 + w - 0.6; cx += 4) {
    corbelAt(ctx, cx, y0 - 0.28, frontZ - 1.55, 0.85, 1.25, 1.5, corbelMat);
  }
  const railZ = frontZ - 0.3;
  for (let i = 0; i < 5; i++) {
    const ry = slabTop + 0.45 + i * 0.58;
    box(ctx, blackMetal, x0, ry, railZ - 0.05, w, 0.09, 0.09, { cast: false, bevel: false, name: 'SideWrapRailBar' });
    box(ctx, blackMetal, frontDir > 0 ? x0 + w - 0.3 : x0 + 0.21, ry, D, 0.09, 0.09, proj - 0.3, {
      cast: false,
      bevel: false,
      name: 'SideWrapEndBar',
    });
  }
  box(ctx, blackMetal, x0, railTop, railZ - 0.09, w, 0.16, 0.17, { name: 'SideWrapHandrail' });
  box(ctx, blackMetal, frontDir > 0 ? x0 + w - 0.34 : x0 + 0.17, railTop, D, 0.17, 0.16, proj - 0.2, {
    name: 'SideWrapEndRail',
  });
  for (let px = x0 + 0.4; px < x0 + w; px += 4) {
    box(ctx, blackMetal, px - 0.06, slabTop, railZ - 0.06, 0.12, railTop - slabTop, 0.12, {
      cast: false,
      name: 'SideWrapRailPost',
    });
  }
  for (const t of [0.3, 0.58, 0.84]) {
    box(ctx, white, x0 + w * t - 0.55, slabTop, railZ - 0.32, 1.1, railTop - slabTop + 0.16, 0.62, {
      name: 'SideWrapWhitePier',
    });
  }
  const pillarH = Math.max(3.4, y0 + h - slabTop);
  stonePillarAt(ctx, x0 + 0.25, slabTop, frontZ - 1.15, 1.05, pillarH, '#6E5F4C');
  stonePillarAt(ctx, x0 + w - 1.3, slabTop, frontZ - 1.15, 1.05, pillarH, '#6E5F4C');
  const supportH = Math.max(2, y0 - 0.28 - 1.5);
  stonePillarAt(ctx, x0 + 0.25, 1.5, frontZ - 1.15, 1.05, supportH, '#6E5F4C');
  stonePillarAt(ctx, x0 + w - 1.3, 1.5, frontZ - 1.15, 1.05, supportH, '#6E5F4C');
  return;
}

if (k === 'planter-bed' || k === 'lawn-strip' || k === 'road-curb') {
  if (frontHasKind) return;
  if (k === 'planter-bed') {
    const bedZ = D + 4.8;
    const bedD = 2.3;
    const bedH = 1.15;
    const tile = texturedMat(ctx, 'tile', customColor(el, '#D8D5CE'), w, bedH, 0.75);
    box(ctx, tile, x0, 0, bedZ, w, bedH, bedD, { name: 'SidePlanterBedWall' });
    box(ctx, flatMat(ctx, '#4A3826', 1), x0 + 0.15, bedH - 0.12, bedZ + 0.15, w - 0.3, 0.14, bedD - 0.3, {
      cast: false,
      bevel: false,
      name: 'SidePlanterSoil',
    });
    box(ctx, white, x0 - 0.1, bedH, bedZ - 0.1, w + 0.2, 0.14, bedD + 0.2, { cast: false, name: 'SidePlanterCoping' });
    let seed = 900;
    for (let px = x0 + 1.4; px < x0 + w - 0.6; px += 2.7) {
      tropicalPlantAt(ctx, px, bedH, bedZ + bedD / 2, 1.32, (seed += 17));
      shrub(ctx, px + 1.4, bedH + 0.42, bedZ + bedD / 2, 0.52);
    }
  } else if (k === 'lawn-strip') {
    const greens = ['#7FA85C', '#5C8A42'];
    let i = 0;
    for (let sx = x0; sx < x0 + w; sx += 2.6, i++) {
      box(ctx, flatMat(ctx, greens[i % 2], 1), sx, 0.01, D + 7.35, Math.min(2.6, x0 + w - sx), 0.09, 6.05, {
        cast: false,
        bevel: false,
        name: 'SideLawnMowBand',
      });
    }
  } else {
    const asphalt = texturedMat(ctx, 'concrete', customColor(el, '#383F49'), w, 6, 0.98);
    box(ctx, flatMat(ctx, '#D1D5DB', 0.9), x0, 0, D + 13.4, w, 0.34, 0.85, { name: 'SideCurbStrip' });
    box(ctx, asphalt, x0, -0.04, D + 14.25, w, 0.1, 6.4, { cast: false, bevel: false, name: 'SideRoadStrip' });
    for (let dx = x0 + 1; dx < x0 + w - 2; dx += 4.4) {
      box(ctx, white, dx, 0.07, D + 17.2, 2.1, 0.04, 0.28, { cast: false, bevel: false, name: 'SideRoadDashStrip' });
    }
  }
  return;
}

if (k === 'stone-pillar-band') {
  stonePillarAt(ctx, x0, y0, D + 0.08, Math.max(0.9, w), h, customColor(el, '#6E5F4C'));
  return;
}
}

if (k === 'sloped-canopy-roof') {
const proj = el.projectionInches !== undefined ? Math.max(0.5, el.projectionInches / 12) : 6.5;
const backZ = D - 2.2;
const frontZ = D + proj;
const backY = y0 + h;
const frontY = y0 + Math.max(0.4, h * 0.12);
const run = frontZ - backZ;
const drop = backY - frontY;
const ang = Math.atan2(drop, run);
const slopeLen = Math.hypot(run, drop) + 0.5;
const roofMat = texturedMat(ctx, 'plaster', customColor(el, '#F2EFE9'), w, slopeLen, 0.8);
const slab = box(ctx, roofMat, 0, 0, 0, w + 1.7, 0.34, slopeLen, { name: 'CanopySlab' });
slab.position.set(x0 + w / 2, (backY + frontY) / 2, (backZ + frontZ) / 2);
slab.rotation.x = ang;
const soffit = box(ctx, white, 0, 0, 0, w + 1.5, 0.1, slopeLen - 0.35, { name: 'CanopySoffit' });
soffit.position.set(x0 + w / 2, (backY + frontY) / 2 - 0.24, (backZ + frontZ) / 2);
soffit.rotation.x = ang;
const fascia = box(ctx, brownTrim, 0, 0, 0, w + 1.74, 0.42, 0.22, { name: 'CanopyFrontTrim' });
fascia.position.set(x0 + w / 2, frontY - 0.05, frontZ + 0.12);
fascia.rotation.x = ang;
for (const ex of [x0 - 0.85, x0 + w + 0.85]) {
barBetween3D(ctx, brownTrim, ex, backY + 0.12, backZ - 0.1, ex, frontY + 0.05, frontZ + 0.2, 0.24, 'CanopySideTrim');
}
box(ctx, brownTrim, x0 - 0.85, backY - 0.05, backZ - 0.35, w + 1.7, 0.3, 0.4, { name: 'CanopyRidgeTrim' });
const rim = flatMat(ctx, '#1F2937', 0.6, 0.3);
for (const lz of [D + 1.6, D + 4.4]) {
const ly = backY - drop * ((lz - backZ) / run) - 0.34;
for (let lx = x0 + 2.4; lx < x0 + w - 1; lx += 5.2) {
cylinder(ctx, rim, lx, ly - 0.05, lz, 0.17, 0.17, 0.09, 12, { rotX: ang, cast: false, name: 'CanopyLightRim' });
cylinder(ctx, glowMat(ctx), lx, ly - 0.11, lz, 0.11, 0.11, 0.05, 12, { rotX: ang, cast: false, name: 'CanopyDownlight' });
}
}
const retLen = 15.5;
const ret = box(ctx, roofMat, 0, 0, 0, 5.8, 0.34, retLen, { name: 'CanopyReturnSlab' });
ret.position.set(x0 - 1.85, (backY + frontY) / 2 + 0.1, frontZ - retLen / 2 + 0.6);
ret.rotation.z = ang * 0.82;
const retSoffit = box(ctx, white, 0, 0, 0, 5.6, 0.1, retLen - 0.4, { name: 'CanopyReturnSoffit' });
retSoffit.position.set(x0 - 1.85, (backY + frontY) / 2 - 0.14, frontZ - retLen / 2 + 0.6);
retSoffit.rotation.z = ang * 0.82;
barBetween3D(ctx, brownTrim, x0 - 4.7, frontY - 0.1, frontZ - retLen + 0.7, x0 - 4.7, frontY - 0.1, frontZ + 0.55, 0.24, 'CanopyReturnTrim');
for (let lz = frontZ - 3; lz > frontZ - retLen + 2; lz -= 4.6) {
cylinder(ctx, glowMat(ctx), x0 - 3.6, frontY + 0.75, lz, 0.11, 0.11, 0.05, 12, {
rotZ: ang * 0.82,
cast: false,
name: 'CanopyReturnDownlight',
});
}
return;
}

if (k === 'corner-wrap-balcony') {
const proj = el.projectionInches !== undefined ? Math.max(0.5, el.projectionInches / 12) : 4.5;
const frontZ = D + proj;
const bandH = Math.min(1.9, h * 0.17);
const slabTop = y0 + bandH + 0.3;
const railTop = slabTop + 3.15;
const mustard = texturedMat(ctx, 'plaster', customColor(el, '#C9973F'), w, bandH, 0.85);
const tileFloor = texturedMat(ctx, 'tile', '#D8D5CE', w, proj, 0.8);
const retBackZ = D - 9.5;
box(ctx, tileFloor, x0, y0 + bandH, D, w, 0.3, proj, { cast: false, name: 'WrapBalconyFloor' });
box(ctx, mustard, x0 - 0.06, y0, frontZ - 0.62, w + 0.12, bandH, 0.68, { name: 'MustardBand' });
box(ctx, white, x0 - 0.1, y0 - 0.28, frontZ - 0.72, w + 0.2, 0.28, 0.82, { name: 'BandWhiteSoffitStrip' });
box(ctx, tileFloor, x0 - proj, y0 + bandH, retBackZ, proj, 0.3, frontZ - retBackZ, { cast: false, name: 'WrapReturnFloor' });
box(ctx, mustard, x0 - proj - 0.06, y0, retBackZ, 0.68, bandH, frontZ - retBackZ, { name: 'MustardBandReturn' });
box(ctx, white, x0 - proj - 0.1, y0 - 0.28, retBackZ, 0.82, 0.28, frontZ - retBackZ, { name: 'BandWhiteSoffitReturn' });
box(ctx, mustard, x0 - proj, y0, retBackZ - 0.06, proj, bandH, 0.62, { name: 'MustardBandReturnEnd' });
const corbelMat = flatMat(ctx, '#EDE6D6', 0.85);
for (let cx = x0 + 2; cx < x0 + w - 0.6; cx += 4) {
corbelAt(ctx, cx, y0 - 0.28, frontZ - 1.55, 0.85, 1.25, 1.5, corbelMat);
}
for (let cz = retBackZ + 2; cz < frontZ - 1.4; cz += 4) {
box(ctx, corbelMat, x0 - proj - 0.15, y0 - 1.05, cz - 0.42, 1.35, 0.78, 0.85, { name: 'ReturnCorbel' });
box(ctx, corbelMat, x0 - proj - 0.15, y0 - 0.55, cz - 0.42, 1.5, 0.28, 0.85, { name: 'ReturnCorbelCap' });
}
const railZ = frontZ - 0.3;
for (let i = 0; i < 5; i++) {
const ry = slabTop + 0.45 + i * 0.58;
box(ctx, blackMetal, x0, ry, railZ - 0.05, w, 0.09, 0.09, { cast: false, bevel: false, name: 'WrapRailBar' });
box(ctx, blackMetal, x0 - proj + 0.25, ry, retBackZ, 0.09, 0.09, frontZ - retBackZ - 0.3, {
cast: false,
bevel: false,
name: 'WrapReturnRailBar',
});
box(ctx, blackMetal, x0 - proj + 0.25, ry, retBackZ - 0.05, proj - 0.25, 0.09, 0.09, {
cast: false,
bevel: false,
name: 'WrapReturnEndBar',
});
}
box(ctx, blackMetal, x0, railTop, railZ - 0.09, w, 0.16, 0.17, { name: 'WrapHandrail' });
box(ctx, blackMetal, x0 - proj + 0.21, railTop, retBackZ, 0.17, 0.16, frontZ - retBackZ - 0.2, { name: 'WrapReturnHandrail' });
box(ctx, blackMetal, x0 - proj + 0.21, railTop, retBackZ - 0.05, proj - 0.2, 0.16, 0.17, { name: 'WrapReturnEndRail' });
for (let px = x0 + 0.4; px < x0 + w; px += 4) {
box(ctx, blackMetal, px - 0.06, slabTop, railZ - 0.06, 0.12, railTop - slabTop, 0.12, { cast: false, name: 'WrapRailPost' });
}
for (let pz = retBackZ + 0.4; pz < frontZ - 0.4; pz += 4) {
box(ctx, blackMetal, x0 - proj + 0.24, slabTop, pz - 0.06, 0.12, railTop - slabTop, 0.12, { cast: false, name: 'WrapReturnRailPost' });
}
for (const t of [0.3, 0.58, 0.84]) {
box(ctx, white, x0 + w * t - 0.55, slabTop, railZ - 0.32, 1.1, railTop - slabTop + 0.16, 0.62, { name: 'WrapWhitePier' });
}
for (const t of [0.38, 0.72]) {
const pz = retBackZ + (frontZ - retBackZ) * t;
box(ctx, white, x0 - proj + 0.02, slabTop, pz - 0.55, 0.62, railTop - slabTop + 0.16, 1.1, { name: 'WrapReturnWhitePier' });
}
const pillarH = Math.max(3.4, y0 + h - slabTop);
stonePillarAt(ctx, x0 - proj + 0.25, slabTop, frontZ - 1.15, 1.05, pillarH, '#6E5F4C');
stonePillarAt(ctx, x0 + w - 1.3, slabTop, frontZ - 1.15, 1.05, pillarH, '#6E5F4C');
stonePillarAt(ctx, x0 - proj + 0.25, slabTop, retBackZ + 0.1, 1.05, pillarH, '#6E5F4C');
const sideGlass = flatMat(ctx, '#2B3A47', 0.25);
const sideFrame = flatMat(ctx, '#232B36', 0.5, 0.4);
for (const wy of [slabTop + 2.2, Math.max(3.6, y0 - 6.4)]) {
box(ctx, sideFrame, -0.14, wy, D - 7.6, 0.16, 5.2, 3.6, { name: 'SideWindowFrame' });
box(ctx, sideGlass, -0.2, wy + 0.18, D - 7.42, 0.1, 4.84, 3.24, { cast: false, bevel: false, name: 'SideWindowGlass' });
box(ctx, sideFrame, -0.22, wy + 0.18, D - 5.86, 0.08, 4.84, 0.14, { cast: false, name: 'SideWindowMullion' });
}
const groove = flatMat(ctx, '#9AA3AD', 0.9);
for (const gy of [y0 - 3.2, y0 - 6.2, slabTop + 6.4, slabTop + 9.2]) {
if (gy > 1.8) {
box(ctx, groove, -0.06, gy, retBackZ + 1, 0.08, 0.09, D - retBackZ - 1.4, { cast: false, bevel: false, name: 'SideGrooveLine' });
}
}
const supportH = Math.max(2, y0 - 0.28 - 1.5);
stonePillarAt(ctx, x0 - proj + 0.25, 1.5, frontZ - 1.15, 1.05, supportH, '#6E5F4C');
stonePillarAt(ctx, x0 + w - 1.3, 1.5, frontZ - 1.15, 1.05, supportH, '#6E5F4C');
stonePillarAt(ctx, x0 - proj + 0.25, 1.5, retBackZ + 0.1, 1.05, supportH, '#6E5F4C');
return;
}

if (k === 'stone-pillar-band') {
const size = Math.max(0.9, w);
stonePillarAt(ctx, x0, y0, D + 0.08, size, h, customColor(el, '#6E5F4C'));
if (x0 < 0.6) stonePillarAt(ctx, -size - 0.08, y0, D - size - 0.4, size, h, customColor(el, '#6E5F4C'));
else if (x0 + w > W - 0.6) stonePillarAt(ctx, W + 0.08, y0, D - size - 0.4, size, h, customColor(el, '#6E5F4C'));
return;
}

if (k === 'hanging-planter') {
const wrap = (ctx.elements ?? []).some(
(o) =>
(o.kind === 'corner-wrap-balcony' || o.kind === 'horizontal-band') &&
el.xInches < o.xInches + o.widthInches &&
el.xInches + el.widthInches > o.xInches &&
Math.abs(el.yInches + el.heightInches - o.yInches) < 30
);
const z = wrap ? D + 4.15 : D + 0.35;
box(ctx, flatMat(ctx, '#374151', 0.7, 0.3), x0, y0 + h - 0.42, z - 0.3, w, 0.42, 0.62, { name: 'HangingTrough' });
if (plantsOn(ctx)) {
addPlant(ctx, buildBougainvillea(w, h - 0.3, el.id.length * 131 + Math.round(x0 * 10), true), x0 + w / 2, y0 + h - 0.35, z + 0.15);
return;
}
const leaves = leafMats(ctx);
const stem = flatMat(ctx, '#3E7C3A', 0.95);
const strands = Math.max(4, Math.round(w / 0.55));
const rnd = mulberry(el.id.length * 131 + Math.round(x0 * 10));
for (let i = 0; i < strands; i++) {
const sx = x0 + (w * (i + 0.5)) / strands;
const len = h * (0.55 + rnd() * 0.42);
barBetween3D(ctx, stem, sx, y0 + h - 0.4, z + 0.1, sx + (rnd() - 0.5) * 0.3, y0 + h - 0.4 - len, z + 0.22, 0.05, 'VineStem');
for (let j = 0; j < 4; j++) {
const leaf = sphere(ctx, leaves[(i + j) % leaves.length], sx + (j % 2 ? 0.14 : -0.14), y0 + h - 0.45 - (len * (j + 0.6)) / 4, z + 0.24, 0.21, 'VineLeaf');
leaf.scale.set(0.24, 0.34, 0.16);
}
}
const crown = sphere(ctx, leaves[1], x0 + w / 2, y0 + h - 0.25, z, 0.5, 'HangingCrown');
crown.scale.set(w * 0.52, 0.42, 0.5);
return;
}

if (k === 'planter-bed') {
const bedZ = D + 4.9;
const bedD = 2.3;
const bedH = 1.15;
const tile = texturedMat(ctx, 'tile', customColor(el, '#D8D5CE'), w, bedH, 0.75);
const soil = flatMat(ctx, '#4A3826', 1);
box(ctx, tile, x0 - 0.4, 0, bedZ, w + 0.8, bedH, bedD, { name: 'PlanterBedWall' });
box(ctx, soil, x0 - 0.25, bedH - 0.12, bedZ + 0.15, w + 0.5, 0.14, bedD - 0.3, { cast: false, bevel: false, name: 'PlanterSoil' });
box(ctx, white, x0 - 0.5, bedH, bedZ - 0.1, w + 1, 0.14, bedD + 0.2, { cast: false, name: 'PlanterCoping' });
let seed = 700;
for (let px = x0 + 1.4; px < x0 + w - 0.6; px += 2.7) {
tropicalPlantAt(ctx, px, bedH, bedZ + bedD / 2, 1.32, (seed += 17));
shrub(ctx, px + 1.4, bedH + 0.42, bedZ + bedD / 2, 0.52);
}
const retX = -7.1;
const retBackZ = D - 8.5;
box(ctx, tile, retX, 0, retBackZ, bedD, bedH, bedZ + bedD - retBackZ, { name: 'PlanterReturnWall' });
box(ctx, soil, retX + 0.15, bedH - 0.12, retBackZ + 0.15, bedD - 0.3, 0.14, bedZ + bedD - retBackZ - 0.3, {
cast: false,
bevel: false,
name: 'PlanterReturnSoil',
});
box(ctx, white, retX - 0.1, bedH, retBackZ - 0.1, bedD + 0.2, 0.14, bedZ + bedD - retBackZ + 0.2, {
cast: false,
name: 'PlanterReturnCoping',
});
for (let pz = retBackZ + 1.8; pz < bedZ; pz += 3.1) {
tropicalPlantAt(ctx, retX + bedD / 2, bedH, pz, 1.25, (seed += 23));
}
return;
}

if (k === 'tropical-plant') {
box(ctx, flatMat(ctx, '#5C4633', 0.95), x0 + w * 0.28, y0, D + 5.55, w * 0.44, 0.35, 0.8, { name: 'TropicalSoilMound' });
tropicalPlantAt(ctx, x0 + w / 2, y0 + 0.3, D + 5.95, Math.max(0.7, h / 3.4), 4242 + Math.round(x0 * 7));
return;
}

if (k === 'lawn-strip') {
const greens = ['#6FAE35', '#558B2F'];
const lawnZ0 = D + 7.35;
const lawnZ1 = D + 13.4;
const stripeW = 2.6;
let i = 0;
for (let sx = -13.4; sx < W + 1; sx += stripeW, i++) {
box(ctx, texturedMat(ctx, 'lawn', greens[i % 2], stripeW, lawnZ1 - lawnZ0, 1), sx, 0.01, lawnZ0, stripeW, 0.09, lawnZ1 - lawnZ0, {
cast: false,
bevel: false,
name: 'LawnMowBand',
});
}
i = 0;
for (let sz = D - 10; sz < lawnZ0; sz += stripeW, i++) {
box(ctx, texturedMat(ctx, 'lawn', greens[i % 2], 6.1, stripeW, 1), -13.4, 0.01, sz, 6.1, 0.09, stripeW, {
cast: false,
bevel: false,
name: 'LawnSideMowBand',
});
}
return;
}

if (k === 'road-curb') {
const asphalt = texturedMat(ctx, 'concrete', customColor(el, '#4B5563'), w, 6, 0.98);
const curb = flatMat(ctx, '#D1D5DB', 0.9);
box(ctx, curb, -13.4, 0, D + 13.4, W + 14.4, 0.34, 0.85, { name: 'Curb' });
box(ctx, asphalt, -13.4, -0.04, D + 14.25, W + 14.4, 0.1, 6.4, { cast: false, bevel: false, name: 'Road' });
for (let dx = -11; dx < W; dx += 4.4) {
box(ctx, white, dx, 0.07, D + 17.2, 2.1, 0.04, 0.28, { cast: false, bevel: false, name: 'RoadDash' });
}
box(ctx, curb, -14.25, 0, D - 10, 0.85, 0.34, 23.4, { name: 'SideCurb' });
box(ctx, asphalt, -20.65, -0.04, D - 10, 6.4, 0.1, 30.6, { cast: false, bevel: false, name: 'SideRoad' });
for (let dz = D - 8; dz < D + 12; dz += 4.4) {
box(ctx, white, -17.6, 0.07, dz, 0.28, 0.04, 2.1, { cast: false, bevel: false, name: 'SideRoadDash' });
}
return;
}

if (k === 'landscape-tree') {
const cx = x0 + w / 2;
const cz = D + (onSide ? 9.5 : 10.6);
if (plantsOn(ctx)) {
addPlant(ctx, buildNeemTree(h, w, 900 + Math.round(cx * 13)), cx, 0, cz);
return;
}
const trunk = flatMat(ctx, '#6B4A2F', 0.95);
const trunkH = h * 0.52;
cylinder(ctx, trunk, cx, 0, cz, 0.2, 0.38, trunkH, 10, { name: 'TreeTrunk' });
const leaves = leafMats(ctx);
const rnd = mulberry(900 + Math.round(cx * 13));
const core = sphere(ctx, leaves[0], cx, trunkH + h * 0.3, cz, w * 0.3, 'TreeCanopyCore');
core.scale.set(1.18, 0.95, 1.1);
for (let i = 0; i < 11; i++) {
const ang = (i / 11) * Math.PI * 2 + rnd() * 0.7;
const d = w * (0.16 + rnd() * 0.17);
const bx = cx + Math.cos(ang) * d;
const bz = cz + Math.sin(ang) * d * 0.85;
const by = trunkH + h * (0.18 + rnd() * 0.3);
if (i < 5) barBetween3D(ctx, trunk, cx, trunkH - 0.4, cz, bx, by - h * 0.06, bz, 0.15, 'TreeBranch');
const blob = sphere(ctx, leaves[1 + (i % 3)], bx, by, bz, w * (0.13 + rnd() * 0.08), 'TreeCanopy');
blob.scale.set(1.2, 0.82, 1.05);
blob.rotation.y = ang;
}
const top = sphere(ctx, leaves[3], cx + w * 0.04, h * 0.92, cz, w * 0.19, 'TreeCanopyTop');
top.scale.set(1.15, 0.85, 1.05);
return;
}

if (k === 'bollard-light') {
const cx = x0 + w / 2;
const cz = D + (onSide ? 12.4 : 12.75);
const body = flatMat(ctx, customColor(el, '#1F2937'), 0.5, 0.55);
cylinder(ctx, flatMat(ctx, '#374151', 0.7), cx, 0, cz, 0.42, 0.48, 0.22, 14, { name: 'BollardBase' });
cylinder(ctx, body, cx, 0.18, cz, 0.3, 0.34, Math.max(0.3, h - 0.5), 14, { name: 'BollardBody' });
for (const t of [0.38, 0.58, 0.78]) {
cylinder(ctx, flatMat(ctx, '#9CA3AF', 0.4, 0.7), cx, h * t, cz, 0.335, 0.335, 0.09, 14, { cast: false, name: 'BollardBand' });
}
cylinder(ctx, glowMat(ctx), cx, h - 0.34, cz, 0.27, 0.3, 0.26, 14, { cast: false, name: 'BollardGlowTop' });
cylinder(ctx, body, cx, h - 0.08, cz, 0.34, 0.34, 0.1, 14, { name: 'BollardCap' });
return;
}

if (k === 'external-staircase') {
const stepMat = texturedMat(ctx, 'tile', customColor(el, '#E8E6E0'), w, 1, 0.7);
const n = Math.max(5, Math.min(16, Math.round(h / 0.58)));
const tw = w / n;
const th = h / n;
for (let i = 0; i < n; i++) {
box(ctx, stepMat, x0 + i * tw, y0, D + 0.2, tw + 0.02, th * (i + 1), 3.2, { name: 'ExternalStairStep' });
box(ctx, flatMat(ctx, '#9AA3AD', 0.85), x0 + i * tw, y0 + th * (i + 1) - 0.07, D + 3.32, tw, 0.07, 0.1, {
cast: false,
bevel: false,
name: 'StairNosing',
});
}
barBetween3D(ctx, blackMetal, x0, y0 + th + 2.7, D + 3.25, x0 + w, y0 + h + 2.7, D + 3.25, 0.12, 'StairHandrail');
for (let i = 0; i <= n; i += 2) {
box(ctx, blackMetal, x0 + i * tw - 0.05, y0 + i * th, D + 3.2, 0.1, 2.7, 0.1, {
cast: false,
bevel: false,
name: 'StairBaluster',
});
}
return;
}

if (k === 'entrance-steps') {
const stepMat = texturedMat(ctx, 'tile', customColor(el, '#F3F4F6'), w, 1, 0.7);
const steps = 3;
const rise = Math.max(0.42, h / steps);
for (let i = 0; i < steps; i++) {
const sh = rise * (i + 1);
box(ctx, stepMat, x0, 0, D + (steps - 1 - i) * 1.05, w, sh, 1.05, { name: 'EntranceStep' });
box(ctx, flatMat(ctx, '#9AA3AD', 0.85), x0, sh - 0.07, D + (steps - 1 - i) * 1.05 + 0.98, w, 0.07, 0.09, {
cast: false,
bevel: false,
name: 'StepNosing',
});
}
box(ctx, stepMat, x0, 0, D - 0.4, w, rise * steps, 0.45, { name: 'EntranceLanding' });
for (const rx of [x0 + 0.18, x0 + w - 0.18]) {
barBetween3D(ctx, blackMetal, rx, rise + 2.5, D + 3.1, rx, rise * steps + 2.6, D - 0.2, 0.11, 'StepHandrail');
for (const [pz, py] of [
[D + 3.0, rise],
[D + 1.9, rise * 2],
[D + 0.8, rise * 3],
] as const) {
box(ctx, blackMetal, rx - 0.05, py, pz - 0.05, 0.1, 2.55, 0.1, { cast: false, bevel: false, name: 'StepRailPost' });
}
for (let i = 0; i < 3; i++) {
const ry = rise + 1.1 + i * 0.62;
barBetween3D(ctx, blackMetal, rx, ry, D + 3.05, rx, ry + rise * 2, D - 0.15, 0.07, 'StepRailBar');
}
}
return;
}

if (k === 'corbel') {
const material = wallMat(ctx, customColor(el, '#EDE6D6'), undefined, w, h);
corbelAt(ctx, x0 + w / 2, y0 + h, D + 0.04, w, h, 1.6, material);
return;
}

if (k === 'corbel-row') {
const material = wallMat(ctx, customColor(el, '#EDE6D6'), undefined, w, h);
box(ctx, material, x0, y0 + h - 0.3, D + 0.04, w, 0.3, 1.62, { name: 'CorbelRowCap' });
const n = Math.max(2, Math.round(w / 3.6));
for (let i = 0; i < n; i++) {
corbelAt(ctx, x0 + (w * (i + 0.5)) / n, y0 + h - 0.3, D + 0.04, Math.min(1.05, (w / n) * 0.42), h - 0.3, 1.5, material);
}
return;
}

if (k === 'dentil-cornice') {
const material = wallMat(ctx, customColor(el, '#F4EFE4'), undefined, w, h);
box(ctx, material, x0 - 0.06, y0 + h * 0.7, D + 0.04, w + 0.12, h * 0.3, 1.34, { name: 'DentilCorona' });
box(ctx, white, x0, y0 + h * 0.58, D + 0.04, w, h * 0.12, 1.12, { name: 'DentilFillet' });
const n = Math.max(4, Math.floor(w / 0.78));
for (let i = 0; i < n; i++) {
const dx = x0 + (w * i) / n;
box(ctx, material, dx + (w / n) * 0.18, y0 + h * 0.24, D + 0.04, (w / n) * 0.64, h * 0.34, 1.02, {
name: 'DentilTooth',
});
}
box(ctx, material, x0, y0, D + 0.04, w, h * 0.24, 0.82, { name: 'DentilBedMould' });
return;
}

if (k === 'cove-cornice') {
const material = wallMat(ctx, customColor(el, '#F4EFE4'), undefined, w, h);
box(ctx, white, x0 - 0.06, y0 + h * 0.8, D + 0.04, w + 0.12, h * 0.2, 1.3, { name: 'CoveCapFillet' });
for (let i = 0; i < 6; i++) {
const t = i / 6;
const depth = 0.42 + 0.82 * t * t;
box(ctx, material, x0, y0 + h * 0.14 + (h * 0.66 * i) / 6, D + 0.04, w, (h * 0.66) / 6 + 0.02, depth, {
name: 'CoveTier',
});
}
box(ctx, material, x0, y0, D + 0.04, w, h * 0.14, 0.55, { name: 'CoveBedMould' });
}
}

// ---------------------------------------------------------------------------
// 6. Reel Pack (8 kinds) + Parametric Plant Library (4 kinds)
// ---------------------------------------------------------------------------

export function buildReelElement(ctx: BuildCtx, el: FacadeElement): void {
const D = faceZFor(ctx, el);
const x0 = el.xInches * IN;
const y0 = el.yInches * IN;
const w = el.widthInches * IN;
const h = el.heightInches * IN;
const wood = texturedMat(ctx, 'wood', customColor(el, '#A9713F'), Math.max(2, w), Math.max(2, h), 0.74);
const dark = flatMat(
ctx,
el.kind === 'vertical-bar-compound-gate' || el.kind === 'terrace-glass-planter-railing'
? customColor(el, '#2E343B')
: '#2E343B',
0.42,
0.55
);
const cream = flatMat(ctx, el.kind === 'frame-box-balcony' ? customColor(el, '#F3EDE2') : '#F3EDE2', 0.85);
const glass = glassMat(ctx);
const railGlass = railingGlassMat(ctx);
const green = flatMat(ctx, '#5E8C4A', 0.95);

if (el.kind === 'wood-slat-slit-screen') {
const n = Math.max(6, Math.round(el.widthInches / 5));
const sw = w / n;
for (let i = 0; i < n; i++) {
box(ctx, wood, x0 + i * sw + sw * 0.14, y0, D, sw * 0.72, h, 0.28, { bevel: false, name: 'WoodSlat' });
}
for (const f of [0.3, 0.5, 0.7]) {
box(ctx, glass, x0 + w * f - w * 0.0225, y0 + h * 0.36, D + 0.05, w * 0.045, h * 0.42, 0.06, {
cast: false,
bevel: false,
name: 'SlitGlass',
});
}
} else if (el.kind === 'charcoal-grid-panel') {
box(ctx, flatMat(ctx, customColor(el, '#343A42'), 0.7), x0, y0, D, w, h, 0.22, { name: 'CharcoalPanel' });
const cols = Math.max(2, Math.round(el.widthInches / 34));
const rows = Math.max(2, Math.round(el.heightInches / 28));
for (let i = 1; i < cols; i++) {
box(ctx, dark, x0 + (w * i) / cols - 0.025, y0, D + 0.22, 0.05, h, 0.03, { cast: false, bevel: false, name: 'PanelLineV' });
}
for (let i = 1; i < rows; i++) {
box(ctx, dark, x0, y0 + (h * i) / rows - 0.025, D + 0.22, w, 0.05, 0.03, { cast: false, bevel: false, name: 'PanelLineH' });
}
} else if (el.kind === 'entrance-wood-sconce-panel') {
box(ctx, wood, x0, y0, D, w, h, 0.24, { name: 'EntranceWoodPanel' });
const n = Math.max(4, Math.round(el.widthInches / 9));
for (let i = 1; i < n; i++) {
box(ctx, flatMat(ctx, '#5C3D22', 0.85), x0 + (w * i) / n - 0.02, y0, D + 0.24, 0.04, h, 0.03, {
cast: false,
bevel: false,
name: 'WoodGroove',
});
}
box(ctx, dark, x0 + w * 0.68, y0 + h * 0.56, D + 0.3, Math.max(0.18, w * 0.1), h * 0.14, 0.22, { name: 'Sconce' });
const led = soffitLedMat(ctx);
box(ctx, led, x0 + w * 0.68, y0 + h * 0.675, D + 0.52, Math.max(0.18, w * 0.1), h * 0.025, 0.03, {
cast: false,
bevel: false,
name: 'SconceGlow',
});
box(ctx, led, x0 + w * 0.68, y0 + h * 0.56, D + 0.52, Math.max(0.18, w * 0.1), h * 0.025, 0.03, {
cast: false,
bevel: false,
name: 'SconceGlow',
});
} else if (el.kind === 'stone-gate-pillar-planter') {
const stone = texturedMat(ctx, 'stone', customColor(el, '#C9B99B'), Math.max(2, w), Math.max(2, h), 0.9);
box(ctx, cream, x0 - w * 0.08, y0 + h * 0.93, D, w * 1.16, h * 0.07, 1.2, { name: 'PillarCap' });
box(ctx, stone, x0, y0 + h * 0.2, D, w, h * 0.73, 1.1, { name: 'StonePillar' });
for (let i = 1; i < 6; i++) {
box(ctx, flatMat(ctx, '#A8946F', 0.9), x0, y0 + h * 0.2 + (h * 0.73 * i) / 6, D + 1.1, w, 0.04, 0.03, {
cast: false,
bevel: false,
name: 'StoneCourse',
});
}
box(ctx, cream, x0 - w * 0.25, y0, D - 0.2, w * 1.5, h * 0.2, 1.5, { name: 'Planter' });
sphere(ctx, green, x0 + w * 0.2, y0 + h * 0.24, D + 0.55, w * 0.24, 'PlanterShrub');
sphere(ctx, green, x0 + w * 0.8, y0 + h * 0.24, D + 0.55, w * 0.24, 'PlanterShrub');
} else if (el.kind === 'vertical-bar-compound-gate') {
const n = Math.max(8, Math.round(el.widthInches / 5));
const bw = w / n;
box(ctx, dark, x0, y0 + h * 0.94, D, w, h * 0.06, 0.18, { name: 'GateRailTop' });
box(ctx, dark, x0, y0, D, w, h * 0.06, 0.18, { name: 'GateRailBottom' });
for (let i = 0; i < n; i++) {
box(ctx, dark, x0 + i * bw + bw * 0.32, y0, D, bw * 0.36, h, 0.14, { bevel: false, name: 'GateBar' });
}
box(ctx, dark, x0 + w / 2 - 0.06, y0, D, 0.12, h, 0.2, { name: 'GateCentrePost' });
} else if (el.kind === 'terrace-glass-planter-railing') {
const planterH = h * 0.34;
box(ctx, railGlass, x0, y0 + planterH, D, w, h - planterH, 0.07, { cast: false, bevel: false, name: 'TerraceGlass' });
box(ctx, dark, x0, y0 + h - 0.12, D - 0.03, w, 0.12, 0.14, { name: 'Handrail' });
box(ctx, dark, x0, y0, D - 0.25, w, planterH, 0.8, { name: 'Planter' });
const panels = Math.max(2, Math.round(el.widthInches / 36));
for (let i = 0; i < panels; i++) {
shrub(ctx, x0 + (w * (i + 0.5)) / panels, y0 + planterH + 0.22, D + 0.15, Math.min(0.62, w / panels / 3.4));
}
} else {
// frame-box-balcony / recessed-balcony-wood-soffit
const recessed = el.kind === 'recessed-balcony-wood-soffit';
const depth = recessed ? Math.max(0.4, elementDepthFt(el) * 0.35) : elementDepthFt(el);
const frameT = Math.max(0.3, Math.min(w, h) * 0.07);
const frontZ = D + depth;
box(ctx, cream, x0, y0 + h - frameT, D, w, frameT, depth + 0.25, { name: 'FrameTop' });
box(ctx, cream, x0, y0, D, w, frameT, depth + 0.25, { name: 'FrameBottomSlab' });
box(ctx, cream, x0, y0, D, frameT, h, depth + 0.25, { name: 'FrameLeft' });
box(ctx, cream, x0 + w - frameT, y0, D, frameT, h, depth + 0.25, { name: 'FrameRight' });
const soffitMat = texturedMat(ctx, 'wood', '#8A5A33', w, depth, 0.68);
box(ctx, soffitMat, x0 + frameT, y0 + h - frameT - 0.09, D, w - frameT * 2, 0.09, depth + 0.25, {
cast: false,
bevel: false,
name: 'WoodSoffitUnderside',
});
const ledMat = soffitLedMat(ctx);
for (const fx of [0.3, 0.7]) {
cylinder(ctx, ledMat, x0 + w * fx, y0 + h - frameT - 0.13, D + depth * 0.55, 0.16, 0.16, 0.05, 12, {
cast: false,
name: 'SoffitDownlight',
});
}
if (recessed) {
const soffitH = h * 0.14;
box(ctx, wood, x0 + frameT, y0 + h - frameT - soffitH, D + 0.1, w - frameT * 2, soffitH, 0.18, { name: 'WoodSoffit' });
for (let i = 1; i < 8; i++) {
box(ctx, flatMat(ctx, '#5C3D22', 0.85), x0 + frameT + ((w - frameT * 2) * i) / 8, y0 + h - frameT - soffitH, D + 0.28, 0.04, soffitH, 0.03, {
cast: false,
bevel: false,
name: 'SoffitGroove',
});
}
}
const railTop = y0 + Math.min(h * 0.4, 3.5);
box(ctx, railGlass, x0 + frameT, y0 + frameT, frontZ, w - frameT * 2, Math.max(0.5, railTop - y0 - frameT), 0.07, {
cast: false,
bevel: false,
name: 'BalconyGlassRailing',
});
box(ctx, dark, x0 + frameT, railTop - 0.1, frontZ - 0.03, w - frameT * 2, 0.1, 0.14, { name: 'Handrail' });
}
}

export function buildPlantElement(ctx: BuildCtx, el: FacadeElement): void {
const D = ctx.depth;
const x0 = el.xInches * IN;
const y0 = el.yInches * IN;
const w = el.widthInches * IN;
const h = el.heightInches * IN;
const cx = x0 + w / 2;const seed = 500 + Math.round(cx * 17 + y0 * 7);
  if (el.kind === 'neem-tree') {
    addPlant(ctx, buildNeemTree(h, w, seed), cx, y0, D + 6.5);
  } else if (el.kind === 'palm-tree') {
    addPlant(ctx, buildPalmTree(h, w, seed), cx, y0, D + 6.5);
  } else if (el.kind === 'bougainvillea') {
    addPlant(ctx, buildBougainvillea(w, h, seed, false), cx, y0 + h / 2, D + 0.55);
  } else {
    addPlant(ctx, buildShrubPlant(Math.min(w, h) * 0.5, seed), cx, y0 + h * 0.42, D + 2.2);
  }
}

// ---------------------------------------------------------------------------
// 7. Shared Curved / Arch / Rounded Recess Outlines (used by Ref-9, Hero & Registry)
// ---------------------------------------------------------------------------

export function recessShapeKind(kind: string): 'rect' | 'rounded' | 'arch' | 'round' {
  if (kind === 'round-window' || kind === 'circular-window') return 'round';
  if (/arched|arch-/.test(kind)) return 'arch';
  if (/rounded|curved/.test(kind)) return 'rounded';
  return 'rect';
}

export function recessOutline(
  shape: string,
  x: number,
  y: number,
  w: number,
  h: number
): THREE.Shape {
  const s = new THREE.Shape();
  if (shape === 'round') {
    s.absellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, Math.PI * 2, false, 0);
    return s;
  }
  if (shape === 'arch') {
    const r = Math.min(w / 2, h * 0.42);
    s.moveTo(x, y);
    s.lineTo(x, y + h - r);
    s.absarc(x + w / 2, y + h - r, r, Math.PI, 0, true);
    s.lineTo(x + w, y);
    s.closePath();
    return s;
  }
  const r = Math.min(w, h) * 0.2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h);
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

// ---------------------------------------------------------------------------
// 8. Ref-9 Architectural Pack (9 kinds)
// ---------------------------------------------------------------------------

export function buildRef9Element(ctx: BuildCtx, el: FacadeElement): void {
  const D = faceZFor(ctx, el);
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const cream = flatMat(ctx, customColor(el, '#F3EDE2'), 0.85);
  const wood = texturedMat(ctx, 'wood', '#A9713F', Math.max(2, w), Math.max(1, h), 0.72);
  const dark = flatMat(
    ctx,
    el.kind === 'perforated-metal-screen' || el.kind === 'geometric-laser-screen'
      ? customColor(el, '#2E343B')
      : '#2E343B',
    0.42,
    0.58
  );
  const glass = railingGlassMat(ctx);

  if (el.kind === 'cantilever-soffit-slab') {
    const proj = el.projectionInches !== undefined ? Math.max(0.5, el.projectionInches * IN) : 3.2;
    box(ctx, cream, x0, y0 + h * 0.45, D, w, h * 0.55, proj, { name: 'SoffitSlabFascia' });
    box(ctx, wood, x0, y0 + h * 0.36, D, w, h * 0.12, proj, { bevel: false, name: 'WoodSoffitUnderside' });
    const led = soffitLedMat(ctx);
    for (const fx of [0.22, 0.5, 0.78]) {
      cylinder(ctx, led, x0 + w * fx, y0 + h * 0.32, D + proj * 0.53, 0.16, 0.16, 0.05, 14, {
        cast: false,
        name: 'SoffitDownlight',
      });
    }
  } else if (el.kind === 'side-return-wall') {
    box(ctx, cream, x0, y0, D - 3, w, h, 3.2, { name: 'SideReturnWall' });
    for (let i = 1; i < 6; i++) {
      box(ctx, flatMat(ctx, '#B9B2A4', 0.9), x0 + w - 0.04, y0 + (h * i) / 6, D - 3, 0.06, 0.04, 3.2, {
        cast: false,
        bevel: false,
        name: 'ReturnGroove',
      });
    }
  } else if (el.kind === 'perforated-metal-screen') {
    const cols = Math.max(6, Math.round(el.widthInches / 12));
    const rows = Math.max(8, Math.round(el.heightInches / 12));
    for (let i = 0; i <= cols; i++) {
      box(ctx, dark, x0 + (w * i) / cols - 0.05, y0, D, 0.1, h, 0.12, { cast: false, bevel: false, name: 'PerfV' });
    }
    for (let i = 0; i <= rows; i++) {
      box(ctx, dark, x0, y0 + (h * i) / rows - 0.05, D, w, 0.1, 0.12, { cast: false, bevel: false, name: 'PerfH' });
    }
    box(ctx, cream, x0 - 0.12, y0 + h - 0.24, D - 0.05, w + 0.24, 0.24, 0.3, { name: 'PerfFrameTop' });
    box(ctx, cream, x0 - 0.12, y0, D - 0.05, w + 0.24, 0.24, 0.3, { name: 'PerfFrameBottom' });
    box(ctx, cream, x0 - 0.12, y0, D - 0.05, 0.24, h, 0.3, { name: 'PerfFrameL' });
    box(ctx, cream, x0 + w - 0.12, y0, D - 0.05, 0.24, h, 0.3, { name: 'PerfFrameR' });
  } else if (el.kind === 'rounded-frame-balcony' || el.kind === 'arched-soffit-balcony') {
    const t = Math.max(0.35, Math.min(w, h) * 0.09);
    const depth = elementDepthFt(el);
    const kindShape = el.kind === 'arched-soffit-balcony' ? 'arch' : 'rounded';
    const outer = recessOutline(kindShape, x0, y0, w, h);
    const inner = recessOutline(kindShape, x0 + t, y0 + t, w - t * 2, h - t * 2);
    outer.holes.push(new THREE.Path(inner.getPoints(24)));
    extrudeShape(ctx, cream, outer, 0, 0, D, depth, 'CurvedBalconyFrame', 16);
    box(ctx, wood, x0 + t, y0 + h - t - h * 0.14, D + depth * 0.25, w - t * 2, h * 0.14, 0.16, {
      cast: false,
      bevel: false,
      name: 'WoodSoffitBand',
    });
    box(ctx, glass, x0 + t, y0 + t, D + depth - 0.1, w - t * 2, Math.min(h * 0.42, 3.5), 0.07, {
      cast: false,
      bevel: false,
      name: 'BalconyGlass',
    });
    box(ctx, wood, x0 + t, y0 + t, D + depth - 0.55, w - t * 2, h * 0.13, 0.55, { name: 'Planter' });
    const n = Math.max(3, Math.round(el.widthInches / 30));
    for (let i = 0; i < n; i++) {
      shrub(ctx, x0 + t + ((w - t * 2) * (i + 0.5)) / n, y0 + t + h * 0.16, D + depth - 0.3, Math.min(0.6, w / n / 3.2));
    }
  } else if (el.kind === 'timber-louver-shutters') {
    const panels = 4;
    const pw = w / panels;
    const woodDark = texturedMat(ctx, 'wood', '#7C4F2A', Math.max(1, pw), Math.max(1, h), 0.8);
    for (let i = 0; i < panels; i++) {
      const z = D + (i % 2 ? 0.28 : 0.05);
      const slats = Math.max(6, Math.round(el.heightInches / 7));
      for (let s = 0; s < slats; s++) {
        box(ctx, i % 2 ? woodDark : wood, x0 + i * pw + 0.04, y0 + (h * s) / slats, z, pw - 0.08, (h / slats) * 0.62, 0.1, {
          bevel: false,
          name: 'ShutterSlat',
        });
      }
      box(ctx, dark, x0 + i * pw - 0.04, y0, z, 0.08, h, 0.14, { name: 'ShutterPost' });
    }
  } else if (el.kind === 'geometric-laser-screen') {
    const n = Math.max(4, Math.round(el.widthInches / 18));
    for (let i = 0; i <= n; i++) {
      box(ctx, dark, x0 + (w * i) / n - 0.05, y0, D, 0.1, h, 0.12, { cast: false, bevel: false, name: 'GeoV' });
      box(ctx, dark, x0, y0 + (h * i) / n - 0.05, D, w, 0.1, 0.12, { cast: false, bevel: false, name: 'GeoH' });
    }
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const cx = x0 + (w * (i + 0.5)) / n;
        const cy = y0 + (h * (j + 0.5)) / n;
        for (const rot of [Math.PI / 4, -Math.PI / 4]) {
          const d = box(ctx, dark, 0, 0, 0, (w / n) * 0.72, 0.09, 0.1, {
            cast: false,
            bevel: false,
            name: 'GeoDiag',
          });
          d.position.set(cx, cy, D + 0.06);
          d.rotation.z = rot;
        }
      }
    }
  } else if (el.kind === 'car-silhouette') {
    const bodyM = flatMat(ctx, '#EDEDEA', 0.32, 0.25);
    box(ctx, bodyM, x0 + w * 0.05, y0 + h * 0.1, D + 1.2, w * 0.9, h * 0.42, 4.2, { name: 'CarBody' });
    box(ctx, flatMat(ctx, '#8FA6B0', 0.18, 0.3), x0 + w * 0.22, y0 + h * 0.52, D + 1.7, w * 0.56, h * 0.34, 3.2, {
      name: 'CarCabinGlass',
    });
    box(ctx, bodyM, x0 + w * 0.2, y0 + h * 0.86, D + 1.6, w * 0.6, h * 0.07, 3.4, { name: 'CarRoof' });
    for (const fx of [0.17, 0.83]) {
      for (const fz of [1.5, 4.9]) {
        cylinder(ctx, dark, x0 + w * fx, y0 + h * 0.13, D + fz, h * 0.13, h * 0.13, 0.5, 14, {
          rotZ: Math.PI / 2,
          name: 'CarWheel',
        });
      }
    }
    box(ctx, flatMat(ctx, '#D8DEE2', 0.3), x0 + w * 0.09, y0 + h * 0.38, D + 5.42, w * 0.16, h * 0.08, 0.06, {
      cast: false,
      bevel: false,
      name: 'HeadlightL',
    });
    box(ctx, flatMat(ctx, '#D8DEE2', 0.3), x0 + w * 0.75, y0 + h * 0.38, D + 5.42, w * 0.16, h * 0.08, 0.06, {
      cast: false,
      bevel: false,
      name: 'HeadlightR',
    });
  } else if (el.kind === 'scale-figure') {
    const fig = flatMat(ctx, '#4A4A48', 0.9);
    const cx = x0 + w / 2;
    sphere(ctx, fig, cx, y0 + h * 0.93, D + 2.2, Math.min(w * 0.3, h * 0.07), 'FigureHead');
    box(ctx, fig, cx - w * 0.17, y0 + h * 0.48, D + 2.05, w * 0.34, h * 0.38, 0.3, { name: 'FigureTorso' });
    box(ctx, fig, cx - w * 0.16, y0, D + 2.05, w * 0.13, h * 0.5, 0.3, { name: 'FigureLegL' });
    box(ctx, fig, cx + w * 0.03, y0, D + 2.05, w * 0.13, h * 0.5, 0.3, { name: 'FigureLegR' });
    box(ctx, fig, cx - w * 0.32, y0 + h * 0.5, D + 2.05, w * 0.11, h * 0.34, 0.26, { name: 'FigureArmL' });
    box(ctx, fig, cx + w * 0.21, y0 + h * 0.5, D + 2.05, w * 0.11, h * 0.34, 0.26, { name: 'FigureArmR' });
  }
}

// ---------------------------------------------------------------------------
// 9. Depth-30 Architectural Look Pack (30 kinds)
// ---------------------------------------------------------------------------

export function buildDepth30Element(ctx: BuildCtx, el: FacadeElement): void {
  const D = faceZFor(ctx, el);
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const cx = x0 + w / 2;

  const baseDepth = elementDepthFt({ ...el, projectionInches: undefined, depthShadow: undefined });
  const dScale = Math.max(0.25, elementDepthFt(el) / Math.max(0.25, baseDepth));
  const sd = (baseFt: number) => Math.max(0.15, baseFt * dScale);

  const cream = flatMat(ctx, customColor(el, '#F3EDE2'), 0.85);
  const wood = texturedMat(ctx, 'wood', customColor(el, '#A9713F'), Math.max(2, w), Math.max(2, h), 0.76);
  const woodD = texturedMat(ctx, 'vwood', '#7C4F2A', Math.max(2, w), Math.max(2, h), 0.82);
  const dark = flatMat(ctx, '#2E343B', 0.42, 0.58);
  const stone = texturedMat(ctx, 'stone', customColor(el, '#C9B99B'), Math.max(2, w), Math.max(2, h), 0.88);
  const terra = texturedMat(ctx, 'terracotta', customColor(el, '#B55D45'), Math.max(2, w), Math.max(2, h), 0.84);
  const brick = texturedMat(ctx, 'brick', customColor(el, '#A8543C'), Math.max(2, w), Math.max(2, h), 0.88);
  const green = flatMat(ctx, '#4C733E', 0.92);
  const glass = glassMat(ctx);
  const rail = railingGlassMat(ctx);
  const back = flatMat(ctx, '#3A342C', 0.94);

  const frame = (depth: number, t = Math.max(0.28, Math.min(w, h) * 0.09)) => {
    const fd = sd(depth);
    box(ctx, cream, x0, y0 + h - t, D, w, t, fd, { name: 'DepthFrameTop' });
    box(ctx, cream, x0, y0, D, w, t, fd, { name: 'DepthFrameBottom' });
    box(ctx, cream, x0, y0, D, t, h, fd, { name: 'DepthFrameL' });
    box(ctx, cream, x0 + w - t, y0, D, t, h, fd, { name: 'DepthFrameR' });
    box(ctx, wood, x0 + t, y0 + h - t - h * 0.1, D, w - t * 2, h * 0.1, fd, {
      cast: false,
      bevel: false,
      name: 'DepthSoffit',
    });
  };
  const columns = (n: number, top: number, bot: number, z: number) => {
    for (let i = 0; i < n; i++) {
      box(ctx, cream, x0 + (w * (i + 0.5)) / n - 0.16, bot, z, 0.32, top - bot, 0.32, { name: 'DepthColumn' });
    }
  };
  const grid = (mat2: THREE.Material, z: number, cols: number, rows: number, bar = 0.1) => {
    for (let i = 0; i <= cols; i++) {
      box(ctx, mat2, x0 + (w * i) / cols - bar / 2, y0, z, bar, h, bar, {
        cast: false,
        bevel: false,
        name: 'DepthGridV',
      });
    }
    for (let i = 0; i <= rows; i++) {
      box(ctx, mat2, x0, y0 + (h * i) / rows - bar / 2, z, w, bar, bar, {
        cast: false,
        bevel: false,
        name: 'DepthGridH',
      });
    }
  };
  const shrubs = (n: number, yy: number, z: number) => {
    for (let i = 0; i < n; i++) {
      shrub(ctx, x0 + (w * (i + 0.5)) / n, yy, z, Math.min(0.55, w / n / 3));
    }
  };

  switch (el.kind) {
    case 'jharokha-balcony':
      frame(3);
      box(ctx, glass, x0 + w * 0.18, y0 + h * 0.3, D + 0.4, w * 0.64, h * 0.4, 0.08, {
        cast: false,
        bevel: false,
        name: 'JharokhaGlass',
      });
      box(ctx, terra, x0 - w * 0.04, y0 + h * 0.88, D, w * 1.08, h * 0.12, sd(3.4), { name: 'JharokhaChhatri' });
      for (const f of [0.25, 0.5, 0.75]) {
        box(ctx, stone, x0 + w * f - 0.18, y0 - h * 0.02, D + 1.2, 0.36, h * 0.22, 1.6, { name: 'JharokhaCorbel' });
      }
      break;

    case 'deep-verandah-colonnade':
      box(ctx, back, x0 + w * 0.06, y0, D, w * 0.88, h * 0.84, 0.2, { bevel: false, name: 'VerandahBack' });
      box(ctx, glass, cx - w * 0.12, y0, D + 0.25, w * 0.24, h * 0.62, 0.08, {
        cast: false,
        bevel: false,
        name: 'VerandahDoor',
      });
      box(ctx, wood, x0, y0 + h * 0.84, D, w, h * 0.16, sd(5), { name: 'VerandahSoffitRoof' });
      columns(4, y0 + h * 0.84, y0, D + sd(4.6));
      box(ctx, stone, x0, y0, D, w, 0.25, sd(5.2), { name: 'VerandahFloor' });
      break;

    case 'eggcrate-brise-soleil': {
      box(ctx, glass, x0 + w * 0.05, y0 + h * 0.05, D, w * 0.9, h * 0.9, 0.08, {
        cast: false,
        bevel: false,
        name: 'EggcrateGlass',
      });
      const cN = Math.max(3, Math.round(el.widthInches / 24));
      const rN = Math.max(3, Math.round(el.heightInches / 24));
      const fd = sd(1.4);
      for (let i = 0; i <= cN; i++) box(ctx, cream, x0 + (w * i) / cN - 0.09, y0, D + 0.15, 0.18, h, fd, { name: 'EggcrateV' });
      for (let i = 0; i <= rN; i++) box(ctx, cream, x0, y0 + (h * i) / rN - 0.09, D + 0.15, w, 0.18, fd, { name: 'EggcrateH' });
      break;
    }

    case 'angled-fin-array': {
      box(ctx, glass, x0 + w * 0.05, y0 + h * 0.05, D, w * 0.9, h * 0.9, 0.08, {
        cast: false,
        bevel: false,
        name: 'FinGlass',
      });
      const n = Math.max(5, Math.round(el.widthInches / 15));
      for (let i = 0; i < n; i++) {
        const fin = box(ctx, wood, 0, 0, 0, 0.12, h, sd(1.15), { bevel: false, name: 'AngledFin' });
        fin.position.set(x0 + (w * (i + 0.5)) / n, y0 + h / 2, D + 0.75);
        fin.rotation.y = Math.PI / 4;
      }
      break;
    }

    case 'void-cube-frame':
      frame(3);
      shrubs(3, y0 + h * 0.18, D + 1.6);
      sphere(ctx, soffitLedMat(ctx), cx, y0 + h * 0.62, D + 1.5, Math.min(w, h) * 0.09, 'VoidLight');
      break;

    case 'offset-stacked-box':
      box(ctx, stone, x0, y0, D, w * 0.78, h * 0.5, sd(3.2), { name: 'OffsetLower' });
      box(ctx, glass, x0 + w * 0.1, y0 + h * 0.12, D + sd(3.2) + 0.02, w * 0.5, h * 0.28, 0.06, {
        cast: false,
        bevel: false,
        name: 'OffsetGlassLow',
      });
      box(ctx, cream, x0 + w * 0.22, y0 + h * 0.52, D, w * 0.78, h * 0.48, sd(3.5), { name: 'OffsetUpper' });
      box(ctx, glass, x0 + w * 0.34, y0 + h * 0.64, D + sd(3.5) + 0.02, w * 0.42, h * 0.26, 0.06, {
        cast: false,
        bevel: false,
        name: 'OffsetGlassUp',
      });
      break;

    case 'glass-penthouse-box':
      box(ctx, stone, x0, y0, D, w, 0.3, 5.4, { name: 'PenthouseTerrace' });
      box(ctx, glass, x0 + w * 0.16, y0 + h * 0.18, D + 1.2, w * 0.68, h * 0.64, 3.6, {
        cast: false,
        bevel: false,
        name: 'PenthouseGlass',
      });
      box(ctx, cream, x0 + w * 0.1, y0 + h * 0.86, D + 0.9, w * 0.8, h * 0.14, 4.2, { name: 'PenthouseRoof' });
      box(ctx, rail, x0, y0 + 0.3, D + 5.1, w, h * 0.28, 0.07, { cast: false, bevel: false, name: 'PenthouseRail' });
      shrubs(5, y0 + 0.55, D + 4.6);
      break;

    case 'chhatri-pavilion': {
      box(ctx, back, x0 + w * 0.18, y0, D, w * 0.64, h * 0.58, 0.2, { bevel: false, name: 'ChhatriBack' });
      columns(3, y0 + h * 0.58, y0, D + 3.4);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(w * 0.46, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2),
        terra
      );
      dome.position.set(cx, y0 + h * 0.58, D + 1.9);
      dome.scale.y = (h * 0.42) / (w * 0.46);
      dome.castShadow = true;
      dome.name = 'ChhatriDome';
      addObj(ctx, dome);
      sphere(ctx, woodD, cx, y0 + h, D + 1.9, 0.14, 'ChhatriFinial');
      break;
    }

    case 'barrel-vault-roof': {
      const vault = new THREE.Mesh(
        new THREE.CylinderGeometry(w / 2, w / 2, 4, 28, 1, false, 0, Math.PI),
        cream
      );
      vault.rotation.z = Math.PI / 2;
      vault.rotation.y = Math.PI / 2;
      vault.position.set(cx, y0 + h * 0.18, D + 2);
      vault.castShadow = true;
      vault.name = 'BarrelVault';
      addObj(ctx, vault);
      box(ctx, wood, x0, y0, D, w, h * 0.18, 4.2, { name: 'VaultEave' });
      break;
    }

    case 'dormer-window':
      box(ctx, cream, x0 + w * 0.18, y0, D, w * 0.64, h * 0.72, 2.5, { name: 'DormerBox' });
      box(ctx, glass, x0 + w * 0.3, y0 + h * 0.14, D + 2.52, w * 0.4, h * 0.46, 0.06, {
        cast: false,
        bevel: false,
        name: 'DormerGlass',
      });
      box(ctx, terra, x0 + w * 0.08, y0 + h * 0.72, D - 0.2, w * 0.84, h * 0.16, 2.9, { name: 'DormerRoof' });
      break;

    case 'octagonal-turret': {
      const tur = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.44, w * 0.44, h * 0.72, 8), cream);
      tur.position.set(cx, y0 + h * 0.36, D + 1.8);
      tur.castShadow = true;
      tur.name = 'OctTurret';
      addObj(ctx, tur);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(w * 0.52, h * 0.28, 8), terra);
      cone.position.set(cx, y0 + h * 0.86, D + 1.8);
      cone.castShadow = true;
      cone.name = 'TurretCone';
      addObj(ctx, cone);
      box(ctx, glass, cx - w * 0.08, y0 + h * 0.38, D + 2.2, w * 0.16, h * 0.3, 0.06, {
        cast: false,
        bevel: false,
        name: 'TurretGlass',
      });
      break;
    }

    case 'double-skin-brick-screen': {
      box(ctx, glass, x0 + w * 0.06, y0 + h * 0.05, D, w * 0.88, h * 0.9, 0.08, {
        cast: false,
        bevel: false,
        name: 'BrickSkinGlass',
      });
      const cN = Math.max(4, Math.round(el.widthInches / 18));
      const rN = Math.max(5, Math.round(el.heightInches / 18));
      for (let r = 0; r < rN; r++) {
        for (let c = 0; c < cN; c++) {
          if ((r + c) % 2 === 0) {
            box(ctx, brick, x0 + (w * c) / cN + 0.04, y0 + (h * r) / rN + 0.04, D + 1.0, w / cN - 0.08, h / rN - 0.08, 0.35, {
              name: 'BrickSkinBlock',
            });
          }
        }
      }
      break;
    }

    case 'mashrabiya-screen-box':
      frame(2);
      grid(wood, D + sd(1.9), 5, 6, 0.14);
      break;

    case 'pooja-niche':
      box(ctx, back, x0 + w * 0.14, y0, D, w * 0.72, h * 0.92, 0.5, { bevel: false, name: 'PoojaRecess' });
      box(ctx, cream, x0 + w * 0.06, y0 + h * 0.82, D, w * 0.88, h * 0.18, 1.0, { name: 'PoojaArchTop' });
      box(ctx, stone, x0 + w * 0.18, y0 + h * 0.2, D + 0.4, w * 0.64, 0.14, 0.8, { name: 'PoojaShelf' });
      sphere(ctx, soffitLedMat(ctx), cx, y0 + h * 0.38, D + 0.85, Math.max(0.12, w * 0.08), 'DiyaGlow');
      break;

    case 'tulsi-vrindavan':
      box(ctx, terra, x0 + w * 0.22, y0, D + 0.6, w * 0.56, h * 0.62, 1.4, { name: 'TulsiPedestal' });
      box(ctx, back, cx - w * 0.1, y0 + h * 0.18, D + 2.02, w * 0.2, h * 0.26, 0.05, {
        cast: false,
        bevel: false,
        name: 'TulsiNiche',
      });
      shrub(ctx, cx, y0 + h * 0.78, D + 1.3, Math.min(0.55, w * 0.34));
      break;

    case 'otta-sitout-platform':
      box(ctx, back, x0 + w * 0.1, y0 + h * 0.25, D, w * 0.8, h * 0.55, 0.2, { bevel: false, name: 'OttaBack' });
      box(ctx, terra, x0, y0 + h * 0.8, D, w, h * 0.2, 4.2, { name: 'OttaRoof' });
      columns(3, y0 + h * 0.8, y0 + h * 0.25, D + 3.8);
      box(ctx, stone, x0, y0, D, w, h * 0.25, 4.4, { name: 'OttaPlatform' });
      break;

    case 'torana-gateway-arch':
      box(ctx, cream, x0 + w * 0.06, y0, D + 1.2, w * 0.16, h * 0.72, 1.2, { name: 'ToranaL' });
      box(ctx, cream, x0 + w * 0.78, y0, D + 1.2, w * 0.16, h * 0.72, 1.2, { name: 'ToranaR' });
      box(ctx, cream, x0, y0 + h * 0.72, D + 1.2, w, h * 0.2, 1.2, { name: 'ToranaArchBand' });
      shrubs(3, y0 + 0.35, D + 3.2);
      break;

    case 'paving-apron': {
      const ph = Math.max(0.12, h * 0.25);
      box(ctx, stone, x0, y0, D + 0.2, w, ph, 6, { name: 'PavingApron' });
      for (let i = 1; i < 5; i++) {
        box(ctx, dark, x0 + (w * i) / 5 - 0.03, y0 + ph, D + 0.2, 0.06, 0.03, 6, {
          cast: false,
          bevel: false,
          name: 'PavingJoint',
        });
      }
      break;
    }

    case 'rangoli-threshold': {
      const disc = cylinder(ctx, flatMat(ctx, '#FFF8EC', 0.9), cx, y0 + 0.02, D + 1.8, w * 0.42, w * 0.42, 0.05, 20, {
        cast: false,
        name: 'Rangoli',
      });
      disc.scale.z *= 0.75;
      const inner = cylinder(ctx, flatMat(ctx, '#F2C14E', 0.9), cx, y0 + 0.03, D + 1.8, w * 0.18, w * 0.18, 0.06, 16, {
        cast: false,
        name: 'RangoliCentre',
      });
      inner.scale.z *= 0.75;
      box(ctx, stone, x0 + w * 0.1, y0 + h * 0.5, D + 0.2, w * 0.8, h * 0.4, 0.8, { name: 'ThresholdStep' });
      break;
    }

    case 'overhanging-branch-frame': {
      const br = cylinder(ctx, woodD, cx, y0 + h * 0.72, D + 4.5, 0.14, 0.2, w * 0.95, 10, {
        rotZ: Math.PI / 2.25,
        name: 'Branch',
      });
      br.rotation.z = Math.PI / 2.25;
      shrubs(5, y0 + h * 0.78, D + 4.5);
      shrubs(3, y0 + h * 0.45, D + 4.8);
      break;
    }

    case 'neighbour-silhouettes':
      box(ctx, flatMat(ctx, '#D8D3C8', 0.95), x0, y0, D - 0.6, w * 0.3, h * 0.75, 1.2, { name: 'NeighbourL' });
      box(ctx, flatMat(ctx, '#CFC8BC', 0.95), x0 + w * 0.7, y0, D - 0.6, w * 0.3, h * 0.85, 1.2, { name: 'NeighbourR' });
      box(ctx, cream, x0 + w * 0.34, y0, D, w * 0.32, h * 0.92, 2.2, { name: 'NeighbourMain' });
      box(ctx, glass, x0 + w * 0.42, y0 + h * 0.3, D + 2.22, w * 0.16, h * 0.35, 0.06, {
        cast: false,
        bevel: false,
        name: 'NeighbourGlass',
      });
      break;

    case 'dappled-tree-shadow': {
      const m = new THREE.MeshBasicMaterial({ color: '#2E4030', transparent: true, opacity: 0.2, depthWrite: false });
      for (let i = 0; i < 12; i++) {
        const e = new THREE.Mesh(new THREE.CircleGeometry(w * (0.05 + (i % 3) * 0.02), 14), m);
        e.position.set(x0 + (w * (((i * 37) % 90) + 5)) / 100, y0 + (h * (((i * 53) % 85) + 8)) / 100, D + 0.12);
        e.scale.y = 0.7;
        e.name = 'DappleShadow';
        addObj(ctx, e);
      }
      break;
    }

    case 'scooter-silhouette':
      box(ctx, terra, x0 + w * 0.14, y0 + h * 0.28, D + 2.2, w * 0.66, h * 0.34, 1.1, { name: 'ScooterBody' });
      box(ctx, dark, x0 + w * 0.34, y0 + h * 0.62, D + 2.25, w * 0.34, h * 0.13, 1.0, { name: 'ScooterSeat' });
      for (const f of [0.2, 0.82]) {
        cylinder(ctx, dark, x0 + w * f, y0 + h * 0.18 - 0.14, D + 2.75, h * 0.18, h * 0.18, 0.28, 14, {
          rotX: Math.PI / 2,
          name: 'ScooterWheel',
        });
      }
      box(ctx, dark, x0 + w * 0.8, y0 + h * 0.5, D + 2.6, 0.1, h * 0.42, 0.1, { name: 'ScooterStem' });
      break;

    case 'open-casement-shutter': {
      box(ctx, back, x0 + w * 0.3, y0 + h * 0.06, D, w * 0.62, h * 0.88, 0.3, { bevel: false, name: 'CasementOpening' });
      box(ctx, glass, x0 + w * 0.58, y0 + h * 0.14, D + 0.35, w * 0.28, h * 0.72, 0.06, {
        cast: false,
        bevel: false,
        name: 'CasementFixed',
      });
      const leaf = box(ctx, wood, 0, 0, 0, w * 0.3, h * 0.84, 0.1, { name: 'CasementLeafOpen' });
      leaf.position.set(x0 + w * 0.16, y0 + h * 0.5, D + 1.1);
      leaf.rotation.y = -Math.PI / 3.2;
      break;
    }

    case 'safety-grill-box':
      box(ctx, glass, x0 + w * 0.14, y0 + h * 0.12, D + 0.2, w * 0.72, h * 0.76, 0.07, {
        cast: false,
        bevel: false,
        name: 'GrillGlass',
      });
      frame(1.5, Math.max(0.16, Math.min(w, h) * 0.06));
      grid(dark, D + sd(1.45), 5, 3, 0.07);
      break;

    case 'retractable-fabric-awning': {
      const aw = box(ctx, terra, 0, 0, 0, w, 0.08, sd(3), { bevel: false, name: 'FabricAwning' });
      aw.position.set(cx, y0 + h * 0.62, D + sd(1.6));
      aw.rotation.x = 0.5;
      box(ctx, woodD, x0, y0 + h * 0.42, D + sd(2.9), w, h * 0.18, 0.14, { name: 'AwningValance' });
      box(ctx, dark, x0 + w * 0.06, y0, D + sd(2.7), 0.08, h * 0.55, 0.08, { name: 'AwningArmL' });
      box(ctx, dark, x0 + w * 0.9, y0, D + sd(2.7), 0.08, h * 0.55, 0.08, { name: 'AwningArmR' });
      break;
    }

    case 'shopfront-signboard':
      box(ctx, dark, x0, y0 + h * 0.76, D + 1.2, w, h * 0.24, 0.7, { name: 'Signboard' });
      box(ctx, soffitLedMat(ctx), x0 + w * 0.3, y0 + h * 0.84, D + 1.92, w * 0.4, h * 0.08, 0.04, {
        cast: false,
        bevel: false,
        name: 'SignGlow',
      });
      box(ctx, glass, x0 + w * 0.06, y0 + h * 0.06, D + 0.3, w * 0.56, h * 0.62, 0.08, {
        cast: false,
        bevel: false,
        name: 'ShopGlass',
      });
      box(ctx, flatMat(ctx, '#8B949B', 0.6, 0.3), x0 + w * 0.68, y0 + h * 0.06, D + 0.3, w * 0.26, h * 0.62, 0.14, {
        name: 'ShopShutter',
      });
      break;

    case 'utility-louver-tower':
      box(ctx, cream, x0 + w * 0.14, y0, D, w * 0.62, h * 0.92, sd(2), { name: 'UtilityTower' });
      for (let i = 0; i < 9; i++) {
        box(ctx, dark, x0 + w * 0.2, y0 + h * (0.08 + i * 0.09), D + sd(2), w * 0.5, h * 0.045, 0.06, {
          cast: false,
          bevel: false,
          name: 'UtilityLouver',
        });
      }
      box(ctx, stone, x0 + w * 0.06, y0 + h * 0.92, D - 0.1, w * 0.84, h * 0.08, sd(2.3), { name: 'UtilityCap' });
      break;

    case 'glass-lift-tower':
      box(ctx, glass, x0 + w * 0.16, y0, D + 0.4, w * 0.6, h * 0.9, 3.4, {
        cast: false,
        bevel: false,
        name: 'LiftShaft',
      });
      box(ctx, flatMat(ctx, '#FFE2B0', 0.5), x0 + w * 0.24, y0 + h * 0.14, D + 1.2, w * 0.44, h * 0.34, 1.8, {
        name: 'LiftCabin',
      });
      box(ctx, cream, x0 + w * 0.08, y0 + h * 0.9, D + 0.2, w * 0.8, h * 0.1, 3.9, { name: 'LiftHeadroom' });
      break;

    case 'window-seat-box':
      frame(2.5);
      box(ctx, glass, x0 + w * 0.16, y0 + h * 0.36, D + 0.4, w * 0.68, h * 0.5, 0.07, {
        cast: false,
        bevel: false,
        name: 'SeatGlass',
      });
      box(ctx, flatMat(ctx, '#C8A87E', 0.9), x0 + w * 0.12, y0 + h * 0.16, D + 0.5, w * 0.76, h * 0.14, 1.9, {
        name: 'WindowSeat',
      });
      box(ctx, terra, x0 + w * 0.28, y0 + h * 0.3, D + 1.6, w * 0.16, h * 0.16, 0.4, { name: 'SeatCushion' });
      box(ctx, green, x0 + w * 0.54, y0 + h * 0.3, D + 1.6, w * 0.16, h * 0.16, 0.4, { name: 'SeatCushion2' });
      break;

    default:
      break;
  }
}

// ---------------------------------------------------------------------------
// 10. Phase 4 Hero Architectural Elements — Batch 1 (5 kinds)
// ---------------------------------------------------------------------------

export function buildHeroBatch1Element(ctx: BuildCtx, el: FacadeElement): void {
  const D = faceZFor(ctx, el);
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const depth = elementDepthFt(el);
  const frameMat = flatMat(ctx, customColor(el, '#2E343B'), 0.36, 0.62);
  const woodMat = texturedMat(ctx, 'wood', customColor(el, '#A9713F'), Math.max(2, w), Math.max(2, h), 0.72);
  const rccMat = texturedMat(ctx, 'concrete', customColor(el, '#EAE4D8'), Math.max(2, w), Math.max(2, h), 0.86);
  const glass = glassMat(ctx);

  if (el.kind === 'staircase-interior-glazing') {
    const fT = 0.22;
    const cols = Math.max(2, Math.min(4, el.divisions ?? Math.round(el.widthInches / 28)));
    const rows = Math.max(3, Math.min(7, Math.round(el.heightInches / 42)));
    box(ctx, flatMat(ctx, '#353A40', 0.94), x0 + fT, y0 + fT, D - 1.4, w - fT * 2, h - fT * 2, 0.15, {
      bevel: false,
      name: 'StairwellBack',
    });
    const stairMat = flatMat(ctx, '#C8C2B6', 0.88);
    const flights = Math.max(2, Math.min(4, Math.round(el.heightInches / 84)));
    const flH = (h - fT * 2) / flights;
    const steps = 6;
    for (let fl = 0; fl < flights; fl++) {
      const goR = fl % 2 === 0;
      const runW = (w - fT * 2) * 0.74;
      const stepW = runW / steps;
      const stepH = (flH * 0.82) / steps;
      for (let s = 0; s < steps; s++) {
        const sx = goR ? x0 + fT + w * 0.1 + s * stepW : x0 + w - fT - w * 0.1 - (s + 1) * stepW;
        box(ctx, stairMat, sx, y0 + fT + fl * flH + s * stepH, D - 1.15, stepW + 0.05, stepH * 0.65, 0.95, {
          name: 'InteriorStairStep',
        });
      }
      box(ctx, stairMat, x0 + fT, y0 + fT + (fl + 1) * flH - 0.35, D - 1.25, w - fT * 2, 0.32, 1.1, {
        name: 'InteriorLanding',
      });
    }
    box(ctx, frameMat, x0, y0 + h - fT, D, w, fT, 0.32, { name: 'StairFrameTop' });
    box(ctx, frameMat, x0, y0, D, w, fT, 0.32, { name: 'StairFrameBot' });
    box(ctx, frameMat, x0, y0, D, fT, h, 0.32, { name: 'StairFrameL' });
    box(ctx, frameMat, x0 + w - fT, y0, D, fT, h, 0.32, { name: 'StairFrameR' });
    for (let c = 1; c < cols; c++) {
      box(ctx, frameMat, x0 + (w * c) / cols - 0.08, y0, D + 0.04, 0.16, h, 0.28, { name: 'StairMullion' });
    }
    for (let r = 1; r < rows; r++) {
      box(ctx, frameMat, x0, y0 + (h * r) / rows - 0.07, D + 0.04, w, 0.14, 0.28, { name: 'StairTransom' });
    }
    box(ctx, glass, x0 + fT, y0 + fT, D + 0.08, w - fT * 2, h - fT * 2, 0.06, {
      cast: false,
      bevel: false,
      name: 'StairGlass',
    });
  } else if (el.kind === 'timber-oculus-slat-screen') {
    const outerR = Math.min(w, h) * 0.34;
    const ringT = Math.max(0.28, Math.min(w, h) * 0.065);
    const innerR = Math.max(0.2, outerR - ringT);
    const cx = x0 + w * 0.5;
    const cy = y0 + h * 0.5;
    const count = Math.max(8, Math.min(28, Math.round(el.widthInches / 4.5)));
    const pitch = w / count;
    const slatW = pitch * 0.55;

    for (let i = 0; i < count; i++) {
      const sx = x0 + i * pitch + (pitch - slatW) * 0.5;
      const dx = Math.abs(sx + slatW * 0.5 - cx);
      if (dx >= outerR - 0.05) {
        box(ctx, woodMat, sx, y0, D, slatW, h, depth * 0.65, { bevel: false, name: 'OculusSlat' });
      } else {
        const chord = Math.sqrt(Math.max(0, outerR * outerR - dx * dx));
        const botH = Math.max(0, cy - chord - y0);
        const topY = cy + chord;
        const topH = Math.max(0, y0 + h - topY);
        if (botH > 0.05) box(ctx, woodMat, sx, y0, D, slatW, botH, depth * 0.65, { bevel: false, name: 'OculusSlat' });
        if (topH > 0.05) box(ctx, woodMat, sx, topY, D, slatW, topH, depth * 0.65, { bevel: false, name: 'OculusSlat' });
      }
    }
    const ring = new THREE.Shape();
    ring.absarc(cx, cy, outerR, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    hole.absarc(cx, cy, innerR, 0, Math.PI * 2, true);
    ring.holes.push(hole);
    extrudeShape(ctx, woodMat, ring, 0, 0, D, depth, 'OculusTimberRing', 24);
  } else if (el.kind === 'angled-bifold-shutters') {
    const leaves = Math.max(4, Math.min(8, el.divisions ?? Math.round(el.widthInches / 22)));
    const bayW = w / leaves;
    const leafW = bayW * 0.96;
    const trackH = 0.2;
    box(ctx, frameMat, x0, y0 + h - trackH, D, w, trackH, 0.35, { name: 'BifoldTrackTop' });
    box(ctx, frameMat, x0, y0, D, w, trackH, 0.35, { name: 'BifoldTrackBot' });
    const leafH = Math.max(0.5, h - trackH * 2);
    const angle = THREE.MathUtils.degToRad(34);
    for (let i = 0; i < leaves; i++) {
      const lx = x0 + (i + 0.5) * bayW;
      const leafMesh = box(ctx, woodMat, 0, 0, 0, leafW, leafH, 0.14, { name: 'BifoldShutterLeaf' });
      leafMesh.position.set(lx, y0 + trackH + leafH * 0.5, D + depth * 0.45);
      leafMesh.rotation.y = i % 2 === 0 ? angle : -angle;
    }
  } else if (el.kind === 'curved-rcc-c-frame') {
    const bandT = Math.max(0.55, Math.min(w, h) * 0.125);
    const outer = recessOutline('rounded', x0, y0, w, h);
    const inner = recessOutline('rounded', x0 + bandT, y0 + bandT, w - bandT * 2, h - bandT * 2);
    outer.holes.push(new THREE.Path(inner.getPoints(24)));
    extrudeShape(ctx, rccMat, outer, 0, 0, D, depth, 'CurvedRccCFrame', 18);
    const soffitMat = texturedMat(ctx, 'wood', '#9C6D44', w, depth, 0.68);
    box(
      ctx,
      soffitMat,
      x0 + bandT * 1.4,
      y0 + h - bandT - 0.08,
      D + 0.08,
      Math.max(1, w - bandT * 2.8),
      0.08,
      Math.max(0.2, depth - 0.12),
      { cast: false, bevel: false, name: 'CurvedWoodSoffit' }
    );
    const ledMat = soffitLedMat(ctx);
    for (const f of [0.3, 0.5, 0.7]) {
      cylinder(ctx, ledMat, x0 + w * f, y0 + h - bandT - 0.11, D + depth * 0.52, 0.15, 0.15, 0.04, 12, {
        cast: false,
        name: 'SoffitDownlight',
      });
    }
  } else if (el.kind === 'interlocking-l-frame-band') {
    const legT = Math.max(0.55, Math.min(w * 0.11, 1.0));
    const headT = Math.max(0.55, Math.min(h * 0.075, 1.08));
    const midY = y0 + h * 0.52;
    const midT = headT * 0.75;
    box(ctx, frameMat, x0, y0 + h - headT, D, w, headT, depth, { name: 'LFrameTop' });
    box(ctx, frameMat, x0, y0, D, legT, h, depth, { name: 'LFrameLegL' });
    box(ctx, frameMat, x0 + w - legT, midY, D, legT, h - (midY - y0), depth, { name: 'LFrameLegUpperR' });
    box(ctx, frameMat, x0 + legT, midY - midT, D, w - legT, midT, depth, { name: 'LFrameMidTie' });
    box(ctx, frameMat, x0, y0, D, w * 0.58, headT, depth, { name: 'LFrameBaseFoot' });
  }
}

// ---------------------------------------------------------------------------
// 11. Phase 4 Hero Architectural Elements — Batch 2 (5 kinds)
// ---------------------------------------------------------------------------

export function buildHeroBatch2Element(ctx: BuildCtx, el: FacadeElement): void {
  const D = faceZFor(ctx, el);
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const depth = elementDepthFt(el);
  const darkMetal = flatMat(ctx, '#2C3138', 0.38, 0.62);
  const woodMat = texturedMat(ctx, 'wood', '#B88D63', Math.max(2, w), Math.max(2, h), 0.72);

  if (el.kind === 'arched-portal-compound-gate') {
    const portalMat = texturedMat(ctx, 'plaster', customColor(el, '#F3EFE6'), Math.max(2, w), Math.max(2, h), 0.86);
    const pierW = Math.max(0.85, w * 0.13);
    const headH = Math.max(0.85, h * 0.16);
    const linerT = Math.max(0.22, pierW * 0.28);
    const ow = Math.max(2, w - pierW * 2);
    const oh = Math.max(2, h - headH);

    const outer = recessOutline('arch', x0, y0, w, h);
    const openHole = recessOutline('arch', x0 + pierW, y0, ow, oh);
    outer.holes.push(new THREE.Path(openHole.getPoints(24)));
    extrudeShape(ctx, portalMat, outer, 0, 0, D, depth, 'ArchedGatePortal', 18);

    const woodOuter = recessOutline('arch', x0 + pierW, y0, ow, oh);
    const woodHole = recessOutline('arch', x0 + pierW + linerT, y0, Math.max(1, ow - linerT * 2), Math.max(1, oh - linerT));
    woodOuter.holes.push(new THREE.Path(woodHole.getPoints(24)));
    extrudeShape(ctx, woodMat, woodOuter, 0, 0, D + 0.12, Math.max(0.3, depth - 0.24), 'ArchedGateWoodLiner', 18);

    const gx = x0 + pierW + linerT;
    const gw = Math.max(1, ow - linerT * 2);
    const gh = Math.max(1, oh - linerT);
    const archR = Math.min(gw / 2, gh * 0.42);
    const gateZ = D + depth * 0.45;
    const bars = Math.max(10, Math.min(26, Math.round(gw * 3.2)));
    for (let i = 0; i < bars; i++) {
      const bx = gx + ((i + 0.5) * gw) / bars;
      const dx = Math.abs(bx - (gx + gw / 2));
      const barH = dx < archR ? gh - archR + Math.sqrt(Math.max(0, archR * archR - dx * dx)) : gh - archR;
      box(ctx, darkMetal, bx - 0.03, y0, gateZ, 0.06, Math.max(0.5, barH), 0.08, {
        bevel: false,
        name: 'PortalGateBar',
      });
    }
    box(ctx, darkMetal, gx, y0 + gh * 0.45, gateZ, gw, 0.1, 0.1, { name: 'PortalGateMidRail' });
    box(ctx, darkMetal, gx + gw / 2 - 0.08, y0, gateZ, 0.16, gh, 0.12, { name: 'PortalGateStile' });
  } else if (el.kind === 'cascading-balcony-planter') {
    const troughMat = texturedMat(ctx, 'wood', customColor(el, '#B88D63'), Math.max(2, w), Math.max(1, h), 0.76);
    const troughH = Math.max(0.8, h * 0.54);
    box(ctx, troughMat, x0, y0, D, w, troughH, depth, { name: 'CascadingPlanterTrough' });
    box(ctx, troughMat, x0 - 0.08, y0 + troughH - 0.16, D - 0.04, w + 0.16, 0.16, depth + 0.1, {
      name: 'CascadingPlanterRim',
    });
    const n = Math.max(4, Math.round(el.widthInches / 18));
    const vineMat = flatMat(ctx, '#4E6B47', 0.92);
    for (let i = 0; i < n; i++) {
      const fx = x0 + ((i + 0.5) * w) / n;
      shrub(ctx, fx, y0 + troughH + 0.35, D + depth * 0.52, Math.min(0.65, w / n / 2.2));
      const dropLen = troughH * (i % 2 === 0 ? 1.35 : 0.95);
      for (let v = 0; v < 4; v++) {
        sphere(
          ctx,
          vineMat,
          fx + (v % 2 === 0 ? -0.12 : 0.12),
          y0 + troughH - 0.15 - (dropLen * (v + 1)) / 4,
          D + depth + 0.08,
          0.18,
          'PlanterShrub'
        );
      }
    }
  } else if (el.kind === 'pill-arch-stone-window') {
    const stoneMat = texturedMat(ctx, 'stone', customColor(el, '#C5B8A2'), Math.max(2, w), Math.max(2, h), 0.88);
    const winW = w * 0.48;
    const winH = h * 0.64;
    const wx = x0 + (w - winW) * 0.5;
    const wy = y0 + h * 0.16;

    const pier = new THREE.Shape();
    pier.moveTo(x0, y0);
    pier.lineTo(x0 + w, y0);
    pier.lineTo(x0 + w, y0 + h);
    pier.lineTo(x0, y0 + h);
    pier.closePath();
    const archHole = recessOutline('arch', wx, wy, winW, winH);
    pier.holes.push(new THREE.Path(archHole.getPoints(24)));
    extrudeShape(ctx, stoneMat, pier, 0, 0, D, depth, 'StoneArchPier', 16);

    const glassMesh = new THREE.Mesh(new THREE.ShapeGeometry(archHole, 16), glassMat(ctx));
    glassMesh.position.z = D + 0.18;
    glassMesh.name = 'PillArchGlass';
    addObj(ctx, glassMesh);
    box(ctx, darkMetal, wx, wy + winH * 0.22, D + 0.22, winW, 0.1, 0.14, { name: 'PillArchTransom' });
  } else if (el.kind === 'perspective-driveway-apron') {
    const apronMat = texturedMat(ctx, 'paving', customColor(el, '#D6D1C7'), Math.max(4, w), Math.max(4, depth), 0.86);
    box(ctx, apronMat, x0, y0, D + 0.1, w, 0.14, depth, { name: 'DrivewayApron' });
    const carW = w * 0.62;
    const carH = Math.min(5.2, h * 0.72);
    const carX = x0 + (w - carW) * 0.5;
    const bodyM = flatMat(ctx, '#F0EFEA', 0.3, 0.28);
    box(ctx, bodyM, carX, y0 + 0.85, D + 1.2, carW, carH * 0.42, 4.4, { name: 'ApronCarBody' });
    box(ctx, glassMat(ctx), carX + carW * 0.16, y0 + 0.85 + carH * 0.42, D + 1.75, carW * 0.68, carH * 0.34, 3.1, {
      cast: false,
      bevel: false,
      name: 'ApronCarCabin',
    });
    box(ctx, bodyM, carX + carW * 0.14, y0 + 0.85 + carH * 0.76, D + 1.65, carW * 0.72, 0.22, 3.3, {
      name: 'ApronCarRoof',
    });
    for (const fx of [0.16, 0.84]) {
      for (const fz of [1.85, 4.85]) {
        cylinder(ctx, darkMetal, carX + carW * fx, y0 + 0.75, D + fz, 0.75, 0.75, 0.55, 14, {
          rotZ: Math.PI / 2,
          name: 'ApronCarWheel',
        });
      }
    }
  } else if (el.kind === 'architectural-sheet-frame') {
    box(ctx, darkMetal, x0, y0, D + 0.1, w, 0.04, 0.08, {
      cast: false,
      bevel: false,
      name: 'SheetPlotBaseline',
    });
  }
}

export function buildRoofElement(ctx: BuildCtx, el: FacadeElement): void {
  const D = ctx.depth;
  const x0 = el.xInches * IN;
  const y0 = el.yInches * IN;
  const w = el.widthInches * IN;
  const h = el.heightInches * IN;
  const k = el.kind;
  const color = customColor(el, DEFAULT_WALL_COLOR);
  const wall = wallMat(ctx, color, undefined, w, h);
  const trim = flatMat(ctx, SLAB_COLOR, 0.6);
  const metal = flatMat(ctx, METAL_COLOR, 0.4, 0.7);
  const z0 = D + 0.03;

  if (k === 'sloped-tile-roof') {
    // Sloped tiled canopy: pitched slab, tile courses, ridge + eaves fascia,
    // diagonal support brackets.
    const tile = texturedMat(ctx, 'tile', customColor(el, '#A8552F'), w, 3.4, 0.85);
    const slab = box(ctx, tile, x0, y0 + h - 1.15, D - 0.3, w, 0.26, 3.4, {
      name: 'SlopedRoof',
    });
    slab.rotation.x = 0.42;
    slab.position.set(x0 + w / 2, y0 + h - 0.62, D + 1.25);
    box(ctx, trim, x0, y0 + h - 0.28, D - 0.42, w, 0.34, 0.4, { name: 'RidgeCap' });
    box(ctx, trim, x0, y0 + h - 1.62, D + 2.62, w, 0.4, 0.24, { name: 'EavesFascia' });
    for (const cx of [x0 + w * 0.1, x0 + w * 0.9]) {
      barBetween3D(ctx, trim, cx, y0, D + 0.1, cx, y0 + h - 1.5, D + 2.45, 0.28, 'RoofBracket');
    }
    return;
  }
  if (k === 'gable-roof-section') {
    // Twin sloped planes meeting at a ridge + barge trims + ridge cap.
    const tile = texturedMat(ctx, 'tile', customColor(el, '#A8552F'), w, 3, 0.85);
    const ridgeY = y0 + h;
    const eaveY = y0 + h * 0.18;
    const half = w / 2;
    for (const sideSign of [-1, 1]) {
      const plane = box(ctx, tile, 0, 0, 0, Math.hypot(half, ridgeY - eaveY) + 0.4, 0.24, 3.2, {
        name: 'GablePlane',
      });
      plane.position.set(x0 + w / 2 + sideSign * half * 0.5, (ridgeY + eaveY) / 2, D + 1.1);
      plane.rotation.z = sideSign * Math.atan2(ridgeY - eaveY, half);
    }
    box(ctx, trim, x0 + w / 2 - 0.24, ridgeY - 0.1, D - 0.45, 0.48, 0.34, 3.3, {
      name: 'RidgeCap',
    });
    // Triangular gable infill at the front.
    const tri = new THREE.Shape();
    tri.moveTo(0, 0);
    tri.lineTo(w, 0);
    tri.lineTo(w / 2, ridgeY - eaveY);
    tri.closePath();
    extrudeShape(ctx, wall, tri, x0, eaveY, D + 2.55, 0.22, 'GableInfill');
    const vent = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.34, 0.1, 18),
      flatMat(ctx, '#3A3F47', 0.8)
    );
    vent.rotation.x = Math.PI / 2;
    vent.position.set(x0 + w / 2, eaveY + (ridgeY - eaveY) * 0.42, D + 2.82);
    vent.name = 'GableVent';
    addObj(ctx, vent);
    return;
  }
  if (k === 'hip-roof-section') {
    // Four sloped planes to a short ridge: front/back trapezoids + hip sides.
    const tile = texturedMat(ctx, 'tile', customColor(el, '#A8552F'), w, 3, 0.85);
    const depthR = 4.6;
    const ridgeLen = w * 0.42;
    const front = box(ctx, tile, 0, 0, 0, w + 0.5, 0.24, Math.hypot(h, depthR / 2) + 0.3, {
      name: 'HipFrontPlane',
    });
    front.position.set(x0 + w / 2, y0 + h / 2, D + depthR * 0.72);
    front.rotation.x = Math.atan2(h, depthR / 2);
    const back = box(ctx, tile, 0, 0, 0, w + 0.5, 0.24, Math.hypot(h, depthR / 2) + 0.3, {
      name: 'HipBackPlane',
    });
    back.position.set(x0 + w / 2, y0 + h / 2, D + depthR * 0.28);
    back.rotation.x = -Math.atan2(h, depthR / 2);
    for (const sideSign of [-1, 1]) {
      const hip = box(ctx, tile, 0, 0, 0, Math.hypot(h, (w - ridgeLen) / 2) + 0.3, 0.24, depthR, {
        name: 'HipSidePlane',
      });
      hip.position.set(
        x0 + w / 2 + sideSign * (ridgeLen / 2 + (w - ridgeLen) / 4),
        y0 + h / 2,
        D + depthR / 2
      );
      hip.rotation.z = -sideSign * Math.atan2(h, (w - ridgeLen) / 2);
    }
    box(ctx, trim, x0 + (w - ridgeLen) / 2 - 0.15, y0 + h - 0.08, D + depthR / 2 - 0.26, ridgeLen + 0.3, 0.32, 0.52, {
      name: 'RidgeCap',
    });
    box(ctx, trim, x0 - 0.25, y0 - 0.14, D + depthR - 0.3, w + 0.5, 0.3, 0.34, {
      name: 'EavesFascia',
    });
    return;
  }
  if (k === 'terrace-pergola-roof' || k === 'roof-pergola-canopy') {
    const wood = texturedMat(ctx, 'wood', customColor(el, '#9C6639'), w, 0.5, 0.7);
    const postTop = y0 + h;
    {
      const postXs = w > 9 ? [x0 + 0.25, x0 + w / 2, x0 + w - 0.25] : [x0 + 0.25, x0 + w - 0.25];
      for (const px of postXs) {
        box(ctx, wood, px - 0.17, y0, D + 2.4, 0.34, h - 0.6, 0.34, { name: 'PergolaPost' });
      }
    }
    box(ctx, wood, x0, postTop - 0.62, D + 2.2, w, 0.36, 0.42, { name: 'PergolaBeam' });
    box(ctx, wood, x0, postTop - 0.62, D - 0.1, w, 0.36, 0.42, { name: 'WallBeam' });
    for (let sx = x0 + 0.1; sx < x0 + w - 0.5; sx += 1.15) {
      box(ctx, wood, sx, postTop - 0.28, D - 0.25, 0.55, 0.28, 3.1, { name: 'PergolaRafter' });
    }
    // 2D canopy is open rafters only — no invented louver blades.
    return;
  }
  if (k === 'terrace-shade-sail') {
    // Tensioned triangular sail membrane on three masts with cables.
    const mastMat = flatMat(ctx, '#8A94A3', 0.35, 0.8);
    const apex = { x: x0 + w / 2, y: y0 + h, z: D + 0.4 };
    const left = { x: x0 + 0.3, y: y0 + h * 0.62, z: D + 3.1 };
    const right = { x: x0 + w - 0.3, y: y0 + h * 0.62, z: D + 3.1 };
    for (const p of [apex, left, right]) {
      cylinder(ctx, mastMat, p.x, y0, p.z, 0.11, 0.13, p.y - y0, 12, { name: 'SailMast' });
    }
    const sailShape = new THREE.Shape();
    sailShape.moveTo(apex.x, apex.y);
    sailShape.quadraticCurveTo(x0 + w * 0.18, y0 + h * 0.78, left.x, left.y);
    sailShape.quadraticCurveTo(x0 + w / 2, y0 + h * 0.5, right.x, right.y);
    sailShape.quadraticCurveTo(x0 + w * 0.82, y0 + h * 0.78, apex.x, apex.y);
    const sailGeo = new THREE.ShapeGeometry(sailShape, 16);
    const sail = new THREE.Mesh(
      sailGeo,
      new THREE.MeshStandardMaterial({
        color: customColor(el, '#F2E8D5'),
        roughness: 0.9,
        side: THREE.DoubleSide,
      })
    );
    sail.position.z = D + 1.7;
    sail.rotation.x = -0.32;
    sail.castShadow = true;
    sail.name = 'ShadeSail';
    addObj(ctx, sail);
    barBetween(ctx, mastMat, apex.x, apex.y, left.x, left.y, D + 1.7, 0.045, 0.045, 'SailCable');
    barBetween(ctx, mastMat, apex.x, apex.y, right.x, right.y, D + 1.7, 0.045, 0.045, 'SailCable');
    return;
  }
  if (k === 'solar-panel') {
    const panelMat = texturedMat(ctx, 'solar', '#1E3A5F', 3.4, 2.2, 0.35);
    const cols = Math.max(1, Math.floor(w / 3.6));
    const pw = (w - 0.6) / cols;
    for (let i = 0; i < cols; i++) {
      const px = x0 + 0.3 + i * pw;
      const panel = box(ctx, panelMat, 0, 0, 0, pw - 0.24, 0.14, 2.7, { name: 'SolarPanel' });
      panel.position.set(px + pw / 2, y0 + h * 0.58, D + 1.5);
      panel.rotation.x = 0.5;
      box(ctx, flatMat(ctx, '#C7CED8', 0.4, 0.7), px + pw / 2 - 0.07, y0, D + 2.45, 0.14, h * 0.72, 0.14, {
        name: 'PanelLeg',
      });
      box(ctx, flatMat(ctx, '#C7CED8', 0.4, 0.7), px + pw / 2 - 0.07, y0, D + 0.55, 0.14, h * 0.3, 0.14, {
        name: 'PanelLeg',
      });
    }
    return;
  }
  if (k === 'solar-water-heater') {
    // Horizontal storage tank on a frame + evacuated tube collector.
    const tankY = y0 + h - 1.05;
    const tank = cylinder(ctx, flatMat(ctx, '#E8EDF3', 0.4, 0.3), x0 + w / 2, tankY, D + 0.85, 0.85, 0.85, w * 0.72, 20, {
      rotZ: Math.PI / 2,
      name: 'StorageTank',
    });
    tank.rotation.z = Math.PI / 2; tank.position.y = tankY + 0.85;
    for (const fx of [0.28, 0.72]) {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.87, 0.045, 8, 24),
        flatMat(ctx, '#8A94A3', 0.4, 0.7)
      );
      band.position.set(x0 + w * fx, tankY + 0.85, D + 0.85);
      band.rotation.y = Math.PI / 2;
      band.name = 'TankBand';
      addObj(ctx, band);
    }
    for (let tx = x0 + w * 0.18; tx < x0 + w * 0.84; tx += 0.42) {
      const tube = cylinder(ctx, flatMat(ctx, '#2E5E8C', 0.3, 0.4), tx, y0 + 0.25, D + 1.75, 0.11, 0.11, h - 1.9, 10, {
        cast: false,
        name: 'EvacuatedTube',
      });
      tube.rotation.x = 0.55;
      tube.position.y = y0 + (h - 1.9) / 2 + 0.35;
      tube.position.z = D + 1.55;
    }
    box(ctx, metal, x0 + w * 0.12, y0, D + 2.35, 0.16, h * 0.3, 0.16, { name: 'HeaterLeg' });
    box(ctx, metal, x0 + w * 0.88, y0, D + 2.35, 0.16, h * 0.3, 0.16, { name: 'HeaterLeg' });
    return;
  }
  if (k === 'overhead-water-tank' || k === 'overhead-water-tank-stand') {
    const tankMat = flatMat(ctx, customColor(el, '#E8E4DA'), 0.7);
    const r = Math.min(w, 3.4) / 2;
    const cx = x0 + w / 2;
    const cz = D + 1.1;
    const standH = k === 'overhead-water-tank-stand' ? h * 0.32 : 0.45;
    if (k === 'overhead-water-tank-stand') {
      // X-braced MS stand + platform (2D), tank sits on top.
      const legXs = [cx - r + 0.2, cx + r - 0.2];
      const legZs = [cz - r + 0.2, cz + r - 0.2];
      for (const lx of legXs) for (const lz of legZs) {
        box(ctx, metal, lx - 0.09, y0, lz - 0.09, 0.18, standH, 0.18, { name: 'StandLeg' });
      }
      barBetween(ctx, metal, legXs[0], y0 + 0.15, legXs[1], y0 + standH - 0.15, legZs[1], 0.09, 0.09, 'StandXBrace');
      barBetween(ctx, metal, legXs[0], y0 + standH - 0.15, legXs[1], y0 + 0.15, legZs[1], 0.09, 0.09, 'StandXBrace');
      box(ctx, trim, cx - r - 0.25, y0 + standH - 0.12, cz - r - 0.25, (r + 0.25) * 2, 0.24, (r + 0.25) * 2, { name: 'StandPlatform' });
    }
    cylinder(ctx, tankMat, cx, y0 + standH, cz, r, r, h - standH - 0.6, 24, { name: 'WaterTank' });
    cylinder(ctx, tankMat, cx, y0 + h - 0.6, cz, r * 0.55, r, 0.45, 24, { name: 'TankLid' });
    cylinder(ctx, flatMat(ctx, shadeHex(customColor(el, '#E8E4DA'), 0.8), 0.7), cx, y0 + h - 0.15, cz, r * 0.34, r * 0.34, 0.16, 18, {
      name: 'TankCap',
    });
    for (let ry = y0 + standH + 0.9; ry < y0 + h - 1.1; ry += 1.15) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(r + 0.015, 0.05, 8, 28), tankMat);
      rib.position.set(cx, ry, cz);
      rib.rotation.x = Math.PI / 2;
      rib.name = 'TankRib';
      addObj(ctx, rib);
    }
    box(ctx, trim, cx - r - 0.25, y0 + 0.22, cz - r - 0.25, (r + 0.25) * 2, 0.26, (r + 0.25) * 2, {
      name: 'TankPlinth',
    });
    for (const [lx, lz] of [
      [cx - r + 0.25, cz - r + 0.25],
      [cx + r - 0.25, cz - r + 0.25],
      [cx - r + 0.25, cz + r - 0.25],
      [cx + r - 0.25, cz + r - 0.25],
    ]) {
      box(ctx, trim, lx - 0.14, y0, lz - 0.14, 0.28, 0.45, 0.28, { name: 'TankLeg' });
    }
    // Outlet pipe down the front.
    cylinder(ctx, flatMat(ctx, '#E8EDF3', 0.6), cx + r * 0.72, y0, cz + r * 0.72, 0.09, 0.09, h * 0.55, 10, {
      cast: false,
      name: 'OutletPipe',
    });
    return;
  }
  if (k === 'skylight') {
    // Raised curb + pyramid glass cap + ridge finial.
    box(ctx, trim, x0 - 0.12, y0, D + 0.3, w + 0.24, 0.85, 2.5, { name: 'SkylightCurb' });
    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(Math.min(w, 3.2) * 0.72, Math.max(0.9, h - 1.1), 4),
      glassMat(ctx)
    );
    cap.position.set(x0 + w / 2, y0 + 0.85 + Math.max(0.9, h - 1.1) / 2, D + 1.55);
    cap.rotation.y = Math.PI / 4;
    cap.scale.z = 1.45;
    cap.name = 'SkylightPyramid';
    addObj(ctx, cap);
    box(ctx, metal, x0 - 0.16, y0 + 0.82, D + 0.24, w + 0.32, 0.16, 2.62, { name: 'SkylightFrame' });
    sphere(ctx, metal, x0 + w / 2, y0 + h + 0.05, D + 1.55, 0.17, 'SkylightFinial');
    return;
  }
  if (k === 'chimney') {
    const brick = texturedMat(ctx, 'brick', customColor(el, '#A8502F'), w, h, 0.9);
    box(ctx, brick, x0, y0, D + 0.45, w, h - 0.55, 1.7, { name: 'ChimneyStack' });
    box(ctx, trim, x0 - 0.18, y0 + h - 0.55, D + 0.3, w + 0.36, 0.3, 2.0, { name: 'ChimneyCap' });
    box(ctx, flatMat(ctx, '#3A3F47', 0.9), x0 + w * 0.22, y0 + h - 0.25, D + 0.72, w * 0.56, 0.26, 1.16, {
      cast: false,
      name: 'FlueOpening',
    });
    cylinder(ctx, flatMat(ctx, '#8A94A3', 0.4, 0.7), x0 + w / 2, y0 + h - 0.55, D + 1.3, 0.34, 0.42, 0.5, 16, {
      name: 'FluePot',
    });
    return;
  }
  if (k === 'roof-vent') {
    // Spinning turbine vent: duct + ribbed spherical cowl.
    cylinder(ctx, flatMat(ctx, '#B9C2CC', 0.4, 0.7), x0 + w / 2, y0, D + 1.0, w * 0.26, w * 0.3, h * 0.42, 18, {
      name: 'VentDuct',
    });
    const cowlY = y0 + h * 0.68;
    sphere(ctx, flatMat(ctx, '#C7CED8', 0.38, 0.75), x0 + w / 2, cowlY, D + 1.0, Math.min(w * 0.42, 1.15), 'TurbineCowl');
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rib = box(ctx, flatMat(ctx, '#9AA3AD', 0.45, 0.7), 0, 0, 0, 0.07, Math.min(w * 0.72, 1.9), 0.3, {
        cast: false,
        name: 'TurbineVane',
      });
      rib.position.set(
        x0 + w / 2 + Math.cos(a) * Math.min(w * 0.4, 1.05),
        cowlY,
        D + 1.0 + Math.sin(a) * Math.min(w * 0.4, 1.05)
      );
      rib.rotation.y = -a + 0.5;
    }
    cylinder(ctx, flatMat(ctx, '#8A94A3', 0.4, 0.7), x0 + w / 2, y0 + h - 0.22, D + 1.0, 0.3, 0.42, 0.24, 14, {
      name: 'VentCap',
    });
    return;
  }
  if (k === 'roof-access-hatch') {
    // Closed flat lid on full-height curb + front handle (2D).
    box(ctx, trim, x0 - 0.14, y0, D + 0.35, w + 0.28, Math.max(0.8, h - 0.35), 2.6, { name: 'HatchKerb' });
    box(ctx, flatMat(ctx, customColor(el, '#9AA3AD'), 0.45, 0.6), x0 - 0.06, y0 + h - 0.35, D + 0.28, w + 0.12, 0.22, 2.74, {
      name: 'HatchLid',
    });
    box(ctx, metal, x0 + w / 2 - 0.45, y0 + h - 0.72, D + 2.92, 0.9, 0.1, 0.12, {
      cast: false,
      name: 'GrabHandle',
    });
    return;
  }
  if (k === 'staircase-mumty-room' || k === 'lift-headroom' || k === 'staircase-mumty') {
    // Stair/lift room mass: walls, overhanging slab roof, door (mumty) or
    // louver vent (lift), parapet band.
    const roomD = 4.4;
    box(ctx, wall, x0, y0, D - 1.2, w, h - 0.65, roomD, { name: 'RoomMass' });
    box(ctx, trim, x0 - 0.35, y0 + h - 0.65, D - 1.55, w + 0.7, 0.42, roomD + 0.7, {
      name: 'RoofSlab',
    });
    box(ctx, flatMat(ctx, SLAB_COLOR, 0.65), x0 - 0.35, y0 + h - 0.23, D - 1.55, w + 0.7, 0.24, roomD + 0.7, {
      name: 'ParapetBand',
    });
    const frontZ = D - 1.2 + roomD;
    if (k === 'lift-headroom') {
      // Upper louver + lower service door (2D), no slit window.
      louverPanel(ctx, x0 + w * 0.15, y0 + h - 2.6, frontZ + 0.03, w * 0.7, 1.6, '#5B6572', 0.18);
      const sdW = Math.min(3, w * 0.4);
      box(ctx, flatMat(ctx, '#E8EDF3', 0.65), x0 + (w - sdW) / 2, y0, frontZ + 0.04, sdW, Math.max(3, h - 3.4), 0.16, {
        name: 'LiftServiceDoor',
      });
      box(ctx, metal, x0 + (w + sdW) / 2 - 0.5, y0 + 2.6, frontZ + 0.22, 0.34, 0.09, 0.09, {
        cast: false, name: 'Handle',
      });
    } else {
      const doorW = Math.min(3.2, w * 0.42);
      const dx = k === 'staircase-mumty-room' ? x0 + w * 0.12 : x0 + (w - doorW) / 2;
      // White panelled door (2D), not wood.
      box(ctx, flatMat(ctx, '#FAFBFD', 0.65), dx, y0, frontZ + 0.04, doorW, Math.max(4, h - 2.1), 0.16, {
        name: 'MumtyDoor',
      });
      box(ctx, flatMat(ctx, '#E2E8F0', 0.65), dx + 0.3, y0 + h * 0.42, frontZ + 0.2, doorW - 0.6, h * 0.3, 0.06, {
        cast: false,
        name: 'DoorPanel',
      });
      const knob = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 12, 10),
        flatMat(ctx, BRASS_COLOR, 0.35, 0.85)
      );
      knob.position.set(dx + doorW - 0.42, y0 + 3, frontZ + 0.3);
      knob.name = 'Handle';
      addObj(ctx, knob);
      if (k === 'staircase-mumty-room') {
        // Tall slit window right of the door (2D).
        box(ctx, glassMat(ctx), x0 + w * 0.76, y0 + h * 0.3, frontZ + 0.04, Math.min(1.4, w * 0.16), h * 0.5, 0.1, {
          cast: false,
          name: 'MumtyWindow',
        });
      }
      // staircase-mumty 2D has door only — no invented window strip.
    }
    return;
  }
  if (k === 'planter-box' || k === 'roof-garden-bed' || k === 'roof-terrace-planter') {
    // Raised bed walls + soil + shrub row.
    const bedMat = texturedMat(ctx, 'terracotta', '#A8552F', w, h, 0.9);
    box(ctx, bedMat, x0, y0, z0 + 0.4, w, h * 0.72, 1.9, { name: 'GardenBed' });
    box(ctx, flatMat(ctx, '#4A3826', 1), x0 + 0.16, y0 + h * 0.72, z0 + 0.56, w - 0.32, 0.16, 1.58, {
      cast: false,
      name: 'Soil',
    });
    box(ctx, trim, x0 - 0.08, y0 + h * 0.72 - 0.04, z0 + 0.32, w + 0.16, 0.18, 2.06, {
      name: 'BedCoping',
    });
    for (let px = x0 + 0.9; px < x0 + w - 0.5; px += 1.6) {
      shrub(ctx, px, y0 + h * 0.72 + 0.62, z0 + 1.35, 0.72);
    }
    return;
  }
  // Fallback (registry guard warns if a future kind lands here).
  box(ctx, wall, x0, y0, z0, w, h, 3.2, { name: 'RoofRoom' });
  box(ctx, trim, x0 - 0.3, y0 + h, z0 - 0.3, w + 0.6, 0.4, 3.8, { name: 'RoofSlab' });
}

