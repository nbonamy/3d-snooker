import { chromium } from 'playwright'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { sconceIndex } from '../src/lighting.js'

// Render a fixed camera without the HUD. Read pixels in the render task,
// before the browser recycles the drawing buffer.
const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false }, logLevel: 'error' })
const browser = await chromium.launch({ args: ['--enable-gpu'] })
try {
  await server.listen()
  await mkdir('.check', { recursive: true })
  const page = await browser.newPage({ viewport: { width: 2448, height: 1764 } })
  page.on('pageerror', console.error)
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) console.log(m.text().slice(-900))
  })
  await page.route('**/lighting.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<body style="margin:0"><canvas></canvas>' }),
  )
  await page.goto(server.resolvedUrls.local[0] + 'lighting.html')
  const result = await page.evaluate(async (firstSconce) => {
    const { makeView } = await import('/src/view.js')
    const { rack } = await import('/src/physics.js')
    const balls = rack()
    const canvas = document.querySelector('canvas')
    const view = await makeView(canvas, balls)
    const { scene } = view
    const { camera, uniforms: u } = scene
    if (scene.mode !== 'hdr') throw Error('HDR lighting tests need the local shader-capable engine')
    view.draw({ balls, angle: 0.63, mode: 1, cueHeight: 0.28, zoom: 1, tip: { x: 0, y: 0 }, pull: 0.06, showCue: true }, 0)
    const gl = canvas.getContext('webgl2')
    const device = gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    const lamps = u.fixtureColor.value.slice(firstSconce).map((v) => v.clone())
    function capture(bounce, sconces) {
      u.bounce.value = bounce
      lamps.forEach((v, i) => u.fixtureColor.value[i + firstSconce].copy(v).multiplyScalar(sconces))
      scene.reset()
      for (let i = 0; i < 8; i++) scene.render(0, true)
      const data = new Uint8Array(canvas.width * canvas.height * 4)
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, data)
      return data
    }
    scene.resize(960, 600)
    function changes(image, reference) {
      let count = 0
      for (let i = 0; i < reference.length; i += 4)
        if (Math.max(...[0, 1, 2].map((c) => Math.abs(image[i + c] - reference[i + c]))) > 3) count++
      return count
    }
    // Drifting a fraction of a millimetre across the table centre must not
    // cut away the hearth or flip which half of the room is visible.
    camera.up.set(0, 0, -1)
    camera.fov = 90
    function overhead(offset) {
      camera.position.set(offset, 5, offset)
      camera.lookAt(0, 0, 0)
      return capture(1, 1)
    }
    const overheadChanges = changes(overhead(-0.0001), overhead(0.0001))
    camera.up.set(0, 1, 0)
    camera.position.set(-0.01820666, 0.28, 1.81141424)
    camera.lookAt(0.7384, 0, 0.779)
    camera.fov = 38
    const all = capture(1, 1)
    const withoutBounce = changes(capture(0, 1), all)
    const withoutSconces = changes(capture(1, 0), all)
    scene.resize(2448, 1764)
    capture(1, 1)
    return { device, overheadChanges, withoutBounce, withoutSconces, pixels: all.length / 4 }
  }, sconceIndex)
  console.log(result)
  await page.screenshot({ path: '.check/lighting.png', clip: { x: 0, y: 0, width: 1759, height: 803 } })
  assert.ok(result.withoutBounce > result.pixels * 0.03)
  assert.ok(result.withoutSconces > result.pixels * 0.03)
  assert.ok(result.overheadChanges < result.pixels * 0.03, 'Room cut away above the table')
} finally {
  await browser.close()
  await server.close()
}
