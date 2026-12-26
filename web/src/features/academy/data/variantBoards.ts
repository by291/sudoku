/**
 * WASM-verified board snapshots and variant geometry fixtures for the 9 Variant Specialization lessons.
 *
 * Every board is verified unique (`solutionCount === 1`) against `sudoku_wasm_bg.wasm` in
 * `lessons.validation.test.ts`.
 */

import type { Cage } from '@/lib/types';

export const DIAG_HS_DEMO_BOARD =
  '020000308109008000035007690312005000500010007000300156084500960000900502901000070' as const;
export const DIAG_HS_DRILL_BOARD =
  '940007020010000804002100000698001000201946708000300691000005300305000060070600015' as const;
export const DIAG_LOCK_DEMO_BOARD =
  '020000308109008000035007690312005000000000000000300156084500960000900502901000070' as const;
export const DIAG_LOCK_DRILL_BOARD =
  '000080315008103040003000680300800590050000030086300020027000408090708200835060070' as const;
export const KILLER_COMBO_DEMO_BOARD =
  '020609010000400000000007000600700000000000000000001060000002000000004000000000102' as const;
export const KILLER_COMBO_DEMO_CAGES: readonly Cage[] = [
  { cells: [0, 1], sum: 6 },
  { cells: [2, 11], sum: 16 },
  { cells: [3, 4], sum: 11 },
  { cells: [5, 14], sum: 17 },
  { cells: [6], sum: 3 },
  { cells: [7, 8], sum: 9 },
  { cells: [9, 10], sum: 7 },
  { cells: [12, 13], sum: 7 },
  { cells: [15], sum: 7 },
  { cells: [16, 25], sum: 11 },
  { cells: [17, 26], sum: 9 },
  { cells: [18, 19], sum: 11 },
  { cells: [20], sum: 5 },
  { cells: [21, 29, 30], sum: 16 },
  { cells: [22], sum: 2 },
  { cells: [23, 24], sum: 13 },
  { cells: [27, 36], sum: 9 },
  { cells: [28], sum: 4 },
  { cells: [31, 32], sum: 14 },
  { cells: [33], sum: 2 },
  { cells: [34, 35], sum: 4 },
  { cells: [37], sum: 9 },
  { cells: [38, 39], sum: 3 },
  { cells: [40, 41], sum: 10 },
  { cells: [42, 51], sum: 12 },
  { cells: [43, 52], sum: 11 },
  { cells: [44, 53], sum: 16 },
  { cells: [45, 46, 47], sum: 14 },
  { cells: [48], sum: 3 },
  { cells: [49, 50], sum: 9 },
  { cells: [54, 63], sum: 9 },
  { cells: [55], sum: 5 },
  { cells: [56, 65], sum: 9 },
  { cells: [57, 66], sum: 17 },
  { cells: [58, 59, 67], sum: 10 },
  { cells: [60], sum: 9 },
  { cells: [61, 62], sum: 10 },
  { cells: [64], sum: 1 },
  { cells: [68], sum: 4 },
  { cells: [69, 78, 79], sum: 13 },
  { cells: [70], sum: 8 },
  { cells: [71], sum: 3 },
  { cells: [72, 73], sum: 17 },
  { cells: [74, 75], sum: 9 },
  { cells: [76, 77], sum: 9 },
  { cells: [80], sum: 2 },
];
export const KILLER_COMBO_DRILL_BOARD =
  '000080000016000000000004000300000908400070000000400000000001000005006000030000000' as const;
