/**
 * Procedural Architectural Botanical Renderer (Zero Cartoon Circles/Blobs)
 *
 * Replaces flat green ovals with back-to-front sorted tapered Bézier agave
 * rosettes, arching fountain-grass clusters, layered botanical shrubs, and
 * architectural concrete planters in desaturated olive-sage & warm graphite
 * (auto-switching to crisp monochrome grey in SketchUp Clay mode).
 */

import { RenderFinish2D, getFinishTokens } from './archDepthEngine';

interface PlantPalette {
  backDark: string;
  midOlive: string;
  frontSage: string;
  tipLight: string;
  stroke: string;
  soil: string;
  concreteMain: string;
  concreteSide: string;
  concreteCoping: string;
}

function getPlantPalette(mode: RenderFinish2D): PlantPalette {
  if (mode === 'sketchup-clay') {
    return {
      backDark: '#9CA2AB',
      midOlive: '#B8BDC5',
      frontSage: '#D2D6DC',
      tipLight: '#E7E9ED',
      stroke: '#4A4F57',
      soil: '#7F858F',
      concreteMain: '#F2F3F5',
      concreteSide: '#D5D8DE',
      concreteCoping: '#FFFFFF',
    };
  }
  // Desaturated architectural botanical palette (Reference 2 & 3)
  if (mode === 'photoreal-daylight') {
    return {
      backDark: '#3E5238', midOlive: '#5C7350', frontSage: '#7E9470', tipLight: '#A9BE97',
      stroke: '#2C3A28', soil: '#453A2E',
      concreteMain: '#E7E1D4', concreteSide: '#CFC7B8', concreteCoping: '#F4EFE3',
    };
  }
  if (mode === 'watercolor-sheet') {
    return {
      backDark: '#7A8471', midOlive: '#96A28A', frontSage: '#B3BEA6', tipLight: '#CDD6C2',
      stroke: '#5C6355', soil: '#7A6F60',
      concreteMain: '#EDE8DC', concreteSide: '#D8D1C0', concreteCoping: '#F7F3E9',
    };
  }
  if (mode === 'warm-marker') {
    return {
      backDark: '#4A5A34', midOlive: '#687A44', frontSage: '#8A9A5C', tipLight: '#B5BE7E',
      stroke: '#333D22', soil: '#54402C',
      concreteMain: '#EFE3CC', concreteSide: '#D9C6A4', concreteCoping: '#FAF0DA',
    };
  }
  return {
    backDark: '#555F4E',
    midOlive: '#6E7A64',
    frontSage: '#8A967E',
    tipLight: '#A8B29A',
    stroke: '#2F352B',
    soil: '#4B443B',
    concreteMain: '#E4DFD5',
    concreteSide: '#C9C3B7',
    concreteCoping: '#F1EDE4',
  };
}

/** Simple deterministic pseudo-random generator (0..1) to prevent render jitter */
function hash01(seed: number): number {
  const v = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return v - Math.floor(v);
}

// ---------------------------------------------------------------------------
// 1. Sculpted Architectural Agave / Yucca Rosette (Reference 2 foreground)
// ---------------------------------------------------------------------------

