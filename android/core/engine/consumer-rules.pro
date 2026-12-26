# Keep JNA runtime and generated UniFFI native bindings intact under R8/ProGuard shrinking.
-keep class com.sun.jna.** { *; }
-keep class * implements com.sun.jna.** { *; }
-keep class dev.ninegrid.sudoku.core.engine.uniffi.** { *; }
-dontwarn java.awt.*
