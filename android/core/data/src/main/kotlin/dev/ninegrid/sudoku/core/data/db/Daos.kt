package dev.ninegrid.sudoku.core.data.db

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
interface SessionDao {
    @Query("SELECT * FROM active_sessions ORDER BY savedAt DESC")
    fun observeAll(): Flow<List<ActiveSessionEntity>>

    @Query("SELECT * FROM active_sessions WHERE slotKey = :slotKey LIMIT 1")
    suspend fun getBySlot(slotKey: String): ActiveSessionEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(entity: ActiveSessionEntity)

    @Query("DELETE FROM active_sessions WHERE slotKey = :slotKey")
    suspend fun deleteBySlot(slotKey: String)
}

@Dao
interface MatchRecordDao {
    @Query("SELECT * FROM match_records ORDER BY finishedAt DESC")
    fun observeAll(): Flow<List<MatchRecordEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insert(entity: MatchRecordEntity)

    /** Retains only the newest [limit] rows ordered by [MatchRecordEntity.finishedAt]. */
    @Query(
        """
        DELETE FROM match_records
        WHERE id NOT IN (
            SELECT id FROM match_records
            ORDER BY finishedAt DESC
            LIMIT :limit
        )
        """,
    )
    suspend fun trimToLatest(limit: Int)

    @Query(
        """
        SELECT MIN(seconds) FROM match_records
        WHERE outcome = 'Won' AND variant = :variant AND difficulty = :difficulty AND seed = :seed
        """,
    )
    suspend fun findBestWonSeconds(
        variant: String,
        difficulty: String,
        seed: Long,
    ): Int?
}

@Dao
interface BookmarkDao {
    @Query("SELECT * FROM bookmarks ORDER BY createdAt DESC")
    fun observeAll(): Flow<List<BookmarkEntity>>

    @Query("SELECT EXISTS(SELECT 1 FROM bookmarks WHERE `key` = :key)")
    fun observeExists(key: String): Flow<Boolean>

    @Query("SELECT * FROM bookmarks WHERE `key` = :key LIMIT 1")
    suspend fun getByKey(key: String): BookmarkEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(entity: BookmarkEntity)

    @Query("DELETE FROM bookmarks WHERE `key` = :key")
    suspend fun deleteByKey(key: String)
}

@Dao
interface StatBucketDao {
    @Query("SELECT * FROM stat_buckets")
    fun observeAll(): Flow<List<StatBucketEntity>>

    @Query("SELECT * FROM stat_buckets WHERE `key` = :key LIMIT 1")
    suspend fun getByKey(key: String): StatBucketEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(entity: StatBucketEntity)
}

@Dao
interface DailyCompletionDao {
    @Query("SELECT date FROM daily_completions ORDER BY date ASC")
    fun observeDates(): Flow<List<String>>

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun upsert(entity: DailyCompletionEntity)
}

@Dao
interface LessonProgressDao {
    @Query("SELECT lessonId FROM lesson_progress ORDER BY lessonId ASC")
    fun observeCompletedIds(): Flow<List<String>>

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun upsert(entity: LessonProgressEntity)
}
