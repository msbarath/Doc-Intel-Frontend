import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import ThemeToggle from '@/components/ThemeToggle'


describe('ThemeToggle', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders null and presents no dark theme changer button', () => {
    const { container } = render(<ThemeToggle />)
    expect(container).toBeEmptyDOMElement()
    expect(screen.queryByRole('button', { name: /theme/i })).toBeNull()
  })
})
