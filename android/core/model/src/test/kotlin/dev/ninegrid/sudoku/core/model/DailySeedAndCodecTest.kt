package dev.ninegrid.sudoku.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.LocalDate

class DailySeedAndCodecTest {
    @Test
    fun `daily seed golden vectors match Rust sudoku-core and Web dailySeed`() {
        data class Vector(
            val date: String,
            val expectedVariant: VariantKind,
            val expectedFeaturedSeed: Long,
            val expectedKillerExpertSeed: Long,
        )

        val vectors =
            listOf(
                Vector("2026-01-01", VariantKind.Classic, 546_568_534_011_506L, 1_074_510_690_744_134L),
                Vector("2026-12-25", VariantKind.Jigsaw, 872_957_899_932_383L, 387_408_187_757_268L),
                Vector("2026-12-26", VariantKind.AntiKnight, 448_607_352_125_436L, 510_430_019_604_473L),
            )

        for (v in vectors) {
            val (variant, difficulty) = DailySeed.featuredVariant(v.date)
            assertEquals("Featured variant for ${v.date}", v.expectedVariant, variant)
            assertEquals(Difficulty.Medium, difficulty)

            val featuredSeed = DailySeed.computeSeed(v.date, variant, difficulty)
            assertEquals("Featured seed for ${v.date}", v.expectedFeaturedSeed, featuredSeed)

            val killerExpertSeed = DailySeed.computeSeed(v.date, VariantKind.Killer, Difficulty.Expert)
            assertEquals("Killer Expert seed for ${v.date}", v.expectedKillerExpertSeed, killerExpertSeed)
        }
    }

    @Test
    fun `seed codec parses plain digits and share text while rejecting invalid or overflow inputs`() {
        assertEquals(20261226L, SeedCodec.parseCustomSeed("20261226"))
        assertEquals(20261226L, SeedCodec.parseCustomSeed("  #20261226  "))
        assertEquals(
            448_607_352_125_436L,
            SeedCodec.parseCustomSeed("NineGrid · 无马步数独（进阶）#448607352125436"),
        )
        assertEquals(SeedCodec.MAX_SAFE_SEED, SeedCodec.parseCustomSeed(SeedCodec.MAX_SAFE_SEED.toString()))

        // Reject zero, negative, overflow (> 2^50 - 1), and arbitrary garbage.
        assertNull(SeedCodec.parseCustomSeed(""))
        assertNull(SeedCodec.parseCustomSeed("0"))
        assertNull(SeedCodec.parseCustomSeed("-42"))
        assertNull(SeedCodec.parseCustomSeed((SeedCodec.MAX_SAFE_SEED + 1L).toString()))
        assertNull(SeedCodec.parseCustomSeed("999999999999999999999999"))
        assertNull(SeedCodec.parseCustomSeed("NineGrid · 没有编号"))

        assertEquals(
            "NineGrid · 杀手数独（进阶）#123456789",
            SeedCodec.formatShareText(VariantKind.Killer, Difficulty.Medium, 123_456_789L),
        )
    }

    @Test
    fun `clock and date formatting helpers produce canonical strings`() {
        assertEquals("00:00", DailySeed.formatClock(0))
        assertEquals("04:05", DailySeed.formatClock(245))
        assertEquals("12.26", DailySeed.formatShortDate("2026-12-26"))

        val dates = DailySeed.recentDateStrings(3, LocalDate.of(2026, 12, 26))
        assertEquals(listOf("2026-12-24", "2026-12-25", "2026-12-26"), dates)
    }
}
