package dev.ninegrid.sudoku.core.data.repository

import dev.ninegrid.sudoku.core.data.db.LessonProgressDao
import dev.ninegrid.sudoku.core.data.db.LessonProgressEntity
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Repository persisting mastered Techniques Academy lesson IDs.
 */
@Singleton
class AcademyProgressRepository
    @Inject
    constructor(
        private val lessonProgressDao: LessonProgressDao,
    ) {
        /** Observes the set of completed lesson IDs reactively across Home, Records, and Academy. */
        fun observeCompletedLessons(): Flow<Set<String>> = lessonProgressDao.observeCompletedIds().map { it.toSet() }

        /** Marks [lessonId] as mastered (idempotent). */
        suspend fun markLessonCompleted(
            lessonId: String,
            nowMillis: Long = System.currentTimeMillis(),
        ) {
            lessonProgressDao.upsert(LessonProgressEntity(lessonId = lessonId, completedAt = nowMillis))
        }
    }
