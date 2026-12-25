/**
 * NineGrid Home Main Menu (`HomeView`).
 *
 * Full-bleed Paradigm 2 game front door:
 * - Left: NineGrid brand wordmark + strong main-menu hierarchy (Resume / Start, Daily, Academy, Records);
 * - Right: 2D-rotated tactile 9×9 Sudoku board with live peer & same-digit hover highlighting.
 */

import { useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { ACADEMY_LESSONS } from '@/features/academy/data';
import {
  computeDailySeed,
  formatClock,
  formatShortDate,
  getDailyFeaturedVariant,
  todayDateString,
} from '@/features/play/model/dailySeed';
import { loadPrimarySavedGame } from '@/features/play/model/storage';
import { ThemeToggleButton, type ThemeMode } from '@/shared/components/ThemeToggleButton';
import { DIFFICULTY_META, VARIANT_LIST } from '@/shared/constants/variants';
import type { Difficulty, VariantKind } from '@/shared/types/sudoku';
import './HomeView.css';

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
  onOpenRecords: () => void;
}

/** Valid partial 9×9 classic puzzle rendered on the decorative Home board. */
const HERO_BOARD: readonly number[] = [
  5, 3, 4, 0, 7, 0, 0, 0, 0,
  6, 0, 2, 1, 9, 5, 0, 0, 0,
  0, 9, 8, 0, 0, 0, 0, 6, 0,
  8, 0, 0, 0, 6, 0, 0, 0, 3,
  4, 0, 0, 8, 5, 3, 0, 0, 1,
  7, 0, 0, 0, 2, 0, 0, 0, 6,
  0, 6, 1, 0, 0, 0, 2, 8, 0,
  0, 0, 0, 4, 1, 9, 0, 0, 5,
  0, 0, 0, 0, 8, 0, 0, 7, 9,
];

/** Subset of cells tinted in user-entry ink blue to evoke an active board. */
const HERO_USER_CELLS = new Set<number>([2, 11, 40, 56]);

export function HomeView({
  theme,
  onToggleTheme,
  onLaunchPlay,
  onOpenModes,
  onOpenAcademy,
  onOpenRecords,
}: HomeViewProps) {
  const [activeCell, setActiveCell] = useState<number>(40);

  const today = useMemo(() => todayDateString(), []);
  const dailyFeature = useMemo(() => getDailyFeaturedVariant(today), [today]);
  const primarySaved = useMemo(() => loadPrimarySavedGame(), []);

  const savedVariantName = primarySaved
    ? (VARIANT_LIST.find((v) => v.kind === primarySaved.puzzle.variant)?.name ?? '')
    : '';

  const handleStartDaily = () => {
    const seed = computeDailySeed(today, dailyFeature.variant.kind, dailyFeature.difficulty);
    onLaunchPlay({
      variant: dailyFeature.variant.kind,
      difficulty: dailyFeature.difficulty,
      seed,
      isDaily: true,
      resumeSaved: false,
    });
  };

  const handleResume = () => {
    if (!primarySaved) return;
    onLaunchPlay({
      variant: primarySaved.puzzle.variant,
      difficulty: primarySaved.puzzle.difficulty,
      resumeSaved: true,
    });
  };

  const activeRow = Math.floor(activeCell / 9);
  const activeCol = activeCell % 9;
  const activeBox = Math.floor(activeRow / 3) * 3 + Math.floor(activeCol / 3);
  const activeDigit = HERO_BOARD[activeCell];

  return (
    <div className="home-full">
      <div className="home-desk-grid" aria-hidden="true" />

      <div className="home-corner-bar">
        <ThemeToggleButton theme={theme} onToggle={onToggleTheme} />
      </div>

      <div className="home-stage">
        {/* Left: Brand wordmark + main menu */}
        <div className="home-menu-col">
          <div className="home-wordmark">
            <h1 className="home-brand-en">NineGrid</h1>
            <span className="home-brand-cn">九格</span>
          </div>

          <div className="home-cta-stack">
            {primarySaved ? (
              <>
                <button type="button" className="home-btn-primary" onClick={handleResume}>
                  <span className="home-btn-copy">
                    <span className="home-btn-main">继续游戏</span>
                    <span className="home-btn-sub">
                      {savedVariantName} · {DIFFICULTY_META[primarySaved.puzzle.difficulty].label} ·{' '}
                      {formatClock(primarySaved.elapsedSeconds)}
                    </span>
                  </span>
                  <ArrowRight size={17} />
                </button>

                <button type="button" className="home-btn-secondary" onClick={onOpenModes}>
                  <span>新游戏</span>
                  <ArrowRight size={16} className="home-arrow-muted" />
                </button>
              </>
            ) : (
              <button type="button" className="home-btn-primary" onClick={onOpenModes}>
                <span className="home-btn-main">开始游戏</span>
                <ArrowRight size={17} />
              </button>
            )}
          </div>

          <nav className="home-link-list" aria-label="主菜单">
            <button type="button" className="home-link-row" onClick={handleStartDaily}>
              <span className="home-link-label">
                今日挑战
                <span className="home-daily-dot" aria-hidden="true" />
              </span>
              <span className="home-link-meta is-gold">{formatShortDate(today)}</span>
            </button>

            <button type="button" className="home-link-row" onClick={onOpenAcademy}>
              <span>技巧学院</span>
              <span className="home-link-meta">{ACADEMY_LESSONS.length} 课</span>
            </button>

            <button type="button" className="home-link-row" onClick={onOpenRecords}>
              <span>我的纪录</span>
              <ArrowRight size={15} className="home-arrow-muted" />
            </button>
          </nav>
        </div>

        {/* Right: 2D-rotated tactile 9×9 decorative Sudoku board */}
        <div className="home-board-wrap">
          <div className="home-hero-board" aria-hidden="true">
            {HERO_BOARD.map((val, idx) => {
              const r = Math.floor(idx / 9);
              const c = idx % 9;
              const b = Math.floor(r / 3) * 3 + Math.floor(c / 3);

              const classes = ['home-hero-cell'];
              if (c === 2 || c === 5) classes.push('is-box-r');
              if (r === 2 || r === 5) classes.push('is-box-b');
              if (c === 8) classes.push('is-last-c');
              if (r === 8) classes.push('is-last-r');
              if (HERO_USER_CELLS.has(idx)) classes.push('is-user');

              if (idx === activeCell) {
                classes.push('is-active');
              } else if (activeDigit !== 0 && val === activeDigit) {
                classes.push('is-same');
              } else if (r === activeRow || c === activeCol || b === activeBox) {
                classes.push('is-peer');
              }

              return (
                <div
                  key={idx}
                  className={classes.join(' ')}
                  onMouseEnter={() => setActiveCell(idx)}
                >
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
