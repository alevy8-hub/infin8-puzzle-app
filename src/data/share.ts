/**
 * Public URL for shared puzzle links.
 * Override with VITE_SHARE_ORIGIN when building a preview (so the card meta is on the same path).
 * Live builds leave this unset and share the subscriber root.
 */
import { storageKey } from './mode'
import type { Puzzle } from './puzzles'

const SHARE_ORIGIN =
  (import.meta.env && (import.meta.env.VITE_SHARE_ORIGIN as string | undefined)) ||
  'https://puzzle.djalevy8.com/'
export const SITE_URL = SHARE_ORIGIN.endsWith('/') ? SHARE_ORIGIN : `${SHARE_ORIGIN}/`

export type SharePayload = {
  /** Short in-game name, e.g. iNFiN8 Puzzle 9/∞ */
  label: string
  text: string
  url: string
  seed: string
  puzzle?: Puzzle
  levelName?: string
}

export const puzzleOrdinal = (roundNumber: number, index: number, roundSize = 8): number =>
  (roundNumber - 1) * roundSize + index + 1

export function shareLabel(ordinal: number | null): string {
  return ordinal === null ? 'iNFiN8 Puzzle ∞' : `iNFiN8 Puzzle ${ordinal}/∞`
}

/** Public site path shown in every share post. No https://, no seed. */
export const SHARE_PAGE = 'puzzle.djalevy8.com'

/** Opening hooks. Existing two kept first; the third existing hook is kept too. */
export const SHARE_HOOKS = [
  'Most people get this wrong on the first try.',
  "Looks easy. It's not.",
  'Only a few get this on the first try.',
  'Try this one without a calculator.',
  'This one looks simple until you try it.',
  'Can you solve it?',
  'One puzzle. No calculator.',
  'See if you can work this out.',
  'A quick puzzle when you have a minute.',
  'Work this out in your head.',
  "This one's trickier than it looks.",
  'Take a minute and try this.',
  'A symbol puzzle from iNFiN8.',
  "Your turn. What's the answer?",
  'Try this in your head first.',
] as const

/** One reason line. The original three are kept first. */
export const SHARE_REASONS = [
  'No calculator. Just your brain.',
  'Sharpens your focus in 60 seconds.',
  'Quick brain training. No cheating.',
  'Sixty seconds. No calculator.',
  "Do it in your head. That's the point.",
  'Brain training you can do in a minute.',
  'No calculator. No shortcuts.',
  'A 60-second focus break.',
  'Short enough to try right now.',
  'Just you, the symbols, and your head.',
  'Train your focus. No calculator needed.',
  'One minute. No cheating.',
] as const

/** Closing lines. The original is first. */
export const SHARE_ENDINGS = [
  'Nothing to lose. Everything to gain.',
  "Nothing to lose. It's free.",
  'Free to try. Nothing to lose.',
  'No cost. Just a puzzle.',
] as const

/** Puzzle/brain emoji after the hook. Empty string means no emoji. */
export const SHARE_EMOJIS = ['🧩', '🧠', '💡', ''] as const

export type ShareParts = {
  hook: string
  reason: string
  ending: string
  emoji: string
}

export type ShareStore = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** How many recent full combinations to remember so shares don't repeat back to back. */
export const SHARE_RECENT_LIMIT = 8
const shareRecentKey = (): string => storageKey('infin8-puzzle-share-combos-v1')

/** Shared stems that should not appear in both the hook and the reason. */
const OVERLAP_STEMS = [
  'calculator',
  'focus',
  '60 second',
  'minute',
  'head',
  'brain',
  'cheat',
  'symbol',
  'train',
] as const

