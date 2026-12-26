/**
 * Shared star bookmark toggle button reused across Play header, Victory dialog, and Archive history.
 */

import { clsx } from 'clsx';
import { Star } from 'lucide-react';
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

  return (
    <button
      type="button"
      className={clsx(
        appearance === 'round' && 'round-icon-btn',
        styles[appearance],
        bookmarked && styles.active,
        className,
      )}
      aria-label={label ? undefined : (ariaLabel ?? defaultAriaLabel)}
      aria-pressed={bookmarked}
      title={title ?? defaultTitle}
      onClick={onToggle}
    >
      <Star size={14} fill={bookmarked ? 'currentColor' : 'none'} />
      {label && <span>{label}</span>}
    </button>
  );
}
