package dev.ninegrid.sudoku.feature.play

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import dev.ninegrid.sudoku.core.data.di.ApplicationScope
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
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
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

/** One-shot UI side-effects emitted by [PlayViewModel] (haptics and user snackbars). */
sealed interface PlayUiEvent {
    enum class HapticCue { Tick, Click, Reject, Confirm }

    data class TriggerHaptic(
        val cue: HapticCue
    ) : PlayUiEvent

    data class ShowMessage(
        val message: String
    ) : PlayUiEvent
}

/**
 * Lifecycle-aware ViewModel orchestrating Zen Play:
 * - Loads or restores puzzles from [SessionRepository] / [SudokuEngine];
 * - Drives the 1-second in-memory clock without touching Room on ticks;
 * - Flushes active sessions on meaningful edits, pause, backgrounding, or exit;
 * - Guards async puzzle generation and hints with monotonic sequence counters;
 * - Settles victories atomically with deduplication that resets cleanly on seed replays.
 */
@HiltViewModel(assistedFactory = PlayViewModel.Factory::class)
class PlayViewModel
@AssistedInject
constructor(
    private val savedStateHandle: SavedStateHandle,
    @Assisted initialIntent: PlayLaunchIntent,
    private val engine: SudokuEngine,
    private val sessionRepository: SessionRepository,
    private val recordsRepository: RecordsRepository,
    private val preferencesDataSource: UserPreferencesDataSource,
    private val clock: Clock,
    @param:ApplicationScope private val persistenceScope: CoroutineScope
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

    private val _uiState = MutableStateFlow(PlayUiState())
    val uiState: StateFlow<PlayUiState> = _uiState.asStateFlow()

    /**
     * Isolated 1-second timer stream collected only by the tiny clock text in [PlayTopBar],
     * avoiding per-second recomposition of `PlayScreen`, `Scaffold`, and `BoxWithConstraints`.
     */
    private val _elapsedSeconds = MutableStateFlow(0)
    val elapsedSeconds: StateFlow<Int> = _elapsedSeconds.asStateFlow()

    private val _events = MutableSharedFlow<PlayUiEvent>(extraBufferCapacity = 16)
    val events: SharedFlow<PlayUiEvent> = _events.asSharedFlow()

    private var requestSeq = 0L
    private var hintSeq = 0L
    private var recordedWinKey: String? = null

    @Volatile
    private var activeDailyDate: String? = null

    private var timerJob: Job? = null
    private var saveDebounceJob: Job? = null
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
                    current.copy(
                        game = nextGame,
                        preferences = prefs,
                        conflicts = computeConflicts(nextGame, prefs.conflictHighlightEnabled)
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
     * Restores the exact in-progress game recorded in [savedStateHandle] after process death so
     * a recreated `PlayRoute(NewGame(...))` never overwrites or wipes a flushed session.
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

        viewModelScope.launch {
            // If process died while VictoryBottomSheet was open, restore the settled Won state
            // without writing an active session or duplicating victory records.
            if (wasWon) {
                when (val result = engine.generatePuzzle(variant, difficulty, seed)) {
                    is EngineResult.Success -> {
                        if (requestSeq != seq) return@launch
                        val puzzle = result.value
                        val settled =
                            GameReducer.reduce(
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
                        applyLoadedGame(settled, dailyDate = if (isDaily) savedDailyDate else null)
                    }

                    is EngineResult.Error -> {
                        if (requestSeq != seq) return@launch
                        _uiState.update {
                            it.copy(
                                loading = false,
                                errorMessage = "题目恢复失败：${result.message}"
                            )
                        }
                    }

                    EngineResult.Cancelled -> Unit
                }
                return@launch
            }

            val saved =
                if (isDaily) {
                    sessionRepository.getDailySession(expectedSeed = seed)
                } else {
                    sessionRepository.getVariantSession(variant)?.takeIf { it.puzzle.seed == seed }
                }

            if (saved != null && requestSeq == seq) {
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
                dailyDate = if (isDaily) savedDailyDate else null
            )
        }
        return true
    }

    /** Loads or resumes a game matching [intent]. Safe to invoke again for replaying the same seed. */
    fun launch(intent: PlayLaunchIntent) {
        lastLaunchIntent = intent
        val seq = ++requestSeq
        hintSeq += 1
        recordedWinKey = null
        activeDailyDate = null
        clearRecoveryState()
        saveDebounceJob?.cancel()
        saveDebounceJob = null
        stopClockLoop()
        prefetchJob?.cancel()
        engine.cancelPendingGeneration()
        engine.cancelPrefetch()

        val (initialVariant, initialDifficulty) =
            when (intent) {
                PlayLaunchIntent.Daily -> {
                    val info = DailySeed.dailyInfo(DailySeed.todayDateString(clock))
                    info.variant to info.difficulty
                }

                is PlayLaunchIntent.ResumeVariant -> {
                    intent.variant to intent.fallbackDifficulty
                }

                is PlayLaunchIntent.NewGame -> {
                    intent.variant to intent.difficulty
                }

                is PlayLaunchIntent.Seeded -> {
                    intent.variant to intent.difficulty
                }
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

        viewModelScope.launch {
            when (intent) {
                PlayLaunchIntent.Daily -> {
                    val todayDate = DailySeed.todayDateString(clock)
                    val todayInfo = engine.getDailyChallengeInfo(LocalDate.parse(todayDate))
                    val saved = sessionRepository.getDailySession(expectedSeed = todayInfo.seed)
                    if (saved != null && requestSeq == seq) {
                        restoreSavedSession(saved, fallbackDailyDate = todayDate)
                        return@launch
                    }

                    generateAndLoad(
                        seq = seq,
                        variant = todayInfo.variant,
                        difficulty = todayInfo.difficulty,
                        seed = todayInfo.seed,
                        isDaily = true,
                        dailyDate = todayDate
                    )
                }

                is PlayLaunchIntent.ResumeVariant -> {
                    val saved = sessionRepository.getVariantSession(intent.variant)
                    if (saved != null && requestSeq == seq) {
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
                        dailyDate = null
                    )
                }

                is PlayLaunchIntent.NewGame -> {
                    archiveOverwrittenNormalSession(intent.variant)
                    generateAndLoad(
                        seq = seq,
                        variant = intent.variant,
                        difficulty = intent.difficulty,
                        seed = null,
                        isDaily = false,
                        dailyDate = null
                    )
                }

                is PlayLaunchIntent.Seeded -> {
                    archiveOverwrittenNormalSession(intent.variant)
                    generateAndLoad(
                        seq = seq,
                        variant = intent.variant,
                        difficulty = intent.difficulty,
                        seed = intent.seed,
                        isDaily = false,
                        dailyDate = null
                    )
                }
            }
        }
    }

    private fun restoreSavedSession(
        saved: SavedSession,
        fallbackDailyDate: String?
    ) {
        val restored =
            GameReducer.reduce(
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
        applyLoadedGame(restored, dailyDate = resolvedDailyDate)
    }

    private suspend fun archiveOverwrittenNormalSession(variant: VariantKind) {
        val overwritten = sessionRepository.getVariantSession(variant) ?: return
        recordsRepository.recordAbandonedGame(
            variant = overwritten.puzzle.variant,
            difficulty = overwritten.puzzle.difficulty,
            seed = overwritten.puzzle.seed,
            seconds = overwritten.elapsedSeconds,
            mistakes = overwritten.mistakes,
            hintsUsed = overwritten.hintsUsed,
            givens = overwritten.puzzle.givens,
            values = overwritten.values,
            notes = overwritten.notes,
            isDaily = false
        )
        sessionRepository.clearVariantSession(variant)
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
            _uiState.update { it.copy(game = GameReducer.reduce(it.game, GameAction.SelectCell(cell))) }
            emitHaptic(PlayUiEvent.HapticCue.Tick)
        }
    }

    fun onInputDigit(digit: Int) {
        val state = _uiState.value
        val locked = state.game.lockedDigit

        // While digit lock is active, tapping a numpad digit switches or releases the lock.
        if (locked != null) {
            _uiState.update { it.copy(game = GameReducer.reduce(it.game, GameAction.ToggleDigitLock(digit))) }
            emitHaptic(PlayUiEvent.HapticCue.Click)
            return
        }

        dispatchBoardEdit(GameAction.InputDigit(digit))
    }

    fun onLongPressDigit(digit: Int) {
        if (!_uiState.value.preferences.digitLockEnabled) return
        _uiState.update { it.copy(game = GameReducer.reduce(it.game, GameAction.ToggleDigitLock(digit))) }
        emitHaptic(PlayUiEvent.HapticCue.Click)
    }

    fun onErase() {
        dispatchBoardEdit(GameAction.EraseCell)
    }

    fun onToggleNotesMode() {
        _uiState.update { it.copy(game = GameReducer.reduce(it.game, GameAction.ToggleNotesMode)) }
        emitHaptic(PlayUiEvent.HapticCue.Tick)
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
        val liveSeconds = _elapsedSeconds.value
        _uiState.update {
            it.copy(
                game =
                    GameReducer.reduce(
                        it.game.copy(elapsedSeconds = liveSeconds),
                        GameAction.SetPaused(nextPaused)
                    )
            )
        }
        emitHaptic(PlayUiEvent.HapticCue.Tick)

        if (nextPaused) {
            stopClockLoop()
            flushSessionNow()
        } else {
            startClockLoop()
        }
    }

    /** Called when Activity pauses/stops: auto-pauses clock, obscures board, and flushes Room. */
    fun onAppBackgrounded() {
        stopClockLoop()
        val current = _uiState.value.game
        if (current.puzzle == null || current.status != GameStatus.Playing) return

        val liveSeconds = _elapsedSeconds.value
        _uiState.update {
            val synced = it.game.copy(elapsedSeconds = liveSeconds)
            it.copy(game = if (synced.paused) synced else GameReducer.reduce(synced, GameAction.SetPaused(true)))
        }
        flushSessionNow()
    }

    /**
     * Called when navigating away from `PlayScreen`: stops the clock and flushes Room without
     * flipping `paused = true`, preventing a momentary pause-overlay flash during exit transitions.
     */
    fun onExitPlay() {
        stopClockLoop()
        val current = _uiState.value.game
        if (current.puzzle == null || current.status != GameStatus.Playing) return

        val liveSeconds = _elapsedSeconds.value
        if (current.elapsedSeconds != liveSeconds) {
            _uiState.update { it.copy(game = it.game.copy(elapsedSeconds = liveSeconds)) }
        }
        flushSessionNow()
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

            _uiState.update { it.copy(hintLoading = false) }

            // Drop stale hint if board changed, paused, or finished while hint solver was running.
            val latestGame = _uiState.value.game
            if (latestGame.values != boardSnapshot || latestGame.paused || latestGame.status != GameStatus.Playing) {
                return@launch
            }

            when (result) {
                is EngineResult.Success -> {
                    val nextGame = GameReducer.reduce(_uiState.value.game, GameAction.SetHint(result.value.detail))
                    _uiState.update { it.copy(game = nextGame) }
                    val cue =
                        if (result.value.detail is HintKind.MistakeFound) {
                            PlayUiEvent.HapticCue.Reject
                        } else {
                            PlayUiEvent.HapticCue.Tick
                        }
                    emitHaptic(cue)
                    flushSessionNow()
                }

                is EngineResult.Error -> {
                    _events.tryEmit(PlayUiEvent.ShowMessage("提示计算失败：${result.message}"))
                }

                EngineResult.Cancelled -> {
                    Unit
                }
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
            emitHaptic(PlayUiEvent.HapticCue.Tick)
            _events.tryEmit(PlayUiEvent.ShowMessage(if (starred) "已加入收藏夹" else "已取消收藏"))
        }
    }

    fun onDismissVictorySheet() {
        _uiState.update { it.copy(showVictorySheet = false) }
    }

    /** Archives current progressed game (if still playing) and starts a brand-new random puzzle. */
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

        // Cancel any pending debounced write before archiving so the abandoned board is not re-inserted.
        saveDebounceJob?.cancel()
        saveDebounceJob = null

        viewModelScope.launch {
            if (game.puzzle != null && game.status == GameStatus.Playing) {
                recordsRepository.recordAbandonedGame(
                    variant = game.puzzle.variant,
                    difficulty = game.puzzle.difficulty,
                    seed = game.puzzle.seed,
                    seconds = _elapsedSeconds.value,
                    mistakes = game.mistakes,
                    hintsUsed = game.hintsUsed,
                    givens = game.puzzle.givens,
                    values = game.values,
                    notes = game.notes,
                    isDaily = game.isDaily,
                    dateStr = abandonedDate,
                    nowMillis = clock.millis()
                )
                if (!game.isDaily) {
                    sessionRepository.clearVariantSession(game.puzzle.variant)
                }
            }

            launch(
                PlayLaunchIntent.NewGame(
                    variant = variant,
                    difficulty = difficulty
                )
            )
        }
    }

    private suspend fun generateAndLoad(
        seq: Long,
        variant: VariantKind,
        difficulty: Difficulty,
        seed: Long?,
        isDaily: Boolean,
        dailyDate: String?
    ) {
        when (val result = engine.generatePuzzle(variant, difficulty, seed)) {
            is EngineResult.Success -> {
                if (requestSeq != seq) return
                val loaded =
                    GameReducer.reduce(
                        GameState.initial(),
                        GameAction.LoadPuzzle(result.value, isDaily = isDaily)
                    )
                applyLoadedGame(loaded, dailyDate = if (isDaily) dailyDate else null)
                flushSessionNow()
                if (!isDaily && seed == null) {
                    schedulePrefetch(variant, difficulty)
                }
            }

            is EngineResult.Error -> {
                if (requestSeq != seq) return
                _uiState.update {
                    it.copy(
                        loading = false,
                        errorMessage = "题目生成失败：${result.message}"
                    )
                }
            }

            EngineResult.Cancelled -> {
                Unit
            }
        }
    }

    private fun applyLoadedGame(
        game: GameState,
        dailyDate: String?
    ) {
        activeDailyDate = if (game.isDaily) dailyDate else null
        val puzzle = game.puzzle
        if (puzzle != null && (game.status == GameStatus.Playing || game.status == GameStatus.Won)) {
            savedStateHandle[KEY_ACTIVE_IS_DAILY] = game.isDaily
            savedStateHandle[KEY_ACTIVE_DAILY_DATE] = activeDailyDate
            savedStateHandle[KEY_ACTIVE_VARIANT] = puzzle.variant.name
            savedStateHandle[KEY_ACTIVE_DIFFICULTY] = puzzle.difficulty.name
            savedStateHandle[KEY_ACTIVE_SEED] = puzzle.seed
            savedStateHandle[KEY_ACTIVE_WON] = (game.status == GameStatus.Won)
            if (game.status == GameStatus.Won) {
                savedStateHandle[KEY_ACTIVE_ELAPSED] = game.elapsedSeconds
                savedStateHandle[KEY_ACTIVE_MISTAKES] = game.mistakes
                savedStateHandle[KEY_ACTIVE_HINTS] = game.hintsUsed
            }
        } else {
            clearRecoveryState()
        }

        val prefs = _uiState.value.preferences
        _elapsedSeconds.value = game.elapsedSeconds
        _uiState.update {
            it.copy(
                game = game,
                loading = false,
                hintLoading = false,
                errorMessage = null,
                conflicts = computeConflicts(game, prefs.conflictHighlightEnabled),
                showVictorySheet = game.status == GameStatus.Won
            )
        }
        observeBookmarkFor(game)
        startClockLoop()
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

        val prefs = _uiState.value.preferences
        val conflicts = computeConflicts(after, prefs.conflictHighlightEnabled)

        val finalState =
            if (after.status == GameStatus.Won && before.status != GameStatus.Won) {
                after.copy(elapsedSeconds = _elapsedSeconds.value)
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

        // Layered haptic cues matching game outcome semantics.
        when {
            finalState.status == GameStatus.Won && before.status != GameStatus.Won -> {
                stopClockLoop()
                saveDebounceJob?.cancel()
                emitHaptic(PlayUiEvent.HapticCue.Confirm)
                settleVictory(finalState)
            }

            after.mistakes > before.mistakes -> {
                emitHaptic(PlayUiEvent.HapticCue.Reject)
                scheduleSessionSave()
            }

            after.notes != before.notes && after.values == before.values -> {
                emitHaptic(PlayUiEvent.HapticCue.Tick)
                scheduleSessionSave()
            }

            else -> {
                emitHaptic(PlayUiEvent.HapticCue.Click)
                scheduleSessionSave()
            }
        }
    }

    private fun settleVictory(wonState: GameState) {
        val puzzle = wonState.puzzle ?: return
        val winKey = "${puzzle.variant.name}:${puzzle.difficulty.name}:${puzzle.seed}"
        if (recordedWinKey == winKey) return
        recordedWinKey = winKey

        // Keep settled Won metadata in SavedStateHandle so process death on VictoryBottomSheet
        // restores the victory view instead of restarting a fresh game or replaying Daily.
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
        val settledAt = clock.millis()

        // Commit victory transaction on application scope so navigating Back never aborts the write.
        persistenceScope.launch {
            recordsRepository.recordCompletion(
                variant = puzzle.variant,
                difficulty = puzzle.difficulty,
                seconds = wonState.elapsedSeconds,
                seed = puzzle.seed,
                mistakes = wonState.mistakes,
                hintsUsed = wonState.hintsUsed,
                isDaily = wonState.isDaily,
                dateStr = settlementDate,
                nowMillis = settledAt
            )
        }
    }

    /** Coalesces rapid digit/note edits before hitting JSON encoding and Room WAL fsync. */
    private fun scheduleSessionSave() {
        val snapshot = captureSessionSnapshot() ?: return
        saveDebounceJob?.cancel()
        saveDebounceJob =
            persistenceScope.launch {
                delay(350L)
                sessionRepository.saveSession(snapshot)
            }
    }

    private fun flushSessionNow() {
        saveDebounceJob?.cancel()
        saveDebounceJob = null
        val snapshot = captureSessionSnapshot() ?: return

        // Flush an immutable snapshot captured synchronously on the caller thread so teardown or
        // subsequent launches cannot race with `activeDailyDate` or `_uiState`.
        persistenceScope.launch {
            sessionRepository.saveSession(snapshot)
        }
    }

    private fun captureSessionSnapshot(): SavedSession? {
        val cur = _uiState.value.game
        val puzzle = cur.puzzle ?: return null
        if (cur.status != GameStatus.Playing) return null

        return SavedSession(
            puzzle = puzzle,
            values = cur.values,
            notes = cur.notes,
            elapsedSeconds = _elapsedSeconds.value,
            mistakes = cur.mistakes,
            hintsUsed = cur.hintsUsed,
            isDaily = cur.isDaily,
            dailyDate = if (cur.isDaily) activeDailyDate else null,
            savedAt = clock.millis()
        )
    }

    private fun startClockLoop() {
        timerJob?.cancel()
        val state = _uiState.value
        if (state.loading || state.game.status != GameStatus.Playing || state.game.paused) {
            return
        }

        timerJob =
            viewModelScope.launch {
                while (isActive) {
                    delay(1_000L)
                    val cur = _uiState.value
                    if (cur.loading || cur.game.status != GameStatus.Playing || cur.game.paused) {
                        break
                    }
                    _elapsedSeconds.value += 1
                }
            }
    }

    private fun stopClockLoop() {
        timerJob?.cancel()
        timerJob = null
    }

    /** Schedules background pre-generation well after the 300ms Play enter transition completes. */
    private fun schedulePrefetch(
        variant: VariantKind,
        difficulty: Difficulty
    ) {
        prefetchJob?.cancel()
        prefetchJob =
            viewModelScope.launch {
                delay(1_500L)
                engine.prefetch(variant, difficulty)
            }
    }

    private fun observeBookmarkFor(game: GameState) {
        bookmarkObserverJob?.cancel()
        val puzzle = game.puzzle ?: return
        bookmarkObserverJob =
            viewModelScope.launch {
                recordsRepository
                    .observeIsBookmarked(puzzle.variant, puzzle.difficulty, puzzle.seed)
                    .collectLatest { starred ->
                        _uiState.update { it.copy(isBookmarked = starred) }
                    }
            }
    }

    private fun computeConflicts(
        game: GameState,
        enabled: Boolean
    ): Set<Int> {
        val puzzle = game.puzzle
        if (!enabled || puzzle == null) return emptySet()
        return BoardGeometry.findConflictCells(puzzle, game.values)
    }

    private fun emitHaptic(cue: PlayUiEvent.HapticCue) {
        _events.tryEmit(PlayUiEvent.TriggerHaptic(cue))
    }

    override fun onCleared() {
        timerJob?.cancel()
        prefetchJob?.cancel()
        bookmarkObserverJob?.cancel()
        super.onCleared()
    }
}
