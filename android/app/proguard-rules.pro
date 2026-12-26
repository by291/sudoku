# Application-level R8/ProGuard rules for NineGrid Android.
# Library-specific rules (such as UniFFI / JNA native keep rules) are supplied via consumer-rules.pro.

# Preserve Navigation 3 @Serializable NavKey class names across obfuscated app upgrades.
-keepnames class dev.ninegrid.sudoku.navigation.** { *; }
