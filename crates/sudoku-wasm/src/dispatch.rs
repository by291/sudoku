//! Re-exports the shared `camelCase` protocol dispatchers from `sudoku-core` and keeps
//! WASM-facing JSON wire contract regression tests verified under `cargo test -p sudoku-wasm`.

pub use sudoku_core::dispatch::{
    GenerateRequest, HintRequest, SolveRequest, SolveResponse, dispatch_generate, dispatch_hint,
    dispatch_solve, validate_variant_constraints,
};

#[cfg(test)]
mod tests {
    use super::{
        GenerateRequest, HintRequest, SolveRequest, dispatch_generate, dispatch_hint,
        dispatch_solve,
    };
    use sudoku_core::{
        Cage, Difficulty, Hint, HintElimination, HintKind, HintLink, TechniqueId, VariantKind,
    };

    #[test]
    fn test_dispatch_round_trip_and_camel_case_wire_contract() {
        let puzzle = dispatch_generate(GenerateRequest {
            variant: VariantKind::Killer,
            difficulty: Difficulty::Medium,
            seed: 20261225,
        });
        assert_eq!(puzzle.variant, VariantKind::Killer);
        assert_eq!(puzzle.difficulty, Difficulty::Medium);
        assert_eq!(puzzle.report.tier, Difficulty::Medium);

        // Verify Puzzle.report serializes strictly in camelCase.
        let puzzle_json = serde_json::to_value(&puzzle).expect("serializable puzzle");
        assert!(puzzle_json["report"]["maxLogicTier"].is_number());
        assert!(puzzle_json["report"]["requiresSearch"].is_boolean());
        assert!(puzzle_json["report"]["searchNodes"].is_number());
        assert!(puzzle_json["report"].get("max_logic_tier").is_none());

        // Verify HintRequest deserializes `currentBoard` in camelCase.
        let hint_req_json = serde_json::json!({
            "puzzle": puzzle_json,
            "currentBoard": puzzle.givens.as_slice(),
        });
        let parsed_req: HintRequest =
            serde_json::from_value(hint_req_json).expect("camelCase HintRequest deserializes");
        let hint = dispatch_hint(parsed_req).expect("hint succeeds");
        let hint_json = serde_json::to_value(&hint).expect("serializable hint");
        assert!(hint_json["detail"]["kind"].is_string());

        // Verify HintKind keeps PascalCase tags while serializing struct variant fields in camelCase.
        let logical_hint = Hint {
            detail: HintKind::LogicalPlacement {
                primary_technique: TechniqueId::NakedSingle,
                prerequisite_techniques: vec![TechniqueId::XYWing],
                focus_cells: vec![1, 2],
                target_cell: 2,
                value: 9,
                eliminations: vec![HintElimination { cell: 3, digit: 4 }],
                links: vec![HintLink {
                    from_cell: 1,
                    from_digit: Some(4),
                    to_cell: 2,
                    to_digit: None,
                    strong: true,
                }],
            },
        };
        let logical_json = serde_json::to_value(&logical_hint).expect("serializable logical hint");
        assert_eq!(logical_json["detail"]["kind"], "LogicalPlacement");
        assert_eq!(logical_json["detail"]["primaryTechnique"], "NakedSingle");
        assert_eq!(
            logical_json["detail"]["prerequisiteTechniques"],
            serde_json::json!(["XYWing"])
        );
        assert_eq!(logical_json["detail"]["focusCells"], serde_json::json!([1, 2]));
        assert_eq!(logical_json["detail"]["targetCell"], 2);
        assert_eq!(logical_json["detail"]["links"][0]["fromCell"], 1);
        assert_eq!(logical_json["detail"]["links"][0]["fromDigit"], 4);
        assert_eq!(logical_json["detail"]["links"][0]["toCell"], 2);
        assert!(logical_json["detail"]["links"][0]["toDigit"].is_null());
        assert!(logical_json["detail"].get("target_cell").is_none());

        let mistake_json = serde_json::to_value(Hint {
            detail: HintKind::MistakeFound {
                wrong_cells: vec![7],
            },
        })
        .expect("serializable mistake hint");
        assert_eq!(mistake_json["detail"]["kind"], "MistakeFound");
        assert_eq!(mistake_json["detail"]["wrongCells"], serde_json::json!([7]));

        let reveal_json = serde_json::to_value(Hint {
            detail: HintKind::RevealCell {
                target_cell: 5,
                value: 3,
            },
        })
        .expect("serializable reveal hint");
        assert_eq!(reveal_json["detail"]["kind"], "RevealCell");
        assert_eq!(reveal_json["detail"]["targetCell"], 5);

        // Verify SolveResponse serializes `solutionCount` in camelCase.
        let solved = dispatch_solve(SolveRequest {
            variant: VariantKind::Killer,
            board: puzzle.givens,
            regions: None,
            cages: puzzle.cages,
        })
        .expect("solve succeeds");
        let solved_json = serde_json::to_value(&solved).expect("serializable solve response");
        assert_eq!(solved_json["solutionCount"], 1);
        assert_eq!(solved.solution, Some(puzzle.solution.to_vec()));
    }

    #[test]
    fn test_invalid_variant_payloads_return_clean_errors() {
        let empty = [0u8; 81];

        assert!(
            dispatch_solve(SolveRequest {
                variant: VariantKind::Jigsaw,
                board: empty,
                regions: None,
                cages: vec![],
            })
            .is_err()
        );

        assert!(
            dispatch_solve(SolveRequest {
                variant: VariantKind::Jigsaw,
                board: empty,
                regions: Some([9u8; 81]),
                cages: vec![],
            })
            .is_err()
        );

        assert!(
            dispatch_solve(SolveRequest {
                variant: VariantKind::Killer,
                board: empty,
                regions: None,
                cages: vec![Cage {
                    cells: vec![0, 99],
                    sum: 10,
                }],
            })
            .is_err()
        );

        assert!(
            dispatch_solve(SolveRequest {
                variant: VariantKind::Killer,
                board: empty,
                regions: None,
                cages: vec![
                    Cage {
                        cells: vec![0, 1],
                        sum: 9,
                    },
                    Cage {
                        cells: vec![1, 2],
                        sum: 11,
                    },
                ],
            })
            .is_err()
        );

        assert!(
            dispatch_solve(SolveRequest {
                variant: VariantKind::Killer,
                board: empty,
                regions: None,
                cages: vec![Cage {
                    cells: vec![3, 3],
                    sum: 8,
                }],
            })
            .is_err()
        );

        assert!(
            dispatch_solve(SolveRequest {
                variant: VariantKind::Killer,
                board: empty,
                regions: None,
                cages: vec![Cage {
                    cells: vec![0, 1],
                    sum: 46,
                }],
            })
            .is_err()
        );
    }
}
