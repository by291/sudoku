plugins {
    alias(libs.plugins.ninegrid.android.library)
    alias(libs.plugins.ninegrid.android.compose)
}

android {
    namespace = "dev.ninegrid.sudoku.core.ui"
}

dependencies {
    api(projects.core.model)
    api(libs.androidx.compose.material.icons.extended)
    implementation(libs.androidx.core.ktx)

    testImplementation(libs.junit)
}
