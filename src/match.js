import { Frame } from './frame.js'
import { W, L, guideLengths } from './physics.js'

// Snapshots describe stationary balls. During a shot the same snapshot holds
// the starting layout and stroke, so both clients run the normal simulation.
export function packFrame(frame) {
  const { player, score, run, on, inHand, winner } = frame
  return { player, score: [...score], run, on, inHand, winner,
    balls: frame.balls.map(b => b.down ? null : [b.x, b.z]) }
}

const seat = n => n === 0 || n === 1
const count = n => Number.isSafeInteger(n) && n >= 0
const inside = (x, bound) => Number.isFinite(x) && Math.abs(x) <= bound
export function readFrame(data) {
  if (!data || !seat(data.player) || !(data.winner === null || seat(data.winner)) ||
      !Array.isArray(data.score) || data.score.length !== 2 || !data.score.every(count) ||
      !count(data.run) || typeof data.inHand !== 'boolean' ||
      !(data.on === null || (Number.isInteger(data.on) && data.on >= 1 && data.on <= 7)) ||
      !Array.isArray(data.balls) || data.balls.length !== 22) return null
  const frame = new Frame()
  const { player, score, run, on, inHand, winner } = data
  Object.assign(frame, { player, score: [...score], run, on, inHand, winner })
  for (const [i, p] of data.balls.entries()) {
    if (p === null) {
      if (i === 0 && winner === null) return null
      frame.balls[i].down = true
    } else {
      if (!Array.isArray(p) || p.length !== 2 || !inside(p[0], W + .1) || !inside(p[1], L + .1)) return null
      frame.balls[i].x = p[0]
      frame.balls[i].z = p[1]
    }
  }
  return frame
}

function controls(frame, input) {
  if (!input) return null
  const { x, z, angle, power, tip } = input
  if (!inside(angle, 1000) || !Number.isInteger(power) || power < 1 || power > 100 ||
      !Number.isFinite(tip?.x) || !Number.isFinite(tip.y) || Math.hypot(tip.x, tip.y) > 0.480001 ||
      !Number.isFinite(x) || !Number.isFinite(z)) return null
  const cue = frame.balls[0]
  if ((x !== cue.x || z !== cue.z) && !frame.place(x, z)) return null
  return { x, z, angle, power, tip: { x: tip.x, y: tip.y } }
}

export class Match {
  constructor(room, level, events) {
    this.room = room
    this.level = level
    this.events = events
    this.seat = room.isHost ? 0 : 1
    this.paused = true
  }

  get myTurn() {
    return !this.paused && !this.pending && this.current?.frame.player === this.seat &&
      !this.current.shot && this.current.frame.winner === null
  }

  start() {
    const room = this.room
    room.addEventListener('players', () => this.roster())
    room.addEventListener('reconnecting', () => this.roster())
    room.addEventListener('reconnected', () => this.roster())
    room.addEventListener('close', e => this.leave(e.detail))
    room.addEventListener('message', ({ detail }) => {
      if (detail.from === this.other?.id) this.receive(detail.data, 1 - this.seat)
    })
    if (!room.isHost) room.addEventListener('snapshot', e => this.restore(e.detail.data))
    this.roster()
  }

  roster() {
    if (this.closed) return
    const room = this.room
    const other = room.players.find(p => p.id !== room.id)
    if (this.other && this.other.id !== other?.id) return this.leave('guest-left')
    this.other = other
    const wasPaused = this.paused
    this.paused = !room.connected || !other?.connected
    if (this.paused) this.pending = false
    else if (wasPaused) {
      if (room.isHost) {
        try { if (!room.locked) room.lock() } catch (error) { return this.connectionError(error) }
        // The host keeps its live simulation over a short outage.
        if (this.current) this.publish(this.current)
        else this.newFrame(0, 0)
      } else if (room.snapshot) this.restore(room.snapshot.data)
    }
    this.events.status()
  }

  newFrame(turn, starter) {
    const frame = new Frame()
    frame.player = starter
    this.publish({ version: 1, turn, starter, level: this.level, frame: packFrame(frame),
      shot: null, result: '', again: null })
  }

  publish(next) {
    // The socket may close just before its close event. Keep the host's
    // accepted move locally so roster() can publish it again on recovery.
    try { this.room.publish(next) } catch (error) { this.connectionError(error) }
    this.restore(next)
  }

  connectionError(error) {
    if (error.message !== 'disconnected') return this.leave('connection-failed')
    this.paused = true
    this.pending = false
    this.events.status()
  }

  restore(data) {
    if (this.closed || !data || data.version !== 1 || !count(data.turn) || !seat(data.starter) ||
        typeof data.level !== 'string' || !Object.hasOwn(guideLengths, data.level) || !(data.again === null || seat(data.again)) ||
        typeof data.result !== 'string' || data.result.length > 100) return
    const prev = this.current
    if (prev && (data.turn < prev.turn || (data.turn === prev.turn && prev.shot))) return
    const frame = readFrame(data.frame)
    if (!frame) return
    const shot = controls(frame, data.shot)
    if (data.shot !== null && (!shot || frame.winner !== null)) return
    this.pending = false
    // A repeated checkpoint on reconnect must not reset an aim or a stroke.
    if (prev && data.turn === prev.turn && !shot && data.again === prev.again) return
    this.current = data
    this.events.state(frame, shot)
  }

  send(data) {
    try { this.room.send(data, this.other.id) } catch (error) {
      this.pending = false
      if (data.type !== 'aim' && error.message !== 'unavailable') this.connectionError(error)
    }
  }

  aim(input) {
    if (this.myTurn) this.send({ type: 'aim', turn: this.current.turn, input })
  }

  shoot(input) {
    if (this.myTurn) this.request('shot', input)
  }

  concede() { this.request('concede') }
  again() { this.request('again') }

  request(type, input) {
    if (!this.current || this.paused || this.pending) return
    const move = { type, turn: this.current.turn, input }
    if (this.room.isHost) this.receive(move, this.seat)
    else {
      this.pending = true
      this.send(move)
      this.events.status()
    }
  }

  receive(move, from) {
    const s = this.current
    if (this.closed || this.paused || !s || s.shot || move?.turn !== s.turn) return
    if (move.type === 'aim') {
      if (s.frame.player !== from || s.frame.winner !== null) return
      const input = controls(readFrame(s.frame), move.input)
      if (input) this.events.aim(input)
      return
    }
    if (!this.room.isHost) return
    if (s.frame.winner !== null) {
      if (move.type !== 'again' || s.again === from) return
      if (s.again === null) this.publish({ ...s, again: from })
      else this.newFrame(s.turn + 1, 1 - s.starter)
      return
    }
    if (move.type === 'concede') {
      this.publish({ ...s, turn: s.turn + 1, frame: { ...s.frame, winner: 1 - from }, result: 'Conceded' })
    } else if (move.type === 'shot' && s.frame.player === from) {
      const frame = readFrame(s.frame)
      const shot = controls(frame, move.input)
      if (shot) this.publish({ ...s, frame: packFrame(frame), shot, result: '' })
    }
  }

  settle(frame, result) {
    if (this.room.isHost && this.current?.shot && !this.closed)
      this.publish({ ...this.current, turn: this.current.turn + 1, frame: packFrame(frame), shot: null, result })
  }

  leave(reason = 'left') {
    if (this.closed) return
    this.closed = this.paused = true
    this.room.leave()
    this.events.close(reason)
  }
}
