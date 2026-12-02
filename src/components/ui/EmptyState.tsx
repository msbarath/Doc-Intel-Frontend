import type { ReactNode } from 'react'
import Button from '@/components/primitives/Button'

interface EmptyStateProps {
  readonly title: string
  readonly detail: string
  readonly actionLabel?: string | undefined
  readonly onAction?: (() => void) | undefined
  readonly children?: ReactNode | undefined
}

/** Consistent empty state used across all workspace pages. */
const EmptyState = function EmptyState({ title, detail, actionLabel, onAction, children }: EmptyStateProps): JSX.Element {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-neutral-300/90 bg-neutral-50/60 px-8 py-12 text-center sm:py-14">
      <span aria-hidden="true" className="mb-1 flex h-11 w-11 items-center justify-center rounded-2xl border border-neutral-200 bg-white text-lg shadow-sm">
        ◌
      </span>
      <h3 className="text-[15px] font-semibold tracking-tight text-neutral-900">{title}</h3>
      <p className="max-w-md text-balance text-sm leading-6 text-neutral-500">{detail}</p>
      {actionLabel != null && onAction != null && (
        <Button variant="primary" size="sm" className="mt-3" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
      {children != null && <div className="mt-2">{children}</div>}
    </div>
  )
}

export default EmptyState
