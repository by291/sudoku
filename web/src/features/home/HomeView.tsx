/**
 * NineGrid Home Lobby (`HomeView`).
 *
 * Designed with quiet restraint so the board graphics speak for themselves:
 * - Compact Daily Challenge bar (paired with a Resume strip only when an active game exists);
 * - Centered 5-variant visual board gallery opening the Difficulty Modal on selection.
 */

import { useMemo, useState } from 'react';
import { Calendar, Play } from 'lucide-react';
import { computeDailySeed, formatClock, todayDateString } from '@/features/play/model/dailySeed';
import { loadSavedGame, loadStats, type SavedSession } from '@/features/play/model/storage';
import { DIFFICULTY_META, VARIANT_LIST, type VariantMeta } from '@/shared/constants/variants';
import type { Difficulty, VariantKind } from '@/shared/types/sudoku';
import { DifficultyModal } from './components/DifficultyModal';
import { VariantArtwork } from './components/VariantArtwork';
import './HomeView.css';

export interface PlayLaunchIntent {
  variant: VariantKind;
  difficulty: Difficulty;
  seed?: number;
  isDaily?: boolean;
  resumeSaved?: boolean;
}

interface HomeViewProps {
  onLaunchPlay: (intent: PlayLaunchIntent) => void;
}

/** Deterministically rotates the featured Daily Challenge variant by calendar date. */
function getDailyFeaturedVariant(dateStr: string): { variant: VariantMeta; difficulty: Difficulty } {
  let hash = 0;
  for (let i = 0; i < dateStr.length; i++) {
    hash = (hash * 31 + dateStr.charCodeAt(i)) >>> 0;
  }
  const variant = VARIANT_LIST[hash % VARIANT_LIST.length];
  return { variant, difficulty: 'Medium' };
}

/** Formats `YYYY-MM-DD` as compact `MM.DD` for the Daily Challenge badge. */
function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-');
  return parts.length === 3 ? `${parts[1]}.${parts[2]}` : dateStr;
}

export function HomeView({ onLaunchPlay }: HomeViewProps) {
  const [selectedVariant, setSelectedVariant] = useState<VariantMeta | null>(null);

  const today = useMemo(() => todayDateString(), []);
  const dailyFeature = useMemo(() => getDailyFeaturedVariant(today), [today]);
  const stats = useMemo(() => loadStats(), []);

  // Inspect saved sessions across all 5 variants so cards show quiet in-progress indicators.
  const savedByVariant = useMemo(() => {
    const map = new Map<VariantKind, SavedSession>();
    for (const v of VARIANT_LIST) {
      const saved = loadSavedGame(v.kind);
      if (saved) {
        map.set(v.kind, saved);
      }
    }
    return map;
  }, []);

  // Surface the most progressed unfinished session in the Resume bar when one exists.
  const primarySaved = useMemo(() => {
    let best: SavedSession | null = null;
    for (const session of savedByVariant.values()) {
      if (!best || session.elapsedSeconds > best.elapsedSeconds) {
        best = session;
      }
    }
    return best;
  }, [savedByVariant]);

  const handleStartDaily = () => {
    const seed = computeDailySeed(today, dailyFeature.variant.kind, dailyFeature.difficulty);
    onLaunchPlay({
      variant: dailyFeature.variant.kind,
      difficulty: dailyFeature.difficulty,
      seed,
      isDaily: true,
    });
  };

  const filledCells = primarySaved
    ? primarySaved.values.filter((v) => v !== 0).length
    : 0;

  return (
    <div className="home-container">
      {/* Compact top launch strip: Daily Challenge + optional Resume */}
      <section
        className={`home-strip-grid ${primarySaved ? 'has-resume' : ''}`}
        aria-label="今日挑战与继续对局"
      >
        {primarySaved && (
          <div className="home-strip-card home-strip-card--resume">
            <div className="home-strip-info">
              <div className="home-strip-eyebrow">继续</div>
              <div className="home-strip-title">
                {VARIANT_LIST.find((v) => v.kind === primarySaved.puzzle.variant)?.name}
                <span className="home-strip-sep">·</span>
                {DIFFICULTY_META[primarySaved.puzzle.difficulty].label}
              </div>
              <div className="home-strip-meta">
                <span>{filledCells}/81</span>
                <span>{formatClock(primarySaved.elapsedSeconds)}</span>
              </div>
              <div className="progress-track progress-track--thin">
                <div
                  className="progress-fill"
                  style={{ width: `${Math.round((filledCells / 81) * 100)}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              className="primary-btn home-strip-btn"
              onClick={() =>
                onLaunchPlay({
                  variant: primarySaved.puzzle.variant,
                  difficulty: primarySaved.puzzle.difficulty,
                  resumeSaved: true,
                })
              }
            >
              <Play size={14} />
              继续
            </button>
          </div>
        )}

        <div className="home-strip-card home-strip-card--daily">
          <div className="home-strip-info">
            <div className="daily-date-pill">
              <Calendar size={12} />
              {formatShortDate(today)} 今日挑战
            </div>
            <div className="home-strip-title">
              {dailyFeature.variant.name}
              <span className="home-strip-sep">·</span>
              {DIFFICULTY_META[dailyFeature.difficulty].label}
            </div>
          </div>

          <button type="button" className="primary-btn home-strip-btn" onClick={handleStartDaily}>
            开始
          </button>
        </div>
      </section>

      {/* Five-variant visual board gallery */}
      <section className="gallery-grid" aria-label="玩法">
        {VARIANT_LIST.map((item) => {
          const hasSaved = savedByVariant.has(item.kind);
          return (
            <button
              key={item.kind}
              type="button"
              className="gallery-card"
              onClick={() => setSelectedVariant(item)}
            >
              {hasSaved && <span className="gallery-saved-dot" aria-label="进行中" title="进行中" />}
              <VariantArtwork variant={item.kind} />
              <span className="gallery-card-name">{item.name}</span>
            </button>
          );
        })}
      </section>

      {selectedVariant && (
        <DifficultyModal
          variantMeta={selectedVariant}
          savedSession={savedByVariant.get(selectedVariant.kind) ?? null}
          stats={stats}
          onClose={() => setSelectedVariant(null)}
          onResumeSaved={() => {
            const saved = savedByVariant.get(selectedVariant.kind);
            if (!saved) return;
            const variant = selectedVariant.kind;
            setSelectedVariant(null);
            onLaunchPlay({
              variant,
              difficulty: saved.puzzle.difficulty,
              resumeSaved: true,
            });
          }}
          onStartNew={(difficulty, customSeed) => {
            const variant = selectedVariant.kind;
            setSelectedVariant(null);
            onLaunchPlay({
              variant,
              difficulty,
              seed: customSeed,
              resumeSaved: false,
            });
          }}
        />
      )}
    </div>
  );
}
