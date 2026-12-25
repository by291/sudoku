import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SudokuBoard } from './SudokuBoard';

function empty81(): number[] {
  return new Array(81).fill(0);
}

describe('SudokuBoard (DOM + SVG variant & academy overlays)', () => {
  it('renders Killer cage paths, sum badges, and separates sum from candidate notes', () => {
    const notes = empty81();
    notes[0] = 0b1_1111_1111; // 笼子左上角同时开启全部 9 个候选数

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

    // 杀手模式下的候选数网格必须带专属偏移类名，避免数字 1 与左上角总和角标碰撞。
    const cell0Notes = screen.getByTestId('cell-notes-0');
    expect(cell0Notes).toHaveClass('cell-notes--killer');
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

    // (4,4)=40 的马步邻居 (2,3)=21 与 (2,5)=23 应当带有 data-knight-peer="true"
    expect(screen.getByTestId('cell-21')).toHaveAttribute('data-knight-peer', 'true');
    expect(screen.getByTestId('cell-23')).toHaveAttribute('data-knight-peer', 'true');
    // 普通同宫邻居 (3,3)=30 不是马步邻居
    expect(screen.getByTestId('cell-30')).toHaveAttribute('data-knight-peer', 'false');
  });

  it('renders Academy SVG chain links and fires candidate click callbacks', () => {
    const onCandidateClick = vi.fn();
    const notes = empty81();
    notes[10] = (1 << 2) | (1 << 6); // 候选数 3 和 7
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
});
