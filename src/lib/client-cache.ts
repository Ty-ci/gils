'use client'

// Data a password-gated page last loaded, kept in the browser so the page
// opens at once (moving between pages, reloading the tab) and refreshes in the
// background. In memory for moving between pages, and in sessionStorage (this
// tab only, gone when it closes) for reloads. Signing out clears it, as does a
// password that stopped working.

/** Bump when the shape of cached data changes, so an old copy is never shown. */
const VERSION = 1
/** Everything this site keeps per tab starts with it, so `clearCached` finds it all. */
export const SESSION_PREFIX = 'gils:'
const storageKey = (key: string) => `${SESSION_PREFIX}cache:v${VERSION}:${key}`

export type Cached<D> = { data: D; readAt: number }

const memory = new Map<string, Cached<unknown>>()

/** The copy in memory - safe while rendering, as it is empty on the server. */
export const memoryCached = <D>(key: string) => memory.get(key) as Cached<D> | undefined

/** The copy in memory, else the one stored for this tab. Browser only. */
export const storedCached = <D>(key: string): Cached<D> | undefined => {
  const inMemory = memoryCached<D>(key)
  if (inMemory || typeof window === 'undefined') {
    return inMemory
  }
  try {
    const raw = window.sessionStorage.getItem(storageKey(key))
    if (!raw) {
      return undefined
    }
    const parsed = JSON.parse(raw) as Cached<D>
    memory.set(key, parsed)

    return parsed
  } catch {
    return undefined
  }
}

export const writeCached = <D>(key: string, entry: Cached<D>) => {
  memory.set(key, entry)
  try {
    window.sessionStorage.setItem(storageKey(key), JSON.stringify(entry))
  } catch {
    // Storage full or blocked: the copy in memory still serves moving between pages.
  }
}

/** Forgets everything this site keeps for the tab: cached data and the undo history. */
export const clearCached = () => {
  memory.clear()
  try {
    Object.keys(window.sessionStorage)
      .filter((name) => name.startsWith(SESSION_PREFIX))
      .forEach((name) => window.sessionStorage.removeItem(name))
  } catch {
    // Nothing stored, nothing to remove.
  }
}
