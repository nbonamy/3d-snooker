import test from 'node:test'
import assert from 'node:assert/strict'
import { Drill, drills } from '../src/drills.js'
import { D, L, W, spots, Simulation, strike, launchSpeed } from '../src/physics.js'
import { mixedShots } from './mixed-shots.js'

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
    assert.equal(active.length, spec.reps ? 2 : spec.reds.length + (spec.redsOnly ? 1 : 7))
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

test('the ten red mix alternates long pots and controlled stops, including retries', () => {
  const game = new Drill(drills.find((d) => d.id === 'mix'))
  assert.equal(game.goal, 10)
  for (let i = 0; i < game.goal; i++) {
    assert.equal(!!game.zone, i % 2 === 1)
    if (game.zone) {
      game.saveShot()
      assert.match(pot(game, 1), /outside the ring/)
      assert.equal(game.progress, i)
      assert.equal(game.run, 0)
      Object.assign(game.balls[0], game.zone)
    }
    pot(game, 1)
    assert.equal(game.progress, i + 1)
  }
  assert.ok(game.complete)
})

test('centre line has only the white and fifteen reds covering pink, blue and brown', () => {
  const game = new Drill(drills.find((d) => d.id === 'centre'))
  const active = game.balls.filter((b) => !b.down)
  assert.equal(active.length, 16)
  assert.equal(active[0].value, 0)
  const reds = active.slice(1)
  assert.equal(reds[0].z, spots[6][1])
  assert.equal(reds[7].z, spots[5][1])
  assert.equal(reds[14].z, spots[4][1])
  for (const [i, b] of reds.entries()) {
    assert.equal(b.value, 1)
    assert.equal(b.x, 0)
    if (i % 7 !== 0) assert.ok(Math.abs(reds[i - 1].z + reds[i + 1].z - 2 * b.z) < 1e-10)
  }
  assert.equal(game.goal, 15)
  const pair = active.slice(1, 3)
  for (const b of pair) b.down = true
  game.finish({ first: pair[0], pots: pair })
  assert.equal(game.progress, 2)
  while (game.progress < 15) {
    assert.equal(game.on, 1)
    assert.equal(game.complete, false)
    assert.equal(pot(game, 1), '+1')
  }
  assert.equal(game.best, 15)
  assert.ok(game.complete)
})

test('one continuous clearance with a colour after the last red', () => {
  for (const spec of drills.filter((d) => !d.reps && !d.redsOnly)) {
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
      const [power, draw] = spec.id === 'mix' ? mixedShots[i] : [32, 0]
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
