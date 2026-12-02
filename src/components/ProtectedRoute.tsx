import { useEffect } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuthStore } from '@/store/auth'

interface ProtectedRouteProps {
  readonly children: ReactNode
}

/**
 * Render children only when authenticated; otherwise redirect to login.
 *
 * Boot restore: nothing persists in the browser, so a reload always starts
 * unauthenticated. One httpOnly-cookie refresh attempt runs on mount; when
 * it fails the user lands on login.
 */
const ProtectedRoute = function ProtectedRoute({ children }: ProtectedRouteProps): JSX.Element {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const hasHydrated = useAuthStore((state) => state.hasHydrated)
  const hydrate = useAuthStore((state) => state.hydrate)
  const location = useLocation()

  useEffect(() => {
    if (!hasHydrated) {
      hydrate()
    }
  }, [hasHydrated, hydrate])

  if (!hasHydrated) {
    return <div className="px-4 py-20 text-center text-sm text-neutral-500">Loading…</div>
  }
  if (!isAuthenticated) {
    const from = `${location.pathname}${location.search}${location.hash}`
    return <Navigate to="/login" replace state={{ from }} />
  }
  return <>{children}</>
}

export default ProtectedRoute
