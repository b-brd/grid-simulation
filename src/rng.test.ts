import { describe, it, expect } from 'vitest'
import { mulberry32, shuffle } from './rng'

describe('mulberry32', () => {
  it('is deterministic for a given seed', () => {
    const a = mulberry32(42)
    const b = mulberry32(42)
    const seqA = [a(), a(), a(), a(), a()]
    const seqB = [b(), b(), b(), b(), b()]
    expect(seqA).toEqual(seqB)
  })

  it('produces different sequences for different seeds', () => {
    const a = mulberry32(1)
    const b = mulberry32(2)
    expect(a()).not.toEqual(b())
  })

  it('stays within [0, 1)', () => {
    const r = mulberry32(7)
    for (let i = 0; i < 1000; i++) {
      const v = r()
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })
})

describe('shuffle', () => {
  it('is deterministic for a given seed', () => {
    const first = [1, 2, 3, 4, 5, 6, 7, 8]
    const second = [1, 2, 3, 4, 5, 6, 7, 8]
    shuffle(first, mulberry32(99))
    shuffle(second, mulberry32(99))
    expect(first).toEqual(second)
  })

  it('preserves every element', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8]
    shuffle(items, mulberry32(5))
    expect([...items].sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  })

  it('actually changes the order', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8]
    shuffle(items, mulberry32(3))
    expect(items).not.toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  })

  it('produces the expected permutation for a known seed', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8]
    shuffle(items, mulberry32(99))
    expect(items).toEqual([2, 5, 8, 1, 7, 4, 6, 3])
  })
})
