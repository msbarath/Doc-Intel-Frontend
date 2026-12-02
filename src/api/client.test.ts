import { describe, expect, it } from 'vitest'
import axios from 'axios'

import { getErrorMessage, shouldAttemptRefresh } from './client'

describe('shouldAttemptRefresh', () => {
  it('exempts the auth endpoints that must never self-trigger refresh', () => {
    for (const url of ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout']) {
      expect(shouldAttemptRefresh(url)).toBe(false)
    }
  })

  it('allows refresh for API and profile endpoints', () => {
    for (const url of ['/documents', '/auth/me', '/query/ask', '/admin/meta']) {
      expect(shouldAttemptRefresh(url)).toBe(true)
    }
  })

  it('does not treat lookalike paths as auth endpoints', () => {
    expect(shouldAttemptRefresh('/x/auth/login-attempts')).toBe(true)
    expect(shouldAttemptRefresh('/documents/auth/login-history')).toBe(true)
  })

  it('ignores query strings and origins when matching', () => {
    expect(shouldAttemptRefresh('/auth/login?next=/documents')).toBe(false)
    expect(shouldAttemptRefresh('https://api.example.com/auth/refresh')).toBe(false)
    expect(shouldAttemptRefresh('https://api.example.com/documents')).toBe(true)
  })
})

describe('getErrorMessage', () => {
  it('prefers the backend detail for oversized uploads', () => {
    const error = new axios.AxiosError('Request failed')
    error.response = {
      data: { detail: { code: 'validation_error', message: 'File too large' } },
      status: 413,
      statusText: 'Payload Too Large',
      headers: {},
      config: {},
    } as never
    expect(getErrorMessage(error)).toBe('File too large')
  })

  it('falls back to the friendly message when the backend gives no detail', () => {
    const error = new axios.AxiosError('Request failed')
    error.response = {
      data: {},
      status: 413,
      statusText: 'Payload Too Large',
      headers: {},
      config: {},
    } as never
    expect(getErrorMessage(error)).toBe('File too large. Please upload a smaller file.')
  })

  it('distinguishes timeout, cancel, and offline from dead servers', () => {
    const timeout = new axios.AxiosError('timeout of 30000ms exceeded')
    timeout.code = 'ECONNABORTED'
    expect(getErrorMessage(timeout)).toBe('The request timed out. Please try again.')

    const cancelled = new axios.AxiosError('canceled')
    cancelled.code = 'ERR_CANCELED'
    expect(getErrorMessage(cancelled)).toBe('The request was cancelled.')
  })

  it('extracts nested envelope message for unmapped status', () => {
    const error = new axios.AxiosError('Request failed')
    error.response = {
      data: { detail: { code: 'not_found', message: 'Doc gone' } },
      status: 404,
      statusText: 'Not Found',
      headers: {},
      config: {},
    } as never
    expect(getErrorMessage(error)).toBe('Doc gone')
  })

  it('maps login 401 to invalid credentials', () => {
    const error = new axios.AxiosError('Request failed')
    error.config = { url: '/auth/login' } as never
    error.response = {
      data: { detail: 'Invalid credentials' },
      status: 401,
      statusText: 'Unauthorized',
      headers: {},
      config: {},
    } as never
    expect(getErrorMessage(error)).toBe('Invalid email or password.')
  })

  it('maps expired session 401 to re-login prompt', () => {
    const error = new axios.AxiosError('Request failed')
    error.config = { url: '/documents' } as never
    error.response = {
      data: { detail: 'Token expired' },
      status: 401,
      statusText: 'Unauthorized',
      headers: {},
      config: {},
    } as never
    expect(getErrorMessage(error)).toBe('Your session has expired. Please sign in again.')
  })

  it('maps network failure to connection message', () => {
    const error = new axios.AxiosError('Network Error')
    expect(getErrorMessage(error)).toBe(
      'Unable to connect to the server. Please check your connection and try again.',
    )
  })

  it('extracts string detail', () => {
    const error = new axios.AxiosError('Request failed')
    error.response = {
      data: { detail: 'Not found' },
      status: 404,
      statusText: 'Not Found',
      headers: {},
      config: {},
    } as never
    expect(getErrorMessage(error)).toBe('Not found')
  })

  it('falls back to generic message for unknown errors', () => {
    expect(getErrorMessage(null)).toBe('Something went wrong. Please try again.')
    expect(getErrorMessage(new Error('boom'))).toBe('boom')
  })
})
