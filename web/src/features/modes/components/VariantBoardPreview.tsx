/**
 * Static 9×9 variant preview board powered by the shared `SudokuBoard` component in read-only
 * compact presentation, eliminating duplicate hand-drawn SVG grid/cage/region geometry.
 */

import type { VariantKind } from '@/lib/types';
import { PREVIEW_JIGSAW_REGIONS, PREVIEW_KILLER_CAGES, SAMPLE_CLASSIC_BOARD } from '@/lib/variants';
import { SudokuBoard } from '@/ui/SudokuBoard';

interface VariantBoardPreviewProps {
  variant: VariantKind;
  className?: string;
}

const EMPTY_BOARD: readonly number[] = Array.from({ length: 81 }, () => 0);

// Anti-Knight sample highlights center cell 40 (`7`) together with its 8 violet knight peers.
const ANTI_KNIGHT_PREVIEW_BOARD: readonly number[] = SAMPLE_CLASSIC_BOARD.map((v, idx) =>
  idx === 40 ? 7 : v,
);

export function VariantBoardPreview({ variant, className }: VariantBoardPreviewProps) {
  const isKiller = variant === 'Killer';
  const board = isKiller
    ? EMPTY_BOARD
    : variant === 'AntiKnight'
      ? ANTI_KNIGHT_PREVIEW_BOARD
      : SAMPLE_CLASSIC_BOARD;

  // Select center cell in Classic and AntiKnight previews to highlight peer/knight geometry visually.
  const selectedCell = variant === 'Classic' || variant === 'AntiKnight' ? 40 : null;

  return (
    <SudokuBoard
      variant={variant}
      givens={board}
      values={board}
      notes={EMPTY_BOARD}
      regions={variant === 'Jigsaw' ? PREVIEW_JIGSAW_REGIONS : null}
      cages={isKiller ? PREVIEW_KILLER_CAGES : []}
      selectedCell={selectedCell}
      readOnly
      presentation="compact"
      className={className}
    />
  );
}
