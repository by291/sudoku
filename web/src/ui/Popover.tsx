/**
 * Reusable anchored popover built on `@ark-ui/react/popover`.
 *
 * Centralizes Portal rendering, `lazyMount unmountOnExit`, arrow styling, and enter animation
 * so screens like `PlayHeader` never duplicate popover boilerplate. Re-exports `PopoverTitle`
 * and `PopoverDescription` for accessible semantic headings inside custom content layouts.
 */

import type { ReactElement, ReactNode } from 'react';
import { Popover as ArkPopover } from '@ark-ui/react/popover';
import { Portal } from '@ark-ui/react/portal';
import { clsx } from 'clsx';
import styles from './Popover.module.css';

export type PopoverPlacement = 'bottom-start' | 'bottom-end' | 'bottom' | 'top';

export interface PopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Interactive element cloned via Ark UI `asChild` (must forward `ref` and native props). */
  trigger: ReactElement;
  ariaLabel: string;
  placement?: PopoverPlacement;
  gutter?: number;
  contentClassName?: string;
  children: ReactNode;
}

export const PopoverTitle = ArkPopover.Title;
export const PopoverDescription = ArkPopover.Description;

export function Popover({
  open,
  onOpenChange,
  trigger,
  ariaLabel,
  placement = 'bottom-start',
  gutter = 10,
  contentClassName,
  children,
}: PopoverProps) {
  return (
    <ArkPopover.Root
      open={open}
      lazyMount
      unmountOnExit
      positioning={{ placement, gutter }}
      onOpenChange={(details) => onOpenChange(details.open)}
    >
      <ArkPopover.Trigger asChild>{trigger}</ArkPopover.Trigger>

      <Portal>
        <ArkPopover.Positioner className={styles.positioner}>
          <ArkPopover.Content
            className={clsx(styles.content, contentClassName)}
            aria-label={ariaLabel}
          >
            <ArkPopover.Arrow className={styles.arrow}>
              <ArkPopover.ArrowTip className={styles.arrowTip} />
            </ArkPopover.Arrow>

            {children}
          </ArkPopover.Content>
        </ArkPopover.Positioner>
      </Portal>
    </ArkPopover.Root>
  );
}
