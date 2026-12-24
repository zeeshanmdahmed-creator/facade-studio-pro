import { GripHorizontal, X } from 'lucide-react';
import {
  PointerEvent as ReactPointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react';

interface ReferenceImagePanelProps {
  imageUrl: string;
  fileName: string;
  onClose: () => void;
}

interface PanelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

type DragMode = 'move' | 'resize';

interface ActiveDrag {
  mode: DragMode;
  pointerId: number;
  startClientX: number;
  startClientY: number;
  origX: number;
  origY: number;
  origW: number;
  origH: number;
}

const MIN_WIDTH = 180;
const MIN_HEIGHT = 150;
const EDGE_MARGIN = 8;

function getInitialRect(): PanelRect {
  if (typeof window === 'undefined') {
    return { x: 640, y: 112, width: 280, height: 240 };
  }
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(280, Math.max(MIN_WIDTH, vw - 24));
  const height = Math.min(240, Math.max(MIN_HEIGHT, Math.round(vh * 0.36)));
  const x = Math.max(EDGE_MARGIN, vw - width - 24);
  const y = Math.min(Math.max(EDGE_MARGIN, 112), Math.max(EDGE_MARGIN, vh - height - 24));
  return { x, y, width, height };
}

function clampRectToViewport(rect: PanelRect): PanelRect {
  if (typeof window === 'undefined') return rect;
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const maxW = Math.max(MIN_WIDTH, vw - EDGE_MARGIN * 2);
  const maxH = Math.max(MIN_HEIGHT, vh - EDGE_MARGIN * 2);
  const width = Math.min(maxW, Math.max(MIN_WIDTH, rect.width));
  const height = Math.min(maxH, Math.max(MIN_HEIGHT, rect.height));

  const maxX = Math.max(EDGE_MARGIN, vw - width - EDGE_MARGIN);
  const maxY = Math.max(EDGE_MARGIN, vh - 44);
  const x = Math.min(maxX, Math.max(EDGE_MARGIN, rect.x));
  const y = Math.min(maxY, Math.max(EDGE_MARGIN, rect.y));

  return { x, y, width, height };
}

/**
 * Floating draggable & resizable reference floor-plan overlay pinned beside the canvas.
 * Pure visual aid — never part of the elevation SVG or PNG export.
 */
export function ReferenceImagePanel({
  imageUrl,
  fileName,
  onClose,
}: ReferenceImagePanelProps) {
  const [rect, setRect] = useState<PanelRect>(() => getInitialRect());
  const dragRef = useRef<ActiveDrag | null>(null);

  useEffect(() => {
    const handleResize = () => {
      setRect((prev) => clampRectToViewport(prev));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const startDrag = (
    e: ReactPointerEvent<HTMLElement>,
    mode: DragMode
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.stopPropagation();

    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      mode,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: rect.x,
      origY: rect.y,
      origW: rect.width,
      origH: rect.height,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const active = dragRef.current;
    if (!active || active.pointerId !== e.pointerId) return;

    const dx = e.clientX - active.startClientX;
    const dy = e.clientY - active.startClientY;

    if (active.mode === 'move') {
      setRect(
        clampRectToViewport({
          x: active.origX + dx,
          y: active.origY + dy,
          width: active.origW,
          height: active.origH,
        })
      );
    } else {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const maxW = Math.max(MIN_WIDTH, vw - active.origX - EDGE_MARGIN);
      const maxH = Math.max(MIN_HEIGHT, vh - active.origY - EDGE_MARGIN);
      const nextW = Math.min(maxW, Math.max(MIN_WIDTH, active.origW + dx));
      const nextH = Math.min(maxH, Math.max(MIN_HEIGHT, active.origH + dy));
      setRect({
        x: active.origX,
        y: active.origY,
        width: Math.round(nextW),
        height: Math.round(nextH),
      });
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLElement>) => {
    const active = dragRef.current;
    if (!active || active.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
  };

  return (
    <section
      aria-label="Reference plan image"
      className="fixed z-40 flex flex-col rounded-lg bg-white border border-slate-300 shadow-lg overflow-hidden select-none"
      style={{
        left: `${rect.x}px`,
        top: `${rect.y}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
      }}
    >
      {/* Draggable panel header */}
      <div
        onPointerDown={(e) => startDrag(e, 'move')}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{ touchAction: 'none' }}
        className="h-9 shrink-0 px-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 cursor-move"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <GripHorizontal
            className="w-3.5 h-3.5 text-slate-400 shrink-0"
            aria-hidden="true"
          />
          <span
            className="text-xs font-semibold text-slate-800 truncate"
            title={fileName}
          >
            Reference plan
          </span>
        </div>

        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onClose}
          aria-label="Close reference image"
          className="h-6 w-6 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 inline-flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Reference image viewport */}
      <div className="relative flex-1 min-h-0 bg-[#F8FAFC] p-2 flex items-center justify-center overflow-hidden">
        <img
          src={imageUrl}
          alt={`Reference floor plan: ${fileName}`}
          draggable={false}
          className="max-w-full max-h-full object-contain pointer-events-none select-none"
        />

        {/* Bottom-right corner resize handle */}
        <div
          role="separator"
          aria-label="Resize reference image panel"
          onPointerDown={(e) => startDrag(e, 'resize')}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{ touchAction: 'none' }}
          className="absolute right-0 bottom-0 w-6 h-6 cursor-nwse-resize flex items-end justify-end p-1 text-slate-400 hover:text-[#1D4ED8] transition-colors"
        >
          <svg
            width="11"
            height="11"
            viewBox="0 0 11 11"
            fill="none"
            aria-hidden="true"
          >
            <line
              x1="10"
              y1="2"
              x2="2"
              y2="10"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeLinecap="round"
            />
            <line
              x1="10"
              y1="6"
              x2="6"
              y2="10"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>
    </section>
  );
}
