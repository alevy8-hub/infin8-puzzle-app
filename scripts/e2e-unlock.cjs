// E2E for the one-page free + subscriber unlock. Usage: node scripts/e2e-unlock.cjs <url> <outDir> <testPassword>
const { chromium } = require('/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core')
const [url, out, pw] = process.argv.slice(2)
const ANS = [23, 27, 7, 9, 28, 5, 12, 34]
let fails = 0
const check = (name, ok, d = '') => { if (!ok) fails++; console.log(`${ok ? '✓' : '✗'} ${name}${d ? ' — ' + d : ''}`) }
const ptsText = async (page) => (await page.locator('.in8-points-total').first().textContent()).trim()
const keys = (page) => page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])))

;(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
  const mk = () => browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })

  // A: brand-new visitor
  let ctx = await mk(); let page = await ctx.newPage()
  await page.goto(url, { waitUntil: 'networkidle' })
  const label = await page.locator('.in8-progress-indicator').textContent()
  check('free view by default', /FREE/.test(label), label)
  check('no level tabs in free view', (await page.locator('.in8-level-tabs').count()) === 0)
  check('unlock button visible', await page.getByRole('button', { name: /Subscriber\? Unlock/ }).isVisible())
  await page.screenshot({ path: `${out}/01-free-view.png` })

  for (let i = 0; i < 8; i++) {
    await page.locator('#in8-custom-answer').fill(String(ANS[i]))
    await page.getByRole('button', { name: 'Check', exact: true }).click()
    await page.getByRole('button', { name: i === 7 ? 'Finish round' : 'Next puzzle' }).click()
  }
  await page.waitForTimeout(400)
  const songKicker = await page.locator('.in8-song-kicker').textContent().catch(() => '')
  check('Above The Silence unlock card after the free 8', /finished the free 8/i.test(songKicker), songKicker)
  await page.screenshot({ path: `${out}/02-free-8-done-song.png` })
  await page.getByRole('button', { name: /close|done|×/i }).first().click().catch(() => {})
  await page.keyboard.press('Escape').catch(() => {})
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${out}/03-free-end-card.png`, fullPage: true })
  const before = await keys(page)
  const freePts = JSON.parse(before['infin8-puzzle-free-points-v1']).total
  check('free play wrote only free keys (+ shared song unlocks)', !('infin8-puzzle-points-v1' in before) && !('infin8-puzzle-progress-v2' in before), Object.keys(before).join(','))
  check('Above The Silence saved', /above/i.test(before['infin8-puzzle-unlocks-v1'] || ''), before['infin8-puzzle-unlocks-v1'])
  console.log('free points earned:', freePts)

  // back to the puzzle screen for the unlock prompt shots
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /Subscriber\? Unlock/ }).first().click()
  await page.locator('#in8-unlock-pw').waitFor()
  await page.locator('.in8-unlock').scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${out}/04-unlock-prompt.png` })
  await page.locator('#in8-unlock-pw').fill('wrong-password-123')
  await page.getByRole('button', { name: 'Unlock', exact: true }).click()
  await page.locator('.in8-unlock-msg--error').waitFor()
  check('wrong password message', (await page.locator('.in8-unlock-msg--error').textContent()).includes("didn't work"))
  check('still free after wrong password', !(await keys(page))['infin8-puzzle-subscriber-v1'])
  await page.screenshot({ path: `${out}/05-wrong-password.png` })
  await page.locator('#in8-unlock-pw').fill(pw)
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle' }), page.getByRole('button', { name: 'Unlock', exact: true }).click()])
  const label2 = await page.locator('.in8-progress-indicator').textContent()
  check('subscriber view after unlock', /ROUND/.test(label2) && !/FREE/.test(label2), label2)
  check('3 level tabs, none locked', (await page.locator('.in8-level-tab').count()) === 3 && (await page.locator('.in8-level-tab--locked').count()) === 0)
  check('no unlock button when unlocked', (await page.locator('.in8-unlock-open').count()) === 0)
  const p1 = await ptsText(page)
  check('free points carried over', p1 === `${freePts} pts`, p1)
  await page.screenshot({ path: `${out}/06-unlocked-view.png` })
  await page.reload({ waitUntil: 'networkidle' })
  const p2 = await ptsText(page)
  check('no double count after reload', p2 === `${freePts} pts`, p2)
  const after = await keys(page)
  check('import ledger recorded', JSON.parse(after['infin8-puzzle-free-import-v1']).pointsTotal === freePts, after['infin8-puzzle-free-import-v1'])
  check('unlock remembered on device', after['infin8-puzzle-subscriber-v1'] === '1')
  await page.getByRole('tab', { name: 'Advanced' }).click()
  check('Advanced playable', /ADVANCED/.test(await page.locator('.in8-progress-indicator').textContent()))
  await page.goto(url + '?x=home', { waitUntil: 'networkidle' })
  await page.locator('.in8-back, .in8-link-btn').count()
  await ctx.close()

  // B: existing subscriber (like DJ, 325 pts on the old password-page app) — no password needed
  ctx = await mk(); page = await ctx.newPage()
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem('infin8-puzzle-points-v1', JSON.stringify({ total: 325, byLevel: { beginner: 205, intermediate: 80, advanced: 40 }, streak: 2, lastSolveDay: '2026-11-29' }))
    localStorage.setItem('infin8-puzzle-unlocks-v1', JSON.stringify({ 'above-the-silence': { at: '2026-11-28T00:00:00Z', seen: true } }))
  })
  await page.reload({ waitUntil: 'networkidle' })
  check('existing subscriber auto-unlocked', /ROUND/.test(await page.locator('.in8-progress-indicator').textContent()))
  check('existing 325 pts intact', (await ptsText(page)) === '325 pts', await ptsText(page))
  await page.screenshot({ path: `${out}/07-existing-subscriber-325.png` })
  await ctx.close()

  // C: subscriber with 325 + 40 free pts unlocks → 365 once
  ctx = await mk(); page = await ctx.newPage()
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem('infin8-puzzle-free-points-v1', JSON.stringify({ total: 40, byLevel: { beginner: 40, intermediate: 0, advanced: 0 }, streak: 1, lastSolveDay: '2026-11-30' }))
  })
  await page.reload({ waitUntil: 'networkidle' })
  check('free-only visitor stays free', /FREE/.test(await page.locator('.in8-progress-indicator').textContent()))
  await page.evaluate(() => localStorage.setItem('infin8-puzzle-points-v1', JSON.stringify({ total: 325, byLevel: { beginner: 205, intermediate: 80, advanced: 40 }, streak: 2, lastSolveDay: '2026-11-29' })))
  await page.reload({ waitUntil: 'networkidle' })
  const c1 = await ptsText(page)
  await page.reload({ waitUntil: 'networkidle' })
  const c2 = await ptsText(page)
  check('325 sub + 40 free = 365, once', c1 === '365 pts' && c2 === '365 pts', `${c1} / ${c2}`)
  await ctx.close()

  await browser.close()
  console.log(fails ? `${fails} FAILED` : 'ALL E2E CHECKS PASSED')
  process.exit(fails ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
