'use client'

// A promise-based confirm dialog and a toast for the whole chronicle, so any
// view can ask (`await confirm(…)`) and tell (`notify(…)`) without owning a
// dialog. The toast can carry one action - „Späť“ after a save.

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

import { Btn } from '@/app/rodina/_components/ui'

type ConfirmOptions = {
  /** The confirming button's label. */
  confirmLabel?: string
  /** Red confirming button - for deleting. */
  danger?: boolean
}

type ToastOptions = {
  /** A button in the toast („Späť“). */
  action?: { label: string; onAction: () => void }
  tone?: 'plain' | 'error'
}

type Feedback = {
  confirm: (message: string, options?: ConfirmOptions) => Promise<boolean>
  notify: (message: string, options?: ToastOptions) => void
}

const FeedbackContext = createContext<Feedback | null>(null)

type Pending = ConfirmOptions & { message: string; resolve: (ok: boolean) => void }
type ToastState = ToastOptions & { message: string; key: number }

/** Plain toasts stay this long; with an action, or an error, longer. */
const TOAST_MS = 3200
const LONG_TOAST_MS = 6500

export const FeedbackProvider = ({ children }: { children: ReactNode }) => {
  const [pending, setPending] = useState<Pending | null>(null)
  const [toast, setToast] = useState<ToastState | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const confirm = useCallback(
    (message: string, options: ConfirmOptions = {}) =>
      new Promise<boolean>((resolve) => {
        setPending((current) => {
          // A second question replaces an unanswered one, which counts as „no“.
          current?.resolve(false)

          return { ...options, message, resolve }
        })
      }),
    [],
  )

  const answer = (ok: boolean) => {
    pending?.resolve(ok)
    setPending(null)
  }

  const notify = useCallback((message: string, options: ToastOptions = {}) => {
    clearTimeout(timer.current)
    setToast({ ...options, message, key: Date.now() })
    timer.current = setTimeout(
      () => setToast(null),
      options.action || options.tone === 'error' ? LONG_TOAST_MS : TOAST_MS,
    )
  }, [])

  useEffect(() => () => clearTimeout(timer.current), [])

  const value = useMemo(() => ({ confirm, notify }), [confirm, notify])

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      <ModalOverlay
        isOpen={pending !== null}
        onOpenChange={(open) => (open ? null : answer(false))}
        isDismissable
        className="fixed inset-0 z-70 flex items-start justify-center bg-kr-ink/30 p-4 pt-[18vh]"
      >
        <Modal className="w-full max-w-[420px] rounded-[20px] border border-kr-line bg-kr-card p-5 shadow-kr outline-none">
          <Dialog role="alertdialog" className="outline-none">
            <Heading slot="title" className="text-[15px]/normal text-kr-ink">
              {pending?.message}
            </Heading>
            <div className="mt-5 flex justify-end gap-2">
              <Btn onClick={() => answer(false)}>Zrušiť</Btn>
              <Btn
                variant={pending?.danger ? 'danger' : 'primary'}
                // The safe choice for deletions is „Zrušiť“; otherwise confirm with Enter.
                // eslint-disable-next-line jsx-a11y/no-autofocus
                autoFocus={!pending?.danger}
                onClick={() => answer(true)}
              >
                {pending?.confirmLabel ?? 'Áno'}
              </Btn>
            </div>
          </Dialog>
        </Modal>
      </ModalOverlay>
      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </FeedbackContext.Provider>
  )
}

const Toast = ({ toast, onDismiss }: { toast: ToastState | null; onDismiss: () => void }) => {
  // The last text stays while the toast fades out.
  const [last, setLast] = useState(toast)
  if (toast && toast !== last) {
    setLast(toast)
  }
  const shown = toast ?? last

  return (
    <div
      role={shown?.tone === 'error' ? 'alert' : 'status'}
      className={`fixed bottom-[calc(1.25rem+var(--badge-lane))] left-1/2 z-80 flex max-w-[calc(100vw-32px)] -translate-x-1/2 items-center gap-3 rounded-2xl px-4 py-2.5 text-sm shadow-kr transition-opacity duration-200 ${
        shown?.tone === 'error' ? 'bg-kr-clay-ink text-white' : 'bg-kr-ink text-kr-card'
      } ${toast ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
    >
      <span>{shown?.message}</span>
      {shown?.action ? (
        <button
          type="button"
          tabIndex={toast ? 0 : -1}
          onClick={() => {
            shown.action?.onAction()
            onDismiss()
          }}
          className="-my-1 shrink-0 cursor-pointer rounded-full px-2.5 py-1 font-semibold text-kr-ochre underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-kr-ochre"
        >
          {shown.action.label}
        </button>
      ) : null}
    </div>
  )
}

export const useFeedback = (): Feedback => {
  const context = useContext(FeedbackContext)
  if (!context) {
    throw new Error('useFeedback outside FeedbackProvider')
  }

  return context
}
