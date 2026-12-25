import * as THREE from 'three';
import { DEFAULT_WALL_COLOR } from '../lib/colors';
import {
  ELEMENT_CATEGORY_BY_KIND,
  type FacadeElement,
  type FacadeSide,
} from '../lib/elements';
import type { ElevationModel, ParapetStyle, WallFinish } from '../lib/elevation';
import type { FloorMaterialAssignment } from '../lib/materialLibrary';
import {
  type ParapetColors,
  isParapet7,
  resolveParapet7,
  shadeHex as parapetShade,
} from '../lib/parapetDesigns';
import { buildNeemTree, buildPalmTree } from '../lib/archPlants3d';
import {
  optimizeRepeatedGeometry,
  type InstancingStats,
} from '../lib/archInstancing';
import {
  type BuildCtx,
  FLOOR_LABELS,
  IN,
  type OpeningRect,
  SHARED_ENGINE_GEOS,
  SKIN_FT,
  SLAB_COLOR,
  addObj,
  addPlant,
  barBetween3D,
  box,
  buildingDepthFt,
  computeFaceZ,
  computeOpeningIds,
  computeOpenings,
  cylinder,
  flatMat,
  glowMat,
  leftOffsetFt,
  mat,
  mulberry,
  plantsOn,
  registerLedMaterial,
  shadeHex,
  shrub,
  sideModelFor,
  sphere,
  texturedMat,
  tiled,
  wallMat,
  withGroup,
} from './archGeometryKernel';

// ---------------------------------------------------------------------------
// 1. Front Perforated Building Mass, Slabs, Plinth, Terrace & Cove Detail
// ---------------------------------------------------------------------------

export function buildMass(ctx: BuildCtx, openings: OpeningRect[]): void {
  const { model, depth: D } = ctx;
  const W = model.plotWidthInches * IN;
  const plinthH = model.plinthTopInches * IN;

  for (const floor of model.floors) {
    const floorLabel = FLOOR_LABELS[floor.index] ?? `F${floor.index}`;
    withGroup(ctx, `Floor_${floorLabel}_Mass`, () => {
      const y0 = floor.floorLevelInches * IN;
      const clearH = floor.clearHeightInches * IN;
      const slabH = floor.slabThicknessInches * IN;
      const color = ctx.floorColors[floor.index] ?? DEFAULT_WALL_COLOR;
      const finish = ctx.floorFinishes?.[floor.index];
      const wall = wallMat(ctx, color, finish, W, clearH, ctx.floorMaterials?.[floor.index]);

      const yBot = y0;
      const yTop = y0 + clearH;
      const fx0 = floor.leftInches * IN;
      const fx1 = floor.rightInches * IN;
      const zFront = D - floor.frontSetbackInches * IN;

      // Real perforated front masonry skin (openings cut analytically, hollow interior)
      const rects = openings
        .map((r) => ({
          x0: Math.max(fx0, r.x0 - 0.1),
          y0: Math.max(yBot, r.y0 - 0.1),
          x1: Math.min(fx1, r.x1 + 0.1),
          y1: Math.min(yTop, r.y1 + 0.1),
        }))
        .filter((r) => r.x1 > r.x0 && r.y1 > r.y0 && r.y0 < yTop && r.y1 > yBot);

      const ys = [...new Set([yBot, yTop, ...rects.flatMap((r) => [r.y0, r.y1])])].sort(
        (a, b) => a - b
      );
      for (let i = 0; i < ys.length - 1; i++) {
        const ya = ys[i];
        const yb = ys[i + 1];
        if (yb - ya < 0.01) continue;
        const covered = rects
          .filter((r) => r.y0 <= ya + 0.01 && r.y1 >= yb - 0.01)
          .map((r) => [r.x0, r.x1] as const)
          .sort((a, b) => a[0] - b[0]);
        let cx = fx0;
        const fill = (x0: number, x1: number) => {
          const segW = x1 - x0;
          if (segW > 0.01) {
            const segWall = wallMat(
              ctx,
              color,
              finish,
              segW,
              yb - ya,
              ctx.floorMaterials?.[floor.index],
              x0 - fx0,
              ya - yBot
            );
            box(ctx, segWall, x0, ya, zFront - SKIN_FT, segW, yb - ya, SKIN_FT, {
              bevel: false,
              name: 'FrontWallSkin',
            });
          }
        };
        for (const [rx0, rx1] of covered) {
          fill(cx, rx0);
          cx = Math.max(cx, rx1);
        }
        fill(cx, fx1);
      }

      // Side return cheeks where this floor steps in or cantilevers past plot edge
      if (Math.abs(fx0) > 0.08) {
        box(ctx, wall, fx0, y0, 0, SKIN_FT, clearH, zFront, {
          bevel: false,
          name: 'SideReturnWallL',
        });
      }
      if (Math.abs(fx1 - W) > 0.08) {
        box(ctx, wall, fx1 - SKIN_FT, y0, 0, SKIN_FT, clearH, zFront, {
          bevel: false,
          name: 'SideReturnWallR',
        });
      }

      // Floor slab band (union width of floor + floor above + overhang + front projection)
      const bandY = floor.ceilingLevelInches * IN;
      const sx0 = floor.slabLeftInches * IN;
      const sx1 = floor.slabRightInches * IN;
      const slabFrontZ = zFront + floor.slabFrontProjectionInches * IN;
      box(
        ctx,
        flatMat(ctx, SLAB_COLOR, 0.6),
        sx0,
        bandY,
        -0.18,
        sx1 - sx0,
        slabH,
        slabFrontZ + 0.18,
        { name: 'SlabBand' }
      );

      // Soffit underside finish (wood or curved vault under cantilevered slabs)
      if (floor.slabSoffit === 'wood') {
        box(
          ctx,
          texturedMat(ctx, 'wood', '#8A5A33', sx1 - sx0, slabFrontZ, 0.68),
          sx0,
          bandY - 0.06,
          0,
          sx1 - sx0,
          0.06,
          slabFrontZ,
          { cast: false, bevel: false, name: 'WoodSoffitUnderside' }
        );
      } else if (floor.slabSoffit === 'curved') {
        const r = Math.max(0.18, slabH);
        const cyl = new THREE.Mesh(
          new THREE.CylinderGeometry(r, r, sx1 - sx0, 20, 1, false, 0, Math.PI),
          flatMat(ctx, '#C9A87C', 0.75)
        );
        cyl.rotation.z = Math.PI / 2;
        cyl.rotation.y = Math.PI / 2;
        cyl.position.set((sx0 + sx1) / 2, bandY, slabFrontZ - r);
        cyl.name = 'CurvedSoffit';
        cyl.castShadow = true;
        cyl.receiveShadow = true;
        addObj(ctx, cyl);
      }
    });
  }

  // Architectural detail layer: corner rainwater downpipes + warm under-slab cove strips
  withGroup(ctx, 'Detail_Layer', () => {
    const pipeMat = flatMat(ctx, '#E8E4DA', 0.6);
    const pipeH = model.terraceLevelInches * IN;
    for (const px of [0.45, W - 0.45]) {
      cylinder(ctx, pipeMat, px, plinthH, D + 0.32, 0.16, 0.16, Math.max(0.5, pipeH - plinthH), 12, {
        name: 'Downpipe',
      });
    }
    const coveMat = glowMat(ctx);
    for (const floor of model.floors) {
      const bandY = floor.ceilingLevelInches * IN;
      const sx0 = floor.slabLeftInches * IN;
      const sx1 = floor.slabRightInches * IN;
      const zFront = D - floor.frontSetbackInches * IN;
      const slabFrontZ = zFront + floor.slabFrontProjectionInches * IN;
      if (sx1 - sx0 > 0.8) {
        box(ctx, coveMat, sx0 + 0.3, bandY - 0.14, slabFrontZ - 0.12, sx1 - sx0 - 0.6, 0.09, 0.09, {
          cast: false,
          bevel: false,
          name: 'CoveLightStrip',
        });
      }
      for (const sx of [sx0 - 0.06, sx1 - 0.03]) {
        box(
          ctx,
          coveMat,
          sx,
          bandY - 0.14,
          0.3,
          0.09,
          0.09,
          Math.max(0.5, slabFrontZ - 0.6),
          { cast: false, bevel: false, name: 'CoveLightSideReturn' }
        );
      }
    }
  });

  // Plinth podium
  if (plinthH > 0) {
    withGroup(ctx, 'Plinth', () => {
      const ground = ctx.floorColors[0] ?? DEFAULT_WALL_COLOR;
      box(
        ctx,
        flatMat(ctx, shadeHex(ground, 0.78), 0.9),
        -0.15,
        0,
        -0.15,
        W + 0.3,
        plinthH,
        D + 0.32,
        { name: 'PlinthBand' }
      );
      box(
        ctx,
        flatMat(ctx, '#E8EDF3', 0.65),
        -0.19,
        plinthH - 0.16,
        -0.19,
        W + 0.38,
        0.16,
        D + 0.4,
        { name: 'PlinthCoping' }
      );
    });
  }

  // Terrace floor slab (visible in aerial/birds-eye views)
  withGroup(ctx, 'Terrace', () => {
    const terraceY = model.terraceLevelInches * IN;
    const topF = model.floors[model.floors.length - 1];
    box(
      ctx,
      texturedMat(ctx, 'paving', '#D8D5CE', W, D, 0.92),
      topF.slabLeftInches * IN,
      terraceY,
      0,
      topF.slabWidthInches * IN,
      0.35,
      D - topF.frontSetbackInches * IN + topF.slabFrontProjectionInches * IN,
      { cast: false, bevel: false, name: 'TerraceFloor' }
    );
  });
}

// ---------------------------------------------------------------------------
// 2. Left / Right / Rear Perforated Wall Skins (Setback-Aware)
// ---------------------------------------------------------------------------

