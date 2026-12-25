/**
 * Zen Play control column: 4 tactile core actions (Undo, Erase, Notes, Hint),
 * contextual two-stage hint banner, and a crisp 3×3 numeric keypad.
 */

import { Eraser, Lightbulb, Pencil, Redo2, Undo2 } from 'lucide-react';
import type { ActiveHint } from '../model/gameState';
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
  const counts = new Array(10).fill(0);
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
          <Undo2 size={18} />
          <span>撤销</span>
        </button>

        <button type="button" className={styles.toolBtn} disabled={disabled} onClick={onErase}>
          <Eraser size={18} />
          <span>擦除</span>
        </button>

        <button
          type="button"
          className={`${styles.toolBtn} ${notesMode ? styles.toolBtnActive : ''}`}
          disabled={disabled}
          onClick={onToggleNotes}
        >
          <Pencil size={18} />
          <span>笔记{notesMode ? '·开' : ''}</span>
        </button>

        <button
          type="button"
          className={styles.toolBtn}
          disabled={disabled || hintLoading}
          onClick={onRequestHint}
        >
          <Lightbulb size={18} />
          <span>{hintLoading ? '推演中' : '提示'}</span>
        </button>
      </div>

      {activeHint && (
        <div
          className={`${styles.hintBanner} ${
            activeHint.detail.kind === 'MistakeFound' ? styles.hintMistake : ''
          }`}
          role="status"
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
              <div>{activeHint.detail.summary}</div>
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
              <div>
                第 {Math.floor(activeHint.detail.target_cell / 9) + 1} 行第{' '}
                {(activeHint.detail.target_cell % 9) + 1} 列可突破
              </div>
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
        </div>
      )}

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

      {canRedo && (
        <button
          type="button"
          className={`secondary-btn ${styles.redoBtn}`}
          disabled={disabled}
          onClick={onRedo}
        >
          <Redo2 size={14} />
          重做上一步
        </button>
      )}
    </div>
  );
}
