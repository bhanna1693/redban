import type { FromWorker, ToWorker } from './embed.worker'
import type { Vector } from './model'
import * as storage from './storage'

export type EmbedderStatus =
  | { state: 'loading'; done: number }
  | { state: 'ready' }
  | { state: 'failed' }

/** Runs the sentence model in the background and remembers the vectors of known texts. */
export class Embedder {
  #worker: Worker
  #vectors = new Map<string, Vector>()
  #requested = new Set<string>()
  #waiting = new Map<number, (vectors: Vector[]) => void>()
  #nextId = 0
  #ready = false
  /** The line being worked on, and the newest one behind it. Lines in between are skipped. */
  #busy = false
  #nextLine: { texts: string[]; done: (vectors: Vector[]) => void } | null = null

  constructor(private onStatus: (status: EmbedderStatus) => void) {
    onStatus({ state: 'loading', done: 0 })
    this.#worker = new Worker(new URL('./embed.worker.ts', import.meta.url), { type: 'module' })
    this.#worker.onerror = () => this.#fail()
    this.#worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if (data.type === 'progress') onStatus({ state: 'loading', done: data.done })
      else if (data.type === 'failed') {
        console.warn('Matching by meaning is off:', data.message)
        this.#fail()
      } else if (data.type === 'ready') {
        this.#ready = true
        onStatus({ state: 'ready' })
      } else {
        this.#waiting.get(data.id)?.(data.vectors)
        this.#waiting.delete(data.id)
      }
    }
  }

  close(): void {
    this.#worker.terminate()
  }

  #fail(): void {
    this.close()
    this.#ready = false
    this.onStatus({ state: 'failed' })
  }

  #ask(texts: string[], urgent: boolean): Promise<Vector[]> {
    const id = this.#nextId++
    this.#worker.postMessage({ id, texts, urgent } satisfies ToWorker)
    return new Promise((resolve) => this.#waiting.set(id, resolve))
  }

  vectorOf = (text: string): Vector | undefined => this.#vectors.get(text)

  /** Get vectors for examples ready, from storage or by computing them. */
  async prepare(texts: string[]): Promise<void> {
    const wanted = [...new Set(texts)].filter((t) => !this.#requested.has(t))
    for (const text of wanted) this.#requested.add(text)
    const saved = await storage.loadVectors(wanted)
    for (const [text, vector] of saved) this.#vectors.set(text, vector)
    await Promise.all(
      wanted
        .filter((text) => !saved.has(text))
        .map(async (text) => {
          const [vector] = await this.#ask([text], false)
          this.#vectors.set(text, vector)
          void storage.saveVector(text, vector)
        }),
    )
  }

  /** Vectors for the line being spoken. Only the newest line gets an answer if lines pile up. */
  line(texts: string[], done: (vectors: Vector[]) => void): void {
    if (!this.#ready) return
    this.#nextLine = { texts, done }
    if (!this.#busy) void this.#workOnLines()
  }

  async #workOnLines(): Promise<void> {
    this.#busy = true
    while (this.#nextLine) {
      const { texts, done } = this.#nextLine
      this.#nextLine = null
      const vectors = await this.#ask(texts, true)
      if (!this.#nextLine) done(vectors)
    }
    this.#busy = false
  }
}