export function buildSideSkin(ctx: BuildCtx, openings: OpeningRect[]): void {
  const { model, depth: D } = ctx;
  const W = model.plotWidthInches * IN;
  const fm = ctx.frontModel ?? model;
  const frontW = fm.plotWidthInches * IN;

  for (const floor of model.floors) {
    const ff = fm.floors[floor.index] ?? floor;
    const fx0 = ff.leftInches * IN;
    const fx1 = ff.rightInches * IN;
    const fSet = ff.frontSetbackInches * IN;

    // Exact local skin span & outward plane Z matching the side group's rotation
    let envX0 = 0;
    let envX1 = W;
    let skinZ = D - SKIN_FT;
    if (ctx.side === 'rear') {
      // Rear group rotates 180° around Y at (frontW, 0, D): worldX = frontW - localX
      envX0 = frontW - fx1;
      envX1 = frontW - fx0;
      skinZ = D - SKIN_FT;
    } else if (ctx.side === 'right') {
      // Right group rotates +90° at (0, 0, D): worldZ = D - localX, worldX = localZ
      envX0 = fSet;
      envX1 = W;
      skinZ = fx1 - SKIN_FT;
    } else if (ctx.side === 'left') {
      // Left group rotates -90° at (frontW, 0, 0): worldZ = localX, worldX = frontW - localZ
      envX0 = 0;
      envX1 = W - fSet;
      skinZ = frontW - fx0 - SKIN_FT;
    }

    const y0 = floor.floorLevelInches * IN;
    const clearH = floor.clearHeightInches * IN;
    const color = ctx.floorColors[floor.index] ?? DEFAULT_WALL_COLOR;
    const finish = ctx.floorFinishes?.[floor.index];
    const yBot = y0;
    const yTop = y0 + clearH;

    const rects = openings
      .map((r) => ({
        x0: Math.max(envX0, r.x0 - 0.1),
        y0: Math.max(yBot, r.y0 - 0.1),
        x1: Math.min(envX1, r.x1 + 0.1),
        y1: Math.min(yTop, r.y1 + 0.1),
      }))
      .filter((r) => r.x1 > r.x0 && r.y1 > r.y0 && r.y0 < yTop && r.y1 > yBot);

    const ys = [...new Set([yBot, yTop, ...rects.flatMap((r) => [r.y0, r.y1])])].sort(
      (a, b) => a - b
    );
    for (let i = 0; i < ys.length - 1; i++) {
      const ya = ys[i];
      const yb = ys[i + 1];
      if (yb - ya < 0.01) continue;
      const covered = rects
        .filter((r) => r.y0 <= ya + 0.01 && r.y1 >= yb - 0.01)
        .map((r) => [r.x0, r.x1] as const)
        .sort((a, b) => a[0] - b[0]);
      let cx = envX0;
      const fill = (x0: number, x1: number) => {
        const segW = x1 - x0;
        if (segW > 0.01) {
          const segWall = wallMat(
            ctx,
            color,
            finish,
            segW,
            yb - ya,
            ctx.floorMaterials?.[floor.index],
            x0 - envX0,
            ya - yBot
          );
          box(ctx, segWall, x0, ya, skinZ, segW, yb - ya, SKIN_FT + 0.02, {
            bevel: false,
            name: 'SideWallSkin',
          });
        }
      };
      for (const [rx0, rx1] of covered) {
        fill(cx, rx0);
        cx = Math.max(cx, rx1);
      }
      fill(cx, envX1);
    }

    // Subtle articulation on undesigned side walls so hero corner views stay architectural
    if (openings.length === 0 && ctx.side !== 'front') {
      const groove = flatMat(ctx, shadeHex(color, 0.82), 0.9);
      const pier = flatMat(ctx, SLAB_COLOR, 0.7);
      const faceZ = skinZ + SKIN_FT + 0.02;
      for (const fy of [0.34, 0.68]) {
        box(
          ctx,
          groove,
          envX0 + 0.4,
          y0 + clearH * fy,
          faceZ,
          Math.max(1, envX1 - envX0 - 0.8),
          0.09,
          0.05,
          { cast: false, bevel: false, name: 'SideStringCourse' }
        );
      }
      box(ctx, pier, envX0, y0, faceZ - 0.02, 0.55, clearH, 0.1, {
        cast: false,
        bevel: false,
        name: 'SideCornerPier',
      });
      box(ctx, pier, envX1 - 0.55, y0, faceZ - 0.02, 0.55, clearH, 0.1, {
        cast: false,
        bevel: false,
        name: 'SideCornerPier',
      });
    }
  }
}

// ---------------------------------------------------------------------------
// 3. Parapet Builder (All 17 Styles incl. Parapet Designs 01–07 + 4-Side Returns)
// ---------------------------------------------------------------------------

