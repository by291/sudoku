/**
 * Shared seed copy button powered by `@ark-ui/react/clipboard` and `cva`.
 *
 * Replaces hand-written `navigator.clipboard` + `setTimeout` ref plumbing across Play and Archive
 * with accessible, automatically timed copy feedback in three visual appearances.
 */

import { Clipboard } from '@ark-ui/react/clipboard';
import { cva, type VariantProps } from 'class-variance-authority';
import { clsx } from 'clsx';
import { Check, Copy } from 'lucide-react';
import styles from './CopySeedButton.module.css';

const copyTriggerVariants = cva('', {
  variants: {
    appearance: {
      chip: styles.chip,
      subtle: styles.subtle,
      icon: styles.icon,
    },
    copied: {
      true: styles.copied,
      false: '',
    },
  },
  defaultVariants: {
    appearance: 'chip',
    copied: false,
  },
});

export type CopySeedAppearance = NonNullable<
  VariantProps<typeof copyTriggerVariants>['appearance']
>;

export interface CopySeedButtonProps {
  seed: number;
  appearance?: CopySeedAppearance;
  ariaLabel?: string;
  title?: string;
  className?: string;
}

export function CopySeedButton({
  seed,
  appearance = 'chip',
  ariaLabel,
  title,
  className,
}: CopySeedButtonProps) {
  const iconSize = appearance === 'chip' ? 12 : appearance === 'subtle' ? 13 : 14;
  const idleLabel = appearance === 'chip' ? `#${seed}` : '复制种子';
  const defaultAriaLabel =
    appearance === 'icon' ? `复制种子 #${seed}` : appearance === 'chip' ? '复制种子码' : undefined;
  const defaultTitle = appearance === 'chip' ? '点击复制当前种子码' : '复制种子码';

  return (
    <Clipboard.Root value={String(seed)} timeout={1500} className={styles.root}>
      <Clipboard.Context>
        {({ copied }) => (
          <Clipboard.Trigger
            type="button"
            className={clsx(copyTriggerVariants({ appearance, copied }), className)}
            aria-label={ariaLabel ?? defaultAriaLabel}
            title={title ?? defaultTitle}
          >
            {copied ? <Check size={iconSize} /> : <Copy size={iconSize} />}
            {appearance !== 'icon' && <span>{copied ? '已复制' : idleLabel}</span>}
          </Clipboard.Trigger>
        )}
      </Clipboard.Context>
    </Clipboard.Root>
  );
}
