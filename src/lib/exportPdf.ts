import { encodeQr } from './archQr';
import { ELEMENT_MARK_PREFIX, buildBoqSummary, formatSqFt } from './boq';
import { PricedBoq, buildPricedBoq } from './boqRates';
import {
  ElevationModel,
  formatFeetToFeetInches,
  formatInches,
} from './elevation';
import { getElementSchema } from './elementSchema';
import { FacadeElement, FacadeSide } from './elements';
import {
  EstimateRate,
  EstimateSummary,
  buildEstimate,
  loadEstimateRates,
} from './estimate';
import { ProjectInfo, formatProjectDate } from './projectInfo';

/**
 * Vector PDF sheets + client pack (Stage 11) — own PDF writer, no
 * library, no CDN, free. Every page is real PDF vector operators
 * (rects / lines / beziers / text): there is NO raster image XObject
 * anywhere, so sheets stay sharp at any zoom and print size.
 *
 * Order is always VIEWS FIRST, DATA AFTER, NO REPEAT:
 *   sheet PDF  = one view page per elevation side that has elements
 *                (front always), then BOQ schedule pages, then the
 *                estimate page. Each element is drawn once per view
 *                and each BOQ/estimate row appears exactly once
 *                (table headers repeat only as headers on new pages).
 *   client pack = presentation view page (with WhatsApp QR + tappable
 *                wa.me link annotation), then estimate, then priced
 *                BOQ pages.
 * Elevations are drawn from the shared element schema
 * (getElementSchema: bounds, silhouette, colour), the same source the
 * DXF export classifies from — not from a screenshot.
 */

export interface PdfViewSide {
  side: FacadeSide;
  label: string;
  model: ElevationModel;
  elements: readonly FacadeElement[];
  floorColors?: Record<number, string>;
}

export interface PdfPackInput {
  title: string;
  optionId: string;
  projectInfo: ProjectInfo;
  views: PdfViewSide[];
  /** All elements across sides (BOQ / estimate / marks source). */
  elements: readonly FacadeElement[];
  categoryRates?: readonly EstimateRate[];
  whatsappUrl?: string;
  whatsappText?: string;
}

/* ---------------- low-level PDF ---------------- */
const PAGE_W = 595.28; // A4 portrait pt
const PAGE_H = 841.89;
const MARGIN = 36;

const f2 = (n: number) => Number(n.toFixed(2)).toString();

