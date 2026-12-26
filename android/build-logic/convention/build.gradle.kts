import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    `kotlin-dsl`
}

group = "dev.ninegrid.sudoku.buildlogic"

java {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
}

kotlin {
    compilerOptions {
        jvmTarget = JvmTarget.JVM_17
    }
}

dependencies {
    compileOnly(libs.android.gradlePlugin)
    compileOnly(libs.kotlin.gradlePlugin)
    compileOnly(libs.compose.gradlePlugin)
    compileOnly(libs.ksp.gradlePlugin)
    compileOnly(libs.hilt.gradlePlugin)
}

gradlePlugin {
    plugins {
        register("androidApplication") {
            id = "ninegrid.android.application"
            implementationClass = "NineGridAndroidApplicationConventionPlugin"
        }
        register("androidLibrary") {
            id = "ninegrid.android.library"
            implementationClass = "NineGridAndroidLibraryConventionPlugin"
        }
        register("androidCompose") {
            id = "ninegrid.android.compose"
            implementationClass = "NineGridAndroidComposeConventionPlugin"
        }
        register("androidHilt") {
            id = "ninegrid.android.hilt"
            implementationClass = "NineGridAndroidHiltConventionPlugin"
        }
        register("jvmLibrary") {
            id = "ninegrid.jvm.library"
            implementationClass = "NineGridJvmLibraryConventionPlugin"
        }
    }
}
