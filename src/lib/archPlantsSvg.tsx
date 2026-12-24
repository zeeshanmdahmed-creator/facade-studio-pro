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
  trunk: string;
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
      trunk: '#8B919A',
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
      stroke: '#2C3A28', trunk: '#5B4E42', soil: '#453A2E',
      concreteMain: '#E7E1D4', concreteSide: '#CFC7B8', concreteCoping: '#F4EFE3',
    };
  }
  if (mode === 'watercolor-sheet') {
    return {
      backDark: '#7A8471', midOlive: '#96A28A', frontSage: '#B3BEA6', tipLight: '#CDD6C2',
      stroke: '#5C6355', trunk: '#7A6F60', soil: '#7A6F60',
      concreteMain: '#EDE8DC', concreteSide: '#D8D1C0', concreteCoping: '#F7F3E9',
    };
  }
  if (mode === 'warm-marker') {
    return {
      backDark: '#4A5A34', midOlive: '#687A44', frontSage: '#8A9A5C', tipLight: '#B5BE7E',
      stroke: '#333D22', trunk: '#54402C', soil: '#54402C',
      concreteMain: '#EFE3CC', concreteSide: '#D9C6A4', concreteCoping: '#FAF0DA',
    };
  }
  return {
    backDark: '#555F4E',
    midOlive: '#6E7A64',
    frontSage: '#8A967E',
    tipLight: '#A8B29A',
    stroke: '#2F352B',
    trunk: '#5B4E42',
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
// ---------------------------------------------------------------------------
// 7. Hanging Planter with Trailing Desaturated Vine Fronds (Gemini Parts 1-4)
// ---------------------------------------------------------------------------

export function ArchHangingPlanter({
  x, y, width, height, mode = 'hand-rendered',
}: {
  x: number; y: number; width: number; height: number; mode?: RenderFinish2D;
}) {
  const pal = getPlantPalette(mode);
  const tokens = getFinishTokens(mode);
  const troughH = Math.max(4, height * 0.2);
  const strands = Math.max(5, Math.min(11, Math.round(width / 4.2)));
  const seed = Math.round(x * 7 + y * 5);
  return (
    <g data-element-shape="arch-hanging-planter">
      <rect x={x} y={y} width={width} height={troughH}
        fill={mode === 'sketchup-clay' ? '#D5D8DE' : '#3E4247'}
        stroke={tokens.inkProfile} strokeWidth={tokens.swDetail} />
      <ArchOrnamentalGrass cx={x + width / 2} baseY={y + 1} width={width * 0.86}
        height={Math.max(4, troughH * 1.1)} seed={seed} mode={mode} />
      {Array.from({ length: strands }).map((_, i) => {
        const t = strands === 1 ? 0.5 : i / (strands - 1);
        const sx = x + width * (0.1 + t * 0.8);
        const len = Math.max(6, (height - troughH) * (0.48 + hash01(seed + i * 11) * 0.5));
        const sway = (hash01(seed + i * 19) - 0.5) * 4.5;
        const leafSteps = Math.max(3, Math.round(len / 4.5));
        return (
          <g key={`hang-v-${i}`}>
            <path d={`M ${sx.toFixed(1)} ${(y + troughH).toFixed(1)} Q ${(sx + sway).toFixed(1)} ${(y + troughH + len * 0.5).toFixed(1)} ${(sx + sway * 0.6).toFixed(1)} ${(y + troughH + len).toFixed(1)}`}
              fill="none" stroke={pal.backDark} strokeWidth={0.65} />
            {Array.from({ length: leafSteps }).map((__, j) => {
              const f = (j + 0.5) / leafSteps;
              const lx = sx + sway * f;
              const ly = y + troughH + len * f;
              const dir = j % 2 === 0 ? -1 : 1;
              return (
                <path key={`hl-${i}-${j}`}
                  d={`M ${lx.toFixed(1)} ${ly.toFixed(1)} Q ${(lx + dir * 2.4).toFixed(1)} ${(ly + 1.1).toFixed(1)} ${(lx + dir * 3.1).toFixed(1)} ${(ly + 3.2).toFixed(1)} Q ${(lx + dir * 0.8).toFixed(1)} ${(ly + 2.4).toFixed(1)} ${lx.toFixed(1)} ${ly.toFixed(1)} Z`}
                  fill={j % 2 === 0 ? pal.midOlive : pal.frontSage}
                  stroke={pal.stroke} strokeWidth={0.35} />
              );
            })}
          </g>
        );
      })}
    </g>
  );
}

// ---------------------------------------------------------------------------
// 8. Wall-Mounted Architectural Planter Box
// ---------------------------------------------------------------------------

export function ArchWallMountedPlanter({
  x, y, width, height, pxPerInch, boxColor, mode = 'hand-rendered',
}: {
  x: number; y: number; width: number; height: number;
  pxPerInch: number; boxColor?: string; mode?: RenderFinish2D;
}) {
  const tokens = getFinishTokens(mode);
  const bracketH = Math.max(2.5, height * 0.16);
  return (
    <g data-element-shape="arch-wall-mounted-planter">
      {[0.18, 0.82].map((f, idx) => (
        <rect key={`wmp-br-${idx}`} x={x + width * f - 1.2}
          y={y + height - bracketH} width={2.4} height={bracketH}
          fill={tokens.inkDetail} />
      ))}
      <ArchConcretePlanter x={x} y={y} width={width}
        height={Math.max(8, height - bracketH * 0.6)}
        pxPerInch={pxPerInch} boxColor={boxColor} mode={mode} />
    </g>
  );
}

// ---------------------------------------------------------------------------
// 9. Architectural Elevation Tree (Branching Trunk + Micro-Leaf Sprays)
// ---------------------------------------------------------------------------

export function ArchLandscapeTree({
  x, y, width, height, mode = 'hand-rendered',
}: {
  x: number; y: number; width: number; height: number; mode?: RenderFinish2D;
}) {
  const pal = getPlantPalette(mode);
  const tokens = getFinishTokens(mode);
  const cx = x + width / 2;
  const trunkTopY = y + height * 0.54;
  const trunkW = Math.max(2.6, width * 0.085);
  const seed = Math.round(x * 3 + y * 9);
  const clusters = [
    { ox: -0.22, oy: 0.34, w: 0.56, h: 0.34 },
    { ox: 0.22, oy: 0.38, w: 0.54, h: 0.32 },
    { ox: -0.14, oy: 0.2, w: 0.58, h: 0.34 },
    { ox: 0.16, oy: 0.22, w: 0.52, h: 0.3 },
    { ox: 0.0, oy: 0.12, w: 0.56, h: 0.32 },
  ];
  return (
    <g data-element-shape="arch-landscape-tree" pointerEvents="none">
      <polygon
        points={`${cx - trunkW * 0.55},${y + height} ${cx - trunkW * 0.28},${trunkTopY} ${cx + trunkW * 0.28},${trunkTopY} ${cx + trunkW * 0.65},${y + height}`}
        fill={pal.trunk} stroke={tokens.inkProfile} strokeWidth={tokens.swHairline} />
      <path d={`M ${cx} ${trunkTopY + 4} Q ${cx - width * 0.14} ${y + height * 0.42} ${cx - width * 0.22} ${y + height * 0.34}`}
        fill="none" stroke={pal.trunk} strokeWidth={Math.max(1.2, trunkW * 0.36)} strokeLinecap="round" />
      <path d={`M ${cx} ${trunkTopY + 2} Q ${cx + width * 0.14} ${y + height * 0.44} ${cx + width * 0.22} ${y + height * 0.36}`}
        fill="none" stroke={pal.trunk} strokeWidth={Math.max(1.2, trunkW * 0.34)} strokeLinecap="round" />
      {clusters.map((c, idx) => (
        <ArchArchitecturalShrub key={`tr-c-${idx}`}
          cx={cx + c.ox * width} baseY={y + (c.oy + c.h * 0.55) * height}
          width={width * c.w} height={height * c.h}
          seed={seed + idx * 17} mode={mode} />
      ))}
    </g>
  );
}

// ---------------------------------------------------------------------------
// 10. Stone Gate Pillar + Architectural Base Planter
// ---------------------------------------------------------------------------

export function ArchStonePillarPlanter({
  x, y, width, height, pxPerInch, boxColor, mode = 'hand-rendered',
}: {
  x: number; y: number; width: number; height: number;
  pxPerInch: number; boxColor?: string; mode?: RenderFinish2D;
}) {
  const pal = getPlantPalette(mode);
  const tokens = getFinishTokens(mode);
  const capH = Math.max(2.4, height * 0.065);
  const baseH = Math.max(8, height * 0.2);
  const shaftY = y + capH;
  const shaftH = Math.max(6, height - capH - baseH);
  const shaftFill = mode === 'sketchup-clay' ? '#F4F5F7' : boxColor || '#EFE8DB';
  return (
    <g data-element-shape="arch-stone-pillar-planter">
      <rect x={x} y={shaftY} width={width} height={shaftH} fill={shaftFill}
        stroke={tokens.inkProfile} strokeWidth={tokens.swDetail} />
      {mode !== 'sketchup-clay' && (
        <rect x={x + 0.5} y={shaftY + 0.5} width={Math.max(1, width - 1)}
          height={Math.max(1, shaftH - 1)} fill="url(#arch-mat-stone-veneer)"
          fillOpacity={0.72} pointerEvents="none" />
      )}
      <rect x={x - 1.5} y={y} width={width + 3} height={capH}
        fill={pal.concreteCoping} stroke={tokens.inkProfile} strokeWidth={tokens.swDetail} />
      <rect x={x - 1} y={y + height - baseH} width={width + 2} height={baseH}
        fill={pal.concreteMain} stroke={tokens.inkProfile} strokeWidth={tokens.swDetail} />
      {width >= 10 && (
        <ArchOrnamentalGrass cx={x + width / 2} baseY={y + height - baseH + 1}
          width={Math.max(10, width * 1.1)} height={Math.max(6, 8 * pxPerInch)}
          seed={Math.round(x * 5 + y * 3)} mode={mode} />
      )}
    </g>
  );
}

// ---------------------------------------------------------------------------
// 11. Floating Architectural Concrete Entrance Steps (Reference 2 Forecourt)
// ---------------------------------------------------------------------------

export function ArchForegroundEntranceSteps({
  x, y, width, height, stepColor, mode = 'hand-rendered',
}: {
  x: number; y: number; width: number; height: number;
  stepColor?: string; mode?: RenderFinish2D;
}) {
  const pal = getPlantPalette(mode);
  const tokens = getFinishTokens(mode);
  const steps = height >= 26 ? 5 : height >= 16 ? 4 : 3;
  const stepH = height / steps;
  const treadFill = mode === 'sketchup-clay' ? '#FFFFFF' : stepColor || pal.concreteCoping;
  const riserFill = mode === 'sketchup-clay' ? '#E4E7EC' : '#CFC9BD';
  return (
    <g data-element-shape="arch-entrance-steps">
      {Array.from({ length: steps }).map((_, idx) => {
        const expand = (idx / Math.max(1, steps - 1)) * Math.min(6, width * 0.08);
        const sx = x - expand;
        const sw = width + expand * 2;
        const sy = y + idx * stepH;
        const nosingH = Math.max(1.4, stepH * 0.28);
        return (
          <g key={`step-tread-${idx}`}>
            <rect x={sx + 1} y={sy + nosingH} width={Math.max(2, sw - 2)}
              height={Math.max(1, stepH - nosingH)} fill={riserFill}
              stroke={tokens.inkDetail} strokeWidth={tokens.swHairline} />
            <rect x={sx + 1} y={sy + nosingH} width={Math.max(2, sw - 2)}
              height={Math.max(1.2, (stepH - nosingH) * 0.42)}
              fill="url(#arch-ao-top)" fillOpacity={0.62} pointerEvents="none" />
            <rect x={sx} y={sy} width={sw} height={nosingH} fill={treadFill}
              stroke={tokens.inkProfile} strokeWidth={tokens.swDetail} />
            <line x1={sx + 0.8} y1={sy + 0.65} x2={sx + sw - 0.8} y2={sy + 0.65}
              stroke="#FFFFFF" strokeOpacity={0.7} strokeWidth={0.65} />
          </g>
        );
      })}
    </g>
  );
}

// ---------------------------------------------------------------------------
// 12. Stage 10 species sprites — 2D match for the parametric 3D plants
// (neem / palm / bougainvillea / shrub in archPlants3d.ts). Same
// silhouette + palette family, seeded leaf sprays, no green blobs.
// ---------------------------------------------------------------------------

function leafSpray(
  cx: number, cy: number, len: number, angleDeg: number,
  pal: PlantPalette, seed: number, key: string
) {
  const a = (angleDeg * Math.PI) / 180;
  const tipX = cx + Math.sin(a) * len;
  const tipY = cy - Math.cos(a) * len;
  const leaflets = [];
  for (let i = 1; i <= 6; i++) {
    const t = i / 7;
    const bx = cx + (tipX - cx) * t;
    const by = cy + (tipY - cy) * t;
    const ll = len * 0.30 * (1 - Math.abs(t - 0.45) * 0.7);
    for (const dir of [-1, 1]) {
      const la = a + dir * 0.95;
      leaflets.push(
        <ellipse key={`${key}-${i}-${dir}`}
          cx={bx + Math.sin(la) * ll * 0.5} cy={by - Math.cos(la) * ll * 0.5}
          rx={Math.max(1.1, ll * 0.30)} ry={Math.max(0.7, ll * 0.13)}
          transform={`rotate(${(la * 180) / Math.PI - 90} ${bx + Math.sin(la) * ll * 0.5} ${by - Math.cos(la) * ll * 0.5})`}
          fill={i % 3 === 0 ? pal.tipLight : i % 2 ? pal.frontSage : pal.midOlive}
          stroke={pal.stroke} strokeWidth={0.4} opacity={0.92} />
      );
    }
  }
  return (
    <g key={key}>
      <path d={`M ${cx} ${cy} Q ${cx + (tipX - cx) * 0.5} ${cy + (tipY - cy) * 0.55} ${tipX} ${tipY}`}
        fill="none" stroke={pal.backDark} strokeWidth={Math.max(0.7, len * 0.03)} strokeLinecap="round" />
      {leaflets}
    </g>
  );
}

export function ArchNeemTree({
  x, y, width, height, mode = 'hand-rendered',
}: { x: number; y: number; width: number; height: number; mode?: RenderFinish2D }) {
  const pal = getPlantPalette(mode);
  const cx = x + width / 2;
  const trunkTop = y + height * 0.52;
  const trunkW = Math.max(2.4, width * 0.055);
  const seed = Math.round(x * 3 + y * 7);
  const limbs = [-0.34, -0.18, 0, 0.18, 0.34];
  const sprays = [];
  for (let i = 0; i < 26; i++) {
    const t = hash01(seed + i * 13);
    const sx = cx + (t - 0.5) * width * 0.86;
    const sy = y + height * (0.06 + hash01(seed + i * 29) * 0.40);
    sprays.push(leafSpray(sx, sy + height * 0.10, height * (0.13 + hash01(seed + i * 7) * 0.07),
      (t - 0.5) * 130, pal, seed + i, `neem-${i}`));
  }
  return (
    <g data-element-shape="arch-neem-tree" pointerEvents="none">
      <polygon
        points={`${cx - trunkW * 0.7},${y + height} ${cx - trunkW * 0.3},${trunkTop} ${cx + trunkW * 0.3},${trunkTop} ${cx + trunkW * 0.75},${y + height}`}
        fill={pal.trunk} stroke={pal.stroke} strokeWidth={0.7} />
      {limbs.map((o, i) => (
        <path key={`limb-${i}`}
          d={`M ${cx} ${trunkTop + height * 0.04} Q ${cx + o * width * 0.6} ${y + height * 0.40} ${cx + o * width} ${y + height * (0.30 - Math.abs(o) * 0.25)}`}
          fill="none" stroke={pal.trunk} strokeWidth={Math.max(1.1, trunkW * (0.42 - Math.abs(o) * 0.4))} strokeLinecap="round" />
      ))}
      {sprays}
    </g>
  );
}

export function ArchPalmTree({
  x, y, width, height, mode = 'hand-rendered',
}: { x: number; y: number; width: number; height: number; mode?: RenderFinish2D }) {
  const pal = getPlantPalette(mode);
  const baseX = x + width / 2;
  const crownX = baseX + width * 0.10;
  const crownY = y + height * 0.20;
  const trunkW = Math.max(2.2, width * 0.045);
  const seed = Math.round(x * 5 + y * 3);
  const fronds = [];
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const ang = -78 + t * 156 + (hash01(seed + i * 17) - 0.5) * 10;
    const len = width * (0.42 + hash01(seed + i * 23) * 0.12);
    const a = (ang * Math.PI) / 180;
    const tipX = crownX + Math.sin(a) * len;
    const tipY = crownY - Math.cos(a) * len * 0.62 + len * 0.30;
    const leaflets = [];
    for (let j = 1; j <= 9; j++) {
      const tt = j / 10;
      const bx = crownX + (tipX - crownX) * tt;
      const by = crownY + (tipY - crownY) * tt - Math.sin(tt * Math.PI) * len * 0.16;
      const ll = len * 0.20 * Math.sin(Math.min(1, tt * 1.3) * Math.PI * 0.75);
      for (const dir of [-1, 1]) {
        leaflets.push(
          <path key={`pf-${i}-${j}-${dir}`}
            d={`M ${bx} ${by} q ${dir * ll * 0.4} ${ll * 0.35} ${dir * ll * 0.55} ${ll * 0.95}`}
            fill="none" stroke={j % 2 ? pal.midOlive : pal.frontSage}
            strokeWidth={Math.max(0.8, width * 0.012)} strokeLinecap="round" />
        );
      }
    }
    fronds.push(
      <g key={`frond-${i}`}>
        <path d={`M ${crownX} ${crownY} Q ${crownX + (tipX - crownX) * 0.55} ${crownY - len * 0.34} ${tipX} ${tipY}`}
          fill="none" stroke={pal.backDark} strokeWidth={Math.max(1, width * 0.016)} strokeLinecap="round" />
        {leaflets}
      </g>
    );
  }
  return (
    <g data-element-shape="arch-palm-tree" pointerEvents="none">
      <path d={`M ${baseX - trunkW * 0.6} ${y + height} Q ${baseX} ${y + height * 0.55} ${crownX - trunkW * 0.35} ${crownY}
               L ${crownX + trunkW * 0.35} ${crownY} Q ${baseX + trunkW * 0.7} ${y + height * 0.55} ${baseX + trunkW * 0.65} ${y + height} Z`}
        fill={pal.trunk} stroke={pal.stroke} strokeWidth={0.7} />
      {Array.from({ length: 7 }).map((_, i) => {
        const t = (i + 1) / 8;
        const ry = y + height - t * height * 0.78;
        const rx = baseX + (crownX - baseX) * t * t;
        return <path key={`ring-${i}`} d={`M ${rx - trunkW * 0.55} ${ry} q ${trunkW * 0.55} ${trunkW * 0.4} ${trunkW * 1.1} 0`}
          fill="none" stroke={pal.stroke} strokeWidth={0.6} opacity={0.55} />;
      })}
      {fronds}
      {[0, 1, 2, 3].map((i) => (
        <circle key={`nut-${i}`} cx={crownX + (i - 1.5) * trunkW * 0.85} cy={crownY + trunkW * 0.9}
          r={Math.max(1.6, trunkW * 0.52)} fill={mode === 'sketchup-clay' ? pal.midOlive : '#6B7A3A'}
          stroke={pal.stroke} strokeWidth={0.5} />
      ))}
    </g>
  );
}

