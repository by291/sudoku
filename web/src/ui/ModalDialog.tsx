/**
 * Reusable accessible modal dialog built on `@ark-ui/react/dialog`.
 *
 * Provides keyboard Escape dismissal, focus trapping, scroll lock, backdrop click dismissal,
 * and consistent Paper & Ink styling across NineGrid screens.
 */

import type { ReactNode } from 'react';
import { Dialog } from '@ark-ui/react/dialog';
import { Portal } from '@ark-ui/react/portal';
import { X } from 'lucide-react';
import { IconButton } from './IconButton';
import styles from './ModalDialog.module.css';

export interface ModalDialogProps {
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  title: ReactNode;
  subtitle?: ReactNode;
  ariaLabel?: string;
  hideCloseButton?: boolean;
  children: ReactNode;
}

export function ModalDialog({
  open,
  onOpenChange,
  title,
  subtitle,
  ariaLabel,
  hideCloseButton = false,
  children,
}: ModalDialogProps) {
  return (
    <Dialog.Root
      open={open}
      lazyMount
      unmountOnExit
      onOpenChange={(details) => onOpenChange?.(details.open)}
      closeOnInteractOutside={!hideCloseButton}
      closeOnEscape={!hideCloseButton}
    >
      <Portal>
        <Dialog.Backdrop className={styles.backdrop} />
        <Dialog.Positioner className={styles.positioner}>
          <Dialog.Content className={styles.card} aria-label={ariaLabel}>
            <div className={styles.header}>
              <div className={styles.titleRow}>
                <div>
                  <Dialog.Title className={styles.title}>{title}</Dialog.Title>
                  {subtitle && (
                    <Dialog.Description className={styles.subtitle}>{subtitle}</Dialog.Description>
                  )}
                </div>
              </div>

              {!hideCloseButton && (
                <Dialog.CloseTrigger asChild>
                  <IconButton shape="square" size="sm" tone="neutral" aria-label="关闭">
                    <X size={16} />
                  </IconButton>
                </Dialog.CloseTrigger>
              )}
            </div>

            {children}
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
