import Spinner from '@/components/ui/Spinner'

interface StatusMessageProps {
  readonly kind: 'loading' | 'empty' | 'error' | 'info' | 'success'
  readonly title: string
  readonly detail?: string
  readonly actionLabel?: string | undefined
  readonly onAction?: (() => void) | undefined
}

const STYLES: Record<StatusMessageProps['kind'], string> = {
  loading: 'border-neutral-200/90 bg-neutral-50/80 text-neutral-700',
  empty: 'border-neutral-200/80 bg-white text-neutral-600',
  error: 'border-red-200/90 bg-red-50/90 text-red-900',
  info: 'border-indigo-200/90 bg-indigo-50/90 text-indigo-900',
  success: 'border-green-200/90 bg-green-50/90 text-green-900',
}

const KIND_ICON: Record<StatusMessageProps['kind'], string> = {
  loading: '',
  empty: '◌',
  error: '!',
  info: 'i',
  success: '✓',
}

/** Explicit loading / empty / error / info / success block used by every data page. */
const StatusMessage = function StatusMessage({
  kind,
  title,
  detail,
  actionLabel,
  onAction,
}: StatusMessageProps): JSX.Element {
  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      aria-live={kind === 'loading' ? 'polite' : undefined}
      className={`flex items-start gap-3.5 rounded-2xl border px-5 py-4 text-left shadow-sm transition-all ${STYLES[kind]}`}
    >
      {kind === 'loading' ? (
        <span className="mt-0.5 inline-flex shrink-0 text-indigo-600" aria-hidden="true">
          <Spinner />
        </span>
      ) : (
        <span
          aria-hidden="true"
          className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-current text-[11px] font-bold opacity-75"
        >
          {KIND_ICON[kind]}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold leading-5 tracking-tight">{title}</p>
        {detail != null && detail.length > 0 && (
          <p className="mt-1 text-[13px] leading-relaxed opacity-85">{detail}</p>
        )}
        {actionLabel != null && onAction != null && (
          <button
            type="button"
            onClick={onAction}
            className="mt-3 inline-flex h-8 items-center rounded-lg border border-current px-3.5 text-xs font-semibold tracking-tight transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  )
}

export default StatusMessage
