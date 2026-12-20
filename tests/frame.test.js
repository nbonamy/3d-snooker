import test from 'node:test'
import assert from 'node:assert/strict'
import { Frame } from '../src/frame.js'
import { spots, baulk, arc } from '../src/physics.js'

function shot(f, first, ...pots) {
  const balls = f.balls.filter((o) => !o.down)
  const sim = { first: balls.find((o) => o.value === first), pots: [] }
  for (const v of pots) {
    const o = balls.find((o) => o.value === v && !o.down)
    o.down = true
    sim.pots.push(o)
  }
  f.finish(sim)
}
test('147, including the colour after the last red', () => {
  let f = new Frame()
  for (let i = 0; i < 15; i++) {
    shot(f, 1, 1)
    assert.equal(f.on, null)
    shot(f, 7, 7)
  }
  for (let i = 2; i <= 7; i++) {
    assert.equal(f.on, i)
    shot(f, i, i)
  }
  assert.equal(f.winner, 0)
  assert.equal(f.score[0], 147)
})
test('multiple reds, blocked spot and in-off', () => {
  let f = new Frame()
  shot(f, 1, 1, 1)
  Object.assign(f.balls[10], { x: 0, z: 0 })
  shot(f, 5, 5)
  assert.deepEqual(f.score, [7, 0])
  assert.equal(f.balls[4].z, spots[5][1] - 0.053)
  shot(f, 7, 0, 1)
  assert.deepEqual(f.score, [7, 7])
  assert.equal(f.player, 1)
  assert.ok(f.inHand && !f.balls[0].down)
  assert.ok(!f.place(0, baulk + arc + 0.01))
})
test('last black foul tie respots black for sudden death', () => {
  let f = new Frame()
  f.on = 7
  f.score = [7, 0]
  for (const b of f.balls) b.down = b.value !== 7 && b.value !== 0
  shot(f, 0, 0, 7)
  assert.deepEqual(f.score, [7, 7])
  assert.ok(f.inHand)
  shot(f, 7, 7)
  assert.equal(f.winner, 1)
})
