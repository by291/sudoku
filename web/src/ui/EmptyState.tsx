/**
 * Standardized empty-state card composing `Card` for zero-data views (Bookmarks, History, etc.).
 */

import type { ReactNode } from 'react';
import { clsx } from 'clsx';
import { Card } from './Card';
import styles from './EmptyState.module.css';

export interface EmptyStateProps {
  icon: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <Card padding="none" className={clsx(styles.empty, className)}>
      <div className={styles.icon} aria-hidden="true">
        {icon}
      </div>

      <div className={styles.title}>{title}</div>

      {description && <p className={styles.description}>{description}</p>}

      {action && <div className={styles.action}>{action}</div>}
    </Card>
  );
}
