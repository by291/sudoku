package dev.ninegrid.sudoku.feature.play

import androidx.datastore.preferences.core.PreferenceDataStoreFactory
import dev.ninegrid.sudoku.core.data.db.ActiveSessionEntity
import dev.ninegrid.sudoku.core.data.db.BookmarkDao
import dev.ninegrid.sudoku.core.data.db.BookmarkEntity
import dev.ninegrid.sudoku.core.data.db.DailyCompletionDao
import dev.ninegrid.sudoku.core.data.db.DailyCompletionEntity
import dev.ninegrid.sudoku.core.data.db.MatchRecordDao
import dev.ninegrid.sudoku.core.data.db.MatchRecordEntity
import dev.ninegrid.sudoku.core.data.db.SessionDao
import dev.ninegrid.sudoku.core.data.db.StatBucketDao
import dev.ninegrid.sudoku.core.data.db.StatBucketEntity
import dev.ninegrid.sudoku.core.data.db.TransactionRunner
import dev.ninegrid.sudoku.core.data.preferences.UserPreferencesDataSource
import dev.ninegrid.sudoku.core.data.repository.RecordsRepository
import dev.ninegrid.sudoku.core.data.repository.SessionRepository
import dev.ninegrid.sudoku.core.engine.EngineResult
import dev.ninegrid.sudoku.core.engine.SudokuEngine
import dev.ninegrid.sudoku.core.model.Cage
import dev.ninegrid.sudoku.core.model.DailyChallengeInfo
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.DifficultyReport
import dev.ninegrid.sudoku.core.model.Hint
import dev.ninegrid.sudoku.core.model.HintKind
import dev.ninegrid.sudoku.core.model.MatchOutcome
import dev.ninegrid.sudoku.core.model.PlayLaunchIntent
import dev.ninegrid.sudoku.core.model.Puzzle
import dev.ninegrid.sudoku.core.model.SolveResult
import dev.ninegrid.sudoku.core.model.TechniqueId
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.feature.play.model.GameStatus
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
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
import java.io.File
import java.time.LocalDate

@OptIn(ExperimentalCoroutinesApi::class)
class PlayViewModelTest {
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

    private fun oneMovePuzzle(seed: Long = 12345L): Puzzle {
        val sol =
            listOf(
                5,
                3,
                4,
                6,
                7,
                8,
                9,
                1,
                2,
                6,
                7,
                2,
                1,
                9,
                5,
                3,
                4,
                8,
                1,
                9,
                8,
                3,
                4,
                2,
                5,
                6,
                7,
                8,
                5,
                9,
                7,
                6,
                1,
                4,
                2,
                3,
                4,
                2,
                6,
                8,
                5,
                3,
                7,
                9,
                1,
                7,
                1,
                3,
                9,
                2,
                4,
                8,
                5,
                6,
                9,
                6,
                1,
                5,
                3,
                7,
                2,
                8,
                4,
                2,
                8,
                7,
                4,
                1,
                9,
                6,
                3,
                5,
                3,
                4,
                5,
                2,
                8,
                6,
                1,
                7,
                9,
            )
        val givens = sol.toMutableList().apply { this[0] = 0 } // single empty cell, solution = 5
        return Puzzle(
            variant = VariantKind.Classic,
            difficulty = Difficulty.Easy,
            seed = seed,
            givens = givens,
            solution = sol,
            regions = null,
            cages = emptyList(),
            report = DifficultyReport(Difficulty.Easy, 60, 1, false, 0, 0),
        )
    }

