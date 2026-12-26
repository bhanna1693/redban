import type { FromWorker, ToWorker } from './embed.worker'
import type { Vector } from './model'
import * as storage from './storage'

export type EmbedderStatus =
  | { state: 'downloading'; done: number }
  /** Starting the model and working through the examples. */
  | { state: 'preparing' }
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
  #closed = false
  /** The line being worked on, and the newest one behind it. Lines in between are skipped. */
  #busy = false
  #nextLine: { texts: string[]; done: (vectors: Vector[]) => void } | null = null

  constructor(
    examples: string[],
    private onStatus: (status: EmbedderStatus) => void,
  ) {
    onStatus({ state: 'preparing' })
    let modelReady = () => {}
    const model = new Promise<void>((resolve) => (modelReady = resolve))
    void model.then(() => this.#closed || this.#ready || onStatus({ state: 'preparing' }))
    this.#worker = new Worker(new URL('./embed.worker.ts', import.meta.url), { type: 'module' })
    this.#worker.onerror = () => this.#fail()
    this.#worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if (data.type === 'progress') onStatus({ state: 'downloading', done: data.done })
      else if (data.type === 'failed') {
        console.warn('Matching by meaning is off:', data.message)
        this.#fail()
      } else if (data.type === 'ready') {
        modelReady()
      } else {
        this.#waiting.get(data.id)?.(data.vectors)
        this.#waiting.delete(data.id)
      }
    }
    // Comparing with only some of the examples would favor whichever sounds came first.
    void Promise.all([model, this.prepare(examples)]).then(() => {
      if (this.#closed) return
      this.#ready = true
      onStatus({ state: 'ready' })
    })
  }

  close(): void {
    this.#closed = true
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
