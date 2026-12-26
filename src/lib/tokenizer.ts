import { words } from './text'

const CLS = 101
const SEP = 102
const UNKNOWN = 100

/** Splits text into the word pieces the sentence model was trained on, as ids. */
export class Tokenizer {
  #ids: Map<string, number>

  constructor(vocabulary: string) {
    this.#ids = new Map(vocabulary.split('\n').map((piece, id) => [piece, id]))
  }

  encode(text: string): number[] {
    return [CLS, ...words(text).flatMap((word) => this.#pieces(word)), SEP]
  }

  /** Longest known piece first, then the longest continuation, and so on. */
  #pieces(word: string): number[] {
    const ids: number[] = []
    let start = 0
    while (start < word.length) {
      let end = word.length
      let id: number | undefined
      for (; end > start; end--) {
        id = this.#ids.get((start > 0 ? '##' : '') + word.slice(start, end))
        if (id !== undefined) break
      }
      if (id === undefined) return [UNKNOWN]
      ids.push(id)
      start = end
    }
    return ids
  }
}
