import * as ort from 'onnxruntime-web/wasm'
import { Tokenizer } from './tokenizer'

export type Vector = Float32Array

/** Turns text into a unit vector; texts with similar meaning get similar vectors. */
export class SentenceModel {
  private constructor(
    private session: ort.InferenceSession,
    private tokenizer: Tokenizer,
  ) {}

  static async create(weights: Uint8Array, vocabulary: string): Promise<SentenceModel> {
    // GitHub Pages can't send the headers that threads need.
    ort.env.wasm.numThreads = 1
    const session = await ort.InferenceSession.create(weights, { executionProviders: ['wasm'] })
    return new SentenceModel(session, new Tokenizer(vocabulary))
  }

  async embed(text: string): Promise<Vector> {
    const ids = this.tokenizer.encode(text)
    const tensor = (value: (id: number) => number) =>
      new ort.Tensor('int64', BigInt64Array.from(ids, (id) => BigInt(value(id))), [1, ids.length])
    const output = await this.session.run({
      input_ids: tensor((id) => id),
      attention_mask: tensor(() => 1),
      token_type_ids: tensor(() => 0),
    })
    const hidden = output[this.session.outputNames[0]]
    const data = hidden.data as Float32Array
    const size = hidden.dims[2]
    const mean = new Float32Array(size)
    for (let i = 0; i < data.length; i++) mean[i % size] += data[i]
    const length = Math.hypot(...mean)
    return mean.map((v) => v / length)
  }
}
