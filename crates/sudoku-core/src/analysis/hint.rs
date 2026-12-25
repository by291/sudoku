//! Stateless, placement-oriented smart hint engine.
//!
//! Every call takes only the immutable `Puzzle` and the player's current placed digits:
//! 1. Reports `MistakeFound` immediately if any user entry contradicts the unique solution.
//! 2. Returns `AlreadySolved` when all 81 cells are filled accurately.
//! 3. Internally chains L1–L3 candidate eliminations until a concrete placement is unlocked
//!    (`LogicalPlacement`), or reveals the most constrained cell (`RevealCell`) beyond L3.

use crate::model::{ConstraintSet, Hint, HintKind, Puzzle, TechniqueId, digit_bit};
use crate::solver::{compute_candidates, find_next_logic_step};

/// Returns the user-facing Chinese display label for a deduced technique.
fn technique_label(t: TechniqueId) -> &'static str {
    match t {
        TechniqueId::NakedSingle => "唯一余数法",
        TechniqueId::HiddenSingle => "排除法",
        TechniqueId::KillerCageSingle => "杀手笼余数法",
        TechniqueId::KillerCagePruning => "杀手笼组合剪枝",
        TechniqueId::PointingClaiming => "区块摒除",
        TechniqueId::NakedPair => "显性数对",
        TechniqueId::HiddenPair => "隐性数对",
        TechniqueId::KillerRuleOf45 => "杀手 45 法则",
        TechniqueId::NakedTriple => "显性三数组",
        TechniqueId::HiddenTriple => "隐性三数组",
        TechniqueId::XWing => "X-Wing 矩形排除",
        TechniqueId::XYWing => "XY-Wing 翼型排除",
        TechniqueId::Swordfish => "Swordfish 三链列",
        TechniqueId::Skyscraper => "摩天楼 / 双弦风筝",
        TechniqueId::UniqueRectangle => "唯一矩形",
        TechniqueId::XYChain => "XY-Chain 链式推理",
    }
}

/// Formats a 0-based cell index as a 1-based Chinese row/column description.
fn format_cell(cell: usize) -> String {
    format!("第 {} 行第 {} 列", cell / 9 + 1, cell % 9 + 1)
}

/// Computes a stateless, two-stage placement hint for `current_board`.
pub fn get_hint(puzzle: &Puzzle, current_board: &[u8; 81]) -> Hint {
    // 1. Validate existing user entries against the known unique solution first.
    let mut wrong_cells = Vec::new();
    for cell in 0..81 {
        let val = current_board[cell];
        if val != 0 && val != puzzle.solution[cell] {
            wrong_cells.push(cell);
        }
    }

    if !wrong_cells.is_empty() {
        return Hint {
            detail: HintKind::MistakeFound { wrong_cells },
        };
    }

    // 2. Short-circuit cleanly on an already completed valid board.
    if !current_board.contains(&0) {
        return Hint {
            detail: HintKind::AlreadySolved,
        };
    }

    // 3. Chain L1–L3 logical deductions until a concrete digit placement is unlocked.
    let constraints =
        ConstraintSet::from_variant(puzzle.variant, puzzle.regions.as_ref(), &puzzle.cages);

    let Some(mut candidates) = compute_candidates(current_board, &constraints) else {
        let fallback_cell = current_board.iter().position(|&v| v == 0).unwrap_or(0);
        return Hint {
            detail: HintKind::RevealCell {
                target_cell: fallback_cell,
                value: puzzle.solution[fallback_cell],
            },
        };
    };

    let mut prerequisite_techniques: Vec<TechniqueId> = Vec::new();
    let mut focus_cells: Vec<usize> = Vec::new();

    for _ in 0..32 {
        let Some(step) = find_next_logic_step(current_board, &candidates, &constraints) else {
            break;
        };

        if let Some((target_cell, value)) = step.placement {
            for c in step.focus_cells {
                if !focus_cells.contains(&c) {
                    focus_cells.push(c);
                }
            }
            if !focus_cells.contains(&target_cell) {
                focus_cells.push(target_cell);
            }

            let summary = if prerequisite_techniques.is_empty() {
                format!(
                    "观察高亮区域，利用「{}」可以直接确定{}的数字。",
                    technique_label(step.technique),
                    format_cell(target_cell)
                )
            } else {
                let first_pre = technique_label(prerequisite_techniques[0]);
                format!(
                    "先结合「{}」收窄候选数，再用「{}」即可确定{}的数字。",
                    first_pre,
                    technique_label(step.technique),
                    format_cell(target_cell)
                )
            };

            return Hint {
                detail: HintKind::LogicalPlacement {
                    primary_technique: step.technique,
                    prerequisite_techniques,
                    summary,
                    focus_cells,
                    target_cell,
                    value,
                },
            };
        }

        if !prerequisite_techniques.contains(&step.technique) {
            prerequisite_techniques.push(step.technique);
        }
        for c in step.focus_cells {
            if !focus_cells.contains(&c) {
                focus_cells.push(c);
            }
        }
        for (cell, digit) in step.eliminations {
            candidates[cell] &= !digit_bit(digit);
        }
    }

    // 4. Beyond L3 logic: reveal the empty cell with the fewest remaining candidates.
    let mut best_cell = 0usize;
    let mut best_cnt = 10u32;
    for cell in 0..81 {
        if current_board[cell] == 0 {
            let cnt = candidates[cell].count_ones();
            if cnt < best_cnt {
                best_cnt = cnt;
                best_cell = cell;
            }
        }
    }

    Hint {
        detail: HintKind::RevealCell {
            target_cell: best_cell,
            value: puzzle.solution[best_cell],
        },
    }
}

