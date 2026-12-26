import { expect, it } from 'vitest'
import { LagMeter, median, type LagSample } from '../lib/lag'

/** Runs a meter at 10 ms steps with loud stretches and transcript changes at given times. */
function run(until: number, loud: [number, number][], changes: number[]): LagSample[] {
  const samples: LagSample[] = []
  const meter = new LagMeter((s) => samples.push(s))
  for (let t = 0; t <= until; t += 10) {
    if (changes.includes(t)) meter.wordsChanged(t)
    meter.level(loud.some(([a, b]) => t >= a && t <= b) ? 0.1 : 0.003, t)
  }
  return samples
}

it('measures first and last word lag', () => {
  expect(run(6000, [[1000, 2000]], [1400, 1900, 2350])).toEqual([{ firstWord: 400, lastWord: 350 }])
})

it('reports zero when the words were already there', () => {
  expect(run(6000, [[1000, 2000]], [1400, 1900])).toEqual([{ firstWord: 400, lastWord: 0 }])
})

it('bridges short pauses inside a line', () => {
  expect(run(7000, [[1000, 1500], [1900, 2500]], [1300, 2700])).toEqual([{ firstWord: 300, lastWord: 200 }])
})

it('reports a line that was never transcribed', () => {
  expect(run(6000, [[1000, 2000]], [])).toEqual([{ firstWord: null, lastWord: null }])
})

it('ignores a cough', () => {
  expect(run(6000, [[1000, 1100]], [])).toEqual([])
})

it('splits lines that follow each other closely', () => {
  expect(run(9000, [[1000, 2000], [3000, 4000]], [1300, 2200, 3300, 4100])).toEqual([
    { firstWord: 300, lastWord: 200 },
    { firstWord: 300, lastWord: 100 },
  ])
})

it('takes medians', () => {
  expect(median([])).toBeNull()
  expect(median([3, 1, 2])).toBe(2)
  expect(median([4, 1, 2, 3])).toBe(2.5)
})
