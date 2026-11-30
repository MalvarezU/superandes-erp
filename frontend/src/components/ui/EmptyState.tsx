import type { ReactNode } from 'react';
import { Icon } from './Icon';

interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ title, description, icon, action, className = '' }: EmptyStateProps) {
  return (
    <div className={`flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-surface-muted px-6 py-10 text-center ${className}`}>
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-200/70 text-slate-600">
        {icon ?? <Icon name="inbox" size={21} />}
      </div>
      <p className="mt-4 text-sm font-semibold text-text">{title}</p>
      {description ? <p className="mt-1.5 max-w-md text-sm leading-6 text-text-muted">{description}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
