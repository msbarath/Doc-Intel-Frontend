import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'

import GraphVisualization from '@/components/graph/GraphVisualization'

/** Graph canvas renders live data bounds (no fake positions). */
describe('GraphVisualization', () => {
  it('renders controls and canvas for real nodes', () => {
    render(
      <GraphVisualization
        nodes={[
          { id: 'a', label: 'Acme Corp', group: 'organization', value: 5, seed: true },
          { id: 'b', label: 'Paris', group: 'location', value: 2 },
        ]}
        edges={[{ from: 'a', to: 'b', label: 'based in' }]}
      />,
    )
    expect(screen.getByRole('img', { name: /neighborhood graph/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /export png/i })).toBeInTheDocument()
  })

  it('exposes nodes to assistive tech via list fallback', () => {
    render(
      <GraphVisualization nodes={[{ id: 'a', label: 'Acme Corp' }]} edges={[]} />,
    )
    expect(screen.getByRole('button', { name: 'Acme Corp' })).toBeInTheDocument()
  })
})
