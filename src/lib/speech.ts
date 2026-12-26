/**
 * Wrapper around the browser's speech recognition. TypeScript's DOM types don't cover it (nor
 * the newer on-device and phrase features), so the parts used here are declared below.
 */
interface RecognitionResultEvent extends Event {
  results: ArrayLike<ArrayLike<{ transcript: string }>>
}
interface Recognition extends EventTarget {
  continuous: boolean
  interimResults: boolean
  lang: string
  processLocally?: boolean
  phrases?: unknown[]
  start(): void
  abort(): void
  onstart: (() => void) | null
  onresult: ((e: RecognitionResultEvent) => void) | null
  onerror: ((e: Event & { error: string }) => void) | null
  onend: (() => void) | null
}
interface LocalOptions {
  langs: string[]
  processLocally: boolean
}
interface RecognitionClass {
  new (): Recognition
  available?(options: LocalOptions): Promise<LocalStatus>
  install?(options: LocalOptions): Promise<boolean>
}
type LocalStatus = 'unavailable' | 'downloadable' | 'downloading' | 'available'

const globals = globalThis as {
  SpeechRecognition?: RecognitionClass
  webkitSpeechRecognition?: RecognitionClass
  SpeechRecognitionPhrase?: new (phrase: string, boost: number) => unknown
}
const Engine = globals.SpeechRecognition ?? globals.webkitSpeechRecognition

const LANG = 'en-US'
const LOCAL: LocalOptions = { langs: [LANG], processLocally: true }

export const speechSupported = Engine !== undefined

/** Whether speech can be transcribed on this computer instead of on the browser's servers. */
export async function localStatus(): Promise<LocalStatus> {
  try {
    return (await Engine?.available?.(LOCAL)) ?? 'unavailable'
  } catch {
    return 'unavailable'
  }
}

export async function installLocal(): Promise<boolean> {
  try {
    return (await Engine?.install?.(LOCAL)) ?? false
  } catch {
    return false
  }
}

const FATAL: Record<string, string> = {
  'not-allowed': 'The microphone is blocked. Allow it from the icon in the address bar, then try again.',
  'service-not-allowed':
    'Speech recognition is turned off. On an iPhone, turn on Dictation in Settings under General, Keyboard. Elsewhere, try desktop Chrome.',
  'audio-capture': 'No microphone was found. Plug one in or pick one in your system settings.',
  'language-not-supported': 'This speech engine has no English model. Switch engines and try again.',
}
const NETWORK = 'Speech recognition can’t reach its server. Check your connection, or try desktop Chrome.'
const MAX_FAILURES = 4

export interface ListenerOptions {
  local: boolean
  /** Words to listen for especially, where the engine supports it. */
  phrases: string[]
  onStart(): void
  /** Everything heard this session, re-sent in full on every change. */
  onText(text: string): void
  /** The browser ended the session; a new one starts by itself. */
  onSessionEnd(): void
  onFail(message: string): void
}

/** Listens until stopped. Browsers end sessions every so often, so it restarts them. */
export class Listener {
  #recognition: Recognition | null = null
  #retry: ReturnType<typeof setTimeout> | undefined
  #failures = 0
  #usePhrases = true
  /** Phones cut the mic when the page is hidden; listening picks up again on return. */
  #suspended = false

  constructor(private options: ListenerOptions) {
    document.addEventListener('visibilitychange', this.#onVisibility)
    this.#begin()
  }

  #onVisibility = () => {
    if (document.hidden || !this.#suspended) return
    this.#suspended = false
    this.#failures = 0
    clearTimeout(this.#retry)
    this.options.onSessionEnd()
    this.#begin()
  }

  stop(): void {
    document.removeEventListener('visibilitychange', this.#onVisibility)
    clearTimeout(this.#retry)
    const recognition = this.#recognition
    this.#recognition = null
    recognition?.abort()
  }

  #fail(message: string): void {
    this.stop()
    this.options.onFail(message)
  }

  #begin(): void {
    if (!Engine) return
    const r = new Engine()
    this.#recognition = r
    r.continuous = true
    r.interimResults = true
    r.lang = LANG
    if (this.options.local) {
      r.processLocally = true
      if (this.#usePhrases && globals.SpeechRecognitionPhrase && 'phrases' in r) {
        r.phrases = this.options.phrases.map((p) => new globals.SpeechRecognitionPhrase!(p, 3))
      }
    }

    // Events from a session that was stopped or replaced are ignored.
    const current = () => this.#recognition === r
    r.onstart = () => {
      if (current()) this.options.onStart()
    }
    r.onresult = (e) => {
      if (!current()) return
      this.#failures = 0
      this.options.onText(Array.from(e.results, (result) => result[0].transcript).join(' '))
    }
    r.onerror = (e) => {
      if (!current()) return
      // In the background, these mean the phone took the mic away, not that it's blocked.
      if (FATAL[e.error] && document.hidden) this.#suspended = true
      else if (FATAL[e.error]) this.#fail(FATAL[e.error])
      else if (e.error === 'phrases-not-supported') this.#usePhrases = false
      else if (e.error === 'network' && ++this.#failures >= MAX_FAILURES) this.#fail(NETWORK)
    }
    r.onend = () => {
      if (!current()) return
      this.options.onSessionEnd()
      if (this.#suspended && document.hidden) return
      this.#suspended = false
      this.#retry = setTimeout(() => this.#begin(), this.#failures ? 300 * 2 ** this.#failures : 50)
    }
    try {
      r.start()
    } catch (e) {
      if (document.hidden) this.#suspended = true
      else this.#fail(`Speech recognition couldn’t start: ${e instanceof Error ? e.message : e}`)
    }
  }
}
