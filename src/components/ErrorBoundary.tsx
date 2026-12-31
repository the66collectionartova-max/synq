import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

function formatErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? 'Unexpected error');
  if (raw.startsWith('{') && raw.includes('"error"')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string; operationType?: string; path?: string };
      if (parsed.error && /permission/i.test(parsed.error)) {
        return `Access denied while reading or updating ${parsed.path || 'your workspace'}. Try signing out and signing back in with a verified Google account.`;
      }
      if (parsed.error) {
        return parsed.error;
      }
    } catch {
      return raw;
    }
  }
  return raw;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: formatErrorMessage(error),
    };
  }

  public componentDidCatch(error: Error): void {
    console.error('Synq ErrorBoundary caught:', error);
  }

  private handleReload = (): void => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  public render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#07090F] text-[#F4F6FB] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl bg-[#0D111B] border border-[#1C2438] p-7">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-[#1C58F2]/15 text-[#6694FF] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-display text-lg font-semibold text-[#F4F6FB]">
                  Something interrupted Synq
                </h1>
                <p className="text-xs text-[#9AA5BC]">Your saved memories remain intact</p>
              </div>
            </div>
            <p className="text-sm text-[#9AA5BC] leading-relaxed mb-6 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#1C58F2] hover:bg-[#2E68FF] text-white text-sm font-medium transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Synq
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
