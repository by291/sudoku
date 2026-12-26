/**
 * Tier 5 — Variant Specialization curriculum (9 solver-verified lessons, orders 15–23):
 *
 * Diagonal (2):
 *  15. Diagonal Hidden Single
 *  16. Diagonal Box-Line Reduction
 * Killer (3):
 *  17. Killer Cage Combinations
 *  18. Killer Rule of 45
 *  19. Multi-Cell 45 & Virtual Cage
 * Jigsaw (2):
 *  20. Jigsaw Locked Candidates
 *  21. Law of Leftovers
 * Anti-Knight (2):
 *  22. Anti-Knight Exclusion
 *  23. Anti-Knight XY-Wing
 */

import { mapCellTone, type TechniqueLesson } from './types';
import {
  AK_EXCL_DEMO_BOARD,
  AK_EXCL_DRILL_BOARD,
  AK_XYWING_DEMO_BOARD,
  AK_XYWING_DRILL_BOARD,
  DIAG_HS_DEMO_BOARD,
  DIAG_HS_DRILL_BOARD,
  DIAG_LOCK_DEMO_BOARD,
  DIAG_LOCK_DRILL_BOARD,
  JIGSAW_LOCK_DEMO_BOARD,
  JIGSAW_LOCK_DEMO_REGIONS,
  JIGSAW_LOCK_DRILL_BOARD,
  JIGSAW_LOCK_DRILL_REGIONS,
  JIGSAW_LOF_DEMO_BOARD,
  JIGSAW_LOF_DEMO_REGIONS,
  JIGSAW_LOF_DRILL_BOARD,
  JIGSAW_LOF_DRILL_REGIONS,
  KILLER_45_DEMO_BOARD,
  KILLER_45_DEMO_CAGES,
  KILLER_45_DRILL_BOARD,
  KILLER_45_DRILL_CAGES,
  KILLER_COMBO_DEMO_BOARD,
  KILLER_COMBO_DEMO_CAGES,
  KILLER_COMBO_DRILL_BOARD,
  KILLER_COMBO_DRILL_CAGES,
  KILLER_VIRTUAL_DEMO_BOARD,
  KILLER_VIRTUAL_DEMO_CAGES,
  KILLER_VIRTUAL_DRILL_BOARD,
  KILLER_VIRTUAL_DRILL_CAGES,
} from './variantBoards';

const MAIN_DIAGONAL = [0, 10, 20, 30, 40, 50, 60, 70, 80] as const;
const ANTI_DIAGONAL = [8, 16, 24, 32, 40, 48, 56, 64, 72] as const;
const BOX_1 = [0, 1, 2, 9, 10, 11, 18, 19, 20] as const;
const BOX_2 = [3, 4, 5, 12, 13, 14, 21, 22, 23] as const;
const BOX_5 = [30, 31, 32, 39, 40, 41, 48, 49, 50] as const;
const BOX_8 = [57, 58, 59, 66, 67, 68, 75, 76, 77] as const;
const BOX_9 = [60, 61, 62, 69, 70, 71, 78, 79, 80] as const;
const COL_1 = [0, 9, 18, 27, 36, 45, 54, 63, 72] as const;
const COL_9 = [8, 17, 26, 35, 44, 53, 62, 71, 80] as const;

