/**
 * Reusable 9×9 SudokuBoard component combining a semantic DOM grid with a precision SVG overlay.
 *
 * Shared across Play Mode (`presentation="play"`), Techniques Academy (chain links, eliminations,
 * clickable candidate drills), Mode Selector previews (`readOnly` + `presentation="compact"`),
 * and the Home Main Menu hero board (`readOnly` + `hoverSelect` + `presentation="hero"`).
 *
 * Performance design:
 * - Passes immutable `regions`/`cages` straight to `BoardSvgOverlay` without per-render cloning
 *   so cell selection never invalidates Killer/Jigsaw SVG paths;
 * - Isolates each cell in `<BoardCell>` with primitive props so React Compiler skips unchanged
 *   cells (~60–80 cells skipped per selection or digit edit);
 * - Uses a single delegated `onPointerOver` handler on the frame when `hoverSelect` is enabled
 *   instead of attaching 81 per-cell hover closures.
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

export type SudokuBoardPresentation = 'play' | 'compact' | 'hero';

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
  /** Suppresses ARIA grid semantics and click/keyboard editing for decorative previews. */
  readOnly?: boolean;
  /** Enables a single delegated pointer-over listener so hovering cells updates `selectedCell`. */
  hoverSelect?: boolean;
  /** Visual scale and framing preset (`play`, `compact` mode preview, or tilted `hero` board). */
  presentation?: SudokuBoardPresentation;
  className?: string;
  onSelectCell?: (cell: number) => void;
  onCandidateClick?: (cell: number, digit: number) => void;
}

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
const CELL_INDICES = Array.from({ length: 81 }, (_, i) => i);
const EMPTY_CAGES: readonly Cage[] = [];
const EMPTY_SET: ReadonlySet<number> = new Set();

type CandidateTone = CandidateHighlight['tone'];
type OverlayCellTone = 'primary' | 'secondary' | 'target' | 'focus';

interface BoardCellProps {
  cell: number;
  row: number;
  col: number;
  val: number;
  noteMask: number;
  isGiven: boolean;
  isSelected: boolean;
  isPeer: boolean;
  isKnightPeer: boolean;
  isSameDigit: boolean;
  isConflict: boolean;
  isHintFocus: boolean;
  isHintTarget: boolean;
  isDiagonal: boolean;
  isKiller: boolean;
  overlayTone: OverlayCellTone | undefined;
  jigsawRegion: string | undefined;
  cellCandidateTones: Readonly<Record<number, CandidateTone>> | undefined;
  interactiveCandidates: boolean;
  readOnly: boolean;
  presentation: SudokuBoardPresentation;
  onSelectCell: ((cell: number) => void) | undefined;
  onCandidateClick: ((cell: number, digit: number) => void) | undefined;
}

