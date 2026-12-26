package dev.ninegrid.sudoku.core.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import dev.ninegrid.sudoku.core.model.VariantKind
import dev.ninegrid.sudoku.core.ui.theme.LocalPaperInkColors

/**
 * Handcrafted geometric emblem representing each of the 5 Sudoku variants across Home,
 * Archive, Records, and Academy cards.
 */
@Composable
fun VariantArtwork(
    variant: VariantKind,
    modifier: Modifier = Modifier,
    size: Dp = 28.dp,
) {
    val colors = LocalPaperInkColors.current

    Canvas(modifier = modifier.size(size)) {
        val w = this.size.width
        val h = this.size.height
        val pad = w * 0.1f
        val innerW = w - pad * 2f
        val innerH = h - pad * 2f
        val strokeThin = w * 0.055f
        val strokeBold = w * 0.08f
        val radius = CornerRadius(w * 0.14f, w * 0.14f)

        // Subtle paper tile backing
        drawRoundRect(
            color = colors.bgSurfaceAlt,
            topLeft = Offset.Zero,
            size = this.size,
            cornerRadius = CornerRadius(w * 0.22f, w * 0.22f),
        )

        when (variant) {
            VariantKind.Classic -> {
                drawRoundRect(
                    color = colors.inkPrimary,
                    topLeft = Offset(pad, pad),
                    size = Size(innerW, innerH),
                    cornerRadius = radius,
                    style = Stroke(width = strokeBold),
                )
                for (i in 1..2) {
                    val x = pad + innerW * (i / 3f)
                    val y = pad + innerH * (i / 3f)
                    drawLine(colors.inkSecondary, Offset(x, pad), Offset(x, pad + innerH), strokeThin)
                    drawLine(colors.inkSecondary, Offset(pad, y), Offset(pad + innerW, y), strokeThin)
                }
            }

            VariantKind.Diagonal -> {
                drawLine(
                    color = colors.accentGold,
                    start = Offset(pad + strokeThin, pad + strokeThin),
                    end = Offset(pad + innerW - strokeThin, pad + innerH - strokeThin),
                    strokeWidth = strokeBold,
                    cap = StrokeCap.Round,
                )
                drawLine(
                    color = colors.accentGold,
                    start = Offset(pad + innerW - strokeThin, pad + strokeThin),
                    end = Offset(pad + strokeThin, pad + innerH - strokeThin),
                    strokeWidth = strokeBold,
                    cap = StrokeCap.Round,
                )
                drawRoundRect(
                    color = colors.inkPrimary,
                    topLeft = Offset(pad, pad),
                    size = Size(innerW, innerH),
                    cornerRadius = radius,
                    style = Stroke(width = strokeThin),
                )
            }

            VariantKind.Killer -> {
                val dash = PathEffect.dashPathEffect(floatArrayOf(w * 0.11f, w * 0.08f))
                drawRoundRect(
                    color = colors.accentCrimson,
                    topLeft = Offset(pad, pad),
                    size = Size(innerW, innerH),
                    cornerRadius = radius,
                    style = Stroke(width = strokeBold, pathEffect = dash),
                )
                drawCircle(
                    color = colors.accentCrimson,
                    radius = w * 0.11f,
                    center = Offset(pad + innerW * 0.34f, pad + innerH * 0.34f),
                )
            }

            VariantKind.Jigsaw -> {
                val third = innerW / 3f
                drawRect(
                    color = colors.jigsawPalette[0].copy(alpha = 0.65f),
                    topLeft = Offset(pad, pad),
                    size = Size(third * 2f, third),
                )
                drawRect(
                    color = colors.jigsawPalette[1].copy(alpha = 0.65f),
                    topLeft = Offset(pad + third, pad + third),
                    size = Size(third * 2f, third * 2f),
                )
                val stepPath = Path().apply {
                    moveTo(pad, pad + third)
                    lineTo(pad + third * 2f, pad + third)
                    lineTo(pad + third * 2f, pad)
                }
                drawPath(stepPath, color = colors.inkPrimary, style = Stroke(width = strokeBold))
                drawRoundRect(
                    color = colors.inkPrimary,
                    topLeft = Offset(pad, pad),
                    size = Size(innerW, innerH),
                    cornerRadius = radius,
                    style = Stroke(width = strokeThin),
                )
            }

            VariantKind.AntiKnight -> {
                drawRoundRect(
                    color = colors.inkSecondary.copy(alpha = 0.6f),
                    topLeft = Offset(pad, pad),
                    size = Size(innerW, innerH),
                    cornerRadius = radius,
                    style = Stroke(width = strokeThin),
                )
                val start = Offset(pad + innerW * 0.25f, pad + innerH * 0.75f)
                val corner = Offset(pad + innerW * 0.25f, pad + innerH * 0.28f)
                val end = Offset(pad + innerW * 0.72f, pad + innerH * 0.28f)
                drawLine(colors.accentViolet, start, corner, strokeBold, cap = StrokeCap.Round)
                drawLine(colors.accentViolet, corner, end, strokeBold, cap = StrokeCap.Round)
                drawCircle(colors.accentViolet, radius = w * 0.1f, center = start)
                drawCircle(colors.accentViolet, radius = w * 0.1f, center = end)
            }
        }
    }
}
