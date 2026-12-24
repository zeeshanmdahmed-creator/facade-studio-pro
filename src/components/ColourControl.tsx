import { ChangeEvent, useEffect, useRef, useState } from 'react';
import {
  MATERIAL_SWATCHES,
  MaterialSwatch,
  MaterialSwatchId,
  findMaterialSwatchByHex,
  getMaterialSwatchById,
  isDarkHex,
  parseStrictHex6,
} from '../lib/colors';
import type { WallFinish } from '../lib/elevation';

interface ColourControlProps {
  idPrefix: string;
  value: string;
  onChange: (exactHex: string) => void;
  /** Optional explicit active material swatch id */
  selectedMaterialId?: MaterialSwatchId;
  /** Optional callback invoked when user clicks one of the 24 named material swatches */
  onSelectMaterial?: (swatch: MaterialSwatch) => void;
  ariaLabel?: string;
}

/**
 * Miniature flat 2D architectural texture preview rendered inside each of the
 * 24 material swatch tiles so paint, brick, stone, travertine, marble, granite,
 * wood, HPL, slate, sandstone, kota stone, cement, fluted, and glass swatches
 * are visually unmistakable at a glance.
 */
function SwatchTextureOverlay({
  finish,
  hex,
}: {
  finish: WallFinish;
  hex: string;
}) {
  if (finish === 'smooth') return null;

  const dark = isDarkHex(hex);
  const ink = dark ? 'rgba(255,255,255,0.34)' : 'rgba(15,23,42,0.26)';
  const inkSoft = dark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.14)';

  return (
    <svg
      viewBox="0 0 36 24"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full"
    >
      {finish === 'textured-paint' && (
        <g fill={ink}>
          <circle cx="5" cy="5" r="0.9" />
          <circle cx="14" cy="4" r="0.7" fill={inkSoft} />
          <circle cx="24" cy="6" r="0.85" />
          <circle cx="31" cy="4" r="0.7" fill={inkSoft} />
          <circle cx="9" cy="12" r="0.85" />
          <circle cx="19" cy="11" r="0.9" />
          <circle cx="28" cy="13" r="0.75" fill={inkSoft} />
          <circle cx="6" cy="19" r="0.75" fill={inkSoft} />
          <circle cx="16" cy="19" r="0.9" />
          <circle cx="25" cy="18" r="0.8" />
          <circle cx="32" cy="20" r="0.75" fill={inkSoft} />
        </g>
      )}

      {finish === 'brick' && (
        <g stroke={ink} strokeWidth="0.9">
          <line x1="0" y1="6" x2="36" y2="6" />
          <line x1="0" y1="12" x2="36" y2="12" />
          <line x1="0" y1="18" x2="36" y2="18" />
          <line x1="12" y1="0" x2="12" y2="6" />
          <line x1="24" y1="0" x2="24" y2="6" />
          <line x1="6" y1="6" x2="6" y2="12" />
          <line x1="18" y1="6" x2="18" y2="12" />
          <line x1="30" y1="6" x2="30" y2="12" />
          <line x1="12" y1="12" x2="12" y2="18" />
          <line x1="24" y1="12" x2="24" y2="18" />
          <line x1="6" y1="18" x2="6" y2="24" />
          <line x1="18" y1="18" x2="18" y2="24" />
          <line x1="30" y1="18" x2="30" y2="24" />
        </g>
      )}

      {finish === 'exposed-brick' && (
        <g>
          <rect x="0" y="6" width="12" height="6" fill={inkSoft} />
          <rect x="24" y="12" width="12" height="6" fill={inkSoft} />
          <rect x="12" y="18" width="12" height="6" fill={inkSoft} />
          <g stroke={dark ? 'rgba(255,255,255,0.44)' : 'rgba(255,255,255,0.55)'} strokeWidth="1.2">
            <line x1="0" y1="6" x2="36" y2="6" />
            <line x1="0" y1="12" x2="36" y2="12" />
            <line x1="0" y1="18" x2="36" y2="18" />
            <line x1="12" y1="0" x2="12" y2="6" />
            <line x1="24" y1="0" x2="24" y2="6" />
            <line x1="6" y1="6" x2="6" y2="12" />
            <line x1="18" y1="6" x2="18" y2="12" />
            <line x1="30" y1="6" x2="30" y2="12" />
            <line x1="12" y1="12" x2="12" y2="18" />
            <line x1="24" y1="12" x2="24" y2="18" />
            <line x1="6" y1="18" x2="6" y2="24" />
            <line x1="18" y1="18" x2="18" y2="24" />
            <line x1="30" y1="18" x2="30" y2="24" />
          </g>
        </g>
      )}

      {finish === 'stone' && (
        <g>
          <rect x="0" y="0" width="18" height="12" fill={inkSoft} />
          <rect x="10" y="12" width="16" height="12" fill={inkSoft} />
          <g stroke={ink} strokeWidth="1">
            <line x1="0" y1="12" x2="36" y2="12" />
            <line x1="18" y1="0" x2="18" y2="12" />
            <line x1="10" y1="12" x2="10" y2="24" />
            <line x1="26" y1="12" x2="26" y2="24" />
          </g>
        </g>
      )}

      {finish === 'travertine' && (
        <g>
          <line x1="0" y1="12" x2="36" y2="12" stroke={ink} strokeWidth="0.85" />
          <line x1="2" y1="4" x2="16" y2="4" stroke={ink} strokeWidth="0.9" strokeLinecap="round" />
          <line x1="20" y1="7" x2="34" y2="7" stroke={inkSoft} strokeWidth="0.8" strokeLinecap="round" />
          <line x1="5" y1="16" x2="22" y2="16" stroke={ink} strokeWidth="0.9" strokeLinecap="round" />
          <line x1="14" y1="20" x2="33" y2="20" stroke={inkSoft} strokeWidth="0.8" strokeLinecap="round" />
        </g>
      )}

      {finish === 'marble' && (
        <g fill="none">
          <path d="M-2,18 Q9,13 18,9 T38,3" stroke={ink} strokeWidth="1" />
          <path d="M4,25 Q15,17 24,14 T38,10" stroke={inkSoft} strokeWidth="0.85" />
          <path d="M-1,7 Q8,5 15,2" stroke={inkSoft} strokeWidth="0.7" />
        </g>
      )}

      {finish === 'granite' && (
        <g>
          <circle cx="5" cy="4" r="0.8" fill="rgba(255,255,255,0.45)" />
          <circle cx="13" cy="6" r="0.6" fill="rgba(255,255,255,0.28)" />
          <circle cx="22" cy="4" r="0.75" fill="rgba(255,255,255,0.42)" />
          <circle cx="30" cy="7" r="0.65" fill="rgba(255,255,255,0.3)" />
          <circle cx="8" cy="12" r="0.7" fill="rgba(255,255,255,0.38)" />
          <circle cx="17" cy="14" r="0.85" fill="rgba(255,255,255,0.48)" />
          <circle cx="26" cy="12" r="0.6" fill="rgba(255,255,255,0.28)" />
          <circle cx="33" cy="15" r="0.75" fill="rgba(255,255,255,0.42)" />
          <circle cx="6" cy="20" r="0.65" fill="rgba(255,255,255,0.34)" />
          <circle cx="15" cy="21" r="0.7" fill="rgba(255,255,255,0.4)" />
          <circle cx="24" cy="19" r="0.8" fill="rgba(255,255,255,0.44)" />
          <circle cx="31" cy="21" r="0.6" fill="rgba(255,255,255,0.3)" />
        </g>
      )}

      {finish === 'wooden-look' && (
        <g>
          <rect x="0" y="6" width="36" height="6" fill={inkSoft} />
          <rect x="0" y="18" width="36" height="6" fill={inkSoft} />
          <g stroke={ink} strokeWidth="0.85">
            <line x1="0" y1="6" x2="36" y2="6" />
            <line x1="0" y1="12" x2="36" y2="12" />
            <line x1="0" y1="18" x2="36" y2="18" />
            <line x1="14" y1="0" x2="14" y2="6" />
            <line x1="25" y1="6" x2="25" y2="12" />
            <line x1="10" y1="12" x2="10" y2="18" />
            <line x1="22" y1="18" x2="22" y2="24" />
          </g>
          <line x1="3" y1="3" x2="11" y2="3" stroke={inkSoft} strokeWidth="0.7" />
          <line x1="15" y1="15" x2="32" y2="15" stroke={inkSoft} strokeWidth="0.7" />
        </g>
      )}

      {finish === 'hpl-wood' && (
        <g>
          <rect x="12" y="0" width="12" height="24" fill={inkSoft} />
          <g stroke={dark ? 'rgba(0,0,0,0.48)' : 'rgba(15,23,42,0.38)'} strokeWidth="1.2">
            <line x1="12" y1="0" x2="12" y2="24" />
            <line x1="24" y1="0" x2="24" y2="24" />
          </g>
          <g stroke={inkSoft} strokeWidth="0.7">
            <line x1="4" y1="2" x2="4" y2="22" />
            <line x1="8" y1="4" x2="8" y2="20" />
            <line x1="16" y1="2" x2="16" y2="22" />
            <line x1="20" y1="5" x2="20" y2="19" />
            <line x1="28" y1="2" x2="28" y2="22" />
            <line x1="32" y1="4" x2="32" y2="20" />
          </g>
        </g>
      )}

      {finish === 'fluted' && (
        <g>
          {[0, 6, 12, 18, 24, 30].map((x) => (
            <g key={x}>
              <rect x={x} y={0} width={2.8} height={24} fill={inkSoft} />
              <line x1={x} y1={0} x2={x} y2={24} stroke={ink} strokeWidth="0.9" />
            </g>
          ))}
        </g>
      )}

      {finish === 'slate' && (
        <g>
          <rect x="0" y="4" width="20" height="4" fill={inkSoft} />
          <rect x="14" y="12" width="22" height="4" fill={inkSoft} />
          <rect x="0" y="20" width="16" height="4" fill={inkSoft} />
          <g stroke={ink} strokeWidth="0.85">
            <line x1="0" y1="4" x2="36" y2="4" />
            <line x1="0" y1="8" x2="36" y2="8" />
            <line x1="0" y1="12" x2="36" y2="12" />
            <line x1="0" y1="16" x2="36" y2="16" />
            <line x1="0" y1="20" x2="36" y2="20" />
            <line x1="15" y1="0" x2="15" y2="4" />
            <line x1="22" y1="4" x2="22" y2="8" />
            <line x1="10" y1="8" x2="10" y2="12" />
            <line x1="28" y1="12" x2="28" y2="16" />
            <line x1="18" y1="16" x2="18" y2="20" />
          </g>
        </g>
      )}

      {finish === 'sandstone' && (
        <g>
          <line x1="0" y1="12" x2="36" y2="12" stroke={ink} strokeWidth="0.9" />
          <line x1="18" y1="0" x2="18" y2="12" stroke={ink} strokeWidth="0.85" />
          <line x1="9" y1="12" x2="9" y2="24" stroke={ink} strokeWidth="0.85" />
          <line x1="27" y1="12" x2="27" y2="24" stroke={ink} strokeWidth="0.85" />
          <path d="M0,4 Q12,3 24,5 T36,4" fill="none" stroke={inkSoft} strokeWidth="0.8" />
          <path d="M0,8 Q14,9 26,7 T36,8" fill="none" stroke={inkSoft} strokeWidth="0.75" />
          <path d="M0,17 Q16,15 28,18 T36,16" fill="none" stroke={inkSoft} strokeWidth="0.8" />
        </g>
      )}

      {finish === 'kota-stone' && (
        <g>
          <rect x="0" y="0" width="18" height="12" fill={inkSoft} />
          <rect x="18" y="12" width="18" height="12" fill={inkSoft} />
          <g stroke={ink} strokeWidth="0.9">
            <line x1="0" y1="12" x2="36" y2="12" />
            <line x1="18" y1="0" x2="18" y2="24" />
          </g>
          <line x1="2" y1="2" x2="16" y2="2" stroke="rgba(255,255,255,0.25)" strokeWidth="0.7" />
          <line x1="20" y1="14" x2="34" y2="14" stroke="rgba(255,255,255,0.25)" strokeWidth="0.7" />
        </g>
      )}

      {finish === 'cement' && (
        <g>
          <line x1="0" y1="12" x2="36" y2="12" stroke={ink} strokeWidth="0.85" />
          <line x1="18" y1="0" x2="18" y2="24" stroke={ink} strokeWidth="0.85" />
          <circle cx="4" cy="4" r="0.9" fill={ink} />
          <circle cx="14" cy="4" r="0.9" fill={ink} />
          <circle cx="22" cy="4" r="0.9" fill={ink} />
          <circle cx="32" cy="4" r="0.9" fill={ink} />
          <circle cx="4" cy="20" r="0.9" fill={ink} />
          <circle cx="14" cy="20" r="0.9" fill={ink} />
          <circle cx="22" cy="20" r="0.9" fill={ink} />
          <circle cx="32" cy="20" r="0.9" fill={ink} />
        </g>
      )}

      {finish === 'glass' && (
        <g>
          <polygon points="4,0 13,0 2,24 -4,24" fill="rgba(255,255,255,0.26)" />
          <polygon points="16,0 20,0 9,24 5,24" fill="rgba(255,255,255,0.16)" />
          <polygon points="27,0 32,0 21,24 16,24" fill="rgba(255,255,255,0.18)" />
          <line x1="18" y1="0" x2="18" y2="24" stroke="rgba(255,255,255,0.32)" strokeWidth="0.7" />
        </g>
      )}
    </svg>
  );
}

