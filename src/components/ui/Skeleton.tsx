import { twMerge } from 'tailwind-merge'

interface SkeletonProps {
  readonly className?: string
}

/** Placeholder block shown while data loads. */
const Skeleton = function Skeleton({ className }: SkeletonProps): JSX.Element {
  return <div aria-hidden="true" className={twMerge('animate-pulse rounded bg-neutral-200', className ?? 'h-4 w-full')} />
}

/** Three-line loading block for lists and detail panels. */
export const SkeletonBlock = function SkeletonBlock(): JSX.Element {
  return (
    <div className="flex flex-col gap-2" aria-label="Loading">
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-1/2" />
    </div>
  )
}

export default Skeleton
