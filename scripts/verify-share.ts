/**
 * Share payload, intent URLs, and ?seed= round-trip.
 * Run: npx tsx scripts/verify-share.ts
 */
import { generatePuzzle, parseCode } from '../src/data/generator'
import { roundPuzzle } from '../src/data/levels'
import { beginnerPuzzles } from '../src/data/puzzles'
import { puzzleSeed } from '../src/data/random'
import {
  formatSharePost,
  intentUrls,
  puzzleOrdinal,
  rollShareParts,
  SHARE_EMOJIS,
  SHARE_ENDINGS,
  SHARE_HOOKS,
  SHARE_PAGE,
  SHARE_REASONS,
  SHARE_RECENT_LIMIT,
  allowedShareReasons,
  shareComboCount,
  shareComboKey,
  shareLinesOverlap,
  shareLinkDisplay,
  sharePayload,
  shareUrl,
  SITE_URL,
  type ShareParts,
  type ShareStore,
} from '../src/data/share'
import { SHARE_FOOTER_TEXT, shareFinalRow } from '../src/data/shareImage'

let failed = 0
const check = (name: string, cond: boolean, detail = '') => {
  failed += cond ? 0 : 1
  console.log(`  ${cond ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`)
}

const puzzleFromSeed = (code: string) => {
  const v1 = beginnerPuzzles.find((p) => p.id === code.trim())
  if (v1) return { level: 'beginner' as const, puzzle: v1 }
  const parsed = parseCode(code)
  if (!parsed) return null
  return { level: parsed.level, puzzle: generatePuzzle(parsed.level, parsed.seed) }
}

function memoryStore(): ShareStore & { data: Record<string, string> } {
  const data: Record<string, string> = {}
  return {
    data,
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value
    },
  }
}

