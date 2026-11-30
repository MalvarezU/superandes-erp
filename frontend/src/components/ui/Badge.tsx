const tones: Record<string, string> = {
  primary: 'bg-primary-soft text-primary-text',
  ai: 'bg-ai-soft text-ai-text',
  success: 'bg-success-soft text-success-text',
  warning: 'bg-warning-soft text-warning-text',
  danger: 'bg-danger-soft text-danger-text',
  neutral: 'bg-slate-100 text-slate-700',
  info: 'bg-primary-soft text-primary-text',
  normal: 'bg-success-soft text-success-text',
  active: 'bg-success-soft text-success-text',
  bajo: 'bg-warning-soft text-warning-text',
  low: 'bg-warning-soft text-warning-text',
  agotado: 'bg-danger-soft text-danger-text',
  inactive: 'bg-slate-100 text-slate-700',
};

interface BadgeProps {
  tone: string;
  children: React.ReactNode;
  className?: string;
  dot?: boolean;
  title?: string;
}

export function Badge({ tone, children, className = '', dot = false, title }: BadgeProps) {
  return (
    <span
      title={title}
      className={`inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium leading-4 [overflow-wrap:anywhere] ${tones[tone] ?? tones.neutral} ${className}`}
    >
      {dot ? <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" /> : null}
      <span className={`min-w-0 break-words [overflow-wrap:anywhere] ${tones[tone] ?? tones.neutral}`}>{children}</span>
    </span>
  );
}

interface StatusBadgeProps extends BadgeProps {
  dot?: boolean;
}

export function StatusBadge({ tone, children, dot = true, className = '', title }: StatusBadgeProps) {
  return (
    <Badge tone={tone} dot={dot} className={`gap-1.5 ${className}`} title={title}>
      {children}
    </Badge>
  );
}