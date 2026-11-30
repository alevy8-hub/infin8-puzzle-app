import { useEffect, useId, useRef, useState } from 'react'
import { canNativeShare, canShareFiles, copyText, facebookShareUrl, formatSharePost, intentUrls, rollShareParts, SHARE_PAGE, type SharePayload } from '../data/share'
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

  useEffect(() => {
    if (!payload.puzzle) return
    let cancelled = false
    let objectUrl: string | null = null
    setImageUrl(null)
    setImageBlob(null)
    setImageError(false)
    renderPuzzleShareImage({
      puzzle: payload.puzzle,
      label: payload.label,
      levelName: payload.levelName ?? '',
    })
      .then((blob) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setImageBlob(blob)
        setImageUrl(objectUrl)
      })
      .catch(() => {
        if (!cancelled) setImageError(true)
      })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [payload])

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
    if (!imageBlob) return
    const file = await shareImageFile(imageBlob)
    if (!canShareFiles([file])) return
    const copiedOk = await copyText(post)
    showToast(
      copiedOk
        ? 'Post text copied. Paste it in your post.'
        : 'Couldn’t copy the text. Use Copy link, then share the image.',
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

  const canShareImage = Boolean(imageBlob && canShareFiles())
  const fbUrl = facebookShareUrl(payload.url)

  // Facebook: the link alone. Facebook reads the page's share card (puzzle image + title)
  // and shows it under the post. We also copy the post text so it can be pasted above it.
  const onFacebook = () => {
    void copyText(post).then((ok) => {
      if (ok) {
        showToast('Post text copied. Paste it above the puzzle card if you like.')
        clearToastLater()
      }
    })
  }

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
          <a
            className="in8-share-fb"
            href={fbUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onFacebook}
          >
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <path d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.23 2.68.23v2.97h-1.51c-1.49 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z" />
            </svg>
            Share to Facebook
          </a>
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
              ? 'Share to Facebook posts the puzzle card in one tap. Share… is best for X. For Instagram, use Share image….'
              : 'Share to Facebook posts the puzzle card. Share… includes the puzzle image.'
            : 'Share to Facebook posts the puzzle card. You can also save the image or copy the link.'}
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
