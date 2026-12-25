//! Connected irregular 9-region partition generator for Jigsaw Sudoku.
//!
//! Starts from standard 3×3 boxes and performs randomized connectivity-preserving
//! boundary cell swaps between adjacent regions, preserving the 9-cell invariant by
//! construction while running in microseconds.

use crate::model::SeededRng;

/// Verifies via DFS that all 9 cells assigned to `rid` form one orthogonally connected component.
fn is_region_connected(regions: &[u8; 81], rid: u8) -> bool {
    let Some(start) = regions.iter().position(|&r| r == rid) else {
        return false;
    };

    let mut visited = [false; 81];
    let mut stack = [0usize; 81];
    let mut top = 0usize;

    visited[start] = true;
    stack[top] = start;
    top += 1;

    let mut count = 0usize;
    while top > 0 {
        top -= 1;
        let cur = stack[top];
        count += 1;

        let r = cur / 9;
        let c = cur % 9;
        let neighbors = [
            (r > 0).then(|| (r - 1) * 9 + c),
            (r < 8).then(|| (r + 1) * 9 + c),
            (c > 0).then(|| r * 9 + (c - 1)),
            (c < 8).then(|| r * 9 + (c + 1)),
        ];

        for next in neighbors.into_iter().flatten() {
            if !visited[next] && regions[next] == rid {
                visited[next] = true;
                stack[top] = next;
                top += 1;
            }
        }
    }

    count == 9
}

/// Returns orthogonal neighbors of `cell` that currently belong to a different region.
fn diff_region_neighbors(regions: &[u8; 81], cell: usize) -> [Option<usize>; 4] {
    let r = cell / 9;
    let c = cell % 9;
    let rid = regions[cell];

    [
        (r > 0 && regions[(r - 1) * 9 + c] != rid).then(|| (r - 1) * 9 + c),
        (r < 8 && regions[(r + 1) * 9 + c] != rid).then(|| (r + 1) * 9 + c),
        (c > 0 && regions[r * 9 + (c - 1)] != rid).then(|| r * 9 + (c - 1)),
        (c < 8 && regions[r * 9 + (c + 1)] != rid).then(|| r * 9 + (c + 1)),
    ]
}

/// Generates 9 orthogonally connected irregular 9-cell regions differing from standard 3×3 boxes.
pub fn generate_jigsaw_regions(rng: &mut SeededRng) -> [u8; 81] {
    let mut regions = [0u8; 81];
    for r in 0..9 {
        for c in 0..9 {
            regions[r * 9 + c] = ((r / 3) * 3 + (c / 3)) as u8;
        }
    }

    let mut successful_swaps = 0usize;
    for _ in 0..420 {
        if successful_swaps >= 28 {
            break;
        }

        let cell_a = rng.gen_range(81);
        let rid_a = regions[cell_a];

        let adj_a = diff_region_neighbors(&regions, cell_a);
        let mut cand_b_regions = [0u8; 4];
        let mut cand_b_cnt = 0usize;
        for n in adj_a.into_iter().flatten() {
            let rb = regions[n];
            if !cand_b_regions[..cand_b_cnt].contains(&rb) {
                cand_b_regions[cand_b_cnt] = rb;
                cand_b_cnt += 1;
            }
        }
        if cand_b_cnt == 0 {
            continue;
        }
        let rid_b = cand_b_regions[rng.gen_range(cand_b_cnt)];

        let mut border_b = [0usize; 9];
        let mut border_b_cnt = 0usize;
        for cell in 0..81 {
            if regions[cell] != rid_b {
                continue;
            }
            let r = cell / 9;
            let c = cell % 9;
            let touches_a = (r > 0 && regions[(r - 1) * 9 + c] == rid_a)
                || (r < 8 && regions[(r + 1) * 9 + c] == rid_a)
                || (c > 0 && regions[r * 9 + (c - 1)] == rid_a)
                || (c < 8 && regions[r * 9 + (c + 1)] == rid_a);

            if touches_a {
                border_b[border_b_cnt] = cell;
                border_b_cnt += 1;
            }
        }
        if border_b_cnt == 0 {
            continue;
        }

        let cell_b = border_b[rng.gen_range(border_b_cnt)];

        // Tentatively swap and roll back immediately if either region disconnects.
        regions[cell_a] = rid_b;
        regions[cell_b] = rid_a;

        if is_region_connected(&regions, rid_a) && is_region_connected(&regions, rid_b) {
            successful_swaps += 1;
        } else {
            regions[cell_a] = rid_a;
            regions[cell_b] = rid_b;
        }
    }

    regions
}

#[cfg(test)]
mod tests {
    use super::generate_jigsaw_regions;
    use crate::model::SeededRng;
    use std::collections::VecDeque;

    fn is_connected(cells: &[usize]) -> bool {
        if cells.is_empty() {
            return false;
        }
        let mut visited = [false; 81];
        let mut queue = VecDeque::new();
        visited[cells[0]] = true;
        queue.push_back(cells[0]);
        let mut seen = 0usize;

        while let Some(cur) = queue.pop_front() {
            seen += 1;
            let r = cur / 9;
            let c = cur % 9;
            let neighbors = [
                (r > 0).then(|| (r - 1) * 9 + c),
                (r < 8).then(|| (r + 1) * 9 + c),
                (c > 0).then(|| r * 9 + (c - 1)),
                (c < 8).then(|| r * 9 + (c + 1)),
            ];
            for n in neighbors.into_iter().flatten() {
                if !visited[n] && cells.contains(&n) {
                    visited[n] = true;
                    queue.push_back(n);
                }
            }
        }

        seen == cells.len()
    }

    #[test]
    fn test_jigsaw_regions_valid_and_irregular() {
        let mut rng = SeededRng::new(2026);

        for _ in 0..20 {
            let regions = generate_jigsaw_regions(&mut rng);
            let mut groups: [Vec<usize>; 9] = std::array::from_fn(|_| Vec::new());

            for (cell, &rid) in regions.iter().enumerate() {
                assert!(rid < 9);
                groups[rid as usize].push(cell);
            }

            let mut non_standard = 0usize;
            for (rid, cells) in groups.iter().enumerate() {
                assert_eq!(cells.len(), 9, "region {rid} must have 9 cells");
                assert!(is_connected(cells), "region {rid} must be connected");

                let std_box = (cells[0] / 27) * 3 + ((cells[0] % 9) / 3);
                let is_std = cells
                    .iter()
                    .all(|&c| (c / 27) * 3 + ((c % 9) / 3) == std_box);
                if !is_std {
                    non_standard += 1;
                }
            }

            assert!(non_standard >= 2);
        }
    }
}
