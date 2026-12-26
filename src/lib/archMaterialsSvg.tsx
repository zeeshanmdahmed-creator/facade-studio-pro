/**
 * Procedural Architectural SVG Material Library & 2.5D Shadow/AO Compositor
 *
 * Delivers both Reference 1 (SketchUp Clay / Crisp Sun) and Reference 2
 * (Hand-Rendered Contemporary Facade) using 100% deterministic vector SVG <defs>
 * (no browser-dependent <filter> IDs).
 *
 * Wave 2 Upgrades:
 * - Crisp 100% opacity baked textures (no blurry double-layering).
 * - True `multiply` cast shadows for rich, deep material interaction.
 * - 4-Layer "Interior Depth" 2D Glazing with staircase silhouettes & CAD ticks.
 * - 4-Tier Depth-Plane Stroke Hierarchy with hand-drafted corner overshoots.
 * - Orthogonal elbow leaders for architectural-ink/clay callouts.
 */

import { createContext, useContext, type ReactNode } from 'react';
import {
  ARCH_WAVE1_PATTERNS,
  ArchMaterialPatternId,
  ArchSunSettings,
  LightingMode2D,
  RenderFinish2D,
  computeArchDepthGeometry,
  getFinishTokens,
  getLampFixtureProfile,
  getLightingTokens,
  isSlatShadowKind,
  isVanishingCavityKind,
  quadPoints,
  resolveArchMaterialPattern,
  classifyElementDepthPlane,
  getDepthPlaneStyle,
} from './archDepthEngine';
import { getArch2dTextures } from './arch2dTextures';

// ---------------------------------------------------------------------------
// 0. Per-canvas SVG def-ID scoping (duplicate-ID fix)
// ---------------------------------------------------------------------------
// Every ElevationCanvas instance provides its own prefix (React useId), so
// the ~77 shared <defs> ids (patterns/gradients) never collide when several
// canvases share one document (main canvas + 4-Side sheet + thumbnails) and
// each url(#…) ref resolves inside its own canvas. With no provider (single
// standalone/exported SVG) ids stay unprefixed and the file is self-contained.
const ArchSvgIdContext = createContext<string>('');

export function ArchSvgIdScope({
  prefix,
  children,
}: {
  prefix: string;
  children: ReactNode;
}) {
  return (
    <ArchSvgIdContext.Provider value={prefix}>{children}</ArchSvgIdContext.Provider>
  );
}

/** Returns an id-namespacing function for the enclosing canvas instance. */
export function useArchSvgId(): (id: string) => string {
  const prefix = useContext(ArchSvgIdContext);
  return (id: string) => (prefix ? `${prefix}-${id}` : id);
}

/** Namespaces an id with an explicit prefix (plain-function renderers). */
export function archSvgId(prefix: string | undefined, id: string): string {
  return prefix ? `${prefix}-${id}` : id;
}

/** `url(#…)` paint reference for a namespaced def id. */
export function archSvgUrl(
  uid: (id: string) => string,
  id: string
): string {
  return `url(#${uid(id)})`;
}

// ---------------------------------------------------------------------------
// 1. Centralized SVG <defs> Material & Shading Library
// ---------------------------------------------------------------------------

interface ArchMaterialDefsProps {
  pxPerInch: number;
  originX: number;
  originY: number;
  mode: RenderFinish2D;
}

