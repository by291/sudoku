/**
 * NineGrid Home Main Menu (`HomeView`).
 *
 * Full-bleed Paradigm 2 game front door:
 * - Left: NineGrid brand wordmark + strong main-menu hierarchy (Resume / Start, Daily, Academy, Records);
 * - Right: 2D-rotated tactile 9×9 Sudoku board with live peer & same-digit hover highlighting.
 */

import { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import {
  computeDailySeed,
  formatClock,
  formatShortDate,
  getDailyFeaturedVariant,
  todayDateString,
} from '@/features/play/model/dailySeed';
import {
  loadBookmarks,
  loadDailyCompletedDates,
  loadPrimarySavedGame,
  loadSavedDailyGame,
} from '@/features/play/model/storage';
import { ThemeToggleButton, type ThemeMode } from '@/ui/ThemeToggleButton';
import { ACADEMY_LESSON_COUNT } from '@/features/academy/constants';
import { DIFFICULTY_META, VARIANT_LIST } from '@/lib/variants';
import type { Difficulty, VariantKind } from '@/lib/types';
import styles from './HomeView.module.css';

export interface PlayLaunchIntent {
  variant: VariantKind;
  difficulty: Difficulty;
  seed?: number;
  isDaily?: boolean;
  resumeSaved?: boolean;
}

interface HomeViewProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onLaunchPlay: (intent: PlayLaunchIntent) => void;
  onOpenModes: () => void;
  onOpenAcademy: () => void;
  onOpenArchive: () => void;
  onOpenRecords: () => void;
  onPrefetchModes?: () => void;
  onPrefetchPlay?: () => void;
  onPrefetchAcademy?: () => void;
  onPrefetchArchive?: () => void;
  onPrefetchRecords?: () => void;
}

const HERO_BOARD: readonly number[] = [
  5, 3, 4, 0, 7, 0, 0, 0, 0, 6, 0, 2, 1, 9, 5, 0, 0, 0, 0, 9, 8, 0, 0, 0, 0, 6, 0, 8, 0, 0, 0, 6, 0,
  0, 0, 3, 4, 0, 0, 8, 5, 3, 0, 0, 1, 7, 0, 0, 0, 2, 0, 0, 0, 6, 0, 6, 1, 0, 0, 0, 2, 8, 0, 0, 0, 0,
  4, 1, 9, 0, 0, 5, 0, 0, 0, 0, 8, 0, 0, 7, 9,
];

const HERO_USER_CELLS = new Set<number>([2, 11, 40, 56]);

