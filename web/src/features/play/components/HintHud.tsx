/**
 * Floating bottom-centered Hint HUD pill displayed below the Zen board stage.
 */

import { clsx } from 'clsx';
import { AlertCircle, CheckCircle2, Lightbulb, X } from 'lucide-react';
import type { HintKind } from '@/lib/types';
import { Button } from '@/ui/Button';
import { IconButton } from '@/ui/IconButton';
import { formatCellCoord, formatLogicalHintSummary } from '../model/hintFormatter';
import styles from '../PlayView.module.css';

interface HintHudProps {
  hint: HintKind;
  onApply: () => void;
  onDismiss: () => void;
}

export function HintHud({ hint, onApply, onDismiss }: HintHudProps) {
  const canApply = hint.kind === 'LogicalPlacement' || hint.kind === 'RevealCell';

  return (
    <output className={clsx(styles.hintHud, hint.kind === 'MistakeFound' && styles.hintHudMistake)}>
      <span className={styles.hintHudIcon} aria-hidden="true">
        {hint.kind === 'MistakeFound' ? (
          <AlertCircle size={16} />
        ) : hint.kind === 'AlreadySolved' ? (
          <CheckCircle2 size={16} />
        ) : (
          <Lightbulb size={16} />
        )}
      </span>

      <span className={styles.hintHudText}>
        {hint.kind === 'MistakeFound' && (
          <>
            <strong>{hint.wrongCells.length} 处错格</strong>已标红
          </>
        )}
        {hint.kind === 'AlreadySolved' && '盘面已完成'}
        {hint.kind === 'LogicalPlacement' && formatLogicalHintSummary(hint)}
        {hint.kind === 'RevealCell' && `${formatCellCoord(hint.targetCell)}可突破`}
      </span>

      <div className={styles.hintHudActions}>
        {canApply && (
          <Button variant="primary" size="sm" pill onClick={onApply}>
            填入
          </Button>
        )}
        <IconButton
          shape="round"
          size="xs"
          tone="ghost"
          aria-label="关闭提示"
          title="关闭提示"
          onClick={onDismiss}
        >
          <X size={14} />
        </IconButton>
      </div>
    </output>
  );
}
