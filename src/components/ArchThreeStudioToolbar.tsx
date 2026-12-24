import { Camera, Download } from 'lucide-react';
import type {
  ArchCameraPreset,
  ThreeStudioMode,
} from '../lib/archThreeStudioModes';

export interface ArchThreeStudioToolbarProps {
  studioMode: ThreeStudioMode;
  activeCamera: ArchCameraPreset;
  onChangeStudioMode: (mode: ThreeStudioMode) => void;
  onSelectCamera: (preset: ArchCameraPreset) => void;
  onExportStudioPng: () => void;
}

const MODE_OPTIONS: readonly { id: ThreeStudioMode; label: string; title: string }[] = [
  { id: 'standard', label: '3D PBR', title: 'Standard textured 3D view' },
  {
    id: 'sketchup-clay',
    label: 'SketchUp Clay',
    title: 'Reference 1 look: matte white-grey clay + crisp sun shadows + ink edges',
  },
  {
    id: 'hand-rendered-3d',
    label: 'Hand-Rendered 3D',
    title: 'Reference 2 look: real stone/teak/ACP + graphite ink edges + desaturated plants',
  },
];

const CAMERA_OPTIONS: readonly {
  id: ArchCameraPreset;
  label: string;
  title: string;
}[] = [
  {
    id: 'clay-ortho-front',
    label: 'Front Ortho',
    title: '14° straight-vertical elevation camera (Reference 1 framing)',
  },
  {
    id: 'hand-1pt-front',
    label: '1-Pt Sketch',
    title: '28° eye-level 1-point elevation camera showing garage & soffit depth (Reference 2 framing)',
  },
  {
    id: 'corner-3d',
    label: 'Corner',
    title: 'Standard 3/4 architectural corner view',
  },
];

/**
 * Compact floating architectural studio bar mounted inside ThreeDPreview.
 */
export function ArchThreeStudioToolbar({
  studioMode,
  activeCamera,
  onChangeStudioMode,
  onSelectCamera,
  onExportStudioPng,
}: ArchThreeStudioToolbarProps) {
  return (
    <div
      role="group"
      aria-label="3D Architectural Studio Finish and Elevation Camera"
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute top-14 right-3 left-3 sm:left-auto z-20 flex flex-wrap items-center gap-1.5 px-2 py-1.5 rounded-lg bg-white/95 backdrop-blur-[2px] border border-slate-200 shadow-sm max-w-[calc(100vw-1.5rem)]"
    >
      {/* Render Finish Selector */}
      <div className="inline-flex items-center gap-0.5 bg-slate-100/80 p-0.5 rounded-md">
        {MODE_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            title={opt.title}
            aria-pressed={studioMode === opt.id}
            onClick={() => onChangeStudioMode(opt.id)}
            className={`h-7 px-2 rounded text-[11px] font-medium transition-colors ${
              studioMode === opt.id
                ? 'bg-[#2B2722] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <span className="h-4 w-px bg-slate-200" aria-hidden="true" />

      {/* 2D-Aligned Elevation Camera Selector */}
      <div className="inline-flex items-center gap-0.5">
        <Camera className="w-3.5 h-3.5 text-slate-400 mx-1" aria-hidden="true" />
        {CAMERA_OPTIONS.map((cam) => (
          <button
            key={cam.id}
            type="button"
            title={cam.title}
            aria-pressed={activeCamera === cam.id}
            onClick={() => onSelectCamera(cam.id)}
            className={`h-7 px-2 rounded text-[11px] font-medium transition-colors ${
              activeCamera === cam.id
                ? 'bg-amber-100 text-amber-950 border border-amber-300'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-transparent'
            }`}
          >
            {cam.label}
          </button>
        ))}
      </div>

      <span className="h-4 w-px bg-slate-200" aria-hidden="true" />

      {/* Studio PNG Export */}
      <button
        type="button"
        onClick={onExportStudioPng}
        title="Export high-resolution PNG in the active studio style"
        className="h-7 px-2.5 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
      >
        <Download className="w-3 h-3" aria-hidden="true" />
        Studio PNG
      </button>
    </div>
  );
}
