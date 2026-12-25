//! 双轨混合难度分级器（L1–L3 逻辑阶梯 + MRV 搜索复杂度指标）。
//!
//! 评分流程：
//! 1. 不提前查看答案，按 L1 → L2 → L3 阶梯循环推进人类逻辑推演，记录最高层级与加权得分；
//! 2. 若逻辑层推不动且盘面仍未解完，转入位运算 MRV 精确搜索，统计 `backtracks` 与 `search_nodes`；
//! 3. 综合两个维度的指标，映射到 `Easy / Medium / Hard / Expert` 四档。

use crate::constraints::{ConstraintSet, digit_bit};
use crate::logic::find_next_logic_step;
use crate::solver::{compute_candidates, solve_with_stats};
use crate::types::{Cage, Difficulty, DifficultyReport, VariantKind};

/// 将一步落子同步到盘面与候选掩码（同时消除全部 `peers` 对应候选位）。
pub(crate) fn apply_placement(
    board: &mut [u8; 81],
    candidates: &mut [u16; 81],
    cell: usize,
    digit: u8,
    constraints: &ConstraintSet,
) {
    let bit = digit_bit(digit);
    board[cell] = digit;
    candidates[cell] = bit;

    let mut peers = constraints.peers(cell);
    while peers != 0 {
        let peer = peers.trailing_zeros() as usize;
        peers &= peers - 1;
        candidates[peer] &= !bit;
    }
}

/// 对一道合法题目进行双轨混合难度评定（不预先读取答案）。
pub fn grade_puzzle(
    variant: VariantKind,
    givens: &[u8; 81],
    regions: Option<&[u8; 81]>,
    cages: &[Cage],
) -> DifficultyReport {
    let constraints = ConstraintSet::from_variant(variant, regions, cages);
    let mut board = *givens;
    let Some(mut candidates) = compute_candidates(&board, &constraints) else {
        // 理论上只应对合法题目定级；非法盘面保底返回最高分避免崩溃。
        return DifficultyReport {
            tier: Difficulty::Expert,
            score: 9999,
            max_logic_tier: 3,
            requires_search: true,
            backtracks: 999,
            search_nodes: 9999,
        };
    };

    let mut max_logic_tier = 1u8;
    let mut l1_steps = 0u32;
    let mut l2_steps = 0u32;
    let mut l3_steps = 0u32;

    // 1. 人类逻辑推演阶段：持续寻找并应用 L1–L3 步骤。
    while board.contains(&0) {
        let Some(step) = find_next_logic_step(&board, &candidates, &constraints) else {
            break;
        };

        if step.tier > max_logic_tier {
            max_logic_tier = step.tier;
        }

        match step.tier {
            1 => l1_steps += 1,
            2 => l2_steps += 1,
            _ => l3_steps += 1,
        }

        if let Some((cell, digit)) = step.placement {
            apply_placement(&mut board, &mut candidates, cell, digit, &constraints);
        } else {
            for (cell, digit) in step.eliminations {
                candidates[cell] &= !digit_bit(digit);
            }
        }
    }

    // 2. 若逻辑层未完全解完，进入 MRV 搜索收集分支复杂度。
    let remaining_empty = board.iter().filter(|&&v| v == 0).count() as u32;
    let mut requires_search = false;
    let mut backtracks = 0u32;
    let mut search_nodes = 0u32;

    if remaining_empty > 0 {
        requires_search = true;
        if let Some((_, stats)) = solve_with_stats(&board, &constraints) {
            backtracks = stats.backtracks;
            search_nodes = stats.search_nodes;
        }
    }

    // 3. 综合量化得分与四档难度映射。
    let logic_score = l1_steps + l2_steps * 12 + l3_steps * 35;
    let search_score = if requires_search {
        60 + remaining_empty * 2 + backtracks * 15 + search_nodes * 4
    } else {
        0
    };
    let score = logic_score + search_score;

    let tier = classify_tier(
        variant,
        max_logic_tier,
        l2_steps,
        l3_steps,
        requires_search,
        backtracks,
        search_nodes,
        remaining_empty,
    );

    DifficultyReport {
        tier,
        score,
        max_logic_tier,
        requires_search,
        backtracks,
        search_nodes,
    }
}

