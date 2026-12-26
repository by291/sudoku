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
import { Button } from './Button';
import { ThemeToggleButton } from './ThemeToggleButton';
import styles from './SubpageLayout.module.css';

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
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.headerCluster}>
          <Button variant="secondary" size="sm" onClick={onBack}>
            <ArrowLeft size={15} />
            {backLabel}
          </Button>

          {title !== undefined && <h1 className={styles.title}>{title}</h1>}
          {headerLeft}
        </div>

        <div className={styles.headerCluster}>
          {headerRight}
          <ThemeToggleButton />
        </div>
      </header>

      <main className={clsx(styles.main, centered && styles.mainCentered)}>{children}</main>

      {footer}
    </div>
  );
}
