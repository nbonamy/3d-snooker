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
    const view = await makeView(canvas, balls, 'low')
    // Both cached and full draws must go through the public engine API.
    // Aiming alone should never regenerate the ball contact map.
    const low = view.scene
    const { render, moved } = low
    const gl = canvas.getContext('webgl2')
    const draw = gl.drawElements
    let frames = 0, contacts = 0, triangles = 0, inside = false, sampling
    low.render = (...args) => {
      frames++
      sampling = args[2] !== false
      triangles = 0
      inside = true
      try { return render(...args) }
      finally { inside = false }
    }
    gl.drawElements = function (mode, count, ...args) {
      if (!inside) throw Error('Draw outside scene.render()')
      triangles += count / 3
      return draw.call(this, mode, count, ...args)
    }
    low.moved = () => { contacts++; return moved() }
    const state = {
      balls, angle: 0, mode: 0, yaw: 0, pitch: 0, cueHeight: 0.28, zoom: 1,
      tip: { x: 0, y: 0 }, pull: 0.06, showCue: true,
    }
    for (state.mode of [0, 1, 2]) {
      for (state.angle of [0, 0.1, 0.2]) view.draw(state, 0)
      const cached = low.setStaticCache && state.mode !== 1
      if (triangles === 0 || (triangles < 1000) !== !!cached) throw Error(`Unexpected aim cost in mode ${state.mode}`)
    }
    if (!sampling) throw Error('Aiming must sample active performance')
    view.resize()
    view.idle(1)
    if (sampling || frames !== 10) throw Error('Idle redraws must suspend resolution sampling')
    view.idle(1.5)
    state.showCue = false
    balls[0].x += 0.1
    view.draw(state, 2)
    balls[0].x -= 0.1
    gl.drawElements = draw
    if (!sampling || frames !== 11 || contacts !== 2) throw Error(`Low rendered ${frames} frames and refreshed shadows ${contacts} times`)
    // Cover idle frames from both temporal antialiasing and the fireplace.
    for (const quality of ['medium', 'high']) {
      await view.setQuality(quality)
      const { scene } = view
      const render = scene.render
      const samples = []
      scene.render = (...args) => { samples.push(args[2] !== false); return render(...args) }
      state.mode = 0
      view.draw(state, 3)
      view.idle(3.1)
      view.draw(state, 3.2, false)
      scene.render = render
      if (samples.join() !== 'true,false,false') throw Error('Unexpected resolution sampling on ' + quality)
    }
    const { scene } = view
    const { camera, uniforms: u } = scene
    if (scene.mode !== 'hdr') throw Error('HDR lighting tests need the local shader-capable engine')
    view.draw({ balls, angle: 0.63, mode: 1, cueHeight: 0.28, zoom: 1, tip: { x: 0, y: 0 }, pull: 0.06, showCue: true }, 0)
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
