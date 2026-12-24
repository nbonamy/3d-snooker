// SI units. X right, -Z up-table. a,b are the no-slip velocity
// corresponding to the horizontal angular velocity, s is R * omegaY.
export const R = 0.02625,
  D = 2 * R,
  W = 0.889,
  L = 1.7845,
  baulk = L - 0.737,
  arc = 0.292
export const spots = [
  [0.158, baulk + 0.082],
  null,
  [arc, baulk],
  [-arc, baulk],
  [0, baulk],
  [0, 0],
  [0, -L / 2],
  [0, 0.324 - L],
]
export const pockets = [],
  rails = []
for (const side of [-1, 1]) {
  pockets.push({ x: side * (W + 0.052), z: 0, r: 0.06 })
  for (const end of [-1, 1]) {
    pockets.push({ x: side * (W + 0.035), z: end * (L + 0.035), r: 0.064 })
    // Cushion nose polylines also define the rendered profiles. Round
    // into the side pocket and sweep diagonally into the corner.
    const edge = []
    for (let i = 12; i >= 0; i--) {
      const t = (i * Math.PI) / 24
      edge.push([side * (W + 0.053 * (1 - Math.cos(t))), end * (0.106 - 0.053 * Math.sin(t))])
    }
    const corner = []
    for (let i = 0; i <= 12; i++) {
      const t = (i * Math.PI) / 36
      corner.push([0.06 * (1 - Math.cos(t)), 0.06 * Math.sin(t) - 0.114])
    }
    corner.push([0.072, -0.038])
    rails.push(edge.concat(corner.map(([u, v]) => [side * (W + u), end * (L + v)])))
    if (side === 1) {
      const half = corner.map(([u, v]) => [W + v, end * (L + u)])
      rails.push(
        half
          .map(([x, z]) => [-x, z])
          .reverse()
          .concat(half),
      )
    }
  }
}

const segments = rails.flatMap((path) =>
  path.slice(1).map(([x, z], i) => {
    const [ox, oz] = path[i],
      dx = x - ox,
      dz = z - oz
    return {
      ox,
      oz,
      dx,
      dz,
      inv: 1 / (dx * dx + dz * dz),
      left: Math.min(x, ox) - R,
      right: Math.max(x, ox) + R,
      top: Math.min(z, oz) - R,
      bottom: Math.max(z, oz) + R,
    }
  }),
)

export function ball(value, x, z) {
  return { value, x, z, vx: 0, vz: 0, a: 0, b: 0, s: 0, down: false, rotation: [0, 0, 0, 1] }
}
export function rack() {
  const balls = spots.flatMap((p, i) => (p ? [ball(i, ...p)] : []))
  for (let row = 0; row < 5; row++)
    for (let i = 0; i <= row; i++)
      balls.push(
        ball(1, (i - row / 2) * (D + 0.00004), -L / 2 - D - 0.001 - row * (D + 0.00004) * Math.sqrt(0.75)),
      )
  return balls
}
export function launchSpeed(power, tip) {
  // Power controls cue speed. For a fixed stroke, an eccentric hit also
  // accelerates rotation (I = 2/5 mR²). Normalise the impulse to a centre
  // hit with the same restitution, a 142 g ball and a 510 g cue.
  const centreSpeed = 0.14 + 7.86 * (power / 100) ** 1.5
  const massRatio = 142 / 510
  const offsetSquared = tip.x ** 2 + tip.y ** 2
  return centreSpeed * (1 + massRatio) / (1 + massRatio + 2.5 * offsetSquared)
}

export function strike(o, angle, speed, side = 0, top = 0) {
  o.vx = Math.sin(angle) * speed
  o.vz = -Math.cos(angle) * speed
  o.a = 2.5 * top * o.vx
  o.b = 2.5 * top * o.vz
  o.s = 2.5 * side * speed
}
const clamp = (v, l, h) => Math.max(l, Math.min(v, h))

const slideFriction = 1.962
function cloth(o, dt) {
  const x = o.vx - o.a,
    z = o.vz - o.b,
    slip = Math.hypot(x, z)
  // I = 2/5 m R². A sliding impulse changes slip by 7/2 times
  // its linear effect. Stop exactly at rolling, including within a tick.
  if (slip > 0) {
    const t = Math.min(dt, slip / (3.5 * slideFriction))
    const k = (slideFriction * t) / slip
    o.vx -= x * k
    o.vz -= z * k
    o.a += 2.5 * x * k
    o.b += 2.5 * z * k
    dt -= t
  }
  if (dt > 0) {
    const v = Math.hypot(o.vx, o.vz)
    const k = v ? Math.max(0, 1 - (0.112 * dt) / v) : 0
    o.a = o.vx *= k
    o.b = o.vz *= k
  }
}

