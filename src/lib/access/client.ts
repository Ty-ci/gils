'use client'

// The browser half of the password gate: remembers entered passwords in
// localStorage, and decides per path whether to show the page (or allow
// changes), check a stored password with the server, or ask for one. The look
// is in `src/app/_components`: `AccessGate`, `EditUnlock`, and `AccessMenu`
// (who's signed in with what, and signing out).
//
// A page that loads everything it shows through a password-checking server
// action (`checkedByPage` below) doesn't wait for a separate check: it opens on
// a stored password at once - from data kept in the browser, if any - and its
// first load confirms the password or locks the page again (`settleAccess`).
// That saves a round trip on every visit.

import { useEffect, useSyncExternalStore } from 'react'

import { verifyAccess } from '@/lib/access/actions'
import { clearCached } from '@/lib/client-cache'
import { accessFor, type AccessKey, accessKeys, editAccessFor, isAccessKey } from '@/lib/navigation'

/**
 * Paths whose page checks the password with its own data load (see above).
 * Never list a page whose content ships in the bundle. (Belongs on the routes
 * in `src/lib/navigation.ts` as a flag once that file is open for edits.)
 */
const checkedByPage = ['/rodina', '/jednotka/alumni']

const isCheckedByPage = (pathname: string) =>
  checkedByPage.some((path) => pathname === path || pathname.startsWith(`${path}/`))

const storageKey = (key: AccessKey) => `gils:access:${key}`

// Kept in memory too: localStorage can be blocked (private windows, strict
// settings), and the session should still work then — just not persist.
const remembered = new Map<AccessKey, string>()

/** Keys the server has confirmed during this page load, so client-side
 * navigation between locked pages doesn't ask the server again. */
const confirmed = new Set<AccessKey>()

/** Keys whose stored password couldn't be checked (offline, server error): ask again, keep it. */
const unchecked = new Set<AccessKey>()

/** The stored password for `key`, or `''` when there is none. */
export const storedPassword = (key: AccessKey | null): string => {
  if (key === null) {
    return ''
  }

  try {
    return remembered.get(key) ?? window.localStorage.getItem(storageKey(key)) ?? ''
  } catch {
    return remembered.get(key) ?? ''
  }
}

/** Called whenever a password is stored, dropped or confirmed. */
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())

const remember = (key: AccessKey, password: string) => {
  remembered.set(key, password)
  confirmed.add(key)
  unchecked.delete(key)
  try {
    window.localStorage.setItem(storageKey(key), password)
  } catch {
    // Storage unavailable: the in-memory copy carries this visit.
  }
  notify()
}

const forget = (key: AccessKey) => {
  remembered.delete(key)
  confirmed.delete(key)
  unchecked.delete(key)
  try {
    window.localStorage.removeItem(storageKey(key))
  } catch {
    // Nothing stored, nothing to remove.
  }
  notify()
}

// Another tab storing or dropping a password counts too.
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  window.addEventListener('storage', listener)

  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

/** A string, so an unchanged set compares equal between renders. */
const activeKeysSnapshot = () => accessKeys.filter((key) => storedPassword(key) !== '').join(' ')

/**
 * The keys this browser holds a password for, in `accessKeys` order. Empty
 * on the server and during hydration. A stored password that stopped working
 * drops out as soon as a page checks it.
 */
export const useActiveKeys = (): AccessKey[] => {
  const snapshot = useSyncExternalStore(subscribe, activeKeysSnapshot, () => '')

  return snapshot.split(' ').filter(isAccessKey)
}

/**
 * Forgets the passwords for `keys` (all of them by default), the data kept in
 * this tab, and reloads the page, so nothing loaded with them stays on screen:
 * a locked page asks for its password again, an editable one turns read-only.
 */
export const signOut = (keys: readonly AccessKey[] = accessKeys) => {
  keys.forEach(forget)
  clearCached()
  window.location.reload()
}

/** The stored password for the key that guards `pathname`. */
export const passwordFor = (pathname: string): string => storedPassword(accessFor(pathname))

/** The stored password for the key that allows changes at `pathname`. */
export const editPasswordFor = (pathname: string): string => storedPassword(editAccessFor(pathname))

/**
 * What a page's own load said about the stored `password` for `key`: confirmed,
 * or refused - then it is forgotten (unless another one was stored meanwhile)
 * and the gate asks again. A refused view password also drops the data kept in
 * this tab.
 */
export const settleAccess = (key: AccessKey, password: string, granted: boolean) => {
  if (password === '' || storedPassword(key) !== password) {
    return
  }
  if (granted) {
    if (!confirmed.has(key)) {
      confirmed.add(key)
      notify()
    }

    return
  }
  forget(key)
  if (!key.endsWith('-edit')) {
    clearCached()
  }
}

export type AccessState = 'checking' | 'open' | 'locked'

const stateOf = (key: AccessKey | null, presume: boolean): AccessState => {
  if (key === null || confirmed.has(key)) {
    return 'open'
  }
  if (unchecked.has(key) || storedPassword(key) === '') {
    return 'locked'
  }

  return presume ? 'open' : 'checking'
}

/**
 * Whether `key` is unlocked in this browser. `null` (public) is open at once;
 * a key starts as `checking` on the server (so hydration matches), then opens
 * if a stored password works (or, with `presume`, at once - the page's load
 * settles it), or turns `locked` and waits for `unlock`.
 */
const useKey = (key: AccessKey | null, presume: boolean) => {
  const state = useSyncExternalStore(
    subscribe,
    () => stateOf(key, presume),
    () => (key === null ? 'open' : 'checking'),
  )

  useEffect(() => {
    if (key === null || state !== 'checking') {
      return undefined
    }

    let isActive = true
    const password = storedPassword(key)
    verifyAccess(key, password).then(
      (granted) => {
        if (isActive) {
          settleAccess(key, password, granted)
        }
      },
      () => {
        // Offline or a server failure: better ask again than show - but keep the password.
        if (isActive) {
          unchecked.add(key)
          notify()
        }
      },
    )

    return () => {
      isActive = false
    }
  }, [key, state])

  /** Tries a password; on success it is stored and the page opens. */
  const unlock = async (password: string): Promise<boolean> => {
    if (key === null) {
      return true
    }

    const granted = await verifyAccess(key, password)
    if (granted) {
      remember(key, password)
    }

    return granted
  }

  return { state, unlock }
}

/** Whether the page at `pathname` may be shown. */
export const useAccess = (pathname: string) =>
  useKey(accessFor(pathname), isCheckedByPage(pathname))

/** Whether what the page at `pathname` shows may be changed from this browser. */
export const useEditAccess = (pathname: string) =>
  useKey(editAccessFor(pathname), isCheckedByPage(pathname))
