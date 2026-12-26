package dev.ninegrid.sudoku.core.data

import androidx.datastore.preferences.core.PreferenceDataStoreFactory
import dev.ninegrid.sudoku.core.data.db.ActiveSessionEntity
import dev.ninegrid.sudoku.core.data.db.BookmarkDao
import dev.ninegrid.sudoku.core.data.db.BookmarkEntity
import dev.ninegrid.sudoku.core.data.db.DailyCompletionDao
import dev.ninegrid.sudoku.core.data.db.DailyCompletionEntity
import dev.ninegrid.sudoku.core.data.db.LessonProgressDao
import dev.ninegrid.sudoku.core.data.db.LessonProgressEntity
import dev.ninegrid.sudoku.core.data.db.MatchRecordDao
import dev.ninegrid.sudoku.core.data.db.MatchRecordEntity
import dev.ninegrid.sudoku.core.data.db.SessionDao
import dev.ninegrid.sudoku.core.data.db.StatBucketDao
import dev.ninegrid.sudoku.core.data.db.StatBucketEntity
import dev.ninegrid.sudoku.core.data.db.TransactionRunner
import dev.ninegrid.sudoku.core.data.preferences.UserPreferencesDataSource
import dev.ninegrid.sudoku.core.data.repository.AcademyProgressRepository
import dev.ninegrid.sudoku.core.data.repository.RecordsRepository
import dev.ninegrid.sudoku.core.data.repository.SessionRepository
import dev.ninegrid.sudoku.core.model.BookmarkedPuzzle
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.DifficultyReport
import dev.ninegrid.sudoku.core.model.MatchOutcome
import dev.ninegrid.sudoku.core.model.Puzzle
import dev.ninegrid.sudoku.core.model.SavedSession
import dev.ninegrid.sudoku.core.model.ThemeMode
import dev.ninegrid.sudoku.core.model.VariantKind
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

class RecordsAndSessionRepositoryTest {
    @get:Rule
    val tempFolder = TemporaryFolder()

