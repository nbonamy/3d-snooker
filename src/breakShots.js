import { ball, pockets, spots } from './physics.js'

// Millimetres in the broadcast view, +X left, +Z towards baulk.
// L and R are black-end corners, M is middle, Y and G the baulk corners.
const holes = { L: 4, R: 1, LM: 3, RM: 0, LY: 5, RG: 2 }

export function breakShots({ rows, reds, moves = {}, colours, finish, inOff, openingFreeBall = false }) {
  // The table renderer always expects the white, six colours and fifteen reds.
  const positions = Array.from({ length: 15 }, (_, j) => reds[j] ?? [0, 0])
  const firstColour = rows.findLastIndex(row => row[2] === 1) + 2
  let removed = 0, score = 0
  return rows.map(([x, z, value, pocket, time], i) => {
    const clearance = i >= firstColour
    const balls = [ball(0, x / 1000, z / 1000)]
    for (let v = 2; v <= 7; v++) {
      const pos = colours?.(i + 1, v)
      const b = pos ? ball(v, pos[0] / 1000, pos[1] / 1000) : ball(v, ...spots[v])
      b.down = clearance && v < value
      balls.push(b)
    }
    for (const [key, pos] of Object.entries(moves[i + 1] ?? {})) positions[key - 1] = pos
    for (const [j, [rx, rz]] of positions.entries()) {
      const b = ball(1, rx / 1000, rz / 1000)
      b.down = j < removed || j >= reds.length
      balls.push(b)
    }
    const target = value === 1 ? 7 + removed++ : value - 1
    const before = score
    const final = i === rows.length - 1
    const cuePocket = final && inOff ? pockets[holes[inOff]] : undefined
    // Keep the nominated colour as the physical target. It scores as a red.
    const freeBall = openingFreeBall && i === 0
    if (!cuePocket) score += freeBall ? 1 : value
    const next = final ? finish : rows[i + 1]
    const zone = cuePocket ? { x: cuePocket.x, z: cuePocket.z, radius: 0.13 }
      : { x: next[0] / 1000, z: next[1] / 1000, radius: 0.18 }
    return { balls, target, value, before, score, pocket: pockets[holes[pocket]], time, zone, final, cuePocket, clearance, freeBall }
  })
}