export function ArchMaterialDefs({
  pxPerInch,
  originX,
  originY,
  mode,
}: ArchMaterialDefsProps) {
  const uid = useArchSvgId();
  // NaN guards: a corrupt scale/origin must not poison pattern transforms.
  const safePxPerInch = Number.isFinite(pxPerInch) && pxPerInch > 0 ? pxPerInch : 1;
  const safeOriginX = Number.isFinite(originX) ? originX : 0;
  const safeOriginY = Number.isFinite(originY) ? originY : 0;
  const s = Math.max(0.36, Math.min(1.05, safePxPerInch / 3.6));
  const isClay = mode === 'sketchup-clay';
  const tex = isClay ? null : getArch2dTextures();

  // Irregular multi-course ashlar stone veneer layout
  const stoneCourses = [
    { y: 0, h: 13, blocks: [{ x: 0, w: 46, fill: '#D5D1C8', cleft: true }, { x: 46, w: 30, fill: '#BEB9AE' }, { x: 76, w: 64, fill: '#DDD9D0', cleft: true }] },
    { y: 13, h: 18, blocks: [{ x: 0, w: 26, fill: '#C8C2B8' }, { x: 26, w: 58, fill: '#E3DFD7', cleft: true }, { x: 84, w: 34, fill: '#B4AEA3' }, { x: 118, w: 22, fill: '#D2CDC3' }] },
    { y: 31, h: 12, blocks: [{ x: 0, w: 54, fill: '#BCB6AB', cleft: true }, { x: 54, w: 44, fill: '#DBD7CE' }, { x: 98, w: 42, fill: '#C7C1B6' }] },
    { y: 43, h: 20, blocks: [{ x: 0, w: 36, fill: '#E1DDD5', cleft: true }, { x: 36, w: 48, fill: '#C6C0B5' }, { x: 84, w: 56, fill: '#D8D3C9', cleft: true }] },
    { y: 63, h: 14, blocks: [{ x: 0, w: 20, fill: '#B7B1A6' }, { x: 20, w: 52, fill: '#D4CFC5', cleft: true }, { x: 72, w: 38, fill: '#E2DED6' }, { x: 110, w: 30, fill: '#C0BAB0' }] },
    { y: 77, h: 19, blocks: [{ x: 0, w: 62, fill: '#CCC6BC', cleft: true }, { x: 62, w: 32, fill: '#B2ACA1' }, { x: 94, w: 46, fill: '#DFDBD2', cleft: true }] },
    { y: 96, h: 16, blocks: [{ x: 0, w: 38, fill: '#DCD8CF' }, { x: 38, w: 60, fill: '#C3BDB2', cleft: true }, { x: 98, w: 42, fill: '#D5D0C6' }] },
  ];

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
      {/* 1. Stone Veneer */}
      <pattern id={uid('arch-mat-stone-veneer')} width={140} height={112} patternUnits="userSpaceOnUse" patternTransform={`translate(${safeOriginX.toFixed(1)}, ${safeOriginY.toFixed(1)}) scale(${s.toFixed(3)})`}>
        {tex?.stoneVeneer && !isClay ? (
          <image href={tex.stoneVeneer} width={140} height={112} opacity={1} preserveAspectRatio="none" />
        ) : (
          <g>
            <rect width={140} height={112} fill="#6C665D" />
            {stoneCourses.map((course, ci) =>
              course.blocks.map((blk, bi) => (
                <g key={`st-${ci}-${bi}`}>
                  <rect x={blk.x + 0.7} y={course.y + 0.7} width={Math.max(2, blk.w - 1.4)} height={Math.max(2, course.h - 1.4)} fill={blk.fill} rx={0.5} />
                  <line x1={blk.x + 1.2} y1={course.y + 1.3} x2={blk.x + blk.w - 1.4} y2={course.y + 1.3} stroke="#F7F5F0" strokeOpacity={0.62} strokeWidth={0.9} />
                  <rect x={blk.x + 0.7} y={course.y + course.h - 2.3} width={Math.max(2, blk.w - 1.4)} height={1.6} fill="#4E4840" fillOpacity={0.34} />
                  <rect x={blk.x + blk.w - 2.1} y={course.y + 0.7} width={1.4} height={Math.max(2, course.h - 1.4)} fill="#4E4840" fillOpacity={0.22} />
                  {blk.cleft && (
                    <>
                      <path d={`M ${blk.x + 4} ${course.y + course.h * 0.45} Q ${blk.x + blk.w * 0.5} ${course.y + course.h * 0.36} ${blk.x + blk.w - 4} ${course.y + course.h * 0.52}`} fill="none" stroke="#635D54" strokeOpacity={0.26} strokeWidth={0.7} />
                      <line x1={blk.x + blk.w * 0.18} y1={course.y + course.h * 0.72} x2={blk.x + blk.w * 0.76} y2={course.y + course.h * 0.68} stroke="#FFFFFF" strokeOpacity={0.28} strokeWidth={0.55} />
                    </>
                  )}
                </g>
              ))
            )}
          </g>
        )}
      </pattern>

      {/* 2. Teak Cladding */}
      <pattern id={uid('arch-mat-teak-cladding')} width={160} height={64} patternUnits="userSpaceOnUse" patternTransform={`translate(${safeOriginX.toFixed(1)}, ${safeOriginY.toFixed(1)}) scale(${s.toFixed(3)})`}>
        {tex?.teakWood && !isClay ? (
          <image href={tex.teakWood} width={160} height={64} opacity={1} preserveAspectRatio="none" />
        ) : (
          <g>
            <rect width={160} height={64} fill="#9C6E47" />
            {teakPlanks.map((p, idx) => (
              <g key={`tk-${idx}`}>
                <rect x={0} y={p.y} width={160} height={p.h} fill={p.fill} />
                <line x1={0} y1={p.y + 0.9} x2={160} y2={p.y + 0.9} stroke="#F3D6B3" strokeOpacity={0.28} strokeWidth={0.65} />
                <path d={`M 0 ${p.y + p.grainY} Q 42 ${p.y + p.grainY - 0.9} 86 ${p.y + p.grainY + 0.4} T 160 ${p.y + p.grainY - 0.2}`} fill="none" stroke="#57351B" strokeOpacity={0.26} strokeWidth={0.65} />
                <path d={`M 12 ${p.y + p.h * 0.72} Q 68 ${p.y + p.h * 0.62} 126 ${p.y + p.h * 0.75}`} fill="none" stroke="#E9C69C" strokeOpacity={0.20} strokeWidth={0.5} />
                <line x1={0} y1={p.y + p.h - 0.35} x2={160} y2={p.y + p.h - 0.35} stroke="#452A15" strokeOpacity={0.68} strokeWidth={0.85} />
                <line x1={p.joint} y1={p.y + 0.5} x2={p.joint} y2={p.y + p.h - 0.5} stroke="#4A2E17" strokeOpacity={0.34} strokeWidth={0.65} />
              </g>
            ))}
          </g>
        )}
      </pattern>

      {/* 3. ACP Charcoal */}
      <pattern id={uid('arch-mat-acp-charcoal')} width={96} height={84} patternUnits="userSpaceOnUse" patternTransform={`translate(${safeOriginX.toFixed(1)}, ${safeOriginY.toFixed(1)}) scale(${s.toFixed(3)})`}>
        {tex?.acpCharcoal && !isClay ? (
          <image href={tex.acpCharcoal} width={96} height={84} opacity={1} preserveAspectRatio="none" />
        ) : (
          <g>
            <rect width={96} height={84} fill="#4A4E53" />
            <rect x={0} y={0} width={48} height={42} fill="#53575D" fillOpacity={0.45} />
            <rect x={48} y={42} width={48} height={42} fill="#3C4045" fillOpacity={0.42} />
            {[7, 17, 29, 38, 49, 61, 73].map((gy, gi) => (
              <line key={`acp-g-${gi}`} x1={0} y1={gy} x2={96} y2={gy} stroke={gi % 2 === 0 ? '#FFFFFF' : '#1E2023'} strokeOpacity={gi % 2 === 0 ? 0.045 : 0.08} strokeWidth={0.75} />
            ))}
            <line x1={0} y1={42} x2={96} y2={42} stroke="#23262A" strokeWidth={1.35} />
            <line x1={0} y1={43.2} x2={96} y2={43.2} stroke="#FFFFFF" strokeOpacity={0.14} strokeWidth={0.55} />
            <line x1={48} y1={0} x2={48} y2={84} stroke="#23262A" strokeWidth={1.35} />
            <line x1={49.2} y1={0} x2={49.2} y2={84} stroke="#FFFFFF" strokeOpacity={0.12} strokeWidth={0.55} />
            <line x1={0} y1={0.5} x2={96} y2={0.5} stroke="#23262A" strokeWidth={1.1} />
          </g>
        )}
      </pattern>

      {/* 4. Architectural Concrete */}
      <pattern id={uid('arch-mat-concrete')} width={76} height={56} patternUnits="userSpaceOnUse" patternTransform={`translate(${safeOriginX.toFixed(1)}, ${safeOriginY.toFixed(1)}) scale(${s.toFixed(3)})`}>
        {tex?.concrete && !isClay ? (
          <image href={tex.concrete} width={76} height={56} opacity={1} preserveAspectRatio="none" />
        ) : (
          <g>
            <rect width={76} height={56} fill="#E4E0D8" fillOpacity={0.35} />
            <rect x={0} y={0} width={38} height={28} fill="#D5D0C6" fillOpacity={0.22} />
            <rect x={38} y={28} width={38} height={28} fill="#CBC5BA" fillOpacity={0.18} />
            <line x1={0} y1={28} x2={76} y2={28} stroke="#8A8378" strokeOpacity={0.22} strokeWidth={0.65} />
            <line x1={38} y1={0} x2={38} y2={56} stroke="#8A8378" strokeOpacity={0.18} strokeWidth={0.6} />
            <circle cx={8} cy={8} r={0.85} fill="#6F695F" fillOpacity={0.38} />
            <circle cx={30} cy={8} r={0.85} fill="#6F695F" fillOpacity={0.38} />
            <circle cx={46} cy={36} r={0.85} fill="#6F695F" fillOpacity={0.38} />
            <circle cx={68} cy={36} r={0.85} fill="#6F695F" fillOpacity={0.38} />
            <circle cx={19} cy={19} r={0.55} fill="#5C564E" fillOpacity={0.25} />
            <circle cx={58} cy={14} r={0.6} fill="#5C564E" fillOpacity={0.22} />
            <circle cx={22} cy={44} r={0.6} fill="#5C564E" fillOpacity={0.24} />
            <circle cx={62} cy={49} r={0.55} fill="#FFFFFF" fillOpacity={0.35} />
          </g>
        )}
      </pattern>

      {/* Wave 2: New Material Patterns */}
      <pattern id={uid('arch-mat-teak-vertical-slats')} width={64} height={64} patternUnits="userSpaceOnUse" patternTransform={`translate(${safeOriginX.toFixed(1)}, ${safeOriginY.toFixed(1)}) scale(${s.toFixed(3)})`}>
        {tex?.teakVerticalSlats && !isClay ? (
          <image href={tex.teakVerticalSlats} width={64} height={64} opacity={1} preserveAspectRatio="none" />
        ) : (
          <g>
            <rect width={64} height={64} fill="#3A2212" />
            {[0, 16, 32, 48].map(vx => (
              <rect key={`tvs-${vx}`} x={vx} y={0} width={12} height={64} fill="#9C6E47" />
            ))}
          </g>
        )}
      </pattern>

      <pattern id={uid('arch-mat-exposed-brick')} width={96} height={96} patternUnits="userSpaceOnUse" patternTransform={`translate(${safeOriginX.toFixed(1)}, ${safeOriginY.toFixed(1)}) scale(${s.toFixed(3)})`}>
        {tex?.exposedBrick && !isClay ? (
          <image href={tex.exposedBrick} width={96} height={96} opacity={1} preserveAspectRatio="none" />
        ) : (
          <g>
            <rect width={96} height={96} fill="#A65E4D" />
            {Array.from({ length: 12 }).map((_, i) => (
              <g key={`brk-${i}`}>
                <line x1={0} y1={i * 8} x2={96} y2={i * 8} stroke="#D1C7B8" strokeWidth={1.2} />
                {[0, 24, 48, 72].map(bx => (
                  <line key={`brk-v-${i}-${bx}`} x1={bx + (i % 2 === 0 ? 0 : 12)} y1={i * 8} x2={bx + (i % 2 === 0 ? 0 : 12)} y2={i * 8 + 8} stroke="#D1C7B8" strokeWidth={1.2} />
                ))}
              </g>
            ))}
          </g>
        )}
      </pattern>

      <pattern id={uid('arch-mat-terracotta-breeze')} width={64} height={64} patternUnits="userSpaceOnUse" patternTransform={`translate(${safeOriginX.toFixed(1)}, ${safeOriginY.toFixed(1)}) scale(${s.toFixed(3)})`}>
        {tex?.terracottaBreeze && !isClay ? (
          <image href={tex.terracottaBreeze} width={64} height={64} opacity={1} preserveAspectRatio="none" />
        ) : (
          <g>
            <rect width={64} height={64} fill="#C27A5B" />
            {[8, 24, 40, 56].map(cx =>
              [8, 24, 40, 56].map(cy => (
                <circle key={`tb-${cx}-${cy}`} cx={cx} cy={cy} r={5} fill="#2A2420" />
              ))
            )}
          </g>
        )}
      </pattern>

      <pattern id={uid('arch-mat-concrete-stipple')} width={96} height={96} patternUnits="userSpaceOnUse" patternTransform={`translate(${safeOriginX.toFixed(1)}, ${safeOriginY.toFixed(1)}) scale(${s.toFixed(3)})`}>
        {tex?.concreteStipple && !isClay ? (
          <image href={tex.concreteStipple} width={96} height={96} opacity={1} preserveAspectRatio="none" />
        ) : (
          <g>
            <rect width={96} height={96} fill="#D5D0C6" />
            {Array.from({ length: 40 }).map((_, i) => (
              <circle key={`cs-${i}`} cx={(i * 17) % 96} cy={(i * 23) % 96} r={0.8} fill="#6F695F" fillOpacity={0.4} />
            ))}
          </g>
        )}
      </pattern>

      {/* 5. Glass Curtain */}
      <pattern id={uid('arch-mat-glass-curtain')} width={48} height={64} patternUnits="userSpaceOnUse" patternTransform={`translate(${safeOriginX.toFixed(1)}, ${safeOriginY.toFixed(1)}) scale(${s.toFixed(3)})`}>
        <rect width={48} height={64} fill={isClay ? '#8B919A' : '#737D84'} fillOpacity={isClay ? 0.22 : 0.24} />
        {!isClay && [4, 11, 18, 27, 35, 42].map((cx, ci) => (
          <rect key={`drape-${ci}`} x={cx} y={0} width={3.4} height={64} fill={ci % 2 === 0 ? '#FFFFFF' : '#2E353B'} fillOpacity={ci % 2 === 0 ? 0.11 : 0.08} />
        ))}
        <polygon points="0,0 18,0 4,64 -10,64" fill="#FFFFFF" fillOpacity={isClay ? 0.16 : 0.18} />
        <polygon points="26,0 32,0 18,64 12,64" fill="#FFFFFF" fillOpacity={isClay ? 0.08 : 0.10} />
      </pattern>

      {/* 6. Pencil Hatch */}
      <pattern id={uid('arch-pencil-hatch')} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(42)">
        <line x1={0} y1={0} x2={0} y2={6} stroke="#28231D" strokeOpacity={0.14} strokeWidth={0.75} />
        <line x1={3} y1={0} x2={3} y2={6} stroke="#28231D" strokeOpacity={0.07} strokeWidth={0.55} />
      </pattern>

      {/* 7. Paper Tooth */}
      <pattern id={uid('arch-paper-tooth')} width={32} height={32} patternUnits="userSpaceOnUse">
        <rect width={32} height={32} fill="#F6F2E8" />
        <line x1={0} y1={8} x2={32} y2={8} stroke="#E8E1D2" strokeOpacity={0.35} strokeWidth={0.5} />
        <line x1={12} y1={0} x2={12} y2={32} stroke="#EAE3D5" strokeOpacity={0.30} strokeWidth={0.5} />
        <circle cx={5} cy={5} r={0.55} fill="#C8BFA9" fillOpacity={0.28} />
        <circle cx={21} cy={13} r={0.5} fill="#C8BFA9" fillOpacity={0.24} />
        <circle cx={9} cy={25} r={0.55} fill="#C8BFA9" fillOpacity={0.22} />
        <circle cx={27} cy={27} r={0.5} fill="#FFFFFF" fillOpacity={0.4} />
      </pattern>

      {/* 7b-7e. Baked Fallbacks */}
      <pattern id={uid('arch-mat-slate-stone')} width={128} height={96} patternUnits="userSpaceOnUse" patternTransform={`translate(${safeOriginX.toFixed(1)}, ${safeOriginY.toFixed(1)}) scale(${s.toFixed(3)})`}>
        {tex?.slateStone && !isClay ? <image href={tex.slateStone} width={128} height={96} opacity={1} preserveAspectRatio="none" /> : <rect width={128} height={96} fill="#4A4F55" />}
      </pattern>
      <pattern id={uid('arch-mat-stucco')} width={80} height={80} patternUnits="userSpaceOnUse" patternTransform={`translate(${safeOriginX.toFixed(1)}, ${safeOriginY.toFixed(1)}) scale(${s.toFixed(3)})`}>
        {tex?.stucco && !isClay ? <image href={tex.stucco} width={80} height={80} opacity={1} preserveAspectRatio="none" /> : <rect width={80} height={80} fill="#F2EFE8" fillOpacity={0.4} />}
      </pattern>
      <pattern id={uid('arch-watercolor-paper')} width={96} height={96} patternUnits="userSpaceOnUse">
        <rect width={96} height={96} fill="#F5F2EA" />
        {tex?.watercolorPaper && <image href={tex.watercolorPaper} x={0} y={0} width={96} height={96} preserveAspectRatio="none" />}
      </pattern>
      <pattern id={uid('arch-marker-streaks')} width={64} height={18} patternUnits="userSpaceOnUse">
        <rect width={64} height={9} fill="#FFFFFF" fillOpacity={0.05} />
        <rect y={9} width={64} height={9} fill="#8A5A2B" fillOpacity={0.04} />
        <line x1={0} y1={9} x2={64} y2={9} stroke="#7A4A21" strokeOpacity={0.16} strokeWidth={1.1} />
      </pattern>

      {/* 8. Ambient Occlusion Gradients */}
      <linearGradient id={uid('arch-ao-top')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#1D1914" stopOpacity="0.46" />
        <stop offset="45%" stopColor="#1D1914" stopOpacity="0.16" />
        <stop offset="100%" stopColor="#1D1914" stopOpacity="0" />
      </linearGradient>
      <linearGradient id={uid('arch-ao-left')} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#1D1914" stopOpacity="0.34" />
        <stop offset="50%" stopColor="#1D1914" stopOpacity="0.10" />
        <stop offset="100%" stopColor="#1D1914" stopOpacity="0" />
      </linearGradient>
      <linearGradient id={uid('arch-ao-bottom')} x1="0" y1="1" x2="0" y2="0">
        <stop offset="0%" stopColor="#1D1914" stopOpacity="0.38" />
        <stop offset="55%" stopColor="#1D1914" stopOpacity="0.10" />
        <stop offset="100%" stopColor="#1D1914" stopOpacity="0" />
      </linearGradient>
      <linearGradient id={uid('arch-ao-right')} x1="1" y1="0" x2="0" y2="0">
        <stop offset="0%" stopColor="#1D1914" stopOpacity="0.22" />
        <stop offset="100%" stopColor="#1D1914" stopOpacity="0" />
      </linearGradient>

      {/* 9. Soffit & LED Glow */}
      <linearGradient id={uid('arch-soffit-grad')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#201C18" stopOpacity="0.68" />
        <stop offset="100%" stopColor="#3B352F" stopOpacity="0.40" />
      </linearGradient>
      <radialGradient id={uid('arch-led-glow')} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#FFFDF5" stopOpacity="0.96" />
        <stop offset="38%" stopColor="#FBE5B8" stopOpacity="0.62" />
        <stop offset="100%" stopColor="#FBE5B8" stopOpacity="0" />
      </radialGradient>
      <linearGradient id={uid('arch-led-cone')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#FFF7DC" stopOpacity="0.85" />
        <stop offset="35%" stopColor="#FCD89A" stopOpacity="0.34" />
        <stop offset="100%" stopColor="#FCD89A" stopOpacity="0" />
      </linearGradient>

      {/* 10. Glazing & Environment Gradients */}
      <linearGradient id={uid('arch-clay-glass')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#565D66" stopOpacity="0.92" />
        <stop offset="100%" stopColor="#7A818B" stopOpacity="0.85" />
      </linearGradient>
      <linearGradient id={uid('arch-glass-room-warm')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#232833" stopOpacity="0.88" />
        <stop offset="34%" stopColor="#6B5638" stopOpacity="0.72" />
        <stop offset="72%" stopColor="#F2B968" stopOpacity="0.82" />
        <stop offset="100%" stopColor="#FFD894" stopOpacity="0.9" />
      </linearGradient>
      <linearGradient id={uid('arch-glass-room-depth')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#18212A" stopOpacity="0.95" />
        <stop offset="30%" stopColor="#3B4652" stopOpacity="0.85" />
        <stop offset="100%" stopColor="#8A7E6E" stopOpacity="0.75" />
      </linearGradient>
      <linearGradient id={uid('arch-glass-sky-tint')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#8BA4B5" stopOpacity="0.45" />
        <stop offset="100%" stopColor="#DCEEF9" stopOpacity="0.15" />
      </linearGradient>
      <linearGradient id={uid('arch-lamp-cone-down')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#FFF2C6" stopOpacity="0.88" />
        <stop offset="38%" stopColor="#F9C972" stopOpacity="0.40" />
        <stop offset="100%" stopColor="#F4B24A" stopOpacity="0" />
      </linearGradient>
      <linearGradient id={uid('arch-lamp-cone-up')} x1="0" y1="1" x2="0" y2="0">
        <stop offset="0%" stopColor="#FFF2C6" stopOpacity="0.82" />
        <stop offset="40%" stopColor="#F9C972" stopOpacity="0.34" />
        <stop offset="100%" stopColor="#F4B24A" stopOpacity="0" />
      </linearGradient>
      <linearGradient id={uid('arch-lamp-linear-cove')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#FFF4CE" stopOpacity="0.92" />
        <stop offset="28%" stopColor="#F8C86E" stopOpacity="0.46" />
        <stop offset="100%" stopColor="#F5B85B" stopOpacity="0" />
      </linearGradient>
      <linearGradient id={uid('arch-glass-room-day')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#14181D" stopOpacity="0.62" />
        <stop offset="38%" stopColor="#2C3138" stopOpacity="0.34" />
        <stop offset="100%" stopColor="#4A4640" stopOpacity="0.22" />
      </linearGradient>
      <linearGradient id={uid('arch-sky-golden')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#E6D2B8" />
        <stop offset="58%" stopColor="#F3E4CD" />
        <stop offset="100%" stopColor="#F7F0E3" />
      </linearGradient>
      <linearGradient id={uid('arch-sky-dusk')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#1A2438" />
        <stop offset="56%" stopColor="#2B3952" />
        <stop offset="100%" stopColor="#4A5468" />
      </linearGradient>
      <linearGradient id={uid('arch-warm-marker-bg')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#FCF8EE" />
        <stop offset="78%" stopColor="#FAF3E2" />
        <stop offset="100%" stopColor="#F4EBD5" />
      </linearGradient>
      <pattern id={uid('arch-paper-watercolor')} width={192} height={192} patternUnits="userSpaceOnUse">
        {tex?.watercolorPaper ? (
          <image href={tex.watercolorPaper} x={0} y={0} width={192} height={192} preserveAspectRatio="none" />
        ) : (
          <rect width={192} height={192} fill="#F5F2EA" />
        )}
      </pattern>
      <linearGradient id={uid('arch-marker-ground-wash')} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#B8AB94" stopOpacity="0.36" />
        <stop offset="55%" stopColor="#D5CAB7" stopOpacity="0.16" />
        <stop offset="100%" stopColor="#FAF5E8" stopOpacity="0" />
      </linearGradient>
      <radialGradient id={uid('arch-watercolor-wash')} cx="50%" cy="55%" r="52%">
        <stop offset="0%" stopColor="#CFC9BC" stopOpacity="0.52" />
        <stop offset="68%" stopColor="#DCD7CB" stopOpacity="0.32" />
        <stop offset="100%" stopColor="#F4F1EA" stopOpacity="0" />
      </radialGradient>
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
  vanishX?: number;
  horizonY?: number;
  hideSoffitLeds?: boolean;
  isOnSetbackFloor?: boolean;
}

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
  const uid = useArchSvgId();
  // NaN guards (width/height/x/y/scale): render nothing rather than NaN coords.
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(pxPerInch) ||
    width <= 0 ||
    height <= 0 ||
    pxPerInch <= 0
  ) {
    return null;
  }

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
  const { profile, sunFromLeft, returnDx, soffitDy, shadowDx, shadowDy, aoPx } = geo;
  const dir = sunFromLeft ? 1 : -1;
  const signedReturnDx = returnDx * dir;
  const baseFill = tokens.monochromeClay ? '#FFFFFF' : color;
  const multiplyStyle = tokens.monochromeClay ? undefined : { mixBlendMode: 'multiply' as const };

  if (profile.role === 'open-screen') {
    if (shadowDy <= 0) return null;
    const isPergola = /pergola|rafters/.test(kind.toLowerCase());
    const isSlatScreen = /slat|louver|screen|fins|jaali|brise-soleil|mashrabiya/.test(kind.toLowerCase());

    if (isSlatShadowKind(kind) && width >= 14 && height >= 10) {
      const horiz = /pergola|rafters|horizontal-slat/.test(kind);
      const isVertical = /vertical|fin|slit|shutter|oculus/.test(kind);
      const stripes = Math.max(4, Math.min(14, Math.round((horiz ? width : height) / Math.max(7, 9 * pxPerInch))));
      const op = tokens.shadowUmbraOpacity * (tokens.monochromeClay ? 0.5 : 0.72);

      if (isVertical) {
        const bars = Math.max(4, Math.round(width / Math.max(4, 6 * pxPerInch)));
        return (
          <g pointerEvents="none" style={multiplyStyle}>
            {Array.from({ length: bars }).map((_, i) => {
              const sx = x + (i / bars) * width;
              const sw = (width / bars) * 0.45;
              return (
                <polygon
                  key={`v-slat-sh-${i}`}
                  points={quadPoints(sx + shadowDx * 0.85, y + shadowDy * 0.85, sx + sw + shadowDx * 0.85, y + shadowDy * 0.85, sx + sw + shadowDx * 0.85, y + height + shadowDy * 0.85, sx + shadowDx * 0.85, y + height + shadowDy * 0.85)}
                  fill={tokens.shadowUmbra}
                  fillOpacity={op}
                />
              );
            })}
          </g>
        );
      }

      return (
        <g pointerEvents="none" style={multiplyStyle}>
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
            const sideEdgeX = sunFromLeft ? x + width : x;
            const startX = sunFromLeft ? x + width * 0.15 : x + width * 0.85;
            return (
              <polygon
                key={`slat-sh-${i}`}
                points={quadPoints(startX, sy, sideEdgeX, sy, sideEdgeX + shadowDx * 0.8, sy + shadowDy * 0.8, startX + shadowDx * 0.8, sy + sh + shadowDy * 0.8)}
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
      const sideX = sunFromLeft ? x + width : x;
      return (
        <g pointerEvents="none" style={multiplyStyle}>
          <polygon
            points={quadPoints(sideX, y + 2, sideX + shadowDx * 0.65, y + shadowDy * 0.65, sideX + shadowDx * 0.65, y + height + shadowDy * 0.65, sideX, y + height)}
            fill={tokens.shadowUmbra}
            fillOpacity={tokens.shadowUmbraOpacity * 0.68}
          />
          <polygon
            points={quadPoints(x, y + height, x + width, y + height, x + width + shadowDx * 0.65, y + height + shadowDy * 0.65, x + shadowDx * 0.65, y + height + shadowDy * 0.65)}
            fill={tokens.shadowUmbra}
            fillOpacity={tokens.shadowUmbraOpacity * 0.72}
          />
        </g>
      );
    }

    return (
      <g pointerEvents="none" style={multiplyStyle}>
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

  if (profile.role === 'botanical') {
    if (!profile.castsShadow) return null;
    return (
      <g pointerEvents="none" style={multiplyStyle}>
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

  if (profile.role === 'recessed-opening') {
    if (tokens.hideMassingOutlines) return null;
    return (
      <g pointerEvents="none">
        <rect x={x - 0.7} y={y - 0.7} width={width + 1.4} height={height + 1.4} fill="none" stroke={tokens.inkProfile} strokeOpacity={0.28} strokeWidth={tokens.swDetail} />
      </g>
    );
  }

  if (profile.role === 'flush-accent') {
    return (
      <g pointerEvents="none" style={multiplyStyle}>
        <rect
          x={x + (shadowDx < 0 ? Math.min(-1, shadowDx * 0.45) : Math.max(1, shadowDx * 0.45))}
          y={y + Math.max(1, shadowDy * 0.45)}
          width={width}
          height={height}
          fill={tokens.shadowUmbra}
          fillOpacity={tokens.shadowUmbraOpacity * 0.55}
        />
      </g>
    );
  }

  const isCircular = (kind === 'window' && style === 'circular') || kind === 'round-window' || kind === 'circular-vent';
  if (isCircular) {
    const cx = x + width / 2;
    const cy = y + height / 2;
    return (
      <g pointerEvents="none">
        <ellipse cx={cx + shadowDx} cy={cy + shadowDy} rx={width / 2} ry={height / 2} fill={tokens.shadowUmbra} fillOpacity={tokens.shadowUmbraOpacity} style={multiplyStyle} />
        <ellipse cx={cx + signedReturnDx} cy={cy + soffitDy} rx={width / 2} ry={height / 2} fill={baseFill} stroke={tokens.inkProfile} strokeWidth={tokens.swHairline} />
        <ellipse cx={cx + signedReturnDx} cy={cy + soffitDy} rx={width / 2} ry={height / 2} fill={tokens.shadowUmbra} fillOpacity={tokens.soffitShadeOpacity} />
      </g>
    );
  }

  const sideEdgeX = sunFromLeft ? x + width : x;
  const sideFace = quadPoints(sideEdgeX, y, sideEdgeX + signedReturnDx, y + soffitDy, sideEdgeX + signedReturnDx, y + height + soffitDy, sideEdgeX, y + height);
  const bottomSoffit = quadPoints(x, y + height, x + width, y + height, x + width + signedReturnDx, y + height + soffitDy, x + signedReturnDx, y + height + soffitDy);

  const hasSideShadow = Math.abs(shadowDx) > returnDx + 0.5;
  const hasBottomShadow = shadowDy > soffitDy + 0.5 || hasSideShadow;
  const castSide = quadPoints(sideEdgeX + signedReturnDx, y + soffitDy, sideEdgeX + shadowDx, y + shadowDy, sideEdgeX + shadowDx, y + height + shadowDy, sideEdgeX + signedReturnDx, y + height + soffitDy);
  const castBottom = quadPoints(x + signedReturnDx, y + height + soffitDy, x + width + signedReturnDx, y + height + soffitDy, x + width + shadowDx, y + height + shadowDy, x + shadowDx, y + height + shadowDy);
  const penumbraBottom = quadPoints(x + signedReturnDx * 0.5, y + height + soffitDy * 0.5, x + width + signedReturnDx * 0.5, y + height + soffitDy * 0.5, x + width + shadowDx * 1.24, y + height + shadowDy * 1.24, x + shadowDx * 1.24, y + height + shadowDy * 1.24);

  // Wood-soffit LEDs belong to balcony/niche recesses (and explicit LED
  // slab/frame kinds) — never windows, entrance panels or steps.
  const ledKindOk =
    /balcony|niche|loggia|frame-box|cantilever-slab-leds/.test(kind.toLowerCase());
  const showSoffitLeds = !hideSoffitLeds && ledKindOk && !tokens.monochromeClay && profile.hasSoffitLights && soffitDy >= 5.5 && width >= 48;
  const ledCount = showSoffitLeds ? Math.max(2, Math.min(4, Math.round(width / Math.max(52, 62 * pxPerInch)))) : 0;
  const coneThrow = Math.max(16, Math.min(54, 24 * pxPerInch));
  const coneHalfSpread = Math.max(10, Math.min(28, width / Math.max(2, ledCount * 2.2)));

  return (
    <g pointerEvents="none">
      {tokens.shadowPenumbraOpacity > 0 && hasBottomShadow && (
        <polygon points={penumbraBottom} fill={tokens.shadowUmbra} fillOpacity={tokens.shadowPenumbraOpacity} style={multiplyStyle} />
      )}
      {hasSideShadow && (
        <>
          <polygon points={castSide} fill={tokens.shadowUmbra} fillOpacity={tokens.shadowUmbraOpacity * 0.88} style={multiplyStyle} />
          {tokens.usePencilHatch && <polygon points={castSide} fill={archSvgUrl(uid, 'arch-pencil-hatch')} />}
        </>
      )}
      {hasBottomShadow && (
        <>
          <polygon points={castBottom} fill={tokens.shadowUmbra} fillOpacity={tokens.shadowUmbraOpacity} style={multiplyStyle} />
          {tokens.usePencilHatch && <polygon points={castBottom} fill={archSvgUrl(uid, 'arch-pencil-hatch')} />}
        </>
      )}

      {returnDx > 0.5 && (
        <>
          <polygon points={sideFace} fill={baseFill} />
          <polygon points={sideFace} fill={tokens.shadowUmbra} fillOpacity={tokens.sideReturnShadeOpacity} stroke={tokens.inkProfile} strokeOpacity={0.75} strokeWidth={tokens.swHairline} strokeLinejoin="round" />
        </>
      )}

      {soffitDy > 0.5 && (
        <>
          <polygon points={bottomSoffit} fill={baseFill} />
          <polygon points={bottomSoffit} fill={archSvgUrl(uid, 'arch-soffit-grad')} fillOpacity={tokens.monochromeClay ? 0.72 : 0.88} stroke={tokens.inkProfile} strokeOpacity={0.82} strokeWidth={tokens.swHairline} strokeLinejoin="round" />
          {tokens.usePencilHatch && <polygon points={bottomSoffit} fill={archSvgUrl(uid, 'arch-pencil-hatch')} />}
          {showSoffitLeds && Array.from({ length: ledCount }).map((_, idx) => {
            const lx = x + signedReturnDx * 0.5 + ((idx + 0.5) * width) / ledCount;
            const ly = y + height + soffitDy * 0.52;
            const rx = Math.max(1.8, Math.min(3.4, soffitDy * 0.34));
            const ry = Math.max(1.1, rx * 0.45);
            return (
              <g key={`soffit-led-${idx}`}>
                <polygon points={quadPoints(lx - rx * 0.9, ly + ry * 0.4, lx + rx * 0.9, ly + ry * 0.4, lx + coneHalfSpread, ly + coneThrow, lx - coneHalfSpread, ly + coneThrow)} fill={archSvgUrl(uid, 'arch-led-cone')} fillOpacity={Math.min(0.9, 0.25 + light.lampGlowStrength * 0.7)} />
                <ellipse cx={lx} cy={ly} rx={rx * 1.7} ry={ry * 1.6} fill={archSvgUrl(uid, 'arch-led-glow')} />
                <ellipse cx={lx} cy={ly} rx={rx} ry={ry} fill="#FFFDF6" stroke="#6B5C48" strokeWidth={0.45} />
              </g>
            );
          })}
        </>
      )}

      <rect x={Math.min(x, x + signedReturnDx)} y={y + height + soffitDy} width={width + returnDx} height={aoPx} fill={archSvgUrl(uid, 'arch-ao-top')} fillOpacity={tokens.aoOpacity * profile.aoStrength} style={multiplyStyle} />
    </g>
  );
}

// ---------------------------------------------------------------------------
// 3. Centralized Foreground Overlay: Material Texture + AO + Recessed Reveals
// ---------------------------------------------------------------------------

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
  isOnSetbackFloor,
}: ArchElementDepthProps) {
  const uid = useArchSvgId();
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(pxPerInch) ||
    width <= 2 ||
    height <= 2 ||
    pxPerInch <= 0
  ) {
    return null;
  }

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
  const { profile, sunFromLeft, revealPx, interiorCastPx, aoPx } = geo;
  const matPattern: ArchMaterialPatternId = resolveArchMaterialPattern(kind, color, explicitFinish, mode);
  const depthPlane = classifyElementDepthPlane(kind, isOnSetbackFloor);
  const depthStyle = getDepthPlaneStyle(depthPlane);
  const strokeW = depthStyle.strokeWidth;
  const multiplyStyle = tokens.monochromeClay ? undefined : { mixBlendMode: 'multiply' as const };

  if (profile.role === 'open-screen' || profile.role === 'botanical' || profile.role === 'step-apron') {
    // Wave-1 pattern routing (was: unconditional null, so slat/brick/jaali/
    // breeze/stipple patterns never reached these kinds). The pattern is a
    // translucent multiply wash — never an opaque backing — so jaali/louver/
    // grille holes remain see-through to the wall behind.
    if (
      tokens.monochromeClay ||
      !ARCH_WAVE1_PATTERNS.has(matPattern) ||
      width < 10 ||
      height < 10
    ) {
      return null;
    }
    const patternFill = archSvgUrl(uid, `arch-mat-${matPattern}`);
    const washOpacity =
      matPattern === 'terracotta-breeze'
        ? 0.22
        : matPattern === 'concrete-stipple'
          ? 0.35
          : 0.45;
    return (
      <g pointerEvents="none" data-arch-pattern-overlay={matPattern}>
        <rect
          x={x + 0.5}
          y={y + 0.5}
          width={Math.max(1, width - 1)}
          height={Math.max(1, height - 1)}
          fill={patternFill}
          fillOpacity={washOpacity}
          style={multiplyStyle}
        />
        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          fill="none"
          stroke={tokens.inkProfile}
          strokeOpacity={tokens.outlineOpacity * 0.7}
          strokeWidth={strokeW}
        />
      </g>
    );
  }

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
            <polygon points={quadPoints(cx - width * 0.3, cy, cx + width * 0.3, cy, cx + spread / 2, cy - throwPx, cx - spread / 2, cy - throwPx)} fill={archSvgUrl(uid, 'arch-led-glow')} fillOpacity={0.5 * strength} />
            <polygon points={quadPoints(cx - width * 0.3, cy, cx + width * 0.3, cy, cx + spread / 2, cy + throwPx, cx - spread / 2, cy + throwPx)} fill={archSvgUrl(uid, 'arch-led-glow')} fillOpacity={0.55 * strength} />
          </>
        )}
        {lamp.washType === 'cone-down' && (
          <polygon points={quadPoints(cx - width * 0.25, y + height, cx + width * 0.25, y + height, cx + spread / 2, y + height + throwPx, cx - spread / 2, y + height + throwPx)} fill={archSvgUrl(uid, 'arch-led-glow')} fillOpacity={0.55 * strength} />
        )}
        {lamp.washType === 'linear-cove' && (
          <rect x={x} y={y + height} width={width} height={Math.max(4, throwPx * 0.5)} fill={archSvgUrl(uid, 'arch-led-glow')} fillOpacity={0.4 * strength} />
        )}
        {lamp.washType === 'radial-orb' && (
          <ellipse cx={cx} cy={cy} rx={spread / 2} ry={Math.max(8, throwPx * 0.55)} fill={archSvgUrl(uid, 'arch-led-glow')} fillOpacity={0.6 * strength} />
        )}
        <rect x={x} y={y} width={width} height={height} fill="none" stroke={tokens.inkProfile} strokeWidth={tokens.swDetail} />
      </g>
    );
  }

  if (isVanishingCavityKind(kind) && width >= 24 && height >= 24) {
    const rev = Math.max(6, Math.min(width * 0.16, height * 0.2, 18 * pxPerInch + 6));
    const vx = vanishX ?? x + width / 2;
    const hy = horizonY ?? y + height * 0.42;
    const biasX = Math.max(-rev * 0.45, Math.min(rev * 0.45, (vx - (x + width / 2)) * 0.08));
    const biasY = Math.max(-rev * 0.3, Math.min(rev * 0.3, (hy - (y + height * 0.5)) * 0.06));
    const backL = x + rev + biasX;
    const backR = x + width - rev + biasX;
    const backT = y + rev * 0.9 + biasY;
    const backB = y + height - rev * 0.32 + biasY * 0.5;
    const leftShadeOp = sunFromLeft ? Math.min(0.62, tokens.sideReturnShadeOpacity * 1.8) : 0.72;
    const rightShadeOp = sunFromLeft ? 0.72 : Math.min(0.62, tokens.sideReturnShadeOpacity * 1.8);
    const isGarage = /car-porch|parking-shed/.test(kind);
    const shutterRows = 5;
    return (
      <g pointerEvents="none">
        <rect x={backL} y={backT} width={Math.max(4, backR - backL)} height={Math.max(4, backB - backT)} fill={tokens.monochromeClay ? '#E9ECF0' : isGarage ? '#C9C0AC' : '#EFEAE0'} stroke={tokens.inkDetail} strokeWidth={tokens.swHairline} />
        {isGarage && Array.from({ length: shutterRows - 1 }).map((_, i) => {
          const sy = backT + ((i + 1) * (backB - backT)) / shutterRows;
          return <line key={`shutter-${i}`} x1={backL} y1={sy} x2={backR} y2={sy} stroke={tokens.inkDetail} strokeOpacity={0.55} strokeWidth={tokens.swDetail} />;
        })}
        {isGarage && (
          <>
            <line x1={(backL + backR) / 2} y1={backT} x2={(backL + backR) / 2} y2={backB} stroke={tokens.inkDetail} strokeOpacity={0.35} strokeWidth={tokens.swHairline} />
            <rect x={(backL + backR) / 2 - Math.max(3, width * 0.035)} y={backB - Math.max(5, height * 0.09)} width={Math.max(6, width * 0.07)} height={Math.max(2, height * 0.025)} fill={tokens.inkDetail} fillOpacity={0.7} />
          </>
        )}
        <polygon points={quadPoints(x, y, x + width, y, backR, backT, backL, backT)} fill={tokens.shadowUmbra} fillOpacity={Math.min(0.8, tokens.soffitShadeOpacity * 1.45)} style={multiplyStyle} />
        <polygon points={quadPoints(x, y, backL, backT, backL, backB, x, y + height)} fill={sunFromLeft ? tokens.shadowUmbra : tokens.monochromeClay ? '#EEF0F3' : '#EFEAE0'} fillOpacity={leftShadeOp} style={sunFromLeft ? multiplyStyle : undefined} />
        <polygon points={quadPoints(x + width, y, x + width, y + height, backR, backB, backR, backT)} fill={sunFromLeft ? tokens.monochromeClay ? '#EEF0F3' : '#EFEAE0' : tokens.shadowUmbra} fillOpacity={rightShadeOp} stroke={tokens.inkDetail} strokeOpacity={0.3} strokeWidth={tokens.swHairline} style={!sunFromLeft ? multiplyStyle : undefined} />
        <polygon points={quadPoints(x, y + height, x + width, y + height, backR, backB, backL, backB)} fill={tokens.monochromeClay ? '#DDE1E7' : '#CFC8BA'} fillOpacity={0.85} />
        {[0.22, 0.5, 0.78].map((f, i) => (
          <line key={`paver-${i}`} x1={x + width * f} y1={y + height} x2={backL + (backR - backL) * f + (vx - (x + width / 2)) * 0.04} y2={backB} stroke={tokens.inkDetail} strokeOpacity={0.35} strokeWidth={tokens.swHairline} />
        ))}
        {[0.38, 0.72].map((f, i) => (
          <line key={`paver-h-${i}`} x1={x + (backL - x) * f} y1={y + height + (backB - (y + height)) * f} x2={x + width + (backR - (x + width)) * f} y2={y + height + (backB - (y + height)) * f} stroke={tokens.inkDetail} strokeOpacity={0.28} strokeWidth={tokens.swHairline} />
        ))}
        {!tokens.monochromeClay && backR - backL >= 30 && [0.3, 0.7].map((f, i) => {
          const lx = x + width * f + ((backL + (backR - backL) * f) - (x + width * f)) * 0.5;
          const ly = y + (backT - y) * 0.54;
          return (
            <g key={`cav-led-${i}`}>
              <ellipse cx={lx} cy={ly} rx={6 + light.lampGlowStrength * 7} ry={2.8 + light.lampGlowStrength * 3} fill={archSvgUrl(uid, 'arch-led-glow')} opacity={0.55 + light.lampGlowStrength * 0.45} />
              <ellipse cx={lx} cy={ly} rx={2.5} ry={1.1} fill="#FFFDF5" stroke="#5C5042" strokeWidth={0.4} />
            </g>
          );
        })}
        <rect x={backL} y={backT} width={Math.max(4, backR - backL)} height={Math.min(18, (backB - backT) * 0.28)} fill={archSvgUrl(uid, 'arch-ao-top')} fillOpacity={0.62} style={multiplyStyle} />
        <line x1={x} y1={y + height} x2={x + width} y2={y + height} stroke={tokens.inkProfile} strokeOpacity={tokens.outlineOpacity} strokeWidth={strokeW} />
        <polygon points={sunFromLeft ? quadPoints(backL, backT, backR, backT, backR, Math.min(backB, backT + interiorCastPx * 0.45), backL + interiorCastPx * 0.7, Math.min(backB, backT + interiorCastPx * 0.9)) : quadPoints(backL, backT, backR, backT, backR - interiorCastPx * 0.7, Math.min(backB, backT + interiorCastPx * 0.9), backL, Math.min(backB, backT + interiorCastPx * 0.45))} fill={tokens.shadowUmbra} fillOpacity={tokens.shadowUmbraOpacity * 0.55} style={multiplyStyle} />
        {!tokens.monochromeClay && light.interiorGlowOpacity > 0.1 && (
          <rect x={backL} y={backT} width={Math.max(4, backR - backL)} height={Math.max(4, backB - backT)} fill={archSvgUrl(uid, 'arch-glass-room-warm')} fillOpacity={light.interiorGlowOpacity * 0.48} />
        )}
        <rect x={x} y={y} width={width} height={height} fill="none" stroke={tokens.inkProfile} strokeWidth={strokeW} />
      </g>
    );
  }

  if (profile.role === 'recessed-opening' && width >= 12 && height >= 12) {
    const rev = revealPx;
    const cast = interiorCastPx;
    const isGarageOrPorch = /garage|car-porch|loggia/.test(kind.toLowerCase());
    const innerRightX = x + width - rev * (isGarageOrPorch ? 1.55 : 0.72);
    const innerTopY = y + rev * (isGarageOrPorch ? 1.35 : 1.0);

    return (
      <g pointerEvents="none">
        {matPattern === 'glass-curtain' && tokens.monochromeClay && (
          <>
            <rect x={x + 1} y={y + 1} width={Math.max(2, width - 2)} height={Math.max(2, height - 2)} fill={archSvgUrl(uid, 'arch-clay-glass')} fillOpacity={0.97} />
            {Array.from({ length: Math.max(3, Math.min(9, Math.round(width / 9))) }).map((_, i, arr) => {
              const fx = x + ((i + 0.5) / arr.length) * width;
              return <line key={`clay-fold-${i}`} x1={fx} y1={y + 2} x2={fx} y2={y + height - 2} stroke={i % 2 ? '#6E757F' : '#E8EBEF'} strokeOpacity={0.35} strokeWidth={1.1} />;
            })}
          </>
        )}

        {/* Wave 2: 4-Layer "Interior Depth" 2D Glazing */}
        {matPattern === 'glass-curtain' && !tokens.monochromeClay && (
          <g>
            {(() => {
              const inset = Math.max(2, rev * 0.45);
              const gw = Math.max(2, width - inset * 2);
              const gh = Math.max(2, height - inset * 2);
              const gx = x + inset;
              const gy = y + inset;
              const isStaircase = /staircase/.test(kind);
              const showTicks = mode === 'architectural-ink' || mode === 'hand-rendered' || mode === 'warm-marker';

              return (
                <>
                  {/* Layer 1: Interior Room Depth */}
                  <rect x={gx} y={gy} width={gw} height={gh} fill={archSvgUrl(uid, 'arch-glass-room-depth')} />
                  {isStaircase ? (
                    <path d={`M ${gx} ${gy + gh * 0.8} L ${gx + gw * 0.2} ${gy + gh * 0.8} L ${gx + gw * 0.2} ${gy + gh * 0.6} L ${gx + gw * 0.4} ${gy + gh * 0.6} L ${gx + gw * 0.4} ${gy + gh * 0.4} L ${gx + gw * 0.6} ${gy + gh * 0.4} L ${gx + gw * 0.6} ${gy + gh * 0.2} L ${gx + gw * 0.8} ${gy + gh * 0.2} L ${gx + gw * 0.8} ${gy} L ${gx + gw} ${gy} L ${gx + gw} ${gy + gh} L ${gx} ${gy + gh} Z`} fill="#111820" fillOpacity={0.45} />
                  ) : (
                    [0.15, 0.35, 0.55, 0.75].map((f, i) => (
                      <rect key={`sh-${i}`} x={gx + gw * f} y={gy} width={gw * 0.1} height={gh} fill="#FFFFFF" fillOpacity={0.06} />
                    ))
                  )}

                  {/* Layer 2: Low-E Architectural Tint */}
                  <rect x={gx} y={gy} width={gw} height={gh} fill={archSvgUrl(uid, 'arch-glass-sky-tint')} />

                  {/* Layer 3: Crisp Specular Reflections + CAD Glass Ticks.
                      Staircase glazing gets NO sheen strokes in any mode
                      (the stair silhouette carries the depth instead). */}
                  {!isStaircase && (
                    <>
                      <polygon points={quadPoints(gx + gw * 0.1, gy, gx + gw * 0.4, gy, gx + gw * 0.2, gy + gh, gx, gy + gh)} fill="#FFFFFF" fillOpacity={0.22} />
                      <polygon points={quadPoints(gx + gw * 0.5, gy, gx + gw * 0.6, gy, gx + gw * 0.4, gy + gh, gx + gw * 0.3, gy + gh)} fill="#FFFFFF" fillOpacity={0.10} />
                    </>
                  )}
                  {showTicks && !isStaircase && (
                    <g stroke="#FFFFFF" strokeOpacity={0.6} strokeWidth={1.2}>
                      <line x1={gx + gw * 0.7} y1={gy + gh * 0.3} x2={gx + gw * 0.8} y2={gy + gh * 0.2} />
                      <line x1={gx + gw * 0.75} y1={gy + gh * 0.35} x2={gx + gw * 0.85} y2={gy + gh * 0.25} />
                    </g>
                  )}

                  {/* Layer 4: Inner Frame Cast Shadow */}
                  <polygon points={sunFromLeft ? `${gx},${gy} ${gx + gw},${gy} ${gx + gw},${gy + gh * 0.15} ${gx + gw * 0.15},${gy + gh} ${gx},${gy + gh}` : `${gx},${gy} ${gx + gw},${gy} ${gx + gw},${gy + gh} ${gx + gw * 0.85},${gy + gh} ${gx},${gy + gh * 0.15}`} fill={tokens.shadowUmbra} fillOpacity={tokens.shadowUmbraOpacity * 0.6} style={multiplyStyle} />
                </>
              );
            })()}
          </g>
        )}

        <polygon points={quadPoints(x, y, x + width, y, innerRightX, innerTopY, x + rev, innerTopY)} fill={tokens.shadowUmbra} fillOpacity={Math.min(0.82, tokens.soffitShadeOpacity * (isGarageOrPorch ? 1.5 : 1.32))} style={multiplyStyle} />
        <polygon points={quadPoints(x, y, x + rev, innerTopY, x + rev, y + height - rev * 0.35, x, y + height)} fill={sunFromLeft ? tokens.shadowUmbra : tokens.monochromeClay ? '#EEF0F3' : '#EFEAE0'} fillOpacity={sunFromLeft ? Math.min(0.62, tokens.sideReturnShadeOpacity * 1.7) : isGarageOrPorch ? 0.72 : 0.34} style={sunFromLeft ? multiplyStyle : undefined} />
        <polygon points={quadPoints(x + width, y, x + width, y + height, innerRightX, y + height - (isGarageOrPorch ? rev * 0.7 : rev * 0.25), innerRightX, innerTopY)} fill={sunFromLeft ? tokens.monochromeClay ? '#EEF0F3' : '#EFEAE0' : tokens.shadowUmbra} fillOpacity={sunFromLeft ? (isGarageOrPorch ? 0.72 : 0.34) : Math.min(0.62, tokens.sideReturnShadeOpacity * 1.7)} stroke={tokens.inkDetail} strokeOpacity={0.35} strokeWidth={tokens.swHairline} style={!sunFromLeft ? multiplyStyle : undefined} />

        {!isGarageOrPorch && (
          <>
            <polygon points={quadPoints(x, y + height, x + width, y + height, innerRightX, y + height - rev * 0.28, x + rev, y + height - rev * 0.28)} fill={tokens.monochromeClay ? '#F4F5F7' : '#F3EFE6'} fillOpacity={0.78} />
            <line x1={x + 1} y1={y + height + 0.8} x2={x + width - 1} y2={y + height + 0.8} stroke={tokens.shadowUmbra} strokeOpacity={tokens.aoOpacity * 0.9} strokeWidth={1.3} style={multiplyStyle} />
          </>
        )}

        <polygon points={sunFromLeft ? quadPoints(x + rev, innerTopY, innerRightX, innerTopY, innerRightX, Math.min(y + height, innerTopY + cast * 0.5), x + rev + cast * 0.85, Math.min(y + height, innerTopY + cast * 1.05)) : quadPoints(x + rev, innerTopY, innerRightX, innerTopY, innerRightX - cast * 0.85, Math.min(y + height, innerTopY + cast * 1.05), x + rev, Math.min(y + height, innerTopY + cast * 0.5))} fill={tokens.shadowUmbra} fillOpacity={tokens.shadowUmbraOpacity * 0.42} style={multiplyStyle} />
        <polygon points={sunFromLeft ? quadPoints(x + rev, innerTopY, x + rev + cast * 0.62, innerTopY, x + rev + cast * 0.62, Math.min(y + height, innerTopY + cast * 0.62), x + rev, Math.min(y + height, innerTopY + cast * 1.15)) : quadPoints(innerRightX - cast * 0.62, innerTopY, innerRightX, innerTopY, innerRightX, Math.min(y + height, innerTopY + cast * 1.15), innerRightX - cast * 0.62, Math.min(y + height, innerTopY + cast * 0.62))} fill={tokens.shadowUmbra} fillOpacity={Math.min(0.72, tokens.shadowUmbraOpacity * 1.05)} style={multiplyStyle} />
        {tokens.usePencilHatch && <rect x={x + rev} y={innerTopY} width={Math.max(2, innerRightX - (x + rev))} height={Math.min(height - rev, cast * 0.85)} fill={archSvgUrl(uid, 'arch-pencil-hatch')} />}

        <rect x={x + rev} y={innerTopY} width={Math.max(2, innerRightX - (x + rev))} height={Math.min(height * 0.25, aoPx * 1.15)} fill={archSvgUrl(uid, 'arch-ao-top')} fillOpacity={Math.min(0.85, tokens.aoOpacity * 1.5)} style={multiplyStyle} />
        <rect x={x} y={y} width={width} height={height} fill="none" stroke={tokens.inkProfile} strokeOpacity={tokens.outlineOpacity} strokeWidth={strokeW} />
      </g>
    );
  }

  const patternUrl = matPattern !== 'none' ? archSvgUrl(uid, `arch-mat-${matPattern}`) : undefined;
  const isDrafted = mode === 'warm-marker' || mode === 'hand-rendered' || mode === 'watercolor-sheet';
  const showTicks = isDrafted && (depthPlane === 'primary' || depthPlane === 'foreground');

  return (
    <g pointerEvents="none">
      {tokens.monochromeClay && (
        <rect x={x + 0.6} y={y + 0.6} width={Math.max(1, width - 1.2)} height={Math.max(1, height - 1.2)} fill={profile.role === 'deep-cantilever' ? '#FFFFFF' : '#F4F5F7'} fillOpacity={0.82} />
      )}

      {patternUrl && !tokens.monochromeClay && (
        <rect x={x + 0.5} y={y + 0.5} width={Math.max(1, width - 1)} height={Math.max(1, height - 1)} fill={patternUrl} fillOpacity={matPattern === 'stone-veneer' || matPattern === 'slate-stone' ? 0.92 : matPattern === 'teak-cladding' ? 0.88 : matPattern === 'acp-charcoal' ? 0.90 : matPattern === 'stucco' ? 0.5 : 0.58} />
      )}

      {tokens.washOpacity > 0 && <rect x={x + 0.5} y={y + 0.5} width={Math.max(1, width - 1)} height={Math.max(1, height - 1)} fill={tokens.washColor} fillOpacity={tokens.washOpacity} />}
      {mode === 'warm-marker' && <rect x={x + 0.5} y={y + 0.5} width={Math.max(1, width - 1)} height={Math.max(1, height - 1)} fill={archSvgUrl(uid, 'arch-marker-streaks')} />}
      {mode === 'watercolor-sheet' && <rect x={x - 1} y={y - 1} width={width + 2} height={height + 2} fill="none" stroke={tokens.washColor} strokeOpacity={0.5} strokeWidth={2.4} />}

      <rect x={sunFromLeft ? x + 0.5 : x + width - Math.max(1, width * 0.22) - 0.5} y={y + 0.5} width={Math.max(1, width * 0.22)} height={Math.max(1, height - 1)} fill="#FFFDF8" fillOpacity={tokens.monochromeClay ? 0.14 : 0.10} />
      <rect x={sunFromLeft ? x + width - Math.max(2, width * 0.16) : x + 0.5} y={y + 0.5} width={Math.max(2, width * 0.16)} height={Math.max(1, height - 1)} fill={sunFromLeft ? archSvgUrl(uid, 'arch-ao-right') : archSvgUrl(uid, 'arch-ao-left')} fillOpacity={tokens.monochromeClay ? 0.22 : 0.35} style={multiplyStyle} />
      <rect x={x + 0.5} y={y + height - Math.max(2.5, Math.min(9, height * 0.09))} width={Math.max(1, width - 1)} height={Math.max(2.5, Math.min(9, height * 0.09))} fill={archSvgUrl(uid, 'arch-ao-bottom')} fillOpacity={tokens.aoOpacity * 0.9} style={multiplyStyle} />

      <polyline points={sunFromLeft ? `${x + 1},${y + height - 1} ${x + 1},${y + 1} ${x + width - 1},${y + 1}` : `${x + 1},${y + 1} ${x + width - 1},${y + 1} ${x + width - 1},${y + height - 1}`} fill="none" stroke={tokens.monochromeClay ? '#FFFFFF' : light.sunRimColor} strokeOpacity={tokens.monochromeClay ? 0.72 : light.sunRimOpacity} strokeWidth={0.9} />

      <rect x={x} y={y} width={width} height={height} fill="none" stroke={tokens.inkProfile} strokeOpacity={tokens.outlineOpacity} strokeWidth={strokeW} />

      {/* Wave 2: Hand-drafted corner overshoots */}
      {showTicks && (
        <g stroke={tokens.inkProfile} strokeOpacity={tokens.outlineOpacity} strokeWidth={strokeW * 0.7} strokeLinecap="round">
          <line x1={x - 3} y1={y} x2={x + 3} y2={y} />
          <line x1={x} y1={y - 3} x2={x} y2={y + 3} />
          <line x1={x + width - 3} y1={y} x2={x + width + 3} y2={y} />
          <line x1={x + width} y1={y - 3} x2={x + width} y2={y + 3} />
          <line x1={x - 3} y1={y + height} x2={x + 3} y2={y + height} />
          <line x1={x} y1={y + height - 3} x2={x} y2={y + height + 3} />
          <line x1={x + width - 3} y1={y + height} x2={x + width + 3} y2={y + height} />
          <line x1={x + width} y1={y + height - 3} x2={x + width} y2={y + height + 3} />
        </g>
      )}
    </g>
  );
}

// ---------------------------------------------------------------------------
// 4. Optional Hand-Rendered Sheet Backdrop, Callout Labels & Title Block
// ---------------------------------------------------------------------------

export function ArchPaperBackdrop({
  width,
  height,
  mode,
  lightingMode = 'day',
}: {
  width: number;
  height: number;
  mode: RenderFinish2D;
  lightingMode?: LightingMode2D;
}) {
  const uid = useArchSvgId();
  const tokens = getFinishTokens(mode);
  const tex = mode === 'sketchup-clay' ? null : getArch2dTextures();
  const isDusk = mode !== 'sketchup-clay' && lightingMode === 'dusk';
  const fill =
    mode === 'sketchup-clay' || mode === 'photoreal-daylight'
      ? tokens.paperBg
      : isDusk
        ? archSvgUrl(uid, 'arch-sky-dusk')
        : lightingMode === 'golden-hour'
          ? archSvgUrl(uid, 'arch-sky-golden')
          : mode === 'watercolor-sheet'
            ? archSvgUrl(uid, 'arch-watercolor-paper')
            : mode === 'warm-marker'
              ? archSvgUrl(uid, 'arch-warm-marker-bg')
              : mode === 'hand-rendered' || mode === 'architectural-ink'
                ? archSvgUrl(uid, 'arch-paper-tooth')
                : tokens.paperBg;
  const showSheetBorder =
    (mode === 'hand-rendered' ||
      mode === 'watercolor-sheet' ||
      mode === 'warm-marker' ||
      mode === 'architectural-ink') &&
    width >= 320 &&
    height >= 260;
  return (
    <g>
      <rect x={0} y={0} width={width} height={height} fill={fill} data-canvas-bg="true" />
      {mode === 'photoreal-daylight' && tex?.daylightSky && (
        <image href={tex.daylightSky} x={0} y={0} width={width} height={height} preserveAspectRatio="xMidYMin slice" data-canvas-bg="true" />
      )}
      {mode === 'warm-marker' && (
        <rect x={0} y={0} width={width} height={height} fill="#F2B879" fillOpacity={0.08} pointerEvents="none" />
      )}
      {showSheetBorder && (
        <rect x={12} y={12} width={width - 24} height={height - 24} fill="none" stroke={isDusk ? '#D6CBB8' : tokens.inkProfile} strokeOpacity={0.55} strokeWidth={1.1} pointerEvents="none" />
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
  lightingMode = 'day',
}: {
  callouts: ArchCalloutItem[];
  buildingLeft: number;
  buildingRight: number;
  canvasWidth?: number;
  canvasHeight?: number;
  mode: RenderFinish2D;
  lightingMode?: LightingMode2D;
}) {
  if (callouts.length === 0) return null;
  const tokens = getFinishTokens(mode);
  const isDusk = mode !== 'sketchup-clay' && lightingMode === 'dusk';
  const calloutText = isDusk ? '#F4EFE4' : tokens.inkProfile;
  const calloutLine = isDusk ? '#D8D0C0' : tokens.inkDetail;
  const calloutHalo = isDusk ? '#1E293B' : tokens.paperBg;
  const W = canvasWidth ?? buildingRight + 220;
  const EDGE = 20;
  const FONT = 10.5;
  const CHAR_W = 5.9;
  const LINE_H = 12.5;
  const isOrthogonal = mode === 'architectural-ink' || mode === 'sketchup-clay';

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

  const labelYById = new Map<string, number>();
  for (const sideKey of ['left', 'right'] as const) {
    const group = callouts
      .filter((c) => c.side === sideKey)
      .map((c) => ({ id: c.id, y: sideKey === 'right' && canvasHeight ? Math.min(c.targetY, canvasHeight - 128) : c.targetY }))
      .sort((a, b) => a.y - b.y);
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
    <g pointerEvents="none" fontFamily="'Plus Jakarta Sans', 'Segoe UI', sans-serif" fontSize={FONT} fontWeight={500} fill={calloutText}>
      {callouts.map((c) => {
        const isLeft = c.side === 'left';
        const lines = wrap(c.label);
        const textW = Math.max(...lines.map((l) => l.length)) * CHAR_W;
        const labelEdgeX = isLeft ? Math.max(EDGE + textW, Math.min(buildingLeft - 36, W - EDGE)) : Math.min(W - EDGE - textW, Math.max(buildingRight + 36, EDGE));
        const anchorX = isLeft ? labelEdgeX + 10 : labelEdgeX - 10;
        const labelY = labelYById.get(c.id) ?? c.targetY;
        const firstLineY = labelY + 3.5 - ((lines.length - 1) * LINE_H) / 2;

        return (
          <g key={c.id}>
            {isOrthogonal ? (
              <>
                <path d={`M ${anchorX} ${labelY} L ${(anchorX + c.targetX) / 2} ${labelY} L ${(anchorX + c.targetX) / 2} ${c.targetY} L ${c.targetX} ${c.targetY}`} fill="none" stroke={calloutLine} strokeWidth={1.1} />
                <circle cx={c.targetX} cy={c.targetY} r={2.5} fill={calloutLine} stroke={calloutHalo} strokeWidth={1.5} />
              </>
            ) : (
              <>
                <path d={`M ${anchorX} ${labelY - 2} Q ${(anchorX + c.targetX) / 2} ${(labelY + c.targetY) / 2 + (isLeft ? 8 : -8)} ${c.targetX} ${c.targetY}`} fill="none" stroke={calloutLine} strokeWidth={0.95} />
                <polyline points={`${c.targetX + (isLeft ? -1 : 1) * 5},${c.targetY - 2.8} ${c.targetX},${c.targetY} ${c.targetX + (isLeft ? -1 : 1) * 4.5},${c.targetY + 3.2}`} fill="none" stroke={calloutLine} strokeWidth={0.95} strokeLinecap="round" strokeLinejoin="round" />
              </>
            )}
            <rect x={isLeft ? labelEdgeX - textW - 7 : labelEdgeX - 7} y={firstLineY - 11} width={textW + 14} height={lines.length * LINE_H + 7} rx={4} fill={isDusk ? '#1E293B' : '#FFFFFF'} fillOpacity={0.88} />
            <text x={labelEdgeX} y={firstLineY} fill={calloutText} textAnchor={isLeft ? 'end' : 'start'} paintOrder="stroke" stroke={calloutHalo} strokeWidth={3.2} strokeLinejoin="round">
              {lines.map((line, li) => <tspan key={li} x={labelEdgeX} dy={li === 0 ? 0 : LINE_H}>{line}</tspan>)}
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
      <rect x={bx} y={by} width={boxW} height={boxH} fill={mode === 'photoreal-daylight' ? '#FFFFFF' : tokens.paperBg} fillOpacity={0.96} stroke={tokens.inkProfile} strokeWidth={1.1} />
      <line x1={bx} y1={by + 18} x2={bx + boxW} y2={by + 18} stroke={tokens.inkDetail} strokeWidth={0.65} />
      <line x1={bx} y1={by + 36} x2={bx + boxW} y2={by + 36} stroke={tokens.inkDetail} strokeWidth={0.65} />
      <text x={bx + 7} y={by + 12.5} fontSize={9.5} fill={tokens.inkProfile}><tspan fontWeight={700}>PROJECT: </tspan><tspan>{projectName}</tspan></text>
      <text x={bx + 7} y={by + 30.5} fontSize={9.5} fill={tokens.inkProfile}><tspan fontWeight={700}>DATE: </tspan><tspan>{dateLabel}</tspan></text>
      <text x={bx + 7} y={by + 48.5} fontSize={9.5} fill={tokens.inkProfile}><tspan fontWeight={700}>DRAWN BY: </tspan><tspan>{authorName}</tspan></text>
    </g>
  );
}

function PalmTreeSilhouette({ baseX, groundY, height, flip = false, tone = 'photoreal' }: {
  baseX: number; groundY: number; height: number; flip?: boolean; tone?: 'photoreal' | 'watercolor';
}) {
  const dir = flip ? -1 : 1;
  const topX = baseX + dir * height * 0.08;
  const topY = groundY - height;
  const trunkFill = tone === 'photoreal' ? '#6D6357' : '#858077';
  const leafDark = tone === 'photoreal' ? '#395531' : '#8A8982';
  const leafLight = tone === 'photoreal' ? '#587849' : '#A6A49B';
  const fronds = [
    { dx: -0.34, dy: -0.05, cpx: -0.18, cpy: -0.14 },
    { dx: -0.38, dy: 0.14, cpx: -0.22, cpy: -0.04 },
    { dx: -0.24, dy: 0.28, cpx: -0.18, cpy: 0.1 },
    { dx: -0.08, dy: -0.24, cpx: -0.06, cpy: -0.14 },
    { dx: 0.14, dy: -0.22, cpx: 0.08, cpy: -0.15 },
    { dx: 0.34, dy: -0.04, cpx: 0.2, cpy: -0.14 },
    { dx: 0.38, dy: 0.16, cpx: 0.24, cpy: -0.02 },
    { dx: 0.22, dy: 0.28, cpx: 0.18, cpy: 0.1 },
  ];
  return (
    <g pointerEvents="none" opacity={tone === 'photoreal' ? 0.88 : 0.56}>
      <path d={`M ${baseX - 3.5} ${groundY} Q ${baseX + dir * 2} ${groundY - height * 0.5} ${topX - 1.5} ${topY} L ${topX + 1.5} ${topY} Q ${baseX + dir * 6} ${groundY - height * 0.5} ${baseX + 3.5} ${groundY} Z`} fill={trunkFill} />
      {fronds.map((f, i) => {
        const ex = topX + f.dx * height, ey = topY + f.dy * height;
        const cpx = topX + f.cpx * height, cpy = topY + f.cpy * height;
        return <path key={`fr-${i}`} d={`M ${topX} ${topY} Q ${cpx} ${cpy} ${ex} ${ey} Q ${cpx} ${cpy + 14} ${topX} ${topY + 3} Z`} fill={i % 2 === 0 ? leafDark : leafLight} />;
      })}
    </g>
  );
}

function WatercolorBranchTree({ baseX, groundY, height, flip = false }: {
  baseX: number; groundY: number; height: number; flip?: boolean;
}) {
  const dir = flip ? -1 : 1;
  const trunkTopY = groundY - height * 0.42;
  const clusters = [
    { ox: -0.22, oy: -0.58, rx: 0.22, ry: 0.14, a: 0.24 },
    { ox: 0.18, oy: -0.62, rx: 0.24, ry: 0.15, a: 0.22 },
    { ox: 0.0, oy: -0.78, rx: 0.28, ry: 0.17, a: 0.26 },
    { ox: -0.14, oy: -0.74, rx: 0.2, ry: 0.13, a: 0.2 },
    { ox: 0.24, oy: -0.48, rx: 0.18, ry: 0.12, a: 0.18 },
  ];
  return (
    <g pointerEvents="none" opacity={0.72}>
      {clusters.map((c, idx) => (
        <ellipse key={`wt-c-${idx}`} cx={baseX + c.ox * dir * height} cy={groundY + c.oy * height} rx={c.rx * height} ry={c.ry * height} fill={idx % 2 === 0 ? '#8E8F88' : '#A9A9A0'} fillOpacity={c.a} />
      ))}
      <g stroke="#5F5D57" strokeLinecap="round" fill="none">
        <path d={`M ${baseX} ${groundY} Q ${baseX + dir * 2} ${groundY - height * 0.22} ${baseX + dir * 3} ${trunkTopY}`} strokeWidth={2.2} />
        <path d={`M ${baseX + dir * 2} ${trunkTopY + 8} Q ${baseX - dir * height * 0.12} ${groundY - height * 0.56} ${baseX - dir * height * 0.24} ${groundY - height * 0.66}`} strokeWidth={1.25} />
        <path d={`M ${baseX + dir * 3} ${trunkTopY} Q ${baseX + dir * height * 0.1} ${groundY - height * 0.58} ${baseX + dir * height * 0.22} ${groundY - height * 0.7}`} strokeWidth={1.2} />
        <path d={`M ${baseX + dir * 3} ${trunkTopY} Q ${baseX + dir * 1} ${groundY - height * 0.64} ${baseX - dir * height * 0.04} ${groundY - height * 0.84}`} strokeWidth={1.0} />
      </g>
    </g>
  );
}

/** 5'-8" ghost scale figure (Watercolor Fachada). Stroke darkened from
 *  Gemini's near-white so it stays visible on the light paper sheet. */

// Restored exports omitted by Wave 2 generation (v17.67 merge):
export function ArchHumanScaleSilhouette({ x, groundY, pxPerInch, mode }: {
  x: number; groundY: number; pxPerInch: number; mode: RenderFinish2D;
}) {
  if (!getFinishTokens(mode).showScaleFigure) return null;
  const h = Math.max(24, 68 * pxPerInch);
  const headR = h * 0.075;
  const shoulderY = groundY - h * 0.8;
  const hipY = groundY - h * 0.48;
  const stroke = '#57534A';
  return (
    <g pointerEvents="none" opacity={0.55}>
      <circle cx={x} cy={groundY - h + headR} r={headR} fill="none" stroke={stroke} strokeWidth={0.95} />
      <path d={`M ${x - h * 0.1} ${shoulderY + h * 0.04} Q ${x} ${shoulderY - h * 0.03} ${x + h * 0.1} ${shoulderY + h * 0.04} L ${x + h * 0.08} ${hipY} L ${x + h * 0.055} ${groundY} M ${x - h * 0.08} ${hipY} L ${x - h * 0.055} ${groundY} M ${x - h * 0.1} ${shoulderY + h * 0.04} L ${x - h * 0.13} ${hipY + h * 0.04} M ${x + h * 0.1} ${shoulderY + h * 0.04} L ${x + h * 0.14} ${shoulderY + h * 0.24}`} fill="none" stroke={stroke} strokeWidth={0.95} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

export function ArchEnvironmentBackdrop({ width, height, buildingLeft, buildingRight, parapetTopY, groundY, floorYs, mode, lightingMode = 'day' }: {
  width: number; height: number; buildingLeft: number; buildingRight: number;
  parapetTopY: number; groundY: number; floorYs: number[];
  mode: RenderFinish2D; lightingMode?: LightingMode2D;
}) {
  const uid = useArchSvgId();
  const buildingW = buildingRight - buildingLeft;
  const buildingH = Math.max(40, groundY - parapetTopY);
  const isDusk = mode !== 'sketchup-clay' && lightingMode === 'dusk';

  if (mode === 'photoreal-daylight') {
    const skyH = Math.max(60, groundY);
    const palmH = Math.min(buildingH * 0.92, Math.max(75, buildingH * 0.72));
    return (
      <g pointerEvents="none">
        {isDusk ? (
          <rect x={0} y={0} width={width} height={skyH} fill={archSvgUrl(uid, 'arch-sky-dusk')} />
        ) : lightingMode === 'golden-hour' ? (
          <rect x={0} y={0} width={width} height={skyH} fill={archSvgUrl(uid, 'arch-sky-golden')} />
        ) : null}
        <rect x={0} y={groundY} width={width} height={Math.max(0, height - groundY)} fill={isDusk ? '#262E3D' : '#E7E9EB'} />
        <path d={`M 0 ${groundY} L 0 ${groundY - 34} Q ${buildingLeft * 0.45} ${groundY - 56} ${buildingLeft + 18} ${groundY - 24} L ${buildingRight - 18} ${groundY - 24} Q ${buildingRight + (width - buildingRight) * 0.5} ${groundY - 54} ${width} ${groundY - 30} L ${width} ${groundY} Z`} fill={isDusk ? '#1D2922' : '#587148'} fillOpacity={0.34} />
        {buildingLeft > 42 && <PalmTreeSilhouette baseX={Math.max(24, buildingLeft - 26)} groundY={groundY} height={palmH} tone="photoreal" />}
        {width - buildingRight > 42 && <PalmTreeSilhouette baseX={Math.min(width - 24, buildingRight + 26)} groundY={groundY} height={palmH * 0.88} flip tone="photoreal" />}
        <rect x={0} y={groundY - 26} width={Math.max(0, buildingLeft)} height={26} fill={isDusk ? '#3B4454' : '#DCE0E3'} fillOpacity={0.62} />
        <rect x={buildingRight} y={groundY - 26} width={Math.max(0, width - buildingRight)} height={26} fill={isDusk ? '#3B4454' : '#DCE0E3'} fillOpacity={0.62} />
      </g>
    );
  }

  if (mode === 'watercolor-sheet') {
    const treeH = Math.min(buildingH * 0.96, Math.max(70, buildingH * 0.78));
    const midX = buildingLeft + buildingW / 2;
    const midY = parapetTopY + buildingH * 0.48;
    return (
      <g pointerEvents="none">
        <ellipse cx={midX - buildingW * 0.14} cy={midY - buildingH * 0.08} rx={buildingW * 0.56} ry={buildingH * 0.46} fill={archSvgUrl(uid, 'arch-watercolor-wash')} fillOpacity={0.55} />
        <ellipse cx={midX + buildingW * 0.22} cy={midY - buildingH * 0.04} rx={buildingW * 0.44} ry={buildingH * 0.38} fill={archSvgUrl(uid, 'arch-watercolor-wash')} fillOpacity={0.55} />
        {buildingLeft > 42 && <WatercolorBranchTree baseX={Math.max(26, buildingLeft - 24)} groundY={groundY} height={treeH * 0.86} />}
        {width - buildingRight > 42 && <WatercolorBranchTree baseX={Math.min(width - 26, buildingRight + 32)} groundY={groundY} height={treeH} flip />}
      </g>
    );
  }

  if (mode === 'warm-marker') {
    const ext = 38;
    return (
      <g pointerEvents="none" stroke="#9E907C" strokeWidth={0.85} strokeOpacity={0.72}>
        {[parapetTopY, ...floorYs, groundY].map((yPos, idx) => (
          <g key={`wm-h-${idx}`}>
            <line x1={buildingLeft - ext} y1={yPos} x2={buildingLeft + 6} y2={yPos} />
            <line x1={buildingRight - 6} y1={yPos} x2={buildingRight + ext * 0.8} y2={yPos} />
          </g>
        ))}
        {[0, 0.34, 0.68, 1].map((frac, idx) => {
          const vx = buildingLeft + buildingW * frac;
          return <line key={`wm-v-${idx}`} x1={vx} y1={Math.max(14, parapetTopY - ext)} x2={vx} y2={parapetTopY + 6} />;
        })}
        <ellipse cx={buildingLeft + buildingW / 2} cy={groundY + 7} rx={buildingW * 0.56} ry={7} fill="#6C5B46" fillOpacity={0.12} stroke="none" />
      </g>
    );
  }

  return null;
}

/** Standalone warm lamp wash (also composited inline in depth overlay). */
export function ArchLightingWashOverlay({ kind, x, y, width, height, pxPerInch, mode, lightingMode }: {
  kind: string; x: number; y: number; width: number; height: number;
  pxPerInch: number; mode: RenderFinish2D; lightingMode: LightingMode2D;
}) {
  const uid = useArchSvgId();
  if (mode === 'sketchup-clay') return null;
  const fixture = getLampFixtureProfile(kind);
  if (!fixture) return null;
  const light = getLightingTokens(lightingMode);
  const strength = light.lampGlowStrength;
  if (strength <= 0.05) return null;
  const throwPx = Math.max(14, fixture.throwInches * pxPerInch * (0.65 + 0.55 * strength));
  const cx = kind === 'entrance-wood-sconce-panel' ? x + width * 0.82 : x + width * 0.5;
  const cy = kind === 'entrance-wood-sconce-panel' ? y + height * 0.42 : y + height * 0.5;
  if (fixture.washType === 'linear-cove') {
    const stripY = y + height;
    return (
      <g pointerEvents="none" opacity={strength * 0.88}>
        <rect x={x} y={stripY} width={width} height={throwPx} fill={archSvgUrl(uid, 'arch-lamp-linear-cove')} />
        <line x1={x + 1} y1={stripY + 0.6} x2={x + width - 1} y2={stripY + 0.6} stroke="#FFF8DE" strokeWidth={1.6} strokeOpacity={0.85} />
      </g>
    );
  }
  if (fixture.washType === 'radial-orb') {
    const rad = Math.max(12, Math.max(width, height) * fixture.spreadMul * (0.65 + 0.5 * strength));
    return <g pointerEvents="none" opacity={strength * 0.9}><circle cx={cx} cy={y + height * 0.35} r={rad} fill={archSvgUrl(uid, 'arch-led-glow')} /></g>;
  }
  if (fixture.washType === 'up-down') {
    const halfTop = Math.max(2.5, Math.min(8, width * 0.18));
    const halfSpread = Math.max(10, Math.min(34, throwPx * 0.52));
    return (
      <g pointerEvents="none" opacity={strength * 0.92}>
        <polygon points={quadPoints(cx - halfTop, cy - 2, cx + halfTop, cy - 2, cx + halfSpread, cy - throwPx, cx - halfSpread, cy - throwPx)} fill={archSvgUrl(uid, 'arch-lamp-cone-up')} />
        <polygon points={quadPoints(cx - halfTop, cy + 2, cx + halfTop, cy + 2, cx + halfSpread, cy + throwPx, cx - halfSpread, cy + throwPx)} fill={archSvgUrl(uid, 'arch-lamp-cone-down')} />
        <circle cx={cx} cy={cy} r={halfTop * 1.4} fill={archSvgUrl(uid, 'arch-led-glow')} />
      </g>
    );
  }
  const halfTop = Math.max(2.5, Math.min(8, width * 0.32));
  const halfSpread = Math.max(12, Math.min(44, throwPx * 0.62));
  return (
    <g pointerEvents="none" opacity={strength * 0.9}>
      <polygon points={quadPoints(cx - halfTop, y + height * 0.7, cx + halfTop, y + height * 0.7, cx + halfSpread, y + height * 0.7 + throwPx, cx - halfSpread, y + height * 0.7 + throwPx)} fill={archSvgUrl(uid, 'arch-lamp-cone-down')} />
      <circle cx={cx} cy={y + height * 0.65} r={halfTop * 1.5} fill={archSvgUrl(uid, 'arch-led-glow')} />
    </g>
  );
}
