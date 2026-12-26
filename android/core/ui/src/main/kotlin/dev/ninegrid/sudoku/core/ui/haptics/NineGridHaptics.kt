package dev.ninegrid.sudoku.core.ui.haptics

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.hapticfeedback.HapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback

/**
 * Layered Android tactile feedback controller respecting the user's `hapticsEnabled` preference.
 *
 * Delegates directly to Compose's [LocalHapticFeedback] (`HapticFeedbackType`) so vibrations feel
 * hardware-calibrated across OEMs without touching raw Android `View` or API-level switches.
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

private class ComposeNineGridHaptics(
    private val hapticFeedback: HapticFeedback
) : NineGridHaptics {
    override fun tick() {
        // SegmentFrequentTick maps to CLOCK_TICK on API < 34 for subtle selection clicks.
        hapticFeedback.performHapticFeedback(HapticFeedbackType.SegmentFrequentTick)
    }

    override fun click() {
        hapticFeedback.performHapticFeedback(HapticFeedbackType.KeyboardTap)
    }

    override fun reject() {
        hapticFeedback.performHapticFeedback(HapticFeedbackType.Reject)
    }

    override fun confirm() {
        hapticFeedback.performHapticFeedback(HapticFeedbackType.Confirm)
    }
}

/** Remembers a [NineGridHaptics] controller backed by Compose's [LocalHapticFeedback]. */
@Composable
fun rememberNineGridHaptics(enabled: Boolean): NineGridHaptics {
    val hapticFeedback = LocalHapticFeedback.current
    return remember(hapticFeedback, enabled) {
        if (enabled) ComposeNineGridHaptics(hapticFeedback) else NoOpNineGridHaptics
    }
}

/** CompositionLocal supplying the active [NineGridHaptics] instance to all screens. */
val LocalNineGridHaptics = staticCompositionLocalOf<NineGridHaptics> { NoOpNineGridHaptics }
