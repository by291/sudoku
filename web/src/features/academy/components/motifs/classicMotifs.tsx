/**
 * Geometric SVG motif renderers for the 14 classic Techniques Academy lessons.
 *
 * Shared technique families (`pointing`/`claiming`, `naked-pair`/`hidden-pair`/`naked-triple`,
 * `x-wing`/`swordfish`, `skyscraper`/`xy-chain`) reuse dedicated helper renderers while keeping
 * every `ClassicLessonId` explicitly registered for compile-time exhaustiveness.
 */

import type { ReactElement } from 'react';

export type MotifRenderer = () => ReactElement;

export type ClassicLessonId =
  | 'hidden-single-box'
  | 'hidden-single-line'
  | 'naked-single'
  | 'pointing'
  | 'claiming'
  | 'naked-pair'
  | 'hidden-pair'
  | 'naked-triple'
  | 'x-wing'
  | 'xy-wing'
  | 'swordfish'
  | 'unique-rectangle'
  | 'skyscraper'
  | 'xy-chain';

const renderLockedLineMotif: MotifRenderer = () => (
  <g>
    <line
      x1={10}
      y1={26}
      x2={42}
      y2={26}
      stroke="var(--accent-gold)"
      strokeWidth={1.8}
      strokeDasharray="3 2.5"
    />
    <circle cx={14} cy={26} r={4} fill="var(--accent-gold)" />
    <circle cx={24} cy={26} r={4} fill="var(--accent-gold)" />
    <circle cx={40} cy={26} r={4} fill="none" stroke="var(--accent-crimson)" strokeWidth={1.8} />
  </g>
);

const renderSubsetMotif: MotifRenderer = () => (
  <g>
    <rect
      x={8}
      y={17}
      width={15}
      height={18}
      rx={3}
      fill="var(--accent-primary-soft)"
      stroke="var(--accent-primary)"
      strokeWidth={1.4}
    />
    <rect
      x={29}
      y={17}
      width={15}
      height={18}
      rx={3}
      fill="var(--accent-primary-soft)"
      stroke="var(--accent-primary)"
      strokeWidth={1.4}
    />
  </g>
);

const renderFishMotif: MotifRenderer = () => (
  <g>
    <rect
      x={13}
      y={13}
      width={26}
      height={26}
      fill="var(--accent-primary-soft)"
      stroke="var(--accent-primary)"
      strokeWidth={1.6}
    />
    <circle cx={13} cy={13} r={3.5} fill="var(--accent-primary)" />
    <circle cx={39} cy={13} r={3.5} fill="var(--accent-primary)" />
    <circle cx={13} cy={39} r={3.5} fill="var(--accent-primary)" />
    <circle cx={39} cy={39} r={3.5} fill="var(--accent-primary)" />
  </g>
);

const renderChainMotif: MotifRenderer = () => (
  <g>
    <polyline
      points="11,36 21,16 32,35 41,15"
      fill="none"
      stroke="var(--accent-violet)"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx={11} cy={36} r={3.6} fill="var(--accent-gold)" />
    <circle cx={21} cy={16} r={3.2} fill="var(--accent-violet)" />
    <circle cx={32} cy={35} r={3.2} fill="var(--accent-violet)" />
    <circle cx={41} cy={15} r={3.6} fill="var(--accent-gold)" />
  </g>
);

export const CLASSIC_MOTIFS: Record<ClassicLessonId, MotifRenderer> = {
  'hidden-single-box': () => (
    <g>
      <rect x={4} y={4} width={44} height={14} fill="var(--accent-primary-soft)" />
      <rect x={4} y={34} width={44} height={14} fill="var(--accent-primary-soft)" />
      <rect
        x={19}
        y={19}
        width={14}
        height={14}
        rx={2.5}
        fill="var(--accent-jade-soft)"
        stroke="var(--accent-jade)"
        strokeWidth={1.6}
      />
    </g>
  ),

  'hidden-single-line': () => (
    <g>
      <rect x={4} y={19} width={44} height={14} fill="var(--accent-primary-soft)" />
      <circle cx={38} cy={26} r={5} fill="var(--accent-jade)" />
    </g>
  ),

  'naked-single': () => (
    <g>
      <line x1={26} y1={6} x2={26} y2={46} stroke="var(--grid-thin)" strokeWidth={1.4} />
      <line x1={6} y1={26} x2={46} y2={26} stroke="var(--grid-thin)" strokeWidth={1.4} />
      <circle
        cx={26}
        cy={26}
        r={7}
        fill="var(--accent-gold-soft)"
        stroke="var(--accent-gold)"
        strokeWidth={1.8}
      />
    </g>
  ),

  pointing: renderLockedLineMotif,
  claiming: renderLockedLineMotif,

  'naked-pair': renderSubsetMotif,
  'hidden-pair': renderSubsetMotif,
  'naked-triple': renderSubsetMotif,

  'x-wing': renderFishMotif,
  swordfish: renderFishMotif,

  'xy-wing': () => (
    <g>
      <line x1={14} y1={14} x2={38} y2={14} stroke="var(--accent-primary)" strokeWidth={1.8} />
      <line x1={14} y1={14} x2={14} y2={38} stroke="var(--accent-primary)" strokeWidth={1.8} />
      <line
        x1={38}
        y1={14}
        x2={38}
        y2={38}
        stroke="var(--accent-crimson)"
        strokeWidth={1.4}
        strokeDasharray="3 2.5"
      />
      <line
        x1={14}
        y1={38}
        x2={38}
        y2={38}
        stroke="var(--accent-crimson)"
        strokeWidth={1.4}
        strokeDasharray="3 2.5"
      />
      <circle cx={14} cy={14} r={4.5} fill="var(--accent-gold)" />
      <circle cx={38} cy={14} r={4} fill="var(--accent-primary)" />
      <circle cx={14} cy={38} r={4} fill="var(--accent-primary)" />
      <circle
        cx={38}
        cy={38}
        r={3.8}
        fill="none"
        stroke="var(--accent-crimson)"
        strokeWidth={1.8}
      />
    </g>
  ),

  'unique-rectangle': () => (
    <g>
      <rect
        x={13}
        y={13}
        width={26}
        height={26}
        fill="var(--accent-primary-soft)"
        stroke="var(--accent-primary)"
        strokeWidth={1.6}
      />
      <circle cx={13} cy={13} r={3.5} fill="var(--accent-primary)" />
      <circle cx={39} cy={13} r={3.5} fill="var(--accent-primary)" />
      <circle cx={13} cy={39} r={3.5} fill="var(--accent-primary)" />
      <circle cx={39} cy={39} r={4} fill="var(--accent-crimson)" />
    </g>
  ),

  skyscraper: renderChainMotif,
  'xy-chain': renderChainMotif,
};
