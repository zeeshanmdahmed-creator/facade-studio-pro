import { BoqScheduleRow, buildBoqSummary, formatSqFt } from './boq';
import { FacadeElement } from './elements';
import { ElevationModel, formatInches } from './elevation';
import { ProjectInfo, formatProjectDate } from './projectInfo';

/**
 * Presentation sheet PNG exporter (A4 / A3 landscape) showing BOTH Option A and
 * Option B side by side at the exact same architectural scale (independent of
 * browser window width), each with its own label, elevation, optional per-element
 * size labels & position dimensions, and its own element schedule table, plus a
 * shared border frame, north arrow, revision table and bottom-right title block
 * (Zeeshan Ahmed wordmark, Project, Client, Drawing Title, single shared Scale,
 * Date, Drawn by, Checked by, Rev) fed from the single Project Info form.
 */

export type SheetPaperSize = 'A4' | 'A3';

export type SheetOptionSelection = 'both' | 'option-a' | 'option-b';

export interface SheetExportOptions {
  paperSize: SheetPaperSize;
  optionSelection: SheetOptionSelection;
  projectName: string;
  clientName: string;
  drawingTitle: string;
  showElementDimensions: boolean;
}

export interface SheetOptionInput {
  label: 'Option A' | 'Option B';
  shortLabel: 'OPTION A' | 'OPTION B';
  model: ElevationModel;
  elements: readonly FacadeElement[];
}

interface PaperSpec {
  widthPx: number;
  heightPx: number;
  widthMm: number;
  heightMm: number;
  outerMarginPx: number;
  /** Fixed SVG-to-sheet render scale (1.0 on A4, 1.25 on A3) so logicalSvgW >= 520 always */
  svgRenderScale: number;
  headerBandH: number;
  sidePadPx: number;
  colGapPx: number;
  label: string;
}

/** Landscape paper pixel & physical millimetre dimensions at 150 DPI */
export const SHEET_PAPER_SPECS: Record<SheetPaperSize, PaperSpec> = {
  A4: {
    widthPx: 1754, // 297 mm @ 150 DPI
    heightPx: 1240, // 210 mm @ 150 DPI
    widthMm: 297,
    heightMm: 210,
    outerMarginPx: 52,
    svgRenderScale: 1.0,
    headerBandH: 52,
    sidePadPx: 18,
    colGapPx: 24,
    label: 'A4 Landscape (297 × 210 mm)',
  },
  A3: {
    widthPx: 2480, // 420 mm @ 150 DPI
    heightPx: 1754, // 297 mm @ 150 DPI
    widthMm: 420,
    heightMm: 297,
    outerMarginPx: 64,
    svgRenderScale: 1.25,
    headerBandH: 60,
    sidePadPx: 20,
    colGapPx: 28,
    label: 'A3 Landscape (420 × 297 mm)',
  },
};

const TITLE_BLOCK_WIDTH_PX = 620;
/** Title block: company band (30) + Project (66) + Client (62) + Title/Scale/Date (68) + Drawn/Checked/Rev (44) */
const TITLE_BLOCK_HEIGHT_PX = 270;
/** Revision table sits directly above the title block (header + up to 3 rows). */
const REVISION_TABLE_HEADER_H = 22;
const REVISION_TABLE_ROW_H = 24;
const REVISION_TABLE_GAP_PX = 8;

export function revisionTableHeightPx(revisionRows: number): number {
  const rows = Math.min(3, Math.max(1, Math.round(revisionRows)));
  return REVISION_TABLE_HEADER_H + REVISION_TABLE_ROW_H * rows;
}

export function titleBlockTotalHeightPx(revisionRows: number): number {
  return (
    TITLE_BLOCK_HEIGHT_PX +
    REVISION_TABLE_GAP_PX +
    revisionTableHeightPx(revisionRows)
  );
}
const INNER_FRAME_INSET_PX = 7;
const MM_PER_INCH = 25.4;

/** Fixed non-compact CAD margins matching ElevationCanvas (width >= 520) */
const SHEET_SVG_MARGIN_LEFT = 128;
const SHEET_SVG_MARGIN_RIGHT = 164;
const SHEET_SVG_MARGIN_TOP = 44;
const SHEET_SVG_MARGIN_BOTTOM = 98;
const SHEET_SVG_FOOTER_STRIP = 32;

export interface OptionColumnLayout {
  label: 'Option A' | 'Option B';
  shortLabel: 'OPTION A' | 'OPTION B';
  colX: number;
  colW: number;
  headerCenterX: number;
  headerTitleY: number;
  headerEmptyNoteY: number;
  drawX: number;
  drawY: number;
  drawW: number;
  drawH: number;
  buildingLeftSvgPx: number;
  buildingWidthSvgPx: number;
  groundYSvgPx: number;
  pxPerInch: number;
  svgRenderScale: number;
  /** Bounds constraining this option's annotations strictly inside its own half-sheet */
  annotationBounds: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  };
  /** Dedicated bottom-left schedule slot for this option */
  scheduleZoneX: number;
  scheduleZoneW: number;
}

export interface DualSheetLayoutComputation {
  paper: PaperSpec;
  outerX: number;
  outerY: number;
  outerW: number;
  outerH: number;
  innerX: number;
  innerY: number;
  innerW: number;
  innerH: number;
  midDividerX: number;
  dividerTopY: number;
  dividerBottomY: number;
  titleBlockX: number;
  titleBlockY: number;
  /** Fixed canonical SVG viewport dimensions shared by both Option A and Option B */
  logicalSvgW: number;
  logicalSvgContentH: number;
  logicalSvgH: number;
  svgRenderScale: number;
  /** Shared pixels-per-inch so Option A and Option B are ALWAYS drawn at the exact same scale */
  sharedPxPerInch: number;
  optionA: OptionColumnLayout;
  optionB: OptionColumnLayout;
  scaleDenominator: number;
  scaleLabel: string;
}

/**
 * Computes the side-by-side dual-option (Option A + Option B) sheet layout and
 * single shared 1:N architectural scale purely from fixed sheet pixel space
 * (A4 1754×1240 px, A3 2480×1754 px at 150 DPI) and real building dimensions —
 * completely independent of browser window width.
 */
export function computeDualSheetLayout(
  paperSize: SheetPaperSize,
  optionA: SheetOptionInput,
  optionB: SheetOptionInput,
  revisionRows = 1
): DualSheetLayoutComputation {
  const paper = SHEET_PAPER_SPECS[paperSize];

  const outerX = paper.outerMarginPx;
  const outerY = paper.outerMarginPx;
  const outerW = paper.widthPx - outerX * 2;
  const outerH = paper.heightPx - outerY * 2;

  const innerX = outerX + INNER_FRAME_INSET_PX;
  const innerY = outerY + INNER_FRAME_INSET_PX;
  const innerW = outerW - INNER_FRAME_INSET_PX * 2;
  const innerH = outerH - INNER_FRAME_INSET_PX * 2;

  const titleBlockX = innerX + innerW - TITLE_BLOCK_WIDTH_PX;
  const titleBlockY =
    innerY + innerH - titleBlockTotalHeightPx(revisionRows);

  const midDividerX = Math.round(innerX + innerW / 2);
  const dividerTopY = innerY + 14;
  const dividerBottomY = titleBlockY - 14;

  // Two equal side-by-side columns above the title block
  const colW = Math.floor(
    (innerW - paper.sidePadPx * 2 - paper.colGapPx) / 2
  );
  const colAX = innerX + paper.sidePadPx;
  const colBX = colAX + colW + paper.colGapPx;

  const elevZoneTop = innerY + paper.headerBandH + 4;
  const elevZoneBottom = titleBlockY - 12;
  const elevZoneH = Math.max(120, elevZoneBottom - elevZoneTop);

  // Choose logical SVG integer dimensions that multiply cleanly by svgRenderScale
  const scaleStep = paper.svgRenderScale === 1.25 ? 4 : 2;
  const logicalSvgW =
    Math.floor(colW / (paper.svgRenderScale * scaleStep)) * scaleStep;
  const logicalSvgContentH =
    Math.floor(elevZoneH / (paper.svgRenderScale * scaleStep)) * scaleStep;
  const logicalSvgH = logicalSvgContentH + SHEET_SVG_FOOTER_STRIP;

  const drawW = Math.round(logicalSvgW * paper.svgRenderScale);
  const drawH = Math.round(logicalSvgContentH * paper.svgRenderScale);

  const availW = Math.max(
    80,
    logicalSvgW - SHEET_SVG_MARGIN_LEFT - SHEET_SVG_MARGIN_RIGHT
  );
  const availH = Math.max(
    120,
    logicalSvgH - SHEET_SVG_MARGIN_TOP - SHEET_SVG_MARGIN_BOTTOM
  );

  const getDisplayTopInches = (opt: SheetOptionInput) =>
    opt.elements.reduce(
      (max, el) => Math.max(max, el.yInches + el.heightInches),
      opt.model.totalHeightInches
    );

  const displayTopA = getDisplayTopInches(optionA);
  const displayTopB = getDisplayTopInches(optionB);

  // Shared uniform scale across BOTH options so Option A & Option B are drawn at the exact same 1:N scale
  const maxPlotWidthInches = Math.max(
    optionA.model.plotWidthInches,
    optionB.model.plotWidthInches
  );
  const maxDisplayTopInches = Math.max(displayTopA, displayTopB);
  const sharedPxPerInch = Math.min(
    availW / maxPlotWidthInches,
    availH / maxDisplayTopInches
  );

  // Scale rule: real building width (mm) / drawn width on paper (mm), rounded to nearest integer.
  // Because both options share sharedPxPerInch, realWidthMm / drawnWidthMm is identical for both options.
  const refPlotWidthInches = optionA.model.plotWidthInches;
  const realBuildingWidthMm = refPlotWidthInches * MM_PER_INCH;
  const drawnBuildingWidthPx =
    refPlotWidthInches * sharedPxPerInch * paper.svgRenderScale;
  const drawnBuildingWidthMm =
    drawnBuildingWidthPx * (paper.widthMm / paper.widthPx);

  const scaleDenominator =
    drawnBuildingWidthMm > 0
      ? Math.max(1, Math.round(realBuildingWidthMm / drawnBuildingWidthMm))
      : 1;

  // Bottom-left schedule strip (left of title block) split evenly into Option A & Option B schedules
  const scheduleTotalW = Math.max(400, titleBlockX - innerX - 20);
  const scheduleGap = paperSize === 'A3' ? 18 : 14;
  const singleScheduleW = Math.floor((scheduleTotalW - scheduleGap) / 2);
  const schedAX = innerX;
  const schedBX = innerX + singleScheduleW + scheduleGap;

  const headerTitleY = innerY + (paperSize === 'A3' ? 28 : 24);
  const headerEmptyNoteY = innerY + (paperSize === 'A3' ? 48 : 42);

  const buildColLayout = (
    opt: SheetOptionInput,
    displayTop: number,
    colX: number,
    scheduleZoneX: number
  ): OptionColumnLayout => {
    const buildingWidthSvgPx = opt.model.plotWidthInches * sharedPxPerInch;
    const displayHSvgPx = displayTop * sharedPxPerInch;
    const buildingLeftSvgPx =
      SHEET_SVG_MARGIN_LEFT + (availW - buildingWidthSvgPx) / 2;
    const groundYSvgPx =
      SHEET_SVG_MARGIN_TOP + (availH + displayHSvgPx) / 2;

    const drawX = Math.round(colX + (colW - drawW) / 2);
    const drawY = Math.round(elevZoneTop + (elevZoneH - drawH) / 2);

    return {
      label: opt.label,
      shortLabel: opt.shortLabel,
      colX,
      colW,
      headerCenterX: Math.round(colX + colW / 2),
      headerTitleY,
      headerEmptyNoteY,
      drawX,
      drawY,
      drawW,
      drawH,
      buildingLeftSvgPx,
      buildingWidthSvgPx,
      groundYSvgPx,
      pxPerInch: sharedPxPerInch,
      svgRenderScale: paper.svgRenderScale,
      annotationBounds: {
        minX: colX + 4,
        maxX: colX + colW - 4,
        minY: elevZoneTop + 2,
        maxY: titleBlockY - 6,
      },
      scheduleZoneX,
      scheduleZoneW: singleScheduleW,
    };
  };

  return {
    paper,
    outerX,
    outerY,
    outerW,
    outerH,
    innerX,
    innerY,
    innerW,
    innerH,
    midDividerX,
    dividerTopY,
    dividerBottomY,
    titleBlockX,
    titleBlockY,
    logicalSvgW,
    logicalSvgContentH,
    logicalSvgH,
    svgRenderScale: paper.svgRenderScale,
    sharedPxPerInch,
    optionA: buildColLayout(optionA, displayTopA, colAX, schedAX),
    optionB: buildColLayout(optionB, displayTopB, colBX, schedBX),
    scaleDenominator,
    scaleLabel: `1:${scaleDenominator}`,
  };
}

