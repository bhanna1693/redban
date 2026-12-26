import type { MeaningMatch } from './meaning'
import type { Clip } from './types'
import { words, wordSimilarity } from './text'

/** How many of the most recent words are considered. */
export const TAIL_WORDS = 12
/** Filler words tolerated between two trigger words: "my wife just left me" matches "wife left". */
const MAX_GAP = 2
/** Each word said since a match makes it this much weaker, so the newest punchline wins. */
const RECENCY = 0.9
const COOLDOWN_MS = 60_000

export interface Suggestion {
  clipId: string
  score: number
  /** The trigger that was said, or the example whose meaning is closest. */
  reason: string
  /** Whether `reason` is an example rather than words that were said. */
  similar: boolean
  /** Indexes into the tail of the trigger words that were said. */
  hits: number[]
}

type Matchable = Pick<Clip, 'id' | 'triggers'>

interface TriggerMatch {
  score: number
  hits: number[]
}

/** Best match of a trigger inside the tail; later matches score higher. */
export function matchTrigger(tail: string[], trigger: string[]): TriggerMatch | null {
  if (trigger.length === 0) return null
  let best: TriggerMatch | null = null

  for (let end = tail.length - 1; end >= trigger.length - 1; end--) {
    let similarity = wordSimilarity(tail[end], trigger[trigger.length - 1])
    if (similarity === 0) continue

    const hits = [end]
    let at = end
    for (let t = trigger.length - 2; t >= 0; t--) {
      let found = -1
      for (let i = at - 1; i >= Math.max(0, at - 1 - MAX_GAP); i--) {
        const s = wordSimilarity(tail[i], trigger[t])
        if (s > 0) {
          found = i
          similarity += s
          break
        }
      }
      if (found < 0) break
      hits.unshift(found)
      at = found
    }
    if (hits.length < trigger.length) continue

    const quality = similarity / trigger.length
    const gaps = end - hits[0] + 1 - trigger.length
    const specificity = 1 + 0.35 * (Math.min(trigger.length, 4) - 1)
    const recency = RECENCY ** (tail.length - 1 - end)
    const score = quality * specificity * recency * 0.95 ** gaps
    if (!best || score > best.score) best = { score, hits }
  }
  return best
}

/** 0.25 right after a clip is played, back to 1 a minute later, so jokes don't repeat. */
function freshness(lastPlayed: number | undefined, now: number): number {
  if (lastPlayed === undefined) return 1
  return Math.min(1, 0.25 + (0.75 * (now - lastPlayed)) / COOLDOWN_MS)
}

/** The weaker of two signals still counts a little, so clips with both rank higher. */
const AGREEMENT = 0.3

/** Clips whose triggers were said or whose examples mean something similar, best first. */
export function suggest(
  tail: string[],
  clips: Matchable[],
  lastPlayed: ReadonlyMap<string, number>,
  now: number,
  meaning: ReadonlyMap<string, MeaningMatch> = new Map(),
): Suggestion[] {
  const out: Suggestion[] = []
  for (const clip of clips) {
    let best: Suggestion | null = null
    for (const trigger of clip.triggers) {
      const match = matchTrigger(tail, words(trigger))
      if (match && (!best || match.score > best.score)) {
        best = { clipId: clip.id, reason: trigger, similar: false, ...match }
      }
    }
    const similar = meaning.get(clip.id)
    if (similar) {
      const said = best?.score ?? 0
      const score = Math.max(said, similar.score) + AGREEMENT * Math.min(said, similar.score)
      if (best) best.score = score
      else best = { clipId: clip.id, reason: similar.example, similar: true, score, hits: [] }
    }
    if (best) {
      best.score *= freshness(lastPlayed.get(clip.id), now)
      out.push(best)
    }
  }
  return out.sort((a, b) => b.score - a.score)
}

/**
 * Put new suggestions into fixed slots. A clip that is still suggested keeps its slot, so a
 * button never slides out from under a finger. Slots with nothing new keep their old clip.
 */
export function assignSlots(
  previous: (string | null)[],
  ranked: string[],
): (string | null)[] {
  const wanted = ranked.slice(0, previous.length)
  const slots = previous.map((id) => (id !== null && wanted.includes(id) ? id : null))
  const incoming = wanted.filter((id) => !slots.includes(id))
  // Fill empty slots first, then replace stale clips.
  const open = slots
    .map((id, i) => ({ id, i, stale: previous[i] !== null }))
    .filter((s) => s.id === null)
    .sort((a, b) => Number(a.stale) - Number(b.stale) || a.i - b.i)
  for (const { i } of open) slots[i] = incoming.shift() ?? previous[i]
  return slots
}
