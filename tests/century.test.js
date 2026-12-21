import assert from 'node:assert/strict'
import test from 'node:test'
import { Replay } from '../src/replay.js'
import { century, shots } from '../src/century.js'
import { maximum } from '../src/maximum.js'
import { maximumAttempts } from './maximum-shots.js'
import { attempts } from './century-shots.js'
import { D, strike, Simulation, preview, launchSpeed } from '../src/physics.js'

test('the 134 has 36 selectable positions including the left-handed red and final in-off', () => {
  assert.equal(shots.length, 36)
  assert.equal(shots[26].before, 99)
  assert.equal(shots[26].score, 100)
  assert.deepEqual(shots.slice(-7).map(s => s.score), [114,116,119,123,128,134,134])
  for (const [i, shot] of shots.entries()) {
    const active = shot.balls.filter(b => !b.down)
    assert.equal(shot.balls[shot.target].value, shot.value)
    assert.equal(active.filter(b => b.value === 1).length, Math.max(0, 15 - Math.ceil(i / 2)))
    for (const [k, b] of active.entries())
      for (const a of active.slice(0,k)) assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>D)
    if (!shot.final) {
      assert.equal(shot.zone.x, shots[i+1].balls[0].x)
      assert.equal(shot.zone.z, shots[i+1].balls[0].z)
    }
  }
})

for (const [replay, controls] of [[century, attempts], [maximum, maximumAttempts]]) {
  test(replay.title + ' · every marked pot and leave is playable in the live solver', () => {
    const { shots } = replay
    assert.equal(controls.length, shots.length)
    for (const [i, [steps, power, x, y]] of controls.entries()) {
      const game = new Replay(replay, i)
      const white = game.balls[0]
      const centre = Math.atan2(game.target.x - white.x, white.z - game.target.z)
      const angle = centre + steps * 0.00012
      const scale = Math.min(1.3/54, 0.48 / Math.hypot(x,y))
      const tip = { x: x*scale, y: y*scale }
      const v = launchSpeed(power, tip)
      const guide = preview(game, angle, v, tip)
      assert.equal(guide.hit, game.target, 'guide on shot ' + (i+1))
      strike(white, angle, v, tip.x, tip.y)
      const sim = new Simulation(game.balls, (kind, v, b, pocket) => {
        if (kind === 'pot') b.pocket = pocket
      })
      for (let j = 0; j < 20 && !sim.done; j++) sim.advance(1)
      assert.ok(sim.done)
      const result = game.finish(sim)
      assert.ok(game.matched, 'shot ' + (i+1) + ' ' + result)
    }
  })
}

test('the right red, pocket and white finish all matter, and retry resets the layout', () => {
  const tryShot = (change) => {
    const game = new Replay(century, 0)
    const [white] = game.balls
    const sim = { first: game.target, pots: [game.target] }
    game.target.down = true
    game.target.pocket = game.shot.pocket
    white.x = game.zone.x
    white.z = game.zone.z
    change(game, sim, white)
    const verdict = game.finish(sim)
    assert.equal(game.played, true)
    assert.ok(!game.matched)
    return verdict
  }
  assert.equal(tryShot((g, sim) => { sim.first = g.balls[8] }), 'Wrong ball first')
  assert.equal(tryShot(g => { g.target.pocket = shots[2].pocket }), 'Wrong pocket')
  assert.equal(tryShot((g, sim) => sim.pots.push(g.balls[8])), 'Extra ball potted')
  assert.equal(tryShot((g, sim, white) => { white.down = true }), 'White went in')
  assert.match(tryShot((g, sim, white) => { white.z += 0.21 }), /outside/)
  assert.equal(new Replay(century, 0).target.down, false)
  assert.equal(new Replay(century, 0).balls[0].x, -0.758)
})
