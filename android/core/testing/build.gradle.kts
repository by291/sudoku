plugins {
    alias(libs.plugins.ninegrid.android.library)
}

android {
    namespace = "dev.ninegrid.sudoku.core.testing"
}

dependencies {
    api(projects.core.data)
    api(libs.kotlinx.coroutines.core)
}
