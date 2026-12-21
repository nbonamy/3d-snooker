import test from 'node:test'
import assert from 'node:assert/strict'
import { masters } from '../src/masters.js'

test('2006 Masters decider starts with six reds and clears to 64', () => {
  const { shots } = masters
  assert.deepEqual(shots.map(s => s.score), [1,6,7,9,10,15,16,23,24,29,30,37,39,42,46,51,57,64])
  assert.equal(shots[0].balls.filter(b => b.value === 1 && !b.down).length, 6)
  assert.ok(shots.every(s => s.balls.length === 22))
  assert.equal(shots.at(-1).balls.filter(b => !b.down).length, 2)
  assert.ok(shots.at(-1).final)
})
