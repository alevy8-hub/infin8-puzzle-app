import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnswerInput } from './components/AnswerInput'
import { Feedback, type FeedbackState } from './components/Feedback'
import { PuzzleBoard } from './components/PuzzleBoard'
import { generatePuzzle, parseCode } from './data/generator'
import { levelById, levels, ROUND_SIZE, roundPuzzle, type LevelId } from './data/levels'
import { loadProgress, saveProgress, type LevelProgress, type Progress, type RoundState } from './data/progress'
import { awardSolve, currentStreak, formatPoints, loadPoints, savePoints, type Award, type PointsState } from './data/points'
import { beginnerPuzzles, type Puzzle } from './data/puzzles'
import { row } from './data/build'
import { randomRoundSeed } from './data/random'
import { DEMO_SONG_INDEX, DEMO_UNLOCK, FREE, GATED, SUBSCRIBE_URL } from './data/mode'
import { SubscriberUnlock } from './components/SubscriberUnlock'
import { isLevelOpen } from './data/unlock'
import { puzzleOrdinal, sharePayload, type SharePayload } from './data/share'
import { loadUnlocks, saveUnlocks, SONG_1, SONGS, withEarnedUnlocks, type Unlocks } from './data/songs'
import { SongCard, SongProgress } from './components/SongUnlock'
import { ShareButton, SharePanel } from './components/SharePanel'
import { BackupButton, BackupPanel } from './components/BackupPanel'
import { dismissRestoreBanner, restoreBannerRemainingMs, undoRestore } from './data/backup'
import './App.css'

type Screen = 'start' | 'playing' | 'round-complete' | 'shared'

function shuffle<T>(items: T[]): T[] {
  const next = [...items]
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[next[i], next[j]] = [next[j], next[i]]
  }
  return next
}

/** ?seed=I-482913 (generated) or ?seed=003 (frozen V1 Beginner) */
function sharedFromUrl(): { level: LevelId; puzzle: Puzzle } | null {
  const code = new URLSearchParams(window.location.search).get('seed')
  if (!code) return null
  const v1 = beginnerPuzzles.find((p) => p.id === code.trim())
  if (v1) return { level: 'beginner', puzzle: v1 }
  // free build: only DJ's original 8 open from a link; other codes are ignored
  if (FREE) return null
  const parsed = parseCode(code)
  if (!parsed) return null
  try {
    return { level: parsed.level, puzzle: generatePuzzle(parsed.level, parsed.seed) }
  } catch {
    return null
  }
}

/** ?sizecheck — hidden QA board with all 16 symbols at board size (not linked anywhere). */
const SIZE_CHECK: Puzzle | null = new URLSearchParams(window.location.search).has('sizecheck')
  ? {
      id: 'size-check',
      title: 'Size check · all 16',
      prompt: 'Every symbol should read the same size',
      values: {},
      symbolsUsed: [],
      rows: [
        row('a8-winged + infinity + star + technic-turntable = 1'),
        row('electric-guitar + headphones + microphone + crown = 2'),
        row('lion + rampant-lion + anchor + celtic-cross = 3'),
        row('captain + btc-builder + dj + infin8-symbol = 4'),
      ],
      finalRow: row('2:headphones + a8-winged × dj = ?'),
      correctAnswer: 1,
      choices: [],
      explanation: '',
    }
  : null

function clearSeedFromUrl() {
  const url = new URL(window.location.href)
  url.searchParams.delete('seed')
  window.history.replaceState(null, '', url.toString())
}

function isUnlocked(index: number): boolean {
  return isLevelOpen(FREE, index)
}

function freeStatus(p: LevelProgress, unlocked: boolean): string {
  if (!unlocked) return 'Subscribers'
  if (p.round) return `Continue · ${p.round.index}/${ROUND_SIZE}`
  if (p.roundsCleared > 0) return `Play again${p.bestScore === null ? '' : ` · best ${p.bestScore}/${ROUND_SIZE}`}`
  return `Start · the free ${ROUND_SIZE}`
}

