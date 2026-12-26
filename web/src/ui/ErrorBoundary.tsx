/**
 * Lightweight React error boundary isolating lazy-chunk or subtree render failures
 * (such as an offline dynamic `import()` rejection) from crashing the entire application.
 */

import { Component, type ReactNode } from 'react';

export interface ErrorBoundaryProps {
  /** Changing this key resets a previously caught error state cleanly (e.g., new puzzle seed). */
  resetKey?: string | number;
  fallback: ReactNode;
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  lastResetKey: string | number | undefined;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = {
    hasError: false,
    lastResetKey: this.props.resetKey,
  };

  static getDerivedStateFromError(): Partial<ErrorBoundaryState> {
    return { hasError: true };
  }

  static getDerivedStateFromProps(
    props: ErrorBoundaryProps,
    state: ErrorBoundaryState,
  ): ErrorBoundaryState | null {
    // Reset cleanly in the same render pass when the caller supplies a new `resetKey`.
    if (props.resetKey !== state.lastResetKey) {
      return { hasError: false, lastResetKey: props.resetKey };
    }

    return null;
  }

  override render(): ReactNode {
    if (this.state.hasError) {
      return this.props.fallback;
    }

    return this.props.children;
  }
}
