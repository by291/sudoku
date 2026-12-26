/**
 * Completion modal displaying match statistics, bookmark toggle, and quick rematch actions.
 *
 * Subscribes reactively to `usePlayClockStore` so elapsed seconds stay pure for React Compiler,
 * and distinguishes Daily Challenge completions (`继续同玩法`) from normal rematches (`再来一局`).
 */

import { Trophy } from 'lucide-react';
import { formatClock } from '@/lib/format';
import type { Difficulty } from '@/lib/types';
import { DIFFICULTY_META } from '@/lib/variants';
import { usePlayClockStore } from '@/stores';
import { BookmarkButton } from '@/ui/BookmarkButton';
import { Button } from '@/ui/Button';
import { ModalDialog } from '@/ui/ModalDialog';
import styles from '../PlayView.module.css';

export interface VictoryDialogProps {
  open: boolean;
  variantName: string;
  difficulty: Difficulty;
  isDaily: boolean;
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
  isDaily,
  mistakes,
  hintsUsed,
  isBookmarked,
  onToggleBookmark,
  onPlayAgain,
  onBackHome,
}: VictoryDialogProps) {
  const elapsedSeconds = usePlayClockStore((s) => s.displaySeconds);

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
        <Button variant="primary" onClick={onPlayAgain}>
          {isDaily ? '继续同玩法' : '再来一局'}
        </Button>
        <Button variant="secondary" onClick={onBackHome}>
          返回
        </Button>
      </div>
    </ModalDialog>
  );
}
