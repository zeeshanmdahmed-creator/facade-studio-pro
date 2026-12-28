/**
 * Minimal local typings for n8ao 2.1.2 (CC0-1.0), which ships no .d.ts.
 * Only the surface Facade Studio uses is declared.
 */
declare module 'n8ao' {
  import type * as THREE from 'three';
  import type { Pass } from 'postprocessing';

  export interface N8AOConfiguration {
    aoSamples: number;
    /** Occlusion radius in world units — scene units are FEET here. */
    aoRadius: number;
    aoTones: number;
    denoiseSamples: number;
    denoiseRadius: number;
    distanceFalloff: number;
    intensity: number;
    denoiseIterations: number;
    renderMode: number;
    biasOffset: number;
    biasMultiplier: number;
    color: THREE.Color;
    gammaCorrection: boolean;
    screenSpaceRadius: boolean;
    halfRes: boolean;
    depthAwareUpsampling: boolean;
    colorMultiply: boolean;
    transparencyAware: boolean;
    accumulate: boolean;
    neuralDenoise: boolean;
    depthMips: boolean;
  }

  export class N8AOPostPass extends Pass {
    constructor(
      scene: THREE.Scene,
      camera: THREE.Camera,
      width?: number,
      height?: number
    );
    scene: THREE.Scene;
    camera: THREE.Camera;
    width: number;
    height: number;
    configuration: N8AOConfiguration;
    autoDetectTransparency: boolean;
    setQualityMode(
      mode:
        | 'Performance'
        | 'Low'
        | 'Medium'
        | 'High'
        | 'Ultra'
        | 'Neural-Performance'
        | 'Neural-Low'
        | 'Neural-Medium'
        | 'Neural-High'
    ): void;
    setDisplayMode(
      mode: 'Combined' | 'AO' | 'No AO' | 'Split' | 'Split AO'
    ): void;
  }

  export class N8AOPass extends Pass {
    constructor(
      scene: THREE.Scene,
      camera: THREE.Camera,
      width?: number,
      height?: number
    );
    scene: THREE.Scene;
    camera: THREE.Camera;
    configuration: N8AOConfiguration;
  }
}
