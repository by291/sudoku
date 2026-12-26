/**
 * Zen Play control column: static 5-action toolbar (Undo, Redo, Erase, Notes, Hint),
 * crisp 3×3 numeric keypad, and a zero-shift floating hint banner anchored beneath the keypad.
 */

import { Eraser, Lightbulb, Pencil, Redo2, Undo2 } from 'lucide-react';
import type { ActiveHint } from '../model/gameState';
import { formatCellCoord, formatLogicalHintSummary } from '../model/hintFormatter';
import styles from '../PlayView.module.css';

interface ControlPanelProps {
  values: number[];
  notesMode: boolean;
  canUndo: boolean;
  canRedo: boolean;
  disabled: boolean;
  hintLoading: boolean;
  activeHint: ActiveHint | null;
  onInputDigit: (digit: number) => void;
  onErase: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleNotes: () => void;
  onRequestHint: () => void;
  onRevealHint: () => void;
  onClearHint: () => void;
}

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export function ControlPanel({
  values,
  notesMode,
  canUndo,
  canRedo,
  disabled,
  hintLoading,
  activeHint,
  onInputDigit,
  onErase,
  onUndo,
  onRedo,
  onToggleNotes,
  onRequestHint,
  onRevealHint,
  onClearHint,
}: ControlPanelProps) {
  const counts = Array.from({ length: 10 }, () => 0);
  for (const v of values) {
    if (v >= 1 && v <= 9) {
      counts[v]++;
    }
  }

  return (
    <div className={styles.zenControls}>
      <div className={styles.toolRow}>
        <button
          type="button"
          className={styles.toolBtn}
          disabled={disabled || !canUndo}
          onClick={onUndo}
        >
          <Undo2 size={17} />
          <span>撤销</span>
        </button>

        <button
          type="button"
          className={styles.toolBtn}
          disabled={disabled || !canRedo}
          onClick={onRedo}
        >
          <Redo2 size={17} />
          <span>重做</span>
        </button>

        <button type="button" className={styles.toolBtn} disabled={disabled} onClick={onErase}>
          <Eraser size={17} />
          <span>擦除</span>
        </button>

        <button
          type="button"
          className={`${styles.toolBtn} ${notesMode ? styles.toolBtnActive : ''}`}
          disabled={disabled}
          onClick={onToggleNotes}
        >
          <Pencil size={17} />
          <span>笔记{notesMode ? '·开' : ''}</span>
        </button>

        <button
          type="button"
          className={styles.toolBtn}
          disabled={disabled || hintLoading}
          onClick={onRequestHint}
        >
          <Lightbulb size={17} />
          <span>{hintLoading ? '推演' : '提示'}</span>
        </button>
      </div>

      <div className={styles.numpad}>
        {DIGITS.map((digit) => {
          const left = Math.max(0, 9 - counts[digit]);
          return (
            <button
              key={digit}
              type="button"
              disabled={disabled}
              className={`${styles.numBtn} ${left === 0 ? styles.numBtnDone : ''}`}
              onClick={() => onInputDigit(digit)}
            >
              <span className={styles.numDigit}>{digit}</span>
              <span className={styles.numLeft}>{left}</span>
            </button>
          );
        })}
      </div>

      {activeHint && (
        <output
          className={`${styles.hintBanner} ${styles.hintFloating} ${
            activeHint.detail.kind === 'MistakeFound' ? styles.hintMistake : ''
          }`}
        >
          {activeHint.detail.kind === 'MistakeFound' && (
            <>
              <div>
                <strong>{activeHint.detail.wrong_cells.length} 处错格</strong>已标红
              </div>
              <div className={styles.ctaRow}>
                <button type="button" className="secondary-btn" onClick={onClearHint}>
                  关闭
                </button>
              </div>
            </>
          )}

          {activeHint.detail.kind === 'AlreadySolved' && (
            <>
              <div>已完成</div>
              <div className={styles.ctaRow}>
                <button type="button" className="secondary-btn" onClick={onClearHint}>
                  关闭
                </button>
              </div>
            </>
          )}

          {activeHint.detail.kind === 'LogicalPlacement' && (
            <>
              <div>{formatLogicalHintSummary(activeHint.detail)}</div>
              <div className={styles.ctaRow}>
                <button type="button" className="primary-btn" onClick={onRevealHint}>
                  填入答案
                </button>
                <button type="button" className="secondary-btn" onClick={onClearHint}>
                  关闭
                </button>
              </div>
            </>
          )}

          {activeHint.detail.kind === 'RevealCell' && (
            <>
              <div>{formatCellCoord(activeHint.detail.target_cell)}可突破</div>
              <div className={styles.ctaRow}>
                <button type="button" className="primary-btn" onClick={onRevealHint}>
                  填入答案
                </button>
                <button type="button" className="secondary-btn" onClick={onClearHint}>
                  关闭
                </button>
              </div>
            </>
          )}
        </output>
      )}
    </div>
  );
}
