import test from 'node:test'
import assert from 'node:assert/strict'
import { ball, strike, preview, Simulation, rack, W, L, R, pockets } from '../src/physics.js'

function run(balls, hz = 60, time = 40) {
  const sim = new Simulation(balls)
  for (let i = 0; i < time * hz && !sim.done; i++) sim.advance(1 / hz)
  return sim
}
test('sliding centre hit rolls at 5/7 initial speed at transition', () => {
  let a = ball(0, 0, 0)
  strike(a, 0, 2)
  run([a], 600, 0.293)
  assert.ok(Math.abs(a.vz + 10 / 7) < 0.004)
  assert.equal(a.b, a.vz)
})
test('follow, stun and draw separate after a straight contact', () => {
  const results = [0.48, 0, -0.48].map((top) => {
    let a = ball(0, 0, 0)
    strike(a, 0, 3, 0, top)
    run([a, ball(1, 0, -0.09)], 600, 0.36)
    return a.vz
  })
  assert.ok(results[0] < -0.6 && Math.abs(results[1]) < 0.13 && results[2] > 0.5, results.join())
})
test('spin throws an object ball and reverses the cushion kick', () => {
  for (const sign of [-1, 1]) {
    let a = ball(0, 0, 0),
      b = ball(1, 0, -0.12)
    strike(a, 0, 2, 0.4 * sign)
    run([a, b], 600, 0.09)
    assert.ok(sign * b.vx < -0.01)
    a = ball(0, 0, -L + 0.15)
    strike(a, 0, 2, 0.4 * sign)
    run([a], 600, 0.11)
    assert.ok(a.vz > 1.25 && a.vz < 1.8 && a.vx * sign > 0.12)
  }
})
test('all pockets take slow rolls, firm shots and fast straight shots', () => {
  for (const { x, z } of pockets)
    for (const speed of [0.19, 1, 6]) {
      const len = Math.hypot(x, z),
        dx = x / len,
        dz = z / len
      const a = ball(0, x - 0.146 * dx, z - 0.146 * dz)
      a.vx = a.a = speed * dx
      a.vz = a.b = speed * dz
      run([a])
      assert.ok(a.down, JSON.stringify({ x, z, speed, a }))
    }
})
test('a grazing hit rebounds off the rounded side jaw', () => {
  const a = ball(0, W - 0.13, 0.06)
  strike(a, Math.PI / 2, 1.3)
  run([a], 600, 0.3)
  assert.ok(!a.down && a.vx < 0 && Math.abs(a.vz) > 0.1)
})
for (const speed of [2.4, 5, 8])
  test('break at ' + speed + ' m/s reproduces at 24, 60 and 144 Hz', () => {
    let baseline
    for (const hz of [24, 60, 144]) {
      let balls = rack()
      strike(balls[0], -0.033, speed, 0.17, -0.1)
      const sim = run(balls, hz)
      assert.equal(sim.first?.value, 1)
      assert.ok(sim.done)
      for (const a of balls) if (!a.down) assert.ok(Math.abs(a.x) < W + 0.1 && Math.abs(a.z) < L + 0.1)
      baseline ??= balls
      assert.deepEqual(balls, baseline)
    }
  })

