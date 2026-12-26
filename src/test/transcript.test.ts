import { expect, it } from 'vitest'
import { Transcript } from '../lib/transcript'

it('reports only real word changes', () => {
  const t = new Transcript()
  expect(t.update('hello there', 0)).toBe(true)
  expect(t.update('Hello there.', 10)).toBe(false)
})

it('keeps the last 12 words', () => {
  const t = new Transcript()
  t.update(Array.from({ length: 20 }, (_, i) => `w${i}`).join(' '), 0)
  expect(t.tail()).toHaveLength(12)
  expect(t.tail().at(-1)).toBe('w19')
})

it('carries the hook over a recognizer restart', () => {
  const t = new Transcript()
  t.update('my wife', 0)
  t.endSession()
  t.update('left me', 500)
  expect(t.tail()).toEqual(['my', 'wife', 'left', 'me'])
})

it('ignores used words even when the recognizer resends them', () => {
  const t = new Transcript()
  t.update('my wife left', 0)
  t.consume()
  expect(t.tail()).toEqual([])
  t.update('my wife left anyway', 100)
  expect(t.tail()).toEqual(['anyway'])
})

it('drops words from before a long silence', () => {
  const t = new Transcript()
  t.update('my wife', 0)
  t.update('my wife so anyway', 20_000)
  expect(t.tail()).toEqual(['so', 'anyway'])
})
