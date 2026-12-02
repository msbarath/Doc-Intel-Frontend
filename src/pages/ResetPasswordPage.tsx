import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Button from '@/components/primitives/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/primitives/Card'
import ToastViewport from '@/components/ui/Toast'
import Field from '@/components/ui/Field'
import StatusMessage from '@/components/StatusMessage'
import { resetPassword } from '@/api/auth'
import { getErrorMessage } from '@/api/client'

/** Complete a password reset from the single-use link (`/reset-password?token=…`). */
const ResetPasswordPage = function ResetPasswordPage(): JSX.Element {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{ password?: string; confirm?: string }>({})
  const [done, setDone] = useState(false)

  const validate = (): boolean => {
    const next: { password?: string; confirm?: string } = {}
    if (password.length < 8) {
      next.password = 'Password must be at least 8 characters.'
    } else if (password.length > 128) {
      next.password = 'Password must be at most 128 characters.'
    } else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      next.password = 'Password must contain at least one letter and one digit.'
    }
    if (confirm !== password) {
      next.confirm = 'Passwords do not match.'
    }
    setFieldErrors(next)
    return Object.keys(next).length === 0
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (submitting || !validate()) return
    setSubmitting(true)
    setError(null)
    void resetPassword(token, password)
      .then(() => {
        setDone(true)
      })
      .catch((err: unknown) => {
        setError(getErrorMessage(err))
      })
      .finally(() => {
        setSubmitting(false)
      })
  }

  return (
    <main className="flex min-h-screen flex-col bg-neutral-50">
      <ToastViewport />
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-4 sm:px-8">
        <span className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-[15px] font-bold text-white shadow-[0_2px_8px_-1px_rgb(79_70_229/0.5)]"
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
              <p className="eyebrow">Recovery</p>
              <CardTitle className="text-xl">Set a new password</CardTitle>
              <p className="text-sm leading-6 text-neutral-500">
                Reset links are single-use and expire after an hour.
              </p>
            </CardHeader>
            <CardContent>
              {token.length === 0 && (
                <StatusMessage
                  kind="error"
                  title="Missing reset token"
                  detail="This page needs a reset link. Request a new one from the sign-in page."
                />
              )}
              {token.length > 0 && done && (
                <div className="flex flex-col gap-5">
                  <StatusMessage
                    kind="success"
                    title="Password updated"
                    detail="Sign in with your new password. All previous sessions were revoked."
                  />
                  <Link
                    to="/login"
                    className="rounded-lg py-1 text-center text-sm font-semibold text-indigo-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    Back to sign in
                  </Link>
                </div>
              )}
              {token.length > 0 && !done && (
                <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
                  <Field
                    id="reset-password"
                    label="New password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value)
                    }}
                    placeholder="At least 8 characters"
                    error={fieldErrors.password ?? null}
                    hint="8–128 characters, with at least one letter and one digit."
                  />
                  <Field
                    id="reset-confirm"
                    label="Confirm new password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={confirm}
                    onChange={(event) => {
                      setConfirm(event.target.value)
                    }}
                    placeholder="Repeat your new password"
                    error={fieldErrors.confirm ?? null}
                  />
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
                  {error != null && (
                    <StatusMessage kind="error" title="Reset failed" detail={error} />
                  )}
                  <Button
                    type="submit"
                    variant="primary"
                    loading={submitting}
                    size="lg"
                    className="w-full"
                  >
                    Set new password
                  </Button>
                  <Link
                    to="/login"
                    className="rounded-lg py-1 text-center text-sm font-semibold text-indigo-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    Back to sign in
                  </Link>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </main>
  )
}

export default ResetPasswordPage
