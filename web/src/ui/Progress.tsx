/**
 * Accessible linear and circular progress indicator powered by `@ark-ui/react/progress`.
 *
 * Replaces hand-rolled SVG circumference math in `RecordsView` and ad-hoc percentage bars in
 * `AcademyHubView` with a single ARIA-compliant `progressbar` primitive that safely clamps
 * out-of-range or non-finite numeric bounds, and supports `decorative` mode when adjacent
 * text already announces the exact progress count.
 */

import type { CSSProperties } from 'react';
import { Progress as ArkProgress } from '@ark-ui/react/progress';
import { cva, type VariantProps } from 'class-variance-authority';
import { clsx } from 'clsx';
import styles from './Progress.module.css';

const linearRangeVariants = cva(styles.range, {
  variants: {
    tone: {
      primary: styles.rangePrimary,
      jade: styles.rangeJade,
      gold: styles.rangeGold,
    },
  },
  defaultVariants: {
    tone: 'primary',
  },
});

const circleRangeVariants = cva(styles.circleRange, {
  variants: {
    tone: {
      primary: styles.circlePrimary,
      jade: styles.circleJade,
      gold: styles.circleGold,
    },
  },
  defaultVariants: {
    tone: 'primary',
  },
});

export type ProgressTone = NonNullable<VariantProps<typeof linearRangeVariants>['tone']>;

type ProgressAccessibilityProps =
  | {
      /** Hides the indicator from assistive tech when adjacent text already states the progress. */
      decorative: true;
      ariaLabel?: string;
    }
  | {
      decorative?: false;
      ariaLabel: string;
    };

export type ProgressProps = {
  variant: 'linear' | 'ring';
  value: number;
  max?: number;
  tone?: ProgressTone;
  /** Ring diameter in pixels (used when `variant === 'ring'`, defaults to `54`). */
  size?: number;
  /** Ring stroke thickness in pixels (used when `variant === 'ring'`, defaults to `5`). */
  thickness?: number;
  className?: string;
} & ProgressAccessibilityProps;

export function Progress({
  variant,
  value,
  max = 100,
  tone = 'primary',
  size = 54,
  thickness = 5,
  decorative = false,
  ariaLabel,
  className,
}: ProgressProps) {
  // Clamp bounds defensively so invalid or zero denominators never produce NaN ARIA/SVG attributes.
  const safeMax = Number.isFinite(max) && max >= 1 ? max : 1;
  const rawValue = Number.isFinite(value) ? value : 0;
  const safeValue = Math.max(0, Math.min(safeMax, rawValue));

  if (variant === 'ring') {
    const ringStyle = {
      '--size': `${size}px`,
      '--thickness': `${thickness}px`,
    } as CSSProperties;

    return (
      <ArkProgress.Root
        min={0}
        max={safeMax}
        value={safeValue}
        aria-hidden={decorative || undefined}
        className={clsx(styles.root, className)}
      >
        <ArkProgress.Circle
          className={styles.circle}
          style={ringStyle}
          aria-label={decorative ? undefined : ariaLabel}
        >
          <ArkProgress.CircleTrack className={styles.circleTrack} />
          <ArkProgress.CircleRange className={circleRangeVariants({ tone })} />
        </ArkProgress.Circle>
      </ArkProgress.Root>
    );
  }

  return (
    <ArkProgress.Root
      min={0}
      max={safeMax}
      value={safeValue}
      aria-hidden={decorative || undefined}
      className={clsx(styles.root, className)}
    >
      <ArkProgress.Track className={styles.track} aria-label={decorative ? undefined : ariaLabel}>
        <ArkProgress.Range className={linearRangeVariants({ tone })} />
      </ArkProgress.Track>
    </ArkProgress.Root>
  );
}
