/**
 * Detailed 9×9 SVG board illustration tailored to each of the 5 Sudoku variants.
 *
 * Used on the dedicated Mode Selector page (`ModesView`) so players immediately recognize
 * each variant's geometry (3×3 boxes, X-diagonals, Killer dashed cages, Jigsaw regions,
 * and Anti-Knight jump peers) without reading paragraphs of rules.
 */

import type { VariantKind } from '@/shared/types/sudoku';

interface VariantBoardPreviewProps {
  variant: VariantKind;
}

const SAMPLE_GIVENS: readonly number[] = [
  5, 3, 4, 0, 7, 0, 0, 0, 0, 6, 0, 2, 1, 9, 5, 0, 0, 0, 0, 9, 8, 0, 0, 0, 0, 6, 0, 8, 0, 0, 0, 6, 0,
  0, 0, 3, 4, 0, 0, 8, 5, 3, 0, 0, 1, 7, 0, 0, 0, 2, 0, 0, 0, 6, 0, 6, 1, 0, 0, 0, 2, 8, 0, 0, 0, 0,
  4, 1, 9, 0, 0, 5, 0, 0, 0, 0, 8, 0, 0, 7, 9,
];

const JIGSAW_MAP: readonly number[] = [
  0, 0, 0, 0, 1, 1, 1, 2, 2, 0, 0, 3, 0, 1, 1, 2, 2, 2, 0, 3, 3, 0, 1, 1, 1, 2, 2, 3, 3, 3, 4, 4, 1,
  5, 2, 2, 3, 3, 4, 4, 4, 5, 5, 5, 6, 7, 3, 4, 4, 5, 5, 5, 6, 6, 7, 7, 4, 4, 8, 5, 5, 6, 6, 7, 7, 7,
  8, 8, 8, 6, 6, 6, 7, 7, 7, 8, 8, 8, 8, 8, 6,
];

const KILLER_CAGES: ReadonlyArray<{ sum: number; cells: ReadonlyArray<[number, number]> }> = [
  {
    sum: 14,
    cells: [
      [0, 0],
      [0, 1],
      [1, 0],
    ],
  },
  {
    sum: 9,
    cells: [
      [0, 2],
      [0, 3],
    ],
  },
  {
    sum: 17,
    cells: [
      [0, 4],
      [0, 5],
      [1, 5],
    ],
  },
  {
    sum: 13,
    cells: [
      [0, 6],
      [0, 7],
    ],
  },
  {
    sum: 11,
    cells: [
      [0, 8],
      [1, 8],
    ],
  },
  {
    sum: 16,
    cells: [
      [1, 1],
      [1, 2],
      [2, 1],
    ],
  },
  {
    sum: 12,
    cells: [
      [1, 3],
      [1, 4],
    ],
  },
  {
    sum: 20,
    cells: [
      [1, 6],
      [1, 7],
      [2, 7],
    ],
  },
  {
    sum: 22,
    cells: [
      [2, 2],
      [2, 3],
      [2, 4],
    ],
  },
  {
    sum: 18,
    cells: [
      [3, 1],
      [3, 2],
      [4, 1],
    ],
  },
  {
    sum: 19,
    cells: [
      [3, 4],
      [3, 5],
      [4, 4],
    ],
  },
  {
    sum: 21,
    cells: [
      [4, 5],
      [4, 6],
      [5, 6],
    ],
  },
  {
    sum: 16,
    cells: [
      [5, 3],
      [5, 4],
      [6, 3],
    ],
  },
  {
    sum: 23,
    cells: [
      [6, 4],
      [7, 4],
      [7, 5],
    ],
  },
  {
    sum: 15,
    cells: [
      [7, 6],
      [7, 7],
    ],
  },
];

const KNIGHT_JUMPS: ReadonlyArray<[number, number]> = [
  [2, 3],
  [2, 5],
  [3, 2],
  [3, 6],
  [5, 2],
  [5, 6],
  [6, 3],
  [6, 5],
];

