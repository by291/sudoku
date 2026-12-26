package dev.ninegrid.sudoku.feature.home

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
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
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.ninegrid.sudoku.core.model.ACADEMY_LESSON_COUNT
import dev.ninegrid.sudoku.core.model.DailySeed
import dev.ninegrid.sudoku.core.model.PlayLaunchIntent
import dev.ninegrid.sudoku.core.model.SavedSession
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.model.VariantMetaCatalog
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors
import dev.ninegrid.sudoku.core.ui.theme.MonoTabularStyle
import dev.ninegrid.sudoku.feature.home.components.LaunchConfigBottomSheet
import dev.ninegrid.sudoku.feature.home.components.PreferencesBottomSheet

/** Cells styled in user-ink blue on the decorative title board, matching Web `HERO_USER_CELLS`. */
private val HERO_USER_CELLS = setOf(2, 11, 40, 56)

/**
 * Editorial Paper & Ink Game Front Door (matching Web `HomeView` serenity & visual hierarchy).
 *
 * Intentionally avoids dashboard cards, dense carousels, and bottom navigation bars in favor of:
 * 1. Subtle radial-masked paper desk grid with a single quiet corner settings button;
 * 2. `NineGrid  九格` baseline wordmark + tactile `-4.5°` tilted decorative 9×9 board;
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
    viewModel: HomeViewModel = hiltViewModel(),
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val colors = LocalPaperInkColors.current

    var showLaunchSheet by remember { mutableStateOf(false) }
    var showPreferences by remember { mutableStateOf(false) }

    Box(
        modifier =
            modifier
                .fillMaxSize()
                .background(colors.bgCanvas),
    ) {
        // Subtle radial-masked paper desk grid backdrop (zero offscreen GPU texture)
        DeskGridBackdrop(
            lineColor = colors.borderSubtle.copy(alpha = if (colors.isDark) 0.35f else 0.48f),
            fadeColor = colors.bgCanvas,
            modifier = Modifier.fillMaxSize(),
        )

        BoxWithConstraints(
            modifier =
                Modifier
                    .fillMaxSize()
                    .safeDrawingPadding(),
        ) {
            val viewportHeight = maxHeight

            // Vertically balanced main stage (falls back to smooth scrolling on compact/landscape screens)
            Box(
                modifier =
                    Modifier
                        .fillMaxSize()
                        .verticalScroll(rememberScrollState()),
                contentAlignment = Alignment.Center,
            ) {
                Column(
                    modifier =
                        Modifier
                            .fillMaxWidth()
                            .widthIn(max = 460.dp)
                            .heightIn(min = viewportHeight)
                            .padding(horizontal = 28.dp)
                            .padding(top = 56.dp, bottom = 24.dp),
                    verticalArrangement = Arrangement.Center,
                ) {
                    // Editorial baseline wordmark (`NineGrid  九格`)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.Bottom,
                    ) {
                        Text(
                            text = "NineGrid",
                            style =
                                TextStyle(
                                    fontFamily = FontFamily.SansSerif,
                                    fontWeight = FontWeight.ExtraBold,
                                    fontSize = 38.sp,
                                    lineHeight = 40.sp,
                                    letterSpacing = (-1.1).sp,
                                ),
                            color = colors.inkPrimary,
                            modifier = Modifier.alignByBaseline(),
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
                                    letterSpacing = 4.sp,
                                ),
                            color = colors.inkSecondary,
                            modifier = Modifier.alignByBaseline(),
                        )
                    }

                    Spacer(modifier = Modifier.height(28.dp))

                    // Tactile tilted 9×9 paper hero board (state isolated inside HeroDecorativeBoard)
                    Box(
                        modifier = Modifier.fillMaxWidth(),
                        contentAlignment = Alignment.Center,
                    ) {
                        HeroDecorativeBoard(
                            modifier = Modifier.width(238.dp),
                        )
                    }

                    Spacer(modifier = Modifier.height(36.dp))

                    // Primary CTA stack (Resume + New Game when a session exists; single Start Game otherwise)
                    val primary = uiState.primarySession
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        if (primary != null) {
                            PrimaryInkButton(
                                title = "继续游戏",
                                subtitle = formatPrimarySessionSubtitle(primary),
                                onClick = {
                                    onLaunchPlay(
                                        PlayLaunchIntent(
                                            variant = primary.puzzle.variant,
                                            difficulty = primary.puzzle.difficulty,
                                            seed = if (primary.isDaily) primary.puzzle.seed else null,
                                            isDaily = primary.isDaily,
                                            resumeSaved = true,
                                        ),
                                    )
                                },
                            )

                            SecondaryPaperButton(
                                title = "新游戏",
                                onClick = { showLaunchSheet = true },
                            )
                        } else {
                            PrimaryInkButton(
                                title = "开始游戏",
                                subtitle = null,
                                onClick = { showLaunchSheet = true },
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(24.dp))

                    // Four clean hairline-divided editorial menu rows (zero cards, icons, or badges)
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
                                        modifier = Modifier.size(14.dp),
                                    )
                                } else {
                                    Box(
                                        modifier =
                                            Modifier
                                                .size(6.dp)
                                                .clip(CircleShape)
                                                .background(colors.accentGold),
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
                                            fontWeight = FontWeight.SemiBold,
                                        ),
                                    color = if (uiState.dailyCompleted) colors.accentJade else colors.accentGold,
                                )
                            },
                            onClick = {
                                onLaunchPlay(
                                    PlayLaunchIntent(
                                        variant = uiState.todayInfo.variant,
                                        difficulty = uiState.todayInfo.difficulty,
                                        seed = uiState.todayInfo.seed,
                                        isDaily = true,
                                        resumeSaved = uiState.hasDailyInProgress,
                                    ),
                                )
                            },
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
                                    color = colors.inkMuted,
                                )
                            },
                            onClick = onOpenAcademy,
                        )

                        HorizontalDivider(thickness = 1.dp, color = colors.borderSubtle)

                        EditorialMenuRow(
                            label = "对局档案",
                            metaContent = {
                                if (uiState.bookmarkCount > 0) {
                                    Text(
                                        text = "${uiState.bookmarkCount} 收藏",
                                        style = MonoTabularStyle.copy(fontSize = 12.sp),
                                        color = colors.inkMuted,
                                    )
                                } else {
                                    Icon(
                                        imageVector = Icons.AutoMirrored.Rounded.ArrowForward,
                                        contentDescription = null,
                                        tint = colors.inkMuted,
                                        modifier = Modifier.size(16.dp),
                                    )
                                }
                            },
                            onClick = { onOpenArchive(0) },
                        )

                        HorizontalDivider(thickness = 1.dp, color = colors.borderSubtle)

                        EditorialMenuRow(
                            label = "我的纪录",
                            metaContent = {
                                Icon(
                                    imageVector = Icons.AutoMirrored.Rounded.ArrowForward,
                                    contentDescription = null,
                                    tint = colors.inkMuted,
                                    modifier = Modifier.size(16.dp),
                                )
                            },
                            onClick = onOpenRecords,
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
                        .padding(top = 6.dp, end = 12.dp),
            ) {
                Icon(
                    imageVector = Icons.Rounded.Settings,
                    contentDescription = "偏好设置",
                    tint = colors.inkSecondary,
                )
            }
        }
    }

    if (showLaunchSheet) {
        LaunchConfigBottomSheet(
            initialVariant = uiState.primarySession?.puzzle?.variant ?: VariantKind.Classic,
            sessionsByVariant = uiState.sessionsByVariant,
            statsByKey = uiState.statsByKey,
            validateCustomSeed = viewModel::validateCustomSeed,
            onLaunch = onLaunchPlay,
            onDismiss = { showLaunchSheet = false },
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
            onDismiss = { showPreferences = false },
        )
    }
}

/** Formats the mono subtitle displayed beneath the `继续游戏` primary CTA. */
private fun formatPrimarySessionSubtitle(session: SavedSession): String {
    val variantName = VariantMetaCatalog.meta(session.puzzle.variant).name
    val clock = DailySeed.formatClock(session.elapsedSeconds)
    return if (session.isDaily) {
        "今日挑战 · $variantName · $clock"
    } else {
        "$variantName · ${VariantMetaCatalog.difficultyLabel(session.puzzle.difficulty)} · $clock"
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
    modifier: Modifier = Modifier,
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
                                1.0f to fadeColor,
                            ),
                        center = Offset(size.width * 0.5f, size.height * 0.42f),
                        radius = size.minDimension * 0.85f,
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
            },
    )
}