export function ArchAgaveRosette({
  cx,
  baseY,
  width,
  height,
  seed = 1,
  mode = 'hand-rendered',
}: {
  cx: number;
  baseY: number;
  width: number;
  height: number;
  seed?: number;
  mode?: RenderFinish2D;
}) {
  const pal = getPlantPalette(mode);
  const bladeCount = width >= 34 ? 15 : width >= 20 ? 11 : 9;
  const blades: Array<{
    angleDeg: number;
    lenScale: number;
    thickness: number;
    curve: number;
    layer: 0 | 1 | 2;
  }> = [];

  for (let i = 0; i < bladeCount; i++) {
    const t = i / (bladeCount - 1);
    const spread = (t - 0.5) * 144; // -72° to +72°
    const jitter = (hash01(seed * 31 + i) - 0.5) * 9;
    const centerBias = 1 - Math.abs(t - 0.5) * 0.52;
    const layer: 0 | 1 | 2 = i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : 2;
    blades.push({
      angleDeg: spread + jitter,
      lenScale: (0.64 + 0.36 * centerBias) * (0.86 + hash01(seed * 17 + i) * 0.22),
      thickness: Math.max(1.8, Math.min(5.2, width * 0.082 * (layer === 2 ? 0.85 : 1))),
      curve: (spread >= 0 ? 1 : -1) * (0.14 + hash01(seed * 43 + i) * 0.16),
      layer,
    });
  }

  // Paint back-to-front so foreground sunlit blades cleanly overlap shadow blades
  blades.sort((a, b) => a.layer - b.layer);

  return (
    <g pointerEvents="none">
      {/* Dark shaded rosette core */}
      <ellipse
        cx={cx}
        cy={baseY - height * 0.06}
        rx={width * 0.24}
        ry={Math.max(1.5, height * 0.09)}
        fill={pal.soil}
        fillOpacity={0.55}
      />
      {blades.map((b, idx) => {
        const rad = ((b.angleDeg - 90) * Math.PI) / 180;
        const len = Math.max(4, height * b.lenScale);
        const tipX = cx + Math.cos(rad) * len;
        const tipY = baseY + Math.sin(rad) * len;
        const nx = -Math.sin(rad);
        const ny = Math.cos(rad);
        const midX = cx + Math.cos(rad) * len * 0.54 + nx * len * b.curve;
        const midY = baseY + Math.sin(rad) * len * 0.54 + ny * len * b.curve;

        const baseHalf = b.thickness * 0.62;
        const midHalf = b.thickness * 0.42;

        const bxL = cx - nx * baseHalf;
        const byL = baseY - ny * baseHalf;
        const bxR = cx + nx * baseHalf;
        const byR = baseY + ny * baseHalf;
        const mxL = midX - nx * midHalf;
        const myL = midY - ny * midHalf;
        const mxR = midX + nx * midHalf;
        const myR = midY + ny * midHalf;

        const fill =
          b.layer === 0
            ? pal.backDark
            : b.layer === 1
              ? pal.midOlive
              : b.angleDeg < 0
                ? pal.tipLight
                : pal.frontSage;

        return (
          <g key={`agv-${seed}-${idx}`}>
            <path
              d={`M ${bxL.toFixed(1)} ${byL.toFixed(1)} Q ${mxL.toFixed(1)} ${myL.toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)} Q ${mxR.toFixed(1)} ${myR.toFixed(1)} ${bxR.toFixed(1)} ${byR.toFixed(1)} Z`}
              fill={fill}
              stroke={pal.stroke}
              strokeWidth={0.58}
              strokeLinejoin="round"
            />
            {b.layer >= 1 && len >= 12 && (
              <path
                d={`M ${cx.toFixed(1)} ${baseY.toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)}`}
                fill="none"
                stroke={b.layer === 2 ? '#EEF2E6' : pal.stroke}
                strokeOpacity={b.layer === 2 ? 0.34 : 0.25}
                strokeWidth={0.45}
              />
            )}
          </g>
        );
      })}
    </g>
  );
}

// ---------------------------------------------------------------------------
// 2. Arching Ornamental Fountain Grass Cluster (Reference 2 Balconies & Ledges)
// ---------------------------------------------------------------------------

export function ArchOrnamentalGrass({
  cx,
  baseY,
  width,
  height,
  seed = 3,
  mode = 'hand-rendered',
}: {
  cx: number;
  baseY: number;
  width: number;
  height: number;
  seed?: number;
  mode?: RenderFinish2D;
}) {
  const pal = getPlantPalette(mode);
  const count = Math.max(9, Math.min(18, Math.round(width * 0.45)));

  return (
    <g pointerEvents="none">
      {Array.from({ length: count }).map((_, i) => {
        const t = count === 1 ? 0.5 : i / (count - 1);
        const offsetX = (t - 0.5) * width * 0.42;
        const dir = t < 0.5 ? -1 : 1;
        const arch = (0.28 + Math.abs(t - 0.5) * 1.15) * width * 0.52 * dir;
        const h = height * (0.58 + 0.42 * Math.sin(t * Math.PI) + (hash01(seed * 19 + i) - 0.5) * 0.16);
        const sx = cx + offsetX;
        const tx = sx + arch;
        const ty = baseY - Math.max(3, h);
        const cpx = sx + arch * 0.38;
        const cpy = baseY - h * 0.78;
        const fill =
          i % 3 === 0 ? pal.backDark : i % 3 === 1 ? pal.midOlive : pal.frontSage;

        return (
          <path
            key={`gr-${seed}-${i}`}
            d={`M ${(sx - 0.8).toFixed(1)} ${baseY.toFixed(1)} Q ${cpx.toFixed(1)} ${cpy.toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)} Q ${(cpx + 1.1).toFixed(1)} ${(cpy + 1.2).toFixed(1)} ${(sx + 0.9).toFixed(1)} ${baseY.toFixed(1)} Z`}
            fill={fill}
            stroke={pal.stroke}
            strokeOpacity={0.62}
            strokeWidth={0.42}
          />
        );
      })}
    </g>
  );
}

