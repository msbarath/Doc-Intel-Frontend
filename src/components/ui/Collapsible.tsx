import { useState, type ReactNode } from 'react'
import { twMerge } from 'tailwind-merge'
import clsx from 'clsx'
import { ChevronDownIcon } from '@/components/icons'

interface CollapsibleProps {
  readonly title: ReactNode
  readonly meta?: ReactNode | undefined
  readonly defaultOpen?: boolean | undefined
  readonly children: ReactNode
  readonly className?: string | undefined
}

/** Card section that expands/collapses with an accessible disclosure button. */
const Collapsible = function Collapsible({
  title,
  meta,
  defaultOpen = true,
  children,
  className,
}: CollapsibleProps): JSX.Element {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section
      className={twMerge(
        clsx('rounded-lg border border-neutral-200 bg-white shadow-sm', className),
      )}
    >
      {/* Meta actions sit beside (never inside) the toggle button:
          nested <button> elements are invalid HTML and break keyboard /
          screen-reader interaction. */}
      <div className="flex w-full items-center gap-2 px-4 py-1.5 sm:px-6">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => {
            setOpen((prev) => !prev)
          }}
          className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
        >
          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-neutral-900">{title}</span>
          <ChevronDownIcon
            className={twMerge(clsx('shrink-0 text-neutral-500 transition-transform', open && 'rotate-180'))}
          />
        </button>
        {meta}
      </div>
      {open && <div className="border-t border-neutral-200 px-4 py-4 sm:px-6">{children}</div>}
    </section>
  )
}

export default Collapsible