export interface SingleSheetLayoutComputation {
  paper: PaperSpec;
  outerX: number;
  outerY: number;
  outerW: number;
  outerH: number;
  innerX: number;
  innerY: number;
  innerW: number;
  innerH: number;
  titleBlockX: number;
  titleBlockY: number;
  /** Fixed canonical SVG viewport dimensions for large single-option rendering */
  logicalSvgW: number;
  logicalSvgContentH: number;
  logicalSvgH: number;
  svgRenderScale: number;
  pxPerInch: number;
  option: OptionColumnLayout;
  scaleDenominator: number;
  scaleLabel: string;
}

const SINGLE_SVG_RENDER_SCALE = 1.5;
const SINGLE_DRAWING_PAD_X = 36;
const SINGLE_DRAWING_PAD_TOP = 28;
const SINGLE_DRAWING_PAD_BOTTOM = 22;

/**
 * Computes the large single-option presentation sheet layout and 1:N architectural
 * scale purely from fixed sheet pixel space (A4 1754×1240 px, A3 2480×1754 px at
 * 150 DPI) and real building dimensions — completely independent of browser width.
 */
export function computeSingleSheetLayout(
  paperSize: SheetPaperSize,
  option: SheetOptionInput,
  revisionRows = 1
): SingleSheetLayoutComputation {
  const paper = SHEET_PAPER_SPECS[paperSize];

  const outerX = paper.outerMarginPx;
  const outerY = paper.outerMarginPx;
  const outerW = paper.widthPx - outerX * 2;
  const outerH = paper.heightPx - outerY * 2;

  const innerX = outerX + INNER_FRAME_INSET_PX;
  const innerY = outerY + INNER_FRAME_INSET_PX;
  const innerW = outerW - INNER_FRAME_INSET_PX * 2;
  const innerH = outerH - INNER_FRAME_INSET_PX * 2;

  const titleBlockX = innerX + innerW - TITLE_BLOCK_WIDTH_PX;
  const titleBlockY =
    innerY + innerH - titleBlockTotalHeightPx(revisionRows);

  const clearZoneX = innerX + SINGLE_DRAWING_PAD_X;
  const clearZoneTop = innerY + SINGLE_DRAWING_PAD_TOP;
  const clearZoneW = innerW - SINGLE_DRAWING_PAD_X * 2;
  const clearZoneBottom = titleBlockY - SINGLE_DRAWING_PAD_BOTTOM;
  const clearZoneH = Math.max(160, clearZoneBottom - clearZoneTop);

  // Even integer logical SVG size so logical * 1.5 is always exact integer pixels
  const logicalSvgW =
    Math.floor(clearZoneW / (SINGLE_SVG_RENDER_SCALE * 2)) * 2;
  const logicalSvgContentH =
    Math.floor(clearZoneH / (SINGLE_SVG_RENDER_SCALE * 2)) * 2;
  const logicalSvgH = logicalSvgContentH + SHEET_SVG_FOOTER_STRIP;

  const drawW = Math.round(logicalSvgW * SINGLE_SVG_RENDER_SCALE);
  const drawH = Math.round(logicalSvgContentH * SINGLE_SVG_RENDER_SCALE);

  const availW = Math.max(
    80,
    logicalSvgW - SHEET_SVG_MARGIN_LEFT - SHEET_SVG_MARGIN_RIGHT
  );
  const availH = Math.max(
    120,
    logicalSvgH - SHEET_SVG_MARGIN_TOP - SHEET_SVG_MARGIN_BOTTOM
  );

  const displayTop = option.elements.reduce(
    (max, el) => Math.max(max, el.yInches + el.heightInches),
    option.model.totalHeightInches
  );

  const pxPerInch = Math.min(
    availW / option.model.plotWidthInches,
    availH / displayTop
  );

  const realBuildingWidthMm = option.model.plotWidthInches * MM_PER_INCH;
  const drawnBuildingWidthPx =
    option.model.plotWidthInches * pxPerInch * SINGLE_SVG_RENDER_SCALE;
  const drawnBuildingWidthMm =
    drawnBuildingWidthPx * (paper.widthMm / paper.widthPx);

  const scaleDenominator =
    drawnBuildingWidthMm > 0
      ? Math.max(1, Math.round(realBuildingWidthMm / drawnBuildingWidthMm))
      : 1;

  const buildingWidthSvgPx = option.model.plotWidthInches * pxPerInch;
  const displayHSvgPx = displayTop * pxPerInch;
  const buildingLeftSvgPx =
    SHEET_SVG_MARGIN_LEFT + (availW - buildingWidthSvgPx) / 2;
  const groundYSvgPx = SHEET_SVG_MARGIN_TOP + (availH + displayHSvgPx) / 2;

  const drawX = Math.round(clearZoneX + (clearZoneW - drawW) / 2);
  const drawY = Math.round(clearZoneTop + (clearZoneH - drawH) / 2);

  const scheduleZoneX = innerX;
  const scheduleZoneW = Math.max(400, titleBlockX - innerX - 20);

  const colLayout: OptionColumnLayout = {
    label: option.label,
    shortLabel: option.shortLabel,
    colX: innerX,
    colW: innerW,
    headerCenterX: Math.round(innerX + innerW / 2),
    headerTitleY: innerY + (paperSize === 'A3' ? 28 : 24),
    headerEmptyNoteY: innerY + (paperSize === 'A3' ? 30 : 26),
    drawX,
    drawY,
    drawW,
    drawH,
    buildingLeftSvgPx,
    buildingWidthSvgPx,
    groundYSvgPx,
    pxPerInch,
    svgRenderScale: SINGLE_SVG_RENDER_SCALE,
    annotationBounds: {
      minX: innerX + 8,
      maxX: innerX + innerW - 8,
      minY: innerY + 8,
      maxY: titleBlockY - 8,
    },
    scheduleZoneX,
    scheduleZoneW,
  };

  return {
    paper,
    outerX,
    outerY,
    outerW,
    outerH,
    innerX,
    innerY,
    innerW,
    innerH,
    titleBlockX,
    titleBlockY,
    logicalSvgW,
    logicalSvgContentH,
    logicalSvgH,
    svgRenderScale: SINGLE_SVG_RENDER_SCALE,
    pxPerInch,
    option: colLayout,
    scaleDenominator,
    scaleLabel: `1:${scaleDenominator}`,
  };
}

export interface SheetExportSpec {
  logicalSvgW: number;
  logicalSvgH: number;
  sharedPxPerInch: number;
  scaleDenominator: number;
  scaleLabel: string;
}

/**
 * Returns the fixed sheet viewport dimensions, pixels-per-inch scale, and 1:N
 * scale label for any sheet option selection ('both', 'option-a', or 'option-b').
 */
