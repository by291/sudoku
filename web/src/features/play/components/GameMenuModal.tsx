/**
 * Game Menu Dialog (`···`) built on `@ark-ui/react/dialog` via `ModalDialog`.
 */

import { useState } from 'react';
import { Check, Copy, Shuffle, Sparkles } from 'lucide-react';
import { ModalDialog } from '@/shared/components/ModalDialog';
import { DIFFICULTY_LIST, DIFFICULTY_META } from '@/shared/constants/variants';
import type { Difficulty } from '@/shared/types/sudoku';
import styles from '../PlayView.module.css';

interface GameMenuModalProps {
  open: boolean;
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
  open,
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
    <ModalDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="对局菜单"
      ariaLabel="对局菜单与设置"
    >
      <div className={styles.menuActionGrid}>
        <button
          type="button"
          className="secondary-btn"
          onClick={() => {
            onNewGame();
            onClose();
          }}
        >
          <Shuffle size={15} />
          新开一局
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
          填入候选数
        </button>
      </div>

      <div className={styles.menuSection}>
        <span className="section-label">难度</span>
        <div className={styles.difficultyRow}>
          {DIFFICULTY_LIST.map((diff) => (
            <button
              key={diff}
              type="button"
              className={`${styles.diffBtn} ${diff === difficulty ? styles.diffBtnActive : ''}`}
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

      <label className={styles.checkboxRow}>
        <input type="checkbox" checked={autoCleanNotes} onChange={onToggleAutoClean} />
        自动清理关联笔记
      </label>

      <div className={styles.menuSection}>
        <div className={styles.seedCopyBar}>
          <span className={styles.seedLabel}>
            种子 <code className={styles.seedCode}>#{currentSeed ?? '—'}</code>
          </span>
          <button type="button" className="secondary-btn" onClick={handleCopy}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? '已复制' : '复制'}
          </button>
        </div>

        <form className={styles.seedRow} onSubmit={handleApplySeed}>
          <input
            className={styles.seedInput}
            type="text"
            inputMode="numeric"
            placeholder="输入种子码"
            value={seedInput}
            onChange={(e) => setSeedInput(e.target.value)}
          />
          <button
            type="submit"
            className="primary-btn"
            disabled={!/^\d+$/.test(seedInput.trim())}
          >
            载入
          </button>
        </form>
      </div>
    </ModalDialog>
  );
}
