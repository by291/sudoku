/**
 * Bespoke miniature SVG board illustrations visually explaining each of the 5 Sudoku variants
 * at a single glance across Play rules popovers, Match Archive cards, and Personal Records rows.
 */

import type { VariantKind } from '@/lib/types';

export interface VariantArtworkProps {
  variant: VariantKind;
  /** Square rendered dimensions in pixels (defaults to `40`). */
  size?: number;
  className?: string;
}

export function VariantArtwork({ variant, size = 40, className }: VariantArtworkProps) {
  return (
    <svg
      width={size}
      height={size}
      className={className}
      style={{ display: 'block', flexShrink: 0 }}
      viewBox="0 0 96 96"
      aria-hidden="true"
    >
      <rect
        x="4"
        y="4"
        width="88"
        height="88"
        rx="10"
        fill="var(--bg-board)"
        stroke="var(--border-subtle)"
        strokeWidth="1.5"
      />

      {variant === 'Classic' && (
        <g>
          <rect
            x="34"
            y="4"
            width="28"
            height="88"
            fill="var(--accent-primary-soft)"
            opacity="0.55"
          />
          <rect
            x="4"
            y="34"
            width="88"
            height="28"
            fill="var(--accent-primary-soft)"
            opacity="0.55"
          />
          <line x1="34" y1="6" x2="34" y2="90" stroke="var(--grid-thick)" strokeWidth="1.8" />
          <line x1="62" y1="6" x2="62" y2="90" stroke="var(--grid-thick)" strokeWidth="1.8" />
          <line x1="6" y1="34" x2="90" y2="34" stroke="var(--grid-thick)" strokeWidth="1.8" />
          <line x1="6" y1="62" x2="90" y2="62" stroke="var(--grid-thick)" strokeWidth="1.8" />
          <text
            x="19"
            y="24"
            textAnchor="middle"
            fontSize="14"
            fontWeight="700"
            fill="var(--ink-primary)"
          >
            5
          </text>
          <text
            x="48"
            y="53"
            textAnchor="middle"
            fontSize="14"
            fontWeight="700"
            fill="var(--accent-primary)"
          >
            9
          </text>
          <text
            x="77"
            y="81"
            textAnchor="middle"
            fontSize="14"
            fontWeight="700"
            fill="var(--ink-primary)"
          >
            3
          </text>
        </g>
      )}

      {variant === 'Diagonal' && (
        <g>
          <rect x="6" y="6" width="28" height="28" rx="4" fill="var(--accent-gold-soft)" />
          <rect x="34" y="34" width="28" height="28" fill="var(--accent-gold-soft)" />
          <rect x="62" y="62" width="28" height="28" rx="4" fill="var(--accent-gold-soft)" />
          <rect x="62" y="6" width="28" height="28" rx="4" fill="var(--accent-gold-soft)" />
          <rect x="6" y="62" width="28" height="28" rx="4" fill="var(--accent-gold-soft)" />
          <line
            x1="12"
            y1="12"
            x2="84"
            y2="84"
            stroke="var(--accent-gold)"
            strokeWidth="2.4"
            strokeDasharray="5 4"
          />
          <line
            x1="84"
            y1="12"
            x2="12"
            y2="84"
            stroke="var(--accent-gold)"
            strokeWidth="2.4"
            strokeDasharray="5 4"
          />
          <line x1="34" y1="6" x2="34" y2="90" stroke="var(--grid-thin)" strokeWidth="1.2" />
          <line x1="62" y1="6" x2="62" y2="90" stroke="var(--grid-thin)" strokeWidth="1.2" />
          <line x1="6" y1="34" x2="90" y2="34" stroke="var(--grid-thin)" strokeWidth="1.2" />
          <line x1="6" y1="62" x2="90" y2="62" stroke="var(--grid-thin)" strokeWidth="1.2" />
        </g>
      )}

      {variant === 'Killer' && (
        <g>
          <line x1="34" y1="6" x2="34" y2="90" stroke="var(--grid-thin)" strokeWidth="1" />
          <line x1="62" y1="6" x2="62" y2="90" stroke="var(--grid-thin)" strokeWidth="1" />
          <line x1="6" y1="34" x2="90" y2="34" stroke="var(--grid-thin)" strokeWidth="1" />
          <line x1="6" y1="62" x2="90" y2="62" stroke="var(--grid-thin)" strokeWidth="1" />
          {/* L-shaped dashed cage */}
          <path
            d="M 10 10 H 56 V 30 H 30 V 58 H 10 Z"
            fill="var(--accent-jade-soft)"
            stroke="var(--killer-stroke)"
            strokeWidth="1.8"
            strokeDasharray="4 3"
          />
          <rect
            x="66"
            y="10"
            width="20"
            height="48"
            rx="4"
            fill="var(--accent-gold-soft)"
            stroke="var(--killer-stroke)"
            strokeWidth="1.8"
            strokeDasharray="4 3"
          />
          <rect
            x="38"
            y="38"
            width="48"
            height="48"
            rx="4"
            fill="none"
            stroke="var(--killer-stroke)"
            strokeWidth="1.8"
            strokeDasharray="4 3"
          />
          <text
            x="15"
            y="21"
            fontSize="9.5"
            fontWeight="700"
            fontFamily="var(--font-mono)"
            fill="var(--ink-primary)"
          >
            14
          </text>
          <text
            x="70"
            y="21"
            fontSize="9.5"
            fontWeight="700"
            fontFamily="var(--font-mono)"
            fill="var(--ink-primary)"
          >
            9
          </text>
          <text
            x="43"
            y="49"
            fontSize="9.5"
            fontWeight="700"
            fontFamily="var(--font-mono)"
            fill="var(--ink-primary)"
          >
            22
          </text>
        </g>
      )}

      {variant === 'Jigsaw' && (
        <g>
          <path d="M 6 6 H 62 V 34 H 34 V 62 H 6 Z" fill="var(--jigsaw-0)" />
          <path d="M 62 6 H 90 V 62 H 62 V 34 H 34 V 34 H 62 Z" fill="var(--jigsaw-1)" />
          <path d="M 6 62 H 34 V 34 H 62 V 62 H 90 V 90 H 6 Z" fill="var(--jigsaw-2)" />
          <path
            d="M 62 6 V 34 H 34 V 62 H 6 M 62 34 V 62 H 90 M 34 62 V 90"
            fill="none"
            stroke="var(--grid-thick)"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}

      {variant === 'AntiKnight' && (
        <g>
          <line x1="34" y1="6" x2="34" y2="90" stroke="var(--grid-thin)" strokeWidth="1" />
          <line x1="62" y1="6" x2="62" y2="90" stroke="var(--grid-thin)" strokeWidth="1" />
          <line x1="6" y1="34" x2="90" y2="34" stroke="var(--grid-thin)" strokeWidth="1" />
          <line x1="6" y1="62" x2="90" y2="62" stroke="var(--grid-thin)" strokeWidth="1" />
          <circle
            cx="48"
            cy="48"
            r="10"
            fill="var(--accent-primary-soft)"
            stroke="var(--accent-primary)"
            strokeWidth="2"
          />
          <text
            x="48"
            y="52.5"
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fill="var(--accent-primary)"
          >
            7
          </text>
          {/* Knight jump markers */}
          {[
            [22, 34],
            [34, 22],
            [62, 22],
            [74, 34],
            [22, 62],
            [34, 74],
            [62, 74],
            [74, 62],
          ].map(([cx, cy], idx) => (
            <rect
              key={idx}
              x={cx - 4}
              y={cy - 4}
              width="8"
              height="8"
              rx="2"
              transform={`rotate(45 ${cx} ${cy})`}
              fill="var(--accent-violet)"
              opacity="0.72"
            />
          ))}
        </g>
      )}
    </svg>
  );
}
