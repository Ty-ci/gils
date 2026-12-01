'use client'

// The browser's (and the phone's) Back button closes the top-most open dialog
// instead of leaving the page: opening a dialog adds a history entry for the
// same address, Back takes it off again. Closing a dialog any other way (×,
// Esc, Save) takes its entry off too, so the history stays as if it was never
// there.
//
// Next 15 patches `history.pushState` and copies its own state into the entry,
// so the router treats it as its own. Server actions (every load and save)
// overwrite the current entry's state, though, so entries are tracked here in
// a stack rather than trusted to carry a marker.

import { useEffect, useRef } from 'react'

type Entry = {
  id: number
  /** The address when it was pushed - a different one means the dialog was left by a link. */
  href: string
  /** May ask first (unsaved changes) - then resolves once answered. */
  close: () => unknown
  isOpen: () => boolean
}

/** Open dialogs, bottom to top. */
const stack: Entry[] = []
let nextId = 1
/** A link or `router.push` from inside a dialog: its entry stays, nothing is taken back. */
let isNavigating = false
/** `history.back()` calls of this module whose `popstate` is still to come - not a person's Back. */
let ownBacks = 0

const MARK = 'gilsDialog'

const push = (entry: Entry) => {
  stack.push(entry)
  window.history.pushState({ [MARK]: entry.id }, '')
}

const onPopState = (event: PopStateEvent) => {
  if (ownBacks > 0) {
    ownBacks -= 1

    return
  }
  if (stack.length === 0) {
    return
  }
  const landedOn = (event.state as Record<string, unknown> | null)?.[MARK]
  const below = stack.findIndex((entry) => entry.id === landedOn)
  // Landed on a known dialog's entry: everything above it closes. Anywhere
  // else (the page, or an entry whose marker a server action wiped): Back took
  // one entry, so the top-most dialog closes.
  const closing = below === -1 ? stack.splice(-1) : stack.splice(below + 1)
  // Top-most first.
  closing.reverse()
  closing.forEach((entry) => {
    void Promise.resolve(entry.close()).then(() =>
      // Still open (the person chose to keep editing): back on the stack.
      setTimeout(() => {
        if (entry.isOpen() && !stack.includes(entry)) {
          push(entry)
        }
      }, 0),
    )
  })
}

const onClick = (event: MouseEvent) => {
  const link = (event.target as Element | null)?.closest?.('a[href]')
  if (
    stack.length > 0 &&
    link &&
    link.getAttribute('target') !== '_blank' &&
    !link.getAttribute('href')?.startsWith('#')
  ) {
    isNavigating = true
  }
}

let listening = false
const listen = () => {
  if (!listening) {
    listening = true
    window.addEventListener('popstate', onPopState)
    // Capture phase: before the link's own handler closes the dialog.
    document.addEventListener('click', onClick, true)
  }
}

/** Call right before navigating away from inside a dialog (`router.push`), so its entry isn't taken back. */
export const navigatingAway = () => {
  isNavigating = true
}

/** Whether any dialog is open - page-wide shortcuts stay quiet then. */
export const isDialogOpen = () => stack.length > 0

/**
 * Ties a dialog to the history while `isOpen`. `onClose` may ask first and
 * resolve once answered. Returns whether the dialog is the top-most one now -
 * only that one answers keyboard shortcuts.
 */
export const useBackToClose = (isOpen: boolean, onClose: () => unknown) => {
  const closeRef = useRef(onClose)
  const openRef = useRef(isOpen)
  const entryRef = useRef<Entry | null>(null)

  // The latest of both, for Back (which comes between renders).
  useEffect(() => {
    closeRef.current = onClose
    openRef.current = isOpen
  })

  useEffect(() => {
    if (!isOpen) {
      return undefined
    }
    listen()
    let isAlive = true
    const entry: Entry = {
      id: nextId,
      href: window.location.href,
      close: () => closeRef.current(),
      isOpen: () => isAlive && openRef.current,
    }
    nextId += 1
    entryRef.current = entry
    // A tick later: React's development double mount then never touches the history.
    const timer = setTimeout(() => {
      isNavigating = false
      push(entry)
    }, 0)

    return () => {
      clearTimeout(timer)
      isAlive = false
      entryRef.current = null
      const at = stack.indexOf(entry)
      if (at !== -1) {
        stack.splice(at, 1)
        // Taken back only while it is on top and the address unchanged; a link
        // from inside the dialog keeps it (Back then lands on the page).
        if (!isNavigating && at === stack.length && window.location.href === entry.href) {
          ownBacks += 1
          window.history.back()
        }
      }
      if (stack.length === 0) {
        isNavigating = false
      }
    }
  }, [isOpen])

  return {
    /** Whether this dialog is the top-most open one, at the moment of asking. */
    isTop: () => entryRef.current !== null && stack.at(-1) === entryRef.current,
  }
}
