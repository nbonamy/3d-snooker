import { chromium, webkit } from 'playwright'
import { openGame } from './game-page.js'
import assert from 'node:assert/strict'

// Meter the final Web Audio signal, including the mute control.
// Testing virtual time would skip the part where the samples actually play.
const browser = process.env.WEBKIT === '1' ? await webkit.launch() :
  await chromium.launch({ args: ['--enable-gpu', '--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (node, ...ports) {
      if (node === this.context.destination && !window.meter) {
        const meter = window.meter = this.context.createAnalyser()
        connect.call(this, meter)
        const pcm = new Float32Array(meter.fftSize)
        window.levels = []
        setInterval(() => {
          meter.getFloatTimeDomainData(pcm)
          window.levels.push({ time: meter.context.currentTime, peak: Math.max(...pcm, -Math.min(...pcm)) })
        }, 12)
      }
      return connect.call(this, node, ...ports)
    }
    const start = AudioBufferSourceNode.prototype.start
    window.eventsPlayed = []
    AudioBufferSourceNode.prototype.start = function (when, offset, duration) {
      window.bank ??= this.buffer
      window.eventsPlayed.push({ time: when, slot: offset / 0.25 })
      return start.call(this, when, offset, duration)
    }
  })
  await openGame(page)
  await page.waitForSelector('#shoot:enabled')
  await page.locator('#power').fill('70')
  await page.click('#shoot')
  await page.waitForSelector('#shoot:disabled')
  await page.waitForSelector('#shoot:enabled', { timeout: 20000 })
  const result = await page.evaluate(() => {
    function peak(from, to) {
      return Math.max(...window.levels.filter(l => l.time >= from && l.time <= to).map(l => l.peak))
    }
    const impact = (min, max) => window.eventsPlayed.find(e => e.slot >= min && e.slot <= max).time
    const cue = impact(0, 2), hit = impact(3, 6), rail = impact(7, 9), pot = impact(10, 11)
    // At a power threshold the gain barely changes. Compare the energy
    // of adjacent cue samples, since the same peak can hide a weak strike.
    const pcm = window.bank.getChannelData(0), length = window.bank.sampleRate / 4
    const cueDb = [0, 1, 2].map(i => {
      const samples = pcm.subarray(i * length, (i + 1) * length)
      return 10 * Math.log10(samples.reduce((sum, x) => sum + x * x, 0) / length)
    })
    return {
      cueDb,
      cue: peak(cue, cue + 0.1),
      // Allow the 250 ms cue sample and analyser window to clear.
      travel: peak(cue + 0.32, hit - 0.04),
      pack: peak(hit, hit + 0.12),
      rail: peak(rail, rail + 0.13),
      // The next ball contact is about 75 ms after the pocket drop.
      pot: peak(pot, pot + 0.065),
      maximum: peak(0, Infinity),
      idle: peak(window.meter.context.currentTime - 0.2, Infinity),
    }
  })
  console.log(result)
  for (const i of [1, 2])
    assert.ok(Math.abs(result.cueDb[i] - result.cueDb[i - 1]) < 1.5, 'Abrupt change in cue loudness')
  for (const kind of ['cue', 'pack', 'pot']) assert.ok(result[kind] > 0.02, 'Missing ' + kind)
  assert.ok(result.rail > 0.01, 'Missing rail')
  assert.ok(result.rail < result.cue * 0.024, 'Rail too loud')
  assert.ok(result.pot < result.cue * 0.25, 'Pocket too loud')
  assert.ok(result.maximum < 1, 'Break clips')
  assert.equal(result.travel, 0, 'Ball travel should be silent between impacts')
  assert.equal(result.idle, 0)
  await page.click('#practice')
  await page.click('#drill-mix')
  await page.click('#shoot')
  await page.waitForTimeout(540)
  await page.click('#sound')
  await page.waitForTimeout(700)
  const muted = await page.evaluate(() => Math.max(...window.levels.slice(-20).map(l => l.peak)))
  assert.ok(muted < 0.00001, 'Muted shot still audible')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