/** Helvetica (WinAnsi) safe text: Rs. for the rupee sign, plain ASCII. */
export function pdfSafeText(s: string): string {
  return s
    .replace(/₹/g, 'Rs. ')
    .replace(/×/g, 'x')
    .replace(/[·•]/g, '-')
    .replace(/[—–]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const escPdf = (s: string) =>
  pdfSafeText(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

function hexRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!m) return [0.9, 0.9, 0.9];
  const v = parseInt(m[1], 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}

class PdfPage {
  ops: string[] = [];
  links: { rect: [number, number, number, number]; uri: string }[] = [];
  /** y is measured from the TOP of the page in all helpers. */
  private Y(yTop: number) {
    return PAGE_H - yTop;
  }
  fill(hex: string) {
    const [r, g, b] = hexRgb(hex);
    this.ops.push(`${f2(r)} ${f2(g)} ${f2(b)} rg`);
  }
  stroke(hex: string, width = 0.7) {
    const [r, g, b] = hexRgb(hex);
    this.ops.push(`${f2(r)} ${f2(g)} ${f2(b)} RG ${f2(width)} w`);
  }
  rect(x: number, yTop: number, w: number, h: number, mode: 'f' | 'S' | 'B' = 'B') {
    this.ops.push(`${f2(x)} ${f2(this.Y(yTop + h))} ${f2(w)} ${f2(h)} re ${mode}`);
  }
  line(x1: number, y1: number, x2: number, y2: number) {
    this.ops.push(
      `${f2(x1)} ${f2(this.Y(y1))} m ${f2(x2)} ${f2(this.Y(y2))} l S`
    );
  }
  circle(cx: number, cyTop: number, rx: number, ry: number, mode: 'f' | 'S' | 'B' = 'B') {
    const k = 0.5523;
    const cy = this.Y(cyTop);
    this.ops.push(
      [
        `${f2(cx + rx)} ${f2(cy)} m`,
        `${f2(cx + rx)} ${f2(cy + k * ry)} ${f2(cx + k * rx)} ${f2(cy + ry)} ${f2(cx)} ${f2(cy + ry)} c`,
        `${f2(cx - k * rx)} ${f2(cy + ry)} ${f2(cx - rx)} ${f2(cy + k * ry)} ${f2(cx - rx)} ${f2(cy)} c`,
        `${f2(cx - rx)} ${f2(cy - k * ry)} ${f2(cx - k * rx)} ${f2(cy - ry)} ${f2(cx)} ${f2(cy - ry)} c`,
        `${f2(cx + k * rx)} ${f2(cy - ry)} ${f2(cx + rx)} ${f2(cy - k * ry)} ${f2(cx + rx)} ${f2(cy)} c`,
        mode === 'B' ? 'B' : mode,
      ].join('\n')
    );
  }
  path(points: [number, number][], mode: 'f' | 'S' | 'B' = 'B') {
    if (points.length < 2) return;
    const [first, ...rest] = points;
    this.ops.push(
      `${f2(first[0])} ${f2(this.Y(first[1]))} m ` +
        rest.map(([x, y]) => `${f2(x)} ${f2(this.Y(y))} l`).join(' ') +
        ` h ${mode}`
    );
  }
  text(
    x: number,
    yTop: number,
    s: string,
    size = 9,
    bold = false,
    hex = '#111827',
    align: 'left' | 'center' | 'right' = 'left'
  ) {
    const clean = pdfSafeText(s);
    if (!clean) return;
    const w = textWidth(clean, size, bold);
    const tx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    this.fill(hex);
    this.ops.push(
      `BT /${bold ? 'F2' : 'F1'} ${f2(size)} Tf ${f2(tx)} ${f2(this.Y(yTop))} Td (${escPdf(clean)}) Tj ET`
    );
  }
  link(x: number, yTop: number, w: number, h: number, uri: string) {
    this.links.push({
      rect: [x, this.Y(yTop + h), x + w, this.Y(yTop)],
      uri,
    });
  }
}

/** Approx Helvetica advance width (pt) — enough for align/truncate. */
export function textWidth(s: string, size: number, bold = false): number {
  let units = 0;
  for (const ch of s) {
    if ('ilj.,:;|! '.includes(ch)) units += 0.28;
    else if ('mwMW'.includes(ch)) units += 0.86;
    else if (ch >= 'A' && ch <= 'Z') units += 0.68;
    else if (ch >= '0' && ch <= '9') units += 0.556;
    else units += 0.52;
  }
  return units * size * (bold ? 1.04 : 1);
}

function truncate(s: string, size: number, maxW: number, bold = false): string {
  const clean = pdfSafeText(s);
  if (textWidth(clean, size, bold) <= maxW) return clean;
  let out = clean;
  while (out.length > 1 && textWidth(`${out}...`, size, bold) > maxW) {
    out = out.slice(0, -1);
  }
  return `${out}...`;
}

const inr = (n: number) =>
  `Rs. ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(n)}`;

function assemblePdf(pages: PdfPage[], title: string): Uint8Array {
  const objects: string[] = [];
  const add = (body: string) => {
    objects.push(body);
    return objects.length; // 1-based object number
  };
  // 1 catalog, 2 pages, 3 font F1, 4 font F2 — page objects follow.
  add(''); add('');
  const font1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const font2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const pageNums: number[] = [];
  for (const page of pages) {
    const stream = page.ops.join('\n');
    const contentNum = add(
      `<< /Length ${new TextEncoder().encode(stream).length} >>\nstream\n${stream}\nendstream`
    );
    const annots = page.links.length
      ? ` /Annots [${page.links
          .map(
            (l) =>
              `<< /Type /Annot /Subtype /Link /Rect [${l.rect.map(f2).join(' ')}] /Border [0 0 0] /A << /S /URI /URI (${escPdf(l.uri)}) >> >>`
          )
          .join(' ')}]`
      : '';
    pageNums.push(
      add(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f2(PAGE_W)} ${f2(PAGE_H)}] ` +
          `/Resources << /Font << /F1 ${font1} 0 R /F2 ${font2} 0 R >> >> ` +
          `/Contents ${contentNum} 0 R${annots} >>`
      )
    );
  }
  const infoNum = add(
    `<< /Title (${escPdf(title)}) /Creator (Facade Studio - by Zeeshan Ahmed) /Producer (Facade Studio vector PDF) >>`
  );
  objects[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[1] =
    `<< /Type /Pages /Kids [${pageNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageNums.length} >>`;

  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(new TextEncoder().encode(out).length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefAt = new TextEncoder().encode(out).length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    out += `${String(off).padStart(10, '0')} 00000 n \n`;
  }
  out +=
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${infoNum} 0 R >>\n` +
    `startxref\n${xrefAt}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

/* ---------------- shared drawing ---------------- */
function headerFooter(
  page: PdfPage,
  input: PdfPackInput,
  pageLabel: string,
  pageNo: number,
  pageTotal: number,
  model?: ElevationModel
) {
  const info = input.projectInfo;
  page.text(MARGIN, MARGIN + 4, 'by Zeeshan Ahmed', 11, true, '#1D4ED8');
  page.text(
    MARGIN,
    MARGIN + 22,
    truncate(`${input.title} - ${pageLabel} - Option ${input.optionId}`, 13, 380, true),
    13,
    true
  );
  const sub = [
    info.clientName ? `Client: ${info.clientName}` : '',
    info.projectAddress,
    model ? model.buildingCode : '',
    formatProjectDate(info.date),
  ]
    .filter(Boolean)
    .join('  |  ');
  page.text(MARGIN, MARGIN + 36, truncate(sub, 8.5, 400), 8.5, false, '#64748B');
  if (model) {
    page.text(PAGE_W - MARGIN, MARGIN + 16,
      `Plot width: ${formatFeetToFeetInches(model.plotWidthFeet)}`, 8.5, false, '#334155', 'right');
    page.text(PAGE_W - MARGIN, MARGIN + 29,
      `Total height: ${formatInches(model.totalHeightInches)}`, 8.5, false, '#334155', 'right');
  }
  page.stroke('#111827', 1.4);
  page.line(MARGIN, MARGIN + 46, PAGE_W - MARGIN, MARGIN + 46);
  page.stroke('#E2E8F0', 0.7);
  page.line(MARGIN, PAGE_H - MARGIN - 16, PAGE_W - MARGIN, PAGE_H - MARGIN - 16);
  page.text(MARGIN, PAGE_H - MARGIN - 4,
    'Facade Studio - by Zeeshan Ahmed - indicative, confirm on site before work begins',
    7.5, false, '#64748B');
  page.text(PAGE_W - MARGIN, PAGE_H - MARGIN - 4,
    `Page ${pageNo} of ${pageTotal}`, 7.5, false, '#64748B', 'right');
}

/** Element id -> BOQ mark (W1, D1...), same ordering as buildBoqSummary. */
export function elementMarks(
  elements: readonly FacadeElement[]
): Map<string, string> {
  const seenShared = new Set<string>();
  const counted = elements.filter((el) => {
    if (!el.sharedCornerId) return true;
    if (seenShared.has(el.sharedCornerId)) return false;
    seenShared.add(el.sharedCornerId);
    return true;
  });
  const ordered = [...counted].sort((a, b) => {
    const dy = Math.round(a.yInches) - Math.round(b.yInches);
    if (dy !== 0) return dy;
    const dx = Math.round(a.xInches) - Math.round(b.xInches);
    if (dx !== 0) return dx;
    return a.id.localeCompare(b.id);
  });
  const counters = new Map<string, number>();
  const marks = new Map<string, string>();
  for (const el of ordered) {
    const n = (counters.get(el.kind) ?? 0) + 1;
    counters.set(el.kind, n);
    marks.set(el.id, `${ELEMENT_MARK_PREFIX[el.kind]}${n}`);
  }
  return marks;
}

/**
 * Vector elevation from the element schema, fitted into the box.
 * Returns the box actually used (for captions / QR placement).
 */
function drawElevation(
  page: PdfPage,
  view: PdfViewSide,
  marks: Map<string, string>,
  box: { x: number; y: number; w: number; h: number }
) {
  const { model } = view;
  const plotW = model.plotWidthInches;
  const totalH = Math.max(model.totalHeightInches, 1);
  const scale = Math.min(box.w / (plotW + 72), box.h / (totalH + 36));
  const drawW = plotW * scale;
  const drawH = totalH * scale;
  const ox = box.x + (box.w - drawW) / 2;
  const groundY = box.y + (box.h + drawH) / 2;
  const X = (inches: number) => ox + inches * scale;
  const Y = (inches: number) => groundY - inches * scale; // top-origin pt

  // Floors + slabs + plinth + parapet (wall mass).
  for (const floor of model.floors) {
    const color = view.floorColors?.[floor.index] ?? '#F8FAFC';
    page.fill(color);
    page.stroke('#334155', 0.8);
    page.rect(
      X(floor.leftInches),
      Y(floor.ceilingLevelInches),
      floor.widthInches * scale,
      floor.clearHeightInches * scale,
      'B'
    );
    page.fill('#CBD5E1');
    page.rect(X(0), Y(floor.slabTopInches), drawW, floor.slabThicknessInches * scale, 'B');
    page.text(X(6), Y(floor.floorLevelInches) - 4, floor.name.toUpperCase(), 6.5, false, '#94A3B8');
  }
  page.fill('#E2E8F0');
  page.stroke('#334155', 0.8);
  page.rect(X(0), Y(model.plinthTopInches), drawW, model.plinthTopInches * scale, 'B');
  if (model.parapetHeightInches > 0) {
    page.fill('#F1F5F9');
    page.rect(
      X(0),
      Y(model.parapetTopInches),
      drawW,
      model.parapetHeightInches * scale,
      'B'
    );
  }

  // Elements once each, bottom-to-top, from the schema.
  const ordered = [...view.elements].sort(
    (a, b) => a.yInches - b.yInches || a.xInches - b.xInches
  );
  for (const el of ordered) {
    const schema = getElementSchema(el);
    const b = schema.bounds;
    const x = X(b.xInches);
    const y = Y(b.topInches);
    const w = Math.max(1, b.widthInches * scale);
    const h = Math.max(1, b.heightInches * scale);
    page.fill(schema.color);
    page.stroke('#1E293B', 0.6);
    switch (schema.silhouette) {
      case 'circle':
        page.circle(x + w / 2, y + h / 2, w / 2, h / 2, 'B');
        break;
      case 'triangle':
        page.path([[x, y + h], [x + w, y + h], [x + w / 2, y]], 'B');
        break;
      case 'arch': {
        const r = Math.min(w / 2, h);
        const k = 0.5523;
        // Semicircle top (beziers) + straight jambs, one closed path.
        page.ops.push(
          [
            `${f2(x)} ${f2(PAGE_H - (y + h))} m`,
            `${f2(x)} ${f2(PAGE_H - (y + r))} l`,
            `${f2(x)} ${f2(PAGE_H - (y + r - k * r))} ${f2(x + w / 2 - k * (w / 2))} ${f2(PAGE_H - y)} ${f2(x + w / 2)} ${f2(PAGE_H - y)} c`,
            `${f2(x + w / 2 + k * (w / 2))} ${f2(PAGE_H - y)} ${f2(x + w)} ${f2(PAGE_H - (y + r - k * r))} ${f2(x + w)} ${f2(PAGE_H - (y + r))} c`,
            `${f2(x + w)} ${f2(PAGE_H - (y + h))} l h B`,
          ].join('\n')
        );
        page.stroke('#1E293B', 0.45);
        page.line(x + w / 2, y + r * 0.4, x + w / 2, y + h);
        break;
      }
      case 'organic':
        page.circle(x + w / 2, y + h / 2, w / 2, h / 2, 'B');
        page.stroke('#166534', 0.5);
        page.line(x + w / 2, y + h, x + w / 2, y + h * 0.55);
        break;
      case 'open': {
        page.rect(x, y, w, h, 'S');
        const bars = Math.max(1, Math.min(24, Math.round(b.widthInches / 6) - 1));
        page.stroke('#1E293B', 0.45);
        for (let i = 1; i <= bars; i++) {
          page.line(x + (w * i) / (bars + 1), y, x + (w * i) / (bars + 1), y + h);
        }
        page.line(x, y + h * 0.08, x + w, y + h * 0.08);
        break;
      }
      default: {
        page.rect(x, y, w, h, 'B');
        const divisions = schema.divisions ?? 0;
        const cat = schema.category;
        page.stroke('#1E293B', 0.45);
        if (cat === 'windows' || cat === 'doors') {
          // Frame inset + glazing divisions + transom/sill lines.
          const inset = Math.min(4, w * 0.06, h * 0.06);
          if (w > 12 && h > 12) page.rect(x + inset, y + inset, w - inset * 2, h - inset * 2, 'S');
          const panes = Math.max(divisions, cat === 'windows' ? 2 : 2);
          for (let i = 1; i < panes; i++) {
            page.line(x + (w * i) / panes, y, x + (w * i) / panes, y + h);
          }
          if (cat === 'windows') page.line(x, y + h * 0.22, x + w, y + h * 0.22);
          page.line(x - 2, y + h, x + w + 2, y + h); // sill
          if (schema.kind === 'curtain-interior') {
            page.stroke('#FFFFFF', 0.6);
            for (let i = 1; i < 6; i++) {
              page.line(x + (w * i) / 6, y + 2, x + (w * i) / 6, y + h - 2);
            }
          }
        } else if (cat === 'balconies') {
          // Railing bars over the lower half + slab edge.
          const bars = Math.max(2, Math.min(28, Math.round(b.widthInches / 5)));
          for (let i = 1; i < bars; i++) {
            page.line(x + (w * i) / bars, y + h * 0.45, x + (w * i) / bars, y + h);
          }
          page.line(x, y + h * 0.45, x + w, y + h * 0.45);
          page.line(x - 2, y + h, x + w + 2, y + h);
        } else if (cat === 'cladding-panels') {
          // Stone/panel course lines every ~12 inches.
          const courses = Math.max(1, Math.min(20, Math.round(b.heightInches / 12)));
          page.stroke('#000000', 0.35);
          for (let i = 1; i < courses; i++) {
            page.line(x, y + (h * i) / courses, x + w, y + (h * i) / courses);
          }
          const joints = Math.max(1, Math.min(12, Math.round(b.widthInches / 24)));
          for (let i = 1; i < joints; i++) {
            page.line(x + (w * i) / joints, y, x + (w * i) / joints, y + h);
          }
        } else if (cat === 'gates-compound' && /gate|shutter/.test(schema.kind)) {
          const bars = Math.max(2, Math.min(28, Math.round(b.widthInches / 5)));
          for (let i = 1; i < bars; i++) {
            page.line(x + (w * i) / bars, y, x + (w * i) / bars, y + h);
          }
          page.line(x, y + h * 0.12, x + w, y + h * 0.12);
        } else if (divisions > 1 && w > 14) {
          for (let i = 1; i < divisions; i++) {
            page.line(x + (w * i) / divisions, y, x + (w * i) / divisions, y + h);
          }
        }
      }
    }
    const mark = marks.get(el.id);
    if (mark && w > 16 && h > 10) {
      const [mr, mg, mb] = hexRgb(schema.color);
      const dark = 0.299 * mr + 0.587 * mg + 0.114 * mb < 0.45;
      page.text(x + w / 2, y + h / 2 + 2.2, mark, 6, true,
        dark ? '#FFFFFF' : '#0F172A', 'center');
    }
  }

  // Ground + dimensions.
  page.stroke('#111827', 1.2);
  page.line(X(-30), groundY, X(plotW + 30), groundY);
  page.stroke('#64748B', 0.5);
  for (let gx = -24; gx <= plotW + 24; gx += 12) {
    page.line(X(gx), groundY, X(gx - 5), groundY + 6);
  }
  page.stroke('#475569', 0.6);
  const dimY = groundY + 20;
  page.line(X(0), dimY, X(plotW), dimY);
  page.line(X(0), dimY - 4, X(0), dimY + 4);
  page.line(X(plotW), dimY - 4, X(plotW), dimY + 4);
  page.text(X(plotW / 2), dimY + 12,
    `${formatFeetToFeetInches(model.plotWidthFeet)} PLOT WIDTH`, 7.5, true, '#334155', 'center');
  const dimX = X(plotW) + 18;
  page.line(dimX, groundY, dimX, Y(model.parapetTopInches));
  page.line(dimX - 4, groundY, dimX + 4, groundY);
  page.line(dimX - 4, Y(model.parapetTopInches), dimX + 4, Y(model.parapetTopInches));
  page.text(dimX + 5, (groundY + Y(model.parapetTopInches)) / 2,
    formatInches(model.totalHeightInches), 7.5, true, '#334155');
  return { groundY, drawW, drawH };
}

interface Column {
  label: string;
  x: number;
  w: number;
  align?: 'left' | 'right' | 'center';
}

/** One table page; rows are sliced by the caller so none repeat. */
function drawTablePage(
  page: PdfPage,
  columns: Column[],
  rows: string[][],
  footerRow: string[] | null
) {
  let y = MARGIN + 72;
  page.fill('#F1F5F9');
  page.rect(MARGIN, y - 12, PAGE_W - MARGIN * 2, 18, 'f');
  for (const col of columns) {
    page.text(
      col.align === 'right' ? col.x + col.w : col.x,
      y,
      col.label,
      8,
      true,
      '#475569',
      col.align === 'right' ? 'right' : 'left'
    );
  }
  y += 12;
  page.stroke('#CBD5E1', 0.7);
  page.line(MARGIN, y, PAGE_W - MARGIN, y);
  for (const row of rows) {
    y += 15;
    row.forEach((cell, i) => {
      const col = columns[i];
      page.text(
        col.align === 'right' ? col.x + col.w : col.x,
        y,
        truncate(cell, 8.5, col.w - 4),
        8.5,
        i === 0,
        '#111827',
        col.align === 'right' ? 'right' : 'left'
      );
    });
    page.stroke('#F1F5F9', 0.5);
    page.line(MARGIN, y + 4, PAGE_W - MARGIN, y + 4);
  }
  if (footerRow) {
    y += 20;
    page.stroke('#111827', 1);
    page.line(MARGIN, y - 12, PAGE_W - MARGIN, y - 12);
    footerRow.forEach((cell, i) => {
      const col = columns[i];
      if (!cell) return;
      page.text(
        col.align === 'right' ? col.x + col.w : col.x,
        y,
        truncate(cell, 9, col.w + 60, true),
        9,
        true,
        '#111827',
        col.align === 'right' ? 'right' : 'left'
      );
    });
  }
}

const ROWS_PER_PAGE = 38;

function boqColumns(): Column[] {
  return [
    { label: 'Mark', x: MARGIN, w: 62 },
    { label: 'Item', x: MARGIN + 66, w: 150 },
    { label: 'Size', x: MARGIN + 220, w: 74 },
    { label: 'Qty', x: MARGIN + 298, w: 34, align: 'right' },
    { label: 'Unit', x: MARGIN + 336, w: 36 },
    { label: 'Rate', x: MARGIN + 376, w: 62, align: 'right' },
    { label: 'Amount', x: MARGIN + 442, w: 81, align: 'right' },
  ];
}

function boqPages(boq: PricedBoq): ((p: PdfPage, n: number, t: number, input: PdfPackInput) => void)[] {
  const rowCells = boq.rows.map((r) => [
    r.marksLabel,
    `${r.typeLabel} - ${r.finishLabel}`,
    r.sizeLabel,
    r.basis === 'area' ? r.billQty.toFixed(1) : String(r.qty),
    r.unit,
    inr(r.rate),
    inr(r.amount),
  ]);
  const chunks: string[][][] = [];
  for (let i = 0; i < Math.max(1, rowCells.length); i += ROWS_PER_PAGE) {
    chunks.push(rowCells.slice(i, i + ROWS_PER_PAGE));
  }
  return chunks.map((chunk, idx) => (page, n, t, input) => {
    headerFooter(page, input,
      `Bill of Quantities${chunks.length > 1 ? ` (${idx + 1}/${chunks.length})` : ''}`, n, t);
    if (chunk.length === 0) {
      page.text(MARGIN, MARGIN + 90, 'No elements placed yet.', 10, false, '#64748B');
      return;
    }
    drawTablePage(
      page,
      boqColumns(),
      chunk,
      idx === chunks.length - 1
        ? [
            `Total - ${boq.totalQty} elements`,
            '',
            `${formatSqFt(boq.totalAreaSqFt)} sq ft`,
            '',
            '',
            '',
            inr(boq.grandTotal),
          ]
        : null
    );
    page.text(MARGIN, PAGE_H - MARGIN - 30,
      'Rates are editable in Facade Studio (BOQ / Client Pack) - Akil rate table. Indicative only.',
      7.5, false, '#64748B');
  });
}

function estimatePage(estimate: EstimateSummary) {
  return (page: PdfPage, n: number, t: number, input: PdfPackInput) => {
    headerFooter(page, input, 'Estimate', n, t);
    if (estimate.lines.length === 0) {
      page.text(MARGIN, MARGIN + 90, 'No elements placed yet.', 10, false, '#64748B');
      return;
    }
    const columns: Column[] = [
      { label: 'Category', x: MARGIN, w: 120 },
      { label: 'Items', x: MARGIN + 124, w: 190 },
      { label: 'Qty', x: MARGIN + 318, w: 62, align: 'right' },
      { label: 'Rate', x: MARGIN + 384, w: 66, align: 'right' },
      { label: 'Amount', x: MARGIN + 454, w: 69, align: 'right' },
    ];
    drawTablePage(
      page,
      columns,
      estimate.lines.map((l) => [
        l.label,
        l.kinds.join(', '),
        l.basis === 'area' ? `${l.billQty.toFixed(1)} sq ft` : `${l.qty} nos`,
        `${inr(l.rate)}${l.basis === 'area' ? '/sq ft' : '/unit'}`,
        inr(l.lineTotal),
      ]),
      ['Grand total (indicative)', '', '', '', inr(estimate.grandTotal)]
    );
  };
}

type PageBuilder = (p: PdfPage, n: number, t: number, input: PdfPackInput) => void;

function buildPdf(input: PdfPackInput, builders: PageBuilder[]): Uint8Array {
  const pages = builders.map((build, i) => {
    const page = new PdfPage();
    build(page, i + 1, builders.length, input);
    return page;
  });
  return assemblePdf(pages, input.title);
}

function viewBuilders(input: PdfPackInput, marks: Map<string, string>): PageBuilder[] {
  const views = input.views.filter(
    (v, i) => v.elements.length > 0 || i === 0
  );
  return views.map((view) => (page, n, t, inp) => {
    headerFooter(page, inp, view.label, n, t, view.model);
    drawElevation(page, view, marks, {
      x: MARGIN,
      y: MARGIN + 60,
      w: PAGE_W - MARGIN * 2,
      h: PAGE_H - MARGIN * 2 - 110,
    });
    page.text(MARGIN, PAGE_H - MARGIN - 30,
      `${view.label} - ${view.model.buildingCode} - vector sheet from element schema (marks match BOQ)`,
      7.5, false, '#64748B');
  });
}

/**
 * Sheet PDF: view pages first (one per side with elements), then the
 * priced BOQ schedule, then the estimate. Nothing repeats.
 */
export function buildSheetPdf(input: PdfPackInput): Uint8Array {
  const rates = input.categoryRates ?? loadEstimateRates();
  const boq = buildPricedBoq(input.elements, rates);
  const estimate = buildEstimate(input.elements, rates);
  const marks = elementMarks(input.elements);
  return buildPdf(input, [
    ...viewBuilders(input, marks),
    ...boqPages(boq),
    estimatePage(estimate),
  ]);
}

/**
 * Client pack PDF: presentation view + summary + WhatsApp QR/link,
 * then estimate, then priced BOQ. Views first, data after.
 */
export function buildClientPackPdf(input: PdfPackInput): Uint8Array {
  const rates = input.categoryRates ?? loadEstimateRates();
  const boq = buildPricedBoq(input.elements, rates);
  const estimate = buildEstimate(input.elements, rates);
  const marks = elementMarks(input.elements);
  const view = input.views[0];
  const summary = buildBoqSummary(input.elements);

  const presentation: PageBuilder = (page, n, t, inp) => {
    headerFooter(page, inp, 'Presentation', n, t, view?.model);
    if (view) {
      drawElevation(page, view, marks, {
        x: MARGIN,
        y: MARGIN + 58,
        w: PAGE_W - MARGIN * 2,
        h: 430,
      });
    }
    const y = MARGIN + 512;
    const boxes: [string, string][] = [
      [String(summary.totalQty), 'Design elements'],
      [`${formatSqFt(summary.totalAreaSqFt)} sq ft`, 'Element area'],
      [inr(estimate.grandTotal), 'Indicative estimate'],
    ];
    const bw = (PAGE_W - MARGIN * 2 - 16) / 3;
    boxes.forEach(([value, label], i) => {
      const x = MARGIN + i * (bw + 8);
      page.fill('#F8FAFC');
      page.stroke('#E2E8F0', 0.8);
      page.rect(x, y, bw, 46, 'B');
      page.text(x + bw / 2, y + 20, value, 12, true, '#111827', 'center');
      page.text(x + bw / 2, y + 36, label, 8, false, '#64748B', 'center');
    });

    // WhatsApp QR (own encoder, vector rects) + tappable link.
    const waUrl = inp.whatsappUrl ?? '';
    const qr = waUrl ? encodeQr(waUrl) : null;
    const qy = y + 62;
    if (qr) {
      const quiet = 2;
      const module = 2.1;
      const qrSize = (qr.size + quiet * 2) * module;
      const qx = MARGIN;
      page.fill('#FFFFFF');
      page.stroke('#E2E8F0', 0.8);
      page.rect(qx, qy, qrSize, qrSize, 'B');
      page.fill('#111827');
      qr.modules.forEach((row, ry) => {
        row.forEach((dark, rx) => {
          if (dark) {
            page.rect(
              qx + (rx + quiet) * module,
              qy + (ry + quiet) * module,
              module,
              module,
              'f'
            );
          }
        });
      });
      page.link(qx, qy, qrSize, qrSize, waUrl);
      page.text(qx + qrSize + 14, qy + 16, 'Scan to WhatsApp', 11, true, '#128C4B');
      page.text(qx + qrSize + 14, qy + 32,
        'Opens WhatsApp with the pack message ready.', 8.5, false, '#475569');
      page.text(qx + qrSize + 14, qy + 46,
        'Attach this PDF in the chat before sending.', 8.5, false, '#475569');
      page.text(qx + qrSize + 14, qy + 64,
        truncate(waUrl, 7, PAGE_W - MARGIN - (qx + qrSize + 14)), 7, false, '#1D4ED8');
      page.link(qx + qrSize + 14, qy + 4, 220, 70, waUrl);
    } else if (waUrl) {
      page.text(MARGIN, qy + 14, 'WhatsApp:', 10, true, '#128C4B');
      page.text(MARGIN, qy + 30, truncate(waUrl, 8, PAGE_W - MARGIN * 2), 8, false, '#1D4ED8');
      page.link(MARGIN, qy, PAGE_W - MARGIN * 2, 36, waUrl);
    }
  };

  return buildPdf(input, [
    presentation,
    estimatePage(estimate),
    ...boqPages(boq),
  ]);
}

export function downloadPdf(bytes: Uint8Array, filename: string): void {
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/pdf',
  });
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
