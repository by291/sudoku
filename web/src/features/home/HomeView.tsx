/**
 * NineGrid Home Lobby (`HomeView`).
 *
 * Presents a calm, welcoming consumer landing experience:
 * - Hero Featured Daily Challenge card + Continue Last Game card;
 * - Visual 5-variant gallery with bespoke SVG board previews (clicking opens DifficultyModal);
 * - Editorial Techniques Academy card showing overall mastery progress.
 */

import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Calendar, Play, Sparkles } from 'lucide-react';
import { ACADEMY_LESSONS } from '@/features/academy/data';
import { loadCompletedLessons } from '@/features/academy/model/progressStorage';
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
  onOpenAcademy: () => void;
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

export function HomeView({ onLaunchPlay, onOpenAcademy }: HomeViewProps) {
  const [selectedVariant, setSelectedVariant] = useState<VariantMeta | null>(null);

  const today = useMemo(() => todayDateString(), []);
  const dailyFeature = useMemo(() => getDailyFeaturedVariant(today), [today]);
  const stats = useMemo(() => loadStats(), []);
  const masteredCount = useMemo(() => loadCompletedLessons().size, []);

  // Inspect saved sessions across all 5 variants so lobby cards show resume badges.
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

  // Surface the most progressed unfinished game in the hero Resume card.
  const primarySaved = useMemo(() => {
    let best: SavedSession | null = null;
    for (const session of savedByVariant.values()) {
      if (!best || session.elapsedSeconds > best.elapsedSeconds) {
        best = session;
      }
    }
    return best;
  }, [savedByVariant]);

  const totalCompleted = useMemo(
    () => Object.values(stats).reduce((acc, b) => acc + b.completedCount, 0),
    [stats],
  );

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
      {/* 1. Hero: Daily Challenge + Continue / Quick Start */}
      <section className="home-hero-grid" aria-label="今日挑战与快速继续">
        <div className="daily-hero-card">
          <div className="daily-hero-copy">
            <span className="daily-date-pill">
              <Calendar size={13} />
              今日挑战 · {today}
            </span>
            <h1 className="daily-hero-title">
              {dailyFeature.variant.name} · {DIFFICULTY_META[dailyFeature.difficulty].label}
            </h1>
            <p className="daily-hero-desc">
              {dailyFeature.variant.shortRule}。全球同日期共享同一颗确定性种子，每日一局保持逻辑手感。
            </p>
            <div className="daily-hero-actions">
              <button type="button" className="primary-btn" onClick={handleStartDaily}>
                <Sparkles size={15} />
                立即挑战
              </button>
            </div>
          </div>

          <div className="daily-hero-art">
            <VariantArtwork variant={dailyFeature.variant.kind} />
          </div>
        </div>

        {primarySaved ? (
          <div className="resume-hero-card">
            <div className="resume-card-top">
              <span className="section-label">继续上次对局</span>
              <h2 className="resume-card-title">
                {VARIANT_LIST.find((v) => v.kind === primarySaved.puzzle.variant)?.name} ·{' '}
                {DIFFICULTY_META[primarySaved.puzzle.difficulty].label}
              </h2>
              <div className="resume-card-meta">
                已填 {filledCells} / 81 格 · 用时 {formatClock(primarySaved.elapsedSeconds)}
              </div>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{ width: `${Math.round((filledCells / 81) * 100)}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              className="primary-btn"
              onClick={() =>
                onLaunchPlay({
                  variant: primarySaved.puzzle.variant,
                  difficulty: primarySaved.puzzle.difficulty,
                  resumeSaved: true,
                })
              }
            >
              <Play size={15} />
              继续游玩
            </button>
          </div>
        ) : (
          <div className="resume-hero-card">
            <div className="resume-card-top">
              <span className="section-label">快速开始</span>
              <h2 className="resume-card-title">来一局经典入门热身</h2>
              <div className="resume-card-meta">
                {totalCompleted > 0
                  ? `累计已通关 ${totalCompleted} 局 · Rust WASM 引擎毫秒级出题`
                  : 'Rust 核心实时生成严格唯一解，支持离线随时畅玩'}
              </div>
            </div>

            <button
              type="button"
              className="primary-btn"
              onClick={() =>
                onLaunchPlay({
                  variant: 'Classic',
                  difficulty: 'Easy',
                })
              }
            >
              <Play size={15} />
              立即开局
            </button>
          </div>
        )}
      </section>

      {/* 2. Five-Variant Visual Gallery */}
      <section aria-label="玩法画廊">
        <div className="home-section-head">
          <h2 className="home-section-title">选择玩法</h2>
          <span className="home-section-sub">点击任意变体选择难度开局</span>
        </div>

        <div className="gallery-grid">
          {VARIANT_LIST.map((item) => {
            const hasSaved = savedByVariant.has(item.kind);
            return (
              <button
                key={item.kind}
                type="button"
                className="gallery-card"
                onClick={() => setSelectedVariant(item)}
              >
                <div className="gallery-card-top">
                  <VariantArtwork variant={item.kind} />
                  {hasSaved && <span className="gallery-saved-dot">进行中</span>}
                </div>
                <div>
                  <div className="gallery-card-name">{item.name}</div>
                  <div className="gallery-card-rule">{item.shortRule}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Techniques Academy Editorial Banner */}
      <section className="academy-banner" aria-label="技巧学院入口">
        <div className="academy-banner-body">
          <span className="section-label">
            独立学习 · 已掌握 {masteredCount} / {ACADEMY_LESSONS.length}
          </span>
          <h2 className="academy-banner-title">数独技巧学院：从入门排除到大师链式推理</h2>
          <p className="academy-banner-desc">
            14 节循序渐进的可交互图解课程（宫/行列排除、区块、数对、X-Wing、XY-Wing、Swordfish、唯一矩形、摩天楼、XY-Chain），每课配有步进演示与专项实战。
          </p>
          <div className="progress-track">
            <div
              className="progress-fill progress-fill--jade"
              style={{ width: `${Math.round((masteredCount / ACADEMY_LESSONS.length) * 100)}%` }}
            />
          </div>
        </div>

        <button type="button" className="secondary-btn" onClick={onOpenAcademy}>
          <BookOpen size={15} />
          进入技巧学院
          <ArrowRight size={15} />
        </button>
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
