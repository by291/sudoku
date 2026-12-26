package dev.ninegrid.sudoku.core.data.db

import androidx.room.TypeConverter
import dev.ninegrid.sudoku.core.model.Difficulty
import dev.ninegrid.sudoku.core.model.MatchOutcome
import dev.ninegrid.sudoku.core.model.VariantKind

/**
 * Room type converters persisting domain enums as canonical Kotlin enum names so DAOs and
 * entities operate on strongly-typed values instead of raw strings.
 */
class NineGridTypeConverters {
    @TypeConverter
    fun fromVariantKind(value: VariantKind): String = value.name

    @TypeConverter
    fun toVariantKind(raw: String): VariantKind = enumValueOf(raw)

    @TypeConverter
    fun fromDifficulty(value: Difficulty): String = value.name

    @TypeConverter
    fun toDifficulty(raw: String): Difficulty = enumValueOf(raw)

    @TypeConverter
    fun fromMatchOutcome(value: MatchOutcome): String = value.name

    @TypeConverter
    fun toMatchOutcome(raw: String): MatchOutcome = enumValueOf(raw)
}
