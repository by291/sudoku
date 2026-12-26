package dev.ninegrid.sudoku.feature.play

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import dagger.hilt.android.lifecycle.HiltViewModel
import dev.ninegrid.sudoku.core.data.di.ApplicationScope
import dev.ninegrid.sudoku.core.data.preferences.UserPreferencesDataSource
import dev.ninegrid.sudoku.core.data.repository.RecordsRepository
import dev.ninegrid.sudoku.core.data.repository.SessionRepository
import dev.ninegrid.sudoku.core.engine.EngineResult
import dev.ninegrid.sudoku.core.engine.SudokuEngine
import dev.ninegrid.sudoku.core.model.BoardGeometry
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
import javax.inject.Inject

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
    val showVictorySheet: Boolean = false,
)

/** One-shot UI side-effects emitted by [PlayViewModel] (haptics and user snackbars). */
sealed interface PlayUiEvent {
    enum class HapticCue { Tick, Click, Reject, Confirm }

    data class TriggerHaptic(
        val cue: HapticCue,
    ) : PlayUiEvent

    data class ShowMessage(
        val message: String,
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
@HiltViewModel
class PlayViewModel
    @Inject
    constructor(
        private val engine: SudokuEngine,
        private val sessionRepository: SessionRepository,
        private val recordsRepository: RecordsRepository,
        private val preferencesDataSource: UserPreferencesDataSource,
        @param:ApplicationScope private val persistenceScope: CoroutineScope,
    ) : ViewModel() {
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

        private var hasInitialized = false
        private var requestSeq = 0L
        private var hintSeq = 0L
        private var recordedWinKey: String? = null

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
                            conflicts = computeConflicts(nextGame, prefs.conflictHighlightEnabled),
                        )
                    }
                }
            }
        }

        /**
         * One-time initializer called from [PlayScreen]. Preserves live state across Activity
         * recreation (rotation, theme, or font-scale changes) without wiping or regenerating the board.
         */
        fun initializeIfNeeded(intent: PlayLaunchIntent) {
            if (hasInitialized) return
            launch(intent)
        }

        /** Loads or resumes a game matching [intent]. Safe to invoke again for replaying the same seed. */
        fun launch(intent: PlayLaunchIntent) {
            hasInitialized = true
            lastLaunchIntent = intent
            val seq = ++requestSeq
            hintSeq += 1
            recordedWinKey = null
            stopClockLoop()
            prefetchJob?.cancel()
            engine.cancelPendingGeneration()
            engine.cancelPrefetch()

            _uiState.update {
                it.copy(
                    requestedVariant = intent.variant,
                    requestedDifficulty = intent.difficulty,
                    loading = true,
                    hintLoading = false,
                    errorMessage = null,
                    showVictorySheet = false,
                )
            }

            viewModelScope.launch {
                if (intent.resumeSaved) {
                    val saved =
                        if (intent.isDaily) {
                            sessionRepository.getDailySession(expectedSeed = intent.seed)
                        } else if (intent.seed == null) {
                            sessionRepository.getVariantSession(intent.variant)
                        } else {
                            null
                        }

                    if (saved != null && saved.puzzle.difficulty == intent.difficulty && requestSeq == seq) {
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
                                    isDaily = saved.isDaily,
                                ),
                            )
                        applyLoadedGame(restored)
                        if (!saved.isDaily) {
                            schedulePrefetch(saved.puzzle.variant, saved.puzzle.difficulty)
                        }
                        return@launch
                    }
                }

                // Archive any progressed normal session being overwritten by a brand-new or seeded launch.
                if (!intent.isDaily) {
                    val overwritten = sessionRepository.getVariantSession(intent.variant)
                    if (overwritten != null) {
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
                            isDaily = false,
                        )
                        sessionRepository.clearVariantSession(intent.variant)
                    }
                }

                generateAndLoad(
                    seq = seq,
                    variant = intent.variant,
                    difficulty = intent.difficulty,
                    seed = intent.seed,
                    isDaily = intent.isDaily,
                )
            }
        }

        /** Retries puzzle generation after an error. */
        fun onRetryLoad() {
            val intent =
                lastLaunchIntent ?: PlayLaunchIntent(
                    variant = _uiState.value.requestedVariant,
                    difficulty = _uiState.value.requestedDifficulty,
                )
            launch(intent.copy(resumeSaved = false))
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
                            GameAction.SetPaused(nextPaused),
                        ),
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
                    )
                    if (!game.isDaily) {
                        sessionRepository.clearVariantSession(game.puzzle.variant)
                    }
                }

                launch(
                    PlayLaunchIntent(
                        variant = variant,
                        difficulty = difficulty,
                        seed = null,
                        isDaily = false,
                        resumeSaved = false,
                    ),
                )
            }
        }

        private suspend fun generateAndLoad(
            seq: Long,
            variant: VariantKind,
            difficulty: Difficulty,
            seed: Long?,
            isDaily: Boolean,
        ) {
            when (val result = engine.generatePuzzle(variant, difficulty, seed)) {
                is EngineResult.Success -> {
                    if (requestSeq != seq) return
                    val loaded =
                        GameReducer.reduce(
                            GameState.initial(),
                            GameAction.LoadPuzzle(result.value, isDaily = isDaily),
                        )
                    applyLoadedGame(loaded)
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
                            errorMessage = "题目生成失败：${result.message}",
                        )
                    }
                }

                EngineResult.Cancelled -> {
                    Unit
                }
            }
        }

        private fun applyLoadedGame(game: GameState) {
            val prefs = _uiState.value.preferences
            _elapsedSeconds.value = game.elapsedSeconds
            _uiState.update {
                it.copy(
                    game = game,
                    loading = false,
                    hintLoading = false,
                    errorMessage = null,
                    conflicts = computeConflicts(game, prefs.conflictHighlightEnabled),
                    showVictorySheet = game.status == GameStatus.Won,
                )
            }
            observeBookmarkFor(game)
            startClockLoop()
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
                    showVictorySheet = if (finalState.status == GameStatus.Won) true else it.showVictorySheet,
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
                )
            }
        }

        /** Coalesces rapid digit/note edits before hitting JSON encoding and Room WAL fsync. */
        private fun scheduleSessionSave() {
            saveDebounceJob?.cancel()
            saveDebounceJob =
                persistenceScope.launch {
                    delay(350L)
                    persistCurrentSession()
                }
        }

        private fun flushSessionNow() {
            saveDebounceJob?.cancel()
            saveDebounceJob = null
            val cur = _uiState.value.game
            if (cur.puzzle == null || cur.status != GameStatus.Playing) return

            // Flush on application scope so Back / Predictive Back teardown never cancels Room persistence.
            persistenceScope.launch {
                persistCurrentSession()
            }
        }

        private suspend fun persistCurrentSession() {
            val cur = _uiState.value.game
            val puzzle = cur.puzzle ?: return
            if (cur.status != GameStatus.Playing) return

            sessionRepository.saveSession(
                SavedSession(
                    puzzle = puzzle,
                    values = cur.values,
                    notes = cur.notes,
                    elapsedSeconds = _elapsedSeconds.value,
                    mistakes = cur.mistakes,
                    hintsUsed = cur.hintsUsed,
                    isDaily = cur.isDaily,
                    savedAt = System.currentTimeMillis(),
                ),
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
            difficulty: Difficulty,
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
            enabled: Boolean,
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
