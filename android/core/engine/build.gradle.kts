plugins {
    alias(libs.plugins.ninegrid.android.library)
    alias(libs.plugins.ninegrid.android.hilt)
}

android {
    namespace = "dev.ninegrid.sudoku.core.engine"
}

/**
 * Generates strongly-typed UniFFI Kotlin bindings and compiles `crates/sudoku-ffi` into
 * Android `.so` libraries across arm64-v8a, armeabi-v7a, and x86_64 via `cargo-ndk`.
 */
tasks.register<Exec>("buildRustFfi") {
    group = "build"
    description = "Generates UniFFI Kotlin bindings and builds libsudoku_ffi.so into jniLibs/"
    commandLine("bash", rootProject.file("scripts/build-rust-ffi.sh").absolutePath)
}

dependencies {
    api(projects.core.model)
    implementation(libs.kotlinx.coroutines.core)
    implementation(libs.kotlinx.coroutines.android)
    implementation("net.java.dev.jna:jna:${libs.versions.jna.get()}@aar")

    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)
}
