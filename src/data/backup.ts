/**
 * Compact backup codes for moving points, progress, unlocks, and streak
 * between browsers (or from the first-party site into the Squarespace iframe).
 * Share-combo history is never included.
 */
import type { LevelId } from './levels'
import { levels } from './levels'
import { FREE_IMPORT_KEY, parseImport, type FreeImportState } from './migrate'
import { DEMO_UNLOCK, FREE, storageKey } from './mode'
import { currentStreak, type PointsState } from './points'
import { emptyProgress, type LevelProgress, type Progress } from './progress'
import type { Unlocks } from './songs'

export const BACKUP_PREFIX = 'IN8B1'
export const UNLOCKS_KEY = 'infin8-puzzle-unlocks-v1'
export const POINTS_KEY = storageKey('infin8-puzzle-points-v1')
export const PROGRESS_KEY = storageKey('infin8-puzzle-progress-v2')
export const UNDO_KEY = storageKey('infin8-puzzle-restore-undo-v1')

export type BackupBuild = 'sub' | 'free'

export type BackupData = {
  v: 1
  build: BackupBuild
  savedAt: string
  points: PointsState
  progress: Progress
  unlocks: Unlocks
  imported: FreeImportState | null
}

export type BackupSummary = {
  build: BackupBuild
  points: number
  streak: number
  lastSolveDay: string | null
  levels: { id: LevelId; name: string; roundsCleared: number; roundLabel: string }[]
  songs: string[]
}

export type DecodeResult =
  | { ok: true; data: BackupData; summary: BackupSummary }
  | { ok: false; error: string }

type UndoRecord = { at: string; data: BackupData }

const thisBuild = (): BackupBuild => (FREE ? 'free' : 'sub')

const emptyPoints = (): PointsState => ({
  total: 0,
  byLevel: { beginner: 0, intermediate: 0, advanced: 0 },
  streak: 0,
  lastSolveDay: null,
})

const num = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0

function parsePoints(raw: unknown): PointsState | null {
  if (!raw || typeof raw !== 'object') return null
  const p = raw as Partial<PointsState> & { byLevel?: Partial<PointsState['byLevel']> }
  const total = num(p.total)
  const byLevel = {
    beginner: num(p.byLevel?.beginner),
    intermediate: num(p.byLevel?.intermediate),
    advanced: num(p.byLevel?.advanced),
  }
  const streak = num(p.streak)
  const lastSolveDay = typeof p.lastSolveDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.lastSolveDay)
    ? p.lastSolveDay
    : null
  return { total, byLevel, streak, lastSolveDay }
}

function parseRound(raw: unknown): Progress[LevelId]['round'] {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (!Number.isFinite(r.number) || !Number.isFinite(r.seed) || !Number.isFinite(r.index)) return null
  return {
    number: num(r.number) || 1,
    seed: num(r.seed),
    index: num(r.index),
    misses: num(r.misses),
    firstTry: num(r.firstTry),
    missedCurrent: r.missedCurrent === true,
    ...(typeof r.points === 'number' && Number.isFinite(r.points) ? { points: Math.floor(r.points) } : {}),
  }
}

function parseLastRound(raw: unknown): Progress[LevelId]['lastRound'] {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (!Number.isFinite(r.number)) return null
  return {
    number: num(r.number) || 1,
    firstTry: num(r.firstTry),
    misses: num(r.misses),
    ...(typeof r.points === 'number' && Number.isFinite(r.points) ? { points: Math.floor(r.points) } : {}),
  }
}

function parseProgress(raw: unknown): Progress | null {
  if (!raw || typeof raw !== 'object') return null
  const src = raw as Partial<Record<LevelId, Partial<Progress[LevelId]>>>
  const base = emptyProgress()
  for (const id of Object.keys(base) as LevelId[]) {
    const p = src[id]
    if (!p || typeof p !== 'object') continue
    const best = p.bestScore
    base[id] = {
      roundsCleared: num(p.roundsCleared),
      bestScore: typeof best === 'number' && Number.isFinite(best) ? Math.floor(best) : null,
      round: parseRound(p.round),
      lastRound: parseLastRound(p.lastRound),
    }
  }
  return base
}

