package dev.ninegrid.sudoku.feature.play

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.ninegrid.sudoku.core.model.BoardOverlaySpec
import dev.ninegrid.sudoku.core.model.HintFormatter
import dev.ninegrid.sudoku.core.model.HintKind
import dev.ninegrid.sudoku.core.model.PlayLaunchIntent
import dev.ninegrid.sudoku.core.model.Puzzle
import dev.ninegrid.sudoku.core.ui.board.SudokuBoard
import dev.ninegrid.sudoku.core.ui.components.SeedShareHelper
import dev.ninegrid.sudoku.core.ui.haptics.LocalNineGridHaptics
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors
import dev.ninegrid.sudoku.feature.play.components.GameInfoBottomSheet
import dev.ninegrid.sudoku.feature.play.components.HintBar
import dev.ninegrid.sudoku.feature.play.components.PlayActionRow
import dev.ninegrid.sudoku.feature.play.components.PlayNumpad
import dev.ninegrid.sudoku.feature.play.components.PlayTopBar
import dev.ninegrid.sudoku.feature.play.components.VictoryBottomSheet
import dev.ninegrid.sudoku.feature.play.model.GameStatus

/**
 * Full-screen immersive Zen Play destination.
 *
 * Automatically pauses the timer and flushes progress to Room when the app moves to background
 * or when navigating back to the Home Hub, while adapting cleanly between portrait phone layout
 * and landscape/tablet side-by-side split layout (`maxWidth >= 600.dp`).
 */