export function computeSheetExportSpec(
  paperSize: SheetPaperSize,
  optionSelection: SheetOptionSelection,
  optionA: SheetOptionInput,
  optionB: SheetOptionInput,
  revisionRows = 1
): SheetExportSpec {
  if (optionSelection === 'both') {
    const dual = computeDualSheetLayout(paperSize, optionA, optionB, revisionRows);
    return {
      logicalSvgW: dual.logicalSvgW,
      logicalSvgH: dual.logicalSvgH,
      sharedPxPerInch: dual.sharedPxPerInch,
      scaleDenominator: dual.scaleDenominator,
      scaleLabel: dual.scaleLabel,
    };
  }

  const singleOption = optionSelection === 'option-a' ? optionA : optionB;
  const single = computeSingleSheetLayout(paperSize, singleOption, revisionRows);
  return {
    logicalSvgW: single.logicalSvgW,
    logicalSvgH: single.logicalSvgH,
    sharedPxPerInch: single.pxPerInch,
    scaleDenominator: single.scaleDenominator,
    scaleLabel: single.scaleLabel,
  };
}

/**
 * Formats today's date cleanly for architectural title blocks (e.g. "24 Nov 2026").
 */
export function formatSheetDate(date: Date = new Date()): string {
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const day = String(date.getDate()).padStart(2, '0');
  const month = months[date.getMonth()] ?? 'Jan';
  const year = date.getFullYear();
  return `${day} ${month} ${year}`;
}

/**
 * Draws single-line text clipped cleanly with an ellipsis if it exceeds maxWidth.
 */
function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number
): void {
  const clean = text.trim() || '—';
  if (ctx.measureText(clean).width <= maxWidth) {
    ctx.fillText(clean, x, y);
    return;
  }

  let truncated = clean;
  while (
    truncated.length > 1 &&
    ctx.measureText(`${truncated}…`).width > maxWidth
  ) {
    truncated = truncated.slice(0, -1);
  }
  ctx.fillText(`${truncated}…`, x, y);
}

interface Box2D {
  x: number;
  y: number;
  w: number;
  h: number;
}

