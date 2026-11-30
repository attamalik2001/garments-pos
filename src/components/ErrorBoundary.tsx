import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuota: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', isQuota: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = error.message || 'An unexpected error occurred.';
    let isQuota = false;
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string') {
        message = parsed.error;
        if (parsed.path) {
          message = `${parsed.error} (${parsed.operationType} on ${parsed.path})`;
        }
      }
    } catch {
      // keep raw message
    }
    if (message.toLowerCase().includes('quota exceeded')) {
      isQuota = true;
    }
    return { hasError: true, message, isQuota };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('POS ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#f8f9fa] p-6">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8">
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-lg bg-red-50 text-red-700">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h1 className="text-lg font-semibold text-slate-900">
              {this.state.isQuota ? 'Daily Database Quota Reached' : 'Something went wrong'}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {this.state.isQuota
                ? 'Your Firestore free-tier daily quota has been reached. Quota resets tomorrow, or you can upgrade in the Firebase console.'
                : this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-4 w-4" />
              Reload Register
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
