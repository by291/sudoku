plugins {
    alias(libs.plugins.ninegrid.android.library)
    alias(libs.plugins.ninegrid.android.hilt)
    alias(libs.plugins.kotlin.serialization)
}

android {
    namespace = "dev.ninegrid.sudoku.core.engine"
}

/**
 * Compiles `crates/sudoku-jni` into Android `.so` libraries across arm64-v8a, armeabi-v7a,
 * and x86_64 using `cargo-ndk` and the dedicated `release-android` profile (`panic = "unwind"`).
 */
tasks.register<Exec>("buildRustJni") {
    group = "build"
    description = "Builds Rust sudoku-jni shared libraries into jniLibs/"
    commandLine("bash", rootProject.file("scripts/build-rust-jni.sh").absolutePath)
}

dependencies {
    api(projects.core.model)
    implementation(libs.kotlinx.coroutines.core)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.kotlinx.serialization.json)

    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)
}
