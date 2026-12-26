package dev.ninegrid.sudoku.core.model

/**
 * Pure multi-variant Sudoku geometry, peer derivation, conflict detection, and candidate math.
 *
 * Mirrors `web/src/lib/conflicts.ts` so cell highlights, auto-pruned pencil notes, conflict
 * indicators, and Academy candidate masks match the Web client identically across all 5 variants.
 */
object BoardGeometry {
    private val KNIGHT_OFFSETS: Array<IntArray> =
        arrayOf(
            intArrayOf(-2, -1),
            intArrayOf(-2, 1),
            intArrayOf(-1, -2),
            intArrayOf(-1, 2),
            intArrayOf(1, -2),
            intArrayOf(1, 2),
            intArrayOf(2, -1),
            intArrayOf(2, 1),
        )

    /** Returns the 0..8 region index for [cell], honoring irregular [regions] on Jigsaw boards. */
    fun regionOf(
        cell: Int,
        regions: List<Int>?,
    ): Int {
        if (regions != null && regions.size == 81) {
            return regions[cell]
        }

        val row = cell / 9
        val col = cell % 9
        return (row / 3) * 3 + (col / 3)
    }

    /** Precomputed chess knight-move neighbor indices for all 81 cells. */
    val KNIGHT_PEER_TABLE: Array<IntArray> =
        Array(81) { cell ->
            val row = cell / 9
            val col = cell % 9
            val tmp = IntArray(8)
            var count = 0

            for (offset in KNIGHT_OFFSETS) {
                val nr = row + offset[0]
                val nc = col + offset[1]
                if (nr in 0..8 && nc in 0..8) {
                    tmp[count++] = nr * 9 + nc
                }
            }

            tmp.copyOf(count)
        }

    /** Returns all cells reachable via a single chess knight jump from [cell]. */
    fun getKnightPeers(cell: Int): Set<Int> {
        val arr = KNIGHT_PEER_TABLE.getOrNull(cell) ?: return emptySet()
        val out = LinkedHashSet<Int>(arr.size)
        for (p in arr) out.add(p)
        return out
    }

    /**
     * Precomputes an 81-entry flat peer lookup table (`Array<IntArray>`) for `(variant, regions, cages)`
     * so interactive board selection and drag scrubbing never allocate per-tap `LinkedHashSet`s.
     */
    fun buildPeerTable(
        variant: VariantKind,
        regions: List<Int>? = null,
        cages: List<Cage> = emptyList(),
    ): Array<IntArray> {
        val jigsawBuckets: Array<IntArray>? =
            if (variant == VariantKind.Jigsaw && regions != null && regions.size == 81) {
                val counts = IntArray(9)
                for (i in 0 until 81) {
                    val r = regions[i].coerceIn(0, 8)
                    counts[r]++
                }
                val buckets = Array(9) { IntArray(counts[it]) }
                val cursors = IntArray(9)
                for (i in 0 until 81) {
                    val r = regions[i].coerceIn(0, 8)
                    buckets[r][cursors[r]++] = i
                }
                buckets
            } else {
                null
            }

        val killerByCell: Array<List<Int>?>? =
            if (variant == VariantKind.Killer && cages.isNotEmpty()) {
                arrayOfNulls<List<Int>>(81).also { table ->
                    for (cage in cages) {
                        for (idx in cage.cells) {
                            if (idx in 0..80) table[idx] = cage.cells
                        }
                    }
                }
            } else {
                null
            }

        val seen = BooleanArray(81)
        val buffer = IntArray(40)

        return Array(81) { cell ->
            seen.fill(false)
            seen[cell] = true
            var count = 0

            fun addPeer(p: Int) {
                if (p in 0..80 && !seen[p]) {
                    seen[p] = true
                    buffer[count++] = p
                }
            }

            val row = cell / 9
            val col = cell % 9

            for (i in 0 until 9) {
                addPeer(row * 9 + i)
                addPeer(i * 9 + col)
            }

            if (jigsawBuckets != null && regions != null) {
                val bucket = jigsawBuckets[regions[cell].coerceIn(0, 8)]
                for (member in bucket) addPeer(member)
            } else {
                val boxRow = (row / 3) * 3
                val boxCol = (col / 3) * 3
                for (dr in 0 until 3) {
                    for (dc in 0 until 3) {
                        addPeer((boxRow + dr) * 9 + (boxCol + dc))
                    }
                }
            }

            if (variant == VariantKind.Diagonal) {
                if (row == col) {
                    for (i in 0 until 9) addPeer(i * 9 + i)
                }
                if (row + col == 8) {
                    for (i in 0 until 9) addPeer(i * 9 + (8 - i))
                }
            }

            if (variant == VariantKind.AntiKnight) {
                for (kp in KNIGHT_PEER_TABLE[cell]) addPeer(kp)
            }

            if (killerByCell != null) {
                val cageCells = killerByCell[cell]
                if (cageCells != null) {
                    for (other in cageCells) addPeer(other)
                }
            }

            buffer.copyOf(count)
        }
    }

