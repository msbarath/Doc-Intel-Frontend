import { useRef, type KeyboardEvent } from 'react'
import { twMerge } from 'tailwind-merge'
import clsx from 'clsx'

export interface TabItem {
  readonly id: string
  readonly label: string
  readonly count?: number | undefined
}

interface TabsProps {
  readonly tabs: readonly TabItem[]
  readonly active: string
  readonly onChange: (id: string) => void
  readonly label: string
}

/** Accessible tab bar with arrow-key navigation and optional count badges. */
const Tabs = function Tabs({ tabs, active, onChange, label }: TabsProps): JSX.Element {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})

  const focusTab = (id: string): void => {
    refs.current[id]?.focus()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const index = tabs.findIndex((t) => t.id === active)
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      const delta = event.key === 'ArrowRight' ? 1 : -1
      const next = tabs[(index + delta + tabs.length) % tabs.length]
      if (next != null) {
        onChange(next.id)
        focusTab(next.id)
      }
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      const edge = event.key === 'Home' ? tabs[0] : tabs[tabs.length - 1]
      if (edge != null) {
        onChange(edge.id)
        focusTab(edge.id)
      }
    }
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={handleKeyDown}
      className="flex gap-1.5 overflow-x-auto rounded-2xl border border-neutral-200/80 bg-white p-1.5 shadow-sm"
    >
      {tabs.map((tab) => {
        const selected = tab.id === active
        return (
          <button
            key={tab.id}
            ref={(node) => {
              refs.current[tab.id] = node
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => {
              onChange(tab.id)
            }}
            className={twMerge(
              clsx(
                'whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold tracking-tight transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500',
                selected
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900',
              ),
            )}
          >
            {tab.label}
            {tab.count != null && (
              <span
                className={twMerge(
                  clsx(
                    'ml-2 rounded-full px-2 py-0.5 text-xs font-semibold',
                    selected ? 'bg-white/20 text-white' : 'bg-neutral-100 text-neutral-600',
                  ),
                )}
              >
                {tab.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export default Tabs
