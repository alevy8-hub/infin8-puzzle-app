// Go-live extras. Usage:
//   node scripts/e2e-golive.cjs shareimg <url> <outPng>   (free visitor, Beginner 1, Share sheet image)
//   node scripts/e2e-golive.cjs restore <url> <outDir>    (older backup code must not move progress backwards)
//   node scripts/e2e-golive.cjs banner <url> <outDir>     (Backup restored banner: ✕ dismiss, 24h auto-hide, Undo in panel)
const { chromium } = require('/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core')
const fs = require('fs')
const [mode, url, out] = process.argv.slice(2)
let fails = 0
const check = (n, ok, d = '') => { if (!ok) fails++; console.log(`${ok ? '✓' : '✗'} ${n}${d ? ' — ' + d : ''}`) }
const lvl = (rc, num, idx) => ({ roundsCleared: rc, bestScore: rc ? 6 : null, round: num ? { number: num, seed: 4242, index: idx, misses: 0, firstTry: idx, missedCurrent: false, points: 0 } : null, lastRound: null })
;(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  const page = await ctx.newPage()
  if (mode === 'shareimg') {
    // stub the phone share sheet so Share… / Share image… show and we can capture what they send
    await page.addInitScript(() => {
      window.__shares = []
      navigator.share = async (d) => { const files = []; for (const f of d.files || []) files.push({ name: f.name, type: f.type, b64: await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(f) }) }); window.__shares.push({ title: d.title, text: d.text, url: d.url, files }) }
      navigator.canShare = () => true
      try { navigator.clipboard.writeText = async () => {} } catch {}
    })
    await page.goto(url, { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'Share', exact: true }).first().click()
    const img = page.locator('img.in8-share-art'); await img.waitFor(); await page.waitForTimeout(500)
    const b64 = await img.evaluate(async (el) => { const b = await (await fetch(el.src)).blob(); return await new Promise((r) => { const f = new FileReader(); f.onload = () => r(String(f.result).split(',')[1]); f.readAsDataURL(b) }) })
    fs.writeFileSync(out, Buffer.from(b64, 'base64'))
    const panel = await page.locator('.in8-share-panel').innerText()
    console.log('buttons:', (await page.locator('.in8-share-actions button').allInnerTexts()).join(' | '))
    console.log('link shown:', (await page.locator('.in8-share-preview-link').innerText().catch(() => '?')))
    await page.screenshot({ path: out.replace(/\.png$/, '-sheet.png') })
    for (const name of ['Share image…', 'Share…']) {
      const btn = page.getByRole('button', { name, exact: true })
      if (!(await btn.count())) { check(`${name} button present`, false); continue }
      await btn.click(); await page.waitForTimeout(700)
      const sh = (await page.evaluate(() => window.__shares)).pop()
      if (!sh) { check(`${name} sent something`, false); continue }
      const tag = name === 'Share…' ? 'share' : 'shareimage'
      if (sh.files[0]) fs.writeFileSync(out.replace(/\.png$/, `-${tag}.png`), Buffer.from(sh.files[0].b64, 'base64'))
      console.log(`${name}: files=${sh.files.length} text=${JSON.stringify(sh.text || '')} url=${sh.url || ''}`)
      if (!(await page.locator('.in8-share-panel').count())) { await page.getByRole('button', { name: 'Share', exact: true }).first().click(); await page.locator('img.in8-share-art').waitFor(); await page.waitForTimeout(400) }
    }
    check('no Facebook link-card button', !/Share to Facebook/i.test(panel) && (await page.locator('a.in8-share-fb').count()) === 0)
  } else if (mode === 'banner') {
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(url).origin })
    const seen = JSON.stringify({ 'above-the-silence': { at: '2026-11-29T00:00:00Z', seen: true }, breaking: { at: '2026-11-29T00:00:00Z', seen: true } })
    const setPts = (n) => page.evaluate(([n, seen]) => { localStorage.setItem('infin8-puzzle-subscriber-v1', '1'); localStorage.setItem('infin8-puzzle-unlocks-v1', seen)
      localStorage.setItem('infin8-puzzle-points-v1', JSON.stringify({ total: n, byLevel: { beginner: n, intermediate: 0, advanced: 0 }, streak: 1, lastSolveDay: '2026-11-30' })) }, [n, seen])
    const total = () => page.evaluate(() => JSON.parse(localStorage.getItem('infin8-puzzle-points-v1')).total)
    const banner = page.locator('.in8-undo-banner')
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    await page.evaluate(() => localStorage.clear())
    await setPts(500)
    await page.reload({ waitUntil: 'networkidle' })
    check('no banner before any restore', (await banner.count()) === 0)
    await page.locator('.in8-backup-btn').first().click()
    await page.getByRole('button', { name: 'Copy backup code' }).click(); await page.waitForTimeout(400)
    const code = await page.evaluate(() => navigator.clipboard.readText())
    await setPts(120)
    await page.reload({ waitUntil: 'networkidle' })
    await page.locator('.in8-backup-btn').first().click()
    await page.locator('#in8-backup-paste').fill(code); await page.waitForTimeout(300)
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle' }), page.getByRole('button', { name: 'Restore this backup' }).click()])
    check('restore applied (500 pts)', (await total()) === 500)
    check('banner shows after restore', await banner.first().isVisible())
    const dismiss = page.getByRole('button', { name: 'Dismiss' })
    check('✕ Dismiss button present', (await dismiss.count()) >= 1 && (await dismiss.first().innerText()).includes('✕'))
    await page.screenshot({ path: `${out}/banner-with-dismiss.png` })
    const undoBefore = await page.evaluate(() => localStorage.getItem('infin8-puzzle-restore-undo-v1'))
    await dismiss.first().click(); await page.waitForTimeout(200)
    check('✕ hides the banner', (await banner.count()) === 0)
    await page.reload({ waitUntil: 'networkidle' })
    check('stays hidden after reload', (await banner.count()) === 0)
    check('dismiss kept undo data and points', (await page.evaluate(() => localStorage.getItem('infin8-puzzle-restore-undo-v1'))) === undoBefore && (await total()) === 500)
    await page.screenshot({ path: `${out}/banner-dismissed.png` })
    // restore older than 24h: rewrite only `at`, clear the dismiss flag
    await page.evaluate(() => { const r = JSON.parse(localStorage.getItem('infin8-puzzle-restore-undo-v1')); r.at = new Date(Date.now() - 25 * 3600e3).toISOString()
      localStorage.setItem('infin8-puzzle-restore-undo-v1', JSON.stringify(r)); localStorage.removeItem('infin8-puzzle-restore-banner-dismissed-v1') })
    await page.reload({ waitUntil: 'networkidle' })
    check('restore older than 24h shows no banner', (await banner.count()) === 0)
    await page.locator('.in8-backup-btn').first().click()
    const undoBtn = page.getByRole('button', { name: 'Undo restore' })
    check('Undo restore is in the Backup panel', (await undoBtn.count()) === 1)
    await page.screenshot({ path: `${out}/backup-panel-undo.png` })
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle' }), undoBtn.click()])
    check('Undo restore puts 120 pts back', (await total()) === 120, String(await total()))
    check('undo record cleared', (await page.evaluate(() => localStorage.getItem('infin8-puzzle-restore-undo-v1'))) === null)
  } else {
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(url).origin })
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    // older save: Beginner 1 round cleared, 120 pts
    await page.evaluate((p) => { localStorage.clear(); localStorage.setItem('infin8-puzzle-subscriber-v1', '1')
      localStorage.setItem('infin8-puzzle-points-v1', JSON.stringify({ total: 120, byLevel: { beginner: 120, intermediate: 0, advanced: 0 }, streak: 1, lastSolveDay: '2026-11-29' }))
      localStorage.setItem('infin8-puzzle-progress-v2', JSON.stringify(p)) }, { beginner: lvl(1, 2, 0), intermediate: lvl(0, 0, 0), advanced: lvl(0, 0, 0) })
    await page.reload({ waitUntil: 'networkidle' })
    await page.locator('.in8-backup-btn').first().click()
    await page.getByRole('button', { name: 'Copy backup code' }).click(); await page.waitForTimeout(400)
    const code = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '') || (await page.locator('.in8-backup-manual').inputValue().catch(() => ''))
    check('got an older backup code', code.length > 20)
    // device moves on: Beginner 4 rounds cleared, Intermediate round 1 at 5/8, 400 pts
    await page.evaluate((p) => { localStorage.setItem('infin8-puzzle-points-v1', JSON.stringify({ total: 400, byLevel: { beginner: 300, intermediate: 100, advanced: 0 }, streak: 3, lastSolveDay: '2026-11-30' }))
      localStorage.setItem('infin8-puzzle-unlocks-v1', JSON.stringify({ 'above-the-silence': { at: '2026-11-29T00:00:00Z', seen: true } }))
      localStorage.setItem('infin8-puzzle-progress-v2', JSON.stringify(p)) }, { beginner: lvl(4, 5, 2), intermediate: lvl(0, 1, 5), advanced: lvl(0, 0, 0) })
    await page.reload({ waitUntil: 'networkidle' })
    await page.locator('.in8-backup-btn').first().click()
    await page.locator('#in8-backup-paste').fill(code); await page.waitForTimeout(300)
    await page.screenshot({ path: `${out}/restore-older-code.png` })
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle' }), page.getByRole('button', { name: 'Restore this backup' }).click()])
    const s = await page.evaluate(() => ({ p: JSON.parse(localStorage.getItem('infin8-puzzle-progress-v2')), pts: JSON.parse(localStorage.getItem('infin8-puzzle-points-v1')) }))
    check('Beginner stays at 4 rounds cleared, round 5 puzzle 3', s.p.beginner.roundsCleared === 4 && s.p.beginner.round.number === 5 && s.p.beginner.round.index === 2, JSON.stringify(s.p.beginner.round))
    check('Intermediate stays at 5/8', s.p.intermediate.round && s.p.intermediate.round.index === 5)
    check('points keep the higher 400', s.pts.total === 400, String(s.pts.total))
    await page.screenshot({ path: `${out}/restore-after.png` })
  }
  await browser.close()
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
