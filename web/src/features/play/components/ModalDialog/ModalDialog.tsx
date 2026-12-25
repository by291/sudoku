/**
 * Reusable accessible modal dialog built on `@ark-ui/react/dialog`.
 *
 * Provides keyboard Escape dismissal, focus trapping, scroll lock, backdrop click dismissal,
 * and consistent Paper & Ink styling across Play modals.
 */

import type { ReactNode } from 'react';
import { Dialog } from '@ark-ui/react/dialog';
import { Portal } from '@ark-ui/react/portal';
import { X } from 'lucide-react';
import styles from './ModalDialog.module.css';

interface ModalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  subtitle?: ReactNode;
  leadingVisual?: ReactNode;
  ariaLabel?: string;
  hideCloseButton?: boolean;
  children: ReactNode;
}

export function ModalDialog({
  open,
  onOpenChange,
  title,
  subtitle,
  leadingVisual,
  ariaLabel,
  hideCloseButton = false,
  children,
}: ModalDialogProps) {
  return (
    <Dialog.Root
      open={open}
      lazyMount
      unmountOnExit
      onOpenChange={(details) => onOpenChange(details.open)}
      closeOnInteractOutside={!hideCloseButton}
      closeOnEscape={!hideCloseButton}
    >
      <Portal>
        <Dialog.Backdrop className={styles.backdrop} />
        <Dialog.Positioner className={styles.positioner}>
          <Dialog.Content className={styles.card} aria-label={ariaLabel}>
            <div className={styles.header}>
              <div className={styles.titleRow}>
                {leadingVisual}
                <div>
                  <Dialog.Title className={styles.title}>{title}</Dialog.Title>
                  {subtitle && (
                    <Dialog.Description className={styles.subtitle}>{subtitle}</Dialog.Description>
                  )}
                </div>
              </div>

              {!hideCloseButton && (
                <Dialog.CloseTrigger className={`icon-btn ${styles.closeBtn}`} aria-label="关闭">
                  <X size={16} />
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