console.log('copy')
{
  check('15 hooks', SHARE_HOOKS.length === 15, String(SHARE_HOOKS.length))
  check('kept hook 1', SHARE_HOOKS[0] === 'Most people get this wrong on the first try.')
  check("kept hook 2", SHARE_HOOKS[1] === "Looks easy. It's not.")
  check('kept hook 3', SHARE_HOOKS[2] === 'Only a few get this on the first try.')
  check('12 reasons', SHARE_REASONS.length === 12, String(SHARE_REASONS.length))
  check('kept reason 1', SHARE_REASONS[0] === 'No calculator. Just your brain.')
  check('kept reason 2', SHARE_REASONS[1] === 'Sharpens your focus in 60 seconds.')
  check('kept reason 3', SHARE_REASONS[2] === 'Quick brain training. No cheating.')
  check('4 endings, original first', SHARE_ENDINGS.length === 4 && SHARE_ENDINGS[0] === 'Nothing to lose. Everything to gain.', String(SHARE_ENDINGS.length))
  check('emoji set includes puzzle, brain, idea, and none', SHARE_EMOJIS.length === 4 && SHARE_EMOJIS[0] === '🧩' && SHARE_EMOJIS[1] === '🧠' && SHARE_EMOJIS[2] === '💡' && SHARE_EMOJIS[3] === '')
  check('iNFiN8 spelling is exact when used', SHARE_HOOKS.some((h) => h.includes('iNFiN8')) && ![...SHARE_HOOKS, ...SHARE_REASONS, ...SHARE_ENDINGS].some((line) => /infin8/i.test(line) && !line.includes('iNFiN8')))
  const combos = shareComboCount()
  check('excludes repeating "calculator" hook + reason', shareLinesOverlap('One puzzle. No calculator.', 'No calculator. Just your brain.'))
  check('excludes shared "minute" wording', shareLinesOverlap('Take a minute and try this.', 'One minute. No cheating.'))
  check("excludes shared \"head\" wording", shareLinesOverlap('Work this out in your head.', "Do it in your head. That's the point."))
  check('excludes shared "60 seconds" and "focus" across those reason lines', shareLinesOverlap('Sharpens your focus in 60 seconds.', 'A 60-second focus break.'))
  check("allows a hook and reason with no shared phrase", !shareLinesOverlap("Looks easy. It's not.", 'No calculator. Just your brain.'))
  let pairs = 0
  let overlapFound = 0
  for (const hook of SHARE_HOOKS) {
    const allowed = allowedShareReasons(hook)
    pairs += allowed.length
    for (const reason of allowed) {
      if (shareLinesOverlap(hook, reason)) overlapFound += 1
    }
  }
  check('no allowed hook/reason pair shares a phrase', overlapFound === 0)
  check('combination count is allowed pairs × 4 endings × 4 emoji', combos === pairs * 4 * 4, String(combos))

  const withEmoji: ShareParts = {
    hook: SHARE_HOOKS[0],
    reason: SHARE_REASONS[0],
    ending: SHARE_ENDINGS[0],
    emoji: '🧩',
  }
  const noEmoji: ShareParts = { ...withEmoji, emoji: '' }
  const post = formatSharePost(withEmoji)
  const bare = formatSharePost(noEmoji)
  check('display link is exactly puzzle.djalevy8.com', shareLinkDisplay() === SHARE_PAGE)
  check('layout with emoji', post === `${SHARE_HOOKS[0]} 🧩\n\n${SHARE_REASONS[0]}\n\n${SHARE_ENDINGS[0]}\n${SHARE_PAGE}`, JSON.stringify(post))
  check('layout without emoji has no trailing space on the hook', bare === `${SHARE_HOOKS[0]}\n\n${SHARE_REASONS[0]}\n\n${SHARE_ENDINGS[0]}\n${SHARE_PAGE}`, JSON.stringify(bare))
  check('post has one reason line, not two body lines', (post.match(/\n\n/g) || []).length === 2)
  check('link is the last line, no https:// or github.io', post.endsWith(`\n${SHARE_PAGE}`) && !post.includes('https://') && !post.includes('github.io'))

  let maxLen = 0
  let maxWeighted = 0
  let maxPost = ''
  let allOk = true
  for (const hook of SHARE_HOOKS) {
    for (const reason of SHARE_REASONS) {
      for (const ending of SHARE_ENDINGS) {
        for (const emoji of SHARE_EMOJIS) {
          if (shareLinesOverlap(hook, reason)) continue
          const variant = formatSharePost({ hook, reason, ending, emoji })
          const weighted = variant.length - SHARE_PAGE.length + 23
          if (variant.length > maxLen) {
            maxLen = variant.length
            maxPost = variant
          }
          if (weighted > maxWeighted) maxWeighted = weighted
          if (variant.length > 280 || weighted > 280 || !variant.endsWith(`\n${SHARE_PAGE}`) || variant.includes('https://')) {
            allOk = false
          }
        }
      }
    }
  }
  check('every combination is under 280 characters', allOk, `max=${maxLen} x=${maxWeighted}`)

  const store = memoryStore()
  const first = rollShareParts({ store, random: () => 0 })
  const firstKey = shareComboKey(first)
  let i = 0
  const seq = [0, 0, 0, 0, 0, 0, 0, 0, 0.99, 0, 0, 0]
  const second = rollShareParts({
    store,
    random: () => seq[Math.min(i++, seq.length - 1)] ?? 0.99,
  })
  check('does not repeat the same full combination back to back', shareComboKey(second) !== firstKey, shareComboKey(second))
  const saved = JSON.parse(Object.values(store.data)[0] || '[]') as string[]
  check('remembers the last few combinations', saved.length === 2 && saved[0] === firstKey && saved[1] === shareComboKey(second), JSON.stringify(saved))
  check('recent list is capped', SHARE_RECENT_LIMIT === 8)
}