    @Test
    fun `1s timer ticks never hit persistence while backgrounding auto-pauses and flushes elapsed time`() =
        runTest(mainDispatcher) {
            val harness = createHarness(backgroundScope)
            harness.viewModel.launch(PlayLaunchIntent(VariantKind.Classic, Difficulty.Easy, seed = 12345L))
            runCurrent()

            val initialUpserts = harness.sessionDao.upsertCount

            // Advance 5 seconds of active play -> isolated elapsedSeconds increments, zero DB writes on ticks.
            advanceTimeBy(5_100L)
            runCurrent()
            assertEquals(5, harness.viewModel.elapsedSeconds.value)
            assertEquals(initialUpserts, harness.sessionDao.upsertCount)

            // Backgrounding auto-pauses and flushes exact elapsedSeconds = 5 to Room.
            harness.viewModel.onAppBackgrounded()
            runCurrent()
            assertTrue(harness.viewModel.uiState.value.game.paused)
            assertEquals(initialUpserts + 1, harness.sessionDao.upsertCount)
            assertEquals(5, harness.sessionRepo.getVariantSession(VariantKind.Classic)?.elapsedSeconds)
        }

    @Test
    fun `replaying the exact same seed after winning resets win deduplication and records second win`() =
        runTest(mainDispatcher) {
            val harness = createHarness(backgroundScope)
            val intent = PlayLaunchIntent(VariantKind.Classic, Difficulty.Easy, seed = 12345L, resumeSaved = false)

            // First win on seed 12345.
            harness.viewModel.launch(intent)
            runCurrent()
            harness.viewModel.onInputDigit(5)
            runCurrent()
            assertEquals(GameStatus.Won, harness.viewModel.uiState.value.game.status)
            assertEquals(
                1,
                harness.recordsRepo
                    .observeHistory()
                    .first()
                    .size,
            )

            // Replay exact same seed 12345 and win again -> must record 2nd win!
            harness.viewModel.launch(intent)
            runCurrent()
            assertEquals(GameStatus.Playing, harness.viewModel.uiState.value.game.status)
            harness.viewModel.onInputDigit(5)
            runCurrent()
            assertEquals(GameStatus.Won, harness.viewModel.uiState.value.game.status)

            val history = harness.recordsRepo.observeHistory().first()
            assertEquals(2, history.size)
            assertTrue(history.all { it.outcome == MatchOutcome.Won && it.seed == 12345L })
        }

    @Test
    fun `confirmNewGame archives progressed match as Abandoned and loads fresh puzzle`() =
        runTest(mainDispatcher) {
            val harness = createHarness(backgroundScope)
            harness.viewModel.launch(PlayLaunchIntent(VariantKind.Classic, Difficulty.Easy, seed = 12345L))
            runCurrent()

            // Make non-winning progress (note on cell 0).
            harness.viewModel.onToggleNotesMode()
            harness.viewModel.onInputDigit(5)
            runCurrent()

            harness.viewModel.onConfirmNewGame()
            runCurrent()

            val history = harness.recordsRepo.observeHistory().first()
            assertEquals(1, history.size)
            assertEquals(MatchOutcome.Abandoned, history.single().outcome)
            assertFalse(harness.viewModel.uiState.value.loading)

            // Pause/stop active timer before test scope completes.
            harness.viewModel.onAppBackgrounded()
            runCurrent()
        }

    @Test
    fun `initializeIfNeeded preserves in-progress game across configuration recreation`() =
        runTest(mainDispatcher) {
            val harness = createHarness(backgroundScope)
            val intent = PlayLaunchIntent(VariantKind.Classic, Difficulty.Easy, seed = 12345L, resumeSaved = false)

            harness.viewModel.initializeIfNeeded(intent)
            runCurrent()
            harness.viewModel.onToggleNotesMode()
            harness.viewModel.onInputDigit(5)
            runCurrent()
            val notesBeforeRotate = harness.viewModel.uiState.value.game.notes[0]

            // Simulated Activity rotation re-enters composition and calls initializeIfNeeded again.
            harness.viewModel.initializeIfNeeded(intent)
            runCurrent()

            assertEquals(notesBeforeRotate, harness.viewModel.uiState.value.game.notes[0])
            assertTrue(
                harness.recordsRepo
                    .observeHistory()
                    .first()
                    .isEmpty(),
            )

            harness.viewModel.onAppBackgrounded()
            runCurrent()
        }

