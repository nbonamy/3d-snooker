import { chromium } from 'playwright'
import assert from 'node:assert/strict'

// Meter the final Web Audio signal in Chromium, including the mute control.
// Testing virtual time would skip the part where the samples actually play.
const browser = await chromium.launch({ args: ['--enable-gpu', '--enable-unsafe-swiftshader'] })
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
      window.eventsPlayed.push({ time: when, slot: offset / 0.25 })
      return start.call(this, when, offset, duration)
    }
  })
  await page.goto(process.env.SITE ?? 'http://127.0.0.1:4298/')
  await page.waitForSelector('#shoot:enabled')
  await page.locator('#power').fill('70')
  await page.click('#shoot')
  await page.waitForSelector('#shoot:disabled')
  await page.waitForSelector('#shoot:enabled', { timeout: 20000 })
  const result = await page.evaluate(() => {
    function peak(from, to) {
      return Math.max(0, ...window.levels.filter(l => l.time >= from && l.time <= to).map(l => l.peak))
    }
    const impact = (min, max) => window.eventsPlayed.find(e => e.slot >= min && e.slot <= max).time
    const cue = impact(0, 2), hit = impact(3, 6), rail = impact(7, 9), pot = impact(10, 11)
    return {
      cue: peak(cue, cue + 0.1),
      roll: peak(cue + 0.24, hit - 0.04),
      pack: peak(hit, hit + 0.12),
      rail: peak(rail, rail + 0.13),
      // The next ball contact is about 75 ms after the pocket drop.
      pot: peak(pot, pot + 0.065),
      maximum: peak(0, Infinity),
      idle: peak(window.meter.context.currentTime - 0.2, Infinity),
    }
  })
  console.log(result)
  for (const kind of ['cue', 'pack', 'rail', 'pot']) assert.ok(result[kind] > 0.02, 'Missing ' + kind)
  assert.ok(result.rail < result.cue * 0.075, 'Rail too loud')
  assert.ok(result.pot < result.cue * 0.25, 'Pocket too loud')
  assert.ok(result.maximum < 1, 'Break clips')
  assert.ok(result.roll > 0 && result.roll < result.cue / 50, 'Roll should be faint')
  assert.equal(result.idle, 0)
  await page.click('#practice')
  await page.click('#drill-long')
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
