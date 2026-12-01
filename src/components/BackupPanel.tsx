import { useEffect, useId, useRef, useState } from 'react'
import {
  applyRestore,
  backupBuildMismatch,
  captureBackup,
  decodeBackup,
  encodeBackup,
  formatSummaryLines,
  hasRestoreUndo,
  undoRestore,
  type BackupSummary,
} from '../data/backup'
import { copyText } from '../data/share'
import './BackupPanel.css'

type Props = {
  onClose: () => void
  onApplied: () => void
}

export function BackupButton({ onClick, className }: { onClick: () => void; className?: string }) {
  return (
    <button type="button" className={className ?? 'in8-backup-btn'} onClick={onClick}>
      Backup
    </button>
  )
}

export function BackupPanel({ onClose, onApplied }: Props) {
  const titleId = useId()
  const closeRef = useRef<HTMLButtonElement>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [manual, setManual] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<BackupSummary | null>(null)
  const [codeDataOk, setCodeDataOk] = useState(false)
  const [pending, setPending] = useState<'copy' | 'restore' | 'undo' | null>(null)
  const [canUndo, setCanUndo] = useState(() => hasRestoreUndo())
  const toastTimer = useRef(0)

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
      window.clearTimeout(toastTimer.current)
    }
  }, [onClose])

  const showToast = (text: string) => {
    window.clearTimeout(toastTimer.current)
    setToast(text)
    toastTimer.current = window.setTimeout(() => setToast(null), 2500)
  }

  const handleCopy = async () => {
    setPending('copy')
    setError(null)
    try {
      const code = encodeBackup(captureBackup())
      const ok = await copyText(code)
      if (ok) {
        setManual(null)
        showToast('Backup code copied.')
      } else {
        setManual(code)
        setError('Copy was blocked. Select the code and copy it.')
      }
    } finally {
      setPending(null)
    }
  }

  const handleDraft = (value: string) => {
    setDraft(value)
    setError(null)
    setPreview(null)
    setCodeDataOk(false)
    const trimmed = value.trim()
    if (!trimmed) return
    const decoded = decodeBackup(trimmed)
    if (!decoded.ok) {
      setError(decoded.error)
      return
    }
    const mismatch = backupBuildMismatch(decoded.data)
    if (mismatch) {
      setError(mismatch)
      setPreview(decoded.summary)
      return
    }
    setPreview(decoded.summary)
    setCodeDataOk(true)
  }

  const handleRestore = () => {
    const decoded = decodeBackup(draft)
    if (!decoded.ok) {
      setError(decoded.error)
      return
    }
    setPending('restore')
    const result = applyRestore(decoded.data)
    setPending(null)
    if (!result.ok) {
      setError(result.error)
      return
    }
    onApplied()
  }

  const handleUndo = () => {
    setPending('undo')
    const result = undoRestore()
    setPending(null)
    if (!result.ok) {
      setError(result.error)
      setCanUndo(hasRestoreUndo())
      return
    }
    onApplied()
  }

  return (
    <div className="in8-share-overlay" role="presentation" onClick={onClose}>
      <div
        className="in8-share-panel in8-backup-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        ref={undefined}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="in8-share-head">
          <h2 id={titleId} className="in8-share-title">
            Backup code
          </h2>
          <button type="button" className="in8-share-close" ref={closeRef} onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <p className="in8-backup-lead">Save your points, streak, levels, and songs, then restore them in another browser. Restoring never moves a level backwards.</p>
        <button type="button" className="in8-share-native" onClick={handleCopy} disabled={pending === 'copy'}>
          Copy backup code
        </button>
        {manual ? (
          <textarea className="in8-backup-manual" readOnly value={manual} rows={4} onFocus={(e) => e.target.select()} />
        ) : null}
        {toast ? (
          <p className="in8-share-toast" role="status">
            {toast}
          </p>
        ) : null}

        <label className="in8-backup-label" htmlFor="in8-backup-paste">
          Restore from code
        </label>
        <textarea
          id="in8-backup-paste"
          className="in8-backup-paste"
          rows={4}
          value={draft}
          placeholder="Paste a backup code"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          onChange={(e) => handleDraft(e.target.value)}
        />
        {preview ? (
          <div className="in8-backup-summary">
            {formatSummaryLines(preview).map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        ) : null}
        {error ? (
          <p className="in8-backup-error" role="alert">
            {error}
          </p>
        ) : null}
        <button
          type="button"
          className="in8-share-copy"
          onClick={handleRestore}
          disabled={!codeDataOk || pending === 'restore'}
        >
          Restore this backup
        </button>
        {canUndo ? (
          <button type="button" className="in8-link-btn in8-backup-undo" onClick={handleUndo} disabled={pending === 'undo'}>
            Undo restore
          </button>
        ) : null}
      </div>
    </div>
  )
}
