import { chromium } from 'playwright'
import { openGame } from './game-page.js'
import { mixedShots } from './mixed-shots.js'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

// Drive the public controls. Advance the clock between shots instead of waiting
// for rolling and side spin to decay in real time.
const browser = await chromium.launch({ args: ['--enable-gpu', '--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    window.requestAnimationFrame = (fn) => { window.tick = fn }
  })
  await mkdir('.check', { recursive: true })
  await openGame(page)
  await page.waitForSelector('#shoot:enabled')
  const click = (id) => page.locator('#' + id).click({ force: true })
  const text = (id) => page.innerText('#' + id)
  const render = () => page.evaluate(() => window.tick(performance.now()))
  const capture = (name) => page.screenshot({ path: '.check/' + name + '.jpg', quality: 94 })
  const shoot = async (power, draw) => {
    await page.locator('#power').fill(String(power))
    await page.locator('#tip').click({ force: true, position: { x: 27, y: 27 + draw } })
    await render()
    await click('shoot')
    await page.evaluate(() => {
      let time = performance.now()
      for (let i = 0; i < 80 && document.querySelector('#shoot').disabled; i++) {
        window.tick(time += 450)
        if (document.querySelector('dialog[open]')) break
      }
    })
  }
  await render()
  await page.locator('#power').fill('56')
  await click('practice')
  await capture('drill-picker')
  assert.equal(await page.locator('#choices button').count(), 6)
  assert.match(await text('drill-centre'), /Up to 15 points/)
  for (const id of ['centre', 'blue', 'line', 'tee', 'colours', 'mix']) {
    await click('drill-' + id)
    await render()
    if (id === 'tee') await capture('t-challenge')
    if (id === 'centre') {
      await capture('centre-line')
      assert.equal(await text('progress'), '0 / 15')
      await shoot(32, 0)
      assert.equal(await text('progress'), '1 / 15', await text('toast'))
      assert.equal(await text('target'), 'Red')
    }
    if (id !== 'mix') await click('choose')
  }
  await capture('red-mix')
  await shoot(5, 0)
  assert.equal(await text('progress'), '0 / 10')
  assert.match(await text('toast'), /Try again/)
  for (const [index, [power, draw]] of mixedShots.entries()) {
    assert.equal(await text('drillName'), index % 2 ? 'Stop shot' : 'Long red')
    if (index % 2 === 0) {
      // Long reds start facing straight up the table. Aim 0.398 rad to either side.
      await page.evaluate((key) => {
        for (let i = 0; i < 398; i++) window.dispatchEvent(new KeyboardEvent('keydown', { key }))
      }, index % 4 ? 'ArrowLeft' : 'ArrowRight')
    } else if (index === 1) await capture('stop-shot')
    await shoot(power, draw)
    assert.equal(await text('progress'), (index + 1) + ' / 10', await text('toast'))
  }
  assert.equal(await page.isVisible('#result'), true)
  assert.match(await text('summary'), /11 shots.*10/)
  const drill = { mode: 'drill', multiplayer: false }
  const plays = () => page.evaluate(() => window.plays.flatMap(p => p.calls))
  assert.deepEqual((await plays()).filter(c => typeof c === 'object'), Array(6).fill(drill))
  assert.deepEqual((await plays()).slice(-2), [drill, 'finish'])
  await click('again')
  assert.deepEqual((await plays()).at(-1), drill)
  assert.equal(await text('progress'), '0 / 10')
  assert.equal(await text('best'), 'Best 10')
  await click('menu')
  await click('restart')
  await render()
  assert.equal(await text('percent'), '56%')
  assert.ok(await page.isVisible('#score'))
  await page.reload()
  await page.waitForSelector('#shoot:enabled')
  await page.setViewportSize({ width: 390, height: 844 })
  await render()
  await click('menu')
  await click('menuPractice')
  assert.match(await text('drill-mix'), /Best streak · 10/)
  await capture('drills-phone')
  await click('drill-centre')
  await render()
  await click('choose')
  await click('returnFrame')
  assert.ok(await page.isVisible('#score'))
  assert.deepEqual(errors, [])
  console.log('Six layouts, reds-only scoring, retry, ten mixed shots, replay, personal best, frame resume and mobile passed')
} finally {
  await browser.close()
}