console.log('links')
{
  const url = shareUrl('I-482913')
  check('seed link is on the live subscriber origin', url === `${SITE_URL}?seed=I-482913`, url)
  const frozen = shareUrl('001')
  check('frozen Beginner uses ?seed=001', frozen === `${SITE_URL}?seed=001`)
  const preview = shareUrl('001', 'https://alevy8-hub.github.io/infin8-puzzle/preview-share/')
  check(
    'preview origin can be passed for card testing',
    preview === 'https://alevy8-hub.github.io/infin8-puzzle/preview-share/?seed=001',
    preview,
  )
  const p = sharePayload('I-482913', 9)
  const sample: ShareParts = {
    hook: SHARE_HOOKS[0],
    reason: SHARE_REASONS[1],
    ending: SHARE_ENDINGS[0],
    emoji: '🧩',
  }
  const post = formatSharePost(sample)
  const intents = intentUrls(post, p.url, sample.hook)
  const encodedPost = encodeURIComponent(post)
  check('X intent uses the rolled post', intents.x === `https://x.com/intent/post?text=${encodedPost}`, intents.x)
  check(
    'Facebook intent stays URL-only',
    intents.facebook === `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(p.url)}`,
    intents.facebook,
  )
  check('Threads intent', intents.threads === `https://www.threads.net/intent/post?text=${encodedPost}`, intents.threads)
  check('WhatsApp intent', intents.whatsapp === `https://wa.me/?text=${encodedPost}`, intents.whatsapp)
  check(
    'Reddit intent uses the hook as title',
    intents.reddit ===
      `https://www.reddit.com/submit?url=${encodeURIComponent(p.url)}&title=${encodeURIComponent(p.text)}`,
    intents.reddit,
  )
  const xText = decodeURIComponent(new URL(intents.x).searchParams.get('text') || '')
  check(
    'decoded X text is the full rolled post',
    xText === post,
    JSON.stringify(xText),
  )
  check('decoded X text has no https:// and no github.io', !xText.includes('https://') && !xText.includes('github.io'))
  check('decoded X text is under 280 characters', xText.length <= 280, String(xText.length))
}

console.log('?seed= round-trip')
{
  const v1 = beginnerPuzzles[0]
  const opened = puzzleFromSeed(v1.id)
  check('frozen Beginner 001 opens the same puzzle', !!opened && opened.puzzle.id === v1.id && opened.puzzle.correctAnswer === v1.correctAnswer)

  const gen = generatePuzzle('intermediate', 482913)
  check('generated id is I-482913', gen.id === 'I-482913', gen.id)
  const openedGen = puzzleFromSeed(gen.id)
  check(
    'I-482913 reopens the same Intermediate puzzle',
    !!openedGen &&
      openedGen.level === 'intermediate' &&
      openedGen.puzzle.id === gen.id &&
      openedGen.puzzle.correctAnswer === gen.correctAnswer &&
      openedGen.puzzle.finalRow.raw === gen.finalRow.raw,
  )

  const adv = generatePuzzle('advanced', 700001)
  const openedAdv = puzzleFromSeed(adv.id)
  check('A-700001 reopens the same Advanced puzzle', !!openedAdv && openedAdv.puzzle.correctAnswer === adv.correctAnswer)

  const k = 0
  const roundSeed = 12345
  const inRound = roundPuzzle('intermediate', 2, roundSeed, k)
  const expectedId = `I-${puzzleSeed(roundSeed, k)}`
  check('round 2 puzzle 1 id matches puzzleSeed', inRound.id === expectedId, inRound.id)
  const reopened = puzzleFromSeed(inRound.id)
  check('round puzzle seed reopens the same board', !!reopened && reopened.puzzle.correctAnswer === inRound.correctAnswer)
  check('ordinal for round 2, index 0 is 9', puzzleOrdinal(2, 0) === 9)
  check('ordinal for round 1, last puzzle is 8', puzzleOrdinal(1, 7) === 8)
}

console.log('share image data')
{
  check('footer is the brand line, not a URL', SHARE_FOOTER_TEXT === 'Hear / See / FEEL')
  check('footer is not a web address', !/github\.io|https?:|\.com/i.test(SHARE_FOOTER_TEXT))
  const puz = generatePuzzle('beginner', 322048)
  const final = shareFinalRow(puz.finalRow)
  const last = final.tokens[final.tokens.length - 1]
  const eq = final.tokens[final.tokens.length - 2]
  check('final row ends with unknown', last?.type === 'unknown')
  check('equals sits before the question mark', eq?.type === 'op' && eq.value === '=')
  check(
    'final share row never includes a trailing answer',
    !final.tokens.some((t) => t.type === 'number' && t.value === puz.correctAnswer),
  )
  check(
    'share final row ignores choices and the answer field',
    !final.tokens.some((t) => t.type === 'number') || puz.choices.every((c) => !final.tokens.some((t) => t.type === 'number' && t.value === c)),
  )
}

if (failed) {
  console.error(`\n${failed} check(s) failed`)
  process.exit(1)
}
console.log('\nAll share checks passed')
