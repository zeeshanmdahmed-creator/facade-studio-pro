/**
 * Personal credit wordmark — the only branding in Facade Studio Pro.
 * "by Zeeshan Ahmed", bold and prominent (Zeeshan, 2026-12-14).
 */
export function ZeeshanWordmark({
  size = 'md',
  dark = false,
}: {
  size?: 'sm' | 'md' | 'lg';
  dark?: boolean;
}) {
  const wordSize =
    size === 'sm' ? 'text-[15px]' : size === 'lg' ? 'text-[26px]' : 'text-[19px]';
  return (
    <span
      className={`inline-flex items-baseline gap-1.5 select-none whitespace-nowrap font-extrabold tracking-tight ${wordSize} ${
        dark ? 'text-white' : 'text-slate-900'
      }`}
    >
      <span className={`font-bold ${dark ? 'text-white/70' : 'text-slate-500'}`}>by</span>
      Zeeshan Ahmed
    </span>
  );
}
