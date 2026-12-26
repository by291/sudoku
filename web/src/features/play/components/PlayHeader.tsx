/**
 * Top-bar clusters for the Zen Play screen: variant title, badges, anchored rules guide popover,
 * seed copy chip, timer/mistake metrics, pause, candidate toggle, confirm-new-game popover, and bookmark.
 */

import { HelpCircle, Pause, Play, Shuffle, Sparkles } from 'lucide-react';
import { formatClock } from '@/lib/format';
import type { Difficulty } from '@/lib/types';
import { DIFFICULTY_META, type VariantMeta } from '@/lib/variants';
import { usePlayClockStore } from '@/stores';
import { Badge } from '@/ui/Badge';
import { BookmarkButton } from '@/ui/BookmarkButton';
import { Button } from '@/ui/Button';
import { CopySeedButton } from '@/ui/CopySeedButton';
import { IconButton } from '@/ui/IconButton';
import { Popover, PopoverDescription, PopoverTitle } from '@/ui/Popover';
import { VariantArtwork } from '@/ui/VariantArtwork';
import styles from '../PlayView.module.css';

interface PlayHeaderLeftProps {
  variantMeta: VariantMeta;
  difficulty: Difficulty;
  isDaily: boolean;
  seed: number | null;
  rulesOpen: boolean;
  onRulesOpenChange: (open: boolean) => void;
}

export function PlayHeaderLeft({
  variantMeta,
  difficulty,
  isDaily,
  seed,
  rulesOpen,
  onRulesOpenChange,
}: PlayHeaderLeftProps) {
  return (
    <>
      <div className={styles.modeTitle}>
        <span>{variantMeta.name}</span>
        <Badge tone="neutral">{DIFFICULTY_META[difficulty].label}</Badge>
        {isDaily && <Badge tone="gold">今日挑战</Badge>}
      </div>

      <Popover
        open={rulesOpen}
        onOpenChange={onRulesOpenChange}
        placement="bottom-start"
        ariaLabel="玩法规则"
        contentClassName={styles.rulesPopover}
        trigger={
          <IconButton shape="round" size="md" aria-label="查看规则说明" title="查看玩法规则">
            <HelpCircle size={15} />
          </IconButton>
        }
      >
        <div className={styles.rulesPopoverHead}>
          <VariantArtwork variant={variantMeta.kind} size={38} />
          <div className={styles.rulesPopoverCopy}>
            <PopoverTitle className={styles.rulesPopoverTitle}>{variantMeta.name}</PopoverTitle>
            <PopoverDescription className={styles.rulesPopoverDesc}>
              {variantMeta.fullRule}
            </PopoverDescription>
          </div>
        </div>
      </Popover>

      {seed !== null && <CopySeedButton seed={seed} appearance="chip" />}
    </>
  );
}

interface PlayHeaderRightProps {
  mistakes: number;
  paused: boolean;
  loading: boolean;
  isPlaying: boolean;
  isDaily: boolean;
  allNotesFilled: boolean;
  seed: number | null;
  isBookmarked: boolean;
  confirmNewGameOpen: boolean;
  onTogglePause: () => void;
  onToggleAllNotes: () => void;
  onConfirmNewGameOpenChange: (open: boolean) => void;
  onConfirmNewGame: () => void;
  onStartImmediateNewGame: () => void;
  onToggleBookmark: () => void;
}

/** Leaf component subscribed exclusively to `usePlayClockStore` so 1s ticks stay isolated. */
function PlayClock() {
  const seconds = usePlayClockStore((s) => s.displaySeconds);

  return <span className={styles.clock}>{formatClock(seconds)}</span>;
}

export function PlayHeaderRight({
  mistakes,
  paused,
  loading,
  isPlaying,
  isDaily,
  allNotesFilled,
  seed,
  isBookmarked,
  confirmNewGameOpen,
  onTogglePause,
  onToggleAllNotes,
  onConfirmNewGameOpenChange,
  onConfirmNewGame,
  onStartImmediateNewGame,
  onToggleBookmark,
}: PlayHeaderRightProps) {
  return (
    <>
      <div className={styles.metrics}>
        <span className={styles.mistakes}>失误 {mistakes}</span>
        <PlayClock />
      </div>

      <IconButton
        shape="round"
        size="md"
        title={paused ? '继续计时' : '暂停计时'}
        aria-label={paused ? '继续计时' : '暂停计时'}
        onClick={onTogglePause}
      >
        {paused ? <Play size={14} /> : <Pause size={14} />}
      </IconButton>

      <IconButton
        shape="round"
        size="md"
        tone="primary"
        active={allNotesFilled}
        disabled={loading || paused || !isPlaying}
        aria-label={allNotesFilled ? '清空候选数' : '填入候选数'}
        aria-pressed={allNotesFilled}
        title={allNotesFilled ? '清空全部候选数' : '一键填入合法候选数'}
        onClick={onToggleAllNotes}
      >
        <Sparkles size={15} />
      </IconButton>

      {!isDaily && (
        <Popover
          open={confirmNewGameOpen}
          placement="bottom-end"
          padding="sm"
          ariaLabel="确认新开一局"
          contentClassName={styles.confirmPopover}
          onOpenChange={(open) => {
            // Skip confirmation when the puzzle is already finished; guard active games only.
            if (open && !isPlaying) {
              onStartImmediateNewGame();
              return;
            }
            onConfirmNewGameOpenChange(open);
          }}
          trigger={
            <IconButton
              shape="round"
              size="md"
              disabled={loading}
              aria-label="新开一局"
              title="同玩法同难度新开一局"
            >
              <Shuffle size={14} />
            </IconButton>
          }
        >
          <PopoverDescription className={styles.confirmPopoverText}>
            放弃当前进度，新开一局？
          </PopoverDescription>

          <div className={styles.confirmPopoverActions}>
            <Button variant="ghost" size="xs" onClick={() => onConfirmNewGameOpenChange(false)}>
              取消
            </Button>
            <Button variant="primary" size="xs" onClick={onConfirmNewGame}>
              确定
            </Button>
          </div>
        </Popover>
      )}

      {seed !== null && (
        <BookmarkButton bookmarked={isBookmarked} appearance="round" onToggle={onToggleBookmark} />
      )}
    </>
  );
}
