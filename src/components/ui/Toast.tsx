import { useUiStore } from '@/store/ui'
import { twMerge } from 'tailwind-merge'
import clsx from 'clsx'

const kindStyles: Record<string, string> = {
  success: 'border-green-200/90 bg-green-50 text-green-900',
  error: 'border-red-200/90 bg-red-50 text-red-900',
  info: 'border-indigo-200/90 bg-indigo-50 text-indigo-900',
}

const DEFAULT_STYLE = 'border-neutral-200/90 bg-white text-neutral-900'

/** Global toast viewport — render once inside the app shell. */
const ToastViewport = function ToastViewport(): JSX.Element {
  const toasts = useUiStore((state) => state.toasts)
  const dismissToast = useUiStore((state) => state.dismissToast)
  return (
    <div aria-live="polite" className="pointer-events-none fixed right-5 top-5 z-50 flex w-96 max-w-[calc(100vw-2.5rem)] flex-col gap-2.5">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role={toast.kind === 'error' ? 'alert' : 'status'}
          className={twMerge(clsx('animate-rise-in pointer-events-auto rounded-2xl border px-4 py-3.5 shadow-float backdrop-blur', kindStyles[toast.kind] ?? DEFAULT_STYLE))}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold tracking-tight">{toast.title}</p>
              {toast.detail != null && toast.detail.length > 0 && (
                <p className="mt-1 break-words text-[13px] leading-5 opacity-90">{toast.detail}</p>
              )}
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => {
                dismissToast(toast.id)
              }}
              className="rounded-lg px-1.5 text-lg leading-none opacity-60 transition-opacity hover:opacity-100"
            >
              ×
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}

export default ToastViewport