function overlapArea(a: Box2D, b: Box2D, pad = 0): number {
  const xOverlap =
    Math.min(a.x + a.w + pad, b.x + b.w + pad) -
    Math.max(a.x - pad, b.x - pad);
  if (xOverlap <= 0) return 0;
  const yOverlap =
    Math.min(a.y + a.h + pad, b.y + b.h + pad) -
    Math.max(a.y - pad, b.y - pad);
  if (yOverlap <= 0) return 0;
  return xOverlap * yOverlap;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Draws a 45-degree architectural CAD dimension slash tick centered at (x, y),
 * matching the existing elevation dimension lines in ElevationCanvas.
 */
function drawArchTick(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  stroke = '#334155',
  lineWidth = 1.35
): void {
  ctx.save();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'square';
  ctx.beginPath();
  ctx.moveTo(x - size, y + size);
  ctx.lineTo(x + size, y - size);
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws a north arrow (circled N with an upward arrowhead) at the top-right
 * of the sheet's header band.
 */
function drawNorthArrow(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number
): void {
  ctx.save();
  ctx.strokeStyle = '#0F172A';
  ctx.fillStyle = '#0F172A';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  // Arrowhead pointing up
  ctx.beginPath();
  ctx.moveTo(cx, cy - r + 4);
  ctx.lineTo(cx + 5.5, cy + 2);
  ctx.lineTo(cx, cy - 1.5);
  ctx.lineTo(cx - 5.5, cy + 2);
  ctx.closePath();
  ctx.fill();
  // N letter
  ctx.font = '700 11px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', cx, cy + r - 7.5);
  ctx.restore();
}

/**
 * Draws the revision table (Rev / Date / Description, starting at Rev 0)
 * directly above the title block.
 */
function drawRevisionTable(
  ctx: CanvasRenderingContext2D,
  branding: ProjectInfo,
  tbX: number,
  tbY: number,
  tbW: number
): void {
  const revisions = branding.revisions.slice(-3);
  const revH = revisionTableHeightPx(revisions.length);
  const revY = tbY - REVISION_TABLE_GAP_PX - revH;
  const revColW = 52;
  const dateColW = 108;

  ctx.save();
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(tbX, revY, tbW, revH);

  // Column header row
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(tbX, revY, tbW, REVISION_TABLE_HEADER_H);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(tbX, revY + REVISION_TABLE_HEADER_H);
  ctx.lineTo(tbX + tbW, revY + REVISION_TABLE_HEADER_H);
  ctx.moveTo(tbX + revColW, revY);
  ctx.lineTo(tbX + revColW, revY + revH);
  ctx.moveTo(tbX + revColW + dateColW, revY);
  ctx.lineTo(tbX + revColW + dateColW, revY + revH);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748B';
  ctx.font =
    '600 10px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('REV', tbX + 10, revY + REVISION_TABLE_HEADER_H / 2 + 0.5);
  ctx.fillText('DATE', tbX + revColW + 10, revY + REVISION_TABLE_HEADER_H / 2 + 0.5);
  ctx.fillText('DESCRIPTION', tbX + revColW + dateColW + 10, revY + REVISION_TABLE_HEADER_H / 2 + 0.5);

  // Revision rows (chronological, Rev 0 first)
  ctx.font =
    '500 12px "IBM Plex Mono", ui-monospace, SFMono-Regular, monospace';
  revisions.forEach((rev, idx) => {
    const rowY = revY + REVISION_TABLE_HEADER_H + idx * REVISION_TABLE_ROW_H;
    if (idx > 0) {
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(tbX, rowY);
      ctx.lineTo(tbX + tbW, rowY);
      ctx.stroke();
    }
    ctx.fillStyle = '#0F172A';
    ctx.fillText(rev.rev, tbX + 10, rowY + REVISION_TABLE_ROW_H / 2 + 0.5);
    ctx.fillStyle = '#334155';
    ctx.fillText(
      formatProjectDate(rev.date),
      tbX + revColW + 10,
      rowY + REVISION_TABLE_ROW_H / 2 + 0.5
    );
    ctx.fillStyle = '#1E293B';
    ctx.font =
      '500 12px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
    drawFittedText(
      ctx,
      rev.description,
      tbX + revColW + dateColW + 10,
      rowY + REVISION_TABLE_ROW_H / 2 + 0.5,
      tbW - revColW - dateColW - 20
    );
    ctx.font =
      '500 12px "IBM Plex Mono", ui-monospace, SFMono-Regular, monospace';
  });
  ctx.restore();
}

/**
 * Computes the exact sheet-canvas bounding boxes of one option elevation's built-in
 * annotations (left datum level markers, right floor/total height dimension chains,
 * and bottom plot-width dimension line) so element size and position labels never
 * overlap them.
 */
function computeOptionElevationAvoidBoxes(
  model: ElevationModel,
  col: OptionColumnLayout
): Box2D[] {
  const {
    drawX,
    drawY,
    svgRenderScale,
    buildingLeftSvgPx,
    buildingWidthSvgPx,
    groundYSvgPx,
    pxPerInch,
    annotationBounds,
  } = col;

  const bldgLeft = drawX + buildingLeftSvgPx * svgRenderScale;
  const bldgRight =
    drawX + (buildingLeftSvgPx + buildingWidthSvgPx) * svgRenderScale;
  const glY = drawY + groundYSvgPx * svgRenderScale;
  const parapetTopY =
    drawY + (groundYSvgPx - model.parapetTopInches * pxPerInch) * svgRenderScale;

  // Right-side inner floor-height chain (10'-6", 1'-6", 3'-3") + outer total-height dimension
  const rightDimBox: Box2D = {
    x: bldgRight + 4,
    y: parapetTopY - 22,
    w: 162 * svgRenderScale,
    h: glY - parapetTopY + 44,
  };

  // Left-side datum level markers (+0'-0" GL, +1'-6" PL, FFLs, parapet top)
  const leftStart = Math.max(
    annotationBounds.minX,
    bldgLeft - 128 * svgRenderScale
  );
  const leftDatumBox: Box2D = {
    x: leftStart,
    y: parapetTopY - 22,
    w: Math.max(1, bldgLeft - 4 - leftStart),
    h: glY - parapetTopY + 44,
  };

  // Bottom plot-width dimension line + "Plot Width" sublabel
  const bottomWidthDimBox: Box2D = {
    x: bldgLeft - 14,
    y: glY + Math.round(28 * svgRenderScale),
    w: bldgRight - bldgLeft + 28,
    h: 50 * svgRenderScale,
  };

  return [rightDimBox, leftDatumBox, bottomWidthDimBox];
}

interface PositionDimensionBoxes {
  labelBoxes: Box2D[];
  lineBoxes: Box2D[];
}

/**
 * Draws two CAD-style position dimensions for every placed element in one option:
 *  (1) Horizontal distance from the left plot edge to the element's left edge,
 *      drawn as a small horizontal dimension line below the element outline.
 *  (2) Sill height — vertical distance from ground level (+0'-0" GL) to the
 *      bottom of the element, drawn as a small vertical dimension line beside
 *      the element outline.
 */
function drawElementPositionDimensions(
  ctx: CanvasRenderingContext2D,
  elements: readonly FacadeElement[],
  col: OptionColumnLayout,
  paperSize: SheetPaperSize,
  hardAvoidBoxes: readonly Box2D[]
): PositionDimensionBoxes {
  const labelBoxes: Box2D[] = [];
  const lineBoxes: Box2D[] = [];
  if (elements.length === 0) return { labelBoxes, lineBoxes };

  const {
    drawX,
    drawY,
    svgRenderScale,
    buildingLeftSvgPx,
    buildingWidthSvgPx,
    groundYSvgPx,
    pxPerInch,
    annotationBounds,
  } = col;

  const bldgLeft = drawX + buildingLeftSvgPx * svgRenderScale;
  const bldgRight =
    drawX + (buildingLeftSvgPx + buildingWidthSvgPx) * svgRenderScale;
  const glY = drawY + groundYSvgPx * svgRenderScale;

  const fontSize = paperSize === 'A3' ? 10 : 8.5;
  const padX = paperSize === 'A3' ? 3.5 : 2.5;
  const labelH = fontSize + (paperSize === 'A3' ? 5 : 4);
  const tickSize = paperSize === 'A3' ? 3.4 : 2.8;

  const boundsMinX = annotationBounds.minX;
  const boundsMaxX = annotationBounds.maxX;
  const boundsMinY = annotationBounds.minY;
  const boundsMaxY = annotationBounds.maxY;

  ctx.save();
  ctx.font = `500 ${fontSize}px "IBM Plex Mono", ui-monospace, SFMono-Regular, monospace`;

  const mapped = elements.map((el) => {
    const svgLeft = buildingLeftSvgPx + el.xInches * pxPerInch;
    const svgRight =
      buildingLeftSvgPx + (el.xInches + el.widthInches) * pxPerInch;
    const svgTop = groundYSvgPx - (el.yInches + el.heightInches) * pxPerInch;
    const svgBottom = groundYSvgPx - el.yInches * pxPerInch;

    const x = drawX + svgLeft * svgRenderScale;
    const y = drawY + svgTop * svgRenderScale;
    const w = Math.max(1, (svgRight - svgLeft) * svgRenderScale);
    const h = Math.max(1, (svgBottom - svgTop) * svgRenderScale);

    return {
      el,
      box: { x, y, w, h } as Box2D,
    };
  });

  // Deterministic bottom-to-top, left-to-right ordering matching the schedule
  const ordered = [...mapped].sort((a, b) => {
    const dy = Math.round(a.el.yInches) - Math.round(b.el.yInches);
    if (dy !== 0) return dy;
    const dx = Math.round(a.el.xInches) - Math.round(b.el.xInches);
    if (dx !== 0) return dx;
    return a.el.id.localeCompare(b.el.id);
  });

  const usedHorizBands: { y: number; x1: number; x2: number }[] = [];
  const usedVertColumns: { x: number; yTop: number; yBot: number }[] = [];

  const drawLabelTag = (box: Box2D, text: string) => {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.fillStyle = '#334155';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, box.x + box.w / 2, box.y + box.h / 2 + 0.5);
  };

  const maxGroundDimY = glY + Math.round(24 * svgRenderScale);
  const hardPlotWidthTopY = glY + Math.round(27 * svgRenderScale);

  for (const item of ordered) {
    const { el, box } = item;
    const elLeft = box.x;
    const elRight = box.x + box.w;
    const elBottom = box.y + box.h;

    // ------------------------------------------------------------------
    // (1) Horizontal distance from left plot edge to element's left edge
    //     Drawn below the element outline
    // ------------------------------------------------------------------
    const xLabel = formatInches(el.xInches);
    const xTextW = Math.ceil(ctx.measureText(xLabel).width) + padX * 2;
    const spanX = elLeft - bldgLeft;
    const baseOffsetY = paperSize === 'A3' ? 10 : 8;

    let dimY = elBottom + baseOffsetY;
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidateY = elBottom + baseOffsetY + attempt * (labelH + 2);
      const x1 = bldgLeft;
      const x2 = Math.max(elLeft, bldgLeft + xTextW);
      const collidesBand = usedHorizBands.some(
        (b) =>
          Math.abs(b.y - candidateY) < labelH + 1 &&
          Math.min(b.x2, x2) > Math.max(b.x1, x1) - 4
      );
      const candLineBox: Box2D = {
        x: x1,
        y: candidateY - labelH / 2,
        w: Math.max(12, x2 - x1),
        h: labelH,
      };
      const hitsHard = hardAvoidBoxes.some(
        (av) => overlapArea(candLineBox, av, 1) > 0
      );
      if (!collidesBand && !hitsHard && candidateY <= maxGroundDimY) {
        dimY = candidateY;
        break;
      }
      if (attempt === 0 && candidateY <= maxGroundDimY) {
        dimY = candidateY;
      }
    }

    if (dimY + labelH / 2 > hardPlotWidthTopY) {
      dimY = Math.min(dimY, hardPlotWidthTopY - labelH / 2);
    }

    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 0.75;

    if (spanX >= 5) {
      // Witness line from element's bottom-left corner down to dimY (strictly outside outline)
      ctx.beginPath();
      ctx.moveTo(elLeft, elBottom + 1.5);
      ctx.lineTo(elLeft, dimY + 3.5);
      // Short left plot-edge witness tick at bldgLeft
      ctx.moveTo(bldgLeft, dimY - 3.5);
      ctx.lineTo(bldgLeft, dimY + 3.5);
      ctx.stroke();

      // Main horizontal dimension line
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(bldgLeft - 2.5, dimY);
      ctx.lineTo(elLeft + 2.5, dimY);
      ctx.stroke();

      // 45° architectural slash ticks at both ends
      drawArchTick(ctx, bldgLeft, dimY, tickSize);
      drawArchTick(ctx, elLeft, dimY, tickSize);

      let xLabelX: number;
      if (spanX >= xTextW + 8) {
        xLabelX = (bldgLeft + elLeft) / 2 - xTextW / 2;
      } else {
        xLabelX = elLeft + 5;
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(elLeft + 2.5, dimY);
        ctx.lineTo(xLabelX, dimY);
        ctx.stroke();
      }

      xLabelX = Math.max(boundsMinX, Math.min(boundsMaxX - xTextW, xLabelX));
      const xLabelBox: Box2D = {
        x: xLabelX,
        y: dimY - labelH / 2,
        w: xTextW,
        h: labelH,
      };
      drawLabelTag(xLabelBox, xLabel);

      usedHorizBands.push({
        y: dimY,
        x1: Math.min(bldgLeft, xLabelBox.x),
        x2: Math.max(elLeft, xLabelBox.x + xLabelBox.w),
      });
      labelBoxes.push(xLabelBox);
      lineBoxes.push({
        x: bldgLeft - 3,
        y: dimY - 3.5,
        w: Math.max(6, elLeft - bldgLeft + 6),
        h: 7,
      });
    } else {
      // Element sits flush at left plot edge (0'-0")
      ctx.beginPath();
      ctx.moveTo(elLeft, elBottom + 1.5);
      ctx.lineTo(elLeft, dimY + 3.5);
      ctx.stroke();

      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(elLeft - 2, dimY);
      ctx.lineTo(elLeft + 7, dimY);
      ctx.stroke();

      drawArchTick(ctx, elLeft, dimY, tickSize);

      const xLabelBox: Box2D = {
        x: Math.min(boundsMaxX - xTextW, elLeft + 8),
        y: dimY - labelH / 2,
        w: xTextW,
        h: labelH,
      };
      drawLabelTag(xLabelBox, xLabel);

      usedHorizBands.push({
        y: dimY,
        x1: elLeft,
        x2: xLabelBox.x + xLabelBox.w,
      });
      labelBoxes.push(xLabelBox);
      lineBoxes.push({
        x: elLeft - 3,
        y: dimY - 3.5,
        w: 12,
        h: 7,
      });
    }

    // ------------------------------------------------------------------
    // (2) Vertical sill height from ground level (+0'-0" GL) to element bottom
    //     Drawn beside the element outline (outside outline & avoiding dims)
    // ------------------------------------------------------------------
    const sillLabel = formatInches(el.yInches);
    const sillTextW = Math.ceil(ctx.measureText(sillLabel).width) + padX * 2;
    const spanY = glY - elBottom;

    const leftClearance = elLeft - bldgLeft;
    const rightClearance = bldgRight - elRight;
    const baseOffsetX = paperSize === 'A3' ? 10 : 8;

    const preferLeft =
      leftClearance >= 14 ||
      (leftClearance >= rightClearance && rightClearance < 14);
    const sideOrder: ('left' | 'right')[] = preferLeft
      ? ['left', 'right']
      : ['right', 'left'];

    let chosenSide: 'left' | 'right' = sideOrder[0];
    let dimX =
      chosenSide === 'left' ? elLeft - baseOffsetX : elRight + baseOffsetX;

    let bestColScore = Number.POSITIVE_INFINITY;
    for (const side of sideOrder) {
      for (let step = 0; step < 4; step++) {
        const candX =
          side === 'left'
            ? elLeft - baseOffsetX - step * 10
            : elRight + baseOffsetX + step * 10;

        if (candX < boundsMinX + 4 || candX > boundsMaxX - 4) continue;

        let colScore = step * 18 + (side === sideOrder[0] ? 0 : 8);

        const testColBox: Box2D = {
          x: candX - sillTextW / 2,
          y: elBottom,
          w: sillTextW,
          h: Math.max(labelH, Math.min(spanY, 40)),
        };
        for (const av of hardAvoidBoxes) {
          const ov = overlapArea(testColBox, av, 2);
          if (ov > 0) colScore += 200_000 + ov * 20;
        }

        const collidesCol = usedVertColumns.some(
          (c) =>
            Math.abs(c.x - candX) < 7 &&
            Math.min(c.yBot, glY) > Math.max(c.yTop, elBottom)
        );
        if (collidesCol) colScore += 1200;

        if (candX < bldgLeft - 2 || candX > bldgRight + 2) {
          colScore += 250;
        }

        if (colScore < bestColScore) {
          bestColScore = colScore;
          chosenSide = side;
          dimX = candX;
        }
      }
    }

    const edgeAnchorX = chosenSide === 'left' ? elLeft - 1.5 : elRight + 1.5;

    if (spanY >= 5) {
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(edgeAnchorX, elBottom);
      ctx.lineTo(dimX + (chosenSide === 'left' ? -3.5 : 3.5), elBottom);
      ctx.moveTo(dimX - 3.5, glY);
      ctx.lineTo(dimX + 3.5, glY);
      ctx.stroke();

      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(dimX, elBottom - 2.5);
      ctx.lineTo(dimX, glY + 2.5);
      ctx.stroke();

      drawArchTick(ctx, dimX, elBottom, tickSize);
      drawArchTick(ctx, dimX, glY, tickSize);

      const preferredYs =
        spanY <= 60
          ? [
              (elBottom + glY) / 2,
              elBottom + labelH / 2 + 4,
              glY - labelH / 2 - 4,
              elBottom - labelH / 2 - 4,
            ]
          : [
              elBottom + 16,
              elBottom + 30,
              elBottom + 44,
              elBottom + 58,
              (elBottom + glY) / 2,
              glY - 16,
            ];

      let bestSillBox: Box2D = {
        x: Math.max(
          boundsMinX,
          Math.min(boundsMaxX - sillTextW, dimX - sillTextW / 2)
        ),
        y: Math.max(
          boundsMinY,
          Math.min(boundsMaxY - labelH, preferredYs[0] - labelH / 2)
        ),
        w: sillTextW,
        h: labelH,
      };
      let bestSillScore = Number.POSITIVE_INFINITY;

      for (const cy of preferredYs) {
        const clampedY = Math.max(
          boundsMinY,
          Math.min(boundsMaxY - labelH, cy - labelH / 2)
        );
        const candXs = [
          dimX - sillTextW / 2,
          chosenSide === 'left' ? dimX - sillTextW - 3 : dimX + 3,
        ];
        for (const rawX of candXs) {
          const clampedX = Math.max(
            boundsMinX,
            Math.min(boundsMaxX - sillTextW, rawX)
          );
          const cand: Box2D = {
            x: clampedX,
            y: clampedY,
            w: sillTextW,
            h: labelH,
          };

          let s = Math.abs(cy - (elBottom + 16)) * 0.2;
          for (const av of hardAvoidBoxes) {
            const ov = overlapArea(cand, av, 2);
            if (ov > 0) s += 500_000 + ov * 50;
          }
          const selfOv = overlapArea(cand, box, 1);
          if (selfOv > 0) s += 80_000 + selfOv * 20;
          for (const prev of labelBoxes) {
            const ov = overlapArea(cand, prev, 2);
            if (ov > 0) s += 25_000 + ov * 15;
          }
          for (const other of ordered) {
            if (other.el.id === el.id) continue;
            const ov = overlapArea(cand, other.box, 1);
            if (ov > 0) s += 1_500 + ov * 2;
          }

          if (s < bestSillScore) {
            bestSillScore = s;
            bestSillBox = cand;
          }
        }
      }

      drawLabelTag(bestSillBox, sillLabel);
      usedVertColumns.push({ x: dimX, yTop: elBottom, yBot: glY });
      labelBoxes.push(bestSillBox);
      lineBoxes.push({
        x: dimX - 3.5,
        y: elBottom - 2.5,
        w: 7,
        h: Math.min(spanY + 5, 42),
      });
    } else {
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(edgeAnchorX, glY);
      ctx.lineTo(dimX + (chosenSide === 'left' ? -3.5 : 3.5), glY);
      ctx.stroke();

      drawArchTick(ctx, dimX, glY, tickSize);

      const candX =
        chosenSide === 'left' ? dimX - sillTextW - 2 : dimX + 2;
      const sillBox: Box2D = {
        x: Math.max(boundsMinX, Math.min(boundsMaxX - sillTextW, candX)),
        y: Math.max(boundsMinY, glY - labelH - 2),
        w: sillTextW,
        h: labelH,
      };
      drawLabelTag(sillBox, sillLabel);
      labelBoxes.push(sillBox);
    }
  }

  ctx.restore();
  return { labelBoxes, lineBoxes };
}

