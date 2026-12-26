import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SudokuBoard } from './SudokuBoard';

function empty81(): number[] {
  return Array.from({ length: 81 }, () => 0);
}

describe('SudokuBoard (DOM + SVG variant & academy overlays)', () => {
  it('renders Killer cage paths, sum badges, and separates sum from candidate notes', () => {
    const notes = empty81();
    notes[0] = 0b1_1111_1111;

    render(
      <SudokuBoard
        variant="Killer"
        givens={empty81()}
        values={empty81()}
        notes={notes}
        cages={[
          { cells: [0, 1, 9], sum: 14 },
          { cells: [2, 3], sum: 11 },
        ]}
        selectedCell={0}
      />,
    );

    expect(screen.getByTestId('killer-cage-0')).toBeInTheDocument();
    expect(screen.getByTestId('killer-sum-0')).toHaveTextContent('14');
    expect(screen.getByTestId('killer-sum-1')).toHaveTextContent('11');
    expect(screen.getByTestId('cell-notes-0')).toHaveAttribute('data-killer-notes', 'true');
  });

  it('renders Jigsaw custom region borders and Diagonal axes overlay', () => {
    const regions = Array.from({ length: 81 }, (_, i) => Math.floor(i / 9));

    const { rerender } = render(
      <SudokuBoard
        variant="Jigsaw"
        givens={empty81()}
        values={empty81()}
        notes={empty81()}
        regions={regions}
        selectedCell={null}
      />,
    );

    expect(screen.getByTestId('jigsaw-borders')).toBeInTheDocument();
    // Jigsaw region tinting must use data attributes rather than inline backgroundColor
    // so peer and hint-focus CSS highlights remain visible.
    expect(screen.getByTestId('cell-0')).toHaveAttribute('data-jigsaw-region', '0');
    expect(screen.getByTestId('cell-0').style.backgroundColor).toBe('');

    rerender(
      <SudokuBoard
        variant="Diagonal"
        givens={empty81()}
        values={empty81()}
        notes={empty81()}
        selectedCell={null}
      />,
    );

    expect(screen.getByTestId('diagonal-axes')).toBeInTheDocument();
  });

  it('highlights Anti-Knight knight peers when a cell is selected', () => {
    render(
      <SudokuBoard
        variant="AntiKnight"
        givens={empty81()}
        values={empty81()}
        notes={empty81()}
        selectedCell={40}
      />,
    );

    expect(screen.getByTestId('cell-21')).toHaveAttribute('data-knight-peer', 'true');
    expect(screen.getByTestId('cell-23')).toHaveAttribute('data-knight-peer', 'true');
    expect(screen.getByTestId('cell-30')).toHaveAttribute('data-knight-peer', 'false');
  });

  it('renders Academy SVG chain links and fires candidate click callbacks', () => {
    const onCandidateClick = vi.fn();
    const notes = empty81();
    notes[10] = (1 << 2) | (1 << 6);
    notes[16] = (1 << 2) | (1 << 6);

    render(
      <SudokuBoard
        variant="Classic"
        givens={empty81()}
        values={empty81()}
        notes={notes}
        selectedCell={null}
        interactiveCandidates
        overlay={{
          highlightCandidates: [{ cell: 10, digit: 3, tone: 'eliminate' }],
          links: [{ fromCell: 10, fromDigit: 3, toCell: 16, toDigit: 3, style: 'strong' }],
        }}
        onCandidateClick={onCandidateClick}
      />,
    );

    expect(screen.getByTestId('academy-link-0')).toBeInTheDocument();
    const candBtn = screen.getByTestId('cand-10-3');
    expect(candBtn).toHaveAttribute('data-tone', 'eliminate');

    fireEvent.click(candBtn);
    expect(onCandidateClick).toHaveBeenCalledWith(10, 3);
  });

  it('supports static readOnly compact preview mode without grid ARIA roles or click handlers', () => {
    const onSelectCell = vi.fn();
    const { container } = render(
      <SudokuBoard
        variant="Diagonal"
        givens={empty81()}
        values={empty81()}
        notes={empty81()}
        selectedCell={40}
        readOnly
        presentation="compact"
        onSelectCell={onSelectCell}
      />,
    );

    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
    expect(screen.getByTestId('diagonal-axes')).toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });

  it('delegates hoverSelect over inner digit spans in hero presentation while staying decorative', () => {
    const onSelectCell = vi.fn();
    const board = empty81();
    board[12] = 7;
    board[40] = 5;

    const { container } = render(
      <SudokuBoard
        variant="Classic"
        givens={board}
        values={board}
        notes={empty81()}
        selectedCell={40}
        readOnly
        hoverSelect
        presentation="hero"
        onSelectCell={onSelectCell}
      />,
    );

    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
    expect(screen.queryAllByRole('gridcell')).toHaveLength(0);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');

    // Hovering directly on the inner digit `<span>` must resolve `[data-cell="12"]` via `.closest`.
    const cell12Span = container.querySelector('[data-cell="12"] span');
    expect(cell12Span).not.toBeNull();
    fireEvent.pointerOver(cell12Span!);
    expect(onSelectCell).toHaveBeenCalledWith(12);

    // Hovering the already-selected cell must not redundantly fire `onSelectCell`.
    onSelectCell.mockClear();
    const cell40Span = container.querySelector('[data-cell="40"] span');
    expect(cell40Span).not.toBeNull();
    fireEvent.pointerOver(cell40Span!);
    expect(onSelectCell).not.toHaveBeenCalled();
  });
});
