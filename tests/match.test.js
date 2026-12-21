import test from 'node:test'
import assert from 'node:assert/strict'
import { Match, readFrame, packFrame } from '../src/match.js'
import { Frame } from '../src/frame.js'
import { baulk, launchSpeed, Simulation, strike } from '../src/physics.js'

const players = [
  { id: 'p1', connected: true, name: 'ACE' },
  { id: 'p2', connected: true, name: 'MAX' },
]
const signal = (room, type, detail) => room.dispatchEvent(new CustomEvent(type, { detail }))
function seat(index) {
  return Object.assign(new EventTarget(), {
    players: structuredClone(players), id: players[index].id, hostId: 'p1',
    isHost: index === 0, connected: true, maxPlayers: 2,
    lock() { this.locked = true },
    publish(data) {
      assert.ok(this.isHost)
      assert.ok(Buffer.byteLength(JSON.stringify(data)) < 16000)
      this.snapshot = { data: structuredClone(data) }
      this.peer.snapshot = structuredClone(this.snapshot)
      signal(this.peer, 'snapshot', this.peer.snapshot)
      signal(this, 'snapshot', this.snapshot)
    },
    send(data, to) {
      assert.equal(to, this.peer.id)
      signal(this.peer, 'message', { from: this.id, data: structuredClone(data) })
    },
    leave() { this.connected = false; signal(this, 'close', 'left') },
  })
}
function pair() {
  const rooms = [seat(0), seat(1)]
  const views = [{}, {}]
  const matches = rooms.map((room, i) => {
    room.peer = rooms[1 - i]
    return new Match(room, i ? 'easy' : 'club', {
      state(frame, shot) { Object.assign(views[i], { frame, shot }) },
      aim(input) { views[i].aim = input },
      status() {},
      close(reason) { views[i].closed = reason },
    })
  })
  for (const match of matches) match.start()
  return { rooms, views, host: matches[0], guest: matches[1] }
}
function controls({ balls }, power = 70) {
  return { x: balls[0].x, z: balls[0].z, angle: -0.0492, power, tip: { x: 0, y: 0 } }
}
function settle(host, { frame, shot }) {
  strike(frame.balls[0], shot.angle, launchSpeed(shot.power, shot.tip), shot.tip.x, shot.tip.y)
  const sim = new Simulation(frame.balls)
  sim.advance(45)
  assert.ok(sim.done)
  host.settle(frame, frame.finish(sim))
}

test('two seats, one turn, shared difficulty, legal hand placement and a scoring break', () => {
  const { rooms, views, host, guest } = pair()
  assert.ok(rooms[0].locked && host.myTurn && !guest.myTurn)
  assert.equal(guest.current.level, 'club')
  const input = controls(views[0].frame)
  guest.shoot(input)
  host.shoot({ ...input, x: .6 })
  assert.ok(!views[0].shot && !views[1].shot)
  host.aim({ ...input, x: .05, z: baulk + .1 })
  assert.equal(views[1].aim.x, .05)
  host.shoot(input)
  assert.deepEqual(views[0].shot, views[1].shot)
  assert.ok(!host.myTurn && !guest.myTurn)
  settle(host, views[0])
  assert.deepEqual(views[0].frame, views[1].frame)
  assert.deepEqual(views[1].frame.score, [1, 0])
  assert.equal(views[1].frame.on, null)
  assert.ok(host.myTurn)
})

test('the host rejects duplicate, stale, out-of-turn and malformed inputs', () => {
  const { rooms, views, host, guest } = pair()
  const input = controls(views[0].frame, 5)
  const move = { type: 'shot', turn: 0, input }
  rooms[1].send(move, 'p1')
  assert.ok(!views[0].shot)
  host.shoot(input)
  settle(host, views[0])
  assert.ok(guest.myTurn)
  assert.deepEqual(views[1].frame.score, [0, 4])
  rooms[1].send(move, 'p1')
  move.turn = 1
  signal(rooms[0], 'message', { from: 'unknown', data: move })
  const legal = controls(views[1].frame, 25)
  for (const bad of [null, {}, input, { ...legal, x: 2 }, { ...legal, tip: { x: 1, y: 1 } },
    { ...legal, angle: Infinity }, { ...legal, power: '40' }, { ...legal, power: 101 }])
    rooms[1].send({ ...move, input: bad }, 'p1')
  assert.ok(!views[0].shot)
  guest.shoot(legal)
  const accepted = host.current
  rooms[1].send({ ...move, input: legal }, 'p1')
  assert.equal(host.current, accepted)
  assert.ok(views[0].shot)
  settle(host, views[0])
  assert.equal(host.current.turn, 2)
  assert.deepEqual(views[0].frame, views[1].frame)
})

