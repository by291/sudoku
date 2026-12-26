package dev.ninegrid.sudoku.core.ui.board

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.sp
import dev.ninegrid.sudoku.core.model.CandidateTone
import dev.ninegrid.sudoku.core.ui.theme.PaperInkColors

/**
 * Immutable pre-measured glyph and stroke cache for [SudokuBoard].
 *
 * Built once inside `Modifier.drawWithCache` per `(size, density, fontScale, colors, geometry)` so
 * interactive cell selection and digit entry perform zero `TextMeasurer.measure`, `TextStyle`, or
 * `Stroke` allocations during `onDrawBehind`.
 */
internal class BoardGlyphAtlas(
    val givenDigits: Array<TextLayoutResult>,
    val userDigits: Array<TextLayoutResult>,
    val errorDigits: Array<TextLayoutResult>,
    val noteDigits: Array<TextLayoutResult>,
    val noteHighlightDigits: Map<CandidateTone, Array<TextLayoutResult>>,
    val killerNormalSums: Map<Int, TextLayoutResult>,
    val killerErrorSums: Map<Int, TextLayoutResult>,
    val killerStroke: Stroke,
    val chainStrongStroke: Stroke,
    val chainWeakStroke: Stroke
)

/** Measures all digit glyphs, optional candidate-highlight tones, and Killer sum labels. */
internal fun buildBoardGlyphAtlas(
    cellPx: Float,
    density: Float,
    fontScale: Float,
    colors: PaperInkColors,
    textMeasurer: TextMeasurer,
    readOnly: Boolean,
    killerSums: List<Int>,
    includeCandidateHighlights: Boolean
): BoardGlyphAtlas {
    val sizes = BoardGeometryLayout.computeBoardFontSizesSp(cellPx, density, fontScale)
    val digitFontSp = sizes.digitSp.sp
    val noteFontSp = sizes.noteSp.sp
    val sumFontSp = sizes.killerSumSp.sp

    fun measureDigits(
        color: Color,
        fontSize: TextUnit,
        weight: FontWeight
    ): Array<TextLayoutResult> {
        val style =
            TextStyle(
                color = color,
                fontSize = fontSize,
                fontWeight = weight,
                fontFamily = FontFamily.SansSerif,
                fontFeatureSettings = "tnum"
            )
        return Array(9) { idx ->
            textMeasurer.measure((idx + 1).toString(), style = style)
        }
    }

    val givenDigits = measureDigits(colors.inkPrimary, digitFontSp, FontWeight.Bold)
    val userDigits = measureDigits(colors.inkUser, digitFontSp, FontWeight.Medium)
    val errorDigits = measureDigits(colors.accentCrimson, digitFontSp, FontWeight.Medium)

    val noteDigits =
        if (readOnly) {
            givenDigits
        } else {
            measureDigits(colors.inkNote, noteFontSp, FontWeight.Medium)
        }

    // Measure 45 candidate-highlight glyphs lazily only when an overlay actually uses them.
    val noteHighlightDigits =
        if (readOnly || !includeCandidateHighlights) {
            emptyMap()
        } else {
            mapOf(
                CandidateTone.Eliminate to measureDigits(colors.accentCrimson, noteFontSp, FontWeight.Bold),
                CandidateTone.Answer to measureDigits(colors.accentJade, noteFontSp, FontWeight.Bold),
                CandidateTone.Target to measureDigits(colors.accentJade, noteFontSp, FontWeight.Bold),
                CandidateTone.Strong to measureDigits(colors.accentGold, noteFontSp, FontWeight.Bold),
                CandidateTone.Focus to measureDigits(colors.accentPrimary, noteFontSp, FontWeight.Bold)
            )
        }

    val killerNormalSums = HashMap<Int, TextLayoutResult>(killerSums.size)
    val killerErrorSums = HashMap<Int, TextLayoutResult>(killerSums.size)
    if (killerSums.isNotEmpty() && cellPx >= 18f) {
        val normalStyle =
            TextStyle(
                color = colors.killerSumInk,
                fontSize = sumFontSp,
                fontWeight = FontWeight.Bold,
                fontFamily = FontFamily.SansSerif,
                fontFeatureSettings = "tnum"
            )
        val errorStyle = normalStyle.copy(color = colors.accentCrimson)
        for (sum in killerSums) {
            val label = sum.toString()
            killerNormalSums[sum] = textMeasurer.measure(label, style = normalStyle)
            killerErrorSums[sum] = textMeasurer.measure(label, style = errorStyle)
        }
    }

    val dashLen = (cellPx * 0.11f).coerceAtLeast(2.5f)
    val gapLen = (cellPx * 0.08f).coerceAtLeast(2f)
    val killerStrokePx = (if (readOnly) 0.9f else 1.2f) * density
    val chainStrokePx = 1.8f * density

    return BoardGlyphAtlas(
        givenDigits = givenDigits,
        userDigits = userDigits,
        errorDigits = errorDigits,
        noteDigits = noteDigits,
        noteHighlightDigits = noteHighlightDigits,
        killerNormalSums = killerNormalSums,
        killerErrorSums = killerErrorSums,
        killerStroke =
            Stroke(
                width = killerStrokePx,
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(dashLen, gapLen))
            ),
        chainStrongStroke = Stroke(width = chainStrokePx, cap = StrokeCap.Round),
        chainWeakStroke =
            Stroke(
                width = chainStrokePx,
                cap = StrokeCap.Round,
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(8f, 6f))
            )
    )
}
