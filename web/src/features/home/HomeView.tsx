/**
 * NineGrid Home Main Menu (`HomeView`).
 *
 * Full-bleed game front door:
 * - Left: NineGrid brand wordmark + main-menu hierarchy (Resume / Start, Daily, Academy, Archive, Records);
 * - Right: Isolated `<HeroBoard />` reusing the shared `SudokuBoard` component in tilted `hero`
 *   `hoverSelect` mode so pointer movement over the decorative 9×9 grid never recomputes daily
 *   seeds or re-renders the menu column.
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
  useLaunchPlay,
  useSmoothNavigate,
} from '@/app/routes';
import { ACADEMY_LESSON_COUNT } from '@/features/academy/data/catalog';
import { computeDailySeed, getDailyFeaturedVariant } from '@/lib/dailySeed';
import { formatShortDate, todayDateString } from '@/lib/date';
import { formatClock } from '@/lib/format';
import { DIFFICULTY_META, SAMPLE_CLASSIC_BOARD, getVariantMeta } from '@/lib/variants';
import { sharedEngineClient } from '@/services/engine';
import {
  selectDailySession,
  selectPrimarySession,
  useRecordsStore,
  useSessionStore,
} from '@/stores';
import { Button } from '@/ui/Button';
import { SudokuBoard } from '@/ui/SudokuBoard';
import { ThemeToggleButton } from '@/ui/ThemeToggleButton';
import styles from './HomeView.module.css';

// Mark four showcase cells as player-entered (`givens[i] === 0`) so `SudokuBoard` styles them in `--ink-user`.
const HERO_USER_CELLS = new Set<number>([2, 11, 40, 56]);
const HERO_GIVENS: readonly number[] = SAMPLE_CLASSIC_BOARD.map((val, idx) =>
  HERO_USER_CELLS.has(idx) ? 0 : val,
);
const EMPTY_HERO_NOTES: readonly number[] = Array.from({ length: 81 }, () => 0);

function warmPlayPipeline(): void {
  void preloadPlayView();
  sharedEngineClient.warmup();
}

/**
 * Isolated decorative hero board owning its own `activeCell` hover state while reusing
 * the shared `SudokuBoard` component in `presentation="hero"` + `hoverSelect` mode.
 */
function HeroBoard() {
  const [activeCell, setActiveCell] = useState<number>(40);

  return (
    <div className={styles.boardWrap}>
      <SudokuBoard
        variant="Classic"
        givens={HERO_GIVENS}
        values={SAMPLE_CLASSIC_BOARD}
        notes={EMPTY_HERO_NOTES}
        selectedCell={activeCell}
        readOnly
        hoverSelect
        presentation="hero"
        onSelectCell={setActiveCell}
      />
    </div>
  );
}

export function HomeView() {
  const navigateSmooth = useSmoothNavigate();
  const launchPlay = useLaunchPlay();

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

    launchPlay({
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

    launchPlay({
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
                <Button
                  variant="primary"
                  size="lg"
                  align="between"
                  fullWidth
                  className={styles.ctaHoverLift}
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
                </Button>

                <Button
                  variant="secondary"
                  size="lg"
                  align="between"
                  fullWidth
                  className={styles.ctaHoverLift}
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
                </Button>
              </>
            ) : (
              <Button
                variant="primary"
                size="lg"
                align="between"
                fullWidth
                className={styles.ctaHoverLift}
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
              </Button>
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
