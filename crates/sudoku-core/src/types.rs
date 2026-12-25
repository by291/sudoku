//! 核心数据模型定义。
//!
//! 所有对外结构体均保持扁平、纯值且可序列化，便于同时映射给 Web JSON ABI 与未来 Android UniFFI。

use serde::{Deserialize, Serialize};

/// 81 格棋盘的自定义 Serde 序列化模块（支持 `[u8; 81]` 与 JSON 数组互转）。
pub mod serde_board {
    use serde::{Deserialize, Deserializer, Serialize, Serializer, de::Error};

    pub fn serialize<S>(board: &[u8; 81], serializer: S) -> Result<S::Ok, S::Error>
    where
        S: Serializer,
    {
        board.as_slice().serialize(serializer)
    }

    pub fn deserialize<'de, D>(deserializer: D) -> Result<[u8; 81], D::Error>
    where
        D: Deserializer<'de>,
    {
        let vec = Vec::<u8>::deserialize(deserializer)?;
        vec.try_into()
            .map_err(|v: Vec<u8>| Error::custom(format!("expected 81 cells, got {}", v.len())))
    }
}

/// 可选 81 格分区表的 Serde 序列化模块（用于锯齿数独 `regions`）。
pub mod serde_opt_board {
    use serde::{Deserialize, Deserializer, Serialize, Serializer, de::Error};

    pub fn serialize<S>(board: &Option<[u8; 81]>, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: Serializer,
    {
        match board {
            Some(arr) => Some(arr.as_slice()).serialize(serializer),
            None => serializer.serialize_none(),
        }
    }

    pub fn deserialize<'de, D>(deserializer: D) -> Result<Option<[u8; 81]>, D::Error>
    where
        D: Deserializer<'de>,
    {
        let opt = Option::<Vec<u8>>::deserialize(deserializer)?;
        match opt {
            Some(vec) => vec
                .try_into()
                .map(Some)
                .map_err(|v: Vec<u8>| Error::custom(format!("expected 81 cells, got {}", v.len()))),
            None => Ok(None),
        }
    }
}

/// 首版支持的 5 种 9×9 数独变体。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum VariantKind {
    /// 经典 9×9 数独。
    Classic,
    /// 对角线数独（两条主对角线也需包含 1–9）。
    Diagonal,
    /// 杀手数独（虚线笼子内数字不重复且之和等于目标和）。
    Killer,
    /// 锯齿/不规则数独（9 个连通不规则宫替代标准 3×3 宫）。
    Jigsaw,
    /// 无马步数独（国际象棋骑士日字格位置不能填入相同数字）。
    AntiKnight,
}

/// 4 档难度分级。
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub enum Difficulty {
    Easy,
    Medium,
    Hard,
    Expert,
}

/// 杀手数独中的单个算术笼子约束。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Cage {
    /// 笼子包含的格子索引（`0..81`），建议按升序排列。
    pub cells: Vec<usize>,
    /// 笼子内所有数字之和的目标值。
    pub sum: u8,
}

/// 双轨混合难度分级报告。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DifficultyReport {
    /// 综合评定的目标难度档位。
    pub tier: Difficulty,
    /// 逻辑与搜索综合量化分数，用于同档位内部排序或参考。
    pub score: u32,
    /// 逻辑推演层实际触发的最高技巧级别（1..=3）。
    pub max_logic_tier: u8,
    /// 逻辑推演耗尽后是否需要进入 MRV 搜索求解。
    pub requires_search: bool,
    /// 搜索阶段发生的回溯次数。
    pub backtracks: u32,
    /// 搜索阶段展开的节点总数。
    pub search_nodes: u32,
}

/// 一道完整的已验证唯一解数独题目。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Puzzle {
    pub variant: VariantKind,
    pub difficulty: Difficulty,
    pub seed: u64,
    #[serde(with = "serde_board")]
    pub givens: [u8; 81],
    #[serde(with = "serde_board")]
    pub solution: [u8; 81],
    #[serde(with = "serde_opt_board")]
    pub regions: Option<[u8; 81]>,
    pub cages: Vec<Cage>,
    pub report: DifficultyReport,
}

/// 逻辑推演器与游戏内提示使用的技巧枚举。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum TechniqueId {
    NakedSingle,
    HiddenSingle,
    KillerCageSingle,
    KillerCagePruning,
    PointingClaiming,
    NakedPair,
    HiddenPair,
    KillerRuleOf45,
    NakedTriple,
    HiddenTriple,
    XWing,
    XYWing,
}

/// 无状态、落子导向的智能提示载荷。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind")]
pub enum HintKind {
    /// 发现玩家已填数字与唯一解冲突。
    MistakeFound { wrong_cells: Vec<usize> },
    /// 盘面已完整正确解出。
    AlreadySolved,
    /// 通过 L1–L3 逻辑推演（含必要前置消元）解锁了一步确定落子。
    LogicalPlacement {
        primary_technique: TechniqueId,
        prerequisite_techniques: Vec<TechniqueId>,
        summary: String,
        focus_cells: Vec<usize>,
        target_cell: usize,
        value: u8,
    },
    /// 当前盘面超出 L3 逻辑范围，直接揭示最低候选格。
    RevealCell { target_cell: usize, value: u8 },
}

/// 提示接口的统一返回包装。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Hint {
    pub detail: HintKind,
}
