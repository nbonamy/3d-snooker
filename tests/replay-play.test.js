import test from 'node:test'
import assert from 'node:assert/strict'
import { Replay } from '../src/replay.js'
import { century } from '../src/century.js'
import { spots } from '../src/physics.js'

function pot(game, ...pots) {
  game.saveShot()
  for (const b of pots) {
    b.down = true
    b.pocket = game.shot.pocket
  }
  return game.finish({ first: pots[0], pots })
}

test('continue keeps the actual leave and disturbed reds, even outside the zone', () => {
  const game = new Replay(century, 0)
  const [white] = game.balls
  game.saveShot()
  white.x = 0.48
  white.z = 0.72
  game.balls[8].z = -0.5
  game.target.down = true
  game.target.pocket = game.shot.pocket
  assert.match(game.finish({ first: game.target, pots: [game.target] }), /outside/)
  const next = game.continuePlay()
  assert.equal(next.index, 1)
  assert.deepEqual(next.balls, game.balls)
  assert.equal(next.target.value, 5)
  assert.equal(next.balls[8].z, -0.5)
  assert.equal(next.balls[0].x, 0.48)
  assert.notEqual(new Replay(century, 1).balls[0].x, 0.48)
  // Retry on a subsequent shot restores the player's own starting position.
  const before = structuredClone(next.balls)
  next.saveShot()
  next.balls[0].x = -0.5
  next.finish({ first: null, pots: [] })
  assert.deepEqual(next.retryShot().balls, before)
})

test('a miss keeps the same target wherever it rolled, including on the last black', () => {
  const game = new Replay(century, 35)
  game.saveShot()
  game.target.z += 0.11
  game.balls[0].x = 0.33
  assert.equal(game.finish({ first: game.target, pots: [] }), 'Missed pot')
  const next = game.continuePlay()
  assert.equal(next.index, 35)
  assert.equal(next.target.z, game.target.z)
  assert.equal(next.balls[0].x, 0.33)
  pot(next, next.target)
  assert.equal(next.continuePlay(), null)
})

test('a different red stays down and its place in the sequence uses the spare red', () => {
  const game = new Replay(century, 0)
  const spare = structuredClone(game.target)
  assert.equal(pot(game, game.balls[8]), 'Wrong ball first')
  const colour = game.continuePlay()
  assert.equal(colour.index, 1)
  assert.deepEqual(colour.balls.filter(b => !b.down), game.balls.filter(b => !b.down))
  pot(colour, colour.target)
  const red = colour.continuePlay()
  assert.equal(red.index, 2)
  assert.deepEqual(red.target, spare)
  assert.equal(red.balls.filter(b => b.value === 1 && !b.down).length, 14)
  assert.equal(red.balls[4].down, false)
  assert.deepEqual([red.balls[4].x, red.balls[4].z], spots[5])
})

test('multiple reds skip missing targets and scratches give a movable white in the D', () => {
  const game = new Replay(century, 26)
  pot(game, game.target, game.balls[21], game.balls[0])
  const colour = game.continuePlay()
  assert.ok(colour.inHand && !colour.balls[0].down)
  assert.ok(colour.place(0, 1.15))
  pot(colour, colour.target)
  const yellow = colour.continuePlay()
  assert.equal(yellow.index, 30)
  assert.equal(yellow.inHand, false)
  pot(yellow, yellow.target)
  const green = yellow.continuePlay()
  assert.equal(green.target.value, 3)
  assert.ok(green.balls[1].down)
  assert.equal(green.balls[0].z, 1.15)
})

test('a previous scratch cannot count towards the final in-off', () => {
  const game = new Replay(century, 35)
  const white = game.balls[0]
  white.down = true
  white.pocket = game.shot.cuePocket
  game.finish({ first: null, pots: [white] })
  const next = game.continuePlay()
  assert.ok(next.inHand)
  assert.match(pot(next, next.target), /Missed the in-off/)
  assert.ok(!next.matched)
})
