import { expect, it } from 'vitest'
import { starterClips } from '../lib/starters'
import { render, SAMPLE_RATE, SYNTH_NAMES } from '../lib/synth'

it('has a starter clip for every built-in sound and the other way round', () => {
  expect(starterClips().map((c) => c.synth).sort()).toEqual([...SYNTH_NAMES].sort())
})

it.each(SYNTH_NAMES)('%s is audible, unclipped and starts at once', (name) => {
  const samples = render(name)
  let peak = 0
  let first = -1
  samples.forEach((v, i) => {
    peak = Math.max(peak, Math.abs(v))
    if (first < 0 && Math.abs(v) > 0.02) first = i
  })
  expect(samples.every(Number.isFinite)).toBe(true)
  expect(peak).toBeGreaterThan(0.3)
  expect(peak).toBeLessThanOrEqual(0.91)
  expect(first / SAMPLE_RATE).toBeLessThan(0.2)
  expect(Math.abs(samples.at(-1)!)).toBeLessThan(0.01)
})
