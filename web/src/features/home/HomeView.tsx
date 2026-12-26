/**
 * NineGrid Home Main Menu (`HomeView`).
 *
 * Full-bleed game front door:
 * - Left: NineGrid brand wordmark + main-menu hierarchy (Resume / Start, Daily, Academy, Archive, Records);
 * - Right: Isolated `<HeroBoard />` holding hover state locally so pointer movement over the
 *   decorative 9×9 grid never recomputes daily seeds or re-renders the menu column.
 */

import { useState } from 'react';
import { clsx } from 'clsx';
import { ArrowRight, Check } from 'lucide-react';
import {
  ROUTES,
  preloadAcademyViews,
  preloadArchiveView,
  preloadModesView,
  preloadPlayView,
  preloadRecordsView,
  useSmoothNavigate,
} from '@/app/routes';
import { ACADEMY_LESSON_COUNT } from '@/features/academy/data/catalog';
import { computeDailySeed, getDailyFeaturedVariant } from '@/lib/dailySeed';
import { formatShortDate, todayDateString } from '@/lib/date';
import { formatClock } from '@/lib/format';
import type { PlayLaunchIntent } from '@/lib/types';
import { DIFFICULTY_META, SAMPLE_CLASSIC_BOARD, getVariantMeta } from '@/lib/variants';
import { sharedEngineClient } from '@/services/engine';
import {
  selectDailySession,
  selectPrimarySession,
  useRecordsStore,
  useSessionStore,
} from '@/stores';
import { ThemeToggleButton } from '@/ui/ThemeToggleButton';
import styles from './HomeView.module.css';

interface HomeViewProps {
  onLaunchPlay: (intent: PlayLaunchIntent) => void;
}

const HERO_USER_CELLS = new Set<number>([2, 11, 40, 56]);

function warmPlayPipeline(): void {
  void preloadPlayView();
  sharedEngineClient.warmup();
}

/**
 * Isolated decorative hero board owning its own `activeCell` state and using a single
 * delegated `onMouseOver` handler instead of 81 per-cell closures.
 */
