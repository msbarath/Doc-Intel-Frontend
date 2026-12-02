import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import axios from 'axios'
import '@testing-library/jest-dom/vitest'
import LoginPage from '@/pages/LoginPage'
import { login as mockLogin, register as mockRegister } from '@/api/auth'

vi.mock('@/api/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  forgotPassword: vi.fn(() => Promise.resolve({ status: 'ok', delivery: 'dev-inbox', detail: '' })),
  getOAuthStatus: vi.fn(() => Promise.resolve({ google_enabled: false })),
  startGoogleSignIn: vi.fn(() => Promise.resolve()),
}))

const renderLogin = function renderLogin(): void {
  render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  )
}

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders the sign-in form', () => {
    renderLogin()
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /sign in$/i })).toBeInTheDocument()
  })

  it('toggles to registration and shows the name field', () => {
    renderLogin()
    fireEvent.click(screen.getByRole('button', { name: /need an account/i }))
    expect(screen.getByLabelText(/name/i)).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /create account/i }),
    ).toBeInTheDocument()
  })

  it('requires password length of at least 8', () => {
    renderLogin()
    expect(screen.getByLabelText('Password')).toHaveAttribute('minLength', '8')
  })

  it('validates matching passwords before submitting', () => {
    renderLogin()
    fireEvent.click(screen.getByRole('button', { name: /need an account/i }))
    fireEvent.change(screen.getByLabelText(/name/i), { target: { value: 'Ada' } })
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'ada@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password123' } })
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'different99' } })
    fireEvent.click(screen.getByRole('button', { name: /create account/i }))
    expect(screen.getByText(/passwords do not match/i)).toBeInTheDocument()
    expect(mockRegister).not.toHaveBeenCalled()
  })

  it('switches to sign-in when the email is already registered', async () => {
    const conflict = new axios.AxiosError('Conflict')
    conflict.response = {
      data: { detail: 'Email is already registered' },
      status: 409,
      statusText: 'Conflict',
      headers: {},
      config: {},
    } as never
    vi.mocked(mockRegister).mockRejectedValueOnce(conflict)
    renderLogin()
    fireEvent.click(screen.getByRole('button', { name: /need an account/i }))
    fireEvent.change(screen.getByLabelText(/name/i), { target: { value: 'Ada' } })
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'ada@example.com' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password123' } })
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'password123' } })
    fireEvent.click(screen.getByRole('button', { name: /create account/i }))
    expect(await screen.findByText(/already exists. Please sign in./i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /sign in$/i })).toBeInTheDocument()
    // Email is kept so the user can sign in immediately.
    expect(screen.getByLabelText(/email/i)).toHaveValue('ada@example.com')
  })

  it('blocks invalid emails before calling the API', () => {
    renderLogin()
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'not-an-email' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password123' } })
    fireEvent.click(screen.getByRole('button', { name: /sign in$/i }))
    expect(screen.getByText(/valid email/i)).toBeInTheDocument()
    expect(mockLogin).not.toHaveBeenCalled()
  })
})