function BoardCell({
  cell,
  row,
  col,
  val,
  noteMask,
  isGiven,
  isSelected,
  isPeer,
  isKnightPeer,
  isSameDigit,
  isConflict,
  isHintFocus,
  isHintTarget,
  isDiagonal,
  isKiller,
  overlayTone,
  jigsawRegion,
  cellCandidateTones,
  interactiveCandidates,
  readOnly,
  presentation,
  onSelectCell,
  onCandidateClick,
}: BoardCellProps) {
  const showNotes = val === 0 && !readOnly && (noteMask !== 0 || cellCandidateTones !== undefined);

  const cellInner = (
    <>
      {isKnightPeer && <span className={styles.knightDot} aria-hidden="true" />}

      {val !== 0 ? (
        <span
          className={clsx(
            styles.cellValue,
            presentation === 'compact' && styles.cellValueCompact,
            presentation === 'hero' && styles.cellValueHero,
            isGiven && styles.cellValueGiven,
            isConflict && styles.cellValueConflict,
          )}
        >
          {val}
        </span>
      ) : !readOnly ? (
        <div
          data-testid={`cell-notes-${cell}`}
          data-killer-notes={isKiller ? 'true' : undefined}
          className={clsx(styles.cellNotes, isKiller && styles.cellNotesKiller)}
        >
          {showNotes &&
            DIGITS.map((d) => {
              const active = (noteMask & (1 << (d - 1))) !== 0;
              const tone = cellCandidateTones?.[d];

              if (!active && !tone) {
                return <span key={d} aria-hidden="true" />;
              }

              if (!interactiveCandidates) {
                return (
                  <span
                    key={d}
                    data-testid={`cand-${cell}-${d}`}
                    data-tone={tone}
                    className={styles.cellNoteDigit}
                  >
                    {d}
                  </span>
                );
              }

              return (
                <button
                  key={d}
                  type="button"
                  data-testid={`cand-${cell}-${d}`}
                  data-tone={tone}
                  className={clsx(styles.cellNoteDigit, styles.cellNoteDigitInteractive)}
                  onClick={(ev) => {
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
        data-cell={cell}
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
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- CSS Grid 9x9 board uses ARIA gridcell semantics
      role="gridcell"
      tabIndex={isSelected ? 0 : -1}
      data-testid={`cell-${cell}`}
      data-cell={cell}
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
}

export function SudokuBoard({
  variant,
  givens,
  values,
  notes,
  regions = null,
  cages = EMPTY_CAGES,
  selectedCell,
  conflicts,
  hintFocusCells,
  hintTargetCell = null,
  overlay,
  interactiveCandidates = false,
  readOnly = false,
  hoverSelect = false,
  presentation = 'play',
  className,
  onSelectCell,
  onCandidateClick,
}: SudokuBoardProps) {
  // Compute direct exclusion peers and Anti-Knight visual peer markers using cached peer tables.
  const peerSet: ReadonlySet<number> =
    selectedCell === null
      ? EMPTY_SET
      : new Set(getPeerCells({ variant, regions, cages }, selectedCell));
  const knightPeerSet: ReadonlySet<number> =
    selectedCell !== null && variant === 'AntiKnight'
      ? new Set(getKnightPeers(selectedCell))
      : EMPTY_SET;

  // Group candidate tone highlights per cell so each `<BoardCell>` only receives its own slice.
  let tonesByCell: Record<number, Record<number, CandidateTone>> | null = null;
  if (overlay?.highlightCandidates && overlay.highlightCandidates.length > 0) {
    tonesByCell = {};
    for (const item of overlay.highlightCandidates) {
      let perCell = tonesByCell[item.cell];
      if (!perCell) {
        perCell = {};
        tonesByCell[item.cell] = perCell;
      }
      perCell[item.digit] = item.tone;
    }
  }

  const selectedValue = selectedCell !== null ? (values[selectedCell] ?? 0) : 0;
  const isKiller = variant === 'Killer';
  const isDiagonalVariant = variant === 'Diagonal';
  const isJigsaw = variant === 'Jigsaw';

  return (
    <div
      className={clsx(
        styles.boardFrame,
        readOnly && !hoverSelect && styles.boardFrameReadOnly,
        presentation === 'compact' && styles.boardFrameCompact,
        presentation === 'hero' && styles.boardFrameHero,
        className,
      )}
      role={readOnly ? undefined : 'grid'}
      aria-label={readOnly ? undefined : '9×9 数独棋盘'}
      aria-hidden={readOnly ? true : undefined}
      onPointerOver={
        hoverSelect && onSelectCell
          ? (ev) => {
              // Resolve `[data-cell]` via `.closest` so hovering an inner digit `<span>` still selects.
              const cellEl =
                ev.target instanceof Element ? ev.target.closest<HTMLElement>('[data-cell]') : null;
              const rawCell = cellEl?.dataset.cell;
              if (rawCell === undefined) {
                return;
              }

              const next = Number.parseInt(rawCell, 10);
              if (!Number.isNaN(next) && next !== selectedCell) {
                onSelectCell(next);
              }
            }
          : undefined
      }
    >
      <div className={clsx(styles.boardGrid, isJigsaw && styles.boardGridJigsaw)}>
        {CELL_INDICES.map((cell) => {
          const row = Math.floor(cell / 9);
          const col = cell % 9;
          const val = values[cell] ?? 0;
          const isSelected = selectedCell === cell;

          return (
            <BoardCell
              key={cell}
              cell={cell}
              row={row}
              col={col}
              val={val}
              noteMask={notes[cell] ?? 0}
              isGiven={(givens[cell] ?? 0) !== 0}
              isSelected={isSelected}
              isPeer={!isSelected && peerSet.has(cell)}
              isKnightPeer={!isSelected && knightPeerSet.has(cell)}
              isSameDigit={selectedValue !== 0 && val === selectedValue && !isSelected}
              isConflict={conflicts?.has(cell) ?? false}
              isHintFocus={hintFocusCells?.has(cell) ?? false}
              isHintTarget={hintTargetCell === cell}
              isDiagonal={isDiagonalVariant && (row === col || row + col === 8)}
              isKiller={isKiller}
              overlayTone={overlay?.highlightCells?.[cell]}
              jigsawRegion={isJigsaw && regions ? String(regions[cell] % 9) : undefined}
              cellCandidateTones={tonesByCell?.[cell]}
              interactiveCandidates={interactiveCandidates}
              readOnly={readOnly}
              presentation={presentation}
              onSelectCell={onSelectCell}
              onCandidateClick={onCandidateClick}
            />
          );
        })}
      </div>

      <BoardSvgOverlay variant={variant} regions={regions} cages={cages} links={overlay?.links} />
    </div>
  );
}
