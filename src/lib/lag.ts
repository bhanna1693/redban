/** Speech must be this long to count as a line, and followed by this much silence to end it. */
const MIN_SPEECH_MS = 250
const END_SILENCE_MS = 700
/** How long after the line to keep waiting for its last words. */
const SETTLE_MS = 2_500

export interface LagSample {
  /** Start of speech to first word on screen. Null if nothing was transcribed. */
  firstWord: number | null
  /** End of speech to last word on screen; 0 if the text had already caught up. */
  lastWord: number | null
}

/**
 * Times the recognizer against the microphone. The mic level says when speech really started
 * and stopped; the difference to when words appeared is the lag.
 */
export class LagMeter {
  #floor = 0.005
  #speechStart: number | null = null
  #lastLoud = 0
  #ended = false
  #firstChange: number | null = null
  #lastChange: number | null = null

  constructor(private onSample: (sample: LagSample) => void) {}

  get speaking(): boolean {
    return this.#speechStart !== null && !this.#ended
  }

  /** Feed the current mic loudness (RMS, 0 to 1), many times a second. */
  level(rms: number, now: number): void {
    const loud = rms > Math.max(0.012, this.#floor * 3)
    // Follow the room: quickly down to a quieter floor, slowly up to a louder one.
    if (!loud) this.#floor += (rms - this.#floor) * (rms < this.#floor ? 0.2 : 0.02)

    if (this.#speechStart === null) {
      if (loud) {
        this.#speechStart = this.#lastLoud = now
      }
      return
    }
    if (loud && !this.#ended) {
      this.#lastLoud = now
      return
    }
    if (loud) {
      // A new line began before the last one settled: close that one with what we have.
      this.#finish()
      this.#speechStart = this.#lastLoud = now
      return
    }
    const silence = now - this.#lastLoud
    if (!this.#ended && silence > END_SILENCE_MS) {
      if (this.#lastLoud - this.#speechStart < MIN_SPEECH_MS) this.reset()
      else this.#ended = true
    }
    if (this.#ended && silence > SETTLE_MS) this.#finish()
  }

  /** Call when the transcript gains or changes words. */
  wordsChanged(now: number): void {
    if (this.#speechStart === null) return
    this.#firstChange ??= now
    this.#lastChange = now
  }

  reset(): void {
    this.#speechStart = this.#firstChange = this.#lastChange = null
    this.#ended = false
  }

  #finish(): void {
    const start = this.#speechStart!
    const sample: LagSample = {
      firstWord: this.#firstChange === null ? null : this.#firstChange - start,
      lastWord: this.#lastChange === null ? null : Math.max(0, this.#lastChange - this.#lastLoud),
    }
    this.reset()
    this.onSample(sample)
  }
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}
