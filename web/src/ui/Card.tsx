/**
 * Reusable Paper & Ink surface container (`Card`) and exported `cardVariants` helper.
 *
 * Intentionally omits `display` rules so feature views can apply flex or grid layouts via
 * `className` without specificity collisions, and exports `cardVariants` so clickable `<button>`
 * cards (such as Academy lessons and Records links) share the exact same surface styling.
 */

import type { HTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { clsx } from 'clsx';
import styles from './Card.module.css';

export const cardVariants = cva(styles.card, {
  variants: {
    padding: {
      none: styles.padNone,
      sm: styles.padSm,
      md: styles.padMd,
      lg: styles.padLg,
    },
    interactive: {
      true: styles.interactive,
      false: '',
    },
  },
  defaultVariants: {
    padding: 'md',
    interactive: false,
  },
});

export type CardElement = 'div' | 'section' | 'article';

export interface CardProps extends HTMLAttributes<HTMLElement>, VariantProps<typeof cardVariants> {
  /** Semantic HTML container element (defaults to `div`). */
  as?: CardElement;
}

export function Card({ as = 'div', padding, interactive, className, ...rest }: CardProps) {
  const Tag = as;

  return <Tag className={clsx(cardVariants({ padding, interactive }), className)} {...rest} />;
}
