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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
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
import dev.ninegrid.sudoku.core.ui.components.NineGridCard
import dev.ninegrid.sudoku.core.ui.components.NineGridEmptyState
import dev.ninegrid.sudoku.core.ui.components.NineGridSubpageScaffold
import dev.ninegrid.sudoku.core.ui.haptics.LocalNineGridHaptics
import dev.ninegrid.sudoku.core.ui.icons.NineGridIcons
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors

/**
 * Interactive Lesson Detail screen combining step-by-step visual walkthroughs and mobile-ergonomic
 * practice drills (tapping a cell opens a large candidate/digit bar below the board to prevent
 * fat-finger mistakes on 3×3 candidate sub-grids).
 *
 * Always renders inside [NineGridSubpageScaffold] so back navigation stays reachable across
 * loading, error, and empty states, and keys its Assisted [LessonDetailViewModel] by [lessonId].
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LessonDetailScreen(
    lessonId: String,
    onNavigateBack: () -> Unit,
    onOpenNextLesson: (String) -> Unit,
    modifier: Modifier = Modifier,
    viewModel: LessonDetailViewModel =
        hiltViewModel<LessonDetailViewModel, LessonDetailViewModel.Factory>(
            key = lessonId,
            creationCallback = { factory -> factory.create(lessonId) }
        )
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val colors = LocalPaperInkColors.current
    val haptics = LocalNineGridHaptics.current
    val scrollBehavior = TopAppBarDefaults.pinnedScrollBehavior()
    var showLessonNotes by rememberSaveable(lessonId) { mutableStateOf(false) }

    val lesson = uiState.lesson

    NineGridSubpageScaffold(
        title = lesson?.name ?: "技巧课程",
        subtitle = lesson?.englishName,
        backContentDescription = "返回学院目录",
        onBack = onNavigateBack,
        modifier = modifier,
        scrollBehavior = scrollBehavior,
        actions = {
            if (lesson != null && lesson.variant != VariantKind.Classic) {
                NineGridBadge(
                    text = VariantMetaCatalog.meta(lesson.variant).shortName,
                    tone = BadgeTone.Violet,
                    modifier = Modifier.padding(end = if (uiState.isMastered) 6.dp else 12.dp)
                )
            }
            if (uiState.isMastered) {
                Icon(
                    imageVector = Icons.Rounded.CheckCircle,
                    contentDescription = "已掌握",
                    tint = colors.accentJade,
                    modifier =
                        Modifier
                            .padding(end = 12.dp)
                            .size(20.dp)
                )
            }
        }
    ) { innerPadding ->
        Box(
            modifier =
                Modifier
                    .fillMaxSize()
                    .padding(innerPadding),
            contentAlignment = Alignment.TopCenter
        ) {
            when {
                uiState.loading -> {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = colors.accentPrimary)
                    }
                }

                uiState.errorMessage != null || lesson == null -> {
                    val isMissing = uiState.errorMessage == "未找到对应的技巧课程" || uiState.errorMessage == null
                    NineGridEmptyState(
                        icon = painterResource(NineGridIcons.ErrorOutline),
                        title = "无法打开本节课程",
                        subtitle = uiState.errorMessage ?: "未找到对应的技巧课程，请返回目录选择其他课程。",
                        actionLabel = if (isMissing) "返回目录" else "重新加载",
                        onAction = if (isMissing) onNavigateBack else viewModel::retry,
                        modifier =
                            Modifier
                                .widthIn(max = 480.dp)
                                .padding(20.dp)
                    )
                }

                else -> {
                    val isDemo = uiState.mode == LessonViewMode.Demo
                    val activeRegions = if (isDemo) lesson.demoRegions else lesson.drill.regions
                    val activeCages = if (isDemo) lesson.demoCages else lesson.drill.cages

                    Column(
                        modifier =
                            Modifier
                                .fillMaxSize()
                                .widthIn(max = 720.dp)
                                .verticalScroll(rememberScrollState())
                                .padding(top = 4.dp, bottom = 24.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        // Demo / Drill mode switcher
                        SingleChoiceSegmentedButtonRow(
                            modifier =
                                Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 16.dp)
                        ) {
                            SegmentedButton(
                                shape = SegmentedButtonDefaults.itemShape(0, 2),
                                selected = isDemo,
                                onClick = { viewModel.setMode(LessonViewMode.Demo) }
                            ) {
                                Text("演示讲解")
                            }
                            SegmentedButton(
                                shape = SegmentedButtonDefaults.itemShape(1, 2),
                                selected = !isDemo,
                                onClick = { viewModel.setMode(LessonViewMode.Drill) }
                            ) {
                                Text("互动实战")
                            }
                        }

                        // Always-visible 9×9 Board: Demo disables selection/keyboard focus while keeping candidate notes visible.
                        SudokuBoard(
                            variant = lesson.variant,
                            givens = uiState.board.givens,
                            values = uiState.board.values,
                            notes = uiState.board.notes,
                            regions = activeRegions,
                            cages = activeCages,
                            selectedCell = if (isDemo) null else uiState.selectedDrillCell,
                            overlay = uiState.board.overlay,
                            readOnly = false,
                            enableDragScrub = false,
                            enableKeyboardNav = !isDemo,
                            decorativeDescription = if (isDemo) "${lesson.name} 演示棋盘" else null,
                            onSelectCell = { cell ->
                                if (!isDemo) {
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

                        // Display strong/weak link legend whenever the active step renders inference arrows.
                        if (uiState.board.overlay.links.isNotEmpty()) {
                            ChainLinkLegend(
                                modifier =
                                    Modifier
                                        .padding(horizontal = 16.dp)
                                        .align(Alignment.CenterHorizontally)
                            )
                        }

                        // Mode-specific interactive panel below the board
                        if (isDemo) {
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
        }
    }
}

/** Compact visual key explaining strong (solid blue) vs. weak (dashed violet) inference chain arrows. */
@Composable
private fun ChainLinkLegend(modifier: Modifier = Modifier) {
    val colors = LocalPaperInkColors.current

    Row(
        modifier = modifier,
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        ChainLegendItem(label = "强链（必含其一）", color = colors.accentPrimary, dashed = false)
        ChainLegendItem(label = "弱链（不可同真）", color = colors.accentViolet, dashed = true)
    }
}

