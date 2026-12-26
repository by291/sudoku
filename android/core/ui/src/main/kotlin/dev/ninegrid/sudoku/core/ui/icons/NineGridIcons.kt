package dev.ninegrid.sudoku.core.ui.icons

import androidx.annotation.DrawableRes
import dev.ninegrid.sudoku.core.ui.R

/**
 * Local 24dp Material Rounded Vector Drawables replacing `material-icons-extended`.
 *
 * Keeping only the 15 extended icons actually rendered by NineGrid removes ~15MB of unused icon
 * classes from dex/R8 while preserving exact Material Rounded visual fidelity and RTL mirroring.
 */
object NineGridIcons {
    @DrawableRes
    val Undo: Int = R.drawable.ic_undo

    @DrawableRes
    val Redo: Int = R.drawable.ic_redo

    @DrawableRes
    val Backspace: Int = R.drawable.ic_backspace

    @DrawableRes
    val AutoFix: Int = R.drawable.ic_auto_fix

    @DrawableRes
    val Lightbulb: Int = R.drawable.ic_lightbulb

    @DrawableRes
    val Pause: Int = R.drawable.ic_pause

    @DrawableRes
    val StarOutline: Int = R.drawable.ic_star_outline

    @DrawableRes
    val ContentCopy: Int = R.drawable.ic_content_copy

    @DrawableRes
    val ContentPaste: Int = R.drawable.ic_content_paste

    @DrawableRes
    val Trophy: Int = R.drawable.ic_trophy

    @DrawableRes
    val ErrorOutline: Int = R.drawable.ic_error_outline

    @DrawableRes
    val Tag: Int = R.drawable.ic_tag

    @DrawableRes
    val DeleteOutline: Int = R.drawable.ic_delete_outline

    @DrawableRes
    val Replay: Int = R.drawable.ic_replay

    @DrawableRes
    val History: Int = R.drawable.ic_history
}
