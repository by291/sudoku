# Keep native JNI bridge class and methods intact under R8/ProGuard shrinking.
-keep class dev.ninegrid.sudoku.core.engine.NativeSudokuBridge {
    native <methods>;
}
