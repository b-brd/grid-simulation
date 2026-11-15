import type { Rng } from './rng'
import { shuffle, mulberry32 } from './rng'

export const EMPTY = 0
export const FILLED = 1
export const BLOCKED = 2

export type SimConfig = {
  /** Grid is size x size. */
  size: number
  /** Cell indices (row * size + col) that can never be filled. */
  blocked: number[]
  /** Horizontal run length that wins the race. */
  fourLen: number
  /** Run length (horizontal or vertical) that loses the race. */
  fiveLen: number
}

export function createGrid(config: SimConfig): Uint8Array {
  const grid = new Uint8Array(config.size * config.size)
  for (let i = 0; i < config.blocked.length; i++) {
    grid[config.blocked[i]] = BLOCKED
  }
  return grid
}

/**
 * Length of the contiguous FILLED run containing `index` along one axis.
 * Returns 0 when the cell itself is not FILLED.
 */
export function maxRunThrough(
  grid: Uint8Array,
  size: number,
  index: number,
  horizontal: boolean
): number {
  if (grid[index] !== FILLED) return 0

  const row = Math.floor(index / size)
  const col = index % size
  let len = 1

  if (horizontal) {
    for (let c = col - 1; c >= 0 && grid[row * size + c] === FILLED; c--) len++
    for (let c = col + 1; c < size && grid[row * size + c] === FILLED; c++) len++
  } else {
    for (let r = row - 1; r >= 0 && grid[r * size + col] === FILLED; r--) len++
    for (let r = row + 1; r < size && grid[r * size + col] === FILLED; r++) len++
  }

  return len
}

export type Outcome = 'four' | 'five' | 'neither'

export type TrialResult = {
  outcome: Outcome
  /** Cell indices in the order they were filled. */
  order: Int32Array
  /** Index into `order` where the outcome was decided; -1 when 'neither'. */
  firedAt: number
}

/**
 * Run one trial: fill every free cell in a uniformly random order, stopping at
 * the first cell that completes a horizontal run of `fourLen` ('four') or a
 * horizontal/vertical run of `fiveLen` ('five'). 'four' is checked first and
 * therefore wins ties.
 */
export function runTrial(config: SimConfig, rng: Rng): TrialResult {
  const size = config.size
  const grid = createGrid(config)

  const free: number[] = []
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] === EMPTY) free.push(i)
  }
  shuffle(free, rng)
  const order = Int32Array.from(free)

  for (let k = 0; k < order.length; k++) {
    const index = order[k]
    grid[index] = FILLED

    const h = maxRunThrough(grid, size, index, true)
    if (h >= config.fourLen) {
      return { outcome: 'four', order, firedAt: k }
    }

    const v = maxRunThrough(grid, size, index, false)
    if (h >= config.fiveLen || v >= config.fiveLen) {
      return { outcome: 'five', order, firedAt: k }
    }
  }

  return { outcome: 'neither', order, firedAt: -1 }
}

export type Stats = {
  trials: number
  four: number
  five: number
  neither: number
}

export type BatchRunner = {
  /** Run whole trials until the budget is spent or the target is reached. */
  step(budgetMs: number): void
  readonly stats: Stats
  readonly done: boolean
}

export function createBatchRunner(
  config: SimConfig,
  seed: number,
  targetTrials: number
): BatchRunner {
  const rng = mulberry32(seed)
  const stats: Stats = { trials: 0, four: 0, five: 0, neither: 0 }

  return {
    get stats() {
      return { trials: stats.trials, four: stats.four, five: stats.five, neither: stats.neither }
    },
    get done() {
      return stats.trials >= targetTrials
    },
    step(budgetMs: number) {
      const start = performance.now()
      while (stats.trials < targetTrials) {
        const result = runTrial(config, rng)
        stats.trials++
        if (result.outcome === 'four') stats.four++
        else if (result.outcome === 'five') stats.five++
        else stats.neither++

        if (performance.now() - start >= budgetMs) break
      }
    },
  }
}

export function probabilityFour(stats: Stats): number {
  if (stats.trials === 0) return 0
  return stats.four / stats.trials
}
