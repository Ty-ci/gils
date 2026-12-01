'use client'

// Loads the family once for the whole /rodina module and shares it with every
// page: the joined `Family`, edit mode, and `save()` that writes a batch of
// changes and swaps in what the sheet holds afterwards.

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'

import { authorizeMedia, type Change, loadFamily, saveChanges } from '@/app/rodina/actions'
import { editPasswordFor, passwordFor, useEditAccess } from '@/lib/access/client'
import { buildFamily, type Family } from '@/lib/rodina/graph'
import type { FamilyData } from '@/lib/rodina/schema'

const ROUTE = '/rodina'
const EDITING_KEY = 'rodina:editing'

type Status = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready' }

type FamilyContextValue = {
  family: Family | null
  status: Status
  demo: boolean
  reload: () => void
  /** Edit mode is on: the edit password is unlocked and the person switched editing on. */
  editing: boolean
  /** Whether the edit password is unlocked in this browser. */
  canEdit: 'checking' | 'open' | 'locked'
  setEditing: (on: boolean) => void
  unlockEdit: (password: string) => Promise<boolean>
  /** Writes the changes; resolves with an error message, or null on success. */
  save: (changes: Change[], summary: string) => Promise<string | null>
  editPassword: () => string
}

const FamilyContext = createContext<FamilyContextValue | null>(null)

export const FamilyProvider = ({ children }: { children: ReactNode }) => {
  const [data, setData] = useState<FamilyData | null>(null)
  const [demo, setDemo] = useState(false)
  const [status, setStatus] = useState<Status>({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [editingWanted, setEditingWantedState] = useState(false)
  const edit = useEditAccess(ROUTE)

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

  useEffect(() => {
    let active = true
    const password = passwordFor(ROUTE)
    setStatus({ state: 'loading' })
    loadFamily(password).then(
      (result) => {
        if (!active) {
          return
        }
        if (result.ok) {
          setData(result.data)
          setDemo(result.demo)
          setStatus({ state: 'ready' })
          void authorizeMedia(password)
        } else {
          setStatus({
            state: 'error',
            message:
              result.reason === 'access'
                ? 'Heslo sa medzitým zmenilo. Obnovte stránku a zadajte nové.'
                : ['Tabuľku sa nepodarilo načítať.', result.message && `(${result.message})`]
                    .filter(Boolean)
                    .join(' '),
          })
        }
      },
      () => active && setStatus({ state: 'error', message: 'Server neodpovedá. Skúste to znova.' }),
    )

    return () => {
      active = false
    }
  }, [attempt])

  const family = useMemo(() => (data ? buildFamily(data) : null), [data])

  const save = useCallback(async (changes: Change[], summary: string) => {
    const result = await saveChanges(editPasswordFor(ROUTE), changes, summary).catch(() => null)
    if (!result) {
      return 'Server neodpovedá. Zmeny sa neuložili.'
    }
    if (!result.ok) {
      return result.message
    }
    setData(result.data)

    return null
  }, [])

  const value = useMemo<FamilyContextValue>(
    () => ({
      family,
      status,
      demo,
      reload: () => setAttempt((count) => count + 1),
      editing: editingWanted && edit.state === 'open',
      canEdit: edit.state,
      setEditing: setEditingWanted,
      unlockEdit: async (password) => {
        const ok = await edit.unlock(password)
        if (ok) {
          setEditingWanted(true)
        }

        return ok
      },
      save,
      editPassword: () => editPasswordFor(ROUTE),
    }),
    [family, status, demo, editingWanted, edit, save, setEditingWanted],
  )

  return <FamilyContext.Provider value={value}>{children}</FamilyContext.Provider>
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
