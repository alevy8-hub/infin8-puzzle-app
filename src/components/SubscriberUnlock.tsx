import { useEffect, useRef, useState, type FormEvent } from 'react'
import { SUBSCRIBE_URL, tryUnlock } from '../data/mode'
import './SubscriberUnlock.css'

/** "Subscriber? Unlock" button that opens a password field in place. Correct password → reload as subscriber. */
export function SubscriberUnlock({ startOpen = false }: { startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen)
  const [value, setValue] = useState('')
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open && !startOpen) inputRef.current?.focus()
  }, [open, startOpen])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy || !value.trim()) return
    setBusy(true)
    const ok = await tryUnlock(value)
    if (ok) {
      setDone(true)
      setError(false)
      window.setTimeout(() => window.location.reload(), 450)
      return
    }
    setBusy(false)
    setError(true)
  }

  if (!open) {
    return (
      <button type="button" className="in8-unlock-open" onClick={() => setOpen(true)}>
        <span aria-hidden="true">🔑</span> Subscriber? Unlock
      </button>
    )
  }

  return (
    <form className="in8-unlock" onSubmit={submit} noValidate>
      <label className="in8-unlock-label" htmlFor="in8-unlock-pw">
        Subscribers: enter your password to unlock every level and song
      </label>
      <div className="in8-unlock-row">
        <input
          ref={inputRef}
          id="in8-unlock-pw"
          className={`in8-unlock-input${error ? ' in8-unlock-input--error' : ''}`}
          type="password"
          autoComplete="current-password"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Password"
          value={value}
          disabled={done}
          aria-invalid={error}
          aria-describedby={error ? 'in8-unlock-msg' : undefined}
          onChange={(e) => {
            setValue(e.target.value)
            setError(false)
          }}
        />
        <button type="submit" className="in8-unlock-submit" disabled={busy || done || !value.trim()}>
          {done ? 'Unlocked' : 'Unlock'}
        </button>
      </div>
      {error ? (
        <p id="in8-unlock-msg" className="in8-unlock-msg in8-unlock-msg--error" role="alert">
          That password didn't work. Check it and try again.
        </p>
      ) : done ? (
        <p className="in8-unlock-msg in8-unlock-msg--ok" role="status">
          ✨ Welcome to the iNFiN8 CiRCLE. Opening everything…
        </p>
      ) : (
        <p className="in8-unlock-msg">
          Your free points carry over. Not a subscriber?{' '}
          <a href={SUBSCRIBE_URL} target="_blank" rel="noopener noreferrer">
            Join for $5/mo
          </a>
        </p>
      )}
      {!startOpen && !done ? (
        <button type="button" className="in8-unlock-cancel" onClick={() => setOpen(false)}>
          Not now
        </button>
      ) : null}
    </form>
  )
}
