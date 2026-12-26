package dev.ninegrid.sudoku.core.data.db

import androidx.room.Database
import androidx.room.RoomDatabase
import androidx.room.TypeConverters
import androidx.room.withTransaction

/**
 * Abstraction over Room's [withTransaction] so repositories execute atomically in SQLite
 * on Android while remaining directly unit-testable on the JVM.
 */
interface TransactionRunner {
    suspend fun <T> runInTransaction(block: suspend () -> T): T
}

/** Production [TransactionRunner] backed by [NineGridDatabase]. */
class RoomTransactionRunner(
    private val database: NineGridDatabase
) : TransactionRunner {
    override suspend fun <T> runInTransaction(block: suspend () -> T): T = database.withTransaction { block() }
}

/**
 * Offline SQLite Room database (v2 clean schema) storing active sessions, match history,
 * bookmarks, stats, daily completions, and Techniques Academy progress.
 */
@Database(
    entities = [
        ActiveSessionEntity::class,
        MatchRecordEntity::class,
        BookmarkEntity::class,
        StatBucketEntity::class,
        DailyCompletionEntity::class,
        LessonProgressEntity::class
    ],
    version = 2,
    exportSchema = true
)
@TypeConverters(NineGridTypeConverters::class)
abstract class NineGridDatabase : RoomDatabase() {
    abstract fun sessionDao(): SessionDao

    abstract fun matchRecordDao(): MatchRecordDao

    abstract fun bookmarkDao(): BookmarkDao

    abstract fun statBucketDao(): StatBucketDao

    abstract fun dailyCompletionDao(): DailyCompletionDao

    abstract fun lessonProgressDao(): LessonProgressDao

    companion object {
        const val DATABASE_NAME = "ninegrid.db"
    }
}
