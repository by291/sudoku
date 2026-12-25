/**
 * Variant selector, calibrated difficulty switcher, Daily Challenge launcher, and seed sharing card.
 */

import { useState } from 'react';
import { Calendar, Check, Copy, Shuffle } from 'lucide-react';
import { DIFFICULTY_LIST, DIFFICULTY_META, VARIANT_LIST } from '@/shared/constants/variants';
import type { Difficulty, VariantKind } from '@/shared/types/sudoku';
import { formatClock } from '../model/dailySeed';
import { statKey, type StatsMap } from '../model/storage';

interface VariantSelectorProps {
  variant: VariantKind;
  difficulty: Difficulty;
  currentSeed: number | null;
  isDaily: boolean;
  stats: StatsMap;
  loading: boolean;
  onSelectVariant: (variant: VariantKind) => void;
  onSelectDifficulty: (difficulty: Difficulty) => void;
  onNewGame: () => void;
  onStartDaily: () => void;
  onLoadCustomSeed: (seed: number) => void;
}

export function VariantSelector({
  variant,
  difficulty,
  currentSeed,
  isDaily,
  stats,
  loading,
  onSelectVariant,
  onSelectDifficulty,
  onNewGame,
  onStartDaily,
  onLoadCustomSeed,
}: VariantSelectorProps) {
  const [seedInput, setSeedInput] = useState('');
  const [copied, setCopied] = useState(false);

  const activeMeta = VARIANT_LIST.find((v) => v.kind === variant) ?? VARIANT_LIST[0];
  const bucket = stats[statKey(variant, difficulty)];

  const handleCopySeed = () => {
    if (currentSeed === null) {
      return;
    }
    navigator.clipboard?.writeText(String(currentSeed)).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleApplySeed = (ev: React.FormEvent) => {
    ev.preventDefault();
    const parsed = Number.parseInt(seedInput.trim(), 10);
    if (Number.isSafeInteger(parsed) && parsed > 0) {
      onLoadCustomSeed(parsed);
      setSeedInput('');
    }
  };

  return (
    <div className="panel-card">
      <div className="play-section-block">
        <div className="section-label">选择数独变体（5 种玩法）</div>
        <div className="variant-grid">
          {VARIANT_LIST.map((item) => (
            <button
              key={item.kind}
              type="button"
              className={`variant-chip ${item.kind === variant ? 'is-active' : ''}`}
              onClick={() => onSelectVariant(item.kind)}
            >
              <div className="variant-chip-title">{item.name}</div>
              <div className="variant-chip-desc">{item.shortRule}</div>
            </button>
          ))}
        </div>
      </div>

      <p className="play-rule-summary">
        <strong>规则说明：</strong>
        {activeMeta.fullRule}
      </p>

      <div className="play-section-block">
        <div className="section-label">校准难度（双轨逻辑 + 搜索定级）</div>
        <div className="difficulty-row">
          {DIFFICULTY_LIST.map((diff) => (
            <button
              key={diff}
              type="button"
              className={`diff-btn ${diff === difficulty ? 'is-active' : ''}`}
              onClick={() => onSelectDifficulty(diff)}
            >
              {DIFFICULTY_META[diff].label}
            </button>
          ))}
        </div>
      </div>

      <div className="play-cta-row">
        <button
          type="button"
          className="primary-btn play-cta-grow"
          disabled={loading}
          onClick={onNewGame}
        >
          <Shuffle size={15} />
          开一局新题
        </button>

        <button
          type="button"
          className="secondary-btn"
          disabled={loading}
          onClick={onStartDaily}
        >
          <Calendar size={15} />
          {isDaily ? '今日挑战中' : '每日一题'}
        </button>
      </div>

      <form className="seed-row" onSubmit={handleApplySeed}>
        <span className="seed-label">
          种子：<code className="seed-code">{currentSeed ?? '—'}</code>
        </span>

        <button type="button" className="secondary-btn" onClick={handleCopySeed} title="复制当前题目种子">
          {copied ? <Check size={13} /> : <Copy size={13} />}
        </button>

        <input
          className="seed-input"
          type="text"
          inputMode="numeric"
          placeholder="输入种子码开同题..."
          value={seedInput}
          onChange={(e) => setSeedInput(e.target.value)}
        />

        <button type="submit" className="secondary-btn" disabled={!seedInput.trim()}>
          载入
        </button>
      </form>

      {bucket && bucket.completedCount > 0 && (
        <div className="play-stats-line">
          当前档位已通关 <strong>{bucket.completedCount}</strong> 次
          {bucket.bestSeconds !== null && (
            <>
              ，最佳用时 <strong>{formatClock(bucket.bestSeconds)}</strong>
            </>
          )}
        </div>
      )}
    </div>
  );
}
