import { useEffect, useId, useRef, useState } from 'react'
import { canNativeShare, canShareFiles, copyText, formatSharePost, intentUrls, rollShareParts, SHARE_PAGE, type SharePayload } from '../data/share'
import { renderPuzzleShareImage, shareImageFile } from '../data/shareImage'
import './SharePanel.css'

type Props = {
  payload: SharePayload
  onClose: () => void
}

const NETWORKS: { name: keyof ReturnType<typeof intentUrls>; label: string }[] = [
  { name: 'x', label: 'X' },
  { name: 'facebook', label: 'Facebook' },
  { name: 'threads', label: 'Threads' },
  { name: 'whatsapp', label: 'WhatsApp' },
  { name: 'reddit', label: 'Reddit' },
]

/** Those intents don't attach the puzzle image. Flip to true to show them again. */
const SHOW_NETWORK_INTENTS = false

export function ShareButton({ onClick, className }: { onClick: () => void; className?: string }) {
  return (
    <button type="button" className={className ?? 'in8-share-btn'} onClick={onClick}>
      Share
    </button>
  )
}

function isAbort(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError'
}

export function SharePanel({ payload, onClose }: Props) {
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const [copied, setCopied] = useState(false)
  const [showManual, setShowManual] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<number>(0)
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [imageBlob, setImageBlob] = useState<Blob | null>(null)
  const [captionBlob, setCaptionBlob] = useState<Blob | null>(null)
  const [imageError, setImageError] = useState(false)
  const [parts, setParts] = useState(() => rollShareParts())
  const rolledFor = useRef(payload.seed)
  if (rolledFor.current !== payload.seed) {
    rolledFor.current = payload.seed
    setParts(rollShareParts())
  }
  const post = formatSharePost(parts)
  const native = canNativeShare()
  const intents = intentUrls(post, payload.url, parts.hook)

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

  // Two pictures: the plain puzzle card for Share… (X, unchanged), and a captioned card
  // (hook line + "Play free at puzzle.djalevy8.com") for Share image… / Save image,
  // so Facebook posts need nothing pasted.
  useEffect(() => {
    if (!payload.puzzle) return
    let cancelled = false
    const urls: string[] = []
    setImageUrl(null)
    setImageBlob(null)
    setCaptionBlob(null)
    setImageError(false)
    const base = { puzzle: payload.puzzle, label: payload.label, levelName: payload.levelName ?? '' }
    Promise.all([renderPuzzleShareImage(base), renderPuzzleShareImage({ ...base, hook: parts.hook })])
      .then(([plain, captioned]) => {
        if (cancelled) return
        const url = URL.createObjectURL(captioned)
        urls.push(url)
        setImageBlob(plain)
        setCaptionBlob(captioned)
        setImageUrl(url)
      })
      .catch(() => {
        if (!cancelled) setImageError(true)
      })
    return () => {
      cancelled = true
      urls.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [payload, parts.hook])

  const showToast = (message: string) => {
    window.clearTimeout(toastTimer.current)
    setToast(message)
  }

  const clearToastLater = () => {
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 8000)
  }

  // Share… keeps the current payload (title + post text + image, no url) so
  // X still gets the text and picture in one post. Facebook, LinkedIn and
  // Instagram drop the image when text is included, so Share image… copies
  // the post, toasts a paste reminder, and shares the file only.
  const onNative = async () => {
    // text already includes the link after a blank line; don't also pass url or some sheets put the link first
    try {
      const base = { title: payload.label, text: post }
      if (imageBlob) {
        const file = await shareImageFile(imageBlob)
        if (canShareFiles([file])) {
          try {
            await navigator.share({ ...base, files: [file] })
            onClose()
            return
          } catch (err) {
            if (isAbort(err)) return
            try {
              await navigator.share({ title: payload.label, text: post, files: [file] })
              onClose()
              return
            } catch (err2) {
              if (isAbort(err2)) return
            }
          }
        }
      }
      await navigator.share(base)
      onClose()
    } catch {
      /* dismissed or blocked */
    }
  }

  const onShareImage = async () => {
    if (!captionBlob) return
    const file = await shareImageFile(captionBlob)
    if (!canShareFiles([file])) return
    // bonus: the caption is already on the picture, but copy the text too
    const copiedOk = await copyText(post)
    showToast(
      copiedOk
        ? 'The words are on the picture, so just post it. Text copied too, if you want it.'
        : 'The words are on the picture, so just post it.',
    )
    try {
      await navigator.share({ files: [file] })
    } catch (err) {
      if (isAbort(err)) {
        clearToastLater()
        return
      }
      showToast('Couldn’t share the image. Save it and attach it to your post.')
    }
    clearToastLater()
  }

  const canShareImage = Boolean(captionBlob && canShareFiles())

  const onSave = () => {
    if (!imageUrl) return
    const a = document.createElement('a')
    a.href = imageUrl
    a.download = 'infin8-puzzle.png'
    a.rel = 'noopener'
    a.target = '_blank'
    document.body.appendChild(a)
    a.click()
    a.remove()
  }

  const onCopy = async () => {
    const ok = await copyText(post)
    if (ok) {
      setCopied(true)
      setShowManual(false)
      window.setTimeout(() => setCopied(false), 2000)
    } else {
      setShowManual(true)
    }
  }

  return (
    <div
      className="in8-share-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        ref={panelRef}
        className="in8-share-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="in8-share-head">
          <h2 id={titleId} className="in8-share-title">
            Share
          </h2>
          <button ref={closeRef} type="button" className="in8-share-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        {imageUrl ? (
          <figure className="in8-share-art-wrap">
            <img
              className="in8-share-art"
              src={imageUrl}
              alt={`${payload.label} — press and hold to save the image`}
              draggable={false}
            />
          </figure>
        ) : imageError ? (
          <p className="in8-share-art-status">Couldn’t make the puzzle image. You can still share the link.</p>
        ) : payload.puzzle ? (
          <p className="in8-share-art-status">Making the puzzle image…</p>
        ) : null}
        <p className="in8-share-preview">
          {post.slice(0, post.lastIndexOf(SHARE_PAGE))}
          <span className="in8-share-preview-link">{SHARE_PAGE}</span>
        </p>
        {toast ? (
          <p className="in8-share-toast" role="status" aria-live="polite">
            {toast}
          </p>
        ) : null}
        <div className="in8-share-actions">
          {native ? (
            <button type="button" className="in8-share-native" onClick={onNative}>
              Share…
            </button>
          ) : null}
          {native && canShareImage ? (
            <button type="button" className="in8-share-image" onClick={onShareImage}>
              Share image…
            </button>
          ) : null}
          {imageUrl ? (
            <button type="button" className="in8-share-save" onClick={onSave}>
              Save image
            </button>
          ) : null}
          {SHOW_NETWORK_INTENTS
            ? NETWORKS.map((n) => (
                <a
                  key={n.name}
                  className="in8-share-net"
                  href={intents[n.name]}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {n.label}
                </a>
              ))
            : null}
          <button type="button" className="in8-share-copy" onClick={onCopy}>
            {copied ? 'Copied' : 'Copy link'}
          </button>
        </div>
        <p className="in8-share-hint">
          {native
            ? canShareImage
              ? 'Share… is best for X. For Facebook or Instagram, use Share image…: the words are already on the picture, so just tap Post.'
              : 'Share… includes the puzzle image. You can also save the image or copy the link.'
            : 'Save the puzzle image and copy the link to share it.'}
        </p>
        {showManual ? (
          <input
            className="in8-share-manual"
            readOnly
            value={post}
            aria-label="Puzzle post"
            onFocus={(e) => e.currentTarget.select()}
          />
        ) : null}
      </div>
    </div>
  )
}