function parseUnlocks(raw: unknown): Unlocks {
  if (!raw || typeof raw !== 'object') return {}
  const out: Unlocks = {}
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== 'object') continue
    const e = v as { at?: unknown; seen?: unknown }
    out[id] = { at: typeof e.at === 'string' ? e.at : '', seen: e.seen === true }
  }
  return out
}

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}

/** Snapshot of this build's save keys. Does not run import-from-free (no writes). */
export function captureBackup(now: Date = new Date()): BackupData {
  const points = parsePoints(readJson(POINTS_KEY)) ?? emptyPoints()
  const progress = parseProgress(readJson(PROGRESS_KEY)) ?? emptyProgress()
  const unlocks = parseUnlocks(readJson(UNLOCKS_KEY))
  const imported = FREE ? null : parseImport(localStorage.getItem(FREE_IMPORT_KEY))
  return {
    v: 1,
    build: thisBuild(),
    savedAt: now.toISOString(),
    points,
    progress,
    unlocks,
    imported,
  }
}

const SONG_TITLES: { id: string; title: string }[] = [
  { id: 'above-the-silence', title: 'Above The Silence' },
  { id: 'breaking', title: 'Breaking' },
  { id: 'light-waves', title: 'Light Waves' },
  { id: 'shudder', title: 'Shudder' },
]

export function summarizeBackup(data: BackupData): BackupSummary {
  const songs = SONG_TITLES.filter((s) => data.unlocks[s.id]).map((s) => s.title)
  return {
    build: data.build,
    points: data.points.total,
    streak: data.points.streak,
    lastSolveDay: data.points.lastSolveDay,
    levels: levels.map((level) => {
      const p = data.progress[level.id]
      const round = p.round
      const roundLabel = round
        ? `Round ${round.number}, puzzle ${round.index + 1} of 8`
        : p.roundsCleared > 0
          ? `${p.roundsCleared} round${p.roundsCleared === 1 ? '' : 's'} cleared`
          : 'Not started'
      return { id: level.id, name: level.name, roundsCleared: p.roundsCleared, roundLabel }
    }),
    songs,
  }
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i += 1) {
    let c = i
    for (let j = 0; j < 8; j += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[i] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): string {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return ((c ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0')
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i])
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function fromBase64Url(text: string): Uint8Array | null {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/')
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4))
  try {
    const bin = atob(b64 + pad)
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i)
    return bytes
  } catch {
    return null
  }
}

export function encodeBackup(data: BackupData): string {
  const json = JSON.stringify({
    v: 1,
    build: data.build,
    savedAt: data.savedAt,
    points: data.points,
    progress: data.progress,
    unlocks: data.unlocks,
    imported: data.imported,
  })
  const bytes = new TextEncoder().encode(json)
  const body = toBase64Url(bytes)
  return `${BACKUP_PREFIX}.${body}.${crc32(bytes)}`
}

function extractCode(raw: string): string {
  const compact = raw.replace(/\s+/g, '')
  const match = compact.match(/IN8B1\.[A-Za-z0-9_-]+\.[0-9a-fA-F]{8}/)
  return match ? match[0] : compact
}

export function decodeBackup(code: string): DecodeResult {
  const trimmed = extractCode(code)
  const parts = trimmed.split('.')
  if (parts.length !== 3 || parts[0] !== BACKUP_PREFIX) {
    return { ok: false, error: 'That does not look like a backup code.' }
  }
  const bytes = fromBase64Url(parts[1])
  if (!bytes || bytes.length === 0) return { ok: false, error: 'That code could not be read.' }
  if (crc32(bytes) !== parts[2].toLowerCase()) return { ok: false, error: 'That code is damaged or incomplete.' }
  let parsed: unknown
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes)) as unknown
  } catch {
    return { ok: false, error: 'That code could not be read.' }
  }
  if (!parsed || typeof parsed !== 'object') return { ok: false, error: 'That code could not be read.' }
  const raw = parsed as Record<string, unknown>
  if (raw.v !== 1) return { ok: false, error: 'That code is from a newer app version.' }
  if (raw.build !== 'sub' && raw.build !== 'free') return { ok: false, error: 'That code could not be read.' }
  const points = parsePoints(raw.points)
  const progress = parseProgress(raw.progress)
  if (!points || !progress) return { ok: false, error: 'That code is missing puzzle data.' }
  const data: BackupData = {
    v: 1,
    build: raw.build,
    savedAt: typeof raw.savedAt === 'string' ? raw.savedAt : '',
    points,
    progress,
    unlocks: parseUnlocks(raw.unlocks),
    imported: raw.imported == null ? null : parseImport(JSON.stringify(raw.imported)),
  }
  return { ok: true, data, summary: summarizeBackup(data) }
}

