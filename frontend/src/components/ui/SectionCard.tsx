import type { ReactNode } from 'react';

interface SectionCardProps {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
}

export function SectionCard({
  title,
  description,
  action,
  children,
  className = '',
  contentClassName = '',
}: SectionCardProps) {
  const hasHeader = Boolean(title || description || action);

  return (
    <section className={`min-w-0 rounded-2xl border border-slate-200 bg-surface ${className}`}>
      {hasHeader ? (
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="min-w-0">
            {title ? <h2 className="text-base font-semibold tracking-tight text-text">{title}</h2> : null}
            {description ? <p className="mt-1 text-sm leading-5 text-text-muted">{description}</p> : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      ) : null}
      <div className={`p-5 sm:p-6 ${contentClassName}`}>{children}</div>
    </section>
  );
}
