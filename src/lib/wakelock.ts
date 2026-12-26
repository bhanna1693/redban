/** Keeps the screen on while `wanted` is true, in browsers that allow it. */
export class ScreenAwake {
  #wanted = false
  #lock: WakeLockSentinel | null = null

  constructor() {
    // The browser drops the lock whenever the page is hidden.
    document.addEventListener('visibilitychange', () => void this.#sync())
  }

  set wanted(value: boolean) {
    this.#wanted = value
    void this.#sync()
  }

  async #sync(): Promise<void> {
    if (!this.#wanted) {
      const lock = this.#lock
      this.#lock = null
      await lock?.release().catch(() => {})
      return
    }
    if (document.hidden || !navigator.wakeLock || (this.#lock && !this.#lock.released)) return
    try {
      const lock = await navigator.wakeLock.request('screen')
      // Listening may have stopped, or another request won, while this one was pending.
      if (this.#wanted && (!this.#lock || this.#lock.released)) this.#lock = lock
      else await lock.release()
    } catch {
      // Refused, e.g. in low power mode. The app works without it.
    }
  }
}
