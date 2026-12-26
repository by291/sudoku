package dev.ninegrid.sudoku.feature.records

import dev.ninegrid.sudoku.core.data.db.DailyCompletionEntity
import dev.ninegrid.sudoku.core.data.db.LessonProgressEntity
import dev.ninegrid.sudoku.core.data.db.StatBucketEntity
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.model.VariantMetaCatalog
import dev.ninegrid.sudoku.core.testing.InMemoryDataFixtures
import dev.ninegrid.sudoku.core.testing.MutableClock
import java.time.Duration
import java.time.Instant
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class RecordsViewModelTest {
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
    fun `computes conquest totals, fastest variant, academy mastery, and 28-day daily window`() = runTest(mainDispatcher) {
        val clock = MutableClock(Instant.parse("2026-12-26T12:00:00Z"))
        val fixtures = InMemoryDataFixtures(clock = clock)

        fixtures.statDao.upsert(
            StatBucketEntity("Classic:Easy", VariantKind.Classic, Difficulty.Easy, completedCount = 2, bestSeconds = 110)
        )
        fixtures.statDao.upsert(
            StatBucketEntity("Diagonal:Medium", VariantKind.Diagonal, Difficulty.Medium, completedCount = 1, bestSeconds = 75)
        )
        fixtures.dailyDao.upsert(DailyCompletionEntity("2026-12-26", 1_000L))
        fixtures.dailyDao.upsert(DailyCompletionEntity("2020-01-01", 500L)) // Outside 28-day window
        fixtures.lessonDao.upsert(LessonProgressEntity("naked-single", 1_000L))

        val vm = RecordsViewModel(fixtures.recordsRepo, fixtures.academyRepo, fixtures.dateMonitor)
        val state = vm.uiState.first { it.totalSolved == 3 && it.masteredLessons == 1 }

        assertEquals(2, state.conqueredSlots)
        assertEquals(3, state.totalSolved)
        assertEquals(75, state.fastestSeconds)
        assertEquals(VariantKind.Diagonal, state.fastestVariant)
        assertEquals(28, state.last28Days.size)
        assertEquals("2026-12-26", state.last28Days.last())
        assertEquals(1, state.dailyCompletedInWindow)
    }

    @Test
    fun `slides 28-day footprint window forward when LocalDateMonitor rolls past midnight`() = runTest(mainDispatcher) {
        val clock = MutableClock(Instant.parse("2026-12-26T23:58:00Z"))
        val fixtures = InMemoryDataFixtures(clock = clock)
        // First day of the 2026-12-26 28-day window is 2026-11-29; it drops out on 2026-12-27.
        fixtures.dailyDao.upsert(DailyCompletionEntity("2026-11-29", 1_000L))

        val vm = RecordsViewModel(fixtures.recordsRepo, fixtures.academyRepo, fixtures.dateMonitor)
        val day1 = vm.uiState.first { it.dailyCompletedInWindow == 1 }
        assertEquals("2026-12-26", day1.todayDate)
        assertEquals("2026-11-29", day1.last28Days.first())

        clock.advanceBy(Duration.ofMinutes(5))
        fixtures.dateMonitor.refreshIfDateChanged()

        val day2 = vm.uiState.first { it.todayDate == "2026-12-27" }
        assertEquals("2026-12-27", day2.last28Days.last())
        assertEquals(0, day2.dailyCompletedInWindow)
    }

    @Test
    fun `exposes computed totalConquestSlots and preserves null bestSeconds without fabricating 00_00`() = runTest(mainDispatcher) {
        val fixtures = InMemoryDataFixtures()
        fixtures.statDao.upsert(
            StatBucketEntity("Classic:Hard", VariantKind.Classic, Difficulty.Hard, completedCount = 1, bestSeconds = null)
        )

        val vm = RecordsViewModel(fixtures.recordsRepo, fixtures.academyRepo, fixtures.dateMonitor)
        val state = vm.uiState.first { it.conqueredSlots == 1 }

        assertEquals(
            VariantMetaCatalog.variants.size * VariantMetaCatalog.difficulties.size,
            state.totalConquestSlots
        )
        assertEquals(1, state.conqueredSlots)
        assertNull(state.fastestSeconds)
        assertNull(state.fastestVariant)
    }
}
