import { useState } from 'react'
import { Link, Routes, Route } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import axios from 'axios'
import AppShell from '@/components/layout/AppShell'
import ErrorBoundary from '@/components/ErrorBoundary'
import DashboardPage from '@/pages/DashboardPage'
import DocumentsPage from '@/pages/DocumentsPage'
import DocumentDetailsPage from '@/pages/DocumentDetailsPage'
import LoginPage from '@/pages/LoginPage'
import ResetPasswordPage from '@/pages/ResetPasswordPage'
import QueryPage from '@/pages/QueryPage'
import ComparePage from '@/pages/ComparePage'
import GraphPage from '@/pages/GraphPage'
import SynthesisPage from '@/pages/SynthesisPage'
import ActivityPage from '@/pages/ActivityPage'
import SettingsPage from '@/pages/SettingsPage'
import ProtectedRoute from '@/components/ProtectedRoute'

const NO_RETRY_STATUS = new Set([400, 401, 403, 404, 409, 422])

const createQueryClient = function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Never retry auth/validation failures or cancellations: retrying a
        // 401 replays refresh rotation and can stampede the session.
        retry: (count, error) => {
          if (axios.isAxiosError(error)) {
            if (error.code === 'ERR_CANCELED') return false
            const status = error.response?.status
            if (status != null && NO_RETRY_STATUS.has(status)) return false
          }
          return count < 1
        },
        refetchOnWindowFocus: false,
        staleTime: 15000,
      },
    },
  })
}

const protectedElement = function protectedElement(element: JSX.Element): JSX.Element {
  return <ProtectedRoute>{element}</ProtectedRoute>
}

const NotFoundPage = function NotFoundPage(): JSX.Element {
  return (
    <main className="mx-auto max-w-md px-4 py-20 text-center">
      <h1 className="text-lg font-semibold text-neutral-900">Page not found</h1>
      <p className="mt-2 text-sm text-neutral-600">The page you requested does not exist.</p>
      <Link to="/" className="mt-4 inline-block text-sm text-indigo-600 hover:underline">
        Go to dashboard
      </Link>
    </main>
  )
}

const App = function App(): JSX.Element {
  const [queryClient] = useState(createQueryClient)
  return (
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route element={<AppShell />}>
            <Route path="/" element={protectedElement(<DashboardPage />)} />
            <Route path="/documents" element={protectedElement(<DocumentsPage />)} />
            <Route path="/documents/:id" element={protectedElement(<DocumentDetailsPage />)} />
            <Route path="/query" element={protectedElement(<QueryPage />)} />
            <Route path="/compare" element={protectedElement(<ComparePage />)} />
            <Route path="/graph" element={protectedElement(<GraphPage />)} />
            <Route path="/synthesis" element={protectedElement(<SynthesisPage />)} />
            <Route path="/activity" element={protectedElement(<ActivityPage />)} />
            <Route path="/settings" element={protectedElement(<SettingsPage />)} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </ErrorBoundary>
    </QueryClientProvider>
  )
}

export default App
