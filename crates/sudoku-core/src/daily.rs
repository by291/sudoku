//! Deterministic Daily Challenge rotation and seed derivation shared across Web and Android.
//!
//! Uses a 32-bit polynomial hash for daily featured variant rotation and FNV-1a 64-bit folded
//! into a 50-bit positive safe integer so JS (`Number`) and Kotlin (`Long`) clients always
//! produce bit-identical daily puzzles.

use serde::{Deserialize, Serialize};

use crate::model::{Difficulty, VariantKind};

/// Canonical rotation order shared with `web/src/lib/variants.ts`.
pub const DAILY_VARIANT_ORDER: [VariantKind; 5] = [
    VariantKind::Classic,
    VariantKind::Diagonal,
    VariantKind::Killer,
    VariantKind::Jigsaw,
    VariantKind::AntiKnight,
];

/// Complete metadata identifying a single calendar day's featured Daily Challenge.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DailyChallengeInfo {
    pub date: String,
    pub variant: VariantKind,
    pub difficulty: Difficulty,
    pub seed: u64,
}

/// Returns the canonical wire token for a `VariantKind`, matching TypeScript `VariantKind`.
fn variant_token(variant: VariantKind) -> &'static str {
    match variant {
        VariantKind::Classic => "Classic",
        VariantKind::Diagonal => "Diagonal",
        VariantKind::Killer => "Killer",
        VariantKind::Jigsaw => "Jigsaw",
        VariantKind::AntiKnight => "AntiKnight",
    }
}

/// Returns the canonical wire token for a `Difficulty`, matching TypeScript `Difficulty`.
fn difficulty_token(difficulty: Difficulty) -> &'static str {
    match difficulty {
        Difficulty::Easy => "Easy",
        Difficulty::Medium => "Medium",
        Difficulty::Hard => "Hard",
        Difficulty::Expert => "Expert",
    }
}

/// Deterministically selects the featured variant and difficulty (`Medium`) for `date_str`.
///
/// Matches `getDailyFeaturedVariant` in `web/src/lib/dailySeed.ts` by accumulating UTF-16 code
/// units in unsigned 32-bit arithmetic (`hash = (hash * 31 + unit) >>> 0`).
pub fn daily_featured_variant(date_str: &str) -> (VariantKind, Difficulty) {
    let mut hash: u32 = 0;

    for unit in date_str.encode_utf16() {
        hash = hash.wrapping_mul(31).wrapping_add(u32::from(unit));
    }

    let variant = DAILY_VARIANT_ORDER[(hash as usize) % DAILY_VARIANT_ORDER.len()];
    (variant, Difficulty::Medium)
}

/// Computes the deterministic 50-bit positive seed for a `(date, variant, difficulty)` slot.
///
/// Matches `computeDailySeed` in `web/src/lib/dailySeed.ts` using FNV-1a 64-bit over UTF-16
/// code units of `ninegrid:<date>:<variant>:<difficulty>`, masked to 50 bits (`0 -> 1`).
pub fn compute_daily_seed(date_str: &str, variant: VariantKind, difficulty: Difficulty) -> u64 {
    const FNV_OFFSET_BASIS: u64 = 0xcbf2_9ce4_8422_2325;
    const FNV_PRIME: u64 = 0x0000_0100_0000_01b3;
    const SAFE_50_MASK: u64 = (1u64 << 50) - 1;

    let input = format!(
        "ninegrid:{date_str}:{}:{}",
        variant_token(variant),
        difficulty_token(difficulty)
    );

    let mut hash = FNV_OFFSET_BASIS;

    for unit in input.encode_utf16() {
        hash ^= u64::from(unit);
        hash = hash.wrapping_mul(FNV_PRIME);
    }

    let safe50 = hash & SAFE_50_MASK;
    if safe50 == 0 { 1 } else { safe50 }
}

/// Returns the number of calendar days in `(year, month)` under the Gregorian leap-year rule.
fn days_in_month(year: u32, month: u8) -> u8 {
    match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 => {
            let is_leap =
                (year.is_multiple_of(4) && !year.is_multiple_of(100)) || year.is_multiple_of(400);
            if is_leap { 29 } else { 28 }
        }
        _ => 0,
    }
}

