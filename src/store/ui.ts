import { create } from 'zustand'
import { getPreferences, queuePreferencesPersist } from '@/api/preferences'
import { getErrorMessage } from '@/api/client'

export interface ToastItem {
  readonly id: number
  readonly kind: 'success' | 'error' | 'info'
  readonly title: string
  readonly detail?: string
}

export interface ConfirmRequest {
  readonly title: string
  readonly detail: string
  readonly confirmLabel: string
  readonly tone?: 'destructive' | 'default' | undefined
  readonly resolve: (confirmed: boolean) => void
}

export interface UiState {
  readonly toasts: readonly ToastItem[]
  readonly confirmRequest: ConfirmRequest | null
  readonly sidebarOpen: boolean
  readonly sidebarCollapsed: boolean
  readonly prefsHydrated: boolean
  readonly notify: (toast: Omit<ToastItem, 'id'>) => void
  readonly dismissToast: (id: number) => void
  readonly confirm: (request: Omit<ConfirmRequest, 'resolve'>) => Promise<boolean>
  readonly resolveConfirm: (confirmed: boolean) => void
  readonly setSidebarOpen: (open: boolean) => void
  readonly setSidebarCollapsed: (collapsed: boolean) => void
  readonly hydratePrefs: () => Promise<void>
}

let nextToastId = 1

/**
 * Ephemeral UI state (toasts, dialogs, drawer). Nothing persists in the
 * browser: the sidebar layout preference lives in the server database and is
 * loaded once per session via `hydratePrefs()` (called by AppShell).
 */
export const useUiStore = create<UiState>()((set, get): UiState => ({
  toasts: [],
  confirmRequest: null,
  sidebarOpen: false,
  sidebarCollapsed: false,
  prefsHydrated: false,
  notify: (toast): void => {
    const id = nextToastId++
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }].slice(-5) }))
    window.setTimeout(() => {
      get().dismissToast(id)
    }, 5000)
  },
  dismissToast: (id): void => {
    set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) }))
  },
  confirm: (request): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      // A second confirm while one is pending resolves the first as
      // cancelled instead of orphaning its promise forever.
      const pending = get().confirmRequest
      if (pending != null) {
        pending.resolve(false)
      }
      set({ confirmRequest: { ...request, resolve } })
    })
  },
  resolveConfirm: (confirmed): void => {
    const request = get().confirmRequest
    set({ confirmRequest: null })
    request?.resolve(confirmed)
  },
  setSidebarOpen: (open): void => {
    set({ sidebarOpen: open })
  },
  setSidebarCollapsed: (collapsed): void => {
    set({ sidebarCollapsed: collapsed })
    if (!get().prefsHydrated) return
    queuePreferencesPersist({ sidebar_collapsed: collapsed }, (err: unknown) => {
      get().notify({
        kind: 'error',
        title: 'Could not save layout',
        detail: getErrorMessage(err),
      })
    })
  },
  hydratePrefs: async (): Promise<void> => {
    if (get().prefsHydrated) return
    try {
      const prefs = await getPreferences()
      set({ sidebarCollapsed: prefs.sidebar_collapsed, prefsHydrated: true })
    } catch {
      set({ prefsHydrated: true })
    }
  },
}))

export default useUiStore
