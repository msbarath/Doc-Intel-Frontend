import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { twMerge } from 'tailwind-merge'
import clsx from 'clsx'
import Button from '@/components/primitives/Button'
import ToastViewport from '@/components/ui/Toast'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import {
  BeakerIcon,
  ChatIcon,
  CompareIcon,
  DashboardIcon,
  DocumentIcon,
  GearIcon,
  GraphIcon,
  HistoryIcon,
  LogoutIcon,
  MenuIcon,
} from '@/components/icons'
import { logout } from '@/api/auth'
import { getErrorMessage } from '@/api/client'
import { useAuthStore } from '@/store/auth'
import { useHistoryStore } from '@/store/history'
import { useThemeStore } from '@/store/theme'
import { useUiStore } from '@/store/ui'

const NAV_ITEMS: readonly {
  readonly to: string
  readonly label: string
  readonly hint: string
  readonly Icon: (props: { className?: string | undefined }) => JSX.Element
}[] = [
  { to: '/', label: 'Dashboard', hint: 'Overview', Icon: DashboardIcon },
  { to: '/documents', label: 'Documents', hint: 'Library', Icon: DocumentIcon },
  { to: '/query', label: 'Ask AI', hint: 'Research', Icon: ChatIcon },
  { to: '/compare', label: 'Compare', hint: 'Diff', Icon: CompareIcon },
  { to: '/graph', label: 'Knowledge Graph', hint: 'Entities', Icon: GraphIcon },
  { to: '/synthesis', label: 'Synthesis', hint: 'Gaps', Icon: BeakerIcon },
  { to: '/activity', label: 'Activity', hint: 'History', Icon: HistoryIcon },
  { to: '/settings', label: 'Settings', hint: 'Account', Icon: GearIcon },
]

interface BrandLockupProps {
  readonly hideLabel?: boolean | undefined
}

/** Product lockup: indigo gradient tile + two-line wordmark. */
const BrandLockup = function BrandLockup({ hideLabel = false }: BrandLockupProps): JSX.Element {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <span
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 via-indigo-600 to-indigo-700 text-[15px] font-bold text-white shadow-sm ring-1 ring-white/20"
      >
        D
      </span>
      {!hideLabel && (
        <span className="flex min-w-0 flex-col leading-none">
          <span className="truncate text-sm font-bold tracking-tight text-neutral-900 dark:text-neutral-100">
            Document Intelligence
          </span>
          <span className="mt-1 text-[11px] font-medium tracking-wide text-neutral-400">
            Research Workspace
          </span>
        </span>
      )}
    </span>
  )
}

/**
 * Strict application shell: fixed 260px sidebar + fluid content column.
 * On desktop the shell is a full-viewport grid with independently
 * scrolling regions; on mobile the sidebar becomes an overlay drawer.
 */
