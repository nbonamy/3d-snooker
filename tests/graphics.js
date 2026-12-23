import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const browser = process.env.WEBKIT === '1'
  ? await webkit.launch()
  : await chromium.launch({ args: ['--enable-gpu', '--enable-unsafe-swiftshader'] })
try {
  const dpr = Number(process.env.DPR ?? 2)
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: dpr, hasTouch: true })
  const errors = []
  const requests = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('request', r => requests.push(r.url()))
  await page.addInitScript(basic => {
    const gl = WebGL2RenderingContext.prototype
    if (basic) {
      const ext = gl.getExtension
      gl.getExtension = function (name) { return name === 'EXT_color_buffer_float' ? null : ext.call(this, name) }
    }
    // Count actual WebGL draws, including offscreen passes, with a controlled clock.
    window.draws = 0
    window.triangles = 0
    for (const key of ['drawArrays', 'drawElements']) {
      const draw = gl[key]
      gl[key] = function (...args) {
        window.draws++
        if (args[0] === this.TRIANGLES) window.triangles += args[key === 'drawElements' ? 1 : 2] / 3
        return draw.apply(this, args)
      }
    }
    let time = 0
    window.requestAnimationFrame = fn => { window.tick = fn }
    window.framesDrawn = (count, step = 17) => {
      const start = window.draws
      time = Math.max(time, performance.now())
      for (let i = 0; i < count; i++) window.tick(time += step)
      return window.draws - start
    }
  }, !!process.env.BASIC)
  await mkdir('.check/quality', { recursive: true })
  const click = id => page.locator('#' + id).click({ force: true })
  const open = async () => { await click('menu'); await click('menuOptions') }
  const draw = n => page.evaluate(count => window.framesDrawn(count), n)
  const capture = name => page.screenshot({ path: '.check/quality/' + name + '.jpg', quality: 94, scale: 'css' })
  const dimensions = () => page.locator('canvas').evaluate(c => [c.width, c.height, c.dataset.renderer])
  const loaded = async quality => {
    await page.waitForFunction(q => {
      if (window.tick) window.framesDrawn(1)
      return document.querySelector('canvas').dataset.quality === q
    }, quality, { polling: 50, timeout: 5000 })
    await draw(16)
  }
  const pick = async name => {
    await page.locator('[name=quality][value=' + name + ']').tap({ force: true })
    await click('doneOptions')
    await loaded(name)
  }
  await page.goto(process.env.SITE ?? 'http://127.0.0.1:4298/')
  await page.waitForSelector('#shoot:enabled')
  await draw(10)
  await open()
  assert.equal(await page.locator('#quality input:checked').count(), 1, 'Missing graphics quality setting')
  assert.ok(await page.isChecked('[name=quality][value=high]'))
  assert.ok(await page.isVisible('#resolutionSetting'), 'Missing resolution controls')
  assert.deepEqual(await page.locator('#resolution label').allTextContents(), ['Auto', '100%', '85%', '70%', '50%'])
  assert.ok(await page.isChecked('[name=resolution][value=auto]'))
  await capture('options')
  await click('doneOptions')
  const high = await dimensions()
  // At this aspect ratio the pixel budgets cap High and Medium before
  // their density limits. Neither should exceed the browser's own scale.
  const atMost = (w, h) => [Math.min(w, Math.floor(1440 * dpr)), Math.min(h, Math.floor(900 * dpr))]
  assert.deepEqual(high.slice(0, 2), atMost(1939, 1211))
  const passes = { high: await draw(1) }
  assert.ok(passes.high > 0)
  assert.ok(requests.some(url => url.includes('/flames')))
  // Repeat the aiming checks after a break pots a red with residual spin.
  await page.locator('#power').fill('75')
  await open()
  await pick('medium')
  const medium = await dimensions()
  assert.deepEqual(medium.slice(0, 2), atMost(1788, 1118))
  assert.equal(medium[2], high[2])
  assert.equal(await draw(60), 0, 'Medium still redraws an idle table')
  await capture('medium')
  await page.keyboard.press('ArrowUp')
  passes.medium = await draw(1)
  assert.ok(passes.medium > 0, 'A change to power must redraw the cue')
  await page.keyboard.press('ArrowDown')
  await open()
  await click('difficulty [value=easy]')
  await pick('low')
  const low = await dimensions()
  assert.deepEqual(low.slice(0, 2), atMost(1011, 632))
  assert.equal(low[2], 'basic')
  assert.equal(await draw(60), 0, 'Low still redraws an idle table')
  await capture('low')
  await page.keyboard.press('Backquote')
  await page.waitForFunction(() => document.querySelector('[data-engine-fps]')?.textContent === '0 FPS',
    null, { polling: 50, timeout: 3000 })
  await page.keyboard.press('Backquote')
  assert.equal(await page.locator('[data-engine-fps]').count(), 0)
  // Warm up the fixed view, then measure a change of aim. Only the cue
  // camera moves with the player's aim and needs to draw the entire room.
  async function checkAim(mode) {
    await page.keyboard.press('ArrowLeft')
    await draw(1)
    await page.keyboard.press('ArrowRight')
    const { draws, triangles, active } = await page.evaluate(() => {
      window.triangles = 0
      const draws = window.framesDrawn(1)
      const gl = document.querySelector('canvas').getContext('webgl2')
      const program = gl.getParameter(gl.CURRENT_PROGRAM)
      const active = ['uCloth', 'uGuide', 'uPaint[0]', 'uFire'].filter(name => gl.getUniformLocation(program, name))
      return { draws, triangles: window.triangles, active }
    })
    if (mode === 'cue') {
      assert.equal(draws, 1, mode + ' must use one basic scene pass')
      assert.deepEqual(active, ['uCloth', 'uGuide'], mode + ' needs cloth and guides without ball reflections or flames')
    }
    const budget = mode === 'cue' ? 60000 : 1000
    assert.ok(triangles > 0 && triangles < budget, mode + ' drew ' + triangles + ' triangles while aiming')
    console.log('Low aim', mode, { draws, triangles })
  }
  for (const mode of ['table', 'cue', 'overhead']) {
    if (mode !== 'table') await click('camera')
    await draw(1)
    await checkAim(mode)
  }
  // The white is a quarter of the way across this view. Swing the cue
  // away and back. Both the shaft to its left and the guide must move.
  const movement = await page.evaluate(() => {
    const canvas = document.querySelector('canvas'), gl = canvas.getContext('webgl2')
    const { width, height } = canvas
    function sample(key, count) {
      for (let i = 0; i < count; i++) window.dispatchEvent(new KeyboardEvent('keydown', { key }))
      window.framesDrawn(1)
      const pixels = new Uint8Array(width * height * 4)
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      return pixels
    }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
    const a = sample('ArrowLeft', 1), b = sample('ArrowRight', 150), c = sample('ArrowLeft', 150)
    let cue = 0, line = 0, trails = 0, spill = 0
    for (let i = 0; i < a.length; i += 4) {
      const x = (i / 4) % width
      if (Math.abs(a[i] - b[i]) > 40) {
        if (x < width / 4) cue++
        if (x > width / 3) line++
      }
      if (Math.abs(a[i] - c[i]) > 40) trails++
      if (x < width / 14 && a[i + 1] > a[i] + 10) spill++
    }
    return { cue, line, trails, spill }
  })
  assert.ok(movement.cue > 150 && movement.line > 150, 'Stale cue or guide ' + JSON.stringify(movement))
  assert.equal(movement.spill, 0, 'Cloth extended past the rail')
  assert.ok(movement.trails < 10, 'Previous aim left a trail')
  // A cloth change must refresh the whole bed, even away from the guide.
  await open()
  await click('cloth [value=blue]')
  await click('doneOptions')
  const [red, green, blue] = await page.evaluate(() => {
    window.framesDrawn(1)
    const canvas = document.querySelector('canvas'), gl = canvas.getContext('webgl2')
    const pixel = new Uint8Array(4)
    gl.readPixels(canvas.width / 2, canvas.height / 3, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    return [...pixel]
  })
  assert.ok(blue > green && green > red, 'Stale cloth after changing colour on Low')
  await click('camera')
  await draw(1)
  await page.keyboard.press('ArrowUp')
  passes.low = await draw(1)
  assert.ok(passes.low > 0)
  if (high[2] === 'hdr') assert.ok(passes.low < passes.medium, 'Low should skip post-processing')
  await page.keyboard.press('ArrowDown')
  assert.equal(await page.inputValue('#power'), '75')
  await click('shoot')
  const rolling = await page.evaluate(() => {
    const counts = []
    const shoot = document.querySelector('#shoot')
    for (let i = 0; i < 80 && shoot.disabled; i++) {
      window.triangles = 0
      window.framesDrawn(1, 450)
      if (shoot.disabled) counts.push(window.triangles)
    }
    return counts
  })
  assert.ok(rolling.length > 1 && rolling.every(n => n > 1000 && n < 60000), 'Low must draw the full moving table')
  assert.equal(await page.innerText('#s1'), '1')
  await checkAim('after pot')
  await open()
  await pick('high')
  assert.deepEqual(await dimensions(), high)
  assert.equal(await page.innerText('#s1'), '1')
  assert.ok(await draw(1) > 0)
  await capture('restored')
  console.log({ high, medium, low, passes })
  for (const preset of ['low', 'medium']) {
    await open()
    await pick(preset)
    requests.length = 0
    await page.reload()
    await page.waitForSelector('#shoot:enabled')
    await loaded(preset)
    assert.equal(requests.some(url => url.includes('/flames')), false, 'Flame atlas fetched on ' + preset)
    if (preset === 'low') assert.equal(requests.some(url => url.endsWith('.bin')), false)
    assert.equal(await draw(30), 0)
    await open()
    if (preset === 'low') {
      for (const value of ['1', '0.85', '0.7', '0.5']) {
        await page.locator('[name=resolution][value="' + value + '"]').tap({ force: true })
        assert.ok(await draw(1) > 0, 'Resolution must redraw the paused table')
        assert.equal(await draw(10), 0, 'Low must return to idle after a resolution change')
        assert.equal(await page.evaluate(() => localStorage.getItem('snooker.resolution')), value)
      }
    } else {
      // The last choice survives a renderer switch and reload.
      assert.ok(await page.isChecked('[name=resolution][value="0.5"]'))
      await click('resolution [value=auto]')
      assert.ok(await draw(1) > 0)
    }
    assert.ok(await page.isChecked('[name=quality][value=' + preset + ']'))
    await click('doneOptions')
    if (preset === 'low') await checkAim('50% table')
  }
  // Keep the table responsive even when the optional High texture is slow.
  let release
  const pending = new Promise(resolve => { release = resolve })
  await page.route('**/flames*.webp', async route => {
    await pending
    await route.continue()
  }, { times: 1 })
  const request = page.waitForRequest('**/flames*.webp', { timeout: 5000 })
  await open()
  await click('quality [value=high]')
  await click('doneOptions')
  await request
  await page.keyboard.press('ArrowUp')
  assert.ok(await draw(1) > 0, 'Waiting for the fire blocked a shot adjustment')
  await open()
  await click('quality [value=medium]')
  release()
  await page.waitForLoadState('networkidle')
  await loaded('medium')
  assert.equal(await draw(30), 0, 'Late fire download restarted the idle renderer')
  for (const [width, height] of [[320, 568], [375, 667], [568, 320], [390, 844], [844, 390]]) {
    await page.setViewportSize({ width, height })
    const fits = await page.locator('#settings').evaluate(el =>
      el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)
    assert.ok(fits, 'Options clipped at ' + width + '×' + height)
    if (width === 390 || width === 844) await capture(width === 390 ? 'phone' : 'landscape')
  }
  await pick('high')
  // A phone-sized viewport fits the full browser density up to 2×.
  const scale = Math.min(dpr, 2)
  assert.deepEqual((await dimensions()).slice(0, 2), [Math.floor(844 * scale), Math.floor(390 * scale)])
  await capture('high')
  assert.deepEqual(errors, [])
  console.log('Graphics levels, idle rendering, asset loading, scoring, touch and persistence passed')
} finally {
  await browser.close()
}
