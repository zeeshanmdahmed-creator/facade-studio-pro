import React from 'react';
import { ParapetColors, resolveParapet7, shadeHex } from '../lib/parapetDesigns';

/** Parapet Designs 01-07, true-depth 2D: front plane + shaded side returns
 * + soffit shadow under coping + recessed wing panels + warm wall lights.
 * Geometry (fractions of parapet band): wings 72% high, piers 88%,
 * central raised panel 100% (33%-67% of width), plinth 9%. Same fractions
 * drive the 3D builder so 2D = 3D. Clean lines only. */
export function Parapet7Svg({ style, x, y, w, h, colors, clay = false }: { style: string; x: number; y: number; w: number; h: number; colors?: ParapetColors; clay?: boolean }) {
  const resolved = resolveParapet7(style, colors);
  // Clay (SketchUp monochrome): same geometry/detail, palette mapped to the
  // clay greys used by the other 10 parapet styles — no gold/wood/stone/warm
  // light leaks. Relative contrast preserved so bars/tree/slats still read.
  const s = resolved && clay ? {
    ...resolved,
    wing: '#FFFFFF', pier: '#B4B9C2', centreFrame: '#878E99',
    centre: '#D8DCE2', accent: '#6B7280', groove: '#9AA0A8',
    coping: '#E5E7EB', light: '#ECEEF2',
  } : resolved;
  if (!s || w <= 0 || h <= 0) return null;
  const base = y + h;
  const wingH = h * 0.72, pierH = h * 0.88, pierW = w * 0.085;
  const cx0 = x + w * 0.33, cx1 = x + w * 0.67, cw = cx1 - cx0;
  const ink = 'rgba(30,34,42,0.55)';
  const R = (rx: number, ry: number, rw: number, rh: number, fill: string, key?: string, op = 1) => (
    <rect key={key} x={rx} y={ry} width={Math.max(0, rw)} height={Math.max(0, rh)} fill={fill} opacity={op} />
  );
  const coping = (rx: number, top: number, rw: number, fill: string, key: string) => (
    <g key={key}>
      {/* top face (light) + front face + soffit shadow = depth */}
      <polygon points={`${rx - 2},${top + h * 0.045} ${rx + rw + 2},${top + h * 0.045} ${rx + rw - 1},${top} ${rx + 1},${top}`} fill="#FFFFFF" opacity={0.55} />
      {R(rx - 2, top + h * 0.045, rw + 4, h * 0.055, fill)}
      {R(rx - 2, top + h * 0.1, rw + 4, h * 0.035, 'rgba(0,0,0,0.28)')}
    </g>
  );
  const grooves = (rx: number, rw: number, top: number, hh: number, n: number, key: string) =>
    Array.from({ length: n }, (_, i) => {
      const gy = top + hh * (0.18 + (0.64 * i) / Math.max(1, n - 1));
      return <line key={`${key}${i}`} x1={rx + rw * 0.08} y1={gy} x2={rx + rw * 0.92} y2={gy} stroke={s.groove} strokeWidth={Math.max(0.7, h * 0.016)} opacity={0.8} />;
    });
  const slats = (rx: number, rw: number, top: number, hh: number, key: string) => (
    <g key={key}>
      {R(rx, top, rw, hh, shadeHex(s.accent,-0.55))}
      {Array.from({ length: 6 }, (_, i) => R(rx + rw * 0.05, top + hh * (0.1 + i * 0.15), rw * 0.9, hh * 0.07, shadeHex(s.accent,-0.25), `${key}s${i}`))}
    </g>
  );
  const light = (lx: number, ly: number, key: string) => (
    <g key={key}>
      <circle cx={lx} cy={ly} r={h * 0.16} fill={s.light} opacity={0.35} />
      <circle cx={lx} cy={ly} r={h * 0.05} fill={shadeHex(s.light!,0.45)} />
      {R(lx - h * 0.02, ly - h * 0.09, h * 0.04, h * 0.05, '#22252B')}
    </g>
  );
  const wing = (side: 0 | 1) => {
    const wx = side === 0 ? x + pierW : cx1;
    const ww = (side === 0 ? cx0 : x + w - pierW) - wx;
    const top = base - wingH;
    const inner = { x: wx + ww * 0.07, y: top + wingH * 0.14, w: ww * 0.86, h: wingH * 0.68 };
    return (
      <g key={`wing${side}`}>
        {R(wx, top, ww, wingH, s.wing)}
        {R(wx, top, Math.max(1.5, w * 0.006), wingH, 'rgba(0,0,0,0.18)')} {/* side return shade */}
        {coping(wx, top, ww, s.coping, `wc${side}`)}
        {/* recessed panel: dark back + inset face */}
        {R(inner.x, inner.y, inner.w, inner.h, 'rgba(0,0,0,0.16)')}
        {s.detail === 'slat-wings' || s.detail === 'wood-slat-centre'
          ? slats(inner.x + 1.5, inner.w - 3, inner.y + 1.5, inner.h - 3, `ws${side}`)
          : <>{R(inner.x + 1.5, inner.y + 1.5, inner.w - 3, inner.h - 3, s.wing)}{grooves(inner.x, inner.w, inner.y, inner.h, 3, `wg${side}`)}</>}
        {(s.detail === 'wood-slits' || s.detail === 'arch-diamond') &&
          R(side === 0 ? wx + ww * 0.04 : wx + ww * 0.78, top + wingH * 0.2, ww * 0.18, wingH * 0.56, s.centre, `wp${side}`)}
        {s.detail === 'gold-bars' && (
          <g>{R(wx + ww * 0.42, top + wingH * 0.34, ww * 0.16, wingH * 0.3, s.accent)}{R(wx + ww * 0.45, top + wingH * 0.38, ww * 0.1, wingH * 0.22, shadeHex(s.centre,-0.15))}</g>
        )}
        {s.detail === 'stone-centre' && grooves(wx, ww, top, wingH, 4, `wv${side}`)}
      </g>
    );
  };
  const pier = (side: 0 | 1) => {
    const px = side === 0 ? x : x + w - pierW;
    const top = base - pierH;
    return (
      <g key={`pier${side}`}>
        {R(px, top, pierW, pierH, s.pier)}
        {R(px + pierW * 0.78, top, pierW * 0.22, pierH, 'rgba(0,0,0,0.22)')} {/* return */}
        {coping(px, top, pierW, s.detail === 'gold-bars' ? s.accent : s.coping, `pc${side}`)}
        {s.detail === 'slat-wings' && [0.3, 0.5, 0.7].map((f, i) => R(px + pierW * f - 1, top + pierH * 0.25, 2, pierH * 0.5, shadeHex(s.pier,-0.45), `pv${side}${i}`))}
        {s.detail === 'gold-tree' && [0.25, 0.45, 0.65].map((f, i) => R(px + pierW * f, top + pierH * 0.18, Math.max(1.5, pierW * 0.09), pierH * 0.62, s.accent, `pg${side}${i}`))}
        {s.detail === 'stone-centre' && [0.3, 0.55, 0.8].map((f, i) => (
          <line key={`ps${side}${i}`} x1={px + pierW * f} y1={top + pierH * 0.2} x2={px + pierW * f} y2={base - h * 0.12} stroke={s.groove} strokeWidth={Math.max(0.7, h * 0.014)} />
        ))}
        {light(px + pierW / 2, top + pierH * 0.42, `pl${side}`)}
      </g>
    );
  };
  const centreDetail = () => {
    const ix = cx0 + cw * 0.1, iw = cw * 0.8, iy = y + h * 0.16, ih = h * 0.72;
    switch (s.detail) {
      case 'wood-slits':
        return <g>{R(ix, iy, iw, ih, s.centre)}{[0.38, 0.5, 0.62].map((f, i) => R(cx0 + cw * f - cw * 0.02, iy + ih * 0.08, cw * 0.04, ih * 0.84, shadeHex(s.centre,-0.55), `c${i}`))}{light(x + w / 2, y + h * 0.3, 'cl')}</g>;
      case 'slat-wings':
        return <g>{R(ix, iy, iw, ih, s.centre)}{grooves(ix, iw, iy, ih, 4, 'cg')}{[0.32, 0.5, 0.68].map((f, i) => R(x + w / 2 - cw * 0.07, y + h * f, cw * 0.14, h * 0.07, s.accent, `cb${i}`))}</g>;
      case 'arch-diamond': {
        const ax = cx0 + cw * 0.22, aw = cw * 0.56;
        return <g>
          <path d={`M ${ax} ${base - h * 0.09} L ${ax} ${y + h * 0.34} Q ${x + w / 2} ${y + h * 0.08} ${ax + aw} ${y + h * 0.34} L ${ax + aw} ${base - h * 0.09} Z`} fill={s.centre} stroke={ink} strokeWidth={0.8} />
          <polygon points={`${x + w / 2},${y + h * 0.34} ${x + w / 2 + cw * 0.09},${y + h * 0.47} ${x + w / 2},${y + h * 0.6} ${x + w / 2 - cw * 0.09},${y + h * 0.47}`} fill={shadeHex(s.accent,0.55)} />
          {R(cx0 + cw * 0.08, iy, cw * 0.05, ih, s.accent)}{R(cx1 - cw * 0.13, iy, cw * 0.05, ih, s.accent)}
        </g>;
      }
      case 'gold-tree': {
        const tx = x + w / 2, ty = base - h * 0.14;
        return <g stroke={s.accent} strokeWidth={Math.max(1.2, h * 0.03)} fill="none" strokeLinecap="round">
          <path d={`M ${tx} ${ty} L ${tx} ${y + h * 0.42}`} />
          {[-1, 1].map((d) => <path key={d} d={`M ${tx} ${y + h * 0.55} Q ${tx + d * cw * 0.16} ${y + h * 0.42} ${tx + d * cw * 0.2} ${y + h * 0.3}`} />)}
          {[-0.2, -0.1, 0, 0.1, 0.2].map((f, i) => <circle key={i} cx={tx + cw * f} cy={y + h * (0.3 - Math.abs(f) * 0.25)} r={h * 0.035} fill={s.accent} stroke="none" />)}
          {R(cx0 + cw * 0.04, iy, cw * 0.035, ih, s.accent)}{R(cx1 - cw * 0.075, iy, cw * 0.035, ih, s.accent)}
        </g>;
      }
      case 'stone-centre':
        return <g>{R(ix, iy, iw, ih, s.centre)}
          {Array.from({ length: 4 }, (_, r) => Array.from({ length: 3 }, (_, c) =>
            R(ix + (iw / 3) * c + 1, iy + (ih / 4) * r + 1, iw / 3 - 2, ih / 4 - 2, r % 2 ? shadeHex(s.centre,0.18) : shadeHex(s.centre,-0.12), `st${r}${c}`)))}
          {light(cx0 + cw * 0.16, y + h * 0.45, 'sl1')}{light(cx1 - cw * 0.16, y + h * 0.45, 'sl2')}</g>;
      case 'wood-slat-centre':
        return <g>{R(ix, iy, iw, ih, s.centre)}
          {Array.from({ length: 9 }, (_, i) => R(ix + (iw / 9) * i + 1, iy, iw / 9 - 2, ih, i % 2 ? shadeHex(s.centre,-0.15) : shadeHex(s.centre,0.15), `wd${i}`))}
          {light(x + w / 2, y + h * 0.42, 'wl')}</g>;
      default: /* gold-bars */
        return <g>{R(ix, iy, iw, ih, s.centre)}
          {[0.38, 0.5, 0.62].map((f, i) => R(cx0 + cw * f - cw * 0.025, iy + ih * 0.12, cw * 0.05, ih * 0.76, s.accent, `gb${i}`))}</g>;
    }
  };
  return (
    <g pointerEvents="none" data-parapet-design={style}>
      {wing(0)}{wing(1)}{pier(0)}{pier(1)}
      {/* central raised panel: frame proud of wings, returns + shadow */}
      {R(cx0 - w * 0.008, y + h * 0.06, cw + w * 0.016, h * 0.94, 'rgba(0,0,0,0.2)')}
      {R(cx0, y, cw, h, s.centreFrame)}
      {R(cx0, y, Math.max(2, w * 0.008), h, 'rgba(255,255,255,0.18)')}
      {R(cx1 - Math.max(2, w * 0.008), y, Math.max(2, w * 0.008), h, 'rgba(0,0,0,0.25)')}
      {coping(cx0, y, cw, s.coping, 'cc')}
      {centreDetail()}
      {/* plinth */}
      {R(x, base - h * 0.09, w, h * 0.09, shadeHex(s.coping,-0.25))}
      {R(x, base - h * 0.09, w, Math.max(1, h * 0.02), 'rgba(255,255,255,0.25)')}
    </g>
  );
}
