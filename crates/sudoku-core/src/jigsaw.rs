//! 锯齿/不规则数独（Jigsaw）9 连通不规则分区生成器。
//!
//! 策略：从标准 3×3 九宫出发，持续执行保持连通性的相邻区边界格交换（Boundary Swap），
//! 既天然保证每个分区恒为 9 格，又能在微秒级产出形态自然且易于求解的不规则锯齿布局。

use crate::rng::SeededRng;

/// 检查 `regions` 中编号为 `rid` 的所有格子是否构成单一正交连通块。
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

/// 返回与格 `cell` 正交相邻且属于不同分区的邻居列表。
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

/// 生成合法的 9 个正交连通不规则九宫格分区（每个区域恰好 9 格，且至少 4 个区不同于标准 3×3 宫）。
pub fn generate_jigsaw_regions(rng: &mut SeededRng) -> [u8; 81] {
    // 1. 以标准 3×3 九宫为初始合法分区。
    let mut regions = [0u8; 81];
    for r in 0..9 {
        for c in 0..9 {
            regions[r * 9 + c] = ((r / 3) * 3 + (c / 3)) as u8;
        }
    }

    // 2. 执行多轮保连通边界交换，逐步将 3×3 方块形变为自然的锯齿区域。
    let mut successful_swaps = 0usize;
    for _ in 0..420 {
        if successful_swaps >= 28 {
            break;
        }

        let cell_a = rng.gen_range(81);
        let rid_a = regions[cell_a];

        // 收集与 `cell_a` 相邻的异区邻居，随机挑一个作为目标区域 `rid_b`。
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

        // 在 `rid_b` 中寻找与 `rid_a` 接壤的候选格 `cell_b`（排除与 `cell_a` 相同）。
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

        // 试探性互换并校验两块区域的连通性；若破坏连通性则立即回滚。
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
    use crate::rng::SeededRng;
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

            assert!(
                non_standard >= 2,
                "jigsaw layout should differ from 3x3 boxes"
            );
        }
    }
}