#[cfg(test)]
mod tests {
    use super::get_hint;
    use crate::model::{
        ConstraintSet, Difficulty, DifficultyReport, HintKind, Puzzle, VariantKind,
    };
    use crate::solver::solve_with_stats;

    fn parse_board(s: &str) -> [u8; 81] {
        let digits: Vec<u8> = s
            .bytes()
            .filter(|b| b.is_ascii_digit() || *b == b'.')
            .map(|b| if b == b'.' { 0 } else { b - b'0' })
            .collect();
        digits.try_into().expect("board string must have 81 cells")
    }

    fn make_classic_puzzle(givens_str: &str) -> Puzzle {
        let givens = parse_board(givens_str);
        let constraints = ConstraintSet::from_variant(VariantKind::Classic, None, &[]);
        let (solution, _) = solve_with_stats(&givens, &constraints).expect("valid puzzle");

        Puzzle {
            variant: VariantKind::Classic,
            difficulty: Difficulty::Medium,
            seed: 1,
            givens,
            solution,
            regions: None,
            cages: Vec::new(),
            report: DifficultyReport {
                tier: Difficulty::Medium,
                score: 10,
                max_logic_tier: 2,
                requires_search: false,
                backtracks: 0,
                search_nodes: 0,
            },
        }
    }

    #[test]
    fn test_hint_detects_mistakes_first() {
        let puzzle = make_classic_puzzle(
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

        let mut board = puzzle.givens;
        board[2] = 9;

        let hint = get_hint(&puzzle, &board);
        match hint.detail {
            HintKind::MistakeFound { wrong_cells } => assert_eq!(wrong_cells, vec![2]),
            other => panic!("expected MistakeFound, got {other:?}"),
        }
    }

    #[test]
    fn test_hint_already_solved() {
        let puzzle = make_classic_puzzle(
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

        let hint = get_hint(&puzzle, &puzzle.solution);
        assert_eq!(hint.detail, HintKind::AlreadySolved);
    }

    #[test]
    fn test_hint_chains_eliminations_to_placement() {
        let puzzle = make_classic_puzzle(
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

        let mut board = puzzle.givens;
        let mut saw_prerequisite_chain = false;

        for _ in 0..81 {
            if !board.contains(&0) {
                break;
            }
            let hint = get_hint(&puzzle, &board);
            match hint.detail {
                HintKind::LogicalPlacement {
                    prerequisite_techniques,
                    target_cell,
                    value,
                    ..
                } => {
                    assert_eq!(board[target_cell], 0);
                    assert_eq!(value, puzzle.solution[target_cell]);
                    if !prerequisite_techniques.is_empty() {
                        saw_prerequisite_chain = true;
                    }
                    board[target_cell] = value;
                }
                HintKind::RevealCell { target_cell, value } => {
                    assert_eq!(board[target_cell], 0);
                    assert_eq!(value, puzzle.solution[target_cell]);
                    board[target_cell] = value;
                }
                other => panic!("unexpected hint {other:?}"),
            }
        }

        assert_eq!(board, puzzle.solution);
        assert!(saw_prerequisite_chain);
    }
}
