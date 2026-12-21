import assert from 'node:assert/strict'
import test from 'node:test'
import { Replay, breaks } from '../src/replay.js'
import { century, shots } from '../src/century.js'
import { masters } from '../src/masters.js'
import { hurricane } from '../src/hurricane.js'
import { hendry } from '../src/hendry.js'
import { thorburn } from '../src/thorburn.js'
import { selby } from '../src/selby.js'
import { murphy } from '../src/murphy.js'
import { cases } from './replay-cases.js'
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

test('every break has its own video, progress and tested controls', () => {
  assert.deepEqual(new Set(cases.keys()), new Set(breaks))
  assert.equal(new Set(breaks.map(b => b.key)).size, breaks.length)
  assert.equal(new Set(breaks.map(b => b.video)).size, breaks.length)
})

for (const [replay, controls] of cases) {
  test(replay.title + ' · every marked pot and leave is playable in the live solver', () => {
    const { shots } = replay
    assert.equal(controls.length, shots.length)
    for (const [i, [steps, power, x, y]] of controls.entries()) {
      const game = new Replay(replay, i)
      const white = game.balls[0]
      const active = game.balls.filter(b => !b.down)
      assert.equal(game.balls.length, 22)
      assert.ok(active.includes(game.target))
      for (const [k,b] of active.entries()) {
        for (const a of active.slice(0,k)) assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>D, 'overlap on shot ' + (i+1))
      }
      if (i) {
        assert.ok(shots[i].time > shots[i-1].time)
        assert.equal(shots[i-1].zone.x, white.x)
        assert.equal(shots[i-1].zone.z, white.z)
      }
      const centre = Math.atan2(game.target.x - white.x, white.z - game.target.z)
      const angle = centre + steps * 0.00012
      const scale = Math.min(1.3/54, 0.48 / Math.hypot(x,y))
      const tip = { x: x*scale, y: y*scale }
      const v = launchSpeed(power, tip)
      const guide = preview(game, angle, v, tip)
      assert.equal(guide.hit, game.target, 'guide on shot ' + (i+1))
      strike(white, angle, v, tip.x, tip.y)
      const cushions = [], whiteRails = []
      const sim = new Simulation(game.balls, (kind, v, b, pocket) => {
        if (kind === 'pot') b.pocket = pocket
        if (kind === 'rail' && b === game.target) cushions.push(b.x)
        if (kind === 'rail' && b === white) whiteRails.push(b.x)
      })
      for (let j = 0; j < 20 && !sim.done; j++) sim.advance(1)
      assert.ok(sim.done)
      if (replay === masters && i === 10) {
        assert.equal(cushions.length, 1)
        assert.ok(cushions[0] < -0.85, 'last red doubles off the right cushion')
      }
      if (replay === hurricane && i === 5) {
        assert.equal(game.shot.score, 18)
        assert.equal(whiteRails.length, 2)
        assert.ok(whiteRails[0] > 0.85 && whiteRails[1] < -0.85)
        assert.ok(Math.hypot(white.x - game.zone.x, white.z - game.zone.z) < 0.03)
      }
      const result = game.finish(sim)
      assert.ok(game.matched, 'shot ' + (i+1) + ' ' + result)
      if (replay === thorburn && i === 0) {
        assert.ok(cushions[0] < -0.85, 'the first red rebounds across the black end')
        assert.ok(!game.target.down)
        assert.deepEqual(sim.pots, [game.balls[game.shot.plant]])
        const next = game.continuePlay()
        assert.equal(next.index, 1)
        assert.equal(next.balls[shots[8].target], game.target)
        assert.ok(next.balls[7].down)
      }
      if (replay === selby && i === 7) {
        assert.equal(whiteRails.length, 1)
        const pink = game.balls[5]
        const filmed = shots[i+1].balls[5]
        assert.ok(shots[i].balls[5].z < -0.8 && pink.z > 0.2)
        assert.ok(Math.hypot(pink.x - filmed.x, pink.z - filmed.z) < 0.08)
        assert.ok(Math.hypot(white.x - game.zone.x, white.z - game.zone.z) < 0.08)
      }
      if (replay === murphy && (i === 23 || i === 29)) {
        assert.equal(whiteRails.length, 1)
        assert.ok(whiteRails[0] < -0.85, 'screw back off the right cushion')
        assert.ok(Math.hypot(white.x - game.zone.x, white.z - game.zone.z) < 0.03)
      }
      if (replay === hendry && i === 7) {
        const next = game.continuePlay()
        const lastRed = next.balls[shots[28].target]
        const filmed = shots[28].balls[shots[28].target]
        assert.ok(Math.hypot(lastRed.x - filmed.x, lastRed.z - filmed.z) < 0.03)
        assert.equal(next.balls[0], white)
        assert.ok(!next.target.down)
      }
    }
  })
}

test('Thorburn’s opening fluke needs the right red first and a different red to drop', () => {
  const game = new Replay(thorburn, 0)
  const plant = game.balls[game.shot.plant]
  assert.equal(game.finish({ first: plant, pots: [] }), 'Wrong ball first')
  game.target.down = true
  game.target.pocket = game.shot.pocket
  assert.equal(game.finish({ first: game.target, pots: [game.target] }), 'Missed plant')
  assert.equal(game.continuePlay().index, 1)
})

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
