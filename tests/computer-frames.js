import assert from 'node:assert/strict'
import { Frame } from '../src/frame.js'
import { chooseShot } from '../src/computer.js'
import { Simulation, strike, launchSpeed } from '../src/physics.js'

const count = Number(process.env.FRAMES ?? 1)
const times = []
for (const level of ['casual', 'club', 'expert']) {
  for (let i = 0; i < count; i++) {
    // Both seats play every ball through to the last black. Keep a reproducible
    // stream of decision and stroke errors for investigating difficult leaves.
    let seed = 421 + i
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    const frame = new Frame()
    frame.player = i % 2
    let shots = 0, fouls = 0, highest = 0, visits = 1
    while (frame.winner === null) {
      assert.ok(++shots <= 180, level + ' stalled at ' + JSON.stringify(frame))
      const start = performance.now()
      const { x, z, angle, power, tip } = chooseShot(frame, level, random)
      times.push(performance.now() - start)
      if (frame.inHand) assert.ok(frame.place(x, z))
      else assert.deepEqual([x, z], [frame.balls[0].x, frame.balls[0].z])
      assert.ok(Number.isInteger(power) && power > 0 && power <= 100)
      assert.ok(Math.hypot(tip.x, tip.y) <= .48)
      strike(frame.balls[0], angle, launchSpeed(power, tip), tip.x, tip.y)
      const sim = new Simulation(frame.balls)
      const hz = [24, 60, 144][shots % 3]
      for (let n = 0; !sim.done && n < 45 * hz; n++) sim.advance(1 / hz)
      assert.ok(sim.done)
      const player = frame.player
      const result = frame.finish(sim)
      if (result.startsWith('Foul')) fouls++
      if (player !== frame.player) visits++
      highest = Math.max(highest, frame.run)
      for (const b of frame.balls) assert.ok(Number.isFinite(b.x) && Number.isFinite(b.z))
    }
    assert.equal(frame.on, 7)
    assert.ok(frame.score[frame.winner] > frame.score[1 - frame.winner])
    assert.ok(frame.balls.every(b => b.down || b.value === 7 || !b.value))
    console.log(level, 421 + i, frame.score.join('–'), { shots, visits, highest, fouls })
  }
}
times.sort((a, b) => a - b)
console.log(times.length, 'shots, median / p95 planning time (ms)', ...[.5, .95].map(p => Math.round(times[Math.floor(p * times.length)])))