    @Test
    fun `failed launch stops previous clock loop`() =
        runTest(mainDispatcher) {
            val failingEngine =
                object : SudokuEngine {
                    var failNext = false

                    override suspend fun generatePuzzle(
                        variant: VariantKind,
                        difficulty: Difficulty,
                        seed: Long?,
                    ): EngineResult<Puzzle> = if (failNext) EngineResult.Error("synthetic fail") else EngineResult.Success(oneMovePuzzle(seed ?: 1L))

                    override suspend fun getHint(
                        puzzle: Puzzle,
                        currentBoard: List<Int>,
                    ): EngineResult<Hint> = EngineResult.Error("unused")

                    override suspend fun solvePuzzle(
                        variant: VariantKind,
                        board: List<Int>,
                        regions: List<Int>?,
                        cages: List<Cage>,
                    ): EngineResult<SolveResult> = EngineResult.Error("unused")

                    override suspend fun getDailyChallengeInfo(date: LocalDate): DailyChallengeInfo = DailySeed.dailyInfo(DailySeed.formatDate(date))

                    override fun prefetch(
                        variant: VariantKind,
                        difficulty: Difficulty,
                    ) = Unit

                    override fun cancelPendingGeneration() = Unit
                }
            val harness = createHarness(backgroundScope, engineOverride = failingEngine)

            harness.viewModel.launch(PlayLaunchIntent(VariantKind.Classic, Difficulty.Easy, seed = 1L))
            runCurrent()
            advanceTimeBy(3_100L)
            runCurrent()
            assertEquals(3, harness.viewModel.elapsedSeconds.value)

            failingEngine.failNext = true
            harness.viewModel.launch(PlayLaunchIntent(VariantKind.Killer, Difficulty.Expert, seed = 2L))
            runCurrent()
            advanceTimeBy(5_000L)
            runCurrent()

            // Elapsed seconds must stay frozen because prior timer loop was cancelled at launch start.
            assertEquals(3, harness.viewModel.elapsedSeconds.value)
        }

    @Test
    fun `onExitPlay stops clock and flushes session without flipping paused overlay`() =
        runTest(mainDispatcher) {
            val harness = createHarness(backgroundScope)
            harness.viewModel.launch(PlayLaunchIntent(VariantKind.Classic, Difficulty.Easy, seed = 77L))
            runCurrent()

            advanceTimeBy(4_100L)
            runCurrent()
            assertEquals(4, harness.viewModel.elapsedSeconds.value)

            val savesBeforeExit = harness.sessionDao.upsertCount
            harness.viewModel.onExitPlay()
            runCurrent()

            // Must persist progress and freeze the clock, while keeping `paused == false` during exit animation.
            assertFalse(harness.viewModel.uiState.value.game.paused)
            assertTrue(harness.sessionDao.upsertCount > savesBeforeExit)

            advanceTimeBy(5_000L)
            runCurrent()
            assertEquals(4, harness.viewModel.elapsedSeconds.value)
        }

    private fun createHarness(
        scope: kotlinx.coroutines.CoroutineScope,
        engineOverride: SudokuEngine? = null,
    ): TestHarness {
        val sessionDao = CountingSessionDao()
        val matchDao = InMemMatchDao()
        val bookmarkDao = InMemBookmarkDao()
        val statDao = InMemStatDao()
        val dailyDao = InMemDailyDao()
        val tx =
            object : TransactionRunner {
                override suspend fun <T> runInTransaction(block: suspend () -> T): T = block()
            }
        val sessionRepo = SessionRepository(sessionDao, dailyDao)
        val recordsRepo = RecordsRepository(tx, matchDao, bookmarkDao, statDao, dailyDao, sessionDao)
        val dataStore =
            PreferenceDataStoreFactory.create(
                scope = scope,
                produceFile = { File(tempFolder.newFolder("play_ds_${System.nanoTime()}"), "prefs.preferences_pb") },
            )
        val prefs = UserPreferencesDataSource(dataStore)
        val engine = engineOverride ?: FakeSudokuEngine(oneMovePuzzle())

        val vm =
            PlayViewModel(
                engine = engine,
                sessionRepository = sessionRepo,
                recordsRepository = recordsRepo,
                preferencesDataSource = prefs,
                persistenceScope = scope,
            )
        return TestHarness(vm, sessionDao, sessionRepo, recordsRepo)
    }

