/**
 * Unified subpage chrome shared across Modes, Play, Archive, Records, Academy Hub, and Lesson Detail.
 *
 * Provides the fixed 1140px viewport header (back button + left content + right actions + theme
 * toggle), scrollable content container, and optional footer slot so individual screens never
 * duplicate header layout markup or theme-toggle wiring.
 */

import type { ReactNode } from 'react';
import { clsx } from 'clsx';
import { ArrowLeft } from 'lucide-react';
import { ThemeToggleButton } from '@/ui/ThemeToggleButton';

export interface SubpageLayoutProps {
  /** Standard `<h1>` page title rendered directly beside the back button. */
  title?: ReactNode;
  /** Label for the top-left navigation back button (defaults to `首页`). */
  backLabel?: string;
  onBack: () => void;
  /** Extra controls placed inside the left header cluster after `title`. */
  headerLeft?: ReactNode;
  /** Extra controls placed inside the right header cluster before `ThemeToggleButton`. */
  headerRight?: ReactNode;
  /** Vertically centers the main content column (used by Modes, Play, and Lesson Detail). */
  centered?: boolean;
  /** Optional footer slot rendered below `<main>` (e.g., Play shortcut legend). */
  footer?: ReactNode;
  children: ReactNode;
}

export function SubpageLayout({
  title,
  backLabel = '首页',
  onBack,
  headerLeft,
  headerRight,
  centered = false,
  footer,
  children,
}: SubpageLayoutProps) {
  return (
    <div className="subpage-shell">
      <header className="subpage-header">
        <div className="subpage-header-left">
          <button type="button" className="icon-btn" onClick={onBack}>
            <ArrowLeft size={15} />
            {backLabel}
          </button>

          {title !== undefined && <h1 className="subpage-title">{title}</h1>}
          {headerLeft}
        </div>

        <div className="subpage-header-right">
          {headerRight}
          <ThemeToggleButton />
        </div>
      </header>

      <main className={clsx('subpage-main', centered && 'subpage-main--centered')}>{children}</main>

      {footer}
    </div>
  );
}
