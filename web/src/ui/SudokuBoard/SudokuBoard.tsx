/**
 * Reusable 9×9 SudokuBoard component combining a semantic DOM grid with a precision SVG overlay.
 *
 * Shared across Play Mode (variant cues, peer/knight/conflict highlights, candidate pencil marks,
 * two-stage hint focus), Techniques Academy (chain links, eliminations, clickable candidate drills),
 * and Mode Selector previews (`readOnly` + `compact` presentation).
 */

import { clsx } from 'clsx';
import { getKnightPeers, getPeerCells } from '@/lib/conflicts';
import type { Cage, VariantKind } from '@/lib/types';
import { BoardSvgOverlay } from './BoardSvgOverlay';
import styles from './SudokuBoard.module.css';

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
  givens: readonly number[];
  values: readonly number[];
  notes: readonly number[];
  regions?: readonly number[] | null;
  cages?: readonly Cage[];
  selectedCell: number | null;
  conflicts?: Set<number>;
  hintFocusCells?: Set<number>;
  hintTargetCell?: number | null;
  overlay?: BoardOverlaySpec;
  interactiveCandidates?: boolean;
  /** Suppresses pointer/keyboard interactivity and renders a static decorative preview grid. */
  readOnly?: boolean;
  /** Scales typography and frame proportions for Mode Selector previews. */
  compact?: boolean;
  className?: string;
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
  readOnly = false,
  compact = false,
  className,
  onSelectCell,
  onCandidateClick,
}: SudokuBoardProps) {
  // Compute direct exclusion peers and Anti-Knight visual peer markers for the active selection.
  const mutableRegions = regions ? [...regions] : null;
  const mutableCages = cages.map((cage) => ({ cells: [...cage.cells], sum: cage.sum }));
  const peerSet =
    selectedCell === null
      ? new Set<number>()
      : new Set(
          getPeerCells({ variant, regions: mutableRegions, cages: mutableCages }, selectedCell),
        );
  const knightPeerSet =
    selectedCell !== null && variant === 'AntiKnight'
      ? new Set(getKnightPeers(selectedCell))
      : new Set<number>();

  // Index `(cell, digit) -> tone` for O(1) lookup while rendering 81×9 candidate slots.
  const candidateToneMap = new Map<string, CandidateHighlight['tone']>();
  if (overlay?.highlightCandidates) {
    for (const item of overlay.highlightCandidates) {
      candidateToneMap.set(`${item.cell}:${item.digit}`, item.tone);
    }
  }

  const selectedValue = selectedCell !== null ? (values[selectedCell] ?? 0) : 0;

  return (
    <div
      className={clsx(
        styles.boardFrame,
        readOnly && styles.boardFrameReadOnly,
        compact && styles.boardFrameCompact,
        className,
      )}
      role={readOnly ? undefined : 'grid'}
      aria-label={readOnly ? undefined : '9×9 数独棋盘'}
      aria-hidden={readOnly ? true : undefined}
    >
      <div className={clsx(styles.boardGrid, variant === 'Jigsaw' && styles.boardGridJigsaw)}>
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

          // Expose Jigsaw region ID via data attribute so CSS highlight precedence stays intact.
          const jigsawRegion =
            variant === 'Jigsaw' && regions ? String(regions[cell] % 9) : undefined;

          const noteMask = notes[cell] ?? 0;

          const cellInner = (
            <>
              {isKnightPeer && <span className={styles.knightDot} aria-hidden="true" />}

              {val !== 0 ? (
                <span
                  className={clsx(
                    styles.cellValue,
                    compact && styles.cellValueCompact,
                    isGiven && styles.cellValueGiven,
                    isConflict && styles.cellValueConflict,
                  )}
                >
                  {val}
                </span>
              ) : !readOnly ? (
                <div
                  data-testid={`cell-notes-${cell}`}
                  data-killer-notes={variant === 'Killer' ? 'true' : undefined}
                  className={clsx(styles.cellNotes, variant === 'Killer' && styles.cellNotesKiller)}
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
                        className={clsx(
                          styles.cellNoteDigit,
                          interactiveCandidates && styles.cellNoteDigitInteractive,
                        )}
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
              ) : null}
            </>
          );

          if (readOnly) {
            return (
              <div
                key={cell}
                data-row={row}
                data-col={col}
                data-jigsaw-region={jigsawRegion}
                data-selected={String(isSelected)}
                data-peer={String(isPeer)}
                data-knight-peer={String(isKnightPeer)}
                data-same-digit={String(isSameDigit)}
                data-conflict={String(isConflict)}
                data-diagonal={String(isDiagonal)}
                data-hint-focus={String(isHintFocus)}
                data-hint-target={String(isHintTarget)}
                data-overlay-tone={overlayTone}
                className={clsx(styles.sudokuCell, styles.sudokuCellReadOnly)}
              >
                {cellInner}
              </div>
            );
          }

          return (
            <div
              key={cell}
              // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- CSS Grid 9x9 board uses ARIA gridcell semantics
              role="gridcell"
              tabIndex={isSelected ? 0 : -1}
              data-testid={`cell-${cell}`}
              data-row={row}
              data-col={col}
              data-jigsaw-region={jigsawRegion}
              data-selected={String(isSelected)}
              data-peer={String(isPeer)}
              data-knight-peer={String(isKnightPeer)}
              data-same-digit={String(isSameDigit)}
              data-conflict={String(isConflict)}
              data-diagonal={String(isDiagonal)}
              data-hint-focus={String(isHintFocus)}
              data-hint-target={String(isHintTarget)}
              data-overlay-tone={overlayTone}
              className={styles.sudokuCell}
              onClick={() => onSelectCell?.(cell)}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter' || ev.key === ' ') {
                  ev.preventDefault();
                  onSelectCell?.(cell);
                }
              }}
            >
              {cellInner}
            </div>
          );
        })}
      </div>

      <BoardSvgOverlay
        variant={variant}
        regions={mutableRegions}
        cages={mutableCages}
        links={overlay?.links}
      />
    </div>
  );
}
