import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import * as ort from 'onnxruntime-web/wasm'
import modelUrl from '../model/minilm-int8.onnx?url'
import vocabUrl from '../model/vocab.txt?url'
import { SentenceModel, type Vector } from './model'

export type ToWorker =
  /** `urgent` texts (the line being spoken) go ahead of queued examples. */
  { id: number; texts: string[]; urgent: boolean }
export type FromWorker =
  | { type: 'progress'; done: number }
  | { type: 'ready' }
  | { type: 'failed'; message: string }
  | { type: 'vectors'; id: number; vectors: Vector[] }

const send = (message: FromWorker) => postMessage(message)
const urgent: ToWorker[] = []
const queued: ToWorker[] = []
let wake = () => {}

addEventListener('message', (e: MessageEvent<ToWorker>) => {
  ;(e.data.urgent ? urgent : queued).push(e.data)
  wake()
})

const CACHE = 'redban-model'

/** Kept in the browser's own cache, because a 23 MB file is often evicted from the normal one. */
async function download(url: string): Promise<Uint8Array> {
  const store = await caches.open(CACHE).catch(() => null)
  const saved = await store?.match(url)
  if (saved) return new Uint8Array(await saved.arrayBuffer())

  const response = await fetch(url)
  if (!response.ok || !response.body) throw new Error(`Download failed (${response.status})`)
  const total = Number(response.headers.get('content-length')) || 23_000_000
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let received = 0
  const reader = response.body.getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    received += value.length
    send({ type: 'progress', done: Math.min(0.99, received / total) })
  }
  const blob = new Blob(chunks)
  if (store) {
    // Drop older versions of the model, then save this one. Not saving is fine too.
    for (const old of await store.keys()) await store.delete(old)
    await store.put(url, new Response(blob)).catch(() => {})
  }
  return new Uint8Array(await blob.arrayBuffer())
}

async function main() {
  ort.env.wasm.wasmPaths = { wasm: new URL(wasmUrl, import.meta.url).href }
  const [weights, vocabulary] = await Promise.all([
    download(new URL(modelUrl, import.meta.url).href),
    fetch(new URL(vocabUrl, import.meta.url)).then((r) => r.text()),
  ])
  const model = await SentenceModel.create(weights, vocabulary)
  send({ type: 'ready' })

  for (;;) {
    const job = urgent.shift() ?? queued.shift()
    if (!job) {
      await new Promise<void>((resolve) => (wake = resolve))
      continue
    }
    const vectors: Vector[] = []
    for (const text of job.texts) vectors.push(await model.embed(text))
    send({ type: 'vectors', id: job.id, vectors })
    // Give waiting messages a chance to arrive, so urgent ones can jump the queue.
    await new Promise((resolve) => setTimeout(resolve))
  }
}

main().catch((e) => send({ type: 'failed', message: String(e) }))
