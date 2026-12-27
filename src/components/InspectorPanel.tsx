import {
  ArrowUpFromLine,
  BringToFront,
  Columns3,
  Copy,
  FlipHorizontal2,
  FlipVertical2,
  Link2,
  Link2Off,
  Minus,
  Plus,
  SendToBack,
  Trash2,
  X,
} from 'lucide-react';
import { ChangeEvent, FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_ELEMENT_COLOR,
  MaterialSwatch,
  findMaterialSwatchByHex,
  getMaterialSwatchById,
} from '../lib/colors';
import {
  ElevationModel,
  findElementFloor,
  formatDatumLevel,
  formatFeetToFeetInches,
  formatInches,
  splitFeetInches,
} from '../lib/elevation';
import {
  BALCONY_FRAME_STYLES,
  BALCONY_RAILING_STYLES,
  CURTAIN_STYLES,
  CurtainStyle,
  DEFAULT_CURTAIN_STYLE,
  DEFAULT_REVEAL_DEPTH_INCHES,
  MAX_REVEAL_DEPTH_INCHES,
  MIN_REVEAL_DEPTH_INCHES,
  MAX_RECESS_DEPTH_INCHES,
  MIN_RECESS_DEPTH_INCHES,
  clampRecessDepthInches,
  clampRevealDepthInches,
  getDefaultRecessDepthInches,
  supportsCurtainKind,
  supportsRecessKind,
  supportsRevealKind,
  BalconyFrameStyle,
  BalconyRailingStyle,
  DEFAULT_BALCONY_FRAME_STYLE,
  DEFAULT_BALCONY_RAILING_STYLE,
  DEFAULT_DEPTH_SHADOW,
  DEFAULT_WINDOW_BORDER_STYLE,
  ElementStyle,
  FacadeElement,
  MAX_DEPTH_SHADOW,
  MAX_DIVISIONS,
  MIN_DEPTH_SHADOW,
  MIN_DIVISIONS,
  WINDOW_BORDER_STYLES,
  WindowBorderStyle,
  clampDepthShadow,
  clampDivisions,
  clampElementPosition,
  getBalconyRailingStyleName,
  getDefaultDivisions,
  getElementDefinition,
  getElementCategoryLabel,
  getMaxElevationTopInches,
  getStyleDefinition,
  getStylesForKind,
  isRoofElementKind,
  supportsDivisionsKind,
  BOSS_GRAMMAR_DEFAULT_COLORS,
} from '../lib/elements';
import { ColourControl } from './ColourControl';
import {
  MAX_DYNAMIC_ARRAY,
  MIN_DYNAMIC_ARRAY,
  clampDynamicArray,
  getDynamicParams,
  getDynamicState,
  getDynamicStates,
  getDynamicValue,
  patchForDynamic,
} from '../lib/dynamicProps';

const BOSS_COLOUR_LABELS: Record<string, [string, string]> = {
  window: ['Glass tint (Premium)', 'Sill / hardware (Premium)'],
  'x-beam-wall-washer': ['Beam colour', 'Beam core colour'],
  'voronoi-cnc-jali': ['Reveal shadow colour', 'Frame colour'],
  'circle-cutout-pilaster': ['Reveal colour', 'Capital / base trim'],
  'slotted-ladder-pier': ['Slot reveal colour', 'Capital / base trim'],
  'niche-bar-parapet': ['Bar colour', 'Coping colour'],
  't-post-glass-rail': ['Glass tint', 'Top rail colour'],
  'scalloped-twin-arch-fascia': ['Soffit colour', 'Pendant lamp colour'],
  'checkered-ramp-steps': ['Dark tile colour', 'Kerb colour'],
  'tpl-balcony-navy-groove': ['Groove / pillar colour', 'Trim colour'],
  'tpl-balcony-ochre-voronoi': ['Voronoi screen colour', 'Trim colour'],
  'tpl-balcony-twin-arch': ['Soffit colour', 'Pendant lamp colour'],
  'tpl-balcony-niche-bar': ['Bar colour', 'Coping colour'],
  'tpl-balcony-t-post-glass': ['Glass tint', 'Top rail colour'],
  'tpl-balcony-slotted-pier': ['Slot reveal colour', 'Trim colour'],
};

interface InspectorPanelProps {
  element: FacadeElement;
  model: ElevationModel;
  canBringForward: boolean;
  canSendBackward: boolean;
  onUpdate: (
    id: string,
    patch: Partial<FacadeElement>,
    options?: { skipHistory?: boolean; disableCoalesce?: boolean }
  ) => void;
  onMirror: (id: string) => void;
  onCopyUp: (id: string) => void;
  onArray: (id: string, count: number, gapInches: number) => void;
  onBringForward: (id: string) => void;
  onSendBackward: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

interface FeetInchesInputProps {
  idPrefix: string;
  label: string;
  totalInches: number;
  minInches: number;
  maxInches: number;
  allowNegative?: boolean;
  onChange: (nextInches: number) => void;
}

/**
 * Dual feet + inches numeric input that preserves exact user keystrokes while focused
 * and never overwrites the field mid-typing.
 */
function FeetInchesInput({
  idPrefix,
  label,
  totalInches,
  minInches,
  maxInches,
  allowNegative = false,
  onChange,
}: FeetInchesInputProps) {
  const split = splitFeetInches(totalInches);
  const [feetText, setFeetText] = useState<string>(
    split.sign < 0 ? `-${split.feet}` : String(split.feet)
  );
  const [inchesText, setInchesText] = useState<string>(String(split.inches));

  const feetRef = useRef<HTMLInputElement>(null);
  const inchesRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const active = document.activeElement;
    if (active !== feetRef.current && active !== inchesRef.current) {
      const next = splitFeetInches(totalInches);
      setFeetText(next.sign < 0 ? `-${next.feet}` : String(next.feet));
      setInchesText(String(next.inches));
    }
  }, [totalInches]);

  const commitValues = (nextFeetStr: string, nextInchesStr: string) => {
    const parsedFeet =
      nextFeetStr === '' || nextFeetStr === '-' ? 0 : Number.parseInt(nextFeetStr, 10);
    const parsedInches =
      nextInchesStr === '' ? 0 : Number.parseInt(nextInchesStr, 10);

    if (Number.isNaN(parsedFeet) || Number.isNaN(parsedInches)) return null;

    const isNeg = allowNegative && nextFeetStr.startsWith('-');
    const absTotal = Math.abs(parsedFeet) * 12 + Math.abs(parsedInches);
    const signedTotal = isNeg ? -absTotal : absTotal;
    const clamped = Math.min(maxInches, Math.max(minInches, signedTotal));
    onChange(clamped);
    return clamped;
  };
  const syncDisplay = (total: number) => {
    const n = splitFeetInches(total);
    setFeetText(n.sign < 0 ? `-${n.feet}` : String(n.feet));
    setInchesText(String(n.inches));
  };
  const handleKeyDown = (unit: 'ft' | 'in') => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') { const c = commitValues(feetText, inchesText); if (c !== null) syncDisplay(c); e.currentTarget.blur(); }
    else if (e.key === 'Escape') { syncDisplay(totalInches); e.currentTarget.blur(); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const step = unit === 'ft' ? 12 : e.shiftKey ? 6 : 1;
      const next = Math.min(maxInches, Math.max(minInches, totalInches + (e.key === 'ArrowUp' ? step : -step)));
      onChange(next); syncDisplay(next);
    }
  };

  const handleFeetChange = (e: ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    const pattern = allowNegative ? /^-?\d*$/ : /^\d*$/;
    if (!pattern.test(val)) return;
    setFeetText(val);
    if (val !== '' && val !== '-') {
      commitValues(val, inchesText);
    }
  };

  const handleInchesChange = (e: ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (!/^\d*$/.test(val)) return;
    setInchesText(val);
    if (val !== '') {
      commitValues(feetText, val);
    }
  };

  const handleBlur = () => {
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (active !== feetRef.current && active !== inchesRef.current) {
        const committed = commitValues(feetText, inchesText);
        syncDisplay(committed ?? totalInches);
      }
    });
  };

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 mb-1.5">
        <label
          htmlFor={`${idPrefix}-ft`}
          className="text-xs font-medium text-slate-700"
        >
          {label}
        </label>
        <span className="font-mono tabular-nums text-[11px] text-slate-500">
          {formatInches(totalInches)}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="relative">
          <input
            ref={feetRef}
            id={`${idPrefix}-ft`}
            type="text"
            inputMode="numeric"
            value={feetText}
            onChange={handleFeetChange}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown('ft')}
            aria-label={`${label} feet`}
            className="w-full h-9 pl-2.5 pr-7 rounded-md bg-white border border-slate-300 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400"
          >
            ft
          </span>
        </div>
        <div className="relative">
          <input
            ref={inchesRef}
            id={`${idPrefix}-in`}
            type="text"
            inputMode="numeric"
            value={inchesText}
            onChange={handleInchesChange}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown('in')}
            aria-label={`${label} inches`}
            className="w-full h-9 pl-2.5 pr-7 rounded-md bg-white border border-slate-300 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400"
          >
            in
          </span>
        </div>
      </div>
    </div>
  );
}

