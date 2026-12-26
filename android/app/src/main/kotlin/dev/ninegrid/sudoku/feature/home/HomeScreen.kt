package dev.ninegrid.sudoku.feature.home

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.ninegrid.sudoku.core.model.ACADEMY_LESSON_COUNT
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.PlayLaunchIntent
import dev.ninegrid.sudoku.core.model.SavedSessionSummary
import dev.ninegrid.sudoku.core.model.SeedCodec
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.model.VariantMetaCatalog
import dev.ninegrid.sudoku.core.ui.board.SudokuBoard
import dev.ninegrid.sudoku.core.ui.components.NineGridPrimaryButton
import dev.ninegrid.sudoku.core.ui.components.NineGridSecondaryButton
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors
import dev.ninegrid.sudoku.core.ui.theme.MonoTabularStyle
import dev.ninegrid.sudoku.feature.home.components.LaunchConfigBottomSheet
import dev.ninegrid.sudoku.feature.home.components.PreferencesBottomSheet

/** Cells styled in user-ink blue on the decorative title board, matching Web `HERO_USER_CELLS`. */
private val HERO_USER_CELLS = setOf(2, 11, 40, 56)

/** Given mask for the decorative hero board so `HERO_USER_CELLS` render in user-ink blue. */
private val HERO_GIVENS =
    VariantMetaCatalog.SAMPLE_CLASSIC_BOARD.mapIndexed { idx, value ->
        if (idx in HERO_USER_CELLS) 0 else value
    }

/**
 * Editorial Paper & Ink Game Front Door (matching Web `HomeView` serenity & visual hierarchy).
 *
 * Intentionally avoids dashboard cards, dense carousels, and bottom navigation bars in favor of:
 * 1. Subtle radial-masked paper desk grid with a single quiet corner settings button;
 * 2. `NineGrid  九格` baseline wordmark + tactile `-4.5°` tilted decorative 9×9 [SudokuBoard];
 * 3. Single ink-black primary CTA (`开始游戏`, or `继续游戏` + subtle `新游戏` when a session exists);
 * 4. Four minimal hairline-divided menu rows (`今日挑战`, `技巧学院`, `对局档案`, `我的纪录`).
 */