export const KILLER_COMBO_DRILL_CAGES: readonly Cage[] = [
  { cells: [0, 1, 2], sum: 16 },
  { cells: [3], sum: 5 },
  { cells: [4], sum: 8 },
  { cells: [5], sum: 7 },
  { cells: [6], sum: 1 },
  { cells: [7], sum: 2 },
  { cells: [8], sum: 6 },
  { cells: [9, 10], sum: 6 },
  { cells: [11, 20], sum: 8 },
  { cells: [12], sum: 2 },
  { cells: [13, 14], sum: 12 },
  { cells: [15, 23, 24], sum: 17 },
  { cells: [16, 17], sum: 11 },
  { cells: [18], sum: 7 },
  { cells: [19, 28], sum: 10 },
  { cells: [21], sum: 1 },
  { cells: [22], sum: 6 },
  { cells: [25, 34], sum: 7 },
  { cells: [26, 35], sum: 17 },
  { cells: [27, 36], sum: 7 },
  { cells: [29, 30], sum: 13 },
  { cells: [31], sum: 1 },
  { cells: [32], sum: 5 },
  { cells: [33], sum: 9 },
  { cells: [37, 46], sum: 11 },
  { cells: [38, 39], sum: 11 },
  { cells: [40], sum: 7 },
  { cells: [41], sum: 9 },
  { cells: [42, 43, 51], sum: 14 },
  { cells: [44], sum: 1 },
  { cells: [45], sum: 1 },
  { cells: [47, 56], sum: 13 },
  { cells: [48, 57, 58], sum: 15 },
  { cells: [49, 50, 59], sum: 11 },
  { cells: [52, 53], sum: 9 },
  { cells: [54], sum: 2 },
  { cells: [55, 64], sum: 16 },
  { cells: [60], sum: 6 },
  { cells: [61, 70], sum: 10 },
  { cells: [62], sum: 5 },
  { cells: [63, 72], sum: 14 },
  { cells: [65, 66], sum: 12 },
  { cells: [67], sum: 4 },
  { cells: [68, 77], sum: 8 },
  { cells: [69], sum: 3 },
  { cells: [71], sum: 2 },
  { cells: [73, 74], sum: 4 },
  { cells: [75], sum: 9 },
  { cells: [76], sum: 5 },
  { cells: [78, 79, 80], sum: 19 },
];
export const KILLER_45_DEMO_BOARD =
  '000000000000000000000000000000000000000000000000000000000000000000000000000000000' as const;
export const KILLER_45_DEMO_CAGES: readonly Cage[] = [
  { cells: [0, 9], sum: 5 },
  { cells: [1, 2, 3], sum: 15 },
  { cells: [4, 5, 14], sum: 22 },
  { cells: [6, 15], sum: 10 },
  { cells: [7], sum: 1 },
  { cells: [8, 17], sum: 13 },
  { cells: [10, 11], sum: 15 },
  { cells: [12, 13], sum: 7 },
  { cells: [16, 24, 25], sum: 17 },
  { cells: [18, 19, 27], sum: 17 },
  { cells: [20, 28, 29, 37], sum: 26 },
  { cells: [21, 22, 23], sum: 10 },
  { cells: [26, 34, 35], sum: 8 },
  { cells: [30, 31], sum: 16 },
  { cells: [32, 33, 42], sum: 15 },
  { cells: [36], sum: 3 },
  { cells: [38, 39], sum: 3 },
  { cells: [40, 41], sum: 10 },
  { cells: [43, 51, 52], sum: 15 },
  { cells: [44, 53, 62], sum: 22 },
  { cells: [45, 46], sum: 12 },
  { cells: [47, 56], sum: 5 },
  { cells: [48, 57, 66], sum: 20 },
  { cells: [49, 58], sum: 9 },
  { cells: [50, 59, 68], sum: 7 },
  { cells: [54, 63], sum: 9 },
  { cells: [55], sum: 5 },
  { cells: [60], sum: 9 },
  { cells: [61, 70], sum: 12 },
  { cells: [64, 65], sum: 7 },
  { cells: [67, 74, 75, 76], sum: 22 },
  { cells: [69, 78, 79], sum: 13 },
  { cells: [71, 80], sum: 5 },
  { cells: [72, 73], sum: 17 },
  { cells: [77], sum: 3 },
];
export const KILLER_45_DRILL_BOARD =
  '000000000000000000000000000000000000000000000000000000000000000000000000000000000' as const;
