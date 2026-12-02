import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import PageHeader from '@/components/ui/PageHeader'
import Page from '@/components/ui/Page'
import Button from '@/components/primitives/Button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/primitives/Card'
import Field from '@/components/ui/Field'
import {
  changePassword,
  fetchMe,
  listSessions,
  revokeOtherSessions,
  revokeSession,
} from '@/api/auth'
import { logout } from '@/api/auth'
import type { ApiSession } from '@/api/types'
import apiClient, { getErrorMessage } from '@/api/client'
import { useAuthStore } from '@/store/auth'
import { useUiStore } from '@/store/ui'
import { useHistoryStore } from '@/store/history'
import StatusMessage from '@/components/StatusMessage'

interface BackendMeta {
  readonly name?: string
  readonly status?: string
  readonly version?: string
}

/** Account settings — profile, session, and local preferences. */
const SettingsPage = function SettingsPage(): JSX.Element {
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)
  const notify = useUiStore((state) => state.notify)
  const confirm = useUiStore((state) => state.confirm)
  const clearHistory = useHistoryStore((state) => state.clear)
  const [refreshing, setRefreshing] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [backendMeta, setBackendMeta] = useState<BackendMeta | null>(null)
  const [backendMetaError, setBackendMetaError] = useState<string | null>(null)
  const [metaNonce, setMetaNonce] = useState(0)
  const queryClient = useQueryClient()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [changing, setChanging] = useState(false)
  const [changeError, setChangeError] = useState<string | null>(null)
  const [changeFieldErrors, setChangeFieldErrors] = useState<{
    current?: string
    next?: string
    confirm?: string
  }>({})
  const [sessionsError, setSessionsError] = useState<string | null>(null)
  const [revokingId, setRevokingId] = useState<string | null>(null)
  const [revokingOthers, setRevokingOthers] = useState(false)

  const sessionsQuery = useQuery({
    queryKey: ['sessions'],
    queryFn: listSessions,
    staleTime: 15000,
  })

  useEffect(() => {
    let cancelled = false
    setBackendMetaError(null)
    void apiClient
      .get<BackendMeta>('/auth/meta')
      .then((response) => {
        if (!cancelled) setBackendMeta(response.data)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setBackendMeta(null)
          setBackendMetaError(getErrorMessage(err))
        }
      })
    return () => {
      cancelled = true
    }
  }, [metaNonce])

  const handleRefreshProfile = (): void => {
    setRefreshing(true)
    setProfileError(null)
    void fetchMe()
      .then((profile) => {
        const accessToken = useAuthStore.getState().accessToken
        if (accessToken == null || accessToken.length === 0) {
          setProfileError('Your session has expired. Please sign in again.')
          useAuthStore.getState().clearAuth()
          return
        }
        useAuthStore
          .getState()
          .setAuth({ id: profile.id, email: profile.email, name: profile.name }, { accessToken })
        notify({ kind: 'success', title: 'Profile refreshed.' })
      })
      .catch((err: unknown) => {
        setProfileError(getErrorMessage(err))
      })
      .finally(() => {
        setRefreshing(false)
      })
  }

  const handleLogout = (): void => {
    setSigningOut(true)
    const timeout = window.setTimeout(() => {
      setSigningOut(false)
      void navigate('/login')
    }, 15000)
    void logout()
      .catch((err: unknown) => {
        notify({ kind: 'error', title: 'Sign-out failed', detail: getErrorMessage(err) })
      })
      .finally(() => {
        window.clearTimeout(timeout)
        setSigningOut(false)
        void navigate('/login')
      })
  }

  const handleChangePassword = (): void => {
    const next: { current?: string; next?: string; confirm?: string } = {}
    if (currentPassword.length === 0) {
      next.current = 'Enter your current password.'
    }
    if (newPassword.length < 8) {
      next.next = 'Password must be at least 8 characters.'
    } else if (newPassword.length > 128) {
      next.next = 'Password must be at most 128 characters.'
    } else if (!/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      next.next = 'Password must contain at least one letter and one digit.'
    }
    if (confirmPassword !== newPassword) {
      next.confirm = 'Passwords do not match.'
    }
    setChangeFieldErrors(next)
    if (Object.keys(next).length > 0) return
    setChanging(true)
    setChangeError(null)
    void changePassword(currentPassword, newPassword)
      .then(() => {
        // All sessions (including this one) are revoked server-side.
        useAuthStore.getState().clearAuth()
        void navigate('/login')
        notify({ kind: 'success', title: 'Password changed. Please sign in again.' })
      })
      .catch((err: unknown) => {
        setChangeError(getErrorMessage(err))
      })
      .finally(() => {
        setChanging(false)
      })
  }

  const refreshSessions = (): void => {
    setSessionsError(null)
    void queryClient.invalidateQueries({ queryKey: ['sessions'] })
  }

  const handleRevokeSession = (sessionId: string): void => {
    setRevokingId(sessionId)
    setSessionsError(null)
    void revokeSession(sessionId)
      .then(() => {
        notify({ kind: 'success', title: 'Session revoked.' })
        refreshSessions()
      })
      .catch((err: unknown) => {
        setSessionsError(getErrorMessage(err))
      })
      .finally(() => {
        setRevokingId(null)
      })
  }

  const handleRevokeOthers = (): void => {
    void confirm({
      title: 'Sign out all other sessions?',
      detail: 'Every other device and browser will be signed out. This session stays active.',
      confirmLabel: 'Sign out others',
      tone: 'default',
    })
      .then((confirmed) => {
        if (!confirmed) return
        setRevokingOthers(true)
        setSessionsError(null)
        void revokeOtherSessions()
          .then((revoked) => {
            notify({ kind: 'success', title: `Signed out ${revoked} other session(s).` })
            refreshSessions()
          })
          .catch((err: unknown) => {
            setSessionsError(getErrorMessage(err))
          })
          .finally(() => {
            setRevokingOthers(false)
          })
      })
      .catch(() => {
        notify({ kind: 'error', title: 'Could not sign out sessions', detail: 'Please try again.' })
      })
  }

  const formatSessionTime = (value: string): string => {
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return value
    return date.toLocaleString()
  }

  const handleClearHistory = (): void => {
    void confirm({
      title: 'Clear workspace activity?',
      detail: 'Removes your activity log from the workspace database. Documents and other server data are untouched.',
      confirmLabel: 'Clear',
      tone: 'default',
    }).then((confirmed) => {
      if (!confirmed) return
      void clearHistory()
        .then(() => {
          notify({ kind: 'success', title: 'Workspace activity cleared.' })
        })
        .catch((err: unknown) => {
          notify({
            kind: 'error',
            title: 'Could not clear history',
            detail: getErrorMessage(err),
          })
        })
    }).catch(() => {
      notify({ kind: 'error', title: 'Could not clear history', detail: 'Please try again.' })
    })
  }

  return (
    <Page>
      <PageHeader title="Settings" description="Account, session, and workspace database preferences." />
      {profileError != null && <StatusMessage kind="error" title="Could not refresh profile" detail={profileError} />}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Profile</CardTitle>
            <p className="text-[13px] leading-5 text-neutral-500">Your account identity.</p>
          </CardHeader>
          <CardContent>
            <dl className="flex flex-col gap-3 text-sm">
              <div className="flex items-center justify-between gap-4 rounded-xl bg-neutral-50/70 px-4 py-3">
                <dt className="text-neutral-500">Name</dt>
                <dd className="truncate font-semibold text-neutral-900">{user?.name ?? '—'}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 rounded-xl bg-neutral-50/70 px-4 py-3">
                <dt className="text-neutral-500">Email</dt>
                <dd className="truncate font-semibold text-neutral-900">{user?.email ?? '—'}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 rounded-xl bg-neutral-50/70 px-4 py-3">
                <dt className="text-neutral-500">User ID</dt>
                <dd className="max-w-56 truncate font-mono text-xs text-neutral-700" title={user?.id ?? ''}>
                  {user?.id ?? '—'}
                </dd>
              </div>
            </dl>
            <div className="mt-5">
              <Button variant="default" size="sm" onClick={handleRefreshProfile} loading={refreshing}>
                {refreshing ? 'Refreshing…' : 'Refresh profile'}
              </Button>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Session</CardTitle>
            <p className="text-[13px] leading-5 text-neutral-500">
              Short-lived access token with rotating refresh token. Signing out revokes the refresh token on the server.
            </p>
          </CardHeader>
          <CardContent>
            <div>
              <Button variant="destructive" size="sm" onClick={handleLogout} loading={signingOut}>
                {signingOut ? 'Signing out…' : 'Sign out'}
              </Button>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Security</CardTitle>
            <p className="text-[13px] leading-5 text-neutral-500">
              Changing your password revokes every session — you will sign in again on all
              devices.
            </p>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col gap-4">
              <Field
                id="settings-current-password"
                label="Current password"
                type="password"
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(event) => {
                  setCurrentPassword(event.target.value)
                }}
                placeholder="Your current password"
                error={changeFieldErrors.current ?? null}
              />
              <Field
                id="settings-new-password"
                label="New password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => {
                  setNewPassword(event.target.value)
                }}
                placeholder="At least 8 characters"
                error={changeFieldErrors.next ?? null}
                hint="8–128 characters, with at least one letter and one digit."
              />
              <Field
                id="settings-confirm-password"
                label="Confirm new password"
                type="password"
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => {
                  setConfirmPassword(event.target.value)
                }}
                placeholder="Repeat your new password"
                error={changeFieldErrors.confirm ?? null}
              />
              {changeError != null && (
                <StatusMessage kind="error" title="Could not change password" detail={changeError} />
              )}
              <div>
                <Button variant="default" size="sm" onClick={handleChangePassword} loading={changing}>
                  {changing ? 'Changing…' : 'Change password'}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Sessions</CardTitle>
            <p className="text-[13px] leading-5 text-neutral-500">
              Every device and browser signed in to your account. Revoking a session signs it
              out immediately.
            </p>
          </CardHeader>
          <CardContent>
            {sessionsQuery.isPending && (
              <StatusMessage kind="loading" title="Loading sessions…" detail="" />
            )}
            {sessionsQuery.isError && (
              <StatusMessage
                kind="error"
                title="Could not load sessions"
                detail={getErrorMessage(sessionsQuery.error)}
                actionLabel="Retry"
                onAction={refreshSessions}
              />
            )}
            {sessionsQuery.data != null && sessionsQuery.data.items.length === 0 && (
              <StatusMessage kind="empty" title="No sessions" detail="Nothing to show." />
            )}
            {sessionsQuery.data != null && sessionsQuery.data.items.length > 0 && (
              <ul className="flex flex-col gap-3">
                {sessionsQuery.data.items.map((item: ApiSession) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-4 rounded-xl bg-neutral-50/70 px-4 py-3"
                  >
                    <div className="min-w-0 text-sm">
                      <p className="font-semibold text-neutral-900">
                        {item.is_current ? 'This session' : 'Session'}
                        {item.revoked_at != null && (
                          <span className="ml-2 rounded-full bg-neutral-200 px-2 py-0.5 text-xs font-medium text-neutral-600">
                            revoked
                          </span>
                        )}
                      </p>
                      <p className="truncate text-[13px] text-neutral-500">
                        Signed in {formatSessionTime(item.created_at)}
                        {item.ip_address != null && ` · ${item.ip_address}`}
                      </p>
                      {item.user_agent != null && (
                        <p className="truncate text-[13px] text-neutral-400" title={item.user_agent}>
                          {item.user_agent}
                        </p>
                      )}
                    </div>
                    {!item.is_current && item.revoked_at == null && (
                      <Button
                        variant="default"
                        size="sm"
                        onClick={() => {
                          handleRevokeSession(item.id)
                        }}
                        loading={revokingId === item.id}
                      >
                        Revoke
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {sessionsError != null && (
              <div className="mt-4">
                <StatusMessage kind="error" title="Session action failed" detail={sessionsError} />
              </div>
            )}
            <div className="mt-5 flex flex-wrap gap-2.5">
              <Button variant="default" size="sm" onClick={handleRevokeOthers} loading={revokingOthers}>
                {revokingOthers ? 'Signing out…' : 'Sign out other sessions'}
              </Button>
              <Button variant="default" size="sm" onClick={refreshSessions}>
                Refresh
              </Button>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Workspace database</CardTitle>
            <p className="text-[13px] leading-5 text-neutral-500">
              Activity history and preferences live in your workspace database — the zero-setup
              app database file (PostgreSQL when configured) — so they follow you across devices.
              Clearing it does not affect documents or other server data.
            </p>
          </CardHeader>
          <CardContent>
            <div>
              <Button variant="default" size="sm" onClick={handleClearHistory}>
                Clear workspace activity
              </Button>
            </div>
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Backend</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div className="flex items-center justify-between gap-4 rounded-xl bg-neutral-50/70 px-4 py-3">
                <dt className="shrink-0 text-neutral-500">API base</dt>
                <dd className="truncate font-mono text-xs font-semibold text-neutral-900 text-right">
                  {import.meta.env.VITE_API_URL ?? '/api/v1'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 rounded-xl bg-neutral-50/70 px-4 py-3">
                <dt className="shrink-0 text-neutral-500">Service</dt>
                <dd className="truncate font-semibold text-neutral-900 text-right">{backendMeta?.name ?? '—'}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 rounded-xl bg-neutral-50/70 px-4 py-3">
                <dt className="shrink-0 text-neutral-500">Version</dt>
                <dd className="truncate font-mono text-xs text-neutral-900 text-right">{backendMeta?.version ?? '—'}</dd>
              </div>
              <div className="flex items-center justify-between gap-4 rounded-xl bg-neutral-50/70 px-4 py-3">
                <dt className="shrink-0 text-neutral-500">Status</dt>
                <dd className="truncate font-semibold text-neutral-900 text-right">{backendMeta?.status ?? 'unreachable'}</dd>
              </div>
            </dl>
            {backendMetaError != null && (
              <div className="mt-4">
                <StatusMessage
                  kind="error"
                  title="Backend unreachable"
                  detail={backendMetaError}
                  actionLabel="Retry"
                  onAction={() => {
                    setMetaNonce((n) => n + 1)
                  }}
                />
              </div>
            )}
            <p className="mt-4 rounded-xl border border-neutral-200/70 bg-white px-4 py-3 text-[13px] leading-5 text-neutral-500">
              Standalone mode serves API and UI from one origin, so no CORS setup is needed locally.
            </p>
          </CardContent>
        </Card>
      </div>
    </Page>
  )
}

export default SettingsPage
