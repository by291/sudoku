package dev.ninegrid.sudoku.feature.play

import androidx.datastore.preferences.core.PreferenceDataStoreFactory
import androidx.lifecycle.SavedStateHandle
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
import dev.ninegrid.sudoku.core.model.SavedSession
import dev.ninegrid.sudoku.core.model.SolveResult
import dev.ninegrid.sudoku.core.model.TechniqueId
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.testing.FakeSessionDao
import dev.ninegrid.sudoku.core.testing.InMemoryDataFixtures
import dev.ninegrid.sudoku.core.testing.MutableClock
import dev.ninegrid.sudoku.feature.play.model.GameStatus
import java.io.File
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import kotlin.time.TimeSource
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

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
        val sol = listOf(
            5, 3, 4, 6, 7, 8, 9, 1, 2,
            6, 7, 2, 1, 9, 5, 3, 4, 8,
            1, 9, 8, 3, 4, 2, 5, 6, 7,
            8, 5, 9, 7, 6, 1, 4, 2, 3,
            4, 2, 6, 8, 5, 3, 7, 9, 1,
            7, 1, 3, 9, 2, 4, 8, 5, 6,
            9, 6, 1, 5, 3, 7, 2, 8, 4,
            2, 8, 7, 4, 1, 9, 6, 3, 5,
            3, 4, 5, 2, 8, 6, 1, 7, 9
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
            report = DifficultyReport(Difficulty.Easy, 60, 1, false, 0, 0)
        )
    }

    @Test
    fun `1s timer ticks never hit persistence while backgrounding auto-pauses and flushes elapsed time`() = runTest(mainDispatcher) {
        val harness = createHarness(
            scope = backgroundScope,
            initialIntent = PlayLaunchIntent.Seeded(VariantKind.Classic, Difficulty.Easy, seed = 12345L)
        )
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
    fun `replaying the exact same seed after winning resets win deduplication and records second win`() = runTest(mainDispatcher) {
        val intent = PlayLaunchIntent.Seeded(VariantKind.Classic, Difficulty.Easy, seed = 12345L)
        val harness = createHarness(scope = backgroundScope, initialIntent = intent)
        runCurrent()

        // First win on seed 12345.
        harness.viewModel.onInputDigit(5)
        runCurrent()
        assertEquals(GameStatus.Won, harness.viewModel.uiState.value.game.status)
        assertEquals(1, harness.recordsRepo.observeHistory().first().size)

        // Replay exact same seed 12345 and win again -> must record 2nd win.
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
    fun `confirmNewGame archives progressed match as Abandoned and loads fresh puzzle`() = runTest(mainDispatcher) {
        val harness = createHarness(
            scope = backgroundScope,
            initialIntent = PlayLaunchIntent.Seeded(VariantKind.Classic, Difficulty.Easy, seed = 12345L)
        )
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

        harness.viewModel.onAppBackgrounded()
        runCurrent()
    }

    @Test
    fun `process death recovery restores saved NewGame session via SavedStateHandle instead of wiping it`() = runTest(mainDispatcher) {
        val fixtures = InMemoryDataFixtures(defaultDispatcher = mainDispatcher)
        val savedStateHandle = SavedStateHandle()
        val intent = PlayLaunchIntent.NewGame(VariantKind.Classic, Difficulty.Easy)
        var generationCalls = 0
        val countingEngine = object : FakeSudokuEngine(oneMovePuzzle()) {
            override suspend fun generatePuzzle(
                variant: VariantKind,
                difficulty: Difficulty,
                seed: Long?,
                ownerToken: Any?
            ): EngineResult<Puzzle> {
                generationCalls += 1
                return super.generatePuzzle(variant, difficulty, seed ?: (1000L + generationCalls), ownerToken)
            }
        }

        // Instance #1 starts a NewGame, records a pencil note, and flushes on backgrounding.
        val vm1 = createHarness(
            scope = backgroundScope,
            initialIntent = intent,
            fixtures = fixtures,
            savedStateHandle = savedStateHandle,
            engineOverride = countingEngine
        ).viewModel
        runCurrent()
        assertEquals(1, generationCalls)
        val originalSeed = vm1.uiState.value.game.puzzle?.seed

        vm1.onToggleNotesMode()
        vm1.onInputDigit(5)
        runCurrent()
        val expectedNotes = vm1.uiState.value.game.notes[0]
        vm1.onExitPlay()
        runCurrent()

        // Instance #2 simulates process death recreation with the SAME SavedStateHandle and original NewGame intent.
        val vm2 = createHarness(
            scope = backgroundScope,
            initialIntent = intent,
            fixtures = fixtures,
            savedStateHandle = savedStateHandle,
            engineOverride = countingEngine
        ).viewModel
        runCurrent()

        assertEquals(1, generationCalls)
        assertEquals(originalSeed, vm2.uiState.value.game.puzzle?.seed)
        assertEquals(expectedNotes, vm2.uiState.value.game.notes[0])
        assertTrue(fixtures.recordsRepo.observeHistory().first().isEmpty())

        vm2.onExitPlay()
        runCurrent()
    }

    @Test
    fun `daily puzzle started on Day N and settled after midnight on Day N+1 stamps Day N in daily_completions`() = runTest(mainDispatcher) {
        val clock = MutableClock(Instant.parse("2026-12-26T23:55:00Z"))
        val fixtures = InMemoryDataFixtures(clock = clock, defaultDispatcher = mainDispatcher)
        val savedStateHandle = SavedStateHandle()

        // Start Day N daily at 23:55, make a note, flush, and simulate process death across midnight.
        val vm1 = createHarness(
            scope = backgroundScope,
            initialIntent = PlayLaunchIntent.Daily,
            fixtures = fixtures,
            savedStateHandle = savedStateHandle
        ).viewModel
        runCurrent()

        vm1.onToggleNotesMode()
        vm1.onInputDigit(5)
        runCurrent()
        vm1.onExitPlay()
        runCurrent()

        // Advance clock 10 minutes past midnight to 2026-12-27 00:05 and recreate VM via SavedStateHandle.
        clock.advanceBy(Duration.ofMinutes(10))
        val vm2 = createHarness(
            scope = backgroundScope,
            initialIntent = PlayLaunchIntent.Daily,
            fixtures = fixtures,
            savedStateHandle = savedStateHandle
        ).viewModel
        runCurrent()

        // Finish the daily puzzle on Day N+1 -> must stamp Day N ("2026-12-26"), NOT "2026-12-27".
        vm2.onInputDigit(5)
        runCurrent()

        assertEquals(GameStatus.Won, vm2.uiState.value.game.status)
        assertEquals(listOf("2026-12-26"), fixtures.recordsRepo.observeDailyCompletedDates().first())
    }

    @Test
    fun `abandoning Day N daily after midnight stamps Day N in abandoned match history`() = runTest(mainDispatcher) {
        val clock = MutableClock(Instant.parse("2026-12-26T23:55:00Z"))
        val fixtures = InMemoryDataFixtures(clock = clock, defaultDispatcher = mainDispatcher)
        val harness = createHarness(
            scope = backgroundScope,
            initialIntent = PlayLaunchIntent.Daily,
            fixtures = fixtures
        )
        try {
            runCurrent()

            harness.viewModel.onToggleNotesMode()
            harness.viewModel.onInputDigit(5)
            runCurrent()

            // Cross midnight to Day N+1 before abandoning.
            clock.advanceBy(Duration.ofMinutes(10))
            harness.viewModel.onConfirmNewGame()
            runCurrent()

            val abandoned = fixtures.recordsRepo.observeHistory().first().single()
            assertEquals(MatchOutcome.Abandoned, abandoned.outcome)
            assertTrue(abandoned.isDaily)
            assertEquals("2026-12-26", abandoned.date)
            // Abandoning a Daily Challenge must clear the daily slot so Home no longer shows "进行中".
            assertNull(fixtures.sessionRepo.getDailySession())
        } finally {
            harness.viewModel.onExitPlay()
            runCurrent()
        }
    }

    @Test
    fun `confirmNewGame cancels pending debounced save so abandoned puzzle is not resurrected or double-archived`() = runTest(mainDispatcher) {
        val fixtures = InMemoryDataFixtures(defaultDispatcher = mainDispatcher)
        var seq = 0L
        val multiSeedEngine = object : FakeSudokuEngine(oneMovePuzzle()) {
            override suspend fun generatePuzzle(
                variant: VariantKind,
                difficulty: Difficulty,
                seed: Long?,
                ownerToken: Any?
            ): EngineResult<Puzzle> {
                seq += 1
                return super.generatePuzzle(variant, difficulty, seed ?: (5000L + seq), ownerToken)
            }
        }
        val harness = createHarness(
            scope = backgroundScope,
            initialIntent = PlayLaunchIntent.NewGame(VariantKind.Classic, Difficulty.Easy),
            fixtures = fixtures,
            engineOverride = multiSeedEngine
        )
        try {
            runCurrent()
            val firstSeed = harness.viewModel.uiState.value.game.puzzle!!.seed

            // Schedule a 350ms debounced save, then immediately confirm New Game before 350ms elapses.
            harness.viewModel.onToggleNotesMode()
            harness.viewModel.onInputDigit(5)
            harness.viewModel.onConfirmNewGame()
            advanceTimeBy(1_000L)
            runCurrent()

            val secondSeed = harness.viewModel.uiState.value.game.puzzle!!.seed
            assertTrue(secondSeed != firstSeed)
            assertEquals(1, fixtures.recordsRepo.observeHistory().first().size)
            assertEquals(secondSeed, fixtures.sessionRepo.getVariantSession(VariantKind.Classic)?.puzzle?.seed)
        } finally {
            harness.viewModel.onExitPlay()
            runCurrent()
        }
    }

    @Test
    fun `process death while viewing VictoryBottomSheet restores settled Won state without duplicating win`() = runTest(mainDispatcher) {
        val clock = MutableClock(Instant.parse("2026-12-26T12:00:00Z"))
        val fixtures = InMemoryDataFixtures(clock = clock, defaultDispatcher = mainDispatcher)
        val savedStateHandle = SavedStateHandle()

        val vm1 = createHarness(
            scope = backgroundScope,
            initialIntent = PlayLaunchIntent.Daily,
            fixtures = fixtures,
            savedStateHandle = savedStateHandle
        ).viewModel
        var vm2: PlayViewModel? = null
        try {
            runCurrent()

            // Solve the Daily puzzle -> VictoryBottomSheet opens and settles 1 win.
            vm1.onInputDigit(5)
            runCurrent()
            assertEquals(GameStatus.Won, vm1.uiState.value.game.status)
            assertTrue(vm1.uiState.value.showVictorySheet)
            assertEquals(1, fixtures.recordsRepo.observeHistory().first().size)

            // Simulate process death while VictoryBottomSheet is still visible.
            vm2 = createHarness(
                scope = backgroundScope,
                initialIntent = PlayLaunchIntent.Daily,
                fixtures = fixtures,
                savedStateHandle = savedStateHandle
            ).viewModel
            runCurrent()

            assertEquals(GameStatus.Won, vm2.uiState.value.game.status)
            assertTrue(vm2.uiState.value.showVictorySheet)
            // Must NOT record a second win or leave a resurrected active daily session.
            assertEquals(1, fixtures.recordsRepo.observeHistory().first().size)
            assertEquals(null, fixtures.sessionRepo.getDailySession())
        } finally {
            vm1.onExitPlay()
            vm2?.onExitPlay()
            runCurrent()
        }
    }

    @Test
    fun `failed launch stops previous clock loop`() = runTest(mainDispatcher) {
        val failingEngine = object : SudokuEngine {
            var failNext = false

            override suspend fun generatePuzzle(
                variant: VariantKind,
                difficulty: Difficulty,
                seed: Long?,
                ownerToken: Any?
            ): EngineResult<Puzzle> = if (failNext) EngineResult.Error("synthetic fail") else EngineResult.Success(oneMovePuzzle(seed ?: 1L))

            override suspend fun getHint(puzzle: Puzzle, currentBoard: List<Int>): EngineResult<Hint> = EngineResult.Error("unused")

            override suspend fun solvePuzzle(
                variant: VariantKind,
                board: List<Int>,
                regions: List<Int>?,
                cages: List<Cage>
            ): EngineResult<SolveResult> = EngineResult.Error("unused")

            override suspend fun getDailyChallengeInfo(date: LocalDate): DailyChallengeInfo = DailySeed.dailyInfo(DailySeed.formatDate(date))

            override fun prefetch(variant: VariantKind, difficulty: Difficulty, ownerToken: Any?) = Unit

            override fun cancelPendingGeneration(ownerToken: Any?) = Unit
        }
        val harness = createHarness(
            scope = backgroundScope,
            initialIntent = PlayLaunchIntent.Seeded(VariantKind.Classic, Difficulty.Easy, seed = 1L),
            engineOverride = failingEngine
        )
        runCurrent()
        advanceTimeBy(3_100L)
        runCurrent()
        assertEquals(3, harness.viewModel.elapsedSeconds.value)

        failingEngine.failNext = true
        harness.viewModel.launch(PlayLaunchIntent.Seeded(VariantKind.Killer, Difficulty.Expert, seed = 2L))
        runCurrent()
        advanceTimeBy(5_000L)
        runCurrent()

        // Elapsed seconds must stay frozen because prior timer loop was cancelled at launch start.
        assertEquals(3, harness.viewModel.elapsedSeconds.value)
    }

    @Test
    fun `onExitPlay stops clock and flushes session without flipping paused overlay`() = runTest(mainDispatcher) {
        val harness = createHarness(
            scope = backgroundScope,
            initialIntent = PlayLaunchIntent.Seeded(VariantKind.Classic, Difficulty.Easy, seed = 77L)
        )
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

    @Test
    fun `backgrounding during puzzle generation loads paused with clock frozen at 0`() = runTest(mainDispatcher) {
        val gate = CompletableDeferred<Unit>()
        val slowEngine = object : FakeSudokuEngine(oneMovePuzzle()) {
            override suspend fun generatePuzzle(
                variant: VariantKind,
                difficulty: Difficulty,
                seed: Long?,
                ownerToken: Any?
            ): EngineResult<Puzzle> {
                gate.await()
                return super.generatePuzzle(variant, difficulty, seed, ownerToken)
            }
        }
        val harness = createHarness(
            scope = backgroundScope,
            initialIntent = PlayLaunchIntent.NewGame(VariantKind.Classic, Difficulty.Easy),
            engineOverride = slowEngine
        )
        try {
            runCurrent()
            assertTrue(harness.viewModel.uiState.value.loading)

            // User backgrounds the app while Rust is still generating.
            harness.viewModel.onAppBackgrounded()
            gate.complete(Unit)
            runCurrent()

            assertFalse(harness.viewModel.uiState.value.loading)
            assertTrue(harness.viewModel.uiState.value.game.paused)

            advanceTimeBy(5_000L)
            runCurrent()
            assertEquals(0, harness.viewModel.elapsedSeconds.value)
        } finally {
            harness.viewModel.onExitPlay()
            runCurrent()
        }
    }

    @Test
    fun `failed NewGame generation preserves existing saved variant session untouched`() = runTest(mainDispatcher) {
        val fixtures = InMemoryDataFixtures(defaultDispatcher = mainDispatcher)
        val existing = oneMovePuzzle(seed = 888L)
        fixtures.sessionRepo.saveSession(
            SavedSession(
                puzzle = existing,
                values = existing.givens,
                notes = List(81) { if (it == 0) 1 shl 4 else 0 },
                elapsedSeconds = 25,
                mistakes = 0,
                hintsUsed = 0,
                isDaily = false,
                savedAt = 1_000L
            )
        )

        val failingEngine = object : FakeSudokuEngine(oneMovePuzzle()) {
            override suspend fun generatePuzzle(
                variant: VariantKind,
                difficulty: Difficulty,
                seed: Long?,
                ownerToken: Any?
            ): EngineResult<Puzzle> = EngineResult.Error("generator timeout")
        }

        val harness = createHarness(
            scope = backgroundScope,
            initialIntent = PlayLaunchIntent.NewGame(VariantKind.Classic, Difficulty.Easy),
            fixtures = fixtures,
            engineOverride = failingEngine
        )
        try {
            runCurrent()
            assertNotNull(harness.viewModel.uiState.value.errorMessage)
            // Previous saved session must still be intact and NOT archived as Abandoned.
            assertEquals(888L, fixtures.sessionRepo.getVariantSession(VariantKind.Classic)?.puzzle?.seed)
            assertTrue(fixtures.recordsRepo.observeHistory().first().isEmpty())
        } finally {
            harness.viewModel.onExitPlay()
            runCurrent()
        }
    }

    @Test
    fun `tapping a given cell with digit lock active emits Tick haptic and triggers zero Room writes`() = runTest(mainDispatcher) {
        val harness = createHarness(
            scope = backgroundScope,
            initialIntent = PlayLaunchIntent.Seeded(VariantKind.Classic, Difficulty.Easy, seed = 12345L)
        )
        try {
            runCurrent()
            harness.viewModel.onLongPressDigit(5)
            val upsertsBeforeTap = harness.sessionDao.upsertCount

            val cues = mutableListOf<HapticCue>()
            val collector = backgroundScope.launch {
                harness.viewModel.hapticEvents.collect { cues.add(it) }
            }
            runCurrent()

            // Cell 1 is a fixed given ('3').
            harness.viewModel.onSelectCell(1)
            advanceTimeBy(1_000L)
            runCurrent()

            assertEquals(listOf(HapticCue.Tick), cues)
            assertEquals(upsertsBeforeTap, harness.sessionDao.upsertCount)
            collector.cancel()
        } finally {
            harness.viewModel.onExitPlay()
            runCurrent()
        }
    }

    @Test
    fun `hapticEvents and messages flow independently without blocking each other`() = runTest(mainDispatcher) {
        val harness = createHarness(
            scope = backgroundScope,
            initialIntent = PlayLaunchIntent.Seeded(VariantKind.Classic, Difficulty.Easy, seed = 12345L)
        )
        try {
            runCurrent()
            val cues = mutableListOf<HapticCue>()
            val hapticJob = backgroundScope.launch { harness.viewModel.hapticEvents.collect { cues.add(it) } }
            runCurrent()

            // Trigger a bookmark message without collecting `messages` yet, then emit a haptic cue.
            harness.viewModel.onToggleBookmark()
            harness.viewModel.onToggleNotesMode()
            runCurrent()

            assertTrue(cues.contains(HapticCue.Tick))
            assertEquals("已加入收藏夹", harness.viewModel.messages.first())
            hapticJob.cancel()
        } finally {
            harness.viewModel.onExitPlay()
            runCurrent()
        }
    }

    @Test
    fun `onCleared cancels pending Rust generation and prefetch`() = runTest(mainDispatcher) {
        var cancelledGen = 0
        var cancelledPrefetch = 0
        val spyEngine = object : FakeSudokuEngine(oneMovePuzzle()) {
            override fun cancelPendingGeneration(ownerToken: Any?) {
                cancelledGen += 1
            }

            override fun cancelPrefetch(ownerToken: Any?) {
                cancelledPrefetch += 1
            }
        }
        val harness = createHarness(
            scope = backgroundScope,
            initialIntent = PlayLaunchIntent.Seeded(VariantKind.Classic, Difficulty.Easy, seed = 12345L),
            engineOverride = spyEngine
        )
        runCurrent()
        val beforeGen = cancelledGen
        val beforePrefetch = cancelledPrefetch

        // Invoke ViewModel's protected onCleared() via reflection as Android's ViewModelStore does.
        val onCleared = androidx.lifecycle.ViewModel::class.java.getDeclaredMethod("onCleared")
        onCleared.isAccessible = true
        onCleared.invoke(harness.viewModel)

        assertTrue(cancelledGen > beforeGen)
        assertTrue(cancelledPrefetch > beforePrefetch)
    }

    @Test
    fun `stale hint completing after board edit or pause or exit is discarded without charging hintsUsed`() = runTest(mainDispatcher) {
        val hintDeferred = CompletableDeferred<EngineResult<Hint>>()
        val delayedHintEngine = object : FakeSudokuEngine(oneMovePuzzle()) {
            override suspend fun getHint(puzzle: Puzzle, currentBoard: List<Int>): EngineResult<Hint> = hintDeferred.await()
        }
        val harness = createHarness(
            scope = backgroundScope,
            initialIntent = PlayLaunchIntent.Seeded(VariantKind.Classic, Difficulty.Easy, seed = 12345L),
            engineOverride = delayedHintEngine
        )
        try {
            runCurrent()
            val upsertsBeforeHint = harness.sessionDao.upsertCount

            harness.viewModel.onRequestHint()
            runCurrent()
            assertTrue(harness.viewModel.uiState.value.hintLoading)

            // Pause before the engine finishes computing the hint.
            harness.viewModel.onTogglePause()
            runCurrent()
            val upsertsAfterPause = harness.sessionDao.upsertCount

            hintDeferred.complete(
                EngineResult.Success(
                    Hint(
                        HintKind.LogicalPlacement(
                            primaryTechnique = TechniqueId.NakedSingle,
                            targetCell = 0,
                            value = 5
                        )
                    )
                )
            )
            runCurrent()

            val state = harness.viewModel.uiState.value
            assertFalse(state.hintLoading)
            assertNull(state.game.activeHint)
            assertEquals(0, state.game.hintsUsed)
            assertEquals(upsertsAfterPause, harness.sessionDao.upsertCount)
            assertTrue(upsertsAfterPause >= upsertsBeforeHint)
        } finally {
            harness.viewModel.onExitPlay()
            runCurrent()
        }
    }

    @Test
    fun `backgrounding then exiting without resuming flushes Room only once`() = runTest(mainDispatcher) {
        val harness = createHarness(
            scope = backgroundScope,
            initialIntent = PlayLaunchIntent.Seeded(VariantKind.Classic, Difficulty.Easy, seed = 12345L)
        )
        try {
            runCurrent()
            val upsertsBeforeBackground = harness.sessionDao.upsertCount

            harness.viewModel.onAppBackgrounded()
            runCurrent()
            val upsertsAfterBackground = harness.sessionDao.upsertCount
            assertEquals(upsertsBeforeBackground + 1, upsertsAfterBackground)

            harness.viewModel.onExitPlay()
            runCurrent()
            assertEquals(upsertsAfterBackground, harness.sessionDao.upsertCount)
        } finally {
            harness.viewModel.onExitPlay()
            runCurrent()
        }
    }

    @Test
    fun `onConfirmNewGame cannot be resurrected by onExitPlay during archive suspension`() = runTest(mainDispatcher) {
        val fixtures = InMemoryDataFixtures(defaultDispatcher = mainDispatcher)
        val harness = createHarness(
            scope = backgroundScope,
            initialIntent = PlayLaunchIntent.Seeded(VariantKind.Classic, Difficulty.Easy, seed = 12345L),
            fixtures = fixtures
        )
        try {
            runCurrent()
            // Make one wrong edit so session is progressed.
            harness.viewModel.onSelectCell(0)
            harness.viewModel.onInputDigit(1)
            runCurrent()

            // Start new game and immediately trigger onExitPlay before the archive coroutine finishes.
            harness.viewModel.onConfirmNewGame()
            harness.viewModel.onExitPlay()
            runCurrent()

            val saved = fixtures.sessionRepo.getVariantSession(VariantKind.Classic)
            // Must never have resurrected seed 12345L!
            assertTrue(saved == null || saved.puzzle.seed != 12345L)
            assertEquals(MatchOutcome.Abandoned, fixtures.recordsRepo.observeHistory().first().single().outcome)
        } finally {
            harness.viewModel.onExitPlay()
            runCurrent()
        }
    }

    @Test
    fun `restoring an already solved session automatically settles victory and clears active slot`() = runTest(mainDispatcher) {
        val fixtures = InMemoryDataFixtures(defaultDispatcher = mainDispatcher)
        val solvedPuzzle = oneMovePuzzle(seed = 7777L)
        fixtures.sessionRepo.saveSession(
            SavedSession(
                puzzle = solvedPuzzle,
                values = solvedPuzzle.solution,
                notes = List(81) { 0 },
                elapsedSeconds = 88,
                mistakes = 1,
                hintsUsed = 0,
                isDaily = false,
                savedAt = 2_000L
            )
        )

        val harness = createHarness(
            scope = backgroundScope,
            initialIntent = PlayLaunchIntent.ResumeVariant(VariantKind.Classic, Difficulty.Easy),
            fixtures = fixtures
        )
        try {
            runCurrent()
            val state = harness.viewModel.uiState.value
            assertEquals(GameStatus.Won, state.game.status)
            assertTrue(state.showVictorySheet)
            assertNull(fixtures.sessionRepo.getVariantSession(VariantKind.Classic))
            val match = fixtures.recordsRepo.observeHistory().first().single()
            assertEquals(MatchOutcome.Won, match.outcome)
            assertEquals(88, match.seconds)
        } finally {
            harness.viewModel.onExitPlay()
            runCurrent()
        }
    }

    private fun createHarness(
        scope: CoroutineScope,
        initialIntent: PlayLaunchIntent,
        fixtures: InMemoryDataFixtures = InMemoryDataFixtures(defaultDispatcher = mainDispatcher),
        savedStateHandle: SavedStateHandle = SavedStateHandle(),
        engineOverride: SudokuEngine? = null,
        timeSource: TimeSource = mainDispatcher.scheduler.timeSource
    ): TestHarness {
        val dataStore = PreferenceDataStoreFactory.create(
            scope = scope,
            produceFile = { File(tempFolder.newFolder("play_ds_${System.nanoTime()}"), "prefs.preferences_pb") }
        )
        val prefs = UserPreferencesDataSource(dataStore)
        val engine = engineOverride ?: FakeSudokuEngine(oneMovePuzzle())
        val persistenceCoordinator =
            SessionPersistenceCoordinator(
                sessionRepository = fixtures.sessionRepo,
                recordsRepository = fixtures.recordsRepo,
                persistenceScope = scope
            )

        val vm = PlayViewModel(
            savedStateHandle = savedStateHandle,
            initialIntent = initialIntent,
            engine = engine,
            sessionRepository = fixtures.sessionRepo,
            recordsRepository = fixtures.recordsRepo,
            persistenceCoordinator = persistenceCoordinator,
            preferencesDataSource = prefs,
            clock = fixtures.clock,
            timeSource = timeSource
        )
        return TestHarness(vm, fixtures.sessionDao, fixtures.sessionRepo, fixtures.recordsRepo)
    }

    private data class TestHarness(
        val viewModel: PlayViewModel,
        val sessionDao: FakeSessionDao,
        val sessionRepo: SessionRepository,
        val recordsRepo: RecordsRepository
    )

    private open class FakeSudokuEngine(
        private val template: Puzzle
    ) : SudokuEngine {
        override suspend fun generatePuzzle(
            variant: VariantKind,
            difficulty: Difficulty,
            seed: Long?,
            ownerToken: Any?
        ): EngineResult<Puzzle> = EngineResult.Success(template.copy(variant = variant, difficulty = difficulty, seed = seed ?: 999L))

        override suspend fun getHint(puzzle: Puzzle, currentBoard: List<Int>): EngineResult<Hint> = EngineResult.Success(
            Hint(
                HintKind.LogicalPlacement(
                    primaryTechnique = TechniqueId.NakedSingle,
                    targetCell = 0,
                    value = puzzle.solution[0]
                )
            )
        )

        override suspend fun solvePuzzle(
            variant: VariantKind,
            board: List<Int>,
            regions: List<Int>?,
            cages: List<Cage>
        ): EngineResult<SolveResult> = EngineResult.Success(SolveResult(template.solution, 1))

        override suspend fun getDailyChallengeInfo(date: LocalDate): DailyChallengeInfo = DailySeed.dailyInfo(DailySeed.formatDate(date))

        override fun prefetch(variant: VariantKind, difficulty: Difficulty, ownerToken: Any?) = Unit

        override fun cancelPendingGeneration(ownerToken: Any?) = Unit
    }
}
