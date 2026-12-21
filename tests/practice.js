import { chromium } from 'playwright'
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
  await page.goto(process.env.SITE ?? 'http://127.0.0.1:4298/')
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
  for (const id of ['long', 'blue', 'line', 'tee', 'colours', 'stop']) {
    await click('drill-' + id)
    await render()
    if (id === 'tee') await capture('t-challenge')
    if (id !== 'stop') await click('choose')
  }
  await capture('stop-shot')
  await shoot(5, 0)
  assert.equal(await text('progress'), '0 / 5')
  assert.match(await text('toast'), /Try again/)
  for (const [index, [power, draw]] of [[46, 8], [42, 17], [49, 12], [53, 12], [58, 12]].entries()) {
    await shoot(power, draw)
    assert.equal(await text('progress'), (index + 1) + ' / 5', await text('toast'))
  }
  assert.equal(await page.isVisible('#result'), true)
  assert.match(await text('summary'), /6 shots.*5/)
  await click('again')
  assert.equal(await text('progress'), '0 / 5')
  assert.equal(await text('best'), 'Best 5')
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
  assert.match(await text('drill-stop'), /Best streak · 5/)
  await capture('drills-phone')
  await click('drill-line')
  await render()
  await click('choose')
  await click('returnFrame')
  assert.ok(await page.isVisible('#score'))
  assert.deepEqual(errors, [])
  console.log('Six layouts, retry, five stop shots, replay, personal best, frame resume and mobile passed')
} finally {
  await browser.close()
}
