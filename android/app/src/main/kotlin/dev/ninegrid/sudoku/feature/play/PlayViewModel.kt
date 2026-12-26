package dev.ninegrid.sudoku.feature.play

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import dev.ninegrid.sudoku.core.data.preferences.UserPreferencesDataSource
import dev.ninegrid.sudoku.core.data.repository.RecordsRepository
import dev.ninegrid.sudoku.core.data.repository.SessionRepository
import dev.ninegrid.sudoku.core.engine.EngineResult
import dev.ninegrid.sudoku.core.engine.SudokuEngine
import dev.ninegrid.sudoku.core.model.BoardGeometry
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.HintKind
import dev.ninegrid.sudoku.core.model.PlayLaunchIntent
import dev.ninegrid.sudoku.core.model.SavedSession
import dev.ninegrid.sudoku.core.model.UserPreferences
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.feature.play.model.GameAction
import dev.ninegrid.sudoku.feature.play.model.GameReducer
import dev.ninegrid.sudoku.feature.play.model.GameState
import dev.ninegrid.sudoku.feature.play.model.GameStatus
import java.time.Clock
import java.time.LocalDate
import kotlin.time.TimeSource
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** Full UI state rendered by [PlayScreen]. */
data class PlayUiState(
    val game: GameState = GameState.initial(),
    val requestedVariant: VariantKind = VariantKind.Classic,
    val requestedDifficulty: Difficulty = Difficulty.Easy,
    val loading: Boolean = true,
    val hintLoading: Boolean = false,
    val errorMessage: String? = null,
    val isBookmarked: Boolean = false,
    val preferences: UserPreferences = UserPreferences(),
    val conflicts: Set<Int> = emptySet(),
    val showVictorySheet: Boolean = false
)

/** Layered tactile cues emitted on an independent non-blocking stream. */
enum class HapticCue {
    Tick,
    Click,
    Reject,
    Confirm
}

/**
 * Lifecycle-aware ViewModel orchestrating Zen Play:
 * - Coordinates puzzle loading/restoration via [SudokuEngine] and [SavedStateHandle];
 * - Delegates drift-free timing to [MonotonicGameClock];
 * - Delegates mutex-serialized Room writes/settlements to [SessionPersistenceCoordinator];
 * - Emits independent [hapticEvents] and [messages] streams so Snackbars never block haptics;
 * - Guards async generation and hints with monotonic sequence counters and cancels in-flight
 *   native work on teardown.
 */
