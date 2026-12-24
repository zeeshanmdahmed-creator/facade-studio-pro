/**
 * Exports the 2D CAD front-elevation SVG directly as a standalone .svg file.
 * Strips transient interactive overlays (selection handles, drop previews, live drag badges).
 */

export function exportElevationSvgToFile(
  svgElement: SVGSVGElement,
  filename: string
): void {
  const rect = svgElement.getBoundingClientRect();
  const width = Math.max(
    1,
    Math.round(
      Number(svgElement.getAttribute('width')) || rect.width || 960
    )
  );
  const height = Math.max(
    1,
    Math.round(
      Number(svgElement.getAttribute('height')) || rect.height || 680
    )
  );

  // Clone SVG so the live interactive canvas is never mutated
  const cloned = svgElement.cloneNode(true) as SVGSVGElement;
  cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  cloned.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  cloned.setAttribute('width', String(width));
  cloned.setAttribute('height', String(height));
  cloned.setAttribute('viewBox', `0 0 ${width} ${height}`);

  // Remove interactive-only UI chrome (selection handles, drop preview, live drag badge)
  const excluded = cloned.querySelectorAll('[data-export-exclude="true"]');
  excluded.forEach((node) => node.remove());

  // Ensure crisp tabular numeric alignment when opened standalone
  const styleEl = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  styleEl.textContent = `
    text {
      font-variant-numeric: tabular-nums;
    }
  `;
  cloned.insertBefore(styleEl, cloned.firstChild);

  const serializer = new XMLSerializer();
  const svgMarkup = `<?xml version="1.0" encoding="UTF-8"?>\n${serializer.serializeToString(cloned)}`;

  const blob = new Blob([svgMarkup], {
    type: 'image/svg+xml;charset=utf-8',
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
