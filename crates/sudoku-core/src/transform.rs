//! 保难度等距变换（D4 旋转镜像对称 + 非杀手变体的 1–9 数字重排）。
//!
//! D4 二面体群的 8 种坐标变换（4 次 90° 旋转 × 可选水平镜像）严格保持：
//! - 行、列、3×3 宫、两条主对角线、马步日字格关系、锯齿连通性以及杀手笼子和值不变；
//! 非杀手变体额外支持 1–9 数字置换（共 362,880 种），使单道预验证题目可衍生百万级形态。

use crate::grader::grade_puzzle;
use crate::rng::SeededRng;
use crate::types::{Cage, Puzzle, VariantKind};

/// 对坐标 `(r, c)` 施加第 `sym ∈ 0..8` 号 D4 对称变换。
#[inline]
fn map_coord(cell: usize, sym: usize) -> usize {
    let mut r = cell / 9;
    let mut c = cell % 9;

    // 先做可选水平镜像。
    if (sym & 4) != 0 {
        c = 8 - c;
    }

    // 再做 0..=3 次顺时针 90° 旋转。
    for _ in 0..(sym & 3) {
        let nr = c;
        let nc = 8 - r;
        r = nr;
        c = nc;
    }

    r * 9 + c
}

/// 按指定的 D4 对称编号与数字置换表对题目进行保结构变换。
fn transform_with(puzzle: &Puzzle, sym: usize, digit_map: &[u8; 10], new_seed: u64) -> Puzzle {
    let mut givens = [0u8; 81];
    let mut solution = [0u8; 81];

    for cell in 0..81 {
        let dst = map_coord(cell, sym);
        let g = puzzle.givens[cell];
        givens[dst] = if g == 0 { 0 } else { digit_map[g as usize] };
        solution[dst] = digit_map[puzzle.solution[cell] as usize];
    }

    let regions = puzzle.regions.map(|reg| {
        let mut out = [0u8; 81];
        for cell in 0..81 {
            out[map_coord(cell, sym)] = reg[cell];
        }
        out
    });

    let mut cages: Vec<Cage> = puzzle
        .cages
        .iter()
        .map(|cage| {
            let mut cells: Vec<usize> = cage.cells.iter().map(|&c| map_coord(c, sym)).collect();
            cells.sort_unstable();
            Cage {
                cells,
                sum: cage.sum,
            }
        })
        .collect();
    cages.sort_by_key(|c| c.cells[0]);

    let report = grade_puzzle(puzzle.variant, &givens, regions.as_ref(), &cages);

    Puzzle {
        variant: puzzle.variant,
        difficulty: puzzle.difficulty,
        seed: new_seed,
        givens,
        solution,
        regions,
        cages,
        report,
    }
}

/// 对一道已验证唯一解的题目施加确定性保难度等距变换，保证输出难度档位与原题严格一致。
pub fn apply_isomorphism(puzzle: &Puzzle, seed: u64) -> Puzzle {
    let mut rng = SeededRng::new(seed ^ 0xA5A5_5A5A_1234_5678);

    // 杀手数独不可重排数字（否则破坏笼子和值），其余 4 种变体随机生成 1..=9 置换。
    let mut digit_map = [0u8, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    if puzzle.variant != VariantKind::Killer {
        rng.shuffle(&mut digit_map[1..10]);
    }

    // 随机打乱 8 种 D4 对称的尝试顺序（优先非恒等变换，保证盘面视觉变化）。
    let mut syms = [1usize, 2, 3, 4, 5, 6, 7, 0];
    rng.shuffle(&mut syms[0..7]);

    for sym in syms {
        let candidate = transform_with(puzzle, sym, &digit_map, seed);
        if candidate.report.tier == puzzle.difficulty {
            return candidate;
        }
    }

    // 极端边界情况下（仅因搜索 tie-breaking 导致档位抖动），回退到恒等坐标 + 数字置换。
    let id_map = [0u8, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    transform_with(puzzle, 0, &id_map, seed)
}

#[cfg(test)]
mod tests {
    use super::apply_isomorphism;
    use crate::constraints::ConstraintSet;
    use crate::grader::grade_puzzle;
    use crate::solver::{count_solutions, solve_with_stats};
    use crate::types::{Difficulty, Puzzle, VariantKind};

    #[test]
    fn test_isomorphism_preserves_uniqueness_and_tier() {
        let givens: [u8; 81] = [
            5, 3, 0, 0, 7, 0, 0, 0, 0,
            6, 0, 0, 1, 9, 5, 0, 0, 0,
            0, 9, 8, 0, 0, 0, 0, 6, 0,
            8, 0, 0, 0, 6, 0, 0, 0, 3,
            4, 0, 0, 8, 0, 3, 0, 0, 1,
            7, 0, 0, 0, 2, 0, 0, 0, 6,
            0, 6, 0, 0, 0, 0, 2, 8, 0,
            0, 0, 0, 4, 1, 9, 0, 0, 5,
            0, 0, 0, 0, 8, 0, 0, 7, 9,
        ];
        let cs = ConstraintSet::from_variant(VariantKind::Classic, None, &[]);
        let (solution, _) = solve_with_stats(&givens, &cs).unwrap();
        let report = grade_puzzle(VariantKind::Classic, &givens, None, &[]);

        let base = Puzzle {
            variant: VariantKind::Classic,
            difficulty: Difficulty::Easy,
            seed: 1,
            givens,
            solution,
            regions: None,
            cages: Vec::new(),
            report,
        };

        let transformed = apply_isomorphism(&base, 12345);
        let t_cs = ConstraintSet::from_variant(
            transformed.variant,
            transformed.regions.as_ref(),
            &transformed.cages,
        );
        assert_eq!(count_solutions(&transformed.givens, &t_cs, 2), 1);
        assert_eq!(transformed.report.tier, base.report.tier);
        assert_ne!(transformed.givens, base.givens);
    }
}
