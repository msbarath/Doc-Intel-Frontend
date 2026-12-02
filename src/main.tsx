import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import ErrorBoundary from '@/components/ErrorBoundary'
import '@/styles/globals.css'
// Side effect: applies the system theme class to <html> for first paint;
// the stored theme loads from the server database after login (AppShell).
import '@/store/theme'

const rootElement = document.getElementById('root')
if (rootElement == null) {
  throw new Error('App root element #root not found')
}

createRoot(rootElement).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter basename="/">
        <App />
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)