// Mathavan et al., Sports Engineering (2014), tables 1 and 2.
// Approach with natural roll. Sample both velocities as slip ends.
test('five tracked snooker cuts: speed and object exit direction', () => {
  const cuts = [
    [1.539, 33.83, 0.816, 0.836, 32.2],
    [1.032, 26.36, 0.52, 0.629, 25.07],
    [1.364, 40.52, 0.925, 0.7, 38.62],
    [1.731, 46.5, 1.275, 0.787, 44.38],
    [0.942, 18.05, 0.365, 0.581, 17.15],
  ]
  for (const [speed, deg, cue, object, theory] of cuts) {
    const t = (deg * Math.PI) / 180
    const a = ball(0, 0, 0.0015),
      b = ball(1, 2 * R * Math.sin(t), -2 * R * Math.cos(t))
    strike(a, 0, speed, 0, 0.4)
    const sim = new Simulation([a, b])
    const rolling = new Map()
    for (let i = 0; i < 300; i++) {
      sim.tick(0.0015 / speed)
      for (const o of [a, b])
        if (sim.first && !rolling.has(o) && o.vx === o.a && o.vz === o.b) rolling.set(o, { ...o })
    }
    const p = rolling.get(a),
      q = rolling.get(b)
    assert.ok(Math.abs(Math.hypot(p.vx, p.vz) / cue - 1) < 0.15)
    assert.ok(Math.abs(Math.hypot(q.vx, q.vz) / object - 1) < 0.06)
    const exit = (Math.atan2(q.vx, -q.vz) * 180) / Math.PI
    assert.ok(Math.abs(exit - deg) < 2.2)
    assert.ok(Math.abs(exit - theory) < 0.05)
  }
})
test('side spin decay and rolling resistance', () => {
  const a = ball(0, 0, 0.5)
  a.s = 44 * R
  a.vx = a.a = 0.35
  const s = run([a], 60, 1)
  assert.ok(Math.abs(a.s / R - 22) < 0.01)
  s.advance(3)
  assert.ok(s.done && Math.abs(a.x - 0.35 ** 2 / (2 * 0.112)) < 0.001)
})
test('a rolling ball rebounds at the experimental effective cushion speed', () => {
  const a = ball(0, 0, -L + R + 0.001)
  a.vz = a.b = -0.65
  run([a], 600, 1 / 600)
  assert.ok(Math.abs(a.vz / 0.65 - 0.818) < 0.005)
})
test('pure roll orientation tracks distance in radians', () => {
  const a = ball(0, 0, 0)
  a.vx = a.a = 0.5
  run([a], 60, 0.1)
  assert.ok(Math.abs(a.rotation[2] + Math.sin(a.x / (2 * R))) < 1e-8)
})
test('a slow roll can hang just shy of the side pocket', () => {
  const a = ball(0, W - 0.06, 0)
  a.vx = a.a = 0.102
  run([a])
  assert.ok(!a.down && a.x > W - 0.02 && a.x < W - 0.008)
})

test('guide stops at the actual resting point when a side and draw shot falls short', () => {
  const balls = rack()
  const speed = 0.14 + 7.86 * 0.22 ** 1.5
  const shot = (x, y) => preview({ balls, on: 1 }, -0.0492, speed, { x, y })
  assert.equal(shot(0, 0).hit?.value, 1)
  assert.equal(shot(0.48, 0).hit?.value, 1)
  const guide = shot(0.45, -0.12)
  assert.equal(guide.hit, undefined)
  assert.ok(guide.stopped)
  assert.deepEqual(balls, rack())
  strike(balls[0], -0.0492, speed, 0.45, -0.12)
  const sim = run(balls)
  assert.equal(sim.first, undefined)
  assert.ok(Math.hypot(guide.x - balls[0].x, guide.z - balls[0].z) < 1e-8)
})

test('preview agrees with play on first contact at varied power, tip and frame rate', () => {
  for (const hz of [24, 60, 144])
    for (const speed of [0.7, 1, 2.4, 8])
      for (const [x, y] of [[-0.48, 0], [0.3, 0.28], [0.4, -0.24]]) {
        const balls = rack()
        const guide = preview({ balls, on: 1 }, -0.0492, speed, { x, y })
        strike(balls[0], -0.0492, speed, x, y)
        const sim = new Simulation(balls)
        while (!sim.first && !sim.done) sim.advance(1 / hz)
        assert.equal(guide.hit, sim.first)
      }
})

test('preview follows the real pocket opening past the rectangular cushion bounds', () => {
  const balls = [ball(0, W - 0.35, 0)]
  const guide = preview({ balls, on: 1 }, Math.PI / 2, 1.4, { x: 0.3, y: 0 })
  assert.ok(guide.x > W - R && guide.x < W)
  assert.ok(!guide.hit && !guide.stopped)
})

test('audio receives the fraction of approach speed normal to the ball at impact', () => {
  for (const degrees of [0, 30, 75]) {
    const cue = ball(0, 0, 0.3)
    const object = ball(1, 2 * R * Math.sin(degrees * Math.PI / 180), 0)
    strike(cue, 0, 2)
    const hits = []
    const sim = new Simulation([cue, object], (kind, speed, a, b, fullness) => {
      if (kind === 'hit') hits.push(fullness)
    })
    sim.advance(0.25)
    assert.equal(hits.length, 1)
    assert.ok(Math.abs(hits[0] - Math.cos(degrees * Math.PI / 180)) < 0.0001)
  }
})
