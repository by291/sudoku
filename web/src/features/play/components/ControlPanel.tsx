/**
 * Zen Play control column: 4 tactile core actions (Undo, Erase, Notes, Hint),
 * contextual two-stage hint toast, and a crisp 3×3 numeric keypad.
 */

import { Eraser, Lightbulb, Pencil, Redo2, Undo2 } from 'lucide-react';
import type { ActiveHint } from '../model/gameState';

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
    <div className="zen-controls">
      {/* Core 4-action tactile toolbar */}
      <div className="zen-tool-row">
        <button type="button" className="zen-tool-btn" disabled={disabled || !canUndo} onClick={onUndo}>
          <Undo2 size={18} />
          <span>撤销</span>
        </button>

        <button type="button" className="zen-tool-btn" disabled={disabled} onClick={onErase}>
          <Eraser size={18} />
          <span>擦除</span>
        </button>

        <button
          type="button"
          className={`zen-tool-btn ${notesMode ? 'is-active' : ''}`}
          disabled={disabled}
          onClick={onToggleNotes}
        >
          <Pencil size={18} />
          <span>笔记{notesMode ? '·开' : ''}</span>
        </button>

        <button
          type="button"
          className="zen-tool-btn"
          disabled={disabled || hintLoading}
          onClick={onRequestHint}
        >
          <Lightbulb size={18} />
          <span>{hintLoading ? '推演中' : '提示'}</span>
        </button>
      </div>

      {/* Contextual two-stage hint banner (only mounts when active) */}
      {activeHint && (
        <div
          className={`hint-banner ${activeHint.detail.kind === 'MistakeFound' ? 'is-mistake' : ''}`}
          role="status"
        >
          {activeHint.detail.kind === 'MistakeFound' && (
            <>
              <div>
                <strong>发现冲突错格：</strong>当前有 {activeHint.detail.wrong_cells.length}{' '}
                格与唯一解不一致，已为你标红。
              </div>
              <div className="play-cta-row">
                <button type="button" className="secondary-btn" onClick={onClearHint}>
                  知道了
                </button>
              </div>
            </>
          )}

          {activeHint.detail.kind === 'AlreadySolved' && (
            <>
              <div>棋盘已经全部正确完成！</div>
              <div className="play-cta-row">
                <button type="button" className="secondary-btn" onClick={onClearHint}>
                  关闭
                </button>
              </div>
            </>
          )}

          {activeHint.detail.kind === 'LogicalPlacement' && (
            <>
              <div>
                <strong>思路提示：</strong>
                {activeHint.detail.summary}
              </div>
              <div className="play-cta-row">
                <button type="button" className="primary-btn" onClick={onRevealHint}>
                  揭示答案
                </button>
                <button type="button" className="secondary-btn" onClick={onClearHint}>
                  我自己算
                </button>
              </div>
            </>
          )}

          {activeHint.detail.kind === 'RevealCell' && (
            <>
              <div>
                <strong>高阶卡点：</strong>已锁定最易突破的一格（第{' '}
                {Math.floor(activeHint.detail.target_cell / 9) + 1} 行第{' '}
                {(activeHint.detail.target_cell % 9) + 1} 列）。
              </div>
              <div className="play-cta-row">
                <button type="button" className="primary-btn" onClick={onRevealHint}>
                  揭示答案
                </button>
                <button type="button" className="secondary-btn" onClick={onClearHint}>
                  关闭
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Tactile 3×3 numeric keypad (collapses to 9-col bar on mobile) */}
      <div className="zen-numpad">
        {DIGITS.map((digit) => {
          const left = Math.max(0, 9 - counts[digit]);
          return (
            <button
              key={digit}
              type="button"
              disabled={disabled}
              className={`zen-num-btn ${left === 0 ? 'is-done' : ''}`}
              onClick={() => onInputDigit(digit)}
            >
              <span className="zen-num-digit">{digit}</span>
              <span className="zen-num-left">{left}</span>
            </button>
          );
        })}
      </div>

      {/* Subtle redo affordance only when redo history exists */}
      {canRedo && (
        <button type="button" className="secondary-btn zen-redo-btn" disabled={disabled} onClick={onRedo}>
          <Redo2 size={14} />
          重做上一步
        </button>
      )}
    </div>
  );
}
