//! Unified multi-variant constraint graph (`houses` + `[u128; 81]` peer bitsets + Killer combo table).
//!
//! By normalizing rows, columns, standard 3×3 boxes, irregular Jigsaw regions, and main diagonals
//! into 9-cell `houses` while folding pairwise exclusions (Anti-Knight offsets and Killer intra-cage
//! uniqueness) into `[u128; 81]` peer bitmasks, all five variants share one solver and logic engine.

use std::sync::OnceLock;

use crate::model::types::{Cage, VariantKind};

/// Bitmask representing all nine digits `1..=9` (lowest 9 bits set).
pub const ALL_DIGITS_MASK: u16 = 0b1_1111_1111;

/// Relative `(dr, dc)` offsets for chess knight moves in Anti-Knight Sudoku.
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

/// Converts digit `d ∈ 1..=9` into its single-bit candidate mask.
#[inline]
pub const fn digit_bit(d: u8) -> u16 {
    1u16 << (d - 1)
}

/// Decodes a single-bit candidate mask back into digit `1..=9`.
#[inline]
pub const fn bit_to_digit(bit: u16) -> u8 {
    bit.trailing_zeros() as u8 + 1
}

/// Lazily initialized lookup table mapping `(cage_len, sum)` to all valid 9-bit digit-subset masks.
fn cage_combo_table() -> &'static Vec<Vec<Vec<u16>>> {
    static TABLE: OnceLock<Vec<Vec<Vec<u16>>>> = OnceLock::new();

    TABLE.get_or_init(|| {
        // Dimensions: `len` in 0..=9, `sum` in 0..=45 (`1 + 2 + ... + 9 = 45`).
        let mut table = vec![vec![Vec::new(); 46]; 10];

        // Bucket all 511 non-empty subsets of `{1..=9}` by cardinality and digit sum.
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

/// Precomputed constraint topology shared across solvers, graders, and generators.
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
    /// Builds the full constraint topology for a given variant, optional Jigsaw map, and Killer cages.
    pub fn from_variant(
        variant: VariantKind,
        regions: Option<&[u8; 81]>,
        cages: &[Cage],
    ) -> Self {
        let mut houses: Vec<Vec<usize>> = Vec::with_capacity(29);

        // 1. Standard 9 rows and 9 columns shared by every variant.
        for r in 0..9 {
            houses.push((0..9).map(|c| r * 9 + c).collect());
        }

        for c in 0..9 {
            houses.push((0..9).map(|r| r * 9 + c).collect());
        }

        // 2. Nine region houses: irregular connected partitions for Jigsaw, 3×3 boxes otherwise.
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

        // 3. Diagonal Sudoku adds both 9-cell main diagonals as full uniqueness houses.
        if variant == VariantKind::Diagonal {
            houses.push((0..9).map(|i| i * 9 + i).collect());
            houses.push((0..9).map(|i| i * 9 + (8 - i)).collect());
        }

        // 4. Populate reverse cell->houses indices and union all house peers into `[u128; 81]`.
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

        // 5. Anti-Knight folds valid knight-move neighbors into `peers` (pairwise constraint, not a house).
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

        // 6. Killer records arithmetic cages and merges intra-cage uniqueness into `peers`.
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

    /// Returns all 9-cell uniqueness houses (rows, columns, boxes/regions, and optional diagonals).
    pub fn houses(&self) -> &[Vec<usize>] {
        &self.houses
    }

    /// Returns the house indices containing `cell`.
    pub fn houses_of(&self, cell: usize) -> &[usize] {
        &self.cell_houses[cell]
    }

    /// Returns the direct-exclusion peer bitset for `cell` (excluding `cell` itself).
    #[inline]
    pub fn peers(&self, cell: usize) -> u128 {
        self.peers[cell]
    }

    /// Returns the variant associated with this constraint topology.
    #[inline]
    pub fn variant(&self) -> VariantKind {
        self.variant
    }

    /// Returns all Killer arithmetic cages (empty for non-Killer variants).
    pub fn cages(&self) -> &[Cage] {
        &self.cages
    }

    /// Returns the cage index owning `cell`, if any.
    #[inline]
    pub fn cell_cage(&self, cell: usize) -> Option<usize> {
        self.cell_cage[cell]
    }

    /// Performs an O(1) lookup for all valid digit-subset masks of size `len` summing to `sum`.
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
    use crate::model::types::VariantKind;

    #[test]
    fn test_constraint_house_and_peer_counts() {
        let classic = ConstraintSet::from_variant(VariantKind::Classic, None, &[]);
        assert_eq!(classic.houses().len(), 27);
        for cell in 0..81 {
            assert_eq!(classic.peers(cell).count_ones(), 20);
        }

        let diagonal = ConstraintSet::from_variant(VariantKind::Diagonal, None, &[]);
        assert_eq!(diagonal.houses().len(), 29);
        // Center cell (4,4)=40 lies on both diagonals: 20 standard peers + 12 extra diagonal peers = 32.
        assert_eq!(diagonal.peers(40).count_ones(), 32);

        let anti_knight = ConstraintSet::from_variant(VariantKind::AntiKnight, None, &[]);
        assert_eq!(anti_knight.houses().len(), 27);
        // Center cell (4,4)=40 has 8 distinct knight peers outside its row/col/box: 20 + 8 = 28.
        assert_eq!(anti_knight.peers(40).count_ones(), 28);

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
