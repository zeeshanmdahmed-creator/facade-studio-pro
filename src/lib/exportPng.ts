/**
 * Serializes the elevation SVG to a blob object URL for use as an <img>
 * source (e.g. the Client Presentation sheet). The live canvas is never mutated.
 */
export function elevationSvgToObjectUrl(svgElement: SVGSVGElement): string {
  const cloned = svgElement.cloneNode(true) as SVGSVGElement;
  cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  cloned.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  const excluded = cloned.querySelectorAll('[data-export-exclude="true"]');
  excluded.forEach((node) => node.remove());
  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(cloned);
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  return URL.createObjectURL(blob);
}

/**
 * Exports the 2D CAD front-elevation SVG as a crisp 2x high-resolution PNG image.
 * Strips transient UI overlays (selection handles, drop previews, drag tags) before export.
 */

export async function exportElevationSvgToPng(
  svgElement: SVGSVGElement,
  filename: string
): Promise<void> {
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

  // Ensure crisp fallback font stacks when serialized as a standalone SVG image
  const styleEl = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  styleEl.textContent = `
    text {
      font-variant-numeric: tabular-nums;
    }
    svg[data-style-2d="photoreal-daylight"] line[stroke-dasharray],
    svg[data-style-2d="sketchup-clay"] line[stroke-dasharray],
    svg[data-style-2d="watercolor-sheet"] line[stroke-dasharray],
    svg[data-style-2d="warm-marker"] line[stroke-dasharray] { display: none; }
  `;
  cloned.insertBefore(styleEl, cloned.firstChild);

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(cloned);
  const svgBlob = new Blob([svgString], {
    type: 'image/svg+xml;charset=utf-8',
  });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.decoding = 'async';
      image.onload = () => resolve(image);
      image.onerror = () =>
        reject(new Error('Could not render elevation SVG for PNG export.'));
      image.src = svgUrl;
    });

    const scale = 2; // 2x high-DPI for razor-sharp CAD lines
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable.');
    }

    // Solid white drafting-sheet background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Could not encode PNG image.'));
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
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
