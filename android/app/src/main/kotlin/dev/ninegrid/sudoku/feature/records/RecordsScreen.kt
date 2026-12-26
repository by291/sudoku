package dev.ninegrid.sudoku.feature.records

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.ninegrid.sudoku.core.model.ACADEMY_LESSON_COUNT
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.StatBucket
import dev.ninegrid.sudoku.core.model.VariantMetaCatalog
import dev.ninegrid.sudoku.core.ui.components.BadgeTone
import dev.ninegrid.sudoku.core.ui.components.NineGridBadge
import dev.ninegrid.sudoku.core.ui.components.NineGridCard
import dev.ninegrid.sudoku.core.ui.components.NineGridSubpageScaffold
import dev.ninegrid.sudoku.core.ui.components.VariantArtwork
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors
import dev.ninegrid.sudoku.core.ui.theme.MonoTabularStyle
import dev.ninegrid.sudoku.core.ui.theme.tabularMono

/**
 * Full-screen Personal Records & Mastery Ledger displaying dual mastery rings, solve KPIs,
 * a 28-day Daily Challenge ink-stamp calendar, and the 5×4 Variant Conquest Matrix.
 *
 * Isolates `inspectedDate` inside [DailyFootprintCard] so tapping stamps never recomposes the
 * rings, KPI tiles, or 5×4 matrix, and caches ring [Stroke] geometry in `drawWithCache`.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RecordsScreen(
    onNavigateBack: () -> Unit,
    onOpenAcademy: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: RecordsViewModel = hiltViewModel()
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val colors = LocalPaperInkColors.current
    val scrollBehavior = TopAppBarDefaults.pinnedScrollBehavior()

    NineGridSubpageScaffold(
        title = "我的纪录",
        onBack = onNavigateBack,
        modifier = modifier,
        scrollBehavior = scrollBehavior
    ) { innerPadding ->
        Box(
            modifier =
                Modifier
                    .fillMaxSize()
                    .padding(innerPadding),
            contentAlignment = Alignment.TopCenter
        ) {
            Column(
                modifier =
                    Modifier
                        .fillMaxSize()
                        .widthIn(max = 720.dp)
                        .verticalScroll(rememberScrollState())
                        .padding(top = 6.dp, bottom = 28.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                // Dual Mastery Rings Row (equal height via IntrinsicSize.Max)
                Row(
                    modifier =
                        Modifier
                            .fillMaxWidth()
                            .height(IntrinsicSize.Max)
                            .padding(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    MasteryRingCard(
                        label = "模式征服",
                        current = uiState.conqueredSlots,
                        total = uiState.totalConquestSlots,
                        ringColor = colors.accentPrimary,
                        modifier =
                            Modifier
                                .weight(1f)
                                .fillMaxHeight()
                    )
                    MasteryRingCard(
                        label = "技巧掌握",
                        current = uiState.masteredLessons,
                        total = ACADEMY_LESSON_COUNT,
                        ringColor = colors.accentJade,
                        onClick = onOpenAcademy,
                        modifier =
                            Modifier
                                .weight(1f)
                                .fillMaxHeight()
                    )
                }

                // KPI Metrics Row (equal height and baseline-aligned numeric values)
                Row(
                    modifier =
                        Modifier
                            .fillMaxWidth()
                            .height(IntrinsicSize.Max)
                            .padding(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    MetricTile(
                        label = "累计通关",
                        value = uiState.totalSolved.toString(),
                        badgeText = null,
                        modifier =
                            Modifier
                                .weight(1f)
                                .fillMaxHeight()
                    )
                    MetricTile(
                        label = "最快通关",
                        value = uiState.fastestSeconds?.let { DailySeed.formatClock(it) } ?: "—",
                        badgeText = uiState.fastestVariant?.let { VariantMetaCatalog.meta(it).shortName },
                        modifier =
                            Modifier
                                .weight(1f)
                                .fillMaxHeight()
                    )
                }

                // 28-Day Daily Challenge Stamp Footprint (isolated leaf state)
                DailyFootprintCard(
                    todayDate = uiState.todayDate,
                    last28Days = uiState.last28Days,
                    dailyCompletedSet = uiState.dailyCompletedSet,
                    dailyCompletedInWindow = uiState.dailyCompletedInWindow,
                    modifier = Modifier.padding(horizontal = 16.dp)
                )

                // 5×4 Variant Conquest Matrix (uniform 74.dp slot height across solved & unsolved tiers)
                NineGridCard(
                    modifier = Modifier.padding(horizontal = 16.dp),
                    verticalSpacing = 16.dp
                ) {
                    Text("五变体征服图鉴", style = MaterialTheme.typography.titleMedium, color = colors.inkPrimary)

                    for (meta in VariantMetaCatalog.variants) {
                        val conquered =
                            VariantMetaCatalog.difficulties.count { d ->
                                (uiState.statsByKey[StatBucket.keyOf(meta.kind, d)]?.completedCount ?: 0) > 0
                            }

                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                VariantArtwork(variant = meta.kind, size = 26.dp)
                                Text(
                                    text = meta.name,
                                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                                    color = colors.inkPrimary
                                )
                                Spacer(Modifier.weight(1f))
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    for (d in VariantMetaCatalog.difficulties) {
                                        val done = (uiState.statsByKey[StatBucket.keyOf(meta.kind, d)]?.completedCount ?: 0) > 0
                                        Box(
                                            modifier =
                                                Modifier
                                                    .size(7.dp)
                                                    .clip(CircleShape)
                                                    .background(if (done) colors.accentJade else colors.gridThin)
                                        )
                                    }
                                    Text(
                                        text = "$conquered/${VariantMetaCatalog.difficulties.size}",
                                        style = MonoTabularStyle.copy(fontSize = 11.sp),
                                        color = colors.inkMuted
                                    )
                                }
                            }

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                for (diff in VariantMetaCatalog.difficulties) {
                                    val bucket = uiState.statsByKey[StatBucket.keyOf(meta.kind, diff)]
                                    val done = bucket != null && bucket.completedCount > 0
                                    val bestText = bucket?.bestSeconds?.let { DailySeed.formatClock(it) } ?: "—"
                                    val tileShape = RoundedCornerShape(10.dp)

                                    Column(
                                        modifier =
                                            Modifier
                                                .weight(1f)
                                                .height(74.dp)
                                                .clip(tileShape)
                                                .background(if (done) colors.accentJadeSoft else colors.bgSurfaceAlt)
                                                .border(
                                                    width = 0.75.dp,
                                                    color = if (done) colors.accentJade.copy(alpha = 0.35f) else colors.borderSubtle,
                                                    shape = tileShape
                                                ).padding(horizontal = 4.dp, vertical = 6.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        verticalArrangement = Arrangement.Center
                                    ) {
                                        Text(
                                            text = VariantMetaCatalog.difficultyLabel(diff),
                                            style = MaterialTheme.typography.labelSmall,
                                            color = colors.inkSecondary
                                        )
                                        Spacer(modifier = Modifier.height(3.dp))
                                        Text(
                                            text = bestText,
                                            style =
                                                MonoTabularStyle.copy(
                                                    fontWeight = FontWeight.Bold,
                                                    fontSize = 12.sp
                                                ),
                                            color = if (bucket?.bestSeconds != null) colors.accentJade else colors.inkMuted
                                        )
                                        Spacer(modifier = Modifier.height(2.dp))
                                        Text(
                                            text = if (done) "${bucket.completedCount} 局" else "未通关",
                                            style = MaterialTheme.typography.labelSmall.copy(fontSize = 10.sp),
                                            color = colors.inkMuted
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

/**
 * Isolated 28-day Daily Challenge ink-stamp calendar card.
 *
 * Owns `inspectedDate` locally via `rememberSaveable` so tapping a date stamp recomposes only this
 * card, displays compact month-start markers (`M/1`) on day `01`, and exposes full TalkBack dates.
 */
