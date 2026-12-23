/**
 * Procedural Architectural SVG Material Library & 2.5D Shadow/AO Compositor
 *
 * Delivers both Reference 1 (SketchUp Clay / Crisp Sun) and Reference 2
 * (Hand-Rendered Contemporary Facade with irregular stone veneer, warm teak
 * planks, brushed charcoal ACP, architectural concrete, glass curtains,
 * soft graphite pencil shading, recessed soffit LEDs, and optional labels/title block)
 * using 100% deterministic vector SVG <defs> (no browser-dependent <filter> IDs).
 */

import {
  ArchMaterialPatternId,
  ArchSunSettings,
  RenderFinish2D,
  computeArchDepthGeometry,
  getFinishTokens,
  getLampFixtureProfile,
  getLightingTokens,
  isSlatShadowKind,
  isVanishingCavityKind,
  quadPoints,
  resolveArchMaterialPattern,
} from './archDepthEngine';
import { getArch2dTextures } from './arch2dTextures';

// ---------------------------------------------------------------------------
// 1. Centralized SVG <defs> Material & Shading Library
// ---------------------------------------------------------------------------

interface ArchMaterialDefsProps {
  pxPerInch: number;
  originX: number;
  originY: number;
  mode: RenderFinish2D;
}

/**
 * Mount once inside ElevationCanvas <defs>. Pattern tiles lock to building
 * origin (originX, originY) and scale naturally with pxPerInch so stone courses
 * and teak planks remain architecturally proportioned at every plot size.
 */
