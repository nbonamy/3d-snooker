import { chromium } from 'playwright'
import { openGame } from './game-page.js'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const url = process.env.SITE ?? 'http://127.0.0.1:4298/'
const browser = await chromium.launch({ args: ['--enable-gpu', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
const errors = []
if (process.env.BASIC)
  await page.addInitScript(() => {
    const get = WebGL2RenderingContext.prototype.getExtension
    WebGL2RenderingContext.prototype.getExtension = function (name) {
      return name === 'EXT_color_buffer_float' ? null : get.call(this, name)
    }
  })
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
page.on('response', (r) => {
  if (r.status() >= 400) errors.push(r.url())
})
await mkdir('.check', { recursive: true })
const shot = async (label) => page.screenshot({ path: '.check/' + label + '.jpg', quality: 96 })
try {
  await openGame(page, url)
  await page.waitForSelector('#shoot:enabled')
  await page.evaluate(() => document.fonts.ready)
  await page.waitForSelector('canvas[data-renderer]')
  const mode = await page.getAttribute('canvas', 'data-renderer')
  if (process.env.BASIC) assert.equal(mode, 'basic')
  console.log('Renderer', mode)
  await page.waitForTimeout(500)
  await shot('table')
  await page.click('#camera')
  await page.waitForTimeout(1500)
  await shot('cue')
  // A higher sight line should reveal more cloth above the pack. Include
  // horizontal hand drift to check the scoring aim survives a height change.
  const cueDrag = async (from, to, label) => {
    await page.mouse.move(640, from)
    await page.mouse.down()
    await page.mouse.move(663, to, { steps: 12 })
    await page.mouse.up()
    await page.waitForTimeout(400)
    const image = await shot(label)
    return page.evaluate(async data => {
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))]))
      const ctx = document.createElement('canvas').getContext('2d')
      ctx.drawImage(bitmap, 0, 0, 160, 100)
      const pixels = ctx.getImageData(40, 0, 80, 50).data
      let cloth = 0
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 1] > pixels[i] + 30 && pixels[i + 1] > pixels[i + 2] + 15) cloth++
      }
      return cloth / 4000
    }, image.toString('base64'))
  }
  const high = await cueDrag(570, 160, 'cue-high')
  const low = await cueDrag(160, 730, 'cue-low')
  assert.ok(high > low + 0.2, 'Cue height did not change the view')
  await page.keyboard.press('0')
  await page.keyboard.press('c')
  await page.waitForTimeout(1500)
  await shot('overhead')
  await page.keyboard.press('c')
  await page.click('#tip', { position: { x: 27, y: 39 } })
  assert.equal(await page.textContent('#resetTip'), 'Draw')
  await page.keyboard.press('r')
  assert.equal(await page.textContent('#resetTip'), 'Centre')
  await page.click('#sound')
  await page.click('#sound')
  // Keep the original scoring aim while orbiting and panning.
  await page.keyboard.down('Meta')
  await page.mouse.move(640, 410)
  await page.mouse.down()
  await page.mouse.move(390, 520, { steps: 10 })
  await page.mouse.up()
  await page.keyboard.down('Shift')
  await page.mouse.down()
  await page.mouse.move(510, 480, { steps: 6 })
  await page.mouse.up()
  await page.keyboard.up('Shift')
  await page.keyboard.up('Meta')
  await page.mouse.wheel(0, -250)
  await page.waitForTimeout(300)
  await shot('free-camera')
  await page.keyboard.press('0')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowRight')
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowUp')
  assert.equal(await page.textContent('#percent'), '70%')
  await page.click('#shoot')
  await page.waitForSelector('#shoot:disabled')
  await page.keyboard.press('Backquote')
  const fps = await page.evaluate(
    () =>
      new Promise((resolve) => {
        let frames = 0,
          start
        function count(t) {
          start ??= t
          if (t - start < 1550) {
            frames++
            requestAnimationFrame(count)
          } else resolve(Math.round((frames * 1000) / (t - start)))
        }
        requestAnimationFrame(count)
      }),
  )
  console.log('Break at 1280 × 800, frames/s', fps)
  const counter = page.locator('[data-engine-fps]')
  assert.match(await counter.innerText({ timeout: 2000 }), /^[1-9]\d* FPS$/)
  await page.keyboard.press('Backquote')
  assert.equal(await counter.count(), 0)
  await shot('impact')
  await page.waitForSelector('#shoot:enabled', { timeout: 90000 })
  await shot('scored')
  console.log('After break', await page.innerText('#board'))
  assert.equal(await page.textContent('#s1'), '1')
  assert.equal(await page.textContent('#target'), 'Colour')
  await page.keyboard.press('Escape')
  const back = page.getByRole('link', { name: 'Back to game selection', exact: true })
  assert.ok(await back.isVisible())
  await page.keyboard.press('Tab')
  assert.ok(await back.evaluate(link => link === document.activeElement))
  const game = new URL(page.url())
  const selector = game.pathname === '/' ? 'http://127.0.0.1:8787/' : new URL('/', game).href
  assert.equal(new URL(await back.getAttribute('href'), game).href, selector)
  assert.equal(await back.getAttribute('target'), null)
  await page.click('#restart')
  assert.equal(await page.textContent('#s1'), '0')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(2400)
  await shot('phone')
  await page.setViewportSize({ width: 844, height: 390 })
  await page.waitForTimeout(500)
  await shot('landscape')
  assert.deepEqual(errors, [])
  console.log('Passed', url)
} finally {
  if (errors.length) console.error(errors)
  await browser.close()
}