export function buildParapet(
  ctx: BuildCtx,
  style: ParapetStyle,
  parapetColors?: ParapetColors
): void {
  const { model } = ctx;
  if (model.parapetHeightInches <= 0) return;

  withGroup(ctx, `Parapet_${style}`, () => {
    const D = ctx.depth;
    const W = model.plotWidthInches * IN;
    if (ctx.currentGroup) {
      ctx.currentGroup.position.x = model.topFloorLeftInches * IN;
      ctx.currentGroup.scale.x =
        model.topFloorWidthInches / Math.max(1, model.plotWidthInches);
      ctx.currentGroup.position.z =
        -(model.floors[model.floors.length - 1]?.frontSetbackInches ?? 0) * IN;
    }

    const tY = model.terraceLevelInches * IN;
    const pH = (model.parapetTopInches - model.terraceLevelInches) * IN;
    const th = 0.75;
    const topY = tY + pH;

    const white = flatMat(ctx, '#FFFFFF', 0.85);
    const copingMat = flatMat(ctx, '#F1F5F9', 0.6);
    const cream = flatMat(ctx, '#F4EFE4', 0.9);
    const creamCoping = flatMat(ctx, '#DFD8CA', 0.75);
    const msDark = flatMat(ctx, '#3A3F47', 0.45, 0.62);
    const msMid = flatMat(ctx, '#4E5560', 0.48, 0.6);

    const perimeter = (
      material: THREE.Material,
      y: number,
      h: number,
      over: number,
      name = 'Coping'
    ) => {
      const strip = th + over * 2;
      box(ctx, material, -over, y, D - th - over, W + over * 2, h, strip, { name });
      box(ctx, material, -over, y, -over, W + over * 2, h, strip, { name });
      box(ctx, material, -over, y, -over, strip, h, D + over * 2, { name });
      box(ctx, material, W - th - over, y, -over, strip, h, D + over * 2, { name });
    };

    const solidSidesBack = (
      material: THREE.Material,
      y = tY,
      h = pH,
      skipSides = false,
      skipBack = false
    ) => {
      if (!skipSides) {
        box(ctx, material, 0, y, 0, th, h, D, { bevel: false, name: 'ParapetSide' });
        box(ctx, material, W - th, y, 0, th, h, D, { bevel: false, name: 'ParapetSide' });
      }
      if (!skipBack) {
        box(ctx, material, 0, y, 0, W, h, th, { bevel: false, name: 'ParapetBack' });
      }
    };

    const solidFront = (material: THREE.Material, y = tY, h = pH) => {
      box(ctx, material, 0, y, D - th, W, h, th, { bevel: false, name: 'ParapetFront' });
    };

    const sideReturns = () => {
      const plate = (
        material: THREE.Material,
        z0: number,
        y: number,
        len: number,
        h: number,
        proud: number,
        name: string
      ) => {
        box(ctx, material, -proud, y, z0, proud + 0.02, h, len, { cast: false, name });
        box(ctx, material, W - 0.02, y, z0, proud + 0.02, h, len, { cast: false, name });
      };
      const sideWall = (
        material: THREE.Material,
        z0: number,
        y: number,
        len: number,
        h: number,
        name = 'ParapetSide'
      ) => {
        if (len <= 0.01 || h <= 0.01) return;
        box(ctx, material, 0, y, z0, th, h, len, { bevel: false, name });
        box(ctx, material, W - th, y, z0, th, h, len, { bevel: false, name });
      };
      const grooveMat = flatMat(ctx, '#64748B', 0.8);

      if (style === 'simple') {
        plate(grooveMat, 0, topY - 2.5 * IN, D, 0.05, 0.04, 'CopingSideGroove');
      } else if (style === 'layered-cornice') {
        plate(grooveMat, 0, tY + pH * 0.22, D, 0.05, 0.04, 'RevealSideLine');
      } else if (style === 'decorative') {
        const copingH = pH * 0.16;
        const bandH = pH * 0.5;
        const bandY = topY - copingH - bandH;
        const count = Math.max(4, Math.floor((D * 12) / 16));
        const bandMat = mat(ctx, `parapet-motif-side|${count}`, () =>
          new THREE.MeshStandardMaterial({
            color: '#FFFFFF',
            map: tiled('motif', count, 1),
            roughness: 0.8,
            envMapIntensity: 0.5,
          })
        );
        plate(bandMat, 0, bandY, D, bandH, 0.14, 'DecorativeSideFrieze');
        plate(grooveMat, 0, bandY - pH * 0.08, D, 0.05, 0.04, 'FriezeSideRail');
      } else if (style === 'horizontal-bands') {
        plate(flatMat(ctx, '#1E293B', 0.85), 0, tY + pH * 0.09, D, 0.05, 0.04, 'ShadowSideGroove');
      } else if (style === 'three-block') {
        const copingH = pH * 0.14;
        const innerH = pH - copingH;
        const block = Math.min(innerH * 0.64, D * 0.12);
        const by = tY + (innerH - block) / 2;
        for (const r of [0.22, 0.5, 0.78]) {
          plate(
            flatMat(ctx, '#D7E0EA', 0.7),
            D * r - block / 2,
            by,
            block,
            block,
            0.14,
            'ParapetSideBlock'
          );
          const pad = block * 0.18;
          plate(
            flatMat(ctx, '#F8FAFC', 0.75),
            D * r - block / 2 + pad,
            by + pad,
            block - pad * 2,
            block - pad * 2,
            0.2,
            'ParapetSideBlockInner'
          );
        }
      } else if (style === 'cutout') {
        const copingH = pH * 0.14;
        const innerH = pH - copingH;
        const sq = Math.min(innerH * 0.5, 14 * IN);
        const sidePad = Math.max(sq * 0.9, 14 * IN);
        const usable = Math.max(sq, D - sidePad * 2);
        const pitch = Math.max(sq * 2.1, 28 * IN);
        const count = Math.max(3, Math.min(24, Math.floor((usable + (pitch - sq)) / pitch)));
        const gap = count > 1 ? (usable - count * sq) / (count - 1) : 0;
        const cutY = tY + (innerH - sq) / 2;
        sideWall(white, 0, tY, D, cutY - tY);
        sideWall(white, 0, cutY + sq, D, topY - copingH - (cutY + sq));
        let prev = 0;
        for (let i = 0; i < count; i++) {
          const cz = sidePad + i * (sq + gap);
          sideWall(white, prev, cutY, cz - prev, sq, 'ParapetSidePier');
          prev = cz + sq;
        }
        sideWall(white, prev, cutY, D - prev, sq, 'ParapetSidePier');
      } else if (style === 'ms-louvered-parapet') {
        const copingH = 3.2 * IN;
        const baseH = 2.5 * IN;
        const innerY = tY + baseH;
        const innerH = pH - copingH - baseH;
        const bayCount = Math.max(2, Math.min(10, Math.round(D / 4)));
        const postW = 2.8 * IN;
        const bayW = (D - postW * (bayCount + 1)) / bayCount;
        for (let b = 0; b < bayCount; b++) {
          const bz = postW + b * (bayW + postW);
          for (let si = 0; si < 10; si++) {
            const sy = innerY + ((si + 0.5) * innerH) / 10;
            plate(msMid, bz, sy - 0.05, bayW, 0.1, 0.3, 'LouverSideBlade');
          }
        }
        for (let i = 0; i <= bayCount; i++) {
          plate(msDark, i * (bayW + postW), innerY, postW, innerH, 0.36, 'LouverSidePost');
        }
        sideWall(msDark, 0, tY, D, baseH, 'LouverSideBase');
      } else if (style === 'terrace-parapet-coping') {
        const copingH = 5.2 * IN;
        const baseH = 3 * IN;
        const bodyY = tY + baseH;
        const bodyH = pH - copingH - baseH;
        const bayCount = Math.max(2, Math.min(8, Math.round(D / (52 * IN))));
        const padZ = Math.max(5 * IN, D * 0.035);
        const padY = Math.max(3.2 * IN, bodyH * 0.18);
        const gapZ = Math.max(4.5 * IN, padZ * 0.75);
        const bayW = (D - padZ * 2 - gapZ * (bayCount - 1)) / bayCount;
        const bayH = bodyH - padY * 2;
        const panelMat = flatMat(ctx, shadeHex('#F4EFE4', 0.93), 0.9);
        const mould = flatMat(ctx, '#94A3B8', 0.85);
        for (let i = 0; i < bayCount; i++) {
          const bz = padZ + i * (bayW + gapZ);
          plate(panelMat, bz, bodyY + padY, bayW, bayH, 0.08, 'ParapetSidePanelBay');
          plate(mould, bz, bodyY + padY + bayH - 0.05, bayW, 0.05, 0.14, 'ParapetSidePanelMould');
          plate(mould, bz, bodyY + padY, bayW, 0.05, 0.14, 'ParapetSidePanelMould');
        }
      } else if (style === 'parapet-with-cutout') {
        const copingH = 4.5 * IN;
        const baseH = 3 * IN;
        const bodyY = tY + baseH;
        const bodyH = pH - copingH - baseH;
        const count = Math.max(2, Math.min(8, Math.round(D / (46 * IN))));
        const sidePier = Math.max(6 * IN, D * 0.055);
        const midPier = Math.max(5.5 * IN, D * 0.048);
        const cutW = (D - sidePier * 2 - midPier * (count - 1)) / count;
        const cutY = bodyY + bodyH * 0.22;
        const cutH = bodyH * (1 - 0.22 - 0.26);
        sideWall(cream, 0, bodyY, D, cutY - bodyY);
        sideWall(cream, 0, cutY + cutH, D, bodyY + bodyH - (cutY + cutH));
        let prev = 0;
        for (let i = 0; i < count; i++) {
          const cz = sidePier + i * (cutW + midPier);
          sideWall(cream, prev, cutY, cz - prev, cutH, 'ParapetSidePier');
          prev = cz + cutW;
        }
        sideWall(cream, prev, cutY, D - prev, cutH, 'ParapetSidePier');
        sideWall(creamCoping, 0, tY, D, baseH, 'ParapetSideBase');
      } else if (style === 'roof-railing-parapet') {
        const railingH = pH * 0.48;
        const railY = topY - railingH;
        const botRailY = railY + railingH * 0.16;
        const ms = flatMat(ctx, '#2F3640', 0.42, 0.65);
        plate(ms, 0.2, botRailY, D - 0.4, Math.max(1.5 * IN, railingH * 0.09), 0.1, 'SideBottomRail');
        for (let pz = 1.2; pz < D - 0.4; pz += 0.85) {
          plate(ms, pz, botRailY, 0.07, railingH * 0.72, 0.08, 'SideBaluster');
        }
      }
    };

    const rearReturn = () => {
      const groove = flatMat(ctx, '#64748B', 0.8);
      if (style === 'simple') {
        box(ctx, groove, 0, topY - 2.5 * IN, -0.06, W, 0.05, 0.06, {
          cast: false,
          name: 'CopingRearGroove',
        });
      } else if (style === 'layered-cornice') {
        box(ctx, groove, 0, tY + pH * 0.22, -0.06, W, 0.05, 0.06, {
          cast: false,
          name: 'RevealRearLine',
        });
      } else if (style === 'decorative') {
        const copingH = pH * 0.16;
        const bandH = pH * 0.5;
        const bandY = topY - copingH - bandH;
        const count = Math.max(4, Math.floor((W * 12) / 16));
        const bandMat = mat(ctx, `parapet-motif|${count}`, () =>
          new THREE.MeshStandardMaterial({
            color: '#FFFFFF',
            map: tiled('motif', count, 1),
            roughness: 0.8,
            envMapIntensity: 0.5,
          })
        );
        box(ctx, bandMat, 0, bandY, -0.16, W, bandH, 0.16, { name: 'DecorativeRearFrieze' });
        box(ctx, groove, 0, bandY - pH * 0.08, -0.06, W, 0.05, 0.06, {
          cast: false,
          name: 'FriezeRearRail',
        });
      } else if (style === 'horizontal-bands') {
        box(ctx, flatMat(ctx, '#1E293B', 0.85), 0, tY + pH * 0.09, -0.06, W, 0.05, 0.06, {
          cast: false,
          name: 'ShadowRearGroove',
        });
      } else if (style === 'three-block') {
        const copingH = pH * 0.14;
        const innerH = pH - copingH;
        const block = Math.min(innerH * 0.64, W * 0.12);
        const by = tY + (innerH - block) / 2;
        for (const r of [0.22, 0.5, 0.78]) {
          const bx = W * r - block / 2;
          box(ctx, flatMat(ctx, '#D7E0EA', 0.7), bx, by, -0.12, block, block, 0.16, {
            name: 'ParapetRearBlock',
          });
          const pad = block * 0.18;
          box(
            ctx,
            flatMat(ctx, '#F8FAFC', 0.75),
            bx + pad,
            by + pad,
            -0.19,
            block - pad * 2,
            block - pad * 2,
            0.07,
            { cast: false, name: 'ParapetRearBlockInner' }
          );
        }
      } else if (style === 'cutout') {
        const copingH = pH * 0.14;
        const innerH = pH - copingH;
        const sq = Math.min(innerH * 0.5, 14 * IN);
        const sidePad = Math.max(sq * 0.9, 14 * IN);
        const usableW = Math.max(sq, W - sidePad * 2);
        const pitch = Math.max(sq * 2.1, 28 * IN);
        const count = Math.max(3, Math.min(24, Math.floor((usableW + (pitch - sq)) / pitch)));
        const gap = count > 1 ? (usableW - count * sq) / (count - 1) : 0;
        const cutY = tY + (innerH - sq) / 2;
        box(ctx, white, 0, tY, 0, W, cutY - tY, th, { bevel: false, name: 'ParapetRear' });
        box(ctx, white, 0, cutY + sq, 0, W, topY - copingH - (cutY + sq), th, {
          bevel: false,
          name: 'ParapetRear',
        });
        let prev = 0;
        for (let i = 0; i < count; i++) {
          const cx = sidePad + i * (sq + gap);
          box(ctx, white, prev, cutY, 0, cx - prev, sq, th, {
            bevel: false,
            name: 'ParapetRearPier',
          });
          prev = cx + sq;
        }
        box(ctx, white, prev, cutY, 0, W - prev, sq, th, {
          bevel: false,
          name: 'ParapetRearPier',
        });
      } else if (style === 'ms-louvered-parapet') {
        const copingH = 3.2 * IN;
        const baseH = 2.5 * IN;
        const innerY = tY + baseH;
        const innerH = pH - copingH - baseH;
        const bayCount = Math.max(2, Math.min(10, Math.round(W / 4)));
        const postW = 2.8 * IN;
        const bayW = (W - postW * (bayCount + 1)) / bayCount;
        for (let b = 0; b < bayCount; b++) {
          const bx = postW + b * (bayW + postW);
          for (let sIdx = 0; sIdx < 10; sIdx++) {
            const sy = innerY + ((sIdx + 0.5) * innerH) / 10;
            const blade = box(ctx, msMid, bx, sy - 0.05, 0.28, bayW, 0.1, 0.42, {
              cast: false,
              bevel: false,
              name: 'LouverRearBlade',
            });
            blade.rotation.x = 0.65;
          }
        }
        for (let i = 0; i <= bayCount; i++) {
          box(ctx, msDark, i * (bayW + postW), innerY, 0.22, postW, innerH, 0.34, {
            name: 'LouverRearPost',
          });
        }
        box(ctx, msDark, 0, tY, 0, W, baseH, th, { name: 'LouverRearBase' });
      } else if (style === 'terrace-parapet-coping') {
        const copingH = 5.2 * IN;
        const baseH = 3 * IN;
        const bodyY = tY + baseH;
        const bodyH = pH - copingH - baseH;
        const bayCount = Math.max(2, Math.min(8, Math.round(W / (52 * IN))));
        const padX = Math.max(5 * IN, W * 0.035);
        const padY = Math.max(3.2 * IN, bodyH * 0.18);
        const gapX = Math.max(4.5 * IN, padX * 0.75);
        const bayW = (W - padX * 2 - gapX * (bayCount - 1)) / bayCount;
        const bayH = bodyH - padY * 2;
        const panelMat = flatMat(ctx, shadeHex('#F4EFE4', 0.93), 0.9);
        const mould = flatMat(ctx, '#94A3B8', 0.85);
        for (let i = 0; i < bayCount; i++) {
          const bx = padX + i * (bayW + gapX);
          const by = bodyY + padY;
          box(ctx, panelMat, bx, by, -0.1, bayW, bayH, 0.09, {
            cast: false,
            name: 'ParapetRearPanelBay',
          });
          box(ctx, mould, bx, by + bayH - 0.05, -0.15, bayW, 0.05, 0.05, { cast: false });
          box(ctx, mould, bx, by, -0.15, bayW, 0.05, 0.05, { cast: false });
          box(ctx, mould, bx, by, -0.15, 0.05, bayH, 0.05, { cast: false });
          box(ctx, mould, bx + bayW - 0.05, by, -0.15, 0.05, bayH, 0.05, { cast: false });
        }
      } else if (style === 'parapet-with-cutout') {
        const copingH = 4.5 * IN;
        const baseH = 3 * IN;
        const bodyY = tY + baseH;
        const bodyH = pH - copingH - baseH;
        const count = Math.max(2, Math.min(8, Math.round(W / (46 * IN))));
        const sidePier = Math.max(6 * IN, W * 0.055);
        const midPier = Math.max(5.5 * IN, W * 0.048);
        const cutW = (W - sidePier * 2 - midPier * (count - 1)) / count;
        const cutY = bodyY + bodyH * 0.22;
        const cutH = bodyH * (1 - 0.22 - 0.26);
        box(ctx, cream, 0, bodyY, 0, W, cutY - bodyY, th, { bevel: false, name: 'ParapetRear' });
        box(ctx, cream, 0, cutY + cutH, 0, W, bodyY + bodyH - (cutY + cutH), th, {
          bevel: false,
          name: 'ParapetRear',
        });
        let prev = 0;
        for (let i = 0; i < count; i++) {
          const cx = sidePier + i * (cutW + midPier);
          box(ctx, cream, prev, cutY, 0, cx - prev, cutH, th, {
            bevel: false,
            name: 'ParapetRearPier',
          });
          prev = cx + cutW;
        }
        box(ctx, cream, prev, cutY, 0, W - prev, cutH, th, {
          bevel: false,
          name: 'ParapetRearPier',
        });
        box(ctx, creamCoping, 0, tY, 0, W, baseH, th, { name: 'ParapetRearBase' });
      } else if (style === 'roof-railing-parapet') {
        const railingH = pH * 0.48;
        const railY = topY - railingH;
        const handrailH = Math.max(2.2 * IN, railingH * 0.14);
        const botRailH = Math.max(1.5 * IN, railingH * 0.09);
        const botRailY = railY + railingH * 0.16;
        const postW = Math.max(2 * IN, Math.min(4.2 * IN, W * 0.015));
        const postCount = Math.max(3, Math.min(12, Math.round(W / (40 * IN)) + 1));
        const ms = flatMat(ctx, '#2F3640', 0.42, 0.65);
        const zRail = th / 2;
        box(ctx, ms, 0, topY - handrailH, zRail - 0.09, W, handrailH, 0.18, {
          name: 'RearHandrail',
        });
        box(ctx, ms, postW * 0.6, botRailY, zRail - 0.07, W - postW * 1.2, botRailH, 0.14, {
          name: 'RearBottomRail',
        });
        const postXs: number[] = [];
        for (let i = 0; i < postCount; i++) {
          const px = postW * 0.6 + ((W - postW * 2.2) * i) / Math.max(1, postCount - 1);
          postXs.push(px);
          box(ctx, ms, px, railY, zRail - postW / 2, postW, railingH - handrailH, postW, {
            name: 'RearRailingPost',
          });
        }
        for (let b = 0; b < postXs.length - 1; b++) {
          const innerStart = postXs[b] + postW;
          const innerSpan = postXs[b + 1] - innerStart;
          for (let k = 1; k <= 4; k++) {
            const bx = innerStart + (innerSpan * k) / 5;
            box(
              ctx,
              ms,
              bx - postW * 0.2,
              botRailY,
              zRail - postW * 0.2,
              postW * 0.4,
              topY - handrailH - botRailY,
              postW * 0.4,
              { cast: false, name: 'RearBaluster' }
            );
          }
        }
      }
    };

    if (style === 'simple') {
      solidFront(white);
      solidSidesBack(white);
      perimeter(copingMat, topY - 0.14, 0.14, 0.06);
      sideReturns();
      rearReturn();
      return;
    }

    if (style === 'layered-cornice') {
      solidFront(white);
      solidSidesBack(white);
      const t1 = pH * 0.14;
      const t2 = pH * 0.15;
      const t3 = pH * 0.13;
      perimeter(flatMat(ctx, '#E2E8F0', 0.65), topY - t1 - t2 - t3, t3, 0.1, 'CorniceTier');
      perimeter(flatMat(ctx, '#F1F5F9', 0.6), topY - t1 - t2, t2, 0.22, 'CorniceTier');
      perimeter(white, topY - t1, t1, 0.36, 'CorniceTier');
      sideReturns();
      rearReturn();
      return;
    }

    if (style === 'decorative') {
      solidFront(white);
      solidSidesBack(white);
      const copingH = pH * 0.16;
      const bandH = pH * 0.5;
      const bandY = topY - copingH - bandH;
      perimeter(flatMat(ctx, '#F4F6FA', 0.6), topY - copingH, copingH, 0.1);
      const count = Math.max(4, Math.floor((W * 12) / 16));
      const bandMat = mat(ctx, `parapet-motif|${count}`, () =>
        new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          map: tiled('motif', count, 1),
          roughness: 0.8,
          envMapIntensity: 0.5,
        })
      );
      box(ctx, bandMat, 0, bandY, D - 0.02, W, bandH, 0.16, { name: 'DecorativeFrieze' });
      box(ctx, flatMat(ctx, '#64748B', 0.8), 0, bandY - pH * 0.08, D - 0.03, W, 0.05, 0.06, {
        cast: false,
        name: 'FriezeRail',
      });
      sideReturns();
      rearReturn();
      return;
    }

    if (style === 'horizontal-bands') {
      solidFront(white);
      solidSidesBack(white);
      const bandA = flatMat(ctx, '#E6ECF3', 0.65);
      const bandB = flatMat(ctx, '#F1F5F9', 0.65);
      perimeter(bandA, topY - pH * 0.24, pH * 0.24, 0.14, 'RooflineBand');
      perimeter(bandB, topY - pH * 0.52, pH * 0.16, 0.1, 'RooflineBand');
      perimeter(bandA, topY - pH * 0.8, pH * 0.16, 0.1, 'RooflineBand');
      sideReturns();
      rearReturn();
      return;
    }

    if (style === 'three-block') {
      solidFront(white);
      solidSidesBack(white);
      const copingH = pH * 0.14;
      perimeter(copingMat, topY - copingH, copingH, 0.1);
      const innerH = pH - copingH;
      const block = Math.min(innerH * 0.64, W * 0.12);
      const by = tY + (innerH - block) / 2;
      const blockMat = flatMat(ctx, '#D7E0EA', 0.7);
      const innerMat = flatMat(ctx, '#F8FAFC', 0.75);
      for (const r of [0.22, 0.5, 0.78]) {
        const bx = W * r - block / 2;
        box(ctx, blockMat, bx, by, D - 0.04, block, block, 0.16, { name: 'ParapetBlock' });
        const pad = block * 0.18;
        box(ctx, innerMat, bx + pad, by + pad, D + 0.14, block - pad * 2, block - pad * 2, 0.07, {
          cast: false,
          name: 'ParapetBlockInner',
        });
      }
      sideReturns();
      rearReturn();
      return;
    }

    if (style === 'cutout') {
      const copingH = pH * 0.14;
      const innerH = pH - copingH;
      const sq = Math.min(innerH * 0.5, 14 * IN);
      const sidePad = Math.max(sq * 0.9, 14 * IN);
      const usableW = Math.max(sq, W - sidePad * 2);
      const pitch = Math.max(sq * 2.1, 28 * IN);
      const count = Math.max(3, Math.min(24, Math.floor((usableW + (pitch - sq)) / pitch)));
      const gap = count > 1 ? (usableW - count * sq) / (count - 1) : 0;
      const cutY = tY + (innerH - sq) / 2;
      box(ctx, white, 0, tY, D - th, W, cutY - tY, th, { bevel: false, name: 'ParapetFront' });
      box(ctx, white, 0, cutY + sq, D - th, W, topY - copingH - (cutY + sq), th, {
        bevel: false,
        name: 'ParapetFront',
      });
      const lining = flatMat(ctx, '#94A3B8', 0.9);
      let prev = 0;
      for (let i = 0; i < count; i++) {
        const cx = sidePad + i * (sq + gap);
        box(ctx, white, prev, cutY, D - th, cx - prev, sq, th, {
          bevel: false,
          name: 'ParapetPier',
        });
        box(ctx, lining, cx, cutY + sq - 0.07, D - th, sq, 0.07, th, {
          cast: false,
          name: 'CutoutSoffit',
        });
        prev = cx + sq;
      }
      box(ctx, white, prev, cutY, D - th, W - prev, sq, th, {
        bevel: false,
        name: 'ParapetPier',
      });
      solidSidesBack(white, tY, pH, true, true);
      perimeter(copingMat, topY - copingH, copingH, 0.1);
      sideReturns();
      rearReturn();
      return;
    }

    if (style === 'ms-louvered-parapet') {
      const copingH = 3.2 * IN;
      const baseH = 2.5 * IN;
      const innerY = tY + baseH;
      const innerH = pH - copingH - baseH;
      const bayCount = Math.max(2, Math.min(10, Math.round(W / 4)));
      const postW = 2.8 * IN;
      const bayW = (W - postW * (bayCount + 1)) / bayCount;
      const slatCount = 10;
      for (let b = 0; b < bayCount; b++) {
        const bx = postW + b * (bayW + postW);
        for (let sIdx = 0; sIdx < slatCount; sIdx++) {
          const sy = innerY + ((sIdx + 0.5) * innerH) / slatCount;
          const blade = box(ctx, msMid, bx, sy - 0.05, D - th + 0.3, bayW, 0.1, 0.42, {
            cast: false,
            bevel: false,
            name: 'LouverBlade',
          });
          blade.rotation.x = -0.65;
        }
      }
      for (let i = 0; i <= bayCount; i++) {
        box(ctx, msDark, i * (bayW + postW), innerY, D - th + 0.18, postW, innerH, 0.34, {
          name: 'LouverPost',
        });
      }
      box(ctx, msDark, 0, tY, D - th, W, baseH, th, { name: 'LouverBase' });
      perimeter(msMid, topY - copingH, copingH, 0.12);
      solidSidesBack(white, tY, pH, true, true);
      sideReturns();
      rearReturn();
      return;
    }

    if (style === 'terrace-parapet-coping') {
      const copingH = 5.2 * IN;
      const baseH = 3 * IN;
      const bodyY = tY + baseH;
      const bodyH = pH - copingH - baseH;
      solidFront(cream, bodyY, bodyH);
      solidSidesBack(cream);
      box(ctx, cream, 0, tY, D - th, W, baseH, th, { name: 'ParapetBase' });
      const bayCount = Math.max(2, Math.min(8, Math.round(W / (52 * IN))));
      const padX = Math.max(5 * IN, W * 0.035);
      const padY = Math.max(3.2 * IN, bodyH * 0.18);
      const gapX = Math.max(4.5 * IN, padX * 0.75);
      const bayW = (W - padX * 2 - gapX * (bayCount - 1)) / bayCount;
      const bayH = bodyH - padY * 2;
      const panelMat = flatMat(ctx, shadeHex('#F4EFE4', 0.93), 0.9);
      const mould = flatMat(ctx, '#94A3B8', 0.85);
      for (let i = 0; i < bayCount; i++) {
        const bx = padX + i * (bayW + gapX);
        const by = bodyY + padY;
        box(ctx, panelMat, bx, by, D + 0.01, bayW, bayH, 0.09, {
          cast: false,
          name: 'ParapetPanelBay',
        });
        box(ctx, mould, bx, by + bayH - 0.05, D + 0.1, bayW, 0.05, 0.05, { cast: false });
        box(ctx, mould, bx, by, D + 0.1, bayW, 0.05, 0.05, { cast: false });
        box(ctx, mould, bx, by, D + 0.1, 0.05, bayH, 0.05, { cast: false });
        box(ctx, mould, bx + bayW - 0.05, by, D + 0.1, 0.05, bayH, 0.05, { cast: false });
      }
      perimeter(cream, topY - copingH, copingH, 0.16);
      sideReturns();
      rearReturn();
      return;
    }

    if (style === 'parapet-with-cutout') {
      const copingH = 4.5 * IN;
      const baseH = 3 * IN;
      const bodyY = tY + baseH;
      const bodyH = pH - copingH - baseH;
      const count = Math.max(2, Math.min(8, Math.round(W / (46 * IN))));
      const sidePier = Math.max(6 * IN, W * 0.055);
      const midPier = Math.max(5.5 * IN, W * 0.048);
      const cutW = (W - sidePier * 2 - midPier * (count - 1)) / count;
      const cutY = bodyY + bodyH * 0.22;
      const cutH = bodyH * (1 - 0.22 - 0.26);
      box(ctx, cream, 0, bodyY, D - th, W, cutY - bodyY, th, {
        bevel: false,
        name: 'ParapetFront',
      });
      box(ctx, cream, 0, cutY + cutH, D - th, W, bodyY + bodyH - (cutY + cutH), th, {
        bevel: false,
        name: 'ParapetFront',
      });
      const reveal = flatMat(ctx, '#B8B0A1', 0.9);
      let prev = 0;
      for (let i = 0; i < count; i++) {
        const cx = sidePier + i * (cutW + midPier);
        box(ctx, cream, prev, cutY, D - th, cx - prev, cutH, th, {
          bevel: false,
          name: 'ParapetPier',
        });
        box(ctx, reveal, cx, cutY + cutH - 0.08, D - th, cutW, 0.08, th, {
          cast: false,
          name: 'CutoutReveal',
        });
        box(ctx, reveal, cx, cutY, D - th, 0.08, cutH, th, {
          cast: false,
          name: 'CutoutReveal',
        });
        prev = cx + cutW;
      }
      box(ctx, cream, prev, cutY, D - th, W - prev, cutH, th, {
        bevel: false,
        name: 'ParapetPier',
      });
      box(ctx, creamCoping, 0, tY, D - th, W, baseH, th, { name: 'ParapetBase' });
      solidSidesBack(cream, tY, pH, true, true);
      perimeter(creamCoping, topY - copingH, copingH, 0.12);
      sideReturns();
      rearReturn();
      return;
    }

    // Parapet Designs 01–07 (full bespoke geometry + dusk-reactive pier/centre LEDs)
    if (isParapet7(style)) {
      const s = resolveParapet7(style, parapetColors)!;
      const M = (c: string, r = 0.85) => flatMat(ctx, c, r);
      const wingH = pH * 0.72;
      const pierH = pH * 0.88;
      const pierW = W * 0.085;
      const cx0 = W * 0.33;
      const cw = W * 0.34;
      const zF = D - th;

      solidSidesBack(M(s.wing), tY, wingH);

      for (const [wx, ww] of [
        [pierW, cx0 - pierW],
        [cx0 + cw, W - pierW - cx0 - cw],
      ] as const) {
        box(ctx, M(s.wing), wx, tY, zF, ww, wingH, th, { name: 'Parapet7Wing' });
        const ix = wx + ww * 0.07;
        const iw = ww * 0.86;
        const iy = tY + wingH * 0.14;
        const ih = wingH * 0.68;
        if (s.detail === 'slat-wings' || s.detail === 'wood-slat-centre') {
          box(ctx, M(parapetShade(s.accent, -0.55), 0.6), ix, iy, D - 0.04, iw, ih, 0.08, {
            cast: false,
            name: 'Parapet7SlatPanel',
          });
          for (let i = 0; i < 6; i++) {
            box(
              ctx,
              M(parapetShade(s.accent, -0.25), 0.55),
              ix + iw * 0.05,
              iy + ih * (0.1 + i * 0.15),
              D + 0.04,
              iw * 0.9,
              ih * 0.07,
              0.05,
              { cast: false, bevel: false }
            );
          }
        } else {
          box(ctx, M(s.wing), ix, iy, D - 0.02, iw, ih, 0.06, {
            cast: false,
            name: 'Parapet7WingPanel',
          });
          for (let i = 0; i < 3; i++) {
            box(
              ctx,
              M(s.groove),
              ix + iw * 0.08,
              iy + ih * (0.2 + i * 0.3),
              D + 0.04,
              iw * 0.84,
              0.045,
              0.04,
              { cast: false, bevel: false }
            );
          }
        }
        if (s.detail === 'wood-slits' || s.detail === 'arch-diamond') {
          box(
            ctx,
            M(s.centre, 0.7),
            wx + ww * 0.4,
            tY + wingH * 0.2,
            D - 0.02,
            ww * 0.2,
            wingH * 0.56,
            0.1,
            { cast: false, name: 'Parapet7WoodPanel' }
          );
        }
        if (s.detail === 'gold-bars') {
          box(
            ctx,
            M(s.accent, 0.35),
            wx + ww * 0.42,
            tY + wingH * 0.34,
            D - 0.02,
            ww * 0.16,
            wingH * 0.3,
            0.1,
            { cast: false }
          );
          box(
            ctx,
            M(parapetShade(s.centre, -0.15)),
            wx + ww * 0.45,
            tY + wingH * 0.38,
            D + 0.06,
            ww * 0.1,
            wingH * 0.22,
            0.05,
            { cast: false, bevel: false }
          );
        }
        box(
          ctx,
          M(s.coping, 0.65),
          wx - 0.06,
          tY + wingH - pH * 0.055,
          zF - 0.08,
          ww + 0.12,
          pH * 0.055,
          th + 0.2,
          { name: 'Parapet7WingCoping' }
        );
      }

      const lamp = registerLedMaterial(
        ctx,
        mat(ctx, `parapet7-lamp|${s.light}`, () => {
          const lm = new THREE.MeshStandardMaterial({
            color: parapetShade(s.light!, 0.45),
            emissive: new THREE.Color(s.light),
            emissiveIntensity: 1.8,
            roughness: 0.35,
          });
          lm.userData.__archLed = true;
          return lm;
        }) as THREE.MeshStandardMaterial
      );

      for (const px of [0, W - pierW]) {
        box(ctx, M(s.pier), px, tY, zF - 0.06, pierW, pierH, th + 0.18, { name: 'Parapet7Pier' });
        box(
          ctx,
          M(s.detail === 'gold-bars' ? s.accent : s.coping, 0.6),
          px - 0.07,
          tY + pierH - pH * 0.055,
          zF - 0.14,
          pierW + 0.14,
          pH * 0.055,
          th + 0.32,
          { name: 'Parapet7PierCoping' }
        );
        box(ctx, lamp, px + pierW / 2 - 0.07, tY + pierH * 0.55, D + 0.14, 0.14, 0.2, 0.08, {
          cast: false,
          bevel: false,
          name: 'Parapet7Light',
        });
        if (s.detail === 'gold-tree') {
          for (const f of [0.25, 0.45, 0.65]) {
            box(
              ctx,
              M(s.accent, 0.35),
              px + pierW * f,
              tY + pierH * 0.18,
              D + 0.1,
              Math.max(0.05, pierW * 0.09),
              pierH * 0.62,
              0.05,
              { cast: false, bevel: false }
            );
          }
        }
        if (s.detail === 'slat-wings') {
          for (const f of [0.3, 0.5, 0.7]) {
            box(
              ctx,
              M(parapetShade(s.pier, -0.45)),
              px + pierW * f - 0.035,
              tY + pierH * 0.25,
              D + 0.1,
              0.07,
              pierH * 0.5,
              0.05,
              { cast: false, bevel: false }
            );
          }
        }
      }

      box(ctx, M(s.centreFrame), cx0, tY, zF - 0.1, cw, pH, th + 0.34, {
        name: 'Parapet7Centre',
      });
      box(
        ctx,
        M(s.coping, 0.6),
        cx0 - 0.08,
        topY - pH * 0.055,
        zF - 0.18,
        cw + 0.16,
        pH * 0.055,
        th + 0.5,
        { name: 'Parapet7CentreCoping' }
      );
      const ix = cx0 + cw * 0.1;
      const iw = cw * 0.8;
      const iy = tY + pH * 0.12;
      const ih = pH * 0.72;
      const zP = D + 0.24;

      if (s.detail === 'arch-diamond') {
        box(ctx, M(s.centre, 0.7), cx0 + cw * 0.22, tY + pH * 0.09, zP - 0.06, cw * 0.56, pH * 0.62, 0.1, {
          cast: false,
          name: 'Parapet7Arch',
        });
        const arch = new THREE.Mesh(
          new THREE.CylinderGeometry(cw * 0.28, cw * 0.28, 0.1, 24, 1, false, 0, Math.PI),
          M(s.centre, 0.7)
        );
        arch.rotation.x = Math.PI / 2;
        arch.rotation.z = Math.PI;
        arch.position.set(W / 2, tY + pH * 0.71, zP - 0.01);
        arch.name = 'Parapet7ArchTop';
        addObj(ctx, arch);
        const dia = box(
          ctx,
          M(parapetShade(s.accent, 0.55), 0.5),
          W / 2 - cw * 0.06,
          tY + pH * 0.47,
          zP + 0.04,
          cw * 0.12,
          cw * 0.12,
          0.05,
          { cast: false, bevel: false, name: 'Parapet7Diamond' }
        );
        dia.rotation.z = Math.PI / 4;
        for (const fx of [cx0 + cw * 0.08, cx0 + cw * 0.87]) {
          box(ctx, lamp, fx, iy, zP, cw * 0.05, ih, 0.05, {
            cast: false,
            bevel: false,
            name: 'Parapet7LightStrip',
          });
        }
      } else if (s.detail === 'gold-tree') {
        box(ctx, M(s.centre, 0.7), ix, iy, zP - 0.06, iw, ih, 0.08, {
          cast: false,
          name: 'Parapet7CentrePanel',
        });
        box(ctx, M(s.accent, 0.35), W / 2 - 0.045, tY + pH * 0.14, zP + 0.03, 0.09, pH * 0.5, 0.05, {
          cast: false,
          bevel: false,
          name: 'Parapet7TreeTrunk',
        });
        for (const d of [-1, 1]) {
          const br = box(
            ctx,
            M(s.accent, 0.35),
            W / 2 + d * cw * 0.09,
            tY + pH * 0.58,
            zP + 0.03,
            cw * 0.2,
            0.07,
            0.05,
            { cast: false, bevel: false, name: 'Parapet7TreeBranch' }
          );
          br.rotation.z = d * 0.6;
        }
        for (const f of [-0.2, -0.1, 0, 0.1, 0.2]) {
          box(
            ctx,
            M(s.accent, 0.35),
            W / 2 + cw * f - 0.06,
            tY + pH * (0.72 - Math.abs(f) * 0.3),
            zP + 0.03,
            0.12,
            0.12,
            0.05,
            { cast: false, bevel: false }
          );
        }
        for (const fx of [cx0 + cw * 0.04, cx0 + cw * 0.925]) {
          box(ctx, M(s.accent, 0.35), fx, iy, zP, cw * 0.035, ih, 0.05, {
            cast: false,
            bevel: false,
          });
        }
      } else if (s.detail === 'stone-centre') {
        for (let r = 0; r < 4; r++) {
          for (let c = 0; c < 3; c++) {
            box(
              ctx,
              M(r % 2 ? parapetShade(s.centre, 0.18) : parapetShade(s.centre, -0.12), 0.9),
              ix + (iw / 3) * c + 0.03,
              iy + (ih / 4) * r + 0.03,
              zP - 0.06,
              iw / 3 - 0.06,
              ih / 4 - 0.06,
              0.1,
              { cast: false, name: 'Parapet7Stone' }
            );
          }
        }
        for (const fx of [cx0 + cw * 0.16, cx0 + cw * 0.84]) {
          box(ctx, lamp, fx - 0.07, tY + pH * 0.5, zP + 0.06, 0.14, 0.2, 0.08, {
            cast: false,
            bevel: false,
            name: 'Parapet7Light',
          });
        }
      } else if (s.detail === 'wood-slat-centre') {
        for (let i = 0; i < 9; i++) {
          box(
            ctx,
            M(i % 2 ? parapetShade(s.centre, -0.15) : parapetShade(s.centre, 0.15), 0.7),
            ix + (iw / 9) * i + 0.02,
            iy,
            zP - 0.06,
            iw / 9 - 0.04,
            ih,
            0.1,
            { cast: false, name: 'Parapet7WoodSlat' }
          );
        }
        box(ctx, lamp, W / 2 - 0.07, tY + pH * 0.52, zP + 0.06, 0.14, 0.2, 0.08, {
          cast: false,
          bevel: false,
          name: 'Parapet7Light',
        });
      } else {
        box(ctx, M(s.centre, 0.7), ix, iy, zP - 0.06, iw, ih, 0.1, {
          cast: false,
          name: 'Parapet7CentrePanel',
        });
        if (s.detail === 'wood-slits') {
          for (const f of [0.38, 0.5, 0.62]) {
            box(
              ctx,
              M(parapetShade(s.centre, -0.55)),
              cx0 + cw * f - cw * 0.02,
              iy + ih * 0.08,
              zP + 0.04,
              cw * 0.04,
              ih * 0.84,
              0.05,
              { cast: false, bevel: false }
            );
          }
          box(ctx, lamp, W / 2 - 0.07, tY + pH * 0.62, zP + 0.06, 0.14, 0.2, 0.08, {
            cast: false,
            bevel: false,
            name: 'Parapet7Light',
          });
        } else if (s.detail === 'slat-wings') {
          for (let i = 0; i < 4; i++) {
            box(
              ctx,
              M(s.groove),
              ix + iw * 0.05,
              iy + ih * (0.18 + i * 0.2),
              zP + 0.04,
              iw * 0.9,
              0.05,
              0.04,
              { cast: false, bevel: false }
            );
          }
          for (const f of [0.32, 0.5, 0.68]) {
            box(
              ctx,
              M(s.accent),
              W / 2 - cw * 0.07,
              tY + pH * (1 - f) - pH * 0.035,
              zP + 0.04,
              cw * 0.14,
              pH * 0.07,
              0.05,
              { cast: false, bevel: false }
            );
          }
        } else {
          // gold-bars
          for (const f of [0.38, 0.5, 0.62]) {
            box(
              ctx,
              M(s.accent, 0.35),
              cx0 + cw * f - cw * 0.025,
              iy + ih * 0.12,
              zP + 0.04,
              cw * 0.05,
              ih * 0.76,
              0.05,
              { cast: false, bevel: false, name: 'Parapet7GoldBar' }
            );
          }
        }
      }

      // Base plinth + rear groove + continuous side/rear coping ring
      box(ctx, M(parapetShade(s.coping, -0.25)), 0, tY, zF - 0.04, W, pH * 0.09, th + 0.14, {
        name: 'Parapet7Plinth',
      });
      box(ctx, M(s.groove), 0, tY + wingH * 0.55, -0.05, W, 0.05, 0.05, {
        cast: false,
        bevel: false,
        name: 'Parapet7RearGroove',
      });
      perimeter(
        M(s.coping, 0.65),
        tY + wingH - pH * 0.055,
        pH * 0.055,
        0.08,
        'Parapet7WingCopingRing'
      );
      return;
    }

    // roof-railing-parapet: dwarf masonry wall + coping sill + MS railing
    const railingH = pH * 0.48;
    const copingH = Math.max(2.8 * IN, pH * 0.11);
    const copingY = topY - railingH - copingH;
    const dwarfH = copingY - tY;
    solidFront(cream, tY, dwarfH);
    solidSidesBack(cream, tY, dwarfH);
    perimeter(creamCoping, copingY, copingH, 0.1, 'CopingSill');

    const ms = flatMat(ctx, '#2F3640', 0.42, 0.65);
    const railY = copingY + copingH;
    const handrailH = Math.max(2.2 * IN, railingH * 0.14);
    const botRailH = Math.max(1.5 * IN, railingH * 0.09);
    const botRailY = railY + railingH * 0.16;
    const postW = Math.max(2 * IN, Math.min(4.2 * IN, W * 0.015));
    const postCount = Math.max(3, Math.min(12, Math.round(W / (40 * IN)) + 1));
    const zRail = D - th / 2;

    box(ctx, ms, 0, topY - handrailH, zRail - 0.09, W, handrailH, 0.18, { name: 'Handrail' });
    box(ctx, ms, postW * 0.6, botRailY, zRail - 0.07, W - postW * 1.2, botRailH, 0.14, {
      name: 'BottomRail',
    });

    const postXs: number[] = [];
    for (let i = 0; i < postCount; i++) {
      const px = postW * 0.6 + ((W - postW * 2.2) * i) / Math.max(1, postCount - 1);
      postXs.push(px);
      box(ctx, ms, px, railY, zRail - postW / 2, postW, railingH - handrailH, postW, {
        name: 'RailingPost',
      });
    }
    for (let b = 0; b < postXs.length - 1; b++) {
      const innerStart = postXs[b] + postW;
      const innerSpan = postXs[b + 1] - innerStart;
      for (let k = 1; k <= 4; k++) {
        const bx = innerStart + (innerSpan * k) / 5;
        box(
          ctx,
          ms,
          bx - postW * 0.2,
          botRailY,
          zRail - postW * 0.2,
          postW * 0.4,
          topY - handrailH - botRailY,
          postW * 0.4,
          { cast: false, bevel: false, name: 'Baluster' }
        );
      }
    }

    for (const sx of [th / 2, W - th / 2]) {
      box(ctx, ms, sx - 0.09, topY - handrailH, 0, 0.18, handrailH, D, { name: 'SideHandrail' });
      for (let pz = 1.5; pz < D - 0.5; pz += 3.3) {
        box(ctx, ms, sx - postW / 2, railY, pz, postW, railingH - handrailH, postW, {
          name: 'RailingPost',
        });
      }
    }
    sideReturns();
    rearReturn();
  });
}

