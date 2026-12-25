/**
 * Game Menu Modal (`···`) housing secondary Play actions so the main board stays distraction-free:
 * new game, difficulty switch, auto-fill candidates, auto-clean notes toggle, and seed sharing.
 */

import { useState } from 'react';
import { Check, Copy, Shuffle, Sparkles, X } from 'lucide-react';
import { DIFFICULTY_LIST, DIFFICULTY_META } from '@/shared/constants/variants';
import type { Difficulty } from '@/shared/types/sudoku';

interface GameMenuModalProps {
  difficulty: Difficulty;
  currentSeed: number | null;
  autoCleanNotes: boolean;
  disabled: boolean;
  onClose: () => void;
  onNewGame: () => void;
  onSelectDifficulty: (difficulty: Difficulty) => void;
  onAutoFillNotes: () => void;
  onToggleAutoClean: () => void;
  onLoadCustomSeed: (seed: number) => void;
}

export function GameMenuModal({
  difficulty,
  currentSeed,
  autoCleanNotes,
  disabled,
  onClose,
  onNewGame,
  onSelectDifficulty,
  onAutoFillNotes,
  onToggleAutoClean,
  onLoadCustomSeed,
}: GameMenuModalProps) {
  const [seedInput, setSeedInput] = useState('');
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (currentSeed === null) return;
    navigator.clipboard?.writeText(String(currentSeed)).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleApplySeed = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!/^\d+$/.test(seedInput.trim())) return;
    const parsed = Number.parseInt(seedInput.trim(), 10);
    if (Number.isSafeInteger(parsed) && parsed > 0) {
      onLoadCustomSeed(parsed);
      onClose();
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="对局菜单与设置" onClick={onClose}>
      <div className="modal-card" onClick={(ev) => ev.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">对局菜单</h2>
            <p className="modal-subtitle">切换难度、辅助工具与题目种子</p>
          </div>
          <button type="button" className="icon-btn modal-close-btn" aria-label="关闭" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="menu-section">
          <span className="section-label">快捷操作</span>
          <div className="menu-action-grid">
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                onNewGame();
                onClose();
              }}
            >
              <Shuffle size={15} />
              重开新局
            </button>

            <button
              type="button"
              className="secondary-btn"
              disabled={disabled}
              onClick={() => {
                onAutoFillNotes();
                onClose();
              }}
            >
              <Sparkles size={15} />
              自动填候选
            </button>
          </div>
        </div>

        <div className="menu-section">
          <span className="section-label">切换当前变体难度</span>
          <div className="difficulty-row">
            {DIFFICULTY_LIST.map((diff) => (
              <button
                key={diff}
                type="button"
                className={`diff-btn ${diff === difficulty ? 'is-active' : ''}`}
                onClick={() => {
                  onSelectDifficulty(diff);
                  onClose();
                }}
              >
                {DIFFICULTY_META[diff].label}
              </button>
            ))}
          </div>
        </div>

        <div className="menu-section">
          <span className="section-label">游玩设置</span>
          <label className="play-checkbox-row">
            <input type="checkbox" checked={autoCleanNotes} onChange={onToggleAutoClean} />
            填数时自动清理同行/列/宫（及马步/笼子）关联笔记
          </label>
        </div>

        <div className="menu-section">
          <span className="section-label">种子分享与复现</span>
          <div className="seed-copy-bar">
            <span className="seed-label">
              当前种子：<code className="seed-code">{currentSeed ?? '—'}</code>
            </span>
            <button type="button" className="secondary-btn" onClick={handleCopy}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? '已复制' : '复制'}
            </button>
          </div>

          <form className="seed-row" onSubmit={handleApplySeed}>
            <input
              className="seed-input"
              type="text"
              inputMode="numeric"
              placeholder="输入种子码开同题..."
              value={seedInput}
              onChange={(e) => setSeedInput(e.target.value)}
            />
            <button type="submit" className="primary-btn" disabled={!/^\d+$/.test(seedInput.trim())}>
              载入
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
