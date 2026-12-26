import { Embedder, type EmbedderStatus } from './embedder'
import { assignSlots, suggest, TAIL_WORDS, type Suggestion } from './matcher'
import { clipTexts, matchMeaning, windows, type MeaningMatch } from './meaning'
import { Player } from './player'
import { installLocal, Listener, localStatus, speechSupported } from './speech'
import { starterClips } from './starters'
import * as storage from './storage'
import { words } from './text'
import { Transcript } from './transcript'
import type { Clip } from './types'
import { ScreenAwake } from './wakelock'

export const SLOT_KEYS = ['1', '2', '3', '4', '5', '6']
export const PIN_KEYS = ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P']
/** The recognizer keeps reporting a clip for a moment after it ends. */
const ECHO_TAIL_MS = 700
/** A sound played this soon after a line was meant as an answer to it. */
const ANSWER_MS = 8_000
const LEARNED_WORDS = 8
const MAX_LEARNED = 40
const MAX_FILE_BYTES = 25 * 1024 * 1024

class App {
  clips = $state.raw<Clip[]>([])
  ready = $state(false)
  notice = $state('')

  mic = $state<'off' | 'starting' | 'on'>('off')
  micError = $state('')
  /** Whether on-device recognition can be offered, and whether it's downloading. */
  localAvailable = $state(false)
  installing = $state(false)

  /** Matching by meaning, which needs a model to download first. */
  smart = $state<EmbedderStatus | { state: 'off' }>({ state: 'off' })

  /** The last few words, and which of them triggered the top suggestion. */
  line = $state.raw<string[]>([])
  hits = $state.raw<number[]>([])
  /** The line has already been answered with a clip. */
  lineUsed = $state(false)

  slots = $state.raw<(string | null)[]>(SLOT_KEYS.map(() => null))
  suggestions = $state.raw<Suggestion[]>([])
  playing = $state.raw<ReadonlyMap<string, number>>(new Map())
  settings = $state(storage.loadSettings())

  readonly byId = $derived(new Map(this.clips.map((c) => [c.id, c])))
  readonly pinned = $derived(this.clips.filter((c) => c.pinned).slice(0, PIN_KEYS.length))
  readonly missingStarters = $derived(starterClips().filter((s) => !this.byId.has(s.id)))
  readonly speechSupported = speechSupported