@Composable
private fun DailyFootprintCard(
    todayDate: String,
    last28Days: List<String>,
    dailyCompletedSet: Set<String>,
    dailyCompletedInWindow: Int,
    modifier: Modifier = Modifier
) {
    val colors = LocalPaperInkColors.current
    var inspectedDate by rememberSaveable { mutableStateOf<String?>(null) }

    NineGridCard(
        modifier = modifier,
        verticalSpacing = 12.dp
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text("每日挑战足迹", style = MaterialTheme.typography.titleMedium, color = colors.inkPrimary)
                Text(
                    text =
                        inspectedDate?.let { d ->
                            val status =
                                when {
                                    d in dailyCompletedSet -> "已完成"
                                    d == todayDate -> "今日待挑战"
                                    else -> "未挑战"
                                }
                            "$d · $status"
                        } ?: "近 28 天 · 点击印章查看日期",
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.inkSecondary
                )
            }
            NineGridBadge(text = "$dailyCompletedInWindow / 28 天", tone = BadgeTone.Gold)
        }

        // 4 rows × 7 columns stamp grid (defensive chunked(7) layout)
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            for (week in last28Days.chunked(7)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    for (dateStr in week) {
                        val isDone = dateStr in dailyCompletedSet
                        val isToday = dateStr == todayDate
                        val isInspected = dateStr == inspectedDate
                        val dayOfMonth = dateStr.takeLast(2)
                        val stampLabel =
                            if (dayOfMonth == "01" && dateStr.length >= 7) {
                                "${dateStr.substring(5, 7).toIntOrNull() ?: 1}/1"
                            } else {
                                dayOfMonth
                            }
                        val statusDesc =
                            when {
                                isDone -> "已完成"
                                isToday -> "今日待挑战"
                                else -> "未挑战"
                            }
                        val cellShape = RoundedCornerShape(7.dp)

                        Box(
                            modifier =
                                Modifier
                                    .weight(1f)
                                    .aspectRatio(1f)
                                    .clip(cellShape)
                                    .background(if (isDone) colors.accentGold else colors.bgSurfaceAlt)
                                    .border(
                                        width = if (isToday || isInspected) 1.5.dp else 0.75.dp,
                                        color =
                                            when {
                                                isInspected -> colors.accentPrimary
                                                isToday -> colors.accentGold
                                                else -> colors.borderSubtle
                                            },
                                        shape = cellShape
                                    ).semantics(mergeDescendants = true) {
                                        contentDescription = "$dateStr，$statusDesc"
                                        selected = isInspected
                                    }.clickable(role = Role.Button) { inspectedDate = dateStr },
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = stampLabel,
                                style = MonoTabularStyle.copy(fontSize = if (dayOfMonth == "01") 9.sp else 11.sp),
                                color = if (isDone) MaterialTheme.colorScheme.onSecondary else colors.inkMuted,
                                maxLines = 1,
                                softWrap = false,
                                modifier = Modifier.clearAndSetSemantics {}
                            )
                        }
                    }
                    repeat(7 - week.size) {
                        Spacer(modifier = Modifier.weight(1f))
                    }
                }
            }
        }
    }
}

