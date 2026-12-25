/**
 * Modal sheet triggered when a player selects a Sudoku variant in the Home Lobby.
 *
 * Displays the variant's concise rule, any resumable in-progress game, the four calibrated
 * difficulty tiers with best times, and a collapsed custom-seed form.
 */

import { useState } from 'react';
import { ChevronRight, Hash, Play, X } from 'lucide-react';
import { DIFFICULTY_LIST, DIFFICULTY_META, type VariantMeta } from '@/shared/constants/variants';
import type { Difficulty } from '@/shared/types/sudoku';
import { formatClock } from '@/features/play/model/dailySeed';
import { statKey, type SavedSession, type StatsMap } from '@/features/play/model/storage';
import { VariantArtwork } from './VariantArtwork';

interface DifficultyModalProps {
  variantMeta: VariantMeta;
  savedSession: SavedSession | null;
  stats: StatsMap;
  onClose: () => void;
  onResumeSaved: () => void;
  onStartNew: (difficulty: Difficulty, customSeed?: number) => void;
}

export function DifficultyModal({
  variantMeta,
  savedSession,
  stats,
  onClose,
  onResumeSaved,
  onStartNew,
}: DifficultyModalProps) {
  const [showSeedInput, setShowSeedInput] = useState(false);
  const [seedDifficulty, setSeedDifficulty] = useState<Difficulty>('Medium');
  const [seedText, setSeedText] = useState('');

  const handleSeedSubmit = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!/^\d+$/.test(seedText.trim())) {
      return;
    }
    const parsed = Number.parseInt(seedText.trim(), 10);
    if (Number.isSafeInteger(parsed) && parsed > 0) {
      onStartNew(seedDifficulty, parsed);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`选择${variantMeta.name}难度`}
      onClick={onClose}
    >
      <div className="modal-card" onClick={(ev) => ev.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-variant-title">
            <div className="modal-artwork-mini">
              <VariantArtwork variant={variantMeta.kind} />
            </div>
            <div>
              <h2 className="modal-title">{variantMeta.name}</h2>
              <p className="modal-subtitle">{variantMeta.shortRule}</p>
            </div>
          </div>

          <button
            type="button"
            className="icon-btn modal-close-btn"
            aria-label="关闭"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>

        {savedSession && (
          <button type="button" className="modal-resume-banner" onClick={onResumeSaved}>
            <div className="modal-resume-info">
              <span className="modal-resume-label">
                继续 · {DIFFICULTY_META[savedSession.puzzle.difficulty].label}
              </span>
              <span className="modal-resume-meta">{formatClock(savedSession.elapsedSeconds)}</span>
            </div>
            <Play size={15} />
          </button>
        )}

        <div className="modal-diff-list">
          {DIFFICULTY_LIST.map((diff) => {
            const bucket = stats[statKey(variantMeta.kind, diff)];
            return (
              <button
                key={diff}
                type="button"
                className="modal-diff-row"
                onClick={() => onStartNew(diff)}
              >
                <span className="modal-diff-name">{DIFFICULTY_META[diff].label}</span>

                <span className="modal-diff-right">
                  {bucket && bucket.completedCount > 0 && (
                    <span className="modal-diff-stats">
                      {bucket.completedCount} 局 · {formatClock(bucket.bestSeconds ?? 0)}
                    </span>
                  )}
                  <ChevronRight size={16} color="var(--ink-muted)" />
                </span>
              </button>
            );
          })}
        </div>

        <div className="modal-seed-footer">
          {!showSeedInput ? (
            <button
              type="button"
              className="text-link-btn"
              onClick={() => setShowSeedInput(true)}
            >
              <Hash size={13} />
              种子开局
            </button>
          ) : (
            <form className="modal-seed-form" onSubmit={handleSeedSubmit}>
              <select
                className="seed-select"
                aria-label="自定义种子难度"
                value={seedDifficulty}
                onChange={(e) => setSeedDifficulty(e.target.value as Difficulty)}
              >
                {DIFFICULTY_LIST.map((d) => (
                  <option key={d} value={d}>
                    {DIFFICULTY_META[d].label}
                  </option>
                ))}
              </select>

              <input
                className="seed-input"
                type="text"
                inputMode="numeric"
                placeholder="种子码"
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
  );
}
