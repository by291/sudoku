/**
 * Dedicated Mode & Variant Selection page (`#/modes`).
 *
 * Uses `@ark-ui/react/radio-group` for accessible 4-tier difficulty selection alongside
 * the 5-variant menu, live 9×9 board preview, and optional custom-seed form.
 */

import { useEffect, useRef, useState } from 'react';
import { RadioGroup } from '@ark-ui/react/radio-group';
import { ArrowLeft, ArrowRight, Hash, X } from 'lucide-react';
import type { PlayLaunchIntent } from '@/features/home';
import { formatClock } from '@/features/play/model/dailySeed';
import { loadAllSavedGames, loadStats, statKey } from '@/features/play/model/storage';
import { ThemeToggleButton, type ThemeMode } from '@/ui/ThemeToggleButton';
import { VariantBoardPreview } from './components/VariantBoardPreview';
import { DIFFICULTY_LIST, DIFFICULTY_META, VARIANT_LIST } from '@/lib/variants';
import type { Difficulty, VariantKind } from '@/lib/types';
import styles from './ModesView.module.css';

interface ModesViewProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBackHome: () => void;
  onLaunchPlay: (intent: PlayLaunchIntent) => void;
}

export function ModesView({ theme, onToggleTheme, onBackHome, onLaunchPlay }: ModesViewProps) {
  const [selectedVariant, setSelectedVariant] = useState<VariantKind>('Classic');
  const [selectedDiff, setSelectedDiff] = useState<Difficulty>('Medium');
  const [seedEditing, setSeedEditing] = useState(false);
  const [seedText, setSeedText] = useState('');
  const seedInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (seedEditing) {
      seedInputRef.current?.focus();
    }
  }, [seedEditing]);

  const [stats] = useState(() => loadStats());
  const [savedByVariant] = useState(() => loadAllSavedGames());

  const activeVariantMeta = VARIANT_LIST.find((v) => v.kind === selectedVariant) ?? VARIANT_LIST[0];
  const savedForVariant = savedByVariant.get(selectedVariant) ?? null;
  const activeBucket = stats[statKey(selectedVariant, selectedDiff)];

  // Parse a positive safe integer seed from the sanitized digits-only input.
  const parsedSeed = /^\d+$/.test(seedText) ? Number.parseInt(seedText, 10) : null;
  const validSeed =
    parsedSeed !== null && Number.isSafeInteger(parsedSeed) && parsedSeed > 0
      ? parsedSeed
      : undefined;

  const handleStartSelected = () => {
    onLaunchPlay({
      variant: selectedVariant,
      difficulty: selectedDiff,
      ...(validSeed !== undefined ? { seed: validSeed } : {}),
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

  const handleCloseSeed = () => {
    setSeedText('');
    setSeedEditing(false);
  };

  return (
    <div className="subpage-shell">
      <header className={`subpage-header ${styles.modesContainer}`}>
        <div className="subpage-header-left">
          <button type="button" className="icon-btn" onClick={onBackHome}>
            <ArrowLeft size={15} />
            首页
          </button>
          <h1 className="subpage-title">新游戏</h1>
        </div>

        <ThemeToggleButton theme={theme} onToggle={onToggleTheme} />
      </header>

      <main className={`subpage-main subpage-main--centered ${styles.modesContainer}`}>
        <div className={styles.workspace}>
          <nav className={styles.variantList} aria-label="玩法选择">
            {VARIANT_LIST.map((v) => {
              const isActive = v.kind === selectedVariant;
              const hasSaved = savedByVariant.has(v.kind);
              return (
                <button
                  key={v.kind}
                  type="button"
                  className={`${styles.modeNavItem} ${isActive ? styles.modeNavItemActive : ''}`}
                  aria-current={isActive ? 'true' : undefined}
                  onClick={() => setSelectedVariant(v.kind)}
                >
                  <span>{v.name}</span>
                  {hasSaved && (
                    <span className={styles.savedDot} aria-label="进行中" title="进行中" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className={styles.previewStage}>
            <VariantBoardPreview variant={selectedVariant} />
          </div>

          <div className={styles.configCol}>
            <div className={styles.configHead}>
              <h2 className={styles.variantHeading}>{activeVariantMeta.name}</h2>
              <p className={styles.variantRule}>{activeVariantMeta.shortRule}</p>
            </div>

            <RadioGroup.Root
              className={styles.diffGrid}
              value={selectedDiff}
              onValueChange={(details) => {
                if (details.value) {
                  setSelectedDiff(details.value as Difficulty);
                }
              }}
              aria-label="难度选择"
            >
              {DIFFICULTY_LIST.map((diff) => {
                const bucket = stats[statKey(selectedVariant, diff)];
                return (
                  <RadioGroup.Item key={diff} value={diff} className={styles.diffItem}>
                    <RadioGroup.ItemHiddenInput />
                    <RadioGroup.ItemText className={styles.diffLabel}>
                      {DIFFICULTY_META[diff].label}
                    </RadioGroup.ItemText>
                    <span className={styles.diffMeta}>
                      {bucket && bucket.completedCount > 0
                        ? `${formatClock(bucket.bestSeconds ?? 0)} · ${bucket.completedCount} 局`
                        : '—'}
                    </span>
                  </RadioGroup.Item>
                );
              })}
            </RadioGroup.Root>

            <div className={styles.launchBlock}>
              <button
                type="button"
                className={`primary-btn ${styles.startBtn}`}
                onClick={handleStartSelected}
              >
                <span className={styles.startLabel}>
                  <span>开始 · {DIFFICULTY_META[selectedDiff].label}</span>
                  {validSeed !== undefined && (
                    <>
                      {' '}
                      <span className={styles.startSeedTag}>· #{validSeed}</span>
                    </>
                  )}
                </span>
                <ArrowRight size={16} />
              </button>

              <div className={styles.footerSlot}>
                {seedEditing ? (
                  <div className={styles.seedBar}>
                    <Hash size={14} className={styles.seedPrefix} aria-hidden="true" />
                    <input
                      ref={seedInputRef}
                      className={styles.seedInput}
                      type="text"
                      inputMode="numeric"
                      aria-label="自定义种子码"
                      placeholder="输入种子码，回车直接开局"
                      value={seedText}
                      onChange={(e) => setSeedText(e.target.value.replace(/\D/g, '').slice(0, 15))}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.preventDefault();
                          handleCloseSeed();
                        } else if (e.key === 'Enter') {
                          e.preventDefault();
                          handleStartSelected();
                        }
                      }}
                    />
                    <button
                      type="button"
                      className={styles.seedClearBtn}
                      aria-label="取消指定种子"
                      title="取消指定种子 (Esc)"
                      onClick={handleCloseSeed}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ) : (
                  <div className={styles.footerLinks}>
                    {savedForVariant ? (
                      <button
                        type="button"
                        className={styles.resumeLink}
                        onClick={handleResumeVariant}
                      >
                        继续未完成对局（{DIFFICULTY_META[savedForVariant.puzzle.difficulty].label} ·{' '}
                        {formatClock(savedForVariant.elapsedSeconds)}）→
                      </button>
                    ) : (
                      <span className={styles.footerStat}>
                        {activeBucket && activeBucket.completedCount > 0
                          ? `最佳 ${formatClock(activeBucket.bestSeconds ?? 0)}`
                          : '尚未通关'}
                      </span>
                    )}

                    <button
                      type="button"
                      className="text-link-btn"
                      onClick={() => setSeedEditing(true)}
                    >
                      <Hash size={13} />
                      指定种子
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