test('a disconnect pauses play, recovery keeps the shot and leaving closes both seats', () => {
  const { rooms, host, guest, views } = pair()
  host.shoot(controls(views[0].frame, 5))
  const playing = views[1].frame
  rooms[1].connected = false
  rooms[0].players[1].connected = false
  signal(rooms[1], 'reconnecting')
  signal(rooms[0], 'players')
  assert.ok(host.paused && guest.paused)
  rooms[1].connected = true
  rooms[0].players[1].connected = true
  signal(rooms[0], 'players')
  signal(rooms[1], 'reconnected')
  assert.ok(!host.paused && !guest.paused)
  assert.equal(views[1].frame, playing)
  settle(host, views[0])
  assert.ok(guest.myTurn)
  rooms[0].players.pop()
  signal(rooms[0], 'players')
  assert.equal(views[0].closed, 'guest-left')
  assert.equal(rooms[0].connected, false)
})

test('a socket closing at settlement resends the score exactly once after reconnect', () => {
  const { rooms, host, guest, views } = pair()
  host.shoot(controls(views[0].frame, 70))
  const publish = rooms[0].publish
  // The socket has started closing, but its close event has not fired yet.
  rooms[0].publish = () => { throw new Error('disconnected') }
  settle(host, views[0])
  assert.ok(host.paused && !host.closed)
  assert.ok(views[1].shot)
  rooms[0].publish = publish
  signal(rooms[0], 'reconnected')
  assert.equal(guest.current.turn, 1)
  assert.deepEqual(guest.current.frame.score, [1, 0])
  assert.deepEqual(guest.current, host.current)
  assert.ok(host.myTurn)
})

test('concession ends play, and a rematch needs both votes and alternates the break', () => {
  const { host, guest, views } = pair()
  guest.concede()
  assert.equal(views[0].frame.winner, 0)
  assert.ok(!host.myTurn && !guest.myTurn)
  host.again()
  host.again()
  assert.equal(views[1].frame.winner, 0)
  guest.again()
  assert.ok(guest.myTurn)
  assert.equal(views[0].frame.winner, null)
  assert.deepEqual(views[1].frame.score, [0, 0])
})

test('a final black, an in-off and a re-spotted black produce matching results for both seats', () => {
  for (const [power, opponent, score, winner] of [
    [20, 54, [57, 54], 0],
    [35, 54, [50, 61], 1],
    [20, 57, [57, 57], null],
  ]) {
    const { host, guest, views } = pair()
    const f = new Frame()
    f.inHand = false
    f.on = 7
    f.score = [50, opponent]
    for (const ball of f.balls) {
      if (ball.value === 0) Object.assign(ball, { x: .43, z: 0 })
      else if (ball.value === 7) Object.assign(ball, { x: .74, z: 0 })
      else ball.down = true
    }
    host.publish({ ...host.current, turn: 32, frame: packFrame(f) })
    host.shoot({ ...controls(f, power), angle: Math.PI / 2 })
    settle(host, views[0])
    assert.deepEqual(views[0].frame, views[1].frame)
    assert.deepEqual(guest.current.frame.score, score)
    assert.equal(guest.current.frame.winner, winner)
    if (winner === null) {
      assert.ok(host.myTurn && guest.current.frame.inHand)
      assert.ok(views[1].frame.balls.some(b => b.value === 7 && !b.down))
    } else assert.ok(!host.myTurn && !guest.myTurn)
  }
})

test('snapshots restore a playable frame and reject invalid positions and scores', () => {
  const f = new Frame()
  f.balls.at(-1).down = true
  const data = packFrame(f)
  assert.deepEqual(packFrame(readFrame(data)), data)
  assert.equal(readFrame({ ...data, score: [-1, 0] }), null)
  assert.equal(readFrame({ ...data, player: 2 }), null)
  assert.equal(readFrame({ ...data, balls: [] }), null)
  data.balls[2] = [NaN, 0]
  assert.equal(readFrame(data), null)
})
