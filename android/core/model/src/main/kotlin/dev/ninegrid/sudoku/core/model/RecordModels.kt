package dev.ninegrid.sudoku.core.model

import kotlinx.serialization.Serializable

/** Outcome recorded for an archived game session. */
@Serializable
enum class MatchOutcome {
    Won,
    Abandoned,
}

/**
 * Historical match entry stored in Room (capped at the 100 most recent matches).
 *
 * [progressPct] is `null` for completed wins and `0..100` for abandoned sessions.
 */
@Serializable
data class MatchRecord(
    val id: String,
    val date: String,
    val finishedAt: Long,
    val variant: VariantKind,
    val difficulty: Difficulty,
    val seed: Long,
    val outcome: MatchOutcome,
    val seconds: Int,
    val mistakes: Int,
    val hintsUsed: Int,
    val progressPct: Int? = null,
    val isDaily: Boolean,
)

/**
 * User-curated puzzle bookmark with an optional note (capped at 80 characters) and synced personal best.
 */
@Serializable
data class BookmarkedPuzzle(
    val key: String,
    val variant: VariantKind,
    val difficulty: Difficulty,
    val seed: Long,
    val note: String,
    val createdAt: Long,
    val bestSeconds: Int? = null,
) {
    companion object {
        const val MAX_NOTE_LENGTH = 80

        /** Canonical deduplication key matching Web `bookmarkKey(variant, difficulty, seed)`. */
        fun keyOf(
            variant: VariantKind,
            difficulty: Difficulty,
            seed: Long,
        ): String = "${variant.name}:${difficulty.name}:$seed"
    }
}

/**
 * Aggregate solve statistics for one cell of the 5×4 `(variant, difficulty)` conquest matrix.
 */
@Serializable
data class StatBucket(
    val variant: VariantKind,
    val difficulty: Difficulty,
    val completedCount: Int,
    val bestSeconds: Int? = null,
) {
    companion object {
        /** Canonical key matching Web `statKey(variant, difficulty)`. */
        fun keyOf(
            variant: VariantKind,
            difficulty: Difficulty,
        ): String = "${variant.name}:${difficulty.name}"
    }
}

/**
 * Lightweight projection of an active unfinished session read directly from SQLite metadata
 * columns without deserializing the full [Puzzle], values, or notes JSON blobs.
 */
data class SavedSessionSummary(
    val variant: VariantKind,
    val difficulty: Difficulty,
    val seed: Long,
    val progressPct: Int,
    val elapsedSeconds: Int,
    val mistakes: Int,
    val hintsUsed: Int,
    val isDaily: Boolean,
    val dailyDate: String? = null,
    val savedAt: Long,
)

/**
 * Persisted in-progress Sudoku game snapshot stored in Room.
 *
 * Daily Challenge sessions occupy the isolated `"daily"` slot and preserve their origin
 * [dailyDate] (`YYYY-MM-DD`) so puzzles completed after midnight still credit the original day.
 * Normal games occupy `"variant:<VariantKind>"` slots so starting a daily never overwrites them.
 */
@Serializable
data class SavedSession(
    val puzzle: Puzzle,
    val values: List<Int>,
    val notes: List<Int>,
    val elapsedSeconds: Int,
    val mistakes: Int,
    val hintsUsed: Int,
    val isDaily: Boolean,
    val dailyDate: String? = null,
    val savedAt: Long,
) {
    companion object {
        const val DAILY_SLOT_KEY = "daily"

        fun variantSlotKey(variant: VariantKind): String = "variant:${variant.name}"
    }
}

/** Three-state theme mode for Android (defaults to following the OS dark/light setting). */
@Serializable
enum class ThemeMode {
    System,
    Light,
    Dark,
}

/** User-configurable Android experience preferences persisted via Preferences DataStore. */
data class UserPreferences(
    val themeMode: ThemeMode = ThemeMode.System,
    val hapticsEnabled: Boolean = true,
    val keepScreenOn: Boolean = false,
    val conflictHighlightEnabled: Boolean = true,
    val digitLockEnabled: Boolean = true,
)

/** Navigation launch parameters specifying how Play should load or resume a puzzle. */
@Serializable
data class PlayLaunchIntent(
    val variant: VariantKind,
    val difficulty: Difficulty,
    val seed: Long? = null,
    val isDaily: Boolean = false,
    val resumeSaved: Boolean = false,
)
