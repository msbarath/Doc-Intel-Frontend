import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  changePassword,
  forgotPassword,
  getOAuthStatus,
  listSessions,
  login,
  logout,
  refreshSession,
  register,
  resetPassword,
  revokeOtherSessions,
  revokeSession,
  startGoogleSignIn,
} from '@/api/auth'
import apiClient, { performRefresh } from '@/api/client'
import { useAuthStore } from '@/store/auth'

vi.mock('@/api/client', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
    delete: vi.fn(),
  },
  performRefresh: vi.fn(),
}))

const mockedPost = vi.mocked(apiClient.post)
const mockedGet = vi.mocked(apiClient.get)
const mockedDelete = vi.mocked(apiClient.delete)
const mockedPerformRefresh = vi.mocked(performRefresh)

const TOKENS = {
  access_token: 'access-123',
  token_type: 'bearer',
} as const

const PROFILE = {
  id: 'u-1',
  email: 'ada@example.com',
  name: 'Ada',
  is_active: true,
  is_admin: false,
  created_at: '2026-01-01T00:00:00Z',
} as const

describe('auth api token handoff', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useAuthStore.getState().clearAuth()
    mockedPost.mockResolvedValue({ data: TOKENS } as never)
    mockedGet.mockResolvedValue({ data: PROFILE } as never)
  })

  it('register sends the fresh access token on GET /auth/me', async () => {
    await register({ email: 'ada@example.com', password: 'password123', name: 'Ada' })

    expect(mockedPost).toHaveBeenCalledWith('/auth/register', expect.anything() as unknown)
    expect(mockedGet.mock.calls).toHaveLength(1)
    const [url, config] = mockedGet.mock.calls[0] as readonly [
      string,
      { readonly headers?: Record<string, string> }?,
    ]
    expect(url).toBe('/auth/me')
    expect(config?.headers?.['Authorization']).toBe(`Bearer ${TOKENS.access_token}`)
    const state = useAuthStore.getState()
    expect(state.isAuthenticated).toBe(true)
    expect(state.accessToken).toBe(TOKENS.access_token)
    expect(state.user?.email).toBe(PROFILE.email)
  })

  it('login sends the fresh access token on GET /auth/me', async () => {
    await login({ email: 'ada@example.com', password: 'password123' })

    expect(mockedPost).toHaveBeenCalledWith('/auth/login', expect.anything() as unknown)
    expect(mockedGet.mock.calls).toHaveLength(1)
    const [url, config] = mockedGet.mock.calls[0] as readonly [
      string,
      { readonly headers?: Record<string, string> }?,
    ]
    expect(url).toBe('/auth/me')
    expect(config?.headers?.['Authorization']).toBe(`Bearer ${TOKENS.access_token}`)
    const state = useAuthStore.getState()
    expect(state.isAuthenticated).toBe(true)
    expect(state.accessToken).toBe(TOKENS.access_token)
    // Refresh JWT never touches page JS: no persisted refresh token.
    expect((state as unknown as Record<string, unknown>)['refreshToken']).toBeUndefined()
  })

  it('logout posts an empty body (cookie carries refresh) and clears state', async () => {
    useAuthStore.getState().setAuth(
      { id: 'u-1', email: 'ada@example.com', name: 'Ada' },
      { accessToken: 'access-123' },
    )
    mockedPost.mockResolvedValue({ data: {} } as never)

    await logout()

    expect(mockedPost).toHaveBeenCalledWith('/auth/logout', {})
    expect(useAuthStore.getState().isAuthenticated).toBe(false)
  })

  it('refreshSession restores access token from the httpOnly cookie', async () => {
    useAuthStore.setState({
      user: { id: 'u-1', email: 'ada@example.com', name: 'Ada' },
      accessToken: null,
      isAuthenticated: false,
      hasHydrated: true,
    })
    mockedPerformRefresh.mockResolvedValue({ access_token: TOKENS.access_token })

    const restored = await refreshSession()

    expect(restored).toBe(true)
    expect(mockedPerformRefresh).toHaveBeenCalled()
    expect(useAuthStore.getState().accessToken).toBe(TOKENS.access_token)
    expect(useAuthStore.getState().isAuthenticated).toBe(true)
  })

  it('refreshSession returns false when the cookie is gone', async () => {
    mockedPerformRefresh.mockRejectedValueOnce(
      Object.assign(new Error('Unauthorized'), { response: { status: 401 } }),
    )

    const restored = await refreshSession()

    expect(restored).toBe(false)
  })

  it('login forwards remember_me to the backend', async () => {
    await login({ email: 'ada@example.com', password: 'password123', rememberMe: true })

    expect(mockedPost).toHaveBeenCalledWith(
      '/auth/login',
      expect.objectContaining({ remember_me: true }) as unknown,
    )
  })

  it('register defaults remember_me to false', async () => {
    await register({ email: 'ada@example.com', password: 'password123', name: 'Ada' })

    expect(mockedPost).toHaveBeenCalledWith(
      '/auth/register',
      expect.objectContaining({ remember_me: false }) as unknown,
    )
  })

  it('forgotPassword posts the email and returns the delivery envelope', async () => {
    const envelope = { status: 'ok', delivery: 'dev-inbox', detail: 'Development mode.' }
    mockedPost.mockResolvedValue({ data: envelope } as never)

    const result = await forgotPassword('ada@example.com')

    expect(mockedPost).toHaveBeenCalledWith('/auth/forgot-password', { email: 'ada@example.com' })
    expect(result.delivery).toBe('dev-inbox')
  })

  it('resetPassword posts token + new_password', async () => {
    mockedPost.mockResolvedValue({ data: { status: 'ok' } } as never)

    await resetPassword('tok-123', 'new-pass-123')

    expect(mockedPost).toHaveBeenCalledWith('/auth/reset-password', {
      token: 'tok-123',
      new_password: 'new-pass-123',
    })
  })

  it('changePassword posts current + new passwords', async () => {
    mockedPost.mockResolvedValue({ data: {} } as never)

    await changePassword('old-pass-123', 'new-pass-123')

    expect(mockedPost).toHaveBeenCalledWith('/auth/change-password', {
      current_password: 'old-pass-123',
      new_password: 'new-pass-123',
    })
  })

  it('sessions helpers hit the right endpoints', async () => {
    mockedGet.mockResolvedValue({ data: { items: [] } } as never)
    mockedDelete.mockResolvedValue({ data: { revoked: 2 } } as never)

    await listSessions()
    expect(mockedGet).toHaveBeenCalledWith('/auth/sessions')
    await revokeSession('session-id-1')
    expect(mockedDelete).toHaveBeenCalledWith('/auth/sessions/session-id-1')
    const revoked = await revokeOtherSessions()
    expect(mockedDelete).toHaveBeenCalledWith('/auth/sessions')
    expect(revoked).toBe(2)
  })

  it('getOAuthStatus returns provider availability', async () => {
    mockedGet.mockResolvedValue({ data: { google_enabled: false } } as never)

    const status = await getOAuthStatus()

    expect(mockedGet).toHaveBeenCalledWith('/auth/oauth-status')
    expect(status.google_enabled).toBe(false)
  })

  it('startGoogleSignIn redirects to the backend consent URL', async () => {
    mockedGet.mockResolvedValue({
      data: { authorization_url: 'https://accounts.google.com/o/oauth2/auth?x=1' },
    } as never)
    Object.defineProperty(window, 'location', { value: { href: '' }, writable: true })

    await startGoogleSignIn('/graph')

    expect(mockedGet).toHaveBeenCalledWith(
      '/auth/google/url',
      expect.objectContaining({ params: { next: '/graph' } }) as unknown,
    )
    expect(window.location.href).toBe('https://accounts.google.com/o/oauth2/auth?x=1')
  })
})
