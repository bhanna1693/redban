import { words } from './text'
import { TAIL_WORDS } from './matcher'

/** After a silence this long, earlier words no longer count as part of the hook. */
const STALE_AFTER_MS = 6_000

/**
 * Turns the recognizer's constantly revised text into the last few words worth matching.
 *
 * The recognizer resends the whole session each time, and may reword what it already sent, so
 * words are "used up" by position: everything before `floor` is ignored by `tail()`.
 */
export class Transcript {
  #session: string[] = []
  #carried: string[] = []
  #floor = 0
  #lastChange = -Infinity

  /** Returns true if the words changed (not just punctuation or capitals). */
  update(text: string, now: number): boolean {
    const next = words(text)
    if (next.length === this.#session.length && next.every((w, i) => w === this.#session[i])) {
      return false
    }
    if (now - this.#lastChange > STALE_AFTER_MS) this.consume()
    this.#session = next
    this.#lastChange = now
    return true
  }

  /** The recognizer restarted: its next text starts from nothing, but the hook carries on. */
  endSession(): void {
    this.#carried = this.tail()
    this.#session = []
    this.#floor = 0
  }

  /** Forget everything heard so far, e.g. because a clip was just played for it. */
  consume(): void {
    this.#carried = []
    this.#floor = this.#session.length
  }

  tail(): string[] {
    return [...this.#carried, ...this.#session.slice(this.#floor)].slice(-TAIL_WORDS)
  }
}
