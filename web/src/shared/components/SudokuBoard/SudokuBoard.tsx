/**
 * Reusable 9×9 SudokuBoard component combining a semantic DOM grid with a precision SVG overlay.
 *
 * Shared across both Play Mode (variant cues, peer/knight/conflict highlights, candidate pencil marks,
 * two-stage hint focus) and Techniques Academy (step-by-step chain links, elimination red-crosses,
 * and clickable candidate drills).
 */

import { useMemo } from 'react';
import { getKnightPeers, getPeerCells } from '@/shared/rules/conflicts';
import type { Cage, VariantKind } from '@/shared/types/sudoku';
import { BoardSvgOverlay } from './BoardSvgOverlay';
import './SudokuBoard.css';

export interface CandidateHighlight {
  cell: number;
  digit: number;
  tone: 'focus' | 'strong' | 'eliminate' | 'answer';
}

export interface ChainLink {
  fromCell: number;
  fromDigit?: number;
  toCell: number;
  toDigit?: number;
  style: 'strong' | 'weak' | 'box';
}

export interface BoardOverlaySpec {
  highlightCells?: Record<number, 'primary' | 'secondary' | 'target' | 'focus'>;
  highlightCandidates?: CandidateHighlight[];
  links?: ChainLink[];
}

export interface SudokuBoardProps {
  variant: VariantKind;
  givens: number[];
  values: number[];
  notes: number[];
  regions?: number[] | null;
  cages?: Cage[];
  selectedCell: number | null;
  conflicts?: Set<number>;
  hintFocusCells?: Set<number>;
  hintTargetCell?: number | null;
  overlay?: BoardOverlaySpec;
  interactiveCandidates?: boolean;
  onSelectCell?: (cell: number) => void;
  onCandidateClick?: (cell: number, digit: number) => void;
}

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export function SudokuBoard({
  variant,
  givens,
  values,
  notes,
  regions = null,
  cages = [],
  selectedCell,
  conflicts,
  hintFocusCells,
  hintTargetCell = null,
  overlay,
  interactiveCandidates = false,
  onSelectCell,
  onCandidateClick,
}: SudokuBoardProps) {
  // Compute direct exclusion peers and Anti-Knight visual peer markers for the active selection.
  const { peerSet, knightPeerSet } = useMemo(() => {
    if (selectedCell === null) {
      return { peerSet: new Set<number>(), knightPeerSet: new Set<number>() };
    }

    const peers = new Set(getPeerCells({ variant, regions, cages }, selectedCell));
    const knights =
      variant === 'AntiKnight' ? new Set(getKnightPeers(selectedCell)) : new Set<number>();

    return { peerSet: peers, knightPeerSet: knights };
  }, [variant, regions, cages, selectedCell]);

  // Index `(cell, digit) -> tone` for O(1) lookup while rendering 81×9 candidate slots.
  const candidateToneMap = useMemo(() => {
    const map = new Map<string, CandidateHighlight['tone']>();
    if (overlay?.highlightCandidates) {
      for (const item of overlay.highlightCandidates) {
        map.set(`${item.cell}:${item.digit}`, item.tone);
      }
    }
    return map;
  }, [overlay]);

  const selectedValue = selectedCell !== null ? values[selectedCell] : 0;

  return (
    <div className="board-frame" role="grid" aria-label="9×9 数独棋盘">
      <div className={`board-grid ${variant === 'Jigsaw' ? 'board-grid--jigsaw' : ''}`}>
        {Array.from({ length: 81 }, (_, cell) => {
          const row = Math.floor(cell / 9);
          const col = cell % 9;
          const val = values[cell] ?? 0;
          const isGiven = (givens[cell] ?? 0) !== 0;
          const isSelected = selectedCell === cell;
          const isPeer = !isSelected && peerSet.has(cell);
          const isKnightPeer = !isSelected && knightPeerSet.has(cell);
          const isSameDigit = selectedValue !== 0 && val === selectedValue && !isSelected;
          const isConflict = conflicts?.has(cell) ?? false;
          const isHintFocus = hintFocusCells?.has(cell) ?? false;
          const isHintTarget = hintTargetCell === cell;
          const isDiagonal = variant === 'Diagonal' && (row === col || row + col === 8);
          const overlayTone = overlay?.highlightCells?.[cell];

          // Apply soft region tinting in Jigsaw mode without overriding selection/conflict states.
          const regionStyle =
            variant === 'Jigsaw' && regions && !isSelected && !isConflict && !isSameDigit
              ? { backgroundColor: `var(--jigsaw-${regions[cell] % 9})` }
              : undefined;

          const noteMask = notes[cell] ?? 0;

          return (
            <div
              key={cell}
              role="gridcell"
              tabIndex={isSelected ? 0 : -1}
              data-testid={`cell-${cell}`}
              data-row={row}
              data-col={col}
              data-selected={String(isSelected)}
              data-peer={String(isPeer)}
              data-knight-peer={String(isKnightPeer)}
              data-same-digit={String(isSameDigit)}
              data-conflict={String(isConflict)}
              data-diagonal={String(isDiagonal)}
              data-hint-focus={String(isHintFocus)}
              data-hint-target={String(isHintTarget)}
              data-overlay-tone={overlayTone}
              style={regionStyle}
              className="sudoku-cell"
              onClick={() => onSelectCell?.(cell)}
            >
              {isKnightPeer && <span className="knight-dot" aria-hidden="true" />}

              {val !== 0 ? (
                <span
                  className={`cell-value ${isGiven ? 'cell-value--given' : ''} ${
                    isConflict ? 'cell-value--conflict' : ''
                  }`}
                >
                  {val}
                </span>
              ) : (
                <div
                  data-testid={`cell-notes-${cell}`}
                  className={`cell-notes ${variant === 'Killer' ? 'cell-notes--killer' : ''}`}
                >
                  {DIGITS.map((d) => {
                    const active = (noteMask & (1 << (d - 1))) !== 0;
                    const tone = candidateToneMap.get(`${cell}:${d}`);

                    if (!active && !tone) {
                      return <span key={d} aria-hidden="true" />;
                    }

                    return (
                      <button
                        key={d}
                        type="button"
                        data-testid={`cand-${cell}-${d}`}
                        data-tone={tone}
                        className={`cell-note-digit ${interactiveCandidates ? 'is-interactive' : ''}`}
                        onClick={(ev) => {
                          if (!interactiveCandidates) {
                            return;
                          }
                          ev.stopPropagation();
                          onCandidateClick?.(cell, d);
                        }}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <BoardSvgOverlay
        variant={variant}
        regions={regions}
        cages={cages}
        links={overlay?.links}
      />
    </div>
  );
}
