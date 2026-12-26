import org.gradle.api.DefaultTask
import org.gradle.api.file.DirectoryProperty
import org.gradle.api.file.RegularFileProperty
import org.gradle.api.tasks.CacheableTask
import org.gradle.api.tasks.InputFile
import org.gradle.api.tasks.OutputDirectory
import org.gradle.api.tasks.PathSensitive
import org.gradle.api.tasks.PathSensitivity
import org.gradle.api.tasks.TaskAction

plugins {
    alias(libs.plugins.ninegrid.android.application)
    alias(libs.plugins.ninegrid.android.compose)
    alias(libs.plugins.ninegrid.android.hilt)
    alias(libs.plugins.kotlin.serialization)
}

/**
 * Variant-aware Gradle task copying the canonical cross-platform `shared/academy/lessons.json`
 * into generated Android assets (`academy_lessons.json`) so Web and Android share one verified
 * 23-lesson source of truth.
 */
@CacheableTask
abstract class SyncAcademyAssetsTask : DefaultTask() {
    @get:InputFile
    @get:PathSensitive(PathSensitivity.RELATIVE)
    abstract val sourceFile: RegularFileProperty

    @get:OutputDirectory
    abstract val outputDir: DirectoryProperty

    @TaskAction
    fun copyLessonAsset() {
        val target = outputDir.file("academy_lessons.json").get().asFile
        target.parentFile.mkdirs()
        sourceFile.get().asFile.copyTo(target, overwrite = true)
    }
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
                "proguard-rules.pro"
            )
        }
    }
}

androidComponents {
    onVariants { variant ->
        val taskName = "sync${variant.name.replaceFirstChar { it.uppercaseChar() }}AcademyAssets"
        val syncTask =
            tasks.register<SyncAcademyAssetsTask>(taskName) {
                sourceFile.set(rootProject.layout.projectDirectory.file("../shared/academy/lessons.json"))
            }

        variant.sources.assets?.addGeneratedSourceDirectory(
            syncTask,
            SyncAcademyAssetsTask::outputDir
        )
    }
}

dependencies {
    implementation(projects.core.model)
    implementation(projects.core.engine)
    implementation(projects.core.data)
    implementation(projects.core.ui)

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

    testImplementation(projects.core.testing)
    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)
    testImplementation(libs.androidx.datastore.preferences)
}
