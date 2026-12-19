import { Component } from 'react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[SkillSync] Unhandled UI error:', error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            backgroundColor: '#f5f9fd',
            color: '#0a192f',
            fontFamily:
              "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
          }}
        >
          <div
            style={{
              maxWidth: '480px',
              width: '100%',
              background: '#ffffff',
              border: '1px solid #d7e5f2',
              borderRadius: '16px',
              padding: '32px',
              boxShadow: '0 12px 28px -8px rgba(16, 42, 67, 0.08)',
              textAlign: 'center',
            }}
          >
            <h1 style={{ fontSize: '1.35rem', marginBottom: '10px' }}>
              Something went wrong
            </h1>
            <p
              style={{
                fontSize: '0.95rem',
                color: '#415a77',
                marginBottom: '20px',
                lineHeight: 1.6,
              }}
            >
              SkillSync ran into an unexpected error while loading this view.
              Please reload the page to try again.
            </p>
            {this.state.errorMessage && (
              <p
                style={{
                  fontSize: '0.82rem',
                  color: '#dc2626',
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  borderRadius: '8px',
                  padding: '10px 12px',
                  marginBottom: '20px',
                  wordBreak: 'break-word',
                }}
              >
                {this.state.errorMessage}
              </p>
            )}
            <button
              type="button"
              onClick={this.handleReload}
              style={{
                background: 'linear-gradient(135deg, #1b4973 0%, #2d6ca3 100%)',
                color: '#ffffff',
                border: 'none',
                borderRadius: '10px',
                padding: '11px 22px',
                fontSize: '0.94rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Reload SkillSync
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
