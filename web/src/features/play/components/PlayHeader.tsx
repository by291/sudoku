/**
 * Top-bar clusters for the Zen Play screen: variant title, badges, anchored rules guide popover,
 * seed copy chip, timer/mistake metrics, pause, candidate toggle, confirm-new-game popover, and bookmark.
 */

import { useSyncExternalStore } from 'react';
import { Popover } from '@ark-ui/react/popover';
import { Portal } from '@ark-ui/react/portal';
import { clsx } from 'clsx';
import { HelpCircle, Pause, Play, Shuffle, Sparkles } from 'lucide-react';
import { formatClock } from '@/lib/dailySeed';
import type { Difficulty } from '@/lib/types';
import { DIFFICULTY_META, type VariantMeta } from '@/lib/variants';
import { Badge } from '@/ui/Badge';
import { BookmarkButton } from '@/ui/BookmarkButton';
import { CopySeedButton } from '@/ui/CopySeedButton';
import { VariantArtwork } from '@/ui/VariantArtwork';
import type { PlayClockStore } from '../hooks/usePlaySession';
import styles from '../PlayView.module.css';

interface PlayHeaderLeftProps {
  variantMeta: VariantMeta;
  difficulty: Difficulty;
  isDaily: boolean;
  seed: number | null;
  isActive: boolean;
  rulesOpen: boolean;
  onRulesOpenChange: (open: boolean) => void;
}

export function PlayHeaderLeft({
  variantMeta,
  difficulty,
  isDaily,
  seed,
  isActive,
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

      <Popover.Root
        open={isActive && rulesOpen}
        lazyMount
        unmountOnExit
        positioning={{ placement: 'bottom-start', gutter: 10 }}
        onOpenChange={(details) => onRulesOpenChange(details.open)}
      >
        <Popover.Trigger asChild>
          <button
            type="button"
            className={clsx('round-icon-btn', styles.compactRound)}
            aria-label="查看规则说明"
            title="查看玩法规则"
          >
            <HelpCircle size={15} />
          </button>
        </Popover.Trigger>

        <Portal>
          <Popover.Positioner className={styles.headerPopoverPositioner}>
            <Popover.Content className={styles.rulesPopover} aria-label="玩法规则">
              <Popover.Arrow className={styles.headerPopoverArrow}>
                <Popover.ArrowTip className={styles.headerPopoverArrowTip} />
              </Popover.Arrow>

              <div className={styles.rulesPopoverHead}>
                <div className={styles.artworkMini}>
                  <VariantArtwork variant={variantMeta.kind} />
                </div>
                <div className={styles.rulesPopoverCopy}>
                  <Popover.Title className={styles.rulesPopoverTitle}>
                    {variantMeta.name}
                  </Popover.Title>
                  <Popover.Description className={styles.rulesPopoverDesc}>
                    {variantMeta.fullRule}
                  </Popover.Description>
                </div>
              </div>
            </Popover.Content>
          </Popover.Positioner>
        </Portal>
      </Popover.Root>

      {seed !== null && <CopySeedButton seed={seed} appearance="chip" />}
    </>
  );
}

interface PlayHeaderRightProps {
  mistakes: number;
  clock: PlayClockStore;
  paused: boolean;
  loading: boolean;
  isPlaying: boolean;
  isDaily: boolean;
  allNotesFilled: boolean;
  seed: number | null;
  isBookmarked: boolean;
  isActive: boolean;
  confirmNewGameOpen: boolean;
  onTogglePause: () => void;
  onToggleAllNotes: () => void;
  onConfirmNewGameOpenChange: (open: boolean) => void;
  onConfirmNewGame: () => void;
  onStartImmediateNewGame: () => void;
  onToggleBookmark: () => void;
}

/** Leaf component subscribed to 1s timer ticks so clock updates never re-render the header or board. */
function PlayClock({ clock }: { clock: PlayClockStore }) {
  const seconds = useSyncExternalStore(clock.subscribe, clock.getSeconds, clock.getSeconds);
  return <span className={styles.clock}>{formatClock(seconds)}</span>;
}

export function PlayHeaderRight({
  mistakes,
  clock,
  paused,
  loading,
  isPlaying,
  isDaily,
  allNotesFilled,
  seed,
  isBookmarked,
  isActive,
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
        <PlayClock clock={clock} />
      </div>

      <button
        type="button"
        className={clsx('round-icon-btn', styles.compactRound)}
        title={paused ? '继续计时' : '暂停计时'}
        aria-label={paused ? '继续计时' : '暂停计时'}
        onClick={onTogglePause}
      >
        {paused ? <Play size={14} /> : <Pause size={14} />}
      </button>

      <button
        type="button"
        className={clsx(
          'round-icon-btn',
          styles.compactRound,
          allNotesFilled && styles.compactRoundActive,
        )}
        disabled={loading || paused || !isPlaying}
        aria-label={allNotesFilled ? '清空候选数' : '填入候选数'}
        aria-pressed={allNotesFilled}
        title={allNotesFilled ? '清空全部候选数' : '一键填入合法候选数'}
        onClick={onToggleAllNotes}
      >
        <Sparkles size={15} />
      </button>

      {!isDaily && (
        <Popover.Root
          open={isActive && confirmNewGameOpen}
          lazyMount
          unmountOnExit
          positioning={{ placement: 'bottom-end', gutter: 10 }}
          onOpenChange={(details) => {
            // Skip confirmation when the puzzle is already finished; guard active games only.
            if (details.open && !isPlaying) {
              onStartImmediateNewGame();
              return;
            }
            onConfirmNewGameOpenChange(details.open);
          }}
        >
          <Popover.Trigger asChild>
            <button
              type="button"
              className={clsx('round-icon-btn', styles.compactRound)}
              disabled={loading}
              aria-label="新开一局"
              title="同玩法同难度新开一局"
            >
              <Shuffle size={14} />
            </button>
          </Popover.Trigger>

          <Portal>
            <Popover.Positioner className={styles.headerPopoverPositioner}>
              <Popover.Content className={styles.confirmPopover} aria-label="确认新开一局">
                <Popover.Arrow className={styles.headerPopoverArrow}>
                  <Popover.ArrowTip className={styles.headerPopoverArrowTip} />
                </Popover.Arrow>

                <Popover.Description className={styles.confirmPopoverText}>
                  放弃当前进度，新开一局？
                </Popover.Description>

                <div className={styles.confirmPopoverActions}>
                  <button
                    type="button"
                    className={styles.confirmCancelBtn}
                    onClick={() => onConfirmNewGameOpenChange(false)}
                  >
                    取消
                  </button>
                  <button type="button" className={styles.confirmOkBtn} onClick={onConfirmNewGame}>
                    确定
                  </button>
                </div>
              </Popover.Content>
            </Popover.Positioner>
          </Portal>
        </Popover.Root>
      )}

      {seed !== null && (
        <BookmarkButton bookmarked={isBookmarked} appearance="round" onToggle={onToggleBookmark} />
      )}
    </>
  );
}