function collide(p, q, dt, contact, emit) {
  const dx = q.x - p.x,
    dz = q.z - p.z,
    rr = dx * dx + dz * dz
  if (rr >= D * D || !rr) return 0
  // Rewind up to one substep to the actual tangent point. Taking
  // the normal after overlap systematically overcuts fast, thin shots.
  const u = p.vx - q.vx,
    v = p.vz - q.vz
  const dot = u * dx + v * dz,
    vv = u * u + v * v
  const rewind = dot > 0 ? Math.min(dt, (D * D - rr) / (Math.sqrt(dot * dot + vv * (D * D - rr)) + dot)) : 0
  const rx = dx + u * rewind,
    rz = dz + v * rewind
  const d = Math.hypot(rx, rz),
    x = rx / d,
    z = rz / d
  const gap = (D - d) / 2
  p.x -= gap * x
  p.z -= gap * z
  q.x += gap * x
  q.z += gap * z
  const speed = u * x + v * z
  if (speed <= 0) return 0
  if (contact) {
    contact.x = p.x - p.vx * rewind
    contact.z = p.z - p.vz * rewind
  }
  const j = 0.945 * speed
  // Relative surface velocity at the contact, including vertical slip.
  const along = v * x - u * z - p.s - q.s,
    vertical = -(p.a + q.a) * x - (p.b + q.b) * z
  const slip = Math.hypot(along, vertical)
  const mu = 0.05
  const k = Math.min(1 / 7, (mu * j) / (slip || 1)),
    t = k * along,
    h = 2.5 * k * vertical
  const ix = x * j - z * t,
    iz = z * j + x * t
  p.vx -= ix
  p.vz -= iz
  q.vx += ix
  q.vz += iz
  p.x -= ix * rewind
  p.z -= iz * rewind
  q.x += ix * rewind
  q.z += iz * rewind
  for (const o of [p, q]) {
    o.s += 2.5 * t
    o.a += h * x
    o.b += h * z
  }
  if (speed > 0.015) emit?.('hit', speed, p, q, speed / Math.sqrt(vv))
  return speed
}

function cushion(o) {
  let dist = R * R,
    x,
    z
  for (const e of segments) {
    if (o.x < e.left || o.x > e.right || o.z < e.top || o.z > e.bottom) continue
    const u = o.x - e.ox,
      v = o.z - e.oz
    const t = clamp((u * e.dx + v * e.dz) * e.inv, 0, 1)
    const dx = t * e.dx - u,
      dz = t * e.dz - v,
      r = dx * dx + dz * dz
    if (r < dist) {
      dist = r
      x = dx
      z = dz
    }
  }
  if (dist === R * R) return 0
  const d = Math.sqrt(dist)
  x /= d
  z /= d
  o.x -= (R - d) * x
  o.z -= (R - d) * z
  const speed = o.vx * x + o.vz * z
  if (speed <= 0) return 0
  // Raised rubber nose. Effective restitution includes bed losses.
  const h = 0.29,
    c = Math.sqrt(1 - h * h)
  const j = speed * (1.84 - 0.035 * Math.min(speed, 5))
  const slip = o.vz * x - o.vx * z + h * (o.b * x - o.a * z) - c * o.s
  const t = clamp(slip / 3.5, -0.14 * j, 0.14 * j)
  o.vx -= j * x - t * z
  o.vz -= j * z + t * x
  o.s += 2.5 * t * c
  o.a -= 2.5 * h * (j * x - t * z)
  o.b -= 2.5 * h * (j * z + t * x)
  return speed
}

// Integrate a world-space angular velocity into a unit quaternion.
function rotate(o, dt) {
  const w = Math.hypot(o.a, o.b, o.s)
  if (!w) return
  const angle = (w * dt) / (2 * R),
    k = Math.sin(angle) / w
  const x = k * o.b,
    y = k * o.s,
    z = -k * o.a,
    c = Math.cos(angle)
  const q = o.rotation,
    [u, v, r, t] = q
  q[0] = c * u + x * t + y * r - z * v
  q[1] = c * v + y * t + z * u - x * r
  q[2] = c * r + z * t + x * v - y * u
  q[3] = c * t - x * u - y * v - z * r
}

const step = 1 / 600
const substeps = (speed) => Math.max(1, Math.ceil((speed * step) / 0.0015))

// The live shot and the guide take identical steps up to the first event.
function travel(o, dt, emit) {
  o.s -= clamp(o.s, -22 * R * dt, 22 * R * dt)
  if (!o.vx && !o.vz && !o.a && !o.b) return
  o.x += dt * o.vx
  o.z += dt * o.vz
  cloth(o, dt)
  if (Math.abs(o.x) < W - R && Math.abs(o.z) < L - R) return
  for (const p of pockets) {
    if ((o.x - p.x) ** 2 + (o.z - p.z) ** 2 < p.r * p.r) {
      o.down = true
      emit?.('pot', Math.hypot(o.vx, o.vz), o, p)
      return true
    }
  }
  const impact = cushion(o)
  if (impact > 0.01) emit?.('rail', impact, o)
  return impact > 0
}

