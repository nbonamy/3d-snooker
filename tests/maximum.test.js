import assert from 'node:assert/strict'
import test from 'node:test'
import { maximum } from '../src/maximum.js'
import { D, spots } from '../src/physics.js'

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