function Brand() {
  return (
    <>
      <p className="in8-brand">
        iNFiN<span className="in8-brand-8">8</span>
      </p>
      <p className="in8-tagline">Beyond Limits</p>
    </>
  )
}

function Footer() {
  return (
    <footer className="in8-footer">
      <span className="in8-footer-line">Hear / See / FEEL</span>
    </footer>
  )
}

function appClass(): string {
  return window.self !== window.top ? 'in8-app in8-app--embedded' : 'in8-app'
}

function newBeginnerRound(p: LevelProgress): RoundState {
  return {
    number: FREE ? 1 : p.roundsCleared + 1,
    seed: randomRoundSeed(),
    index: 0,
    misses: 0,
    firstTry: 0,
    missedCurrent: false,
  }
}

/** Open the current Beginner puzzle on load so visitors aren't asked to tap Beginner first. */
function bootApp() {
  const shared = sharedFromUrl()
  const loaded = loadProgress()
  if (shared || SIZE_CHECK) {
    return {
      shared,
      progress: loaded,
      screen: (shared ? 'shared' : 'start') as Screen,
      levelId: (shared?.level ?? 'beginner') as LevelId,
      active: { number: 0, seed: 0 },
      viewIndex: 0,
      choices: shared ? shuffle(shared.puzzle.choices) : [],
    }
  }
  const current = loaded.beginner.round
  const round = current ?? newBeginnerRound(loaded.beginner)
  const progress = current ? loaded : { ...loaded, beginner: { ...loaded.beginner, round } }
  if (!current) saveProgress(progress)
  const puzzle = roundPuzzle('beginner', round.number, round.seed, round.index)
  return {
    shared: null,
    progress,
    screen: 'playing' as Screen,
    levelId: 'beginner' as LevelId,
    active: { number: round.number, seed: round.seed },
    viewIndex: round.index,
    choices: levelById('beginner').multipleChoice ? shuffle(puzzle.choices) : [],
  }
}

function LevelTabs({ current, onPick }: { current: LevelId; onPick: (id: LevelId) => void }) {
  return (
    <div className="in8-level-tabs" role="tablist" aria-label="Puzzle level">
      {levels.map((l, i) => {
        const unlocked = isUnlocked(i)
        const active = l.id === current
        return (
          <button
            key={l.id}
            type="button"
            role="tab"
            aria-selected={active}
            className={`in8-level-tab${active ? ' in8-level-tab--active' : ''}${unlocked ? '' : ' in8-level-tab--locked'}`}
            disabled={!unlocked}
            onClick={() => {
              if (unlocked && !active) onPick(l.id)
            }}
          >
            {l.name}
          </button>
        )
      })}
    </div>
  )
}

function levelStatus(p: LevelProgress, unlocked: boolean, prevName?: string): string {
  if (!unlocked) return `Locked · clear ${prevName && /^[AEIOU]/.test(prevName) ? 'an' : 'a'} ${prevName} round`
  if (p.round) return `Continue · Round ${p.round.number} · ${p.round.index}/${ROUND_SIZE}`
  if (p.roundsCleared > 0) {
    const best = p.bestScore === null ? '' : ` · best ${p.bestScore}/${ROUND_SIZE}`
    return `${p.roundsCleared} round${p.roundsCleared === 1 ? '' : 's'} cleared${best}`
  }
  return `Start · ${ROUND_SIZE} puzzles per round`
}

function PointsRow({ points }: { points: PointsState }) {
  const streak = currentStreak(points)
  return (
    <p className="in8-points-row">
      <span className="in8-points-total">{formatPoints(points.total)} pts</span>
      <span className="in8-points-sep"> · </span>
      {streak > 0 ? `${streak}-day streak` : 'Solve one today to start a streak'}
    </p>
  )
}