export function ArchBougainvillea({
  x, y, width, height, mode = 'hand-rendered',
}: { x: number; y: number; width: number; height: number; mode?: RenderFinish2D }) {
  const pal = getPlantPalette(mode);
  const seed = Math.round(x * 7 + y * 11);
  const clay = mode === 'sketchup-clay';
  const pinks = clay ? [pal.midOlive, pal.frontSage, pal.tipLight] : ['#C2185B', '#D81B74', '#E0408A', '#AD1457'];
  const strands = Math.max(4, Math.round(width / 14));
  const items = [];
  for (let i = 0; i < strands; i++) {
    const sx = x + ((i + 0.5) / strands) * width;
    items.push(
      <path key={`stem-${i}`}
        d={`M ${sx} ${y + height} q ${(hash01(seed + i) - 0.5) * width * 0.16} ${-height * 0.5} ${(hash01(seed + i * 3) - 0.5) * width * 0.2} ${-height * (0.82 + hash01(seed + i * 5) * 0.16)}`}
        fill="none" stroke={pal.backDark} strokeWidth={Math.max(0.8, width * 0.014)} strokeLinecap="round" />
    );
  }
  for (let i = 0; i < 90; i++) {
    const cx = x + hash01(seed + i * 13) * width;
    const cy = y + Math.pow(hash01(seed + i * 29), 0.8) * height * 0.92;
    const r = Math.max(1.4, width * (0.022 + hash01(seed + i * 7) * 0.026));
    if (i % 5 < 2) {
      items.push(<ellipse key={`bl-${i}`} cx={cx} cy={cy} rx={r * 1.6} ry={r}
        transform={`rotate(${hash01(seed + i) * 160} ${cx} ${cy})`}
        fill={i % 2 ? pal.midOlive : pal.frontSage} stroke={pal.stroke} strokeWidth={0.35} />);
    } else {
      items.push(<circle key={`bb-${i}`} cx={cx} cy={cy} r={r}
        fill={pinks[i % pinks.length]} stroke={pal.stroke} strokeWidth={0.35} opacity={0.94} />);
    }
  }
  return <g data-element-shape="arch-bougainvillea" pointerEvents="none">{items}</g>;
}

