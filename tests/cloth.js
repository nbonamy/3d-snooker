import { chromium } from 'playwright'
import { openGame } from './game-page.js'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const browser = await chromium.launch({ args: ['--enable-gpu', '--enable-unsafe-swiftshader'] })
try {
  const errors = []
  await mkdir('.check/cloth', { recursive: true })
  const samples = {}
  for (const quality of ['high', 'medium', 'low']) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 })
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    await page.addInitScript(quality => {
      window.requestAnimationFrame = fn => { window.tick = fn }
      localStorage.setItem('snooker.options', JSON.stringify({ quality }))
    }, quality)
    await openGame(page)
    await page.waitForSelector('#shoot:enabled')
    samples[quality] = await page.evaluate(() => {
      const canvas = document.querySelector('canvas')
      const gl = canvas.getContext('webgl2')
      let time = performance.now()
      const draw = () => window.tick(time += 1000 / 60)
      draw()
      document.getElementById('camera').click()
      canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -1100 }))
      for (let i = 0; i < 16; i++) draw()
      // Green channel on a clear patch just left of the white. Differences
      // between neighbours measure fine texture independently of overall light.
      const scale = canvas.width / innerWidth
      const w = Math.round(130 * scale), h = Math.round(68 * scale)
      function patch() {
        const pixels = new Uint8Array(w * h * 4)
        gl.readPixels(Math.round(422 * scale), canvas.height - Math.round(462 * scale) - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        return pixels
      }
      const pixels = patch()
      const step = Math.round(2 * scale)
      let total = 0, dx = 0, dy = 0
      for (let y = step; y < h; y++) for (let x = step; x < w; x++) {
        const i = (x + y * w) * 4 + 1
        total += pixels[i]
        dx += (pixels[i] - pixels[i - 4 * step]) ** 2
        dy += (pixels[i] - pixels[i - 4 * step * w]) ** 2
      }
      const n = (w - step) * (h - step)
      // Fine aim moves the camera a fraction of a pixel per step. Check
      // for shimmer and for the nap returning to the same spot after aiming.
      function difference(a, b) {
        let sum = 0
        for (let i = 1; i < a.length; i += 4) sum += (a[i] - b[i]) ** 2
        return Math.sqrt(sum / (w * h))
      }
      let prev = pixels, movement = 0
      for (const key of ['ArrowRight', 'ArrowLeft']) for (let i = 0; i < 8; i++) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey: true }))
        draw()
        const next = patch()
        movement = Math.max(movement, difference(prev, next))
        prev = next
      }
      for (let i = 0; i < 16; i++) draw()
      return { green: total / n, contrast: Math.sqrt((dx + dy) / (2 * n)), movement, drift: difference(pixels, patch()) }
    })
    await page.screenshot({ path: '.check/cloth/' + quality + '.png', clip: { x: 295, y: 435, width: 430, height: 240 } })
    await page.close()
  }
  console.log(samples)
  assert.deepEqual(errors, [])
  for (const { green, contrast, movement, drift } of Object.values(samples)) {
    assert.ok(green > 90 && green < 200, 'Cloth exposure changed')
    assert.ok(contrast > 3 && contrast < 8, 'Wool must read as a subtle texture')
    assert.ok(movement < 3, 'Cloth flickers during fine aiming')
    assert.ok(drift < 1, 'Cloth shifted after returning to the same angle')
  }
} finally {
  await browser.close()
}
