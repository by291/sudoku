/*
 * Top-level build file declaring shared plugin classpaths and applying Spotless formatting +
 * ktlint / Compose Rules across all Kotlin and Gradle Kotlin DSL sources.
 * Individual modules apply internal `ninegrid.*` convention plugins from `build-logic`.
 */
import com.diffplug.spotless.LineEnding

plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.android.library) apply false
    alias(libs.plugins.kotlin.jvm) apply false
    alias(libs.plugins.kotlin.compose) apply false
    alias(libs.plugins.kotlin.serialization) apply false
    alias(libs.plugins.ksp) apply false
    alias(libs.plugins.hilt) apply false
    alias(libs.plugins.spotless)
}

spotless {
    // Enforce LF deterministically across macOS/Linux/Windows regardless of Git attributes or ZIP checkouts.
    lineEndings = LineEnding.UNIX

    val ktlintVersion = libs.versions.ktlint.get()
    val composeRulesCoordinate = "io.nlopez.compose.rules:ktlint:${libs.versions.composeRules.get()}"
    val editorConfig = rootProject.file(".editorconfig")

    kotlin {
        target("**/*.kt")
        // Exclude generated build outputs and UniFFI bindings produced by `sudoku-ffi`.
        targetExclude("**/build/**", "**/uniffi/**")
        ktlint(ktlintVersion)
            .setEditorConfigPath(editorConfig)
            .customRuleSets(listOf(composeRulesCoordinate))
    }

    kotlinGradle {
        target("**/*.kts")
        targetExclude("**/build/**")
        ktlint(ktlintVersion)
            .setEditorConfigPath(editorConfig)
    }
}