@Composable
fun PlayScreen(
    launchIntent: PlayLaunchIntent,
    onNavigateBack: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: PlayViewModel =
        hiltViewModel<PlayViewModel, PlayViewModel.Factory>(
            creationCallback = { factory -> factory.create(launchIntent) }
        )
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val colors = LocalPaperInkColors.current
    val haptics = LocalNineGridHaptics.current
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val snackbarHostState = remember { SnackbarHostState() }

    var showInfoSheet by remember { mutableStateOf(false) }

    // Collect one-shot haptic cues and transient snackbar messages.
    LaunchedEffect(Unit) {
        viewModel.events.collect { event ->
            when (event) {
                is PlayUiEvent.TriggerHaptic -> {
                    when (event.cue) {
                        PlayUiEvent.HapticCue.Tick -> haptics.tick()
                        PlayUiEvent.HapticCue.Click -> haptics.click()
                        PlayUiEvent.HapticCue.Reject -> haptics.reject()
                        PlayUiEvent.HapticCue.Confirm -> haptics.confirm()
                    }
                }

                is PlayUiEvent.ShowMessage -> {
                    snackbarHostState.showSnackbar(event.message)
                }
            }
        }
    }

    // Auto-pause clock on app backgrounding; stop clock & flush cleanly without flashing pause on exit.
    DisposableEffect(lifecycleOwner) {
        val observer =
            LifecycleEventObserver { _, event ->
                if (event == Lifecycle.Event.ON_PAUSE || event == Lifecycle.Event.ON_STOP) {
                    viewModel.onAppBackgrounded()
                }
            }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            viewModel.onExitPlay()
        }
    }

    val puzzle = uiState.game.puzzle
    val displayedVariant = puzzle?.variant ?: uiState.requestedVariant
    val displayedDifficulty = puzzle?.difficulty ?: uiState.requestedDifficulty
    val hintOverlay =
        remember(uiState.game.activeHint) {
            HintFormatter.buildHintOverlay(uiState.game.activeHint)
        }
    val wrongHintCells =
        remember(uiState.game.activeHint) {
            (uiState.game.activeHint as? HintKind.MistakeFound)?.wrongCells?.toSet().orEmpty()
        }

    Scaffold(
        modifier = modifier,
        containerColor = colors.bgCanvas,
        snackbarHost = { SnackbarHost(snackbarHostState) }
    ) { innerPadding ->
        Column(
            modifier =
                Modifier
                    .fillMaxSize()
                    .padding(innerPadding)
        ) {
            PlayTopBar(
                variant = displayedVariant,
                difficulty = displayedDifficulty,
                isDaily = uiState.game.isDaily,
                elapsedSecondsFlow = viewModel.elapsedSeconds,
                paused = uiState.game.paused,
                isBookmarked = uiState.isBookmarked,
                canInteract = !uiState.loading && puzzle != null,
                onBack = {
                    viewModel.onExitPlay()
                    onNavigateBack()
                },
                onOpenInfoSheet = { showInfoSheet = true },
                onTogglePause = viewModel::onTogglePause,
                onToggleBookmark = viewModel::onToggleBookmark
            )

            when {
                uiState.loading -> {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            CircularProgressIndicator(color = colors.accentPrimary)
                            Text(
                                text = "正在推演唯一解盘面…",
                                style = MaterialTheme.typography.bodyMedium,
                                color = colors.inkSecondary
                            )
                        }
                    }
                }

                uiState.errorMessage != null -> {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                            modifier = Modifier.padding(24.dp)
                        ) {
                            Text(
                                text = uiState.errorMessage ?: "加载失败",
                                style = MaterialTheme.typography.bodyMedium,
                                color = colors.accentCrimson
                            )
                            Button(onClick = viewModel::onRetryLoad) {
                                Text("重新生成")
                            }
                        }
                    }
                }

                puzzle != null -> {
                    BoxWithConstraints(
                        modifier =
                            Modifier
                                .fillMaxSize()
                                .padding(horizontal = 12.dp, vertical = 6.dp)
                    ) {
                        val isWide = maxWidth >= 600.dp

                        if (isWide) {
                            Row(
                                modifier = Modifier.fillMaxSize(),
                                horizontalArrangement = Arrangement.spacedBy(20.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                PlayBoardSection(
                                    puzzle = puzzle,
                                    values = uiState.game.values,
                                    notes = uiState.game.notes,
                                    selectedCell = uiState.game.selectedCell,
                                    lockedDigit = uiState.game.lockedDigit,
                                    conflicts = uiState.conflicts,
                                    wrongHintCells = wrongHintCells,
                                    hintOverlay = hintOverlay,
                                    paused = uiState.game.paused,
                                    onSelectCell = viewModel::onSelectCell,
                                    onTogglePause = viewModel::onTogglePause,
                                    modifier =
                                        Modifier
                                            .weight(1f)
                                            .widthIn(max = 480.dp)
                                )
                                PlayControlsSection(
                                    values = uiState.game.values,
                                    lockedDigit = uiState.game.lockedDigit,
                                    activeHint = uiState.game.activeHint,
                                    paused = uiState.game.paused,
                                    canUndo = uiState.game.history.isNotEmpty(),
                                    canRedo = uiState.game.future.isNotEmpty(),
                                    notesMode = uiState.game.notesMode,
                                    hintLoading = uiState.hintLoading,
                                    digitLockEnabled = uiState.preferences.digitLockEnabled,
                                    canEdit = uiState.game.status == GameStatus.Playing && !uiState.game.paused,
                                    onApplyHint = viewModel::onApplyHint,
                                    onDismissHint = viewModel::onDismissHint,
                                    onUndo = viewModel::onUndo,
                                    onRedo = viewModel::onRedo,
                                    onErase = viewModel::onErase,
                                    onToggleNotes = viewModel::onToggleNotesMode,
                                    onToggleAllNotes = viewModel::onToggleAllNotes,
                                    onRequestHint = viewModel::onRequestHint,
                                    onInputDigit = viewModel::onInputDigit,
                                    onLongPressDigit = viewModel::onLongPressDigit,
                                    modifier =
                                        Modifier
                                            .weight(1f)
                                            .fillMaxHeight()
                                            .padding(vertical = 8.dp)
                                )
                            }
                        } else {
                            // Keep board and controls grouped as one cohesive unit with balanced breathing room
                            Column(
                                modifier = Modifier.fillMaxSize(),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Spacer(modifier = Modifier.weight(0.45f))

                                PlayBoardSection(
                                    puzzle = puzzle,
                                    values = uiState.game.values,
                                    notes = uiState.game.notes,
                                    selectedCell = uiState.game.selectedCell,
                                    lockedDigit = uiState.game.lockedDigit,
                                    conflicts = uiState.conflicts,
                                    wrongHintCells = wrongHintCells,
                                    hintOverlay = hintOverlay,
                                    paused = uiState.game.paused,
                                    onSelectCell = viewModel::onSelectCell,
                                    onTogglePause = viewModel::onTogglePause,
                                    modifier =
                                        Modifier
                                            .fillMaxWidth()
                                            .widthIn(max = 460.dp)
                                )

                                Spacer(modifier = Modifier.height(22.dp))

                                PlayControlsSection(
                                    values = uiState.game.values,
                                    lockedDigit = uiState.game.lockedDigit,
                                    activeHint = uiState.game.activeHint,
                                    paused = uiState.game.paused,
                                    canUndo = uiState.game.history.isNotEmpty(),
                                    canRedo = uiState.game.future.isNotEmpty(),
                                    notesMode = uiState.game.notesMode,
                                    hintLoading = uiState.hintLoading,
                                    digitLockEnabled = uiState.preferences.digitLockEnabled,
                                    canEdit = uiState.game.status == GameStatus.Playing && !uiState.game.paused,
                                    onApplyHint = viewModel::onApplyHint,
                                    onDismissHint = viewModel::onDismissHint,
                                    onUndo = viewModel::onUndo,
                                    onRedo = viewModel::onRedo,
                                    onErase = viewModel::onErase,
                                    onToggleNotes = viewModel::onToggleNotesMode,
                                    onToggleAllNotes = viewModel::onToggleAllNotes,
                                    onRequestHint = viewModel::onRequestHint,
                                    onInputDigit = viewModel::onInputDigit,
                                    onLongPressDigit = viewModel::onLongPressDigit,
                                    modifier =
                                        Modifier
                                            .fillMaxWidth()
                                            .padding(bottom = 8.dp)
                                )

                                Spacer(modifier = Modifier.weight(0.55f))
                            }
                        }
                    }
                }
            }
        }
    }

    if (showInfoSheet && puzzle != null) {
        GameInfoBottomSheet(
            puzzle = puzzle,
            isDaily = uiState.game.isDaily,
            mistakes = uiState.game.mistakes,
            hintsUsed = uiState.game.hintsUsed,
            onCopySeed = {
                SeedShareHelper.copySeed(context, puzzle.seed)
                showInfoSheet = false
            },
            onShareSeed = {
                SeedShareHelper.shareSeed(context, puzzle.variant, puzzle.difficulty, puzzle.seed)
                showInfoSheet = false
            },
            onNewGame = viewModel::onConfirmNewGame,
            onDismiss = { showInfoSheet = false }
        )
    }

    if (uiState.showVictorySheet && puzzle != null) {
        VictoryBottomSheet(
            puzzle = puzzle,
            isDaily = uiState.game.isDaily,
            elapsedSeconds = uiState.game.elapsedSeconds,
            mistakes = uiState.game.mistakes,
            hintsUsed = uiState.game.hintsUsed,
            isBookmarked = uiState.isBookmarked,
            onToggleBookmark = viewModel::onToggleBookmark,
            onCopySeed = { SeedShareHelper.copySeed(context, puzzle.seed) },
            onShareSeed = { SeedShareHelper.shareSeed(context, puzzle.variant, puzzle.difficulty, puzzle.seed) },
            onPlayAnother = viewModel::onConfirmNewGame,
            onBackHome = {
                viewModel.onDismissVictorySheet()
                onNavigateBack()
            },
            onDismiss = viewModel::onDismissVictorySheet
        )
    }
}

