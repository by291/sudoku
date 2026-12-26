# Application-level R8/ProGuard rules for NineGrid Android.
# Library-specific rules (such as UniFFI / JNA native keep rules) are supplied via consumer-rules.pro.

# Preserve Navigation 3 @Serializable NavKey & sealed PlayLaunchIntent class names across R8 builds.
-keepnames class dev.ninegrid.sudoku.navigation.** { *; }
-keepnames class dev.ninegrid.sudoku.core.model.PlayLaunchIntent* { *; }
