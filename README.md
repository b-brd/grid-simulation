# Four before five

Cells fill a 12 × 12 grid in a random order. The centre cell is blocked. Which comes first: four filled cells in a row, or five in a row or column?

Once a cell is blocked this is fiddly to work out on paper, so this repository plays it out instead. It runs live on [bramberden.com](https://bramberden.com).

## Result

One million games on a 12 × 12 grid:

| Outcome | Share |
| --- | --- |
| Four in a row first | **78.92%** ± 0.08% (95% interval) |
| Five in a row or column first | 21.08% |

Reproduce it:

```bash
npm install
npm run sim            # 12 × 12, one million games
npm run sim -- 8 200000  # other grid size and number of games
```

## How it works

- Each game shuffles the free cells (Fisher–Yates with a seeded [mulberry32](src/rng.ts) generator) and fills them one by one.
- After every fill it measures the run through that cell only, horizontally and vertically, so a check is O(grid width) instead of a full scan.
- A horizontal four is checked first, so it wins a tie.
- A batch runner plays whole games inside a time budget, which lets the website keep animating while it counts in the background.

The logic is in [`src/sim.ts`](src/sim.ts) and covered by tests:

```bash
npm test
```

## Layout

```
src/
  sim.ts        grid, run detection, one game, batch runner
  rng.ts        seeded random numbers and shuffle
  run.ts        command-line run with a confidence interval
  *.test.ts     tests (vitest)
```
