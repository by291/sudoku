package dev.ninegrid.sudoku.core.data.preferences

import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import dev.ninegrid.sudoku.core.model.ThemeMode
import dev.ninegrid.sudoku.core.model.UserPreferences
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Reactive Preferences DataStore wrapper managing Android-native display and tactile settings.
 */
@Singleton
class UserPreferencesDataSource
    @Inject
    constructor(
        private val dataStore: DataStore<Preferences>,
    ) {
        private object Keys {
            val THEME_MODE = stringPreferencesKey("theme_mode")
            val HAPTICS_ENABLED = booleanPreferencesKey("haptics_enabled")
            val KEEP_SCREEN_ON = booleanPreferencesKey("keep_screen_on")
            val CONFLICT_HIGHLIGHT = booleanPreferencesKey("conflict_highlight_enabled")
            val DIGIT_LOCK_ENABLED = booleanPreferencesKey("digit_lock_enabled")
        }

        /** Stream of current [UserPreferences] emitting whenever any preference changes. */
        val preferencesFlow: Flow<UserPreferences> =
            dataStore.data.map { prefs ->
                val rawTheme = prefs[Keys.THEME_MODE]
                val theme = ThemeMode.entries.firstOrNull { it.name == rawTheme } ?: ThemeMode.System

                UserPreferences(
                    themeMode = theme,
                    hapticsEnabled = prefs[Keys.HAPTICS_ENABLED] ?: true,
                    keepScreenOn = prefs[Keys.KEEP_SCREEN_ON] ?: false,
                    conflictHighlightEnabled = prefs[Keys.CONFLICT_HIGHLIGHT] ?: true,
                    digitLockEnabled = prefs[Keys.DIGIT_LOCK_ENABLED] ?: true,
                )
            }

        suspend fun setThemeMode(mode: ThemeMode) {
            dataStore.edit { it[Keys.THEME_MODE] = mode.name }
        }

        suspend fun setHapticsEnabled(enabled: Boolean) {
            dataStore.edit { it[Keys.HAPTICS_ENABLED] = enabled }
        }

        suspend fun setKeepScreenOn(enabled: Boolean) {
            dataStore.edit { it[Keys.KEEP_SCREEN_ON] = enabled }
        }

        suspend fun setConflictHighlightEnabled(enabled: Boolean) {
            dataStore.edit { it[Keys.CONFLICT_HIGHLIGHT] = enabled }
        }

        suspend fun setDigitLockEnabled(enabled: Boolean) {
            dataStore.edit { it[Keys.DIGIT_LOCK_ENABLED] = enabled }
        }
    }
