import test from 'node:test'
import assert from 'node:assert/strict'
import { Drill, drills } from '../src/drills.js'
import { D, L, W, Simulation, strike, launchSpeed } from '../src/physics.js'

function pot(game, value) {
  const b = game.balls.find((o) => !o.down && o.value === value)
  b.down = true
  b.pocket = { z: 0 }
  return game.finish({ first: b, pots: [b] })
}

test('drill layouts preserve ball slots and keep every active ball clear', () => {
  for (const spec of drills) {
    const game = new Drill(spec)
    assert.equal(game.balls.length, 22)
    const active = game.balls.filter((b) => !b.down)
    assert.equal(active.length, spec.reps ? 2 : spec.reds.length + 7)
    for (const [i, b] of active.entries()) {
      assert.ok(Math.abs(b.x) < W && Math.abs(b.z) < L)
      for (const a of active.slice(0, i)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > D)
    }
  }
})

test('in-off restores the shot and breaks the streak without losing progress', () => {
  const game = new Drill(drills.find((d) => d.id === 'blue'))
  pot(game, 5)
  const before = structuredClone(game.balls)
  game.saveShot()
  const cue = game.balls[0]
  cue.x = 0.8
  cue.down = true
  const blue = game.balls.find((b) => b.value === 5)
  game.finish({ first: blue, pots: [cue] })
  assert.equal(game.progress, 1)
  assert.equal(game.run, 0)
  assert.equal(game.best, 1)
  assert.deepEqual(game.balls, before)
  assert.equal(game.shots, 2)
})

test('stop shot requires both a red and a controlled finish', () => {
  const game = new Drill(drills.find((d) => d.id === 'stop'))
  pot(game, 1)
  assert.equal(game.progress, 0)
  Object.assign(game.balls[0], game.zone)
  pot(game, 1)
  assert.equal(game.progress, 1)
})

test('one continuous clearance with a colour after the last red', () => {
  for (const spec of drills.filter((d) => !d.reps)) {
    const game = new Drill(spec)
    for (const red of spec.reds) {
      pot(game, 1)
      assert.equal(game.on, null)
      pot(game, 7)
    }
    for (let n = 2; n <= 7; n++) {
      assert.equal(game.on, n)
      pot(game, n)
    }
    assert.equal(game.best, 27 + spec.reds.length * 8)
    assert.ok(game.complete)
    assert.equal(game.progress, game.goal)
  }
})

test('all sixteen individual shots can be completed using the game physics', () => {
  for (const spec of drills.filter((d) => d.reps)) {
    const game = new Drill(spec)
    for (let i = 0; i < game.goal; i++) {
      const cue = game.balls[0]
      const obj = game.balls.find((b) => !b.down && b.value === game.on)
      const aim = Math.atan2(obj.x - cue.x - (spec.id === 'blue' ? D : 0), cue.z - obj.z)
      const [power, draw] = game.zone ? [[46, 8], [42, 17], [49, 12], [53, 12], [58, 12]][i] : [32, 0]
      game.saveShot()
      const tip = { x: 0, y: -draw * 1.3 / 54 }
      strike(cue, aim, launchSpeed(power, tip), 0, tip.y)
      const sim = new Simulation(game.balls, (kind, v, b, pocket) => {
        if (kind === 'pot') b.pocket = pocket
      })
      for (let t = 0; t < 30 && !sim.done; t++) sim.advance(1)
      assert.ok(sim.done)
      const feedback = game.finish(sim)
      assert.equal(game.progress, i + 1, spec.name + ' ' + feedback)
    }
    assert.ok(game.complete)
  }
})
