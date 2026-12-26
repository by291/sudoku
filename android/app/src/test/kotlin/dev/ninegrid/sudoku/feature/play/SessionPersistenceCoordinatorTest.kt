package dev.ninegrid.sudoku.feature.play

import dev.ninegrid.sudoku.core.data.db.ActiveSessionEntity
import dev.ninegrid.sudoku.core.data.db.SessionDao
import dev.ninegrid.sudoku.core.data.repository.RecordsRepository
import dev.ninegrid.sudoku.core.data.repository.SessionRepository
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.DifficultyReport
import dev.ninegrid.sudoku.core.model.MatchOutcome
import dev.ninegrid.sudoku.core.model.Puzzle
import dev.ninegrid.sudoku.core.model.SavedSession
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.testing.FakeSessionDao
import dev.ninegrid.sudoku.core.testing.InMemoryDataFixtures
import kotlinx.coroutines.CompletableDeferred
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

    @Test
    fun `debounced saves for two distinct slots do not cancel each other`() = runTest {
        val dispatcher = StandardTestDispatcher(testScheduler)
        val fixtures = InMemoryDataFixtures(defaultDispatcher = dispatcher)
        val coordinator = SessionPersistenceCoordinator(fixtures.sessionRepo, fixtures.recordsRepo, backgroundScope)

        coordinator.scheduleDebouncedSave(sampleSession(variant = VariantKind.Classic, seed = 101L), delayMs = 350L)
        coordinator.scheduleDebouncedSave(sampleSession(variant = VariantKind.Killer, seed = 202L), delayMs = 350L)

        advanceTimeBy(500L)
        runCurrent()

        assertEquals(101L, fixtures.sessionRepo.getVariantSession(VariantKind.Classic)?.puzzle?.seed)
        assertEquals(202L, fixtures.sessionRepo.getVariantSession(VariantKind.Killer)?.puzzle?.seed)
    }

    @Test
    fun `in-flight suspended flushNow inside ioMutex followed by settleVictory still leaves slot empty`() = runTest {
        val dispatcher = StandardTestDispatcher(testScheduler)
        val upsertEntered = CompletableDeferred<Unit>()
        val releaseUpsert = CompletableDeferred<Unit>()
        val delegateDao = FakeSessionDao()
        val gatedDao = object : SessionDao by delegateDao {
            override suspend fun upsert(entity: ActiveSessionEntity) {
                upsertEntered.complete(Unit)
                releaseUpsert.await()
                delegateDao.upsert(entity)
            }
        }
        val fixtures = InMemoryDataFixtures(defaultDispatcher = dispatcher)
        val gatedSessionRepo = SessionRepository(gatedDao, fixtures.dailyDao, dispatcher)
        val gatedRecordsRepo =
            RecordsRepository(
                transactionRunner = fixtures.transactionRunner,
                matchRecordDao = fixtures.matchDao,
                bookmarkDao = fixtures.bookmarkDao,
                statBucketDao = fixtures.statDao,
                dailyCompletionDao = fixtures.dailyDao,
                sessionDao = gatedDao,
                clock = fixtures.clock
            )
        val coordinator = SessionPersistenceCoordinator(gatedSessionRepo, gatedRecordsRepo, backgroundScope)
        val session = sampleSession(variant = VariantKind.Killer, difficulty = Difficulty.Hard, seed = 909L)

        // Start flushNow and let it suspend inside ioMutex during Room upsert.
        coordinator.flushNow(session)
        runCurrent()
        assertTrue(upsertEntered.isCompleted)

        // Queue settleVictory while flushNow is actively holding ioMutex.
        coordinator.settleVictory(
            variant = VariantKind.Killer,
            difficulty = Difficulty.Hard,
            seconds = 80,
            seed = 909L,
            mistakes = 0,
            hintsUsed = 0,
            isDaily = false,
            dateStr = "2026-12-26",
            nowMillis = 5_000L
        )
        runCurrent()

        // Release the in-flight upsert -> settleVictory must execute AFTER it and clear the slot.
        releaseUpsert.complete(Unit)
        runCurrent()

        assertNull(gatedSessionRepo.getVariantSession(VariantKind.Killer))
        assertEquals(MatchOutcome.Won, gatedRecordsRepo.observeHistory().first().single().outcome)
    }
}
