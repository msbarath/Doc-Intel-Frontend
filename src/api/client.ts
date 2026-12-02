import axios, {
  type AxiosError,
  type AxiosInstance,
  type AxiosRequestConfig,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios'
import { useAuthStore } from '@/store/auth'

export interface AuthTokens {
  readonly accessToken: string
}

export interface ApiClient {
  readonly instance: AxiosInstance
  readonly get: <T = unknown>(
    url: string,
    config?: AxiosRequestConfig,
  ) => Promise<AxiosResponse<T>>
  readonly post: <T = unknown, D = unknown>(
    url: string,
    data?: D,
    config?: AxiosRequestConfig,
  ) => Promise<AxiosResponse<T>>
  readonly put: <T = unknown, D = unknown>(
    url: string,
    data?: D,
    config?: AxiosRequestConfig,
  ) => Promise<AxiosResponse<T>>
  readonly delete: <T = unknown>(
    url: string,
    config?: AxiosRequestConfig,
  ) => Promise<AxiosResponse<T>>
}

interface RetryableConfig extends AxiosRequestConfig {
  readonly _retry?: boolean
}

const normalizeBaseUrl = function normalizeBaseUrl(raw: unknown): string {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return '/api/v1'
  }
  return raw.trim().replace(/\/+$/, '')
}

const BASE_URL = normalizeBaseUrl(import.meta.env.VITE_API_URL)

const REFRESH_URL = '/auth/refresh'

// Refresh endpoints that must never trigger auto-refresh (would loop).
const NO_REFRESH_PREFIXES = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout']

/**
 * Strict segment-aware match: the request path must equal the prefix or
 * continue it with `/` (query strings ignored). Substring matching would
 * wrongly exempt URLs like `/x/auth/login-attempts` from refresh handling.
 */
export const shouldAttemptRefresh = function shouldAttemptRefresh(url: string): boolean {
  // Absolute URLs (defensive): compare the pathname only, so query strings
  // and origins never affect matching. Relative URLs compare directly.
  let path = url
  try {
    const parsed = new URL(url)
    path = parsed.pathname
  } catch {
    path = url.split('?')[0] ?? ''
  }
  return !NO_REFRESH_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  )
}

/**
 * Cookie refresh response: access token only. The replacement refresh JWT
 * arrives as a rotated httpOnly `Set-Cookie` — never in JSON, never in JS.
 */
interface RefreshResponse {
  readonly access_token: string
}

/**
 * Shared in-flight refresh promise (singleflight). Concurrent 401s await
 * the same refresh instead of racing rotation against each other — the
 * second rotation with an already-rotated cookie would otherwise revoke
 * the session.
 */
let refreshInFlight: Promise<RefreshResponse> | null = null

/**
 * Shared session restore used by boot hydrate AND the 401 interceptor, so
 * concurrent refreshes (two tabs, StrictMode remount, boot + interceptor
 * racing) collapse onto one request instead of replaying rotation.
 */
export const performRefresh = function performRefresh(): Promise<RefreshResponse> {
  if (refreshInFlight == null) {
    refreshInFlight = axios
      .post<RefreshResponse>(
        `${BASE_URL}${REFRESH_URL}`,
        {},
        { timeout: 10000, withCredentials: true },
      )
      .then((response) => {
        const token = response.data?.access_token
        if (typeof token !== 'string' || token.length === 0) {
          throw new Error('Session restore returned no access token.')
        }
        return { access_token: token }
      })
      .finally(() => {
        refreshInFlight = null
      })
  }
  return refreshInFlight
}

