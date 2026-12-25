//! 统一变体约束图建模（通用互斥组 `houses` + 位图邻居 `peers` + 杀手笼子组合表）。
//!
//! 通过将行、列、标准宫、锯齿不规则宫、主对角线抽象为 9 格 `houses`，
//! 并将无马步的日字格邻居并入 `[u128; 81]` 位图，所有 5 种变体得以共享同一套求解与逻辑推演内核。

use std::sync::OnceLock;

use crate::types::{Cage, VariantKind};

/// 全部 9 个数字 `1..=9` 的候选数全集掩码（低 9 位全 1）。
pub const ALL_DIGITS_MASK: u16 = 0b1_1111_1111;

/// 国际象棋骑士（马步）的 8 个相对位移。
const KNIGHT_OFFSETS: [(isize, isize); 8] = [
    (-2, -1),
    (-2, 1),
    (-1, -2),
    (-1, 2),
    (1, -2),
    (1, 2),
    (2, -1),
    (2, 1),
];

/// 将数字 `d ∈ 1..=9` 转换为单比特掩码。
#[inline]
pub const fn digit_bit(d: u8) -> u16 {
    1u16 << (d - 1)
}

/// 从单比特掩码还原数字 `1..=9`（调用方需保证仅有一位为 1）。
#[inline]
pub const fn bit_to_digit(bit: u16) -> u8 {
    bit.trailing_zeros() as u8 + 1
}

/// 静态预计算的杀手笼子合法数字组合表：`table[len][sum]` 存放所有长度 `len`、和为 `sum` 的 9 位掩码。
fn cage_combo_table() -> &'static Vec<Vec<Vec<u16>>> {
    static TABLE: OnceLock<Vec<Vec<Vec<u16>>>> = OnceLock::new();

    TABLE.get_or_init(|| {
        // len 范围 0..=9，sum 范围 0..=45（1+2+...+9 = 45）。
        let mut table = vec![vec![Vec::new(); 46]; 10];

        // 枚举全部 2^9 - 1 个非空数字子集，按基数与数字之和分桶。
        for mask in 1u16..=ALL_DIGITS_MASK {
            let len = mask.count_ones() as usize;
            let mut sum = 0usize;

            for d in 1..=9u8 {
                if (mask & digit_bit(d)) != 0 {
                    sum += d as usize;
                }
            }

            table[len][sum].push(mask);
        }

        table
    })
}

/// 5 种数独变体共享的约束集合。
#[derive(Debug, Clone)]
pub struct ConstraintSet {
    variant: VariantKind,
    houses: Vec<Vec<usize>>,
    cell_houses: [Vec<usize>; 81],
    peers: [u128; 81],
    cages: Vec<Cage>,
    cell_cage: [Option<usize>; 81],
}

impl ConstraintSet {
    /// 根据变体类型、可选锯齿分区表和杀手笼子列表构造完整约束图。
    pub fn from_variant(
        variant: VariantKind,
        regions: Option<&[u8; 81]>,
        cages: &[Cage],
    ) -> Self {
        let mut houses: Vec<Vec<usize>> = Vec::with_capacity(29);

        // 1. 添加所有变体共有的 9 行与 9 列互斥组。
        for r in 0..9 {
            houses.push((0..9).map(|c| r * 9 + c).collect());
        }

        for c in 0..9 {
            houses.push((0..9).map(|r| r * 9 + c).collect());
        }

        // 2. 添加 9 个宫互斥组：锯齿变体按 `regions` 分组，其余变体按标准 3×3 宫分组。
        if variant == VariantKind::Jigsaw {
            let region_map = regions.expect("Jigsaw variant requires a 9-region partition map");
            let mut region_groups: [Vec<usize>; 9] = std::array::from_fn(|_| Vec::with_capacity(9));

            for (cell, &rid) in region_map.iter().enumerate() {
                assert!(rid < 9, "region id must be in 0..9, got {rid}");
                region_groups[rid as usize].push(cell);
            }

            for group in region_groups {
                assert_eq!(group.len(), 9, "each Jigsaw region must contain 9 cells");
                houses.push(group);
            }
        } else {
            for br in 0..3 {
                for bc in 0..3 {
                    let mut box_cells = Vec::with_capacity(9);
                    for dr in 0..3 {
                        for dc in 0..3 {
                            box_cells.push((br * 3 + dr) * 9 + (bc * 3 + dc));
                        }
                    }
                    houses.push(box_cells);
                }
            }
        }

        // 3. 对角线数独额外加入两条主对角线（均包含 9 格，天然构成完整 House）。
        if variant == VariantKind::Diagonal {
            houses.push((0..9).map(|i| i * 9 + i).collect());
            houses.push((0..9).map(|i| i * 9 + (8 - i)).collect());
        }

        // 4. 反向建立 `cell -> houses` 映射，并汇总每个格子的 `u128` 邻居位图。
        let mut cell_houses: [Vec<usize>; 81] = std::array::from_fn(|_| Vec::with_capacity(5));
        let mut peers = [0u128; 81];

        for (house_idx, house) in houses.iter().enumerate() {
            let mut house_mask = 0u128;
            for &cell in house {
                house_mask |= 1u128 << cell;
                cell_houses[cell].push(house_idx);
            }

            for &cell in house {
                peers[cell] |= house_mask & !(1u128 << cell);
            }
        }

        // 5. 无马步数独额外将合法日字格邻居并入 `peers`（注意：马步是两两互斥而非 9 格 House）。
        if variant == VariantKind::AntiKnight {
            for r in 0..9isize {
                for c in 0..9isize {
                    let cell = (r * 9 + c) as usize;
                    for (dr, dc) in KNIGHT_OFFSETS {
                        let nr = r + dr;
                        let nc = c + dc;
                        if (0..9).contains(&nr) && (0..9).contains(&nc) {
                            let peer = (nr * 9 + nc) as usize;
                            peers[cell] |= 1u128 << peer;
                        }
                    }
                }
            }
        }

        // 6. 杀手数独记录算术笼子，并将同笼格子也纳入直接互斥邻居（笼内数字不可重复）。
        let mut cell_cage = [None; 81];
        let owned_cages: Vec<Cage> = if variant == VariantKind::Killer {
            for (cage_idx, cage) in cages.iter().enumerate() {
                let mut cage_mask = 0u128;
                for &cell in &cage.cells {
                    cage_mask |= 1u128 << cell;
                    cell_cage[cell] = Some(cage_idx);
                }

                for &cell in &cage.cells {
                    peers[cell] |= cage_mask & !(1u128 << cell);
                }
            }
            cages.to_vec()
        } else {
            Vec::new()
        };

        Self {
            variant,
            houses,
            cell_houses,
            peers,
            cages: owned_cages,
            cell_cage,
        }
    }

