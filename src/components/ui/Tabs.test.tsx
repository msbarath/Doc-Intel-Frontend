import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import Tabs from '@/components/ui/Tabs'

const TABS = [
  { id: 'table', label: 'Comparison table' },
  { id: 'diff', label: 'Version diff' },
]

describe('Tabs', () => {
  it('marks the active tab selected', () => {
    render(<Tabs tabs={TABS} active="table" onChange={() => {}} label="Mode" />)
    expect(screen.getByRole('tab', { name: 'Comparison table' })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    expect(screen.getByRole('tab', { name: 'Version diff' })).toHaveAttribute(
      'aria-selected',
      'false',
    )
  })

  it('uses a theme-safe active treatment (never neutral-900 on white text)', () => {
    // bg-neutral-900 inverts to near-white in dark mode, which made active
    // tabs render white-on-near-white. The indigo accent is identical in
    // both themes, so it stays legible everywhere.
    render(<Tabs tabs={TABS} active="diff" onChange={() => {}} label="Mode" />)
    const active = screen.getByRole('tab', { name: 'Version diff' })
    expect(active.className).toContain('bg-indigo-600')
    expect(active.className).not.toContain('bg-neutral-900')
  })

  it('notifies on tab change via click and arrow keys', () => {
    const onChange = vi.fn()
    render(<Tabs tabs={TABS} active="table" onChange={onChange} label="Mode" />)
    fireEvent.click(screen.getByRole('tab', { name: 'Version diff' }))
    expect(onChange).toHaveBeenCalledWith('diff')
    fireEvent.keyDown(screen.getByRole('tablist'), { key: 'ArrowRight' })
    expect(onChange).toHaveBeenCalledWith('diff')
  })
})
