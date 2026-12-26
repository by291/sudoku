package dev.ninegrid.sudoku.feature.play

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.os.Build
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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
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
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.ninegrid.sudoku.core.model.BoardOverlaySpec
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.HintFormatter
import dev.ninegrid.sudoku.core.model.HintKind
import dev.ninegrid.sudoku.core.model.PlayLaunchIntent
import dev.ninegrid.sudoku.core.model.Puzzle
import dev.ninegrid.sudoku.core.ui.board.SudokuBoard
import dev.ninegrid.sudoku.core.ui.components.SeedShareHelper
import dev.ninegrid.sudoku.core.ui.haptics.LocalNineGridHaptics
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors
import dev.ninegrid.sudoku.core.ui.theme.MonoTabularStyle
import dev.ninegrid.sudoku.feature.play.components.GameInfoBottomSheet
import dev.ninegrid.sudoku.feature.play.components.HintBar
import dev.ninegrid.sudoku.feature.play.components.PlayActionRow
import dev.ninegrid.sudoku.feature.play.components.PlayNumpad
import dev.ninegrid.sudoku.feature.play.components.PlayTopBar
import dev.ninegrid.sudoku.feature.play.components.VictoryBottomSheet
import dev.ninegrid.sudoku.feature.play.model.GameStatus
import kotlinx.coroutines.flow.StateFlow