    /// 返回所有 9 格互斥组（行、列、宫/锯齿区，以及对角线变体的 2 条主对角线）。
    pub fn houses(&self) -> &[Vec<usize>] {
        &self.houses
    }

    /// 返回包含指定格子的所有 `house` 下标。
    pub fn houses_of(&self, cell: usize) -> &[usize] {
        &self.cell_houses[cell]
    }

    /// 返回指定格子的全部直接互斥邻居位图（不包含自身）。
    #[inline]
    pub fn peers(&self, cell: usize) -> u128 {
        self.peers[cell]
    }

    /// 返回当前变体类型。
    #[inline]
    pub fn variant(&self) -> VariantKind {
        self.variant
    }

    /// 返回所有杀手笼子定义（非杀手变体为空切片）。
    pub fn cages(&self) -> &[Cage] {
        &self.cages
    }

    /// 查询某格所属的杀手笼子下标。
    #[inline]
    pub fn cell_cage(&self, cell: usize) -> Option<usize> {
        self.cell_cage[cell]
    }

    /// O(1) 查询满足 `(len 格不重复数字, 和为 sum)` 的所有合法数字集合掩码。
    pub fn cage_combos(len: usize, sum: u8) -> &'static [u16] {
        let table = cage_combo_table();
        if len >= table.len() || (sum as usize) >= table[len].len() {
            return &[];
        }

        &table[len][sum as usize]
    }
}

#[cfg(test)]
mod tests {
    use super::ConstraintSet;
    use crate::types::VariantKind;

    #[test]
    fn test_constraint_house_and_peer_counts() {
        let classic = ConstraintSet::from_variant(VariantKind::Classic, None, &[]);
        assert_eq!(classic.houses().len(), 27);
        for cell in 0..81 {
            assert_eq!(classic.peers(cell).count_ones(), 20);
        }

        let diagonal = ConstraintSet::from_variant(VariantKind::Diagonal, None, &[]);
        assert_eq!(diagonal.houses().len(), 29);
        // 中心格 (4,4) = 40 同时位于两条主对角线上：标准 20 邻居 + 两条对角线上宫外各 6 格 = 32。
        assert_eq!(diagonal.peers(40).count_ones(), 32);

        let anti_knight = ConstraintSet::from_variant(VariantKind::AntiKnight, None, &[]);
        assert_eq!(anti_knight.houses().len(), 27);
        // 中心格 (4,4) = 40 周围 8 个日字格均不与同行/列/宫重合，合计 20 + 8 = 28。
        assert_eq!(anti_knight.peers(40).count_ones(), 28);

        // 自定义水平条带作为合法 9 格分区测试 Jigsaw 约束构造。
        let mut regions = [0u8; 81];
        for r in 0..9 {
            for c in 0..9 {
                regions[r * 9 + c] = r as u8;
            }
        }
        let jigsaw = ConstraintSet::from_variant(VariantKind::Jigsaw, Some(&regions), &[]);
        assert_eq!(jigsaw.houses().len(), 27);
    }

    #[test]
    fn test_killer_cage_combos_lookup() {
        assert_eq!(ConstraintSet::cage_combos(2, 3), &[0b0_0000_0011]);
        assert_eq!(ConstraintSet::cage_combos(2, 17), &[0b1_1000_0000]);
        assert_eq!(ConstraintSet::cage_combos(3, 6), &[0b0_0000_0111]);
        assert!(ConstraintSet::cage_combos(2, 18).is_empty());
    }
}
