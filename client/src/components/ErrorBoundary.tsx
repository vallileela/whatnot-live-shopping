import React from 'react';
import { RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error occurred.',
    };
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
          background: '#fffbe0',
        }}
      >
        <div
          className="wn-card-light"
          style={{
            maxWidth: 400,
            width: '100%',
            textAlign: 'center',
            gap: 12,
            boxShadow: '0 14px 34px rgba(0,0,0,0.08)',
          }}
        >
          <img
            src="/shopon-logo.jpg"
            alt="SHOPON"
            style={{ width: 56, height: 56, borderRadius: 16, margin: '0 auto' }}
          />
          <h3 style={{ margin: 0, fontWeight: 900 }}>Something went wrong in SHOPON</h3>
          <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--muted-light)' }}>
            {this.state.message}
          </p>
          <button
            type="button"
            className="wn-btn wn-btn-brand"
            onClick={() => window.location.reload()}
          >
            <RefreshCw size={15} /> Reload App
          </button>
        </div>
      </div>
    );
  }
}
