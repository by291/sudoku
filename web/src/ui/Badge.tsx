/**
 * Shared semantic pill badge primitive replacing duplicated badge CSS across Play, Archive, and Records.
 */

import type { ReactNode } from 'react';
import { clsx } from 'clsx';
import styles from './Badge.module.css';

export type BadgeTone = 'neutral' | 'gold' | 'jade' | 'muted';
export type BadgeSize = 'sm' | 'md';

export interface BadgeProps {
  tone?: BadgeTone;
  size?: BadgeSize;
  className?: string;
  children: ReactNode;
}

export function Badge({ tone = 'neutral', size = 'sm', className, children }: BadgeProps) {
  return (
    <span className={clsx(styles.badge, styles[tone], size === 'md' && styles.md, className)}>
      {children}
    </span>
  );
}