/**
 * Isolated board composable taking only board-specific inputs so 1-second timer ticks in
 * [PlayTopBar] skip recomposing [SudokuBoard] completely under Compose Strong Skipping.
 */
@Composable
private fun PlayBoardSection(
    puzzle: Puzzle,
    values: List<Int>,
    notes: List<Int>,
    selectedCell: Int?,
    lockedDigit: Int?,
    conflicts: Set<Int>,
    wrongHintCells: Set<Int>,
    hintOverlay: BoardOverlaySpec?,
    paused: Boolean,
    onSelectCell: (Int) -> Unit,
    onTogglePause: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LocalPaperInkColors.current

    Box(modifier = modifier, contentAlignment = Alignment.Center) {
        SudokuBoard(
            variant = puzzle.variant,
            givens = puzzle.givens,
            values = values,
            notes = notes,
            regions = puzzle.regions,
            cages = puzzle.cages,
            selectedCell = selectedCell,
            highlightedDigit = lockedDigit,
            conflicts = conflicts,
            wrongHintCells = wrongHintCells,
            overlay = hintOverlay,
            obscureDigits = paused,
            onSelectCell = onSelectCell
        )

        if (paused) {
            Box(
                modifier =
                    Modifier
                        .matchParentSize()
                        .clip(RoundedCornerShape(8.dp))
                        .background(colors.bgSurface.copy(alpha = 0.92f))
                        .border(1.dp, colors.borderSubtle, RoundedCornerShape(8.dp))
                        .clickable(onClick = onTogglePause),
                contentAlignment = Alignment.Center
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(
                        imageVector = Icons.Rounded.PlayArrow,
                        contentDescription = "继续对局",
                        tint = colors.accentPrimary,
                        modifier = Modifier.size(44.dp)
                    )
                    Text(
                        text = "已暂停 · 点击继续",
                        style = MaterialTheme.typography.titleMedium,
                        color = colors.inkPrimary
                    )
                }
            }
        }
    }
}

