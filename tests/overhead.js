import { chromium } from 'playwright'
import assert from 'node:assert/strict'

// Sample the same physical strips across a full cycle of HDR camera jitter.
// Average along each line so a one-pixel shift can't hide in the whole image.
const browser = await chromium.launch({ args: ['--enable-gpu', '--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  await page.addInitScript(() => {
    window.requestAnimationFrame = (fn) => { window.tick = fn }
  })
  await page.goto(process.env.SITE ?? 'http://127.0.0.1:4298/')
  await page.waitForSelector('#shoot:enabled')
  const result = await page.evaluate(() => {
    const canvas = document.querySelector('canvas')
    const gl = canvas.getContext('webgl2')
    const scale = canvas.width / innerWidth
    function strip(x, y, width, height, vertical = false, channel = 0) {
      const w = Math.round(width * scale), h = Math.round(height * scale)
      const data = new Uint8Array(w * h * 4)
      gl.readPixels(Math.round(x * scale), canvas.height - Math.round(y * scale) - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
      const values = new Float32Array(vertical ? w : h)
      for (let i = 0; i < w * h; i++)
        values[vertical ? i % w : Math.floor(i / w)] += data[4 * i + channel] / (vertical ? h : w)
      return values
    }
    let time = 0
    const render = () => window.tick(time += 1000 / 60)
    render()
    for (let i = 0; i < 2; i++) {
      document.querySelector('#camera').click()
      render()
    }
    for (let i = 0; i < 16; i++) render()
    const samples = { brass: [], marker: [], baulk: [] }
    for (let i = 0; i < 32; i++) {
      render()
      samples.brass.push(strip(209, 119, 300, 11))
      samples.marker.push(strip(306, 131, 6, 6))
      samples.baulk.push(strip(353, 195, 8, 88, true))
    }
    function range(values) { return Math.max(...values) - Math.min(...values) }
    const stats = { renderer: canvas.dataset.renderer }
    for (const [name, rows] of Object.entries(samples)) {
      stats[name] = {
        drift: Math.max(...rows[0].map((_, i) => range(rows.map((r) => r[i])))),
        contrast: Math.min(...rows.map(range)),
      }
    }
    // The mixed drill starts with a horizontal cue. Sample green on the cloth
    // just below the butt, clear of the shaft and the white lines.
    document.querySelector('#practice').click()
    document.querySelector('#drill-mix').click()
    render()
    const sample = () => strip(250, 481, 80, 11, true, 1)
    const shaded = sample()
    // Swing the cue clear and subtract the same patch of felt to remove
    // both grain and the table's lighting gradient.
    for (let i = 0; i < 250; i++) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
    render()
    const shadow = sample().map((value, i) => value - shaded[i])
    const mean = i => shadow.slice(i, i + 5).reduce((a, b) => a + b) / 5
    stats.shadowContrast = mean(shadow.length - 5) - mean(0)
    stats.shadowStep = 0
    for (let i = 0; i <= shadow.length - 10; i++)
      stats.shadowStep = Math.max(stats.shadowStep, Math.abs(mean(i) - mean(i + 5)))
    return stats
  })
  console.log(result)
  for (const name of ['brass', 'marker', 'baulk']) {
    assert.ok(result[name].drift < 5, name + ' flickers')
    assert.ok(result[name].contrast > 15, name + ' missing')
  }
  assert.ok(result.shadowContrast > 7, 'Cue shadow missing')
  assert.ok(result.shadowStep < 5, 'Cue shadow ends abruptly')
} finally {
  await browser.close()
}
