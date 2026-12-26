import { describe, expect, it } from 'vitest'
import { assignSlots, matchTrigger, suggest } from '../lib/matcher'
import { words, wordSimilarity } from '../lib/text'

const clip = (id: string, ...triggers: string[]) => ({ id, triggers })
const ids = (line: string, clips: ReturnType<typeof clip>[], played = new Map<string, number>(), now = 0) =>
  suggest(words(line).slice(-12), clips, played, now).map((s) => s.clipId)

describe('words', () => {
  it('drops punctuation, case and apostrophes', () => {
    expect(words("She's GONE, man—don’t ask.")).toEqual(['shes', 'gone', 'man', 'dont', 'ask'])
  })
})

describe('money', () => {
  it('reads dollar amounts the way they were said', () => {
    expect(words('I got paid $1 million.')).toEqual(['i', 'got', 'paid', '1', 'million', 'dollars'])
    expect(words('It cost $1,500, man')).toEqual(['it', 'cost', '1500', 'dollars', 'man'])
    expect(matchTrigger(words('I finally got paid $1 million'), ['million', 'dollars'])).not.toBeNull()
  })
})

describe('wordSimilarity', () => {
  it('accepts other forms and small mishearings of long words', () => {
    expect(wordSimilarity('leaving', 'leaves')).toBeGreaterThan(0.9)
    expect(wordSimilarity('divorse', 'divorce')).toBeGreaterThan(0.8)
  })
  it('does not blur short or differently started words', () => {
    expect(wordSimilarity('cat', 'car')).toBe(0)
    expect(wordSimilarity('tired', 'fired')).toBe(0)
  })
})

describe('matchTrigger', () => {
  it('allows filler between trigger words, but not too much', () => {
    expect(matchTrigger(words('my wife just left me'), ['wife', 'left'])?.hits).toEqual([1, 3])
    expect(matchTrigger(words('wife and I then all left'), ['wife', 'left'])).toBeNull()
  })
  it('needs the words in order', () => {
    expect(matchTrigger(words('left my wife'), ['wife', 'left'])).toBeNull()
  })
})

describe('suggest', () => {
  const clips = [clip('sad', 'wife left', 'fired'), clip('cash', 'money'), clip('horn', 'wife')]

  it('returns nothing when no trigger was said', () => {
    expect(ids('hello there everybody', clips)).toEqual([])
  })
  it('ranks a specific phrase over a single word', () => {
    expect(ids('so my wife left me', clips)).toEqual(['sad', 'horn'])
  })
  it('ranks recent words over older ones', () => {
    expect(ids('I got fired but I made so much money', clips)).toEqual(['cash', 'sad'])
  })
  it('ranks a fresh single word over an older phrase', () => {
    expect(ids('my wife left me and took a million dollars of money', clips)[0]).toBe('cash')
  })
  it('pushes a just-played clip down, then lets it recover', () => {
    const two = [clip('a', 'money'), clip('b', 'money')]
    const played = new Map([['a', 1000]])
    expect(ids('money', two, played, 2000)).toEqual(['b', 'a'])
    expect(ids('money', two, played, 100_000)).toEqual(['a', 'b'])
  })
})

describe('assignSlots', () => {
  it('keeps a clip in its slot when the ranking changes', () => {
    expect(assignSlots(['a', 'b', 'c'], ['c', 'a', 'd'])).toEqual(['a', 'd', 'c'])
  })
  it('fills empty slots before replacing old clips', () => {
    expect(assignSlots(['a', null, null], ['b'])).toEqual(['a', 'b', null])
  })
  it('keeps old clips when nothing matches', () => {
    expect(assignSlots(['a', 'b', null], [])).toEqual(['a', 'b', null])
  })
})