export function VariantBoardPreview({ variant }: VariantBoardPreviewProps) {
  const cell = 32;
  const pad = 4;
  const total = cell * 9 + pad * 2;

  return (
    <svg className="variant-board-preview" viewBox={`0 0 ${total} ${total}`} aria-hidden="true">
      <rect x={pad} y={pad} width={cell * 9} height={cell * 9} rx={6} fill="var(--bg-board)" />

      {/* Variant-specific background fills */}
      {variant === 'Classic' && (
        <g opacity={0.5}>
          <rect
            x={pad + 4 * cell}
            y={pad}
            width={cell}
            height={cell * 9}
            fill="var(--accent-primary-soft)"
          />
          <rect
            x={pad}
            y={pad + 4 * cell}
            width={cell * 9}
            height={cell}
            fill="var(--accent-primary-soft)"
          />
        </g>
      )}

      {variant === 'Diagonal' && (
        <g>
          {Array.from({ length: 9 }, (_, i) => (
            <g key={i}>
              <rect
                x={pad + i * cell}
                y={pad + i * cell}
                width={cell}
                height={cell}
                fill="var(--accent-gold-soft)"
              />
              {i !== 4 && (
                <rect
                  x={pad + (8 - i) * cell}
                  y={pad + i * cell}
                  width={cell}
                  height={cell}
                  fill="var(--accent-gold-soft)"
                />
              )}
            </g>
          ))}
          <line
            x1={pad + 8}
            y1={pad + 8}
            x2={pad + cell * 9 - 8}
            y2={pad + cell * 9 - 8}
            stroke="var(--accent-gold)"
            strokeWidth={1.6}
            strokeDasharray="5 5"
          />
          <line
            x1={pad + cell * 9 - 8}
            y1={pad + 8}
            x2={pad + 8}
            y2={pad + cell * 9 - 8}
            stroke="var(--accent-gold)"
            strokeWidth={1.6}
            strokeDasharray="5 5"
          />
        </g>
      )}

      {variant === 'Jigsaw' && (
        <g>
          {JIGSAW_MAP.map((reg, idx) => {
            const r = Math.floor(idx / 9);
            const c = idx % 9;
            return (
              <rect
                key={idx}
                x={pad + c * cell}
                y={pad + r * cell}
                width={cell}
                height={cell}
                fill={`var(--jigsaw-${reg})`}
              />
            );
          })}
        </g>
      )}

      {variant === 'AntiKnight' && (
        <g>
          <rect
            x={pad + 4 * cell}
            y={pad + 4 * cell}
            width={cell}
            height={cell}
            fill="var(--accent-primary-soft)"
          />
          {KNIGHT_JUMPS.map(([jr, jc], idx) => (
            <g key={idx}>
              <rect
                x={pad + jc * cell}
                y={pad + jr * cell}
                width={cell}
                height={cell}
                fill="var(--accent-violet-soft)"
              />
              <circle
                cx={pad + jc * cell + cell / 2}
                cy={pad + jr * cell + cell / 2}
                r={4.2}
                fill="var(--accent-violet)"
                opacity={0.68}
              />
            </g>
          ))}
        </g>
      )}

      {/* Thin 9×9 grid lines */}
      {Array.from({ length: 8 }, (_, i) => {
        const pos = pad + (i + 1) * cell;
        return (
          <g key={i}>
            <line
              x1={pos}
              y1={pad}
              x2={pos}
              y2={pad + cell * 9}
              stroke="var(--grid-thin)"
              strokeWidth={1}
            />
            <line
              x1={pad}
              y1={pos}
              x2={pad + cell * 9}
              y2={pos}
              stroke="var(--grid-thin)"
              strokeWidth={1}
            />
          </g>
        );
      })}

      {/* Thick region boundaries */}
      {variant === 'Jigsaw' ? (
        <g>
          {JIGSAW_MAP.map((reg, idx) => {
            const r = Math.floor(idx / 9);
            const c = idx % 9;
            const x = pad + c * cell;
            const y = pad + r * cell;
            return (
              <g key={idx}>
                {c < 8 && JIGSAW_MAP[r * 9 + c + 1] !== reg && (
                  <line
                    x1={x + cell}
                    y1={y}
                    x2={x + cell}
                    y2={y + cell}
                    stroke="var(--grid-thick)"
                    strokeWidth={2.1}
                    strokeLinecap="round"
                  />
                )}
                {r < 8 && JIGSAW_MAP[(r + 1) * 9 + c] !== reg && (
                  <line
                    x1={x}
                    y1={y + cell}
                    x2={x + cell}
                    y2={y + cell}
                    stroke="var(--grid-thick)"
                    strokeWidth={2.1}
                    strokeLinecap="round"
                  />
                )}
              </g>
            );
          })}
        </g>
      ) : (
        <g>
          {[3, 6].map((i) => {
            const pos = pad + i * cell;
            return (
              <g key={i}>
                <line
                  x1={pos}
                  y1={pad}
                  x2={pos}
                  y2={pad + cell * 9}
                  stroke="var(--grid-thick)"
                  strokeWidth={1.9}
                />
                <line
                  x1={pad}
                  y1={pos}
                  x2={pad + cell * 9}
                  y2={pos}
                  stroke="var(--grid-thick)"
                  strokeWidth={1.9}
                />
              </g>
            );
          })}
        </g>
      )}

      {/* Killer dashed cages + sum labels, or sample givens */}
      {variant === 'Killer' ? (
        <g>
          {KILLER_CAGES.map((cage, ci) => {
            const inset = 3.2;
            const set = new Set(cage.cells.map(([r, c]) => `${r},${c}`));
            const [sr, sc] = cage.cells[0];
            return (
              <g key={ci}>
                {cage.cells.map(([r, c], cellIdx) => {
                  const x = pad + c * cell;
                  const y = pad + r * cell;
                  return (
                    <g key={cellIdx}>
                      {!set.has(`${r - 1},${c}`) && (
                        <line
                          x1={x + inset}
                          y1={y + inset}
                          x2={x + cell - inset}
                          y2={y + inset}
                          stroke="var(--killer-stroke)"
                          strokeWidth={1.15}
                          strokeDasharray="3 2.5"
                        />
                      )}
                      {!set.has(`${r + 1},${c}`) && (
                        <line
                          x1={x + inset}
                          y1={y + cell - inset}
                          x2={x + cell - inset}
                          y2={y + cell - inset}
                          stroke="var(--killer-stroke)"
                          strokeWidth={1.15}
                          strokeDasharray="3 2.5"
                        />
                      )}
                      {!set.has(`${r},${c - 1}`) && (
                        <line
                          x1={x + inset}
                          y1={y + inset}
                          x2={x + inset}
                          y2={y + cell - inset}
                          stroke="var(--killer-stroke)"
                          strokeWidth={1.15}
                          strokeDasharray="3 2.5"
                        />
                      )}
                      {!set.has(`${r},${c + 1}`) && (
                        <line
                          x1={x + cell - inset}
                          y1={y + inset}
                          x2={x + cell - inset}
                          y2={y + cell - inset}
                          stroke="var(--killer-stroke)"
                          strokeWidth={1.15}
                          strokeDasharray="3 2.5"
                        />
                      )}
                    </g>
                  );
                })}
                <text
                  x={pad + sc * cell + 5}
                  y={pad + sr * cell + 12}
                  fontSize={9}
                  fontWeight={700}
                  fontFamily="var(--font-mono)"
                  fill="var(--killer-sum-ink)"
                >
                  {cage.sum}
                </text>
              </g>
            );
          })}
        </g>
      ) : (
        <g>
          {SAMPLE_GIVENS.map((v, idx) => {
            const r = Math.floor(idx / 9);
            const c = idx % 9;
            if (v === 0 || (variant === 'AntiKnight' && r === 4 && c === 4)) {
              return null;
            }
            return (
              <text
                key={idx}
                x={pad + c * cell + cell / 2}
                y={pad + r * cell + cell / 2 + 5}
                textAnchor="middle"
                fontSize={13.5}
                fontWeight={700}
                fill="var(--ink-primary)"
              >
                {v}
              </text>
            );
          })}
          {variant === 'AntiKnight' && (
            <text
              x={pad + 4 * cell + cell / 2}
              y={pad + 4 * cell + cell / 2 + 5}
              textAnchor="middle"
              fontSize={15}
              fontWeight={800}
              fill="var(--accent-primary)"
            >
              7
            </text>
          )}
        </g>
      )}

      {/* Outer crisp board frame */}
      <rect
        x={pad}
        y={pad}
        width={cell * 9}
        height={cell * 9}
        rx={6}
        fill="none"
        stroke="var(--grid-thick)"
        strokeWidth={2.2}
      />
    </svg>
  );
}
