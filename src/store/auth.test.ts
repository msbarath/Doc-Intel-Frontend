import { describe, expect, it, beforeEach, vi } from 'vitest'
import { useAuthStore } from '@/store/auth'
import { refreshSession } from '@/api/auth'

vi.mock('@/api/auth', () => ({
  refreshSession: vi.fn(() => Promise.resolve(false)),
}))

describe('useAuthStore', () => {
  beforeEach(() => {
    useAuthStore.getState().clearAuth()
    useAuthStore.setState({ hasHydrated: false })
  })

  it('starts unauthenticated', () => {
    const state = useAuthStore.getState()
    expect(state.isAuthenticated).toBe(false)
    expect(state.user).toBeNull()
    expect(state.accessToken).toBeNull()
  })

  it('setAuth populates user and access token (no refresh token stored)', () => {
    useAuthStore.getState().setAuth(
      { id: 'u-1', email: 'ada@example.com', name: 'Ada' },
      { accessToken: 'access' },
    )
    const state = useAuthStore.getState()
    expect(state.isAuthenticated).toBe(true)
    expect(state.user?.email).toBe('ada@example.com')
    expect(state.accessToken).toBe('access')
    expect((state as unknown as Record<string, unknown>)['refreshToken']).toBeUndefined()
  })

  it('clearAuth resets to the initial state', () => {
    useAuthStore.getState().setAuth(
      { id: 'u-1', email: 'ada@example.com', name: 'Ada' },
      { accessToken: 'access' },
    )
    useAuthStore.getState().clearAuth()
    const state = useAuthStore.getState()
    expect(state.isAuthenticated).toBe(false)
    expect(state.user).toBeNull()
    expect(state.accessToken).toBeNull()
  })

  it('setAccessToken updates the access token without dropping the user', () => {
    useAuthStore.getState().setAuth(
      { id: 'u-1', email: 'ada@example.com', name: 'Ada' },
      { accessToken: 'old-access' },
    )
    useAuthStore.getState().setAccessToken('new-access')
    const state = useAuthStore.getState()
    expect(state.accessToken).toBe('new-access')
    expect(state.user?.email).toBe('ada@example.com')
    expect(state.isAuthenticated).toBe(true)
  })

  it('setAccessToken without a user stays unauthenticated', () => {
    useAuthStore.getState().setAccessToken('orphan-access')
    const state = useAuthStore.getState()
    expect(state.isAuthenticated).toBe(false)
    expect(state.accessToken).toBe('orphan-access')
  })

  it('setAuth rejects empty-string tokens as unauthenticated', () => {
    useAuthStore.getState().setAuth(
      { id: 'u-1', email: 'ada@example.com', name: 'Ada' },
      { accessToken: '' },
    )
    const state = useAuthStore.getState()
    expect(state.isAuthenticated).toBe(false)
    expect(state.accessToken).toBeNull()
  })

  it('hydrate attempts one cookie refresh and marks hydrated', async () => {
    useAuthStore.getState().hydrate()
    await vi.waitFor(() => {
      expect(useAuthStore.getState().hasHydrated).toBe(true)
    })
    expect(vi.mocked(refreshSession)).toHaveBeenCalled()
  })

  it('persists nothing in browser storage', () => {
    useAuthStore.getState().setAuth(
      { id: 'u-1', email: 'ada@example.com', name: 'Ada' },
      { accessToken: 'access' },
    )
    expect(localStorage.length).toBe(0)
    expect('persist' in useAuthStore).toBe(false)
  })
})