export function InspectorPanel({
  element,
  model,
  canBringForward,
  canSendBackward,
  onUpdate,
  onMirror,
  onCopyUp,
  onArray,
  onBringForward,
  onSendBackward,
  onDuplicate,
  onDelete,
  onClose,
}: InspectorPanelProps) {
  const [arrayCountText, setArrayCountText] = useState<string>('2');
  /** Rayon-style Modify: lock width/height ratio, and anchor (corner vs centre) */
  const [lockAspect, setLockAspect] = useState<boolean>(false);
  const [anchor, setAnchor] = useState<'corner' | 'middle'>('corner');
  const [arrayGapFtText, setArrayGapFtText] = useState<string>('2');
  const [arrayGapInText, setArrayGapInText] = useState<string>('0');

  const def = getElementDefinition(element.kind);
  const styleOptions = getStylesForKind(element.kind);
  const activeStyleDef = getStyleDefinition(element.kind, element.style);
  const isWindow = element.kind === 'window';
  const isGlazedDivisionKind =
    element.kind === 'window' ||
    element.kind === 'box-bay-window' ||
    element.kind === 'corner-l-window' ||
    element.kind === 'staircase-glazing' ||
    element.kind === 'balcony-glass-slider';
  const supportsDivisions = supportsDivisionsKind(element.kind);
  const activeDivisions = supportsDivisions
    ? clampDivisions(
        element.divisions ??
          getDefaultDivisions(element.kind, element.style) ??
          MIN_DIVISIONS
      )
    : MIN_DIVISIONS;
  const activeDepthShadow = clampDepthShadow(
    element.depthShadow ?? DEFAULT_DEPTH_SHADOW
  );
  const depthStrengthLabel =
    activeDepthShadow === 0
      ? 'Flat'
      : activeDepthShadow <= 35
        ? 'Subtle'
        : activeDepthShadow <= 70
          ? 'Medium'
          : 'Deep';
  const activeWindowBorder: WindowBorderStyle =
    element.borderStyle ?? DEFAULT_WINDOW_BORDER_STYLE;
  const isBalcony = element.kind === 'balcony' || String(element.kind).startsWith('tpl-balcony-');
  const activeRailingStyle: BalconyRailingStyle =
    element.railingStyle ?? DEFAULT_BALCONY_RAILING_STYLE;
  const activeFrameStyle: BalconyFrameStyle =
    element.frameStyle ?? DEFAULT_BALCONY_FRAME_STYLE;
  const floor = findElementFloor(model, element.yInches, element.heightInches);
  const isRoofElement = isRoofElementKind(element.kind);
  const isOnRoof = element.yInches >= model.terraceLevelInches;
  const maxTopInches = getMaxElevationTopInches(model, element.kind);
  const baseLevelInches = isOnRoof
    ? model.parapetTopInches
    : floor.floorLevelInches;
  const sillAboveBaseInches = Math.round(element.yInches - baseLevelInches);
  const topAboveBaseInches = sillAboveBaseInches + element.heightInches;
  const topAboveGLInches = element.yInches + element.heightInches;

  const floorAbove = !isOnRoof ? model.floors[floor.index + 1] ?? null : null;
  const canCopyUp = floorAbove !== null;

  const parsedArrayCount =
    arrayCountText === '' ? 0 : Number.parseInt(arrayCountText, 10);
  const requestedArrayCopies =
    Number.isFinite(parsedArrayCount) && parsedArrayCount > 0
      ? Math.min(50, parsedArrayCount)
      : 0;
  const parsedGapFt =
    arrayGapFtText === '' ? 0 : Number.parseInt(arrayGapFtText, 10);
  const parsedGapIn =
    arrayGapInText === '' ? 0 : Number.parseInt(arrayGapInText, 10);
  const arrayGapInches =
    (Number.isFinite(parsedGapFt) ? Math.max(0, parsedGapFt) : 0) * 12 +
    (Number.isFinite(parsedGapIn) ? Math.max(0, parsedGapIn) : 0);
  const arrayStepInches = element.widthInches + arrayGapInches;
  const remainingRightInches = Math.max(
    0,
    model.plotWidthInches - (element.xInches + element.widthInches)
  );
  const maxFittingCopies =
    arrayStepInches > 0
      ? Math.floor((remainingRightInches + 0.001) / arrayStepInches)
      : 0;
  const copiesToPlace = Math.min(requestedArrayCopies, maxFittingCopies);
  const canArray = requestedArrayCopies > 0 && copiesToPlace > 0;

  const handleArraySubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canArray) return;
    onArray(element.id, requestedArrayCopies, arrayGapInches);
  };

  const handleStyleChange = (e: ChangeEvent<HTMLSelectElement>) => {
    const nextStyle = e.target.value as ElementStyle;
    const styleDef = getStyleDefinition(element.kind, nextStyle);
    if (!styleDef) return;

    const nextWidth = Math.min(
      Math.round(model.plotWidthInches),
      Math.max(def.minWidthInches, styleDef.defaultWidthInches)
    );
    const nextHeight = Math.min(
      maxTopInches,
      Math.max(def.minHeightInches, styleDef.defaultHeightInches)
    );
    const clamped = clampElementPosition(
      element.xInches,
      element.yInches,
      nextWidth,
      nextHeight,
      model,
      element.kind
    );

    onUpdate(element.id, {
      style: styleDef.id,
      divisions: undefined,
      widthInches: nextWidth,
      heightInches: nextHeight,
      xInches: clamped.xInches,
      yInches: clamped.yInches,
    });
  };

  const handleDivisionsChange = (nextCount: number) => {
    const clamped = clampDivisions(nextCount);
    onUpdate(element.id, { divisions: clamped });
  };

  const handleDepthShadowChange = (nextDepth: number, discrete = false) => {
    const clamped = clampDepthShadow(nextDepth);
    onUpdate(element.id, { depthShadow: clamped }, discrete ? { disableCoalesce: true } : undefined);
  };

  const handleLabelChange = (e: ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    onUpdate(element.id, {
      label: val,
      isCustomLabel: val.trim().length > 0 && val.trim() !== def.name,
    });
  };

  const handleLabelBlur = () => {
    const trimmed = element.label.trim();
    if (!trimmed) {
      onUpdate(element.id, {
        label: def.name,
        isCustomLabel: false,
      });
    } else if (trimmed !== element.label) {
      onUpdate(element.id, {
        label: trimmed,
        isCustomLabel: trimmed !== def.name,
      });
    }
  };

  const handleWidthChange = (nextWidth: number) => {
    const widthInches = Math.min(
      model.plotWidthInches,
      Math.max(def.minWidthInches, nextWidth)
    );
    const nextHeight = lockAspect
      ? Math.min(
          maxTopInches,
          Math.max(
            def.minHeightInches,
            Math.round((widthInches * element.heightInches) / Math.max(1, element.widthInches))
          )
        )
      : element.heightInches;
    const clamped = clampElementPosition(
      anchor === 'middle' ? element.xInches + (element.widthInches - widthInches) / 2 : element.xInches,
      element.yInches,
      widthInches,
      nextHeight,
      model,
      element.kind
    );
    onUpdate(element.id, {
      widthInches,
      heightInches: nextHeight,
      xInches: clamped.xInches,
      yInches: clamped.yInches,
    });
  };

  const handleHeightChange = (nextHeight: number) => {
    const heightInches = Math.min(
      maxTopInches,
      Math.max(def.minHeightInches, nextHeight)
    );
    const nextWidth = lockAspect
      ? Math.min(
          model.plotWidthInches,
          Math.max(
            def.minWidthInches,
            Math.round((heightInches * element.widthInches) / Math.max(1, element.heightInches))
          )
        )
      : element.widthInches;
    const clamped = clampElementPosition(
      anchor === 'middle' ? element.xInches + (element.widthInches - nextWidth) / 2 : element.xInches,
      element.yInches,
      nextWidth,
      heightInches,
      model,
      element.kind
    );
    onUpdate(element.id, {
      widthInches: nextWidth,
      heightInches,
      xInches: clamped.xInches,
      yInches: clamped.yInches,
    });
  };

  const handleXChange = (nextX: number) => {
    const clamped = clampElementPosition(
      nextX,
      element.yInches,
      element.widthInches,
      element.heightInches,
      model,
      element.kind
    );
    onUpdate(element.id, { xInches: clamped.xInches });
  };

  /** Anchor = middle: the position input edits the element's centre line instead of its left edge */
  const handleCentreChange = (nextCentre: number) => {
    const nextX = nextCentre - element.widthInches / 2;
    const clamped = clampElementPosition(
      nextX,
      element.yInches,
      element.widthInches,
      element.heightInches,
      model,
      element.kind
    );
    onUpdate(element.id, { xInches: clamped.xInches });
  };

  const handleHorizontalAlign = (mode: 'left' | 'center' | 'right') => {
    const rawX = mode === 'left' ? 0 : mode === 'center' ? Math.round((model.plotWidthInches - element.widthInches) / 2) : model.plotWidthInches - element.widthInches;
    const clamped = clampElementPosition(rawX, element.yInches, element.widthInches, element.heightInches, model, element.kind);
    onUpdate(element.id, { xInches: clamped.xInches }, { disableCoalesce: true });
  };

  const handleSillChange = (nextOffsetAboveBase: number) => {
    const nextY = baseLevelInches + nextOffsetAboveBase;
    const clamped = clampElementPosition(
      element.xInches,
      nextY,
      element.widthInches,
      element.heightInches,
      model,
      element.kind
    );
    onUpdate(element.id, { yInches: clamped.yInches });
  };

  const handleFloorChange = (e: ChangeEvent<HTMLSelectElement>) => {
    if (e.target.value === 'roof') {
      const clamped = clampElementPosition(
        element.xInches,
        model.parapetTopInches,
        element.widthInches,
        element.heightInches,
        model,
        element.kind
      );
      onUpdate(element.id, { yInches: clamped.yInches });
      return;
    }

    const targetFloorIndex = Number.parseInt(e.target.value, 10);
    const targetFloor = model.floors[targetFloorIndex];
    if (!targetFloor) return;
    const nextY = targetFloor.floorLevelInches + Math.max(0, sillAboveBaseInches);
    const clamped = clampElementPosition(
      element.xInches,
      nextY,
      element.widthInches,
      element.heightInches,
      model,
      element.kind
    );
    onUpdate(element.id, { yInches: clamped.yInches });
  };

  const QUICK_SILL_INCHES = 36; // 3'-0" above floor FFL
  const QUICK_DOOR_HEIGHT_INCHES = 84; // 7'-0" standard door band height

  const handleQuickVerticalSnap = (
    preset: 'ffl-base' | 'sill-lintel' | 'door-band' | 'full-height'
  ) => {
    if (isOnRoof) return;
    const floorFfl = floor.floorLevelInches;
    let targetY = floorFfl;
    let targetHeight = element.heightInches;

    if (preset === 'ffl-base') {
      targetY = floorFfl;
    } else if (preset === 'sill-lintel') {
      targetY = floorFfl + QUICK_SILL_INCHES;
    } else if (preset === 'door-band') {
      targetY = floorFfl;
      targetHeight = Math.min(
        maxTopInches,
        Math.max(def.minHeightInches, QUICK_DOOR_HEIGHT_INCHES)
      );
    } else if (preset === 'full-height') {
      targetY = floorFfl;
      targetHeight = Math.min(
        maxTopInches,
        Math.max(def.minHeightInches, floor.clearHeightInches)
      );
    }

    const clamped = clampElementPosition(
      element.xInches,
      targetY,
      element.widthInches,
      targetHeight,
      model,
      element.kind
    );

    const patch: Partial<FacadeElement> =
      preset === 'door-band' || preset === 'full-height'
        ? {
            yInches: clamped.yInches,
            heightInches: targetHeight,
          }
        : {
            yInches: clamped.yInches,
          };

    onUpdate(element.id, patch, { disableCoalesce: true });
  };

  const isAtFfl = !isOnRoof && Math.round(element.yInches) === floor.floorLevelInches;
  const isAtSillLintel =
    !isOnRoof &&
    Math.round(element.yInches) === floor.floorLevelInches + QUICK_SILL_INCHES;
  const isAtDoorBand =
    isAtFfl && Math.round(element.heightInches) === QUICK_DOOR_HEIGHT_INCHES;
  const isAtFullHeight =
    isAtFfl && Math.round(element.heightInches) === floor.clearHeightInches;
  const isAtFflBaseOnly = isAtFfl && !isAtDoorBand && !isAtFullHeight;

  const divisionsControl = supportsDivisions ? (
            <div>
              <div className="flex items-baseline justify-between gap-2 mb-1.5">
                <label
                  htmlFor="element-divisions-input"
                  className="text-xs font-semibold text-slate-900"
                >
                  Panes / Divisions
                </label>
                <span className="font-mono tabular-nums text-[11px] text-slate-500">
                  {activeDivisions}{' '}
                  {isGlazedDivisionKind
                    ? activeDivisions === 1
                      ? 'pane'
                      : 'panes'
                    : activeDivisions === 1
                      ? 'division'
                      : 'divisions'}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleDivisionsChange(activeDivisions - 1)}
                  disabled={activeDivisions <= MIN_DIVISIONS}
                  aria-label="Decrease panes or divisions"
                  className="h-9 w-9 shrink-0 rounded-md border border-slate-300 bg-white text-slate-700 inline-flex items-center justify-center hover:bg-slate-50 active:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
                >
                  <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <input
                  id="element-divisions-input"
                  type="number"
                  min={MIN_DIVISIONS}
                  max={MAX_DIVISIONS}
                  step={1}
                  value={activeDivisions}
                  onChange={(e) => {
                    const parsed = Number.parseInt(e.target.value, 10);
                    if (!Number.isNaN(parsed)) {
                      handleDivisionsChange(parsed);
                    }
                  }}
                  aria-label="Number of vertical panes or divisions"
                  className="flex-1 min-w-0 h-9 px-2.5 rounded-md bg-white border border-slate-300 text-center font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => handleDivisionsChange(activeDivisions + 1)}
                  disabled={activeDivisions >= MAX_DIVISIONS}
                  aria-label="Increase panes or divisions"
                  className="h-9 w-9 shrink-0 rounded-md border border-slate-300 bg-white text-slate-700 inline-flex items-center justify-center hover:bg-slate-50 active:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
  ) : null;

  return (
    <aside
      className="w-full lg:w-[264px] xl:w-[276px] shrink-0 bg-white border-t lg:border-t-0 lg:border-l border-slate-200 flex flex-col lg:overflow-y-auto"
      aria-label="Selected element properties"
    >
      <div className="sticky top-0 z-10 px-4 py-3 bg-slate-50/95 backdrop-blur-xs border-b border-slate-200 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-[13px] font-semibold text-slate-900 truncate">{def.name}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-200/70 text-[10px] font-medium text-slate-700" data-element-category>{getElementCategoryLabel(element.kind)}{activeStyleDef ? ` · ${activeStyleDef.name}` : isBalcony ? ` · ${getBalconyRailingStyleName(activeRailingStyle)}` : ''}</span>
            <span className="font-mono tabular-nums text-[11px] text-slate-500">{formatInches(element.widthInches)} × {formatInches(element.heightInches)}</span>
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="Deselect element" className="h-7 w-7 rounded-md text-slate-400 hover:text-slate-900 hover:bg-slate-200/70 inline-flex items-center justify-center shrink-0"><X className="w-4 h-4" aria-hidden="true" /></button>
      </div>

      {/* Dynamic Properties (v17.70) — AutoCAD-style dynamic block params
          for every element; blue grips on canvas mirror these controls. */}
      <section className="px-4 py-3 border-b border-slate-200 space-y-3.5" data-dynamic-properties="true">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="fs-section-heading">Dynamic Properties</h3>
          <span className="text-[11px] text-slate-500">◆ stretch · ▶ state · ⇋ flip · ▦ array</span>
        </div>
        {getDynamicParams(element.kind).map((def) => {
          const value = getDynamicValue(element, def);
          return (
            <div key={def.id}>
              <div className="flex items-baseline justify-between gap-2 mb-1">
                <label htmlFor={`dynamic-${def.id}-input`} className="text-xs font-semibold text-slate-900">
                  {def.primary ? '◆ ' : ''}{def.label}
                </label>
                <span className="font-mono tabular-nums text-[11px] text-slate-500">
                  {value}{def.unit} · {def.scope}
                </span>
              </div>
              <input
                id={`dynamic-${def.id}-input`}
                data-dynamic-param={def.id}
                type="range" min={def.min} max={def.max} step={def.step}
                value={value}
                onChange={(e) => onUpdate(element.id, patchForDynamic(element, def, Number(e.target.value)))}
                aria-label={`${def.label} dynamic property`}
                className="w-full accent-[#1D4ED8]"
              />
            </div>
          );
        })}
        <div>
          <label htmlFor="dynamic-state-select" className="block text-xs font-semibold text-slate-900 mb-1.5">
            ▶ Visibility state <span className="font-normal text-slate-500">· 2D detail</span>
          </label>
          <select
            id="dynamic-state-select" data-dynamic-state="true"
            value={getDynamicState(element)}
            onChange={(e) => onUpdate(element.id, { dynamicState: e.target.value }, { disableCoalesce: true })}
            className="w-full h-9 px-2.5 rounded-md bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
          >
            {getDynamicStates(element.kind).map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
        <div>
          <div className="flex items-baseline justify-between gap-2 mb-1">
            <label htmlFor="dynamic-array-input" className="text-xs font-semibold text-slate-900">
              ▦ Array repeat
            </label>
            <span className="font-mono tabular-nums text-[11px] text-slate-500">
              ×{clampDynamicArray(element.dynamicArray ?? 1)} · 2D repeat
            </span>
          </div>
          <input
            id="dynamic-array-input" data-dynamic-array="true"
            type="range" min={MIN_DYNAMIC_ARRAY} max={MAX_DYNAMIC_ARRAY} step={1}
            value={clampDynamicArray(element.dynamicArray ?? 1)}
            onChange={(e) => onUpdate(element.id, { dynamicArray: clampDynamicArray(Number(e.target.value)) })}
            aria-label="Array repeat count dynamic property"
            className="w-full accent-[#1D4ED8]"
          />
          <p className="text-[11px] text-slate-500 mt-1">
            Drag the blue ◆ grip on canvas to stretch, ▶ to cycle state, ⇋ to flip, ▦ to array.
            Count/recess/depth params drive 2D + 3D; density/openness/state/array render as 2D detail.
          </p>
        </div>
        <div>
          <label htmlFor="depth-override-select" className="block text-xs font-semibold text-slate-900 mb-1.5">
            Depth look <span className="font-normal text-slate-500">· 3D-in-2D or flat 2D</span>
          </label>
          <select
            id="depth-override-select" data-depth-override="true"
            value={element.depthOverride ?? 'inherit'}
            onChange={(e) => onUpdate(element.id, { depthOverride: e.target.value as 'inherit' | 'on' | 'off' }, { disableCoalesce: true })}
            className="w-full h-9 px-2.5 rounded-md bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
          >
            <option value="inherit">Follow Depth switch</option>
            <option value="on">Depth On (3D look)</option>
            <option value="off">Depth Off (flat 2D)</option>
          </select>
        </div>
      </section>

      {/* Style selector (Windows and Doors) + Window Border selector */}
      {styleOptions && activeStyleDef && (
        <section className="px-4 py-3 border-b border-slate-200 space-y-3.5">
          <div>
            <div className="flex items-baseline justify-between gap-2 mb-1.5">
              <label
                htmlFor="element-style-select"
                className="fs-section-heading"
              >
                Style
              </label>
              <span className="font-mono tabular-nums text-[11px] text-slate-500">
                {activeStyleDef.sizeSummary}
              </span>
            </div>
            <select
              id="element-style-select"
              value={activeStyleDef.id}
              onChange={handleStyleChange}
              className="w-full h-9 px-2.5 rounded-md bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
            >
              {styleOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.name} ({opt.sizeSummary})
                </option>
              ))}
            </select>
          </div>

          {isWindow && (
            <div>
              <label
                htmlFor="window-border-style-select"
                className="block text-xs font-semibold text-slate-900 mb-1.5"
              >
                Border
              </label>
              <select
                id="window-border-style-select"
                value={activeWindowBorder}
                onChange={(e) =>
                  onUpdate(element.id, {
                    borderStyle: e.target.value as WindowBorderStyle,
                  })
                }
                className="w-full h-9 px-2.5 rounded-md bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
              >
                {WINDOW_BORDER_STYLES.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Panes / Divisions (1 to 6 vertical panes/divisions for windows & doors) */}
          {divisionsControl}
        </section>
      )}

      {/* Standalone Panes / Divisions control for multi-pane windows, sliders & entrance doors */}
      {!styleOptions && supportsDivisions && (
        <section className="px-4 py-3 border-b border-slate-200">
          {divisionsControl}
        </section>
      )}

      {supportsRecessKind(element.kind) && (
        <section className="px-4 py-3 border-b border-slate-200 space-y-3.5">
          <div>
            <div className="flex items-baseline justify-between gap-2 mb-1.5">
              <label htmlFor="recess-depth-input" className="text-xs font-semibold text-slate-900">
                Recess depth
              </label>
              <span className="font-mono tabular-nums text-[11px] text-slate-500">
                {clampRecessDepthInches(element.recessDepthInches ?? getDefaultRecessDepthInches(element.kind))}&quot; front plane to back wall
              </span>
            </div>
            <input
              id="recess-depth-input" type="range"
              min={MIN_RECESS_DEPTH_INCHES} max={MAX_RECESS_DEPTH_INCHES} step={2}
              value={clampRecessDepthInches(element.recessDepthInches ?? getDefaultRecessDepthInches(element.kind))}
              onChange={(e) => onUpdate(element.id, { recessDepthInches: clampRecessDepthInches(Number.parseInt(e.target.value, 10)) })}
              aria-label="Recess depth in inches"
              className="w-full accent-[#2B2722]"
            />
            <div className="flex flex-wrap gap-1.5 mt-2" role="group" aria-label="Recess depth presets">
              {[0,12,24,42].map((v)=>{ const cur=clampRecessDepthInches(element.recessDepthInches ?? getDefaultRecessDepthInches(element.kind)); return (
                <button key={v} type="button" aria-pressed={cur===v} onClick={()=>onUpdate(element.id,{recessDepthInches:v},{disableCoalesce:true})} className={`px-2.5 py-1 rounded-md border text-[11px] font-medium ${cur===v?'border-[#1D4ED8]/35 bg-[#EFF6FF] text-[#1D4ED8]':'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>{v===0?'Flat':`${v}"`}</button>);})}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">0 = flat on wall. Deeper = side returns, soffit and back wall read in 2D, 3D and BOQ.</p>
          </div>
        </section>
      )}

            {/* Stage 5: curtain treatment + deep reveal depth */}
      {supportsCurtainKind(element.kind) && (
        <section className="px-4 py-3 border-b border-slate-200 space-y-3.5">
          <div>
            <label
              htmlFor="curtain-style-select"
              className="block text-xs font-semibold text-slate-900 mb-1.5"
            >
              Curtains + interior
            </label>
            <select
              id="curtain-style-select"
              value={element.curtainStyle ?? DEFAULT_CURTAIN_STYLE}
              onChange={(e) =>
                onUpdate(element.id, {
                  curtainStyle: e.target.value as CurtainStyle,
                })
              }
              className="w-full h-9 px-2.5 rounded-md bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
            >
              {CURTAIN_STYLES.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.name}
                </option>
              ))}
            </select>
          </div>
          {supportsRevealKind(element.kind) && (
            <div>
              <div className="flex items-baseline justify-between gap-2 mb-1.5">
                <label
                  htmlFor="reveal-depth-input"
                  className="text-xs font-semibold text-slate-900"
                >
                  Reveal depth
                </label>
                <span className="font-mono tabular-nums text-[11px] text-slate-500">
                  {clampRevealDepthInches(
                    element.revealDepthInches ?? DEFAULT_REVEAL_DEPTH_INCHES
                  )}
                  &quot; wall face to glass
                </span>
              </div>
              <input
                id="reveal-depth-input"
                type="range"
                min={MIN_REVEAL_DEPTH_INCHES}
                max={MAX_REVEAL_DEPTH_INCHES}
                step={1}
                value={clampRevealDepthInches(
                  element.revealDepthInches ?? DEFAULT_REVEAL_DEPTH_INCHES
                )}
                onChange={(e) =>
                  onUpdate(element.id, {
                    revealDepthInches: clampRevealDepthInches(
                      Number.parseInt(e.target.value, 10)
                    ),
                  })
                }
                aria-label="Reveal depth in inches"
                className="w-full accent-[#2B2722]"
              />
            </div>
          )}
        </section>
      )}

{/* Balcony Railing style & Frame style dropdowns */}
      {isBalcony && (
        <section className="px-4 py-3 border-b border-slate-200 space-y-3.5">
          <div>
            <div className="flex items-baseline justify-between gap-2 mb-1.5">
              <label
                htmlFor="balcony-railing-style-select"
                className="text-xs font-semibold text-slate-900"
              >
                Railing style
              </label>
              <span className="font-mono tabular-nums text-[11px] text-slate-500">
                3&apos;-6&quot; H
              </span>
            </div>
            <select
              id="balcony-railing-style-select"
              value={activeRailingStyle}
              onChange={(e) =>
                onUpdate(element.id, {
                  railingStyle: e.target.value as BalconyRailingStyle,
                })
              }
              className="w-full h-9 px-2.5 rounded-md bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
            >
              {BALCONY_RAILING_STYLES.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="balcony-frame-style-select"
              className="block text-xs font-semibold text-slate-900 mb-1.5"
            >
              Frame style
            </label>
            <select
              id="balcony-frame-style-select"
              value={activeFrameStyle}
              onChange={(e) =>
                onUpdate(element.id, {
                  frameStyle: e.target.value as BalconyFrameStyle,
                })
              }
              className="w-full h-9 px-2.5 rounded-md bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
            >
              {BALCONY_FRAME_STYLES.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.name}
                </option>
              ))}
            </select>
          </div>
        </section>
      )}

      {/* Label */}
      <section className="px-4 py-3 border-b border-slate-200">
        <label
          htmlFor="element-label-input"
          className="block text-xs font-medium text-slate-700 mb-1.5"
        >
          Label
        </label>
        <input
          id="element-label-input"
          type="text"
          value={element.label}
          onChange={handleLabelChange}
          onBlur={handleLabelBlur}
          placeholder="e.g. Bedroom window"
          className="w-full h-9 px-2.5 rounded-md bg-white border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
        />
        <p className="mt-1.5 text-[11px] text-slate-500">
          Tip: double-click any element on the canvas to rename it.
        </p>
      </section>

      {/* Colour & Material */}
      <section className="px-4 py-3 border-b border-slate-200">
        {(() => {
          const activeColor = element.color ?? DEFAULT_ELEMENT_COLOR;
          const activeMaterialSwatch =
            getMaterialSwatchById(element.materialFinish) ??
            findMaterialSwatchByHex(activeColor);
          return (
            <>
              <div className="flex items-baseline justify-between gap-2 mb-2.5">
                <h3 className="fs-section-heading">
                  Colour &amp; Material
                </h3>
                <span className="text-[11px] text-slate-500 truncate">
                  {activeMaterialSwatch ? activeMaterialSwatch.name : activeColor}
                </span>
              </div>
              <ColourControl
                key={element.id}
                idPrefix={`element-color-${element.id}`}
                value={activeColor}
                selectedMaterialId={element.materialFinish}
                onChange={(exactHex) =>
                  onUpdate(element.id, {
                    color: exactHex,
                    materialFinish: findMaterialSwatchByHex(exactHex)?.id,
                  })
                }
                onSelectMaterial={(swatch: MaterialSwatch) =>
                  onUpdate(element.id, {
                    color: swatch.hex,
                    materialFinish: swatch.id,
                  })
                }
                ariaLabel="Element colour and material"
              />
              {(element.kind === 'window' || element.kind === 'diamond-jaali-panel' || BOSS_GRAMMAR_DEFAULT_COLORS[element.kind]) && (
                <div className="mt-4 space-y-4">
                  <div>
                    <div className="text-xs font-medium text-slate-700 mb-1.5">{BOSS_COLOUR_LABELS[element.kind]?.[0] ?? '2D void colour (3D holes are open)'}</div>
                    <ColourControl key={`${element.id}-bg`} idPrefix={`element-bg-${element.id}`} value={element.secondaryColor ?? BOSS_GRAMMAR_DEFAULT_COLORS[element.kind]?.secondaryColor ?? (element.kind === 'window' ? '#7FA3B5' : '#16233F')} onChange={(exactHex)=>onUpdate(element.id,{secondaryColor:exactHex})} onSelectMaterial={(swatch: MaterialSwatch)=>onUpdate(element.id,{secondaryColor:swatch.hex})} ariaLabel="Diamond Jaali background colour" />
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-700 mb-1.5">{BOSS_COLOUR_LABELS[element.kind]?.[1] ?? 'Frame colour'}</div>
                    <ColourControl key={`${element.id}-frame`} idPrefix={`element-frame-${element.id}`} value={element.accentColor ?? BOSS_GRAMMAR_DEFAULT_COLORS[element.kind]?.accentColor ?? (element.kind === 'window' ? '#B5895E' : '#6E452B')} onChange={(exactHex)=>onUpdate(element.id,{accentColor:exactHex})} onSelectMaterial={(swatch: MaterialSwatch)=>onUpdate(element.id,{accentColor:swatch.hex})} ariaLabel="Diamond Jaali frame colour" />
                  </div>
                  <p className="text-[11px] text-slate-500">{element.kind === 'window' ? 'Main colour controls the Premium surround/frame. Glass tint + sill/hardware apply with Premium On in 2D and Studio 3D; Premium Off restores the old look.' : 'Main colour above controls the body. Secondary/accent control the named parts in 2D and Studio 3D; holes are genuinely see-through — no backing panel.'}</p>
                </div>
              )}
            </>
          );
        })()}
      </section>

      {/* 3D Depth / Shadow slider (0 to 100) */}
      <section className="px-4 py-3 border-b border-slate-200 space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <label
            htmlFor="element-depth-shadow-slider"
            className="fs-section-heading"
          >
            3D Depth / Shadow
          </label>
          <span className="font-mono tabular-nums text-[11px] text-slate-500">
            {activeDepthShadow} · {depthStrengthLabel}
          </span>
        </div>
        <input
          id="element-depth-shadow-slider"
          type="range"
          min={MIN_DEPTH_SHADOW}
          max={MAX_DEPTH_SHADOW}
          step={1}
          value={activeDepthShadow}
          onChange={(e) => handleDepthShadowChange(Number(e.target.value))}
          aria-label="3D Depth and Shadow projection strength"
          className="w-full h-2 rounded-lg bg-slate-200 accent-[#1D4ED8] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
        />
        <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums text-slate-400">
          <span>0 Flat</span>
          <span>50</span>
          <span>100 Deep</span>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="3D depth presets">
          {[{v:0,l:'Flat'},{v:30,l:'Subtle'},{v:65,l:'Medium'},{v:100,l:'Deep'}].map(({v,l})=>(
            <button key={v} type="button" aria-pressed={activeDepthShadow===v} onClick={()=>handleDepthShadowChange(v,true)} className={`px-2.5 py-1 rounded-md border text-[11px] font-medium ${activeDepthShadow===v?'border-[#1D4ED8]/35 bg-[#EFF6FF] text-[#1D4ED8]':'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>{l} {v}</button>))}
        </div>
      </section>

      {/* Size Controls — Rayon-style Modify: aspect lock keeps W/H ratio */}
      <section className="px-4 py-3 border-b border-slate-200 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="fs-section-heading">Size</h3>
          <button
            type="button"
            onClick={() => setLockAspect((v) => !v)}
            aria-pressed={lockAspect}
            title={lockAspect ? 'Unlock aspect ratio' : 'Lock aspect ratio (W/H stay proportional)'}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
              lockAspect
                ? 'border-[#1D4ED8]/35 bg-[#EFF6FF] text-[#1D4ED8]'
                : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {lockAspect ? <Link2 className="w-3.5 h-3.5" /> : <Link2Off className="w-3.5 h-3.5" />}
            {lockAspect ? 'Ratio locked' : 'Lock ratio'}
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <FeetInchesInput
            idPrefix="el-width"
            label="Width"
            totalInches={element.widthInches}
            minInches={def.minWidthInches}
            maxInches={Math.round(model.plotWidthInches)}
            onChange={handleWidthChange}
          />
          <FeetInchesInput
            idPrefix="el-height"
            label="Height"
            totalInches={element.heightInches}
            minInches={def.minHeightInches}
            maxInches={maxTopInches}
            onChange={handleHeightChange}
          />
        </div>
      </section>

      {/* Position Controls — Rayon-style Modify: anchor point */}
      <section className="px-4 py-3 border-b border-slate-200 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="fs-section-heading">Position</h3>
          <div className="inline-flex rounded-md border border-slate-300 overflow-hidden" role="group" aria-label="Anchor point">
            {(['corner', 'middle'] as const).map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => setAnchor(a)}
                aria-pressed={anchor === a}
                className={`px-2.5 py-1 text-[11px] font-medium capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                  anchor === a ? 'bg-[#1D4ED8] text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {a}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label
            htmlFor="element-floor-select"
            className="block text-xs font-medium text-slate-700 mb-1.5"
          >
            Floor
          </label>
          <select
            id="element-floor-select"
            value={isOnRoof ? 'roof' : String(floor.index)}
            onChange={handleFloorChange}
            className="w-full h-9 px-2.5 rounded-md bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
          >
            {model.floors.map((f) => (
              <option key={f.code} value={String(f.index)}>
                {f.name} ({formatDatumLevel(f.floorLevelInches)})
              </option>
            ))}
            {(isRoofElement || isOnRoof) && (
              <option value="roof">
                Roof ({formatDatumLevel(model.parapetTopInches)})
              </option>
            )}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <FeetInchesInput
            idPrefix="el-left"
            label={anchor === 'middle' ? 'Centre from left' : 'From left edge'}
            totalInches={
              anchor === 'middle'
                ? element.xInches + element.widthInches / 2
                : element.xInches
            }
            minInches={anchor === 'middle' ? Math.ceil(element.widthInches / 2) : 0}
            maxInches={Math.max(0, Math.round(anchor === 'middle' ? model.plotWidthInches - element.widthInches / 2 : model.plotWidthInches - element.widthInches))}
            onChange={anchor === 'middle' ? handleCentreChange : handleXChange}
          />

          <FeetInchesInput
            idPrefix="el-sill"
            label={isOnRoof ? 'Height above roof' : 'Sill above floor'}
            totalInches={sillAboveBaseInches}
            minInches={-baseLevelInches}
            maxInches={Math.max(
              0,
              maxTopInches - element.heightInches - baseLevelInches
            )}
            allowNegative
            onChange={handleSillChange}
          />
        </div>

        <div className="pt-1 flex items-center justify-between text-xs text-slate-500">
          <span>Top / Lintel</span>
          <span className="font-mono tabular-nums text-slate-700">
            {formatInches(topAboveBaseInches)} · {formatDatumLevel(topAboveGLInches)} GL
          </span>
        </div>

        <div className="pt-3 border-t border-slate-100">
          <span className="mb-2 block text-xs font-medium text-slate-700">Align on plot</span>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Align on plot">
            {(['left','center','right'] as const).map((mode)=>(
              <button key={mode} type="button" onClick={()=>handleHorizontalAlign(mode)} className="h-9 px-2 rounded-md border border-slate-300 bg-white text-xs font-medium capitalize text-slate-800 hover:bg-slate-50">{mode}</button>))}
          </div>
        </div>

        {/* Flip / Mirror — grouped with the anchor control above */}
        <div className="pt-3 border-t border-slate-100">
          <span className="mb-2 block text-xs font-medium text-slate-700">
            Flip / Mirror
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onMirror(element.id)}
              aria-pressed={Boolean(element.mirrored)}
              title="Flip selected element left to right"
              className={`h-9 px-2.5 rounded-md border text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                element.mirrored
                  ? 'border-[#1D4ED8]/35 bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE]/70'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50 active:bg-slate-100'
              }`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Mirror</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdate(element.id, { flippedVertical: !element.flippedVertical })
              }
              aria-pressed={Boolean(element.flippedVertical)}
              title="Flip selected element top to bottom"
              className={`h-9 px-2.5 rounded-md border text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                element.flippedVertical
                  ? 'border-[#1D4ED8]/35 bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE]/70'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50 active:bg-slate-100'
              }`}
            >
              <FlipVertical2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Flip vertical</span>
            </button>
          </div>
        </div>

        {/* Quick Vertical Snap presets relative to the element's current floor */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-slate-700">
              Quick vertical snap
            </span>
            <span className="font-mono tabular-nums text-[11px] text-slate-500">
              {isOnRoof ? 'Roof' : `${floor.code} · ${formatDatumLevel(floor.floorLevelInches)}`}
            </span>
          </div>

          <div
            className="grid grid-cols-2 gap-1.5"
            role="group"
            aria-label="Quick vertical snap"
          >
            <button
              type="button"
              disabled={isOnRoof}
              onClick={() => handleQuickVerticalSnap('ffl-base')}
              title={`Snap bottom to ${floor.name} FFL (${formatDatumLevel(floor.floorLevelInches)})`}
              className={`px-2.5 py-2 rounded-md border text-left transition-colors disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                isAtFflBaseOnly
                  ? 'border-[#1D4ED8]/35 bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50 active:bg-slate-100'
              }`}
            >
              <div className="text-xs font-medium leading-tight">FFL Base</div>
              <div
                className={`mt-0.5 font-mono tabular-nums text-[10.5px] leading-tight ${
                  isAtFflBaseOnly ? 'text-[#1D4ED8]/80' : 'text-slate-500'
                }`}
              >
                +0&apos;-0&quot; FFL
              </div>
            </button>

            <button
              type="button"
              disabled={isOnRoof}
              onClick={() => handleQuickVerticalSnap('sill-lintel')}
              title={`Snap bottom to 3'-0" above ${floor.name} FFL (${formatDatumLevel(floor.floorLevelInches + QUICK_SILL_INCHES)})`}
              className={`px-2.5 py-2 rounded-md border text-left transition-colors disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                isAtSillLintel
                  ? 'border-[#1D4ED8]/35 bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50 active:bg-slate-100'
              }`}
            >
              <div className="text-xs font-medium leading-tight">
                Sill–Lintel
              </div>
              <div
                className={`mt-0.5 font-mono tabular-nums text-[10.5px] leading-tight ${
                  isAtSillLintel ? 'text-[#1D4ED8]/80' : 'text-slate-500'
                }`}
              >
                +3&apos;-0&quot; sill
              </div>
            </button>

            <button
              type="button"
              disabled={isOnRoof}
              onClick={() => handleQuickVerticalSnap('door-band')}
              title={`Snap bottom to ${floor.name} FFL and set height to 7'-0"`}
              className={`px-2.5 py-2 rounded-md border text-left transition-colors disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                isAtDoorBand
                  ? 'border-[#1D4ED8]/35 bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50 active:bg-slate-100'
              }`}
            >
              <div className="text-xs font-medium leading-tight">Door Band</div>
              <div
                className={`mt-0.5 font-mono tabular-nums text-[10.5px] leading-tight ${
                  isAtDoorBand ? 'text-[#1D4ED8]/80' : 'text-slate-500'
                }`}
              >
                FFL · 7&apos;-0&quot; H
              </div>
            </button>

            <button
              type="button"
              disabled={isOnRoof}
              onClick={() => handleQuickVerticalSnap('full-height')}
              title={`Snap bottom to ${floor.name} FFL and set height to ${formatInches(floor.clearHeightInches)}`}
              className={`px-2.5 py-2 rounded-md border text-left transition-colors disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                isAtFullHeight
                  ? 'border-[#1D4ED8]/35 bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50 active:bg-slate-100'
              }`}
            >
              <div className="text-xs font-medium leading-tight">
                Full Height
              </div>
              <div
                className={`mt-0.5 font-mono tabular-nums text-[10.5px] leading-tight ${
                  isAtFullHeight ? 'text-[#1D4ED8]/80' : 'text-slate-500'
                }`}
              >
                FFL · {formatInches(floor.clearHeightInches)} H
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* Tools: Copy up, Array */}
      <section className="px-4 py-3 border-b border-slate-200 space-y-3.5">
        <h3 className="fs-section-heading">Tools</h3>

        <button
          type="button"
          onClick={() => onCopyUp(element.id)}
          disabled={!canCopyUp}
          title={
            floorAbove
              ? `Copy to ${floorAbove.name} at the same left position`
              : isOnRoof
                ? 'No floor above roof'
                : 'Already on the top floor'
          }
          className="h-9 w-full px-2.5 rounded-md border border-slate-300 bg-white text-slate-800 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap hover:bg-slate-50 active:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
        >
          <ArrowUpFromLine className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Copy up</span>
        </button>

        <form onSubmit={handleArraySubmit} className="pt-2.5 border-t border-slate-100 space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-slate-700">Array to right</span>
            <span className="font-mono tabular-nums text-[11px] text-slate-500">
              Gap {formatInches(arrayGapInches)}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label
                htmlFor="array-copies-input"
                className="block text-[11px] text-slate-500 mb-1"
              >
                Copies
              </label>
              <input
                id="array-copies-input"
                type="text"
                inputMode="numeric"
                value={arrayCountText}
                onChange={(e) => {
                  const val = e.target.value;
                  if (/^\d{0,2}$/.test(val)) {
                    setArrayCountText(val);
                  }
                }}
                aria-label="Number of array copies"
                className="w-full h-9 px-2.5 rounded-md bg-white border border-slate-300 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="array-gap-ft"
                className="block text-[11px] text-slate-500 mb-1"
              >
                Gap (ft)
              </label>
              <div className="relative">
                <input
                  id="array-gap-ft"
                  type="text"
                  inputMode="numeric"
                  value={arrayGapFtText}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (/^\d{0,3}$/.test(val)) {
                      setArrayGapFtText(val);
                    }
                  }}
                  aria-label="Array gap feet"
                  className="w-full h-9 pl-2 pr-6 rounded-md bg-white border border-slate-300 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400"
                >
                  ft
                </span>
              </div>
            </div>

            <div>
              <label
                htmlFor="array-gap-in"
                className="block text-[11px] text-slate-500 mb-1"
              >
                Gap (in)
              </label>
              <div className="relative">
                <input
                  id="array-gap-in"
                  type="text"
                  inputMode="numeric"
                  value={arrayGapInText}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (/^\d{0,3}$/.test(val)) {
                      setArrayGapInText(val);
                    }
                  }}
                  aria-label="Array gap inches"
                  className="w-full h-9 pl-2 pr-6 rounded-md bg-white border border-slate-300 font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-slate-400"
                >
                  in
                </span>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={!canArray}
            className="w-full h-9 px-3 rounded-md border border-slate-300 bg-white text-slate-800 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap hover:bg-slate-50 active:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          >
            <Columns3 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {canArray
                ? `Array (${copiesToPlace} ${copiesToPlace === 1 ? 'copy' : 'copies'})`
                : 'Array'}
            </span>
          </button>

          {requestedArrayCopies > 0 && maxFittingCopies === 0 && (
            <p className="text-[11px] text-slate-500">
              No room to the right at this gap.
            </p>
          )}
          {requestedArrayCopies > maxFittingCopies && maxFittingCopies > 0 && (
            <p className="text-[11px] text-slate-500">
              {maxFittingCopies} {maxFittingCopies === 1 ? 'copy fits' : 'copies fit'} within the plot width.
            </p>
          )}
        </form>
      </section>

      {/* Layer order: Bring forward / Send backward */}
      <section className="px-4 py-3 border-b border-slate-200 space-y-2.5">
        <h3 className="fs-section-heading">Layer order</h3>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onBringForward(element.id)}
            disabled={!canBringForward}
            title={
              canBringForward
                ? 'Move one step forward in drawing order'
                : 'Already in front'
            }
            className="h-9 px-2.5 rounded-md border border-slate-300 bg-white text-slate-800 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap hover:bg-slate-50 active:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          >
            <BringToFront className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Bring forward</span>
          </button>

          <button
            type="button"
            onClick={() => onSendBackward(element.id)}
            disabled={!canSendBackward}
            title={
              canSendBackward
                ? 'Move one step backward in drawing order'
                : 'Already at the back'
            }
            className="h-9 px-2.5 rounded-md border border-slate-300 bg-white text-slate-800 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap hover:bg-slate-50 active:bg-slate-100 disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          >
            <SendToBack className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Send backward</span>
          </button>
        </div>
      </section>

      {/* Actions */}
      <section className="px-4 py-3 mt-auto">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onDuplicate(element.id)}
            className="h-10 px-3 rounded-md border border-slate-300 bg-white text-slate-800 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap hover:bg-slate-50 active:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          >
            <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Duplicate</span>
          </button>
          <button
            type="button"
            onClick={() => onDelete(element.id)}
            className="h-10 px-3 rounded-md border border-red-200 bg-white text-red-700 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap hover:bg-red-50 active:bg-red-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Delete</span>
          </button>
        </div>
      </section>
    </aside>
  );
}

