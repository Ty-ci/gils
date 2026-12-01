'use client'

import { type SubmitEvent, useId, useRef, useState } from 'react'

import Button from '@/app/_components/Button'

type PasswordFormProps = {
  onUnlock: (password: string) => Promise<boolean>
  /** The button's label; it reads „Overujem…“ while the password is checked. */
  submitLabel: string
  /** Focus the field at once — when the form is the thing the person came for. */
  autoFocus?: boolean
  className?: string
}

const EyeIcon = ({ crossed }: { crossed: boolean }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className="size-5"
  >
    <path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0" />
    <circle cx="12" cy="12" r="3" />
    {crossed ? <path d="m3 3 18 18" /> : null}
  </svg>
)

// The password field and its button (DESIGN_SPECS.md §6.15). The eye shows
// what is typed (hidden by default) — passwords here are shared family words,
// easy to mistype on a phone. A wrong password keeps what was typed, says so,
// and puts the focus back for another try.
const PasswordForm = ({
  onUnlock,
  submitLabel,
  autoFocus = false,
  className,
}: PasswordFormProps) => {
  const inputId = useId()
  const errorId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [password, setPassword] = useState('')
  const [isShown, setIsShown] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    setIsPending(true)
    setError('')

    const granted = await onUnlock(password).catch(() => false)
    if (!granted) {
      setError('Nesprávne heslo, alebo sa ho teraz nepodarilo overiť. Skús to znova.')
      setIsPending(false)
      inputRef.current?.select()
    }
  }

  const eyeLabel = isShown ? 'Skryť heslo' : 'Ukázať heslo'

  return (
    <form className={className} onSubmit={(event) => void submit(event)}>
      <label htmlFor={inputId} className="block text-sm font-semibold text-navy">
        Heslo
      </label>
      {/* The eye sits inside the field, at its right end. */}
      <div className="relative mt-2">
        <input
          ref={inputRef}
          id={inputId}
          name="password"
          type={isShown ? 'text' : 'password'}
          autoComplete="current-password"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          required
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus={autoFocus}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          aria-invalid={error !== '' || undefined}
          aria-describedby={error ? errorId : undefined}
          className="block min-h-11 w-full rounded-xl border-2 border-navy bg-white pr-12 pl-4 text-base text-ink focus-ring aria-invalid:border-[#8a1c1c]"
        />
        <button
          type="button"
          onClick={() => setIsShown((shown) => !shown)}
          aria-pressed={isShown}
          aria-controls={inputId}
          aria-label={eyeLabel}
          title={eyeLabel}
          className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center rounded-r-xl text-navy/70 focus-ring hover:text-navy"
        >
          <EyeIcon crossed={isShown} />
        </button>
      </div>
      {error ? (
        <p id={errorId} role="alert" className="mt-2 text-sm font-semibold text-[#8a1c1c]">
          {error}
        </p>
      ) : null}

      <Button type="submit" className="mt-6 w-full" disabled={isPending || !password}>
        {isPending ? 'Overujem…' : submitLabel}
      </Button>
    </form>
  )
}

export default PasswordForm