    /**
     * Returns all distinct peer cells constrained against [cell] under [variant], excluding [cell]
     * itself (rows, columns, 3×3 or Jigsaw regions, diagonals, Killer cages, and Anti-Knight jumps).
     */
    fun getPeerCells(
        variant: VariantKind,
        cell: Int,
        regions: List<Int>? = null,
        cages: List<Cage> = emptyList(),
    ): Set<Int> {
        val peers = LinkedHashSet<Int>(32)
        val row = cell / 9
        val col = cell % 9

        // Row and column peers.
        for (i in 0 until 9) {
            peers.add(row * 9 + i)
            peers.add(i * 9 + col)
        }

        // Standard 3×3 box or irregular Jigsaw region peers.
        if (variant == VariantKind.Jigsaw && regions != null && regions.size == 81) {
            val targetRegion = regions[cell]
            for (i in 0 until 81) {
                if (regions[i] == targetRegion) {
                    peers.add(i)
                }
            }
        } else {
            val boxRow = (row / 3) * 3
            val boxCol = (col / 3) * 3
            for (dr in 0 until 3) {
                for (dc in 0 until 3) {
                    peers.add((boxRow + dr) * 9 + (boxCol + dc))
                }
            }
        }

        // Main diagonal and anti-diagonal peers.
        if (variant == VariantKind.Diagonal) {
            if (row == col) {
                for (i in 0 until 9) {
                    peers.add(i * 9 + i)
                }
            }
            if (row + col == 8) {
                for (i in 0 until 9) {
                    peers.add(i * 9 + (8 - i))
                }
            }
        }

        // Chess knight peers.
        if (variant == VariantKind.AntiKnight) {
            peers.addAll(getKnightPeers(cell))
        }

        // Killer cage intra-cage uniqueness peers.
        if (variant == VariantKind.Killer) {
            for (cage in cages) {
                if (cell in cage.cells) {
                    peers.addAll(cage.cells)
                }
            }
        }

        peers.remove(cell)
        return peers
    }

    /** Convenience overload deriving variant geometry directly from a [Puzzle]. */
    fun getPeerCells(
        puzzle: Puzzle,
        cell: Int,
    ): Set<Int> =
        getPeerCells(
            variant = puzzle.variant,
            cell = cell,
            regions = puzzle.regions,
            cages = puzzle.cages,
        )