/**
 * Isolated controls composable (HintBar + PlayActionRow + PlayNumpad) so 1-second timer ticks
 * never recompose the action strip or 1–9 numpad.
 */
@Composable
private fun PlayControlsSection(
    values: List<Int>,
    lockedDigit: Int?,
    activeHint: HintKind?,
    paused: Boolean,
    canUndo: Boolean,
    canRedo: Boolean,
    notesMode: Boolean,
    hintLoading: Boolean,
    digitLockEnabled: Boolean,
    canEdit: Boolean,
    onApplyHint: () -> Unit,
    onDismissHint: () -> Unit,
    onUndo: () -> Unit,
    onRedo: () -> Unit,
    onErase: () -> Unit,
    onToggleNotes: () -> Unit,
    onToggleAllNotes: () -> Unit,
    onRequestHint: () -> Unit,
    onInputDigit: (Int) -> Unit,
    onLongPressDigit: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier,
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        HintBar(
            hint = if (paused) null else activeHint,
            onApply = onApplyHint,
            onDismiss = onDismissHint
        )

        PlayActionRow(
            canUndo = canUndo,
            canRedo = canRedo,
            notesMode = notesMode,
            hintLoading = hintLoading,
            hasActiveHint = activeHint != null,
            enabled = canEdit,
            onUndo = onUndo,
            onRedo = onRedo,
            onErase = onErase,
            onToggleNotes = onToggleNotes,
            onToggleAllNotes = onToggleAllNotes,
            onRequestHint = onRequestHint
        )

        PlayNumpad(
            values = values,
            lockedDigit = lockedDigit,
            notesMode = notesMode,
            digitLockEnabled = digitLockEnabled,
            enabled = canEdit,
            onDigitTap = onInputDigit,
            onDigitLongPress = onLongPressDigit
        )
    }
}
