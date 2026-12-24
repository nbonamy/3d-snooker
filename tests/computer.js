import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium, webkit } from 'playwright'
import { openGame } from './game-page.js'

const site = process.env.SITE ?? 'http://127.0.0.1:4298/'
const browser = process.env.WEBKIT === '1' ? await webkit.launch() :
  await chromium.launch({ args: ['--enable-gpu', '--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, hasTouch: true })
  page.setDefaultTimeout(20000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', r => {
    const { pathname } = new URL(r.url())
    if (pathname.startsWith('/api/') && pathname !== '/api/analytics.js') errors.push(r.url())
  })
  await mkdir('.check/computer', { recursive: true })
  await page.addInitScript(quality => {
    localStorage.setItem('snooker.options', JSON.stringify({ quality, difficulty: 'hard' }))
    const raf = window.requestAnimationFrame.bind(window)
    window.extra = 0
    window.requestAnimationFrame = fn => raf(t => fn(t + window.extra))
    // Observe real worker messages and main-thread repaint opportunities.
    // No shot or random number is supplied by the test.
    window.plans = []
    window.Worker = class extends Worker {
      constructor(...args) {
        super(...args)
        this.addEventListener('message', () => {
          this.plan.ms = performance.now() - this.plan.start
          this.plan = null
        })
      }
      postMessage(data) {
        const plan = this.plan = { start: performance.now(), paints: 0, level: data.level }
        window.plans.push(plan)
        const paint = () => {
          if (plan === this.plan) { plan.paints++; raf(paint) }
        }
        raf(paint)
        super.postMessage(data)
      }
      terminate() { this.plan = null; super.terminate() }
    }
  }, process.env.QUALITY ?? 'low')
  const click = id => page.click('#' + id)
  const snap = name => page.screenshot({ path: '.check/computer/' + name + '.jpg', quality: 94 })
  const fits = () => page.locator('#settings').evaluate(el =>
    el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)
  const turn = text => page.waitForFunction(t => document.querySelector('#turn').textContent === t, text)
  const score = () => page.evaluate(() => ['s1', 's2'].map(id => +document.getElementById(id).textContent))
  await openGame(page, site)
  await page.waitForSelector('#shoot:enabled')
  await page.evaluate(() => document.fonts.ready)
  await page.locator('#power').fill('47')
  await click('computer')
  assert.ok(await page.isChecked('[name=opponent][value=Club]'))
  await page.keyboard.press('ArrowRight')
  assert.ok(await page.isChecked('[name=opponent][value=Expert]'))
  await page.check('[name=breaker][value="1"]')
  await snap('setup')
  for (const [width, height] of [[320, 568], [568, 320], [390, 844], [844, 390]]) {
    await page.setViewportSize({ width, height })
    assert.ok(await fits(), 'Clipped computer setup at ' + width)
    await snap('setup-' + width)
    await page.tap('#backToGameMenu')
    assert.ok(await fits(), 'Clipped game menu at ' + width)
    await page.tap('#menuComputer')
  }
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.tap('#startComputer')
  await turn('Aiming…')
  assert.equal(await page.innerText('#guestName'), 'Expert')
  assert.ok(await page.isDisabled('#shoot'))
  await page.keyboard.press('Escape')
  await click('menuOptions')
  assert.ok(await page.isChecked('[name=difficulty][value=hard]'))
  assert.ok(await page.isEnabled('[name=difficulty][value=hard]'))
  await page.waitForTimeout(1700)
  assert.equal(await page.textContent('#turn'), 'Aiming…')
  await click('doneOptions')
  await page.keyboard.press('c')
  await page.keyboard.press('c')
  assert.equal(await page.textContent('#toast'), 'Overhead view')
  await snap('watching')
  await page.keyboard.press('Space')
  assert.equal(await page.getAttribute('#fastForward', 'aria-pressed'), 'true')
  await page.waitForSelector('#shoot:enabled')
  await turn('Your turn')
  assert.equal(await page.inputValue('#power'), '60')
  await page.keyboard.press('c')
  assert.equal(await page.textContent('#toast'), 'Table view')
  await snap('your-turn')
  await click('menu')
  await click('concede')
  await click('concede')
  await page.waitForSelector('#frameOver')
  assert.equal(await page.innerText('#matchTitle'), 'Expert wins')
  await click('rematch')
  await turn('Your turn')
  assert.deepEqual(await score(), [0, 0])
  // A scoring opening and then a deliberate foul. The human's power
  // should survive the entire computer visit.
  await page.locator('#power').fill('70')
  await click('shoot')
  await page.waitForSelector('#shoot:enabled', { timeout: 45000 })
  assert.deepEqual(await score(), [1, 0])
  await page.locator('#power').fill('1')
  await click('shoot')
  await page.waitForSelector('#fastForward')
  assert.deepEqual(await score(), [1, 4])
  assert.equal(await page.getAttribute('#fastForward', 'aria-pressed'), 'false')
  await page.keyboard.press('d')
  await page.keyboard.press('b')
  assert.ok(!await page.isVisible('dialog[open]'))
  await turn('Aiming…')
  await page.mouse.move(640, 380)
  await page.mouse.down()
  await page.mouse.move(410, 470, { steps: 6 })
  await page.mouse.up()
  await snap('orbit')
  await click('fastForward')
  await click('menu')
  await click('restart')
  assert.equal(await page.inputValue('#power'), '47')
  assert.ok(await page.isEnabled('#shoot'))
  assert.deepEqual(await score(), [0, 0])
  await page.waitForTimeout(500)
  assert.ok(await page.isHidden('#fastForward'))
  console.log('Touch and keyboard setup, pause, controls, alternating break, scoring, foul and exit passed')

  // Leave before the worker gets a chance to reply. Its stale break must
  // never land on the replay or on the local game underneath it.
  await click('replay')
  await page.locator('#breaks button').first().click()
  await page.click('#timeline [data-shot="3"]')
  await page.locator('#power').fill('32')
  const replay = page.url()
  await click('menu')
  await click('menuComputer')
  await page.evaluate(() => {
    for (const id of ['startComputer', 'menu', 'restart']) document.getElementById(id).click()
  })
  await page.waitForTimeout(500)
  assert.equal(page.url(), replay)
  assert.match(await page.textContent('#drillName'), /Shot 4 /)
  assert.equal(await page.inputValue('#power'), '32')
  await click('menu')
  await click('restart')
  assert.equal(await page.inputValue('#power'), '47')
  assert.ok(await page.isVisible('#score'))

  // Run full games via the public controls. Advance the display clock while
  // leaving the 600 Hz physics, computer decisions and scoring untouched.
  for (const name of (process.env.FULL ? ['Casual', 'Club', 'Expert'] : ['Expert'])) {
    const previous = await page.evaluate(() => window.plays[0].calls.length)
    await click('menu')
    await click('menuComputer')
    await page.check('[name=opponent][value=' + name + ']')
    await page.check('[name=breaker][value="0"]')
    await click('startComputer')
    const result = await page.evaluate(async () => {
      const byId = id => document.getElementById(id)
      const begin = window.plans.length
      let human = 0, lastPower, best = 0
      for (let i = 0; i < 6000; i++) {
        if (byId('frameOver').open) break
        if (!byId('shoot').disabled) {
          if (lastPower && byId('power').value !== lastPower) throw Error('Power changed')
          byId('power').value = lastPower = String(human ? 30 + human % 12 : 70)
          byId('power').dispatchEvent(new Event('input'))
          byId('shoot').click()
          human++
        }
        if (!byId('fastForward').hidden) {
          if (byId('fastForward').getAttribute('aria-pressed') === 'false') byId('fastForward').click()
          best = Math.max(best, +byId('run').textContent)
        }
        window.extra += 500
        await new Promise(resolve => requestAnimationFrame(resolve))
      }
      if (!byId('frameOver').open) throw Error('Frame did not end')
      return { human, computer: window.plans.length - begin, best }
    })
    await snap('finished-' + name)
    const points = await score()
    assert.ok(result.computer > 0 && result.human > 0)
    assert.equal(await page.innerText('#matchTitle'), points[0] > points[1] ? 'You win' : name + ' wins')
    assert.equal(await page.textContent('#target'), 'Black')
    assert.deepEqual(await page.evaluate(n => window.plays[0].calls.slice(n), previous), [
      { mode: 'computer', multiplayer: false }, 'finish',
    ])
    console.log(name, points.join('–'), result)
    await click('leaveRoom')
    await page.waitForSelector('#shoot:enabled')
  }
  const metrics = await page.evaluate(() => {
    const plans = window.plans.filter(p => p.ms != null).sort((a, b) => a.ms - b.ms)
    const samples = plans.filter(p => p.ms > 50)
    return { decisions: plans.length, median: Math.round(plans[Math.floor(plans.length / 2)].ms),
      p95: Math.round(plans[Math.floor(plans.length * .95)].ms),
      repaintHz: Math.round(samples.reduce((sum, p) => sum + p.paints, 0) * 1000 /
        samples.reduce((sum, p) => sum + p.ms, 0)) }
  })
  const mode = await page.getAttribute('canvas', 'data-quality')
  console.log(mode, 'worker time (ms) and frame callbacks during decisions over 50 ms', metrics)
  assert.ok(metrics.decisions > 2)
  assert.ok(metrics.repaintHz > 0, 'Main thread stalled during search')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