export function backupBuildMismatch(data: BackupData): string | null {
  if (data.build === thisBuild()) return null
  return data.build === 'sub'
    ? 'This code is from the subscriber puzzle. Open the subscriber page to restore it.'
    : 'This code is from the free puzzle. Open the free page to restore it.'
}

/** Keep the higher (still-alive) streak; ties keep the later solve day, then the incoming backup. */
export function pickStreak(current: PointsState, incoming: PointsState, now: Date = new Date()): Pick<PointsState, 'streak' | 'lastSolveDay'> {
  const curLive = currentStreak(current, now)
  const inLive = currentStreak(incoming, now)
  if (inLive > curLive) return { streak: incoming.streak, lastSolveDay: incoming.lastSolveDay }
  if (curLive > inLive) return { streak: current.streak, lastSolveDay: current.lastSolveDay }
  const curDay = current.lastSolveDay ?? ''
  const inDay = incoming.lastSolveDay ?? ''
  if (curDay > inDay) return { streak: current.streak, lastSolveDay: current.lastSolveDay }
  return { streak: incoming.streak, lastSolveDay: incoming.lastSolveDay }
}

function writeJson(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value))
}

function writeData(data: BackupData): void {
  writeJson(POINTS_KEY, data.points)
  writeJson(PROGRESS_KEY, data.progress)
  writeJson(UNLOCKS_KEY, data.unlocks)
  if (!FREE) {
    if (data.imported) writeJson(FREE_IMPORT_KEY, data.imported)
    else localStorage.removeItem(FREE_IMPORT_KEY)
  }
}

export function hasRestoreUndo(): boolean {
  return readUndo() !== null
}

/** Banner dismissal: stores the dismissed undo record's `at` (never touches the undo data, points or progress). */
export const UNDO_BANNER_DISMISS_KEY = storageKey('infin8-puzzle-restore-banner-dismissed-v1')
/** The "Backup restored" banner auto-hides this long after the restore. */
export const UNDO_BANNER_MS = 24 * 60 * 60 * 1000

/** ms until the banner should hide, or null when it should not show (no undo, no/invalid `at`, expired, or dismissed). */
export function restoreBannerRemainingMs(now: Date = new Date()): number | null {
  const undo = readUndo()
  if (!undo || !undo.at) return null
  const at = Date.parse(undo.at)
  if (!Number.isFinite(at)) return null
  const left = at + UNDO_BANNER_MS - now.getTime()
  if (left <= 0) return null
  try {
    if (localStorage.getItem(UNDO_BANNER_DISMISS_KEY) === undo.at) return null
  } catch {
    /* storage unavailable: show */
  }
  return left
}

export function showRestoreBanner(now: Date = new Date()): boolean {
  return restoreBannerRemainingMs(now) !== null
}

/** Hide the banner for this undo record only. Undo stays available in the Backup panel. */
export function dismissRestoreBanner(): void {
  const undo = readUndo()
  if (!undo || !undo.at) return
  try {
    localStorage.setItem(UNDO_BANNER_DISMISS_KEY, undo.at)
  } catch {
    /* ignore */
  }
}