export const KILLER_45_DRILL_CAGES: readonly Cage[] = [
  { cells: [0, 9, 18], sum: 12 },
  { cells: [1, 10], sum: 15 },
  { cells: [2, 11], sum: 6 },
  { cells: [3, 4], sum: 6 },
  { cells: [5, 6], sum: 12 },
  { cells: [7], sum: 7 },
  { cells: [8, 16, 17], sum: 16 },
  { cells: [12, 13], sum: 9 },
  { cells: [14, 15], sum: 15 },
  { cells: [19, 28, 37, 46], sum: 21 },
  { cells: [20, 29], sum: 14 },
  { cells: [21, 22, 30], sum: 16 },
  { cells: [23, 24], sum: 3 },
  { cells: [25, 26], sum: 9 },
  { cells: [27, 36], sum: 8 },
  { cells: [31], sum: 2 },
  { cells: [32, 33], sum: 12 },
  { cells: [34, 35], sum: 12 },
  { cells: [38, 47], sum: 10 },
  { cells: [39], sum: 4 },
  { cells: [40], sum: 6 },
  { cells: [41, 42], sum: 12 },
  { cells: [43, 44, 52], sum: 12 },
  { cells: [45, 54], sum: 13 },
  { cells: [48, 57], sum: 12 },
  { cells: [49, 50, 58], sum: 16 },
  { cells: [51, 59, 60, 61], sum: 25 },
  { cells: [53, 62], sum: 6 },
  { cells: [55, 56], sum: 4 },
  { cells: [63, 72, 73], sum: 16 },
  { cells: [64, 65], sum: 8 },
  { cells: [66, 67], sum: 9 },
  { cells: [68], sum: 4 },
  { cells: [69, 70], sum: 14 },
  { cells: [71, 79, 80], sum: 11 },
  { cells: [74, 75], sum: 10 },
  { cells: [76], sum: 9 },
  { cells: [77, 78], sum: 9 },
];
export const KILLER_VIRTUAL_DEMO_BOARD =
  '000000000000000000000000000000000000000000000000000000000000000000000000000000000' as const;
export const KILLER_VIRTUAL_DEMO_CAGES: readonly Cage[] = [
  { cells: [0, 9, 18, 27], sum: 21 },
  { cells: [1, 2, 10, 11], sum: 19 },
  { cells: [3, 4, 12], sum: 11 },
  { cells: [5, 6, 7], sum: 19 },
  { cells: [8], sum: 4 },
  { cells: [13, 22], sum: 9 },
  { cells: [14, 15, 16, 24, 33], sum: 27 },
  { cells: [17, 25, 26], sum: 13 },
  { cells: [19, 20, 21], sum: 10 },
  { cells: [23, 32], sum: 13 },
  { cells: [28, 37], sum: 9 },
  { cells: [29, 30, 31, 38], sum: 24 },
  { cells: [34, 43, 52], sum: 18 },
  { cells: [35, 44], sum: 9 },
  { cells: [36, 45, 46, 47], sum: 19 },
  { cells: [39, 40, 49], sum: 13 },
  { cells: [41, 50, 59], sum: 9 },
  { cells: [42], sum: 3 },
  { cells: [48, 56, 57], sum: 16 },
  { cells: [51, 60, 61], sum: 19 },
  { cells: [53, 62], sum: 14 },
  { cells: [54, 55, 64], sum: 16 },
  { cells: [58, 66, 67, 68], sum: 23 },
  { cells: [63, 72], sum: 11 },
  { cells: [65], sum: 8 },
  { cells: [69, 70, 78, 79], sum: 20 },
  { cells: [71, 80], sum: 6 },
  { cells: [73, 74], sum: 4 },
  { cells: [75, 76], sum: 14 },
  { cells: [77], sum: 4 },
];
export const KILLER_VIRTUAL_DRILL_BOARD =
  '000000000000000000000000000000000000000000000000000000000000000000000000000000000' as const;
export const KILLER_VIRTUAL_DRILL_CAGES: readonly Cage[] = [
  { cells: [0, 9], sum: 11 },
  { cells: [1, 2, 10], sum: 6 },
  { cells: [3, 12], sum: 9 },
  { cells: [4, 13, 14, 21, 22], sum: 27 },
  { cells: [5, 6, 15], sum: 16 },
  { cells: [7, 8, 17], sum: 21 },
  { cells: [11], sum: 7 },
  { cells: [16, 25], sum: 3 },
  { cells: [18, 19, 20], sum: 21 },
  { cells: [23, 32], sum: 7 },
  { cells: [24, 33], sum: 8 },
  { cells: [26, 35, 44], sum: 15 },
  { cells: [27, 28, 29], sum: 13 },
  { cells: [30, 39], sum: 13 },
  { cells: [31], sum: 9 },
  { cells: [34], sum: 4 },
  { cells: [36, 37, 45], sum: 14 },
  { cells: [38, 46, 47], sum: 18 },
  { cells: [40, 49], sum: 5 },
  { cells: [41], sum: 5 },
  { cells: [42, 43], sum: 9 },
  { cells: [48, 57], sum: 11 },
  { cells: [50, 51], sum: 6 },
  { cells: [52, 53], sum: 15 },
  { cells: [54, 63, 64], sum: 12 },
  { cells: [55], sum: 5 },
  { cells: [56, 65, 73, 74], sum: 19 },
  { cells: [58, 66, 67], sum: 19 },
  { cells: [59, 60, 61], sum: 19 },
  { cells: [62, 71], sum: 5 },
  { cells: [68, 77], sum: 15 },
  { cells: [69, 78], sum: 13 },
  { cells: [70], sum: 5 },
  { cells: [72], sum: 9 },
  { cells: [75, 76], sum: 6 },
  { cells: [79, 80], sum: 5 },
];
export const JIGSAW_LOCK_DEMO_BOARD =
  '709000030835000090000020070500300708006907050000500020000800567070451200000000014' as const;