export const VARIANT_LESSONS: TechniqueLesson[] = [
  /* ── Diagonal Sudoku (15–16) ── */
  {
    id: 'diagonal-hidden-single',
    order: 15,
    tier: 'variant',
    variant: 'Diagonal',
    showAllCandidates: false,
    name: '对角线排除法',
    englishName: 'Diagonal Hidden Single',
    coreIdea:
      '两条主对角线本质上是第 28、29 个九格区域（且中心格 R5C5 同时属于两条对角线）。即使某个数字在行、列、宫内都还有多处落点，沿对角线排查却可能只剩唯一空格。',
    whenToUse: '玩对角线数独且常规行列宫扫描卡壳时，第一时间切到两条虚线对角线逐数排查。',
    mnemonic: '两斜线当两宫看，中心交点最关键；斜线留独苗，落子快一步。',
    demoBoard: DIAG_HS_DEMO_BOARD,
    steps: [
      {
        title: '第一步：把主对角线当成独立区域',
        explanation:
          '聚焦从左上 R1C1 到右下 R9C9 的主对角线，目前还没有填入数字 2。只看同行、同列或第 5 宫，数字 2 依然有多处候选位置。',
        highlightCells: mapCellTone(MAIN_DIAGONAL, 'primary'),
      },
      {
        title: '第二步：用行列宫已有的 2 封锁斜线空格',
        explanation:
          '结合整盘已填数字，主对角线上除了 R6C6 之外的所有空格，所在行、列或宫内均已出现数字 2，无法再填 2。',
        highlightCells: {
          ...mapCellTone(MAIN_DIAGONAL, 'primary'),
          50: 'focus',
        },
        highlightCandidates: [{ cell: 50, digit: 2, tone: 'focus' }],
      },
      {
        title: '第三步：主对角线唯一落点确定',
        explanation:
          '整条主对角线只剩下 R6C6 这唯一一格能放下数字 2，无需等待其它行列突破，直接确定 R6C6 = 2！',
        highlightCells: {
          ...mapCellTone(MAIN_DIAGONAL, 'primary'),
          50: 'target',
        },
        highlightCandidates: [{ cell: 50, digit: 2, tone: 'answer' }],
        placement: { cell: 50, digit: 2 },
      },
    ],
    drill: {
      board: DIAG_HS_DRILL_BOARD,
      prompt: '观察从右上到左下的副对角线（R1C9–R9C1），找出数字 2 在副对角线上的唯一落点并填入！',
      mode: 'place',
      highlightCells: mapCellTone(ANTI_DIAGONAL, 'primary'),
      targets: [{ cell: 64, digit: 2 }],
      successExplanation:
        '答对了！副对角线上其余空格均受行列宫内的 2 排除，只剩 R8C2 这一格可填 2。',
    },
  },
  {
    id: 'diagonal-locked',
    order: 16,
    tier: 'variant',
    variant: 'Diagonal',
    showAllCandidates: true,
    name: '对角线区块摒除',
    englishName: 'Diagonal Box-Line Reduction',
    coreIdea:
      '如果某个数字在一条对角线上只能落在同一个 3×3 宫内，那么该宫内不在这条对角线上的其余 6 格都不能填这个数字；反之，若某宫内某数字全落在对角线上，也能反删整条对角线的其余 6 格。',
    whenToUse: '对角线中局删数最常用的手段，尤其多发在同时穿过两条对角线的中心第 5 宫。',
    mnemonic: '斜线进一宫，宫外斜线空；斜线锁宫内，宫内旁格清。',
    demoBoard: DIAG_LOCK_DEMO_BOARD,
    steps: [
      {
        title: '第一步：扫描主对角线上的数字 2',
        explanation:
          '观察主对角线（R1C1–R9C9）中所有含候选数 2 的空格：你会发现整个主对角线上，数字 2 只出现在 R5C5 和 R6C6 两格。',
        highlightCells: {
          ...mapCellTone(MAIN_DIAGONAL, 'primary'),
          40: 'secondary',
          50: 'secondary',
        },
        highlightCandidates: [
          { cell: 40, digit: 2, tone: 'strong' },
          { cell: 50, digit: 2, tone: 'strong' },
        ],
      },
      {
        title: '第二步：两格全部落入中心第 5 宫',
        explanation:
          'R5C5 和 R6C6 同属中心第 5 宫！因为主对角线必须包含一个 2，这个 2 必然落在第 5 宫的这两格之一。',
        highlightCells: {
          ...mapCellTone(BOX_5, 'primary'),
          40: 'secondary',
          50: 'secondary',
        },
        highlightCandidates: [
          { cell: 40, digit: 2, tone: 'strong' },
          { cell: 50, digit: 2, tone: 'strong' },
        ],
        links: [{ fromCell: 40, fromDigit: 2, toCell: 50, toDigit: 2, style: 'strong' }],
      },
      {
        title: '第三步：删去第 5 宫非对角线格的 2',
        explanation:
          '既然第 5 宫的 2 已被主对角线锁定在 R5C5 / R6C6，第 5 宫内其余格 R5C4、R5C6、R6C5 的候选数 2 都可以直接划掉！',
        highlightCells: {
          ...mapCellTone(BOX_5, 'primary'),
          40: 'secondary',
          50: 'secondary',
          39: 'target',
          41: 'target',
          49: 'target',
        },
        highlightCandidates: [
          { cell: 40, digit: 2, tone: 'strong' },
          { cell: 50, digit: 2, tone: 'strong' },
          { cell: 39, digit: 2, tone: 'eliminate' },
          { cell: 41, digit: 2, tone: 'eliminate' },
          { cell: 49, digit: 2, tone: 'eliminate' },
        ],
        links: [{ fromCell: 40, fromDigit: 2, toCell: 50, toDigit: 2, style: 'strong' }],
        eliminations: [
          { cell: 39, digit: 2 },
          { cell: 41, digit: 2 },
          { cell: 49, digit: 2 },
        ],
      },
    ],
    drill: {
      board: DIAG_LOCK_DRILL_BOARD,
      prompt:
        '副对角线上的数字 2 已被完全锁定在中心第 5 宫的 R4C6 与 R5C5！请点击划掉第 5 宫非副对角线格（R4C5 / R5C4 / R5C6）中任意一个多余的候选数 2。',
      mode: 'eliminate',
      highlightCells: {
        ...mapCellTone(BOX_5, 'primary'),
        32: 'secondary',
        40: 'secondary',
      },
      highlightCandidates: [
        { cell: 32, digit: 2, tone: 'strong' },
        { cell: 40, digit: 2, tone: 'strong' },
      ],
      links: [{ fromCell: 32, fromDigit: 2, toCell: 40, toDigit: 2, style: 'strong' }],
      targets: [
        { cell: 31, digit: 2 },
        { cell: 39, digit: 2 },
        { cell: 41, digit: 2 },
      ],
      successExplanation:
        '精准！副对角线将 2 锁死在第 5 宫的 R4C6 和 R5C5，因此同宫其它格 R4C5、R5C4、R5C6 都不可能再填 2。',
    },
  },

  /* ── Killer Sudoku (17–19) ── */
  {
    id: 'killer-cage-combos',
    order: 17,
    tier: 'variant',
    variant: 'Killer',
    showAllCandidates: true,
    name: '杀手笼唯一组合',
    englishName: 'Killer Cage Combinations',
    coreIdea:
      '杀手笼内数字互不重复，因此极端和值只对应唯一一组数字（如 2 格：3={1,2}、4={1,3}、16={7,9}、17={8,9}；3 格：6={1,2,3}、24={7,8,9}）。一旦锁定笼内组合，不仅立刻清光笼内其它候选数，还会在同行/列/宫形成天然显性数对！',
    whenToUse: '杀手数独开局第一步！先扫遍全盘寻找 2 格 3/4/16/17 与 3 格 6/7/23/24 笼。',
    mnemonic: '三四十六十七，两格必成对；笼内清杂数，同行再横扫。',
    demoBoard: KILLER_COMBO_DEMO_BOARD,
    demoCages: KILLER_COMBO_DEMO_CAGES,
    steps: [
      {
        title: '第一步：锁定极端和值笼（2 格 = 16）',
        explanation:
          '观察第 3 列顶部的虚线笼 R1C3 + R2C3，和值为 16。由于 1–9 中任意两个不同数字相加等于 16 的组合只有 {7, 9} 一种（8+8 违反不重复规则）。',
        highlightCells: mapCellTone([2, 11], 'secondary'),
      },
      {
        title: '第二步：笼内立刻收缩为 {7, 9}',
        explanation:
          'R1C3 和 R2C3 只能填 7 或 9，因此两格内除了 7、9 以外的候选数全部作废；同时这两格正好同在第 3 列，形成了一组强力显性数对 {7, 9}！',
        highlightCells: {
          ...mapCellTone([2, 11], 'secondary'),
        },
        highlightCandidates: [
          { cell: 2, digit: 7, tone: 'strong' },
          { cell: 2, digit: 9, tone: 'strong' },
          { cell: 11, digit: 7, tone: 'strong' },
          { cell: 11, digit: 9, tone: 'strong' },
        ],
        links: [{ fromCell: 2, toCell: 11, style: 'strong' }],
      },
      {
        title: '第三步：顺着第 3 列扫除同列多余的 7 与 9',
        explanation:
          '既然第 3 列的 7 和 9 必在 R1C3 / R2C3 中产生，同列下方的 R3C3、R4C3、R5C3 里的候选数 7 和 9 都可以直接删掉！',
        highlightCells: {
          ...mapCellTone([2, 11], 'secondary'),
          20: 'target',
          29: 'target',
          38: 'target',
        },
        highlightCandidates: [
          { cell: 2, digit: 7, tone: 'strong' },
          { cell: 2, digit: 9, tone: 'strong' },
          { cell: 11, digit: 7, tone: 'strong' },
          { cell: 11, digit: 9, tone: 'strong' },
          { cell: 20, digit: 9, tone: 'eliminate' },
          { cell: 29, digit: 9, tone: 'eliminate' },
          { cell: 38, digit: 7, tone: 'eliminate' },
          { cell: 38, digit: 9, tone: 'eliminate' },
        ],
        eliminations: [
          { cell: 20, digit: 9 },
          { cell: 29, digit: 9 },
          { cell: 38, digit: 7 },
          { cell: 38, digit: 9 },
        ],
      },
    ],
    drill: {
      board: KILLER_COMBO_DRILL_BOARD,
      cages: KILLER_COMBO_DRILL_CAGES,
      prompt:
        '第 2 列底部的 2 格杀手笼 R7C2 + R8C2 和值为 16（唯一组合 {7, 9}）。请利用它在第 2 列形成的数对锁定，划掉 R1C2 或 R3C2 中的候选数 7 或 9！',
      mode: 'eliminate',
      highlightCells: mapCellTone([55, 64], 'secondary'),
      highlightCandidates: [
        { cell: 55, digit: 7, tone: 'strong' },
        { cell: 55, digit: 9, tone: 'strong' },
        { cell: 64, digit: 7, tone: 'strong' },
        { cell: 64, digit: 9, tone: 'strong' },
      ],
      links: [{ fromCell: 55, toCell: 64, style: 'strong' }],
      targets: [
        { cell: 1, digit: 7 },
        { cell: 1, digit: 9 },
        { cell: 19, digit: 7 },
        { cell: 19, digit: 9 },
      ],
      successExplanation:
        '漂亮！和值 16 的 2 格笼把 {7, 9} 牢牢锁在 R7C2 和 R8C2，同列 R1C2 与 R3C2 的 7 和 9 直接全部出局。',
    },
  },
  {
    id: 'killer-rule-of-45',
    order: 18,
    tier: 'variant',
    variant: 'Killer',
    showAllCandidates: false,
    name: '杀手 45 法则',
    englishName: 'Killer Rule of 45',
    coreIdea:
      '每一行、每一列、每一个 3×3 宫都恰好包含 1–9，因此九格总和恒等于 45。当若干个完整笼子覆盖了整行/列/宫并只多突出 1 格（外凸 Outie），或只差 1 格填满（内凸 Innie）时，用加减法就能直接口算该格真值！',
    whenToUse: '零已知数的杀手数独开局破冰第一神技——优先巡视最外圈的第 1/9 行与第 1/9 列。',
    mnemonic: '一行一列四十五，全包多一减出数；内差一格四十五减，零字盘面秒破局。',
    demoBoard: KILLER_45_DEMO_BOARD,
    demoCages: KILLER_45_DEMO_CAGES,
    steps: [
      {
        title: '第一步：锁定边界列（第 9 列）',
        explanation:
          '这是一道零已知数的纯杀手数独。先看最右侧的第 9 列（R1C9–R9C9）：不管怎么填，这 9 格的总和必定严格等于 1+2+…+9 = 45。',
        highlightCells: mapCellTone(COL_9, 'primary'),
      },
      {
        title: '第二步：累加覆盖第 9 列的全部 4 个笼子',
        explanation:
          '把触及第 9 列的 4 个虚线笼全部加起来：13 + 8 + 22 + 5 = 48。这 4 个笼子完整包住了第 9 列的 9 格，而且只向左突出 1 个“外凸格” R4C8！',
        highlightCells: {
          ...mapCellTone(COL_9, 'primary'),
          34: 'secondary',
        },
      },
      {
        title: '第三步：作差秒出外凸格 R4C8 = 3',
        explanation:
          '4 个笼子总和（48）减去第 9 列 9 格之和（45）= 3，这就是外凸格 R4C8 的唯一真值！整盘一格数字都没给，我们一秒就定出了 R4C8 = 3。',
        highlightCells: {
          ...mapCellTone(COL_9, 'primary'),
          34: 'target',
        },
        highlightCandidates: [{ cell: 34, digit: 3, tone: 'answer' }],
        placement: { cell: 34, digit: 3 },
      },
    ],
    drill: {
      board: KILLER_45_DRILL_BOARD,
      cages: KILLER_45_DRILL_CAGES,
      prompt:
        '观察最左侧的第 1 列（总和 45）：覆盖第 1 列的 4 个笼子之和分别是 12、8、13、16，且仅向右突出 1 格 R9C2。请口算并填入 R9C2 的数字！',
      mode: 'place',
      highlightCells: {
        ...mapCellTone(COL_1, 'primary'),
        73: 'secondary',
      },
      targets: [{ cell: 73, digit: 4 }],
      successExplanation:
        '完全正确！12 + 8 + 13 + 16 = 49，减去第 1 列总和 45，得到外凸格 R9C2 = 4。',
    },
  },
  {
    id: 'killer-virtual-cage',
    order: 19,
    tier: 'variant',
    variant: 'Killer',
    showAllCandidates: true,
    name: '多格 45 与虚拟笼',
    englishName: 'Multi-Cell 45 & Virtual Cage',
    coreIdea:
      '当 45 法则剩下的不是 1 格而是 2 格（两个内凸或两个外凸）时，依然能算出这两格之和，相当于凭空构造出一个“虚拟笼”！如果虚拟笼的和值恰好是 3/4/16/17 等唯一组合，立刻就能锁定同宫/同行数对并大面积删数。',
    whenToUse:
      '困难/专家级杀手数独没有单格 45 突破口时，改找“差 2 格”或“多 2 格”的宫、行、列（或双行 90 法则）。',
    mnemonic: '剩两格别放过，四十五减造虚笼；残差凑成三四七，暗藏数对扫全宫。',
    demoBoard: KILLER_VIRTUAL_DEMO_BOARD,
    demoCages: KILLER_VIRTUAL_DEMO_CAGES,
    steps: [
      {
        title: '第一步：累加第 8 宫内完全包含的笼子',
        explanation:
          '观察下方中间的第 8 宫（总和 45）。完全落在第 8 宫内部的 3 个笼子分别是 23、14、4，合计 23 + 14 + 4 = 41。',
        highlightCells: mapCellTone([58, 66, 67, 68, 75, 76, 77], 'primary'),
      },
      {
        title: '第二步：构造 2 格虚拟笼（和值 = 4）',
        explanation:
          '第 8 宫里剩下的 2 个内凸格是 R7C4 与 R7C6。虽然它们分属不同跨宫笼子，但合起来必定满足 R7C4 + R7C6 = 45 - 41 = 4！同宫两格之和为 4，唯一组合只能是 {1, 3}。',
        highlightCells: {
          ...mapCellTone(BOX_8, 'primary'),
          57: 'secondary',
          59: 'secondary',
        },
        highlightCandidates: [
          { cell: 57, digit: 1, tone: 'strong' },
          { cell: 57, digit: 3, tone: 'strong' },
          { cell: 59, digit: 1, tone: 'strong' },
          { cell: 59, digit: 3, tone: 'strong' },
        ],
        links: [{ fromCell: 57, toCell: 59, style: 'strong' }],
      },
      {
        title: '第三步：用虚拟数对 {1, 3} 清理第 8 宫其它格',
        explanation:
          '因为 R7C4 与 R7C6 同在第 8 宫且独占 {1, 3}，同宫其余格（如 R7C5、R8C4、R8C5）的候选数 1 与 3 可以直接全部删除！',
        highlightCells: {
          ...mapCellTone(BOX_8, 'primary'),
          57: 'secondary',
          59: 'secondary',
          58: 'target',
          66: 'target',
          67: 'target',
        },
        highlightCandidates: [
          { cell: 57, digit: 1, tone: 'strong' },
          { cell: 57, digit: 3, tone: 'strong' },
          { cell: 59, digit: 1, tone: 'strong' },
          { cell: 59, digit: 3, tone: 'strong' },
          { cell: 58, digit: 1, tone: 'eliminate' },
          { cell: 58, digit: 3, tone: 'eliminate' },
          { cell: 66, digit: 1, tone: 'eliminate' },
          { cell: 66, digit: 3, tone: 'eliminate' },
          { cell: 67, digit: 1, tone: 'eliminate' },
          { cell: 67, digit: 3, tone: 'eliminate' },
        ],
        eliminations: [
          { cell: 58, digit: 1 },
          { cell: 58, digit: 3 },
          { cell: 66, digit: 1 },
          { cell: 66, digit: 3 },
          { cell: 67, digit: 1 },
          { cell: 67, digit: 3 },
        ],
      },
    ],
    drill: {
      board: KILLER_VIRTUAL_DRILL_BOARD,
      cages: KILLER_VIRTUAL_DRILL_CAGES,
      prompt:
        '观察右下第 9 宫：宫内完整包含的 4 个笼子之和 = 5 + 13 + 5 + 5 = 28，因此剩下两格 R7C7 + R7C8 构成虚拟笼和值 45 - 28 = 17（唯一组合 {8, 9}）。请点击划掉第 9 宫其余格（R7C9 / R8C7 / R8C8）里的任意一个候选数 8 或 9！',
      mode: 'eliminate',
      highlightCells: {
        ...mapCellTone(BOX_9, 'primary'),
        60: 'secondary',
        61: 'secondary',
      },
      highlightCandidates: [
        { cell: 60, digit: 8, tone: 'strong' },
        { cell: 60, digit: 9, tone: 'strong' },
        { cell: 61, digit: 8, tone: 'strong' },
        { cell: 61, digit: 9, tone: 'strong' },
      ],
      links: [{ fromCell: 60, toCell: 61, style: 'strong' }],
      targets: [
        { cell: 62, digit: 8 },
        { cell: 62, digit: 9 },
        { cell: 69, digit: 8 },
        { cell: 69, digit: 9 },
        { cell: 70, digit: 8 },
        { cell: 70, digit: 9 },
      ],
      successExplanation:
        '太棒了！算出虚拟笼 R7C7 + R7C8 = 17 = {8, 9} 后，整个第 9 宫其它格子的 8 和 9 都被直接清空。',
    },
  },

  /* ── Jigsaw Sudoku (20–21) ── */
  {
    id: 'jigsaw-locked',
    order: 20,
    tier: 'variant',
    variant: 'Jigsaw',
    showAllCandidates: true,
    name: '锯齿不规则区块',
    englishName: 'Jigsaw Locked Candidates',
    coreIdea:
      '锯齿数独的 9 个不规则宫常常呈长条或阶梯状跨越多行多列，导致单个宫内某数字的所有候选位置极易“刚好排在同一直线上”。只要把这些候选格锁在同一行或同一列，就能立刻横扫整条直线上的其余候选数。',
    whenToUse: '锯齿数独中局最频繁的删数武器，优先检查细长形、L 形的不规则宫。',
    mnemonic: '异形宫里找同线，一宫锁住一行列；线外同数全划掉，锯齿瞬间现豁口。',
    demoBoard: JIGSAW_LOCK_DEMO_BOARD,
    demoRegions: JIGSAW_LOCK_DEMO_REGIONS,
    steps: [
      {
        title: '第一步：聚焦右侧高亮的不规则宫',
        explanation:
          '观察右侧由粗线围成的 9 格不规则宫（包含 R3C9、R4C9、R5C6–C9、R6C7–C8、R7C8），目前宫内尚未填入数字 4。',
        highlightCells: mapCellTone([26, 35, 41, 42, 43, 44, 51, 52, 61], 'primary'),
      },
      {
        title: '第二步：数字 4 在宫内全部锁在第 7 列',
        explanation:
          '查看这个不规则宫里还能填 4 的空格：只剩下 R5C7 和 R6C7 两格，它们恰好全部位于第 7 列！',
        highlightCells: {
          ...mapCellTone([26, 35, 41, 42, 43, 44, 51, 52, 61], 'primary'),
          42: 'secondary',
          51: 'secondary',
        },
        highlightCandidates: [
          { cell: 42, digit: 4, tone: 'strong' },
          { cell: 51, digit: 4, tone: 'strong' },
        ],
        links: [{ fromCell: 42, fromDigit: 4, toCell: 51, toDigit: 4, style: 'strong' }],
      },
      {
        title: '第三步：删去第 7 列其它不规则宫的 4',
        explanation:
          '既然第 7 列的数字 4 必落在 R5C7 或 R6C7，第 7 列上方其它区域里的 R1C7、R2C7、R3C7 都不可能再填 4，全部删去！',
        highlightCells: {
          ...mapCellTone([26, 35, 41, 42, 43, 44, 51, 52, 61], 'primary'),
          42: 'secondary',
          51: 'secondary',
          6: 'target',
          15: 'target',
          24: 'target',
        },
        highlightCandidates: [
          { cell: 42, digit: 4, tone: 'strong' },
          { cell: 51, digit: 4, tone: 'strong' },
          { cell: 6, digit: 4, tone: 'eliminate' },
          { cell: 15, digit: 4, tone: 'eliminate' },
          { cell: 24, digit: 4, tone: 'eliminate' },
        ],
        links: [{ fromCell: 42, fromDigit: 4, toCell: 51, toDigit: 4, style: 'strong' }],
        eliminations: [
          { cell: 6, digit: 4 },
          { cell: 15, digit: 4 },
          { cell: 24, digit: 4 },
        ],
      },
    ],
    drill: {
      board: JIGSAW_LOCK_DRILL_BOARD,
      regions: JIGSAW_LOCK_DRILL_REGIONS,
      prompt:
        '右上角高亮的不规则宫里，数字 4 只剩下第 2 行的 R2C8 和 R2C9 两格。请划掉第 2 行宫外（R2C4 / R2C5 / R2C6）中任意一个多余的候选数 4！',
      mode: 'eliminate',
      highlightCells: {
        ...mapCellTone([7, 8, 15, 16, 17, 24, 25, 26, 34], 'primary'),
        16: 'secondary',
        17: 'secondary',
      },
      highlightCandidates: [
        { cell: 16, digit: 4, tone: 'strong' },
        { cell: 17, digit: 4, tone: 'strong' },
      ],
      links: [{ fromCell: 16, fromDigit: 4, toCell: 17, toDigit: 4, style: 'strong' }],
      targets: [
        { cell: 12, digit: 4 },
        { cell: 13, digit: 4 },
        { cell: 14, digit: 4 },
      ],
      successExplanation:
        '正确！右上不规则宫将 4 锁定在第 2 行的 R2C8 / R2C9，所以第 2 行其余宫的 R2C4、R2C5、R2C6 均不能填 4。',
    },
  },
  {
    id: 'jigsaw-law-of-leftovers',
    order: 21,
    tier: 'variant',
    variant: 'Jigsaw',
    showAllCandidates: false,
    name: '余数等价法则',
    englishName: 'Law of Leftovers',
    coreIdea:
      '锯齿数独最独特、最优雅的杀招：任意 N 行（或 N 列）包含 N 套完整 1–9，任意 N 个不规则宫也包含 N 套完整 1–9。把两块区域重合的格子全部抵消后，剩余的“外凸格集合”与“内凹格集合”必定填入完全相同的数字！当各只剩 1 格时，两格数字必然完全相等。',
    whenToUse:
      '观察盘面边缘的前 1–3 行或左/右 1–3 列，只要覆盖它们的 N 个宫几乎齐平、只凸出 1 格并凹进 1 格，立刻秒杀！',
    mnemonic: '几行配几宫，重叠全抵消；外凸等内凹，单格直接抄。',
    demoBoard: JIGSAW_LOF_DEMO_BOARD,
    demoRegions: JIGSAW_LOF_DEMO_REGIONS,
    steps: [
      {
        title: '第一步：对比后 3 行与下方 3 个不规则宫',
        explanation:
          '最底部的后 3 行（R7–R9，共 27 格）必然包含 3 套完整的 1–9；占据底部的 3 个彩色不规则宫（共 27 格）同样包含 3 套完整的 1–9。',
        highlightCells: mapCellTone(
          Array.from({ length: 27 }, (_, i) => 54 + i),
          'primary',
        ),
      },
      {
        title: '第二步：抵消重合的 26 格，定位唯一外凸与内凹',
        explanation:
          '把后 3 行与这 3 个底部宫重叠的 26 格全部消掉，你会发现：底部 3 宫向上只突出了 1 格 R6C9（已有数字 6），而后 3 行里不属于这 3 宫的也只剩 1 格 R7C8（空格）！',
        highlightCells: {
          ...mapCellTone(
            Array.from({ length: 27 }, (_, i) => 54 + i),
            'primary',
          ),
          53: 'secondary',
          61: 'focus',
        },
        links: [{ fromCell: 53, toCell: 61, style: 'strong' }],
      },
      {
        title: '第三步：凹凸等价，直接照抄 R7C8 = 6',
        explanation:
          '既然两个 27 格集合数字完全一样、又共享 26 个相同格子，剩下的外凸格 R6C9 与内凹格 R7C8 必须填同一个数字！因为 R6C9 = 6，直接秒得 R7C8 = 6！',
        highlightCells: {
          ...mapCellTone(
            Array.from({ length: 27 }, (_, i) => 54 + i),
            'primary',
          ),
          53: 'secondary',
          61: 'target',
        },
        highlightCandidates: [{ cell: 61, digit: 6, tone: 'answer' }],
        links: [{ fromCell: 53, toCell: 61, style: 'strong' }],
        placement: { cell: 61, digit: 6 },
      },
    ],
    drill: {
      board: JIGSAW_LOF_DRILL_BOARD,
      regions: JIGSAW_LOF_DRILL_REGIONS,
      prompt:
        '对比第 1 列（9 格）与紧贴左侧的那个 9 格不规则宫：抵消重合的 8 格后，只剩外凸格 R2C2（数字 5）与内凹格 R1C1。请用余数等价法则直接填入 R1C1！',
      mode: 'place',
      highlightCells: {
        ...mapCellTone(COL_1, 'primary'),
        10: 'secondary',
        0: 'focus',
      },
      links: [{ fromCell: 10, toCell: 0, style: 'strong' }],
      targets: [{ cell: 0, digit: 5 }],
      successExplanation:
        '秒杀！第 1 列与左侧不规则宫共享 8 个格子，余下的 R1C1 与 R2C2 必然同数，因此 R1C1 = 5。',
    },
  },

  /* ── Anti-Knight Sudoku (22–23) ── */
  {
    id: 'antiknight-exclusion',
    order: 22,
    tier: 'variant',
    variant: 'AntiKnight',
    showAllCandidates: true,
    name: '马步联动排除',
    englishName: 'Anti-Knight Exclusion',
    coreIdea:
      '无马步数独不仅能用已填数字走“日字格”直接排除，更厉害的是“双格联动攻击”：若某数字在某宫内只剩两个候选格，那么同时被这两格攻击（一行/列/宫或日字马步均可）的宫外格子无论真值落在哪一格都会撞车，可以直接删数！',
    whenToUse:
      '每当某宫里某个数字缩减到只剩 2 格（哪怕不在同行同列），立刻检查它们的共同马步/行列交点。',
    mnemonic: '宫内留两格，日字拉射线；两路都能打，交点先删数。',
    demoBoard: AK_EXCL_DEMO_BOARD,
    steps: [
      {
        title: '第一步：锁定第 2 宫中数字 1 的仅剩两格',
        explanation:
          '观察上方中间的第 2 宫：数字 1 只剩下 R1C5 和 R2C4 这两个可能位置。在经典数独里它们既不同行也不同列，无法产生区块删数。',
        highlightCells: {
          ...mapCellTone(BOX_2, 'primary'),
          4: 'secondary',
          12: 'secondary',
        },
        highlightCandidates: [
          { cell: 4, digit: 1, tone: 'strong' },
          { cell: 12, digit: 1, tone: 'strong' },
        ],
        links: [{ fromCell: 4, fromDigit: 1, toCell: 12, toDigit: 1, style: 'strong' }],
      },
      {
        title: '第二步：寻找两格的共同攻击点 R2C7',
        explanation:
          '把目光移到右侧的 R2C7：如果 R1C5 = 1，它走一步“日字马步”（下 1 右 2）直接攻击 R2C7；如果 R2C4 = 1，它与 R2C7 在同一行直接攻击 R2C7！',
        highlightCells: {
          ...mapCellTone(BOX_2, 'primary'),
          4: 'secondary',
          12: 'secondary',
          15: 'focus',
        },
        highlightCandidates: [
          { cell: 4, digit: 1, tone: 'strong' },
          { cell: 12, digit: 1, tone: 'strong' },
          { cell: 15, digit: 1, tone: 'focus' },
        ],
        links: [
          { fromCell: 4, fromDigit: 1, toCell: 15, toDigit: 1, style: 'weak' },
          { fromCell: 12, fromDigit: 1, toCell: 15, toDigit: 1, style: 'weak' },
        ],
      },
      {
        title: '第三步：删去共同受攻击格 R2C7 的候选数 1',
        explanation:
          '无论第 2 宫的 1 最终落在 R1C5 还是 R2C4，R2C7 都必然不能填 1！因此直接删掉 R2C7 的候选数 1。',
        highlightCells: {
          ...mapCellTone(BOX_2, 'primary'),
          4: 'secondary',
          12: 'secondary',
          15: 'target',
        },
        highlightCandidates: [
          { cell: 4, digit: 1, tone: 'strong' },
          { cell: 12, digit: 1, tone: 'strong' },
          { cell: 15, digit: 1, tone: 'eliminate' },
        ],
        links: [
          { fromCell: 4, fromDigit: 1, toCell: 15, toDigit: 1, style: 'weak' },
          { fromCell: 12, fromDigit: 1, toCell: 15, toDigit: 1, style: 'weak' },
        ],
        eliminations: [{ cell: 15, digit: 1 }],
      },
    ],
    drill: {
      board: AK_EXCL_DRILL_BOARD,
      prompt:
        '左上第 1 宫内数字 2 仅剩 R3C1 和 R3C2 两格。找出同时被 R3C1（日字马步）与 R3C2（同列）攻击的那一格，并划掉它的候选数 2！',
      mode: 'eliminate',
      highlightCells: {
        ...mapCellTone(BOX_1, 'primary'),
        18: 'secondary',
        19: 'secondary',
      },
      highlightCandidates: [
        { cell: 18, digit: 2, tone: 'strong' },
        { cell: 19, digit: 2, tone: 'strong' },
      ],
      links: [{ fromCell: 18, fromDigit: 2, toCell: 19, toDigit: 2, style: 'strong' }],
      targets: [{ cell: 37, digit: 2 }],
      successExplanation:
        '太准了！R5C2 与 R3C1 相差一步马步（下 2 右 1），又与 R3C2 同在第 2 列，因此 R5C2 的候选数 2 必被删去。',
    },
  },
  {
    id: 'antiknight-xy-wing',
    order: 23,
    tier: 'variant',
    variant: 'AntiKnight',
    showAllCandidates: true,
    name: '马步 XY-Wing',
    englishName: 'Anti-Knight XY-Wing',
    coreIdea:
      '在无马步数独里，XY-Wing 的“可见（同行/列/宫）”概念自然扩展到了“马步可见”！只要枢纽格 {X, Y} 与两个翼格 {X, Z}、{Y, Z} 之间通过常规或马步可见，两翼共同可见（含马步交点）的任意格子都能直接删去 Z，威力远超经典 XY-Wing。',
    whenToUse: '高难无马步数独中盘出现较多双值格时，把日字马步也纳入 XY-Wing 的“视界”里扫描。',
    mnemonic: '双值枢纽配双翼，马步同行皆可见；两翼共视交汇点，公共数字 Z 必删。',
    demoBoard: AK_XYWING_DEMO_BOARD,
    steps: [
      {
        title: '第一步：锁定双值枢纽 R9C5 = {1, 7}',
        explanation: '找到第 9 行的双值枢纽格 R9C5，候选数只有 {1, 7}。接着寻找它可见的双值翼格。',
        highlightCells: { 76: 'secondary' },
        highlightCandidates: [
          { cell: 76, digit: 1, tone: 'focus' },
          { cell: 76, digit: 7, tone: 'focus' },
        ],
      },
      {
        title: '第二步：连接两翼 R9C3 = {1, 3} 与 R8C6 = {7, 3}',
        explanation:
          'R9C3 = {1, 3}（与枢纽同行）和 R8C6 = {7, 3}（与枢纽同宫）组成完整翼型：若枢纽填 1 则 R9C3 必为 3；若枢纽填 7 则 R8C6 必为 3。无论如何，两翼必有一格为 3！',
        highlightCells: {
          76: 'secondary',
          74: 'primary',
          68: 'primary',
        },
        highlightCandidates: [
          { cell: 76, digit: 1, tone: 'focus' },
          { cell: 76, digit: 7, tone: 'focus' },
          { cell: 74, digit: 1, tone: 'focus' },
          { cell: 74, digit: 3, tone: 'strong' },
          { cell: 68, digit: 7, tone: 'focus' },
          { cell: 68, digit: 3, tone: 'strong' },
        ],
        links: [
          { fromCell: 76, fromDigit: 1, toCell: 74, toDigit: 1, style: 'weak' },
          { fromCell: 76, fromDigit: 7, toCell: 68, toDigit: 7, style: 'weak' },
        ],
      },
      {
        title: '第三步：通过马步交点删去 R8C1 与 R7C4 的 3',
        explanation:
          '在经典数独里 R9C3 与 R8C6 几乎没有共同可见格，但在无马步规则下：R8C1 与 R9C3 成马步且与 R8C6 同行；R7C4 与 R9C3、R8C6 都差一步马步！两格都能同时看到双翼，因此 R8C1 和 R7C4 的候选数 3 全部删去！',
        highlightCells: {
          76: 'secondary',
          74: 'primary',
          68: 'primary',
          63: 'target',
          57: 'target',
        },
        highlightCandidates: [
          { cell: 74, digit: 3, tone: 'strong' },
          { cell: 68, digit: 3, tone: 'strong' },
          { cell: 63, digit: 3, tone: 'eliminate' },
          { cell: 57, digit: 3, tone: 'eliminate' },
        ],
        links: [
          { fromCell: 76, fromDigit: 1, toCell: 74, toDigit: 1, style: 'weak' },
          { fromCell: 76, fromDigit: 7, toCell: 68, toDigit: 7, style: 'weak' },
        ],
        eliminations: [
          { cell: 63, digit: 3 },
          { cell: 57, digit: 3 },
        ],
      },
    ],
    drill: {
      board: AK_XYWING_DRILL_BOARD,
      prompt:
        '枢纽 R2C5 = {4, 7} 连接着双翼 R3C4 = {4, 2}（同宫）与 R6C5 = {7, 2}（同列）。找出能同时被 R3C4（日字马步）与 R6C5（同列）看到的格子，并划掉它的候选数 2！',
      mode: 'eliminate',
      highlightCells: {
        13: 'secondary',
        21: 'primary',
        49: 'primary',
      },
      highlightCandidates: [
        { cell: 13, digit: 4, tone: 'focus' },
        { cell: 13, digit: 7, tone: 'focus' },
        { cell: 21, digit: 4, tone: 'focus' },
        { cell: 21, digit: 2, tone: 'strong' },
        { cell: 49, digit: 7, tone: 'focus' },
        { cell: 49, digit: 2, tone: 'strong' },
      ],
      links: [
        { fromCell: 13, fromDigit: 4, toCell: 21, toDigit: 4, style: 'weak' },
        { fromCell: 13, fromDigit: 7, toCell: 49, toDigit: 7, style: 'weak' },
      ],
      targets: [{ cell: 40, digit: 2 }],
      successExplanation:
        '完美收官！中心格 R5C5 与 R3C4 刚好差一步马步（下 2 右 1），又与 R6C5 同在第 5 列，因此 R5C5 的候选数 2 必被删去！',
    },
  },
];
