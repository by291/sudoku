package dev.ninegrid.sudoku.core.data.db

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.MatchOutcome
import dev.ninegrid.sudoku.core.model.VariantKind

/**
 * Room table persisting active unfinished game snapshots.
 *
 * [slotKey] is `"daily"` for today's Daily Challenge or `"variant:<VariantKind>"` for normal games.
 * Lightweight metadata columns (`variant`, `difficulty`, `seed`, `progressPct`, `dailyDate`) are
 * stored alongside the JSON blobs so Home and Launch Config can observe session summaries directly
 * from SQLite without decoding full 81-cell `Puzzle` JSON payloads on every cell edit.
 */
@Entity(
    tableName = "active_sessions",
    indices = [Index(value = ["savedAt"])]
)
data class ActiveSessionEntity(
    @PrimaryKey val slotKey: String,
    val variant: VariantKind,
    val difficulty: Difficulty,
    val seed: Long,
    val progressPct: Int,
    val puzzleJson: String,
    val valuesJson: String,
    val notesJson: String,
    val elapsedSeconds: Int,
    val mistakes: Int,
    val hintsUsed: Int,
    val isDaily: Boolean,
    val dailyDate: String?,
    val savedAt: Long
)

/**
 * Room table storing archived completed and abandoned games (capped at 100 most recent rows).
 */
@Entity(
    tableName = "match_records",
    indices = [
        Index(value = ["finishedAt"]),
        Index(value = ["outcome", "variant", "difficulty", "seed"])
    ]
)
data class MatchRecordEntity(
    @PrimaryKey val id: String,
    val date: String,
    val finishedAt: Long,
    val variant: VariantKind,
    val difficulty: Difficulty,
    val seed: Long,
    val outcome: MatchOutcome,
    val seconds: Int,
    val mistakes: Int,
    val hintsUsed: Int,
    val progressPct: Int?,
    val isDaily: Boolean
)

/**
 * Room table storing bookmarked puzzles with optional notes (max 80 chars) and synced personal bests.
 */
@Entity(
    tableName = "bookmarks",
    indices = [Index(value = ["createdAt"])]
)
data class BookmarkEntity(
    @PrimaryKey val key: String,
    val variant: VariantKind,
    val difficulty: Difficulty,
    val seed: Long,
    val note: String,
    val createdAt: Long,
    val bestSeconds: Int?
)

/**
 * Room table aggregating solve counts and best times across the 5×4 `(variant, difficulty)` matrix.
 */
@Entity(tableName = "stat_buckets")
data class StatBucketEntity(
    @PrimaryKey val key: String,
    val variant: VariantKind,
    val difficulty: Difficulty,
    val completedCount: Int,
    val bestSeconds: Int?
)

/**
 * Room table recording calendar dates (`YYYY-MM-DD`) on which the player completed the Daily Challenge.
 */
@Entity(tableName = "daily_completions")
data class DailyCompletionEntity(
    @PrimaryKey val date: String,
    val completedAt: Long
)

/**
 * Room table tracking completed Techniques Academy lesson IDs.
 */
@Entity(tableName = "lesson_progress")
data class LessonProgressEntity(
    @PrimaryKey val lessonId: String,
    val completedAt: Long
)
