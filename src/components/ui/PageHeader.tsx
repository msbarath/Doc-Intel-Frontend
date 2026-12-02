import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

export interface Crumb {
  readonly label: string
  readonly to?: string | undefined
}

interface PageHeaderProps {
  readonly title: string
  readonly description?: string | undefined
  readonly crumbs?: readonly Crumb[] | undefined
  readonly actions?: ReactNode | undefined
}

/** Consistent page heading with optional breadcrumbs and actions. */
const PageHeader = function PageHeader({ title, description, crumbs, actions }: PageHeaderProps): JSX.Element {
  return (
    <div className="animate-rise-in flex flex-col gap-3">
      {crumbs != null && crumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-500">
          {crumbs.map((crumb, index) => (
            <span key={crumb.label} className="flex items-center gap-2">
              {index > 0 && (
                <span aria-hidden="true" className="text-neutral-300 dark:text-neutral-600">
                  /
                </span>
              )}
              {crumb.to != null ? (
                <Link to={crumb.to} className="rounded-md font-medium transition-colors hover:text-indigo-600 hover:underline">
                  {crumb.label}
                </Link>
              ) : (
                <span className="font-semibold text-neutral-800 dark:text-neutral-200">{crumb.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <h1 className="page-title text-balance">{title}</h1>
          {description != null && <p className="page-description">{description}</p>}
        </div>
        {actions != null && (
          <div className="flex shrink-0 flex-wrap items-center gap-2.5 sm:self-start sm:pt-1">
            {actions}
          </div>
        )}
      </div>
    </div>
  )
}

export default PageHeader
