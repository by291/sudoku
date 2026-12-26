package dev.ninegrid.sudoku.core.engine

/**
 * Low-level JSON bridge contract implemented by [NativeSudokuBridge] on Android and faked
 * in JVM unit tests so engine scheduling and caching logic run without loading `.so` binaries.
 */
interface NativeSudokuInvoker {
    fun generatePuzzleJson(requestJson: String): String
    fun getHintJson(requestJson: String): String
    fun solvePuzzleJson(requestJson: String): String
    fun computeDailyInfoJson(dateStr: String): String
}

/**
 * Static JNI declarations binding directly to `crates/sudoku-jni` (`libsudoku_jni.so`).
 *
 * Class name and native method names are preserved by `consumer-rules.pro` under R8 shrinking
 * and strictly match `Java_dev_ninegrid_sudoku_core_engine_NativeSudokuBridge_*` symbols in Rust.
 */
object NativeSudokuBridge : NativeSudokuInvoker {

    init {
        System.loadLibrary("sudoku_jni")
    }

    @JvmStatic
    external fun nativeGeneratePuzzle(requestJson: String): String

    @JvmStatic
    external fun nativeGetHint(requestJson: String): String

    @JvmStatic
    external fun nativeSolvePuzzle(requestJson: String): String

    @JvmStatic
    external fun nativeComputeDailyInfo(dateStr: String): String

    override fun generatePuzzleJson(requestJson: String): String = nativeGeneratePuzzle(requestJson)

    override fun getHintJson(requestJson: String): String = nativeGetHint(requestJson)

    override fun solvePuzzleJson(requestJson: String): String = nativeSolvePuzzle(requestJson)

    override fun computeDailyInfoJson(dateStr: String): String = nativeComputeDailyInfo(dateStr)
}
