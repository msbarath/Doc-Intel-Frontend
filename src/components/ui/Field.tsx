import type { InputHTMLAttributes, ReactNode } from 'react'
import { twMerge } from 'tailwind-merge'
import clsx from 'clsx'

export interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'className' | 'id'> {
  readonly id: string
  readonly label: ReactNode
  readonly error?: string | null | undefined
  readonly hint?: ReactNode | undefined
  readonly className?: string | undefined
}

const inputClass =
  'input-elegant'

/** Labeled input with consistent height, hint, and validation message. */
const Field = function Field({ id, label, error, hint, className, ...props }: FieldProps): JSX.Element {
  const describedBy = error != null ? `${id}-error` : hint != null ? `${id}-hint` : undefined
  return (
    <div className={twMerge(clsx('field-stack', className))}>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error != null}
        aria-describedby={describedBy}
        className={twMerge(clsx(inputClass, error != null && 'border-red-500'))}
        {...props}
      />
      {error != null ? (
        <p id={`${id}-error`} role="alert" className="text-[13px] font-medium leading-5 text-red-700">
          {error}
        </p>
      ) : hint != null ? (
        <p id={`${id}-hint`} className="field-hint">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

export default Field
