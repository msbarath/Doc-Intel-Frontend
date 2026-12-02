import { useEffect, useRef } from 'react'
import { useUiStore } from '@/store/ui'
import Button from '@/components/primitives/Button'

/** Global confirmation dialog driven by `useUiStore().confirm()`. */
const ConfirmDialog = function ConfirmDialog(): JSX.Element | null {
  const request = useUiStore((state) => state.confirmRequest)
  const resolveConfirm = useUiStore((state) => state.resolveConfirm)
  const confirmRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (request == null) return
    confirmRef.current?.focus()
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        resolveConfirm(false)
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('keydown', handleKey)
    }
  }, [request, resolveConfirm])

  if (request == null) {
    return null
  }
  const destructive = (request.tone ?? 'destructive') === 'destructive'
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={request.title}
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          resolveConfirm(false)
        }
      }}
    >
      <div className="animate-scale-in w-full max-w-md rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-float sm:p-7">
        <h2 className="text-[16px] font-semibold tracking-tight text-neutral-900">{request.title}</h2>
        <p className="mt-2 text-sm leading-6 text-neutral-500">{request.detail}</p>
        <div className="mt-6 flex justify-end gap-2.5">
          <Button
            variant="default"
            onClick={() => {
              resolveConfirm(false)
            }}
          >
            Cancel
          </Button>
          <Button
            ref={confirmRef}
            variant={destructive ? 'destructive' : 'primary'}
            onClick={() => {
              resolveConfirm(true)
            }}
          >
            {request.confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}

export default ConfirmDialog
