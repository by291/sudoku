//! 5 种数独变体的确定性唯一解出题引擎。
//!
//! 采用“确定性自适应挖空/笼子微调 + 固定尝试预算 + 预验证保难度兜底”三层设计：
//! - 严禁使用系统时钟或墙钟超时，保证 `wasm32` 与未来 `aarch64-linux-android` 同种子输出完全一致；
//! - 所有输出均通过 `count_solutions(2) == 1` 与 `report.tier == difficulty` 双重强校验。

use crate::constraints::ConstraintSet;
use crate::fallback::fallback_puzzle;
use crate::grader::grade_puzzle;
use crate::jigsaw::generate_jigsaw_regions;
use crate::killer::{ensure_unique_killer_cages, generate_killer_cages, split_largest_cage};
use crate::rng::SeededRng;
use crate::solver::{count_solutions, solve_randomized_with_budget};
use crate::types::{Difficulty, Puzzle, VariantKind};

/// 针对非杀手变体（Classic / Diagonal / Jigsaw / AntiKnight）生成一组终盘与可选锯齿分区。
fn generate_full_solution(
    variant: VariantKind,
    rng: &mut SeededRng,
) -> Option<([u8; 81], Option<[u8; 81]>)> {
    let empty = [0u8; 81];

    match variant {
        VariantKind::Jigsaw => {
            for _ in 0..16 {
                let regions = generate_jigsaw_regions(rng);
                let cs = ConstraintSet::from_variant(VariantKind::Jigsaw, Some(&regions), &[]);
                if let Some(sol) = solve_randomized_with_budget(&empty, &cs, rng, 20_000) {
                    return Some((sol, Some(regions)));
                }
            }
            None
        }
        _ => {
            let cs = ConstraintSet::from_variant(variant, None, &[]);
            let sol = solve_randomized_with_budget(&empty, &cs, rng, 40_000)?;
            Some((sol, None))
        }
    }
}

/// 在完整终盘上执行自适应挖空并尝试精准命中目标难度档位。
pub(crate) fn try_generate_clue_puzzle(
    variant: VariantKind,
    difficulty: Difficulty,
    seed: u64,
    rng: &mut SeededRng,
) -> Option<Puzzle> {
    let (solution, regions) = generate_full_solution(variant, rng)?;
    let cs = ConstraintSet::from_variant(variant, regions.as_ref(), &[]);

    // 准备随机挖空顺序。
    let mut order: [usize; 81] = std::array::from_fn(|i| i);
    rng.shuffle(&mut order);

    let mut givens = solution;
    let mut removed_history: Vec<usize> = Vec::with_capacity(64);

    // 按难度设定初始目标保留提示数下限（Anti-Knight 和 Diagonal 约束更强，可挖得更空）。
    let min_clues: usize = match (variant, difficulty) {
        (VariantKind::AntiKnight, Difficulty::Easy) => 28,
        (VariantKind::AntiKnight, Difficulty::Medium) => 22,
        (VariantKind::AntiKnight, Difficulty::Hard) => 17,
        (VariantKind::AntiKnight, Difficulty::Expert) => 15,
        (_, Difficulty::Easy) => 34,
        (_, Difficulty::Medium) => 27,
        (_, Difficulty::Hard) => 22,
        (_, Difficulty::Expert) => 19,
    };

    let mut clues_left = 81usize;

    for &cell in &order {
        if clues_left <= min_clues {
            break;
        }

        let backup = givens[cell];
        givens[cell] = 0;

        if count_solutions(&givens, &cs, 2) != 1 {
            givens[cell] = backup;
            continue;
        }

        clues_left -= 1;
        removed_history.push(cell);

        // 入门与进阶档：在接近目标提示数区间时做实时早停与越界回退，显著提升命中率。
        if difficulty == Difficulty::Easy && clues_left <= 44 {
            let report = grade_puzzle(variant, &givens, regions.as_ref(), &[]);
            if report.tier > Difficulty::Easy {
                // 刚挖掉的格导致跳出 L1 范围，恢复该格并继续尝试其它格。
                givens[cell] = backup;
                clues_left += 1;
                removed_history.pop();
            }
        } else if difficulty == Difficulty::Medium && clues_left <= 36 {
            let report = grade_puzzle(variant, &givens, regions.as_ref(), &[]);
            if report.tier == Difficulty::Medium {
                return Some(Puzzle {
                    variant,
                    difficulty,
                    seed,
                    givens,
                    solution,
                    regions,
                    cages: Vec::new(),
                    report,
                });
            }
            if report.tier > Difficulty::Medium {
                givens[cell] = backup;
                clues_left += 1;
                removed_history.pop();
            }
        }
    }

    // 评估当前挖空结果；若 Hard 意外偏难到 Expert，逐步回补少量最近挖掉的提示数以精准落回 Hard。
    let mut report = grade_puzzle(variant, &givens, regions.as_ref(), &[]);

    if difficulty == Difficulty::Hard && report.tier == Difficulty::Expert {
        while let Some(restore_cell) = removed_history.pop() {
            givens[restore_cell] = solution[restore_cell];
            report = grade_puzzle(variant, &givens, regions.as_ref(), &[]);
            if report.tier == Difficulty::Hard {
                break;
            }
            if report.tier < Difficulty::Hard {
                break;
            }
        }
    }

    // 过滤极端暴力穷举的“烂题”（搜索节点数过高则丢弃重试）。
    if report.search_nodes > 800 {
        return None;
    }

    if report.tier == difficulty {
        return Some(Puzzle {
            variant,
            difficulty,
            seed,
            givens,
            solution,
            regions,
            cages: Vec::new(),
            report,
        });
    }

    None
}