interface MultiInspectorPanelProps {
  elements: FacadeElement[];
  model: ElevationModel;
  /** Move every selected element by dx/dy inches (clamped per element). */
  onNudge: (dxInches: number, dyInches: number) => void;
  onDuplicateAll: () => void;
  onDeleteAll: () => void;
  onClear: () => void;
}

/**
 * Inspector shown when 2+ elements are selected: absolute position/size
 * edits would collapse the group, so it offers relative nudges (1" / 6")
 * plus duplicate / delete acting on ALL selected elements.
 */
export function MultiInspectorPanel({
  elements,
  model,
  onNudge,
  onDuplicateAll,
  onDeleteAll,
  onClear,
}: MultiInspectorPanelProps) {
  const count = elements.length;
  return (
    <aside
      className="w-full lg:w-[264px] xl:w-[276px] shrink-0 bg-white border-t lg:border-t-0 lg:border-l border-slate-200 flex flex-col lg:overflow-y-auto"
      aria-label="Multiple elements selected"
    >
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-900">
            {count} elements selected
          </h2>
          <p className="text-xs text-slate-500">
            Shift-click to add / remove · drag any one to move all
          </p>
        </div>
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear multi-selection"
          className="h-8 w-8 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <section className="px-4 py-3 border-b border-slate-200 space-y-2">
        {elements.slice(0, 8).map((el) => {
          const def = getElementDefinition(el.kind);
          return (
            <div key={el.id} className="flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-800 truncate">{el.label || def.name} <span className="text-slate-500">· {getElementCategoryLabel(el.kind)}</span></span>
              <span className="font-mono tabular-nums text-slate-500 shrink-0">
                {formatInches(el.widthInches)} × {formatInches(el.heightInches)}
              </span>
            </div>
          );
        })}
        {count > 8 && (
          <p className="text-[11px] text-slate-500">+ {count - 8} more…</p>
        )}
        <p className="text-[11px] text-slate-500">
          Plot {formatFeetToFeetInches(model.plotWidthFeet)} · {model.buildingCode}
        </p>
      </section>

      <section className="px-4 py-3 border-b border-slate-200 space-y-2.5">
        <h3 className="fs-section-heading">Move all</h3>
        <div className="grid grid-cols-4 gap-1.5">
          <button type="button" onClick={() => onNudge(-1, 0)} aria-label="Move all left 1 inch" className="h-9 rounded-md border border-slate-300 bg-white text-xs font-mono hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]">← 1″</button>
          <button type="button" onClick={() => onNudge(1, 0)} aria-label="Move all right 1 inch" className="h-9 rounded-md border border-slate-300 bg-white text-xs font-mono hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]">→ 1″</button>
          <button type="button" onClick={() => onNudge(0, 1)} aria-label="Move all up 1 inch" className="h-9 rounded-md border border-slate-300 bg-white text-xs font-mono hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]">↑ 1″</button>
          <button type="button" onClick={() => onNudge(0, -1)} aria-label="Move all down 1 inch" className="h-9 rounded-md border border-slate-300 bg-white text-xs font-mono hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]">↓ 1″</button>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          <button type="button" onClick={() => onNudge(-6, 0)} aria-label="Move all left 6 inches" className="h-9 rounded-md border border-slate-300 bg-white text-xs font-mono hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]">← 6″</button>
          <button type="button" onClick={() => onNudge(6, 0)} aria-label="Move all right 6 inches" className="h-9 rounded-md border border-slate-300 bg-white text-xs font-mono hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]">→ 6″</button>
          <button type="button" onClick={() => onNudge(0, 6)} aria-label="Move all up 6 inches" className="h-9 rounded-md border border-slate-300 bg-white text-xs font-mono hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]">↑ 6″</button>
          <button type="button" onClick={() => onNudge(0, -6)} aria-label="Move all down 6 inches" className="h-9 rounded-md border border-slate-300 bg-white text-xs font-mono hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]">↓ 6″</button>
        </div>
        <p className="text-[11px] text-slate-500">
          Arrow keys nudge all selected too (1″, Shift = 6″).
        </p>
      </section>

      <section className="px-4 py-3 mt-auto">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onDuplicateAll}
            className="h-10 px-3 rounded-md border border-slate-300 bg-white text-slate-800 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap hover:bg-slate-50 active:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          >
            <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Duplicate all</span>
          </button>
          <button
            type="button"
            onClick={onDeleteAll}
            className="h-10 px-3 rounded-md border border-red-200 bg-white text-red-700 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap hover:bg-red-50 active:bg-red-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Delete all</span>
          </button>
        </div>
      </section>
    </aside>
  );
}