export function ArchMaterialDefs({
  pxPerInch,
  originX,
  originY,
  mode,
}: ArchMaterialDefsProps) {
  const s = Math.max(0.55, Math.min(1.65, pxPerInch / 2.6));
  const isClay = mode === 'sketchup-clay';
  const tokens = getFinishTokens(mode);
  // Phase-1 baked canvas textures (cached once per session). Clay stays pure
  // vector monochrome; SSR/offscreen without document falls back to the
  // vector patterns below because hrefs come back empty.
  const tex = isClay ? null : getArch2dTextures();
  const baked = (href: string | undefined, w: number, h: number) =>
    href ? (
      <image
        href={href}
        x={0}
        y={0}
        width={w}
        height={h}
        preserveAspectRatio="none"
        opacity={tokens.textureStrength}
      />
    ) : null;

  // Irregular multi-course ashlar stone veneer layout (7 varying row heights, total 112 units)
  const stoneCourses: Array<{
    y: number;
    h: number;
    blocks: Array<{ x: number; w: number; fill: string; cleft?: boolean }>;
  }> = [
    {
      y: 0,
      h: 13,
      blocks: [
        { x: 0, w: 46, fill: '#D5D1C8', cleft: true },
        { x: 46, w: 30, fill: '#BEB9AE' },
        { x: 76, w: 64, fill: '#DDD9D0', cleft: true },
      ],
    },
    {
      y: 13,
      h: 18,
      blocks: [
        { x: 0, w: 26, fill: '#C8C2B8' },
        { x: 26, w: 58, fill: '#E3DFD7', cleft: true },
        { x: 84, w: 34, fill: '#B4AEA3' },
        { x: 118, w: 22, fill: '#D2CDC3' },
      ],
    },
    {
      y: 31,
      h: 12,
      blocks: [
        { x: 0, w: 54, fill: '#BCB6AB', cleft: true },
        { x: 54, w: 44, fill: '#DBD7CE' },
        { x: 98, w: 42, fill: '#C7C1B6' },
      ],
    },
    {
      y: 43,
      h: 20,
      blocks: [
        { x: 0, w: 36, fill: '#E1DDD5', cleft: true },
        { x: 36, w: 48, fill: '#C6C0B5' },
        { x: 84, w: 56, fill: '#D8D3C9', cleft: true },
      ],
    },
    {
      y: 63,
      h: 14,
      blocks: [
        { x: 0, w: 20, fill: '#B7B1A6' },
        { x: 20, w: 52, fill: '#D4CFC5', cleft: true },
        { x: 72, w: 38, fill: '#E2DED6' },
        { x: 110, w: 30, fill: '#C0BAB0' },
      ],
    },
    {
      y: 77,
      h: 19,
      blocks: [
        { x: 0, w: 62, fill: '#CCC6BC', cleft: true },
        { x: 62, w: 32, fill: '#B2ACA1' },
        { x: 94, w: 46, fill: '#DFDBD2', cleft: true },
      ],
    },
    {
      y: 96,
      h: 16,
      blocks: [
        { x: 0, w: 38, fill: '#DCD8CF' },
        { x: 38, w: 60, fill: '#C3BDB2', cleft: true },
        { x: 98, w: 42, fill: '#D5D0C6' },
      ],
    },
  ];

  // Warm teak horizontal planks (8 planks, total height 64 units)
  const teakPlanks = [
    { y: 0, h: 8, fill: '#AE7F56', joint: 42, grainY: 3.2 },
    { y: 8, h: 8, fill: '#9E7049', joint: 118, grainY: 4.6 },
    { y: 16, h: 8, fill: '#B78A61', joint: 76, grainY: 2.9 },
    { y: 24, h: 8, fill: '#966843', joint: 24, grainY: 5.1 },
    { y: 32, h: 8, fill: '#AC7D55', joint: 132, grainY: 3.7 },
    { y: 40, h: 8, fill: '#A2734C', joint: 62, grainY: 4.4 },
    { y: 48, h: 8, fill: '#B2845C', joint: 98, grainY: 3.1 },
    { y: 56, h: 8, fill: '#92643F', joint: 14, grainY: 4.8 },
  ];

  return (
    <>
      {/* 1. Irregular Hand-Selected Stone Veneer Pattern (Reference 2) */}
      <pattern
        id="arch-mat-stone-veneer"
        width={140}
        height={112}
        patternUnits="userSpaceOnUse"
        patternTransform={`translate(${originX.toFixed(1)}, ${originY.toFixed(1)}) scale(${s.toFixed(3)})`}
      >
        {/* Deep mortar bed */}
        <rect width={140} height={112} fill="#6C665D" />
        {stoneCourses.map((course, ci) =>
          course.blocks.map((blk, bi) => (
            <g key={`st-${ci}-${bi}`}>
              <rect
                x={blk.x + 0.7}
                y={course.y + 0.7}
                width={Math.max(2, blk.w - 1.4)}
                height={Math.max(2, course.h - 1.4)}
                fill={blk.fill}
                rx={0.5}
              />
              {/* Top-left sunlit stone chamfer highlight */}
              <line
                x1={blk.x + 1.2}
                y1={course.y + 1.3}
                x2={blk.x + blk.w - 1.4}
                y2={course.y + 1.3}
                stroke="#F7F5F0"
                strokeOpacity={0.62}
                strokeWidth={0.9}
              />
              {/* Deep bottom undercut ledge shadow */}
              <rect
                x={blk.x + 0.7}
                y={course.y + course.h - 2.3}
                width={Math.max(2, blk.w - 1.4)}
                height={1.6}
                fill="#4E4840"
                fillOpacity={0.34}
              />
              {/* Right vertical relief shadow */}
              <rect
                x={blk.x + blk.w - 2.1}
                y={course.y + 0.7}
                width={1.4}
                height={Math.max(2, course.h - 1.4)}
                fill="#4E4840"
                fillOpacity={0.22}
              />
              {/* Organic split-face cleft grain inside larger ashlar blocks */}
              {blk.cleft && (
                <>
                  <path
                    d={`M ${blk.x + 4} ${course.y + course.h * 0.45} Q ${blk.x + blk.w * 0.5} ${course.y + course.h * 0.36} ${blk.x + blk.w - 4} ${course.y + course.h * 0.52}`}
                    fill="none"
                    stroke="#635D54"
                    strokeOpacity={0.26}
                    strokeWidth={0.7}
                  />
                  <line
                    x1={blk.x + blk.w * 0.18}
                    y1={course.y + course.h * 0.72}
                    x2={blk.x + blk.w * 0.76}
                    y2={course.y + course.h * 0.68}
                    stroke="#FFFFFF"
                    strokeOpacity={0.28}
                    strokeWidth={0.55}
                  />
                </>
              )}
            </g>
          ))
        )}
        {baked(tex?.stoneVeneer, 140, 112)}
      </pattern>

      {/* 2. Warm Teak Cladding Planks Pattern (Reference 2 & 3) */}
      <pattern
        id="arch-mat-teak-cladding"
        width={160}
        height={64}
        patternUnits="userSpaceOnUse"
        patternTransform={`translate(${originX.toFixed(1)}, ${originY.toFixed(1)}) scale(${s.toFixed(3)})`}
      >
        <rect width={160} height={64} fill="#9C6E47" />
        {teakPlanks.map((p, idx) => (
          <g key={`tk-${idx}`}>
            <rect x={0} y={p.y} width={160} height={p.h} fill={p.fill} />
            {/* Sunlit upper plank micro-bevel */}
            <line
              x1={0}
              y1={p.y + 0.9}
              x2={160}
              y2={p.y + 0.9}
              stroke="#F3D6B3"
              strokeOpacity={0.28}
              strokeWidth={0.65}
            />
            {/* Organic elongated teak wood-grain splines */}
            <path
              d={`M 0 ${p.y + p.grainY} Q 42 ${p.y + p.grainY - 0.9} 86 ${p.y + p.grainY + 0.4} T 160 ${p.y + p.grainY - 0.2}`}
              fill="none"
              stroke="#57351B"
              strokeOpacity={0.26}
              strokeWidth={0.65}
            />
            <path
              d={`M 12 ${p.y + p.h * 0.72} Q 68 ${p.y + p.h * 0.62} 126 ${p.y + p.h * 0.75}`}
              fill="none"
              stroke="#E9C69C"
              strokeOpacity={0.20}
              strokeWidth={0.5}
            />
            {/* Recessed horizontal V-groove plank seam */}
            <line
              x1={0}
              y1={p.y + p.h - 0.35}
              x2={160}
              y2={p.y + p.h - 0.35}
              stroke="#452A15"
              strokeOpacity={0.68}
              strokeWidth={0.85}
            />
            {/* Subtle staggered vertical butt joint */}
            <line
              x1={p.joint}
              y1={p.y + 0.5}
              x2={p.joint}
              y2={p.y + p.h - 0.5}
              stroke="#4A2E17"
              strokeOpacity={0.34}
              strokeWidth={0.65}
            />
          </g>
        ))}
        {baked(tex?.teakWood, 160, 64)}
      </pattern>

      {/* 3. Dark Grey Charcoal ACP Composite Panels (Reference 2 & 3) */}
      <pattern
        id="arch-mat-acp-charcoal"
        width={96}
        height={84}
        patternUnits="userSpaceOnUse"
        patternTransform={`translate(${originX.toFixed(1)}, ${originY.toFixed(1)}) scale(${s.toFixed(3)})`}
      >
        <rect width={96} height={84} fill="#4A4E53" />
        {/* Soft tonal variation across adjacent composite panels */}
        <rect x={0} y={0} width={48} height={42} fill="#53575D" fillOpacity={0.45} />
        <rect x={48} y={42} width={48} height={42} fill="#3C4045" fillOpacity={0.42} />
        {/* Subtle brushed graphite architectural grain */}
        {[7, 17, 29, 38, 49, 61, 73].map((gy, gi) => (
          <line
            key={`acp-g-${gi}`}
            x1={0}
            y1={gy}
            x2={96}
            y2={gy}
            stroke={gi % 2 === 0 ? '#FFFFFF' : '#1E2023'}
            strokeOpacity={gi % 2 === 0 ? 0.045 : 0.08}
            strokeWidth={0.75}
          />
        ))}
        {/* Crisp recessed ACP shadow-gap panel joints */}
        <line x1={0} y1={42} x2={96} y2={42} stroke="#23262A" strokeWidth={1.35} />
        <line x1={0} y1={43.2} x2={96} y2={43.2} stroke="#FFFFFF" strokeOpacity={0.14} strokeWidth={0.55} />
        <line x1={48} y1={0} x2={48} y2={84} stroke="#23262A" strokeWidth={1.35} />
        <line x1={49.2} y1={0} x2={49.2} y2={84} stroke="#FFFFFF" strokeOpacity={0.12} strokeWidth={0.55} />
        <line x1={0} y1={0.5} x2={96} y2={0.5} stroke="#23262A" strokeWidth={1.1} />
        {baked(tex?.acpCharcoal, 96, 84)}
      </pattern>

      {/* 4. Architectural Cast Concrete (Planters, Steps, Compound Walls) */}
      <pattern
        id="arch-mat-concrete"
        width={76}
        height={56}
        patternUnits="userSpaceOnUse"
        patternTransform={`translate(${originX.toFixed(1)}, ${originY.toFixed(1)}) scale(${s.toFixed(3)})`}
      >
        <rect width={76} height={56} fill="#E4E0D8" fillOpacity={0.35} />
        <rect x={0} y={0} width={38} height={28} fill="#D5D0C6" fillOpacity={0.22} />
        <rect x={38} y={28} width={38} height={28} fill="#CBC5BA" fillOpacity={0.18} />
        {/* Subtle concrete board seam */}
        <line x1={0} y1={28} x2={76} y2={28} stroke="#8A8378" strokeOpacity={0.22} strokeWidth={0.65} />
        <line x1={38} y1={0} x2={38} y2={56} stroke="#8A8378" strokeOpacity={0.18} strokeWidth={0.6} />
        {/* Fine mineral aggregate flecks & form-tie pinholes */}
        <circle cx={8} cy={8} r={0.85} fill="#6F695F" fillOpacity={0.38} />
        <circle cx={30} cy={8} r={0.85} fill="#6F695F" fillOpacity={0.38} />
        <circle cx={46} cy={36} r={0.85} fill="#6F695F" fillOpacity={0.38} />
        <circle cx={68} cy={36} r={0.85} fill="#6F695F" fillOpacity={0.38} />
        <circle cx={19} cy={19} r={0.55} fill="#5C564E" fillOpacity={0.25} />
        <circle cx={58} cy={14} r={0.6} fill="#5C564E" fillOpacity={0.22} />
        <circle cx={22} cy={44} r={0.6} fill="#5C564E" fillOpacity={0.24} />
        <circle cx={62} cy={49} r={0.55} fill="#FFFFFF" fillOpacity={0.35} />
        {baked(tex?.concrete, 76, 56)}
      </pattern>

      {/* 5. Architectural Glass Curtain + Subtle Interior Drape Folds */}
      <pattern
        id="arch-mat-glass-curtain"
        width={48}
        height={64}
        patternUnits="userSpaceOnUse"
        patternTransform={`translate(${originX.toFixed(1)}, ${originY.toFixed(1)}) scale(${s.toFixed(3)})`}
      >
        <rect width={48} height={64} fill={isClay ? '#8B919A' : '#737D84'} fillOpacity={isClay ? 0.22 : 0.24} />
        {/* Soft vertical interior sheer curtain folds */}
        {!isClay && [4, 11, 18, 27, 35, 42].map((cx, ci) => (
          <rect
            key={`drape-${ci}`}
            x={cx}
            y={0}
            width={3.4}
            height={64}
            fill={ci % 2 === 0 ? '#FFFFFF' : '#2E353B'}
            fillOpacity={ci % 2 === 0 ? 0.11 : 0.08}
          />
        ))}
        {/* Delicate architectural sky reflection veil */}
        <polygon
          points="0,0 18,0 4,64 -10,64"
          fill="#FFFFFF"
          fillOpacity={isClay ? 0.16 : 0.18}
        />
        <polygon
          points="26,0 32,0 18,64 12,64"
          fill="#FFFFFF"
          fillOpacity={isClay ? 0.08 : 0.10}
        />
      </pattern>

      {/* 6. Soft 45° Hand-Rendered Graphite Pencil Shadow Hatch (Reference 2) */}
      <pattern
        id="arch-pencil-hatch"
        width={6}
        height={6}
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(42)"
      >
        <line x1={0} y1={0} x2={0} y2={6} stroke="#28231D" strokeOpacity={0.14} strokeWidth={0.75} />
        <line x1={3} y1={0} x2={3} y2={6} stroke="#28231D" strokeOpacity={0.07} strokeWidth={0.55} />
      </pattern>

      {/* 7. Fine Warm Cotton Paper Tooth Texture (Reference 2 Backdrop) */}
      <pattern
        id="arch-paper-tooth"
        width={32}
        height={32}
        patternUnits="userSpaceOnUse"
      >
        <rect width={32} height={32} fill="#F6F2E8" />
        <line x1={0} y1={8} x2={32} y2={8} stroke="#E8E1D2" strokeOpacity={0.35} strokeWidth={0.5} />
        <line x1={12} y1={0} x2={12} y2={32} stroke="#EAE3D5" strokeOpacity={0.30} strokeWidth={0.5} />
        <circle cx={5} cy={5} r={0.55} fill="#C8BFA9" fillOpacity={0.28} />
        <circle cx={21} cy={13} r={0.5} fill="#C8BFA9" fillOpacity={0.24} />
        <circle cx={9} cy={25} r={0.55} fill="#C8BFA9" fillOpacity={0.22} />
        <circle cx={27} cy={27} r={0.5} fill="#FFFFFF" fillOpacity={0.4} />
      </pattern>

      {/* 7b. Baked slate dry-stack cladding (explicit slate finish) */}
      <pattern
        id="arch-mat-slate-stone"
        width={128}
        height={96}
        patternUnits="userSpaceOnUse"
        patternTransform={`translate(${originX.toFixed(1)}, ${originY.toFixed(1)}) scale(${s.toFixed(3)})`}
      >
        <rect width={128} height={96} fill="#4A4F55" />
        {baked(tex?.slateStone, 128, 96)}
      </pattern>

      {/* 7c. Baked warm stucco plaster */}
      <pattern
        id="arch-mat-stucco"
        width={80}
        height={80}
        patternUnits="userSpaceOnUse"
        patternTransform={`translate(${originX.toFixed(1)}, ${originY.toFixed(1)}) scale(${s.toFixed(3)})`}
      >
        <rect width={80} height={80} fill="#F2EFE8" fillOpacity={0.4} />
        {baked(tex?.stucco, 80, 80)}
      </pattern>

      {/* 7d. Baked cold-press watercolor paper (Watercolor Sheet backdrop) */}
      <pattern id="arch-watercolor-paper" width={96} height={96} patternUnits="userSpaceOnUse">
        <rect width={96} height={96} fill="#F5F2EA" />
        {tex?.watercolorPaper ? (
          <image href={tex.watercolorPaper} x={0} y={0} width={96} height={96} preserveAspectRatio="none" />
        ) : null}
      </pattern>

      {/* 7e. Warm marker streaks (horizontal marker passes, Warm Marker mode) */}
      <pattern id="arch-marker-streaks" width={64} height={18} patternUnits="userSpaceOnUse">
        <rect width={64} height={9} fill="#FFFFFF" fillOpacity={0.05} />
        <rect y={9} width={64} height={9} fill="#8A5A2B" fillOpacity={0.04} />
        <line x1={0} y1={9} x2={64} y2={9} stroke="#7A4A21" strokeOpacity={0.16} strokeWidth={1.1} />
      </pattern>

      {/* 8. Ambient Occlusion Contact Shadow Gradients (Top, Left, Bottom, Right) */}
      <linearGradient id="arch-ao-top" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#1D1914" stopOpacity="0.46" />
        <stop offset="45%" stopColor="#1D1914" stopOpacity="0.16" />
        <stop offset="100%" stopColor="#1D1914" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="arch-ao-left" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#1D1914" stopOpacity="0.34" />
        <stop offset="50%" stopColor="#1D1914" stopOpacity="0.10" />
        <stop offset="100%" stopColor="#1D1914" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="arch-ao-bottom" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0%" stopColor="#1D1914" stopOpacity="0.38" />
        <stop offset="55%" stopColor="#1D1914" stopOpacity="0.10" />
        <stop offset="100%" stopColor="#1D1914" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="arch-ao-right" x1="1" y1="0" x2="0" y2="0">
        <stop offset="0%" stopColor="#1D1914" stopOpacity="0.22" />
        <stop offset="100%" stopColor="#1D1914" stopOpacity="0" />
      </linearGradient>

      {/* 9. Architectural Soffit & Warm Recessed Downlight Glow */}
      <linearGradient id="arch-soffit-grad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#201C18" stopOpacity="0.68" />
        <stop offset="100%" stopColor="#3B352F" stopOpacity="0.40" />
      </linearGradient>
      <radialGradient id="arch-led-glow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#FFFDF5" stopOpacity="0.96" />
        <stop offset="38%" stopColor="#FBE5B8" stopOpacity="0.62" />
        <stop offset="100%" stopColor="#FBE5B8" stopOpacity="0" />
      </radialGradient>

      {/* 10. Monochrome Clay Shading Gradients (Reference 1) */}
      <linearGradient id="arch-clay-glass" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#777D86" stopOpacity="0.82" />
        <stop offset="100%" stopColor="#9399A2" stopOpacity="0.72" />
      </linearGradient>
      {/* Dusk interior: dark room top, warm lamp glow pooling low behind sheers */}
      <linearGradient id="arch-glass-room-warm" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#232833" stopOpacity="0.88" />
        <stop offset="34%" stopColor="#6B5638" stopOpacity="0.72" />
        <stop offset="72%" stopColor="#F2B968" stopOpacity="0.82" />
        <stop offset="100%" stopColor="#FFD894" stopOpacity="0.9" />
      </linearGradient>
    </>
  );
}

