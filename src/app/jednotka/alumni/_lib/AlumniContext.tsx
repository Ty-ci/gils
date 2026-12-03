'use client'

 

// Loads the alumni sheet once for the whole /jednotka/alumni section and
// shares it with every page: the joined `Alumni`, edit mode, `save()`, a toast,
// a confirm dialog, and two bits of state that travel between pages - the
// directory's filters and the audience handed to the reach plan.
//
// Like the family chronicle: the last load stays in this tab and opens at
// once, saves are optimistic and a failed save reloads the sheet.

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components'

import { fontVariables } from '@/app/jednotka/alumni/_lib/fonts'
import { type Change, loadAlumni, saveChanges } from '@/app/jednotka/alumni/actions'
import {
  type AccessState,
  editPasswordFor,
  passwordFor,
  settleAccess,
  useEditAccess,
} from '@/lib/access/client'
import { applyChanges } from '@/lib/alumni/changes'
import { type Alumni, buildAlumni, emptyFilters, type Filters } from '@/lib/alumni/model'
import type { AlumniData } from '@/lib/alumni/schema'
import { storedCached, writeCached } from '@/lib/client-cache'
import { accessFor, type AccessKey, editAccessFor } from '@/lib/navigation'

export const ROUTE = '/jednotka/alumni'
const VIEW_KEY = accessFor(ROUTE) as AccessKey
const EDIT_KEY = editAccessFor(ROUTE)
const CACHE_KEY = 'alumni'
const EDITING_KEY = 'alumni:editing'

type Kept = { data: AlumniData; demo: boolean }
type Status = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready' }
export type SaveState = 'idle' | 'saving' | 'saved' | 'error'

/** Who the reach plan should reach, handed over from the directory or a year. */
export type Audience = { label: string; ids: string[] } | null

type Toast = { message: string; tone: 'plain' | 'error'; key: number }
type Question = { message: string; confirmLabel: string; danger: boolean; resolve: (ok: boolean) => void }

type ContextValue = {
  alumni: Alumni | null
  status: Status
  demo: boolean
  reload: () => void
  isReloading: boolean
  saveState: SaveState
  sheetUrl: string
  editing: boolean
  canEdit: AccessState
  setEditing: (on: boolean) => void
  unlockEdit: (password: string) => Promise<boolean>
  /** Shows the changes at once and writes them; resolves with an error message, or null. */
  save: (changes: Change[], summary: string) => Promise<string | null>
  notify: (message: string, tone?: 'plain' | 'error') => void
  confirm: (message: string, options?: { confirmLabel?: string; danger?: boolean }) => Promise<boolean>
  filters: Filters
  setFilters: (update: (current: Filters) => Filters) => void
  audience: Audience
  setAudience: (audience: Audience) => void
}

const AlumniContext = createContext<ContextValue | null>(null)

const loadFailed = { ok: false as const, reason: 'sheet' as const, message: 'Server neodpovedá.' }
const saveFailed = { ok: false as const, message: 'Server neodpovedá. Zmeny sa neuložili.' }

