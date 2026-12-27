import {Component, type ErrorInfo, type ReactNode} from 'react';
import {AlertTriangle, RefreshCw} from 'lucide-react';
import {getSavedFormLanguagePrefs} from '../shared/form-languages.ts';
import {translateUi} from '../shared/i18n/index.ts';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Top-level React error boundary preventing unhandled render exceptions
 * from blanking out the clinical workspace.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {hasError: false, errorMessage: ''};
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error instanceof Error ? error.message : 'An unexpected rendering error occurred.',
    };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('OPES CDMS UI ErrorBoundary caught error:', error, info.componentStack);
  }

  private handleReload = () => {
    this.setState({hasError: false, errorMessage: ''});
    window.location.reload();
  };

  private handleResetView = () => {
    this.setState({hasError: false, errorMessage: ''});
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
  };

  override render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const lang = getSavedFormLanguagePrefs().primaryLang;
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-md p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-md bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-amber-700" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-navy">{translateUi('wsx.errTitle', lang)}</h1>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                {translateUi('wsx.errBody', lang)}
              </p>
            </div>
          </div>

          {this.state.errorMessage && (
            <div className="rounded-sm border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-700 break-words">
              {this.state.errorMessage}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-navy text-xs font-semibold text-white hover:bg-navy-hover cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-white" />
              {translateUi('wsx.errRetry', lang)}
            </button>
            <button
              type="button"
              onClick={this.handleResetView}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-sm border border-slate-300 bg-white text-xs font-semibold text-navy hover:bg-slate-50 cursor-pointer"
            >
              {translateUi('wsx.close', lang)}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
