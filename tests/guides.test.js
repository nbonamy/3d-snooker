import test from 'node:test'
import assert from 'node:assert/strict'
import { ball, D, launchSpeed, preview, guideLengths, L, R, Simulation, strike } from '../src/physics.js'

const tip = { x: 0, y: 0 }
const pathLength = path => path.slice(1).reduce((sum, p, i) =>
  sum + Math.hypot(p.x - path[i].x, p.z - path[i].z), 0)

test('a diagonal grazing cut keeps its first contact with side and draw', () => {
  const angle = 0.71, dx = Math.sin(angle), dz = -Math.cos(angle)
  const tip = { x: 0.22, y: -0.3 }
  for (const sign of [-1, 1]) {
    const offset = sign * (D - 0.00005)
    const cue = ball(0, -dx, -dz)
    const red = ball(1, dz * offset, -dx * offset)
    const balls = [cue, ball(7, 0.7, 0.6), red]
    const guide = preview({ balls, on: 1 }, angle, 3, tip, guideLengths.easy)
    strike(cue, angle, 3, tip.x, tip.y)
    const sim = new Simulation(balls)
    sim.advance(0.5)
    assert.equal(sim.first, red)
    assert.equal(guide.hit, sim.first)
  }
})

test('both outgoing guides shorten by level without disturbing the live shot', () => {
  const balls = [ball(0, 0, 0.4), ball(1, 0.032, 0)]
  const original = structuredClone(balls)
  const guides = Object.values(guideLengths).map(level => preview({ balls, on: 1 }, 0, 4, tip, level))
  assert.equal(guides.pop(), null)
  for (const key of ['white', 'target']) {
    const [easy, club, hard] = guides.map(g => pathLength(g[key]))
    assert.ok(easy > 0.95 && club > 0.25 && club <= 0.401 && hard > 0.08 && hard <= 0.141)
  }
  assert.deepEqual(balls, original)
})

test('Club shortens the target line with cue travel, independently of power', () => {
  for (const [travel, limit] of [[0.25, 0.32], [1, 0.2], [2, 0.4 / 3], [3, 0.1]]) {
    const balls = [ball(0, 0, 1.65), ball(1, 0, 1.65 - travel - D)]
    for (const speed of [2, 6]) {
      const guide = preview({ balls, on: 1 }, 0, speed, tip, guideLengths.club)
      assert.equal(guide.hit, balls[1])
      assert.ok(Math.abs(pathLength(guide.target) - limit) < 1e-6, 'cue travel ' + travel)
      assert.equal(guide.target.at(-1).stopped, false)
    }
  }
})

test('Club measures a cut to contact, keeping the white path and true stop markers', () => {
  // The white reaches the ghost ball at the origin after travelling one metre.
  const x = 0.032
  const balls = [ball(0, 0, 1), ball(1, x, -Math.sqrt(D * D - x * x))]
  const shot = (speed, level) => preview({ balls, on: 1 }, 0, speed, tip, level)
  const guide = shot(3, guideLengths.club)
  assert.ok(Math.abs(pathLength(guide.target) - 0.2) < 1e-6)
  assert.ok(Math.abs(pathLength(guide.white) - 0.4) < 0.001)
  const soft = shot(0.8, guideLengths.club)
  assert.ok(soft.target.at(-1).stopped)
  assert.deepEqual(soft.target, shot(0.8, guideLengths.easy).target)
})

test('short guide gives no distant contact, foul or stopping information', () => {
  const balls = [ball(0, 0, 1), ball(2, 0, 0)]
  const line = preview({ balls, on: 1 }, 0, 3, tip, guideLengths.hard)
  assert.ok(line.partial)
  assert.equal(line.hit, undefined)
  assert.equal(line.legal, undefined)
  assert.ok(Math.abs(line.z - 0.5) < 1e-6)
  assert.ok(preview({ balls, on: 1 }, 0, 0.2, tip, guideLengths.hard).stopped)
})

test('long predictions stop at another ball, a cushion or the actual resting point', () => {
  const balls = [ball(0, 0, 0.4), ball(1, 0, 0), ball(1, 0, -0.8)]
  const end = speed => preview({ balls, on: 1 }, 0, speed, tip, guideLengths.easy).target.at(-1).z
  assert.ok(Math.abs(end(4) + 0.8 - D) < 0.002)
  balls[2].down = true
  assert.ok(Math.abs(end(4) + L - R) < 0.002)
  assert.ok(end(0.55) > -0.5)
})

