import type { ReactNode, SelectHTMLAttributes } from 'react'
import { twMerge } from 'tailwind-merge'
import clsx from 'clsx'

export interface LabeledSelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'className'> {
  readonly label: string
  readonly hint?: ReactNode | undefined
  readonly className?: string | undefined
  readonly selectClassName?: string | undefined
}

/**
 * Elegant labeled select: label stacked above control with generous
 * spacing, consistent 42px height, and soft focus ring.
 * Use everywhere instead of ad-hoc inline label+select markup.
 */
const LabeledSelect = function LabeledSelect({
  label,
  hint,
  className,
  selectClassName,
  id,
  children,
  ...props
}: LabeledSelectProps): JSX.Element {
  return (
    <div className={twMerge(clsx('field-stack min-w-0', className))}>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <select id={id} className={twMerge(clsx('select-elegant', selectClassName))} {...props}>
        {children}
      </select>
      {hint != null && <p className="field-hint">{hint}</p>}
    </div>
  )
}

export default LabeledSelect