@Composable
private fun MasteryRingCard(
    label: String,
    current: Int,
    total: Int,
    ringColor: Color,
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null
) {
    val colors = LocalPaperInkColors.current
    // Defer state read into onDrawBehind so the 500ms ring animation runs purely in Draw phase
    // while `drawWithCache` allocates the ring Stroke only once per density change.
    val ratioState =
        animateFloatAsState(
            targetValue = if (total > 0) (current.toFloat() / total).coerceIn(0f, 1f) else 0f,
            animationSpec = tween(durationMillis = 500),
            label = "masteryRing"
        )

    NineGridCard(
        modifier = modifier,
        onClick = onClick,
        contentPadding = PaddingValues(14.dp)
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Spacer(
                modifier =
                    Modifier
                        .size(48.dp)
                        .drawWithCache {
                            val stroke = Stroke(width = 5.dp.toPx(), cap = StrokeCap.Round)
                            onDrawBehind {
                                drawArc(
                                    color = colors.bgSurfaceAlt,
                                    startAngle = 0f,
                                    sweepAngle = 360f,
                                    useCenter = false,
                                    style = stroke
                                )
                                drawArc(
                                    color = ringColor,
                                    startAngle = -90f,
                                    sweepAngle = 360f * ratioState.value,
                                    useCenter = false,
                                    style = stroke
                                )
                            }
                        }
            )

            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Row(verticalAlignment = Alignment.Bottom) {
                    Text(
                        text = current.toString(),
                        style = MaterialTheme.typography.titleLarge.tabularMono().copy(fontWeight = FontWeight.Bold),
                        color = colors.inkPrimary,
                        modifier = Modifier.alignByBaseline()
                    )
                    Text(
                        text = " / $total",
                        style = MonoTabularStyle.copy(fontSize = 12.sp),
                        color = colors.inkMuted,
                        modifier = Modifier.alignByBaseline()
                    )
                }
                Text(label, style = MaterialTheme.typography.labelMedium, color = colors.inkSecondary)
            }
        }
    }
}

@Composable
private fun MetricTile(
    label: String,
    value: String,
    badgeText: String?,
    modifier: Modifier = Modifier
) {
    val colors = LocalPaperInkColors.current

    NineGridCard(
        modifier = modifier,
        contentPadding = PaddingValues(14.dp),
        verticalSpacing = 8.dp
    ) {
        // Reserve uniform header height whether or not a variant badge is displayed.
        Row(
            modifier =
                Modifier
                    .fillMaxWidth()
                    .heightIn(min = 22.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(label, style = MaterialTheme.typography.labelMedium, color = colors.inkSecondary)
            if (badgeText != null) {
                NineGridBadge(text = badgeText, tone = BadgeTone.Gold)
            }
        }
        Text(
            text = value,
            style = MaterialTheme.typography.headlineSmall.tabularMono().copy(fontWeight = FontWeight.Bold),
            color = colors.inkPrimary
        )
    }
}
