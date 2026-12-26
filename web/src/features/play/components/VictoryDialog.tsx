/**
 * Completion modal displaying match statistics, bookmark toggle, and quick rematch actions.
 */

import { Trophy } from 'lucide-react';
import { formatClock } from '@/lib/dailySeed';
import type { Difficulty } from '@/lib/types';
import { DIFFICULTY_META } from '@/lib/variants';
import { BookmarkButton } from '@/ui/BookmarkButton';
import { ModalDialog } from '@/ui/ModalDialog';
import styles from '../PlayView.module.css';

interface VictoryDialogProps {
  open: boolean;
  variantName: string;
  difficulty: Difficulty;
  elapsedSeconds: number;
  mistakes: number;
  hintsUsed: number;
  isBookmarked: boolean;
  onToggleBookmark: () => void;
  onPlayAgain: () => void;
  onBackHome: () => void;
}

export function VictoryDialog({
  open,
  variantName,
  difficulty,
  elapsedSeconds,
  mistakes,
  hintsUsed,
  isBookmarked,
  onToggleBookmark,
  onPlayAgain,
  onBackHome,
}: VictoryDialogProps) {
  return (
    <ModalDialog
      open={open}
      hideCloseButton
      ariaLabel="恭喜通关"
      title={
        <>
          <Trophy size={20} color="var(--accent-gold)" />
          通关
        </>
      }
      subtitle={`${variantName} · ${DIFFICULTY_META[difficulty].label}`}
    >
      <div className={styles.winStats}>
        <div className={styles.winStatTile}>
          <div className={styles.winStatValue}>{formatClock(elapsedSeconds)}</div>
          <div className={styles.winStatLabel}>总用时</div>
        </div>
        <div className={styles.winStatTile}>
          <div className={styles.winStatValue}>{mistakes}</div>
          <div className={styles.winStatLabel}>失误次数</div>
        </div>
        <div className={styles.winStatTile}>
          <div className={styles.winStatValue}>{hintsUsed}</div>
          <div className={styles.winStatLabel}>使用提示</div>
        </div>
      </div>

      <BookmarkButton
        bookmarked={isBookmarked}
        appearance="wide"
        label={isBookmarked ? '已收藏到对局档案' : '收藏这道题'}
        onToggle={onToggleBookmark}
      />

      <div className={styles.menuActionGrid}>
        <button type="button" className="primary-btn" onClick={onPlayAgain}>
          再来一局
        </button>
        <button type="button" className="secondary-btn" onClick={onBackHome}>
          返回
        </button>
      </div>
    </ModalDialog>
  );
}
