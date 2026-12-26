/**
 * Tier 1 — Beginner curriculum (3 solver-verified lessons):
 * 1. Hidden Single in Box
 * 2. Hidden Single in Row / Col
 * 3. Naked Single
 */

import { mapCellTone, type TechniqueLesson } from './types';

const rc = (cell: number) => `R${Math.floor(cell / 9) + 1}C${(cell % 9) + 1}`;

export const BEGINNER_LESSONS: TechniqueLesson[] = [
  {
    id: 'hidden-single-box',
    order: 1,
    tier: 'beginner',
    variant: 'Classic',
    showAllCandidates: false,
    name: '宫内排除法',
    englishName: 'Hidden Single in Box',
    coreIdea:
      '盯住一个数字，利用周边行列已出现的同数字把某个 3×3 宫里 8 个位置全部划掉，剩下的唯一空格必填该数。',
    whenToUse: '开局最先使用！从盘面上出现次数最多的数字（如已出现 4–6 次的数字）逐一扫宫。',
    mnemonic: '先挑高频数，横竖拉射线，宫内留一格，直接落下去。',
    demoBoard: '021000000409000005506008400060510209200090600010000053173080000805600092600100387',
    steps: [
      {
        title: '第一步：锁定观察目标（第 2 宫与数字 1）',
        explanation:
          '先把目光聚焦在上方中间的第 2 宫（R1–R3、C4–C6）。这一宫还没有填入数字 1，我们看看其它行列里的 1 能把哪些格排除掉。',
        highlightCells: mapCellTone([3, 4, 5, 12, 13, 14, 21, 22, 23], 'primary'),
      },
      {
        title: '第二步：行列射线交叉排除',
        explanation:
          'R1C3 的 1 封锁了第 1 行；R4C5 的 1 封锁了第 5 列；R9C4 的 1 封锁了第 4 列。再加上 R3C6 已有数字 8，第 2 宫里几乎所有空格都不能填 1。',
        highlightCells: {
          ...mapCellTone([3, 4, 5, 12, 13, 14, 21, 22, 23], 'primary'),
          2: 'secondary',
          31: 'secondary',
          75: 'secondary',
        },
        links: [
          { fromCell: 2, toCell: 5, style: 'weak' },
          { fromCell: 31, toCell: 4, style: 'weak' },
          { fromCell: 75, toCell: 3, style: 'weak' },
        ],
      },
      {
        title: '第三步：宫内唯一落点确定',
        explanation: `整个第 2 宫只剩下 ${rc(14)} 这一个合法位置可以放 1！无需关心这格还能填哪些候选数，直接确定 ${rc(14)} = 1。`,
        highlightCells: {
          ...mapCellTone([3, 4, 5, 12, 13, 21, 22, 23], 'primary'),
          14: 'target',
        },
        highlightCandidates: [{ cell: 14, digit: 1, tone: 'answer' }],
        placement: { cell: 14, digit: 1 },
      },
    ],
    drill: {
      board: '000510270040030008007002050008090407100053096000070031020064700854700010000100940',
      prompt:
        '观察上方中间的第 2 宫（R1–R3、C4–C6），结合周边已有的数字 7，找出第 2 宫里数字 7 的唯一落点并点击它！',
      mode: 'place',
      highlightCells: mapCellTone([3, 4, 5, 12, 13, 14, 21, 22, 23], 'primary'),
      targets: [{ cell: 14, digit: 7 }],
      successExplanation: `答对了！R1C8、R3C3、R6C5 和 R8C4 的 7 联手封锁了第 2 宫其它所有空格，因此 ${rc(14)} 必为 7。`,
    },
  },
  {
    id: 'hidden-single-line',
    order: 2,
    tier: 'beginner',
    variant: 'Classic',
    showAllCandidates: false,
    name: '行列排除法',
    englishName: 'Hidden Single in Row / Col',
    coreIdea:
      '不只盯着宫看——有时某个数字在宫内还有多个空位，但在某一行或某一列中却只剩唯一一格能放下它。',
    whenToUse: '宫内排除暂时扫不出直接落子时，立刻把视角切到“已填数字较多的行与列”。',
    mnemonic: '宫里看不清，转头看行列；缺数逐个试，独苗就是它。',
    demoBoard: '021000000409000005506008400060510209200090600010000053173080000805600092600100387',
    steps: [
      {
        title: '第一步：聚焦第 3 行（R3）与缺席数字 9',
        explanation:
          '观察第 3 行（R3C1–R3C9），目前还缺数字 9。如果在第 2 宫单独看，9 仍有多个可能位置，所以我们按“整行”视角排查。',
        highlightCells: mapCellTone([18, 19, 20, 21, 22, 23, 24, 25, 26], 'primary'),
      },
      {
        title: '第二步：用同宫与同列已有的 9 逐格排除',
        explanation:
          'R2C3 的 9 排除了第 1 宫的 R3C2；R5C5 的 9 排除了第 5 列的 R3C5；R4C9 和 R8C8 的 9 排除了第 8、9 列的 R3C8 与 R3C9。',
        highlightCells: {
          ...mapCellTone([18, 19, 20, 21, 22, 23, 24, 25, 26], 'primary'),
          11: 'secondary',
          40: 'secondary',
          35: 'secondary',
          70: 'secondary',
        },
        links: [
          { fromCell: 40, toCell: 22, style: 'weak' },
          { fromCell: 70, toCell: 25, style: 'weak' },
          { fromCell: 35, toCell: 26, style: 'weak' },
        ],
      },
      {
        title: '第三步：第 3 行唯一落点确定',
        explanation: `排查完整个第 3 行，数字 9 只剩下 ${rc(21)} 这一格可以落脚，因此直接确定 ${rc(21)} = 9！`,
        highlightCells: {
          ...mapCellTone([18, 19, 20, 22, 23, 24, 25, 26], 'primary'),
          21: 'target',
        },
        highlightCandidates: [{ cell: 21, digit: 9, tone: 'answer' }],
        placement: { cell: 21, digit: 9 },
      },
    ],
    drill: {
      board: '000510270040030008007002050008090407100053096000070031020064700854700010000100940',
      prompt:
        '观察第 1 行（R1C1–R1C9），利用同列和同宫已有的数字 4，找出第 1 行里数字 4 的唯一落点并点击！',
      mode: 'place',
      highlightCells: mapCellTone([0, 1, 2, 3, 4, 5, 6, 7, 8], 'primary'),
      targets: [{ cell: 8, digit: 4 }],
      successExplanation: `精准命中！R2C2 封锁了第 1 宫，R7C6 封锁了第 6 列，因此第 1 行只有 ${rc(8)} 能放 4。`,
    },
  },
  {
    id: 'naked-single',
    order: 3,
    tier: 'beginner',
    variant: 'Classic',
    showAllCandidates: false,
    name: '唯一余数法',
    englishName: 'Naked Single',
    coreIdea:
      '反过来盯住某一个空格：数一数它所在的行、列、宫一共出现过哪 8 个数字，剩下的那 1 个数字别无选择。',
    whenToUse: '当某一格的行、列、宫三方数字都很密集，或者排除法卡壳时，定点盘点“密集交叉格”。',
    mnemonic: '盯紧一格数一到九，行、列、宫里看个够；八数俱全只缺一，非它莫属不用愁。',
    demoBoard: '021000000409000005506008400060510209200090600010000053173080000805600092600100387',
    steps: [
      {
        title: '第一步：锁定高密度交叉格 R3C2',
        explanation:
          '看位于第 3 行、第 2 列、第 1 宫交汇处的 R3C2。它周围的已知数字非常丰富，很适合做一次“1 到 9 点名”。',
        highlightCells: { 19: 'target' },
      },
      {
        title: '第二步：汇总同行、同列、同宫已出现的 8 个数字',
        explanation:
          '第 1 宫已有 {1, 2, 4, 5, 6, 9}；第 2 列补充了 {7}（R7C2）；第 3 行补充了 {8}（R3C6）。合起来已经占掉了 1, 2, 4, 5, 6, 7, 8, 9 共 8 个数字！',
        highlightCells: {
          ...mapCellTone([0, 1, 2, 9, 10, 11, 18, 20], 'primary'),
          55: 'secondary',
          23: 'secondary',
          19: 'target',
        },
      },
      {
        title: '第三步：仅剩唯一候选数 3',
        explanation:
          '1 到 9 中唯独数字 3 没有出现在 R3C2 的同行、同列或同宫里，因此 R3C2 的唯一余数必为 3！',
        highlightCells: { 19: 'target' },
        highlightCandidates: [{ cell: 19, digit: 3, tone: 'answer' }],
        placement: { cell: 19, digit: 3 },
      },
    ],
    drill: {
      board: '000510270040030008007002050008090407100053096000070031020064700854700010000100940',
      prompt:
        '盘点高亮格 R5C3（第 5 行第 3 列）所在行、列、宫已经出现的所有数字，点出它唯一剩下的候选数！',
      mode: 'place',
      highlightCells: { 38: 'target' },
      targets: [{ cell: 38, digit: 2 }],
      successExplanation:
        '漂亮！R5C3 所在行已有 {1,3,5,6,9}，所在列补上 {4,7,8}，1–9 凑齐了 8 个数，唯一余数就是 2！',
    },
  },
];
