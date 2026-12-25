/**
 * 变体选择、难度切换、每日挑战与种子分享面板。
 */

import { useState } from 'react';
import { Calendar, Copy, Check, Shuffle } from 'lucide-react';
import {
  DIFFICULTY_META,
  VARIANT_LIST,
  type Difficulty,
  type VariantKind,
} from '../engine/types';
import { statKey, type StatsMap } from './storage';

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

const DIFFICULTIES: Difficulty[] = ['Easy', 'Medium', 'Hard', 'Expert'];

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
      <div>
        <div className="section-label" style={{ marginBottom: 8 }}>
          选择数独变体（5 种玩法）
        </div>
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

      <div style={{ fontSize: 12.5, color: 'var(--ink-secondary)', lineHeight: 1.55 }}>
        <strong>规则说明：</strong>
        {activeMeta.fullRule}
      </div>

      <div>
        <div className="section-label" style={{ marginBottom: 8 }}>
          校准难度（双轨逻辑 + 搜索定级）
        </div>
        <div className="difficulty-row">
          {DIFFICULTIES.map((diff) => (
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

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="primary-btn"
          style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
          disabled={loading}
          onClick={onNewGame}
        >
          <Shuffle size={15} />
          开一局新题
        </button>

        <button
          type="button"
          className="secondary-btn"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          disabled={loading}
          onClick={onStartDaily}
        >
          <Calendar size={15} />
          {isDaily ? '今日挑战中' : '每日一题'}
        </button>
      </div>

      {/* 种子分享与战绩摘要 */}
      <form className="seed-row" onSubmit={handleApplySeed}>
        <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
          种子：<code style={{ fontFamily: 'var(--font-mono)' }}>{currentSeed ?? '—'}</code>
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
        <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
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

export function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