/**
 * Full-screen immersive Zen Play destination.
 *
 * Distinguishes true backgrounding from device rotation (`isChangingConfigurations`), isolates
 * non-blocking haptic cues from Snackbar collection, and adapts square board dimensions cleanly
 * across compact portrait phones, short landscape phones, and tablets.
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
    val latestHaptics by rememberUpdatedState(haptics)
    val context = LocalContext.current
    val snackbarHostState = remember { SnackbarHostState() }

    var showInfoSheet by rememberSaveable { mutableStateOf(false) }

    // Collect non-blocking haptic cues independently so Snackbar duration never delays haptics.
    LaunchedEffect(viewModel) {
        viewModel.hapticEvents.collect { cue ->
            when (cue) {
                HapticCue.Tick -> latestHaptics.tick()
                HapticCue.Click -> latestHaptics.click()
                HapticCue.Reject -> latestHaptics.reject()
                HapticCue.Confirm -> latestHaptics.confirm()
            }
        }
    }

    LaunchedEffect(viewModel) {
        viewModel.messages.collect { message ->
            snackbarHostState.showSnackbar(message)
        }
    }

    val activity = remember(context) { context.findActivity() }
    val activityLifecycleOwner = activity as? LifecycleOwner

    // Observe the host Activity lifecycle rather than Navigation 3's scene lifecycle:
    // NavDisplay caps sceneLifecycleOwner at STARTED during enter/exit transitions, which would
    // skip ON_PAUSE when backgrounding during enter animations and fire spurious ON_PAUSE on Back.
    if (activityLifecycleOwner != null) {
        LifecycleEventEffect(
            event = Lifecycle.Event.ON_RESUME,
            lifecycleOwner = activityLifecycleOwner
        ) {
            viewModel.onAppForegrounded()
        }

        LifecycleEventEffect(
            event = Lifecycle.Event.ON_PAUSE,
            lifecycleOwner = activityLifecycleOwner
        ) {
            if (!activity.isChangingConfigurations) {
                viewModel.onAppBackgrounded()
            }
        }
    }

    // Flush once on Predictive Back / exit teardown, skipping configuration-change recreations.
    DisposableEffect(viewModel) {
        onDispose {
            if (activity?.isChangingConfigurations != true) {
                viewModel.onExitPlay()
            }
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

    val copySeedWithFeedback: (Long) -> Unit = { seed ->
        SeedShareHelper.copySeed(context, seed)
        // Android 13+ already shows a system clipboard sheet; show a snackbar on API 26–32 only.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            viewModel.onSeedCopied(seed)
        }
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
                clockContent = {
                    PlayClockText(elapsedSecondsFlow = viewModel.elapsedSeconds)
                },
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
                        // Use side-by-side mode only when the viewport is genuinely landscape-wide
                        // so portrait foldables (~600×760dp) keep spacious vertical controls.
                        val isWide = maxWidth >= 600.dp && maxWidth > maxHeight

                        if (isWide) {
                            // Bound square board strictly inside both viewport height and 48% width
                            // so short landscape phones (~800×360dp) and 600dp windows keep wide keys.
                            val boardSide = minOf(maxHeight, maxWidth * 0.48f, 480.dp)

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
                                    modifier = Modifier.size(boardSide)
                                )
                                Box(
                                    modifier =
                                        Modifier
                                            .weight(1f)
                                            .fillMaxHeight()
                                            .verticalScroll(rememberScrollState()),
                                    contentAlignment = Alignment.Center
                                ) {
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
                                                .padding(vertical = 8.dp)
                                    )
                                }
                            }
                        } else {
                            // Reserve realistic vertical headroom for HintBar + ActionRow + Numpad
                            // factoring fontScale, and enable vertical scroll on compact viewports
                            // so bottom controls are never clipped.
                            val fontScale = LocalDensity.current.fontScale
                            val baseControlsReserve = if (uiState.game.activeHint != null) 272.dp else 224.dp
                            val controlsReserve = baseControlsReserve * fontScale.coerceIn(1f, 1.35f)
                            val boardSide = minOf(maxWidth, 460.dp, (maxHeight - controlsReserve).coerceAtLeast(220.dp))
                            val needsScroll = maxHeight < boardSide + controlsReserve

                            Column(
                                modifier =
                                    Modifier
                                        .fillMaxSize()
                                        .then(
                                            if (needsScroll) {
                                                Modifier.verticalScroll(rememberScrollState())
                                            } else {
                                                Modifier
                                            }
                                        ),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                if (!needsScroll) {
                                    Spacer(modifier = Modifier.weight(0.45f))
                                }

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
                                    enableDragScrub = !needsScroll,
                                    onSelectCell = viewModel::onSelectCell,
                                    onTogglePause = viewModel::onTogglePause,
                                    modifier = Modifier.size(boardSide)
                                )

                                Spacer(modifier = Modifier.height(18.dp))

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
                                            .widthIn(max = 460.dp)
                                            .padding(bottom = 8.dp)
                                )

                                if (!needsScroll) {
                                    Spacer(modifier = Modifier.weight(0.55f))
                                }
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
                copySeedWithFeedback(puzzle.seed)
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
            onCopySeed = { copySeedWithFeedback(puzzle.seed) },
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

/** Leaf clock composable so 1-second ticks recompose strictly this single Text node. */
@Composable
private fun PlayClockText(elapsedSecondsFlow: StateFlow<Int>) {
    val seconds by elapsedSecondsFlow.collectAsStateWithLifecycle()
    val colors = LocalPaperInkColors.current
    Text(
        text = DailySeed.formatClock(seconds),
        style = MonoTabularStyle,
        color = colors.inkPrimary
    )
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
    modifier: Modifier = Modifier,
    enableDragScrub: Boolean = true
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
            selectedCell = if (paused) null else selectedCell,
            highlightedDigit = if (paused) null else lockedDigit,
            conflicts = if (paused) emptySet() else conflicts,
            wrongHintCells = if (paused) emptySet() else wrongHintCells,
            overlay = if (paused) null else hintOverlay,
            obscureDigits = paused,
            enableDragScrub = enableDragScrub,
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
                        .clickable(role = Role.Button, onClick = onTogglePause),
                contentAlignment = Alignment.Center
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(
                        imageVector = Icons.Rounded.PlayArrow,
                        contentDescription = null,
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

/** Unwraps Compose `LocalContext` wrappers safely to locate the hosting [Activity]. */
private tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}
