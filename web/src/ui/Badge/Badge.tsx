/**
 * Shared semantic pill badge primitive replacing duplicated badge CSS across Play, Archive, and Records.
 */

import type { ReactNode } from 'react';
import { clsx } from 'clsx';
import styles from './Badge.module.css';

export type BadgeTone = 'neutral' | 'gold' | 'jade' | 'muted';

export interface BadgeProps {
  tone?: BadgeTone;
  className?: string;
  children: ReactNode;
}

export function Badge({ tone = 'neutral', className, children }: BadgeProps) {
  return <span className={clsx(styles.badge, styles[tone], className)}>{children}</span>;
}