    private fun samplePuzzle(
        variant: VariantKind = VariantKind.Classic,
        difficulty: Difficulty = Difficulty.Medium,
        seed: Long = 20261226L,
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
            report = DifficultyReport(difficulty, 240, 2, false, 0, 0),
        )
    }

    @Test
    fun `recordCompletion atomically updates stats, caps history at 100, records daily, tightens bookmark best, and clears session`() =
        runTest {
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
                    savedAt = 1_000L,
                ),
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
                    dateStr = "2026-12-26",
                )
            }

            val stats = fixtures.recordsRepo.observeStats().first()
            val bucket =
                stats[
                    dev.ninegrid.sudoku.core.model.StatBucket
                        .keyOf(puzzle.variant, puzzle.difficulty),
                ]
            assertNotNull(bucket)
            assertEquals(105, bucket!!.completedCount)
            assertEquals(195, bucket.bestSeconds)

            val history = fixtures.recordsRepo.observeHistory().first()
            assertEquals(100, history.size)
            assertEquals(MatchOutcome.Won, history.first().outcome)

            val dailyDates = fixtures.recordsRepo.observeDailyCompletedDates().first()
            assertEquals(listOf("2026-12-26"), dailyDates)

            val bookmark =
                fixtures.recordsRepo
                    .observeBookmarks()
                    .first()
                    .single()
            assertEquals(195, bookmark.bestSeconds)

            // Daily session slot was cleared inside the completion transaction.
            assertNull(fixtures.sessionRepo.getDailySession(expectedSeed = puzzle.seed))
        }

    @Test
    fun `recordAbandonedGame skips zero-progress boards and archives progressed games`() =
        runTest {
            val fixtures = InMemoryDataFixtures()
            val puzzle = samplePuzzle(VariantKind.Killer, Difficulty.Hard, 888L)
            val emptyNotes = List(81) { 0 }

            val skipped =
                fixtures.recordsRepo.recordAbandonedGame(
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
                    dateStr = "2026-12-26",
                )
            assertNull(skipped)
            assertTrue(
                fixtures.recordsRepo
                    .observeHistory()
                    .first()
                    .isEmpty(),
            )

            // Fill 20 of the 40 empty cells (50% progress).
            val halfFilled = puzzle.givens.toMutableList()
            for (i in 0 until 20) {
                halfFilled[i] = puzzle.solution[i]
            }

            val recorded =
                fixtures.recordsRepo.recordAbandonedGame(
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
                    dateStr = "2026-12-26",
                )
            assertNotNull(recorded)
            assertEquals(MatchOutcome.Abandoned, recorded!!.outcome)
            assertEquals(50, recorded.progressPct)
        }

    @Test
    fun `bookmarks backfill bestSeconds from history and clamp notes to 80 chars`() =
        runTest {
            val fixtures = InMemoryDataFixtures()
            fixtures.recordsRepo.recordCompletion(
                variant = VariantKind.Diagonal,
                difficulty = Difficulty.Easy,
                seconds = 74,
                seed = 555L,
                mistakes = 0,
                hintsUsed = 0,
                isDaily = false,
                dateStr = "2026-12-26",
            )

            assertTrue(fixtures.recordsRepo.toggleBookmark(VariantKind.Diagonal, Difficulty.Easy, 555L))
            val key = BookmarkedPuzzle.keyOf(VariantKind.Diagonal, Difficulty.Easy, 555L)
            assertEquals(
                74,
                fixtures.recordsRepo
                    .observeBookmarks()
                    .first()
                    .single()
                    .bestSeconds,
            )

            val longNote = "  " + "好".repeat(120) + "  "
            fixtures.recordsRepo.updateBookmarkNote(key, longNote)
            assertEquals(
                80,
                fixtures.recordsRepo
                    .observeBookmarks()
                    .first()
                    .single()
                    .note.length,
            )
        }

    @Test
    fun `observePrimarySession isolates daily and variant slots and hides completed daily`() =
        runTest {
            val fixtures = InMemoryDataFixtures()
            val classicPuzzle = samplePuzzle(VariantKind.Classic, Difficulty.Easy, 111L)
            val dailyInfo =
                dev.ninegrid.sudoku.core.model.DailySeed
                    .dailyInfo("2026-12-26")
            val dailyPuzzle = samplePuzzle(dailyInfo.variant, dailyInfo.difficulty, dailyInfo.seed)

            fixtures.sessionRepo.saveSession(
                SavedSession(
                    puzzle = classicPuzzle,
                    values = classicPuzzle.givens,
                    notes = List(81) { 0 },
                    elapsedSeconds = 30,
                    mistakes = 0,
                    hintsUsed = 0,
                    isDaily = false,
                    savedAt = 1_000L,
                ),
            )
            fixtures.sessionRepo.saveSession(
                SavedSession(
                    puzzle = dailyPuzzle,
                    values = dailyPuzzle.givens,
                    notes = List(81) { 0 },
                    elapsedSeconds = 45,
                    mistakes = 0,
                    hintsUsed = 0,
                    isDaily = true,
                    savedAt = 2_000L,
                ),
            )

            // Newer uncompleted daily wins over older classic session.
            val beforeComplete = fixtures.sessionRepo.observePrimarySession("2026-12-26").first()
            assertNotNull(beforeComplete)
            assertTrue(beforeComplete!!.isDaily)

            // Marking today's daily completed falls back to the preserved classic session.
            fixtures.dailyDao.upsert(DailyCompletionEntity("2026-12-26", 3_000L))
            val afterComplete = fixtures.sessionRepo.observePrimarySession("2026-12-26").first()
            assertNotNull(afterComplete)
            assertFalse(afterComplete!!.isDaily)
            assertEquals(VariantKind.Classic, afterComplete.puzzle.variant)
        }

    @Test
    fun `preferences DataStore persists all five native Android settings`() =
        runTest {
            val dataStore =
                PreferenceDataStoreFactory.create(
                    scope = backgroundScope,
                    produceFile = { File(tempFolder.newFolder("ds"), "ninegrid_prefs.preferences_pb") },
                )
            val prefs = UserPreferencesDataSource(dataStore)

            // Verify defaults.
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

    private class InMemoryDataFixtures {
        val sessionDao = FakeSessionDao()
        val matchDao = FakeMatchRecordDao()
        val bookmarkDao = FakeBookmarkDao()
        val statDao = FakeStatBucketDao()
        val dailyDao = FakeDailyCompletionDao()
        val lessonDao = FakeLessonProgressDao()

        private val txRunner =
            object : TransactionRunner {
                override suspend fun <T> runInTransaction(block: suspend () -> T): T = block()
            }

        val sessionRepo = SessionRepository(sessionDao, dailyDao)
        val recordsRepo =
            RecordsRepository(
                transactionRunner = txRunner,
                matchRecordDao = matchDao,
                bookmarkDao = bookmarkDao,
                statBucketDao = statDao,
                dailyCompletionDao = dailyDao,
                sessionDao = sessionDao,
            )
        val academyRepo = AcademyProgressRepository(lessonDao)
    }

    private class FakeSessionDao : SessionDao {
        private val items = MutableStateFlow<Map<String, ActiveSessionEntity>>(emptyMap())

        override fun observeAll(): Flow<List<ActiveSessionEntity>> = items.map { it.values.toList() }

        override suspend fun getBySlot(slotKey: String): ActiveSessionEntity? = items.value[slotKey]

        override suspend fun upsert(entity: ActiveSessionEntity) {
            items.value = items.value + (entity.slotKey to entity)
        }

        override suspend fun deleteBySlot(slotKey: String) {
            items.value = items.value - slotKey
        }
    }

    private class FakeMatchRecordDao : MatchRecordDao {
        private val items = MutableStateFlow<List<MatchRecordEntity>>(emptyList())

        override fun observeAll(): Flow<List<MatchRecordEntity>> = items.map { list -> list.sortedByDescending { it.finishedAt } }

        override suspend fun insert(entity: MatchRecordEntity) {
            items.value = listOf(entity) + items.value
        }

        override suspend fun trimToLatest(limit: Int) {
            items.value = items.value.sortedByDescending { it.finishedAt }.take(limit)
        }

        override suspend fun findBestWonSeconds(
            variant: String,
            difficulty: String,
            seed: Long,
        ): Int? =
            items.value
                .filter {
                    it.outcome == MatchOutcome.Won.name &&
                        it.variant == variant &&
                        it.difficulty == difficulty &&
                        it.seed == seed
                }.minOfOrNull { it.seconds }
    }

    private class FakeBookmarkDao : BookmarkDao {
        private val items = MutableStateFlow<Map<String, BookmarkEntity>>(emptyMap())

        override fun observeAll(): Flow<List<BookmarkEntity>> = items.map { map -> map.values.sortedByDescending { it.createdAt } }

        override fun observeExists(key: String): Flow<Boolean> = items.map { key in it }

        override suspend fun getByKey(key: String): BookmarkEntity? = items.value[key]

        override suspend fun upsert(entity: BookmarkEntity) {
            items.value = items.value + (entity.key to entity)
        }

        override suspend fun deleteByKey(key: String) {
            items.value = items.value - key
        }
    }

    private class FakeStatBucketDao : StatBucketDao {
        private val items = MutableStateFlow<Map<String, StatBucketEntity>>(emptyMap())

        override fun observeAll(): Flow<List<StatBucketEntity>> = items.map { it.values.toList() }

        override suspend fun getByKey(key: String): StatBucketEntity? = items.value[key]

        override suspend fun upsert(entity: StatBucketEntity) {
            items.value = items.value + (entity.key to entity)
        }
    }

    private class FakeDailyCompletionDao : DailyCompletionDao {
        private val items = MutableStateFlow<Map<String, DailyCompletionEntity>>(emptyMap())

        override fun observeDates(): Flow<List<String>> = items.map { it.keys.sorted() }

        override suspend fun upsert(entity: DailyCompletionEntity) {
            items.value = items.value + (entity.date to entity)
        }
    }

    private class FakeLessonProgressDao : LessonProgressDao {
        private val items = MutableStateFlow<Set<String>>(emptySet())

        override fun observeCompletedIds(): Flow<List<String>> = items.map { it.sorted() }

        override suspend fun upsert(entity: LessonProgressEntity) {
            items.value = items.value + entity.lessonId
        }
    }
}
