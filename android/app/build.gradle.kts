plugins {
    alias(libs.plugins.ninegrid.android.application)
    alias(libs.plugins.ninegrid.android.compose)
    alias(libs.plugins.ninegrid.android.hilt)
    alias(libs.plugins.kotlin.serialization)
}

android {
    namespace = "dev.ninegrid.sudoku"

    defaultConfig {
        applicationId = "dev.ninegrid.sudoku"
        versionCode = 1
        versionName = "0.1.0"

        // Restrict packaged native libraries (including JNA) strictly to ABIs built by sudoku-ffi.
        ndk {
            abiFilters += listOf("arm64-v8a", "armeabi-v7a", "x86_64")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro",
            )
        }
    }
}

dependencies {
    implementation(projects.core.model)
    implementation(projects.core.engine)
    implementation(projects.core.data)
    implementation(projects.core.ui)
    implementation(projects.feature.home)
    implementation(projects.feature.play)
    implementation(projects.feature.archive)
    implementation(projects.feature.records)
    implementation(projects.feature.academy)

    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.lifecycle.viewmodel.navigation3)
    implementation(libs.androidx.navigation3.runtime)
    implementation(libs.androidx.navigation3.ui)
    implementation(libs.androidx.hilt.lifecycle.viewmodel.compose)
    implementation(libs.kotlinx.serialization.json)

    testImplementation(libs.junit)
}
