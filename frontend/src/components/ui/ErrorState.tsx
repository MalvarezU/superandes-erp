import { Icon } from './Icon';

interface ErrorStateProps {
  message: string;
  title?: string;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({
  message,
  title = 'No se pudo cargar la información',
  onRetry,
  className = '',
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={`rounded-2xl border border-red-200 bg-danger-soft p-5 ${className}`}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-danger-text">
          <Icon name="alert" size={19} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-danger-text">{title}</p>
          <p className="mt-1 break-words text-sm leading-6 text-danger-text">{message}</p>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 inline-flex min-h-9 items-center gap-2 rounded-lg border border-red-300 bg-surface px-3 text-sm font-medium text-danger-text transition-colors hover:bg-red-100"
            >
              <Icon name="refresh" size={16} />
              Reintentar
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
