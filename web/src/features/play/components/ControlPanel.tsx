/**
 * Zen Play control column: static 5-action toolbar (Undo, Redo, Erase, Notes, Hint)
 * paired with a crisp 3×3 numeric keypad.
 */

import { clsx } from 'clsx';
import { Eraser, Lightbulb, Pencil, Redo2, Undo2 } from 'lucide-react';
import styles from '../PlayView.module.css';

interface ControlPanelProps {
  values: readonly number[];
  notesMode: boolean;
  canUndo: boolean;
  canRedo: boolean;
  disabled: boolean;
  hintLoading: boolean;
  hintActive: boolean;
  onInputDigit: (digit: number) => void;
  onErase: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleNotes: () => void;
  onRequestHint: () => void;
}

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export function ControlPanel({
  values,
  notesMode,
  canUndo,
  canRedo,
  disabled,
  hintLoading,
  hintActive,
  onInputDigit,
  onErase,
  onUndo,
  onRedo,
  onToggleNotes,
  onRequestHint,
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
          className={clsx(styles.toolBtn, notesMode && styles.toolBtnActive)}
          disabled={disabled}
          onClick={onToggleNotes}
        >
          <Pencil size={17} />
          <span>笔记{notesMode ? '·开' : ''}</span>
        </button>

        <button
          type="button"
          className={clsx(styles.toolBtn, hintActive && styles.toolBtnHint)}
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
              className={clsx(styles.numBtn, left === 0 && styles.numBtnDone)}
              onClick={() => onInputDigit(digit)}
            >
              <span className={styles.numDigit}>{digit}</span>
              <span className={styles.numLeft}>{left}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
