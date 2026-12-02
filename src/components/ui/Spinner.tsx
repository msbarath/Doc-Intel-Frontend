interface SpinnerProps {
  readonly className?: string | undefined
  readonly label?: string | undefined
}

/** Inline loading spinner (currentColor, 14px). */
const Spinner = function Spinner({ className, label }: SpinnerProps): JSX.Element {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden={label == null ? true : undefined}
      aria-label={label}
      role={label != null ? 'status' : undefined}
      className={'animate-spin' + (className != null ? ` ${className}` : '')}
    >
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="4" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

export default Spinner
