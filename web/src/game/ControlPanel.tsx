/**
 * 做题操作控制面板：工具栏（撤销、重做、擦除、笔记、自动候选、智能提示）+ 1–9 数字盘。
 */

import { Eraser, Lightbulb, Pencil, Redo2, Sparkles, Undo2 } from 'lucide-react';
import type { ActiveHint } from './gameState';

interface ControlPanelProps {
  values: number[];
  notesMode: boolean;
  autoCleanNotes: boolean;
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
  onToggleAutoClean: () => void;
  onAutoFillNotes: () => void;
  onRequestHint: () => void;
  onRevealHint: () => void;
  onClearHint: () => void;
}

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export function ControlPanel({
  values,
  notesMode,
  autoCleanNotes,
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
  onToggleAutoClean,
  onAutoFillNotes,
  onRequestHint,
  onRevealHint,
  onClearHint,
}: ControlPanelProps) {
  // 统计每个数字还剩多少格待填，满 9 个后自动置灰提示玩家。
  const counts = new Array(10).fill(0);
  for (const v of values) {
    if (v >= 1 && v <= 9) {
      counts[v]++;
    }
  }

  return (
    <div className="panel-card">
      <div className="action-row">
        <button type="button" className="tool-btn" disabled={disabled || !canUndo} onClick={onUndo}>
          <Undo2 size={16} />
          撤销
        </button>

        <button type="button" className="tool-btn" disabled={disabled || !canRedo} onClick={onRedo}>
          <Redo2 size={16} />
          重做
        </button>

        <button type="button" className="tool-btn" disabled={disabled} onClick={onErase}>
          <Eraser size={16} />
          擦除
        </button>

        <button
          type="button"
          className={`tool-btn ${notesMode ? 'is-active' : ''}`}
          disabled={disabled}
          onClick={onToggleNotes}
        >
          <Pencil size={16} />
          笔记 {notesMode ? '开' : '关'}
        </button>
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        <button
          type="button"
          className="secondary-btn"
          style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
          disabled={disabled || hintLoading}
          onClick={onRequestHint}
        >
          <Lightbulb size={15} />
          {hintLoading ? '推演中...' : '智能提示 (H)'}
        </button>

        <button
          type="button"
          className="secondary-btn"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          disabled={disabled}
          onClick={onAutoFillNotes}
          title="为所有空格填入当前合法候选数"
        >
          <Sparkles size={15} />
          自动候选
        </button>
      </div>

      {/* 两段式提示卡片 */}
      {activeHint && (
        <div
          className={`hint-banner ${activeHint.detail.kind === 'MistakeFound' ? 'is-mistake' : ''}`}
          role="status"
        >
          {activeHint.detail.kind === 'MistakeFound' && (
            <>
              <div>
                <strong>发现冲突错格：</strong>当前有 {activeHint.detail.wrong_cells.length}{' '}
                格与唯一解不一致，已在棋盘高亮标出，建议先修正再继续推理。
              </div>
              <div>
                <button type="button" className="secondary-btn" onClick={onClearHint}>
                  知道了
                </button>
              </div>
            </>
          )}

          {activeHint.detail.kind === 'AlreadySolved' && <div>棋盘已经全部正确完成！</div>}

          {activeHint.detail.kind === 'LogicalPlacement' && (
            <>
              <div>
                <strong>思路提示：</strong>
                {activeHint.detail.summary}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="primary-btn" onClick={onRevealHint}>
                  直接揭示该格答案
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
                <strong>高阶卡点：</strong>当前局面需要深层链式推理，已为你锁定最易突破的一格（第{' '}
                {Math.floor(activeHint.detail.target_cell / 9) + 1} 行第{' '}
                {(activeHint.detail.target_cell % 9) + 1} 列）。
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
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

      {/* 1–9 数字按键 */}
      <div className="numpad-grid">
        {DIGITS.map((digit) => {
          const left = Math.max(0, 9 - counts[digit]);
          return (
            <button
              key={digit}
              type="button"
              disabled={disabled}
              className={`num-btn ${left === 0 ? 'is-done' : ''}`}
              onClick={() => onInputDigit(digit)}
            >
              <span className="num-btn-digit">{digit}</span>
              <span className="num-btn-left">剩 {left}</span>
            </button>
          );
        })}
      </div>

      <label
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          fontSize: 12.5,
          color: 'var(--ink-secondary)',
          cursor: 'pointer',
        }}
      >
        <input type="checkbox" checked={autoCleanNotes} onChange={onToggleAutoClean} />
        填数时自动清理同行/列/宫（及马步/笼子）关联笔记
      </label>

      <div style={{ fontSize: 11.5, color: 'var(--ink-muted)', lineHeight: 1.5 }}>
        快捷键：方向键 / WASD 移动 · 1–9 填数 · N 或 Shift+数字 记笔记 · Backspace 擦除 · Cmd/Ctrl+Z
        撤销
      </div>
    </div>
  );
}
