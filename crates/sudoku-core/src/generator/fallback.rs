//! Deterministic fallback pool for rare seeds that exhaust the primary attempt budget.
//!
//! Resolves a verified base puzzle for `(variant, difficulty)` from a deterministic salt sequence
//! and applies a seed-keyed difficulty-preserving isomorphism (`apply_isomorphism`), guaranteeing
//! 100% tier accuracy, cross-platform determinism, and strictly bounded runtime.

use crate::generator::transform::apply_isomorphism;
use crate::generator::{try_generate_clue_puzzle, try_generate_killer_puzzle};
use crate::model::{Difficulty, Puzzle, SeededRng, VariantKind};

/// Returns a guaranteed tier-accurate, unique-solution puzzle deterministically derived from `seed`.
pub fn fallback_puzzle(variant: VariantKind, difficulty: Difficulty, seed: u64) -> Puzzle {
    let base_salt: u64 =
        ((variant as u64) + 1) * 0x9E37_79B9 + ((difficulty as u64) + 1) * 0x517C_C1B7;

    for step in 0..500u64 {
        let probe_seed = base_salt.wrapping_add(step.wrapping_mul(0xBF58_476D));
        let mut rng = SeededRng::new(probe_seed);

        let candidate = if variant == VariantKind::Killer {
            try_generate_killer_puzzle(difficulty, probe_seed, &mut rng)
        } else {
            try_generate_clue_puzzle(variant, difficulty, probe_seed, &mut rng)
        };

        if let Some(base_puzzle) = candidate {
            return apply_isomorphism(&base_puzzle, seed);
        }
    }

    unreachable!("fallback bank must always find a verified puzzle for ({variant:?}, {difficulty:?})")
}

#[cfg(test)]
mod tests {
    use super::fallback_puzzle;
    use crate::model::{ConstraintSet, Difficulty, VariantKind};
    use crate::solver::count_solutions;

    #[test]
    fn test_fallback_all_20_slots() {
        for variant in [
            VariantKind::Classic,
            VariantKind::Diagonal,
            VariantKind::Killer,
            VariantKind::Jigsaw,
            VariantKind::AntiKnight,
        ] {
            for difficulty in [
                Difficulty::Easy,
                Difficulty::Medium,
                Difficulty::Hard,
                Difficulty::Expert,
            ] {
                let p = fallback_puzzle(variant, difficulty, 777);
                assert_eq!(p.variant, variant);
                assert_eq!(p.difficulty, difficulty);
                assert_eq!(p.report.tier, difficulty);

                let cs = ConstraintSet::from_variant(p.variant, p.regions.as_ref(), &p.cages);
                assert_eq!(count_solutions(&p.givens, &cs, 2), 1);
            }
        }
    }
}
