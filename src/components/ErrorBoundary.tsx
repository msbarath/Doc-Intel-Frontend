import { Component, type ReactNode } from 'react'

interface ErrorBoundaryProps {
  readonly children: ReactNode
  readonly fallback?: ReactNode
}

interface ErrorBoundaryState {
  readonly hasError: boolean
  readonly message: string
}

/** Catch render errors anywhere below and show a recoverable fallback. */
class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public override state: ErrorBoundaryState = { hasError: false, message: '' }

  public static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Something went wrong.',
    }
  }

  public override componentDidCatch(error: unknown): void {
    console.error('Unhandled UI error', error)
  }

  private readonly handleReload = (): void => {
    window.location.reload()
  }

  public override render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback != null) {
        return this.props.fallback
      }
      return (
        <main className="mx-auto max-w-md px-4 py-20 text-center">
          <h1 className="text-lg font-semibold text-neutral-900">Something went wrong</h1>
          <p className="mt-2 text-sm text-neutral-600">{this.state.message}</p>
          <button
            type="button"
            onClick={this.handleReload}
            className="mt-4 rounded-md bg-indigo-600 px-4 py-2 text-sm text-white hover:bg-indigo-700"
          >
            Reload the app
          </button>
        </main>
      )
    }
    return this.props.children
  }
}

export default ErrorBoundary
