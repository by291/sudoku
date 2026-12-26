/**
 * Precision SVG overlay (`viewBox="0 0 900 900"`, 100×100 coordinate units per cell).
 *
 * Renders geometric variant cues and Academy chain annotations cleanly above the DOM grid:
 * 1. Diagonal dashed axes for Diagonal Sudoku;
 * 2. Inset dashed polygon outlines and masked top-left sum badges for Killer Sudoku;
 * 3. Thick perimeter boundary strokes along irregular Jigsaw region seams;
 * 4. Strong (solid) and weak (dashed) inference chain links for Techniques Academy.
 */

import type { Cage, VariantKind } from '@/lib/types';
import type { ChainLink } from './SudokuBoard';
import styles from './SudokuBoard.module.css';

interface BoardSvgOverlayProps {
  variant: VariantKind;
  regions?: readonly number[] | null;
  cages?: readonly Cage[];
  links?: readonly ChainLink[];
}

/** Builds an inset SVG path tracing arbitrary connected Killer cage polygons seamlessly. */
function buildKillerCagePath(cells: readonly number[]): string {
  const cellSet = new Set(cells);
  const inset = 8;
  const segments: string[] = [];

  const has = (r: number, c: number) =>
    r >= 0 && r < 9 && c >= 0 && c < 9 && cellSet.has(r * 9 + c);

  for (const cell of cells) {
    const r = Math.floor(cell / 9);
    const c = cell % 9;
    const x0 = c * 100;
    const y0 = r * 100;
    const x1 = x0 + 100;
    const y1 = y0 + 100;

    const top = has(r - 1, c);
    const bottom = has(r + 1, c);
    const left = has(r, c - 1);
    const right = has(r, c + 1);

    // Outer perimeter segments extend to cell borders when continuing into an adjacent cage cell.
    if (!top) {
      const sx = left ? x0 : x0 + inset;
      const ex = right ? x1 : x1 - inset;
      segments.push(`M ${sx} ${y0 + inset} L ${ex} ${y0 + inset}`);
    }
    if (!bottom) {
      const sx = left ? x0 : x0 + inset;
      const ex = right ? x1 : x1 - inset;
      segments.push(`M ${sx} ${y1 - inset} L ${ex} ${y1 - inset}`);
    }
    if (!left) {
      const sy = top ? y0 : y0 + inset;
      const ey = bottom ? y1 : y1 - inset;
      segments.push(`M ${x0 + inset} ${sy} L ${x0 + inset} ${ey}`);
    }
    if (!right) {
      const sy = top ? y0 : y0 + inset;
      const ey = bottom ? y1 : y1 - inset;
      segments.push(`M ${x1 - inset} ${sy} L ${x1 - inset} ${ey}`);
    }

    // Inner concave corner connectors close L/T/Z-shaped cage bends cleanly.
    if (top && left && !has(r - 1, c - 1)) {
      segments.push(`M ${x0} ${y0 + inset} L ${x0 + inset} ${y0 + inset} L ${x0 + inset} ${y0}`);
    }
    if (top && right && !has(r - 1, c + 1)) {
      segments.push(`M ${x1 - inset} ${y0} L ${x1 - inset} ${y0 + inset} L ${x1} ${y0 + inset}`);
    }
    if (bottom && left && !has(r + 1, c - 1)) {
      segments.push(`M ${x0} ${y1 - inset} L ${x0 + inset} ${y1 - inset} L ${x0 + inset} ${y1}`);
    }
    if (bottom && right && !has(r + 1, c + 1)) {
      segments.push(`M ${x1 - inset} ${y1} L ${x1 - inset} ${y1 - inset} L ${x1} ${y1 - inset}`);
    }
  }

  return segments.join(' ');
}

