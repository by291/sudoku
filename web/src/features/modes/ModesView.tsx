/**
 * Dedicated Mode & Variant Selection page (`#/modes`).
 *
 * Reached via "开始游戏" / "新游戏" from the Home Main Menu so all 5 Sudoku variants,
 * live 9×9 variant board previews, 4 calibrated difficulty tiers, and custom-seed launch
 * live cleanly in one focused workspace.
 */

import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Hash } from 'lucide-react';
import type { PlayLaunchIntent } from '@/features/home';
import { formatClock } from '@/features/play/model/dailySeed';
import { loadAllSavedGames, loadStats, statKey } from '@/features/play/model/storage';
import { ThemeToggleButton, type ThemeMode } from '@/shared/components/ThemeToggleButton';
import { VariantBoardPreview } from '@/shared/components/VariantBoardPreview';
import { DIFFICULTY_LIST, DIFFICULTY_META, VARIANT_LIST } from '@/shared/constants/variants';
import type { Difficulty, VariantKind } from '@/shared/types/sudoku';
import './ModesView.css';

interface ModesViewProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackHome: () => void;
  onLaunchPlay: (intent: PlayLaunchIntent) => void;
}

export function ModesView({
  theme,
  onToggleTheme,
  onBackHome,
  onLaunchPlay,
}: ModesViewProps) {
  const [selectedVariant, setSelectedVariant] = useState<VariantKind>('Classic');
  const [selectedDiff, setSelectedDiff] = useState<Difficulty>('Medium');
  const [showSeedForm, setShowSeedForm] = useState(false);
  const [seedText, setSeedText] = useState('');

  const stats = useMemo(() => loadStats(), []);
  const savedByVariant = useMemo(() => loadAllSavedGames(), []);

  const activeVariantMeta =
    VARIANT_LIST.find((v) => v.kind === selectedVariant) ?? VARIANT_LIST[0];
  const savedForVariant = savedByVariant.get(selectedVariant) ?? null;
  const activeBucket = stats[statKey(selectedVariant, selectedDiff)];

  const handleStartSelected = () => {
    onLaunchPlay({
      variant: selectedVariant,
      difficulty: selectedDiff,
      resumeSaved: false,
    });
  };

  const handleResumeVariant = () => {
    if (!savedForVariant) return;
    onLaunchPlay({
      variant: selectedVariant,
      difficulty: savedForVariant.puzzle.difficulty,
      resumeSaved: true,
    });
  };

  const handleSeedSubmit = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!/^\d+$/.test(seedText.trim())) {
      return;
    }
    const parsed = Number.parseInt(seedText.trim(), 10);
    if (Number.isSafeInteger(parsed) && parsed > 0) {
      onLaunchPlay({
        variant: selectedVariant,
        difficulty: selectedDiff,
        seed: parsed,
        resumeSaved: false,
      });
    }
  };

  return (
    <div className="subpage-shell">
      <header className="subpage-header">
        <div className="subpage-header-left">
          <button type="button" className="icon-btn" onClick={onBackHome}>
            <ArrowLeft size={15} />
            首页
          </button>
          <h1 className="subpage-title">新游戏</h1>
        </div>

        <ThemeToggleButton theme={theme} onToggle={onToggleTheme} />
      </header>

      <main className="subpage-main subpage-main--centered">
        <div className="modes-workspace">
          {/* Left: 5-variant vertical menu */}
          <nav className="modes-variant-list" aria-label="玩法选择">
            {VARIANT_LIST.map((v) => {
              const isActive = v.kind === selectedVariant;
              const hasSaved = savedByVariant.has(v.kind);
              return (
                <button
                  key={v.kind}
                  type="button"
                  className={`mode-nav-item ${isActive ? 'is-active' : ''}`}
                  aria-current={isActive ? 'true' : undefined}
                  onClick={() => setSelectedVariant(v.kind)}
                >
                  <span>{v.name}</span>
                  {hasSaved && <span className="mode-saved-dot" aria-label="进行中" title="进行中" />}
                </button>
              );
            })}
          </nav>

          {/* Center: Live 9×9 variant board preview */}
          <div className="modes-preview-stage">
            <VariantBoardPreview variant={selectedVariant} />
          </div>

          {/* Right: Rule summary, 4 difficulties, primary launch, and seed input */}
          <div className="modes-config-col">
            <div className="modes-config-head">
              <h2 className="modes-variant-heading">{activeVariantMeta.name}</h2>
              <p className="modes-variant-rule">{activeVariantMeta.shortRule}</p>
            </div>

            <div className="modes-diff-grid" role="radiogroup" aria-label="难度选择">
              {DIFFICULTY_LIST.map((diff) => {
                const isSelected = diff === selectedDiff;
                const bucket = stats[statKey(selectedVariant, diff)];
                return (
                  <button
                    key={diff}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={`modes-diff-btn ${isSelected ? 'is-active' : ''}`}
                    onClick={() => setSelectedDiff(diff)}
                  >
                    <span className="modes-diff-label">{DIFFICULTY_META[diff].label}</span>
                    <span className="modes-diff-meta">
                      {bucket && bucket.completedCount > 0
                        ? `${formatClock(bucket.bestSeconds ?? 0)} · ${bucket.completedCount} 局`
                        : '—'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="modes-launch-block">
              <button type="button" className="primary-btn modes-start-btn" onClick={handleStartSelected}>
                开始 · {DIFFICULTY_META[selectedDiff].label}
                <ArrowRight size={16} />
              </button>

              <div className="modes-footer-links">
                {savedForVariant ? (
                  <button type="button" className="modes-resume-link" onClick={handleResumeVariant}>
                    继续未完成对局（{DIFFICULTY_META[savedForVariant.puzzle.difficulty].label} ·{' '}
                    {formatClock(savedForVariant.elapsedSeconds)}）→
                  </button>
                ) : (
                  <span className="modes-footer-stat">
                    {activeBucket && activeBucket.completedCount > 0
                      ? `最佳 ${formatClock(activeBucket.bestSeconds ?? 0)}`
                      : '尚未通关'}
                  </span>
                )}

                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() => setShowSeedForm((prev) => !prev)}
                >
                  <Hash size={13} />
                  种子开局
                </button>
              </div>

              {showSeedForm && (
                <form className="modes-seed-form" onSubmit={handleSeedSubmit}>
                  <input
                    className="seed-input"
                    type="text"
                    inputMode="numeric"
                    placeholder="输入正整数种子码"
                    value={seedText}
                    onChange={(e) => setSeedText(e.target.value)}
                  />
                  <button
                    type="submit"
                    className="primary-btn"
                    disabled={!/^\d+$/.test(seedText.trim())}
                  >
                    开局
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