/**
 * Architectural colour & material selector combining:
 * - Native colour picker
 * - Strict 6-digit hex text input (zero colour-space round trip)
 * - 24 named Indian facade material swatches with live texture previews
 * - 3-colour rule reminder note
 */
export function ColourControl({
  idPrefix,
  value,
  onChange,
  selectedMaterialId,
  onSelectMaterial,
  ariaLabel = 'Colour',
}: ColourControlProps) {
  const normalizedValue = parseStrictHex6(value) ?? '#FFFFFF';
  const [hexDraft, setHexDraft] = useState<string>(normalizedValue);
  const [hexError, setHexError] = useState<string | null>(null);
  const [hoveredSwatch, setHoveredSwatch] = useState<MaterialSwatch | null>(
    null
  );
  const hexInputRef = useRef<HTMLInputElement>(null);

  // Sync draft text only when the hex text field is not actively being edited
  useEffect(() => {
    if (document.activeElement !== hexInputRef.current) {
      setHexDraft(normalizedValue);
      setHexError(null);
    }
  }, [normalizedValue]);

  const activeSwatch =
    getMaterialSwatchById(selectedMaterialId) ??
    findMaterialSwatchByHex(normalizedValue);

  const handlePickerChange = (e: ChangeEvent<HTMLInputElement>) => {
    const exact = parseStrictHex6(e.target.value);
    if (exact) {
      onChange(exact);
      setHexDraft(exact);
      setHexError(null);
    }
  };

  const handleHexInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    // Allow optional leading '#' followed by up to 6 hex characters
    if (!/^#?[0-9a-fA-F]{0,6}$/.test(raw)) return;

    setHexDraft(raw);

    const exact = parseStrictHex6(raw);
    if (exact) {
      setHexError(null);
      onChange(exact);
    } else if (raw.trim() === '' || raw.trim() === '#') {
      setHexError(null);
    } else {
      setHexError('Enter a 6-digit hex code (e.g. #283B54).');
    }
  };

  const handleHexBlur = () => {
    const exact = parseStrictHex6(hexDraft);
    if (exact) {
      setHexDraft(exact);
      setHexError(null);
      if (exact !== normalizedValue) {
        onChange(exact);
      }
    } else {
      setHexDraft(normalizedValue);
      setHexError(null);
    }
  };

  const handleSwatchClick = (swatch: MaterialSwatch) => {
    const exact = parseStrictHex6(swatch.hex);
    if (!exact) return;
    if (onSelectMaterial) {
      onSelectMaterial(swatch);
    } else {
      onChange(exact);
    }
    setHexDraft(exact);
    setHexError(null);
  };

  const previewSwatch = hoveredSwatch ?? activeSwatch;

  return (
    <div className="space-y-3">
      {/* Native colour picker + exact 6-digit hex code input */}
      <div className="flex items-center gap-2">
        <label
          htmlFor={`${idPrefix}-picker`}
          className="relative h-9 w-11 shrink-0 rounded-md border border-slate-300 overflow-hidden cursor-pointer focus-within:ring-2 focus-within:ring-[#1D4ED8] focus-within:border-[#1D4ED8]"
          style={{ backgroundColor: normalizedValue }}
          title={`Pick ${ariaLabel.toLowerCase()} (${normalizedValue})`}
        >
          {activeSwatch && (
            <SwatchTextureOverlay
              finish={activeSwatch.finish}
              hex={activeSwatch.hex}
            />
          )}
          <input
            id={`${idPrefix}-picker`}
            type="color"
            value={normalizedValue.toLowerCase()}
            onChange={handlePickerChange}
            aria-label={`${ariaLabel} picker`}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </label>

        <div className="flex-1 min-w-0">
          <input
            ref={hexInputRef}
            id={`${idPrefix}-hex`}
            type="text"
            value={hexDraft}
            onChange={handleHexInputChange}
            onBlur={handleHexBlur}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleHexBlur();
              }
            }}
            spellCheck={false}
            autoComplete="off"
            aria-label={`${ariaLabel} hex code`}
            placeholder="#FFFFFF"
            className="w-full h-9 px-2.5 rounded-md bg-white border border-slate-300 font-mono tabular-nums text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/15 transition-colors"
          />
        </div>
      </div>

      {hexError && (
        <p role="status" className="text-[11px] text-amber-700">
          {hexError}
        </p>
      )}

      {/* 24 named Indian facade material swatches */}
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-600">
            Material swatches (24)
          </span>
          <span className="text-[11px] font-medium text-slate-800 truncate">
            {previewSwatch ? previewSwatch.name : 'Custom colour'}
          </span>
        </div>

        <div
          className="grid grid-cols-6 gap-1.5"
          role="group"
          aria-label={`${ariaLabel} material swatches`}
          onMouseLeave={() => setHoveredSwatch(null)}
        >
          {MATERIAL_SWATCHES.map((swatch) => {
            const isSelected = selectedMaterialId
              ? selectedMaterialId === swatch.id
              : normalizedValue === swatch.hex;
            return (
              <button
                key={swatch.id}
                type="button"
                onClick={() => handleSwatchClick(swatch)}
                onMouseEnter={() => setHoveredSwatch(swatch)}
                onFocus={() => setHoveredSwatch(swatch)}
                onBlur={() => setHoveredSwatch(null)}
                title={`${swatch.name} (${swatch.hex})`}
                aria-label={`${swatch.name} (${swatch.hex})`}
                aria-pressed={isSelected}
                className={`relative h-7 w-full rounded overflow-hidden border transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-1 ${
                  isSelected
                    ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8] ring-offset-1 scale-105 z-10'
                    : 'border-slate-300 hover:border-slate-500'
                }`}
                style={{ backgroundColor: swatch.hex }}
              >
                <SwatchTextureOverlay finish={swatch.finish} hex={swatch.hex} />
              </button>
            );
          })}
        </div>
      </div>

      {/* 3-colour rule reminder */}
      <p className="text-[11px] leading-relaxed text-slate-500">
        3-colour rule: use at most three colours on one facade.
      </p>
    </div>
  );
}
