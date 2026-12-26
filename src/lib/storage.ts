import { openDB, type DBSchema } from 'idb'
import { starterClips } from './starters'
import type { Clip } from './types'

interface Schema extends DBSchema {
  clips: { key: string; value: Clip }
}

const db = openDB<Schema>('redban', 1, {
  upgrade(database, _old, _new, tx) {
    database.createObjectStore('clips', { keyPath: 'id' })
    // Only runs when the database is first created, so deleted starters stay deleted.
    for (const clip of starterClips()) void tx.objectStore('clips').put(clip)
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

export interface Settings {
  volume: number
  headphones: boolean
  local: boolean
}

const DEFAULTS: Settings = { volume: 0.9, headphones: false, local: false }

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
