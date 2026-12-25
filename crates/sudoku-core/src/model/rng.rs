//! Cross-platform deterministic PRNG (SplitMix64 seeding + Xoshiro256++).
//!
//! Implementing a self-contained standard algorithm guarantees byte-identical
//! boards, clue-digging orders, and variant layouts across `wasm32` and future
//! `aarch64-linux-android` targets for the same `u64` seed.

/// Deterministic pseudo-random number generator backed by Xoshiro256++.
#[derive(Debug, Clone)]
pub struct SeededRng {
    /// Four 64-bit state words for Xoshiro256++.
    state: [u64; 4],
}

impl SeededRng {
    /// Initializes the 256-bit generator state from a single `u64` seed.
    ///
    /// Uses SplitMix64 to diffuse low-entropy or zero seeds across all four state lanes.
    pub fn new(seed: u64) -> Self {
        let mut sm = seed;
        let mut state = [0u64; 4];

        for slot in &mut state {
            sm = sm.wrapping_add(0x9E37_79B9_7F4A_7C15);
            let mut z = sm;
            z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
            z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
            *slot = z ^ (z >> 31);
        }

        Self { state }
    }

    /// Advances the generator and returns the next 64-bit unsigned integer.
    #[inline]
    pub fn next_u64(&mut self) -> u64 {
        let result = self.state[0]
            .wrapping_add(self.state[3])
            .rotate_left(23)
            .wrapping_add(self.state[0]);

        let t = self.state[1] << 17;

        self.state[2] ^= self.state[0];
        self.state[3] ^= self.state[1];
        self.state[1] ^= self.state[2];
        self.state[0] ^= self.state[3];

        self.state[2] ^= t;
        self.state[3] = self.state[3].rotate_left(45);

        result
    }

    /// Samples an unbiased integer in `[0, upper)` using rejection sampling.
    pub fn gen_range(&mut self, upper: usize) -> usize {
        debug_assert!(upper > 0, "gen_range upper bound must be positive");
        let bound = upper as u64;

        // Reject values below `2^64 mod bound` to eliminate modulo bias.
        let threshold = bound.wrapping_neg() % bound;

        loop {
            let value = self.next_u64();
            if value >= threshold {
                return (value % bound) as usize;
            }
        }
    }

    /// Shuffles a mutable slice in place using the Fisher-Yates algorithm.
    pub fn shuffle<T>(&mut self, slice: &mut [T]) {
        let len = slice.len();
        if len <= 1 {
            return;
        }

        for i in (1..len).rev() {
            let j = self.gen_range(i + 1);
            slice.swap(i, j);
        }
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
