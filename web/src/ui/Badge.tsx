/**
 * Shared semantic pill badge primitive powered by `class-variance-authority`.
 */

import type { ReactNode } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { clsx } from 'clsx';
import styles from './Badge.module.css';

const badgeVariants = cva(styles.badge, {
  variants: {
    tone: {
      neutral: styles.neutral,
      gold: styles.gold,
      jade: styles.jade,
      muted: styles.muted,
    },
    size: {
      sm: '',
      md: styles.md,
    },
  },
  defaultVariants: {
    tone: 'neutral',
    size: 'sm',
  },
});

export type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>['tone']>;
export type BadgeSize = NonNullable<VariantProps<typeof badgeVariants>['size']>;

export interface BadgeProps {
  tone?: BadgeTone;
  size?: BadgeSize;
  className?: string;
  children: ReactNode;
}

export function Badge({ tone = 'neutral', size = 'sm', className, children }: BadgeProps) {
  return <span className={clsx(badgeVariants({ tone, size }), className)}>{children}</span>;
}
