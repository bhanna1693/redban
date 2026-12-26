import { render, SAMPLE_RATE } from './synth'
import type { Clip } from './types'

interface Voice {
  source: AudioBufferSourceNode
  gain: GainNode
}

/** Plays clips from memory, so there is no loading delay when a key is pressed. */
export class Player {
  #context = new AudioContext({ latencyHint: 'interactive' })
  #master = this.#context.createGain()
  #buffers = new Map<string, AudioBuffer>()
  #voices = new Map<string, Voice>()

  constructor(private onChange: (playing: ReadonlyMap<string, number>) => void) {
    this.#master.connect(this.#context.destination)
  }

  set volume(value: number) {
    this.#master.gain.value = value
  }

  /** Throws if the clip's audio can't be decoded. */
  async load(clip: Clip): Promise<void> {
    if (clip.synth) {
      const samples = render(clip.synth)
      const buffer = this.#context.createBuffer(1, samples.length, SAMPLE_RATE)
      buffer.copyToChannel(samples, 0)
      this.#buffers.set(clip.id, buffer)
    } else if (clip.audio) {
      this.#buffers.set(clip.id, await this.#context.decodeAudioData(await clip.audio.arrayBuffer()))
    }
  }

  unload(id: string): void {
    this.stop(id)
    this.#buffers.delete(id)
  }

  /** Starts a clip, restarting it if it is already playing. Returns false if it isn't loaded. */
  play(id: string, volume: number): boolean {
    const buffer = this.#buffers.get(id)
    if (!buffer) return false
    void this.#context.resume()
    this.#end(id)

    const source = this.#context.createBufferSource()
    source.buffer = buffer
    const gain = this.#context.createGain()
    gain.gain.value = volume
    source.connect(gain).connect(this.#master)
    const voice = { source, gain }
    source.onended = () => {
      if (this.#voices.get(id) !== voice) return
      this.#voices.delete(id)
      this.#report()
    }
    this.#voices.set(id, voice)
    source.start()
    this.#report()
    return true
  }

  stop(id: string): void {
    if (this.#end(id)) this.#report()
  }

  stopAll(): void {
    for (const id of [...this.#voices.keys()]) this.#end(id)
    this.#report()
  }

  /** Quick fade instead of a hard cut, which would click. */
  #end(id: string): boolean {
    const voice = this.#voices.get(id)
    if (!voice) return false
    this.#voices.delete(id)
    const now = this.#context.currentTime
    voice.gain.gain.setTargetAtTime(0, now, 0.01)
    voice.source.stop(now + 0.06)
    return true
  }

  #report(): void {
    this.onChange(new Map([...this.#voices].map(([id, v]) => [id, v.source.buffer!.duration])))
  }
}
