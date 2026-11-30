/**
 * Backup code encode/decode, restore replace, streak pick, and undo.
 * Run: npx tsx scripts/verify-backup.ts
 */
import './setup-subscriber-device'
import {
  applyRestore,
  backupBuildMismatch,
  captureBackup,
  decodeBackup,
  encodeBackup,
  formatSummaryLines,
  hasRestoreUndo,
  pickStreak,
  POINTS_KEY,
  PROGRESS_KEY,
  UNDO_KEY,
  undoRestore,
  UNLOCKS_KEY,
  type BackupData,
} from '../src/data/backup'
import { FREE_IMPORT_KEY } from '../src/data/migrate'
import type { PointsState } from '../src/data/points'
import { emptyProgress } from '../src/data/progress'

const store = new Map<string, string>()
const memory = {
  getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
  setItem: (k: string, v: string) => {
    store.set(k, String(v))
  },
  removeItem: (k: string) => {
    store.delete(k)
  },
  clear: () => store.clear(),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() {
    return store.size
  },
}
Object.defineProperty(globalThis, 'localStorage', { value: memory, configurable: true })

let failed = 0
const check = (name: string, cond: boolean, detail = '') => {
  failed += cond ? 0 : 1
  console.log(`  ${cond ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`)
}

const pts = (total: number, streak = 1, lastSolveDay: string | null = '2026-11-29'): PointsState => ({
  total,
  byLevel: { beginner: total, intermediate: 0, advanced: 0 },
  streak,
  lastSolveDay,
})

const sample = (total: number, streak = 1, songs = true): BackupData => ({
  v: 1,
  build: 'sub',
  savedAt: '2026-11-29T21:00:00.000Z',
  points: pts(total, streak),
  progress: {
    ...emptyProgress(),
    beginner: {
      roundsCleared: 1,
      bestScore: 7,
      round: { number: 2, seed: 99, index: 2, misses: 0, firstTry: 2, missedCurrent: false },
      lastRound: { number: 1, firstTry: 7, misses: 1, points: 145 },
    },
  },
  unlocks: songs ? { 'above-the-silence': { at: '2026-11-29T12:00:00.000Z', seen: true } } : {},
  imported: { pointsTotal: 215, byLevel: { beginner: 215, intermediate: 0, advanced: 0 } },
})

console.log('encode / decode')
{
  const code = encodeBackup(sample(325))
  check('starts with IN8B1.', code.startsWith('IN8B1.'))
  const decoded = decodeBackup(code)
  check('round-trips 325 pts and Beginner round 2 puzzle 3', decoded.ok && decoded.ok && decoded.data.points.total === 325 && decoded.data.progress.beginner.round?.number === 2 && decoded.data.progress.beginner.round?.index === 2)
  check('keeps the unlocked song', decoded.ok && !!decoded.data.unlocks['above-the-silence'])
  const messy = decodeBackup(`  please restore\n${code}\n`)
  check('ignores surrounding whitespace and text', messy.ok)
  check('rejects a typo', !decodeBackup(code.slice(0, -1) + (code.endsWith('0') ? '1' : '0')).ok)
  check('rejects garbage', !decodeBackup('not-a-code').ok)
  const lines = formatSummaryLines(decoded.ok ? decoded.summary : formatSummaryLines as never)
  check('summary names pts, beginner round, and song', decoded.ok && /325 pts/.test(lines[0]) && lines.some((l) => /Beginner · Round 2, puzzle 3 of 8/.test(l)) && lines.some((l) => /Above The Silence/.test(l)))
}

console.log('does not include share history')
{
  store.clear()
  memory.setItem('infin8-puzzle-share-combos-v1', JSON.stringify(['secret-combo']))
  memory.setItem(POINTS_KEY, JSON.stringify(pts(10)))
  memory.setItem(PROGRESS_KEY, JSON.stringify(emptyProgress()))
  const code = encodeBackup(captureBackup())
  check('share-combo key is not in the code', !code.includes('share-combos') && !code.includes('secret-combo'))
}

console.log('streak pick')
{
  const today = new Date('2026-11-29T18:00:00-06:00')
  const higher = pickStreak(pts(35, 1, '2026-11-29'), pts(325, 3, '2026-11-29'), today)
  check('keeps the higher live streak from the code', higher.streak === 3)
  const keepCurrent = pickStreak(pts(35, 4, '2026-11-29'), pts(325, 1, '2026-11-28'), today)
  check('keeps a higher live streak already on the device', keepCurrent.streak === 4 && keepCurrent.lastSolveDay === '2026-11-29')
  const expired = pickStreak(pts(35, 8, '2026-10-01'), pts(325, 1, '2026-11-29'), today)
  check('expired stored streaks lose to a live one', expired.streak === 1 && expired.lastSolveDay === '2026-11-29')
}

console.log('restore replaces, then undo')
{
  store.clear()
  memory.setItem(POINTS_KEY, JSON.stringify(pts(35, 1)))
  memory.setItem(PROGRESS_KEY, JSON.stringify(emptyProgress()))
  memory.setItem('infin8-puzzle-share-combos-v1', 'keep-me')
  const incoming = sample(325, 1)
  const mismatch = { ...incoming, build: 'free' as const }
  check('rejects a free code on the subscriber build', backupBuildMismatch(mismatch) !== null)
  const applied = applyRestore(incoming, new Date('2026-11-29T18:00:00-06:00'))
  check('restore succeeds', applied.ok)
  check('points replaced with 325', JSON.parse(memory.getItem(POINTS_KEY)!).total === 325)
  check('Beginner round 2 is restored', JSON.parse(memory.getItem(PROGRESS_KEY)!).beginner.round.index === 2)
  check('songs restored', !!JSON.parse(memory.getItem(UNLOCKS_KEY)! )['above-the-silence'])
  check('import record restored', JSON.parse(memory.getItem(FREE_IMPORT_KEY)!).pointsTotal === 215)
  check('share history left alone', memory.getItem('infin8-puzzle-share-combos-v1') === 'keep-me')
  check('undo snapshot was saved', hasRestoreUndo())
  const undone = undoRestore()
  check('undo succeeds', undone.ok)
  check('undo puts 35 pts back', JSON.parse(memory.getItem(POINTS_KEY)!).total === 35)
  check('undo removes the snapshot', !hasRestoreUndo())
}

console.log('restore keeps the higher streak')
{
  store.clear()
  memory.setItem(POINTS_KEY, JSON.stringify(pts(35, 2, '2026-11-29')))
  memory.setItem(PROGRESS_KEY, JSON.stringify(emptyProgress()))
  applyRestore(sample(325, 1), new Date('2026-11-29T18:00:00-06:00'))
  const saved = JSON.parse(memory.getItem(POINTS_KEY)!) as PointsState
  check('points come from the code, streak 2 stays', saved.total === 325 && saved.streak === 2 && saved.lastSolveDay === '2026-11-29')
}

if (failed) {
  console.log(`\n${failed} check(s) failed`)
  process.exit(1)
}
console.log('\nAll backup checks passed')