@Composable
fun HomeScreen(
    onLaunchPlay: (PlayLaunchIntent) -> Unit,
    onOpenAcademy: () -> Unit,
    onOpenArchive: (initialTabIndex: Int) -> Unit,
    onOpenRecords: () -> Unit,
    modifier: Modifier = Modifier,
    viewModel: HomeViewModel = hiltViewModel()
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val colors = LocalPaperInkColors.current

    var showLaunchSheet by rememberSaveable { mutableStateOf(false) }
    var showPreferences by rememberSaveable { mutableStateOf(false) }

    Box(
        modifier =
            modifier
                .fillMaxSize()
                .background(colors.bgCanvas)
    ) {
        // Subtle radial-masked paper desk grid backdrop (zero offscreen GPU texture)
        DeskGridBackdrop(
            lineColor = colors.borderSubtle.copy(alpha = if (colors.isDark) 0.35f else 0.48f),
            fadeColor = colors.bgCanvas,
            modifier = Modifier.fillMaxSize()
        )

        BoxWithConstraints(
            modifier =
                Modifier
                    .fillMaxSize()
                    .safeDrawingPadding()
        ) {
            val viewportHeight = maxHeight

            // Vertically balanced main stage (falls back to smooth scrolling on compact/landscape screens)
            Box(
                modifier =
                    Modifier
                        .fillMaxSize()
                        .verticalScroll(rememberScrollState()),
                contentAlignment = Alignment.Center
            ) {
                Column(
                    modifier =
                        Modifier
                            .fillMaxWidth()
                            .widthIn(max = 460.dp)
                            .heightIn(min = viewportHeight)
                            .padding(horizontal = 28.dp)
                            .padding(top = 56.dp, bottom = 24.dp),
                    verticalArrangement = Arrangement.Center
                ) {
                    // Editorial baseline wordmark (`NineGrid  九格`)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.Bottom
                    ) {
                        Text(
                            text = "NineGrid",
                            style =
                                TextStyle(
                                    fontFamily = FontFamily.SansSerif,
                                    fontWeight = FontWeight.ExtraBold,
                                    fontSize = 38.sp,
                                    lineHeight = 40.sp,
                                    letterSpacing = (-1.1).sp
                                ),
                            color = colors.inkPrimary,
                            modifier = Modifier.alignByBaseline()
                        )
                        Spacer(modifier = Modifier.width(12.dp))
                        Text(
                            text = "九格",
                            style =
                                TextStyle(
                                    fontFamily = FontFamily.Serif,
                                    fontWeight = FontWeight.SemiBold,
                                    fontSize = 21.sp,
                                    lineHeight = 24.sp,
                                    letterSpacing = 4.sp
                                ),
                            color = colors.inkSecondary,
                            modifier = Modifier.alignByBaseline()
                        )
                    }

                    Spacer(modifier = Modifier.height(28.dp))

                    // Tactile tilted 9×9 paper hero board reusing core:ui SudokuBoard
                    Box(
                        modifier = Modifier.fillMaxWidth(),
                        contentAlignment = Alignment.Center
                    ) {
                        HeroDecorativeBoard(
                            modifier = Modifier.width(238.dp)
                        )
                    }

                    Spacer(modifier = Modifier.height(36.dp))

                    // Primary CTA stack (Resume + New Game when a session exists; single Start Game otherwise)
                    val primary = uiState.primarySession
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        if (primary != null) {
                            NineGridPrimaryButton(
                                title = "继续游戏",
                                subtitle = formatPrimarySessionSubtitle(primary),
                                onClick = {
                                    onLaunchPlay(
                                        if (primary.isDaily) {
                                            PlayLaunchIntent.Daily
                                        } else {
                                            PlayLaunchIntent.ResumeVariant(
                                                variant = primary.variant,
                                                fallbackDifficulty = primary.difficulty
                                            )
                                        }
                                    )
                                }
                            )

                            NineGridSecondaryButton(
                                title = "新游戏",
                                onClick = { showLaunchSheet = true }
                            )
                        } else {
                            NineGridPrimaryButton(
                                title = "开始游戏",
                                subtitle = null,
                                onClick = { showLaunchSheet = true }
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(24.dp))

                    // Four clean hairline-divided editorial menu rows
                    Column(modifier = Modifier.fillMaxWidth()) {
                        EditorialMenuRow(
                            label = "今日挑战",
                            enabled = !uiState.dailyCompleted,
                            labelTrailing = {
                                if (uiState.dailyCompleted) {
                                    Icon(
                                        imageVector = Icons.Rounded.Check,
                                        contentDescription = "已完成",
                                        tint = colors.accentJade,
                                        modifier = Modifier.size(14.dp)
                                    )
                                } else {
                                    Box(
                                        modifier =
                                            Modifier
                                                .size(6.dp)
                                                .clip(CircleShape)
                                                .background(colors.accentGold)
                                    )
                                }
                            },
                            metaContent = {
                                val dailyMetaText =
                                    when {
                                        uiState.dailyCompleted -> {
                                            "已完成"
                                        }

                                        uiState.hasDailyInProgress && uiState.dailySessionElapsedSeconds != null -> {
                                            "进行中 · ${DailySeed.formatClock(uiState.dailySessionElapsedSeconds!!)}"
                                        }

                                        uiState.hasDailyInProgress -> {
                                            "进行中"
                                        }

                                        else -> {
                                            DailySeed.formatShortDate(uiState.todayInfo.date)
                                        }
                                    }
                                Text(
                                    text = dailyMetaText,
                                    style =
                                        MonoTabularStyle.copy(
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.SemiBold
                                        ),
                                    color = if (uiState.dailyCompleted) colors.accentJade else colors.accentGold
                                )
                            },
                            onClick = { onLaunchPlay(PlayLaunchIntent.Daily) }
                        )

                        HorizontalDivider(thickness = 1.dp, color = colors.borderSubtle)

                        EditorialMenuRow(
                            label = "技巧学院",
                            metaContent = {
                                val academyMeta =
                                    if (uiState.masteredLessonCount > 0) {
                                        "${uiState.masteredLessonCount} / $ACADEMY_LESSON_COUNT 课"
                                    } else {
                                        "$ACADEMY_LESSON_COUNT 课"
                                    }
                                Text(
                                    text = academyMeta,
                                    style = MonoTabularStyle.copy(fontSize = 12.sp),
                                    color = colors.inkMuted
                                )
                            },
                            onClick = onOpenAcademy
                        )

                        HorizontalDivider(thickness = 1.dp, color = colors.borderSubtle)

                        EditorialMenuRow(
                            label = "对局档案",
                            metaContent = {
                                if (uiState.bookmarkCount > 0) {
                                    Text(
                                        text = "${uiState.bookmarkCount} 收藏",
                                        style = MonoTabularStyle.copy(fontSize = 12.sp),
                                        color = colors.inkMuted
                                    )
                                } else {
                                    Icon(
                                        imageVector = Icons.AutoMirrored.Rounded.ArrowForward,
                                        contentDescription = null,
                                        tint = colors.inkMuted,
                                        modifier = Modifier.size(16.dp)
                                    )
                                }
                            },
                            onClick = { onOpenArchive(0) }
                        )

                        HorizontalDivider(thickness = 1.dp, color = colors.borderSubtle)

                        EditorialMenuRow(
                            label = "我的纪录",
                            metaContent = {
                                Icon(
                                    imageVector = Icons.AutoMirrored.Rounded.ArrowForward,
                                    contentDescription = null,
                                    tint = colors.inkMuted,
                                    modifier = Modifier.size(16.dp)
                                )
                            },
                            onClick = onOpenRecords
                        )
                    }
                }
            }

            // Quiet single-icon corner bar pinned independently at top-end (mirrors Web `.cornerBar`)
            IconButton(
                onClick = { showPreferences = true },
                modifier =
                    Modifier
                        .align(Alignment.TopEnd)
                        .padding(top = 6.dp, end = 12.dp)
            ) {
                Icon(
                    imageVector = Icons.Rounded.Settings,
                    contentDescription = "偏好设置",
                    tint = colors.inkSecondary
                )
            }
        }
    }

    if (showLaunchSheet) {
        LaunchConfigBottomSheet(
            initialVariant = uiState.primarySession?.variant ?: VariantKind.Classic,
            sessionsByVariant = uiState.sessionsByVariant,
            statsByKey = uiState.statsByKey,
            validateCustomSeed = SeedCodec::validateCustomSeedInput,
            onLaunch = onLaunchPlay,
            onDismiss = { showLaunchSheet = false }
        )
    }

    if (showPreferences) {
        PreferencesBottomSheet(
            preferences = uiState.preferences,
            onThemeModeChange = viewModel::setThemeMode,
            onHapticsChange = viewModel::setHapticsEnabled,
            onKeepScreenOnChange = viewModel::setKeepScreenOn,
            onConflictHighlightChange = viewModel::setConflictHighlightEnabled,
            onDigitLockChange = viewModel::setDigitLockEnabled,
            onDismiss = { showPreferences = false }
        )
    }
}