/// Validates and trims an ISO-8601 calendar date (`YYYY-MM-DD`) and computes its daily challenge.
///
/// Shared by both `sudoku-wasm` and `sudoku-ffi` so calendar date validation lives in one place.
pub fn try_compute_daily_info(date_str: &str) -> Result<DailyChallengeInfo, String> {
    let trimmed = date_str.trim();
    let bytes = trimmed.as_bytes();
    let valid_shape = bytes.len() == 10
        && bytes[4] == b'-'
        && bytes[7] == b'-'
        && bytes[0..4].iter().all(u8::is_ascii_digit)
        && bytes[5..7].iter().all(u8::is_ascii_digit)
        && bytes[8..10].iter().all(u8::is_ascii_digit);

    if !valid_shape {
        return Err(format!(
            "invalid date format (expected YYYY-MM-DD): {trimmed}"
        ));
    }

    let year: u32 = trimmed[0..4]
        .parse()
        .map_err(|_| format!("invalid year in date: {trimmed}"))?;
    let month: u8 = trimmed[5..7]
        .parse()
        .map_err(|_| format!("invalid month in date: {trimmed}"))?;
    let day: u8 = trimmed[8..10]
        .parse()
        .map_err(|_| format!("invalid day in date: {trimmed}"))?;

    let max_day = days_in_month(year, month);
    if !(1..=12).contains(&month) || day == 0 || day > max_day {
        return Err(format!("invalid calendar date: {trimmed}"));
    }

    Ok(compute_daily_info(trimmed))
}

/// Computes the full `DailyChallengeInfo` bundle for `date_str` (`YYYY-MM-DD`).
pub fn compute_daily_info(date_str: &str) -> DailyChallengeInfo {
    let (variant, difficulty) = daily_featured_variant(date_str);
    let seed = compute_daily_seed(date_str, variant, difficulty);

    DailyChallengeInfo {
        date: date_str.to_string(),
        variant,
        difficulty,
        seed,
    }
}

#[cfg(test)]
mod tests {
    use super::{
        compute_daily_info, compute_daily_seed, daily_featured_variant, try_compute_daily_info,
    };
    use crate::model::{Difficulty, VariantKind};

    #[test]
    fn test_daily_golden_vectors_match_web() {
        let cases = [
            (
                "2026-01-01",
                VariantKind::Classic,
                546_568_534_011_506u64,
                1_074_510_690_744_134u64,
            ),
            (
                "2026-12-25",
                VariantKind::Jigsaw,
                872_957_899_932_383u64,
                387_408_187_757_268u64,
            ),
            (
                "2026-12-26",
                VariantKind::AntiKnight,
                448_607_352_125_436u64,
                510_430_019_604_473u64,
            ),
        ];

        for (date, expected_variant, expected_featured_seed, expected_killer_expert_seed) in cases {
            let (variant, difficulty) = daily_featured_variant(date);
            assert_eq!(
                variant, expected_variant,
                "featured variant mismatch for {date}"
            );
            assert_eq!(difficulty, Difficulty::Medium);

            let featured_seed = compute_daily_seed(date, variant, difficulty);
            assert_eq!(
                featured_seed, expected_featured_seed,
                "featured seed mismatch for {date}"
            );

            let killer_expert_seed =
                compute_daily_seed(date, VariantKind::Killer, Difficulty::Expert);
            assert_eq!(
                killer_expert_seed, expected_killer_expert_seed,
                "killer expert seed mismatch for {date}"
            );

            let info = compute_daily_info(date);
            assert_eq!(info.date, date);
            assert_eq!(info.variant, expected_variant);
            assert_eq!(info.difficulty, Difficulty::Medium);
            assert_eq!(info.seed, expected_featured_seed);
        }
    }

    #[test]
    fn test_try_compute_daily_info_validates_real_calendar_dates() {
        // Trimmed valid dates and leap-day Feb 29 succeed.
        let trimmed = try_compute_daily_info(" 2026-12-26 ").expect("trimmed valid date");
        assert_eq!(trimmed.date, "2026-12-26");
        assert_eq!(trimmed.variant, VariantKind::AntiKnight);

        let leap = try_compute_daily_info("2024-02-29").expect("2024 is a leap year");
        assert_eq!(leap.date, "2024-02-29");

        // Malformed strings and impossible calendar dates are rejected cleanly.
        for bad in [
            "abcd-ef-gh",
            "2026-1-01",
            "2026-00-10",
            "2026-13-01",
            "2026-02-29",
            "2026-04-31",
            "2026-12-00",
        ] {
            assert!(
                try_compute_daily_info(bad).is_err(),
                "expected invalid calendar date to be rejected: {bad}"
            );
        }
    }
}
