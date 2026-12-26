import com.android.build.api.dsl.LibraryExtension
import org.gradle.api.JavaVersion
import org.gradle.api.Plugin
import org.gradle.api.Project
import org.gradle.kotlin.dsl.configure

/**
 * Configures Android library modules (`:core:*` and `:feature:*`) with SDK 26..35 defaults
 * and uniform Java/Kotlin 17 compilation targets.
 */
class NineGridAndroidLibraryConventionPlugin : Plugin<Project> {
    override fun apply(target: Project) =
        with(target) {
            pluginManager.apply("com.android.library")

            extensions.configure<LibraryExtension> {
                compileSdk {
                    version =
                        release(37) {
                            minorApiLevel = 1
                        }
                }

                defaultConfig {
                    minSdk = 26
                    if (file("consumer-rules.pro").exists()) {
                        consumerProguardFiles("consumer-rules.pro")
                    }
                }

                compileOptions {
                    sourceCompatibility = JavaVersion.VERSION_17
                    targetCompatibility = JavaVersion.VERSION_17
                }

                // Fail builds on genuine Android Lint errors while ignoring offline dependency-update nags.
                lint {
                    abortOnError = true
                    checkReleaseBuilds = false
                    disable += setOf("AndroidGradlePluginVersion", "GradleDependency", "NewerVersionAvailable")
                }
            }

            configureKotlinJvmTarget()
        }
}
