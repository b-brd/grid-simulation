import { createBatchRunner, probabilityFour, type SimConfig } from './sim'

/** 12 × 12 grid with the centre cell blocked, as on bramberden.com. */
const size = Number(process.argv[2] ?? 12)
const trials = Number(process.argv[3] ?? 1_000_000)
const mid = Math.floor(size / 2)
const config: SimConfig = { size, blocked: [mid * size + mid], fourLen: 4, fiveLen: 5 }

const runner = createBatchRunner(config, 20261115, trials)
const start = performance.now()
while (!runner.done) runner.step(250)
const s = runner.stats
const p = probabilityFour(s)
const se = Math.sqrt((p * (1 - p)) / s.trials)

console.log(`${size}×${size} grid, ${s.trials.toLocaleString('en-US')} games in ${((performance.now() - start) / 1000).toFixed(1)}s`)
console.log(`four first:  ${(100 * p).toFixed(2)}% ± ${(196 * se).toFixed(2)}% (95%)`)
console.log(`five first:  ${((100 * s.five) / s.trials).toFixed(2)}%`)
console.log(`neither:     ${((100 * s.neither) / s.trials).toFixed(2)}%`)
