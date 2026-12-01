'use client'

// The undo / redo stacks of saved changes: the last steps each way, kept for
// this tab (sessionStorage - like the cached family, nothing stays on the
// device once the tab closes; signing out clears it). Each step holds the rows
// a save touched (`RowPatch`, see `src/lib/rodina/changes.ts`).

import { useCallback, useEffect, useState } from 'react'

import { SESSION_PREFIX } from '@/lib/client-cache'
import type { HistoryDirection, RowPatch } from '@/lib/rodina/changes'

export type HistoryEntry = { id: string; label: string; at: number; patches: RowPatch[] }

type Stacks = { undo: HistoryEntry[]; redo: HistoryEntry[] }

const KEY = `${SESSION_PREFIX}rodina:history`
const LIMIT = 15
const EMPTY: Stacks = { undo: [], redo: [] }

/** Used when sessionStorage is blocked: the history then lasts until the page reloads. */
let memory: Stacks = EMPTY

const read = (): Stacks => {
  try {
    const raw = window.sessionStorage.getItem(KEY)
    if (raw === null) {
      return memory
    }
    const parsed = JSON.parse(raw) as Partial<Stacks>

    return Array.isArray(parsed.undo) && Array.isArray(parsed.redo)
      ? { undo: parsed.undo, redo: parsed.redo }
      : EMPTY
  } catch {
    return memory
  }
}

/** Saves the stacks; when storage is full, the oldest steps go first. */
const write = (stacks: Stacks): Stacks => {
  let next = stacks
  for (;;) {
    memory = next
    try {
      window.sessionStorage.setItem(KEY, JSON.stringify(next))

      return next
    } catch {
      if (next.undo.length > 0) {
        next = { ...next, undo: next.undo.slice(1) }
      } else if (next.redo.length > 0) {
        next = { ...next, redo: next.redo.slice(1) }
      } else {
        return next
      }
    }
  }
}

const useHistory = () => {
  const [stacks, setStacks] = useState<Stacks>(EMPTY)

  useEffect(() => {
    setStacks(read())
  }, [])

  const update = useCallback((change: (current: Stacks) => Stacks) => {
    setStacks(write(change(read())))
  }, [])

  /** A new step: on top of the undo stack; redo is gone. Returns the step's id. */
  const record = useCallback(
    (label: string, patches: RowPatch[]) => {
      const id = crypto.randomUUID()
      update((current) => ({
        undo: [...current.undo, { id, label, at: Date.now(), patches }].slice(-LIMIT),
        redo: [],
      }))

      return id
    },
    [update],
  )

  /** The step undo (or redo) would take now. */
  const peek = useCallback((direction: HistoryDirection) => read()[direction].at(-1), [])

  /** A step taken: from one stack onto the other. */
  const move = useCallback(
    (id: string, direction: HistoryDirection) =>
      update((current) => {
        const entry = current[direction].find((each) => each.id === id)
        if (!entry) {
          return current
        }
        const moved = {
          undo: current.undo.filter((each) => each.id !== id),
          redo: current.redo.filter((each) => each.id !== id),
        }
        const other = direction === 'undo' ? 'redo' : 'undo'
        moved[other] = [...moved[other], entry].slice(-LIMIT)

        return moved
      }),
    [update],
  )

  /** A step that can't be taken any more (the rows changed since) - forgotten. */
  const drop = useCallback(
    (id: string) =>
      update((current) => ({
        undo: current.undo.filter((each) => each.id !== id),
        redo: current.redo.filter((each) => each.id !== id),
      })),
    [update],
  )

  return { stacks, record, peek, move, drop }
}

export default useHistory
