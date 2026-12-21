import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const browser = await chromium.launch({ args: ['--enable-gpu', '--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, hasTouch: true })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.addInitScript(basic => {
    if (basic) {
      const get = WebGL2RenderingContext.prototype.getExtension
      WebGL2RenderingContext.prototype.getExtension = function (name) {
        return name === 'EXT_color_buffer_float' ? null : get.call(this, name)
      }
    }
    window.requestAnimationFrame = fn => { window.tick = fn }
  }, !!process.env.BASIC)
  await mkdir('.check', { recursive: true })
  await page.goto(process.env.SITE ?? 'http://127.0.0.1:4298/')
  await page.waitForSelector('#shoot:enabled')
  const click = id => page.locator('#' + id).click({ force: true })
  const tap = selector => page.locator(selector).tap({ force: true })
  const capture = name => page.screenshot({ path: '.check/menu-' + name + '.png' })
  const render = () => page.evaluate(() => window.tick(performance.now()))
  await render()
  await page.keyboard.press('Escape')
  assert.equal(await page.isVisible('#controls'), false)
  await capture('home')
  await click('menuControls')
  assert.ok(await page.isVisible('#controls dl'))
  await capture('controls')
  await page.keyboard.press('Escape')
  assert.ok(await page.isVisible('#menuHome'))
  await click('menuOptions')
  await capture('options')
  await page.keyboard.press('ArrowLeft')
  assert.ok(await page.isChecked('[value=easy]'))
  await click('doneOptions')
  await click('practice')
  await click('drill-blue')
  await render()
  // Cut the blue slightly to separate the two paths on a clear table.
  await page.evaluate(() => {
    for (let i = 0; i < 45; i++) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }))
  })
  const brightness = {}
  for (const level of ['easy', 'club', 'hard', 'pro']) {
    await click('menu')
    await click('menuOptions')
    await tap('[value=' + level + ']')
    await click('doneOptions')
    brightness[level] = await page.evaluate(() => {
      window.tick(performance.now())
      const canvas = document.querySelector('canvas')
      const gl = canvas.getContext('webgl2')
      const w = Math.round(canvas.width * 0.72), h = Math.round(canvas.height * 0.55)
      const pixels = new Uint8Array(w * h * 4)
      gl.readPixels(Math.round((canvas.width-w)/2), Math.round((canvas.height-h)/2), w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      let count = 0
      for (let i = 0; i < pixels.length; i += 4) if (pixels[i] > 115) count++
      return count
    })
    await capture(level)
  }
  console.log('Overhead bright pixels', brightness)
  assert.ok(brightness.easy > brightness.club && brightness.club > brightness.hard && brightness.hard > brightness.pro)
  await page.setViewportSize({ width: 390, height: 844 })
  await render()
  await tap('#menu')
  await tap('#menuOptions')
  await tap('[value=blue]')
  await render()
  await capture('phone')
  await tap('#doneOptions')
  await page.reload()
  await page.waitForSelector('#shoot:enabled')
  await render()
  await tap('#camera')
  await render()
  await capture('cue-pro-blue')
  await tap('#camera')
  const rgb = await page.evaluate(() => {
    window.tick(performance.now())
    const canvas = document.querySelector('canvas')
    const gl = canvas.getContext('webgl2')
    const rgb = new Uint8Array(4)
    gl.readPixels(Math.floor(canvas.width * 0.64), Math.floor(canvas.height * 0.57), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, rgb)
    return [...rgb]
  })
  assert.ok(rgb[2] > rgb[1] && rgb[1] > rgb[0], 'blue cloth after reload')
  await capture('overhead-blue')
  await tap('#menu')
  assert.equal(await page.innerText('#currentOptions'), 'Pro · Blue')
  await tap('#menuOptions')
  await page.setViewportSize({ width: 844, height: 390 })
  await render()
  await capture('landscape')
  const fits = () => page.locator('#settings').evaluate(el =>
    el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth)
  assert.ok(await fits(), 'Options clipped in landscape')
  await tap('[value=wine]')
  await tap('[value=easy]')
  await tap('#backToGameMenu')
  await capture('landscape-home')
  assert.ok(await fits(), 'Game menu clipped in landscape')
  await tap('#menuControls')
  await capture('landscape-controls')
  assert.ok(await fits(), 'Controls clipped in landscape')
  assert.ok(await page.isVisible('#controls'))
  assert.deepEqual(errors, [])
  console.log('Controls, options, aim guides, keyboard, touch and saved cloth passed')
} finally {
  await browser.close()
}
