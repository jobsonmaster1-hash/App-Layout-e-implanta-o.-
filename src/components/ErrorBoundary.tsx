import React, { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Ocorreu um erro inesperado no aplicativo.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary capturou erro:', error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  public render() {
    if (this.state.hasError) {
      let friendlyMsg = 'Algo saiu fora do esperado. Seus dados locais continuam protegidos.';
      if (this.state.errorMessage.includes('Quota exceeded')) {
        friendlyMsg =
          'Limite diário de gravação na nuvem atingido. O aplicativo segue salvando localmente no seu dispositivo.';
      } else if (this.state.errorMessage.includes('permission-denied') || this.state.errorMessage.includes('PERMISSION_DENIED')) {
        friendlyMsg =
          'Permissão de sincronização recusada. Verifique se sua conta Google está autenticada corretamente.';
      }

      return (
        <div
          role="alert"
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#0b1220',
            color: '#f8fafc',
            padding: '24px',
            fontFamily: 'system-ui, -apple-system, sans-serif',
          }}
        >
          <div
            style={{
              maxWidth: '460px',
              width: '100%',
              background: '#111827',
              border: '1px solid #334155',
              borderRadius: '14px',
              padding: '24px',
              boxShadow: '0 20px 50px rgba(0,0,0,0.45)',
            }}
          >
            <div style={{ fontSize: '20px', fontWeight: 800, marginBottom: '10px', color: '#ffd400' }}>
              ⚠️ Adonai Studio — Recuperação Segura
            </div>
            <p style={{ fontSize: '14px', lineHeight: 1.5, color: '#cbd5e1', marginBottom: '18px' }}>
              {friendlyMsg}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              style={{
                background: '#22c55e',
                color: '#052e16',
                fontWeight: 800,
                border: 'none',
                borderRadius: '8px',
                padding: '10px 18px',
                cursor: 'pointer',
                fontSize: '14px',
              }}
            >
              🔄 Recarregar Aplicativo
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