// ---------------------------------------------------------------------------
// 2. Centralized 2.5D Element Depth Backdrop (Behind Every Element)
// ---------------------------------------------------------------------------

export interface ArchElementDepthProps {
  kind: string;
  style?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  pxPerInch: number;
  color: string;
  explicitFinish?: string;
  depthShadow?: number;
  mode: RenderFinish2D;
  sunSettings?: ArchSunSettings;
  /** Shared 1-point vanishing point for deep cavities (garage / recessed balcony) */
  vanishX?: number;
  horizonY?: number;
  hideSoffitLeds?: boolean;
}

/**
 * Renders 2.5D architectural extrusion (right return, dark soffit with optional
 * warm recessed LEDs, and crisp/soft 45° top-left sun cast shadow) behind any
 * element. Respects open/perforated elements so holes stay 100% see-through.
 */
export function ArchElementDepthBackdrop({
  kind,
  style,
  x,
  y,
  width,
  height,
  pxPerInch,
  color,
  depthShadow,
  mode,
  sunSettings,
  hideSoffitLeds,
}: ArchElementDepthProps) {
  if (width <= 0 || height <= 0) return null;

  const geo = computeArchDepthGeometry(
    kind,
    style,
    width,
    height,
    pxPerInch,
    depthShadow,
    mode,
    sunSettings
  );
  if (geo.t <= 0) return null;

  const light = getLightingTokens(sunSettings?.lightingMode ?? 'day');
  const baseTokens = getFinishTokens(mode);
  const tokens = baseTokens.monochromeClay
    ? baseTokens
    : {
        ...baseTokens,
        shadowUmbra: light.shadowTint,
        shadowUmbraOpacity: Math.min(0.72, baseTokens.shadowUmbraOpacity * light.shadowOpacityMul),
        shadowPenumbraOpacity: Math.min(0.4, baseTokens.shadowPenumbraOpacity * light.shadowOpacityMul),
      };
  const { profile, returnDx, soffitDy, shadowDx, shadowDy, aoPx } = geo;
  const baseFill = tokens.monochromeClay ? '#FFFFFF' : color;

  // Open screens, louvers, slats, railings, gates, pergolas:
  // NEVER place an opaque extruded box behind them — keep every hole see-through!
  if (profile.role === 'open-screen') {
    if (shadowDy <= 0) return null;
    const isPergola = /pergola|rafters/.test(kind.toLowerCase());
    const isSlatScreen = /slat|louver|screen|fins|jaali/.test(kind.toLowerCase());

    if (isSlatShadowKind(kind) && width >= 14 && height >= 10) {
      // Striped diagonal slat shadows cast onto the wall/floor behind,
      // gaps stay see-through (pergola stripes read even white-on-white in clay).
      const horiz = /pergola|rafters|horizontal-slat/.test(kind);
      const stripes = Math.max(4, Math.min(14, Math.round((horiz ? width : height) / Math.max(7, 9 * pxPerInch))));
      const op = tokens.shadowUmbraOpacity * (tokens.monochromeClay ? 0.5 : 0.42);
      return (
        <g pointerEvents="none">
          {Array.from({ length: stripes }).map((_, i) => {
            const f = (i + 0.5) / stripes;
            if (horiz) {
              const sx = x + width * f;
              const sw = Math.max(1.6, (width / stripes) * 0.42);
              return (
                <polygon
                  key={`slat-sh-${i}`}
                  points={quadPoints(sx, y + height * 0.18, sx + sw, y + height * 0.18, sx + sw + shadowDx * 0.9, y + height + shadowDy * 0.9, sx + shadowDx * 0.9, y + height + shadowDy * 0.9)}
                  fill={tokens.shadowUmbra}
                  fillOpacity={op}
                />
              );
            }
            const sy = y + height * f;
            const sh = Math.max(1.4, (height / stripes) * 0.4);
            return (
              <polygon
                key={`slat-sh-${i}`}
                points={quadPoints(x + width * 0.15, sy, x + width, sy, x + width + shadowDx * 0.8, sy + shadowDy * 0.8, x + width * 0.15 + shadowDx * 0.8, sy + sh + shadowDy * 0.8)}
                fill={tokens.shadowUmbra}
                fillOpacity={op * 0.8}
              />
            );
          })}
          <rect x={x + shadowDx * 0.35} y={y + height} width={width} height={Math.max(1.8, shadowDy * 0.55)} fill={tokens.shadowUmbra} fillOpacity={tokens.shadowUmbraOpacity * 0.6} />
        </g>
      );
    }

    if (isSlatScreen && width >= 14) {
      // Cast subtle diagonal shadow edge along right & bottom perimeter only
      return (
        <g pointerEvents="none">
          <polygon
            points={quadPoints(
              x + width,
              y + 2,
              x + width + shadowDx * 0.65,
              y + shadowDy * 0.65,
              x + width + shadowDx * 0.65,
              y + height + shadowDy * 0.65,
              x + width,
              y + height
            )}
            fill={tokens.shadowUmbra}
            fillOpacity={tokens.shadowUmbraOpacity * 0.68}
          />
          <polygon
            points={quadPoints(
              x + 2,
              y + height,
              x + width,
              y + height,
              x + width + shadowDx * 0.65,
              y + height + shadowDy * 0.65,
              x + shadowDx * 0.65,
              y + height + shadowDy * 0.65
            )}
            fill={tokens.shadowUmbra}
            fillOpacity={tokens.shadowUmbraOpacity * 0.72}
          />
        </g>
      );
    }

    return (
      <g pointerEvents="none">
        <rect
          x={x + shadowDx * 0.35}
          y={y + height}
          width={width}
          height={Math.max(1.8, shadowDy * (isPergola ? 0.9 : 0.42))}
          fill={tokens.shadowUmbra}
          fillOpacity={tokens.shadowUmbraOpacity * (isPergola ? 0.78 : 0.52)}
        />
      </g>
    );
  }

  // Botanicals: soft grounded contact shadow only
  if (profile.role === 'botanical') {
    return (
      <g pointerEvents="none">
        <ellipse
          cx={x + width * 0.5 + shadowDx * 0.35}
          cy={y + height + 1.2}
          rx={width * 0.46}
          ry={Math.max(2, Math.min(5, height * 0.08))}
          fill={tokens.shadowUmbra}
          fillOpacity={tokens.shadowUmbraOpacity * 0.55}
        />
      </g>
    );
  }

  // Recessed openings: sit INTO the wall, never stick out — draw subtle outer masonry reveal edge
  if (profile.role === 'recessed-opening') {
    return (
      <g pointerEvents="none">
        <rect
          x={x - 0.7}
          y={y - 0.7}
          width={width + 1.4}
          height={height + 1.4}
          fill="none"
          stroke={tokens.inkProfile}
          strokeOpacity={0.28}
          strokeWidth={tokens.swDetail}
        />
      </g>
    );
  }

  // Flush accents: delicate micro drop shadow
  if (profile.role === 'flush-accent') {
    return (
      <g pointerEvents="none">
        <rect
          x={x + Math.max(1, shadowDx * 0.45)}
          y={y + Math.max(1, shadowDy * 0.45)}
          width={width}
          height={height}
          fill={tokens.shadowUmbra}
          fillOpacity={tokens.shadowUmbraOpacity * 0.55}
        />
      </g>
    );
  }

  // Circular projecting elements
  const isCircular =
    (kind === 'window' && style === 'circular') ||
    kind === 'round-window' ||
    kind === 'circular-vent';
  if (isCircular) {
    const cx = x + width / 2;
    const cy = y + height / 2;
    return (
      <g pointerEvents="none">
        <ellipse
          cx={cx + shadowDx}
          cy={cy + shadowDy}
          rx={width / 2}
          ry={height / 2}
          fill={tokens.shadowUmbra}
          fillOpacity={tokens.shadowUmbraOpacity}
        />
        <ellipse
          cx={cx + returnDx}
          cy={cy + soffitDy}
          rx={width / 2}
          ry={height / 2}
          fill={baseFill}
          stroke={tokens.inkProfile}
          strokeWidth={tokens.swHairline}
        />
        <ellipse
          cx={cx + returnDx}
          cy={cy + soffitDy}
          rx={width / 2}
          ry={height / 2}
          fill={tokens.shadowUmbra}
          fillOpacity={tokens.soffitShadeOpacity}
        />
      </g>
    );
  }

  // Projecting volumes, deep cantilevers, C/L frames, slabs, stone towers, planters, steps
  const rightFace = quadPoints(
    x + width,
    y,
    x + width + returnDx,
    y + soffitDy,
    x + width + returnDx,
    y + height + soffitDy,
    x + width,
    y + height
  );
  const bottomSoffit = quadPoints(
    x,
    y + height,
    x + width,
    y + height,
    x + width + returnDx,
    y + height + soffitDy,
    x + returnDx,
    y + height + soffitDy
  );

  // Diagonal 45°–50° top-left sun cast shadow polygons
  const castRight = quadPoints(
    x + width + returnDx,
    y + soffitDy,
    x + width + shadowDx,
    y + shadowDy,
    x + width + shadowDx,
    y + height + shadowDy,
    x + width + returnDx,
    y + height + soffitDy
  );
  const castBottom = quadPoints(
    x + returnDx,
    y + height + soffitDy,
    x + width + returnDx,
    y + height + soffitDy,
    x + width + shadowDx,
    y + height + shadowDy,
    x + shadowDx,
    y + height + shadowDy
  );
  const penumbraBottom = quadPoints(
    x + returnDx * 0.5,
    y + height + soffitDy * 0.5,
    x + width + returnDx * 0.5,
    y + height + soffitDy * 0.5,
    x + width + shadowDx * 1.24,
    y + height + shadowDy * 1.24,
    x + shadowDx * 1.24,
    y + height + shadowDy * 1.24
  );

  // Warm recessed LED downlights along cantilevered soffits (Reference 2)
  const showSoffitLeds =
    !hideSoffitLeds &&
    !tokens.monochromeClay &&
    profile.hasSoffitLights &&
    soffitDy >= 5.5 &&
    width >= 48;
  const ledCount = showSoffitLeds
    ? Math.max(2, Math.min(4, Math.round(width / Math.max(52, 62 * pxPerInch))))
    : 0;

  return (
    <g pointerEvents="none">
      {/* Soft penumbra wash (hand-rendered & ink modes) */}
      {tokens.shadowPenumbraOpacity > 0 && (
        <polygon
          points={penumbraBottom}
          fill={tokens.shadowUmbra}
          fillOpacity={tokens.shadowPenumbraOpacity}
        />
      )}

      {/* Primary directional top-left sun cast shadow */}
      {shadowDx > returnDx && (
        <>
          <polygon
            points={castRight}
            fill={tokens.shadowUmbra}
            fillOpacity={tokens.shadowUmbraOpacity * 0.88}
          />
          <polygon
            points={castBottom}
            fill={tokens.shadowUmbra}
            fillOpacity={tokens.shadowUmbraOpacity}
          />
          {tokens.usePencilHatch && (
            <>
              <polygon points={castRight} fill="url(#arch-pencil-hatch)" />
              <polygon points={castBottom} fill="url(#arch-pencil-hatch)" />
            </>
          )}
        </>
      )}

      {/* Right extruded side return face */}
      {returnDx > 0.5 && (
        <>
          <polygon points={rightFace} fill={baseFill} />
          <polygon
            points={rightFace}
            fill={tokens.shadowUmbra}
            fillOpacity={tokens.sideReturnShadeOpacity}
            stroke={tokens.inkProfile}
            strokeOpacity={0.75}
            strokeWidth={tokens.swHairline}
            strokeLinejoin="round"
          />
        </>
      )}

      {/* Underside soffit extrusion plane */}
      {soffitDy > 0.5 && (
        <>
          <polygon points={bottomSoffit} fill={baseFill} />
          <polygon
            points={bottomSoffit}
            fill="url(#arch-soffit-grad)"
            fillOpacity={tokens.monochromeClay ? 0.72 : 0.88}
            stroke={tokens.inkProfile}
            strokeOpacity={0.82}
            strokeWidth={tokens.swHairline}
            strokeLinejoin="round"
          />
          {tokens.usePencilHatch && (
            <polygon points={bottomSoffit} fill="url(#arch-pencil-hatch)" />
          )}
          {/* Recessed warm architectural soffit spotlights */}
          {showSoffitLeds &&
            Array.from({ length: ledCount }).map((_, idx) => {
              const lx = x + returnDx * 0.5 + ((idx + 0.5) * width) / ledCount;
              const ly = y + height + soffitDy * 0.52;
              const rx = Math.max(1.8, Math.min(3.4, soffitDy * 0.34));
              const ry = Math.max(1.1, rx * 0.45);
              return (
                <g key={`soffit-led-${idx}`}>
                  <ellipse
                    cx={lx}
                    cy={ly}
                    rx={rx * 1.7}
                    ry={ry * 1.6}
                    fill="url(#arch-led-glow)"
                  />
                  <ellipse
                    cx={lx}
                    cy={ly}
                    rx={rx}
                    ry={ry}
                    fill="#FFFDF6"
                    stroke="#6B5C48"
                    strokeWidth={0.45}
                  />
                </g>
              );
            })}
        </>
      )}

      {/* Soft contact ambient occlusion band along bottom seam */}
      <rect
        x={x}
        y={y + height + soffitDy}
        width={width + returnDx}
        height={aoPx}
        fill="url(#arch-ao-top)"
        fillOpacity={tokens.aoOpacity * profile.aoStrength}
      />
    </g>
  );
}

