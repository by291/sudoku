/**
 * Atomic icon-only button primitive powered by `class-variance-authority`.
 *
 * Unifies circular header controls (`ThemeToggleButton`, `PlayHeader`, `BookmarkButton`),
 * square row/dialog actions (`ModalDialog`, `ArchiveView`, `LessonPlayer`), and subtle ghost
 * dismiss buttons (`HintHud`, `ModesView`) while forwarding `ref` and all native attributes
 * for Ark UI `asChild` triggers.
 */

import type { ButtonHTMLAttributes, Ref } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { clsx } from 'clsx';
import styles from './IconButton.module.css';

export const iconButtonVariants = cva(styles.base, {
  variants: {
    shape: {
      round: styles.round,
      square: styles.square,
    },
    size: {
      xs: styles.xs,
      sm: styles.sm,
      md: styles.md,
    },
    tone: {
      neutral: styles.neutral,
      subtle: styles.subtle,
      ghost: styles.ghost,
      primary: styles.neutral,
      gold: styles.neutral,
      danger: styles.danger,
    },
    active: {
      true: '',
      false: '',
    },
  },
  compoundVariants: [
    // Active toggles override the neutral base with semantic primary/gold paper-and-ink fills.
    { tone: 'primary', active: true, className: styles.primaryActive },
    { tone: 'gold', active: true, className: styles.goldActive },
  ],
  defaultVariants: {
    shape: 'round',
    size: 'md',
    tone: 'neutral',
    active: false,
  },
});

export interface IconButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof iconButtonVariants> {
  ref?: Ref<HTMLButtonElement>;
}

export function IconButton({
  ref,
  shape,
  size,
  tone,
  active,
  type = 'button',
  className,
  ...rest
}: IconButtonProps) {
  return (
    <button
      ref={ref}
      type={type}
      className={clsx(iconButtonVariants({ shape, size, tone, active }), className)}
      {...rest}
    />
  );
}
