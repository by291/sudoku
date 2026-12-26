/**
 * Atomic Paper & Ink button primitive powered by `class-variance-authority`.
 *
 * Replaces global `.primary-btn`, `.secondary-btn`, `.icon-btn`, `.text-link-btn`, and ad-hoc
 * page button classes while preserving full React 19 `ref` and native `<button>` attribute
 * forwarding so Ark UI `asChild` triggers work transparently.
 */

import type { ButtonHTMLAttributes, Ref } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { clsx } from 'clsx';
import styles from './Button.module.css';

export const buttonVariants = cva(styles.base, {
  variants: {
    variant: {
      primary: styles.primary,
      secondary: styles.secondary,
      subtle: styles.subtle,
      ghost: styles.ghost,
      link: styles.link,
    },
    size: {
      xs: styles.xs,
      sm: styles.sm,
      md: styles.md,
      lg: styles.lg,
    },
    align: {
      center: '',
      between: styles.alignBetween,
    },
    pill: {
      true: styles.pill,
      false: '',
    },
    fullWidth: {
      true: styles.fullWidth,
      false: '',
    },
  },
  compoundVariants: [
    // Keep text links flush with inline metadata even if callers omit an explicit size.
    { variant: 'link', className: styles.linkReset },
  ],
  defaultVariants: {
    variant: 'secondary',
    size: 'md',
    align: 'center',
    pill: false,
    fullWidth: false,
  },
});

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  ref?: Ref<HTMLButtonElement>;
}

export function Button({
  ref,
  variant,
  size,
  align,
  pill,
  fullWidth,
  type = 'button',
  className,
  ...rest
}: ButtonProps) {
  return (
    <button
      ref={ref}
      type={type}
      className={clsx(buttonVariants({ variant, size, align, pill, fullWidth }), className)}
      {...rest}
    />
  );
}
