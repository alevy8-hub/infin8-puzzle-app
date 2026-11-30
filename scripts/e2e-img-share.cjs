// E2E: captioned share image (hook + "Play free at puzzle.djalevy8.com"). Usage: node scripts/e2e-img-share.cjs <url> <outDir>
const { chromium } = require('/usr/local/lib/pnpm/5/.pnpm/playwright-core@1.59.1/node_modules/playwright-core')
const fs = require('fs')
const [url, out] = process.argv.slice(2)
let fails = 0
const check = (n, ok, d = '') => { if (!ok) fails++; console.log(`${ok ? '✓' : '✗'} ${n}${d ? ' — ' + d : ''}`) }
const grab = async (page, file) => {
  const img = page.locator('img.in8-share-art')
  await img.waitFor()
  const b64 = await img.evaluate(async (el) => {
    const r = await fetch(el.src); const b = await r.blob()
    return await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(b) })
  })
  fs.writeFileSync(file, Buffer.from(b64, 'base64'))
}
;(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
  const mk = () => browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  // free visitor, Beginner 1
  let ctx = await mk(); let page = await ctx.newPage()
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Share', exact: true }).first().click()
  await page.locator('img.in8-share-art').waitFor(); await page.waitForTimeout(400)
  await page.screenshot({ path: `${out}/01-share-sheet-free.png` })
  await grab(page, `${out}/sample-1-beginner.png`)
  const panel = await page.locator('.in8-share-panel').innerText()
  check('no Facebook link-card button', (await page.locator('a.in8-share-fb').count()) === 0 && !/Share to Facebook/i.test(panel))
  check('no github.io / djalevy8.com/free', !/github\.io|djalevy8\.com\/free/.test(panel))
  const hook = panel.split('\n').find((l) => l.trim() && !/^share$|×/i.test(l.trim()))
  console.log('panel text first line:', hook)
  await ctx.close()
  // subscriber: Intermediate and Advanced
  ctx = await mk(); page = await ctx.newPage()
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.evaluate(() => localStorage.setItem('infin8-puzzle-subscriber-v1', '1'))
  await page.reload({ waitUntil: 'networkidle' })
  let n = 2
  for (const lvl of ['Intermediate', 'Advanced']) {
    await page.locator('.in8-level-tab', { hasText: lvl }).click()
    await page.waitForTimeout(300)
    await page.getByRole('button', { name: 'Share', exact: true }).first().click()
    await page.locator('img.in8-share-art').waitFor(); await page.waitForTimeout(400)
    await page.screenshot({ path: `${out}/0${n}-share-sheet-${lvl.toLowerCase()}.png` })
    await grab(page, `${out}/sample-${n}-${lvl.toLowerCase()}.png`)
    await page.locator('.in8-share-close').click()
    n++
  }
  for (const f of fs.readdirSync(out).filter((f) => f.startsWith('sample-'))) {
    const buf = fs.readFileSync(`${out}/${f}`)
    check(`${f} is a 1080x1350 PNG`, buf.readUInt32BE(16) === 1080 && buf.readUInt32BE(20) === 1350)
  }
  await browser.close()
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0)
})()