/**
 * Tactile `-4.5°` tilted decorative 9×9 board sharing `SAMPLE_CLASSIC_BOARD` with Web `HomeView`.
 *
 * Owns its own `activeCell` state and pre-measures all 4 × 9 digit glyphs once per size/theme so
 * tapping cells executes zero `HomeScreen` recompositions and zero `TextMeasurer` calls in `onDraw`.
 */
@Composable
private fun HeroDecorativeBoard(
    modifier: Modifier = Modifier,
) {
    val colors = LocalPaperInkColors.current
    val textMeasurer = rememberTextMeasurer(cacheSize = 0)
    val density = LocalDensity.current
    val boardShape = RoundedCornerShape(8.dp)

    var activeCell by remember { mutableIntStateOf(40) }
    var boardPx by remember { mutableIntStateOf(0) }

    val heroGlyphs =
        remember(boardPx, density.density, density.fontScale, colors) {
            if (boardPx <= 0) {
                null
            } else {
                val cellSize = boardPx / 9f
                val digitSp = with(density) { (cellSize * 0.56f).toSp() }

                fun measureRow(color: Color): Array<TextLayoutResult> {
                    val style =
                        TextStyle(
                            fontFamily = FontFamily.SansSerif,
                            fontWeight = FontWeight.Bold,
                            fontSize = digitSp,
                            color = color,
                        )
                    return Array(9) { idx -> textMeasurer.measure((idx + 1).toString(), style = style) }
                }
                HeroBoardGlyphs(
                    primary = measureRow(colors.inkPrimary),
                    user = measureRow(colors.inkUser),
                    sameDigit = measureRow(colors.accentGold),
                    selected = measureRow(colors.bgBoard),
                )
            }
        }

    val activeRow = activeCell / 9
    val activeCol = activeCell % 9
    val activeBox = (activeRow / 3) * 3 + (activeCol / 3)
    val activeDigit = VariantMetaCatalog.SAMPLE_CLASSIC_BOARD[activeCell]

    Box(
        modifier =
            modifier
                .aspectRatio(1f)
                .onSizeChanged { measured ->
                    val minSide = minOf(measured.width, measured.height)
                    if (minSide > 0 && minSide != boardPx) {
                        boardPx = minSide
                    }
                }.graphicsLayer {
                    rotationZ = -4.5f
                }.shadow(
                    elevation = if (colors.isDark) 24.dp else 18.dp,
                    shape = boardShape,
                    ambientColor = Color.Black.copy(alpha = if (colors.isDark) 0.55f else 0.16f),
                    spotColor = Color.Black.copy(alpha = if (colors.isDark) 0.65f else 0.18f),
                ).clip(boardShape)
                .background(colors.bgBoard)
                .border(2.dp, colors.gridThick, boardShape)
                .semantics { contentDescription = "NineGrid 装饰数独棋盘" }
                .pointerInput(Unit) {
                    detectTapGestures { offset ->
                        val cellSize = size.width / 9f
                        if (cellSize > 0f) {
                            val c = (offset.x / cellSize).toInt().coerceIn(0, 8)
                            val r = (offset.y / cellSize).toInt().coerceIn(0, 8)
                            activeCell = r * 9 + c
                        }
                    }
                },
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val cellSize = size.width / 9f
            val glyphs = heroGlyphs ?: return@Canvas

            // 1. Cell highlight backgrounds (active, matching digit, and row/col/box peers)
            for (idx in 0 until 81) {
                val r = idx / 9
                val c = idx % 9
                val b = (r / 3) * 3 + (c / 3)
                val digit = VariantMetaCatalog.SAMPLE_CLASSIC_BOARD[idx]

                val isSelected = idx == activeCell
                val isSameDigit = !isSelected && activeDigit != 0 && digit == activeDigit
                val isPeer = !isSelected && !isSameDigit && (r == activeRow || c == activeCol || b == activeBox)

                val fillColor =
                    when {
                        isSelected -> colors.inkPrimary
                        isSameDigit -> colors.accentGoldSoft
                        isPeer -> colors.accentPrimarySoft
                        else -> Color.Transparent
                    }

                if (fillColor != Color.Transparent) {
                    drawRect(
                        color = fillColor,
                        topLeft = Offset(c * cellSize, r * cellSize),
                        size = Size(cellSize, cellSize),
                    )
                }
            }

            // 2. Crisp thin inner grid lines and thicker 3×3 box dividers
            val thinPx = 0.9.dp.toPx()
            val thickPx = 1.8.dp.toPx()
            for (i in 1 until 9) {
                val pos = i * cellSize
                val isBoxEdge = i % 3 == 0
                val lineColor = if (isBoxEdge) colors.gridThick else colors.gridThin
                val width = if (isBoxEdge) thickPx else thinPx

                drawLine(lineColor, Offset(pos, 0f), Offset(pos, size.height), strokeWidth = width)
                drawLine(lineColor, Offset(0f, pos), Offset(size.width, pos), strokeWidth = width)
            }

            // 3. Centered tabular digits from pre-measured glyph table (zero onDraw shaping)
            for (idx in 0 until 81) {
                val digit = VariantMetaCatalog.SAMPLE_CLASSIC_BOARD[idx]
                if (digit !in 1..9) continue

                val r = idx / 9
                val c = idx % 9
                val isSelected = idx == activeCell
                val isSameDigit = !isSelected && activeDigit != 0 && digit == activeDigit

                val measured =
                    when {
                        isSelected -> glyphs.selected[digit - 1]
                        isSameDigit -> glyphs.sameDigit[digit - 1]
                        idx in HERO_USER_CELLS -> glyphs.user[digit - 1]
                        else -> glyphs.primary[digit - 1]
                    }
                drawText(
                    textLayoutResult = measured,
                    topLeft =
                        Offset(
                            x = c * cellSize + (cellSize - measured.size.width) / 2f,
                            y = r * cellSize + (cellSize - measured.size.height) / 2f,
                        ),
                )
            }
        }
    }
}