// ---------------------------------------------------------------------------
// 3. Textured Botanical Shrub Cluster (Micro-Leaf Silhouette, Never a Blob)
// ---------------------------------------------------------------------------

export function ArchArchitecturalShrub({
  cx,
  baseY,
  width,
  height,
  seed = 7,
  mode = 'hand-rendered',
}: {
  cx: number;
  baseY: number;
  width: number;
  height: number;
  seed?: number;
  mode?: RenderFinish2D;
}) {
  const pal = getPlantPalette(mode);
  const sprays = Math.max(10, Math.min(20, Math.round((width + height) * 0.32)));

  return (
    <g pointerEvents="none">
      {Array.from({ length: sprays }).map((_, i) => {
        const ang = -Math.PI + ((i + 0.5) / sprays) * Math.PI;
        const rFrac = 0.52 + hash01(seed * 23 + i) * 0.46;
        const lx = cx + Math.cos(ang) * (width * 0.46) * rFrac;
        const ly = baseY - height * 0.18 + Math.sin(ang) * (height * 0.76) * rFrac;
        const leafLen = Math.max(3.2, Math.min(8.5, width * 0.14));
        const leafAng = ang + (hash01(seed * 41 + i) - 0.5) * 0.5;
        const tipX = lx + Math.cos(leafAng) * leafLen;
        const tipY = ly + Math.sin(leafAng) * leafLen;
        const perpX = -Math.sin(leafAng) * leafLen * 0.28;
        const perpY = Math.cos(leafAng) * leafLen * 0.28;
        const midX = (lx + tipX) / 2;
        const midY = (ly + tipY) / 2;
        const fill =
          Math.cos(ang) < -0.15
            ? pal.tipLight
            : i % 3 === 0
              ? pal.backDark
              : i % 3 === 1
                ? pal.midOlive
                : pal.frontSage;

        return (
          <path
            key={`sh-${seed}-${i}`}
            d={`M ${lx.toFixed(1)} ${ly.toFixed(1)} Q ${(midX + perpX).toFixed(1)} ${(midY + perpY).toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)} Q ${(midX - perpX).toFixed(1)} ${(midY - perpY).toFixed(1)} ${lx.toFixed(1)} ${ly.toFixed(1)} Z`}
            fill={fill}
            stroke={pal.stroke}
            strokeOpacity={0.58}
            strokeWidth={0.45}
          />
        );
      })}
    </g>
  );
}

// ---------------------------------------------------------------------------
// 4. Architectural Concrete Planter Trough + Layered Desaturated Plants
// ---------------------------------------------------------------------------

