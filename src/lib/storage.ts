import { openDB, type DBSchema } from 'idb'
import { starterClips } from './starters'
import type { Clip } from './types'
import type { Vector } from './model'

interface Schema extends DBSchema {
  clips: { key: string; value: Clip }
  /** Sentence vectors by text, so examples are only computed once. */
  vectors: { key: string; value: Vector }
}

const db = openDB<Schema>('redban', 2, {
  async upgrade(database, from, _to, tx) {
    if (from < 1) {
      database.createObjectStore('clips', { keyPath: 'id' })
      // Only runs when the database is first created, so deleted starters stay deleted.
      for (const clip of starterClips()) void tx.objectStore('clips').put(clip)
    }
    if (from < 2) database.createObjectStore('vectors')
    if (from === 1) {
      // Clips saved before matching by meaning existed. Keep the user's edits, add what's new.
      const starters = new Map(starterClips().map((c) => [c.id, c]))
      const store = tx.objectStore('clips')
      for (const clip of await store.getAll()) {
        void store.put({ ...clip, examples: starters.get(clip.id)?.examples ?? [], learned: [] })
      }
    }
  },
  // Another tab still has the old version of the app open, and has to be closed first.
  blocked: () => dispatchEvent(new Event('redban:blocked')),
  // Another tab has a newer version of the app: let it upgrade the database.
  blocking(_current, _blocked, event) {
    ;(event.target as IDBDatabase).close()
  },
})
// Failure is handled by whoever awaits it; this only stops an "unhandled rejection" warning.
db.catch(() => {})

export async function loadClips(): Promise<Clip[]> {
  return (await (await db).getAll('clips')).sort((a, b) => a.createdAt - b.createdAt)
}

export async function saveClip(clip: Clip): Promise<void> {
  await (await db).put('clips', clip)
}

export async function deleteClip(id: string): Promise<void> {
  await (await db).delete('clips', id)
}

/** Stored vectors for these texts. Missing ones are left out; so is everything if storage fails. */
export async function loadVectors(texts: string[]): Promise<Map<string, Vector>> {
  const found = new Map<string, Vector>()
  try {
    const store = (await db).transaction('vectors').store
    await Promise.all(
      texts.map(async (text) => {
        const vector = await store.get(text)
        if (vector) found.set(text, vector)
      }),
    )
  } catch {
    // They'll be computed again.
  }
  return found
}

export async function saveVector(text: string, vector: Vector): Promise<void> {
  try {
    await (await db).put('vectors', vector, text)
  } catch {
    // Only costs a recomputation next time.
  }
}

export interface Settings {
  volume: number
  headphones: boolean
  local: boolean
  /** Match by meaning, not only trigger words. */
  smart: boolean
  /** Remember which lines each sound was played for. */
  learn: boolean
}

const DEFAULTS: Settings = { volume: 0.9, headphones: false, local: false, smart: true, learn: true }

export function loadSettings(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('redban') ?? '{}') }
  } catch {
    return { ...DEFAULTS }
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem('redban', JSON.stringify(settings))
  } catch {
    // Storage is blocked or full; settings just won't be remembered.
  }
}
