import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('UI ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#f4f9ff] text-[#0f2744]">
          <div className="max-w-md w-full surface-sky-card rounded-2xl p-6 space-y-4">
            <h1 className="text-lg font-semibold font-display text-[#0f2744]">Something went wrong</h1>
            <p className="text-sm text-[#4b6584] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-sky px-4 py-2 text-sm font-medium rounded-xl"
            >
              Reload Meridian
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
