import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const browser = await chromium.launch({ args: ['--enable-gpu', '--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, hasTouch: true })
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
    window.requestAnimationFrame = fn => { window.tick = fn }
    window.framesDrawn = count => {
      const start = window.draws
      for (let i = 0; i < count; i++) window.tick(performance.now() + i * 17)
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
      window.tick?.(performance.now())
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
  await capture('options')
  await click('doneOptions')
  const high = await dimensions()
  const passes = { high: await draw(1) }
  assert.ok(passes.high > 0)
  assert.ok(requests.some(url => url.includes('/flames')))
  await page.locator('#power').fill('70')
  await open()
  await pick('medium')
  const medium = await dimensions()
  assert.ok(medium[0] < high[0] && medium[1] < high[1])
  assert.equal(medium[2], high[2])
  assert.equal(await draw(60), 0, 'Medium still redraws an idle table')
  await capture('medium')
  await page.keyboard.press('ArrowUp')
  passes.medium = await draw(1)
  assert.ok(passes.medium > 0, 'A change to power must redraw the cue')
  await page.keyboard.press('ArrowDown')
  await open()
  await pick('low')
  const low = await dimensions()
  assert.ok(low[0] < medium[0] && low[1] < medium[1])
  assert.ok(low[0] * low[1] <= 640000)
  assert.equal(low[2], 'basic')
  assert.equal(await draw(60), 0, 'Low still redraws an idle table')
  await capture('low')
  // Measure work submitted per aim change, independent of the test GPU's speed.
  await page.keyboard.press('ArrowLeft')
  const triangles = await page.evaluate(() => {
    window.triangles = 0
    window.framesDrawn(1)
    return window.triangles
  })
  assert.ok(triangles > 0 && triangles < 100000, 'Low drew ' + triangles + ' triangles while aiming')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowUp')
  passes.low = await draw(1)
  assert.ok(passes.low > 0)
  if (high[2] === 'hdr') assert.ok(passes.low < passes.medium, 'Low should skip post-processing')
  await page.keyboard.press('ArrowDown')
  assert.equal(await page.inputValue('#power'), '70')
  await click('shoot')
  await page.evaluate(() => {
    let t = performance.now()
    for (let i = 0; i < 80 && document.querySelector('#shoot').disabled; i++) window.tick(t += 450)
  })
  assert.equal(await page.innerText('#s1'), '1')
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
  await capture('high')
  assert.deepEqual(errors, [])
  console.log('Graphics levels, idle rendering, asset loading, scoring, touch and persistence passed')
} finally {
  await browser.close()
}