// ---------------------------------------------------------------------------
// 3. Centralized Foreground Overlay: Material Texture + AO + Recessed Reveals
// ---------------------------------------------------------------------------

/**
 * Renders over every placed element:
 * - In `sketchup-clay`: converts bright colored fills into crisp monochrome alabaster/grey clay
 *   while keeping open holes transparent and glazing clean translucent grey.
 * - In `hand-rendered` / `architectural-ink`: composites realistic stone veneer, warm teak planks,
 *   brushed charcoal ACP, architectural concrete, or glass curtain overlays automatically.
 * - On recessed openings (windows, doors, garage, recessed balconies): draws perspective top soffit,
 *   left shadow jamb, sunlit right jamb, diagonal 45° interior shadow, and deep seam AO.
 * - On projecting volumes: draws sunlit top-left bevel rim and thin warm-black architectural outline.
 */
export function ArchElementDepthOverlay({
  kind,
  style,
  x,
  y,
  width,
  height,
  pxPerInch,
  color,
  explicitFinish,
  depthShadow,
  mode,
  sunSettings,
  vanishX,
  horizonY,
}: ArchElementDepthProps) {
  if (width <= 2 || height <= 2) return null;

  const geo = computeArchDepthGeometry(
    kind,
    style,
    width,
    height,
    pxPerInch,
    depthShadow,
    mode,
    sunSettings
  );
  const light = getLightingTokens(sunSettings?.lightingMode ?? 'day');
  const baseTokens = getFinishTokens(mode);
  const tokens = baseTokens.monochromeClay
    ? baseTokens
    : {
        ...baseTokens,
        shadowUmbra: light.shadowTint,
        shadowUmbraOpacity: Math.min(0.72, baseTokens.shadowUmbraOpacity * light.shadowOpacityMul),
      };
  const { profile, revealPx, interiorCastPx, aoPx } = geo;
  const matPattern: ArchMaterialPatternId = resolveArchMaterialPattern(
    kind,
    color,
    explicitFinish,
    mode
  );

  // Open screens & botanicals: keep holes 100% see-through, zero solid overlays
  if (profile.role === 'open-screen' || profile.role === 'botanical') {
    return null;
  }

  // Lamp fixture wash (golden-hour / dusk glow; subtle in day)
  const lamp = getLampFixtureProfile(kind);
  if (lamp && !tokens.monochromeClay) {
    const strength = light.lampGlowStrength;
    const throwPx = lamp.throwInches * pxPerInch;
    const cx = x + width / 2;
    const cy = y + height / 2;
    const spread = Math.max(width * lamp.spreadMul, 18 * pxPerInch);
    return (
      <g pointerEvents="none">
        {lamp.washType === 'up-down' && (
          <>
            <polygon points={quadPoints(cx - width * 0.3, cy, cx + width * 0.3, cy, cx + spread / 2, cy - throwPx, cx - spread / 2, cy - throwPx)} fill="url(#arch-led-glow)" fillOpacity={0.5 * strength} />
            <polygon points={quadPoints(cx - width * 0.3, cy, cx + width * 0.3, cy, cx + spread / 2, cy + throwPx, cx - spread / 2, cy + throwPx)} fill="url(#arch-led-glow)" fillOpacity={0.55 * strength} />
          </>
        )}
        {lamp.washType === 'cone-down' && (
          <polygon points={quadPoints(cx - width * 0.25, y + height, cx + width * 0.25, y + height, cx + spread / 2, y + height + throwPx, cx - spread / 2, y + height + throwPx)} fill="url(#arch-led-glow)" fillOpacity={0.55 * strength} />
        )}
        {lamp.washType === 'linear-cove' && (
          <rect x={x} y={y + height} width={width} height={Math.max(4, throwPx * 0.5)} fill="url(#arch-led-glow)" fillOpacity={0.4 * strength} />
        )}
        {lamp.washType === 'radial-orb' && (
          <ellipse cx={cx} cy={cy} rx={spread / 2} ry={Math.max(8, throwPx * 0.55)} fill="url(#arch-led-glow)" fillOpacity={0.6 * strength} />
        )}
        <rect x={x} y={y} width={width} height={height} fill="none" stroke={tokens.inkProfile} strokeWidth={tokens.swDetail} />
      </g>
    );
  }

  // Vanishing-point cavity: garage / car-porch / recessed balcony reads as a
  // real recessed volume — side walls, soffit, floor pavers converging to the
  // shared horizon, sectional shutter for garage bays.
  if (isVanishingCavityKind(kind) && width >= 24 && height >= 24) {
    const rev = Math.max(6, Math.min(width * 0.16, height * 0.2, 18 * pxPerInch + 6));
    const vx = vanishX ?? x + width / 2;
    const hy = horizonY ?? y + height * 0.42;
    const backL = x + rev;
    const backR = x + width - rev * 1.35;
    const backT = y + rev * 0.9;
    const backB = y + height - rev * 0.32;
    const isGarage = /car-porch|parking-shed/.test(kind);
    const shutterRows = 5;
    return (
      <g pointerEvents="none">
        {/* Interior back wall / closed sectional shutter */}
        <rect x={backL} y={backT} width={Math.max(4, backR - backL)} height={Math.max(4, backB - backT)} fill={tokens.monochromeClay ? '#E9ECF0' : isGarage ? '#C9C0AC' : '#EFEAE0'} stroke={tokens.inkDetail} strokeWidth={tokens.swHairline} />
        {isGarage &&
          Array.from({ length: shutterRows - 1 }).map((_, i) => {
            const sy = backT + ((i + 1) * (backB - backT)) / shutterRows;
            return <line key={`shutter-${i}`} x1={backL} y1={sy} x2={backR} y2={sy} stroke={tokens.inkDetail} strokeOpacity={0.55} strokeWidth={tokens.swDetail} />;
          })}
        {isGarage && (
          <>
            <line x1={(backL + backR) / 2} y1={backT} x2={(backL + backR) / 2} y2={backB} stroke={tokens.inkDetail} strokeOpacity={0.35} strokeWidth={tokens.swHairline} />
            <rect x={(backL + backR) / 2 - Math.max(3, width * 0.035)} y={backB - Math.max(5, height * 0.09)} width={Math.max(6, width * 0.07)} height={Math.max(2, height * 0.025)} fill={tokens.inkDetail} fillOpacity={0.7} />
          </>
        )}
        {/* Soffit + side walls converging toward vanishing point */}
        <polygon points={quadPoints(x, y, x + width, y, backR, backT, backL, backT)} fill={tokens.shadowUmbra} fillOpacity={Math.min(0.8, tokens.soffitShadeOpacity * 1.45)} />
        <polygon points={quadPoints(x, y, backL, backT, backL, backB, x, y + height)} fill={tokens.shadowUmbra} fillOpacity={Math.min(0.6, tokens.sideReturnShadeOpacity * 1.8)} />
        <polygon points={quadPoints(x + width, y, x + width, y + height, backR, backB, backR, backT)} fill={tokens.monochromeClay ? '#EEF0F3' : '#EFEAE0'} fillOpacity={0.75} stroke={tokens.inkDetail} strokeOpacity={0.3} strokeWidth={tokens.swHairline} />
        {/* Floor apron + paver lines converging to horizon */}
        <polygon points={quadPoints(x, y + height, x + width, y + height, backR, backB, backL, backB)} fill={tokens.monochromeClay ? '#DDE1E7' : '#CFC8BA'} fillOpacity={0.85} />
        {[0.22, 0.5, 0.78].map((f, i) => (
          <line key={`paver-${i}`} x1={x + width * f} y1={y + height} x2={backL + (backR - backL) * f + (vx - (x + width / 2)) * 0.04} y2={backB} stroke={tokens.inkDetail} strokeOpacity={0.35} strokeWidth={tokens.swHairline} />
        ))}
        <line x1={x} y1={y + height} x2={x + width} y2={y + height} stroke={tokens.inkProfile} strokeWidth={tokens.swProfile} />
        {/* Diagonal sun wedge + AO crease + warm interior glow at dusk */}
        <polygon points={quadPoints(backL, backT, backR, backT, backR, Math.min(backB, backT + interiorCastPx * 0.45), backL + interiorCastPx * 0.7, Math.min(backB, backT + interiorCastPx * 0.9))} fill={tokens.shadowUmbra} fillOpacity={tokens.shadowUmbraOpacity * 0.55} />
        {!tokens.monochromeClay && light.interiorGlowOpacity > 0.1 && (
          <rect x={backL} y={backT} width={Math.max(4, backR - backL)} height={Math.max(4, backB - backT)} fill="#FFC978" fillOpacity={light.interiorGlowOpacity * 0.28} />
        )}
        <rect x={x} y={y} width={width} height={height} fill="none" stroke={tokens.inkProfile} strokeWidth={tokens.swProfile} />
        {/* keep horizon referenced for shared vanishing-point alignment */}
        <line x1={vx} y1={hy} x2={vx} y2={hy} stroke="none" />
      </g>
    );
  }

  // Recessed openings: true inward perspective cavity + 45° interior cast shadow + AO
  if (profile.role === 'recessed-opening' && width >= 12 && height >= 12) {
    const rev = revealPx;
    const cast = interiorCastPx;
    const isGarageOrPorch = /garage|car-porch|loggia/.test(kind.toLowerCase());
    const innerRightX = x + width - rev * (isGarageOrPorch ? 1.55 : 0.72);
    const innerTopY = y + rev * (isGarageOrPorch ? 1.35 : 1.0);

    return (
      <g pointerEvents="none">
        {/* Glass curtain sheen + interior drapes for glazed openings */}
        {matPattern === 'glass-curtain' && tokens.monochromeClay && (
          <>
            {/* Pure-grey clay glazing: fully covers warm cream glass/curtains */}
            <rect
              x={x + 1}
              y={y + 1}
              width={Math.max(2, width - 2)}
              height={Math.max(2, height - 2)}
              fill="url(#arch-clay-glass)"
              fillOpacity={0.97}
            />
            {/* Grey sheer fold lines so clay glass still reads as glazing */}
            {Array.from({ length: Math.max(3, Math.min(9, Math.round(width / 9))) }).map((_, i, arr) => {
              const fx = x + ((i + 0.5) / arr.length) * width;
              return (
                <line key={`clay-fold-${i}`} x1={fx} y1={y + 2} x2={fx} y2={y + height - 2} stroke={i % 2 ? '#6E757F' : '#E8EBEF'} strokeOpacity={0.35} strokeWidth={1.1} />
              );
            })}
          </>
        )}
        {matPattern === 'glass-curtain' && !tokens.monochromeClay && light.interiorGlowOpacity <= 0.1 && (
          <rect
            x={x + rev * 0.5}
            y={y + rev * 0.5}
            width={Math.max(2, width - rev)}
            height={Math.max(2, height - rev)}
            fill="url(#arch-mat-glass-curtain)"
            fillOpacity={0.72}
          />
        )}
        {/* Golden/dusk: glowing sheers, not solid beige — dark room, warm pool,
            high-contrast alternating curtain folds + gathered side drapes */}
        {!tokens.monochromeClay && matPattern === 'glass-curtain' && light.interiorGlowOpacity > 0.1 && (
          <>
            <rect x={x + 1} y={y + 1} width={Math.max(2, width - 2)} height={Math.max(2, height - 2)} fill="url(#arch-glass-room-warm)" fillOpacity={0.55 + light.interiorGlowOpacity * 0.45} />
            {Array.from({ length: Math.max(5, Math.min(15, Math.round(width / 6))) }).map((_, i, arr) => {
              const fw = width / arr.length;
              return (
                <rect key={`dusk-fold-${i}`} x={x + i * fw} y={y + 1} width={fw * 0.55} height={Math.max(2, height - 2)} fill={i % 2 ? '#3A2E20' : '#FFE3AC'} fillOpacity={i % 2 ? 0.34 : 0.3} />
              );
            })}
            <rect x={x + 1} y={y + 1} width={Math.max(2, width * 0.13)} height={Math.max(2, height - 2)} fill="#4A3826" fillOpacity={0.42} />
            <rect x={x + width * 0.87} y={y + 1} width={Math.max(2, width * 0.13 - 1)} height={Math.max(2, height - 2)} fill="#4A3826" fillOpacity={0.42} />
            <rect x={x + 1} y={y + height * 0.68} width={Math.max(2, width - 2)} height={height * 0.31} fill="url(#arch-led-glow)" fillOpacity={light.interiorGlowOpacity * 0.55} />
          </>
        )}
        {/* Mode glass tint: photoreal sky reflection / watercolor pale wash / marker warm glass */}
        {!tokens.monochromeClay && matPattern === 'glass-curtain' && mode === 'photoreal-daylight' && light.interiorGlowOpacity <= 0.1 && (
          <polygon points={quadPoints(x + width * 0.08, y, x + width * 0.42, y, x + width * 0.2, y + height, x, y + height)} fill="#DCEEF9" fillOpacity={0.4} />
        )}
        {!tokens.monochromeClay && matPattern === 'glass-curtain' && mode === 'watercolor-sheet' && (
          <rect x={x + 1} y={y + 1} width={Math.max(2, width - 2)} height={Math.max(2, height - 2)} fill="#BFD4DE" fillOpacity={0.22} />
        )}
        {!tokens.monochromeClay && matPattern === 'glass-curtain' && mode === 'warm-marker' && light.interiorGlowOpacity <= 0.1 && (
          <rect x={x + 1} y={y + 1} width={Math.max(2, width - 2)} height={Math.max(2, height - 2)} fill="#F2C184" fillOpacity={0.18} />
        )}
        {/* Recessed top lintel underside soffit */}
        <polygon
          points={quadPoints(x, y, x + width, y, innerRightX, innerTopY, x + rev, innerTopY)}
          fill={tokens.shadowUmbra}
          fillOpacity={Math.min(0.82, tokens.soffitShadeOpacity * (isGarageOrPorch ? 1.5 : 1.32))}
        />

        {/* Recessed left inner jamb wall (shadow side) */}
        <polygon
          points={quadPoints(x, y, x + rev, innerTopY, x + rev, y + height - rev * 0.35, x, y + height)}
          fill={tokens.shadowUmbra}
          fillOpacity={Math.min(0.62, tokens.sideReturnShadeOpacity * 1.7)}
        />

        {/* Sunlit right inner jamb perspective wall (especially visible inside Reference 2 garage) */}
        <polygon
          points={quadPoints(
            x + width,
            y,
            x + width,
            y + height,
            innerRightX,
            y + height - (isGarageOrPorch ? rev * 0.7 : rev * 0.25),
            innerRightX,
            innerTopY
          )}
          fill={tokens.monochromeClay ? '#EEF0F3' : '#EFEAE0'}
          fillOpacity={isGarageOrPorch ? 0.72 : 0.32}
          stroke={tokens.inkDetail}
          strokeOpacity={0.35}
          strokeWidth={tokens.swHairline}
        />

        {/* True 45° diagonal interior cast shadow: sun from top-left throws the
            lintel/jamb shadow as a slanted wedge across the recess (Ref 1 deep
            grey loggia), with a softer wider penumbra wedge behind it. */}
        <polygon
          points={quadPoints(
            x + rev,
            innerTopY,
            innerRightX,
            innerTopY,
            innerRightX,
            Math.min(y + height, innerTopY + cast * 0.5),
            x + rev + cast * 0.85,
            Math.min(y + height, innerTopY + cast * 1.05)
          )}
          fill={tokens.shadowUmbra}
          fillOpacity={tokens.shadowUmbraOpacity * 0.42}
        />
        <polygon
          points={quadPoints(
            x + rev,
            innerTopY,
            x + rev + cast * 0.62,
            innerTopY,
            x + rev + cast * 0.62,
            Math.min(y + height, innerTopY + cast * 0.62),
            x + rev,
            Math.min(y + height, innerTopY + cast * 1.15)
          )}
          fill={tokens.shadowUmbra}
          fillOpacity={Math.min(0.72, tokens.shadowUmbraOpacity * 1.05)}
        />
        {tokens.usePencilHatch && (
          <rect
            x={x + rev}
            y={innerTopY}
            width={Math.max(2, innerRightX - (x + rev))}
            height={Math.min(height - rev, cast * 0.85)}
            fill="url(#arch-pencil-hatch)"
          />
        )}

        {/* Deep Ambient Occlusion crease under lintel */}
        <rect
          x={x + rev}
          y={innerTopY}
          width={Math.max(2, innerRightX - (x + rev))}
          height={Math.min(height * 0.25, aoPx * 1.15)}
          fill="url(#arch-ao-top)"
          fillOpacity={Math.min(0.85, tokens.aoOpacity * 1.5)}
        />

        {/* Thin warm-black architectural opening perimeter */}
        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          fill="none"
          stroke={tokens.inkProfile}
          strokeOpacity={tokens.outlineOpacity}
          strokeWidth={tokens.swProfile}
        />
      </g>
    );
  }

  // Projecting masses, cantilevers, stone veneer towers, teak cladding, ACP frames, planters, steps
  const patternUrl =
    matPattern !== 'none' ? `url(#arch-mat-${matPattern})` : undefined;

  return (
    <g pointerEvents="none">
      {/* Monochrome clay wash when Reference 1 SketchUp Clay mode is active */}
      {tokens.monochromeClay && (
        <rect
          x={x + 0.6}
          y={y + 0.6}
          width={Math.max(1, width - 1.2)}
          height={Math.max(1, height - 1.2)}
          fill={profile.role === 'deep-cantilever' ? '#FFFFFF' : '#F4F5F7'}
          fillOpacity={0.82}
        />
      )}

      {/* Procedural stone veneer / warm teak / charcoal ACP / architectural concrete overlay */}
      {patternUrl && !tokens.monochromeClay && (
        <rect
          x={x + 0.5}
          y={y + 0.5}
          width={Math.max(1, width - 1)}
          height={Math.max(1, height - 1)}
          fill={patternUrl}
          fillOpacity={
            matPattern === 'stone-veneer' || matPattern === 'slate-stone'
              ? 0.92
              : matPattern === 'teak-cladding'
                ? 0.88
                : matPattern === 'acp-charcoal'
                  ? 0.90
                  : matPattern === 'stucco'
                    ? 0.5
                    : 0.58
          }
        />
      )}

      {/* Mode colour wash: photoreal daylight warmth / watercolor bleed / marker warmth */}
      {tokens.washOpacity > 0 && (
        <rect x={x + 0.5} y={y + 0.5} width={Math.max(1, width - 1)} height={Math.max(1, height - 1)} fill={tokens.washColor} fillOpacity={tokens.washOpacity} />
      )}
      {mode === 'warm-marker' && (
        <rect x={x + 0.5} y={y + 0.5} width={Math.max(1, width - 1)} height={Math.max(1, height - 1)} fill="url(#arch-marker-streaks)" />
      )}
      {mode === 'watercolor-sheet' && (
        <rect x={x - 1} y={y - 1} width={width + 2} height={height + 2} fill="none" stroke={tokens.washColor} strokeOpacity={0.5} strokeWidth={2.4} />
      )}

      {/* Subtle directional light-to-shade tonal modeling across element face */}
      <rect
        x={x + 0.5}
        y={y + 0.5}
        width={Math.max(1, width * 0.22)}
        height={Math.max(1, height - 1)}
        fill="#FFFDF8"
        fillOpacity={tokens.monochromeClay ? 0.14 : 0.10}
      />
      <rect
        x={x + width - Math.max(2, width * 0.16)}
        y={y + 0.5}
        width={Math.max(2, width * 0.16)}
        height={Math.max(1, height - 1)}
        fill="url(#arch-ao-right)"
        fillOpacity={tokens.monochromeClay ? 0.22 : 0.35}
      />

      {/* Bottom contact AO so masses sit on the slab below, not float */}
      <rect
        x={x + 0.5}
        y={y + height - Math.max(2.5, Math.min(9, height * 0.09))}
        width={Math.max(1, width - 1)}
        height={Math.max(2.5, Math.min(9, height * 0.09))}
        fill="url(#arch-ao-bottom)"
        fillOpacity={tokens.aoOpacity * 0.9}
      />

      {/* Crisp top-left sunlit rim highlight */}
      <polyline
        points={`${x + 1},${y + height - 1} ${x + 1},${y + 1} ${x + width - 1},${y + 1}`}
        fill="none"
        stroke={tokens.monochromeClay ? '#FFFFFF' : light.sunRimColor}
        strokeOpacity={tokens.monochromeClay ? 0.72 : light.sunRimOpacity}
        strokeWidth={0.9}
      />

      {/* Unified thin warm-black architectural silhouette outline */}
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        fill="none"
        stroke={tokens.inkProfile}
        strokeOpacity={tokens.outlineOpacity}
        strokeWidth={
          profile.role === 'deep-cantilever'
            ? tokens.swProfile * 1.08
            : tokens.swDetail
        }
      />
    </g>
  );
}