export const JIGSAW_LOCK_DEMO_REGIONS: readonly number[] = [
  0, 0, 1, 1, 1, 1, 2, 2, 2, 3, 0, 0, 1, 4, 1, 2, 2, 2, 3, 3, 0, 1, 4, 1, 2, 2, 5, 3, 3, 0, 1, 4, 4,
  4, 2, 5, 3, 0, 0, 0, 4, 5, 5, 5, 5, 3, 3, 3, 4, 4, 4, 5, 5, 8, 6, 7, 7, 7, 7, 8, 8, 5, 8, 6, 6, 6,
  6, 7, 8, 8, 8, 8, 6, 6, 6, 6, 7, 7, 7, 7, 8,
];
export const JIGSAW_LOCK_DRILL_BOARD =
  '020508091805000000094005000030000409000006020007003012000300167000000005300001500' as const;
export const JIGSAW_LOCK_DRILL_REGIONS: readonly number[] = [
  0, 0, 0, 0, 1, 1, 1, 2, 2, 0, 0, 1, 1, 1, 1, 2, 2, 2, 0, 0, 0, 1, 1, 5, 2, 2, 2, 3, 3, 3, 3, 3, 5,
  5, 2, 5, 3, 4, 4, 4, 4, 4, 5, 5, 5, 3, 3, 3, 7, 7, 4, 8, 5, 8, 6, 6, 6, 7, 4, 4, 8, 5, 8, 6, 6, 7,
  7, 7, 4, 8, 8, 8, 6, 6, 6, 6, 7, 7, 7, 8, 8,
];
export const JIGSAW_LOF_DEMO_BOARD =
  '040000030830704000001625870000300048006900050307500006020003500600401280000070314' as const;
export const JIGSAW_LOF_DEMO_REGIONS: readonly number[] = [
  0, 0, 1, 1, 1, 1, 2, 2, 2, 3, 0, 0, 1, 4, 1, 2, 2, 2, 3, 3, 0, 1, 4, 1, 2, 2, 5, 3, 3, 0, 1, 4, 4,
  4, 2, 5, 3, 0, 0, 0, 4, 5, 5, 5, 5, 3, 3, 3, 4, 4, 4, 5, 5, 8, 6, 7, 7, 7, 7, 8, 8, 5, 8, 6, 6, 6,
  6, 7, 8, 8, 8, 8, 6, 6, 6, 6, 7, 7, 7, 7, 8,
];
export const JIGSAW_LOF_DRILL_BOARD =
  '007864000650000002000050306283000054960023000000100023700040601300000400142906070' as const;
export const JIGSAW_LOF_DRILL_REGIONS: readonly number[] = [
  0, 0, 0, 1, 1, 1, 1, 2, 2, 3, 3, 0, 1, 1, 2, 2, 2, 2, 3, 0, 0, 1, 1, 1, 5, 2, 2, 3, 0, 0, 4, 4, 4,
  5, 2, 5, 3, 0, 4, 4, 4, 4, 5, 5, 5, 3, 6, 6, 6, 4, 4, 5, 5, 8, 3, 6, 6, 6, 7, 7, 5, 8, 8, 3, 6, 7,
  6, 7, 8, 8, 8, 8, 3, 6, 7, 7, 7, 7, 7, 8, 8,
];
export const AK_EXCL_DEMO_BOARD =
  '006004000000036097301008200030040000600000004000080070003400708490760000000800300' as const;
export const AK_EXCL_DRILL_BOARD =
  '401090602050120007000000000000030504105000908904080000000000000500046080307050106' as const;
export const AK_XYWING_DEMO_BOARD =
  '010208004000031000008700100080000005000000000100000080007002500000860000200509040' as const;
export const AK_XYWING_DRILL_BOARD =
  '000060308002008060000031070150009000000000000000100043090610000030800200201050000' as const;