    /**
     * Finds every cell currently violating any rule of [variant] on [values]:
     * - Duplicate non-zero digits among any pair of peers (row, col, box/Jigsaw region, diagonals,
     *   Anti-Knight jumps, and Killer cages);
     * - Killer cage sum overflow (partial sum > target) or mismatched full-cage sum.
     *
     * Uses flat O(81) index tracking rather than calling [getPeerCells] 81 times so digit entry
     * stays allocation-light on the UI thread.
     */
    fun findConflictCells(
        variant: VariantKind,
        values: IntArray,
        regions: List<Int>? = null,
        cages: List<Cage> = emptyList(),
    ): Set<Int> {
        val conflicted = BooleanArray(81)

        // Track the first cell index seen for each digit (1..9) inside a house; -1 = unseen.
        val firstSeen = IntArray(10)

        // 1. Row uniqueness
        for (r in 0 until 9) {
            firstSeen.fill(-1)
            val base = r * 9
            for (c in 0 until 9) {
                val cell = base + c
                val d = values[cell]
                if (d !in 1..9) continue
                val prev = firstSeen[d]
                if (prev >= 0) {
                    conflicted[prev] = true
                    conflicted[cell] = true
                } else {
                    firstSeen[d] = cell
                }
            }
        }

        // 2. Column uniqueness
        for (c in 0 until 9) {
            firstSeen.fill(-1)
            for (r in 0 until 9) {
                val cell = r * 9 + c
                val d = values[cell]
                if (d !in 1..9) continue
                val prev = firstSeen[d]
                if (prev >= 0) {
                    conflicted[prev] = true
                    conflicted[cell] = true
                } else {
                    firstSeen[d] = cell
                }
            }
        }

        // 3. 3×3 box or irregular Jigsaw region uniqueness
        if (variant == VariantKind.Jigsaw && regions != null && regions.size == 81) {
            // 9 regions × 10 digits flat table avoids nested allocations.
            val regionSeen = IntArray(90) { -1 }
            for (cell in 0 until 81) {
                val d = values[cell]
                if (d !in 1..9) continue
                val reg = regions[cell].coerceIn(0, 8)
                val slot = reg * 10 + d
                val prev = regionSeen[slot]
                if (prev >= 0) {
                    conflicted[prev] = true
                    conflicted[cell] = true
                } else {
                    regionSeen[slot] = cell
                }
            }
        } else {
            for (br in 0 until 3) {
                for (bc in 0 until 3) {
                    firstSeen.fill(-1)
                    val r0 = br * 3
                    val c0 = bc * 3
                    for (dr in 0 until 3) {
                        val rowBase = (r0 + dr) * 9 + c0
                        for (dc in 0 until 3) {
                            val cell = rowBase + dc
                            val d = values[cell]
                            if (d !in 1..9) continue
                            val prev = firstSeen[d]
                            if (prev >= 0) {
                                conflicted[prev] = true
                                conflicted[cell] = true
                            } else {
                                firstSeen[d] = cell
                            }
                        }
                    }
                }
            }
        }

        // 4. Main & anti-diagonal uniqueness
        if (variant == VariantKind.Diagonal) {
            firstSeen.fill(-1)
            for (i in 0 until 9) {
                val cell = i * 9 + i
                val d = values[cell]
                if (d !in 1..9) continue
                val prev = firstSeen[d]
                if (prev >= 0) {
                    conflicted[prev] = true
                    conflicted[cell] = true
                } else {
                    firstSeen[d] = cell
                }
            }

            firstSeen.fill(-1)
            for (i in 0 until 9) {
                val cell = i * 9 + (8 - i)
                val d = values[cell]
                if (d !in 1..9) continue
                val prev = firstSeen[d]
                if (prev >= 0) {
                    conflicted[prev] = true
                    conflicted[cell] = true
                } else {
                    firstSeen[d] = cell
                }
            }
        }

        // 5. Anti-Knight jump uniqueness (check 4 forward offsets only to avoid duplicate pairs)
        if (variant == VariantKind.AntiKnight) {
            for (r in 0 until 9) {
                for (c in 0 until 9) {
                    val cell = r * 9 + c
                    val d = values[cell]
                    if (d !in 1..9) continue

                    for (offset in KNIGHT_OFFSETS) {
                        val nr = r + offset[0]
                        val nc = c + offset[1]
                        if (nr in 0..8 && nc in 0..8) {
                            val peer = nr * 9 + nc
                            if (peer > cell && values[peer] == d) {
                                conflicted[cell] = true
                                conflicted[peer] = true
                            }
                        }
                    }
                }
            }
        }

        // 6. Killer cage intra-cage uniqueness + arithmetic sum violation
        if (variant == VariantKind.Killer) {
            for (cage in cages) {
                var sum = 0
                var filledCount = 0
                firstSeen.fill(-1)

                for (idx in cage.cells) {
                    val d = values[idx]
                    if (d in 1..9) {
                        sum += d
                        filledCount += 1
                        val prev = firstSeen[d]
                        if (prev >= 0) {
                            conflicted[prev] = true
                            conflicted[idx] = true
                        } else {
                            firstSeen[d] = idx
                        }
                    }
                }

                val isFull = filledCount == cage.cells.size
                if (sum > cage.sum || (isFull && sum != cage.sum)) {
                    for (idx in cage.cells) {
                        if (values[idx] != 0) {
                            conflicted[idx] = true
                        }
                    }
                }
            }
        }

        val result = HashSet<Int>()
        for (i in 0 until 81) {
            if (conflicted[i]) result.add(i)
        }
        return result
    }

