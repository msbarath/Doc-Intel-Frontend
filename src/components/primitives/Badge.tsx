import { forwardRef, type HTMLAttributes, type ReactNode } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { twMerge } from 'tailwind-merge'
import clsx from 'clsx'

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight transition-colors',
  {
    variants: {
      variant: {
        default: 'border-neutral-200/90 bg-neutral-100 text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300',
        primary: 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800/80 dark:bg-indigo-950/60 dark:text-indigo-300',
        success: 'border-green-200 bg-green-50 text-green-700 dark:border-green-800/80 dark:bg-green-950/60 dark:text-green-300',
        warning: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/80 dark:bg-amber-950/60 dark:text-amber-300',
        destructive: 'border-red-200 bg-red-50 text-red-700 dark:border-red-800/80 dark:bg-red-950/60 dark:text-red-300',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

export interface BadgeProps
  extends Omit<HTMLAttributes<HTMLSpanElement>, 'className'>,
    VariantProps<typeof badgeVariants> {
  readonly className?: string
  readonly children?: ReactNode
}

const Badge = forwardRef<HTMLSpanElement, BadgeProps>(
  ({ variant, className, children, ...props }, ref) => {
    const classes = twMerge(clsx(badgeVariants({ variant }), className))
    return (
      <span ref={ref} className={classes} {...props}>
        {children}
      </span>
    )
  },
)

Badge.displayName = 'Badge'

export { Badge }
export default Badge