export function ArchConcretePlanter({
  x,
  y,
  width,
  height,
  pxPerInch,
  boxColor,
  mode = 'hand-rendered',
  isThumbnail = false,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  pxPerInch: number;
  boxColor?: string;
  mode?: RenderFinish2D;
  isThumbnail?: boolean;
}) {
  const pal = getPlantPalette(mode);
  const tokens = getFinishTokens(mode);

  const boxH = Math.max(isThumbnail ? 6.5 : 10, height * 0.52);
  const boxY = y + height - boxH;
  const rimH = Math.min(Math.max(isThumbnail ? 1.6 : 2.6, 2.2 * pxPerInch), boxH * 0.24);
  const foliageH = Math.max(5, boxY - y + rimH * 0.6);
  const bodyFill = mode === 'sketchup-clay' ? pal.concreteMain : (boxColor || pal.concreteMain);

  const clusterCount = isThumbnail
    ? 2
    : Math.max(2, Math.min(5, Math.round(width / Math.max(22, 24 * pxPerInch))));
  const seedBase = 17 + Math.round(width) % 23; // stable while dragging

  return (
    <g data-element-shape="arch-concrete-planter">
      {/* Layered desaturated agave + grass + shrub composition */}
      {Array.from({ length: clusterCount }).map((_, idx) => {
        const frac = (idx + 0.5) / clusterCount;
        const cx = x + width * (0.1 + frac * 0.8) + (hash01(seedBase + idx * 3) - 0.5) * 4;
        const clusterW =
          Math.max(12, (width * 0.92) / clusterCount) *
          (0.86 + hash01(seedBase + idx * 7) * 0.3);
        const hScale =
          (0.72 + 0.3 * Math.sin(frac * Math.PI)) *
          (0.85 + hash01(seedBase + idx * 11) * 0.34);
        const plantH = foliageH * hScale;

        if (idx % 2 === 0) {
          return (
            <ArchAgaveRosette
              key={`pl-agv-${idx}`}
              cx={cx}
              baseY={boxY + 1}
              width={clusterW * 1.1}
              height={plantH}
              seed={seedBase + idx * 5}
              mode={mode}
            />
          );
        }
        return (
          <g key={`pl-mix-${idx}`}>
            <ArchArchitecturalShrub
              cx={cx}
              baseY={boxY + 1}
              width={clusterW * 0.95}
              height={plantH * 0.68}
              seed={seedBase + idx * 9}
              mode={mode}
            />
            <ArchOrnamentalGrass
              cx={cx}
              baseY={boxY + 1}
              width={clusterW * 0.9}
              height={plantH * 0.92}
              seed={seedBase + idx * 11}
              mode={mode}
            />
          </g>
        );
      })}

      {/* Soil strip the foliage actually grows from */}
      <rect
        x={x + 2}
        y={boxY + rimH * 0.55}
        width={Math.max(2, width - 4)}
        height={Math.max(1.6, rimH * 0.7)}
        fill={pal.soil}
        fillOpacity={0.85}
      />
      {/* Ground contact shadow */}
      <ellipse
        cx={x + width / 2 + width * 0.03}
        cy={y + height + 1.2}
        rx={width * 0.52}
        ry={Math.max(1.4, height * 0.045)}
        fill={tokens.shadowUmbra}
        fillOpacity={0.20}
        pointerEvents="none"
      />
      {/* Architectural cast-concrete planter body */}
      <rect
        x={x + 1}
        y={boxY + rimH}
        width={Math.max(2, width - 2)}
        height={Math.max(2, boxH - rimH)}
        fill={bodyFill}
        stroke={tokens.inkProfile}
        strokeWidth={tokens.swDetail}
      />
      {/* Subtle architectural concrete surface texture */}
      {mode !== 'sketchup-clay' && (
        <rect
          x={x + 1.4}
          y={boxY + rimH + 0.4}
          width={Math.max(1, width - 2.8)}
          height={Math.max(1, boxH - rimH - 0.8)}
          fill="url(#arch-mat-concrete)"
          pointerEvents="none"
        />
      )}
      {/* Right-side shading & coping undercut ambient occlusion */}
      <rect
        x={x + width * 0.72}
        y={boxY + rimH}
        width={Math.max(1, width * 0.28 - 1)}
        height={Math.max(2, boxH - rimH)}
        fill={tokens.shadowUmbra}
        fillOpacity={0.14}
        pointerEvents="none"
      />
      <rect
        x={x + 1.2}
        y={boxY + rimH}
        width={Math.max(1, width - 2.4)}
        height={Math.max(1.8, boxH * 0.18)}
        fill="url(#arch-ao-top)"
        fillOpacity={0.48}
        pointerEvents="none"
      />

      {/* Crisp overhanging concrete coping lip */}
      <rect
        x={x}
        y={boxY}
        width={width}
        height={rimH}
        fill={pal.concreteCoping}
        stroke={tokens.inkProfile}
        strokeWidth={tokens.swDetail}
      />
      <line
        x1={x + 0.8}
        y1={boxY + 0.8}
        x2={x + width - 0.8}
        y2={boxY + 0.8}
        stroke="#FFFFFF"
        strokeOpacity={0.65}
        strokeWidth={0.75}
      />
    </g>
  );
}

// ---------------------------------------------------------------------------
// 5. Tapered Architectural Potted Plant (Reference 2 & 3 Entry / Balcony Pots)
// ---------------------------------------------------------------------------

