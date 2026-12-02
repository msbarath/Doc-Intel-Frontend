import { forwardRef, type ButtonHTMLAttributes, type ElementType } from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { twMerge } from 'tailwind-merge'
import clsx from 'clsx'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold tracking-tight transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none select-none',
  {
    variants: {
      variant: {
        default:
          'bg-white text-neutral-900 border border-neutral-200/90 shadow-sm hover:bg-neutral-50 hover:border-neutral-300 hover:shadow dark:bg-surface dark:hover:bg-neutral-800',
        primary:
          'bg-indigo-600 text-white border border-indigo-600 shadow-[0_1px_2px_0_rgb(79_70_229/0.3),0_4px_12px_-2px_rgb(79_70_229/0.25)] hover:bg-indigo-700 hover:border-indigo-700 hover:shadow-[0_2px_4px_0_rgb(79_70_229/0.35),0_6px_16px_-2px_rgb(79_70_229/0.3)]',
        ghost:
          'bg-transparent text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900 border border-transparent dark:text-neutral-300 dark:hover:bg-neutral-800',
        destructive:
          'bg-red-600 text-white border border-red-600 shadow-sm hover:bg-red-700 hover:border-red-700 hover:shadow',
      },
      size: {
        sm: 'h-8 px-3 text-xs leading-4 rounded-lg',
        md: 'h-10 px-4 text-sm leading-5 rounded-xl',
        lg: 'h-11 px-5 text-[15px] leading-6 rounded-xl',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'md',
    },
  },
)

export interface ButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'>,
    VariantProps<typeof buttonVariants> {
  readonly as?: ElementType
  readonly className?: string
  readonly loading?: boolean | undefined
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant, size, className, type = 'button', loading = false, disabled, children, ...props }, ref) => {
    const classes = twMerge(clsx(buttonVariants({ variant, size }), loading === true && 'gap-2', className))
    return (
      <button ref={ref} type={type} className={classes} disabled={disabled === true || loading === true} {...props}>
        {loading === true && (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="animate-spin">
            <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" />
            <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
          </svg>
        )}
        {children}
      </button>
    )
  },
)

Button.displayName = 'Button'

export { Button }
export default Button
