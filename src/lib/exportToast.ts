/**
 * Export save-toast (v17.59): a body-level toast that survives view
 * switches. Auto-click downloads after a long async export are often
 * blocked (lost user gesture / multiple-download block), which looked
 * like "stuck" — so every model export also leaves a real Save link
 * here for a fresh tap. Errors and cancellations land here too.
 */
export interface ExportSaveLink { label: string; blob: Blob; filename: string }

let host: HTMLDivElement | null = null;
function ensureHost(): HTMLDivElement {
  if (host && document.body.contains(host)) return host;
  host = document.createElement('div');
  host.id = 'facade-export-toasts';
  host.style.cssText =
    'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:9999;' +
    'display:flex;flex-direction:column;gap:8px;align-items:center;width:min(94vw,460px);pointer-events:none';
  document.body.appendChild(host);
  return host;
}

export function showExportToast(
  message: string,
  opts?: { links?: ExportSaveLink[]; error?: boolean; ms?: number }
): void {
  try {
    const box = document.createElement('div');
    box.setAttribute('role', 'status');
    box.style.cssText =
      'pointer-events:auto;width:100%;box-sizing:border-box;border-radius:14px;padding:12px 14px;' +
      'font:600 13px/1.45 system-ui,-apple-system,sans-serif;color:#F8FAFC;' +
      `background:${opts?.error ? '#7F1D1D' : '#0F172A'};border:1px solid rgba(255,255,255,.22);` +
      'box-shadow:0 18px 44px rgba(2,6,23,.45);display:flex;flex-wrap:wrap;gap:8px;align-items:center';
    const text = document.createElement('span');
    text.textContent = message;
    text.style.cssText = 'flex:1 1 200px';
    box.appendChild(text);
    const urls: string[] = [];
    for (const link of opts?.links ?? []) {
      const url = URL.createObjectURL(link.blob);
      urls.push(url);
      const a = document.createElement('a');
      a.href = url;
      a.download = link.filename;
      a.textContent = link.label;
      a.style.cssText =
        'background:#F59E0B;color:#111827;text-decoration:none;border-radius:999px;' +
        'padding:7px 14px;font-weight:800;white-space:nowrap';
      box.appendChild(a);
    }
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '✕';
    close.setAttribute('aria-label', 'Dismiss');
    close.style.cssText =
      'background:rgba(255,255,255,.14);color:#F8FAFC;border:0;border-radius:999px;' +
      'width:28px;height:28px;cursor:pointer;font-weight:700';
    let timer = 0;
    const dismiss = () => {
      window.clearTimeout(timer);
      urls.forEach((u) => URL.revokeObjectURL(u));
      box.remove();
    };
    close.onclick = dismiss;
    box.appendChild(close);
    ensureHost().appendChild(box);
    timer = window.setTimeout(dismiss, opts?.ms ?? (opts?.links?.length ? 90000 : 12000));
  } catch {
    /* toast is best-effort; the auto-download already fired */
  }
}

/** Fire the browser download now (best effort) and leave a Save link. */
export function downloadWithSaveLink(blob: Blob, filename: string, label?: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 8000);
  showExportToast(`${filename} ready — if the download didn't start, tap Save.`, {
    links: [{ label: label ?? `Save ${filename.split('.').pop()?.toUpperCase() ?? 'file'}`, blob, filename }],
  });
}