export function ArchPottedPlant({
  x,
  y,
  width,
  height,
  mode = 'hand-rendered',
  isThumbnail = false,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  mode?: RenderFinish2D;
  isThumbnail?: boolean;
}) {
  const pal = getPlantPalette(mode);
  const tokens = getFinishTokens(mode);
  const potH = Math.max(isThumbnail ? 4 : 6.5, height * 0.34);
  const potY = y + height - potH;
  const cx = x + width / 2;
  const potTopW = width * 0.56;
  const potBotW = width * 0.42;
  const seed = 29 + Math.round(width) % 19; // stable while dragging

  return (
    <g data-element-shape="arch-potted-plant">
      <ArchAgaveRosette
        cx={cx}
        baseY={potY + 1.2}
        width={width * 0.96}
        height={Math.max(5, potY - y + 2)}
        seed={seed}
        mode={mode}
      />
      <ellipse
        cx={cx + width * 0.04}
        cy={y + height + 1}
        rx={potTopW * 0.62}
        ry={Math.max(1.2, height * 0.04)}
        fill={tokens.shadowUmbra}
        fillOpacity={0.20}
        pointerEvents="none"
      />
      {/* Tapered architectural ceramic/concrete pot */}
      <polygon
        points={`${cx - potTopW / 2},${potY} ${cx + potTopW / 2},${potY} ${cx + potBotW / 2},${y + height} ${cx - potBotW / 2},${y + height}`}
        fill={pal.concreteMain}
        stroke={tokens.inkProfile}
        strokeWidth={tokens.swDetail}
      />
      <polygon
        points={`${cx + potTopW * 0.1},${potY} ${cx + potTopW / 2},${potY} ${cx + potBotW / 2},${y + height} ${cx + potBotW * 0.1},${y + height}`}
        fill={tokens.shadowUmbra}
        fillOpacity={0.18}
      />
      <rect
        x={cx - potTopW / 2 - 1}
        y={potY}
        width={potTopW + 2}
        height={Math.max(1.6, potH * 0.22)}
        fill={pal.concreteCoping}
        stroke={tokens.inkProfile}
        strokeWidth={tokens.swHairline}
      />
    </g>
  );
}

// ---------------------------------------------------------------------------
// 6. Subtle Balcony / Terrace Railing Foliage Strip (Behind Glass Balustrades)
// ---------------------------------------------------------------------------

export function ArchBalconyPlanterFoliage({
  x,
  baseY,
  width,
  maxHeight,
  mode = 'hand-rendered',
}: {
  x: number;
  baseY: number;
  width: number;
  maxHeight: number;
  mode?: RenderFinish2D;
}) {
  const clusters = Math.max(2, Math.min(5, Math.round(width / 36)));
  const seed = 41 + Math.round(width) % 17; // stable while dragging

  return (
    <g pointerEvents="none" opacity={0.92}>
      {Array.from({ length: clusters }).map((_, idx) => {
        const t = (idx + 0.5) / clusters;
        const cx = x + width * (0.08 + t * 0.84) + (hash01(seed + idx * 3) - 0.5) * 7;
        const w = Math.min(38, (width / clusters) * 0.78) * (0.82 + hash01(seed + idx * 7) * 0.42);
        const h = maxHeight * (idx % 2 === 0 ? 0.95 : 0.72) * (0.8 + hash01(seed + idx * 11) * 0.45);
        return idx % 3 === 2 ? (
          <ArchArchitecturalShrub
            key={`bal-sh-${idx}`}
            cx={cx}
            baseY={baseY}
            width={w}
            height={h * 0.78}
            seed={seed + idx * 17}
            mode={mode}
          />
        ) : idx % 2 === 0 ? (
          <ArchOrnamentalGrass
            key={`bal-pl-${idx}`}
            cx={cx}
            baseY={baseY}
            width={w}
            height={h}
            seed={seed + idx * 7}
            mode={mode}
          />
        ) : (
          <ArchAgaveRosette
            key={`bal-ag-${idx}`}
            cx={cx}
            baseY={baseY}
            width={w * 0.95}
            height={h * 0.88}
            seed={seed + idx * 13}
            mode={mode}
          />
        );
      })}
    </g>
  );
}