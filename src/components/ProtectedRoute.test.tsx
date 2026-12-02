import { describe, expect, it, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import '@testing-library/jest-dom/vitest'
import ProtectedRoute from '@/components/ProtectedRoute'
import { useAuthStore } from '@/store/auth'

const renderAt = function renderAt(path: string): void {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<p>Login page</p>} />
        <Route
          path="/documents"
          element={
            <ProtectedRoute>
              <p>Secret content</p>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>,
  )
}

describe('ProtectedRoute', () => {
  beforeEach(() => {
    useAuthStore.getState().clearAuth()
    useAuthStore.setState({ hasHydrated: true })
  })

  it('redirects unauthenticated users to login', () => {
    renderAt('/documents')
    expect(screen.getByText('Login page')).toBeInTheDocument()
    expect(screen.queryByText('Secret content')).not.toBeInTheDocument()
  })

  it('renders children when authenticated', () => {
    useAuthStore.getState().setAuth(
      { id: 'u-1', email: 'ada@example.com', name: 'Ada' },
      { accessToken: 'access' },
    )
    renderAt('/documents')
    expect(screen.getByText('Secret content')).toBeInTheDocument()
  })
})
