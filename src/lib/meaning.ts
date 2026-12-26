import type { Clip } from './types'
import type { Vector } from './model'

/**
 * Compare the last ten words and the last five separately: the longer one has context, the
 * shorter one is mostly punchline when the joke follows unrelated chatter.
 */
const WINDOWS = [10, 5]
/** Below this similarity, lines have nothing in common beyond being English. */
const FLOOR = 0.36
/** Lines you actually answered with a sound are better evidence than made-up examples. */
const LEARNED_BONUS = 0.08

export interface MeaningMatch {
  /** On the same scale as trigger scores: a single trigger word just said is about 1. */
  score: number
  /** The most similar example. */
  example: string
}

/** The pieces of the tail to embed, longest first. */
export function windows(tail: string[]): string[] {
  return [...new Set(WINDOWS.map((n) => tail.slice(-n).join(' ')))].filter(Boolean)
}

/** Every text whose vector is needed to match this clip. */
export function clipTexts(clip: Clip): string[] {
  return [...clip.triggers, ...clip.examples, ...clip.learned]
}

function similarity(a: Vector, b: Vector): number {
  let sum = 0
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i]
  return sum
}

/** Clips whose examples mean something similar to the line. */
export function matchMeaning(
  line: Vector[],
  clips: Clip[],
  vectorOf: (text: string) => Vector | undefined,
): Map<string, MeaningMatch> {
  const matches = new Map<string, MeaningMatch>()
  for (const clip of clips) {
    let bestSimilarity = 0
    let example = ''
    const consider = (value: number, text: string) => {
      if (value > bestSimilarity) {
        bestSimilarity = value
        example = text
      }
    }
    for (const vector of line) {
      const compare = (text: string) => {
        const other = vectorOf(text)
        return { text, value: other ? similarity(vector, other) : 0 }
      }
      // One lucky example is weak evidence, so average the best two…
      const [first, second] = [...clip.triggers, ...clip.examples]
        .map(compare)
        .sort((a, b) => b.value - a.value)
      if (first) {
        // …but don't punish a clip that only has a few.
        consider(Math.max((first.value + (second?.value ?? 0)) / 2, first.value - 0.08), first.text)
      }
      for (const text of clip.learned) {
        const { value } = compare(text)
        consider(value > FLOOR ? Math.min(1, value + LEARNED_BONUS) : value, text)
      }
    }
    if (bestSimilarity > FLOOR) {
      const score = 0.3 + (1.6 * (bestSimilarity - FLOOR)) / (1 - FLOOR)
      matches.set(clip.id, { score, example })
    }
  }
  return matches
}
