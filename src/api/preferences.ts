import apiClient, { isCancelError } from '@/api/client'
import type { ApiPreferences } from '@/api/types'

/** Read the caller's workspace preferences from the server database. */
export const getPreferences = async function getPreferences(
  signal?: AbortSignal,
): Promise<ApiPreferences> {
  const config = signal === undefined ? {} : { signal }
  return (await apiClient.get<ApiPreferences>('/preferences', config)).data
}

/** Patch the caller's workspace preferences (omitted fields untouched). */
export const updatePreferences = async function updatePreferences(
  patch: Partial<ApiPreferences>,
  signal?: AbortSignal,
): Promise<ApiPreferences> {
  const config = signal === undefined ? {} : { signal }
  return (await apiClient.put<ApiPreferences>('/preferences', patch, config)).data
}

let persistTimer: number | undefined
let persistController: AbortController | null = null
let pendingPatch: Partial<ApiPreferences> = {}

/**
 * Debounced, coalescing preferences persist for toggles (theme, sidebar).
 * Rapid changes collapse into one PUT; the previous in-flight PUT is
 * aborted. Cancellation is silent — only genuine failures call `onError`.
 */
export const queuePreferencesPersist = function queuePreferencesPersist(
  patch: Partial<ApiPreferences>,
  onError: (err: unknown) => void,
): void {
  pendingPatch = { ...pendingPatch, ...patch }
  if (persistTimer !== undefined) {
    window.clearTimeout(persistTimer)
  }
  persistTimer = window.setTimeout(() => {
    persistTimer = undefined
    persistController?.abort()
    persistController = new AbortController()
    const body = pendingPatch
    pendingPatch = {}
    const signal = persistController.signal
    void updatePreferences(body, signal).catch((err: unknown) => {
      if (!isCancelError(err)) {
        onError(err)
      }
    })
  }, 400)
}
