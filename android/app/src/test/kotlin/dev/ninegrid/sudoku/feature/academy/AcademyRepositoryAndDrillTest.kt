package dev.ninegrid.sudoku.feature.academy

import dev.ninegrid.sudoku.core.data.repository.AcademyProgressRepository
import dev.ninegrid.sudoku.core.model.ACADEMY_LESSON_COUNT
import dev.ninegrid.sudoku.core.model.BoardGeometry
import dev.ninegrid.sudoku.core.model.CandidateTone
import dev.ninegrid.sudoku.core.model.DrillMode
import dev.ninegrid.sudoku.core.model.LessonTier
import dev.ninegrid.sudoku.core.model.TechniqueLesson
import dev.ninegrid.sudoku.core.testing.FakeLessonProgressDao
import dev.ninegrid.sudoku.core.testing.MutableClock
import java.io.File
import java.time.Instant
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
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
        // Walk upward from module working directory (`android/app`) to repo root.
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
    fun `drill completes on ANY single valid target hit and persists lesson mastery`() = runTest(mainDispatcher) {
        val raw = resolveSharedLessonsFile().readText(Charsets.UTF_8)
        val lessons = AcademyCurriculumParser.parseLessons(raw)
        val multiTargetLesson = lessons.first { it.drill.targets.size > 1 }

        val progressDao = FakeLessonProgressDao()
        val progressRepo = AcademyProgressRepository(progressDao, MutableClock())
        val curriculumRepo =
            object : AcademyCurriculumSource {
                override suspend fun loadLessons(): List<TechniqueLesson> = lessons
            }

        val vm = LessonDetailViewModel(
            lessonId = multiTargetLesson.id,
            curriculumSource = curriculumRepo,
            academyProgressRepository = progressRepo,
            persistenceScope = backgroundScope
        )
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

    @Test
    fun `demo snapshot for beginner lesson with showAllCandidates false only shows highlighted candidates on empty cells`() = runTest(mainDispatcher) {
        val raw = resolveSharedLessonsFile().readText(Charsets.UTF_8)
        val lessons = AcademyCurriculumParser.parseLessons(raw)
        val targetLesson =
            lessons.first { lesson ->
                !lesson.showAllCandidates &&
                    lesson.steps.any { step ->
                        step.placement == null && (step.highlightCandidates.isNotEmpty() || step.eliminations.isNotEmpty())
                    }
            }
        val targetStepIndex =
            targetLesson.steps.indexOfFirst { step ->
                step.placement == null && (step.highlightCandidates.isNotEmpty() || step.eliminations.isNotEmpty())
            }

        val progressRepo = AcademyProgressRepository(FakeLessonProgressDao(), MutableClock())
        val vm =
            LessonDetailViewModel(
                lessonId = targetLesson.id,
                curriculumSource = object : AcademyCurriculumSource {
                    override suspend fun loadLessons(): List<TechniqueLesson> = lessons
                },
                academyProgressRepository = progressRepo,
                persistenceScope = backgroundScope
            )
        runCurrent()

        repeat(targetStepIndex) { vm.nextStep() }
        val step = targetLesson.steps[targetStepIndex]
        val expectedMaskByCell = IntArray(81)
        for (hc in step.highlightCandidates) {
            expectedMaskByCell[hc.cell] = expectedMaskByCell[hc.cell] or (1 shl (hc.digit - 1))
        }
        for (elim in step.eliminations) {
            expectedMaskByCell[elim.cell] = expectedMaskByCell[elim.cell] or (1 shl (elim.digit - 1))
        }

        val values = vm.uiState.value.board.values
        val notes = vm.uiState.value.board.notes
        var verifiedHighlightedEmptyCell = 0
        for (cell in 0 until 81) {
            if (expectedMaskByCell[cell] == 0 || values[cell] != 0) {
                assertEquals(
                    "Beginner lesson ${targetLesson.id} step $targetStepIndex leaked candidate mask into cell $cell",
                    0,
                    notes[cell]
                )
            } else {
                assertEquals(
                    "Highlighted empty cell $cell must display strictly its highlighted candidate bits",
                    expectedMaskByCell[cell],
                    notes[cell]
                )
                verifiedHighlightedEmptyCell += 1
            }
        }
        assertTrue("Expected at least one highlighted empty cell to be verified", verifiedHighlightedEmptyCell > 0)
    }

    @Test
    fun `missing lessonId surfaces errorMessage instead of silently falling back to lesson 1`() = runTest(mainDispatcher) {
        val raw = resolveSharedLessonsFile().readText(Charsets.UTF_8)
        val lessons = AcademyCurriculumParser.parseLessons(raw)
        val progressRepo = AcademyProgressRepository(FakeLessonProgressDao(), MutableClock())

        val vm =
            LessonDetailViewModel(
                lessonId = "non-existent-lesson-id",
                curriculumSource = object : AcademyCurriculumSource {
                    override suspend fun loadLessons(): List<TechniqueLesson> = lessons
                },
                academyProgressRepository = progressRepo,
                persistenceScope = backgroundScope
            )
        runCurrent()

        assertFalse(vm.uiState.value.loading)
        assertEquals(null, vm.uiState.value.lesson)
        assertTrue(vm.uiState.value.errorMessage != null)
    }

    @Test
    fun `solving a multi-target elimination drill highlights all drill targets as eliminated`() = runTest(mainDispatcher) {
        val raw = resolveSharedLessonsFile().readText(Charsets.UTF_8)
        val lessons = AcademyCurriculumParser.parseLessons(raw)
        val multiElimLesson =
            lessons.first { it.drill.mode == DrillMode.Eliminate && it.drill.targets.size > 1 }

        val progressRepo = AcademyProgressRepository(FakeLessonProgressDao(), MutableClock())
        val vm =
            LessonDetailViewModel(
                lessonId = multiElimLesson.id,
                curriculumSource = object : AcademyCurriculumSource {
                    override suspend fun loadLessons(): List<TechniqueLesson> = lessons
                },
                academyProgressRepository = progressRepo,
                persistenceScope = backgroundScope
            )
        runCurrent()

        vm.setMode(LessonViewMode.Drill)
        val firstTarget = multiElimLesson.drill.targets.first()
        vm.submitDrillAction(firstTarget.cell, firstTarget.digit)
        runCurrent()

        val eliminatedSet =
            vm.uiState.value.board.overlay.highlightCandidates
                .filter { it.tone == CandidateTone.Eliminate }
                .map { it.cell to it.digit }
                .toSet()

        for (target in multiElimLesson.drill.targets) {
            assertTrue(
                "Expected target (${target.cell}, ${target.digit}) to be marked Eliminate after solving",
                (target.cell to target.digit) in eliminatedSet
            )
        }
    }

    @Test
    fun `curriculum load failure surfaces errorMessage and retry recovers cleanly`() = runTest(mainDispatcher) {
        val raw = resolveSharedLessonsFile().readText(Charsets.UTF_8)
        val lessons = AcademyCurriculumParser.parseLessons(raw)
        var shouldFail = true

        val flakySource =
            object : AcademyCurriculumSource {
                override suspend fun loadLessons(): List<TechniqueLesson> {
                    if (shouldFail) throw IllegalStateException("corrupt asset")
                    return lessons
                }
            }
        val progressRepo = AcademyProgressRepository(FakeLessonProgressDao(), MutableClock())

        val detailVm =
            LessonDetailViewModel(
                lessonId = lessons.first().id,
                curriculumSource = flakySource,
                academyProgressRepository = progressRepo,
                persistenceScope = backgroundScope
            )
        val catalogVm = AcademyCatalogViewModel(flakySource, progressRepo)
        runCurrent()

        assertFalse(detailVm.uiState.value.loading)
        assertTrue(detailVm.uiState.value.errorMessage != null)
        assertFalse(catalogVm.uiState.first { !it.loading }.loading)
        assertTrue(catalogVm.uiState.value.errorMessage != null)

        shouldFail = false
        detailVm.retry()
        catalogVm.retry()
        runCurrent()

        assertEquals(lessons.first().id, detailVm.uiState.value.lesson?.id)
        assertEquals(null, detailVm.uiState.value.errorMessage)
        assertEquals(ACADEMY_LESSON_COUNT, catalogVm.uiState.first { it.allLessons.isNotEmpty() }.allLessons.size)
        assertEquals(null, catalogVm.uiState.value.errorMessage)
    }

    @Test
    fun `AcademyProgressRepository stamps completedAt using injected Clock`() = runTest(mainDispatcher) {
        val fixedClock = MutableClock(Instant.ofEpochMilli(123_456_789L))
        val dao = FakeLessonProgressDao()
        val repo = AcademyProgressRepository(dao, fixedClock)

        repo.markLessonCompleted("naked-single")

        assertEquals(123_456_789L, dao.completedAt("naked-single"))
    }
}
