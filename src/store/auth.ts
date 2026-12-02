import { create } from 'zustand'
import { refreshSession } from '@/api/auth'

export interface AuthUser {
  readonly id: string
  readonly email: string
  readonly name: string
}

export interface AuthTokens {
  readonly accessToken: string
}

export interface AuthState {
  readonly user: AuthUser | null
  readonly accessToken: string | null
  readonly isAuthenticated: boolean
  readonly hasHydrated: boolean
  readonly setAuth: (user: AuthUser, tokens: AuthTokens) => void
  readonly setAccessToken: (accessToken: string) => void
  readonly clearAuth: () => void
  readonly hydrate: () => void
}

// Session model: refresh JWT lives ONLY in the httpOnly cookie (never in
// page JS, never in any storage). The access JWT lives in memory only and is
// lost on reload — restored via POST /auth/refresh with cookies. The user
// profile is refetched from GET /auth/me during that restore, so NOTHING
// about the session persists in the browser. XSS JavaScript can therefore
// steal at most a short-lived (15m) access token from memory.
const initial = {
  user: null as AuthUser | null,
  accessToken: null as string | null,
  isAuthenticated: false,
  hasHydrated: false,
}

let hydrateInFlight: Promise<boolean> | null = null

export const useAuthStore = create<AuthState>()((set): AuthState => ({
  ...initial,
  setAuth: (user: AuthUser, tokens: AuthTokens): void => {
    // Guard against persisting empty-string tokens as authenticated.
    if (
      user.id.length === 0 ||
      user.email.length === 0 ||
      tokens.accessToken.length === 0
    ) {
      set({ ...initial, hasHydrated: useAuthStore.getState().hasHydrated })
      return
    }
    set({
      user,
      accessToken: tokens.accessToken,
      isAuthenticated: true,
      hasHydrated: useAuthStore.getState().hasHydrated,
    })
  },
  setAccessToken: (accessToken: string): void => {
    if (accessToken.length === 0) {
      return
    }
    const user = useAuthStore.getState().user
    set({
      accessToken,
      isAuthenticated: user != null,
      hasHydrated: useAuthStore.getState().hasHydrated,
    })
  },
  clearAuth: (): void => {
    set({
      ...initial,
      hasHydrated: useAuthStore.getState().hasHydrated,
    })
  },
  hydrate: (): void => {
    // Boot restore: single cookie-refresh attempt (shared singleflight, so
    // concurrent mounts/tabs collapse onto one request), then mark hydrated
    // whether or not a session existed. Never throws.
    if (hydrateInFlight != null) {
      void hydrateInFlight.finally(() => {
        useAuthStore.setState({ hasHydrated: true })
      })
      return
    }
    hydrateInFlight = refreshSession().finally(() => {
      hydrateInFlight = null
      useAuthStore.setState({ hasHydrated: true })
    })
    void hydrateInFlight
  },
}))

export default useAuthStore