export function normalizeShareLine(line: string): string {
  return line
    .toLowerCase()
    .replace(/60-seconds?/g, '60 second')
    .replace(/sixty seconds?/g, '60 second')
    .replace(/60 seconds?/g, '60 second')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** True when the hook and reason repeat the same idea (calculator, focus, 60 seconds, and similar). */
export function shareLinesOverlap(hook: string, reason: string): boolean {
  const a = normalizeShareLine(hook)
  const b = normalizeShareLine(reason)
  return OVERLAP_STEMS.some((stem) => a.includes(stem) && b.includes(stem))
}

export function allowedShareReasons(hook: string): readonly string[] {
  return SHARE_REASONS.filter((reason) => !shareLinesOverlap(hook, reason))
}

export function shareComboCount(): number {
  let pairs = 0
  for (const hook of SHARE_HOOKS) {
    pairs += allowedShareReasons(hook).length
  }
  return pairs * SHARE_ENDINGS.length * SHARE_EMOJIS.length
}

export function formatSharePost(parts: ShareParts): string {
  const hookLine = parts.emoji ? `${parts.hook} ${parts.emoji}` : parts.hook
  return `${hookLine}\n\n${parts.reason}\n\n${parts.ending}\n${SHARE_PAGE}`
}

export function shareComboKey(parts: ShareParts): string {
  return [parts.hook, parts.reason, parts.ending, parts.emoji].join('\n')
}

function readRecent(store: ShareStore | null): string[] {
  if (!store) return []
  try {
    const raw = store.getItem(shareRecentKey())
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

function writeRecent(store: ShareStore | null, keys: string[]): void {
  if (!store) return
  try {
    store.setItem(shareRecentKey(), JSON.stringify(keys.slice(-SHARE_RECENT_LIMIT)))
  } catch {
    /* private mode or quota */
  }
}

function pickIndex(length: number, random: () => number): number {
  return Math.min(length - 1, Math.floor(random() * length))
}

function randomParts(random: () => number): ShareParts {
  const hook = SHARE_HOOKS[pickIndex(SHARE_HOOKS.length, random)]
  const reasons = allowedShareReasons(hook)
  const reason = reasons[pickIndex(reasons.length, random)] ?? SHARE_REASONS[0]
  return {
    hook,
    reason,
    ending: SHARE_ENDINGS[pickIndex(SHARE_ENDINGS.length, random)],
    emoji: SHARE_EMOJIS[pickIndex(SHARE_EMOJIS.length, random)],
  }
}

/** New random combination, skipping the last few stored in localStorage. */
export function rollShareParts(opts?: { store?: ShareStore | null; random?: () => number }): ShareParts {
  const random = opts?.random ?? Math.random
  let store = opts?.store
  if (store === undefined) {
    try {
      store = typeof localStorage === 'undefined' ? null : localStorage
    } catch {
      store = null
    }
  } else if (store === null) {
    store = null
  }

  const recent = readRecent(store ?? null)
  let parts = randomParts(random)
  for (let i = 0; i < 24; i += 1) {
    if (!recent.includes(shareComboKey(parts))) break
    parts = randomParts(random)
  }
  writeRecent(store ?? null, [...recent, shareComboKey(parts)])
  return parts
}

export function rollSharePost(opts?: { store?: ShareStore | null; random?: () => number }): string {
  return formatSharePost(rollShareParts(opts))
}

export function shareLinkDisplay(_url?: string): string {
  return SHARE_PAGE
}

export function sharePost(parts: ShareParts): string {
  return formatSharePost(parts)
}

export function shareUrl(seed: string, site = SITE_URL): string {
  const base = site.endsWith('/') ? site : `${site}/`
  return `${base}?seed=${encodeURIComponent(seed)}`
}

export function sharePayload(
  seed: string,
  ordinal: number | null,
  opts?: { site?: string; puzzle?: Puzzle; levelName?: string },
): SharePayload {
  const site = opts?.site ?? SITE_URL
  return {
    label: shareLabel(ordinal),
    text: SHARE_HOOKS[0],
    url: shareUrl(seed, site),
    seed,
    puzzle: opts?.puzzle,
    levelName: opts?.levelName,
  }
}

/** Facebook share dialog for a link. Works in mobile browsers and opens the Facebook app when installed. */
export function facebookShareUrl(url: string): string {
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`
}

export type IntentName = 'x' | 'facebook' | 'threads' | 'whatsapp' | 'reddit'

export function intentUrls(post: string, url: string, hook: string): Record<IntentName, string> {
  return {
    x: `https://x.com/intent/post?text=${encodeURIComponent(post)}`,
    facebook: facebookShareUrl(url),
    threads: `https://www.threads.net/intent/post?text=${encodeURIComponent(post)}`,
    whatsapp: `https://wa.me/?text=${encodeURIComponent(post)}`,
    reddit: `https://www.reddit.com/submit?url=${encodeURIComponent(url)}&title=${encodeURIComponent(hook)}`,
  }
}

export function canNativeShare(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function'
}

/** True when this browser can attach files to the native share sheet (iPhone Safari 15+ top-level). */
export function canShareFiles(files?: File[]): boolean {
  if (!canNativeShare() || typeof navigator.canShare !== 'function') return false
  try {
    const list =
      files && files.length
        ? files
        : [new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'infin8-puzzle.png', { type: 'image/png' })]
    return navigator.canShare({ files: list })
  } catch {
    return false
  }
}

/** Copy text. Tries the clipboard API, then a hidden textarea (better in some iframes). */
export async function copyText(value: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText && window.isSecureContext) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch {
    /* fall through — common in cross-origin iframes */
  }
  try {
    if (typeof document === 'undefined') return false
    const ta = document.createElement('textarea')
    ta.value = value
    ta.setAttribute('readonly', '')
    ta.setAttribute('aria-hidden', 'true')
    ta.style.position = 'fixed'
    ta.style.top = '0'
    ta.style.left = '-9999px'
    document.body.appendChild(ta)
    ta.focus()
    ta.select()
    ta.setSelectionRange(0, value.length)
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}
