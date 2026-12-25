//! 跨平台确定性伪随机数生成器（SplitMix64 + Xoshiro256++）。
//!
//! 之所以手写标准算法而不依赖外部随机库，是为了确保 `wasm32` 与未来的 `aarch64-linux-android`
//! 在相同 `u64` 种子下生成字节级完全一致的终盘、挖空顺序和变体布局。

/// 确定性伪随机数生成器（基于 Xoshiro256++）。
#[derive(Debug, Clone)]
pub struct SeededRng {
    /// Xoshiro256++ 的 256 位内部状态。
    state: [u64; 4],
}

impl SeededRng {
    /// 使用单个 64 位种子初始化生成器。
    ///
    /// 通过 SplitMix64 将 64 位输入充分扩散到 4 个 64 位状态槽中，避免全零状态或弱种子偏差。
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

    /// 生成下一个 64 位无符号随机整数。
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

    /// 在 `[0, upper)` 区间内采用拒绝采样生成无偏随机索引。
    pub fn gen_range(&mut self, upper: usize) -> usize {
        debug_assert!(upper > 0, "gen_range upper bound must be positive");
        let bound = upper as u64;

        // 计算可整除区间的余数阈值，消除简单取模带来的低位偏差。
        let threshold = bound.wrapping_neg() % bound;

        loop {
            let v = self.next_u64();
            if v >= threshold {
                return (v % bound) as usize;
            }
        }
    }

    /// 使用 Fisher-Yates 算法原地打乱切片顺序。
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
