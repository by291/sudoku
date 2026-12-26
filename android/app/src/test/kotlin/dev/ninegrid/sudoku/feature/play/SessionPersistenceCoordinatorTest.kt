package dev.ninegrid.sudoku.feature.play

import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.DifficultyReport
import dev.ninegrid.sudoku.core.model.MatchOutcome
import dev.ninegrid.sudoku.core.model.Puzzle
import dev.ninegrid.sudoku.core.model.SavedSession
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.testing.InMemoryDataFixtures
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class SessionPersistenceCoordinatorTest {
    private fun sampleSession(
        variant: VariantKind = VariantKind.Classic,
        difficulty: Difficulty = Difficulty.Easy,
        seed: Long = 101L,
        isDaily: Boolean = false,
        dailyDate: String? = null,
        progressed: Boolean = true
    ): SavedSession {
        val sol = List(81) { (it % 9) + 1 }
        val givens = List(81) { if (it < 2) 0 else sol[it] }
        val values = givens.toMutableList().apply { if (progressed) this[0] = sol[0] }
        val puzzle =
            Puzzle(
                variant = variant,
                difficulty = difficulty,
                seed = seed,
                givens = givens,
                solution = sol,
                report = DifficultyReport(difficulty, 80, 1, false, 0, 0)
            )
        return SavedSession(
            puzzle = puzzle,
            values = values,
            notes = List(81) { 0 },
            elapsedSeconds = 42,
            mistakes = 1,
            hintsUsed = 0,
            isDaily = isDaily,
            dailyDate = dailyDate,
            savedAt = 1_000L
        )
    }

    @Test
    fun `debounced save superseded by settleVictory never resurrects cleared session slot`() = runTest {
        val dispatcher = StandardTestDispatcher(testScheduler)
        val fixtures = InMemoryDataFixtures(defaultDispatcher = dispatcher)
        val coordinator = SessionPersistenceCoordinator(fixtures.sessionRepo, fixtures.recordsRepo, backgroundScope)
        val session = sampleSession()

        coordinator.scheduleDebouncedSave(session, delayMs = 350L)
        coordinator.settleVictory(
            variant = session.puzzle.variant,
            difficulty = session.puzzle.difficulty,
            seconds = session.elapsedSeconds,
            seed = session.puzzle.seed,
            mistakes = session.mistakes,
            hintsUsed = session.hintsUsed,
            isDaily = false,
            dateStr = "2026-12-26",
            nowMillis = 2_000L
        )

        advanceTimeBy(1_000L)
        runCurrent()

        assertNull(fixtures.sessionRepo.getVariantSession(VariantKind.Classic))
        assertEquals(1, fixtures.recordsRepo.observeHistory().first().size)
    }

    @Test
    fun `flushNow followed immediately by settleVictory executes strictly in FIFO order leaving slot empty`() = runTest {
        val dispatcher = StandardTestDispatcher(testScheduler)
        val fixtures = InMemoryDataFixtures(defaultDispatcher = dispatcher)
        val coordinator = SessionPersistenceCoordinator(fixtures.sessionRepo, fixtures.recordsRepo, backgroundScope)
        val session = sampleSession(variant = VariantKind.Killer, difficulty = Difficulty.Hard, seed = 777L)

        // Rapidly queue a flush right before winning -> flush must NOT overtake settleVictory's delete.
        coordinator.flushNow(session)
        coordinator.settleVictory(
            variant = VariantKind.Killer,
            difficulty = Difficulty.Hard,
            seconds = 55,
            seed = 777L,
            mistakes = 0,
            hintsUsed = 0,
            isDaily = false,
            dateStr = "2026-12-26",
            nowMillis = 3_000L
        )
        runCurrent()

        assertNull(fixtures.sessionRepo.getVariantSession(VariantKind.Killer))
        assertEquals(MatchOutcome.Won, fixtures.recordsRepo.observeHistory().first().single().outcome)
    }

    @Test
    fun `archiveAndClearSession on a progressed Daily session records Abandoned with original date and clears daily slot`() = runTest {
        val dispatcher = StandardTestDispatcher(testScheduler)
        val fixtures = InMemoryDataFixtures(defaultDispatcher = dispatcher)
        val coordinator = SessionPersistenceCoordinator(fixtures.sessionRepo, fixtures.recordsRepo, backgroundScope)
        val dailySession = sampleSession(isDaily = true, dailyDate = "2026-12-26", seed = 555L)

        fixtures.sessionRepo.saveSession(dailySession)
        assertTrue(fixtures.sessionRepo.getDailySession(expectedSeed = 555L) != null)

        coordinator.archiveAndClearSession(
            session = dailySession,
            dateStr = "2026-12-26",
            nowMillis = 4_000L
        )

        assertNull(fixtures.sessionRepo.getDailySession())
        val archived = fixtures.recordsRepo.observeHistory().first().single()
        assertEquals(MatchOutcome.Abandoned, archived.outcome)
        assertTrue(archived.isDaily)
        assertEquals("2026-12-26", archived.date)
    }

    @Test
    fun `cancelPendingDebounce aborts unfired debounced save`() = runTest {
        val dispatcher = StandardTestDispatcher(testScheduler)
        val fixtures = InMemoryDataFixtures(defaultDispatcher = dispatcher)
        val coordinator = SessionPersistenceCoordinator(fixtures.sessionRepo, fixtures.recordsRepo, backgroundScope)

        coordinator.scheduleDebouncedSave(sampleSession(), delayMs = 350L)
        coordinator.cancelPendingDebounce()
        advanceTimeBy(1_000L)
        runCurrent()

        assertEquals(0, fixtures.sessionDao.upsertCount)
        assertNull(fixtures.sessionRepo.getVariantSession(VariantKind.Classic))
    }
}
