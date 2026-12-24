import { chromium, webkit } from 'playwright'
import { openGame } from './game-page.js'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

// Exercise the actual room service through Vite. Never create rooms on the public server.
const site = new URL(process.env.SITE ?? 'http://127.0.0.1:4298/').href
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(site).hostname))
const browser = await chromium.launch({ args: ['--enable-gpu', '--enable-unsafe-swiftshader'] })
let guestBrowser
const errors = []
try {
  guestBrowser = process.env.WEBKIT_GUEST === '1' ? await webkit.launch() : browser
  const host = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const guest = await guestBrowser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  const pages = [host, guest]
  const plays = page => page.evaluate(() => window.plays.flatMap(p => p.calls))
  const online = { mode: 'online', multiplayer: true }
  const painted = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  async function snap(page, name) {
    await painted(page)
    await page.screenshot({ path: '.check/online/' + name + '.jpg', quality: 92 })
  }
  const waitTurn = (page, text) => page.waitForFunction(value => document.querySelector('#turn').textContent === value, text)
  const click = (page, id) => page === guest ? page.tap('#' + id) : page.click('#' + id)
  const board = page => page.evaluate(() => ['s1', 's2', 'run', 'target'].map(id => document.getElementById(id).textContent))
  const score = async expected => {
    for (const page of pages) assert.deepEqual(await board(page), expected)
  }
  await mkdir('.check/online', { recursive: true })
  for (const page of pages) {
    page.setDefaultTimeout(15000)
    page.on('pageerror', e => { console.error(e); errors.push(e.message) })
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async url => { window.copied = url } } })
      // Exercise background scoring without relying on the headless browser's tab policy.
      const request = window.requestAnimationFrame.bind(window)
      window.requestAnimationFrame = callback => request(function draw(t) {
        if (window.suspendDrawing) request(draw)
        else callback(t)
      })
      window.WebSocket = class extends WebSocket {
        constructor(...args) {
          super(...args)
          if (!this.url.endsWith('/api/realtime')) return
          window.socket = this
          this.addEventListener('message', event => {
            const packet = JSON.parse(event.data)
            if (packet.type === 'snapshot') window.checkpoint = packet.data
            if (packet.body?.data?.type === 'aim') window.lastAim = packet.body.data.input
          })
        }
      }
    })
  }
  await openGame(host, site)
  await host.waitForSelector('#shoot:enabled')
  await host.locator('#power').fill('47')
  await snap(host, 'start')
  assert.equal(await host.evaluate(() => !!window.socket), false)
  await click(host, 'online')
  await host.fill('#initials', 'a')
  await click(host, 'createRoom')
  assert.match(await host.innerText('#roomStatus'), /three letters/)
  await host.fill('#initials', 'ace')
  await snap(host, 'setup')
  await click(host, 'createRoom')
  await host.waitForSelector('#copyInvite')
  const code = await host.innerText('#roomCode')
  assert.match(code, /^[A-Z0-9]{6}$/)
  await snap(host, 'waiting')
  await click(host, 'copyInvite')
  const invite = await host.evaluate(() => window.copied)
  assert.equal(invite, site + '?room=' + code)
  await openGame(guest, invite)
  await guest.waitForSelector('#lobby')
  assert.equal(await guest.inputValue('#inviteCode'), code)
  await guest.fill('#initials', 'max')
  await snap(guest, 'invite')
  for (const page of pages) assert.deepEqual(await plays(page), [], 'Waiting in the lobby counted as play')
  await click(guest, 'joinRoom')
  await waitTurn(host, 'Your turn')
  await waitTurn(guest, 'ACE to play')
  for (const page of pages) assert.deepEqual(await plays(page), [online])
  const third = await browser.newPage()
  await third.goto(new URL('/api/multiplayer.js', site).href)
  const admission = await third.evaluate(async code => {
    const { multiplayer } = await import('/api/multiplayer.js')
    try {
      const room = await multiplayer('snooker', { direct: false }).join(code)
      room.leave()
      return 'unexpected seat'
    } catch (error) { return error.message }
  }, code)
  await third.close()
  assert.equal(admission, 'locked')
  assert.ok(await guest.isDisabled('#shoot'))
  await guest.keyboard.press('Space')
  await guest.keyboard.press('d')
  await guest.keyboard.press('b')
  assert.ok(!await guest.isVisible('dialog[open]'))
  await click(guest, 'camera')
  await click(guest, 'camera')
  await snap(guest, 'watching')
  await snap(host, 'frame')
  await host.locator('#power').fill('70')
  await guest.waitForFunction(() => window.lastAim?.power === 70)
  await click(host, 'shoot')
  await waitTurn(guest, '')
  await guest.waitForTimeout(1250)
  await snap(guest, 'break')
  await click(guest, 'menu')
  await click(guest, 'menuOptions')
  await guest.check('input[value=low]')
  await click(guest, 'doneOptions')
  await guest.waitForSelector('canvas[data-quality=low][data-renderer=basic]')
  assert.equal(await host.getAttribute('canvas', 'data-quality'), 'high')
  await host.evaluate(() => window.socket.close(4011))
  await waitTurn(host, 'Reconnecting…')
  assert.ok(await host.isDisabled('#shoot'))
  await waitTurn(host, 'Your turn')
  await waitTurn(guest, 'ACE to play')
  await score(['1','0','1','Colour'])
  assert.equal(await guest.evaluate(() => window.checkpoint.turn), 1)
  console.log('Both players saw the scoring break across a host reconnect mid-shot')
  await host.locator('#power').fill('1')
  await click(host, 'shoot')
  await waitTurn(guest, 'Your turn')
  await waitTurn(host, 'MAX to play')
  await score(['1','4','0','Red'])
  assert.equal(await guest.inputValue('#power'), '60')
  await snap(guest, 'my-turn')
  await guest.evaluate(() => window.socket.close(4011))
  await waitTurn(guest, 'Reconnecting…')
  assert.ok(await guest.isDisabled('#shoot'))
  await waitTurn(guest, 'Your turn')
  await waitTurn(host, 'MAX to play')
  await score(['1','4','0','Red'])
  for (const page of pages) assert.deepEqual(await plays(page), [online, 'pause', 'resume', 'pause', 'resume'])
  await host.evaluate(() => {
    window.suspendDrawing = true
    Object.defineProperty(document, 'hidden', { value: true, configurable: true })
  })
  await guest.locator('#power').fill('1')
  await click(guest, 'shoot')
  await waitTurn(guest, 'ACE to play')
  await host.evaluate(() => {
    window.suspendDrawing = false
    delete document.hidden
  })
  await waitTurn(host, 'Your turn')
  await score(['5','4','0','Red'])
  assert.equal(await host.inputValue('#power'), '1')
  assert.equal(await guest.evaluate(() => window.checkpoint.turn), 3)
  console.log('Guest rejoined and shot while the host tab was hidden')
  await click(guest, 'menu')
  await snap(guest, 'menu')
  await click(guest, 'concede')
  await click(guest, 'concede')
  for (const page of pages) await page.waitForSelector('#frameOver')
  await snap(host,'winner')
  await click(host, 'rematch')
  await click(guest, 'rematch')
  await waitTurn(guest, 'Your turn')
  await score(['0','0','0','Red'])
  await guest.locator('#power').fill('70')
  await click(guest, 'shoot')
  await waitTurn(host, '')
  await waitTurn(guest, 'Your turn')
  await waitTurn(host, 'MAX to play')
  await score(['0','1','1','Colour'])
  await click(guest, 'menu')
  await click(guest, 'restart')
  for (const page of pages) await page.waitForSelector('#turn', { state: 'hidden' })
  assert.equal(await host.inputValue('#power'), '47')
  assert.ok(await host.isEnabled('#shoot'))
  for (const page of pages) assert.deepEqual((await plays(page)).slice(5), ['finish', online, 'quit'])
  console.log('Concession, rematch, alternate break, leave and local frame restoration passed')

  // Start another room from a replay, join manually and check local preferences.
  const replay = site + '?replay=fastest-147&shot=4'
  await host.goto(replay)
  await host.waitForSelector('#copyShot')
  await click(host, 'menu')
  await click(host, 'menuOptions')
  await host.check('input[value=pro]')
  await click(host, 'doneOptions')
  await click(host, 'menu')
  await click(host, 'menuOnline')
  // A transient failure loading the optional module should not force a reload.
  await host.route('**/api/multiplayer.js', route => route.fulfill({
    contentType: 'text/javascript', body: 'throw new Error("offline")',
  }), { times: 1 })
  await click(host, 'createRoom')
  await host.waitForSelector('#roomStatus.error')
  assert.ok(await host.isEnabled('#createRoom'))
  await click(host, 'createRoom')
  await host.waitForSelector('#copyInvite')
  const nextCode = await host.innerText('#roomCode')
  await guest.setViewportSize({ width: 568, height: 320 })
  await click(guest, 'menu')
  await click(guest, 'menuOnline')
  const fits = await guest.evaluate(() => {
    const lobby = document.getElementById('lobby')
    return lobby.scrollHeight <= lobby.clientHeight
  })
  assert.ok(fits)
  await guest.fill('#initials', '')
  await guest.fill('#inviteCode', '000000')
  await guest.press('#inviteCode', 'Enter')
  await guest.waitForSelector('#roomStatus.error')
  assert.match(await guest.innerText('#roomStatus'), /No room found/)
  await guest.fill('#inviteCode', nextCode.toLowerCase())
  await guest.press('#inviteCode', 'Enter')
  await waitTurn(guest, 'Host to play')
  await waitTurn(host, 'Your turn')
  assert.equal(host.url(), site)
  await click(guest, 'menu')
  await click(guest, 'menuOptions')
  assert.ok(await guest.isChecked('input[value=pro]'))
  assert.ok(await guest.isDisabled('input[value=club]'))
  assert.ok(await guest.isChecked('input[value=low]'))
  await guest.check('input[value=medium]')
  await guest.check('input[value=blue]')
  await click(guest, 'doneOptions')
  // Move the cue ball in the D from the overhead view, then send a shot with side.
  await click(host, 'camera')
  await click(host, 'camera')
  await painted(host)
  await host.mouse.move(334, 443)
  await host.mouse.down()
  await host.mouse.move(332, 383, { steps: 6 })
  await host.mouse.up()
  await host.locator('#tip').click({ position: { x: 40, y: 27 } })
  await host.locator('#power').fill('8')
  await guest.waitForFunction(() => window.lastAim?.x < 0 && window.lastAim.tip.x > .2 && window.lastAim.power === 8)
  await click(host, 'shoot')
  await waitTurn(guest, 'Your turn')
  await score(['0','4','0','Red'])
  await click(host, 'menu')
  await click(host, 'restart')
  await guest.waitForSelector('#turn', { state: 'hidden' })
  assert.equal(host.url(), replay)
  assert.equal(await host.innerText('#drillName'), 'Shot 4 / 36')
  assert.ok(await guest.isEnabled('input[value=club]'))
  assert.ok(await guest.isChecked('input[value=club]'))
  assert.ok(await guest.isChecked('input[value=blue]'))
  assert.ok(await guest.isChecked('input[value=medium]'))
  assert.equal(await host.getAttribute('canvas', 'data-quality'), 'high')
  assert.deepEqual(errors, [])
  console.log('Room lock, manual join, shared difficulty, personal cloth and replay restoration passed')
} finally {
  if (guestBrowser && guestBrowser !== browser) await guestBrowser.close()
  await browser.close()
}