    private data class TestHarness(
        val viewModel: PlayViewModel,
        val sessionDao: CountingSessionDao,
        val sessionRepo: SessionRepository,
        val recordsRepo: RecordsRepository,
    )

    private class FakeSudokuEngine(
        private val template: Puzzle,
    ) : SudokuEngine {
        override suspend fun generatePuzzle(
            variant: VariantKind,
            difficulty: Difficulty,
            seed: Long?,
        ): EngineResult<Puzzle> = EngineResult.Success(template.copy(variant = variant, difficulty = difficulty, seed = seed ?: 999L))

        override suspend fun getHint(
            puzzle: Puzzle,
            currentBoard: List<Int>,
        ): EngineResult<Hint> =
            EngineResult.Success(
                Hint(
                    HintKind.LogicalPlacement(
                        primaryTechnique = TechniqueId.NakedSingle,
                        targetCell = 0,
                        value = puzzle.solution[0],
                    ),
                ),
            )

        override suspend fun solvePuzzle(
            variant: VariantKind,
            board: List<Int>,
            regions: List<Int>?,
            cages: List<Cage>,
        ): EngineResult<SolveResult> = EngineResult.Success(SolveResult(template.solution, 1))

        override suspend fun getDailyChallengeInfo(date: LocalDate): DailyChallengeInfo = DailySeed.dailyInfo(DailySeed.formatDate(date))

        override fun prefetch(
            variant: VariantKind,
            difficulty: Difficulty,
        ) = Unit

        override fun cancelPendingGeneration() = Unit
    }

    private class CountingSessionDao : SessionDao {
        private val items = MutableStateFlow<Map<String, ActiveSessionEntity>>(emptyMap())
        var upsertCount = 0
            private set

        override fun observeAll(): Flow<List<ActiveSessionEntity>> = items.map { it.values.toList() }

        override suspend fun getBySlot(slotKey: String): ActiveSessionEntity? = items.value[slotKey]

        override suspend fun upsert(entity: ActiveSessionEntity) {
            upsertCount += 1
            items.value = items.value + (entity.slotKey to entity)
        }

        override suspend fun deleteBySlot(slotKey: String) {
            items.value = items.value - slotKey
        }
    }

    private class InMemMatchDao : MatchRecordDao {
        private val items = MutableStateFlow<List<MatchRecordEntity>>(emptyList())

        override fun observeAll(): Flow<List<MatchRecordEntity>> = items.map { it.sortedByDescending { r -> r.finishedAt } }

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
        ): Int? = null
    }

    private class InMemBookmarkDao : BookmarkDao {
        private val items = MutableStateFlow<Map<String, BookmarkEntity>>(emptyMap())

        override fun observeAll(): Flow<List<BookmarkEntity>> = items.map { it.values.toList() }

        override fun observeExists(key: String): Flow<Boolean> = items.map { key in it }

        override suspend fun getByKey(key: String): BookmarkEntity? = items.value[key]

        override suspend fun upsert(entity: BookmarkEntity) {
            items.value = items.value + (entity.key to entity)
        }

        override suspend fun deleteByKey(key: String) {
            items.value = items.value - key
        }
    }

    private class InMemStatDao : StatBucketDao {
        private val items = MutableStateFlow<Map<String, StatBucketEntity>>(emptyMap())

        override fun observeAll(): Flow<List<StatBucketEntity>> = items.map { it.values.toList() }

        override suspend fun getByKey(key: String): StatBucketEntity? = items.value[key]

        override suspend fun upsert(entity: StatBucketEntity) {
            items.value = items.value + (entity.key to entity)
        }
    }

    private class InMemDailyDao : DailyCompletionDao {
        private val items = MutableStateFlow<Map<String, DailyCompletionEntity>>(emptyMap())

        override fun observeDates(): Flow<List<String>> = items.map { it.keys.sorted() }

        override suspend fun upsert(entity: DailyCompletionEntity) {
            items.value = items.value + (entity.date to entity)
        }
    }
}