/** Traces thick divider segments strictly along seams where adjacent Jigsaw region IDs differ. */
function buildJigsawBorderPath(regions: readonly number[]): string {
  const segs: string[] = [];

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const rid = regions[r * 9 + c];

      if (c < 8 && regions[r * 9 + (c + 1)] !== rid) {
        const x = (c + 1) * 100;
        segs.push(`M ${x} ${r * 100} L ${x} ${(r + 1) * 100}`);
      }
      if (r < 8 && regions[(r + 1) * 9 + c] !== rid) {
        const y = (r + 1) * 100;
        segs.push(`M ${c * 100} ${y} L ${(c + 1) * 100} ${y}`);
      }
    }
  }

  return segs.join(' ');
}

/** Computes the SVG anchor point for either a cell center or a specific candidate sub-slot. */
function anchorPoint(cell: number, digit?: number): { x: number; y: number } {
  const r = Math.floor(cell / 9);
  const c = cell % 9;

  if (!digit) {
    return { x: c * 100 + 50, y: r * 100 + 50 };
  }

  const subRow = Math.floor((digit - 1) / 3);
  const subCol = (digit - 1) % 3;
  return {
    x: c * 100 + 18 + subCol * 32,
    y: r * 100 + 18 + subRow * 32,
  };
}

export function BoardSvgOverlay({ variant, regions, cages, links }: BoardSvgOverlayProps) {
  return (
    <svg className={styles.boardSvgOverlay} viewBox="0 0 900 900" aria-hidden="true">
      {variant === 'Diagonal' && (
        <g data-testid="diagonal-axes" opacity={0.42}>
          <line
            x1={22}
            y1={22}
            x2={878}
            y2={878}
            stroke="var(--accent-gold)"
            strokeWidth={3}
            strokeDasharray="10 8"
          />
          <line
            x1={878}
            y1={22}
            x2={22}
            y2={878}
            stroke="var(--accent-gold)"
            strokeWidth={3}
            strokeDasharray="10 8"
          />
        </g>
      )}

      {variant === 'Jigsaw' && regions && regions.length === 81 && (
        <path
          data-testid="jigsaw-borders"
          d={buildJigsawBorderPath(regions)}
          fill="none"
          stroke="var(--grid-thick)"
          strokeWidth={4.5}
          strokeLinecap="round"
        />
      )}

      {variant === 'Killer' && cages && cages.length > 0 && (
        <g>
          {cages.map((cage, idx) => {
            if (cage.cells.length === 0) {
              return null;
            }

            // `CageSchema` guarantees sorted cell indices so `cells[0]` anchors the top-left badge.
            const topLeftCell = cage.cells[0];
            const r = Math.floor(topLeftCell / 9);
            const c = topLeftCell % 9;
            const badgeX = c * 100 + 4;
            const badgeY = r * 100 + 3;
            const label = String(cage.sum);
            const badgeW = label.length >= 2 ? 29 : 21;

            return (
              <g key={idx}>
                <path
                  data-testid={`killer-cage-${idx}`}
                  d={buildKillerCagePath(cage.cells)}
                  fill="none"
                  stroke="var(--killer-stroke)"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                />
                <rect
                  x={badgeX}
                  y={badgeY}
                  width={badgeW}
                  height={20}
                  rx={4}
                  fill="var(--killer-sum-bg)"
                />
                <text
                  data-testid={`killer-sum-${idx}`}
                  x={badgeX + badgeW / 2}
                  y={badgeY + 14.5}
                  textAnchor="middle"
                  fontSize={16}
                  fontWeight={700}
                  fontFamily="var(--font-mono)"
                  fill="var(--killer-sum-ink)"
                >
                  {label}
                </text>
              </g>
            );
          })}
        </g>
      )}

      {links && links.length > 0 && (
        <g>
          {links.map((link, idx) => {
            const from = anchorPoint(link.fromCell, link.fromDigit);
            const to = anchorPoint(link.toCell, link.toDigit);
            const isStrong = link.style === 'strong';
            const color = isStrong ? 'var(--accent-primary)' : 'var(--accent-gold)';

            return (
              <line
                key={idx}
                data-testid={`academy-link-${idx}`}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke={color}
                strokeWidth={isStrong ? 4 : 3.2}
                strokeDasharray={isStrong ? undefined : '8 6'}
                strokeLinecap="round"
                opacity={0.85}
              />
            );
          })}
        </g>
      )}
    </svg>
  );
}
