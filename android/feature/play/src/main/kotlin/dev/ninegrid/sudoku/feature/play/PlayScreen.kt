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
import dev.ninegrid.sudoku.core.model.HintFormatter
import dev.ninegrid.sudoku.core.model.HintKind
import dev.ninegrid.sudoku.core.model.PlayLaunchIntent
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
    viewModel: PlayViewModel = hiltViewModel(),
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val colors = LocalPaperInkColors.current
    val haptics = LocalNineGridHaptics.current
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val snackbarHostState = remember { SnackbarHostState() }

    var showInfoSheet by remember { mutableStateOf(false) }

    LaunchedEffect(launchIntent) {
        viewModel.initializeIfNeeded(launchIntent)
    }

    // Collect one-shot haptic cues and transient snackbar messages.
    LaunchedEffect(Unit) {
        viewModel.events.collect { event ->
            when (event) {
                is PlayUiEvent.TriggerHaptic -> when (event.cue) {
                    PlayUiEvent.HapticCue.Tick -> haptics.tick()
                    PlayUiEvent.HapticCue.Click -> haptics.click()
                    PlayUiEvent.HapticCue.Reject -> haptics.reject()
                    PlayUiEvent.HapticCue.Confirm -> haptics.confirm()
                }

                is PlayUiEvent.ShowMessage -> snackbarHostState.showSnackbar(event.message)
            }
        }
    }

    // Auto-pause clock on app backgrounding; stop clock & flush cleanly without flashing pause on exit.
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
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
    val hintOverlay = remember(uiState.game.activeHint) {
        HintFormatter.buildHintOverlay(uiState.game.activeHint)
    }
    val wrongHintCells = remember(uiState.game.activeHint) {
        (uiState.game.activeHint as? HintKind.MistakeFound)?.wrongCells?.toSet().orEmpty()
    }

    Scaffold(
        containerColor = colors.bgCanvas,
        snackbarHost = { SnackbarHost(snackbarHostState) },
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
        ) {
            PlayTopBar(
                variant = displayedVariant,
                difficulty = displayedDifficulty,
                isDaily = uiState.game.isDaily,
                elapsedSeconds = uiState.game.elapsedSeconds,
                paused = uiState.game.paused,
                isBookmarked = uiState.isBookmarked,
                canInteract = !uiState.loading && puzzle != null,
                onBack = {
                    viewModel.onExitPlay()
                    onNavigateBack()
                },
                onOpenInfoSheet = { showInfoSheet = true },
                onTogglePause = viewModel::onTogglePause,
                onToggleBookmark = viewModel::onToggleBookmark,
            )

            when {
                uiState.loading -> {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                        ) {
                            CircularProgressIndicator(color = colors.accentPrimary)
                            Text(
                                text = "正在推演唯一解盘面…",
                                style = MaterialTheme.typography.bodyMedium,
                                color = colors.inkSecondary,
                            )
                        }
                    }
                }

                uiState.errorMessage != null -> {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                            modifier = Modifier.padding(24.dp),
                        ) {
                            Text(
                                text = uiState.errorMessage ?: "加载失败",
                                style = MaterialTheme.typography.bodyMedium,
                                color = colors.accentCrimson,
                            )
                            Button(onClick = viewModel::onRetryLoad) {
                                Text("重新生成")
                            }
                        }
                    }
                }

                puzzle != null -> {
                    val boardBlock: @Composable (Modifier) -> Unit = { mod ->
                        Box(modifier = mod, contentAlignment = Alignment.Center) {
                            SudokuBoard(
                                variant = puzzle.variant,
                                givens = puzzle.givens,
                                values = uiState.game.values,
                                notes = uiState.game.notes,
                                regions = puzzle.regions,
                                cages = puzzle.cages,
                                selectedCell = uiState.game.selectedCell,
                                highlightedDigit = uiState.game.lockedDigit,
                                conflicts = uiState.conflicts,
                                wrongHintCells = wrongHintCells,
                                overlay = hintOverlay,
                                obscureDigits = uiState.game.paused,
                                onSelectCell = viewModel::onSelectCell,
                            )

                            if (uiState.game.paused) {
                                Box(
                                    modifier = Modifier
                                        .matchParentSize()
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(colors.bgSurface.copy(alpha = 0.92f))
                                        .border(1.dp, colors.borderSubtle, RoundedCornerShape(8.dp))
                                        .clickable(onClick = viewModel::onTogglePause),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Column(
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        verticalArrangement = Arrangement.spacedBy(8.dp),
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.PlayArrow,
                                            contentDescription = "继续对局",
                                            tint = colors.accentPrimary,
                                            modifier = Modifier.size(44.dp),
                                        )
                                        Text(
                                            text = "已暂停 · 点击继续",
                                            style = MaterialTheme.typography.titleMedium,
                                            color = colors.inkPrimary,
                                        )
                                    }
                                }
                            }
                        }
                    }

                    val controlsBlock: @Composable (Modifier) -> Unit = { mod ->
                        Column(
                            modifier = mod,
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            HintBar(
                                hint = if (uiState.game.paused) null else uiState.game.activeHint,
                                onApply = viewModel::onApplyHint,
                                onDismiss = viewModel::onDismissHint,
                            )

                            PlayActionRow(
                                canUndo = uiState.game.history.isNotEmpty(),
                                canRedo = uiState.game.future.isNotEmpty(),
                                notesMode = uiState.game.notesMode,
                                hintLoading = uiState.hintLoading,
                                hasActiveHint = uiState.game.activeHint != null,
                                enabled = uiState.game.status == GameStatus.Playing && !uiState.game.paused,
                                onUndo = viewModel::onUndo,
                                onRedo = viewModel::onRedo,
                                onErase = viewModel::onErase,
                                onToggleNotes = viewModel::onToggleNotesMode,
                                onToggleAllNotes = viewModel::onToggleAllNotes,
                                onRequestHint = viewModel::onRequestHint,
                            )

                            PlayNumpad(
                                values = uiState.game.values,
                                lockedDigit = uiState.game.lockedDigit,
                                notesMode = uiState.game.notesMode,
                                digitLockEnabled = uiState.preferences.digitLockEnabled,
                                enabled = uiState.game.status == GameStatus.Playing && !uiState.game.paused,
                                onDigitTap = viewModel::onInputDigit,
                                onDigitLongPress = viewModel::onLongPressDigit,
                            )
                        }
                    }

                    BoxWithConstraints(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(horizontal = 12.dp, vertical = 6.dp),
                    ) {
                        val isWide = maxWidth >= 600.dp

                        if (isWide) {
                            Row(
                                modifier = Modifier.fillMaxSize(),
                                horizontalArrangement = Arrangement.spacedBy(20.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                boardBlock(
                                    Modifier
                                        .weight(1f)
                                        .widthIn(max = 480.dp),
                                )
                                controlsBlock(
                                    Modifier
                                        .weight(1f)
                                        .fillMaxHeight()
                                        .padding(vertical = 8.dp),
                                )
                            }
                        } else {
                            // Keep board and controls grouped as one cohesive unit with balanced breathing room
                            Column(
                                modifier = Modifier.fillMaxSize(),
                                horizontalAlignment = Alignment.CenterHorizontally,
                            ) {
                                Spacer(modifier = Modifier.weight(0.45f))

                                boardBlock(
                                    Modifier
                                        .fillMaxWidth()
                                        .widthIn(max = 460.dp),
                                )

                                Spacer(modifier = Modifier.height(22.dp))

                                controlsBlock(
                                    Modifier
                                        .fillMaxWidth()
                                        .padding(bottom = 8.dp),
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
            onDismiss = { showInfoSheet = false },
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
            onDismiss = viewModel::onDismissVictorySheet,
        )
    }
}