/** Formats the mono subtitle displayed beneath the `继续游戏` primary CTA. */
private fun formatPrimarySessionSubtitle(session: SavedSessionSummary): String {
    val variantName = VariantMetaCatalog.meta(session.variant).name
    val clock = DailySeed.formatClock(session.elapsedSeconds)
    return if (session.isDaily) {
        "今日挑战 · $variantName · $clock"
    } else {
        "$variantName · ${VariantMetaCatalog.difficultyLabel(session.difficulty)} · $clock"
    }
}

/**
 * Radial-faded drafting grid backdrop matching Web's `.deskGrid` aesthetic.
 *
 * Uses `drawWithCache` with a cached radial vignette overlay (`Color.Transparent` -> [fadeColor])
 * instead of `CompositingStrategy.Offscreen`, avoiding an extra full-screen GPU texture.
 */
@Composable
private fun DeskGridBackdrop(
    lineColor: Color,
    fadeColor: Color,
    modifier: Modifier = Modifier
) {
    Spacer(
        modifier =
            modifier.drawWithCache {
                val spacing = 52.dp.toPx()
                val strokePx = 1.dp.toPx()
                val vignette =
                    Brush.radialGradient(
                        colorStops =
                            arrayOf(
                                0.0f to Color.Transparent,
                                0.55f to fadeColor.copy(alpha = 0.25f),
                                0.85f to fadeColor.copy(alpha = 0.88f),
                                1.0f to fadeColor
                            ),
                        center = Offset(size.width * 0.5f, size.height * 0.42f),
                        radius = size.minDimension * 0.85f
                    )

                onDrawBehind {
                    var x = spacing
                    while (x < size.width) {
                        drawLine(lineColor, Offset(x, 0f), Offset(x, size.height), strokeWidth = strokePx)
                        x += spacing
                    }

                    var y = spacing
                    while (y < size.height) {
                        drawLine(lineColor, Offset(0f, y), Offset(size.width, y), strokeWidth = strokePx)
                        y += spacing
                    }

                    drawRect(brush = vignette)
                }
            }
    )
}

/**
 * Tactile `-4.5°` tilted decorative 9×9 board reusing [SudokuBoard] directly.
 *
 * Isolates `activeCell` state inside this leaf composable so tapping cells never recomposes
 * [HomeScreen] and avoids duplicating Canvas/glyph-atlas rendering logic.
 */
@Composable
private fun HeroDecorativeBoard(
    modifier: Modifier = Modifier
) {
    var activeCell by rememberSaveable { mutableIntStateOf(40) }

    Box(
        modifier =
            modifier.graphicsLayer {
                rotationZ = -4.5f
            }
    ) {
        SudokuBoard(
            variant = VariantKind.Classic,
            givens = HERO_GIVENS,
            values = VariantMetaCatalog.SAMPLE_CLASSIC_BOARD,
            selectedCell = activeCell,
            enableDragScrub = false,
            enableKeyboardNav = false,
            decorativeDescription = "NineGrid 装饰数独棋盘",
            onSelectCell = { activeCell = it }
        )
    }
}

/** Clean borderless menu list item matching Web `.linkRow` with >= 48dp accessible touch height. */
@Composable
private fun EditorialMenuRow(
    label: String,
    metaContent: @Composable () -> Unit,
    onClick: () -> Unit,
    enabled: Boolean = true,
    labelTrailing: (@Composable () -> Unit)? = null
) {
    val colors = LocalPaperInkColors.current

    Row(
        modifier =
            Modifier
                .fillMaxWidth()
                .heightIn(min = 48.dp)
                .alpha(if (enabled) 1f else 0.72f)
                .semantics(mergeDescendants = true) {}
                .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
                .padding(horizontal = 4.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Text(
                text = label,
                style =
                    MaterialTheme.typography.titleSmall.copy(
                        fontSize = 15.sp,
                        fontWeight = FontWeight.SemiBold
                    ),
                color = colors.inkSecondary
            )
            labelTrailing?.invoke()
        }

        metaContent()
    }
}
