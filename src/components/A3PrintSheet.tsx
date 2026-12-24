import { useMemo } from 'react';
import { ElevationModel } from '../lib/elevation';
import { ProjectInfo, formatProjectDate } from '../lib/projectInfo';
import { OptionSlotId } from '../lib/storage';

/**
 * Print-ready A3 sheet (420 × 297 mm landscape) rendered as HTML for
 * window.print() — the browser's "Save as PDF" produces the PDF.
 *
 * The live 2D elevation SVG (with its dimension lines) is embedded, plus a
 * north arrow, a revision table (starting Rev 0) and a full title block
 * fed from the single Project Info form. Hidden on screen; only visible
 * in print while body carries the `print-a3` class (see index.css).
 * The @page rule is injected here so the Client Presentation keeps its own
 * print setup untouched.
 */

interface A3PrintSheetProps {
  projectInfo: ProjectInfo;
  model: ElevationModel;
  optionId: OptionSlotId;
  scaleLabel: string;
  drawingTitle: string;
  elevationSvgMarkup: string;
}

function NorthArrow() {
  return (
    <svg
      width="54"
      height="54"
      viewBox="0 0 54 54"
      aria-label="North arrow"
      role="img"
    >
      <circle cx="27" cy="27" r="25" fill="none" stroke="#0F172A" strokeWidth="1.5" />
      <path d="M27 10 L33 32 L27 28 L21 32 Z" fill="#0F172A" />
      <text
        x="27"
        y="46"
        textAnchor="middle"
        fontSize="11"
        fontWeight="700"
        fill="#0F172A"
        fontFamily="'Plus Jakarta Sans', sans-serif"
      >
        N
      </text>
    </svg>
  );
}

