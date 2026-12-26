/**
 * Shared star bookmark toggle button reused across Play header, Victory dialog, and Archive history.
 *
 * Composes `IconButton` for circular header and square row variants, and renders a self-contained
 * gold-accent button for the full-width modal appearance so hover styling never conflicts with
 * `Button`'s semantic variants across CSS bundle chunks.
 */

import { clsx } from 'clsx';
import { Star } from 'lucide-react';
import { IconButton } from './IconButton';
import styles from './BookmarkButton.module.css';

export type BookmarkButtonAppearance = 'round' | 'square' | 'wide';

export interface BookmarkButtonProps {
  bookmarked: boolean;
  onToggle: () => void;
  appearance?: BookmarkButtonAppearance;
  label?: string;
  ariaLabel?: string;
  title?: string;
  className?: string;
}

export function BookmarkButton({
  bookmarked,
  onToggle,
  appearance = 'round',
  label,
  ariaLabel,
  title,
  className,
}: BookmarkButtonProps) {
  const defaultAriaLabel = bookmarked ? '取消收藏此题' : '收藏此题';
  const defaultTitle = bookmarked ? '已收藏，点击取消' : '收藏这道题到对局档案';
  const resolvedAriaLabel = label ? undefined : (ariaLabel ?? defaultAriaLabel);
  const resolvedTitle = title ?? defaultTitle;

  if (appearance === 'wide') {
    return (
      <button
        type="button"
        className={clsx(styles.wide, bookmarked && styles.wideActive, className)}
        aria-label={resolvedAriaLabel}
        aria-pressed={bookmarked}
        title={resolvedTitle}
        onClick={onToggle}
      >
        <Star size={14} fill={bookmarked ? 'currentColor' : 'none'} />
        {label && <span>{label}</span>}
      </button>
    );
  }

  return (
    <IconButton
      shape={appearance}
      size={appearance === 'round' ? 'md' : 'sm'}
      tone={appearance === 'square' && !bookmarked ? 'subtle' : 'gold'}
      active={bookmarked}
      className={className}
      aria-label={resolvedAriaLabel}
      aria-pressed={bookmarked}
      title={resolvedTitle}
      onClick={onToggle}
    >
      <Star size={14} fill={bookmarked ? 'currentColor' : 'none'} />
    </IconButton>
  );
}
