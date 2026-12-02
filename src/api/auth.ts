import apiClient, { performRefresh } from '@/api/client'
import type {
  ApiSessionList,
  ApiUser,
  ForgotPasswordResponse,
  OAuthStatus,
  TokenResponse,
} from '@/api/types'
import { useAuthStore } from '@/store/auth'

interface AuthPayload {
  readonly email: string
  readonly password: string
  readonly name?: string
  readonly rememberMe?: boolean
}

/**
 * Register, then fetch the profile to populate the store.
 *
 * Cookie flow: the refresh JWT arrives as an httpOnly `Set-Cookie` (never in
 * JSON, never in page JS). Only the short-lived access token is read here
 * and kept in memory; the profile (non-sensitive) is persisted.
 */
export const register = async function register(payload: AuthPayload): Promise<void> {
  const body = {
    email: payload.email,
    password: payload.password,
    name: payload.name,
    remember_me: payload.rememberMe ?? false,
  }
  const tokens = (await apiClient.post<TokenResponse>('/auth/register', body)).data
  // The request interceptor reads the access token from the store, which is
  // still empty here, so attach the freshly-issued token explicitly.
  // Otherwise GET /auth/me returns 401 and surfaces as "session expired".
  try {
    const user = (
      await apiClient.get<ApiUser>('/auth/me', {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      })
    ).data
    useAuthStore.getState().setAuth(
      { id: user.id, email: user.email, name: user.name },
      { accessToken: tokens.access_token },
    )
  } catch (profileError: unknown) {
    // Avoid orphan server sessions: revoke via the cookie (httpOnly refresh
    // is sent automatically with `withCredentials`).
    try {
      await apiClient.post('/auth/logout', {})
    } catch {
      // Best-effort cleanup; surface the original profile error below.
    }
    throw profileError
  }
}

/**
 * Log in with email + password and populate the store.
 *
 * Cookie flow: refresh JWT in httpOnly cookie, access token in memory only.
 */
export const login = async function login(payload: AuthPayload): Promise<void> {
  const body = {
    email: payload.email,
    password: payload.password,
    remember_me: payload.rememberMe ?? false,
  }
  const tokens = (await apiClient.post<TokenResponse>('/auth/login', body)).data
  // Same explicit-header requirement as register: the store has no token yet.
  try {
    const user = (
      await apiClient.get<ApiUser>('/auth/me', {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      })
    ).data
    useAuthStore.getState().setAuth(
      { id: user.id, email: user.email, name: user.name },
      { accessToken: tokens.access_token },
    )
  } catch (profileError: unknown) {
    try {
      await apiClient.post('/auth/logout', {})
    } catch {
      // Best-effort cleanup; surface the original profile error below.
    }
    throw profileError
  }
}

/**
 * Restore a session on boot using the httpOnly refresh cookie.
 *
 * Goes through the shared refresh singleflight so boot restore can never
 * race the 401 interceptor (or a second tab) into a rotation replay.
 * Returns true when a live access token was obtained (and the store updated),
 * false otherwise. Never throws — callers treat false as "stay on login".
 */
export const refreshSession = async function refreshSession(): Promise<boolean> {
  try {
    const tokens = await performRefresh()
    const store = useAuthStore.getState()
    if (store.user != null) {
      store.setAccessToken(tokens.access_token)
      return true
    }
    const user = (
      await apiClient.get<ApiUser>('/auth/me', {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      })
    ).data
    store.setAuth(
      { id: user.id, email: user.email, name: user.name },
      { accessToken: tokens.access_token },
    )
    return true
  } catch {
    return false
  }
}

/**
 * Revoke the refresh cookie server-side, then clear local state.
 * The cookie is sent automatically (`withCredentials`); no token in the body.
 */
export const logout = async function logout(): Promise<void> {
  try {
    await apiClient.post('/auth/logout', {})
  } finally {
    useAuthStore.getState().clearAuth()
  }
}

/** Fetch the current user profile. */
export const fetchMe = async function fetchMe(): Promise<ApiUser> {
  return (await apiClient.get<ApiUser>('/auth/me')).data
}

/**
 * Request a password-reset link. The backend responds identically for known
 * and unknown emails (no account enumeration); `delivery` tells the UI
 * whether a real email was sent (`email`) or the link went to the server
 * development inbox (`dev-inbox`, standalone/dev only).
 */
export const forgotPassword = async function forgotPassword(
  email: string,
): Promise<ForgotPasswordResponse> {
  return (await apiClient.post<ForgotPasswordResponse>('/auth/forgot-password', { email })).data
}

/** Complete a password reset with the single-use token from the reset link. */
export const resetPassword = async function resetPassword(
  token: string,
  newPassword: string,
): Promise<ForgotPasswordResponse> {
  return (
    await apiClient.post<ForgotPasswordResponse>('/auth/reset-password', {
      token,
      new_password: newPassword,
    })
  ).data
}

/**
 * Change the password (current password required). All sessions are revoked
 * server-side, so callers must clear local auth state and redirect to login.
 */
export const changePassword = async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  await apiClient.post('/auth/change-password', {
    current_password: currentPassword,
    new_password: newPassword,
  })
}

/** List the caller's sign-in sessions (no token material is ever exposed). */
export const listSessions = async function listSessions(): Promise<ApiSessionList> {
  return (await apiClient.get<ApiSessionList>('/auth/sessions')).data
}

/** Revoke one session by id (404 when unknown or owned by someone else). */
export const revokeSession = async function revokeSession(sessionId: string): Promise<void> {
  await apiClient.delete(`/auth/sessions/${sessionId}`)
}

/** Revoke every session except the current one. Returns the revoked count. */
export const revokeOtherSessions = async function revokeOtherSessions(): Promise<number> {
  const data = (await apiClient.delete<{ revoked: number }>('/auth/sessions')).data
  return data.revoked
}

/** Public OAuth availability (configuration only, no secrets). */
export const getOAuthStatus = async function getOAuthStatus(): Promise<OAuthStatus> {
  return (await apiClient.get<OAuthStatus>('/auth/oauth-status')).data
}

/** Fetch the Google consent URL, then redirect the browser to it. */
export const startGoogleSignIn = async function startGoogleSignIn(nextPath: string): Promise<void> {
  const data = (
    await apiClient.get<{ authorization_url: string }>('/auth/google/url', {
      params: { next: nextPath },
    })
  ).data
  const target = data.authorization_url
  if (!target || (!target.startsWith('https://') && !target.startsWith('http://localhost'))) {
    throw new Error('Invalid OAuth authorization URL returned by server')
  }
  window.location.href = target
}
