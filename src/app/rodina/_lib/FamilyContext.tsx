'use client'

/* eslint-disable no-void -- "void" marks fire-and-forget calls */

// Loads the family once for the whole /rodina module and shares it with every
// page: the joined `Family`, edit mode, and `save()`.
//
// The last loaded family stays in the browser (`src/lib/client-cache.ts`, this
// tab only): the chronicle opens with it at once and refreshes in the
// background. The load also settles the stored passwords - the gate opened on
// them without asking (see `src/lib/access/client.ts`).
//
// Saves are optimistic: the change shows at once, the server writes the sheet
// and answers with the sheet as it is afterwards (which also brings in what
// others changed meanwhile) and an undo record. If the write fails, the page
// reads the sheet again - undoing the optimistic step - and says why; an
// editor that closed on Save reopens with what was typed (`saveFrom`).

import {
  createContext,
  Fragment,
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import { useFeedback } from '@/app/rodina/_lib/feedback'
import useHistory from '@/app/rodina/_lib/useHistory'
import { applyHistory, type Change, loadFamily, saveChanges } from '@/app/rodina/actions'
import {
  type AccessState,
  editPasswordFor,
  passwordFor,
  settleAccess,
  useEditAccess,
} from '@/lib/access/client'
import { storedCached, writeCached } from '@/lib/client-cache'
import { accessFor, type AccessKey, editAccessFor } from '@/lib/navigation'
import { applyChanges, type HistoryDirection } from '@/lib/rodina/changes'
import { buildFamily, type Family } from '@/lib/rodina/graph'
import type { FamilyData } from '@/lib/rodina/schema'

const ROUTE = '/rodina'
const VIEW_KEY = accessFor(ROUTE) as AccessKey
const EDIT_KEY = editAccessFor(ROUTE)
const EDITING_KEY = 'rodina:editing'
const CACHE_KEY = 'rodina'

type Kept = { data: FamilyData; demo: boolean }

type Status = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready' }

export type SaveState = 'idle' | 'saving' | 'saved' | 'error'

/** What the undo / redo buttons need. */
export type HistoryControls = {
  /** What undo would take back; `undefined` = nothing to undo. */
  undoLabel?: string
  redoLabel?: string
  isBusy: boolean
  undo: () => void
  redo: () => void
}

type SaveOptions = {
  /** No „Uložené“ toast - for quick, frequent saves whose result is plain to see. */
  quiet?: boolean
}

type FamilyContextValue = {
  family: Family | null
  status: Status
  demo: boolean
  /** Reads the sheet again now, past the server's short cache. */
  reload: () => void
  isReloading: boolean
  saveState: SaveState
  /** Opens the spreadsheet; empty unless the edit password is confirmed. */
  sheetUrl: string
  /** Edit mode is on: the edit password is unlocked and the person switched editing on. */
  editing: boolean
  /** Whether the edit password is unlocked in this browser. */
  canEdit: AccessState
  setEditing: (on: boolean) => void
  unlockEdit: (password: string) => Promise<boolean>
  /**
   * Shows the changes at once and writes them; resolves once the sheet
   * answered, with an error message, or null on success.
   */
  save: (changes: Change[], summary: string, options?: SaveOptions) => Promise<string | null>
  /**
   * For editors: closes (`close`) at once and saves. If the save fails,
   * `reopen` renders the editor again - with what was typed and the error.
   */
  saveFrom: (
    changes: Change[],
    summary: string,
    close: () => void,
    reopen?: (error: string, close: () => void) => ReactElement,
  ) => void
  /** Undo / redo of saved changes. */
  history: HistoryControls
  editPassword: () => string
}

const FamilyContext = createContext<FamilyContextValue | null>(null)

const loadFailed = { ok: false as const, reason: 'sheet' as const, message: 'Server neodpovedá.' }
const saveFailed = { ok: false as const, message: 'Server neodpovedá. Zmeny sa neuložili.' }

export const FamilyProvider = ({ children }: { children: ReactNode }) => {
  const { notify } = useFeedback()
  // This provider only mounts once the password gate opened - in the browser,
  // never on the server - so the tab's kept copy can be read right away.
  const [kept, setKept] = useState<Kept | undefined>(() => storedCached<Kept>(CACHE_KEY)?.data)
  const [loadError, setLoadError] = useState<string | undefined>()
  const [isReloading, setIsReloading] = useState(false)
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [sheetUrl, setSheetUrl] = useState('')
  const [editingWanted, setEditingWantedState] = useState(false)
  const [recovery, setRecovery] = useState<{ key: number; element: ReactElement } | null>(null)
  const edit = useEditAccess(ROUTE)
  const { stacks, record, peek, move, drop } = useHistory()

  // Saves run one after another; while some are still on their way, an earlier
  // answer would wipe a later optimistic step - so answers are held back until
  // the last one arrives.
  const pending = useRef(0)
  /** When the data shown was read from the sheet - an older answer (a server's short cache) is ignored. */
  const readAt = useRef(storedCached<Kept>(CACHE_KEY)?.readAt ?? 0)
  const notifyRef = useRef(notify)
  const demoRef = useRef(kept?.demo ?? false)

  // Edit mode survives a reload in this tab (not a new one): sessionStorage.
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(EDITING_KEY) === '1') {
        setEditingWantedState(true)
      }
    } catch {
      // No storage: edit mode lasts until reload.
    }
  }, [])
  const setEditingWanted = useCallback((on: boolean) => {
    setEditingWantedState(on)
    try {
      window.sessionStorage.setItem(EDITING_KEY, on ? '1' : '0')
    } catch {
      // ignore
    }
  }, [])

  /** Shows the family as the server read it, unless what is shown is newer, and keeps it for the tab. */
  const accept = useCallback((next: Kept, nextReadAt: number) => {
    if (nextReadAt < readAt.current) {
      return
    }
    readAt.current = nextReadAt
    setKept(next)
    writeCached(CACHE_KEY, { data: next, readAt: nextReadAt })
  }, [])

  const reload = useCallback(
    async ({ fresh = false }: { fresh?: boolean } = {}) => {
      setIsReloading(true)
      const password = passwordFor(ROUTE)
      const editPassword = editPasswordFor(ROUTE)
      const result = await loadFamily(password, editPassword, fresh).catch(() => loadFailed)
      setIsReloading(false)

      if (result.ok) {
        settleAccess(VIEW_KEY, password, true)
        settleAccess(EDIT_KEY, editPassword, result.canEdit)
        setSheetUrl(result.sheetUrl)
        setLoadError(undefined)
        // Saves on their way bring newer data themselves.
        if (pending.current === 0) {
          accept({ data: result.data, demo: result.demo }, result.readAt)
        }

        return
      }
      if (result.reason === 'access') {
        // The gate locks and asks again; this provider goes away with the page.
        settleAccess(VIEW_KEY, password, false)

        return
      }
      const message = ['Tabuľku sa nepodarilo načítať.', result.message && `(${result.message})`]
        .filter(Boolean)
        .join(' ')
      setLoadError(message)
      // With kept data on screen the error page doesn't show - say it, the data may be old.
      if (readAt.current > 0) {
        notifyRef.current(`${message} Zobrazujem posledné načítané údaje.`, { tone: 'error' })
      }
    },
    [accept],
  )

  useEffect(() => {
    void reload()
  }, [reload])

  const save = useCallback(
    async (changes: Change[], summary: string, { quiet = false }: SaveOptions = {}) => {
      setKept((current) => current && { ...current, data: applyChanges(current.data, changes) })
      pending.current += 1
      setSaveState('saving')

      const password = editPasswordFor(ROUTE)
      const result = await saveChanges(password, changes, summary).catch(() => saveFailed)
      pending.current -= 1

      if (result.ok) {
        if (pending.current === 0) {
          accept({ data: result.data, demo: demoRef.current }, result.readAt)
          setSaveState('saved')
        }
        const stepId = result.undo ? record(summary, result.undo) : undefined
        if (!quiet) {
          notify(`Uložené: ${summary}`, {
            action: stepId
              ? { label: 'Späť', onAction: () => void stepRef.current('undo', stepId) }
              : undefined,
          })
        }

        return null
      }

      setSaveState('error')
      if ('denied' in result && result.denied) {
        settleAccess(EDIT_KEY, password, false)
      }
      notify(result.message, { tone: 'error' })
      if (pending.current === 0) {
        await reload({ fresh: true })
      }

      return result.message
    },
    [accept, record, notify, reload],
  )

  const saveFrom = useCallback<FamilyContextValue['saveFrom']>(
    (changes, summary, close, reopen) => {
      close()
      void save(changes, summary).then((message) => {
        if (message && reopen) {
          setRecovery({ key: Date.now(), element: reopen(message, () => setRecovery(null)) })
        }
      })
    },
    [save],
  )

  const [isStepping, setIsStepping] = useState(false)
  const stepping = useRef(false)

  /** Undoes (or redoes) the latest step - or, from a toast, that step only if it is still the latest. */
  const step = async (direction: HistoryDirection, onlyId?: string) => {
    const entry = peek(direction)
    if (!entry || stepping.current) {
      return
    }
    if (onlyId && entry.id !== onlyId) {
      notify('Medzitým pribudla ďalšia zmena – vráťte ju tlačidlom Späť v lište úprav.')

      return
    }
    if (pending.current > 0) {
      notify('Počkajte, kým sa uloží posledná zmena.')

      return
    }
    stepping.current = true
    setIsStepping(true)
    setSaveState('saving')
    const password = editPasswordFor(ROUTE)
    const result = await applyHistory(password, entry.patches, direction, entry.label).catch(
      () => saveFailed,
    )
    if (result.ok) {
      move(entry.id, direction)
      accept({ data: result.data, demo: demoRef.current }, result.readAt)
      setSaveState('saved')
      notify(`${direction === 'undo' ? 'Vrátené' : 'Znova'}: ${entry.label}`)
    } else {
      setSaveState('error')
      if ('stale' in result && result.stale) {
        drop(entry.id)
      }
      if ('denied' in result && result.denied) {
        settleAccess(EDIT_KEY, password, false)
      }
      notify(result.message, { tone: 'error' })
    }
    stepping.current = false
    setIsStepping(false)
  }
  const stepRef = useRef(step)

  // The latest of each, for callbacks that outlive a render (toast actions, answers on their way).
  useEffect(() => {
    notifyRef.current = notify
    demoRef.current = kept?.demo ?? false
    stepRef.current = step
  })

  const undoEntry = stacks.undo.at(-1)
  const redoEntry = stacks.redo.at(-1)
  const historyControls = useMemo<HistoryControls>(
    () => ({
      undoLabel: undoEntry?.label,
      redoLabel: redoEntry?.label,
      isBusy: isStepping || saveState === 'saving',
      undo: () => void stepRef.current('undo'),
      redo: () => void stepRef.current('redo'),
    }),
    [undoEntry?.label, redoEntry?.label, isStepping, saveState],
  )

  const data = kept?.data
  const family = useMemo(() => (data ? buildFamily(data) : null), [data])

  let status: Status = { state: 'loading' }
  if (family) {
    status = { state: 'ready' }
  } else if (loadError) {
    status = { state: 'error', message: loadError }
  }

  const value = useMemo<FamilyContextValue>(
    () => ({
      family,
      status,
      demo: kept?.demo ?? false,
      reload: () => void reload({ fresh: true }),
      isReloading,
      saveState,
      sheetUrl,
      editing: editingWanted && edit.state === 'open',
      canEdit: edit.state,
      setEditing: setEditingWanted,
      unlockEdit: async (password) => {
        const ok = await edit.unlock(password)
        if (ok) {
          setEditingWanted(true)
          // The sheet link comes with a load that knows the edit password.
          void reload()
        }

        return ok
      },
      save,
      saveFrom,
      history: historyControls,
      editPassword: () => editPasswordFor(ROUTE),
    }),
    // `status` is derived from `family` and `loadError`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      family,
      loadError,
      kept?.demo,
      reload,
      isReloading,
      saveState,
      sheetUrl,
      editingWanted,
      edit,
      setEditingWanted,
      save,
      saveFrom,
      historyControls,
    ],
  )

  return (
    <FamilyContext.Provider value={value}>
      {children}
      {recovery && family ? <Fragment key={recovery.key}>{recovery.element}</Fragment> : null}
    </FamilyContext.Provider>
  )
}

export const useFamilyContext = () => {
  const context = useContext(FamilyContext)
  if (!context) {
    throw new Error('useFamilyContext outside FamilyProvider')
  }

  return context
}

/** The loaded family; pages render inside `FamilyGate`, so it is always there. */
export const useFamily = (): Family => {
  const { family } = useFamilyContext()
  if (!family) {
    throw new Error('useFamily before the family loaded')
  }

  return family
}

/** URL of a Drive file through the media route; `w` asks for a resized photo. */
export const mediaUrl = (fileId: string | null, width?: number) =>
  fileId
    ? [`/rodina/media/${encodeURIComponent(fileId)}`, width ? `?w=${width}` : ''].join('')
    : null