test('Easy follows a cut with side and draw to the pocket and the white’s resting place', () => {
  const balls = [ball(0, 0, 0.42), ball(1, 0.025, 0)]
  const spin = { x: 0.18, y: -0.38 }
  const guide = preview({ balls, on: 1 }, 0, 2, spin, guideLengths.easy)
  assert.ok(guide.white.at(-1).stopped)
  assert.ok(!guide.target.at(-1).stopped)
  strike(balls[0], 0, 2, spin.x, spin.y)
  const sim = new Simulation(balls)
  sim.advance(20)
  assert.ok(sim.done && balls[1].down && !balls[0].down)
  for (const [i, path] of [guide.white, guide.target].entries()) {
    const end = path.at(-1)
    assert.ok(Math.hypot(end.x - balls[i].x, end.z - balls[i].z) < 0.002)
  }
})

test('Easy follows the selected power and only marks actual stops', () => {
  const balls = [ball(0, 0, 1.6), ball(1, 0, 1.2)]
  const shot = speed => preview({ balls, on: 1 }, 0, speed, tip, guideLengths.easy)
  const short = shot(0.15)
  assert.ok(short.stopped && !short.hit && short.z > 1.5)
  const soft = shot(0.68)
  assert.ok(soft.target.at(-1).stopped && soft.white.at(-1).stopped)
  const hard = shot(4)
  assert.ok(!hard.target.at(-1).stopped)
  assert.ok(Math.abs(hard.target.at(-1).z + L - R) < 0.002)
  assert.ok(pathLength(hard.target) > 2.4)
  balls.push(ball(1, 0, 0.95))
  assert.ok(!shot(4).target.at(-1).stopped)
  for (const level of [guideLengths.hard, guideLengths.club])
    assert.ok(!preview({ balls: balls.slice(0, 2), on: 1 }, 0, 4, tip, level).target.at(-1).stopped)
})

test('both stop markers match a soft cut played at 30, 60 and 144 Hz', () => {
  for (const hz of [30, 60, 144]) {
    const balls = [ball(0, 0, 0.4), ball(1, 0.032, 0)]
    const guide = preview({ balls, on: 1 }, 0, 0.85, tip, guideLengths.easy)
    strike(balls[0], 0, 0.85)
    const sim = new Simulation(balls)
    while (!sim.done) sim.advance(1 / hz)
    for (const [i, path] of [guide.white, guide.target].entries()) {
      const end = path.at(-1)
      assert.ok(end.stopped)
      assert.ok(Math.hypot(end.x - balls[i].x, end.z - balls[i].z) < 0.002)
    }
  }
})

test('follow on a cut near the black cushion agrees with the live rebound point', () => {
  // Overhead reference: about 31 cm to the cushion, with the black to the left.
  const aim = -Math.atan2(212, 303)
  const normal = -1.195
  for (const hz of [30, 60, 144]) {
    const railX = (power, y) => {
      const white = ball(0, 0.019 - 0.8 * Math.sin(aim), -1.45 + 0.8 * Math.cos(aim))
      const red = ball(1, 0.019 + D * Math.sin(normal), -1.45 - D * Math.cos(normal))
      const balls = [white, red, ball(7, -0.278, -L + R)]
      const tip = { x: 0, y }
      const speed = launchSpeed(power, tip)
      const guide = preview({ balls, on: 1 }, aim, speed, tip, guideLengths.easy)
      const end = guide.white.at(-1)
      assert.ok(Math.abs(end.z + L - R) < 0.001)
      let x
      const sim = new Simulation(balls, (kind, v, b) => {
        if (kind === 'rail' && b === white) x ??= white.x
      })
      strike(white, aim, speed, 0, y)
      for (let i = 0; i < 3 * hz && x === undefined; i++) sim.advance(1 / hz)
      assert.ok(Math.abs(x - end.x) < 0.001)
      return x
    }
    // With time to acquire natural roll the two lines nearly coincide.
    assert.ok(Math.abs(railX(42, 0.48) - railX(42, 0)) < 0.002)
    // With a firmer stroke the centre hit is still sliding at contact.
    assert.ok(railX(60, 0.48) < railX(60, 0) - 0.015)
  }
})
