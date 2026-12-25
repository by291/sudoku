//! 预验证确定性备用种子池。
//!
//! 当极少数随机种子耗尽主生成预算时，从固定基准种子组中确定性地获取一道
//! 严格匹配目标 `(variant, difficulty)` 的预验证题目，再施加由原 `seed` 驱动的
//! 保难度等距变换（`apply_isomorphism`），保证 100% 档位准确且跨端同种子字节级一致。

use crate::generator::{try_generate_clue_puzzle, try_generate_killer_puzzle};
use crate::rng::SeededRng;
use crate::transform::apply_isomorphism;
use crate::types::{Difficulty, Puzzle, VariantKind};

/// 为指定 `(variant, difficulty)` 确定性地从基准种子空间构造一局严格匹配档位的母题，
/// 再叠加基于用户 `seed` 的保难度对称/数字重排变换。
pub fn fallback_puzzle(variant: VariantKind, difficulty: Difficulty, seed: u64) -> Puzzle {
    // 基准盐值仅由 (variant, difficulty) 决定，确保搜索路径完全确定且经过单元测试覆盖。
    let base_salt: u64 = ((variant as u64) + 1) * 0x9E37_79B9 + ((difficulty as u64) + 1) * 0x517C_C1B7;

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
    use crate::constraints::ConstraintSet;
    use crate::solver::count_solutions;
    use crate::types::{Difficulty, VariantKind};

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