export function ArchShrubPlant({
  x, y, width, height, mode = 'hand-rendered',
}: { x: number; y: number; width: number; height: number; mode?: RenderFinish2D }) {
  const pal = getPlantPalette(mode);
  const seed = Math.round(x * 9 + y * 5);
  const cx = x + width / 2;
  const baseY = y + height;
  const items = [
    <ellipse key="core" cx={cx} cy={y + height * 0.58} rx={width * 0.40} ry={height * 0.38}
      fill={pal.backDark} stroke={pal.stroke} strokeWidth={0.6} />,
  ];
  for (let i = 0; i < 64; i++) {
    const a = hash01(seed + i * 13) * Math.PI * 2;
    const d = Math.sqrt(hash01(seed + i * 29));
    const lx = cx + Math.cos(a) * d * width * 0.46;
    const ly = y + height * 0.56 + Math.sin(a) * d * height * 0.42;
    const r = Math.max(1.3, width * (0.03 + hash01(seed + i * 7) * 0.035));
    items.push(<ellipse key={`sl-${i}`} cx={lx} cy={ly} rx={r * 1.7} ry={r}
      transform={`rotate(${hash01(seed + i) * 170} ${lx} ${ly})`}
      fill={ly < y + height * 0.4 ? pal.tipLight : i % 2 ? pal.frontSage : pal.midOlive}
      stroke={pal.stroke} strokeWidth={0.35} opacity={0.95} />);
  }
  items.push(<path key="soil" d={`M ${cx - width * 0.34} ${baseY} q ${width * 0.34} ${-height * 0.07} ${width * 0.68} 0 Z`}
    fill={pal.soil} stroke={pal.stroke} strokeWidth={0.5} />);
  return <g data-element-shape="arch-shrub-plant" pointerEvents="none">{items}</g>;
}
