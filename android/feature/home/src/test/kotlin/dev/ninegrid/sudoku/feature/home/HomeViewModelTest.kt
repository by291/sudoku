package dev.ninegrid.sudoku.feature.home

import androidx.datastore.preferences.core.PreferenceDataStoreFactory
import dev.ninegrid.sudoku.core.data.db.DailyCompletionEntity
import dev.ninegrid.sudoku.core.data.db.LessonProgressEntity
import dev.ninegrid.sudoku.core.data.db.StatBucketEntity
import dev.ninegrid.sudoku.core.data.preferences.UserPreferencesDataSource
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.DifficultyReport
import dev.ninegrid.sudoku.core.model.Puzzle
import dev.ninegrid.sudoku.core.model.SavedSession
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.testing.InMemoryDataFixtures
import dev.ninegrid.sudoku.core.testing.MutableClock
import java.io.File
import java.time.Duration
import java.time.Instant
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

@OptIn(ExperimentalCoroutinesApi::class)
class HomeViewModelTest {
    @get:Rule
    val tempFolder = TemporaryFolder()

    private val mainDispatcher = StandardTestDispatcher()

    @Before
    fun setUp() {
        Dispatchers.setMain(mainDispatcher)
    }

    @After
    fun tearDown() {
        Dispatchers.resetMain()
    }

    @Test
    fun `aggregates daily completion status, academy count, and stats`() = runTest(mainDispatcher) {
        val clock = MutableClock(Instant.parse("2026-12-26T12:00:00Z"))
        val fixtures = InMemoryDataFixtures(clock = clock)

        fixtures.dailyDao.upsert(DailyCompletionEntity("2026-12-26", 1_000L))
        fixtures.lessonDao.upsert(LessonProgressEntity("naked-single", 1_000L))
        fixtures.lessonDao.upsert(LessonProgressEntity("hidden-single", 1_001L))
        fixtures.statDao.upsert(
            StatBucketEntity("Classic:Easy", VariantKind.Classic, Difficulty.Easy, completedCount = 3, bestSeconds = 95)
        )

        val vm = createViewModel(backgroundScope, fixtures)

        val state = vm.uiState.first { it.dailyCompleted && it.masteredLessonCount == 2 }
        assertTrue(state.dailyCompleted)
        assertEquals(2, state.masteredLessonCount)
        assertEquals(VariantKind.Classic, state.statsByKey["Classic:Easy"]?.variant)
        assertEquals(Difficulty.Easy, state.statsByKey["Classic:Easy"]?.difficulty)
    }

    @Test
    fun `hasDailyInProgress remains true even when a newer normal variant game becomes primary`() = runTest(mainDispatcher) {
        val clock = MutableClock(Instant.parse("2026-12-26T12:00:00Z"))
        val fixtures = InMemoryDataFixtures(clock = clock)
        val dailyInfo = DailySeed.dailyInfo("2026-12-26")

        val sol = List(81) { (it % 9) + 1 }
        val dailyPuzzle = Puzzle(
            variant = dailyInfo.variant,
            difficulty = dailyInfo.difficulty,
            seed = dailyInfo.seed,
            givens = List(81) { if (it == 0) 0 else sol[it] },
            solution = sol,
            report = DifficultyReport(dailyInfo.difficulty, 100, 1, false, 0, 0)
        )
        val classicPuzzle = dailyPuzzle.copy(variant = VariantKind.Classic, seed = 999L)

        // Start today's daily at t=1000, then play a newer Classic game at t=2000.
        fixtures.sessionRepo.saveSession(
            SavedSession(
                puzzle = dailyPuzzle,
                values = dailyPuzzle.givens,
                notes = List(81) { 0 },
                elapsedSeconds = 42,
                mistakes = 0,
                hintsUsed = 0,
                isDaily = true,
                dailyDate = "2026-12-26",
                savedAt = 1_000L
            )
        )
        fixtures.sessionRepo.saveSession(
            SavedSession(
                puzzle = classicPuzzle,
                values = classicPuzzle.givens,
                notes = List(81) { 0 },
                elapsedSeconds = 10,
                mistakes = 0,
                hintsUsed = 0,
                isDaily = false,
                savedAt = 2_000L
            )
        )

        val vm = createViewModel(backgroundScope, fixtures)

        val state = vm.uiState.first { it.primarySession != null }
        // Primary resume card points to newer Classic, yet Daily row still preserves its in-progress clock.
        assertEquals(VariantKind.Classic, state.primarySession?.variant)
        assertTrue(state.hasDailyInProgress)
        assertEquals(42, state.dailySessionElapsedSeconds)
    }

    @Test
    fun `refreshes todayInfo and clears yesterday daily seal when clock rolls past midnight`() = runTest(mainDispatcher) {
        val clock = MutableClock(Instant.parse("2026-12-26T23:59:00Z"))
        val fixtures = InMemoryDataFixtures(clock = clock)
        fixtures.dailyDao.upsert(DailyCompletionEntity("2026-12-26", 1_000L))

        val vm = createViewModel(backgroundScope, fixtures)
        val day1 = vm.uiState.first { it.dailyCompleted }
        assertEquals("2026-12-26", day1.todayInfo.date)

        // Advance across midnight and trigger foreground resume check.
        clock.advanceBy(Duration.ofMinutes(2))
        fixtures.dateMonitor.refreshIfDateChanged()

        val day2 = vm.uiState.first { it.todayInfo.date == "2026-12-27" }
        assertFalse(day2.dailyCompleted)
        assertFalse(day2.hasDailyInProgress)
    }

    private fun createViewModel(
        scope: CoroutineScope,
        fixtures: InMemoryDataFixtures
    ): HomeViewModel {
        val ds = PreferenceDataStoreFactory.create(
            scope = scope,
            produceFile = { File(tempFolder.newFolder("home_ds_${System.nanoTime()}"), "prefs.preferences_pb") }
        )
        return HomeViewModel(
            sessionRepository = fixtures.sessionRepo,
            recordsRepository = fixtures.recordsRepo,
            academyProgressRepository = fixtures.academyRepo,
            dateMonitor = fixtures.dateMonitor,
            preferencesDataSource = UserPreferencesDataSource(ds)
        )
    }
}
