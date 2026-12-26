/**
 * Tier 4 — Master curriculum (2 solver-verified lessons):
 * 13. Skyscraper (Single-Digit Strong/Weak Chain)
 * 14. XY-Chain (Bivalue Strong/Weak Chain)
 */

import type { TechniqueLesson } from './types';

export const MASTER_LESSONS: TechniqueLesson[] = [
  {
    id: 'skyscraper',
    order: 13,
    tier: 'master',
    variant: 'Classic',
    showAllCandidates: true,
    name: '摩天楼（单数链）',
    englishName: 'Skyscraper',
    coreIdea:
      '像“歪掉一边的 X-Wing”：某数字在两行都只有 2 个落点，其中一端对齐在同一列（底座），另一端错开（两座楼顶）。底座互斥导致两座楼顶至少有一座为真，共视格全删！',
    whenToUse:
      '找 X-Wing 差一点对齐时不要放弃！只要一端对齐、另一端错开，马上检查两座楼顶的共同可见格。',
    mnemonic: '两行双点一端齐，底座相克必有一；楼顶至少一为真，共视目标全消除。',
    demoBoard: '679081050300964870008005906536849127980120560200650098000510000003490205800000000',
    steps: [
      {
        title: '第一步：找到数字 7 的两条双点行（强链）',
        explanation:
          '查看数字 7：第 5 行只在 R5C3 与 R5C6；第 8 行只在 R8C1 与 R8C6。两条行内各自构成“非此即彼”的强链。',
        highlightCells: { 38: 'focus', 41: 'secondary', 63: 'focus', 68: 'secondary' },
        highlightCandidates: [
          { cell: 38, digit: 7, tone: 'focus' },
          { cell: 41, digit: 7, tone: 'strong' },
          { cell: 63, digit: 7, tone: 'focus' },
          { cell: 68, digit: 7, tone: 'strong' },
        ],
        links: [
          { fromCell: 38, fromDigit: 7, toCell: 41, toDigit: 7, style: 'strong' },
          { fromCell: 63, fromDigit: 7, toCell: 68, toDigit: 7, style: 'strong' },
        ],
      },
      {
        title: '第二步：底座 R5C6 与 R8C6 同列互斥（弱链）',
        explanation:
          '右侧两个底座 R5C6 和 R8C6 同在第 6 列，不可能同时为 7！因此至少有一个底座不是 7——这就强迫它所在行的另一端（楼顶 R5C3 或 R8C1）必须填 7！',
        highlightCells: { 38: 'focus', 41: 'secondary', 63: 'focus', 68: 'secondary' },
        highlightCandidates: [
          { cell: 38, digit: 7, tone: 'focus' },
          { cell: 41, digit: 7, tone: 'strong' },
          { cell: 63, digit: 7, tone: 'focus' },
          { cell: 68, digit: 7, tone: 'strong' },
        ],
        links: [
          { fromCell: 38, fromDigit: 7, toCell: 41, toDigit: 7, style: 'strong' },
          { fromCell: 41, fromDigit: 7, toCell: 68, toDigit: 7, style: 'weak' },
          { fromCell: 68, fromDigit: 7, toCell: 63, toDigit: 7, style: 'strong' },
        ],
      },
      {
        title: '第三步：清除两座楼顶共同可见格的 7',
        explanation:
          '既然楼顶 R5C3 和 R8C1 之间至少有一个是 7，那么同时看见它俩的 R7C3 和 R9C3（与 R5C3 同列、与 R8C1 同处第 7 宫）绝不能为 7，直接划除！',
        highlightCells: {
          38: 'focus',
          41: 'secondary',
          63: 'focus',
          68: 'secondary',
          56: 'target',
          74: 'target',
        },
        highlightCandidates: [
          { cell: 38, digit: 7, tone: 'focus' },
          { cell: 63, digit: 7, tone: 'focus' },
          { cell: 56, digit: 7, tone: 'eliminate' },
          { cell: 74, digit: 7, tone: 'eliminate' },
        ],
        links: [
          { fromCell: 38, fromDigit: 7, toCell: 41, toDigit: 7, style: 'strong' },
          { fromCell: 41, fromDigit: 7, toCell: 68, toDigit: 7, style: 'weak' },
          { fromCell: 68, fromDigit: 7, toCell: 63, toDigit: 7, style: 'strong' },
        ],
        eliminations: [
          { cell: 56, digit: 7 },
          { cell: 74, digit: 7 },
        ],
      },
    ],
    drill: {
      board: '902081643300006201061203507197300865020060139603910472538600914246139758719800326',
      prompt:
        '数字 5 在第 1 行(R1C2-R1C4)与第 6 行(R6C2-R6C6)以第 2 列为底座组成摩天楼，两座楼顶为 R1C4 与 R6C6。请点出共同可见格中应删掉的候选数 5！',
      mode: 'eliminate',
      highlightCells: { 1: 'secondary', 46: 'secondary', 3: 'focus', 50: 'focus' },
      highlightCandidates: [
        { cell: 3, digit: 5, tone: 'focus' },
        { cell: 50, digit: 5, tone: 'focus' },
      ],
      links: [
        { fromCell: 3, fromDigit: 5, toCell: 1, toDigit: 5, style: 'strong' },
        { fromCell: 1, fromDigit: 5, toCell: 46, toDigit: 5, style: 'weak' },
        { fromCell: 46, fromDigit: 5, toCell: 50, toDigit: 5, style: 'strong' },
      ],
      targets: [{ cell: 39, digit: 5 }],
      successExplanation:
        '大师级洞察！R5C4 与 R1C4 同列、与 R6C6 同处第 5 宫，同时看见两座楼顶，因此 R5C4 的 5 被精准清除！',
    },
  },
  {
    id: 'xy-chain',
    order: 14,
    tier: 'master',
    variant: 'Classic',
    showAllCandidates: true,
    name: 'XY-Chain（双值链）',
    englishName: 'XY-Chain',
    coreIdea:
      'XY-Wing 的任意长度推广：把一串首尾相连的双值格串成多米诺骨牌，只要链条起点与终点都以同一个数字 Z 结尾，那么起终点至少有一个是 Z，共视格全删 Z！',
    whenToUse: '专家局深水区、双值格星罗棋布时，挑一个双值格按“非此即彼”推演多米诺链。',
    mnemonic: '双值格串骨牌链，头尾同数遥相望；若头不是推尾是，共视目标必删光。',
    demoBoard: '009070100020061030081530400208015004500020001100380725010203006040008013000100009',
    steps: [
      {
        title: '第一步：找到由 4 个双值格组成的多米诺链',
        explanation:
          '依次观察 4 个双值格：起点 R1C6={4,2} → R1C9={2,8} → R2C9={8,7} → 终点 R2C1={7,4}。相邻两格都能互相看见，并且共享传递数字。',
        highlightCells: { 5: 'focus', 8: 'secondary', 17: 'secondary', 9: 'focus' },
        highlightCandidates: [
          { cell: 5, digit: 4, tone: 'strong' },
          { cell: 5, digit: 2, tone: 'focus' },
          { cell: 8, digit: 2, tone: 'focus' },
          { cell: 8, digit: 8, tone: 'focus' },
          { cell: 17, digit: 8, tone: 'focus' },
          { cell: 17, digit: 7, tone: 'focus' },
          { cell: 9, digit: 7, tone: 'focus' },
          { cell: 9, digit: 4, tone: 'strong' },
        ],
        links: [
          { fromCell: 5, fromDigit: 2, toCell: 8, toDigit: 2, style: 'weak' },
          { fromCell: 8, fromDigit: 8, toCell: 17, toDigit: 8, style: 'weak' },
          { fromCell: 17, fromDigit: 7, toCell: 9, toDigit: 7, style: 'weak' },
        ],
      },
      {
        title: '第二步：推演多米诺连锁反应',
        explanation:
          '假设起点 R1C6 不是 4，那它必为 2 → 迫使 R1C9 = 8 → 迫使 R2C9 = 7 → 最终迫使终点 R2C1 = 4！反过来也一样，因此起点 R1C6 与终点 R2C1 至少有一个必为 4！',
        highlightCells: { 5: 'focus', 8: 'secondary', 17: 'secondary', 9: 'focus' },
        highlightCandidates: [
          { cell: 5, digit: 4, tone: 'strong' },
          { cell: 9, digit: 4, tone: 'strong' },
        ],
        links: [
          { fromCell: 5, toCell: 8, style: 'strong' },
          { fromCell: 8, toCell: 17, style: 'strong' },
          { fromCell: 17, toCell: 9, style: 'strong' },
        ],
      },
      {
        title: '第三步：清除起终点共同可见格中的 4',
        explanation:
          'R1C1 与 R2C4 同时能够看见起点 R1C6 和终点 R2C1（分别通过第 1/2 行与第 1/2 宫），因此它们里面的候选数 4 全部无效，一举斩除！',
        highlightCells: {
          5: 'focus',
          8: 'secondary',
          17: 'secondary',
          9: 'focus',
          0: 'target',
          12: 'target',
        },
        highlightCandidates: [
          { cell: 5, digit: 4, tone: 'strong' },
          { cell: 9, digit: 4, tone: 'strong' },
          { cell: 0, digit: 4, tone: 'eliminate' },
          { cell: 12, digit: 4, tone: 'eliminate' },
        ],
        links: [
          { fromCell: 5, toCell: 8, style: 'strong' },
          { fromCell: 8, toCell: 17, style: 'strong' },
          { fromCell: 17, toCell: 9, style: 'strong' },
        ],
        eliminations: [
          { cell: 0, digit: 4 },
          { cell: 12, digit: 4 },
        ],
      },
    ],
    drill: {
      board: '902081643300006201061203507197300865020060139603910472538600914246139758719800326',
      prompt:
        '双值链 R5C3={4,5} → R6C2={5,8} → R6C6={8,5} → R9C6={5,4} 首尾同指数字 4！请点出同时能看见 R5C3 与 R9C6 的格里应当删除的候选数 4！',
      mode: 'eliminate',
      highlightCells: { 38: 'focus', 46: 'secondary', 50: 'secondary', 77: 'focus' },
      highlightCandidates: [
        { cell: 38, digit: 4, tone: 'strong' },
        { cell: 77, digit: 4, tone: 'strong' },
      ],
      links: [
        { fromCell: 38, toCell: 46, style: 'strong' },
        { fromCell: 46, toCell: 50, style: 'strong' },
        { fromCell: 50, toCell: 77, style: 'strong' },
      ],
      targets: [{ cell: 41, digit: 4 }],
      successExplanation:
        '登峰造极！R5C6 同时与 R5C3 同行、与 R9C6 同列，直接命中双值链的共同打击点，候选数 4 被完美清除！',
    },
  },
];
