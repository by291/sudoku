//! Cross-platform deterministic PRNG backed by `rand_xoshiro::Xoshiro256PlusPlus`.
//!
//! Uses `rand` with `default-features = false` (zero OS-RNG dependency) so identical `u64`
//! seeds produce byte-identical boards and layouts across `wasm32` and future Android targets.

use rand::{Rng, SeedableRng, seq::SliceRandom};
use rand_xoshiro::Xoshiro256PlusPlus;

/// Thin deterministic PRNG facade over `rand_xoshiro::Xoshiro256PlusPlus`.
#[derive(Debug, Clone)]
pub struct SeededRng {
    inner: Xoshiro256PlusPlus,
}

impl SeededRng {
    /// Initializes the 256-bit Xoshiro256++ generator state from a single `u64` seed.
    pub fn new(seed: u64) -> Self {
        Self {
            inner: Xoshiro256PlusPlus::seed_from_u64(seed),
        }
    }

    /// Advances the generator and returns the next 64-bit unsigned integer.
    #[inline]
    pub fn next_u64(&mut self) -> u64 {
        self.inner.random()
    }

    /// Samples an unbiased integer in `[0, upper)`.
    #[inline]
    pub fn gen_range(&mut self, upper: usize) -> usize {
        debug_assert!(upper > 0, "gen_range upper bound must be positive");
        self.inner.random_range(0..upper)
    }

    /// Shuffles a mutable slice in place using `rand`'s Fisher-Yates implementation.
    #[inline]
    pub fn shuffle<T>(&mut self, slice: &mut [T]) {
        slice.shuffle(&mut self.inner);
    }
}

#[cfg(test)]
mod tests {
    use super::SeededRng;

    #[test]
    fn test_rng_deterministic() {
        let mut a = SeededRng::new(42);
        let mut b = SeededRng::new(42);

        for _ in 0..64 {
            assert_eq!(a.next_u64(), b.next_u64());
        }

        let mut list_a = [1, 2, 3, 4, 5, 6, 7, 8, 9];
        let mut list_b = [1, 2, 3, 4, 5, 6, 7, 8, 9];
        a.shuffle(&mut list_a);
        b.shuffle(&mut list_b);
        assert_eq!(list_a, list_b);
    }
}
