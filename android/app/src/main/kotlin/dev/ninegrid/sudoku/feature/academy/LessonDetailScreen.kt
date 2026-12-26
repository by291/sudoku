package dev.ninegrid.sudoku.feature.academy

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.ninegrid.sudoku.core.model.DrillMode
import dev.ninegrid.sudoku.core.model.TechniqueLesson
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.model.VariantMetaCatalog
import dev.ninegrid.sudoku.core.ui.board.SudokuBoard
import dev.ninegrid.sudoku.core.ui.components.BadgeTone
import dev.ninegrid.sudoku.core.ui.components.NineGridBadge
import dev.ninegrid.sudoku.core.ui.haptics.LocalNineGridHaptics
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors

/**
 * Interactive Lesson Detail screen combining step-by-step visual walkthroughs and mobile-ergonomic
 * practice drills (tapping a cell opens a large candidate/digit bar below the board to prevent
 * fat-finger mistakes on 3×3 candidate sub-grids).
 */
@Composable
fun LessonDetailScreen(
    lessonId: String,
    onNavigateBack: () -> Unit,
    onOpenNextLesson: (String) -> Unit,
    modifier: Modifier = Modifier,
    viewModel: LessonDetailViewModel =
        hiltViewModel<LessonDetailViewModel, LessonDetailViewModel.Factory>(
            creationCallback = { factory -> factory.create(lessonId) }
        )
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val colors = LocalPaperInkColors.current
    val haptics = LocalNineGridHaptics.current
    var showLessonNotes by remember(lessonId) { mutableStateOf(false) }

    Box(
        modifier =
            modifier
                .fillMaxSize()
                .background(colors.bgCanvas)
                .safeDrawingPadding(),
        contentAlignment = Alignment.TopCenter
    ) {
        val lesson = uiState.lesson
        if (uiState.loading || lesson == null) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = colors.accentPrimary)
            }
            return@Box
        }

        Column(
            modifier =
                Modifier
                    .fillMaxSize()
                    .widthIn(max = 720.dp)
                    .verticalScroll(rememberScrollState())
                    .padding(bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            // Top bar
            Row(
                modifier =
                    Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 6.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                IconButton(onClick = onNavigateBack) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                        contentDescription = "返回学院目录",
                        tint = colors.inkPrimary
                    )
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = lesson.name,
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                        color = colors.inkPrimary,
                        maxLines = 1
                    )
                    Text(
                        text = lesson.englishName,
                        style = MaterialTheme.typography.labelSmall,
                        color = colors.inkMuted,
                        maxLines = 1
                    )
                }
                if (lesson.variant != VariantKind.Classic) {
                    NineGridBadge(
                        text = VariantMetaCatalog.meta(lesson.variant).shortName,
                        tone = BadgeTone.Violet
                    )
                }
                if (uiState.isMastered) {
                    Icon(
                        imageVector = Icons.Rounded.CheckCircle,
                        contentDescription = "已掌握",
                        tint = colors.accentJade,
                        modifier =
                            Modifier
                                .padding(end = 10.dp)
                                .size(20.dp)
                    )
                }
            }

            // Demo / Drill mode switcher
            SingleChoiceSegmentedButtonRow(
                modifier =
                    Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp)
            ) {
                SegmentedButton(
                    shape = SegmentedButtonDefaults.itemShape(0, 2),
                    selected = uiState.mode == LessonViewMode.Demo,
                    onClick = { viewModel.setMode(LessonViewMode.Demo) }
                ) {
                    Text("演示讲解")
                }
                SegmentedButton(
                    shape = SegmentedButtonDefaults.itemShape(1, 2),
                    selected = uiState.mode == LessonViewMode.Drill,
                    onClick = { viewModel.setMode(LessonViewMode.Drill) }
                ) {
                    Text("互动实战")
                }
            }

            // Always-visible 9×9 Board
            val activeRegions = if (uiState.mode == LessonViewMode.Demo) lesson.demoRegions else lesson.drill.regions
            val activeCages = if (uiState.mode == LessonViewMode.Demo) lesson.demoCages else lesson.drill.cages

            SudokuBoard(
                variant = lesson.variant,
                givens = uiState.board.givens,
                values = uiState.board.values,
                notes = uiState.board.notes,
                regions = activeRegions,
                cages = activeCages,
                selectedCell = if (uiState.mode == LessonViewMode.Drill) uiState.selectedDrillCell else null,
                overlay = uiState.board.overlay,
                readOnly = false,
                enableDragScrub = false,
                onSelectCell = { cell ->
                    if (uiState.mode == LessonViewMode.Drill) {
                        haptics.tick()
                        viewModel.onSelectDrillCell(cell)
                    }
                },
                modifier =
                    Modifier
                        .padding(horizontal = 14.dp)
                        .widthIn(max = 460.dp)
                        .align(Alignment.CenterHorizontally)
            )

            // Mode-specific interactive panel below the board
            if (uiState.mode == LessonViewMode.Demo) {
                DemoPanel(
                    lesson = lesson,
                    stepIndex = uiState.stepIndex,
                    showLessonNotes = showLessonNotes,
                    onToggleNotes = { showLessonNotes = !showLessonNotes },
                    onPrev = {
                        haptics.tick()
                        viewModel.prevStep()
                    },
                    onNext = {
                        haptics.tick()
                        viewModel.nextStep()
                    },
                    onReset = {
                        haptics.tick()
                        viewModel.resetCurrentMode()
                    },
                    onStartDrill = { viewModel.setMode(LessonViewMode.Drill) }
                )
            } else {
                DrillPanel(
                    uiState = uiState,
                    lesson = lesson,
                    onSubmitAction = { cell, digit ->
                        val ok = viewModel.submitDrillAction(cell, digit)
                        if (ok) haptics.confirm() else haptics.reject()
                    },
                    onReset = viewModel::resetCurrentMode,
                    onNextLesson = { uiState.nextLessonId?.let(onOpenNextLesson) }
                )
            }
        }
    }
}

