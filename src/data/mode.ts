import { SUBSCRIBER_PASSWORD_SHA256 } from '../config/subscriber'

/**
 * One public page with a subscriber unlock (default build):
 * everyone gets the free 8; the subscriber password unlocks everything on this device.
 *
 * Forced builds (kept for rollback / old deploys):
 *   VITE_FREE=1        always free
 *   VITE_SUBSCRIBER=1  always subscriber (the old password-page build)
 */
const FORCE_FREE: boolean = import.meta.env?.VITE_FREE === '1'
const FORCE_SUBSCRIBER: boolean = !FORCE_FREE && import.meta.env?.VITE_SUBSCRIBER === '1'
/** This build shows the "Subscriber? Unlock" gate. */
export const GATED: boolean = !FORCE_FREE && !FORCE_SUBSCRIBER

/** Remembered unlock on this device. */
export const SUBSCRIBER_FLAG_KEY = 'infin8-puzzle-subscriber-v1'
/** Saves only the subscriber app ever wrote (free mode writes infin8-puzzle-free-*). */
const LEGACY_SUBSCRIBER_KEYS = ['infin8-puzzle-points-v1', 'infin8-puzzle-progress-v2', 'infin8-puzzle-progress-v1']

function deviceUnlocked(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false
    if (localStorage.getItem(SUBSCRIBER_FLAG_KEY) === '1') return true
    // Subscribers who already played on puzzle.djalevy8.com (via the old password page) stay unlocked.
    if (LEGACY_SUBSCRIBER_KEYS.some((k) => localStorage.getItem(k) !== null)) {
      localStorage.setItem(SUBSCRIBER_FLAG_KEY, '1')
      return true
    }
  } catch {
    /* storage blocked: free view */
  }
  return false
}

/** Free view: only DJ's original 8 Beginner puzzles; Intermediate/Advanced shown as locked "Subscribers" tiles. */
export const FREE: boolean = FORCE_FREE || (GATED && !deviceUnlocked())

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Checks the password; on success remembers the unlock on this device. Caller reloads the page. */
export async function tryUnlock(password: string): Promise<boolean> {
  const pw = password.trim()
  if (!pw) return false
  try {
    if ((await sha256Hex(pw)) !== SUBSCRIBER_PASSWORD_SHA256) return false
    localStorage.setItem(SUBSCRIBER_FLAG_KEY, '1')
    return true
  } catch {
    return false
  }
}

export const SUBSCRIBE_URL = 'https://x.com/DJAlevy8/creator-subscriptions/subscribe'

/**
 * Free view writes to its own keys so it never overwrites subscriber later-round progress
 * on the same origin. After unlocking, the subscriber view imports those free saves once
 * (see migrate.ts) so points and the original-8 Beginner run carry over with no double counting.
 */
export const freeStorageKey = (key: string): string => key.replace('infin8-puzzle-', 'infin8-puzzle-free-')
export const storageKey = (key: string): string => (FREE ? freeStorageKey(key) : key)

/**
 * Test link `?demo=unlock` (subscriber view): shows the song unlock card at once, purely in memory.
 * Never writes localStorage (every save path checks this), so real points/unlocks stay untouched.
 */
const DEMO_PARAM: string | null =
  FREE || typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('demo')

/** `?demo=unlock` → song 1 card; `?demo=unlock2` or `?demo=breaking` → song 2; `?demo=unlock3` or `?demo=lightwaves` → song 3; `?demo=unlock4` or `?demo=shudder` → song 4. null = not a demo. */
export const DEMO_SONG_INDEX: number | null =
  DEMO_PARAM === 'unlock' ? 0 : DEMO_PARAM === 'unlock2' || DEMO_PARAM === 'breaking'
      ? 1
      : DEMO_PARAM === 'unlock3' || DEMO_PARAM === 'lightwaves'
        ? 2
        : DEMO_PARAM === 'unlock4' || DEMO_PARAM === 'shudder'
          ? 3
          : null

export const DEMO_UNLOCK: boolean = DEMO_SONG_INDEX !== null
