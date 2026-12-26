package dev.ninegrid.sudoku.core.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/** Outcome recorded for an archived game session. */
@Serializable
enum class MatchOutcome {
    Won,
    Abandoned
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
    val isDaily: Boolean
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
    val bestSeconds: Int? = null
) {
    companion object {
        const val MAX_NOTE_LENGTH = 80

        /** Canonical deduplication key matching Web `bookmarkKey(variant, difficulty, seed)`. */
        fun keyOf(
            variant: VariantKind,
            difficulty: Difficulty,
            seed: Long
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
    val bestSeconds: Int? = null
) {
    companion object {
        /** Canonical key matching Web `statKey(variant, difficulty)`. */
        fun keyOf(
            variant: VariantKind,
            difficulty: Difficulty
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
    val savedAt: Long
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
    val savedAt: Long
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
    Dark
}

/** User-configurable Android experience preferences persisted via Preferences DataStore. */
data class UserPreferences(
    val themeMode: ThemeMode = ThemeMode.System,
    val hapticsEnabled: Boolean = true,
    val keepScreenOn: Boolean = false,
    val conflictHighlightEnabled: Boolean = true,
    val digitLockEnabled: Boolean = true
)

/**
 * Type-safe launch contract specifying how Play loads or resumes a puzzle.
 *
 * Replaces flat boolean flags so impossible combinations (e.g. `isDaily && seed != null` or
 * `resumeSaved && seed != null`) cannot be represented at compile time.
 */
@Serializable
sealed interface PlayLaunchIntent {
    /** Resume today's unfinished Daily Challenge if present, otherwise generate today's Daily Challenge. */
    @Serializable
    @SerialName("daily")
    data object Daily : PlayLaunchIntent

    /**
     * Resume an existing normal-mode saved session for [variant], falling back to generating a new
     * random puzzle of [fallbackDifficulty] if the saved slot is empty.
     */
    @Serializable
    @SerialName("resume_variant")
    data class ResumeVariant(
        val variant: VariantKind,
        val fallbackDifficulty: Difficulty = Difficulty.Easy
    ) : PlayLaunchIntent

    /** Start a brand-new random puzzle for `(variant, difficulty)`, archiving any prior normal save. */
    @Serializable
    @SerialName("new_game")
    data class NewGame(
        val variant: VariantKind,
        val difficulty: Difficulty
    ) : PlayLaunchIntent

    /** Start a deterministic puzzle for `(variant, difficulty, seed)` (bookmarks, history, or custom seed). */
    @Serializable
    @SerialName("seeded")
    data class Seeded(
        val variant: VariantKind,
        val difficulty: Difficulty,
        val seed: Long
    ) : PlayLaunchIntent
}