function HeroBoard() {
  const [activeCell, setActiveCell] = useState<number>(40);

  const activeRow = Math.floor(activeCell / 9);
  const activeCol = activeCell % 9;
  const activeBox = Math.floor(activeRow / 3) * 3 + Math.floor(activeCol / 3);
  const activeDigit = SAMPLE_CLASSIC_BOARD[activeCell];

  return (
    <div className={styles.boardWrap}>
      <div
        className={styles.heroBoard}
        aria-hidden="true"
        onPointerOver={(ev) => {
          const cellAttr = (ev.target as HTMLElement | null)?.dataset.heroCell;
          if (cellAttr !== undefined) {
            const next = Number.parseInt(cellAttr, 10);
            if (!Number.isNaN(next) && next !== activeCell) {
              setActiveCell(next);
            }
          }
        }}
      >
        {SAMPLE_CLASSIC_BOARD.map((val, idx) => {
          const r = Math.floor(idx / 9);
          const c = idx % 9;
          const b = Math.floor(r / 3) * 3 + Math.floor(c / 3);
          const isSelected = idx === activeCell;
          const isSameDigit = !isSelected && activeDigit !== 0 && val === activeDigit;
          const isPeer =
            !isSelected && !isSameDigit && (r === activeRow || c === activeCol || b === activeBox);

          return (
            <div
              key={idx}
              data-hero-cell={idx}
              className={clsx(
                styles.heroCell,
                (c === 2 || c === 5) && styles.boxR,
                (r === 2 || r === 5) && styles.boxB,
                c === 8 && styles.lastC,
                r === 8 && styles.lastR,
                HERO_USER_CELLS.has(idx) && styles.userCell,
                isSelected && styles.activeCell,
                isSameDigit && styles.sameCell,
                isPeer && styles.peerCell,
              )}
            >
              {val !== 0 ? val : ''}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function HomeView({ onLaunchPlay }: HomeViewProps) {
  const navigateSmooth = useSmoothNavigate();

  const today = todayDateString();
  const dailyFeature = getDailyFeaturedVariant(today);
  const todayDailySeed = computeDailySeed(
    today,
    dailyFeature.variant.kind,
    dailyFeature.difficulty,
  );

  const dailyCompletedDates = useRecordsStore((s) => s.dailyCompletedDates);
  const bookmarkCount = useRecordsStore((s) => s.bookmarks.length);
  const byVariant = useSessionStore((s) => s.byVariant);
  const dailySession = useSessionStore((s) => s.daily);

  const dailyCompleted = dailyCompletedDates.includes(today);
  const dailySaved = dailyCompleted ? null : selectDailySession(dailySession, today);
  const primarySaved = selectPrimarySession(
    { byVariant, daily: dailySession },
    dailyCompletedDates,
    today,
  );

  const savedVariantName = primarySaved
    ? getVariantMeta(primarySaved.session.puzzle.variant).name
    : '';

  const handleStartDaily = () => {
    if (dailyCompleted) {
      return;
    }

    onLaunchPlay({
      variant: dailyFeature.variant.kind,
      difficulty: dailyFeature.difficulty,
      seed: todayDailySeed,
      isDaily: true,
      resumeSaved: true,
    });
  };

  const handleResume = () => {
    if (!primarySaved) {
      return;
    }

    const { session, isDaily } = primarySaved;

    onLaunchPlay({
      variant: session.puzzle.variant,
      difficulty: session.puzzle.difficulty,
      ...(isDaily ? { seed: session.puzzle.seed, isDaily: true } : {}),
      resumeSaved: true,
    });
  };

  return (
    <div className={styles.page}>
      <div className={styles.deskGrid} aria-hidden="true" />

      <div className={styles.cornerBar}>
        <ThemeToggleButton />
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
                  onPointerEnter={warmPlayPipeline}
                  onFocus={warmPlayPipeline}
                  onClick={handleResume}
                >
                  <span className={styles.btnCopy}>
                    <span className={styles.btnMain}>继续游戏</span>
                    <span className={styles.btnSub}>
                      {primarySaved.isDaily
                        ? `今日挑战 · ${savedVariantName} · ${formatClock(primarySaved.session.elapsedSeconds)}`
                        : `${savedVariantName} · ${DIFFICULTY_META[primarySaved.session.puzzle.difficulty].label} · ${formatClock(primarySaved.session.elapsedSeconds)}`}
                    </span>
                  </span>
                  <ArrowRight size={17} />
                </button>

                <button
                  type="button"
                  className={styles.btnSecondary}
                  onPointerEnter={() => {
                    void preloadModesView();
                    sharedEngineClient.warmup();
                  }}
                  onFocus={() => {
                    void preloadModesView();
                    sharedEngineClient.warmup();
                  }}
                  onClick={() => navigateSmooth(ROUTES.modes)}
                >
                  <span>新游戏</span>
                  <ArrowRight size={16} className={styles.arrowMuted} />
                </button>
              </>
            ) : (
              <button
                type="button"
                className={styles.btnPrimary}
                onPointerEnter={() => {
                  void preloadModesView();
                  sharedEngineClient.warmup();
                }}
                onFocus={() => {
                  void preloadModesView();
                  sharedEngineClient.warmup();
                }}
                onClick={() => navigateSmooth(ROUTES.modes)}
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
              onPointerEnter={dailyCompleted ? undefined : warmPlayPipeline}
              onFocus={dailyCompleted ? undefined : warmPlayPipeline}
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
                className={clsx(
                  styles.linkMeta,
                  dailyCompleted ? styles.linkMetaJade : styles.linkMetaGold,
                )}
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
              onPointerEnter={preloadAcademyViews}
              onFocus={preloadAcademyViews}
              onClick={() => navigateSmooth(ROUTES.academy)}
            >
              <span>技巧学院</span>
              <span className={styles.linkMeta}>{ACADEMY_LESSON_COUNT} 课</span>
            </button>

            <button
              type="button"
              className={styles.linkRow}
              onPointerEnter={() => void preloadArchiveView()}
              onFocus={() => void preloadArchiveView()}
              onClick={() => navigateSmooth(ROUTES.archive)}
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
              onPointerEnter={() => void preloadRecordsView()}
              onFocus={() => void preloadRecordsView()}
              onClick={() => navigateSmooth(ROUTES.records)}
            >
              <span>我的纪录</span>
              <ArrowRight size={15} className={styles.arrowMuted} />
            </button>
          </nav>
        </div>

        <HeroBoard />
      </div>
    </div>
  );
}
