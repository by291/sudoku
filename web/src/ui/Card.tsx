/**
 * Reusable Paper & Ink surface container (`Card`) and exported `cardVariants` helper.
 *
 * Intentionally omits `display` rules — and emits no `padding` rule when `padding="none"` — so
 * feature views can apply flex/grid layouts or bespoke container padding via `className` without
 * CSS chunk-order collisions. Exports `cardVariants` so clickable `<button>` cards (such as
 * Academy lessons and Records links) share the exact same surface styling.
 */

import type { HTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { clsx } from 'clsx';
import styles from './Card.module.css';

export const cardVariants = cva(styles.card, {
  variants: {
    padding: {
      // Deliberately empty so callers passing custom padding (e.g. `.historyList`, `.lessonCard`) never race against `padding: 0`.
      none: '',
      sm: styles.padSm,
      md: styles.padMd,
      lg: styles.padLg,
    },
    radius: {
      md: styles.radiusMd,
      lg: styles.radiusLg,
    },
    interactive: {
      true: styles.interactive,
      false: '',
    },
  },
  defaultVariants: {
    padding: 'md',
    radius: 'lg',
    interactive: false,
  },
});

export type CardElement = 'div' | 'section' | 'article';

export interface CardProps extends HTMLAttributes<HTMLElement>, VariantProps<typeof cardVariants> {
  /** Semantic HTML container element (defaults to `div`). */
  as?: CardElement;
}

export function Card({ as = 'div', padding, radius, interactive, className, ...rest }: CardProps) {
  const Tag = as;

  return (
    <Tag className={clsx(cardVariants({ padding, radius, interactive }), className)} {...rest} />
  );
}
