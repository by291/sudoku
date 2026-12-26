/**
 * Tier 2 — Intermediate curriculum (5 solver-verified lessons):
 * 4. Pointing Pair / Triple
 * 5. Box-Line Reduction (Claiming)
 * 6. Naked Pair
 * 7. Hidden Pair
 * 8. Naked Triple
 */

import { mapCellTone, type TechniqueLesson } from './types';

const rc = (cell: number) => `R${Math.floor(cell / 9) + 1}C${(cell % 9) + 1}`;

export const INTERMEDIATE_LESSONS: TechniqueLesson[] = [
  {
    id: 'pointing',
    order: 4,
    tier: 'intermediate',
    variant: 'Classic',
    showAllCandidates: true,
    name: '区块摒除（宫指行列）',
    englishName: 'Pointing Pair / Triple',
    coreIdea:
      '即使暂时确定不了某数具体在哪一格，只要它在某个宫里全挤在同一行（或同一列），就能顺着那条线清除宫外同线的候选数。',
    whenToUse: '基础排除走不动、开始使用候选数笔记时，这是性价比最高的第一个进阶消元技巧。',
    mnemonic: '宫里某数排一线，不用确定哪一格；顺线直扫宫外面，同行同列全剔除。',
    demoBoard: '679081050300964870008005906536849127980120560200650098000510000003490205800000000',
    steps: [
      {
        title: '第一步：观察左上角第 1 宫的候选数 4',
        explanation:
          '查看第 1 宫（R1–R3、C1–C3）。受周边数字影响，整个第 1 宫内只有 R3C1 和 R3C2 这两格还保留候选数 4。',
        highlightCells: mapCellTone([0, 1, 2, 9, 10, 11, 18, 19, 20], 'primary'),
        highlightCandidates: [
          { cell: 18, digit: 4, tone: 'strong' },
          { cell: 19, digit: 4, tone: 'strong' },
        ],
      },
      {
        title: '第二步：两格共处第 3 行，形成指向区块',
        explanation:
          '不管第 1 宫的 4 最终落在 R3C1 还是 R3C2，它都一定会占掉第 3 行的 4！这两格就像一束激光射向第 3 行宫外区域。',
        highlightCells: {
          ...mapCellTone([18, 19], 'secondary'),
          ...mapCellTone([20, 21, 22, 23, 24, 25, 26], 'primary'),
        },
        highlightCandidates: [
          { cell: 18, digit: 4, tone: 'strong' },
          { cell: 19, digit: 4, tone: 'strong' },
        ],
        links: [{ fromCell: 18, fromDigit: 4, toCell: 25, toDigit: 4, style: 'strong' }],
      },
      {
        title: '第三步：划掉第 3 行宫外的候选数 4',
        explanation: `因此第 3 行落在第 1 宫以外的 ${rc(25)} 绝不可能再填 4，果断划掉 ${rc(25)} 中的候选数 4！`,
        highlightCells: { 18: 'secondary', 19: 'secondary', 25: 'target' },
        highlightCandidates: [
          { cell: 18, digit: 4, tone: 'strong' },
          { cell: 19, digit: 4, tone: 'strong' },
          { cell: 25, digit: 4, tone: 'eliminate' },
        ],
        links: [{ fromCell: 19, fromDigit: 4, toCell: 25, toDigit: 4, style: 'strong' }],
        eliminations: [{ cell: 25, digit: 4 }],
      },
    ],
    drill: {
      board: '006957480598342007047861950809706045463509000005408009901674030602183094004295006',
      prompt:
        '第 1 宫内数字 1 仅出现在 R1C1 与 R1C2（均在第 1 行）。请点击第 1 行宫外应当被划掉的候选数 1！',
      mode: 'eliminate',
      highlightCells: { 0: 'secondary', 1: 'secondary' },
      highlightCandidates: [
        { cell: 0, digit: 1, tone: 'strong' },
        { cell: 1, digit: 1, tone: 'strong' },
      ],
      targets: [{ cell: 8, digit: 1 }],
      successExplanation:
        '完全正确！第 1 宫的 1 锁定在第 1 行前两格，因此同行的 R1C9 不再可能为 1，直接剔除。',
    },
  },
  {
    id: 'claiming',
    order: 5,
    tier: 'intermediate',
    variant: 'Classic',
    showAllCandidates: true,
    name: '区块摒除（行列锁宫）',
    englishName: 'Box-Line Reduction / Claiming',
    coreIdea:
      '与上一课刚好互为逆向：当某一行（或列）里某数字的全部候选位置都落在同一个宫内时，就能清除该宫里其它行的同数字候选。',
    whenToUse: '逐行或逐列扫描候选数时，留意某数字是否“全部蜷缩在单个 3×3 宫内”。',
    mnemonic: '整行某数聚一宫，宫里必被它占坑；该宫别行别再留，多余候选一扫空。',
    demoBoard: '679081050300964870008005906536849127980120560200650098000510000003490205800000000',
    steps: [
      {
        title: '第一步：检查第 1 行中数字 4 的全部去处',
        explanation:
          '横看整个第 1 行（R1C1–R1C9），可以填入数字 4 的空格只有 R1C7 和 R1C9 这两处。',
        highlightCells: mapCellTone([0, 1, 2, 3, 4, 5, 6, 7, 8], 'primary'),
        highlightCandidates: [
          { cell: 6, digit: 4, tone: 'strong' },
          { cell: 8, digit: 4, tone: 'strong' },
        ],
      },
      {
        title: '第二步：两格全部落在右上角第 3 宫',
        explanation:
          '因为第 1 行必须有且仅有一个 4，而它的全部落点都在第 3 宫内，所以第 3 宫的 4 已被第 1 行“承包”了！',
        highlightCells: {
          ...mapCellTone([6, 7, 8, 15, 16, 17, 24, 25, 26], 'primary'),
          6: 'secondary',
          8: 'secondary',
        },
        highlightCandidates: [
          { cell: 6, digit: 4, tone: 'strong' },
          { cell: 8, digit: 4, tone: 'strong' },
        ],
        links: [{ fromCell: 6, fromDigit: 4, toCell: 8, toDigit: 4, style: 'strong' }],
      },
      {
        title: '第三步：清除第 3 宫其它行的候选数 4',
        explanation: `既然第 3 宫的 4 肯定在第 1 行，那么第 3 宫第 3 行的 ${rc(25)} 就绝不能再留候选数 4，直接划掉！`,
        highlightCells: { 6: 'secondary', 8: 'secondary', 25: 'target' },
        highlightCandidates: [
          { cell: 6, digit: 4, tone: 'strong' },
          { cell: 8, digit: 4, tone: 'strong' },
          { cell: 25, digit: 4, tone: 'eliminate' },
        ],
        eliminations: [{ cell: 25, digit: 4 }],
      },
    ],
    drill: {
      board: '006957480598342007047861950809706045463509000005408009901674030602183094004295006',
      prompt:
        '第 2 行中数字 1 的全部候选格（R2C7、R2C8）都落在第 3 宫内。请点击第 3 宫其它行中应当被划掉的候选数 1！',
      mode: 'eliminate',
      highlightCells: { 15: 'secondary', 16: 'secondary' },
      highlightCandidates: [
        { cell: 15, digit: 1, tone: 'strong' },
        { cell: 16, digit: 1, tone: 'strong' },
      ],
      targets: [{ cell: 8, digit: 1 }],
      successExplanation:
        '答对了！第 2 行把第 3 宫的 1 锁定在 R2C7/R2C8，因此同宫第 1 行的 R1C9 必须划掉 1。',
    },
  },
  {
    id: 'naked-pair',
    order: 6,
    tier: 'intermediate',
    variant: 'Classic',
    showAllCandidates: true,
    name: '显性数对',
    englishName: 'Naked Pair',
    coreIdea:
      '同一行、列或宫中，如果恰有两个空格都只剩完全相同的两个候选数 {A, B}，那么 A 和 B 就被这两格锁死，同区域其它格都不能再出现 A 或 B。',
    whenToUse: '记完候选数后，优先扫视每一行、每一列、每一宫里“只有 2 个候选数的双值格”。',
    mnemonic: '两格同怀两数对，彼此互补不相让；同行同列同宫里，别格见它全划光。',
    demoBoard: '679081050300964870008005906536849127980120560200650098000510000003490205800000000',
    steps: [
      {
        title: '第一步：审视第 6 列（C6）的双值格',
        explanation: '沿着第 6 列（R1C6–R9C6）向下扫视，注意 R5C6 和 R6C6 这两格的候选数。',
        highlightCells: mapCellTone([5, 14, 23, 32, 41, 50, 59, 68, 77], 'primary'),
      },
      {
        title: '第二步：发现 {3, 7} 显性数对',
        explanation:
          'R5C6 只剩候选数 {3, 7}，R6C6 也只剩完全相同的 {3, 7}！无论谁填 3 谁填 7，数字 3 和 7 都已彻底被这两格瓜分。',
        highlightCells: {
          ...mapCellTone([5, 14, 23, 32, 59, 68, 77], 'primary'),
          41: 'secondary',
          50: 'secondary',
        },
        highlightCandidates: [
          { cell: 41, digit: 3, tone: 'strong' },
          { cell: 41, digit: 7, tone: 'strong' },
          { cell: 50, digit: 3, tone: 'strong' },
          { cell: 50, digit: 7, tone: 'strong' },
        ],
        links: [{ fromCell: 41, toCell: 50, style: 'strong' }],
      },
      {
        title: '第三步：清除第 6 列其它格中的 3 与 7',
        explanation:
          '因此第 6 列其余空格（R7C6、R8C6、R9C6）里的候选数 3 和 7 全部不合法，一口气划掉 5 个多余候选数！',
        highlightCells: {
          41: 'secondary',
          50: 'secondary',
          59: 'target',
          68: 'target',
          77: 'target',
        },
        highlightCandidates: [
          { cell: 41, digit: 3, tone: 'strong' },
          { cell: 41, digit: 7, tone: 'strong' },
          { cell: 50, digit: 3, tone: 'strong' },
          { cell: 50, digit: 7, tone: 'strong' },
          { cell: 59, digit: 3, tone: 'eliminate' },
          { cell: 59, digit: 7, tone: 'eliminate' },
          { cell: 68, digit: 7, tone: 'eliminate' },
          { cell: 77, digit: 3, tone: 'eliminate' },
          { cell: 77, digit: 7, tone: 'eliminate' },
        ],
        eliminations: [
          { cell: 59, digit: 3 },
          { cell: 59, digit: 7 },
          { cell: 68, digit: 7 },
          { cell: 77, digit: 3 },
          { cell: 77, digit: 7 },
        ],
      },
    ],
    drill: {
      board: '468739152053006987709008634071000896905860371806000005000600500600300010500081760',
      prompt:
        '第 6 行的 R6C7 与 R6C8 构成显性数对 {2, 4}。请点击同行的任意一个应被划掉的候选数 2 或 4！',
      mode: 'eliminate',
      highlightCells: { 51: 'secondary', 52: 'secondary' },
      highlightCandidates: [
        { cell: 51, digit: 2, tone: 'strong' },
        { cell: 51, digit: 4, tone: 'strong' },
        { cell: 52, digit: 2, tone: 'strong' },
        { cell: 52, digit: 4, tone: 'strong' },
      ],
      targets: [
        { cell: 46, digit: 2 },
        { cell: 46, digit: 4 },
        { cell: 48, digit: 2 },
        { cell: 48, digit: 4 },
        { cell: 49, digit: 2 },
        { cell: 49, digit: 4 },
        { cell: 50, digit: 2 },
        { cell: 50, digit: 4 },
      ],
      successExplanation:
        '干得漂亮！R6C7 与 R6C8 锁死了第 6 行的 2 和 4，同行其它 4 个空格里的 2、4 都可以一并清理掉。',
    },
  },
  {
    id: 'hidden-pair',
    order: 7,
    tier: 'intermediate',
    variant: 'Classic',
    showAllCandidates: true,
    name: '隐性数对',
    englishName: 'Hidden Pair',
    coreIdea:
      '在同一行、列或宫中，如果两个数字 {A, B} 各自都只出现在完全相同的两格里（即使这两格还夹杂其它候选数），那这两格里的其余杂数全都要删掉。',
    whenToUse:
      '盘面候选数还很密、肉眼看不到双值格时，按数字逐一统计出现位置，常能挖出“藏在杂数里的数对”。',
    mnemonic: '两数同栖两格中，其余杂数皆是空；外头不删删里头，一眼瘦身变双值。',
    demoBoard: '679081050300964870008005906536849127980120560200650098000510000003490205800000000',
    steps: [
      {
        title: '第一步：按数字检查第 7 列（C7）',
        explanation:
          '观察第 7 列（R1C7–R9C7）。目前这一列的空格里候选数不少，我们按数字逐个点名看看 6 和 7 能放在哪几格。',
        highlightCells: mapCellTone([6, 15, 24, 33, 42, 51, 60, 69, 78], 'primary'),
      },
      {
        title: '第二步：发现 6 和 7 只共同出现在 R7C7 与 R9C7',
        explanation:
          '第 7 列中，数字 6 只能放进 R7C7 或 R9C7；数字 7 也只能放进 R7C7 或 R9C7！两个数字抢占了这两格，容不下任何第三者。',
        highlightCells: {
          ...mapCellTone([6, 15, 24, 33, 42, 51, 69], 'primary'),
          60: 'secondary',
          78: 'secondary',
        },
        highlightCandidates: [
          { cell: 60, digit: 6, tone: 'strong' },
          { cell: 60, digit: 7, tone: 'strong' },
          { cell: 78, digit: 6, tone: 'strong' },
          { cell: 78, digit: 7, tone: 'strong' },
        ],
        links: [{ fromCell: 60, toCell: 78, style: 'strong' }],
      },
      {
        title: '第三步：清除这两格内除 {6, 7} 外的全部杂数',
        explanation:
          '把 R7C7 和 R9C7 中混杂的候选数 3、4 全部划掉，这两格立刻变干净为 {6, 7}，后续极易引发连锁突破！',
        highlightCells: { 60: 'target', 78: 'target' },
        highlightCandidates: [
          { cell: 60, digit: 6, tone: 'strong' },
          { cell: 60, digit: 7, tone: 'strong' },
          { cell: 78, digit: 6, tone: 'strong' },
          { cell: 78, digit: 7, tone: 'strong' },
          { cell: 60, digit: 3, tone: 'eliminate' },
          { cell: 60, digit: 4, tone: 'eliminate' },
          { cell: 78, digit: 3, tone: 'eliminate' },
          { cell: 78, digit: 4, tone: 'eliminate' },
        ],
        eliminations: [
          { cell: 60, digit: 3 },
          { cell: 60, digit: 4 },
          { cell: 78, digit: 3 },
          { cell: 78, digit: 4 },
        ],
      },
    ],
    drill: {
      board: '468739152053006987709008634071000896905860371806000005000600500600300010500081760',
      prompt:
        '第 6 行中，数字 1 和 9 只共同出现在 R6C4 与 R6C5 两格。请点击这两格中任意一个必须删掉的“杂数”候选！',
      mode: 'eliminate',
      highlightCells: { 48: 'secondary', 49: 'secondary' },
      highlightCandidates: [
        { cell: 48, digit: 1, tone: 'strong' },
        { cell: 48, digit: 9, tone: 'strong' },
        { cell: 49, digit: 1, tone: 'strong' },
        { cell: 49, digit: 9, tone: 'strong' },
      ],
      targets: [
        { cell: 48, digit: 2 },
        { cell: 48, digit: 4 },
        { cell: 49, digit: 2 },
        { cell: 49, digit: 4 },
        { cell: 49, digit: 7 },
      ],
      successExplanation:
        '准确！隐性数对 {1, 9} 独占了 R6C4 与 R6C5，它们格内其余的 2、4、7 都无法存活。',
    },
  },
  {
    id: 'naked-triple',
    order: 8,
    tier: 'intermediate',
    variant: 'Classic',
    showAllCandidates: true,
    name: '显性三数组',
    englishName: 'Naked Triple',
    coreIdea:
      '同一行、列或宫内，若有 3 个空格的候选数并集恰好只有 3 个数字 {A, B, C}（不必每格都齐全 3 个！如 {A,B}、{B,C}、{A,C} 也算），则同区域其余格都能删去 A、B、C。',
    whenToUse: '数对找完依然僵持时，把注意力放宽到“3 格合起来只含 3 种数字”的组合。',
    mnemonic: '三格合并只三数，不必每格都凑齐；三数锁定这三格，余格见它全清除。',
    demoBoard: '009070100020061030081530400208015004500020001100380725010203006040008013000100009',
    steps: [
      {
        title: '第一步：观察第 1 行（R1）的候选数分布',
        explanation: '扫视第 1 行所有空格，重点留意候选数很少的 R1C4、R1C6 和 R1C9 这三格。',
        highlightCells: mapCellTone([0, 1, 2, 3, 4, 5, 6, 7, 8], 'primary'),
      },
      {
        title: '第二步：三格并集恰好锁定 {2, 4, 8}',
        explanation:
          'R1C4 仅含 {4, 8}，R1C6 仅含 {2, 4}，R1C9 仅含 {2, 8}！虽然每格只有 2 个数，但三格合起来总共只涉及 {2, 4, 8} 这 3 个数字，构成完美的显性三数组。',
        highlightCells: {
          ...mapCellTone([0, 1, 2, 4, 6, 7], 'primary'),
          3: 'secondary',
          5: 'secondary',
          8: 'secondary',
        },
        highlightCandidates: [
          { cell: 3, digit: 4, tone: 'strong' },
          { cell: 3, digit: 8, tone: 'strong' },
          { cell: 5, digit: 2, tone: 'strong' },
          { cell: 5, digit: 4, tone: 'strong' },
          { cell: 8, digit: 2, tone: 'strong' },
          { cell: 8, digit: 8, tone: 'strong' },
        ],
        links: [
          { fromCell: 3, toCell: 5, style: 'strong' },
          { fromCell: 5, toCell: 8, style: 'strong' },
        ],
      },
      {
        title: '第三步：清除第 1 行其它格中的 2、4、8',
        explanation:
          '既然 2、4、8 必被这三格瓜分，第 1 行其余格里的 R1C1(4) 和 R1C8(8) 立即失效，果断划除！',
        highlightCells: {
          3: 'secondary',
          5: 'secondary',
          8: 'secondary',
          0: 'target',
          7: 'target',
        },
        highlightCandidates: [
          { cell: 3, digit: 4, tone: 'strong' },
          { cell: 3, digit: 8, tone: 'strong' },
          { cell: 5, digit: 2, tone: 'strong' },
          { cell: 5, digit: 4, tone: 'strong' },
          { cell: 8, digit: 2, tone: 'strong' },
          { cell: 8, digit: 8, tone: 'strong' },
          { cell: 0, digit: 4, tone: 'eliminate' },
          { cell: 7, digit: 8, tone: 'eliminate' },
        ],
        eliminations: [
          { cell: 0, digit: 4 },
          { cell: 7, digit: 8 },
        ],
      },
    ],
    drill: {
      board: '200900080000268030500001240803600020602400800901820070700090062006082307320006018',
      prompt:
        '第 2 列的 R4C2、R5C2、R6C2 三格合起来只包含 {4, 5, 7}。请点击第 2 列其余格中任意一个应删掉的 4、5 或 7！',
      mode: 'eliminate',
      highlightCells: { 28: 'secondary', 37: 'secondary', 46: 'secondary' },
      targets: [
        { cell: 1, digit: 4 },
        { cell: 1, digit: 7 },
        { cell: 10, digit: 4 },
        { cell: 10, digit: 7 },
        { cell: 19, digit: 7 },
        { cell: 55, digit: 4 },
        { cell: 55, digit: 5 },
        { cell: 64, digit: 4 },
        { cell: 64, digit: 5 },
      ],
      successExplanation:
        '敏锐！三格锁住 {4, 5, 7} 后，同列上下其余 5 个空格里的 4、5、7 全部都能一网打尽。',
    },
  },
];
