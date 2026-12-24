import { cases } from './replay-cases.js'
import { century } from '../src/century.js'
import { attempts } from './century-shots.js'
import { maximumAttempts } from './maximum-shots.js'
import { chromium } from 'playwright'
import { openGame } from './game-page.js'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const browser = await chromium.launch({ args: ['--enable-gpu', '--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  await page.addInitScript(() => {
    window.requestAnimationFrame = fn => { window.tick = fn }
    // Keep test links out of the system clipboard.
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async url => { window.copied = url } },
    })
  })
  await mkdir('.check', { recursive: true })
  await openGame(page)
  await page.waitForSelector('#shoot:enabled')
  const click = id => page.locator('#' + id).click({ force: true })
  const text = id => page.innerText('#' + id)
  const render = () => page.evaluate(() => window.tick(performance.now()))
  const capture = name => page.screenshot({ path: '.check/century-' + name + '.jpg', quality: 94 })
  const play = async (steps, power, x = 0, y = 0) => {
    await page.evaluate(n => {
      for (let i = 0; i < Math.abs(n); i++)
        window.dispatchEvent(new KeyboardEvent('keydown', { key: n < 0 ? 'ArrowLeft' : 'ArrowRight', shiftKey: true }))
    }, steps)
    await page.locator('#power').fill(String(power))
    await page.locator('#tip').click({ force: true, position: { x: 27 + x, y: 27 - y } })
    await render()
    await click('shoot')
    await page.evaluate(() => {
      let time = performance.now()
      for (let i = 0; i < 80 && document.querySelector('#reviewShot').hidden; i++) window.tick(time += 450)
    })
    assert.ok(await page.isVisible('#reviewShot'))
    return text('verdict')
  }
  await render()
  assert.ok(await page.isVisible('#replay'))
  await click('replay')
  assert.ok(await page.isVisible('#breaks'))
  assert.ok(!await page.isVisible('#choices'))
  await capture('breaks')
  await click('breaks button:has-text("1,000th century")')
  assert.equal(await page.locator('#timeline button').count(), 36)
  await capture('picker')
  await click('timeline [data-shot="26"]')
  await render()
  assert.equal(await text('drillName'), 'Shot 27 / 36')
  assert.match(await page.getAttribute('#footage', 'href'), /t=439s/)
  await capture('red')
  assert.equal(await play(0, 5), 'No contact')
  assert.equal(await text('advanceShot'), 'Continue')
  await click('advanceShot')
  assert.equal(await text('drillName'), 'Shot 27 / 36')
  assert.ok(await page.isEnabled('#shoot'))
  await click('choose')
  await click('timeline [data-shot="26"]')
  assert.equal(await play(0, 5), 'No contact')
  await click('retryShot')
  assert.match(await play(...attempts[26]), /Shot matched/)
  await capture('matched')
  await click('advanceShot')
  assert.equal(await text('drillName'), 'Shot 28 / 36')
  assert.equal(new URL(page.url()).searchParams.get('shot'), '28')
  await click('prevShot')
  assert.equal(await text('run'), '100')
  await click('choose')
  await click('milestones [data-shot="35"]')
  await render()
  await capture('black')
  assert.equal(await play(...attempts[35]), 'In-off matched · 134')
  await click('advanceShot')
  assert.equal(await text('mastered'), '2 of 36 matched')
  await click('milestones [data-shot="0"]')
  for (const [i, controls] of attempts.entries()) {
    const verdict = await play(...controls)
    assert.match(verdict, /matched/, 'Shot ' + (i + 1) + ' · ' + verdict)
    await click(century.shots[i].final ? 'advanceShot' : 'nextShot')
  }
  assert.equal(await text('mastered'), '36 of 36 matched')
  assert.equal(await page.evaluate(() => localStorage.getItem('snooker.century.2019')), '2'.repeat(36))
  await capture('complete')
  for (const [replay, solutions] of cases) {
    if (replay === century) continue
    const count = replay.shots.length
    const id = replay.key.split('.')[1]
    await click('allBreaks')
    await page.getByText(replay.title, { exact: true }).click({ force: true })
    assert.equal(await text('mastered'), '0 of ' + count + ' matched')
    assert.equal(await page.getAttribute('#broadcast', 'href'), replay.video + '&t=' + Math.max(0, replay.shots[0].time - 4) + 's')
    assert.equal(await page.locator('#timeline button').count(), count)
    await capture(id + '-picker')
    await click('milestones [data-shot="0"]')
    for (const [i, controls] of solutions.entries()) {
      const shot = replay.shots[i]
      const { searchParams } = new URL(page.url())
      assert.equal(searchParams.get('replay'), replay.slug)
      assert.equal(searchParams.get('shot'), String(i + 1))
      assert.equal(await page.getAttribute('#footage', 'href'), replay.video + '&t=' + Math.max(0, shot.time - 4) + 's')
      assert.equal(await text('run'), String(shot.score))
      if (replay.milestones.some(([index]) => index === i)) {
        await render()
        await capture(id + '-' + (i + 1))
      }
      const verdict = await play(...controls)
      assert.match(verdict, /Shot matched/, replay.title + ' shot ' + (i + 1) + ' · ' + verdict)
      if (shot.freeBall) {
        await click('advanceShot')
        assert.equal(await text('drillName'), 'Shot 2 / 38')
        assert.equal(await text('metric'), '1 →')
        assert.equal(await text('run'), '8')
        // From the actual green leave this finishes 2 cm away. Loading the
        // filmed layout here would give 8 cm with exactly the same controls.
        assert.equal(await play(-292, 59, 3, 0), 'Shot matched · 2 cm from centre')
        await click('prevShot')
      }
      await click(shot.final ? 'advanceShot' : 'nextShot')
    }
    assert.equal(await text('mastered'), count + ' of ' + count + ' matched')
    assert.equal(await page.evaluate(key => localStorage.getItem(key), replay.key), '2'.repeat(count))
    console.log(replay.title, count, 'matched')
  }
  assert.equal(await page.evaluate(() => localStorage.getItem('snooker.century.2019')), '2'.repeat(36))
  await click('exitReplay')
  assert.ok(await page.isVisible('#score'))
  // The initial partial break and each complete break count once, including
  // when the next position is loaded by hand after every shot.
  const events = await page.evaluate(() => window.plays.flatMap(p => p.calls))
  assert.deepEqual(events.filter(c => typeof c === 'object'),
    Array(cases.size + 1).fill({ mode: 'challenge', multiplayer: false }))
  assert.equal(events.filter(c => c === 'finish').length, cases.size + 1)
  assert.ok(!events.includes('quit'))
  // Cycling once reveals which view was active when the replay opened.
  for (const next of ['Cue view', 'Overhead view', 'Table view']) {
    await click('replay')
    await click('breaks button:has-text("1,000th century")')
    await click('timeline [data-shot="26"]')
    await click('nextShot')
    await render()
    await click('camera')
    assert.ok((await text('toast')).startsWith(next), 'Expected next camera to be ' + next)
    await click('choose')
    await click('exitReplay')
    await click('camera')
  }
  await page.reload()
  await page.waitForSelector('#shoot:enabled')
  // The mode buttons must clear the scoreboard even with three-digit scores.
  await page.evaluate(() => {
    document.getElementById('s1').textContent = '134'
    document.getElementById('s2').textContent = '108'
  })
  for (const width of [320, 376, 390, 421, 501, 701, 781, 841, 1041, 1221, 1280, 1451]) {
    await page.setViewportSize({ width, height: 844 })
    const score = await page.locator('#score').boundingBox()
    const nav = await page.locator('nav').boundingBox()
    assert.ok(score.x + score.width < nav.x, 'width ' + width)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await render()
  await page.keyboard.press('b')
  await capture('breaks-phone')
  await click('breaks button:has-text("fastest 147")')
  await capture('maximum-phone')
  await page.keyboard.press('Escape')
  await click('menu')
  await click('menuReplay')
  assert.match(await text('breaks'), /36 of 36 matched/)
  await click('breaks button:has-text("1,000th century")')
  assert.equal(await text('mastered'), '36 of 36 matched')
  await capture('phone')
  await click('timeline [data-shot="0"]')
  await render()
  assert.ok(await page.isDisabled('#prevShot'))
  await click('nextShot')
  assert.equal(await text('drillName'), 'Shot 2 / 36')
  await click('choose')
  await click('allBreaks')
  assert.ok(await page.isVisible('#breaks'))
  await click('replays form button')
  assert.equal(await text('drillName'), 'Shot 2 / 36')
  await page.waitForURL(/replay=1000th-century&shot=2/)
  await click('menu')
  await click('menuPractice')
  await click('drill-mix')
  assert.equal(await text('progress'), '0 / 10')
  assert.ok(!new URL(page.url()).searchParams.has('replay'))
  await click('menu')
  await click('menuReplay')
  await click('exitReplay')
  assert.ok(await page.isVisible('#score'))
  const { origin, pathname } = new URL(page.url())
  const link = origin + pathname + '?replay=fastest-147'
  await page.goto(link + '&shot=4')
  await page.waitForSelector('#copyShot')
  await render()
  assert.equal(await text('drillName'), 'Shot 4 / 36')
  assert.match(await page.title(), /fastest 147 · Shot 4/)
  await click('copyShot')
  assert.equal(await page.evaluate(() => window.copied), link + '&shot=4')
  await capture('linked-shot')
  await click('choose')
  assert.equal(page.url(), link)
  await click('copyBreak')
  assert.equal(await page.evaluate(() => window.copied), link)
  await page.reload()
  await page.waitForSelector('#historyPanel')
  await render()
  assert.match(await text('replayTitle'), /fastest 147/)
  await click('timeline [data-shot="3"]')
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.reload()
  await page.waitForSelector('#copyShot')
  assert.match(await play(...maximumAttempts[3]), /Shot matched/)
  await click('advanceShot')
  assert.equal(page.url(), link + '&shot=5')
  await click('menu')
  await click('restart')
  assert.equal(page.url(), origin + pathname)
  assert.equal(await page.title(), 'Snooker')
  assert.ok(await page.isVisible('#score'))
  await page.setViewportSize({ width: 320, height: 680 })
  await page.goto(origin + pathname + '?replay=record-153&shot=38&source=test#game')
  await page.waitForSelector('#copyShot')
  await page.evaluate(() => document.fonts.ready)
  await render()
  const session = await page.locator('#session').boundingBox()
  const copy = await page.locator('#copyShot').boundingBox()
  assert.ok(session.x + session.width + 4 < copy.x, 'Copy shot link overlaps the three-digit score')
  await click('copyShot')
  assert.equal(await page.evaluate(() => window.copied), origin + pathname + '?replay=record-153&shot=38')
  assert.deepEqual(errors, [])
  console.log('All replay shots, retry, progress, mobile and frame resume passed')
} finally {
  await browser.close()
}