function readUndo(): UndoRecord | null {
  try {
    const raw = localStorage.getItem(UNDO_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<UndoRecord>
    if (!parsed || parsed.data?.v !== 1) return null
    const points = parsePoints(parsed.data.points)
    const progress = parseProgress(parsed.data.progress)
    if (!points || !progress) return null
    return {
      at: typeof parsed.at === 'string' ? parsed.at : '',
      data: {
        v: 1,
        build: parsed.data.build === 'free' ? 'free' : 'sub',
        savedAt: parsed.data.savedAt,
        points,
        progress,
        unlocks: parseUnlocks(parsed.data.unlocks),
        imported: parsed.data.imported ?? null,
      },
    }
  } catch {
    return null
  }
}

/** How far a level has got: rounds cleared, then the round in play, then the puzzle in that round. */
export function levelRank(p: LevelProgress): [number, number, number] {
  const r = p.round
  if (!r) return [p.roundsCleared, p.roundsCleared, 0]
  return [p.roundsCleared, r.number - 1, r.index]
}

function compareRank(a: [number, number, number], b: [number, number, number]): number {
  for (let i = 0; i < 3; i += 1) if (a[i] !== b[i]) return a[i] - b[i]
  return 0
}

const maxBest = (a: number | null, b: number | null): number | null =>
  a === null ? b : b === null ? a : Math.max(a, b)

/** Per level, keep whichever save is further along (ties keep the backup). Best score keeps the higher. */
export function mergeLevel(current: LevelProgress, incoming: LevelProgress): LevelProgress {
  const ahead = compareRank(levelRank(current), levelRank(incoming)) > 0 ? current : incoming
  return { ...ahead, bestScore: maxBest(current.bestScore, incoming.bestScore) }
}

/**
 * Restore never moves you backwards: each level keeps the further-along save,
 * points keep the higher total, songs are combined, and the live streak is kept.
 */
export function mergeBackup(current: BackupData, incoming: BackupData, now: Date = new Date()): BackupData {
  const progress = emptyProgress()
  for (const id of Object.keys(progress) as LevelId[]) {
    progress[id] = mergeLevel(current.progress[id], incoming.progress[id])
  }
  const base = current.points.total > incoming.points.total ? current.points : incoming.points
  const streak = pickStreak(current.points, incoming.points, now)
  const unlocks: Unlocks = { ...current.unlocks }
  for (const [id, e] of Object.entries(incoming.unlocks)) {
    const had = unlocks[id]
    unlocks[id] = had ? { at: had.at || e.at, seen: had.seen || e.seen } : e
  }
  let imported = incoming.imported ?? current.imported
  if (current.imported && incoming.imported) {
    imported = {
      pointsTotal: Math.max(current.imported.pointsTotal, incoming.imported.pointsTotal),
      byLevel: {
        beginner: Math.max(current.imported.byLevel.beginner, incoming.imported.byLevel.beginner),
        intermediate: Math.max(current.imported.byLevel.intermediate, incoming.imported.byLevel.intermediate),
        advanced: Math.max(current.imported.byLevel.advanced, incoming.imported.byLevel.advanced),
      },
    }
  }
  return {
    ...incoming,
    points: { ...base, byLevel: { ...base.byLevel }, streak: streak.streak, lastSolveDay: streak.lastSolveDay },
    progress,
    unlocks,
    imported,
  }
}

/** Save the current store as undo, then merge in the code (nothing moves backwards). */
export function applyRestore(incoming: BackupData, now: Date = new Date()): { ok: true } | { ok: false; error: string } {
  const mismatch = backupBuildMismatch(incoming)
  if (mismatch) return { ok: false, error: mismatch }
  if (DEMO_UNLOCK) return { ok: false, error: 'Test mode does not change real progress.' }
  try {
    const current = captureBackup(now)
    const next = mergeBackup(current, incoming, now)
    writeJson(UNDO_KEY, { at: now.toISOString(), data: current } satisfies UndoRecord)
    writeData(next)
    return { ok: true }
  } catch {
    return { ok: false, error: 'Progress could not be saved on this device.' }
  }
}

/** Put the pre-restore snapshot back exactly. */
export function undoRestore(): { ok: true } | { ok: false; error: string } {
  if (DEMO_UNLOCK) return { ok: false, error: 'Test mode does not change real progress.' }
  const undo = readUndo()
  if (!undo) return { ok: false, error: 'There is nothing to undo.' }
  try {
    writeData(undo.data)
    localStorage.removeItem(UNDO_KEY)
    return { ok: true }
  } catch {
    return { ok: false, error: 'Progress could not be saved on this device.' }
  }
}

export function formatSummaryLines(summary: BackupSummary): string[] {
  const streak = summary.streak > 0
    ? `${summary.streak}-day streak`
    : 'No streak'
  const songs = summary.songs.length ? summary.songs.join(', ') : 'None yet'
  const lines = [`${summary.points.toLocaleString('en-US')} pts · ${streak}`]
  for (const level of summary.levels) {
    if (level.roundLabel === 'Not started' && level.roundsCleared === 0) continue
    lines.push(`${level.name} · ${level.roundLabel}`)
  }
  lines.push(`Songs: ${songs}`)
  return lines
}