export const AlumniProvider = ({ children }: { children: ReactNode }) => {
  const [kept, setKept] = useState<Kept | undefined>(() => storedCached<Kept>(CACHE_KEY)?.data)
  const [loadError, setLoadError] = useState<string | undefined>()
  const [isReloading, setIsReloading] = useState(false)
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [sheetUrl, setSheetUrl] = useState('')
  const [editingWanted, setEditingWantedState] = useState(false)
  const [filters, setFiltersState] = useState<Filters>(emptyFilters)
  const [audience, setAudience] = useState<Audience>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const [question, setQuestion] = useState<Question | null>(null)
  const edit = useEditAccess(ROUTE)

  const pending = useRef(0)
  const readAt = useRef(storedCached<Kept>(CACHE_KEY)?.readAt ?? 0)
  const demoRef = useRef(kept?.demo ?? false)
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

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

  const notify = useCallback((message: string, tone: 'plain' | 'error' = 'plain') => {
    clearTimeout(toastTimer.current)
    setToast({ message, tone, key: Date.now() })
    toastTimer.current = setTimeout(() => setToast(null), tone === 'error' ? 6500 : 3200)
  }, [])
  useEffect(() => () => clearTimeout(toastTimer.current), [])

  const confirm = useCallback<ContextValue['confirm']>(
    (message, { confirmLabel = 'Áno', danger = false } = {}) =>
      new Promise<boolean>((resolve) => {
        setQuestion((current) => {
          current?.resolve(false)

          return { message, confirmLabel, danger, resolve }
        })
      }),
    [],
  )
  const answer = (ok: boolean) => {
    question?.resolve(ok)
    setQuestion(null)
  }

  const accept = useCallback((next: Kept, nextReadAt: number) => {
    if (nextReadAt < readAt.current) {
      return
    }
    readAt.current = nextReadAt
    demoRef.current = next.demo
    setKept(next)
    writeCached(CACHE_KEY, { data: next, readAt: nextReadAt })
  }, [])

  const reload = useCallback(
    async ({ fresh = false }: { fresh?: boolean } = {}) => {
      setIsReloading(true)
      const password = passwordFor(ROUTE)
      const editPassword = editPasswordFor(ROUTE)
      const result = await loadAlumni(password, editPassword, fresh).catch(() => loadFailed)
      setIsReloading(false)

      if (result.ok) {
        settleAccess(VIEW_KEY, password, true)
        settleAccess(EDIT_KEY, editPassword, result.canEdit)
        setSheetUrl(result.sheetUrl)
        setLoadError(undefined)
        if (pending.current === 0) {
          accept({ data: result.data, demo: result.demo }, result.readAt)
        }

        return
      }
      if (result.reason === 'access') {
        settleAccess(VIEW_KEY, password, false)

        return
      }
      const message = ['Tabuľku alumni sa nepodarilo načítať.', result.message && `(${result.message})`]
        .filter(Boolean)
        .join(' ')
      setLoadError(message)
      if (readAt.current > 0) {
        notify(`${message} Zobrazujem posledné načítané údaje.`, 'error')
      }
    },
    [accept, notify],
  )

  useEffect(() => {
    void reload()
  }, [reload])

  const save = useCallback(
    async (changes: Change[], summary: string) => {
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
        notify(`Uložené: ${summary}`)

        return null
      }

      setSaveState('error')
      if ('denied' in result && result.denied) {
        settleAccess(EDIT_KEY, password, false)
      }
      notify(result.message, 'error')
      if (pending.current === 0) {
        await reload({ fresh: true })
      }

      return result.message
    },
    [accept, notify, reload],
  )

  const data = kept?.data
  const alumni = useMemo(() => (data ? buildAlumni(data) : null), [data])

  let status: Status = { state: 'loading' }
  if (alumni) {
    status = { state: 'ready' }
  } else if (loadError) {
    status = { state: 'error', message: loadError }
  }

  const value = useMemo<ContextValue>(
    () => ({
      alumni,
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
          void reload()
        }

        return ok
      },
      save,
      notify,
      confirm,
      filters,
      setFilters: (update) => setFiltersState(update),
      audience,
      setAudience,
    }),
    // `status` is derived from `alumni` and `loadError`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      alumni,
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
      notify,
      confirm,
      filters,
      audience,
    ],
  )

  return (
    <AlumniContext.Provider value={value}>
      {children}
      <ModalOverlay
        isOpen={question !== null}
        onOpenChange={(open) => (open ? null : answer(false))}
        isDismissable
        className={`al-vars ${fontVariables} fixed inset-0 z-70 flex items-start justify-center bg-[#23251f66] p-4 pt-[18vh]`}
      >
        <Modal className="w-full max-w-[420px] rounded-xl border-[1.5px] border-(--al-ink) bg-(--al-card) p-5 shadow-[4px_4px_0_var(--al-ink)] outline-none">
          <Dialog role="alertdialog" className="outline-none">
            <Heading slot="title" className="m-0 text-base font-normal text-(--al-ink)">
              {question?.message}
            </Heading>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="al-btn" onClick={() => answer(false)}>
                Zrušiť
              </button>
              <button
                type="button"
                className={question?.danger ? 'al-btn al-btn-primary' : 'al-btn al-btn-green'}
                onClick={() => answer(true)}
              >
                {question?.confirmLabel}
              </button>
            </div>
          </Dialog>
        </Modal>
      </ModalOverlay>
      <div
        role={toast?.tone === 'error' ? 'alert' : 'status'}
        className={`fixed bottom-[calc(6rem+var(--phone-bottom))] left-1/2 z-80 max-w-[calc(100vw-32px)] -translate-x-1/2 rounded-lg px-4 py-2.5 text-sm text-(--al-paper) shadow-[3px_3px_0_#00000033] transition-opacity duration-200 md:bottom-6 ${
          toast?.tone === 'error' ? 'bg-(--al-orange-ink)' : 'bg-(--al-ink)'
        } ${toast ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      >
        {toast?.message}
      </div>
    </AlumniContext.Provider>
  )
}

export const useAlumniContext = () => {
  const context = useContext(AlumniContext)
  if (!context) {
    throw new Error('useAlumniContext outside AlumniProvider')
  }

  return context
}

/** The loaded alumni; pages render inside `AlumniGate`, so they are always there. */
export const useAlumni = (): Alumni => {
  const { alumni } = useAlumniContext()
  if (!alumni) {
    throw new Error('useAlumni before the data loaded')
  }

  return alumni
}
