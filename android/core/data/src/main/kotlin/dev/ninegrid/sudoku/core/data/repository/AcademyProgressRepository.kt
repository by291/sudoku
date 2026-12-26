package dev.ninegrid.sudoku.core.data.repository

import dev.ninegrid.sudoku.core.data.db.LessonProgressDao
import dev.ninegrid.sudoku.core.data.db.LessonProgressEntity
import java.time.Clock
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

/**
 * Repository persisting mastered Techniques Academy lesson IDs with deterministic [Clock] timestamps.
 */
@Singleton
class AcademyProgressRepository
@Inject
constructor(
    private val lessonProgressDao: LessonProgressDao,
    private val clock: Clock
) {
    /** Observes the set of completed lesson IDs reactively across Home, Records, and Academy. */
    fun observeCompletedLessons(): Flow<Set<String>> = lessonProgressDao.observeCompletedIds().map { it.toSet() }

    /** Marks [lessonId] as mastered (idempotent). */
    suspend fun markLessonCompleted(
        lessonId: String,
        nowMillis: Long = clock.millis()
    ) {
        lessonProgressDao.upsert(LessonProgressEntity(lessonId = lessonId, completedAt = nowMillis))
    }
}
