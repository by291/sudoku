import com.android.build.api.dsl.ApplicationExtension
import org.gradle.api.JavaVersion
import org.gradle.api.Plugin
import org.gradle.api.Project
import org.gradle.kotlin.dsl.configure

/**
 * Configures the NineGrid `:app` Android application module with SDK 26..35 defaults
 * and uniform Java/Kotlin 17 compilation targets.
 */
class NineGridAndroidApplicationConventionPlugin : Plugin<Project> {
    override fun apply(target: Project) =
        with(target) {
            pluginManager.apply("com.android.application")

            extensions.configure<ApplicationExtension> {
                compileSdk {
                    version =
                        release(37) {
                            minorApiLevel = 1
                        }
                }

                defaultConfig {
                    minSdk = 26
                    targetSdk = 35
                }

                compileOptions {
                    sourceCompatibility = JavaVersion.VERSION_17
                    targetCompatibility = JavaVersion.VERSION_17
                }

                packaging {
                    resources {
                        excludes += "/META-INF/{AL2.0,LGPL2.1}"
                    }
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
