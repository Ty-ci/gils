'use client'

// An edit form's unsaved state, with its own undo / redo: every change is a
// step, except quick changes of the same field (typing), which merge into one.
// `field(key)` hands out a `[value, setValue]` pair like `useState`, so a form
// reads as before. Closing a changed form asks first (`useGuardedClose`).

import { useCallback, useState } from 'react'

import { useFeedback } from '@/app/rodina/_lib/feedback'

/** Changes of the same field within this long (ms) stay one step. */
const MERGE_WINDOW = 1500
const MAX_STEPS = 100

type State<T> = {
  past: T[]
  present: T
  future: T[]
  /** The kind of the last change and when it happened - for merging. */
  lastKey: string
  lastAt: number
}

type SetValue<V> = (next: V | ((current: V) => V)) => void

/**
 * `initial` is the form as it opened; `restored` (a form reopened after its
 * save failed) starts it with what was typed then - still unsaved.
 */
const useDraft = <T extends Record<string, unknown>>(initial: T, restored?: T) => {
  const [pristine] = useState(initial)
  const [state, setState] = useState<State<T>>(() => ({
    past: [],
    present: restored ?? initial,
    future: [],
    lastKey: '',
    lastAt: 0,
  }))

  /** Changes the draft; `mergeKey` names the kind of change, quick repeats of which merge. */
  const update = useCallback(
    (change: (current: T) => T, mergeKey = '') =>
      setState((current) => {
        const next = change(current.present)
        if (next === current.present) {
          return current
        }
        const now = Date.now()
        const merges =
          mergeKey !== '' && mergeKey === current.lastKey && now - current.lastAt < MERGE_WINDOW

        return {
          past: merges ? current.past : [...current.past, current.present].slice(-MAX_STEPS),
          present: next,
          future: [],
          lastKey: mergeKey,
          lastAt: now,
        }
      }),
    [],
  )

  /** One field as `[value, setValue]`; `setValue` takes a value or an updater, like `useState`'s. */
  const field = <K extends keyof T>(key: K): [T[K], SetValue<T[K]>] => [
    state.present[key],
    (next) =>
      update((current) => {
        const value =
          typeof next === 'function' ? (next as (value: T[K]) => T[K])(current[key]) : next

        return Object.is(value, current[key]) ? current : { ...current, [key]: value }
      }, `field:${String(key)}`),
  ]

  const undo = useCallback(
    () =>
      setState((current) =>
        current.past.length === 0
          ? current
          : {
              past: current.past.slice(0, -1),
              present: current.past.at(-1) as T,
              future: [current.present, ...current.future],
              lastKey: '',
              lastAt: 0,
            },
      ),
    [],
  )

  const redo = useCallback(
    () =>
      setState((current) =>
        current.future.length === 0
          ? current
          : {
              past: [...current.past, current.present],
              present: current.future[0],
              future: current.future.slice(1),
              lastKey: '',
              lastAt: 0,
            },
      ),
    [],
  )

  return {
    value: state.present,
    field,
    update,
    undo,
    redo,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    /** Undoing back to the start counts as no change. */
    isDirty: state.present !== pristine,
  }
}

export type Draft<T extends Record<string, unknown>> = ReturnType<typeof useDraft<T>>

/** An editor reopened after its save failed: what was typed, and why it didn't save. */
export type Restore<T> = { draft: T; error: string }

/** What a dialog needs to offer undo / redo of its form. */
export type DraftControls = Pick<Draft<never>, 'undo' | 'redo' | 'canUndo' | 'canRedo'>

/**
 * `onClose` that asks before throwing away unsaved changes. Resolves once
 * answered (`true` = closed) - Back waits for it (`useBackToClose`).
 */
export const useGuardedClose = (isDirty: boolean, onClose: () => void) => {
  const { confirm } = useFeedback()

  return async () => {
    if (
      isDirty &&
      !(await confirm('Zahodiť neuložené zmeny?', { confirmLabel: 'Zahodiť', danger: true }))
    ) {
      return false
    }
    onClose()

    return true
  }
}

export default useDraft
