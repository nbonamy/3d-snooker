import test from 'node:test'
import assert from 'node:assert/strict'
import { Frame } from '../src/frame.js'
import { D, Simulation, ball, baulk, launchSpeed, strike } from '../src/physics.js'
import { chooseShot } from '../src/computer.js'

function setup(on, ...layout) {
  const frame = new Frame()
  frame.on = on
  frame.inHand = false
  frame.balls = layout.map(args => ball(...args))
  return frame
}

function play(frame, level = 'expert', random = () => 0.5) {
  const before = structuredClone(frame)
  const { x, z, angle, power, tip } = chooseShot(frame, level, random)
  assert.deepEqual(structuredClone(frame), before, 'planning moved a ball or changed the score')
  assert.ok(Number.isFinite(angle))
  assert.ok(Number.isInteger(power) && power >= 1 && power <= 100)
  assert.ok(Math.hypot(tip.x, tip.y) <= 0.48)
  if (frame.inHand) assert.ok(frame.place(x, z))
  else assert.deepEqual([x, z], [frame.balls[0].x, frame.balls[0].z])
  const events = []
  strike(frame.balls[0], angle, launchSpeed(power, tip), tip.x, tip.y)
  const sim = new Simulation(frame.balls, kind => events.push(kind))
  sim.advance(45)
  assert.ok(sim.done)
  return { sim, events, result: frame.finish(sim) }
}

for (const level of ['casual', 'club', 'expert']) {
  test(level + ' breaks off the pack and returns the white to baulk', () => {
    const frame = new Frame()
    const { sim } = play(frame, level)
    assert.equal(sim.first?.value, 1)
    assert.equal(frame.player, 1)
    assert.deepEqual(frame.score, [0, 0])
    assert.ok(frame.balls[0].z > baulk)
    assert.ok(frame.balls.filter(b => b.value === 1 && b.z < -0.85).length >= 12)
  })

  test(level + ' pots a routine cut with a centre-of-distribution stroke', () => {
    const frame = setup(5, [0, -.62, .28], [5, 0, 0], [6, 0, -.8], [7, 0, -1.5])
    play(frame, level)
    assert.equal(frame.run, 5)
    assert.equal(frame.on, 6)
  })
}

test('expert takes black when pink would only force a tie', () => {
  const frame = setup(null, [0, 0, -.36], [6, -.35, -.99], [7, .39, -1.16],
    [2, .292, 1], [3, -.292, 1], [4, 0, 1], [5, 0, 0])
  frame.score = [0, 33]
  play(frame)
  assert.equal(frame.run, 7)
  assert.equal(frame.on, 2)
  assert.equal(frame.balls.find(b => b.value === 7).down, false)
})

test('expert escapes a snooker via a cushion without conceding a foul', () => {
  const frame = setup(1, [0, 0, .8], [5, 0, .46], [1, 0, -.68], [7, 0, -1.4])
  const { events, result, sim } = play(frame)
  assert.equal(events[0], 'rail')
  assert.equal(sim.first?.value, 1)
  assert.doesNotMatch(result, /Foul/)
})

test('expert uses the D for a re-spotted black and wins the frame', () => {
  const frame = setup(7, [0, .158, baulk + .082], [7, 0, -1.46])
  frame.inHand = true
  frame.score = [61, 61]
  play(frame)
  assert.equal(frame.winner, 0)
  assert.equal(frame.run, 7)
})

test('planning is repeatable with a fixed source of stroke error', () => {
  const frame = new Frame()
  const plan = random => chooseShot(frame, 'club', random)
  assert.deepEqual(plan(() => .44), plan(() => .44))
  assert.notDeepEqual(plan(() => .44), plan(() => .61))
})

test('one snooker needed on pink changes an easy pot into a safety', () => {
  const opening = () => setup(6, [0, -.62, .28], [6, 0, 0], [7, 0, -1.46])
  const attack = opening()
  attack.score = [41, 53]
  play(attack)
  assert.equal(attack.run, 6)

  const defence = opening()
  defence.score = [41, 55]
  const { sim, result } = play(defence)
  assert.equal(result, 'End of visit')
  assert.equal(sim.first?.value, 6)
  assert.equal(defence.on, 6)
  assert.deepEqual(defence.score, [41, 55])
  const [white, pink] = defence.balls
  assert.ok(Math.hypot(white.x - pink.x, white.z - pink.z) > 1.5)
})

test('expert can leave both edges of the pink hidden behind black', () => {
  const frame = setup(6, [0, -.62, .34], [6, 0, 0], [7, .5, -1.46])
  frame.score = [41, 55]
  const { result } = play(frame)
  assert.equal(result, 'End of visit')
  const [cue, pink, black] = frame.balls
  const distance = b => Math.hypot(b.x - cue.x, b.z - cue.z)
  const angle = b => Math.atan2(b.x - cue.x, cue.z - b.z)
  const separation = Math.abs(angle(pink) - angle(black))
  assert.ok(distance(black) < distance(pink))
  assert.ok(separation + Math.asin(D / distance(pink)) < Math.asin(D / distance(black)))
})

test('expert declines a long, risky red and leaves black across the return', () => {
  const frame = setup(1, [0, -.68, 1.61], [1, -.22, -.32], [7, 0, -1.46], [6, 0, -.89], [5, 0, 0])
  const { result } = play(frame)
  assert.equal(result, 'End of visit')
  const [cue, red, black] = frame.balls
  assert.ok(cue.x > black.x && black.x > red.x)
  assert.ok(cue.x - red.x > 1.2)
  const fraction = (black.x - cue.x) / (red.x - cue.x)
  assert.ok(Math.abs(cue.z + fraction * (red.z - cue.z) - black.z) < D)
})
