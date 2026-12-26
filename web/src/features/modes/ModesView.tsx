/**
 * Dedicated Mode & Variant Selection page (`#/modes`).
 *
 * Uses `@ark-ui/react/radio-group` for both 5-variant selection and 4-tier difficulty selection,
 * paired with a live read-only `SudokuBoard` preview, reactive Zustand stats/sessions, and
 * optional custom-seed entry.
 */

import { useEffect, useRef, useState } from 'react';
import { RadioGroup } from '@ark-ui/react/radio-group';
import { ArrowRight, Hash, X } from 'lucide-react';
import { ROUTES, useLaunchPlay, useSmoothNavigate } from '@/app/routes';
import { formatClock } from '@/lib/format';
import type { Difficulty, VariantKind } from '@/lib/types';
import { DIFFICULTY_LIST, DIFFICULTY_META, VARIANT_LIST, getVariantMeta } from '@/lib/variants';
import { getStatBucket, useRecordsStore, useSessionStore } from '@/stores';
import { SubpageLayout } from '@/ui/SubpageLayout';
import { VariantBoardPreview } from './components/VariantBoardPreview';
import styles from './ModesView.module.css';

export function ModesView() {
  const navigateSmooth = useSmoothNavigate();
  const launchPlay = useLaunchPlay();
  const [selectedVariant, setSelectedVariant] = useState<VariantKind>('Classic');
  const [selectedDiff, setSelectedDiff] = useState<Difficulty>('Medium');
  const [seedEditing, setSeedEditing] = useState(false);
  const [seedText, setSeedText] = useState('');
  const seedInputRef = useRef<HTMLInputElement>(null);

  const stats = useRecordsStore((s) => s.stats);
  const byVariant = useSessionStore((s) => s.byVariant);

  useEffect(() => {
    if (seedEditing) {
      seedInputRef.current?.focus();
    }
  }, [seedEditing]);

  const activeVariantMeta = getVariantMeta(selectedVariant);
  const savedForVariant = byVariant[selectedVariant] ?? null;
  const activeBucket = getStatBucket(stats, selectedVariant, selectedDiff);

  // Parse a positive safe integer seed from the sanitized digits-only input.
  const parsedSeed = /^\d+$/.test(seedText) ? Number.parseInt(seedText, 10) : null;
  const validSeed =
    parsedSeed !== null && Number.isSafeInteger(parsedSeed) && parsedSeed > 0
      ? parsedSeed
      : undefined;

  const handleStartSelected = () => {
    launchPlay({
      variant: selectedVariant,
      difficulty: selectedDiff,
      ...(validSeed !== undefined ? { seed: validSeed } : {}),
      resumeSaved: false,
    });
  };

  const handleResumeVariant = () => {
    if (!savedForVariant) {
      return;
    }

    launchPlay({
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
    <SubpageLayout title="新游戏" onBack={() => navigateSmooth(ROUTES.home)} centered>
      <div className={styles.workspace}>
        <RadioGroup.Root
          className={styles.variantList}
          value={selectedVariant}
          onValueChange={(details) => {
            if (details.value) {
              setSelectedVariant(details.value as VariantKind);
            }
          }}
          aria-label="玩法选择"
        >
          {VARIANT_LIST.map((v) => {
            const hasSaved = Boolean(byVariant[v.kind]);
            return (
              <RadioGroup.Item key={v.kind} value={v.kind} className={styles.modeNavItem}>
                <RadioGroup.ItemHiddenInput />
                <RadioGroup.ItemText>{v.name}</RadioGroup.ItemText>
                {hasSaved && (
                  <span className={styles.savedDot} aria-label="进行中" title="进行中" />
                )}
              </RadioGroup.Item>
            );
          })}
        </RadioGroup.Root>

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
              const bucket = getStatBucket(stats, selectedVariant, diff);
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
    </SubpageLayout>
  );
}
