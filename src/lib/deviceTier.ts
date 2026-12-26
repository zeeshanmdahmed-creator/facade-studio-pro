/** Device capability tiers for render quality (v17.63).
 * iPads report a large viewport (min dimension 744-1024 CSS px), so a
 * plain "<700px = phone" check treated them as desktops: DPR 2, 2048
 * shadow maps, bloom and 4x MSAA HalfFloat compositing — the iPad lag
 * Zeeshan reported while his laptop was fine. Tier by input + size:
 *  - phone:   small viewport
 *  - tablet:  coarse primary pointer / touch-first large screen
 *             (incl. iPad Safari's desktop UA: MacIntel + touch points)
 *  - desktop: fine pointer (mouse/trackpad), full quality unchanged
 */
export type DeviceTier = 'phone' | 'tablet' | 'desktop';

export function detectDeviceTier(): DeviceTier {
  if (typeof window === 'undefined') return 'desktop';
  const minDim = Math.min(window.innerWidth, window.innerHeight);
  if (minDim < 700) return 'phone';
  const coarse = window.matchMedia?.('(pointer: coarse)').matches === true;
  const ipadDesktopUa =
    navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  if (coarse || ipadDesktopUa) return 'tablet';
  return 'desktop';
}

export const isTouchTier = (t: DeviceTier) => t !== 'desktop';