// ---------------------------------------------------------------------------
// 4. Optional Hand-Rendered Sheet Backdrop, Callout Labels & Title Block (Ref 2)
// ---------------------------------------------------------------------------

export function ArchPaperBackdrop({
  width,
  height,
  mode,
}: {
  width: number;
  height: number;
  mode: RenderFinish2D;
}) {
  const tokens = getFinishTokens(mode);
  const tex = mode === 'sketchup-clay' ? null : getArch2dTextures();
  const fill =
    mode === 'watercolor-sheet'
      ? 'url(#arch-watercolor-paper)'
      : mode === 'hand-rendered' || mode === 'warm-marker' || mode === 'architectural-ink'
        ? 'url(#arch-paper-tooth)'
        : tokens.paperBg;
  const showSheetBorder =
    (mode === 'hand-rendered' || mode === 'watercolor-sheet' || mode === 'warm-marker') &&
    width >= 320 &&
    height >= 260;
  return (
    <g>
      <rect x={0} y={0} width={width} height={height} fill={fill} data-canvas-bg="true" />
      {/* Photoreal Daylight: baked sky + clouds behind the elevation */}
      {mode === 'photoreal-daylight' && tex?.daylightSky && (
        <image
          href={tex.daylightSky}
          x={0}
          y={0}
          width={width}
          height={height}
          preserveAspectRatio="xMidYMin slice"
          data-canvas-bg="true"
        />
      )}
      {mode === 'warm-marker' && (
        <rect x={0} y={0} width={width} height={height} fill="#F2B879" fillOpacity={0.08} pointerEvents="none" />
      )}
      {/* Crisp archival presentation sheet border (paper modes) */}
      {showSheetBorder && (
        <rect
          x={12}
          y={12}
          width={width - 24}
          height={height - 24}
          fill="none"
          stroke={tokens.inkProfile}
          strokeOpacity={0.55}
          strokeWidth={1.1}
          pointerEvents="none"
        />
      )}
    </g>
  );
}