// ---------------------------------------------------------------------------
// 4. Landscaped Site Context (Yard, Forecourt, Street, Compound Wall & Trees)
// ---------------------------------------------------------------------------

export function buildSetting(ctx: BuildCtx): void {
  const { model, depth: D } = ctx;
  const frontEls = (ctx.allElements ?? ctx.elements ?? []).filter(
    (e) => (e.side ?? 'front') === 'front'
  );
  const hasLandscape = frontEls.some((e) =>
    ['planter-bed', 'lawn-strip', 'road-curb', 'corner-wrap-balcony'].includes(e.kind)
  );
  const hasLandscapeTree = frontEls.some((e) => e.kind === 'landscape-tree');
  const hasUserCompound = frontEls.some(
    (e) => ELEMENT_CATEGORY_BY_KIND[e.kind] === 'gates-compound'
  );

  const W = model.plotWidthInches * IN;
  const rnd = mulberry(1234);

  const px0 = -8;
  const px1 = W + 8;
  const pz0 = -8;
  const pz1 = D + 26;

  // Base surrounding earth plane (excluded from SketchUp/raycast via 'SiteGround')
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(680, 680),
    mat(ctx, 'site-ground-90', () => {
      const t = tiled('lawn', 90, 90);
      return new THREE.MeshStandardMaterial({
        color: '#9AA48C',
        map: t,
        bumpMap: t,
        bumpScale: 0.35,
        roughness: 1,
        metalness: 0,
        envMapIntensity: 0.25,
      });
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(W / 2, -0.02, (pz0 + pz1) / 2);
  ground.receiveShadow = true;
  ground.name = 'SiteGround';
  withGroup(ctx, 'Site_Ground', () => {
    addObj(ctx, ground);
  });

  // Plot lawn
  const lawn = new THREE.Mesh(
    new THREE.PlaneGeometry(px1 - px0, pz1 - pz0),
    mat(ctx, `site-lawn|${Math.round(px1 - px0)}x${Math.round(pz1 - pz0)}`, () => {
      const t = tiled('lawn', (px1 - px0) / 3.2, (pz1 - pz0) / 3.2);
      return new THREE.MeshStandardMaterial({
        map: t,
        bumpMap: t,
        bumpScale: 0.3,
        color: '#9FA98E',
        roughness: 1,
        metalness: 0,
      });
    })
  );
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.set((px0 + px1) / 2, 0, (pz0 + pz1) / 2);
  lawn.receiveShadow = true;
  lawn.name = 'Lawn';
  withGroup(ctx, 'Site_Lawn', () => {
    addObj(ctx, lawn);
  });

  if (!hasLandscape) {
    // Paved forecourt, granite border, sidewalk, curb & asphalt street
    withGroup(ctx, 'Site_Paving', () => {
      const pave = texturedMat(ctx, 'paving', '#B4AB99', 12, 12, 0.95);
      box(ctx, pave, -4, 0.02, D, W + 8, 0.06, 22, {
        cast: false,
        bevel: false,
        name: 'Forecourt',
      });
      box(ctx, pave, W / 2 - 2.5, 0.02, D + 22, 5, 0.06, 4, {
        cast: false,
        bevel: false,
        name: 'Path',
      });
      const border = texturedMat(ctx, 'granite', '#4A4F57', 10, 2, 0.8);
      box(ctx, border, -4.3, 0.03, D - 0.3, W + 8.6, 0.07, 0.55, {
        cast: false,
        name: 'ForecourtBorder',
      });
      box(ctx, border, -4.3, 0.03, D + 21.75, W + 8.6, 0.07, 0.55, {
        cast: false,
        name: 'ForecourtBorder',
      });
      box(ctx, border, -4.3, 0.03, D, 0.55, 0.07, 22, {
        cast: false,
        name: 'ForecourtBorder',
      });
      box(ctx, border, W + 3.75, 0.03, D, 0.55, 0.07, 22, {
        cast: false,
        name: 'ForecourtBorder',
      });

      const asphalt = texturedMat(ctx, 'concrete', '#3C424B', 16, 5, 0.98);
      box(ctx, pave, px0 - 14, 0.02, pz1 + 0.6, px1 - px0 + 28, 0.09, 3.2, {
        cast: false,
        bevel: false,
        name: 'Sidewalk',
      });
      box(ctx, flatMat(ctx, '#CFC9BB', 0.9), px0 - 14, 0.05, pz1 + 3.8, px1 - px0 + 28, 0.3, 0.6, {
        cast: false,
        name: 'StreetCurb',
      });
      box(ctx, asphalt, px0 - 14, -0.03, pz1 + 4.4, px1 - px0 + 28, 0.08, 11, {
        cast: false,
        bevel: false,
        name: 'Street',
      });
      for (let dx = px0 - 10; dx < px1 + 12; dx += 5) {
        box(ctx, flatMat(ctx, '#E8E2D2', 0.85), dx, 0.06, pz1 + 9.6, 2.4, 0.03, 0.32, {
          cast: false,
          bevel: false,
          name: 'StreetDash',
        });
      }
    });

    // Plot boundary outline
    const outlineMat = new THREE.LineBasicMaterial({ color: 0x64748b });
    const pts = [
      new THREE.Vector3(px0, 0.05, pz0),
      new THREE.Vector3(px1, 0.05, pz0),
      new THREE.Vector3(px1, 0.05, pz1),
      new THREE.Vector3(px0, 0.05, pz1),
      new THREE.Vector3(px0, 0.05, pz0),
    ];
    const outline = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), outlineMat);
    outline.name = 'PlotOutline';
    withGroup(ctx, 'Site_PlotOutline', () => {
      addObj(ctx, outline);
    });

    // Default compound wall + entrance gate (auto-hidden if user placed custom gates/compound)
    const gateW = 9;
    const gateX0 = W / 2 - gateW / 2;
    const gateX1 = W / 2 + gateW / 2;

    if (!hasUserCompound) {
      withGroup(ctx, 'Compound_Wall', () => {
        const wallH = 4;
        const wallTh = 0.6;
        const cWall = texturedMat(ctx, 'plaster', '#E2D8C4', 8, 4, 0.95);
        const pillarMat = texturedMat(ctx, 'stacked', '#A98F6E', 1.4, 4.5, 0.92);
        const addPillar = (x: number, z: number) => {
          box(ctx, pillarMat, x - 0.55, 0, z - 0.55, 1.1, wallH + 0.7, 1.1, {
            name: 'CompoundPillar',
          });
          box(ctx, flatMat(ctx, SLAB_COLOR, 0.6), x - 0.7, wallH + 0.7, z - 0.7, 1.4, 0.3, 1.4, {
            name: 'CompoundPillarCap',
          });
        };

        box(ctx, cWall, px0, 0, pz1 - wallTh / 2 - 0.3, gateX0 - px0, wallH, wallTh);
        box(ctx, cWall, gateX1, 0, pz1 - wallTh / 2 - 0.3, px1 - gateX1, wallH, wallTh);
        box(
          ctx,
          flatMat(ctx, SLAB_COLOR, 0.6),
          px0,
          wallH,
          pz1 - wallTh / 2 - 0.45,
          gateX0 - px0,
          0.3,
          wallTh + 0.3
        );
        box(
          ctx,
          flatMat(ctx, SLAB_COLOR, 0.6),
          gateX1,
          wallH,
          pz1 - wallTh / 2 - 0.45,
          px1 - gateX1,
          0.3,
          wallTh + 0.3
        );

        // Split left/right compound walls around any side gate/compound elements
        const sideGateSpans = (side: 'left' | 'right') =>
          (ctx.allElements ?? [])
            .filter(
              (e) =>
                e.side === side && ELEMENT_CATEGORY_BY_KIND[e.kind] === 'gates-compound'
            )
            .map((e) => {
              const a = e.xInches * IN;
              const b = (e.xInches + e.widthInches) * IN;
              return side === 'left' ? [a, b] : [D - b, D - a];
            })
            .sort((m, n) => m[0] - n[0]);

        const sideWallRun = (wx: number, side: 'left' | 'right') => {
          let cur = pz0;
          for (const [a, b] of sideGateSpans(side)) {
            if (a > cur) box(ctx, cWall, wx, 0, cur, wallTh, wallH, a - cur);
            cur = Math.max(cur, b);
          }
          if (cur < pz1) box(ctx, cWall, wx, 0, cur, wallTh, wallH, pz1 - cur);
        };
        sideWallRun(px0 - wallTh / 2, 'left');
        sideWallRun(px1 - wallTh / 2, 'right');

        for (let x = px0 + 8; x < px1; x += 8) addPillar(x, pz1 - 0.3);
        addPillar(gateX0, pz1 - 0.3);
        addPillar(gateX1, pz1 - 0.3);
        addPillar(px0, pz0);
        addPillar(px1, pz0);
      });

      withGroup(ctx, 'Gate', () => {
        const gateMetal = flatMat(ctx, '#2F3644', 0.42, 0.72);
        const gateZ = pz1 - 0.3;
        box(ctx, gateMetal, gateX0, 0.2, gateZ - 0.06, gateW, 0.18, 0.12, {
          name: 'GateBottomRail',
        });
        box(ctx, gateMetal, gateX0, 4.6, gateZ - 0.06, gateW, 0.18, 0.12, {
          name: 'GateTopRail',
        });
        for (let x = gateX0 + 0.5; x < gateX1; x += 0.75) {
          box(ctx, gateMetal, x, 0.2, gateZ - 0.06, 0.1, 4.4, 0.1, {
            bevel: false,
            name: 'GateBar',
          });
        }
      });
    }
  }

  // Setting trees (parametric neem/palm when enabled, or organic cluster fallback)
  const leafMats = ['#2F5D2E', '#3E7C3A', '#558F43', '#74AC58'].map((c) => flatMat(ctx, c, 0.98));
  if (!hasLandscapeTree) {
    withGroup(ctx, 'Trees', () => {
      if (plantsOn(ctx)) {
        for (const [mx, mz] of [
          [px0 + 3.2, D + 8],
          [px1 - 3.2, D + 14],
          [px1 - 3.4, pz0 + 4],
          [px0 + 3.0, pz0 + 6],
        ] as const) {
          const mulch = new THREE.Mesh(
            new THREE.CircleGeometry(2.1, 24),
            flatMat(ctx, '#4A3A28', 1)
          );
          mulch.rotation.x = -Math.PI / 2;
          mulch.position.set(mx, 0.04, mz);
          mulch.receiveShadow = true;
          mulch.name = 'TreeMulch';
          addObj(ctx, mulch);
        }
        addPlant(ctx, buildNeemTree(13.5, 9.5, 101), px0 + 3.2, 0, D + 8);
        addPlant(ctx, buildPalmTree(16, 9, 202), px1 - 3.2, 0, D + 14);
        addPlant(ctx, buildNeemTree(15, 10.5, 303), px1 - 3.4, 0, pz0 + 4);
        addPlant(ctx, buildPalmTree(12.5, 8, 404), px0 + 3.0, 0, pz0 + 6);
      } else {
        const trunkMat = texturedMat(ctx, 'wood', '#5A3D26', 1, 5, 0.98);
        const tree = (x: number, z: number, s: number) => {
          cylinder(ctx, trunkMat, x, 0, z, 0.2 * s, 0.38 * s, 4.6 * s, 9, { name: 'TreeTrunk' });
          const core = sphere(ctx, leafMats[0], x, 6.1 * s, z, 1.8 * s, 'TreeCanopyCore');
          core.scale.set(1.18, 0.92, 1.1);
          for (let i = 0; i < 15; i++) {
            const a = (i / 15) * Math.PI * 2 + rnd() * 0.7;
            const d = (1.15 + rnd() * 1.45) * s;
            const bx = x + Math.cos(a) * d;
            const bz = z + Math.sin(a) * d * 0.82;
            const by = (5.1 + rnd() * 1.9) * s;
            if (i < 5) {
              barBetween3D(
                ctx,
                trunkMat,
                x,
                4.1 * s,
                z,
                bx,
                by - 0.5 * s,
                bz,
                0.15 * s,
                'TreeBranch'
              );
            }
            const blob = sphere(
              ctx,
              leafMats[1 + (i % 3)],
              bx,
              by,
              bz,
              (1.0 + rnd() * 0.65) * s,
              'TreeCanopy'
            );
            blob.scale.set(1.2, 0.8, 1.05);
            blob.rotation.y = a;
          }
          const top = sphere(ctx, leafMats[3], x + 0.3 * s, 7.35 * s, z, 1.25 * s, 'TreeCanopyTop');
          top.scale.set(1.15, 0.82, 1.05);
        };
        tree(px0 + 3.2, D + 8, 1.15);
        tree(px1 - 3.2, D + 14, 1.0);
        tree(px1 - 3.4, pz0 + 4, 1.25);
        tree(px0 + 3.0, pz0 + 6, 0.9);
      }
    });
  }

  // Interior perimeter hedges & entrance planters
  if (!hasLandscape && !hasUserCompound) {
    withGroup(ctx, 'Hedges', () => {
      const hedgeMat = texturedMat(ctx, 'lawn', '#3E5236', 10, 2, 1);
      box(ctx, hedgeMat, px0 + 0.7, 0, pz0 + 1, 1.5, 2.1, pz1 - pz0 - 3, { name: 'HedgeLeft' });
      box(ctx, hedgeMat, px1 - 2.2, 0, pz0 + 1, 1.5, 2.1, pz1 - pz0 - 3, { name: 'HedgeRight' });
      box(ctx, hedgeMat, px0 + 1, 0, pz0 + 0.6, px1 - px0 - 2, 2.3, 1.5, { name: 'HedgeBack' });
      for (let hx = px0 + 3; hx < px1 - 2; hx += 4.2) {
        shrub(ctx, hx, 1.15, pz1 - 2.2, 0.95);
      }
    });

    withGroup(ctx, 'Planters', () => {
      const planterMat = texturedMat(ctx, 'terracotta', '#B55D45', 2, 1.5, 0.9);
      for (const px of [2.2, W - 2.2]) {
        box(ctx, planterMat, px - 1, 0, D + 0.6, 2, 1.4, 1.4, { name: 'PlanterBox' });
        box(ctx, flatMat(ctx, '#3E2E20', 1), px - 0.9, 1.32, D + 0.72, 1.8, 0.14, 1.16, {
          cast: false,
          bevel: false,
          name: 'PlanterSoil',
        });
        shrub(ctx, px, 1.95, D + 1.3, 0.85);
      }
    });
  }
}