/**
 * Draws crisp non-overlapping width × height labels next to every placed element
 * in one option's half-sheet without covering elements, elevation dimensions,
 * position dimensions, schedule tables, or the title block.
 */
function drawElementDimensionLabels(
  ctx: CanvasRenderingContext2D,
  elements: readonly FacadeElement[],
  col: OptionColumnLayout,
  paperSize: SheetPaperSize,
  hardAvoidBoxes: readonly Box2D[] = [],
  posLabelBoxes: readonly Box2D[] = [],
  posLineBoxes: readonly Box2D[] = []
): void {
  if (elements.length === 0) return;

  const {
    drawX,
    drawY,
    svgRenderScale,
    buildingLeftSvgPx,
    groundYSvgPx,
    pxPerInch,
    annotationBounds,
  } = col;

  const fontSize = paperSize === 'A3' ? 11.5 : 9.5;
  const padX = paperSize === 'A3' ? 5 : 4;
  const labelH = fontSize + (paperSize === 'A3' ? 7 : 6);
  const gap = paperSize === 'A3' ? 7 : 5;

  ctx.save();
  ctx.font = `500 ${fontSize}px "IBM Plex Mono", ui-monospace, SFMono-Regular, monospace`;

  const boundsMinX = annotationBounds.minX;
  const boundsMaxX = annotationBounds.maxX;
  const boundsMinY = annotationBounds.minY;
  const boundsMaxY = annotationBounds.maxY;

  const mapped = elements.map((el) => {
    const svgLeft = buildingLeftSvgPx + el.xInches * pxPerInch;
    const svgRight =
      buildingLeftSvgPx + (el.xInches + el.widthInches) * pxPerInch;
    const svgTop = groundYSvgPx - (el.yInches + el.heightInches) * pxPerInch;
    const svgBottom = groundYSvgPx - el.yInches * pxPerInch;

    const x = drawX + svgLeft * svgRenderScale;
    const y = drawY + svgTop * svgRenderScale;
    const w = Math.max(1, (svgRight - svgLeft) * svgRenderScale);
    const h = Math.max(1, (svgBottom - svgTop) * svgRenderScale);

    const text = `${formatInches(el.widthInches)} × ${formatInches(el.heightInches)}`;
    const textW = ctx.measureText(text).width;
    const labelW = Math.ceil(textW) + padX * 2;

    return {
      el,
      box: { x, y, w, h } as Box2D,
      text,
      labelW,
    };
  });

  const sortedIndices = mapped
    .map((_, idx) => idx)
    .sort((a, b) => {
      const areaA = mapped[a].box.w * mapped[a].box.h;
      const areaB = mapped[b].box.w * mapped[b].box.h;
      if (Math.abs(areaA - areaB) > 400) return areaA - areaB;
      if (Math.abs(mapped[a].box.y - mapped[b].box.y) > 8) {
        return mapped[a].box.y - mapped[b].box.y;
      }
      return mapped[a].box.x - mapped[b].box.x;
    });

  const placedLabels: Box2D[] = [];
  const placements: {
    elBox: Box2D;
    labelBox: Box2D;
    text: string;
  }[] = [];

  for (const idx of sortedIndices) {
    const item = mapped[idx];
    const { box, labelW, text } = item;
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;

    const stepY = labelH + 4;
    const stepX = 14;

    const candidates: Box2D[] = [
      // Immediate 4 sides (above first, since horizontal position dim sits below)
      { x: cx - labelW / 2, y: box.y - gap - labelH, w: labelW, h: labelH },
      { x: box.x - gap - labelW, y: cy - labelH / 2, w: labelW, h: labelH },
      { x: box.x + box.w + gap, y: cy - labelH / 2, w: labelW, h: labelH },
      { x: cx - labelW / 2, y: box.y + box.h + gap, w: labelW, h: labelH },
      // Flush corners above/below
      { x: box.x, y: box.y - gap - labelH, w: labelW, h: labelH },
      { x: box.x + box.w - labelW, y: box.y - gap - labelH, w: labelW, h: labelH },
      { x: box.x, y: box.y + box.h + gap, w: labelW, h: labelH },
      { x: box.x + box.w - labelW, y: box.y + box.h + gap, w: labelW, h: labelH },
      // Flush top/bottom on left & right sides
      { x: box.x - gap - labelW, y: box.y, w: labelW, h: labelH },
      { x: box.x - gap - labelW, y: box.y + box.h - labelH, w: labelW, h: labelH },
      { x: box.x + box.w + gap, y: box.y, w: labelW, h: labelH },
      { x: box.x + box.w + gap, y: box.y + box.h - labelH, w: labelW, h: labelH },
      // Second ring outward
      { x: cx - labelW / 2, y: box.y - gap - labelH - stepY, w: labelW, h: labelH },
      { x: cx - labelW / 2, y: box.y + box.h + gap + stepY, w: labelW, h: labelH },
      { x: box.x - gap - labelW - stepX, y: cy - labelH / 2, w: labelW, h: labelH },
      { x: box.x + box.w + gap + stepX, y: cy - labelH / 2, w: labelW, h: labelH },
      { x: box.x - gap - labelW, y: box.y - gap - labelH, w: labelW, h: labelH },
      { x: box.x + box.w + gap, y: box.y - gap - labelH, w: labelW, h: labelH },
      { x: box.x - gap - labelW, y: box.y + box.h + gap, w: labelW, h: labelH },
      { x: box.x + box.w + gap, y: box.y + box.h + gap, w: labelW, h: labelH },
      // Third ring outward
      { x: cx - labelW / 2, y: box.y - gap - labelH - stepY * 2, w: labelW, h: labelH },
      { x: cx - labelW / 2, y: box.y + box.h + gap + stepY * 2, w: labelW, h: labelH },
      { x: box.x - gap - labelW - stepX * 2, y: box.y, w: labelW, h: labelH },
      { x: box.x + box.w + gap + stepX * 2, y: box.y, w: labelW, h: labelH },
    ];

    let bestCandidate: Box2D = candidates[0];
    let bestScore = Number.POSITIVE_INFINITY;

    for (const raw of candidates) {
      const cand: Box2D = {
        x: Math.max(boundsMinX, Math.min(boundsMaxX - raw.w, raw.x)),
        y: Math.max(boundsMinY, Math.min(boundsMaxY - raw.h, raw.y)),
        w: raw.w,
        h: raw.h,
      };

      let score = 0;

      // Never cover elevation dimension chains, datum markers, plot-width dim, schedules, or title block
      for (const avoid of hardAvoidBoxes) {
        const avOverlap = overlapArea(cand, avoid, 2);
        if (avOverlap > 0) {
          score += 500_000 + avOverlap * 50;
        }
      }

      // Never cover its own element
      const selfOverlap = overlapArea(cand, box, 1);
      if (selfOverlap > 0) {
        score += 100_000 + selfOverlap * 20;
      }

      // Avoid overlapping position dimension labels and lines
      for (const posLabel of posLabelBoxes) {
        const pOverlap = overlapArea(cand, posLabel, 2);
        if (pOverlap > 0) {
          score += 40_000 + pOverlap * 18;
        }
      }
      for (const posLine of posLineBoxes) {
        const plOverlap = overlapArea(cand, posLine, 1);
        if (plOverlap > 0) {
          score += 12_000 + plOverlap * 8;
        }
      }

      // Strongly avoid overlapping other placed size labels
      for (const placed of placedLabels) {
        const lOverlap = overlapArea(cand, placed, 2);
        if (lOverlap > 0) {
          score += 25_000 + lOverlap * 15;
        }
      }

      // Avoid covering other placed elements on the facade
      for (let otherIdx = 0; otherIdx < mapped.length; otherIdx++) {
        if (otherIdx === idx) continue;
        const otherOverlap = overlapArea(cand, mapped[otherIdx].box, 1);
        if (otherOverlap > 0) {
          score += 3_500 + otherOverlap * 3;
        }
      }

      const candCx = cand.x + cand.w / 2;
      const candCy = cand.y + cand.h / 2;
      const dist = Math.hypot(candCx - cx, candCy - cy);
      score += dist * 0.25;

      if (score < bestScore) {
        bestScore = score;
        bestCandidate = cand;
      }
    }

    placedLabels.push(bestCandidate);
    placements.push({
      elBox: box,
      labelBox: bestCandidate,
      text,
    });
  }

  // Pass 1: Subtle leader lines for labels offset away from their element
  ctx.strokeStyle = '#64748B';
  ctx.fillStyle = '#64748B';
  ctx.lineWidth = 0.85;

  for (const { elBox, labelBox } of placements) {
    const lCx = labelBox.x + labelBox.w / 2;
    const lCy = labelBox.y + labelBox.h / 2;

    const anchorX = Math.max(elBox.x, Math.min(elBox.x + elBox.w, lCx));
    const anchorY = Math.max(elBox.y, Math.min(elBox.y + elBox.h, lCy));

    const edgeX = Math.max(labelBox.x, Math.min(labelBox.x + labelBox.w, anchorX));
    const edgeY = Math.max(labelBox.y, Math.min(labelBox.y + labelBox.h, anchorY));

    const leaderLen = Math.hypot(edgeX - anchorX, edgeY - anchorY);
    if (leaderLen >= 4) {
      ctx.beginPath();
      ctx.moveTo(anchorX, anchorY);
      ctx.lineTo(edgeX, edgeY);
      ctx.stroke();

      if (leaderLen >= 10) {
        ctx.beginPath();
        ctx.arc(anchorX, anchorY, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Pass 2: Crisp architectural label tags on top of leader lines
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const { labelBox, text } of placements) {
    drawRoundedRectPath(
      ctx,
      labelBox.x,
      labelBox.y,
      labelBox.w,
      labelBox.h,
      2.5
    );
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.fill();
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 0.85;
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.fillText(
      text,
      labelBox.x + labelBox.w / 2,
      labelBox.y + labelBox.h / 2 + 0.5
    );
  }

  ctx.restore();
}

export type ElementScheduleRow = BoqScheduleRow;

export function buildElementScheduleRows(
  elements: readonly FacadeElement[]
): ElementScheduleRow[] {
  return buildBoqSummary(elements).rows;
}

interface ScheduleTableLayout {
  x: number;
  y: number;
  totalW: number;
  totalH: number;
  numPanels: number;
  panelW: number;
  panelGap: number;
  titleBarH: number;
  colHeaderH: number;
  rowH: number;
  rowsPerPanel: number;
  fontSize: number;
  titlePrefix: string;
}

function computeOptionScheduleTableLayout(
  rowCount: number,
  col: OptionColumnLayout,
  zoneBottomY: number,
  paperSize: SheetPaperSize,
  isSingleMode = false,
  zoneMaxH: number = TITLE_BLOCK_HEIGHT_PX
): ScheduleTableLayout {
  const zoneX = col.scheduleZoneX;
  const zoneMaxW = col.scheduleZoneW;
  // Schedule strip height matches the title block + revision table above it
  const panelGap = isSingleMode ? 12 : 10;
  const titleBarH = 22;
  const colHeaderH = 20;
  const maxBodyH = zoneMaxH - titleBarH - colHeaderH; // 154px
  const titlePrefix = isSingleMode
    ? 'ELEMENT SCHEDULE'
    : `${col.shortLabel} — ELEMENT SCHEDULE`;
  const singlePanelPreferredW = isSingleMode
    ? Math.min(paperSize === 'A3' ? 660 : 600, zoneMaxW)
    : zoneMaxW;

  if (rowCount === 0) {
    const rowH = 26;
    const totalH = titleBarH + colHeaderH + rowH;
    const y = zoneBottomY - totalH;
    return {
      x: zoneX,
      y,
      totalW: singlePanelPreferredW,
      totalH,
      numPanels: 1,
      panelW: singlePanelPreferredW,
      panelGap,
      titleBarH,
      colHeaderH,
      rowH,
      rowsPerPanel: 1,
      fontSize: paperSize === 'A3' ? 11 : 10,
      titlePrefix,
    };
  }

  // Single-option mode has full bottom-left width (up to 2 panels on A4, 3 on A3);
  // Dual-option mode gives A3 840px per option (up to 2 panels) and A4 490px (1 panel).
  const maxPanels = isSingleMode
    ? paperSize === 'A3'
      ? 3
      : 2
    : paperSize === 'A3' && zoneMaxW >= 760
      ? 2
      : 1;

  const rowHeightOptions = [
    { rowH: 21, fontSize: paperSize === 'A3' ? 11 : 10 },
    { rowH: 18, fontSize: paperSize === 'A3' ? 10 : 9.5 },
    { rowH: 15, fontSize: 9 },
    { rowH: 13, fontSize: 8.5 },
  ];

  let chosenPanels = 1;
  let chosenRowH = rowHeightOptions[0].rowH;
  let chosenFontSize = rowHeightOptions[0].fontSize;
  let chosenRowsPerPanel = rowCount;
  let foundFit = false;

  for (const opt of rowHeightOptions) {
    const capPerPanel = Math.max(1, Math.floor(maxBodyH / opt.rowH));
    for (let panels = 1; panels <= maxPanels; panels++) {
      if (rowCount <= capPerPanel * panels) {
        chosenPanels = panels;
        chosenRowH = opt.rowH;
        chosenFontSize = opt.fontSize;
        chosenRowsPerPanel = Math.ceil(rowCount / panels);
        foundFit = true;
        break;
      }
    }
    if (foundFit) break;
  }

  if (!foundFit) {
    chosenPanels = maxPanels;
    chosenRowsPerPanel = Math.ceil(rowCount / chosenPanels);
    chosenRowH = Math.max(10, Math.floor(maxBodyH / chosenRowsPerPanel));
    chosenFontSize = Math.max(7.5, chosenRowH - 3);
  }

  const panelW =
    chosenPanels === 1
      ? singlePanelPreferredW
      : Math.floor((zoneMaxW - panelGap * (chosenPanels - 1)) / chosenPanels);
  const totalW =
    chosenPanels * panelW + Math.max(0, chosenPanels - 1) * panelGap;
  const totalH = titleBarH + colHeaderH + chosenRowsPerPanel * chosenRowH;
  const y = zoneBottomY - totalH;

  return {
    x: zoneX,
    y,
    totalW,
    totalH,
    numPanels: chosenPanels,
    panelW,
    panelGap,
    titleBarH,
    colHeaderH,
    rowH: chosenRowH,
    rowsPerPanel: chosenRowsPerPanel,
    fontSize: chosenFontSize,
    titlePrefix,
  };
}

/**
 * Draws one option's architectural Element Schedule table
 * (Mark, Type, Size, Area each in sq ft, Qty) with total area in the header.
 */
function drawElementScheduleTable(
  ctx: CanvasRenderingContext2D,
  rows: readonly ElementScheduleRow[],
  tableLayout: ScheduleTableLayout,
  totalAreaSqFt: number
): void {
  const {
    x,
    y,
    numPanels,
    panelW,
    panelGap,
    titleBarH,
    colHeaderH,
    rowH,
    rowsPerPanel,
    fontSize,
    titlePrefix,
  } = tableLayout;

  ctx.save();

  for (let p = 0; p < numPanels; p++) {
    const panelRows =
      rows.length === 0
        ? []
        : rows.slice(p * rowsPerPanel, (p + 1) * rowsPerPanel);
    const displayRowCount = rows.length === 0 ? 1 : panelRows.length;
    if (rows.length > 0 && displayRowCount === 0) continue;

    const px = x + p * (panelW + panelGap);
    const panelH = titleBarH + colHeaderH + displayRowCount * rowH;
    const py = y + tableLayout.totalH - panelH;

    // Column proportions: Mark | Type | Size | Area (sq ft) | Qty
    const qtyW = Math.max(34, Math.round(panelW * 0.085));
    const areaW = Math.max(66, Math.round(panelW * 0.165));
    const markW = Math.max(68, Math.round(panelW * 0.175));
    const sizeW = Math.max(96, Math.round(panelW * 0.235));
    const typeW = panelW - markW - sizeW - areaW - qtyW;

    const colMarkX = px;
    const colTypeX = colMarkX + markW;
    const colSizeX = colTypeX + typeW;
    const colAreaX = colSizeX + sizeW;
    const colQtyX = colAreaX + areaW;
    const cellPadX = 7;

    // White backing
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(px, py, panelW, panelH);

    // Subtle title banner fill
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(px, py, panelW, titleBarH);

    // Subtle column header fill
    const colHeaderY = py + titleBarH;
    ctx.fillStyle = '#F1F5F9';
    ctx.fillRect(px, colHeaderY, panelW, colHeaderH);

    // Alternating subtle row striping
    const bodyY = colHeaderY + colHeaderH;
    if (rows.length > 0) {
      ctx.fillStyle = '#FAFBFC';
      for (let r = 1; r < panelRows.length; r += 2) {
        ctx.fillRect(px, bodyY + r * rowH, panelW, rowH);
      }
    }

    // Horizontal rules
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, colHeaderY);
    ctx.lineTo(px + panelW, colHeaderY);
    ctx.moveTo(px, bodyY);
    ctx.lineTo(px + panelW, bodyY);
    ctx.stroke();

    // Row hairlines & column vertical rules
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    for (let r = 1; r < displayRowCount; r++) {
      const ry = bodyY + r * rowH;
      ctx.moveTo(px, ry);
      ctx.lineTo(px + panelW, ry);
    }
    const vertBottomY = rows.length === 0 ? bodyY : py + panelH;
    for (const vx of [colTypeX, colSizeX, colAreaX, colQtyX]) {
      ctx.moveTo(vx, colHeaderY);
      ctx.lineTo(vx, vertBottomY);
    }
    ctx.stroke();

    // Title banner text (includes total BOQ area in sq ft on first panel)
    const bannerLabel =
      p === 0
        ? rows.length > 0
          ? `${titlePrefix} · TOTAL ${formatSqFt(totalAreaSqFt)} SQ FT`
          : titlePrefix
        : `${titlePrefix} (CONT.)`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font =
      '700 10px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
    drawFittedText(
      ctx,
      bannerLabel,
      px + cellPadX,
      py + titleBarH / 2 + 0.5,
      panelW - cellPadX * 2
    );

    // Column header labels
    ctx.fillStyle = '#475569';
    ctx.font =
      '600 9.5px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
    const hdrMidY = colHeaderY + colHeaderH / 2 + 0.5;
    ctx.fillText('MARK', colMarkX + cellPadX, hdrMidY);
    ctx.fillText('TYPE', colTypeX + cellPadX, hdrMidY);
    ctx.fillText('SIZE', colSizeX + cellPadX, hdrMidY);
    ctx.textAlign = 'right';
    ctx.fillText('AREA (SF)', colAreaX + areaW - cellPadX, hdrMidY);
    ctx.textAlign = 'center';
    ctx.fillText('QTY', colQtyX + qtyW / 2, hdrMidY);

    if (rows.length === 0) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#64748B';
      ctx.font = `500 ${fontSize}px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif`;
      ctx.fillText(
        'No elements placed',
        px + cellPadX,
        bodyY + rowH / 2 + 0.5
      );
    } else {
      for (let r = 0; r < panelRows.length; r++) {
        const row = panelRows[r];
        const midY = bodyY + r * rowH + rowH / 2 + 0.5;

        // Mark
        ctx.textAlign = 'left';
        ctx.fillStyle = '#0F172A';
        ctx.font = `600 ${fontSize}px "IBM Plex Mono", ui-monospace, SFMono-Regular, monospace`;
        drawFittedText(
          ctx,
          row.marksLabel,
          colMarkX + cellPadX,
          midY,
          markW - cellPadX * 2
        );

        // Type
        ctx.fillStyle = '#1E293B';
        ctx.font = `500 ${fontSize}px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif`;
        drawFittedText(
          ctx,
          row.typeLabel,
          colTypeX + cellPadX,
          midY,
          typeW - cellPadX * 2
        );

        // Size
        ctx.fillStyle = '#1E293B';
        ctx.font = `500 ${fontSize}px "IBM Plex Mono", ui-monospace, SFMono-Regular, monospace`;
        drawFittedText(
          ctx,
          row.sizeLabel,
          colSizeX + cellPadX,
          midY,
          sizeW - cellPadX * 2
        );

        // Per-element area (sq ft)
        ctx.textAlign = 'right';
        ctx.fillStyle = '#1E293B';
        ctx.font = `500 ${fontSize}px "IBM Plex Mono", ui-monospace, SFMono-Regular, monospace`;
        ctx.fillText(
          formatSqFt(row.areaEachSqFt),
          colAreaX + areaW - cellPadX,
          midY
        );

        // Qty
        ctx.textAlign = 'center';
        ctx.fillStyle = '#0F172A';
        ctx.font = `600 ${fontSize}px "IBM Plex Mono", ui-monospace, SFMono-Regular, monospace`;
        ctx.fillText(String(row.qty), colQtyX + qtyW / 2, midY);
      }
    }

    // Crisp outer schedule frame matching title block weight
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(px, py, panelW, panelH);
  }

  ctx.restore();
}

/**
 * Serializes a rendered sheet-space SVG element into a standalone HTMLImageElement
 * ready to be painted crisply onto the 2D sheet canvas.
 */
async function rasterizeSheetSvg(
  svgElement: SVGSVGElement,
  logicalSvgW: number,
  logicalSvgContentH: number,
  drawW: number,
  drawH: number
): Promise<HTMLImageElement> {
  const cloned = svgElement.cloneNode(true) as SVGSVGElement;
  cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  cloned.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  cloned.setAttribute('width', String(drawW));
  cloned.setAttribute('height', String(drawH));
  cloned.setAttribute('viewBox', `0 0 ${logicalSvgW} ${logicalSvgContentH}`);
  cloned.setAttribute('preserveAspectRatio', 'xMidYMid meet');

  cloned
    .querySelectorAll('[data-export-exclude="true"], [data-sheet-exclude="true"]')
    .forEach((node) => node.remove());

  const styleEl = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  styleEl.textContent = `
    text {
      font-variant-numeric: tabular-nums;
    }
  `;
  cloned.insertBefore(styleEl, cloned.firstChild);

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(cloned);
  const svgBlob = new Blob([svgString], {
    type: 'image/svg+xml;charset=utf-8',
  });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.decoding = 'async';
      image.onload = () => resolve(image);
      image.onerror = () =>
        reject(new Error('Could not render elevation SVG for sheet export.'));
      image.src = svgUrl;
    });
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

