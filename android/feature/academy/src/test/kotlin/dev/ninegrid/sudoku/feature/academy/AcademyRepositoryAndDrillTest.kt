package dev.ninegrid.sudoku.feature.academy

import dev.ninegrid.sudoku.core.data.db.LessonProgressDao
import dev.ninegrid.sudoku.core.data.db.LessonProgressEntity
import dev.ninegrid.sudoku.core.data.repository.AcademyProgressRepository
import dev.ninegrid.sudoku.core.model.ACADEMY_LESSON_COUNT
import dev.ninegrid.sudoku.core.model.BoardGeometry
import dev.ninegrid.sudoku.core.model.LessonTier
import dev.ninegrid.sudoku.core.model.TechniqueLesson
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.File

@OptIn(ExperimentalCoroutinesApi::class)
class AcademyRepositoryAndDrillTest {
    private val mainDispatcher = StandardTestDispatcher()

    @Before
    fun setUp() {
        Dispatchers.setMain(mainDispatcher)
    }

    @After
    fun tearDown() {
        Dispatchers.resetMain()
    }

    private fun resolveSharedLessonsFile(): File {
        // Walk upward from module working directory (`android/feature/academy`) to repo root.
        var dir = File(System.getProperty("user.dir") ?: ".").canonicalFile
        repeat(6) {
            val candidate = File(dir, "shared/academy/lessons.json")
            if (candidate.exists()) return candidate
            dir = dir.parentFile ?: return@repeat
        }
        error("Could not locate shared/academy/lessons.json from ${System.getProperty("user.dir")}")
    }

    @Test
    fun `parses canonical shared lessons JSON into 23 lessons across 5 tiers with valid 81-cell boards`() {
        val raw = resolveSharedLessonsFile().readText(Charsets.UTF_8)
        val lessons: List<TechniqueLesson> = AcademyCurriculumParser.parseLessons(raw)

        assertEquals(ACADEMY_LESSON_COUNT, lessons.size)
        assertEquals(3, lessons.count { it.tier == LessonTier.Beginner })
        assertEquals(5, lessons.count { it.tier == LessonTier.Intermediate })
        assertEquals(4, lessons.count { it.tier == LessonTier.Advanced })
        assertEquals(2, lessons.count { it.tier == LessonTier.Master })
        assertEquals(9, lessons.count { it.tier == LessonTier.Variant })

        for (lesson in lessons) {
            assertEquals(81, BoardGeometry.parseBoardString(lesson.demoBoard).size)
            assertEquals(81, BoardGeometry.parseBoardString(lesson.drill.board).size)
            assertTrue("Lesson ${lesson.id} must have >= 3 steps", lesson.steps.size >= 3)
            assertTrue("Lesson ${lesson.id} must have >= 1 drill target", lesson.drill.targets.isNotEmpty())
        }
    }

    @Test
    fun `drill completes on ANY single valid target hit and persists lesson mastery`() =
        runTest(mainDispatcher) {
            val raw = resolveSharedLessonsFile().readText(Charsets.UTF_8)
            val lessons = AcademyCurriculumParser.parseLessons(raw)
            val multiTargetLesson = lessons.first { it.drill.targets.size > 1 }

            val progressDao = FakeLessonProgressDao()
            val progressRepo = AcademyProgressRepository(progressDao)
            val curriculumRepo =
                object : AcademyCurriculumSource {
                    override suspend fun loadLessons(): List<TechniqueLesson> = lessons
                }

            val vm = LessonDetailViewModel(curriculumRepo, progressRepo, backgroundScope)
            vm.loadLesson(multiTargetLesson.id)
            runCurrent()

            vm.setMode(LessonViewMode.Drill)

            // Wrong tap records error feedback and does NOT complete the drill.
            val wrongTarget = multiTargetLesson.drill.targets.first()
            val wrongDigit = (1..9).first { d -> multiTargetLesson.drill.targets.none { it.cell == wrongTarget.cell && it.digit == d } }
            vm.submitDrillAction(wrongTarget.cell, wrongDigit)
            runCurrent()
            assertFalse(vm.uiState.value.drillSolved)
            assertTrue(vm.uiState.value.drillFeedbackError != null)

            // Hitting ANY single valid target completes the drill and persists mastery.
            val validHit = multiTargetLesson.drill.targets.last()
            vm.submitDrillAction(validHit.cell, validHit.digit)
            runCurrent()

            assertTrue(vm.uiState.value.drillSolved)
            assertTrue(multiTargetLesson.id in progressRepo.observeCompletedLessons().first())
        }

    private class FakeLessonProgressDao : LessonProgressDao {
        private val ids = MutableStateFlow<Set<String>>(emptySet())

        override fun observeCompletedIds(): Flow<List<String>> = ids.map { it.sorted() }

        override suspend fun upsert(entity: LessonProgressEntity) {
            ids.value = ids.value + entity.lessonId
        }
    }
}
