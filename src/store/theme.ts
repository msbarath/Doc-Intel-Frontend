import { create } from 'zustand'
import { getPreferences, queuePreferencesPersist } from '@/api/preferences'
import { getErrorMessage } from '@/api/client'
import { useUiStore } from '@/store/ui'

export type ThemeMode = 'light'

export interface ThemeState {
  readonly theme: ThemeMode
  readonly hydrated: boolean
  readonly setTheme: (theme: ThemeMode) => void
  readonly toggleTheme: () => void
  readonly hydrate: () => Promise<void>
}

/** Always light theme. */
const systemTheme = function systemTheme(): ThemeMode {
  return 'light'
}

/** Ensure the dark class is never present on <html>. */
export const applyThemeClass = function applyThemeClass(_theme?: ThemeMode): void {
  document.documentElement.classList.remove('dark')
}

const initialTheme: ThemeMode = systemTheme()
applyThemeClass(initialTheme)

const persistTheme = function persistTheme(theme: ThemeMode): void {
  if (!useThemeStore.getState().hydrated) return
  queuePreferencesPersist({ theme }, (err: unknown) => {
    useUiStore.getState().notify({
      kind: 'error',
      title: 'Could not save theme',
      detail: getErrorMessage(err),
    })
  })
}

/**
 * Color theme locked strictly to 'light'.
 */
export const useThemeStore = create<ThemeState>()((set, get): ThemeState => ({
  theme: initialTheme,
  hydrated: false,
  setTheme: (_theme: ThemeMode): void => {
    applyThemeClass('light')
    set({ theme: 'light' })
    persistTheme('light')
  },
  toggleTheme: (): void => {
    applyThemeClass('light')
    set({ theme: 'light' })
  },
  hydrate: async (): Promise<void> => {
    if (get().hydrated) return
    try {
      const prefs = await getPreferences()
      applyThemeClass('light')
      set({ theme: 'light', hydrated: true })
      if (prefs.theme !== 'light') {
        persistTheme('light')
      }
    } catch {
      set({ hydrated: true })
    }
  },
}))

export default useThemeStore
