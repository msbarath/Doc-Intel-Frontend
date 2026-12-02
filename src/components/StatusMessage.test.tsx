import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'

import StatusMessage from './StatusMessage'

describe('StatusMessage', () => {
  it('renders loading state with status role', () => {
    render(<StatusMessage kind="loading" title="Loading documents" />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading documents')
  })

  it('renders empty state without detail', () => {
    render(<StatusMessage kind="empty" title="No documents yet" />)
    expect(screen.getByRole('status')).toHaveTextContent('No documents yet')
  })

  it('renders error state with alert role and detail', () => {
    render(<StatusMessage kind="error" title="Upload failed" detail="File too large" />)
    expect(screen.getByRole('alert')).toHaveTextContent('Upload failed')
    expect(screen.getByRole('alert')).toHaveTextContent('File too large')
  })
})
