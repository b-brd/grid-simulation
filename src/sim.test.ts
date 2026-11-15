import { describe, it, expect } from 'vitest'
import { createGrid, maxRunThrough, EMPTY, FILLED, BLOCKED, runTrial, createBatchRunner, probabilityFour } from './sim'
import type { SimConfig } from './sim'
import { mulberry32 } from './rng'

function config(over: Partial<SimConfig> = {}): SimConfig {
  return { size: 5, blocked: [], fourLen: 4, fiveLen: 5, ...over }
}

describe('createGrid', () => {
  it('creates a size*size grid of EMPTY cells', () => {
    const grid = createGrid(config({ size: 4 }))
    expect(grid.length).toBe(16)
    expect(Array.from(grid).every((c) => c === EMPTY)).toBe(true)
  })

  it('marks blocked cells', () => {
    const grid = createGrid(config({ size: 4, blocked: [5, 9] }))
    expect(grid[5]).toBe(BLOCKED)
    expect(grid[9]).toBe(BLOCKED)
    expect(grid[0]).toBe(EMPTY)
  })
})

describe('maxRunThrough', () => {
  const size = 5

  it('returns 0 for a cell that is not filled', () => {
    const grid = createGrid(config())
    expect(maxRunThrough(grid, size, 0, true)).toBe(0)
  })

  it('counts a horizontal run through the cell', () => {
    const grid = createGrid(config())
    // fill row 1, columns 1..3  -> indices 6,7,8
    grid[6] = FILLED
    grid[7] = FILLED
    grid[8] = FILLED
    expect(maxRunThrough(grid, size, 7, true)).toBe(3)
  })

  it('counts a vertical run through the cell', () => {
    const grid = createGrid(config())
    // fill column 2, rows 0..2 -> indices 2,7,12
    grid[2] = FILLED
    grid[7] = FILLED
    grid[12] = FILLED
    expect(maxRunThrough(grid, size, 7, false)).toBe(3)
  })

  it('does not run past a blocked cell', () => {
    const grid = createGrid(config({ blocked: [7] }))
    // row 1: fill 5,6 then 8,9 — blocked at 7 splits them
    grid[5] = FILLED
    grid[6] = FILLED
    grid[8] = FILLED
    grid[9] = FILLED
    expect(maxRunThrough(grid, size, 6, true)).toBe(2)
    expect(maxRunThrough(grid, size, 8, true)).toBe(2)
  })

  it('does not wrap across row boundaries', () => {
    const grid = createGrid(config())
    // index 4 is last cell of row 0; index 5 is first cell of row 1
    grid[4] = FILLED
    grid[5] = FILLED
    expect(maxRunThrough(grid, size, 4, true)).toBe(1)
    expect(maxRunThrough(grid, size, 5, true)).toBe(1)
  })

  it('does not wrap across column boundaries (top and bottom edge cells)', () => {
    const grid = createGrid(config())
    // Fill all of column 2 top to bottom: indices 2, 7, 12, 17, 22.
    const col = 2
    const filled: number[] = []
    for (let r = 0; r < size; r++) filled.push(r * size + col)
    for (let i = 0; i < filled.length; i++) grid[filled[i]] = FILLED

    const top = filled[0]
    const bottom = filled[filled.length - 1]
    // The vertical scan guards (r >= 0 going up, r < size going down) must
    // stop the scan exactly at the grid edge rather than reading whatever
    // memory a negative or overflowing index happens to land on.
    expect(maxRunThrough(grid, size, top, false)).toBe(size)
    expect(maxRunThrough(grid, size, bottom, false)).toBe(size)
  })
})

