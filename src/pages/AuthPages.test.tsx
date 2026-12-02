import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import '@testing-library/jest-dom/vitest'
import LoginPage from '@/pages/LoginPage'
import ResetPasswordPage from '@/pages/ResetPasswordPage'

vi.mock('@/api/auth', () => ({
  login: vi.fn(() => new Promise<never>(() => {})),
  register: vi.fn(() => new Promise<never>(() => {})),
  logout: vi.fn(() => Promise.resolve()),
  fetchMe: vi.fn(() => new Promise<never>(() => {})),
  forgotPassword: vi.fn(() =>
    Promise.resolve({
      status: 'ok',
      delivery: 'dev-inbox',
      detail: 'Development mode: no email was sent.',
    }),
  ),
  resetPassword: vi.fn(() => Promise.resolve({ status: 'ok' })),
  changePassword: vi.fn(() => Promise.resolve()),
  listSessions: vi.fn(() => Promise.resolve({ items: [] })),
  revokeSession: vi.fn(() => Promise.resolve()),
  revokeOtherSessions: vi.fn(() => Promise.resolve(0)),
  getOAuthStatus: vi.fn(() => Promise.resolve({ google_enabled: false })),
  startGoogleSignIn: vi.fn(() => Promise.resolve()),
}))

vi.mock('@/api/client', () => ({
  default: { post: vi.fn(), get: vi.fn(), delete: vi.fn() },
  getErrorMessage: (err: unknown): string => (err instanceof Error ? err.message : 'Request failed'),
}))

const renderLogin = function renderLogin(initialPath = '/login'): ReturnType<typeof render> {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <LoginPage />
    </MemoryRouter>,
  )
}

describe('LoginPage auth completeness', () => {
  it('renders email, password, remember-me, and forgot-password controls', () => {
    renderLogin()

    expect(screen.getByLabelText(/email/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/^password/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/remember me/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /forgot password\?/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /sign in with google/i })).toBeInTheDocument()
  })

  it('explains that Google sign-in is unconfigured instead of faking it', async () => {
    renderLogin()

    await waitFor(() => {
      expect(screen.getByText(/google sign-in is not configured/i)).toBeInTheDocument()
    })
    expect(screen.getByRole('button', { name: /sign in with google/i })).toBeDisabled()
  })

  it('shows the forgot-password form and sends the reset link', async () => {
    const { forgotPassword } = await import('@/api/auth')
    renderLogin()

    fireEvent.click(screen.getByRole('button', { name: /forgot password\?/i }))
    expect(screen.getByRole('button', { name: /send reset link/i })).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'ada@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: /send reset link/i }))

    await waitFor(() => {
      expect(forgotPassword).toHaveBeenCalledWith('ada@example.com')
    })
    await waitFor(() => {
      expect(screen.getByText(/check your email/i)).toBeInTheDocument()
    })
  })

  it('surfaces Google OAuth failures from the redirect query param', () => {
    renderLogin('/login?oauth_error=google_not_configured')

    expect(screen.getByText(/google sign-in failed/i)).toBeInTheDocument()
    expect(screen.getByText(/not configured on this server/i)).toBeInTheDocument()
  })
})

describe('ResetPasswordPage', () => {
  it('asks for a reset link when the token is missing', () => {
    render(
      <MemoryRouter initialEntries={['/reset-password']}>
        <ResetPasswordPage />
      </MemoryRouter>,
    )

    expect(screen.getByText(/missing reset token/i)).toBeInTheDocument()
  })

  it('validates the new password before submitting', async () => {
    const { resetPassword } = await import('@/api/auth')
    render(
      <MemoryRouter initialEntries={['/reset-password?token=tok-123']}>
        <ResetPasswordPage />
      </MemoryRouter>,
    )

    fireEvent.change(screen.getByLabelText(/^new password/i), { target: { value: 'short' } })
    fireEvent.change(screen.getByLabelText(/confirm new password/i), { target: { value: 'short' } })
    fireEvent.click(screen.getByRole('button', { name: /set new password/i }))

    expect(screen.getByText(/at least 8 characters/i)).toBeInTheDocument()
    expect(resetPassword).not.toHaveBeenCalled()
  })
})