const AppShell = function AppShell(): JSX.Element {
  const location = useLocation()
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const sidebarOpen = useUiStore((state) => state.sidebarOpen)
  const setSidebarOpen = useUiStore((state) => state.setSidebarOpen)
  const collapsed = useUiStore((state) => state.sidebarCollapsed)
  const setCollapsed = useUiStore((state) => state.setSidebarCollapsed)
  const notify = useUiStore((state) => state.notify)
  const [signingOut, setSigningOut] = useState(false)

  // Workspace hydration: activity log + theme + sidebar layout live in the
  // server database, so load them once per authenticated session.
  useEffect(() => {
    if (!isAuthenticated) return
    void useHistoryStore.getState().hydrate()
    void useThemeStore.getState().hydrate()
    void useUiStore.getState().hydratePrefs()
  }, [isAuthenticated])

  useEffect(() => {
    if (!sidebarOpen) return
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setSidebarOpen(false)
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('keydown', handleKey)
    }
  }, [sidebarOpen, setSidebarOpen])

  const handleLogout = (): void => {
    if (signingOut) return
    setSigningOut(true)
    void logout()
      .catch((err: unknown) => {
        notify({ kind: 'error', title: 'Sign-out failed', detail: getErrorMessage(err) })
      })
      .finally(() => {
        setSigningOut(false)
        void navigate('/login')
      })
  }

  return (
    <div
      className={twMerge(
        clsx(
          'min-h-screen bg-neutral-50 text-neutral-900 antialiased dark:bg-neutral-950 dark:text-neutral-100',
          isAuthenticated &&
            'lg:grid lg:h-screen lg:overflow-hidden ' +
              (collapsed
                ? 'lg:grid-cols-[76px_minmax(0,1fr)]'
                : 'lg:grid-cols-[260px_minmax(0,1fr)]'),
        ),
      )}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>
      <ToastViewport />
      <ConfirmDialog />
      {/* Sidebar — pinned far left, full viewport height, crisp right border. */}
      {isAuthenticated && (
        <aside
          aria-label="Workspace navigation"
          className={twMerge(
            clsx(
              'flex w-[260px] shrink-0 flex-col border-neutral-200/80 bg-white transition-[width,transform] duration-200 dark:border-neutral-800 dark:bg-surface',
              'fixed inset-y-0 left-0 z-50',
              sidebarOpen ? 'translate-x-0 shadow-float' : '-translate-x-full',
              collapsed ? 'lg:w-[76px]' : 'lg:w-[260px]',
              'lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:translate-x-0 lg:border-r lg:shadow-none',
            ),
          )}
        >
          <div className="flex h-16 shrink-0 items-center border-b border-neutral-200/70 px-4 dark:border-neutral-800/80">
            <Link
              to="/"
              className="flex min-w-0 flex-1 items-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
              aria-label="Document Intelligence home"
              onClick={() => {
                setSidebarOpen(false)
              }}
            >
              <BrandLockup hideLabel={collapsed} />
            </Link>
          </div>
          <nav aria-label="Primary" className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
            <p
              className={twMerge(
                clsx(
                  'mb-2 px-3 text-[11px] font-bold uppercase tracking-[0.08em] text-neutral-400',
                  collapsed && 'lg:hidden',
                ),
              )}
            >
              Workspace
            </p>
            <ul className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const active =
                  item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to)
                return (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      title={collapsed ? `${item.label} — ${item.hint}` : undefined}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => {
                        setSidebarOpen(false)
                      }}
                      className={twMerge(
                        clsx(
                          'group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm tracking-tight transition-all duration-150',
                          active
                            ? 'bg-indigo-50 font-semibold text-indigo-700 shadow-sm dark:bg-indigo-950/70 dark:text-indigo-300'
                            : 'font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100',
                        ),
                      )}
                    >
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-indigo-600"
                        />
                      )}
                      <span
                        aria-hidden="true"
                        className={clsx(
                          'inline-flex h-4 w-4 shrink-0 items-center justify-center transition-colors duration-150',
                          active ? 'text-indigo-600 dark:text-indigo-400' : 'text-neutral-400 group-hover:text-neutral-600 dark:text-neutral-500 dark:group-hover:text-neutral-300',
                        )}
                      >
                        <item.Icon />
                      </span>
                      <span
                        className={twMerge(clsx('min-w-0 flex-1 truncate', collapsed && 'lg:hidden'))}
                      >
                        {item.label}
                      </span>
                      <span
                        className={twMerge(
                          clsx(
                            'shrink-0 text-[11px] font-medium',
                            active ? 'text-indigo-400 dark:text-indigo-400' : 'text-neutral-400 dark:text-neutral-500',
                            collapsed && 'lg:hidden',
                          ),
                        )}
                      >
                        {item.hint}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </nav>
          <div
            className={twMerge(
              clsx('shrink-0 border-t border-neutral-200/70 dark:border-neutral-800/80', collapsed ? 'lg:p-3' : 'p-3.5'),
            )}
          >
            {/* Collapsed state: avatar tile + expand */}
            {collapsed ? (
              <div className="hidden lg:flex lg:flex-col lg:items-center lg:gap-2">
                <span
                  title={user?.name ?? ''}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-neutral-100 text-[13px] font-bold text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                >
                  {user?.name?.[0]?.toUpperCase() ?? '?'}
                </span>
                <button
                  type="button"
                  aria-label="Expand sidebar"
                  onClick={() => { setCollapsed(false) }}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 transition-colors dark:hover:bg-neutral-800 dark:hover:text-neutral-300"
                >
                  <MenuIcon />
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2 rounded-xl bg-neutral-50/70 p-2.5 dark:bg-neutral-900/50">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-xs font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                  >
                    {user?.name?.[0]?.toUpperCase() ?? '?'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p
                      className="truncate text-xs font-semibold tracking-tight text-neutral-900 dark:text-neutral-100"
                      title={user?.name ?? ''}
                    >
                      {user?.name ?? '—'}
                    </p>
                    <p className="truncate text-[11px] text-neutral-500 dark:text-neutral-400" title={user?.email ?? ''}>
                      {user?.email ?? '—'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Collapse sidebar"
                  onClick={() => { setCollapsed(true) }}
                  className="mt-1 hidden lg:flex items-center justify-center gap-1.5 rounded-lg py-1 text-[11px] font-semibold text-neutral-400 hover:bg-neutral-200/50 hover:text-neutral-700 transition-colors dark:hover:bg-neutral-800 dark:hover:text-neutral-300"
                >
                  <MenuIcon />
                  <span>Collapse sidebar</span>
                </button>
              </div>
            )}
          </div>
        </aside>
      )}
      {/* Content column — sticky header + independently scrolling main. */}
      <div className="flex min-w-0 flex-col lg:h-screen lg:min-h-0 lg:overflow-y-auto">
        <header className="sticky top-0 z-30 border-b border-neutral-200/80 bg-white/80 backdrop-blur-md dark:border-neutral-800 dark:bg-surface/80">
          <div className="flex h-16 w-full items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3 min-w-0">
              {isAuthenticated && (
                <button
                  type="button"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-neutral-600 transition-colors duration-150 hover:bg-neutral-100 hover:text-neutral-900 lg:hidden dark:text-neutral-400 dark:hover:bg-neutral-800"
                  aria-label={sidebarOpen ? 'Close navigation' : 'Open navigation'}
                  aria-expanded={sidebarOpen}
                  onClick={() => {
                    setSidebarOpen(!sidebarOpen)
                  }}
                >
                  <MenuIcon />
                </button>
              )}
              {isAuthenticated && (
                <button
                  type="button"
                  className="hidden h-9 w-9 items-center justify-center rounded-xl text-neutral-600 transition-colors duration-150 hover:bg-neutral-100 hover:text-neutral-900 lg:inline-flex dark:text-neutral-400 dark:hover:bg-neutral-800"
                  aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                  aria-expanded={!collapsed}
                  onClick={() => {
                    setCollapsed(!collapsed)
                  }}
                >
                  <MenuIcon />
                </button>
              )}
              {isAuthenticated ? (
                <Link to="/" className="flex min-w-0 items-center rounded-xl lg:hidden">
                  <BrandLockup />
                </Link>
              ) : (
                <Link to="/login" className="flex min-w-0 items-center rounded-xl">
                  <BrandLockup />
                </Link>
              )}
            </div>
            <div className="flex items-center gap-2 sm:gap-3">
              {isAuthenticated ? (
                <>
                  <div className="hidden sm:flex items-center gap-2 rounded-full border border-neutral-200/80 bg-neutral-50/80 py-1 pl-1 pr-3 text-xs font-medium text-neutral-600 dark:border-neutral-800 dark:bg-neutral-900/60 dark:text-neutral-300">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-[10px] font-bold text-white">
                      {user?.name?.[0]?.toUpperCase() ?? '?'}
                    </span>
                    <span className="max-w-40 truncate">{user?.email ?? ''}</span>
                  </div>
                  <Button variant="ghost" size="sm" onClick={handleLogout} loading={signingOut}>
                    <span className="mr-1 inline-flex" aria-hidden="true">
                      <LogoutIcon />
                    </span>
                    {signingOut ? 'Signing out…' : 'Sign out'}
                  </Button>
                </>
              ) : (
                <Link
                  to="/login"
                  className="rounded-xl px-4 py-2 text-sm font-semibold text-neutral-600 transition-colors duration-150 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  Sign in
                </Link>
              )}
            </div>
          </div>
        </header>
        <main id="main-content" className="min-w-0 flex-1" tabIndex={-1}>
          {isAuthenticated ? (
            <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
              <Outlet />
            </div>
          ) : (
            <Outlet />
          )}
        </main>
      </div>
      {/* Mobile scrim */}
      {isAuthenticated && sidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-neutral-950/40 backdrop-blur-sm lg:hidden"
          onClick={() => {
            setSidebarOpen(false)
          }}
        />
      )}
    </div>
  )
}

export default AppShell