const createApiClient = function createApiClient(): ApiClient {
  const instance: AxiosInstance = axios.create({
    baseURL: BASE_URL,
    timeout: 30000,
    withCredentials: true,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
  })

  instance.interceptors.request.use(
    (config: InternalAxiosRequestConfig): InternalAxiosRequestConfig => {
      const accessToken = useAuthStore.getState().accessToken
      if (accessToken != null && accessToken.length > 0) {
        config.headers.set('Authorization', `Bearer ${accessToken}`)
      }
      return config
    },
    async (error: unknown): Promise<never> => Promise.reject(error),
  )

  instance.interceptors.response.use(
    (response: AxiosResponse): AxiosResponse => response,
    async (error: unknown): Promise<never> => {
      if (!axios.isAxiosError(error)) {
        return Promise.reject(error)
      }
      const original = error.config as RetryableConfig | undefined
      const status = error.response?.status
      const url = original?.url ?? ''
      if (
        status !== 401 ||
        original == null ||
        original._retry === true ||
        !shouldAttemptRefresh(url)
      ) {
        return Promise.reject(error)
      }
      try {
        // Cookie flow: the httpOnly refresh cookie is sent automatically
        // (`withCredentials`). No token is read from JS state here.
        const tokens = await performRefresh()
        if (tokens.access_token.length === 0) {
          return Promise.reject(error)
        }
        // Update access token even when user is null (e.g. profile not yet
        // loaded); the retried request (often GET /auth/me) populates it.
        useAuthStore.getState().setAccessToken(tokens.access_token)
        const retryConfig: RetryableConfig = { ...original, _retry: true }
        const mergedHeaders = {
          ...(typeof retryConfig.headers === 'object' && retryConfig.headers !== null
            ? retryConfig.headers
            : {}),
          Authorization: `Bearer ${tokens.access_token}`,
        }
        retryConfig.headers = mergedHeaders
        return await instance.request(retryConfig)
      } catch (refreshError: unknown) {
        // Only clear the session when the refresh itself was rejected as
        // invalid (401/403). Transient network/5xx failures keep local state
        // so the user can retry manually instead of being kicked to login.
        const refreshStatus =
          axios.isAxiosError(refreshError) ? refreshError.response?.status : undefined
        if (refreshStatus === 401 || refreshStatus === 403) {
          useAuthStore.getState().clearAuth()
        } else {
          console.warn('Token refresh failed transiently; keeping local session', refreshError)
        }
        return Promise.reject(error)
      }
    },
  )

  const apiClient: ApiClient = {
    instance,
    get: <T = unknown>(
      url: string,
      config?: AxiosRequestConfig,
    ): Promise<AxiosResponse<T>> => instance.get<T>(url, config),
    post: <T = unknown, D = unknown>(
      url: string,
      data?: D,
      config?: AxiosRequestConfig,
    ): Promise<AxiosResponse<T>> => instance.post<T>(url, data, config),
    put: <T = unknown, D = unknown>(
      url: string,
      data?: D,
      config?: AxiosRequestConfig,
    ): Promise<AxiosResponse<T>> => instance.put<T>(url, data, config),
    delete: <T = unknown>(
      url: string,
      config?: AxiosRequestConfig,
    ): Promise<AxiosResponse<T>> => instance.delete<T>(url, config),
  }

  return apiClient
}

/** Backend detail envelope shape. */
interface ErrorDetailEnvelope {
  readonly detail?: { message?: unknown; code?: unknown } | string
}

/** Pull the raw detail string out of the backend error envelope, if any. */
const rawDetail = function rawDetail(error: AxiosError): string | null {
  const detail = error.response?.data as ErrorDetailEnvelope | undefined
  if (typeof detail?.detail === 'string' && detail.detail.length > 0) {
    return detail.detail
  }
  const nested = detail?.detail
  if (nested != null && typeof nested === 'object' && typeof nested.message === 'string') {
    return nested.message
  }
  return null
}

/** Extract a user-friendly message from any request failure. Never leaks raw traces. */
export const isCancelError = function isCancelError(error: unknown): boolean {
  return (
    (axios.isAxiosError(error) &&
      (error.code === 'ERR_CANCELED' ||
        error.name === 'CanceledError' ||
        error.message.toLowerCase().includes('canceled'))) ||
    (error instanceof DOMException && error.name === 'AbortError')
  )
}

