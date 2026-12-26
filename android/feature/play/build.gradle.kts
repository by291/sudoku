plugins {
    alias(libs.plugins.ninegrid.android.library)
    alias(libs.plugins.ninegrid.android.compose)
    alias(libs.plugins.ninegrid.android.hilt)
}

android {
    namespace = "dev.ninegrid.sudoku.feature.play"
}

dependencies {
    implementation(projects.core.model)
    implementation(projects.core.engine)
    implementation(projects.core.data)
    implementation(projects.core.ui)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.hilt.lifecycle.viewmodel.compose)

    testImplementation(projects.core.testing)
    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)
    testImplementation(libs.androidx.datastore.preferences)
}