@HiltViewModel(assistedFactory = PlayViewModel.Factory::class)
class PlayViewModel @AssistedInject constructor(
    private val savedStateHandle: SavedStateHandle,
    @Assisted initialIntent: PlayLaunchIntent,
    private val engine: SudokuEngine,
    private val sessionRepository: SessionRepository,
    private val recordsRepository: RecordsRepository,
    private val persistenceCoordinator: SessionPersistenceCoordinator,
    private val preferencesDataSource: UserPreferencesDataSource,
    private val clock: Clock,
    timeSource: TimeSource
) : ViewModel() {
    @AssistedFactory
    interface Factory {
        fun create(initialIntent: PlayLaunchIntent): PlayViewModel
    }

    private companion object {
        const val KEY_ACTIVE_IS_DAILY = "active_is_daily"
        const val KEY_ACTIVE_DAILY_DATE = "active_daily_date"
        const val KEY_ACTIVE_VARIANT = "active_variant"
        const val KEY_ACTIVE_DIFFICULTY = "active_difficulty"
        const val KEY_ACTIVE_SEED = "active_seed"
        const val KEY_ACTIVE_WON = "active_won"
        const val KEY_ACTIVE_ELAPSED = "active_elapsed"
        const val KEY_ACTIVE_MISTAKES = "active_mistakes"
        const val KEY_ACTIVE_HINTS = "active_hints"
    }

    private val gameClock = MonotonicGameClock(timeSource)
    private val engineOwnerToken = Any()

    private val _uiState = MutableStateFlow(PlayUiState())
    val uiState: StateFlow<PlayUiState> = _uiState.asStateFlow()

    /** Isolated 1-second timer stream collected only by the clock leaf composable. */
    val elapsedSeconds: StateFlow<Int> = gameClock.elapsedSeconds

    private val _hapticEvents = MutableSharedFlow<HapticCue>(
        extraBufferCapacity = 16,
        onBufferOverflow = BufferOverflow.DROP_OLDEST
    )

    /** Non-blocking tactile feedback cues independent of Snackbar duration. */
    val hapticEvents: SharedFlow<HapticCue> = _hapticEvents.asSharedFlow()

    private val _messages = Channel<String>(Channel.BUFFERED)

    /** Transient user-facing Snackbar messages. */
    val messages: Flow<String> = _messages.receiveAsFlow()

    private var requestSeq = 0L
    private var hintSeq = 0L
    private var recordedWinKey: String? = null
    private var isAppInBackground = false
    private var flushedOnExit = false

    @Volatile
    private var activeDailyDate: String? = null

    private var launchJob: Job? = null
    private var prefetchJob: Job? = null
    private var bookmarkObserverJob: Job? = null
    private var lastLaunchIntent: PlayLaunchIntent? = null

    init {
        viewModelScope.launch {
            preferencesDataSource.preferencesFlow.collect { prefs ->
                _uiState.update { current ->
                    val nextGame =
                        if (!prefs.digitLockEnabled && current.game.lockedDigit != null) {
                            current.game.copy(lockedDigit = null)
                        } else {
                            current.game
                        }
                    val conflictsChanged =
                        prefs.conflictHighlightEnabled != current.preferences.conflictHighlightEnabled
                    val nextConflicts =
                        if (conflictsChanged) {
                            computeConflicts(nextGame, prefs.conflictHighlightEnabled)
                        } else {
                            current.conflicts
                        }

                    current.copy(
                        game = nextGame,
                        preferences = prefs,
                        conflicts = nextConflicts
                    )
                }
            }
        }

        // Recover an active session across Android process death before falling back to initialIntent.
        if (!recoverFromSavedStateIfPresent()) {
            launch(initialIntent)
        }
    }

    /**
     * Restores the exact in-progress or settled-victory game recorded in [savedStateHandle] after
     * process death so a recreated `PlayRoute(NewGame(...))` never overwrites a flushed session.
     */
    private fun recoverFromSavedStateIfPresent(): Boolean {
        val rawVariant = savedStateHandle.get<String>(KEY_ACTIVE_VARIANT) ?: return false
        val rawDifficulty = savedStateHandle.get<String>(KEY_ACTIVE_DIFFICULTY) ?: return false
        val seed = savedStateHandle.get<Long>(KEY_ACTIVE_SEED) ?: return false
        val variant = VariantKind.entries.firstOrNull { it.name == rawVariant } ?: return false
        val difficulty = Difficulty.entries.firstOrNull { it.name == rawDifficulty } ?: return false
        val isDaily = savedStateHandle.get<Boolean>(KEY_ACTIVE_IS_DAILY) ?: false
        val savedDailyDate = savedStateHandle.get<String>(KEY_ACTIVE_DAILY_DATE)
        val wasWon = savedStateHandle.get<Boolean>(KEY_ACTIVE_WON) ?: false
        val wonElapsed = savedStateHandle.get<Int>(KEY_ACTIVE_ELAPSED) ?: 0
        val wonMistakes = savedStateHandle.get<Int>(KEY_ACTIVE_MISTAKES) ?: 0
        val wonHints = savedStateHandle.get<Int>(KEY_ACTIVE_HINTS) ?: 0

        val seq = ++requestSeq
        hintSeq += 1
        flushedOnExit = false
        recordedWinKey = if (wasWon) "${variant.name}:${difficulty.name}:$seed" else null
        lastLaunchIntent =
            if (isDaily) {
                PlayLaunchIntent.Daily
            } else {
                PlayLaunchIntent.ResumeVariant(variant, fallbackDifficulty = difficulty)
            }

        _uiState.update {
            it.copy(
                requestedVariant = variant,
                requestedDifficulty = difficulty,
                loading = true,
                hintLoading = false,
                errorMessage = null,
                showVictorySheet = false
            )
        }

        launchJob?.cancel()
        launchJob = viewModelScope.launch {
            persistenceCoordinator.awaitIdle()
            if (requestSeq != seq) return@launch

            if (wasWon) {
                when (val result = engine.generatePuzzle(variant, difficulty, seed, ownerToken = engineOwnerToken)) {
                    is EngineResult.Success -> {
                        if (requestSeq != seq) return@launch
                        val puzzle = result.value
                        val settled = GameReducer.reduce(
                            GameState.initial(),
                            GameAction.RestoreSession(
                                puzzle = puzzle,
                                values = puzzle.solution,
                                notes = List(81) { 0 },
                                elapsedSeconds = wonElapsed,
                                mistakes = wonMistakes,
                                hintsUsed = wonHints,
                                isDaily = isDaily
                            )
                        )
                        applyLoadedGame(
                            game = settled,
                            dailyDate = if (isDaily) savedDailyDate else null,
                            settleIfRestoredSolved = false
                        )
                    }

                    is EngineResult.Error -> {
                        if (requestSeq != seq) return@launch
                        _uiState.update {
                            it.copy(loading = false, errorMessage = "题目恢复失败：${result.message}")
                        }
                    }

                    EngineResult.Cancelled -> {
                        if (requestSeq == seq) {
                            _uiState.update {
                                it.copy(loading = false, errorMessage = "题目恢复已中断，请重试")
                            }
                        }
                    }
                }
                return@launch
            }

            val saved =
                if (isDaily) {
                    sessionRepository.getDailySession(expectedSeed = seed)
                } else {
                    sessionRepository.getVariantSession(variant)?.takeIf { it.puzzle.seed == seed }
                }

            if (requestSeq != seq) return@launch

            if (saved != null) {
                restoreSavedSession(saved, fallbackDailyDate = savedDailyDate)
                if (!saved.isDaily) {
                    schedulePrefetch(saved.puzzle.variant, saved.puzzle.difficulty)
                }
                return@launch
            }

            // Fall back deterministically to the same seed if Room slot was cleared externally.
            generateAndLoad(
                seq = seq,
                variant = variant,
                difficulty = difficulty,
                seed = seed,
                isDaily = isDaily,
                dailyDate = if (isDaily) savedDailyDate else null,
                archiveOverwrittenNormal = false
            )
        }
        return true
    }

    /** Loads or resumes a game matching [intent]. Safe to invoke again for replaying the same seed. */
    fun launch(intent: PlayLaunchIntent) {
        lastLaunchIntent = intent
        val seq = ++requestSeq
        hintSeq += 1
        flushedOnExit = false
        recordedWinKey = null
        activeDailyDate = null
        clearRecoveryState()
        activeSlotKey()?.let { persistenceCoordinator.cancelPendingDebounce(it) }
        gameClock.pause()
        launchJob?.cancel()
        prefetchJob?.cancel()
        engine.cancelPendingGeneration(ownerToken = engineOwnerToken)
        engine.cancelPrefetch(ownerToken = engineOwnerToken)

        val (initialVariant, initialDifficulty) =
            when (intent) {
                PlayLaunchIntent.Daily -> {
                    val info = DailySeed.dailyInfo(DailySeed.todayDateString(clock))
                    info.variant to info.difficulty
                }

                is PlayLaunchIntent.ResumeVariant -> intent.variant to intent.fallbackDifficulty

                is PlayLaunchIntent.NewGame -> intent.variant to intent.difficulty

                is PlayLaunchIntent.Seeded -> intent.variant to intent.difficulty
            }

        _uiState.update {
            it.copy(
                requestedVariant = initialVariant,
                requestedDifficulty = initialDifficulty,
                loading = true,
                hintLoading = false,
                errorMessage = null,
                showVictorySheet = false
            )
        }

        launchJob = viewModelScope.launch {
            persistenceCoordinator.awaitIdle()
            if (requestSeq != seq) return@launch

            when (intent) {
                PlayLaunchIntent.Daily -> {
                    val todayDate = DailySeed.todayDateString(clock)
                    val todayInfo = engine.getDailyChallengeInfo(LocalDate.parse(todayDate))
                    if (requestSeq != seq) return@launch

                    val saved = sessionRepository.getDailySession(expectedSeed = todayInfo.seed)
                    if (requestSeq != seq) return@launch
                    if (saved != null) {
                        restoreSavedSession(saved, fallbackDailyDate = todayDate)
                        return@launch
                    }

                    generateAndLoad(
                        seq = seq,
                        variant = todayInfo.variant,
                        difficulty = todayInfo.difficulty,
                        seed = todayInfo.seed,
                        isDaily = true,
                        dailyDate = todayDate,
                        archiveOverwrittenNormal = false
                    )
                }

                is PlayLaunchIntent.ResumeVariant -> {
                    val saved = sessionRepository.getVariantSession(intent.variant)
                    if (requestSeq != seq) return@launch
                    if (saved != null) {
                        restoreSavedSession(saved, fallbackDailyDate = null)
                        schedulePrefetch(saved.puzzle.variant, saved.puzzle.difficulty)
                        return@launch
                    }

                    generateAndLoad(
                        seq = seq,
                        variant = intent.variant,
                        difficulty = intent.fallbackDifficulty,
                        seed = null,
                        isDaily = false,
                        dailyDate = null,
                        archiveOverwrittenNormal = false
                    )
                }

                is PlayLaunchIntent.NewGame -> {
                    generateAndLoad(
                        seq = seq,
                        variant = intent.variant,
                        difficulty = intent.difficulty,
                        seed = null,
                        isDaily = false,
                        dailyDate = null,
                        archiveOverwrittenNormal = true
                    )
                }

                is PlayLaunchIntent.Seeded -> {
                    generateAndLoad(
                        seq = seq,
                        variant = intent.variant,
                        difficulty = intent.difficulty,
                        seed = intent.seed,
                        isDaily = false,
                        dailyDate = null,
                        archiveOverwrittenNormal = true
                    )
                }
            }
        }
    }

    /** Retries puzzle generation after an error. */
    fun onRetryLoad() {
        val intent =
            when (val last = lastLaunchIntent) {
                null -> PlayLaunchIntent.NewGame(_uiState.value.requestedVariant, _uiState.value.requestedDifficulty)

                is PlayLaunchIntent.ResumeVariant -> PlayLaunchIntent.NewGame(last.variant, last.fallbackDifficulty)

                PlayLaunchIntent.Daily,
                is PlayLaunchIntent.NewGame,
                is PlayLaunchIntent.Seeded -> last
            }
        launch(intent)
    }

    fun onSelectCell(cell: Int) {
        val state = _uiState.value
        val before = state.game

        if (before.lockedDigit != null && state.preferences.digitLockEnabled) {
            dispatchBoardEdit(GameAction.TapCellWithLock(cell))
        } else {
            val after = GameReducer.reduce(before, GameAction.SelectCell(cell))
            if (after !== before) {
                _uiState.update { it.copy(game = after) }
            }
            emitHaptic(HapticCue.Tick)
        }
    }

    fun onInputDigit(digit: Int) {
        val state = _uiState.value
        if (state.game.lockedDigit != null) {
            _uiState.update { it.copy(game = GameReducer.reduce(it.game, GameAction.ToggleDigitLock(digit))) }
            emitHaptic(HapticCue.Click)
            return
        }

        dispatchBoardEdit(GameAction.InputDigit(digit))
    }

    fun onLongPressDigit(digit: Int) {
        if (!_uiState.value.preferences.digitLockEnabled) return
        _uiState.update { it.copy(game = GameReducer.reduce(it.game, GameAction.ToggleDigitLock(digit))) }
        emitHaptic(HapticCue.Click)
    }

    fun onErase() {
        dispatchBoardEdit(GameAction.EraseCell)
    }

    fun onToggleNotesMode() {
        _uiState.update { it.copy(game = GameReducer.reduce(it.game, GameAction.ToggleNotesMode)) }
        emitHaptic(HapticCue.Tick)
    }

    fun onToggleAllNotes() {
        dispatchBoardEdit(GameAction.ToggleAllNotes)
    }

    fun onUndo() {
        dispatchBoardEdit(GameAction.Undo)
    }

    fun onRedo() {
        dispatchBoardEdit(GameAction.Redo)
    }

    fun onTogglePause() {
        val current = _uiState.value.game
        if (current.status != GameStatus.Playing) return

        val nextPaused = !current.paused
        val liveSeconds = if (nextPaused) gameClock.pause() else gameClock.currentSeconds()
        flushedOnExit = false

        _uiState.update {
            it.copy(
                game = GameReducer.reduce(
                    it.game.copy(elapsedSeconds = liveSeconds),
                    GameAction.SetPaused(nextPaused)
                )
            )
        }
        emitHaptic(HapticCue.Tick)

        if (nextPaused) {
            flushSessionNow()
        } else {
            gameClock.start(viewModelScope)
        }
    }

    /** Called on `ON_RESUME` so future puzzle loads resume normally once back in foreground. */
    fun onAppForegrounded() {
        isAppInBackground = false
        flushedOnExit = false
    }

    /**
     * Called when Activity truly backgrounds (never on configuration change): records background
     * state (even while `loading == true`), invalidates in-flight hints, pauses clock, obscures
     * board, and flushes Room once (marking [flushedOnExit] so a subsequent destroy skips a
     * duplicate write).
     */
    fun onAppBackgrounded() {
        isAppInBackground = true
        hintSeq += 1
        val liveSeconds = gameClock.pause()
        val current = _uiState.value.game
        if (current.puzzle == null || current.status != GameStatus.Playing) {
            _uiState.update { it.copy(hintLoading = false) }
            return
        }

        _uiState.update {
            val synced = it.game.copy(elapsedSeconds = liveSeconds)
            it.copy(
                game = if (synced.paused) synced else GameReducer.reduce(synced, GameAction.SetPaused(true)),
                hintLoading = false
            )
        }
        flushedOnExit = true
        flushSessionNow()
    }

    /**
     * Idempotent exit handler: stops the clock, invalidates pending hints, and flushes Room once
     * without flipping `paused`, preventing both a pause-overlay flash during pop animations and
     * double flushes across `onBack` + `onDispose` or `onAppBackgrounded` + destroy.
     */
    fun onExitPlay() {
        hintSeq += 1
        val liveSeconds = gameClock.pause()
        if (flushedOnExit) return

        val current = _uiState.value.game
        if (current.puzzle == null || current.status != GameStatus.Playing) return

        flushedOnExit = true
        if (current.elapsedSeconds != liveSeconds) {
            _uiState.update { it.copy(game = it.game.copy(elapsedSeconds = liveSeconds)) }
        }
        flushSessionNow()
    }

    /** Emits confirmation snackbar after copying a puzzle seed on pre-Android-13 devices. */
    fun onSeedCopied(seed: Long) {
        _messages.trySend("已复制种子 #$seed")
    }

    /** Requests a stateless logical hint, or dismisses the active hint when tapped again. */
    fun onRequestHint() {
        val snapshot = _uiState.value
        val game = snapshot.game
        val puzzle = game.puzzle ?: return
        if (game.status != GameStatus.Playing || snapshot.loading || game.paused || snapshot.hintLoading) return

        if (game.activeHint != null) {
            _uiState.update { it.copy(game = GameReducer.reduce(it.game, GameAction.ClearHint)) }
            return
        }

        val myHintSeq = ++hintSeq
        val myReqSeq = requestSeq
        val boardSnapshot = game.values.toList()

        _uiState.update { it.copy(hintLoading = true) }

        viewModelScope.launch {
            val result = engine.getHint(puzzle, boardSnapshot)
            if (hintSeq != myHintSeq || requestSeq != myReqSeq) return@launch

            // Discard stale hints if the player edited the board, paused, won, or exited while
            // Rust was computing, so hintsUsed/activeHint/Room are never mutated out of sync.
            val latestGame = _uiState.value.game
            if (
                latestGame.values != boardSnapshot ||
                latestGame.paused ||
                latestGame.status != GameStatus.Playing ||
                flushedOnExit
            ) {
                _uiState.update { it.copy(hintLoading = false) }
                return@launch
            }

            _uiState.update { it.copy(hintLoading = false) }

            when (result) {
                is EngineResult.Success -> {
                    val detail = result.value.detail
                    _uiState.update {
                        it.copy(game = GameReducer.reduce(it.game, GameAction.SetHint(detail)))
                    }
                    when (detail) {
                        is HintKind.MistakeFound -> emitHaptic(HapticCue.Reject)
                        HintKind.AlreadySolved -> emitHaptic(HapticCue.Confirm)
                        else -> emitHaptic(HapticCue.Click)
                    }
                    flushSessionNow()
                }

                is EngineResult.Error -> {
                    emitHaptic(HapticCue.Reject)
                    _messages.trySend("提示计算失败：${result.message}")
                }

                EngineResult.Cancelled -> Unit
            }
        }
    }

    fun onApplyHint() {
        dispatchBoardEdit(GameAction.ApplyHint)
    }

    fun onDismissHint() {
        _uiState.update { it.copy(game = GameReducer.reduce(it.game, GameAction.ClearHint)) }
    }

    fun onToggleBookmark() {
        val puzzle = _uiState.value.game.puzzle ?: return
        viewModelScope.launch {
            val starred = recordsRepository.toggleBookmark(puzzle.variant, puzzle.difficulty, puzzle.seed)
            emitHaptic(HapticCue.Tick)
            _messages.trySend(if (starred) "已加入收藏夹" else "已取消收藏")
        }
    }

    fun onDismissVictorySheet() {
        _uiState.update { it.copy(showVictorySheet = false) }
    }

    /** Archives current progressed game (if still playing), clears its slot, and starts a new puzzle. */
    fun onConfirmNewGame() {
        val game = _uiState.value.game
        val variant = game.puzzle?.variant ?: _uiState.value.requestedVariant
        val difficulty = game.puzzle?.difficulty ?: _uiState.value.requestedDifficulty
        val abandonedDate =
            if (game.isDaily) {
                activeDailyDate ?: DailySeed.todayDateString(clock)
            } else {
                DailySeed.todayDateString(clock)
            }
        val abandonedSnapshot = captureSessionSnapshot(overrideSeconds = gameClock.pause())

        // Detach the abandoned session from UI state and mark flushed BEFORE suspending on
        // archiveAndClearSession so a concurrent Back/background can never re-flush it.
        val abandonSeq = ++requestSeq
        hintSeq += 1
        flushedOnExit = true
        activeSlotKey()?.let { persistenceCoordinator.cancelPendingDebounce(it) }
        launchJob?.cancel()
        prefetchJob?.cancel()
        _uiState.update {
            it.copy(
                game = GameState.initial(),
                requestedVariant = variant,
                requestedDifficulty = difficulty,
                loading = true,
                hintLoading = false,
                errorMessage = null,
                showVictorySheet = false
            )
        }

        launchJob = viewModelScope.launch {
            if (abandonedSnapshot != null) {
                persistenceCoordinator.archiveAndClearSession(
                    session = abandonedSnapshot,
                    dateStr = abandonedDate,
                    nowMillis = clock.millis()
                )
            }
            if (requestSeq != abandonSeq) return@launch

            launch(PlayLaunchIntent.NewGame(variant = variant, difficulty = difficulty))
        }
    }

    private fun restoreSavedSession(
        saved: SavedSession,
        fallbackDailyDate: String?
    ) {
        val restored = GameReducer.reduce(
            GameState.initial(),
            GameAction.RestoreSession(
                puzzle = saved.puzzle,
                values = saved.values,
                notes = saved.notes,
                elapsedSeconds = saved.elapsedSeconds,
                mistakes = saved.mistakes,
                hintsUsed = saved.hintsUsed,
                isDaily = saved.isDaily
            )
        )
        val resolvedDailyDate = if (saved.isDaily) saved.dailyDate ?: fallbackDailyDate else null
        applyLoadedGame(restored, dailyDate = resolvedDailyDate, settleIfRestoredSolved = true)
    }

    private suspend fun generateAndLoad(
        seq: Long,
        variant: VariantKind,
        difficulty: Difficulty,
        seed: Long?,
        isDaily: Boolean,
        dailyDate: String?,
        archiveOverwrittenNormal: Boolean
    ) {
        when (val result = engine.generatePuzzle(variant, difficulty, seed, ownerToken = engineOwnerToken)) {
            is EngineResult.Success -> {
                if (requestSeq != seq) return

                // Only archive/clear the prior normal save AFTER generation succeeds and while
                // this launch sequence is still current inside the persistence lock.
                if (archiveOverwrittenNormal && !isDaily) {
                    persistenceCoordinator.archiveOverwrittenNormalVariant(
                        variant = variant,
                        nowMillis = clock.millis(),
                        shouldProceed = { requestSeq == seq }
                    )
                    if (requestSeq != seq) return
                }

                val loaded = GameReducer.reduce(
                    GameState.initial(),
                    GameAction.LoadPuzzle(result.value, isDaily = isDaily)
                )
                applyLoadedGame(
                    game = loaded,
                    dailyDate = if (isDaily) dailyDate else null,
                    settleIfRestoredSolved = false
                )
                flushSessionNow()
                if (!isDaily && seed == null && !isAppInBackground) {
                    schedulePrefetch(variant, difficulty)
                }
            }

            is EngineResult.Error -> {
                if (requestSeq != seq) return
                _uiState.update {
                    it.copy(loading = false, errorMessage = "题目生成失败：${result.message}")
                }
            }

            EngineResult.Cancelled -> {
                if (requestSeq == seq) {
                    _uiState.update {
                        it.copy(loading = false, errorMessage = "题目生成已中断，请重试")
                    }
                }
            }
        }
    }

    private fun applyLoadedGame(
        game: GameState,
        dailyDate: String?,
        settleIfRestoredSolved: Boolean
    ) {
        activeDailyDate = if (game.isDaily) dailyDate else null
        flushedOnExit = false

        // If the app backgrounded while Rust was generating, enter paused state with clock stopped.
        val effectiveGame =
            if (isAppInBackground && game.status == GameStatus.Playing && !game.paused) {
                GameReducer.reduce(game, GameAction.SetPaused(true))
            } else {
                game
            }

        val puzzle = effectiveGame.puzzle
        if (puzzle != null && (effectiveGame.status == GameStatus.Playing || effectiveGame.status == GameStatus.Won)) {
            savedStateHandle[KEY_ACTIVE_IS_DAILY] = effectiveGame.isDaily
            savedStateHandle[KEY_ACTIVE_DAILY_DATE] = activeDailyDate
            savedStateHandle[KEY_ACTIVE_VARIANT] = puzzle.variant.name
            savedStateHandle[KEY_ACTIVE_DIFFICULTY] = puzzle.difficulty.name
            savedStateHandle[KEY_ACTIVE_SEED] = puzzle.seed
            savedStateHandle[KEY_ACTIVE_WON] = (effectiveGame.status == GameStatus.Won)
            if (effectiveGame.status == GameStatus.Won) {
                savedStateHandle[KEY_ACTIVE_ELAPSED] = effectiveGame.elapsedSeconds
                savedStateHandle[KEY_ACTIVE_MISTAKES] = effectiveGame.mistakes
                savedStateHandle[KEY_ACTIVE_HINTS] = effectiveGame.hintsUsed
            }
        } else {
            clearRecoveryState()
        }

        val prefs = _uiState.value.preferences
        gameClock.reset(effectiveGame.elapsedSeconds)
        _uiState.update {
            it.copy(
                game = effectiveGame,
                loading = false,
                hintLoading = false,
                errorMessage = null,
                conflicts = computeConflicts(effectiveGame, prefs.conflictHighlightEnabled),
                showVictorySheet = effectiveGame.status == GameStatus.Won
            )
        }
        observeBookmarkFor(effectiveGame)

        if (effectiveGame.status == GameStatus.Won && settleIfRestoredSolved) {
            settleVictory(effectiveGame)
        } else if (effectiveGame.status == GameStatus.Playing && !effectiveGame.paused) {
            gameClock.start(viewModelScope)
        }
    }

    private fun clearRecoveryState() {
        savedStateHandle.remove<Boolean>(KEY_ACTIVE_IS_DAILY)
        savedStateHandle.remove<String>(KEY_ACTIVE_DAILY_DATE)
        savedStateHandle.remove<String>(KEY_ACTIVE_VARIANT)
        savedStateHandle.remove<String>(KEY_ACTIVE_DIFFICULTY)
        savedStateHandle.remove<Long>(KEY_ACTIVE_SEED)
        savedStateHandle.remove<Boolean>(KEY_ACTIVE_WON)
        savedStateHandle.remove<Int>(KEY_ACTIVE_ELAPSED)
        savedStateHandle.remove<Int>(KEY_ACTIVE_MISTAKES)
        savedStateHandle.remove<Int>(KEY_ACTIVE_HINTS)
    }

    private fun dispatchBoardEdit(action: GameAction) {
        val before = _uiState.value.game
        val after = GameReducer.reduce(before, action)
        if (after === before) return

        // Pure selection update (e.g., tapping a given cell while digit-lock is active) must not
        // emit placement haptics, recompute conflicts, or schedule Room persistence.
        val isBoardMutated = after.values !== before.values || after.notes !== before.notes
        if (!isBoardMutated) {
            _uiState.update { it.copy(game = after) }
            emitHaptic(HapticCue.Tick)
            return
        }

        flushedOnExit = false
        val prefs = _uiState.value.preferences
        val conflicts =
            if (after.values !== before.values) {
                computeConflicts(after, prefs.conflictHighlightEnabled)
            } else {
                _uiState.value.conflicts
            }

        val wonNow = after.status == GameStatus.Won && before.status != GameStatus.Won
        val finalState =
            if (wonNow) {
                after.copy(elapsedSeconds = gameClock.pause())
            } else {
                after
            }

        _uiState.update {
            it.copy(
                game = finalState,
                conflicts = conflicts,
                showVictorySheet = if (finalState.status == GameStatus.Won) true else it.showVictorySheet
            )
        }

        when {
            wonNow -> {
                emitHaptic(HapticCue.Confirm)
                settleVictory(finalState)
            }

            after.mistakes > before.mistakes -> {
                emitHaptic(HapticCue.Reject)
                scheduleSessionSave()
            }

            after.notes !== before.notes && after.values === before.values -> {
                emitHaptic(HapticCue.Tick)
                scheduleSessionSave()
            }

            else -> {
                emitHaptic(HapticCue.Click)
                scheduleSessionSave()
            }
        }
    }

    private fun settleVictory(wonState: GameState) {
        val puzzle = wonState.puzzle ?: return
        val winKey = "${puzzle.variant.name}:${puzzle.difficulty.name}:${puzzle.seed}"
        if (recordedWinKey == winKey) return
        recordedWinKey = winKey

        savedStateHandle[KEY_ACTIVE_WON] = true
        savedStateHandle[KEY_ACTIVE_ELAPSED] = wonState.elapsedSeconds
        savedStateHandle[KEY_ACTIVE_MISTAKES] = wonState.mistakes
        savedStateHandle[KEY_ACTIVE_HINTS] = wonState.hintsUsed

        val settlementDate =
            if (wonState.isDaily) {
                activeDailyDate ?: DailySeed.todayDateString(clock)
            } else {
                DailySeed.todayDateString(clock)
            }

        persistenceCoordinator.settleVictory(
            variant = puzzle.variant,
            difficulty = puzzle.difficulty,
            seconds = wonState.elapsedSeconds,
            seed = puzzle.seed,
            mistakes = wonState.mistakes,
            hintsUsed = wonState.hintsUsed,
            isDaily = wonState.isDaily,
            dateStr = settlementDate,
            nowMillis = clock.millis()
        )
    }

    private fun scheduleSessionSave() {
        val snapshot = captureSessionSnapshot() ?: return
        persistenceCoordinator.scheduleDebouncedSave(snapshot)
    }

    private fun flushSessionNow() {
        val snapshot = captureSessionSnapshot() ?: return
        persistenceCoordinator.flushNow(snapshot)
    }

    private fun captureSessionSnapshot(overrideSeconds: Int? = null): SavedSession? {
        val cur = _uiState.value.game
        val puzzle = cur.puzzle ?: return null
        if (cur.status != GameStatus.Playing) return null

        return SavedSession(
            puzzle = puzzle,
            values = cur.values,
            notes = cur.notes,
            elapsedSeconds = overrideSeconds ?: gameClock.currentSeconds(),
            mistakes = cur.mistakes,
            hintsUsed = cur.hintsUsed,
            isDaily = cur.isDaily,
            dailyDate = if (cur.isDaily) activeDailyDate else null,
            savedAt = clock.millis()
        )
    }

    private fun schedulePrefetch(
        variant: VariantKind,
        difficulty: Difficulty
    ) {
        prefetchJob?.cancel()
        prefetchJob = viewModelScope.launch {
            delay(1_200L)
            engine.prefetch(variant, difficulty, ownerToken = engineOwnerToken)
        }
    }

    private fun activeSlotKey(): String? {
        val game = _uiState.value.game
        val puzzle = game.puzzle ?: return null
        return if (game.isDaily) SavedSession.DAILY_SLOT_KEY else SavedSession.variantSlotKey(puzzle.variant)
    }

    private fun observeBookmarkFor(game: GameState) {
        bookmarkObserverJob?.cancel()
        val puzzle = game.puzzle ?: return

        bookmarkObserverJob = viewModelScope.launch {
            recordsRepository
                .observeIsBookmarked(puzzle.variant, puzzle.difficulty, puzzle.seed)
                .collectLatest { bookmarked ->
                    _uiState.update { it.copy(isBookmarked = bookmarked) }
                }
        }
    }

    private fun computeConflicts(
        game: GameState,
        highlightEnabled: Boolean
    ): Set<Int> {
        val puzzle = game.puzzle ?: return emptySet()
        if (!highlightEnabled) return emptySet()
        return BoardGeometry.findConflictCells(puzzle, game.values)
    }

    private fun emitHaptic(cue: HapticCue) {
        _hapticEvents.tryEmit(cue)
    }

    override fun onCleared() {
        gameClock.pause()
        activeSlotKey()?.let { persistenceCoordinator.cancelPendingDebounce(it) }
        launchJob?.cancel()
        prefetchJob?.cancel()
        bookmarkObserverJob?.cancel()
        engine.cancelPendingGeneration(ownerToken = engineOwnerToken)
        engine.cancelPrefetch(ownerToken = engineOwnerToken)
        super.onCleared()
    }
}