    /** Convenience overload accepting `List<Int>` values and a [Puzzle]. */
    fun findConflictCells(
        puzzle: Puzzle,
        values: List<Int>,
    ): Set<Int> =
        findConflictCells(
            variant = puzzle.variant,
            values = values.toIntArray(),
            regions = puzzle.regions,
            cages = puzzle.cages,
        )

    /**
     * Computes 9-bit candidate masks (`bit (d - 1)` for digit `d in 1..9`) for every empty cell
     * under [variant], optionally substituting explicit [overrides] for narrowed Academy states.
     */
    fun computeCandidateMasks(
        variant: VariantKind,
        board: IntArray,
        regions: List<Int>? = null,
        cages: List<Cage> = emptyList(),
        overrides: Map<Int, List<Int>> = emptyMap(),
    ): IntArray {
        val masks = IntArray(81)

        for (cell in 0 until 81) {
            if (board[cell] != 0) continue

            val customDigits = overrides[cell]
            if (customDigits != null) {
                var mask = 0
                for (digit in customDigits) {
                    if (digit in 1..9) {
                        mask = mask or (1 shl (digit - 1))
                    }
                }
                masks[cell] = mask
                continue
            }

            var used = 0
            for (peer in getPeerCells(variant, cell, regions, cages)) {
                val digit = board[peer]
                if (digit in 1..9) {
                    used = used or (1 shl (digit - 1))
                }
            }

            masks[cell] = 0x1FF and used.inv()
        }

        return masks
    }

    /** Convenience overload accepting a [Puzzle] and `List<Int>` board values. */
    fun computeCandidateMasks(
        puzzle: Puzzle,
        values: List<Int>,
    ): List<Int> =
        computeCandidateMasks(
            variant = puzzle.variant,
            board = values.toIntArray(),
            regions = puzzle.regions,
            cages = puzzle.cages,
        ).toList()

    /** Parses an 81-character Sudoku board string (`0` or `.` for empty cells) into `List<Int>`. */
    fun parseBoardString(raw: String): List<Int> {
        val digits = ArrayList<Int>(81)

        for (ch in raw) {
            when {
                ch in '1'..'9' -> digits.add(ch - '0')
                ch == '0' || ch == '.' -> digits.add(0)
            }
        }

        require(digits.size == 81) { "Expected 81 board cells, got ${digits.size}" }
        return digits
    }

    /** Returns true when a session contains at least one player-entered digit or pencil mark. */
    fun hasSessionProgress(
        givens: List<Int>,
        values: List<Int>,
        notes: List<Int>,
    ): Boolean {
        for (i in 0 until 81) {
            if ((givens[i] == 0 && values[i] != 0) || notes[i] != 0) {
                return true
            }
        }

        return false
    }

    /** Computes rounded completion percentage (`0..100`) of player-filled empty cells. */
    fun computeProgressPct(
        givens: List<Int>,
        values: List<Int>,
    ): Int {
        var emptyTotal = 0
        var filledCount = 0

        for (i in 0 until 81) {
            if (givens[i] == 0) {
                emptyTotal += 1
                if (values[i] != 0) {
                    filledCount += 1
                }
            }
        }

        if (emptyTotal == 0) return 100
        return ((filledCount * 100.0) / emptyTotal).toInt().coerceIn(0, 100)
    }
}
