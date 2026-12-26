/**
 * Accessible segmented single-choice filter powered by `@ark-ui/react/segment-group`.
 *
 * Exposes valid `radiogroup` / `radio` WAI-ARIA semantics for filter bars (Match Archive and
 * Techniques Academy) so filtering never misuses `role="tab"` without matching `tabpanel`s.
 */

import type { ReactNode } from 'react';
import { SegmentGroup } from '@ark-ui/react/segment-group';
import { cva, type VariantProps } from 'class-variance-authority';
import { clsx } from 'clsx';
import styles from './SegmentedControl.module.css';

const segmentItemVariants = cva(styles.item, {
  variants: {
    appearance: {
      pill: styles.pill,
      surface: styles.surface,
    },
  },
  defaultVariants: {
    appearance: 'pill',
  },
});

export type SegmentedAppearance = NonNullable<
  VariantProps<typeof segmentItemVariants>['appearance']
>;

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  appearance?: SegmentedAppearance;
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  appearance = 'pill',
  className,
}: SegmentedControlProps<T>) {
  return (
    <SegmentGroup.Root
      className={clsx(styles.root, className)}
      value={value}
      aria-label={ariaLabel}
      onValueChange={(details) => {
        // Guard against null deselection or redundant callbacks when the active option is clicked.
        if (details.value !== null && details.value !== value) {
          onChange(details.value as T);
        }
      }}
    >
      {options.map((opt) => (
        <SegmentGroup.Item
          key={opt.value}
          value={opt.value}
          className={segmentItemVariants({ appearance })}
        >
          <SegmentGroup.ItemHiddenInput />
          <SegmentGroup.ItemText>{opt.label}</SegmentGroup.ItemText>
        </SegmentGroup.Item>
      ))}
    </SegmentGroup.Root>
  );
}
