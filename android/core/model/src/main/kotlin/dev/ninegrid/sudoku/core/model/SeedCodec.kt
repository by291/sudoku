package dev.ninegrid.sudoku.core.model

/**
 * Custom puzzle seed validation and plain-text ShareSheet formatting/extraction helpers.
 *
 * Seeds are bounded to positive 50-bit integers (`1..1125899906842623`) so seeds shared
 * between Web (JS safe integers) and Android (`Long` / Rust `u64`) are always lossless.
 */
object SeedCodec {
    /** Maximum lossless 50-bit positive seed shared across Web and Android. */
    const val MAX_SAFE_SEED: Long = (1L shl 50) - 1L

    private val HASH_SEED_REGEX = Regex("""#(\d+)""")
    private val PLAIN_DIGITS_REGEX = Regex("""^\d+$""")

    /**
     * Parses a user-entered seed or pasted NineGrid share message (e.g.
     * `NineGrid · 杀手数独（进阶）#123456789`) into a valid positive 50-bit seed, or returns `null`
     * when the text is empty, non-numeric, `<= 0`, or exceeds [MAX_SAFE_SEED].
     */
    fun parseCustomSeed(raw: String): Long? {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return null

        val digitToken =
            when {
                PLAIN_DIGITS_REGEX.matches(trimmed) -> trimmed
                else -> HASH_SEED_REGEX.find(trimmed)?.groupValues?.get(1) ?: return null
            }

        val parsed = digitToken.toLongOrNull() ?: return null
        if (parsed !in 1L..MAX_SAFE_SEED) {
            return null
        }

        return parsed
    }

    /** Formats a human-readable plain-text seed payload suitable for Android `ShareSheet`. */
    fun formatShareText(
        variant: VariantKind,
        difficulty: Difficulty,
        seed: Long,
    ): String {
        val variantName = VariantMetaCatalog.meta(variant).name
        val difficultyName = VariantMetaCatalog.difficultyLabel(difficulty)
        return "NineGrid · $variantName（$difficultyName）#$seed"
    }
}
