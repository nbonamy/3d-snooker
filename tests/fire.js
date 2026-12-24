import { chromium } from 'playwright'
import { openGame } from './game-page.js'
import assert from 'node:assert/strict'

// Sample the actual drawing buffer, including the area behind the modal.
// Advancing only the frame clock leaves the camera and cue untouched.
const browser = await chromium.launch({ args: ['--enable-gpu', '--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 720, height: 450 } })
  await page.addInitScript(() => {
    window.requestAnimationFrame = (fn) => { window.tick = fn }
  })
  await openGame(page)
  await page.waitForSelector('#shoot:enabled')
  for (const reducedMotion of ['no-preference', 'reduce']) {
    await page.emulateMedia({ reducedMotion })
    const changes = await page.evaluate((start) => {
      const canvas = document.querySelector('canvas')
      let t = start
      function sample() {
        for (let i = 0; i < 10; i++) window.tick(t += 1000 / 60)
        const gl = canvas.getContext('webgl2')
        const scale = canvas.width / innerWidth
        const w = Math.floor(72 * scale), h = Math.floor(25 * scale)
        const data = new Uint8Array(w * h * 4)
        gl.readPixels((canvas.width - w) / 2, 349 * scale, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
        return data
      }
      function motion() {
        const a = sample(), b = sample()
        let count = 0
        for (let i = 0; i < a.length; i += 4)
          if (Math.abs(a[i + 1] - b[i + 1]) > 25) count++
        return count / (a.length / 4)
      }
      const idle = motion()
      const dialog = document.querySelector('dialog')
      dialog.showModal()
      const menu = motion()
      dialog.close()
      return { idle, menu }
    }, reducedMotion === 'reduce' ? 2000 : 1000)
    console.log(reducedMotion, changes)
    assert.ok(changes.idle > 0.03 && changes.menu > 0.03)
  }
} finally {
  await browser.close()
}
