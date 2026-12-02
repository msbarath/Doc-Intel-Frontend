import {
  forwardRef,
  type HTMLAttributes,
  type ElementType,
  type ReactNode,
} from 'react'
import { twMerge } from 'tailwind-merge'
import clsx from 'clsx'

export interface CardProps extends Omit<HTMLAttributes<HTMLDivElement>, 'className'> {
  readonly as?: ElementType
  readonly className?: string
}

const Card = forwardRef<HTMLDivElement, CardProps>(
  ({ className, ...props }, ref) => {
    const classes = twMerge(
      clsx(
        'rounded-2xl border border-neutral-200/80 bg-white text-neutral-900 shadow-card transition-all duration-200 hover:shadow-elegant',
        className,
      ),
    )
    return <div ref={ref} className={classes} {...props} />
  },
)
Card.displayName = 'Card'

export interface CardHeaderProps extends Omit<HTMLAttributes<HTMLDivElement>, 'className'> {
  readonly className?: string
}

const CardHeader = forwardRef<HTMLDivElement, CardHeaderProps>(
  ({ className, ...props }, ref) => {
    const classes = twMerge(clsx('flex flex-col gap-1.5 p-5 sm:p-6 pb-3 sm:pb-4', className))
    return <div ref={ref} className={classes} {...props} />
  },
)
CardHeader.displayName = 'CardHeader'

export interface CardTitleProps extends Omit<HTMLAttributes<HTMLHeadingElement>, 'className'> {
  readonly className?: string
  readonly children?: ReactNode
}

const CardTitle = forwardRef<HTMLHeadingElement, CardTitleProps>(
  ({ className, children, ...props }, ref) => {
    const classes = twMerge(clsx('text-[15px] sm:text-base font-semibold leading-6 tracking-tight text-neutral-900', className))
    return (
      <h3 ref={ref} className={classes} {...props}>
        {children}
      </h3>
    )
  },
)
CardTitle.displayName = 'CardTitle'

export interface CardContentProps extends Omit<HTMLAttributes<HTMLDivElement>, 'className'> {
  readonly className?: string
}

const CardContent = forwardRef<HTMLDivElement, CardContentProps>(
  ({ className, ...props }, ref) => {
    const classes = twMerge(clsx('p-5 sm:p-6 pt-0', className))
    return <div ref={ref} className={classes} {...props} />
  },
)
CardContent.displayName = 'CardContent'

export { Card, CardHeader, CardTitle, CardContent }
export default Card
