import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright'
import { openGame } from './game-page.js'

const browser = process.env.WEBKIT ? await webkit.launch() : await chromium.launch({ args: ['--enable-gpu'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.setDefaultTimeout(10000)
  await page.addInitScript(() => {
    localStorage.setItem('snooker.options', JSON.stringify({ quality: 'low' }))
    window.requestAnimationFrame = fn => { window.tick = fn }
  })
  const click = id => page.locator('#' + id).click({ force: true })
  const ready = async () => {
    await page.waitForSelector('#shoot:enabled')
    await page.evaluate(() => window.tick(performance.now()))
  }
  const miss = async () => {
    await page.locator('#power').fill('1')
    await click('shoot')
    await page.evaluate(() => {
      let t = performance.now()
      for (let i = 0; i < 20 && document.querySelector('#shoot').disabled; i++) window.tick(t += 450)
    })
  }
  const calls = () => page.evaluate(() => window.plays.map(p => p.calls))
  const local = { mode: 'pass-and-play', multiplayer: true }
  const drill = { mode: 'drill', multiplayer: false }
  const computer = { mode: 'computer', multiplayer: false }
  const challenge = { mode: 'challenge', multiplayer: false }

  await openGame(page)
  await ready()
  await click('menu')
  await click('menuPractice')
  await click('library form button')
  await click('online')
  await click('closeLobby')
  assert.deepEqual(await calls(), [[]], 'Browsing alone counted as play')
  await miss()
  await miss()
  assert.equal(await page.textContent('#s2'), '4')
  assert.deepEqual(await calls(), [[local]], 'One frame for both local players')
  await click('menu')
  await click('menuOptions')
  await click('doneOptions')
  await click('practice')
  await click('drill-mix')
  await miss()
  await click('retry')
  await click('menu')
  await click('menuComputer')
  await click('startComputer')
  await click('menu')
  await click('concede')
  await click('concede')
  await click('rematch')
  await click('menu')
  await click('restart')
  await click('choose')
  await click('returnFrame')
  await click('menu')
  await click('restart')
  assert.deepEqual(await calls(), [
    [local, 'pause', 'resume', 'pause', 'resume', 'pause', 'quit', local],
    [drill, 'quit', drill, 'pause', 'resume', 'pause', 'quit', 'destroy'],
    [computer, 'pause', 'finish', computer, 'pause', 'quit', 'destroy'],
  ])
  assert.ok(await page.evaluate(() => window.plays.every(p => p.game === 'snooker')))
  console.log('Menus, pass-and-play, nested suspensions, drill restart, concession, rematch and return passed')

  const base = new URL(page.url())
  await page.goto(new URL('?replay=fastest-147&shot=4', base).href)
  await ready()
  await click('nextShot')
  await click('prevShot')
  assert.deepEqual((await calls()).flat(), [])
  await miss()
  await click('retryShot')
  await miss()
  await click('advanceShot')
  await click('nextShot')
  await miss()
  await click('menu')
  await click('restart')
  assert.deepEqual(await calls(), [[challenge, 'pause', 'quit']], 'An unplayed rack needs no second tracker')
  console.log('Passive replay navigation, retries and continuing a break passed')

  // Hold the module beyond a complete turn, then release the queued transitions.
  let release
  const delay = new Promise(resolve => { release = resolve })
  await page.route('**/api/analytics.js', async route => { await delay; await route.fallback() }, { times: 1 })
  await page.goto(base.href, { waitUntil: 'commit' })
  await ready()
  await miss()
  await click('menu')
  assert.equal(await page.textContent('#s2'), '4')
  assert.equal(await page.evaluate(() => window.plays), undefined)
  release()
  await page.waitForFunction(() => window.plays?.[0]?.calls.length === 2, null, { polling: 25 })
  assert.deepEqual(await calls(), [[local, 'pause']])

  for (const body of [null, `export function analytics() {
    return { start: () => fetch('/api/analytics', { method: 'POST' }) }
  }`]) {
    await page.route('**/api/analytics.js', route => body
      ? route.fulfill({ contentType: 'text/javascript', body }) : route.abort(), { times: 1 })
    let failed = false
    await page.route('**/api/analytics', route => { failed = true; return route.abort() }, { times: 1 })
    await page.reload()
    await ready()
    await miss()
    await miss()
    assert.equal(await page.textContent('#s1'), '4')
    assert.equal(failed, !!body)
  }
  assert.deepEqual(errors, [])
  console.log('Slow module, unavailable module and failed transport left gameplay working')
} finally {
  await browser.close()
}