export function HomeView({
  theme,
  onToggleTheme,
  onLaunchPlay,
  onOpenModes,
  onOpenAcademy,
  onOpenArchive,
  onOpenRecords,
  onPrefetchModes,
  onPrefetchPlay,
  onPrefetchAcademy,
  onPrefetchArchive,
  onPrefetchRecords,
}: HomeViewProps) {
  const [activeCell, setActiveCell] = useState<number>(40);

  const [today] = useState(() => todayDateString());
  const dailyFeature = getDailyFeaturedVariant(today);
  const todayDailySeed = computeDailySeed(
    today,
    dailyFeature.variant.kind,
    dailyFeature.difficulty,
  );

  const [dailyCompleted] = useState(() => loadDailyCompletedDates().has(today));
  const [dailySaved] = useState(() =>
    loadDailyCompletedDates().has(today) ? null : loadSavedDailyGame(todayDailySeed),
  );
  const [primarySaved] = useState(() => loadPrimarySavedGame(todayDailySeed));
  const [bookmarkCount] = useState(() => loadBookmarks().length);

  const savedVariantName = primarySaved
    ? (VARIANT_LIST.find((v) => v.kind === primarySaved.puzzle.variant)?.name ?? '')
    : '';

  const handleStartDaily = () => {
    if (dailyCompleted) {
      return;
    }

    // Always attempt to resume today's in-progress Daily Challenge rather than restarting from scratch.
    onLaunchPlay({
      variant: dailyFeature.variant.kind,
      difficulty: dailyFeature.difficulty,
      seed: todayDailySeed,
      isDaily: true,
      resumeSaved: true,
    });
  };

  const handleResume = () => {
    if (!primarySaved) return;
    onLaunchPlay({
      variant: primarySaved.puzzle.variant,
      difficulty: primarySaved.puzzle.difficulty,
      ...(primarySaved.isDaily ? { seed: primarySaved.puzzle.seed, isDaily: true } : {}),
      resumeSaved: true,
    });
  };

  const activeRow = Math.floor(activeCell / 9);
  const activeCol = activeCell % 9;
  const activeBox = Math.floor(activeRow / 3) * 3 + Math.floor(activeCol / 3);
  const activeDigit = HERO_BOARD[activeCell];

  return (
    <div className={styles.page}>
      <div className={styles.deskGrid} aria-hidden="true" />

      <div className={styles.cornerBar}>
        <ThemeToggleButton theme={theme} onToggle={onToggleTheme} />
      </div>

      <div className={styles.stage}>
        <div className={styles.menuCol}>
          <div className={styles.wordmark}>
            <h1 className={styles.brandEn}>NineGrid</h1>
            <span className={styles.brandCn}>九格</span>
          </div>

          <div className={styles.ctaStack}>
            {primarySaved ? (
              <>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  onPointerEnter={onPrefetchPlay}
                  onFocus={onPrefetchPlay}
                  onClick={handleResume}
                >
                  <span className={styles.btnCopy}>
                    <span className={styles.btnMain}>继续游戏</span>
                    <span className={styles.btnSub}>
                      {primarySaved.isDaily
                        ? `今日挑战 · ${savedVariantName} · ${formatClock(primarySaved.elapsedSeconds)}`
                        : `${savedVariantName} · ${DIFFICULTY_META[primarySaved.puzzle.difficulty].label} · ${formatClock(primarySaved.elapsedSeconds)}`}
                    </span>
                  </span>
                  <ArrowRight size={17} />
                </button>

                <button
                  type="button"
                  className={styles.btnSecondary}
                  onPointerEnter={onPrefetchModes}
                  onFocus={onPrefetchModes}
                  onClick={onOpenModes}
                >
                  <span>新游戏</span>
                  <ArrowRight size={16} className={styles.arrowMuted} />
                </button>
              </>
            ) : (
              <button
                type="button"
                className={styles.btnPrimary}
                onPointerEnter={onPrefetchModes}
                onFocus={onPrefetchModes}
                onClick={onOpenModes}
              >
                <span className={styles.btnMain}>开始游戏</span>
                <ArrowRight size={17} />
              </button>
            )}
          </div>

          <nav className={styles.linkList} aria-label="主菜单">
            <button
              type="button"
              className={styles.linkRow}
              disabled={dailyCompleted}
              onPointerEnter={dailyCompleted ? undefined : onPrefetchPlay}
              onFocus={dailyCompleted ? undefined : onPrefetchPlay}
              onClick={handleStartDaily}
            >
              <span className={styles.linkLabel}>
                今日挑战
                {dailyCompleted ? (
                  <Check size={14} className={styles.dailyCheck} aria-hidden="true" />
                ) : (
                  <span className={styles.dailyDot} aria-hidden="true" />
                )}
              </span>
              <span
                className={`${styles.linkMeta} ${
                  dailyCompleted ? styles.linkMetaJade : styles.linkMetaGold
                }`}
              >
                {dailyCompleted
                  ? '已完成'
                  : dailySaved
                    ? `进行中 · ${formatClock(dailySaved.elapsedSeconds)}`
                    : formatShortDate(today)}
              </span>
            </button>

            <button
              type="button"
              className={styles.linkRow}
              onPointerEnter={onPrefetchAcademy}
              onFocus={onPrefetchAcademy}
              onClick={onOpenAcademy}
            >
              <span>技巧学院</span>
              <span className={styles.linkMeta}>{ACADEMY_LESSON_COUNT} 课</span>
            </button>

            <button
              type="button"
              className={styles.linkRow}
              onPointerEnter={onPrefetchArchive}
              onFocus={onPrefetchArchive}
              onClick={onOpenArchive}
            >
              <span>对局档案</span>
              {bookmarkCount > 0 ? (
                <span className={styles.linkMeta}>{bookmarkCount} 收藏</span>
              ) : (
                <ArrowRight size={15} className={styles.arrowMuted} />
              )}
            </button>

            <button
              type="button"
              className={styles.linkRow}
              onPointerEnter={onPrefetchRecords}
              onFocus={onPrefetchRecords}
              onClick={onOpenRecords}
            >
              <span>我的纪录</span>
              <ArrowRight size={15} className={styles.arrowMuted} />
            </button>
          </nav>
        </div>

        <div className={styles.boardWrap}>
          <div className={styles.heroBoard} aria-hidden="true">
            {HERO_BOARD.map((val, idx) => {
              const r = Math.floor(idx / 9);
              const c = idx % 9;
              const b = Math.floor(r / 3) * 3 + Math.floor(c / 3);

              const cls = [styles.heroCell];
              if (c === 2 || c === 5) cls.push(styles.boxR);
              if (r === 2 || r === 5) cls.push(styles.boxB);
              if (c === 8) cls.push(styles.lastC);
              if (r === 8) cls.push(styles.lastR);
              if (HERO_USER_CELLS.has(idx)) cls.push(styles.userCell);

              if (idx === activeCell) {
                cls.push(styles.activeCell);
              } else if (activeDigit !== 0 && val === activeDigit) {
                cls.push(styles.sameCell);
              } else if (r === activeRow || c === activeCol || b === activeBox) {
                cls.push(styles.peerCell);
              }

              return (
                <div key={idx} className={cls.join(' ')} onMouseEnter={() => setActiveCell(idx)}>
                  {val !== 0 ? val : ''}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