function App() {
  const [boot] = useState(bootApp)
  const [shared] = useState(boot.shared)
  const [progress, setProgress] = useState<Progress>(boot.progress)
  const [screen, setScreen] = useState<Screen>(boot.screen)
  const [levelId, setLevelId] = useState<LevelId>(boot.levelId)
  const level = levelById(levelId)
  const lp = progress[levelId]
  const round = lp.round

  // index of the puzzle on screen (kept separately so a solved puzzle stays visible)
  const [viewIndex, setViewIndex] = useState(boot.viewIndex)
  // the round on screen (kept after the last solve, when progress.round is already cleared)
  const [active, setActive] = useState(boot.active)
  const roundNumber = active.number
  const roundSeed = active.seed
  const puzzle = useMemo<Puzzle | null>(() => {
    if (screen === 'shared') return shared?.puzzle ?? null
    if (screen !== 'playing' || roundNumber === 0) return null
    return roundPuzzle(levelId, roundNumber, roundSeed, Math.min(viewIndex, ROUND_SIZE - 1))
  }, [screen, shared, levelId, roundNumber, roundSeed, viewIndex])

  const [choices, setChoices] = useState<number[]>(() => boot.choices)
  const [selected, setSelected] = useState<number | null>(null)
  const [customValue, setCustomValue] = useState('')
  const [feedback, setFeedback] = useState<FeedbackState>('idle')

  const resultRef = useRef<HTMLDivElement>(null)
  const [points, setPoints] = useState<PointsState>(loadPoints)
  // points from the latest correct answer (null on shared puzzles: no points there)
  const [gain, setGain] = useState<Award | null>(null)
  // song unlocks (subscriber build only); persisted, never removed once earned
  const [unlocks, setUnlocks] = useState<Unlocks>(() => {
    const demo = DEMO_SONG_INDEX
    if (demo === null) return loadUnlocks()
    // demo: earlier songs shown as already seen, the demo song as freshly unlocked (memory only)
    const at = new Date().toISOString()
    const u: Unlocks = {}
    SONGS.slice(0, demo + 1).forEach((s, i) => (u[s.id] = { at, seen: i < demo }))
    return u
  })
  // id of the song opened from "My songs" (replay)
  const [songOpen, setSongOpen] = useState<string | null>(null)
  const [shareOpen, setShareOpen] = useState(false)
  const [backupOpen, setBackupOpen] = useState(false)
  // "Backup restored" banner: hides when dismissed (per restore) or 24h after the restore
  const [bannerShown, setBannerShown] = useState(() => restoreBannerRemainingMs() !== null)
  useEffect(() => {
    if (!bannerShown) return
    const left = restoreBannerRemainingMs()
    if (left === null) {
      setBannerShown(false)
      return
    }
    const t = window.setTimeout(() => setBannerShown(false), Math.min(left, 2 ** 31 - 1))
    return () => window.clearTimeout(t)
  }, [bannerShown])
  // newly earned songs celebrate one at a time, in unlock order
  const celebrateSong = SONGS.find((s) => unlocks[s.id] && !unlocks[s.id].seen) ?? null

  useEffect(() => {
    if (FREE || DEMO_UNLOCK) return
    const next = withEarnedUnlocks(unlocks, points.total)
    if (next !== unlocks) {
      saveUnlocks(next)
      setUnlocks(next)
    }
  }, [points.total, unlocks])

  // free build: finishing the free 8 unlocks song 1 (points are untouched)
  useEffect(() => {
    if (!FREE || screen !== 'round-complete' || unlocks[SONG_1.id]) return
    const next = { ...unlocks, [SONG_1.id]: { at: new Date().toISOString(), seen: false } }
    saveUnlocks(next)
    setUnlocks(next)
  }, [screen, unlocks])

  // After Check, bring Correct/Wrong and Next puzzle into view on a short phone screen.
  useEffect(() => {
    if (feedback === 'idle') return
    const el = resultRef.current
    if (!el) return
    let cancelled = false
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const frame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        if (!cancelled) {
          el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' })
        }
      })
    })
    return () => {
      cancelled = true
      window.cancelAnimationFrame(frame)
    }
  }, [feedback])

  const closeSong = useCallback((id: string) => {
    setSongOpen(null)
    setUnlocks((prev) => {
      const e = prev[id]
      if (!e || e.seen) return prev
      const next = { ...prev, [id]: { ...e, seen: true } }
      if (!DEMO_UNLOCK) saveUnlocks(next)
      return next
    })
  }, [])

  const openSong = songOpen ? SONGS.find((s) => s.id === songOpen && unlocks[s.id]) : undefined
  const cardSong = celebrateSong ?? openSong ?? null
  const currentShare = ((): SharePayload | null => {
    if (!puzzle) return null
    if (screen === 'shared') return sharePayload(puzzle.id, null, { puzzle, levelName: level.name })
    if (screen === 'playing') {
      return sharePayload(puzzle.id, puzzleOrdinal(roundNumber, viewIndex), { puzzle, levelName: level.name })
    }
    return null
  })()
  const roundShare = ((): SharePayload | null => {
    if (screen !== 'round-complete' || active.number === 0) return null
    const lastPuzzle = roundPuzzle(levelId, active.number, active.seed, ROUND_SIZE - 1)
    return sharePayload(lastPuzzle.id, puzzleOrdinal(active.number, ROUND_SIZE - 1), {
      puzzle: lastPuzzle,
      levelName: level.name,
    })
  })()
  const share = currentShare ?? roundShare
  const shareUi = shareOpen && share ? <SharePanel payload={share} onClose={() => setShareOpen(false)} /> : null
  const backupUi = backupOpen ? (
    <BackupPanel onClose={() => setBackupOpen(false)} onApplied={() => window.location.reload()} />
  ) : null
  const undoBanner = bannerShown ? (
    <div className="in8-undo-banner" role="status">
      <p>Backup restored.</p>
      <div className="in8-undo-banner-actions">
        <button
          type="button"
          onClick={() => {
            const result = undoRestore()
            if (result.ok) window.location.reload()
          }}
        >
          Undo restore
        </button>
        <button
          type="button"
          className="in8-undo-dismiss"
          aria-label="Dismiss"
          title="Dismiss"
          onClick={() => {
            dismissRestoreBanner()
            setBannerShown(false)
          }}
        >
          ✕
        </button>
      </div>
    </div>
  ) : null

  const songCard = cardSong ? (
    <SongCard
      key={cardSong.id}
      song={cardSong}
      celebrate={cardSong === celebrateSong}
      free={FREE}
      onClose={() => closeSong(cardSong.id)}
    />
  ) : null
  const demoBanner = DEMO_UNLOCK ? (
    <div className="in8-demo-banner" role="status">
      Test mode — your real points aren't changed
    </div>
  ) : null
  const songRow = (
    <>
    {demoBanner}
    <SongProgress songs={SONGS} unlocks={unlocks} total={points.total} free={FREE} onOpen={setSongOpen} />
    </>
  )

  const update = (id: LevelId, fn: (p: LevelProgress) => LevelProgress) => {
    setProgress((prev) => {
      const next = { ...prev, [id]: fn(prev[id]) }
      saveProgress(next)
      return next
    })
  }

  const showPuzzle = (id: LevelId, number: number, seed: number, index: number) => {
    const multipleChoice = levelById(id).multipleChoice
    const p = roundPuzzle(id, number, seed, index)
    setViewIndex(index)
    setChoices(multipleChoice ? shuffle(p.choices) : [])
    setSelected(null)
    setCustomValue('')
    setFeedback('idle')
    setGain(null)
  }

  const openLevel = (id: LevelId) => {
    if (FREE && id !== 'beginner') return
    const p = progress[id]
    let r = p.round
    if (!r) {
      // free build replays DJ's original 8 (Beginner round 1) instead of new rounds
      r = { number: FREE ? 1 : p.roundsCleared + 1, seed: randomRoundSeed(), index: 0, misses: 0, firstTry: 0, missedCurrent: false }
      const newRound = r
      update(id, (old) => ({ ...old, round: newRound }))
    }
    setLevelId(id)
    setActive({ number: r.number, seed: r.seed })
    showPuzzle(id, r.number, r.seed, r.index)
    setScreen('playing')
    window.scrollTo(0, 0)
  }

  const resolvedAnswer = (): number | null => {
    if (customValue.trim() !== '') {
      const n = Number(customValue)
      return Number.isFinite(n) ? n : null
    }
    return selected
  }

  const handleSubmit = () => {
    const answer = resolvedAnswer()
    if (answer === null || feedback === 'correct' || !puzzle) return
    const correct = answer === puzzle.correctAnswer
    setFeedback(correct ? 'correct' : 'incorrect')
    if (screen === 'shared' || !round) return
    let award: Award | null = null
    if (correct) {
      const result = awardSolve(points, levelId, !round.missedCurrent, round.index + 1 >= ROUND_SIZE)
      award = result.award
      savePoints(result.next)
      setPoints(result.next)
      setGain(award)
    }
    const earned = award?.total ?? 0
    update(levelId, (old) => {
      const r = old.round
      if (!r) return old
      if (!correct) return { ...old, round: { ...r, misses: r.misses + 1, missedCurrent: true } }
      const firstTry = r.firstTry + (r.missedCurrent ? 0 : 1)
      const index = r.index + 1
      const roundPoints = (r.points ?? 0) + earned
      if (index >= ROUND_SIZE) {
        return {
          roundsCleared: old.roundsCleared + 1,
          bestScore: Math.max(old.bestScore ?? 0, firstTry),
          round: null,
          lastRound: { number: r.number, firstTry, misses: r.misses, points: roundPoints },
        }
      }
      return { ...old, round: { ...r, index, firstTry, missedCurrent: false, points: roundPoints } }
    })
  }

  const handleNext = () => {
    if (!round) setScreen('round-complete')
    else showPuzzle(levelId, round.number, round.seed, round.index)
    window.scrollTo(0, 0)
  }

  const goHome = () => {
    if (screen === 'shared') clearSeedFromUrl()
    setShareOpen(false)
    setScreen('start')
    setFeedback('idle')
    window.scrollTo(0, 0)
  }

  if (SIZE_CHECK) {
    return (
      <div className={appClass()}>
        <header className="in8-header">
          <Brand />
          <h1 className="in8-title">{SIZE_CHECK.title}</h1>
          <p className="in8-prompt">{SIZE_CHECK.prompt}</p>
        </header>
        <main className="in8-main">
          <PuzzleBoard puzzle={SIZE_CHECK} />
        </main>
      </div>
    )
  }

  if (screen === 'start') {
    return (
      <div className={appClass()}>
        <header className="in8-header in8-header-start">
          <Brand />
          <p className="in8-series">Puzzle Series</p>
          {undoBanner}
          <PointsRow points={points} />
          {songRow}
          <BackupButton onClick={() => setBackupOpen(true)} />
          {FREE && GATED ? <SubscriberUnlock /> : null}
          <p className="in8-pick">{FREE ? 'Free · my original 8 Beginner puzzles' : 'Choose your level · new puzzles every round'}</p>
          <ul className="in8-sections">
            {levels.map((l, i) => {
              const p = progress[l.id]
              const unlocked = isUnlocked(i)
              return (
                <li key={l.id}>
                  <button
                    type="button"
                    className={`in8-section-btn${unlocked ? '' : ' in8-section-btn--locked'}`}
                    disabled={!unlocked}
                    onClick={() => openLevel(l.id)}
                  >
                    <span className="in8-section-name">
                      {unlocked ? '' : '🔒 '}
                      {l.name}
                    </span>
                    <span className="in8-section-blurb">{l.blurb}</span>
                    <span className="in8-section-status">
                      {FREE ? freeStatus(p, unlocked) : levelStatus(p, unlocked, levels[i - 1]?.name)}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </header>
        <Footer />
        {songCard}
      {shareUi}
      {backupUi}
      </div>
    )
  }

  if (screen === 'round-complete' && FREE) {
    const last = lp.lastRound ?? { number: 1, firstTry: 0, misses: 0 }
    return (
      <div className={appClass()}>
        <header className="in8-header in8-header-start">
          <Brand />
          <div className="in8-end-card">
            <p className="in8-end-stats">
              {last.firstTry}/{ROUND_SIZE} first try · +{formatPoints(last.points ?? 0)} pts
            </p>
            <h1 className="in8-end-title">You finished the free 8</h1>
            <p className="in8-end-body">
              Want unlimited? Endless Beginner, Intermediate and Advanced puzzles with points and daily streaks, plus
              my book deep dives.
            </p>
            {undoBanner}
            {songRow}
            <div className="in8-complete-actions">
              <a className="in8-submit in8-share" href={SUBSCRIBE_URL} target="_blank" rel="noopener noreferrer">
                Subscribe for $5/mo
              </a>
              {GATED ? <SubscriberUnlock /> : null}
              <ShareButton className="in8-progress-btn" onClick={() => setShareOpen(true)} />
              <button type="button" className="in8-progress-btn" onClick={() => openLevel('beginner')}>
                Play the free 8 again
              </button>
              <button type="button" className="in8-link-btn" onClick={goHome}>
                Home
              </button>
              <BackupButton className="in8-link-btn" onClick={() => setBackupOpen(true)} />
            </div>
          </div>
        </header>
        <Footer />
        {songCard}
      {shareUi}
      {backupUi}
      </div>
    )
  }

  if (screen === 'round-complete') {
    const last = lp.lastRound ?? { number: lp.roundsCleared, firstTry: 0, misses: 0 }
    const levelIndex = levels.findIndex((l) => l.id === levelId)
    const next = levels[levelIndex + 1]
    return (
      <div className={appClass()}>
        <header className="in8-header in8-header-start">
          <Brand />
          <p className="in8-complete-kicker">Round {last.number} complete</p>
          <h1 className="in8-complete-title">{level.name}</h1>
          <div className="in8-score">
            <div className="in8-score-item">
              <span className="in8-score-num">
                {last.firstTry}/{ROUND_SIZE}
              </span>
              <span className="in8-score-label">First try</span>
            </div>
            <div className="in8-score-item">
              <span className="in8-score-num">{last.misses}</span>
              <span className="in8-score-label">{last.misses === 1 ? 'Miss' : 'Misses'}</span>
            </div>
          </div>
          <p className="in8-round-points">
            +{formatPoints(last.points ?? 0)} pts this round
            <span className="in8-round-points-total"> · {formatPoints(points.total)} total</span>
          </p>
          <p className="in8-best">
            Best {lp.bestScore ?? last.firstTry}/{ROUND_SIZE} · {lp.roundsCleared} round
            {lp.roundsCleared === 1 ? '' : 's'} cleared
          </p>
          {undoBanner}
          {songRow}
          <div className="in8-complete-actions">
            <button type="button" className="in8-progress-btn" onClick={() => setShareOpen(true)}>
              Share
            </button>
            <button type="button" className="in8-progress-btn" onClick={() => openLevel(levelId)}>
              Next round
            </button>
            {next ? (
              <button type="button" className="in8-progress-btn" onClick={() => openLevel(next.id)}>
                Next level: {next.name}
              </button>
            ) : null}
            <button type="button" className="in8-link-btn" onClick={goHome}>
              All levels
            </button>
            <BackupButton className="in8-link-btn" onClick={() => setBackupOpen(true)} />
          </div>
        </header>
        <Footer />
        {songCard}
      {shareUi}
      {backupUi}
      </div>
    )
  }

  if (!puzzle) return null
  const locked = feedback === 'correct'
  const isShared = screen === 'shared'
  const isLast = viewIndex >= ROUND_SIZE - 1
  const progressLabel = isShared
    ? level.name.toUpperCase()
    : FREE
      ? `PUZZLE ${viewIndex + 1} OF ${ROUND_SIZE} · ${level.name.toUpperCase()} · FREE`
      : `PUZZLE ${viewIndex + 1} OF ${ROUND_SIZE} · ${level.name.toUpperCase()} · ROUND ${roundNumber}`
  // friendly running count instead of the internal seed code (code stays in share links)
  const inf = <span className="in8-inf">∞</span>
  const displayTitle = isShared ? (
    <>iNFiN8 Puzzle {inf}</>
  ) : (
    <>
      iNFiN8 Puzzle {(roundNumber - 1) * ROUND_SIZE + viewIndex + 1}/{inf}
    </>
  )

  return (
    <div className={appClass()}>
      <header className="in8-header">
        {undoBanner}
        <div className="in8-topbar">
          {FREE ? (
            <button type="button" className="in8-back" onClick={goHome} aria-label="Back to levels">
              ‹ Home
            </button>
          ) : (
            <PointsRow points={points} />
          )}
          <div className="in8-topbar-actions">
            <BackupButton onClick={() => setBackupOpen(true)} />
            <ShareButton onClick={() => setShareOpen(true)} />
          </div>
        </div>
        {!FREE ? <LevelTabs current={levelId} onPick={openLevel} /> : null}
        <Brand />
        {FREE ? <PointsRow points={points} /> : null}
        {FREE && GATED ? <SubscriberUnlock /> : null}
        <p className="in8-progress-indicator">{progressLabel}</p>
        <h1 className="in8-title">{displayTitle}</h1>
        <p className="in8-prompt">{puzzle.prompt}</p>
      </header>

      <main className="in8-main">
        <PuzzleBoard puzzle={puzzle} />
        <AnswerInput
          choices={choices}
          selected={selected}
          customValue={customValue}
          disabled={locked}
          spent={feedback !== 'idle'}
          onSelectChoice={(v) => {
            setSelected(v)
            setCustomValue('')
            setFeedback('idle')
          }}
          onCustomChange={(v) => {
            setCustomValue(v)
            setSelected(null)
            setFeedback('idle')
          }}
          onSubmit={handleSubmit}
        />
        {feedback !== 'idle' ? (
          <div className="in8-result" ref={resultRef}>
            <Feedback
              state={feedback}
              puzzle={puzzle}
              gain={gain}
              onTryAgain={
                feedback === 'incorrect'
                  ? () => {
                      setFeedback('idle')
                      setSelected(null)
                      setCustomValue('')
                    }
                  : undefined
              }
            />
            {feedback === 'correct' ? (
              <div className="in8-progress">
                {isShared ? (
                  <button
                    type="button"
                    className="in8-progress-btn"
                    onClick={() => {
                      clearSeedFromUrl()
                      openLevel('beginner')
                    }}
                  >
                    Play iNFiN8 Puzzles
                  </button>
                ) : (
                  <>
                    <button type="button" className="in8-progress-btn" onClick={handleNext}>
                      {isLast ? 'Finish round' : 'Next puzzle'}
                    </button>
                    <ShareButton className="in8-progress-btn" onClick={() => setShareOpen(true)} />
                  </>
                )}
              </div>
            ) : null}
          </div>
        ) : null}
      </main>

      <Footer />
      {songCard}
      {shareUi}
      {backupUi}
    </div>
  )
}

export default App
