import React from 'react';
import { t } from '@/lib/i18n';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('UI error boundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback ?? (
          <div className="bg-surface-container-high text-on-surface m-4 rounded-2xl p-6 text-center">
            <p className="text-title-medium font-semibold">{t('error.title')}</p>
            <p className="text-body-small text-on-surface-variant mt-2">
              {this.state.error?.message ?? t('error.generic')}
            </p>
          </div>
        )
      );
    }
    return this.props.children;
  }
}
