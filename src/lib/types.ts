export interface Clip {
  id: string
  name: string
  /** Words or short phrases that should bring this clip up. */
  triggers: string[]
  /** 0 to 1.5 */
  volume: number
  pinned: boolean
  /** Name of a built-in synthesized sound. Imported clips have `audio` instead. */
  synth?: string
  audio?: Blob
  createdAt: number
}