export const isTimeoutError = function isTimeoutError(error: unknown): boolean {
  return (
    (axios.isAxiosError(error) &&
      (error.code === 'ECONNABORTED' || error.message.toLowerCase().includes('timeout'))) ||
    (error instanceof DOMException && error.name === 'TimeoutError')
  )
}

export const getErrorMessage = function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status
    const url = error.config?.url ?? ''
    const detail = rawDetail(error)
    if (isCancelError(error)) {
      return 'The request was cancelled.'
    }
    if (isTimeoutError(error)) {
      return 'The request timed out. Please try again.'
    }
    if (error.response == null) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return 'You appear to be offline. Please check your connection and try again.'
      }
      return 'Unable to connect to the server. Please check your connection and try again.'
    }
    if (status === 401 && url.includes('/auth/login')) {
      return 'Invalid email or password.'
    }
    if (status === 401 && url.includes('/auth/register')) {
      return 'Registration failed. Please check your details and try again.'
    }
    if (status === 401 && url.includes('/auth/change-password')) {
      return detail ?? 'Current password is incorrect.'
    }
    if (status === 401 && url.includes('/auth/reset-password')) {
      return detail ?? 'This reset link is invalid or has expired. Request a new one.'
    }
    if (status === 401) {
      return 'Your session has expired. Please sign in again.'
    }
    if (status === 403) {
      return detail ?? 'You do not have permission to perform this action.'
    }
    if (status === 404) {
      return detail ?? 'The requested item was not found.'
    }
    if (status === 409) {
      return detail ?? 'An account with this email already exists.'
    }
    if (status === 413) {
      return detail ?? 'File too large. Please upload a smaller file.'
    }
    if (status === 415) {
      return detail ?? 'Unsupported file type. Please upload PDF, DOCX, PNG, JPG or TIFF.'
    }
    if (status === 422) {
      return detail ?? 'Please check your input and try again.'
    }
    if (status === 429) {
      return detail ?? 'Too many requests. Please wait a moment and try again.'
    }
    if (status != null && status >= 500) {
      return detail ?? 'The server had a problem. Please try again in a moment.'
    }
    if (detail != null) {
      return detail
    }
    if (typeof error.message === 'string' && error.message.length > 0) {
      return error.message
    }
  }
  if (error instanceof Error && error.message.length > 0) {
    return error.message
  }
  return 'Something went wrong. Please try again.'
}

export const apiClient: ApiClient = createApiClient()

/**
 * Raw uploader for absolute presigned S3 PUT URLs. This deliberately uses
 * the bare `axios` export — no base URL, no Authorization header, no
 * cookies, no refresh interceptors. Sending the API bearer token or
 * session cookies to object storage would leak credentials cross-origin
 * and break S3 signature/CORS validation. Only presign/complete (which
 * hit the API) use the authenticated instance.
 */
export interface RawUploadOptions {
  readonly contentType?: string | undefined
  readonly timeout?: number | undefined
  readonly signal?: AbortSignal | undefined
  readonly onProgress?: ((loaded: number, total?: number) => void) | undefined
}

export const putToPresignedUrl = async function putToPresignedUrl(
  uploadUrl: string,
  file: File | Blob,
  options: RawUploadOptions = {},
): Promise<void> {
  await axios.put(uploadUrl, file, {
    // Bare request: no baseURL, no withCredentials, no interceptors.
    withCredentials: false,
    headers: {
      'Content-Type': options.contentType ?? 'application/octet-stream',
    },
    timeout: options.timeout ?? 1_800_000,
    ...(options.signal != null ? { signal: options.signal } : {}),
    onUploadProgress: (event) => {
      options.onProgress?.(event.loaded, event.total)
    },
  })
}

export default apiClient