private class HeroBoardGlyphs(
    val primary: Array<TextLayoutResult>,
    val user: Array<TextLayoutResult>,
    val sameDigit: Array<TextLayoutResult>,
    val selected: Array<TextLayoutResult>,
)

/** Full-width high-contrast ink-black primary CTA matching Web `.btnPrimary`. */
@Composable
private fun PrimaryInkButton(
    title: String,
    subtitle: String?,
    onClick: () -> Unit,
) {
    val colors = LocalPaperInkColors.current
    val shape = RoundedCornerShape(14.dp)

    Row(
        modifier =
            Modifier
                .fillMaxWidth()
                .clip(shape)
                .background(colors.inkPrimary)
                .clickable(onClick = onClick)
                .padding(horizontal = 22.dp, vertical = 16.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(
                text = title,
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                color = colors.bgBoard,
            )
            if (subtitle != null) {
                Text(
                    text = subtitle,
                    style = MonoTabularStyle.copy(fontSize = 12.sp),
                    color = colors.bgBoard.copy(alpha = 0.70f),
                )
            }
        }

        Icon(
            imageVector = Icons.AutoMirrored.Rounded.ArrowForward,
            contentDescription = null,
            tint = colors.bgBoard,
            modifier = Modifier.size(18.dp),
        )
    }
}