/// 按变体与双轨指标将局面准确划分到 4 个难度档位。
#[allow(clippy::too_many_arguments)]
fn classify_tier(
    variant: VariantKind,
    max_logic_tier: u8,
    l2_steps: u32,
    l3_steps: u32,
    requires_search: bool,
    backtracks: u32,
    search_nodes: u32,
    remaining_empty: u32,
) -> Difficulty {
    // 严格遵守设计文档定义：
    // - Easy：纯 L1 即可解完，0 回溯；
    // - Medium：需要 L2 技巧，0 回溯；
    // - Hard：需要 L3 技巧（0 回溯），或在 L2 后仅需轻量分支搜索；
    // - Expert：高阶多步组合或中高强度约束搜索联动。
    if !requires_search {
        return match max_logic_tier {
            1 => Difficulty::Easy,
            2 => {
                // 杀手数独中大量 45 法则与多格组合联动可达到 Hard 体感。
                if variant == VariantKind::Killer && l2_steps >= 20 {
                    Difficulty::Hard
                } else {
                    Difficulty::Medium
                }
            }
            _ => {
                if l3_steps >= 4 {
                    Difficulty::Expert
                } else {
                    Difficulty::Hard
                }
            }
        };
    }

    // 进入搜索层后，区分“浅层联动（Hard）”与“深层多步推演（Expert）”。
    let is_expert = match variant {
        VariantKind::Killer => backtracks >= 6 || search_nodes >= 18 || remaining_empty >= 42,
        _ => backtracks >= 4 || search_nodes >= 12 || remaining_empty >= 38,
    };

    if is_expert {
        Difficulty::Expert
    } else {
        Difficulty::Hard
    }
}

#[cfg(test)]
mod tests {
    use super::grade_puzzle;
    use crate::types::{Difficulty, VariantKind};

    fn parse_board(s: &str) -> [u8; 81] {
        let digits: Vec<u8> = s
            .bytes()
            .filter(|b| b.is_ascii_digit() || *b == b'.')
            .map(|b| if b == b'.' { 0 } else { b - b'0' })
            .collect();
        digits.try_into().expect("board string must have 81 cells")
    }

    #[test]
    fn test_grader_separates_all_four_tiers() {
        // 1. 纯 L1 入门题
        let easy = parse_board(
            "530070000\
             600195000\
             098000060\
             800060003\
             400803001\
             700020006\
             060000280\
             000419005\
             000080079",
        );
        let easy_report = grade_puzzle(VariantKind::Classic, &easy, None, &[]);
        assert_eq!(easy_report.tier, Difficulty::Easy);
        assert_eq!(easy_report.max_logic_tier, 1);
        assert!(!easy_report.requires_search);

        // 2. 需 L2 区块/数对的进阶题（0 回溯）
        let medium = parse_board(
            "300200000\
             000107000\
             706030500\
             070009080\
             900020004\
             010800050\
             009040301\
             000702000\
             000008006",
        );
        let medium_report = grade_puzzle(VariantKind::Classic, &medium, None, &[]);
        assert_eq!(medium_report.tier, Difficulty::Medium, "got {medium_report:?}");
        assert_eq!(medium_report.max_logic_tier, 2);
        assert!(!medium_report.requires_search);
        assert!(medium_report.score > easy_report.score);

        // 3. 需 L3（X-Wing / 三数组）或浅层分支搜索的困难题
        let hard = parse_board(
            "100000569\
             492056108\
             056109240\
             009640801\
             064010000\
             218035604\
             040500016\
             905061402\
             621000005",
        );
        let hard_report = grade_puzzle(VariantKind::Classic, &hard, None, &[]);
        assert_eq!(hard_report.tier, Difficulty::Hard, "got {hard_report:?}");

        // 4. 专家高难局（Arto Inkala 知名难题）
        let expert = parse_board(
            "800000000\
             003600000\
             070090200\
             050007000\
             000045700\
             000100030\
             001000068\
             008500010\
             090000400",
        );
        let expert_report = grade_puzzle(VariantKind::Classic, &expert, None, &[]);
        assert_eq!(expert_report.tier, Difficulty::Expert, "got {expert_report:?}");
        assert!(expert_report.requires_search);
        assert!(expert_report.score > medium_report.score);
    }
}
