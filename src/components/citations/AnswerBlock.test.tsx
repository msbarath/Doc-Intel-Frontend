import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import AnswerBlock from '@/components/citations/AnswerBlock'

describe('AnswerBlock', () => {
  it('renders headings, bullets, and bold segments', () => {
    render(
      <AnswerBlock
        text={'## Findings\n\nThe **grid** is stable.\n\n- First point\n- Second point'}
      />,
    )
    expect(screen.getByRole('heading', { level: 4 })).toHaveTextContent('Findings')
    expect(screen.getByText('First point')).toBeInTheDocument()
    expect(screen.getByText('grid')).toBeInTheDocument()
  })

  it('turns [n] markers into evidence buttons that call back', () => {
    const onCitationClick = vi.fn()
    render(<AnswerBlock text="Costs fell.[1] See details.[2]" onCitationClick={onCitationClick} />)
    const first = screen.getByRole('button', { name: 'Open evidence 1' })
    fireEvent.click(first)
    expect(onCitationClick).toHaveBeenCalledWith(1)
  })

  it('renders plain citations without a handler', () => {
    render(<AnswerBlock text="Costs fell.[1]" />)
    expect(screen.getByText('[1]')).toBeInTheDocument()
  })
})