/** Subtle bordered paper secondary button matching Web `.btnSecondary`. */
@Composable
private fun SecondaryPaperButton(
    title: String,
    onClick: () -> Unit,
) {
    val colors = LocalPaperInkColors.current
    val shape = RoundedCornerShape(14.dp)

    Row(
        modifier =
            Modifier
                .fillMaxWidth()
                .clip(shape)
                .background(colors.bgSurface)
                .border(1.dp, colors.borderSubtle, shape)
                .clickable(onClick = onClick)
                .padding(horizontal = 22.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(
            text = title,
            style =
                MaterialTheme.typography.titleSmall.copy(
                    fontSize = 15.sp,
                    fontWeight = FontWeight.SemiBold,
                ),
            color = colors.inkPrimary,
        )

        Icon(
            imageVector = Icons.AutoMirrored.Rounded.ArrowForward,
            contentDescription = null,
            tint = colors.inkMuted,
            modifier = Modifier.size(16.dp),
        )
    }
}

/** Clean borderless menu list item matching Web `.linkRow`. */
@Composable
private fun EditorialMenuRow(
    label: String,
    metaContent: @Composable () -> Unit,
    onClick: () -> Unit,
    enabled: Boolean = true,
    labelTrailing: (@Composable () -> Unit)? = null,
) {
    val colors = LocalPaperInkColors.current

    Row(
        modifier =
            Modifier
                .fillMaxWidth()
                .alpha(if (enabled) 1f else 0.72f)
                .clickable(enabled = enabled, onClick = onClick)
                .padding(horizontal = 4.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Text(
                text = label,
                style =
                    MaterialTheme.typography.titleSmall.copy(
                        fontSize = 15.sp,
                        fontWeight = FontWeight.SemiBold,
                    ),
                color = colors.inkSecondary,
            )
            labelTrailing?.invoke()
        }

        metaContent()
    }
}
