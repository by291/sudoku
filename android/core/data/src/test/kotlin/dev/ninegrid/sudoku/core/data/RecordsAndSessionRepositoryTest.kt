package dev.ninegrid.sudoku.core.data

import dev.ninegrid.sudoku.core.data.db.ActiveSessionEntity
import dev.ninegrid.sudoku.core.data.db.DailyCompletionEntity
import dev.ninegrid.sudoku.core.data.di.DataModule
import dev.ninegrid.sudoku.core.data.preferences.UserPreferencesDataSource
import dev.ninegrid.sudoku.core.model.BookmarkedPuzzle
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.DifficultyReport
import dev.ninegrid.sudoku.core.model.MatchOutcome
import dev.ninegrid.sudoku.core.model.Puzzle
import dev.ninegrid.sudoku.core.model.SavedSession
import dev.ninegrid.sudoku.core.model.StatBucket
import dev.ninegrid.sudoku.core.model.ThemeMode
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.testing.InMemoryDataFixtures
import dev.ninegrid.sudoku.core.testing.MutableClock
import java.io.File
import java.time.Duration
import java.time.Instant
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class RecordsAndSessionRepositoryTest {
    @get:Rule
    val tempFolder = TemporaryFolder()

    private fun samplePuzzle(
        variant: VariantKind = VariantKind.Classic,
        difficulty: Difficulty = Difficulty.Medium,
        seed: Long = 20261226L
    ): Puzzle {
        val sol = List(81) { (it % 9) + 1 }
        return Puzzle(
            variant = variant,
            difficulty = difficulty,
            seed = seed,
            givens = List(81) { if (it < 40) 0 else sol[it] },
            solution = sol,
            regions = null,
            cages = emptyList(),
            report = DifficultyReport(difficulty, 240, 2, false, 0, 0)
        )
    }

    @Test
    fun `recordCompletion atomically updates stats, caps history at 100, records daily, tightens bookmark best, and clears session`() = runTest {
        val fixtures = InMemoryDataFixtures()
        val puzzle = samplePuzzle(VariantKind.AntiKnight, Difficulty.Medium, 448_607_352_125_436L)

        // Seed an active daily session and bookmark the same puzzle before winning.
        fixtures.sessionRepo.saveSession(
            SavedSession(
                puzzle = puzzle,
                values = puzzle.givens,
                notes = List(81) { 0 },
                elapsedSeconds = 120,
                mistakes = 1,
                hintsUsed = 0,
                isDaily = true,
                dailyDate = "2026-12-26",
                savedAt = 1_000L
            )
        )
        assertTrue(fixtures.recordsRepo.toggleBookmark(puzzle.variant, puzzle.difficulty, puzzle.seed))

        // Insert 105 wins to verify 100-entry history cap while keeping cumulative stats accurate.
        for (i in 1..105) {
            fixtures.recordsRepo.recordCompletion(
                variant = puzzle.variant,
                difficulty = puzzle.difficulty,
                seconds = 300 - i,
                seed = puzzle.seed,
                mistakes = 0,
                hintsUsed = 0,
                isDaily = (i == 105),
                dateStr = "2026-12-26"
            )
        }

        val stats = fixtures.recordsRepo.observeStats().first()
        val bucket = stats[StatBucket.keyOf(puzzle.variant, puzzle.difficulty)]
        assertNotNull(bucket)
        assertEquals(105, bucket!!.completedCount)
        assertEquals(195, bucket.bestSeconds)

        val history = fixtures.recordsRepo.observeHistory().first()
        assertEquals(100, history.size)
        assertEquals(MatchOutcome.Won, history.first().outcome)

        val dailyDates = fixtures.recordsRepo.observeDailyCompletedDates().first()
        assertEquals(listOf("2026-12-26"), dailyDates)

        val bookmark = fixtures.recordsRepo.observeBookmarks().first().single()
        assertEquals(195, bookmark.bestSeconds)

        // Daily session slot was cleared inside the completion transaction.
        assertNull(fixtures.sessionRepo.getDailySession(expectedSeed = puzzle.seed))
    }

    @Test
    fun `recordAbandonedGame skips zero-progress boards and archives progressed games`() = runTest {
        val fixtures = InMemoryDataFixtures()
        val puzzle = samplePuzzle(VariantKind.Killer, Difficulty.Hard, 888L)
        val emptyNotes = List(81) { 0 }

        val skipped = fixtures.recordsRepo.recordAbandonedGame(
            variant = puzzle.variant,
            difficulty = puzzle.difficulty,
            seed = puzzle.seed,
            seconds = 25,
            mistakes = 0,
            hintsUsed = 0,
            givens = puzzle.givens,
            values = puzzle.givens,
            notes = emptyNotes,
            isDaily = false,
            dateStr = "2026-12-26"
        )
        assertNull(skipped)
        assertTrue(fixtures.recordsRepo.observeHistory().first().isEmpty())

        // Fill 20 of the 40 empty cells (50% progress).
        val halfFilled = puzzle.givens.toMutableList()
        for (i in 0 until 20) {
            halfFilled[i] = puzzle.solution[i]
        }

        val recorded = fixtures.recordsRepo.recordAbandonedGame(
            variant = puzzle.variant,
            difficulty = puzzle.difficulty,
            seed = puzzle.seed,
            seconds = 90,
            mistakes = 2,
            hintsUsed = 1,
            givens = puzzle.givens,
            values = halfFilled,
            notes = emptyNotes,
            isDaily = false,
            dateStr = "2026-12-26"
        )
        assertNotNull(recorded)
        assertEquals(MatchOutcome.Abandoned, recorded!!.outcome)
        assertEquals(50, recorded.progressPct)
    }

    @Test
    fun `bookmarks backfill bestSeconds from history and clamp notes to 80 chars`() = runTest {
        val fixtures = InMemoryDataFixtures()
        fixtures.recordsRepo.recordCompletion(
            variant = VariantKind.Diagonal,
            difficulty = Difficulty.Easy,
            seconds = 74,
            seed = 555L,
            mistakes = 0,
            hintsUsed = 0,
            isDaily = false,
            dateStr = "2026-12-26"
        )

        assertTrue(fixtures.recordsRepo.toggleBookmark(VariantKind.Diagonal, Difficulty.Easy, 555L))
        val key = BookmarkedPuzzle.keyOf(VariantKind.Diagonal, Difficulty.Easy, 555L)
        assertEquals(74, fixtures.recordsRepo.observeBookmarks().first().single().bestSeconds)

        val longNote = "  " + "好".repeat(120) + "  "
        fixtures.recordsRepo.updateBookmarkNote(key, longNote)
        assertEquals(80, fixtures.recordsRepo.observeBookmarks().first().single().note.length)
    }

    @Test
    fun `observeSessionOverview projects lightweight summaries without decoding puzzle JSON and reacts to midnight rollover`() = runTest {
        val fixtures = InMemoryDataFixtures()
        val day1 = "2026-12-26"
        val day2 = "2026-12-27"
        val day1Info = DailySeed.dailyInfo(day1)

        // Insert a row whose JSON blobs are intentionally invalid to prove overview never parses JSON.
        fixtures.sessionDao.upsert(
            ActiveSessionEntity(
                slotKey = SavedSession.DAILY_SLOT_KEY,
                variant = day1Info.variant,
                difficulty = day1Info.difficulty,
                seed = day1Info.seed,
                progressPct = 62,
                puzzleJson = "{not-valid-json}",
                valuesJson = "{not-valid-json}",
                notesJson = "{not-valid-json}",
                elapsedSeconds = 88,
                mistakes = 1,
                hintsUsed = 0,
                isDaily = true,
                dailyDate = day1,
                savedAt = 2_000L
            )
        )
        fixtures.sessionDao.upsert(
            ActiveSessionEntity(
                slotKey = SavedSession.variantSlotKey(VariantKind.Classic),
                variant = VariantKind.Classic,
                difficulty = Difficulty.Easy,
                seed = 111L,
                progressPct = 25,
                puzzleJson = "{not-valid-json}",
                valuesJson = "{not-valid-json}",
                notesJson = "{not-valid-json}",
                elapsedSeconds = 30,
                mistakes = 0,
                hintsUsed = 0,
                isDaily = false,
                dailyDate = null,
                savedAt = 1_000L
            )
        )

        val todayFlow = MutableStateFlow(day1)
        val overviewDay1 = fixtures.sessionRepo.observeSessionOverview(todayFlow).first()
        assertNotNull(overviewDay1.todayDailySession)
        assertEquals(62, overviewDay1.todayDailySession?.progressPct)
        assertEquals(day1, overviewDay1.todayDailySession?.dailyDate)
        assertEquals(day1Info.variant, overviewDay1.primarySession?.variant)
        assertTrue(overviewDay1.primarySession?.isDaily == true)

        // Complete Day 1 daily -> primary falls back to Classic and dailyCompleted flips true.
        fixtures.dailyDao.upsert(DailyCompletionEntity(day1, 3_000L))
        val afterComplete = fixtures.sessionRepo.observeSessionOverview(todayFlow).first()
        assertTrue(afterComplete.dailyCompleted)
        assertNull(afterComplete.todayDailySession)
        assertEquals(VariantKind.Classic, afterComplete.primarySession?.variant)
        assertEquals(25, afterComplete.primarySession?.progressPct)

        // Roll clock past midnight to Day 2 -> Day 1 completion clears and stale Day 1 daily stays hidden.
        todayFlow.value = day2
        val overviewDay2 = fixtures.sessionRepo.observeSessionOverview(todayFlow).first()
        assertFalse(overviewDay2.dailyCompleted)
        assertNull(overviewDay2.todayDailySession)
        assertEquals(VariantKind.Classic, overviewDay2.primarySession?.variant)
    }

    @Test
    fun `saveSession and getDailySession round-trip dailyDate and progressPct`() = runTest {
        val fixtures = InMemoryDataFixtures()
        val dailyInfo = DailySeed.dailyInfo("2026-12-26")
        val puzzle = samplePuzzle(dailyInfo.variant, dailyInfo.difficulty, dailyInfo.seed)
        val halfValues = puzzle.givens.toMutableList().apply {
            for (i in 0 until 20) this[i] = puzzle.solution[i]
        }

        fixtures.sessionRepo.saveSession(
            SavedSession(
                puzzle = puzzle,
                values = halfValues,
                notes = List(81) { 0 },
                elapsedSeconds = 45,
                mistakes = 1,
                hintsUsed = 0,
                isDaily = true,
                dailyDate = "2026-12-26",
                savedAt = 5_000L
            )
        )

        val restored = fixtures.sessionRepo.getDailySession(expectedSeed = dailyInfo.seed)
        assertNotNull(restored)
        assertEquals("2026-12-26", restored?.dailyDate)

        val overview = fixtures.sessionRepo.observeSessionOverview(flowOf("2026-12-26")).first()
        assertEquals(50, overview.todayDailySession?.progressPct)
    }

    @Test
    fun `LocalDateMonitor emits new date after clock crosses midnight`() {
        val clock = MutableClock(Instant.parse("2026-12-26T23:59:00Z"))
        val fixtures = InMemoryDataFixtures(clock = clock)

        assertEquals("2026-12-26", fixtures.dateMonitor.todayDateFlow.value)
        assertFalse(fixtures.dateMonitor.refreshIfDateChanged())

        clock.advanceBy(Duration.ofMinutes(2))
        assertTrue(fixtures.dateMonitor.refreshIfDateChanged())
        assertEquals("2026-12-27", fixtures.dateMonitor.todayDateFlow.value)
        assertFalse(fixtures.dateMonitor.refreshIfDateChanged())
    }

    @Test
    fun `preferences DataStore persists settings and recovers cleanly from corrupted file`() = runTest {
        val prefsFile = File(tempFolder.newFolder("ds"), "ninegrid_prefs.preferences_pb")
        // Seed corrupted binary garbage before initializing DataStore.
        prefsFile.writeBytes(byteArrayOf(0x00, 0xFF.toByte(), 0x13, 0x37, 0x7F))

        val dataStore = DataModule.createPreferencesDataStore(
            scope = backgroundScope,
            produceFile = { prefsFile }
        )
        val prefs = UserPreferencesDataSource(dataStore)

        // Corruption handler falls back to defaults instead of throwing CorruptionException.
        val initial = prefs.preferencesFlow.first()
        assertEquals(ThemeMode.System, initial.themeMode)
        assertTrue(initial.hapticsEnabled)
        assertFalse(initial.keepScreenOn)
        assertTrue(initial.conflictHighlightEnabled)
        assertTrue(initial.digitLockEnabled)

        prefs.setThemeMode(ThemeMode.Dark)
        prefs.setHapticsEnabled(false)
        prefs.setKeepScreenOn(true)
        prefs.setConflictHighlightEnabled(false)
        prefs.setDigitLockEnabled(false)

        val updated = prefs.preferencesFlow.first()
        assertEquals(ThemeMode.Dark, updated.themeMode)
        assertFalse(updated.hapticsEnabled)
        assertTrue(updated.keepScreenOn)
        assertFalse(updated.conflictHighlightEnabled)
        assertFalse(updated.digitLockEnabled)
    }
}
