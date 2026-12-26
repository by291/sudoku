package dev.ninegrid.sudoku.core.ui.components

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import androidx.core.app.ShareCompat
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.SeedCodec
import dev.ninegrid.sudoku.core.model.VariantKind

/**
 * Android clipboard and `ShareCompat` ShareSheet utilities for copying, pasting, and sharing
 * puzzle seeds cleanly across Activity and non-Activity contexts.
 */
object SeedShareHelper {
    /** Copies `#<seed>` into the Android system clipboard. */
    fun copySeed(
        context: Context,
        seed: Long
    ) {
        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return
        clipboard.setPrimaryClip(ClipData.newPlainText("NineGrid Seed", "#$seed"))
    }

    /** Launches the native Android ShareSheet via [ShareCompat.IntentBuilder]. */
    fun shareSeed(
        context: Context,
        variant: VariantKind,
        difficulty: Difficulty,
        seed: Long
    ) {
        val payload = SeedCodec.formatShareText(variant, difficulty, seed)
        val chooser =
            ShareCompat
                .IntentBuilder(context)
                .setType("text/plain")
                .setText(payload)
                .setChooserTitle("分享数独种子")
                .createChooserIntent()

        // Only attach NEW_TASK when launched from a non-Activity Context (e.g. Application).
        if (context.findHostingActivity() == null) {
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(chooser)
    }

    /** Reads the current clipboard text and extracts a valid 50-bit seed, if present. */
    fun readSeedFromClipboard(context: Context): Long? {
        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return null
        val clip = clipboard.primaryClip ?: return null
        if (clip.itemCount == 0) return null
        val text = clip.getItemAt(0)?.coerceToText(context)?.toString() ?: return null
        return SeedCodec.parseCustomSeed(text)
    }

    private tailrec fun Context.findHostingActivity(): Activity? = when (this) {
        is Activity -> this
        is ContextWrapper -> baseContext.findHostingActivity()
        else -> null
    }
}
