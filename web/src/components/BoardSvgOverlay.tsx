/**
 * 棋盘 SVG 精准叠加层（viewBox="0 0 900 900"，每格 100×100 坐标系）。
 *
 * 负责绘制 DOM 边框难以完美表达的图形元素：
 * 1. 对角线数独（Diagonal）的两条虚线主对角轴；
 * 2. 杀手数独（Killer）的内缩虚线多边形笼框与带底色遮罩的左上角和值角标；
 * 3. 锯齿数独（Jigsaw）沿异区接缝绘制的粗实线边界；
 * 4. 技巧学院（Academy）的强链（实线）、弱链（虚线）推理连线与高亮框。
 */

import type { Cage, VariantKind } from '../engine/types';
import type { ChainLink } from './SudokuBoard';

interface BoardSvgOverlayProps {
  variant: VariantKind;
  regions?: number[] | null;
  cages?: Cage[];
  links?: ChainLink[];
}

/** 计算单个杀手笼子的内缩虚线路径（支持任意连通多边形：直条、L、T、Z、2×2 等）。 */
function buildKillerCagePath(cells: number[]): string {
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

    // 外边界线段：若垂直相邻格也在笼内，则端点延伸到格边界实现无缝衔接。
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

    // 凹角连接补段：当两条正交邻边都在笼内、但对角邻格不在笼内时，用微小 L 形折角封闭缺口。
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

/** 计算锯齿数独不同 `region_id` 之间的所有粗边界线段。 */
function buildJigsawBorderPath(regions: number[]): string {
  const segs: string[] = [];

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const rid = regions[r * 9 + c];
      // 右邻接缝
      if (c < 8 && regions[r * 9 + (c + 1)] !== rid) {
        const x = (c + 1) * 100;
        segs.push(`M ${x} ${r * 100} L ${x} ${(r + 1) * 100}`);
      }
      // 下邻接缝
      if (r < 8 && regions[(r + 1) * 9 + c] !== rid) {
        const y = (r + 1) * 100;
        segs.push(`M ${c * 100} ${y} L ${(c + 1) * 100} ${y}`);
      }
    }
  }

  return segs.join(' ');
}

/** 计算单元格或其中某个候选数子格的中心 SVG 坐标，用于绘制技巧学院强/弱链。 */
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
    <svg
      className="board-svg-overlay"
      viewBox="0 0 900 900"
      aria-hidden="true"
    >
      {/* 1. 对角线数独：主/副两条细虚线轴 */}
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

      {/* 2. 锯齿数独：异区粗实线边框 */}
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

      {/* 3. 杀手数独：内缩虚线笼框 + 左上角带底色遮罩的和值角标 */}
      {variant === 'Killer' && cages && cages.length > 0 && (
        <g>
          {cages.map((cage, idx) => {
            const topLeftCell = Math.min(...cage.cells);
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

      {/* 4. 技巧学院推理连线（强链实线、弱链虚线） */}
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
