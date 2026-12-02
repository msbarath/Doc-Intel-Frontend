import axios from 'axios'
import { create } from 'zustand'
import { clearActivity, deleteActivity, listActivity, recordActivity } from '@/api/activity'
import { getErrorMessage } from '@/api/client'
import { useUiStore } from '@/store/ui'

let hydrateInFlight: Promise<void> | null = null

/**
 * Failures worth a quiet background retry: no HTTP response (offline,
 * timeout, server unreachable) or a 5xx. Anything else (validation, auth)
 * would fail identically on retry, so it surfaces immediately.
 */
const isTransientSyncError = function isTransientSyncError(error: unknown): boolean {
  if (!axios.isAxiosError(error)) return false
  if (error.response == null) return true
  const status = error.response.status
  return status >= 500 && status <= 599
}

export interface HistoryEntry {
  readonly id: string
  readonly kind: 'question' | 'upload' | 'comparison' | 'synthesis' | 'graph'
  readonly title: string
  readonly detail: string
  readonly createdAt: string
}

export interface HistoryState {
  readonly entries: readonly HistoryEntry[]
  readonly hydrated: boolean
  readonly hydrate: () => void
  readonly record: (entry: Omit<HistoryEntry, 'id' | 'createdAt'>) => void
  readonly remove: (id: string) => void
  readonly clear: () => Promise<void>
}

const toEntry = function toEntry(item: {
  readonly id: string
  readonly kind: string
  readonly title: string
  readonly detail: string
  readonly created_at: string
}): HistoryEntry {
  const kinds = ['question', 'upload', 'comparison', 'synthesis', 'graph'] as const
  const kind = kinds.includes(item.kind as (typeof kinds)[number])
    ? (item.kind as HistoryEntry['kind'])
    : 'question'
  return { id: item.id, kind, title: item.title, detail: item.detail, createdAt: item.created_at }
}

const tempId = function tempId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `pending-${crypto.randomUUID()}`
  }
  return `pending-${Date.now()}-${Math.floor(Math.random() * 1e9)}`
}

/**
 * Workspace activity backed by the server database (per-user, cross-device).
 *
 * `record`/`remove`/`clear` apply optimistically and sync in the background;
 * failures roll back the optimistic change and surface a loud toast — never
 * silent. Call `hydrate()` once after authentication (AppShell does this).
 */
export const useHistoryStore = create<HistoryState>()((set, get): HistoryState => ({
  entries: [],
  hydrated: false,

  hydrate: (): void => {
    // Guarded + shared: concurrent mounts collapse onto one request, and the
    // merge below keeps optimistic rows added while hydrate was in flight.
    if (get().hydrated || hydrateInFlight != null) {
      if (hydrateInFlight != null) {
        void hydrateInFlight
      }
      return
    }
    hydrateInFlight = listActivity()
      .then((list) => {
        const server = new Map(list.items.map((item) => [item.id, toEntry(item)] as const))
        set((state) => {
          const pending = state.entries.filter((e) => e.id.startsWith('pending-'))
          const merged = [...pending, ...server.values()]
          merged.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
          return { entries: merged.slice(0, 1000), hydrated: true }
        })
      })
      .catch((err: unknown) => {
        set({ hydrated: true })
        console.warn('Could not load activity:', err)
      })
      .finally(() => {
        hydrateInFlight = null
      })
    void hydrateInFlight
  },

  record: (entry): void => {
    const optimistic: HistoryEntry = {
      ...entry,
      id: tempId(),
      createdAt: new Date().toISOString(),
    }
    set((state) => ({ entries: [optimistic, ...state.entries].slice(0, 1000) }))
    // Background sync, not the feature itself: retry transient failures
    // quietly and keep the optimistic row.
    const payload = { kind: entry.kind, title: entry.title, detail: entry.detail }
    const delays = [1000, 3000]
    const attempt = (left: number[]): Promise<void> =>
      recordActivity(payload)
        .then((saved) => {
          set((state) => ({
            entries: state.entries.map((e) => (e.id === optimistic.id ? toEntry(saved) : e)),
          }))
        })
        .catch((err: unknown): void => {
          if (isTransientSyncError(err) && left.length > 0) {
            const wait = left[0] as number
            window.setTimeout(() => {
              void attempt(left.slice(1))
            }, wait)
            return
          }
          if (isTransientSyncError(err)) {
            // Server unreachable after retries: keep the optimistic row quietly.
            console.warn('Activity sync deferred:', err)
            return
          }
          set((state) => ({ entries: state.entries.filter((e) => e.id !== optimistic.id) }))
          console.warn('Activity sync failed:', err)
        })
    void attempt(delays)
  },

  remove: (id): void => {
    const previous = get().entries
    set((state) => ({ entries: state.entries.filter((entry) => entry.id !== id) }))
    if (id.startsWith('pending-')) return
    void deleteActivity(id).catch((err: unknown) => {
      set({ entries: previous })
      useUiStore.getState().notify({
        kind: 'error',
        title: 'Could not delete activity',
        detail: getErrorMessage(err),
      })
    })
  },

  clear: (): Promise<void> => {
    const previous = get().entries
    set({ entries: [] })
    // Resolves only when the server confirms: callers toast success/failure
    // themselves instead of announcing success before the server answers.
    return clearActivity().catch((err: unknown) => {
      set({ entries: previous })
      throw err
    })
  },
}))

export default useHistoryStore
