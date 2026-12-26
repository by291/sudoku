package dev.ninegrid.sudoku.core.ui.haptics

import android.os.Build
import android.view.HapticFeedbackConstants
import android.view.View
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.platform.LocalView

/**
 * Layered Android tactile feedback controller respecting the user's `hapticsEnabled` preference.
 *
 * Uses native Android `HapticFeedbackConstants` so vibrations feel crisp and hardware-calibrated
 * across Pixel, Samsung, and other OEM linear-resonant actuators without requiring `VIBRATE`
 * runtime permissions.
 */
@Immutable
interface NineGridHaptics {
    /** Subtle tactile tick for cell selection, note toggles, and lesson stepping. */
    fun tick()

    /** Crisp confirmation click for digit placement, erase, undo/redo, and digit-lock toggle. */
    fun click()

    /** Distinct rejection buzz for rule conflicts, wrong digits, or missed drill taps. */
    fun reject()

    /** Celebratory confirmation pulse for solving a puzzle or passing an Academy drill. */
    fun confirm()
}

/** No-op haptic implementation used when haptics are disabled or inside Compose Previews. */
object NoOpNineGridHaptics : NineGridHaptics {
    override fun tick() = Unit

    override fun click() = Unit

    override fun reject() = Unit

    override fun confirm() = Unit
}

private class ViewNineGridHaptics(
    private val view: View,
    private val enabled: Boolean,
) : NineGridHaptics {
    override fun tick() {
        if (!enabled) return
        view.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
    }

    override fun click() {
        if (!enabled) return
        val constant =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                HapticFeedbackConstants.KEYBOARD_PRESS
            } else {
                HapticFeedbackConstants.VIRTUAL_KEY
            }
        view.performHapticFeedback(constant)
    }

    override fun reject() {
        if (!enabled) return
        val constant =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                HapticFeedbackConstants.REJECT
            } else {
                HapticFeedbackConstants.LONG_PRESS
            }
        view.performHapticFeedback(constant)
    }

    override fun confirm() {
        if (!enabled) return
        val constant =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                HapticFeedbackConstants.CONFIRM
            } else {
                HapticFeedbackConstants.LONG_PRESS
            }
        view.performHapticFeedback(constant)
    }
}

/** Remembers a [NineGridHaptics] controller bound to the current Compose host [View]. */
@Composable
fun rememberNineGridHaptics(enabled: Boolean): NineGridHaptics {
    val view = LocalView.current
    return remember(view, enabled) {
        if (enabled) ViewNineGridHaptics(view, enabled = true) else NoOpNineGridHaptics
    }
}

/** CompositionLocal supplying the active [NineGridHaptics] instance to all screens. */
val LocalNineGridHaptics = staticCompositionLocalOf<NineGridHaptics> { NoOpNineGridHaptics }