@Composable
private fun DemoPanel(
    lesson: TechniqueLesson,
    stepIndex: Int,
    showLessonNotes: Boolean,
    onToggleNotes: () -> Unit,
    onPrev: () -> Unit,
    onNext: () -> Unit,
    onReset: () -> Unit,
    onStartDrill: () -> Unit
) {
    val colors = LocalPaperInkColors.current
    val step = lesson.steps[stepIndex.coerceIn(0, lesson.steps.lastIndex)]
    val isLast = stepIndex == lesson.steps.lastIndex
    val shape = RoundedCornerShape(14.dp)

    Column(
        modifier =
            Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        // Current step explanation card
        Column(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .clip(shape)
                    .background(colors.bgSurface)
                    .border(1.dp, colors.borderSubtle, shape)
                    .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = step.title,
                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                    color = colors.inkPrimary
                )
                NineGridBadge(
                    text = "${stepIndex + 1} / ${lesson.steps.size}",
                    tone = BadgeTone.Primary
                )
            }

            Text(
                text = step.explanation,
                style = MaterialTheme.typography.bodySmall,
                color = colors.inkSecondary
            )
        }

        // Stepper controls
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            OutlinedButton(
                onClick = onPrev,
                enabled = stepIndex > 0,
                modifier = Modifier.weight(1f)
            ) {
                Text("上一步")
            }

            IconButton(onClick = onReset) {
                Icon(Icons.Rounded.Refresh, contentDescription = "重置演示", tint = colors.inkSecondary)
            }

            if (isLast) {
                Button(
                    onClick = onStartDrill,
                    modifier = Modifier.weight(1.2f)
                ) {
                    Text("去实战演练")
                }
            } else {
                Button(
                    onClick = onNext,
                    modifier = Modifier.weight(1f)
                ) {
                    Text("下一步")
                }
            }
        }

        // Collapsible Core Idea / When To Use / Mnemonic reference card
        Column(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .clip(shape)
                    .background(colors.bgSurfaceAlt)
                    .clickable(onClick = onToggleNotes)
                    .padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = "口诀与核心原理",
                    style = MaterialTheme.typography.labelLarge,
                    color = colors.inkPrimary
                )
                Icon(
                    imageVector = if (showLessonNotes) Icons.Rounded.KeyboardArrowUp else Icons.Rounded.KeyboardArrowDown,
                    contentDescription = null,
                    tint = colors.inkMuted
                )
            }

            Text(
                text = "「${lesson.mnemonic}」",
                style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
                color = colors.accentPrimary
            )

            AnimatedVisibility(visible = showLessonNotes) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text("核心思路：${lesson.coreIdea}", style = MaterialTheme.typography.bodySmall, color = colors.inkSecondary)
                    Text("使用时机：${lesson.whenToUse}", style = MaterialTheme.typography.bodySmall, color = colors.inkSecondary)
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DrillPanel(
    uiState: LessonDetailUiState,
    lesson: TechniqueLesson,
    onSubmitAction: (cell: Int, digit: Int) -> Unit,
    onReset: () -> Unit,
    onNextLesson: () -> Unit
) {
    val colors = LocalPaperInkColors.current
    val drill = lesson.drill
    val shape = RoundedCornerShape(14.dp)

    Column(
        modifier =
            Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        if (uiState.drillSolved) {
            Column(
                modifier =
                    Modifier
                        .fillMaxWidth()
                        .clip(shape)
                        .background(colors.accentJadeSoft)
                        .border(1.dp, colors.accentJade.copy(alpha = 0.45f), shape)
                        .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(Icons.Rounded.CheckCircle, contentDescription = null, tint = colors.accentJade)
                    Text(
                        text = "实战通关 · 已掌握本课技巧！",
                        style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                        color = colors.accentJade
                    )
                }

                Text(
                    text = drill.successExplanation,
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.inkPrimary
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = onReset, modifier = Modifier.weight(1f)) {
                        Text("再练一次")
                    }
                    if (uiState.nextLessonId != null) {
                        Button(onClick = onNextLesson, modifier = Modifier.weight(1.2f)) {
                            Text("下一课")
                            Spacer(Modifier.size(4.dp))
                            Icon(Icons.AutoMirrored.Rounded.ArrowForward, contentDescription = null, modifier = Modifier.size(16.dp))
                        }
                    }
                }
            }
            return
        }

        // Prompt banner
        Column(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .clip(shape)
                    .background(colors.bgSurface)
                    .border(1.dp, colors.borderSubtle, shape)
                    .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            NineGridBadge(
                text = if (drill.mode == DrillMode.Eliminate) "实战任务 · 精准删数" else "实战任务 · 推演落子",
                tone = BadgeTone.Gold
            )
            Text(text = drill.prompt, style = MaterialTheme.typography.bodySmall, color = colors.inkPrimary)

            uiState.drillFeedbackError?.let { err ->
                Text(text = err, style = MaterialTheme.typography.bodySmall, color = colors.accentCrimson)
            }
        }

        // Mobile-ergonomic candidate/digit picker for the selected drill cell
        val selected = uiState.selectedDrillCell
        if (selected == null) {
            Text(
                text = "先点击上方棋盘中的目标空格，再在下方选择${if (drill.mode == DrillMode.Eliminate) "要划掉的候选数" else "要填入的数字"}。",
                style = MaterialTheme.typography.bodySmall,
                color = colors.inkSecondary,
                modifier = Modifier.padding(horizontal = 4.dp)
            )
        } else {
            val isGiven = uiState.board.givens[selected] != 0
            if (isGiven) {
                Text(
                    text = "第 ${selected / 9 + 1} 行第 ${selected % 9 + 1} 列是已知数，请选择空白格。",
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.inkMuted
                )
            } else if (drill.mode == DrillMode.Eliminate) {
                val mask = uiState.board.notes[selected]
                val candidates = (1..9).filter { d -> (mask and (1 shl (d - 1))) != 0 }

                Text(
                    text = "选择要从第 ${selected / 9 + 1} 行第 ${selected % 9 + 1} 列划掉的候选数：",
                    style = MaterialTheme.typography.labelMedium,
                    color = colors.inkSecondary
                )

                FlowRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    for (d in candidates) {
                        FilledTonalButton(
                            onClick = { onSubmitAction(selected, d) },
                            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                            modifier =
                                Modifier
                                    .widthIn(min = 68.dp)
                                    .height(46.dp)
                        ) {
                            Text(text = "删 $d", fontSize = 15.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            } else {
                Text(
                    text = "选择要填入第 ${selected / 9 + 1} 行第 ${selected % 9 + 1} 列的数字：",
                    style = MaterialTheme.typography.labelMedium,
                    color = colors.inkSecondary
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    for (d in 1..9) {
                        Box(
                            modifier =
                                Modifier
                                    .weight(1f)
                                    .height(48.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(colors.bgSurface)
                                    .border(1.dp, colors.borderSubtle, RoundedCornerShape(10.dp))
                                    .clickable { onSubmitAction(selected, d) },
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = d.toString(),
                                fontSize = 18.sp,
                                fontWeight = FontWeight.Bold,
                                color = colors.inkUser
                            )
                        }
                    }
                }
            }
        }
    }
}