export interface ArchCalloutItem {
  id: string;
  label: string;
  targetX: number;
  targetY: number;
  side: 'left' | 'right';
}

export function ArchCalloutLayer({
  callouts,
  buildingLeft,
  buildingRight,
  canvasWidth,
  canvasHeight,
  mode,
}: {
  callouts: ArchCalloutItem[];
  buildingLeft: number;
  buildingRight: number;
  /** SVG width — labels are clamped inside it so text can never clip off-canvas */
  canvasWidth?: number;
  /** SVG height — right-side labels are lifted clear of the title block */
  canvasHeight?: number;
  mode: RenderFinish2D;
}) {
  if (callouts.length === 0) return null;
  const tokens = getFinishTokens(mode);
  const W = canvasWidth ?? buildingRight + 220;
  const EDGE = 20; // keep text inside the sheet border
  const FONT = 10.5;
  const CHAR_W = 5.9; // approx advance at FONT for Plus Jakarta Sans 500
  const LINE_H = 12.5;

  // Wrap long labels to <=16 chars/line (Ref-2 style stacked callouts), which
  // keeps the label block narrow enough to fit the reserved side gutter.
  const wrap = (label: string): string[] => {
    const words = label.split(' ');
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      if (cur && (cur + ' ' + w).length > 16) {
        lines.push(cur);
        cur = w;
      } else {
        cur = cur ? cur + ' ' + w : w;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  };

  // Resolve label Y per side: right labels lift clear of the title block, then
  // enforce 42px spacing (wrapped two-line labels) by nudging earlier labels up.
  const labelYById = new Map<string, number>();
  for (const sideKey of ['left', 'right'] as const) {
    const group = callouts
      .filter((c) => c.side === sideKey)
      .map((c) => ({
        id: c.id,
        y:
          sideKey === 'right' && canvasHeight
            ? Math.min(c.targetY, canvasHeight - 128)
            : c.targetY,
      }))
      .sort((a, b) => a.y - b.y);
    // Label order == target order (monotonic), so leaders can never cross.
    for (let i = 1; i < group.length; i++) {
      if (group[i].y - group[i - 1].y < 42) group[i].y = group[i - 1].y + 42;
    }
    const maxY = canvasHeight ? canvasHeight - 64 : Infinity;
    for (let i = group.length - 1; i >= 0; i--) {
      const cap = maxY - (group.length - 1 - i) * 42;
      if (group[i].y > cap) group[i].y = cap;
    }
    for (const g of group) labelYById.set(g.id, g.y);
  }

  return (
    <g
      pointerEvents="none"
      fontFamily="'Plus Jakarta Sans', 'Segoe UI', sans-serif"
      fontSize={FONT}
      fontWeight={500}
      fill={tokens.inkProfile}
    >
      {callouts.map((c) => {
        const isLeft = c.side === 'left';
        const lines = wrap(c.label);
        const textW = Math.max(...lines.map((l) => l.length)) * CHAR_W;
        // Label block edge nearest the building; clamped so the whole block
        // stays on-canvas even when the building nearly fills the sheet.
        const labelEdgeX = isLeft
          ? Math.max(EDGE + textW, Math.min(buildingLeft - 36, W - EDGE))
          : Math.min(W - EDGE - textW, Math.max(buildingRight + 36, EDGE));
        const anchorX = isLeft ? labelEdgeX + 10 : labelEdgeX - 10;
        const labelY = labelYById.get(c.id) ?? c.targetY;
        const ctrlX = (anchorX + c.targetX) / 2;
        const ctrlY = (labelY + c.targetY) / 2 + (isLeft ? 8 : -8);
        const arrowDir = isLeft ? -1 : 1;
        const firstLineY =
          labelY + 3.5 - ((lines.length - 1) * LINE_H) / 2;

        return (
          <g key={c.id}>
            {/* Hand-drawn curved architectural leader arrow */}
            <path
              d={`M ${anchorX} ${labelY - 2} Q ${ctrlX} ${ctrlY} ${c.targetX} ${c.targetY}`}
              fill="none"
              stroke={tokens.inkDetail}
              strokeWidth={0.95}
            />
            <polyline
              points={`${c.targetX + arrowDir * 5},${c.targetY - 2.8} ${c.targetX},${c.targetY} ${c.targetX + arrowDir * 4.5},${c.targetY + 3.2}`}
              fill="none"
              stroke={tokens.inkDetail}
              strokeWidth={0.95}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <text
              x={labelEdgeX}
              y={firstLineY}
              fill={tokens.inkProfile}
              fontFamily="'Plus Jakarta Sans', 'Segoe UI', sans-serif"
              fontSize={FONT}
              fontWeight={500}
              textAnchor={isLeft ? 'end' : 'start'}
            >
              {lines.map((line, li) => (
                <tspan key={li} x={labelEdgeX} dy={li === 0 ? 0 : LINE_H}>
                  {line}
                </tspan>
              ))}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export function ArchTitleBlock({
  width,
  height,
  projectName,
  dateLabel,
  authorName,
  mode,
}: {
  width: number;
  height: number;
  projectName: string;
  dateLabel: string;
  authorName: string;
  mode: RenderFinish2D;
}) {
  if (width < 420 || height < 300) return null;
  const tokens = getFinishTokens(mode);
  const boxW = 192;
  const boxH = 54;
  const bx = width - boxW - 22;
  const by = height - boxH - 40;

  return (
    <g pointerEvents="none" fontFamily="'Plus Jakarta Sans', sans-serif">
      <rect
        x={bx}
        y={by}
        width={boxW}
        height={boxH}
        fill={tokens.paperBg}
        fillOpacity={0.96}
        stroke={tokens.inkProfile}
        strokeWidth={1.1}
      />
      <line x1={bx} y1={by + 18} x2={bx + boxW} y2={by + 18} stroke={tokens.inkDetail} strokeWidth={0.65} />
      <line x1={bx} y1={by + 36} x2={bx + boxW} y2={by + 36} stroke={tokens.inkDetail} strokeWidth={0.65} />
      <text x={bx + 7} y={by + 12.5} fontSize={9.5} fill={tokens.inkProfile}>
        <tspan fontWeight={700}>PROJECT: </tspan>
        <tspan>{projectName}</tspan>
      </text>
      <text x={bx + 7} y={by + 30.5} fontSize={9.5} fill={tokens.inkProfile}>
        <tspan fontWeight={700}>DATE: </tspan>
        <tspan>{dateLabel}</tspan>
      </text>
      <text x={bx + 7} y={by + 48.5} fontSize={9.5} fill={tokens.inkProfile}>
        <tspan fontWeight={700}>DRAWN BY: </tspan>
        <tspan>{authorName}</tspan>
      </text>
    </g>
  );
}