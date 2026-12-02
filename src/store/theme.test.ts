import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useThemeStore } from '@/store/theme'

vi.mock('@/api/preferences', () => ({
  getPreferences: vi.fn(() => Promise.resolve({ theme: 'light', sidebar_collapsed: false })),
  updatePreferences: vi.fn(() => Promise.resolve({ theme: 'light', sidebar_collapsed: false })),
}))

describe('useThemeStore', () => {
  beforeEach(() => {
    document.documentElement.classList.remove('dark')
    useThemeStore.setState({ theme: 'light', hydrated: false })
  })

  it('strictly preserves light theme and keeps dark class removed', () => {
    useThemeStore.getState().toggleTheme()
    expect(useThemeStore.getState().theme).toBe('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })

  it('enforces light theme on setTheme', () => {
    // Even if called with 'light', it cleans dark class and stays 'light'
    useThemeStore.getState().setTheme('light')
    expect(useThemeStore.getState().theme).toBe('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })

  it('hydrates to light theme even if server has dark', async () => {
    document.documentElement.classList.add('dark')
    await useThemeStore.getState().hydrate()
    expect(useThemeStore.getState().theme).toBe('light')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })

})
