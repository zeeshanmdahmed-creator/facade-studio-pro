import type { RenderFinish2D } from './archDepthEngine';

/**
 * Temporary 2D finish switch (v17.74, reel clay->real transition).
 * Dispatching this event re-renders every ElevationCanvas in the given
 * finish WITHOUT persisting it — the user's stored finish is untouched.
 * Reel export uses it to capture a true SketchUp Clay render of the
 * same elevation, then switches back to the original finish.
 */
export const FINISH_2D_SYNC_EVENT = 'facade-studio:finish-2d';

export function dispatchFinish2D(finish: RenderFinish2D): void {
  try {
    window.dispatchEvent(new CustomEvent<RenderFinish2D>(FINISH_2D_SYNC_EVENT, { detail: finish }));
  } catch { /* ignore */ }
}

/** Wait two animation frames so React has re-rendered the SVG. */
export function nextFrames(n = 2): Promise<void> {
  return new Promise((resolve) => {
    const step = (left: number) => {
      if (left <= 0) resolve();
      else requestAnimationFrame(() => step(left - 1));
    };
    step(n);
  });
}
