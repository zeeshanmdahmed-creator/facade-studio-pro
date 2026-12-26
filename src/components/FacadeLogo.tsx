/**
 * Facade Studio Pro logo (v17.71): an "F" monogram built from layered
 * slab bands on a deep-ink tile — ivory spine + top/mid floor slabs with
 * gold shadow layers behind them, and a floating gold balcony slab.
 * Same artwork as public/logo.svg / favicon.svg / manifest icons.
 */
export default function FacadeLogo({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label="Facade Studio Pro logo"
      data-facade-logo
      className="shrink-0 rounded-[22%] shadow-[0_1px_3px_rgba(16,30,51,0.35)]"
    >
      <rect width="64" height="64" rx="14" fill="#101E33" />
      <rect x="21" y="17" width="30" height="7" rx="1.5" fill="#C9A227" />
      <rect x="21" y="30" width="22" height="6" rx="1.5" fill="#C9A227" opacity="0.55" />
      <rect x="17" y="13" width="7" height="38" rx="1.5" fill="#F5EFE3" />
      <rect x="17" y="13" width="30" height="7" rx="1.5" fill="#F5EFE3" />
      <rect x="17" y="26" width="22" height="6" rx="1.5" fill="#F5EFE3" />
      <rect x="31" y="42" width="17" height="6" rx="1.5" fill="#C9A227" />
      <rect x="31" y="42" width="17" height="2" rx="1" fill="#E7C65A" />
    </svg>
  );
}
