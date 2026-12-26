//! Deterministic fallback pool for rare seeds that exhaust the primary attempt budget.
//!
//! Resolves a verified base puzzle per `(variant, difficulty)` slot from a deterministic salt
//! sequence, caches it process-wide in a 20-slot `OnceLock` table, and derives the final puzzle
//! via a seed-keyed difficulty-preserving isomorphism (`apply_isomorphism`). This guarantees 100%
//! tier accuracy, cross-platform determinism, and instant microsecond turnaround on repeat calls.

use std::sync::OnceLock;

use crate::generator::transform::apply_isomorphism;
use crate::generator::{try_generate_clue_puzzle, try_generate_killer_puzzle};
use crate::model::{Difficulty, Puzzle, SeededRng, VariantKind};

/// Total `(VariantKind × Difficulty)` cache slots (`5 × 4 = 20`).
const FALLBACK_SLOT_COUNT: usize = 20;

/// Process-wide cache storing one verified base puzzle per `(variant, difficulty)` slot.
static FALLBACK_CACHE: [OnceLock<Puzzle>; FALLBACK_SLOT_COUNT] =
    [const { OnceLock::new() }; FALLBACK_SLOT_COUNT];

/// Maps `(variant, difficulty)` deterministically to a unique slot in `0..20`.
#[inline]
const fn slot_index(variant: VariantKind, difficulty: Difficulty) -> usize {
    (variant as usize) * 4 + (difficulty as usize)
}

/// Probes a deterministic salt sequence until a verified base puzzle for `(variant, difficulty)` is found.
fn resolve_base_puzzle(variant: VariantKind, difficulty: Difficulty) -> Puzzle {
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
            return base_puzzle;
        }
    }

    unreachable!(
        "fallback bank must always find a verified puzzle for ({variant:?}, {difficulty:?})"
    )
}

/// Returns a guaranteed tier-accurate, unique-solution puzzle deterministically derived from `seed`.
pub fn fallback_puzzle(variant: VariantKind, difficulty: Difficulty, seed: u64) -> Puzzle {
    let base = FALLBACK_CACHE[slot_index(variant, difficulty)]
        .get_or_init(|| resolve_base_puzzle(variant, difficulty));

    apply_isomorphism(base, seed)
}

#[cfg(test)]
mod tests {
    use super::fallback_puzzle;
    use crate::model::{ConstraintSet, Difficulty, VariantKind};
    use crate::solver::count_solutions;

    #[test]
    fn test_fallback_all_20_slots_and_cache_determinism() {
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
                let first = fallback_puzzle(variant, difficulty, 777);
                let second = fallback_puzzle(variant, difficulty, 777);
                assert_eq!(first, second, "cached fallback must remain deterministic");

                assert_eq!(first.variant, variant);
                assert_eq!(first.difficulty, difficulty);
                assert_eq!(first.report.tier, difficulty);

                let cs =
                    ConstraintSet::from_variant(first.variant, first.regions.as_ref(), &first.cages);
                assert_eq!(count_solutions(&first.givens, &cs, 2), 1);
            }
        }
    }
}
