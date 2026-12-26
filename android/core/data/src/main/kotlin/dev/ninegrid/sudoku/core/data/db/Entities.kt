package dev.ninegrid.sudoku.core.data.db

import androidx.room.Entity
import androidx.room.PrimaryKey

/**
 * Room table persisting active unfinished game snapshots.
 *
 * [slotKey] is `"daily"` for today's Daily Challenge or `"variant:<VariantKind>"` for normal games.
 */
@Entity(tableName = "active_sessions")
data class ActiveSessionEntity(
    @PrimaryKey val slotKey: String,
    val puzzleJson: String,
    val valuesJson: String,
    val notesJson: String,
    val elapsedSeconds: Int,
    val mistakes: Int,
    val hintsUsed: Int,
    val isDaily: Boolean,
    val savedAt: Long,
)

/**
 * Room table storing archived completed and abandoned games (capped at 100 most recent rows).
 */
@Entity(tableName = "match_records")
data class MatchRecordEntity(
    @PrimaryKey val id: String,
    val date: String,
    val finishedAt: Long,
    val variant: String,
    val difficulty: String,
    val seed: Long,
    val outcome: String,
    val seconds: Int,
    val mistakes: Int,
    val hintsUsed: Int,
    val progressPct: Int?,
    val isDaily: Boolean,
)

/**
 * Room table storing bookmarked puzzles with optional notes (max 80 chars) and synced personal bests.
 */
@Entity(tableName = "bookmarks")
data class BookmarkEntity(
    @PrimaryKey val key: String,
    val variant: String,
    val difficulty: String,
    val seed: Long,
    val note: String,
    val createdAt: Long,
    val bestSeconds: Int?,
)

/**
 * Room table aggregating solve counts and best times across the 5×4 `(variant, difficulty)` matrix.
 */
@Entity(tableName = "stat_buckets")
data class StatBucketEntity(
    @PrimaryKey val key: String,
    val variant: String,
    val difficulty: String,
    val completedCount: Int,
    val bestSeconds: Int?,
)

/**
 * Room table recording calendar dates (`YYYY-MM-DD`) on which the player completed the Daily Challenge.
 */
@Entity(tableName = "daily_completions")
data class DailyCompletionEntity(
    @PrimaryKey val date: String,
    val completedAt: Long,
)

/**
 * Room table tracking completed Techniques Academy lesson IDs.
 */
@Entity(tableName = "lesson_progress")
data class LessonProgressEntity(
    @PrimaryKey val lessonId: String,
    val completedAt: Long,
)