export function A3PrintSheet({
  projectInfo,
  model,
  optionId,
  scaleLabel,
  drawingTitle,
  elevationSvgMarkup,
}: A3PrintSheetProps) {
  // The live canvas SVG carries pixel width/height attributes; strip them so
  // the sheet CSS controls the size, keeping the viewBox for scaling.
  const svgMarkup = useMemo(() => {
    return elevationSvgMarkup.replace(
      /<svg([^>]*)>/,
      (_match, attrs: string) => {
        const cleaned = attrs
          .replace(/\swidth="[^"]*"/, '')
          .replace(/\sheight="[^"]*"/, '');
        return `<svg${cleaned} style="width:100%;height:100%;display:block;">`;
      }
    );
  }, [elevationSvgMarkup]);

  const title = drawingTitle.trim() || 'Front Elevation';

  return (
    <div id="a3-print-sheet" className="a3-print-sheet" aria-hidden="true">
      <style>{`@page { size: A3 landscape; margin: 0; }`}</style>
      <div
        style={{
          position: 'relative',
          width: '420mm',
          height: '297mm',
          background: '#FFFFFF',
          color: '#0F172A',
          fontFamily: "'Plus Jakarta Sans', sans-serif",
          overflow: 'hidden',
        }}
      >
        {/* Double border frame */}
        <div
          style={{
            position: 'absolute',
            left: '8mm',
            top: '8mm',
            width: '404mm',
            height: '281mm',
            border: '2px solid #0F172A',
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: '10.5mm',
            top: '10.5mm',
            width: '399mm',
            height: '276mm',
            border: '1px solid #334155',
          }}
        />

        {/* Header: drawing title left, north arrow right */}
        <div
          style={{
            position: 'absolute',
            left: '14mm',
            top: '13mm',
            width: '392mm',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div
              style={{
                fontSize: '17pt',
                fontWeight: 700,
                letterSpacing: '-0.01em',
              }}
            >
              {title} — Option {optionId}
            </div>
            <div style={{ fontSize: '9pt', color: '#64748B', marginTop: '1mm' }}>
              {projectInfo.projectName || 'Front Elevation'} · {model.buildingCode} ·{' '}
              {model.plotWidthFeet}&prime;-0&Prime; plot width
            </div>
          </div>
          <NorthArrow />
        </div>

        {/* Elevation drawing (live SVG with dimension lines) */}
        <div
          style={{
            position: 'absolute',
            left: '14mm',
            top: '36mm',
            width: '392mm',
            height: '196mm',
          }}
          dangerouslySetInnerHTML={{ __html: svgMarkup }}
        />

        {/* Bottom strip: revision table (left) + title block (right) */}
        <div
          style={{
            position: 'absolute',
            left: '14mm',
            top: '238mm',
            width: '392mm',
            display: 'flex',
            gap: '6mm',
            alignItems: 'stretch',
          }}
        >
          {/* Revision table */}
          <table
            style={{
              borderCollapse: 'collapse',
              width: '120mm',
              fontSize: '8pt',
              alignSelf: 'flex-end',
            }}
          >
            <thead>
              <tr>
                <th
                  colSpan={3}
                  style={{
                    textAlign: 'left',
                    fontSize: '7pt',
                    letterSpacing: '0.12em',
                    color: '#64748B',
                    padding: '0 0 1.5mm 0',
                  }}
                >
                  REVISIONS
                </th>
              </tr>
              <tr style={{ borderBottom: '1px solid #0F172A' }}>
                <th style={{ textAlign: 'left', padding: '1mm 2mm 1mm 0', width: '12mm' }}>REV</th>
                <th style={{ textAlign: 'left', padding: '1mm 2mm', width: '26mm' }}>DATE</th>
                <th style={{ textAlign: 'left', padding: '1mm 0 1mm 2mm' }}>DESCRIPTION</th>
              </tr>
            </thead>
            <tbody>
              {projectInfo.revisions.map((rev) => (
                <tr key={rev.rev} style={{ borderBottom: '1px solid #CBD5E1' }}>
                  <td style={{ padding: '1.2mm 2mm 1.2mm 0', fontFamily: "'IBM Plex Mono', monospace" }}>
                    {rev.rev}
                  </td>
                  <td style={{ padding: '1.2mm 2mm', fontFamily: "'IBM Plex Mono', monospace" }}>
                    {formatProjectDate(rev.date)}
                  </td>
                  <td style={{ padding: '1.2mm 0 1.2mm 2mm' }}>{rev.description}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Title block */}
          <table
            style={{
              borderCollapse: 'collapse',
              width: '266mm',
              fontSize: '8pt',
              border: '1.5px solid #0F172A',
              marginLeft: 'auto',
            }}
          >
            <tbody>
              <tr style={{ borderBottom: '1px solid #475569' }}>
                <td colSpan={3} style={{ padding: '1.8mm 3mm' }}>
                  <span style={{ fontWeight: 800, fontSize: '14pt' }}>
                    by Zeeshan Ahmed
                  </span>
                </td>
              </tr>
              <tr style={{ borderBottom: '1px solid #CBD5E1' }}>
                <td style={{ padding: '1.8mm 3mm', width: '60%' }}>
                  <div style={{ fontSize: '6.5pt', letterSpacing: '0.12em', color: '#64748B' }}>PROJECT</div>
                  <div style={{ fontWeight: 700, fontSize: '10pt', marginTop: '0.5mm' }}>
                    {projectInfo.projectName || '—'}
                  </div>
                </td>
                <td style={{ padding: '1.8mm 3mm', borderLeft: '1px solid #CBD5E1' }}>
                  <div style={{ fontSize: '6.5pt', letterSpacing: '0.12em', color: '#64748B' }}>SCALE</div>
                  <div style={{ fontWeight: 600, fontFamily: "'IBM Plex Mono', monospace", marginTop: '0.5mm' }}>
                    {scaleLabel}
                  </div>
                </td>
                <td style={{ padding: '1.8mm 3mm', borderLeft: '1px solid #CBD5E1' }}>
                  <div style={{ fontSize: '6.5pt', letterSpacing: '0.12em', color: '#64748B' }}>DATE</div>
                  <div style={{ fontFamily: "'IBM Plex Mono', monospace", marginTop: '0.5mm' }}>
                    {formatProjectDate(projectInfo.date)}
                  </div>
                </td>
              </tr>
              <tr style={{ borderBottom: '1px solid #CBD5E1' }}>
                <td style={{ padding: '1.8mm 3mm' }}>
                  <div style={{ fontSize: '6.5pt', letterSpacing: '0.12em', color: '#64748B' }}>CLIENT</div>
                  <div style={{ fontWeight: 600, marginTop: '0.5mm' }}>
                    {projectInfo.clientName || '—'}
                  </div>
                </td>
                <td colSpan={2} style={{ padding: '1.8mm 3mm', borderLeft: '1px solid #CBD5E1' }}>
                  <div style={{ fontSize: '6.5pt', letterSpacing: '0.12em', color: '#64748B' }}>ADDRESS</div>
                  <div style={{ marginTop: '0.5mm' }}>{projectInfo.projectAddress || '—'}</div>
                </td>
              </tr>
              <tr>
                <td style={{ padding: '1.8mm 3mm' }}>
                  <div style={{ fontSize: '6.5pt', letterSpacing: '0.12em', color: '#64748B' }}>DRAWING</div>
                  <div style={{ fontWeight: 600, marginTop: '0.5mm' }}>{title}</div>
                </td>
                <td style={{ padding: '1.8mm 3mm', borderLeft: '1px solid #CBD5E1' }}>
                  <div style={{ fontSize: '6.5pt', letterSpacing: '0.12em', color: '#64748B' }}>DRAWN BY</div>
                  <div style={{ marginTop: '0.5mm', fontWeight: 800, fontSize: '10pt' }}>{projectInfo.drawnBy || 'Zeeshan Ahmed'}</div>
                </td>
                <td style={{ padding: '1.8mm 3mm', borderLeft: '1px solid #CBD5E1' }}>
                  <div style={{ fontSize: '6.5pt', letterSpacing: '0.12em', color: '#64748B' }}>CHECKED BY</div>
                  <div style={{ marginTop: '0.5mm' }}>{projectInfo.checkedBy || '—'}</div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Sheet footer note */}
        <div
          style={{
            position: 'absolute',
            left: '14mm',
            bottom: '12mm',
            fontSize: '7pt',
            color: '#64748B',
          }}
        >
          Prepared with Facade Studio · by Zeeshan Ahmed · Indicative design
          presentation — final dimensions and finishes to be confirmed on site.
        </div>
      </div>
    </div>
  );
}
