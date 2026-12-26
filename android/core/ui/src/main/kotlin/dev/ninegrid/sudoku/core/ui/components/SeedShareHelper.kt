package dev.ninegrid.sudoku.core.ui.components

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.SeedCodec
import dev.ninegrid.sudoku.core.model.VariantKind

/**
 * Android clipboard and system ShareSheet utilities for copying, pasting, and sharing puzzle seeds.
 */
object SeedShareHelper {
    /** Copies `#<seed>` into the Android system clipboard. */
    fun copySeed(
        context: Context,
        seed: Long,
    ) {
        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return
        clipboard.setPrimaryClip(ClipData.newPlainText("NineGrid Seed", "#$seed"))
    }

    /** Launches the native Android ShareSheet with a formatted plain-text NineGrid seed payload. */
    fun shareSeed(
        context: Context,
        variant: VariantKind,
        difficulty: Difficulty,
        seed: Long,
    ) {
        val payload = SeedCodec.formatShareText(variant, difficulty, seed)
        val sendIntent =
            Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_TEXT, payload)
            }
        val chooser =
            Intent.createChooser(sendIntent, "分享数独种子").apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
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
}