describe('runTrial', () => {
  it('is deterministic for a given seed', () => {
    const cfg = config({ size: 8 })
    const a = runTrial(cfg, mulberry32(123))
    const b = runTrial(cfg, mulberry32(123))
    expect(a.outcome).toBe(b.outcome)
    expect(a.firedAt).toBe(b.firedAt)
    expect(Array.from(a.order)).toEqual(Array.from(b.order))
  })

  it('always yields "four" on a 4x4 grid where no 5-run can exist', () => {
    const cfg = config({ size: 4, blocked: [] })
    for (let seed = 0; seed < 50; seed++) {
      expect(runTrial(cfg, mulberry32(seed)).outcome).toBe('four')
    }
  })

  it('always yields "five" when every row is split below fourLen', () => {
    // 6x6, column 2 fully blocked -> row segments of 2 and 3, never 4.
    // Columns 0,1,3,4,5 are 6 tall -> a vertical 5-run is inevitable.
    const blocked = [2, 8, 14, 20, 26, 32]
    const cfg = config({ size: 6, blocked })
    for (let seed = 0; seed < 50; seed++) {
      expect(runTrial(cfg, mulberry32(seed)).outcome).toBe('five')
    }
  })

  it('reports firedAt as a valid index into order', () => {
    const cfg = config({ size: 8 })
    const result = runTrial(cfg, mulberry32(7))
    expect(result.firedAt).toBeGreaterThanOrEqual(0)
    expect(result.firedAt).toBeLessThan(result.order.length)
  })

  it('excludes blocked cells from the fill order', () => {
    const cfg = config({ size: 5, blocked: [0, 1, 2] })
    const result = runTrial(cfg, mulberry32(3))
    expect(result.order.length).toBe(25 - 3)
    expect(Array.from(result.order)).not.toContain(0)
    expect(Array.from(result.order)).not.toContain(1)
    expect(Array.from(result.order)).not.toContain(2)
  })

  it('resolves the four-vs-five tie in favor of "four" (four is checked first)', () => {
    // 5x5 grid, everything blocked except row 0 (indices 0-4 free). Built
    // programmatically as "every index from size..size*size-1" rather than
    // listing 20 numbers by hand.
    //
    // With only one row free, a vertical run can never exceed 1 cell, so the
    // only way to ever reach fiveLen is horizontally. And because only 5
    // cells are free in total, the horizontal run can jump straight from
    // below fourLen (4) to fiveLen (5) in a single fill: whenever the last
    // free cell in the row happens to bridge two already-filled segments
    // (e.g. segments of length 2 and 2, or 1 and 3), the run through that
    // cell goes from <4 to exactly 5 in one step, satisfying both the
    // fourLen and fiveLen conditions simultaneously.
    //
    // That is precisely the tie the implementation's checking order must
    // resolve: `runTrial` checks `h >= fourLen` before `h >= fiveLen`, so a
    // fill satisfying both must be reported as 'four'. Swapping the check
    // order (five before four) would report 'five' for every seed whose
    // fill order produces this bridging pattern -- which is most of them.
    const size = 5
    const blocked: number[] = []
    for (let i = size; i < size * size; i++) blocked.push(i)
    const cfg = config({ size, blocked })
    for (let seed = 0; seed < 50; seed++) {
      expect(runTrial(cfg, mulberry32(seed)).outcome).toBe('four')
    }
  })
})

describe('createBatchRunner', () => {
  it('accumulates trials up to the target and then reports done', () => {
    const runner = createBatchRunner(config({ size: 6 }), 1, 40)
    while (!runner.done) runner.step(50)
    expect(runner.stats.trials).toBe(40)
    expect(runner.done).toBe(true)
  })

  it('keeps outcome counts summing to the trial count', () => {
    const runner = createBatchRunner(config({ size: 6 }), 2, 30)
    while (!runner.done) runner.step(50)
    const s = runner.stats
    expect(s.four + s.five + s.neither).toBe(s.trials)
  })

  it('is deterministic for a given seed', () => {
    const a = createBatchRunner(config({ size: 6 }), 7, 25)
    const b = createBatchRunner(config({ size: 6 }), 7, 25)
    while (!a.done) a.step(50)
    while (!b.done) b.step(50)
    expect(a.stats).toEqual(b.stats)
  })

  it('never exceeds the target trial count', () => {
    const runner = createBatchRunner(config({ size: 4 }), 3, 10)
    runner.step(1000)
    expect(runner.stats.trials).toBe(10)
  })

  it('reports probability 1 on a 4x4 grid where "four" is certain', () => {
    const runner = createBatchRunner(config({ size: 4 }), 11, 20)
    while (!runner.done) runner.step(50)
    expect(probabilityFour(runner.stats)).toBe(1)
  })

  it('returns a fresh snapshot on each stats access', () => {
    const runner = createBatchRunner(config({ size: 5 }), 5, 5)
    runner.step(1000)
    const snap1 = runner.stats
    const snap2 = runner.stats
    expect(snap1).not.toBe(snap2)
    expect(snap1).toEqual(snap2)
  })

  it('does not corrupt runner state when a snapshot is mutated', () => {
    const runner = createBatchRunner(config({ size: 5 }), 6, 10)
    runner.step(1000)
    const snap = runner.stats
    snap.trials = 999
    const snap2 = runner.stats
    expect(snap2.trials).not.toBe(999)
    expect(snap2.trials).toBe(10)
  })
})

describe('probabilityFour', () => {
  it('returns 0 when no trials have run', () => {
    expect(probabilityFour({ trials: 0, four: 0, five: 0, neither: 0 })).toBe(0)
  })

  it('returns the four-outcome share', () => {
    expect(probabilityFour({ trials: 4, four: 3, five: 1, neither: 0 })).toBe(0.75)
  })
})
