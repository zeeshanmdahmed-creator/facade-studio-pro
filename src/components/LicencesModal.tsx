import { useEffect } from 'react';
import { X } from 'lucide-react';
import { MATERIAL_LICENCE_NOTICE } from '../lib/materialLibrary';

/**
 * About / open-source licences page (in-app modal).
 * Lists the third-party libraries actually bundled into Facade Studio
 * (versions verified against node_modules at build time, 2026-12-23)
 * with their licences, so the app can be sold/shared with attribution
 * intact. Facade geometry, presets and drawings are original work.
 */
interface LicenceEntry {
  name: string;
  version: string;
  licence: string;
  use: string;
  copyright: string;
  url: string;
}

const LICENCES: LicenceEntry[] = [
  {
    name: 'Three.js (three)',
    version: '0.187.0',
    licence: 'MIT',
    use: '3D preview, orbit controls, GLB export, PMREM environment, GTAO algorithm reference (adapted)',
    copyright: 'Copyright © 2010-2026 three.js authors',
    url: 'https://threejs.org/',
  },
  {
    name: 'N8AO (n8ao)',
    version: '2.1.2',
    licence: 'CC0-1.0',
    use: 'Ambient-occlusion depth shading in 3D',
    copyright: 'Dedicated to the public domain (CC0 1.0 Universal)',
    url: 'https://github.com/N8python/n8ao',
  },
  {
    name: 'HDRI sky environment + GTAO pass (Stage 9)',
    version: 'Stage 9',
    licence: 'Original work (no third-party HDRI files)',
    use: 'Procedural float equirect sky (sun disc, clouds, horizon, ground bounce) baked in-app for glass/metal reflections; GTAO horizon AO implemented in-app following Jimenez et al. / three.js MIT algorithm — no Poly Haven / ambientCG HDRI files bundled, no CDN',
    copyright: 'Generated in code for Facade Studio',
    url: 'https://iryoku.com/downloads/Practical-Realtime-Strategies-for-Accurate-Indirect-Occlusion.pdf',
  },
  {
    name: 'Fenestra interior windows + parametric plants (Stage 10)',
    version: 'Stage 10',
    licence: 'Original work (ideas: three-fenestra MIT, ez-tree MIT)',
    use: 'Interior-mapping window shader (room/curtains/blinds behind glass, one draw per pane) and parametric neem/palm/bougainvillea/shrub plants with instanced leaf cards — implemented from scratch for Facade Studio; no three-fenestra or ez-tree source/assets bundled, no CDN',
    copyright: 'Generated in code for Facade Studio',
    url: 'https://threejs.org/',
  },
  {
    name: 'postprocessing',
    version: '6.39.6',
    licence: 'Zlib',
    use: 'SMAA / effect composer for the 3D view',
    copyright: 'Copyright © 2015 Raoul van Rüschen',
    url: 'https://github.com/pmndrs/postprocessing',
  },
  {
    name: 'three-gpu-pathtracer',
    version: '0.0.28',
    licence: 'MIT',
    use: 'Path-traced Render Sheet stills',
    copyright: 'Copyright (c) 2021 Garrett Johnson',
    url: 'https://github.com/gkjohnson/three-gpu-pathtracer',
  },
  {
    name: 'three-mesh-bvh',
    version: '0.9.18',
    licence: 'MIT',
    use: 'BVH acceleration for the path tracer',
    copyright: 'Copyright (c) 2018 Garrett Johnson',
    url: 'https://github.com/gkjohnson/three-mesh-bvh',
  },
  {
    name: 'OpenSKP (openskp)',
    version: '1.8.0',
    licence: 'MIT',
    use: 'SketchUp (.skp) export',
    copyright: 'Copyright (c) 2024-2026 Ahsan Mehmood',
    url: 'https://openskp.com',
  },
  {
    name: 'React + React DOM',
    version: '19.3.1',
    licence: 'MIT',
    use: 'App UI framework',
    copyright: 'Copyright (c) Meta Platforms, Inc. and affiliates',
    url: 'https://react.dev/',
  },
  {
    name: 'Lucide (lucide-react)',
    version: '0.546.0',
    licence: 'ISC',
    use: 'Toolbar and UI icons',
    copyright:
      'Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2023 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2025.',
    url: 'https://lucide.dev',
  },
  {
    name: 'Tailwind CSS',
    version: '4.3.5',
    licence: 'MIT',
    use: 'UI styling (build-time)',
    copyright: 'Copyright (c) Tailwind Labs, Inc.',
    url: 'https://tailwindcss.com',
  },
  {
    name: 'Vite',
    version: '8.4.1',
    licence: 'MIT',
    use: 'Build tool (not shipped as a runtime library)',
    copyright: 'Vite contributors',
    url: 'https://vite.dev',
  },
  {
    name: 'Material Library textures (24 materials)',
    version: 'Stage 8',
    licence: 'Original work (no third-party texture files)',
    use: 'Stone / wood / concrete / brick / paving / marble / plaster textures — same 512px seamless texture in 2D pattern + 3D albedo/normal/roughness at true scale',
    copyright: 'Procedural textures generated in code for Facade Studio; no Poly Haven / ambientCG / Twinmotion / Megascans files bundled',
    url: 'https://polyhaven.com/license',
  },
  {
    name: 'Plus Jakarta Sans + IBM Plex Mono (Google Fonts)',
    version: 'webfont',
    licence: 'SIL Open Font License 1.1 (OFL)',
    use: 'UI and measurement typography',
    copyright: 'Respective font authors, via Google Fonts',
    url: 'https://fonts.google.com/',
  },
];

export function LicencesModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <button
        type="button"
        aria-label="Close About and licences"
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/45 cursor-default"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="licences-title"
        data-testid="licences-modal"
        className="relative w-full max-w-2xl max-h-[88dvh] overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xl"
      >
        <div className="sticky top-0 flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
          <div>
            <h2
              id="licences-title"
              className="text-base font-semibold text-slate-900"
            >
              About Facade Studio
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Residential elevation designer — 2D CAD, 3D preview, render
              sheets and client exports. Elevation geometry, presets and
              drawings are original work; the open-source libraries below
              are used under their own licences.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close About and licences"
            className="h-8 w-8 shrink-0 inline-flex items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-5 py-4">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Open-source licences
          </h3>
          <ul className="mt-3 divide-y divide-slate-100">
            {LICENCES.map((entry) => (
              <li key={entry.name} className="py-3">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <a
                    href={entry.url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`${entry.name} project page (opens in a new tab)`}
                    className="text-sm font-semibold text-[#1D4ED8] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded"
                  >
                    {entry.name}
                  </a>
                  <span className="font-mono text-[11px] text-slate-500">
                    {entry.version}
                  </span>
                  <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                    {entry.licence}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600">{entry.use}</p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {entry.copyright}
                </p>
              </li>
            ))}
          </ul>
          <p className="mt-4 rounded-md border border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] leading-relaxed text-slate-600">
            MIT, ISC and Zlib licences require keeping the copyright and
            permission notices with copies of the software; CC0 places N8AO
            in the public domain; the fonts are under the SIL Open Font
            License. Full licence texts ship with each library package.
            No external photos, models or textures are bundled — materials
            and environment are generated procedurally in-app.
          </p>
          <p
            data-testid="material-licence-notice"
            className="mt-2.5 rounded-md border border-slate-200 bg-white px-3 py-2.5 text-[11px] leading-relaxed text-slate-600"
          >
            {MATERIAL_LICENCE_NOTICE}
          </p>
        </div>
      </div>
    </div>
  );
}
