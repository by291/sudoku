import org.gradle.api.DefaultTask
import org.gradle.api.file.DirectoryProperty
import org.gradle.api.file.RegularFileProperty
import org.gradle.api.tasks.InputFile
import org.gradle.api.tasks.OutputDirectory
import org.gradle.api.tasks.PathSensitive
import org.gradle.api.tasks.PathSensitivity
import org.gradle.api.tasks.TaskAction

plugins {
    alias(libs.plugins.ninegrid.android.library)
    alias(libs.plugins.ninegrid.android.compose)
    alias(libs.plugins.ninegrid.android.hilt)
    alias(libs.plugins.kotlin.serialization)
}

/**
 * Variant-aware Gradle task copying the canonical cross-platform `shared/academy/lessons.json`
 * into generated Android assets (`academy_lessons.json`) so Web and Android share one verified
 * 23-lesson source of truth.
 */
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
    namespace = "dev.ninegrid.sudoku.feature.academy"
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
    implementation(projects.core.data)
    implementation(projects.core.ui)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.hilt.lifecycle.viewmodel.compose)
    implementation(libs.kotlinx.serialization.json)

    testImplementation(projects.core.testing)
    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)
}
