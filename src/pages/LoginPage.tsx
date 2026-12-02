import { useEffect, useState, type FormEvent } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import axios from 'axios'
import Button from '@/components/primitives/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/primitives/Card'
import ToastViewport from '@/components/ui/Toast'
import Field from '@/components/ui/Field'
import StatusMessage from '@/components/StatusMessage'
import { forgotPassword, getOAuthStatus, login, register, startGoogleSignIn } from '@/api/auth'
import { getErrorMessage } from '@/api/client'
import { useAuthStore } from '@/store/auth'

const readFromPath = function readFromPath(state: unknown): string {
  if (typeof state === 'object' && state !== null && 'from' in state) {
    const from = (state as { from?: unknown }).from
    if (
      typeof from === 'string' &&
      from.startsWith('/') &&
      !from.startsWith('//') &&
      !from.includes('\\') &&
      !/[\x00-\x1f\x7f]/.test(from)
    ) {
      return from
    }
  }
  return '/'
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const OAUTH_ERROR_COPY: Record<string, string> = {
  google_not_configured:
    'Google sign-in is not configured on this server. Use email sign-in or ask your administrator to configure Google OAuth.',
  invalid_state: 'Google sign-in failed a security check. Please try again.',
  google_denied: 'Google sign-in was cancelled. Please try again or use email sign-in.',
  unverified_email:
    'Your Google account email is not verified. Verify it with Google, then try again.',
  google_failed: 'Google sign-in failed. Please try again or use email sign-in.',
}

type Mode = 'login' | 'register' | 'forgot'

/** Focused sign-in / registration / password-reset for the workspace. */
const LoginPage = function LoginPage(): JSX.Element {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated)
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [rememberMe, setRememberMe] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string
    password?: string
    confirm?: string
    name?: string
  }>({})
  const [googleEnabled, setGoogleEnabled] = useState<boolean | null>(null)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [resetSent, setResetSent] = useState<{ delivery: string; detail: string } | null>(null)

  const from = readFromPath(location.state)
  const oauthError = searchParams.get('oauth_error')

  useEffect(() => {
    if (isAuthenticated) {
      void navigate(from, { replace: true })
    }
  }, [isAuthenticated, navigate, from])

  useEffect(() => {
    let cancelled = false
    void getOAuthStatus()
      .then((status) => {
        if (!cancelled) setGoogleEnabled(status.google_enabled)
      })
      .catch(() => {
        if (!cancelled) setGoogleEnabled(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const validate = (): boolean => {
    const next: { email?: string; password?: string; confirm?: string; name?: string } = {}
    if (!EMAIL_RE.test(email.trim())) {
      next.email = 'Enter a valid email address.'
    }
    if (mode === 'register' && name.trim().length === 0) {
      next.name = 'Enter your name.'
    }
    if (mode !== 'forgot') {
      if (password.length < 8) {
        next.password = 'Password must be at least 8 characters.'
      } else if (password.length > 128) {
        next.password = 'Password must be at most 128 characters.'
      } else if (
        mode === 'register' &&
        (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password))
      ) {
        next.password = 'Password must contain at least one letter and one digit.'
      }
      if (mode === 'register' && confirm !== password) {
        next.confirm = 'Passwords do not match.'
      }
    }
    setFieldErrors(next)
    return Object.keys(next).length === 0
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (submitting || !validate()) return
    setSubmitting(true)
    setError(null)
    if (mode === 'forgot') {
      void forgotPassword(email.trim())
        .then((result) => {
          setResetSent({ delivery: result.delivery, detail: result.detail })
        })
        .catch((err: unknown) => {
          setError(getErrorMessage(err))
        })
        .finally(() => {
          setSubmitting(false)
        })
      return
    }
    const action =
      mode === 'login'
        ? login({ email: email.trim(), password, rememberMe })
        : register({ email: email.trim(), password, name: name.trim(), rememberMe })
    void action
      .then(() => {
        void navigate(from, { replace: true })
      })
      .catch((err: unknown) => {
        // The account already exists (e.g. a previous signup that never
        // completed sign-in): switch to sign-in with the email kept.
        if (mode === 'register' && axios.isAxiosError(err) && err.response?.status === 409) {
          setMode('login')
          setConfirm('')
          setError('An account with this email already exists. Please sign in.')
          return
        }
        setError(getErrorMessage(err))
      })
      .finally(() => {
        setSubmitting(false)
      })
  }

  const handleGoogle = (): void => {
    if (googleBusy || googleEnabled !== true) return
    setGoogleBusy(true)
    setError(null)
    void startGoogleSignIn(from).catch((err: unknown) => {
      setGoogleBusy(false)
      setError(getErrorMessage(err))
    })
  }

  const switchMode = (next: Mode): void => {
    setMode(next)
    setError(null)
    setFieldErrors({})
    setConfirm('')
    setResetSent(null)
    if (oauthError != null) {
      const params = new URLSearchParams(searchParams)
      params.delete('oauth_error')
      setSearchParams(params, { replace: true })
    }
  }

  const heading =
    mode === 'login' ? 'Sign in' : mode === 'register' ? 'Create account' : 'Reset password'
  const eyebrow = mode === 'login' ? 'Welcome back' : mode === 'register' ? 'Get started' : 'Recovery'
  const description =
    mode === 'login'
      ? 'Access your document workspace and research assistant.'
      : mode === 'register'
        ? 'Set up your workspace to upload documents and ask grounded questions.'
        : 'Enter your account email and we will send a single-use reset link.'
  const submitLabel =
    mode === 'login' ? 'Sign in' : mode === 'register' ? 'Create account' : 'Send reset link'

  return (
    <main className="flex min-h-screen flex-col bg-gradient-to-br from-slate-50 via-white to-indigo-50/40">
      {/* Toasts must be visible here too: /login renders outside AppShell. */}
      <ToastViewport />
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-6 py-4 sm:px-8">
        <span className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-[15px] font-bold text-white shadow-[0_4px_14px_-2px_rgb(79_70_229/0.55)]"
          >
            D
          </span>
          <span className="flex flex-col leading-none">
            <span className="text-[15px] font-bold tracking-tight text-neutral-900">
              Document Intelligence
            </span>
            <span className="mt-0.5 text-[11px] font-medium tracking-wide text-neutral-400">
              Research workspace
            </span>
          </span>
        </span>
      </div>
      <div className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-md animate-rise-in">
          <Card className="shadow-float">
            <CardHeader className="pb-5">
              <p className="eyebrow">{eyebrow}</p>
              <CardTitle className="text-xl">{heading}</CardTitle>
              <p className="text-sm leading-6 text-neutral-500">{description}</p>
            </CardHeader>
            <CardContent>
              {oauthError != null && OAUTH_ERROR_COPY[oauthError] != null && (
                <div className="mb-5">
                  <StatusMessage
                    kind="error"
                    title="Google sign-in failed"
                    detail={OAUTH_ERROR_COPY[oauthError]}
                  />
                </div>
              )}
              {mode === 'forgot' && resetSent != null ? (
                <div className="flex flex-col gap-5">
                  <StatusMessage kind="success" title="Check your email" detail={resetSent.detail} />
                  {resetSent.delivery === 'dev-inbox' && (
                    <p className="rounded-xl border border-neutral-200/70 bg-white px-4 py-3 text-[13px] leading-5 text-neutral-500">
                      This server runs in development mode, so no external email was sent. The
                      reset link was recorded in the server development inbox.
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      switchMode('login')
                    }}
                    className="rounded-lg py-1 text-sm font-semibold text-indigo-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    Back to sign in
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
                  <Field
                    id="auth-email"
                    label="Email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value)
                    }}
                    placeholder="you@example.com"
                    error={fieldErrors.email ?? null}
                  />
                  {mode === 'register' && (
                    <Field
                      id="auth-name"
                      label="Name"
                      type="text"
                      required
                      autoComplete="name"
                      value={name}
                      onChange={(event) => {
                        setName(event.target.value)
                      }}
                      placeholder="Your name"
                      error={fieldErrors.name ?? null}
                    />
                  )}
                  {mode !== 'forgot' && (
                    <>
                      <Field
                        id="auth-password"
                        label="Password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                        value={password}
                        onChange={(event) => {
                          setPassword(event.target.value)
                        }}
                        placeholder="At least 8 characters"
                        error={fieldErrors.password ?? null}
                        hint={
                          mode === 'register'
                            ? '8–128 characters, with at least one letter and one digit.'
                            : undefined
                        }
                      />
                      {mode === 'register' && (
                        <Field
                          id="auth-confirm"
                          label="Confirm password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          autoComplete="new-password"
                          value={confirm}
                          onChange={(event) => {
                            setConfirm(event.target.value)
                          }}
                          placeholder="Repeat your password"
                          error={fieldErrors.confirm ?? null}
                        />
                      )}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-neutral-600">
                          <input
                            type="checkbox"
                            checked={showPassword}
                            onChange={(event) => {
                              setShowPassword(event.target.checked)
                            }}
                            className="h-4 w-4 rounded border-neutral-300 accent-indigo-600"
                          />
                          Show password
                        </label>
                        <label
                          className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-neutral-600"
                          title="Keep me signed in on this device (persistent cookie). Unchecked ends the session when the browser closes."
                        >
                          <input
                            type="checkbox"
                            checked={rememberMe}
                            onChange={(event) => {
                              setRememberMe(event.target.checked)
                            }}
                            className="h-4 w-4 rounded border-neutral-300 accent-indigo-600"
                          />
                          Remember me
                        </label>
                      </div>
                      {mode === 'login' && (
                        <p className="-mt-2 text-[13px] leading-5 text-neutral-500">
                          Unchecked, your session ends when the browser closes and expires
                          server-side within a day. Checked keeps you signed in longer on this
                          device.
                        </p>
                      )}
                    </>
                  )}
                  {error != null && (
                    <StatusMessage kind="error" title="Authentication failed" detail={error} />
                  )}
                  <Button
                    type="submit"
                    variant="primary"
                    loading={submitting}
                    size="lg"
                    className="w-full"
                  >
                    {submitLabel}
                  </Button>
                  {mode !== 'forgot' && (
                    <>
                      <div className="flex items-center gap-3" aria-hidden="true">
                        <span className="h-px flex-1 bg-neutral-200" />
                        <span className="text-xs font-medium text-neutral-400">or</span>
                        <span className="h-px flex-1 bg-neutral-200" />
                      </div>
                      <Button
                        type="button"
                        variant="default"
                        size="lg"
                        className="w-full"
                        onClick={handleGoogle}
                        loading={googleBusy}
                        disabled={googleEnabled !== true}
                        title={
                          googleEnabled === false
                            ? 'Google sign-in is not configured on this server'
                            : 'Sign in with Google'
                        }
                      >
                        Sign in with Google
                      </Button>
                      {googleEnabled === false && (
                        <p className="-mt-2 text-center text-[13px] leading-5 text-neutral-500">
                          Google sign-in is not configured on this server — use email sign-in.
                        </p>
                      )}
                    </>
                  )}
                  <div className="flex flex-col items-center gap-1.5 border-t border-neutral-100 pt-4">
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          switchMode('forgot')
                        }}
                        className="rounded-lg py-1 text-sm font-semibold text-indigo-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                      >
                        Forgot password?
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        switchMode(mode === 'login' ? 'register' : 'login')
                      }}
                      className="rounded-lg py-1 text-sm font-semibold text-indigo-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      {mode === 'login'
                        ? 'Need an account? Register'
                        : mode === 'register'
                          ? 'Have an account? Sign in'
                          : 'Back to sign in'}
                    </button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>
          <p className="mt-6 text-center text-[13px] leading-5 text-neutral-400">
            Grounded answers with inline citations — no hallucinations.
          </p>
        </div>
      </div>
    </main>
  )
}

export default LoginPage
