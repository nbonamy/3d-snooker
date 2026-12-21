import assert from 'node:assert/strict'
import test from 'node:test'
import { maximum } from '../src/maximum.js'
import { D, spots, Simulation, launchSpeed, strike } from '../src/physics.js'
import { Replay } from '../src/replay.js'

test('shot four screws back past the reds and off the long cushion with straight draw', () => {
  for (const power of [61, 64, 66]) {
    const game = new Replay(maximum, 3)
    const [white] = game.balls
    const black = game.target
    const angle = Math.atan2(black.x - white.x, white.z - black.z) - 4 * 0.001
    const tip = { x: 0, y: -0.48 }
    strike(white, angle, launchSpeed(power, tip), tip.x, tip.y)
    const contacts = []
    const sim = new Simulation(game.balls, (kind, speed, b, other) => {
      if (kind === 'pot') b.pocket = other
      if (kind === 'hit') contacts.push(other.value)
      if (kind === 'rail' && b === white) contacts.push(b.x < -0.85 ? 'long' : 'other')
    })
    sim.advance(10)
    assert.ok(sim.done)
    assert.deepEqual(contacts, [7, 'long'])
    assert.match(game.finish(sim), /Shot matched/)
  }
})

test('1997 maximum follows fifteen red-black pairs and clears the colours for 147', () => {
  const { shots } = maximum
  assert.deepEqual(shots.map(s => s.value), [...Array(15).fill([1, 7]).flat(), 2, 3, 4, 5, 6, 7])
  let score = 0
  for (const [i, shot] of shots.entries()) {
    assert.equal(shot.before, score)
    score += shot.value
    assert.equal(shot.score, score)
    assert.equal(shot.balls[shot.target].value, shot.value)
    assert.equal(shot.balls[shot.target].down, false)
    const active = shot.balls.filter(b => !b.down)
    assert.equal(active.length, 22 - Math.min(15, Math.ceil(i / 2)) - Math.max(0, i - 30))
    for (const [k, b] of active.entries())
      for (const a of active.slice(0, k)) assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>D, 'overlap on shot ' + (i+1))
    if (i) {
      assert.ok(shot.time > shots[i-1].time)
      assert.equal(shots[i-1].zone.x, shot.balls[0].x)
      assert.equal(shots[i-1].zone.z, shot.balls[0].z)
    }
  }
  assert.notEqual(shots[1].balls[6].x, spots[7][0])
  assert.equal(shots[2].balls[6].x, spots[7][0])
  assert.equal(shots[25].score, 104)
  assert.equal(shots.at(-1).score, 147)
  assert.ok(shots.at(-1).final)
  assert.ok(!shots.at(-1).cuePocket)
})
