import type { ReactNode } from 'react'
import { twMerge } from 'tailwind-merge'
import clsx from 'clsx'

interface PageProps {
  readonly children: ReactNode
  readonly className?: string | undefined
}

/**
 * Standard page stack: vertical rhythm shared by every workspace page.
 * Width + outer padding are owned by the AppShell content container so
 * titles, actions, filters, and content align to one grid with no
 * double-wrapping. Generous breathing room + entrance motion.
 */
const Page = function Page({ children, className }: PageProps): JSX.Element {
  return (
    <div
      className={twMerge(
        clsx('animate-fade-in flex w-full flex-col gap-6', className),
      )}
    >
      {children}
    </div>
  )
}

export default Page