/// 针对杀手数独生成满足难度档位与唯一解约束的题目。
pub(crate) fn try_generate_killer_puzzle(
    difficulty: Difficulty,
    seed: u64,
    rng: &mut SeededRng,
) -> Option<Puzzle> {
    let classic_cs = ConstraintSet::from_variant(VariantKind::Classic, None, &[]);
    let empty = [0u8; 81];
    let solution = solve_randomized_with_budget(&empty, &classic_cs, rng, 20_000)?;

    let mut cages = generate_killer_cages(&solution, difficulty, rng);
    let mut givens = [0u8; 81];

    // 入门档允许预先给出少量明文数字降低上手门槛；其余三档严格 0 明文开局。
    if difficulty == Difficulty::Easy {
        let mut cells: [usize; 81] = std::array::from_fn(|i| i);
        rng.shuffle(&mut cells);
        for &c in &cells[..14] {
            givens[c] = solution[c];
        }
    }

    // 若笼子划分导致多解，定向拆分分歧笼子直至唯一解。
    if !ensure_unique_killer_cages(&solution, &givens, &mut cages, 24) {
        return None;
    }

    let mut report = grade_puzzle(VariantKind::Killer, &givens, None, &cages);

    // 若入门档仍高于 Easy，最多再补少量明文直至纯 L1 可解。
    if difficulty == Difficulty::Easy && report.tier != Difficulty::Easy {
        let mut cells: [usize; 81] = std::array::from_fn(|i| i);
        rng.shuffle(&mut cells);
        for &c in &cells {
            if givens[c] != 0 {
                continue;
            }
            givens[c] = solution[c];
            report = grade_puzzle(VariantKind::Killer, &givens, None, &cages);
            if report.tier == Difficulty::Easy {
                break;
            }
        }
    }

    // 若进阶/困难档偏难，通过拆分最大笼子温和降级（保持 0 明文且必然保持唯一解）。
    if (difficulty == Difficulty::Medium || difficulty == Difficulty::Hard)
        && report.tier > difficulty
    {
        for _ in 0..10 {
            if !split_largest_cage(&solution, &mut cages) {
                break;
            }
            report = grade_puzzle(VariantKind::Killer, &givens, None, &cages);
            if report.tier <= difficulty {
                break;
            }
        }
    }

    if report.search_nodes > 1200 {
        return None;
    }

    if report.tier == difficulty {
        return Some(Puzzle {
            variant: VariantKind::Killer,
            difficulty,
            seed,
            givens,
            solution,
            regions: None,
            cages,
            report,
        });
    }

    None
}