/**
 * Exports a landscape A4 or A3 presentation sheet PNG showing either BOTH options
 * side by side at the same architectural scale, or a single selected option (Option A
 * or Option B) drawn large across the full drawing area, complete with border frame,
 * optional element size labels & position dimensions, element schedule table(s),
 * and bottom-right title block.
 */
export async function exportPresentationSheetPng(
  svgs: {
    svgOptionA?: SVGSVGElement | null;
    svgOptionB?: SVGSVGElement | null;
  },
  optionA: SheetOptionInput,
  optionB: SheetOptionInput,
  options: SheetExportOptions,
  filename: string,
  branding: ProjectInfo
): Promise<void> {
  const isDual = options.optionSelection === 'both';
  const revisionRows = Math.min(3, Math.max(1, branding.revisions.length));
  const scheduleZoneH = titleBlockTotalHeightPx(revisionRows);

  let paper: PaperSpec;
  let outerX: number;
  let outerY: number;
  let outerW: number;
  let outerH: number;
  let innerX: number;
  let innerY: number;
  let innerW: number;
  let innerH: number;
  let titleBlockX: number;
  let titleBlockY: number;
  let scaleLabel: string;
  let dividerSpec: { x: number; topY: number; bottomY: number } | null = null;
  let renderedEntries: Array<{
    data: SheetOptionInput;
    col: OptionColumnLayout;
    img: HTMLImageElement;
  }>;

  if (isDual) {
    if (!svgs.svgOptionA || !svgs.svgOptionB) {
      throw new Error('Both Option A and Option B SVGs are required.');
    }
    const layout = computeDualSheetLayout(
      options.paperSize,
      optionA,
      optionB,
      revisionRows
    );
    paper = layout.paper;
    outerX = layout.outerX;
    outerY = layout.outerY;
    outerW = layout.outerW;
    outerH = layout.outerH;
    innerX = layout.innerX;
    innerY = layout.innerY;
    innerW = layout.innerW;
    innerH = layout.innerH;
    titleBlockX = layout.titleBlockX;
    titleBlockY = layout.titleBlockY;
    scaleLabel = layout.scaleLabel;
    dividerSpec = {
      x: layout.midDividerX,
      topY: layout.dividerTopY,
      bottomY: layout.dividerBottomY,
    };

    const [imgA, imgB] = await Promise.all([
      rasterizeSheetSvg(
        svgs.svgOptionA,
        layout.logicalSvgW,
        layout.logicalSvgContentH,
        layout.optionA.drawW,
        layout.optionA.drawH
      ),
      rasterizeSheetSvg(
        svgs.svgOptionB,
        layout.logicalSvgW,
        layout.logicalSvgContentH,
        layout.optionB.drawW,
        layout.optionB.drawH
      ),
    ]);

    renderedEntries = [
      { data: optionA, col: layout.optionA, img: imgA },
      { data: optionB, col: layout.optionB, img: imgB },
    ];
  } else {
    const selectedOption =
      options.optionSelection === 'option-a' ? optionA : optionB;
    const selectedSvg =
      options.optionSelection === 'option-a'
        ? svgs.svgOptionA
        : svgs.svgOptionB;
    if (!selectedSvg) {
      throw new Error('Selected option SVG is required for sheet export.');
    }

    const layout = computeSingleSheetLayout(
      options.paperSize,
      selectedOption,
      revisionRows
    );
    paper = layout.paper;
    outerX = layout.outerX;
    outerY = layout.outerY;
    outerW = layout.outerW;
    outerH = layout.outerH;
    innerX = layout.innerX;
    innerY = layout.innerY;
    innerW = layout.innerW;
    innerH = layout.innerH;
    titleBlockX = layout.titleBlockX;
    titleBlockY = layout.titleBlockY;
    scaleLabel = layout.scaleLabel;

    const img = await rasterizeSheetSvg(
      selectedSvg,
      layout.logicalSvgW,
      layout.logicalSvgContentH,
      layout.option.drawW,
      layout.option.drawH
    );

    renderedEntries = [{ data: selectedOption, col: layout.option, img }];
  }

  const canvas = document.createElement('canvas');
  canvas.width = paper.widthPx;
  canvas.height = paper.heightPx;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }

  // 1. Crisp white presentation paper background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, paper.widthPx, paper.heightPx);

  // 2. Architectural double-line outer sheet border frame
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(outerX, outerY, outerW, outerH);

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1;
  ctx.strokeRect(innerX, innerY, innerW, innerH);

  // Subtle vertical divider separating Option A (left) and Option B (right) in dual mode
  if (dividerSpec) {
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(dividerSpec.x, dividerSpec.topY);
    ctx.lineTo(dividerSpec.x, dividerSpec.bottomY);
    ctx.stroke();
  }

  // North arrow, top-right of the header band
  drawNorthArrow(
    ctx,
    innerX + innerW - 46,
    innerY + (options.paperSize === 'A3' ? 30 : 26),
    18
  );

  // 3. Render option elevation(s), optional headings/empty notes, optional position
  //    dimensions & size labels, and element schedule table(s)
  const zoneBottomY = innerY + innerH;
  const optionHeadingFontSize = options.paperSize === 'A3' ? 20 : 17;
  const emptyNoteFontSize = options.paperSize === 'A3' ? 13 : 11.5;

  for (const entry of renderedEntries) {
    const { data, col, img } = entry;

    if (isDual) {
      // 3a. Dual-mode option heading ('Option A' / 'Option B') centered above its elevation
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#0F172A';
      ctx.font = `700 ${optionHeadingFontSize}px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif`;
      ctx.fillText(col.label, col.headerCenterX, col.headerTitleY);

      // Subtle underline accent below heading
      const headingW = ctx.measureText(col.label).width;
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(col.headerCenterX - headingW / 2 - 12, col.headerTitleY + 12);
      ctx.lineTo(col.headerCenterX + headingW / 2 + 12, col.headerTitleY + 12);
      ctx.stroke();

      // If this option slot is empty, show 'No elements placed' cleanly under its label
      if (data.elements.length === 0) {
        ctx.fillStyle = '#64748B';
        ctx.font = `500 ${emptyNoteFontSize}px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif`;
        ctx.fillText(
          'No elements placed',
          col.headerCenterX,
          col.headerEmptyNoteY
        );
      }
      ctx.restore();
    } else if (data.elements.length === 0) {
      // Single-option empty elevation note centered near top of drawing area
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#64748B';
      ctx.font = `500 ${emptyNoteFontSize}px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif`;
      ctx.fillText(
        'No elements placed',
        col.headerCenterX,
        col.headerEmptyNoteY
      );
      ctx.restore();
    }

    // 3b. Draw elevation
    ctx.drawImage(img, col.drawX, col.drawY, col.drawW, col.drawH);

    // 3c. Optional per-element position dimensions & size labels
    if (options.showElementDimensions && data.elements.length > 0) {
      const elevationAvoidBoxes = computeOptionElevationAvoidBoxes(
        data.model,
        col
      );
      const posBoxes = drawElementPositionDimensions(
        ctx,
        data.elements,
        col,
        options.paperSize,
        elevationAvoidBoxes
      );
      drawElementDimensionLabels(
        ctx,
        data.elements,
        col,
        options.paperSize,
        elevationAvoidBoxes,
        posBoxes.labelBoxes,
        posBoxes.lineBoxes
      );
    }

    // 3d. Element Schedule table (Mark, Type, Size, Area each in sq ft, Qty)
    const boqSummary = buildBoqSummary(data.elements);
    const scheduleLayout = computeOptionScheduleTableLayout(
      boqSummary.rows.length,
      col,
      zoneBottomY,
      options.paperSize,
      !isDual,
      scheduleZoneH
    );
    drawElementScheduleTable(
      ctx,
      boqSummary.rows,
      scheduleLayout,
      boqSummary.totalAreaSqFt
    );
  }

  // 4. Revision table directly above the title block (Rev 0 first)
  drawRevisionTable(ctx, branding, titleBlockX, titleBlockY, TITLE_BLOCK_WIDTH_PX);

  // 5. Bottom-right architectural title block:
  //    Zeeshan Ahmed wordmark band | Project | Client | Drawing Title + Scale + Date | Drawn by + Checked by + Rev
  const tbX = titleBlockX;
  const tbY = titleBlockY;
  const tbW = TITLE_BLOCK_WIDTH_PX;
  const tbH = TITLE_BLOCK_HEIGHT_PX;

  const companyBandH = 30;
  const row1H = 66;
  const row2H = 62;
  const row3H = 68;
  const row4H = 44;
  const scaleColW = 136;
  const dateColW = 184;
  const titleColW = tbW - scaleColW - dateColW; // 300px
  const cellPadX = 18;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(tbX, tbY, tbW, tbH);

  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2;
  ctx.strokeRect(tbX, tbY, tbW, tbH);

  const r1Y = tbY + companyBandH;
  const r2Y = r1Y + row1H;
  const r3Y = r2Y + row2H;
  const r4Y = r3Y + row3H;
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(tbX, r1Y);
  ctx.lineTo(tbX + tbW, r1Y);
  ctx.moveTo(tbX, r2Y);
  ctx.lineTo(tbX + tbW, r2Y);
  ctx.moveTo(tbX, r3Y);
  ctx.lineTo(tbX + tbW, r3Y);
  ctx.moveTo(tbX, r4Y);
  ctx.lineTo(tbX + tbW, r4Y);
  ctx.moveTo(tbX + titleColW, r3Y);
  ctx.lineTo(tbX + titleColW, tbY + tbH);
  ctx.moveTo(tbX + titleColW + scaleColW, r3Y);
  ctx.lineTo(tbX + titleColW + scaleColW, tbY + tbH);
  ctx.stroke();

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  // Credit band: by Zeeshan Ahmed — bold, larger, the only branding.
  ctx.fillStyle = '#0F172A';
  ctx.font =
    '800 21px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('by Zeeshan Ahmed', tbX + cellPadX, tbY + 23);

  // Row 1: Project Name
  ctx.fillStyle = '#64748B';
  ctx.font =
    '600 11px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('PROJECT', tbX + cellPadX, r1Y + 21);

  ctx.fillStyle = '#0F172A';
  ctx.font =
    '700 20px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  drawFittedText(
    ctx,
    options.projectName,
    tbX + cellPadX,
    r1Y + 49,
    tbW - cellPadX * 2
  );

  // Row 2: Client Name
  ctx.fillStyle = '#64748B';
  ctx.font =
    '600 11px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('CLIENT', tbX + cellPadX, r2Y + 20);

  ctx.fillStyle = '#1E293B';
  ctx.font =
    '500 16px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  drawFittedText(
    ctx,
    options.clientName,
    tbX + cellPadX,
    r2Y + 46,
    tbW - cellPadX * 2
  );

  // Row 3 Left: Drawing Title
  ctx.fillStyle = '#64748B';
  ctx.font =
    '600 11px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('DRAWING TITLE', tbX + cellPadX, r3Y + 21);

  ctx.fillStyle = '#0F172A';
  ctx.font =
    '600 16px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  drawFittedText(
    ctx,
    options.drawingTitle.trim() || 'Front Elevation',
    tbX + cellPadX,
    r3Y + 48,
    titleColW - cellPadX * 2
  );

  // Row 3 Middle: Single Shared 1:N Scale (next to Date)
  const scaleX = tbX + titleColW;
  ctx.fillStyle = '#64748B';
  ctx.font =
    '600 11px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('SCALE', scaleX + cellPadX, r3Y + 21);

  ctx.fillStyle = '#0F172A';
  ctx.font =
    '600 15px "IBM Plex Mono", ui-monospace, SFMono-Regular, monospace';
  drawFittedText(
    ctx,
    scaleLabel,
    scaleX + cellPadX,
    r3Y + 48,
    scaleColW - cellPadX * 2
  );

  // Row 3 Right: Date (from Project Info, not just today)
  const dateX = tbX + titleColW + scaleColW;
  ctx.fillStyle = '#64748B';
  ctx.font =
    '600 11px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('DATE', dateX + cellPadX, r3Y + 21);

  ctx.fillStyle = '#0F172A';
  ctx.font =
    '500 15px "IBM Plex Mono", ui-monospace, SFMono-Regular, monospace';
  drawFittedText(
    ctx,
    formatProjectDate(branding.date),
    dateX + cellPadX,
    r3Y + 48,
    dateColW - cellPadX * 2
  );

  // Row 4 Left: Drawn by
  ctx.fillStyle = '#64748B';
  ctx.font =
    '600 10px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('DRAWN BY', tbX + cellPadX, r4Y + 16);

  ctx.fillStyle = '#0F172A';
  ctx.font =
    '800 16px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  drawFittedText(
    ctx,
    branding.drawnBy || 'Zeeshan Ahmed',
    tbX + cellPadX,
    r4Y + 36,
    titleColW - cellPadX * 2
  );

  // Row 4 Middle: Checked by
  ctx.fillStyle = '#64748B';
  ctx.font =
    '600 10px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('CHECKED BY', scaleX + cellPadX, r4Y + 16);

  ctx.fillStyle = '#0F172A';
  ctx.font =
    '500 13px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  drawFittedText(
    ctx,
    branding.checkedBy || '—',
    scaleX + cellPadX,
    r4Y + 36,
    scaleColW - cellPadX * 2
  );

  // Row 4 Right: Current revision
  ctx.fillStyle = '#64748B';
  ctx.font =
    '600 10px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText('REV', dateX + cellPadX, r4Y + 16);

  ctx.fillStyle = '#0F172A';
  ctx.font =
    '600 13px "IBM Plex Mono", ui-monospace, SFMono-Regular, monospace';
  drawFittedText(
    ctx,
    `Rev ${branding.revisions[branding.revisions.length - 1]?.rev ?? '0'}`,
    dateX + cellPadX,
    r4Y + 36,
    dateColW - cellPadX * 2
  );

  // Re-stroke outer border crisp over any edge anti-aliasing
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(outerX, outerY, outerW, outerH);

  // Encode and trigger PNG download
  const pngBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Could not encode presentation sheet PNG.'));
      }
    }, 'image/png');
  });

  const pngUrl = URL.createObjectURL(pngBlob);
  try {
    const link = document.createElement('a');
    link.href = pngUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
  }
}
