import { readFile } from 'node:fs/promises'
import { beforeAll, describe, expect, it } from 'vitest'
import { matchTrigger, suggest, TAIL_WORDS } from '../lib/matcher'
import { clipTexts, matchMeaning, windows } from '../lib/meaning'
import { SentenceModel, type Vector } from '../lib/model'
import { starterClips } from '../lib/starters'
import { words } from '../lib/text'
import type { Clip } from '../lib/types'
import jokes from './data/jokes.json'

const read = (name: string) => readFile(new URL(`../model/${name}`, import.meta.url))
let model: SentenceModel
const vectors = new Map<string, Vector>()

async function know(clips: Clip[]) {
  for (const text of clips.flatMap(clipTexts)) {
    if (!vectors.has(text)) vectors.set(text, await model.embed(text))
  }
}

async function rank(line: string, clips: Clip[]) {
  const tail = words(line).slice(-TAIL_WORDS)
  const spoken = await Promise.all(windows(tail).map((w) => model.embed(w)))
  return suggest(tail, clips, new Map(), 0, matchMeaning(spoken, clips, (t) => vectors.get(t)))
}

beforeAll(async () => {
  model = await SentenceModel.create(await read('minilm-int8.onnx'), await read('vocab.txt').then(String))
  await know(starterClips())
}, 60_000)

it('gives similar lines similar vectors', async () => {
  const [a, b, c] = await Promise.all(
    ['my wife left me', 'she wants a divorce', 'the bus was on time'].map((t) => model.embed(t)),
  )
  const dot = (x: Vector, y: Vector) => x.reduce((sum, v, i) => sum + v * y[i], 0)
  expect(dot(a, a)).toBeCloseTo(1)
  expect(dot(a, b)).toBeGreaterThan(dot(a, c) + 0.2)
})

describe('starter sounds', () => {
  // Every joke follows unrelated chatter, as it would in real speech.
  const quiet = jokes.quiet
  const after = (line: string, i: number) => `${quiet[(i * 7) % quiet.length]} ${line}`

  it('suggests a fitting sound for lines that say none of the examples', async () => {
    let first = 0
    let shown = 0
    for (const [i, [line, fitting]] of (jokes.hits as [string, string[]][]).entries()) {
      const ranked = (await rank(after(line, i), starterClips())).map((s) => s.clipId.replace('starter-', ''))
      if (fitting.includes(ranked[0])) first++
      if (ranked.slice(0, 6).some((id) => fitting.includes(id))) shown++
      else if (process.env.VERBOSE) console.log('missed:', line, ranked)
    }
    console.log(`right sound first: ${first}, shown: ${shown}, of ${jokes.hits.length}`)
    expect(first / jokes.hits.length).toBeGreaterThan(0.65)
    expect(shown / jokes.hits.length).toBeGreaterThan(0.8)
  }, 60_000)

  it('mostly stays quiet during ordinary talk', async () => {
    let noisy = 0
    for (const [i, line] of quiet.entries()) {
      const ranked = await rank(after(line, i + 1), starterClips())
      if (ranked.length) noisy++
      if (ranked.length && process.env.VERBOSE) console.log('noise:', line, ranked[0])
    }
    console.log(`suggested something for ${noisy} of ${quiet.length} ordinary lines`)
    expect(noisy / quiet.length).toBeLessThan(0.5)
  }, 60_000)
})

describe('learning', () => {
  it('suggests a sound for lines like the ones it was played for', async () => {
    const line = 'my landlord raised my rent again'
    const clips = starterClips()
    const before = (await rank(line, clips))[0]?.clipId
    expect(before).not.toBe('starter-boing')
    const taught = clips.map((c) => (c.synth === 'boing' ? { ...c, learned: ['the landlord put the rent up'] } : c))
    await know(taught)
    expect((await rank(line, taught))[0].clipId).toBe('starter-boing')
  })
})

it('explains a match by the words said, or else by the closest example', async () => {
  const said = (await rank('so I got fired', starterClips()))[0]
  expect(said).toMatchObject({ clipId: 'starter-sadTrombone', similar: false, reason: 'got fired' })
  const meant = (await rank('the officer put me in handcuffs', starterClips()))[0]
  expect(meant).toMatchObject({ clipId: 'starter-siren', similar: true, hits: [] })
  expect(matchTrigger(words('the officer put me in handcuffs'), ['police'])).toBeNull()
})
