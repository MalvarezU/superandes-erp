interface SpinnerProps {
  label?: string;
  className?: string;
}

export function Spinner({ label = 'Cargando…', className = '' }: SpinnerProps) {
  return (
    <span role="status" className={`inline-flex items-center gap-2 text-sm text-text-muted ${className}`}>
      <span
        className="h-4 w-4 animate-spin rounded-full border-2 border-slate-200 border-t-primary motion-reduce:animate-none"
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}