export class Simulation {
  constructor(balls, emit = () => {}) {
    this.balls = balls
    this.emit = emit
    this.pots = []
    this.acc = 0
    this.done = false
  }
  advance(seconds) {
    this.acc += seconds
    while (this.acc + 1e-12 >= step && !this.done) {
      this.acc -= step
      let fastest = 0
      for (const o of this.balls) if (!o.down) fastest = Math.max(fastest, Math.hypot(o.vx, o.vz))
      const n = substeps(fastest)
      for (let i = 0; i < n; i++) this.tick(step / n)
      this.done = !this.balls.some((o) => !o.down && (o.vx || o.vz || o.a || o.b || o.s))
    }
  }
  tick(dt) {
    const balls = this.balls
    for (const o of balls) {
      if (o.down) continue
      rotate(o, dt)
      travel(o, dt, this.emit)
      if (o.down) this.pots.push(o)
    }
    for (let i = 0; i < balls.length; i++) {
      const p = balls[i]
      if (p.down) continue
      for (let k = i + 1; k < balls.length; k++) {
        const q = balls[k]
        if (q.down || Math.abs(q.x - p.x) >= D || Math.abs(q.z - p.z) >= D) continue
        const speed = collide(p, q, dt, null, this.emit)
        if (speed > 0 && i === 0) this.first ??= q
      }
    }
  }
}

// Guide limits in metres, independent of shot speed and scoring.
export const guideLengths = {
  easy: { incoming: Infinity, outgoing: Infinity },
  club: { incoming: Infinity, outgoing: 0.4, targetHalfDistance: 1 },
  hard: { incoming: 0.5, outgoing: 0.14 },
  pro: null,
}

// Sample four segments through sliding (draw or follow can bend the path),
// then a straight roll. End each prediction at its next contact or rest.
function outgoing(o, start, blockers, limit) {
  const path = [{ x: start.x, z: start.z }]
  function end(stopped = false) {
    path.push({ x: o.x, z: o.z, stopped })
    return path
  }
  const sliding = Math.hypot(o.vx - o.a, o.vz - o.b) / (3.5 * slideFriction)
  let time = 0
  limit -= Math.hypot(o.x - start.x, o.z - start.z)
  while (o.vx || o.vz || o.a || o.b) {
    const dt = step / substeps(Math.hypot(o.vx, o.vz))
    const { x, z } = o
    if (travel(o, dt)) return end()
    const distance = Math.hypot(o.x - x, o.z - z)
    if (distance >= limit) {
      o.x = x + (o.x - x) * limit / distance
      o.z = z + (o.z - z) * limit / distance
      return end()
    }
    limit -= distance
    if (blockers.some(b => (b.x - o.x) ** 2 + (b.z - o.z) ** 2 < D * D)) return end()
    time += dt
    if (sliding && path.length <= 4 && time >= sliding * path.length / 4)
      path.push({ x: o.x, z: o.z })
  }
  return end(true)
}

// Stationary object balls need no integration. Only copy a ball when the
// cue ball gets close enough to test the contact impulse.
export function preview(frame, angle, speed, tip, limits, rebounds = 0) {
  if (limits === null) return null
  const [cue, ...objects] = frame.balls
  const p = ball(0, cue.x, cue.z)
  strike(p, angle, speed, tip.x, tip.y)
  // The white travels straight until first contact. Check perpendicular
  // distance once instead of testing every ball at every simulation step.
  // Keep the full set for the curved paths after impact.
  const dx = Math.sin(angle), dz = -Math.cos(angle)
  // Cushion escapes can change direction. Keep every live ball in that case.
  const candidates = objects.filter(o => !o.down &&
    (rebounds || Math.abs((o.x - cue.x) * dz - (o.z - cue.z) * dx) <= D + 1e-8))
  const line = { legal: true }
  while (p.vx || p.vz || p.a || p.b) {
    const n = substeps(Math.hypot(p.vx, p.vz))
    const dt = step / n
    for (let i = 0; i < n; i++) {
      const reachedRail = travel(p, dt)
      if (limits && limits.incoming !== Infinity && Math.hypot(p.x - cue.x, p.z - cue.z) > limits.incoming)
        return {
          x: cue.x + dx * limits.incoming,
          z: cue.z + dz * limits.incoming,
          partial: true,
        }
      if (reachedRail && (p.down || rebounds-- <= 0)) return { ...line, x: p.x, z: p.z }
      for (const hit of candidates) {
        if (Math.abs(hit.x - p.x) >= D || Math.abs(hit.z - p.z) >= D) continue
        const q = { ...hit }
        if (!collide(p, q, dt, line)) continue
        line.hit = hit
        line.legal = frame.on === null ? hit.value > 1 : hit.value === frame.on
        if (limits) {
          const blockers = objects.filter(b => b !== hit && !b.down)
          // Measure to the white's centre at contact, including on thin cuts.
          const targetLimit = limits.targetHalfDistance
            ? limits.outgoing / (1 + Math.hypot(line.x - cue.x, line.z - cue.z) / limits.targetHalfDistance)
            : limits.outgoing
          line.white = outgoing(p, line, blockers, limits.outgoing)
          line.target = outgoing(q, hit, blockers, targetLimit)
        }
        return line
      }
    }
  }
  return { ...line, x: p.x, z: p.z, stopped: true }
}