// ---------------------------------------------------------------------------
// 5. Complete 4-Side Facade Scene Assembly + Post-Build GPU Instancing
// ---------------------------------------------------------------------------

export interface FourSideSceneParams {
  content: THREE.Group;
  model: ElevationModel;
  elements: readonly FacadeElement[];
  floorColors: Record<number, string>;
  floorFinishes?: Record<number, WallFinish>;
  floorMaterials?: Record<number, FloorMaterialAssignment>;
  parapetStyle: ParapetStyle;
  parapetColors?: ParapetColors;
  cornerSide: 'left' | 'right';
  sideWidthsFeet?: Record<FacadeSide, number>;
  fenestra: boolean;
  plants: boolean;
  instancingEnabled?: boolean;
  onBuildElement: (ctx: BuildCtx, el: FacadeElement, index: number) => void;
}

export interface FourSideSceneResult {
  widthFt: number;
  heightFt: number;
  depthFt: number;
  stats: InstancingStats;
  ledMaterials: THREE.MeshStandardMaterial[];
}

export function buildFourSideFacadeScene(params: FourSideSceneParams): FourSideSceneResult {
  const {
    content,
    model,
    elements,
    floorColors,
    floorFinishes,
    floorMaterials,
    parapetStyle,
    parapetColors,
    cornerSide,
    sideWidthsFeet,
    fenestra,
    plants,
    instancingEnabled = true,
    onBuildElement,
  } = params;

  const W = model.plotWidthInches * IN;
  const H = model.totalHeightInches * IN;
  const D = buildingDepthFt(W, sideWidthsFeet, cornerSide);
  const sharedMats = new Map<string, THREE.Material>();
  const ledMaterials: THREE.MeshStandardMaterial[] = [];

  const frontElements = elements.filter((el) => (el.side ?? 'front') === 'front');
  const frontCtx: BuildCtx = {
    group: content,
    mats: sharedMats,
    ledMaterials,
    depth: D,
    faceZ: computeFaceZ(frontElements, D, model),
    openingIds: computeOpeningIds(frontElements),
    model,
    side: 'front',
    cornerSide,
    elements: frontElements,
    allElements: elements,
    floorColors,
    floorFinishes,
    floorMaterials,
    fenestra,
    plants,
  };

  buildSetting(frontCtx);
  buildMass(frontCtx, computeOpenings(frontElements));
  buildParapet(frontCtx, parapetStyle, parapetColors);

  withGroup(frontCtx, 'Front_Elevation', () => {
    frontElements.forEach((el, i) => onBuildElement(frontCtx, el, i));
  });

  // Left & Right Elevations (proper Y-rotations matching 2D outside-v2 handedness)
  for (const side of ['left', 'right'] as const) {
    const rawSideElements = elements.filter((el) => el.side === side);
    const shiftIn =
      side === 'left' ? leftOffsetFt(W, sideWidthsFeet, cornerSide) * 12 : 0;
    const sideElements =
      shiftIn === 0
        ? rawSideElements
        : rawSideElements.map((el) => ({ ...el, xInches: el.xInches + shiftIn }));

    const sModel = sideModelFor(model, D);
    const sideGroup = new THREE.Group();
    sideGroup.name = side === 'left' ? 'Left_Side_Elevation' : 'Right_Side_Elevation';

    if (side === 'right') {
      // local (x, y, z) -> world (z, y, D - x): x=0 front corner, +z outward (+X)
      sideGroup.rotation.y = Math.PI / 2;
      sideGroup.position.set(0, 0, D);
    } else {
      // local (x, y, z) -> world (W - z, y, x): x=0 rear, x=D front, +z outward (-X)
      sideGroup.rotation.y = -Math.PI / 2;
      sideGroup.position.set(W, 0, 0);
    }
    content.add(sideGroup);

    const sideCtx: BuildCtx = {
      group: sideGroup,
      mats: sharedMats,
      ledMaterials,
      depth: W,
      faceZ: computeFaceZ(sideElements, W),
      openingIds: computeOpeningIds(sideElements),
      model: sModel,
      frontModel: model,
      side,
      cornerSide,
      elements: sideElements,
      allElements: elements,
      floorColors,
      floorFinishes,
      floorMaterials,
      fenestra,
      plants,
    };

    buildSideSkin(sideCtx, computeOpenings(sideElements));
    sideElements.forEach((el, i) => onBuildElement(sideCtx, el, i));
  }

  // Rear Elevation (180° Y-rotation at rear wall z = 0)
  {
    const rearElements = elements.filter((el) => el.side === 'rear');
    const rearGroup = new THREE.Group();
    rearGroup.name = 'Rear_Elevation';
    rearGroup.rotation.y = Math.PI;
    rearGroup.position.set(W, 0, D);
    content.add(rearGroup);

    const rearCtx: BuildCtx = {
      group: rearGroup,
      mats: sharedMats,
      ledMaterials,
      depth: D,
      faceZ: computeFaceZ(rearElements, D),
      openingIds: computeOpeningIds(rearElements),
      model,
      frontModel: model,
      side: 'rear',
      cornerSide,
      elements: rearElements,
      allElements: elements,
      floorColors,
      floorFinishes,
      floorMaterials,
      fenestra,
      plants,
    };

    buildSideSkin(rearCtx, computeOpenings(rearElements));
    rearElements.forEach((el, i) => onBuildElement(rearCtx, el, i));
  }

  // Post-build GPU instancing pass (keeps element groups intact for picking/GLB/SKP)
  let stats: InstancingStats;
  if (instancingEnabled) {
    stats = optimizeRepeatedGeometry(content, SHARED_ENGINE_GEOS);
  } else {
    let count = 0;
    content.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) count += 1;
    });
    stats = {
      enabled: false,
      meshesBefore: count,
      meshesAfter: count,
      instancedGroups: 0,
      instancedInstances: 0,
      mergedGroups: 0,
      mergedMeshes: 0,
      topGroups: [],
    };
  }

  return { widthFt: W, heightFt: H, depthFt: D, stats, ledMaterials };
}