  #transcript = new Transcript()
  #lastPlayed = new Map<string, number>()
  #quietUntil = 0
  #listener: Listener | null = null
  #awake = new ScreenAwake()
  #embedder: Embedder | null = null
  /** Meaning matches for the latest part of the line that has been worked out. */
  #meaning: ReadonlyMap<string, MeaningMatch> = new Map()
  #lineAt = -Infinity
  #speechWatchers = new Set<(text: string) => void>()
  #player = new Player((playing) => {
    if (playing.size === 0 && this.playing.size > 0) this.#quietUntil = performance.now() + ECHO_TAIL_MS
    this.playing = playing
  })

  async start(): Promise<void> {
    this.#player.volume = this.settings.volume
    void localStatus().then((status) => {
      this.localAvailable = status !== 'unavailable'
      if (status !== 'available' && this.settings.local) this.#set({ local: false })
    })
    addEventListener('redban:blocked', () => {
      this.notice = 'Redban was updated. Close any other tabs that have it open, then reload.'
    })
    try {
      this.clips = await storage.loadClips()
    } catch {
      this.clips = starterClips()
      this.notice = 'This browser is blocking storage, so changes to your sounds won’t be saved.'
    }
    this.ready = true
    for (const clip of this.clips) {
      try {
        await this.#player.load(clip)
      } catch {
        this.notice = `“${clip.name}” couldn’t be loaded. Delete it and import it again.`
      }
      // Let the page respond between sounds.
      await new Promise((resolve) => setTimeout(resolve))
    }
    // After the sounds, so the download never holds up a working board.
    if (this.settings.smart) this.#startSmart()
  }

  #startSmart(): void {
    this.#embedder = new Embedder((status) => (this.smart = status))
    void this.#embedder.prepare(this.clips.flatMap(clipTexts))
  }

  // Listening

  toggleMic(): void {
    if (this.mic === 'off') this.startMic()
    else this.stopMic()
  }

  startMic(): void {
    if (this.mic !== 'off' || !speechSupported) return
    this.mic = 'starting'
    this.#awake.wanted = true
    this.micError = ''
    this.#listener = new Listener({
      local: this.settings.local,
      phrases: [...new Set(this.clips.flatMap((c) => c.triggers))],
      onStart: () => (this.mic = 'on'),
      onText: (text) => this.#hear(text),
      onSessionEnd: () => this.#transcript.endSession(),
      onFail: (message) => {
        this.stopMic()
        this.micError = message
      },
    })
  }

  stopMic(): void {
    this.#awake.wanted = false
    this.#listener?.stop()
    this.#listener = null
    this.#transcript.endSession()
    this.#transcript.consume()
    this.mic = 'off'
  }

  /** Calls back with the raw text on every recognizer update. Returns an unsubscribe function. */
  watchSpeech(callback: (text: string) => void): () => void {
    this.#speechWatchers.add(callback)
    return () => this.#speechWatchers.delete(callback)
  }

  #hear(text: string): void {
    if (this.#speechWatchers.size > 0) {
      // The speed test is open; its lines aren't meant for the board.
      for (const watcher of this.#speechWatchers) watcher(text)
      return
    }
    const now = performance.now()
    const changed = this.#transcript.update(text, now)
    // Without headphones the mic hears the clips, so don't react to anything during them.
    if (!this.settings.headphones && (this.playing.size > 0 || now < this.#quietUntil)) {
      this.#transcript.consume()
    } else if (changed) {
      this.#react(this.#transcript.tail())
    }
  }

  /** Suggest for a typed line, as if it had been said. */
  tryLine(text: string): void {
    this.#react(words(text).slice(-TAIL_WORDS))
  }

  #react(tail: string[]): void {
    if (tail.length === 0) return
    if (this.lineUsed) this.#meaning = new Map()
    this.line = tail
    this.lineUsed = false
    this.#lineAt = performance.now()
    // Trigger words count at once, along with what the line meant a word or two ago…
    this.#rank()
    // …and the full meaning follows a moment later.
    const embedder = this.#embedder
    embedder?.line(windows(tail), (vectors) => {
      if (this.line !== tail || this.lineUsed) return
      this.#meaning = matchMeaning(vectors, this.clips, embedder.vectorOf)
      this.#rank()
    })
  }

  #rank(): void {
    const ranked = suggest(this.line, this.clips, this.#lastPlayed, performance.now(), this.#meaning)
    this.suggestions = ranked.slice(0, this.slots.length)
    this.hits = ranked[0]?.hits ?? []
    this.slots = assignSlots(this.slots, ranked.map((s) => s.clipId))
  }

  // Playing

  play(id: string | null | undefined): void {
    const clip = id ? this.byId.get(id) : undefined
    if (!clip || !this.#player.play(clip.id, clip.volume)) return
    this.#lastPlayed.set(clip.id, performance.now())
    if (!this.lineUsed && performance.now() - this.#lineAt < ANSWER_MS) this.#learn(clip)
    this.#transcript.consume()
    this.lineUsed = true
  }

  /** Play from the editor, without counting it as an answer to the current line. */
  preview(id: string, volume: number): void {
    this.#player.play(id, volume)
  }

  /** Remember that this clip was the answer to the current line. */
  #learn(clip: Clip): void {
    const line = this.line.slice(-LEARNED_WORDS).join(' ')
    if (!this.settings.learn || this.line.length < 2) return
    const learned = [...clip.learned.filter((l) => l !== line), line].slice(-MAX_LEARNED)
    void this.update({ ...clip, learned })
  }

  playBest(): void {
    if (!this.lineUsed) this.play(this.suggestions[0]?.clipId)
  }

  stopAll(): void {
    this.#player.stopAll()
  }

  // Settings

  #set(change: Partial<storage.Settings>): void {
    Object.assign(this.settings, change)
    storage.saveSettings($state.snapshot(this.settings))
  }

  setVolume(volume: number): void {
    this.#player.volume = volume
    this.#set({ volume })
  }

  setHeadphones(headphones: boolean): void {
    this.#set({ headphones })
  }

  setLearn(learn: boolean): void {
    this.#set({ learn })
  }

  setSmart(smart: boolean): void {
    this.#set({ smart })
    this.#embedder?.close()
    this.#embedder = null
    this.#meaning = new Map()
    this.smart = { state: 'off' }
    if (smart) this.#startSmart()
  }

  async setLocal(local: boolean): Promise<void> {
    if (local && (await localStatus()) !== 'available') {
      this.installing = true
      const installed = await installLocal()
      this.installing = false
      if (!installed) {
        this.micError = 'The on-device speech model couldn’t be downloaded. Still using Chrome’s servers.'
        return
      }
    }
    this.#set({ local })
    if (this.mic !== 'off') {
      this.stopMic()
      this.startMic()
    }
  }

  // Editing the board

  /** Returns the clips that were added. */
  async importFiles(files: Iterable<File>): Promise<Clip[]> {
    const added: Clip[] = []
    const failed: string[] = []
    for (const file of files) {
      const name = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Untitled'
      const clip: Clip = {
        id: crypto.randomUUID(),
        name,
        triggers: [words(name).join(' ')].filter(Boolean),
        examples: [],
        learned: [],
        volume: 1,
        pinned: false,
        audio: new Blob([file], { type: file.type }),
        createdAt: Date.now() + added.length,
      }
      try {
        if (file.size > MAX_FILE_BYTES) throw new Error('too big')
        await this.#player.load(clip)
      } catch {
        failed.push(file.name)
        continue
      }
      this.clips = [...this.clips, clip]
      added.push(clip)
      void this.#embedder?.prepare(clipTexts(clip))
      await this.#persist(() => storage.saveClip(clip))
    }
    if (failed.length) {
      this.notice = `Couldn’t add ${failed.join(', ')}. Sounds need to be audio files under 25 MB.`
    } else if (added.length > 1) {
      this.notice = `Added ${added.length} sounds. Edit each one to choose its trigger words.`
    }
    // Ask the browser not to clear imported sounds when disk space runs low.
    if (added.length) void navigator.storage?.persist?.()
    return added
  }

  async update(clip: Clip): Promise<void> {
    this.clips = this.clips.map((c) => (c.id === clip.id ? clip : c))
    void this.#embedder?.prepare(clipTexts(clip))
    await this.#persist(() => storage.saveClip(clip))
  }

  async remove(id: string): Promise<void> {
    this.#player.unload(id)
    this.clips = this.clips.filter((c) => c.id !== id)
    this.slots = this.slots.map((s) => (s === id ? null : s))
    this.suggestions = this.suggestions.filter((s) => s.clipId !== id)
    await this.#persist(() => storage.deleteClip(id))
  }

  async restoreStarters(): Promise<void> {
    for (const clip of this.missingStarters) {
      await this.#player.load(clip)
      void this.#embedder?.prepare(clipTexts(clip))
      this.clips = [...this.clips, clip].sort((a, b) => a.createdAt - b.createdAt)
      await this.#persist(() => storage.saveClip(clip))
    }
  }

  async #persist(write: () => Promise<void>): Promise<void> {
    try {
      await write()
    } catch {
      this.notice = 'That change couldn’t be saved, so it will be gone when you reload. Your disk may be full.'
    }
  }
}

export const app = new App()