@Composable
private fun ChainLegendItem(
    label: String,
    color: Color,
    dashed: Boolean
) {
    val colors = LocalPaperInkColors.current

    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Spacer(
            modifier =
                Modifier
                    .width(22.dp)
                    .height(6.dp)
                    .drawWithCache {
                        val strokePx = 2.dp.toPx()
                        val effect =
                            if (dashed) {
                                PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 3.dp.toPx()))
                            } else {
                                null
                            }
                        onDrawBehind {
                            val y = size.height / 2f
                            drawLine(
                                color = color,
                                start = Offset(0f, y),
                                end = Offset(size.width, y),
                                strokeWidth = strokePx,
                                cap = StrokeCap.Round,
                                pathEffect = effect
                            )
                        }
                    }
        )
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = colors.inkSecondary
        )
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

    Column(
        modifier =
            Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        // Current step explanation card
        NineGridCard(
            shape = MaterialTheme.shapes.medium,
            contentPadding = PaddingValues(14.dp),
            verticalSpacing = 6.dp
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
        NineGridCard(
            onClick = onToggleNotes,
            containerColor = colors.bgSurfaceAlt,
            shape = MaterialTheme.shapes.medium,
            contentPadding = PaddingValues(12.dp),
            verticalSpacing = 6.dp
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
                    contentDescription = if (showLessonNotes) "收起原理" else "展开原理",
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

    Column(
        modifier =
            Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        if (uiState.drillSolved) {
            NineGridCard(
                containerColor = colors.accentJadeSoft,
                borderColor = colors.accentJade.copy(alpha = 0.45f),
                shape = MaterialTheme.shapes.medium,
                contentPadding = PaddingValues(14.dp),
                verticalSpacing = 8.dp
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
        NineGridCard(
            shape = MaterialTheme.shapes.medium,
            contentPadding = PaddingValues(14.dp),
            verticalSpacing = 6.dp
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
                                    .height(48.dp)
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
                                    .clickable(role = Role.Button) { onSubmitAction(selected, d) },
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