/// 按指定变体、难度档位和 64 位确定性种子生成唯一解题目。
pub fn generate_puzzle(variant: VariantKind, difficulty: Difficulty, seed: u64) -> Puzzle {
    let mut rng = SeededRng::new(seed);

    // 按变体设定固定确定性尝试次数预算（绝不使用墙钟超时，保证跨端字节级一致）。
    let max_attempts: usize = match (variant, difficulty) {
        (VariantKind::Killer, Difficulty::Easy) => 12,
        (VariantKind::Killer, _) => 18,
        (VariantKind::Jigsaw, _) => 16,
        (VariantKind::AntiKnight, Difficulty::Expert) => 20,
        _ => 24,
    };

    for _ in 0..max_attempts {
        let attempt = if variant == VariantKind::Killer {
            try_generate_killer_puzzle(difficulty, seed, &mut rng)
        } else {
            try_generate_clue_puzzle(variant, difficulty, seed, &mut rng)
        };

        if let Some(puzzle) = attempt {
            return puzzle;
        }
    }

    // 预算耗尽时走确定性预验证备用池 + 保难度等距变换，100% 保证档位准确且绝不卡顿。
    fallback_puzzle(variant, difficulty, seed)
}

#[cfg(test)]
mod tests {
    use super::generate_puzzle;
    use crate::constraints::ConstraintSet;
    use crate::solver::count_solutions;
    use crate::types::{Difficulty, VariantKind};

    #[test]
    fn test_generate_all_20_variant_difficulty_slots() {
        let variants = [
            VariantKind::Classic,
            VariantKind::Diagonal,
            VariantKind::Killer,
            VariantKind::Jigsaw,
            VariantKind::AntiKnight,
        ];
        let difficulties = [
            Difficulty::Easy,
            Difficulty::Medium,
            Difficulty::Hard,
            Difficulty::Expert,
        ];

        for (vi, &variant) in variants.iter().enumerate() {
            for (di, &difficulty) in difficulties.iter().enumerate() {
                let seed = 2026_0000 + (vi as u64) * 100 + (di as u64);
                let puzzle = generate_puzzle(variant, difficulty, seed);

                assert_eq!(puzzle.variant, variant);
                assert_eq!(puzzle.difficulty, difficulty);
                assert_eq!(
                    puzzle.report.tier, difficulty,
                    "tier mismatch for {variant:?}/{difficulty:?}: {:?}",
                    puzzle.report
                );

                // 严格校验唯一解与终盘一致性。
                let cs = ConstraintSet::from_variant(
                    puzzle.variant,
                    puzzle.regions.as_ref(),
                    &puzzle.cages,
                );
                assert_eq!(
                    count_solutions(&puzzle.givens, &cs, 2),
                    1,
                    "non-unique puzzle for {variant:?}/{difficulty:?}"
                );
                for i in 0..81 {
                    if puzzle.givens[i] != 0 {
                        assert_eq!(puzzle.givens[i], puzzle.solution[i]);
                    }
                }

                // 杀手数独进阶/困难/专家严格为 0 明文开局。
                if variant == VariantKind::Killer && difficulty != Difficulty::Easy {
                    assert!(
                        puzzle.givens.iter().all(|&v| v == 0),
                        "Killer {difficulty:?} must have 0 givens"
                    );
                }

                // 跨调用确定性校验。
                let repeated = generate_puzzle(variant, difficulty, seed);
                assert_eq!(puzzle, repeated);
            }
        }
    }
}
