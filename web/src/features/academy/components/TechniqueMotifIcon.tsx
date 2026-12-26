/**
 * Compact geometric motif icons representing each Sudoku solving technique family
 * on Academy Hub curriculum cards.
 */

interface TechniqueMotifIconProps {
  lessonId: string;
}

export function TechniqueMotifIcon({ lessonId }: TechniqueMotifIconProps) {
  return (
    <svg className="lesson-motif-svg" viewBox="0 0 52 52" width={44} height={44} aria-hidden="true">
      <rect
        x={3}
        y={3}
        width={46}
        height={46}
        rx={7}
        fill="var(--bg-board)"
        stroke="var(--border-subtle)"
        strokeWidth={1.3}
      />

      {lessonId === 'hidden-single-box' && (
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
      )}

      {lessonId === 'hidden-single-line' && (
        <g>
          <rect x={4} y={19} width={44} height={14} fill="var(--accent-primary-soft)" />
          <circle cx={38} cy={26} r={5} fill="var(--accent-jade)" />
        </g>
      )}

      {lessonId === 'naked-single' && (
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
      )}

      {(lessonId === 'pointing' || lessonId === 'claiming') && (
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
          <circle
            cx={40}
            cy={26}
            r={4}
            fill="none"
            stroke="var(--accent-crimson)"
            strokeWidth={1.8}
          />
        </g>
      )}

      {(lessonId === 'naked-pair' || lessonId === 'hidden-pair' || lessonId === 'naked-triple') && (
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
      )}

      {(lessonId === 'x-wing' || lessonId === 'swordfish') && (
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
      )}

      {lessonId === 'xy-wing' && (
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
      )}

      {lessonId === 'unique-rectangle' && (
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
      )}

      {(lessonId === 'skyscraper' || lessonId === 'xy-chain') && (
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
      )}

      {lessonId === 'diagonal-hidden-single' && (
        <g>
          <line
            x1={9}
            y1={9}
            x2={43}
            y2={43}
            stroke="var(--accent-gold)"
            strokeWidth={2}
            strokeDasharray="3 2.5"
          />
          <line
            x1={43}
            y1={9}
            x2={9}
            y2={43}
            stroke="var(--accent-gold)"
            strokeWidth={1.6}
            strokeDasharray="3 2.5"
            opacity={0.55}
          />
          <circle cx={26} cy={26} r={5.5} fill="var(--accent-jade)" />
        </g>
      )}

      {lessonId === 'diagonal-locked' && (
        <g>
          <rect
            x={19}
            y={19}
            width={14}
            height={14}
            rx={2}
            fill="var(--accent-gold-soft)"
            stroke="var(--accent-gold)"
            strokeWidth={1.5}
          />
          <line
            x1={9}
            y1={9}
            x2={43}
            y2={43}
            stroke="var(--accent-gold)"
            strokeWidth={2}
            strokeDasharray="3 2.5"
          />
          <circle cx={22} cy={22} r={2.8} fill="var(--accent-gold)" />
          <circle cx={30} cy={30} r={2.8} fill="var(--accent-gold)" />
          <circle
            cx={30}
            cy={22}
            r={2.8}
            fill="none"
            stroke="var(--accent-crimson)"
            strokeWidth={1.6}
          />
        </g>
      )}

      {lessonId === 'killer-cage-combos' && (
        <g>
          <rect
            x={10}
            y={16}
            width={32}
            height={20}
            rx={4}
            fill="var(--accent-jade-soft)"
            stroke="var(--killer-stroke)"
            strokeWidth={1.6}
            strokeDasharray="3 2"
          />
          <text
            x={26}
            y={30}
            textAnchor="middle"
            fontSize={12}
            fontWeight={700}
            fontFamily="var(--font-mono)"
            fill="var(--ink-primary)"
          >
            17
          </text>
        </g>
      )}

      {lessonId === 'killer-rule-of-45' && (
        <g>
          <rect
            x={7}
            y={15}
            width={27}
            height={22}
            rx={3.5}
            fill="var(--accent-primary-soft)"
            stroke="var(--killer-stroke)"
            strokeWidth={1.5}
            strokeDasharray="3 2"
          />
          <rect
            x={36}
            y={19}
            width={9}
            height={14}
            rx={2}
            fill="var(--accent-jade-soft)"
            stroke="var(--accent-jade)"
            strokeWidth={1.6}
          />
          <text
            x={20.5}
            y={29.5}
            textAnchor="middle"
            fontSize={10.5}
            fontWeight={700}
            fontFamily="var(--font-mono)"
            fill="var(--ink-primary)"
          >
            45
          </text>
        </g>
      )}

      {lessonId === 'killer-virtual-cage' && (
        <g>
          <rect
            x={8}
            y={10}
            width={36}
            height={13}
            rx={3}
            fill="var(--accent-primary-soft)"
            stroke="var(--killer-stroke)"
            strokeWidth={1.4}
            strokeDasharray="3 2"
          />
          <rect
            x={12}
            y={29}
            width={11}
            height={11}
            rx={2.5}
            fill="var(--accent-gold-soft)"
            stroke="var(--accent-gold)"
            strokeWidth={1.5}
          />
          <rect
            x={29}
            y={29}
            width={11}
            height={11}
            rx={2.5}
            fill="var(--accent-gold-soft)"
            stroke="var(--accent-gold)"
            strokeWidth={1.5}
          />
          <line
            x1={23}
            y1={34.5}
            x2={29}
            y2={34.5}
            stroke="var(--accent-gold)"
            strokeWidth={1.6}
            strokeDasharray="2 2"
          />
        </g>
      )}

      {lessonId === 'jigsaw-locked' && (
        <g>
          <path
            d="M 10 12 H 30 V 26 H 42 V 40 H 22 V 26 H 10 Z"
            fill="var(--jigsaw-1)"
            stroke="var(--grid-thick)"
            strokeWidth={1.8}
            strokeLinejoin="round"
          />
          <circle cx={16} cy={19} r={3} fill="var(--accent-gold)" />
          <circle cx={24} cy={19} r={3} fill="var(--accent-gold)" />
          <circle
            cx={38}
            cy={19}
            r={3}
            fill="none"
            stroke="var(--accent-crimson)"
            strokeWidth={1.6}
          />
        </g>
      )}

      {lessonId === 'jigsaw-law-of-leftovers' && (
        <g>
          <rect x={8} y={10} width={36} height={14} rx={3} fill="var(--jigsaw-2)" />
          <rect
            x={12}
            y={13}
            width={8}
            height={8}
            rx={2}
            fill="var(--accent-gold-soft)"
            stroke="var(--accent-gold)"
            strokeWidth={1.6}
          />
          <rect
            x={32}
            y={31}
            width={8}
            height={8}
            rx={2}
            fill="var(--accent-jade-soft)"
            stroke="var(--accent-jade)"
            strokeWidth={1.6}
          />
          <line x1={20} y1={20} x2={32} y2={32} stroke="var(--accent-primary)" strokeWidth={1.8} />
        </g>
      )}

      {lessonId === 'antiknight-exclusion' && (
        <g>
          <circle cx={15} cy={35} r={4} fill="var(--accent-primary)" />
          <circle cx={23} cy={35} r={4} fill="var(--accent-primary)" />
          <polyline
            points="15,35 15,21 29,21"
            fill="none"
            stroke="var(--accent-violet)"
            strokeWidth={1.6}
            strokeDasharray="2.5 2"
          />
          <polyline
            points="23,35 23,15 35,15"
            fill="none"
            stroke="var(--accent-violet)"
            strokeWidth={1.6}
            strokeDasharray="2.5 2"
          />
          <circle
            cx={34}
            cy={18}
            r={4.2}
            fill="none"
            stroke="var(--accent-crimson)"
            strokeWidth={1.8}
          />
        </g>
      )}

      {lessonId === 'antiknight-xy-wing' && (
        <g>
          <line x1={14} y1={16} x2={36} y2={16} stroke="var(--accent-violet)" strokeWidth={1.8} />
          <line x1={14} y1={16} x2={24} y2={36} stroke="var(--accent-violet)" strokeWidth={1.8} />
          <circle cx={14} cy={16} r={4.2} fill="var(--accent-gold)" />
          <circle cx={36} cy={16} r={3.8} fill="var(--accent-violet)" />
          <circle cx={24} cy={36} r={3.8} fill="var(--accent-violet)" />
          <circle
            cx={39}
            cy={34}
            r={3.8}
            fill="none"
            stroke="var(--accent-crimson)"
            strokeWidth={1.8}
          />
        </g>
      )}
    </svg>
  );
}
