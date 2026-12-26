package dev.ninegrid.sudoku.core.model

import java.time.LocalDate
import java.time.format.DateTimeFormatter

/**
 * Pure Kotlin Daily Challenge date/clock formatting and deterministic seed helpers.
 *
 * Uses the exact same 32-bit polynomial hash and 64-bit FNV-1a 50-bit folding algorithm as
 * `crates/sudoku-core/src/daily.rs` and `web/src/lib/dailySeed.ts`, enabling instant pure-JVM
 * calculation and cross-platform parity verification.
 */
object DailySeed {
    private val FNV_OFFSET_BASIS: Long = 0xcbf29ce484222325uL.toLong()
    private const val FNV_PRIME: Long = 0x100000001b3L
    private const val SAFE_50_MASK: Long = (1L shl 50) - 1L

    private val ISO_DATE: DateTimeFormatter = DateTimeFormatter.ISO_LOCAL_DATE

    private val ROTATION_ORDER: List<VariantKind> =
        listOf(
            VariantKind.Classic,
            VariantKind.Diagonal,
            VariantKind.Killer,
            VariantKind.Jigsaw,
            VariantKind.AntiKnight,
        )

    /** Formats a [LocalDate] as canonical `YYYY-MM-DD`. */
    fun formatDate(date: LocalDate): String = date.format(ISO_DATE)

    /** Returns today's local calendar date formatted as `YYYY-MM-DD`. */
    fun todayDateString(): String = formatDate(LocalDate.now())

    /** Formats `YYYY-MM-DD` as compact `MM.DD` for UI stamps and badges. */
    fun formatShortDate(dateStr: String): String {
        val parts = dateStr.split('-')
        return if (parts.size == 3) "${parts[1]}.${parts[2]}" else dateStr
    }

    /** Returns an ordered list of the last [days] calendar dates ending with [anchor]. */
    fun recentDateStrings(
        days: Int,
        anchor: LocalDate = LocalDate.now(),
    ): List<String> =
        List(days) { idx ->
            val offset = (days - 1 - idx).toLong()
            formatDate(anchor.minusDays(offset))
        }

    /** Deterministically rotates the featured Daily Challenge variant and difficulty (`Medium`). */
    fun featuredVariant(dateStr: String): Pair<VariantKind, Difficulty> {
        var hash = 0u

        for (ch in dateStr) {
            hash = hash * 31u + ch.code.toUInt()
        }

        val variant = ROTATION_ORDER[(hash % ROTATION_ORDER.size.toUInt()).toInt()]
        return variant to Difficulty.Medium
    }

    /** Computes the deterministic 50-bit positive seed for a `(date, variant, difficulty)` slot. */
    fun computeSeed(
        dateStr: String,
        variant: VariantKind,
        difficulty: Difficulty,
    ): Long {
        val input = "ninegrid:$dateStr:${variant.name}:${difficulty.name}"
        var hash = FNV_OFFSET_BASIS

        for (ch in input) {
            hash = hash xor ch.code.toLong()
            hash *= FNV_PRIME
        }

        val safe50 = hash and SAFE_50_MASK
        return if (safe50 == 0L) 1L else safe50
    }

    /** Computes the complete [DailyChallengeInfo] for [dateStr]. */
    fun dailyInfo(dateStr: String): DailyChallengeInfo {
        val (variant, difficulty) = featuredVariant(dateStr)
        return DailyChallengeInfo(
            date = dateStr,
            variant = variant,
            difficulty = difficulty,
            seed = computeSeed(dateStr, variant, difficulty),
        )
    }

    /** Formats elapsed seconds as zero-padded `MM:SS`. */
    fun formatClock(totalSeconds: Int): String {
        val clamped = totalSeconds.coerceAtLeast(0)
        val minutes = clamped / 60
        val seconds = clamped % 60
        return "%02d:%02d".format(minutes, seconds)
    }
}
