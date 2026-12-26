/**
 * Tier 3 — Advanced curriculum (4 solver-verified lessons):
 * 9. X-Wing
 * 10. XY-Wing (non-collinear bent wings)
 * 11. Swordfish
 * 12. Unique Rectangle Type 1
 */

import { mapCellTone, type TechniqueLesson } from './types';

export const ADVANCED_LESSONS: TechniqueLesson[] = [
  {
    id: 'x-wing',
    order: 9,
    tier: 'advanced',
    variant: 'Classic',
    showAllCandidates: true,
    name: 'X-Wing（矩形排除）',
    englishName: 'X-Wing',
    coreIdea:
      '某个数字在两行里都恰好只有 2 个落点，且恰好对齐在相同的两列上，形成矩形四角——那这两列的该数字已被这两行占满，两列其余行全可删除。',
    whenToUse: '高难局中逐个高亮单个数字，专门寻找“某行只剩 2 处候选”的成对强链行（或列）。',
    mnemonic: '两行各仅两落点，对齐两列成矩形；对角互锁占两列，纵列余格全消清。',
    demoBoard: '679081050300964870008005906536849127980120560200650098000510000003490205800000000',
    steps: [
      {
        title: '第一步：高亮数字 7，寻找只剩 2 个落点的行',
        explanation:
          '查看第 5 行（R5）和第 6 行（R6）中数字 7 的全部可能位置：第 5 行只能在 C3/C6，第 6 行也只能在 C3/C6！',
        highlightCells: {
          ...mapCellTone([36, 37, 38, 39, 40, 41, 42, 43, 44], 'primary'),
          ...mapCellTone([45, 46, 47, 48, 49, 50, 51, 52, 53], 'primary'),
        },
        highlightCandidates: [
          { cell: 38, digit: 7, tone: 'strong' },
          { cell: 41, digit: 7, tone: 'strong' },
          { cell: 47, digit: 7, tone: 'strong' },
          { cell: 50, digit: 7, tone: 'strong' },
        ],
      },
      {
        title: '第二步：四角互锁形成 X 形对角关系',
        explanation:
          '第 5、6 行都必须各放一个 7：要么是左上 R5C3 + 右下 R6C6，要么是右上 R5C6 + 左下 R6C3。无论哪种方案，第 3 列和第 6 列的 7 都已经被这两行用掉了！',
        highlightCells: { 38: 'secondary', 41: 'secondary', 47: 'secondary', 50: 'secondary' },
        highlightCandidates: [
          { cell: 38, digit: 7, tone: 'strong' },
          { cell: 41, digit: 7, tone: 'strong' },
          { cell: 47, digit: 7, tone: 'strong' },
          { cell: 50, digit: 7, tone: 'strong' },
        ],
        links: [
          { fromCell: 38, fromDigit: 7, toCell: 41, toDigit: 7, style: 'strong' },
          { fromCell: 47, fromDigit: 7, toCell: 50, toDigit: 7, style: 'strong' },
          { fromCell: 38, fromDigit: 7, toCell: 50, toDigit: 7, style: 'weak' },
          { fromCell: 41, fromDigit: 7, toCell: 47, toDigit: 7, style: 'weak' },
        ],
      },
      {
        title: '第三步：清除第 3 列与第 6 列其余行的 7',
        explanation:
          '因此第 3 列（R7C3、R9C3）和第 6 列（R7C6、R8C6、R9C6）里多余的候选数 7 全部可以划除！',
        highlightCells: {
          38: 'secondary',
          41: 'secondary',
          47: 'secondary',
          50: 'secondary',
          56: 'target',
          59: 'target',
          68: 'target',
          74: 'target',
          77: 'target',
        },
        highlightCandidates: [
          { cell: 38, digit: 7, tone: 'strong' },
          { cell: 41, digit: 7, tone: 'strong' },
          { cell: 47, digit: 7, tone: 'strong' },
          { cell: 50, digit: 7, tone: 'strong' },
          { cell: 56, digit: 7, tone: 'eliminate' },
          { cell: 59, digit: 7, tone: 'eliminate' },
          { cell: 68, digit: 7, tone: 'eliminate' },
          { cell: 74, digit: 7, tone: 'eliminate' },
          { cell: 77, digit: 7, tone: 'eliminate' },
        ],
        eliminations: [
          { cell: 56, digit: 7 },
          { cell: 59, digit: 7 },
          { cell: 68, digit: 7 },
          { cell: 74, digit: 7 },
          { cell: 77, digit: 7 },
        ],
      },
    ],
    drill: {
      board: '006957480598342007047861950809706045463509000005408009901674030602183094004295006',
      prompt:
        '数字 1 在第 2 行与第 9 行构成 X-Wing（四角 R2C7、R2C8、R9C7、R9C8）。请点击第 7 或第 8 列其余行中任意一个应删除的候选数 1！',
      mode: 'eliminate',
      highlightCells: { 15: 'secondary', 16: 'secondary', 78: 'secondary', 79: 'secondary' },
      highlightCandidates: [
        { cell: 15, digit: 1, tone: 'strong' },
        { cell: 16, digit: 1, tone: 'strong' },
        { cell: 78, digit: 1, tone: 'strong' },
        { cell: 79, digit: 1, tone: 'strong' },
      ],
      links: [
        { fromCell: 15, fromDigit: 1, toCell: 16, toDigit: 1, style: 'strong' },
        { fromCell: 78, fromDigit: 1, toCell: 79, toDigit: 1, style: 'strong' },
      ],
      targets: [
        { cell: 33, digit: 1 },
        { cell: 42, digit: 1 },
        { cell: 43, digit: 1 },
        { cell: 51, digit: 1 },
        { cell: 52, digit: 1 },
      ],
      successExplanation:
        '太棒了！X-Wing 把第 7、8 列的数字 1 牢牢锁死在第 2 行和第 9 行，中间几行里的 1 全部可以清除。',
    },
  },
  {
    id: 'xy-wing',
    order: 10,
    tier: 'advanced',
    variant: 'Classic',
    showAllCandidates: true,
    name: 'XY-Wing（翼型排除）',
    englishName: 'XY-Wing / Y-Wing',
    coreIdea:
      '找一个双值枢轴格 {X, Y} 和它能看到的两个双值翼格 {X, Z}、{Y, Z}：不管枢轴选 X 还是 Y，两翼里必有一格变成 Z，所以同时看见两翼的格子绝不能填 Z。',
    whenToUse: '盘面双值格很多、但单个数字的 X-Wing 找不到时，XY-Wing 是最快打开缺口的多数字神器。',
    mnemonic: '一枢带两翼，三数两两配；无论枢选谁，双翼必出 Z，共视格删 Z。',
    demoBoard: '000080040000109008500000200030800602000207000200090014850000000020000100347916825',
    steps: [
      {
        title: '第一步：锁定枢轴格 R6C6 = {3, 5}',
        explanation:
          '先看居中位置的双值格 R6C6，它只能填 3 或 5。我们把它当作整个推理的“枢轴（Pivot）”。',
        highlightCells: { 50: 'focus' },
        highlightCandidates: [
          { cell: 50, digit: 3, tone: 'focus' },
          { cell: 50, digit: 5, tone: 'focus' },
        ],
      },
      {
        title: '第二步：寻找共享数字 4 的两翼',
        explanation:
          '顺着 R6C6 所在的第 6 列找到翼格 R3C6 = {3, 4}；顺着它所在的第 5 宫找到翼格 R4C5 = {5, 4}。三格合用 {3, 4, 5}，且两翼共同指向数字 Z = 4！',
        highlightCells: { 50: 'focus', 23: 'secondary', 31: 'secondary' },
        highlightCandidates: [
          { cell: 50, digit: 3, tone: 'focus' },
          { cell: 50, digit: 5, tone: 'focus' },
          { cell: 23, digit: 3, tone: 'focus' },
          { cell: 23, digit: 4, tone: 'strong' },
          { cell: 31, digit: 5, tone: 'focus' },
          { cell: 31, digit: 4, tone: 'strong' },
        ],
        links: [
          { fromCell: 50, fromDigit: 3, toCell: 23, toDigit: 3, style: 'weak' },
          { fromCell: 50, fromDigit: 5, toCell: 31, toDigit: 5, style: 'weak' },
        ],
      },
      {
        title: '第三步：分情况验证——两翼必有一格为 4',
        explanation:
          '若 R6C6 = 3，则同列翼格 R3C6 必为 4；若 R6C6 = 5，则同宫翼格 R4C5 必为 4。无论哪种情况，R3C6 和 R4C5 之间至少有一个是 4！',
        highlightCells: { 50: 'focus', 23: 'secondary', 31: 'secondary' },
        highlightCandidates: [
          { cell: 23, digit: 4, tone: 'strong' },
          { cell: 31, digit: 4, tone: 'strong' },
        ],
        links: [
          { fromCell: 50, toCell: 23, style: 'strong' },
          { fromCell: 50, toCell: 31, style: 'strong' },
        ],
      },
      {
        title: '第四步：删除两翼共同可见格中的 4',
        explanation:
          'R2C5、R3C5 和 R4C6 同时能看见 R3C6 与 R4C5 两翼，因此这三格绝不可能为 4，全部划掉！',
        highlightCells: {
          50: 'focus',
          23: 'secondary',
          31: 'secondary',
          13: 'target',
          22: 'target',
          32: 'target',
        },
        highlightCandidates: [
          { cell: 23, digit: 4, tone: 'strong' },
          { cell: 31, digit: 4, tone: 'strong' },
          { cell: 13, digit: 4, tone: 'eliminate' },
          { cell: 22, digit: 4, tone: 'eliminate' },
          { cell: 32, digit: 4, tone: 'eliminate' },
        ],
        links: [
          { fromCell: 50, toCell: 23, style: 'strong' },
          { fromCell: 50, toCell: 31, style: 'strong' },
        ],
        eliminations: [
          { cell: 13, digit: 4 },
          { cell: 22, digit: 4 },
          { cell: 32, digit: 4 },
        ],
      },
    ],
    drill: {
      board: '840003070000800000070060000060002509000040360090530702000004200523900010006000000',
      prompt:
        '枢轴 R6C8={4,8} 带着翼格 R6C1={1,4} 与 R5C9={1,8}（共同数字 Z=1）。请点击同时能看见两翼的某个格里的候选数 1 将其删掉！',
      mode: 'eliminate',
      highlightCells: { 52: 'focus', 45: 'secondary', 44: 'secondary' },
      highlightCandidates: [
        { cell: 52, digit: 4, tone: 'focus' },
        { cell: 52, digit: 8, tone: 'focus' },
        { cell: 45, digit: 1, tone: 'strong' },
        { cell: 44, digit: 1, tone: 'strong' },
      ],
      links: [
        { fromCell: 52, toCell: 45, style: 'strong' },
        { fromCell: 52, toCell: 44, style: 'strong' },
      ],
      targets: [
        { cell: 36, digit: 1 },
        { cell: 37, digit: 1 },
        { cell: 38, digit: 1 },
      ],
      successExplanation:
        '精准！R5C1–R5C3 既与 R5C9 同行，又与 R6C1 同处第 4 宫，因此它们同时看见两翼，候选数 1 必然被排除！',
    },
  },
  {
    id: 'swordfish',
    order: 11,
    tier: 'advanced',
    variant: 'Classic',
    showAllCandidates: true,
    name: 'Swordfish（三链列）',
    englishName: 'Swordfish',
    coreIdea:
      'X-Wing 的 3×3 升级版：某数字在 3 行里的所有候选位置，加起来总共只落在 3 列之内（每行 2–3 格即可），则这 3 列的其余行全都能删掉该数字。',
    whenToUse: '高手局中单个数字的 X-Wing 不成立，但有 3 行该数字的落点都压缩在相同的 3 列里。',
    mnemonic: '三行候选取并集，恰好落进三列里；三列已被三行占，余行该数全剔除。',
    demoBoard: '009070100020061030081530400208015004500020001100380725010203006040008013000100009',
    steps: [
      {
        title: '第一步：聚焦数字 8 在第 5、7、9 行的落点',
        explanation:
          '查看数字 8：第 5 行只能在 C7/C8；第 7 行只能在 C1/C7/C8；第 9 行也只能在 C1/C7/C8。',
        highlightCells: mapCellTone([42, 43, 54, 60, 61, 72, 78, 79], 'secondary'),
        highlightCandidates: [42, 43, 54, 60, 61, 72, 78, 79].map((cell) => ({
          cell,
          digit: 8,
          tone: 'strong' as const,
        })),
      },
      {
        title: '第二步：三行恰好只占用 C1、C7、C8 三列',
        explanation:
          '第 5、7、9 这三行一共需要放入 3 个数字 8，而它们全部被限制在第 1、7、8 这三列之内——所以这三列的 8 已经完全被这三行瓜分完毕！',
        highlightCells: mapCellTone([42, 43, 54, 60, 61, 72, 78, 79], 'secondary'),
        highlightCandidates: [42, 43, 54, 60, 61, 72, 78, 79].map((cell) => ({
          cell,
          digit: 8,
          tone: 'strong' as const,
        })),
        links: [
          { fromCell: 42, fromDigit: 8, toCell: 43, toDigit: 8, style: 'strong' },
          { fromCell: 54, fromDigit: 8, toCell: 61, toDigit: 8, style: 'strong' },
          { fromCell: 72, fromDigit: 8, toCell: 79, toDigit: 8, style: 'strong' },
        ],
      },
      {
        title: '第三步：清除 C1、C7、C8 其余行的候选数 8',
        explanation:
          '沿着第 7 列与第 8 列往上看，不属于第 5/7/9 行的 R1C8 和 R2C7 中残留的候选数 8 全部不成立，立刻划掉！',
        highlightCells: {
          ...mapCellTone([42, 43, 54, 60, 61, 72, 78, 79], 'secondary'),
          7: 'target',
          15: 'target',
        },
        highlightCandidates: [
          ...[42, 43, 54, 60, 61, 72, 78, 79].map((cell) => ({
            cell,
            digit: 8,
            tone: 'strong' as const,
          })),
          { cell: 7, digit: 8, tone: 'eliminate' },
          { cell: 15, digit: 8, tone: 'eliminate' },
        ],
        eliminations: [
          { cell: 7, digit: 8 },
          { cell: 15, digit: 8 },
        ],
      },
    ],
    drill: {
      board: '000508103108020004005040006501300009000000075280054631802009007406000008903000062',
      prompt:
        '数字 3 在第 2、3、5 行全部落在第 1、2、6 列构成 Swordfish。请找出这三列其余行中被清除的候选数 3 并点击它！',
      mode: 'eliminate',
      highlightCells: mapCellTone([10, 14, 18, 19, 23, 36, 37], 'secondary'),
      highlightCandidates: [10, 14, 18, 19, 23, 36, 37].map((cell) => ({
        cell,
        digit: 3,
        tone: 'strong' as const,
      })),
      targets: [{ cell: 68, digit: 3 }],
      successExplanation:
        '高手眼光！第 6 列除了构成三链列的第 2、3 行之外，底部 R8C6 的 3 被直接清除。',
    },
  },
  {
    id: 'unique-rectangle',
    order: 12,
    tier: 'advanced',
    variant: 'Classic',
    showAllCandidates: true,
    name: '唯一矩形（Type 1）',
    englishName: 'Unique Rectangle Type 1',
    coreIdea:
      '正规数独必有唯一解！如果横跨恰好 2 个宫的矩形四角里，有三格都是纯双值 {A, B}，第四格含 {A, B, ...}，那第四格绝不能选 A 或 B，否则四角可互换产生双解。',
    whenToUse: '盘面中出现成对相同双值格横跨两宫时，顺着对齐行列检查第四个角。',
    mnemonic: '四角跨两宫，三格纯数对；第四若选它，双解必违背，果断删数对！',
    demoBoard: '590060230020935000010820956904000080200386000001009000109752064700000000002690517',
    steps: [
      {
        title: '第一步：识别横跨第 7 宫与第 9 宫的矩形四角',
        explanation:
          '关注 R7C2、R7C7、R8C2、R8C7 这四个格子：它们构成矩形，并且严格横跨恰好 2 个宫（左下第 7 宫与右下第 9 宫）。',
        highlightCells: { 55: 'secondary', 60: 'secondary', 69: 'secondary', 64: 'target' },
        links: [
          { fromCell: 55, toCell: 60, style: 'strong' },
          { fromCell: 60, toCell: 69, style: 'strong' },
          { fromCell: 69, toCell: 64, style: 'weak' },
          { fromCell: 64, toCell: 55, style: 'weak' },
        ],
      },
      {
        title: '第二步：三格是纯双值 {3, 8}，形成“致命模式”威胁',
        explanation:
          'R7C2、R7C7 和 R8C7 三个角都只剩候选数 {3, 8}！假设第四角 R8C2 也填了 3 或 8，那么这四格的 3 与 8 就可以随意对调，导致整道题出现两个合法解，违背唯一解原则！',
        highlightCells: { 55: 'secondary', 60: 'secondary', 69: 'secondary', 64: 'target' },
        highlightCandidates: [
          { cell: 55, digit: 3, tone: 'strong' },
          { cell: 55, digit: 8, tone: 'strong' },
          { cell: 60, digit: 3, tone: 'strong' },
          { cell: 60, digit: 8, tone: 'strong' },
          { cell: 69, digit: 3, tone: 'strong' },
          { cell: 69, digit: 8, tone: 'strong' },
        ],
      },
      {
        title: '第三步：在第四角 R8C2 中果断删去 3 和 8',
        explanation:
          '为了避免产生双解，R8C2 必须选择除 {3, 8} 之外的其它候选数，因此直接划掉 R8C2 里的 3 和 8！',
        highlightCells: { 55: 'secondary', 60: 'secondary', 69: 'secondary', 64: 'target' },
        highlightCandidates: [
          { cell: 55, digit: 3, tone: 'strong' },
          { cell: 55, digit: 8, tone: 'strong' },
          { cell: 60, digit: 3, tone: 'strong' },
          { cell: 60, digit: 8, tone: 'strong' },
          { cell: 69, digit: 3, tone: 'strong' },
          { cell: 69, digit: 8, tone: 'strong' },
          { cell: 64, digit: 3, tone: 'eliminate' },
          { cell: 64, digit: 8, tone: 'eliminate' },
        ],
        eliminations: [
          { cell: 64, digit: 3 },
          { cell: 64, digit: 8 },
        ],
      },
    ],
    drill: {
      board: '016700000935100070072950060690275000583001720720008006268519347349827615157040892',
      prompt:
        'R4C3、R4C7、R6C3 三角均为纯双值 {1, 4}，与第四角 R6C7 组成跨两宫的唯一矩形。请点击 R6C7 中应当删除的 1 或 4！',
      mode: 'eliminate',
      highlightCells: { 29: 'secondary', 33: 'secondary', 47: 'secondary', 51: 'target' },
      highlightCandidates: [
        { cell: 29, digit: 1, tone: 'strong' },
        { cell: 29, digit: 4, tone: 'strong' },
        { cell: 33, digit: 1, tone: 'strong' },
        { cell: 33, digit: 4, tone: 'strong' },
        { cell: 47, digit: 1, tone: 'strong' },
        { cell: 47, digit: 4, tone: 'strong' },
      ],
      targets: [
        { cell: 51, digit: 1 },
        { cell: 51, digit: 4 },
      ],
      successExplanation:
        '漂亮！划掉 R6C7 的 1 和 4 后，避免了第 4、6 宫的致命双解矩形，局面立刻豁然开朗。',
    },
  },
];
