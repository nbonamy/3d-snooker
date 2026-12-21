import { Frame } from './frame.js'
import { D, L, R, W, baulk, pockets, preview, Simulation, launchSpeed, strike, rack } from './physics.js'

// Aim in radians, pace as a fraction of power, tip error in ball radii.
// These are stroke errors, applied once after choosing the shot.
const skills = {
  casual: { aim: .004, pace: .065, tip: .032, routes: 3, strokes: 1, safeties: 4, position: 0 },
  club:   { aim: .00165, pace: .038, tip: .017, routes: 4, strokes: 3, safeties: 10, position: 3 },
  expert: { aim: .00066, pace: .018, tip: .008, routes: 5, strokes: 5, safeties: 18, position: 5 },
}
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const bearing = (a, b) => Math.atan2(b.x - a.x, a.z - b.z)
const legal = (frame, b) => !b.down && (frame.on === null ? b.value > 1 : b.value === frame.on)
const byScore = (a, b) => b.score - a.score
const redCount = frame => frame.balls.filter(b => b.value === 1 && !b.down).length
const centre = { x: 0, y: 0 }

function clear(balls, from, to, target) {
  const x = to.x - from.x, z = to.z - from.z
  const length2 = x * x + z * z
  for (const b of balls) {
    if (!b.value || b === target || b.down) continue
    const u = b.x - from.x, v = b.z - from.z
    const t = Math.max(0, Math.min(1, (u * x + v * z) / length2))
    if ((u - x * t) ** 2 + (v - z * t) ** 2 < D * D - 1e-10) return false
  }
  return true
}

// Aim between the jaws, not at the centre of the drop behind the cushion.
const mouths = pockets.map(p => ({
  x: Math.sign(p.x) * (p.z ? W - R : W + .006),
  z: Math.sign(p.z) * (L - R),
  drop: p,
}))

function routes(frame, skill, cue = frame.balls[0]) {
  const options = []
  const deficit = frame.score[1 - frame.player] - frame.score[frame.player]
  const needed = frame.on === null ? deficit - redCount(frame) * 8 - 27 : 0
  for (const object of frame.balls) {
    if (!legal(frame, object)) continue
    for (const mouth of mouths) {
      const pocket = distance(object, mouth) < .07 ? mouth.drop : mouth
      const length = distance(object, pocket)
      if (!length || !clear(frame.balls, object, pocket, object)) continue
      const x = (pocket.x - object.x) / length, z = (pocket.z - object.z) / length
      const ghost = { x: object.x - D * x, z: object.z - D * z }
      const travel = distance(cue, ghost)
      const full = ((ghost.x - cue.x) * x + (ghost.z - cue.z) * z) / travel
      if (!(full > .18) || !clear(frame.balls, cue, ghost, object)) continue

      // Angular tolerance narrows with both legs of a pot and with the cut.
      const jaw = pocket.z ? .012 + .05 * Math.abs(x * z) : .045 * Math.abs(x)
      const tolerance = jaw * D * full / (travel * length)
      const chance = 1 / Math.hypot(1, skill.aim / tolerance)
      const ease = chance * (.68 + .32 * full) / (1 + travel * .085)
      const value = object.value
      // A low colour can leave too few points to tie or win.
      const bonus = needed > 0 && needed <= 7 ? Math.sign(value - needed) * 3 : 0
      const score = ease * (4 + value * .6) + bonus
      options.push({ cue, object, ghost, pocket, length, travel, full, ease, score })
    }
  }
  return options.sort(byScore)
}

// Estimate the pace for a rolling pot with a little speed in reserve.
// Also try stun, follow, screw and a touch of side for position.
function potInput(frame, route, variant) {
  const { cue, object, pocket, length, travel, full } = route
  const across = Math.sin(bearing(cue, object) - bearing(object, pocket))
  const tip = [centre, { x: 0, y: -.22 }, { x: 0, y: .32 }, { x: 0, y: -.4 },
    { x: Math.sign(across) * .19, y: .12 }][variant]
  const roll = Math.sqrt(.224 * ((length + .5) / (.66 * full) ** 2 + travel))
  const speed = roll / (.714 * (1 + tip.y))
  const factor = [1.08, 1.18, 1.55, 1.32, 1.3][variant]
  let power = 10
  while (power < 85 && launchSpeed(power, tip) < speed * factor) power++

  // Correct the ghost position for collision throw using the same contact
  // impulse as the live shot. Only the initial object ball direction matters.
  const table = { on: frame.on, balls: [cue, ...frame.balls.slice(1)] }
  let angle = bearing(cue, route.ghost)
  for (let i = 0; i < 2; i++) {
    const line = preview(table, angle, launchSpeed(power, tip), tip, { incoming: Infinity, outgoing: .03 })
    if (line.hit !== object) return
    const correction = bearing(object, pocket) - bearing(object, line.target.at(-1))
    if (Math.abs(correction) * length < .001) break
    const normal = bearing(line, object) + correction
    angle = bearing(cue, { x: object.x - D * Math.sin(normal), z: object.z + D * Math.cos(normal) })
  }
  return { x: cue.x, z: cue.z, angle, power, tip }
}

// Forecast on a private copy. Only a stroke ever goes back to the table.
function trial(frame, input) {
  const balls = frame.balls.filter(b => !b.down).map(b => ({ ...b, rotation: [...b.rotation] }))
  const next = Object.assign(Object.create(Frame.prototype), frame, { balls, score: [...frame.score] })
  const { x, z, angle, power, tip } = input
  if (next.inHand && !next.place(x, z)) return
  strike(balls[0], angle, launchSpeed(power, tip), tip.x, tip.y)
  const sim = new Simulation(balls)
  sim.advance(45)
  if (!sim.done) return
  next.finish(sim)
  if (next.score[1 - frame.player] !== frame.score[1 - frame.player]) return
  return next
}

function pots(frame, skill, options, random) {
  const shots = []
  const casualSpin = skill === skills.casual && random() < .2
  for (const route of options.slice(0, skill.routes)) {
    for (let i = 0; i < skill.strokes; i++) {
      const input = potInput(frame, route, casualSpin ? 1 : i)
      if (!input) continue
      const next = trial(frame, input)
      if (!next || next.player !== frame.player) continue
      const reply = next.winner === null && skill.position ? routes(next, skill) : []
      const leave = reply[0]?.ease ?? 0
      const score = route.score - (1 - route.ease) * 3 + skill.position * leave * route.ease - i * .06
      shots.push({ input, score, next, reply, ease: route.ease })
    }
  }
  shots.sort(byScore)
  if (skill === skills.expert) {
    // Look through the next pot to the shot after it. Don't reward a
    // tempting black if it strands the white with no playable red.
    for (const shot of shots.slice(0, 3)) {
      let best = 0
      for (const route of shot.reply.slice(0, 2)) {
        const input = potInput(shot.next, route, 0)
        const next = input && trial(shot.next, input)
        if (!next || next.player !== frame.player) continue
        const follow = next.winner === null ? routes(next, skill)[0]?.ease ?? 0 : 1
        best = Math.max(best, route.ease * (route.object.value * .18 + follow * 2))
      }
      shot.score += best * shot.ease
    }
    shots.sort(byScore)
  }
  return shots[0]
}

function cutAngle(cue, object, offset) {
  return bearing(cue, object) + Math.asin(offset * D / distance(cue, object))
}

function safetyScore(next, skill) {
  const cue = next.balls[0]
  const targets = next.balls.filter(b => legal(next, b))
  const gap = Math.min(...targets.map(b => distance(cue, b)))
  // A blocked centre can still offer an easy thin escape on either edge.
  const exposed = targets.some(b => {
    if (clear(next.balls, cue, b, b)) return true
    const angle = bearing(cue, b)
    return [-D, D].some(d =>
      clear(next.balls, cue, { x: b.x + d * Math.cos(angle), z: b.z + d * Math.sin(angle) }, b))
  })
  const danger = routes(next, skills.club)[0]?.ease ?? 0
  const tight = Math.min(W - Math.abs(cue.x), L - Math.abs(cue.z)) < .105
  return gap * .7 + (tight ? .45 : 0) - 5 * danger + (!exposed && skill.position ? 4 : 0)
}

// Try both edges and fuller hits. If snookered, reflect the target in each
// cushion and search around the geometric angle for the actual rubber kick.
function safety(frame, skill, random, needSnooker) {
  const cue = frame.balls[0], targets = frame.balls.filter(b => legal(frame, b))
  const lines = []
  for (const b of targets) {
    for (const offset of [-.9, .9, -.6, .6, 0, -.32, .32]) {
      const angle = cutAngle(cue, b, offset)
      const hit = preview(frame, angle, launchSpeed(38, centre), centre)
      if (hit.hit === b) lines.push({ angle, offset, length: distance(b, cue), score: random() + .5 * Math.abs(offset) })
    }
  }
  lines.sort(byScore)
  if (!lines.length) {
    for (const delta of [0, .035, -.035, .07, -.07, .105, -.105, .14, -.14, .018, -.018]) {
      for (const b of targets.slice(0, 4)) for (const side of [-1, 1]) {
        for (const p of [{ x: side * 2 * (W - R) - b.x, z: b.z }, { x: b.x, z: side * 2 * (L - R) - b.z }]) {
          const angle = bearing(cue, p) + delta
          const hit = preview(frame, angle, launchSpeed(42, centre), centre, undefined, 2)
          if (hit.hit && hit.legal) lines.push({ angle, bank: true })
        }
      }
      if (lines.length >= 3) break
    }
  }
  if (!lines.length) {
    // Look for a two-cushion escape when the simple reflections are blocked.
    for (let i = 0; i < 288 && lines.length < 3; i++) {
      const angle = i * Math.PI / 144
      const hit = preview(frame, angle, launchSpeed(46, centre), centre, undefined, 2)
      if (hit.hit && hit.legal) lines.push({ angle, bank: true, power: 46 })
    }
  }
  let best
  const attempts = needSnooker ? skill.safeties * 3 : skill.safeties
  for (let i = 0; i < attempts && lines.length; i++) {
    const line = lines[i % lines.length]
    const { angle, offset, length, bank } = line
    if (bank && i >= lines.length) break
    const pace = (random() + Math.floor(i / lines.length) * .38) % 1
    const power = bank ? line.power ?? 42 : Math.round(19 + length * 3 + Math.abs(offset) * 6 + pace * 17)
    const input = { x: cue.x, z: cue.z, angle, power, tip: centre }
    const next = trial(frame, input)
    if (!next) continue
    if (next.player === frame.player) {
      if (needSnooker) continue
      return { input, score: 5 }
    }
    const score = safetyScore(next, skill)
    if (!best || score > best.score) best = { input, score }
  }
  return best
}

const opening = rack()
function breakOff(skill, random) {
  const sign = random() < .5 ? -1 : 1
  const cue = { x: sign * (.15 + random() * .04), z: baulk + .082 }
  const corner = { x: sign * opening.at(-1).x, z: opening.at(-1).z }
  const [offset, power, side] = skill === skills.casual ? [.86, 43, 0] :
    skill === skills.club ? [.88, 44, .16] : [.92, 46, .27]
  return { ...cue, angle: cutAngle(cue, corner, sign * offset), power, tip: { x: side * sign, y: .12 } }
}

function plan(frame, skill, random) {
  if (frame.inHand && frame.balls.length === opening.length &&
    frame.balls.every((b, i) => !i || (!b.down && !distance(b, opening[i])))) return breakOff(skill, random)
  const cue = frame.balls[0]
  const placements = [cue]
  if (frame.inHand) {
    for (const x of [-.26, -.13, 0, .13, .26]) {
      const z = baulk + .1
      if (frame.balls.slice(1).every(b => b.down || distance(b, { x, z }) >= D)) placements.push({ x, z })
    }
  }
  // With only pink and black left, clearing up cannot win from more than
  // 13 behind. Keep pink in play and try to force a foul behind black.
  const needSnooker = frame.on === 6 && skill.position > 0 && frame.score[1 - frame.player] - frame.score[frame.player] > 13
  const options = placements.flatMap(c => routes(frame, skill, c)).sort(byScore)
  const attack = !needSnooker && pots(frame, skill, options, random)
  if (attack && (attack.ease > .62 || frame.on === 7)) return attack.input
  if (attack && skill.position) {
    // On marginal pots, see what a slight overcut or undercut would leave.
    // The final execution error is sampled separately, after the decision.
    for (const side of [-1, 1]) {
      const angle = attack.input.angle + side * skill.aim * 1.5
      const miss = trial(frame, { ...attack.input, angle })
      if (!miss) attack.score -= 2
      else if (miss.player !== frame.player) attack.score += .5 * safetyScore(miss, skill)
    }
  }
  const defence = safety(frame, skill, random, needSnooker)
  if (defence && (!attack || defence.score > attack.score)) return defence.input
  if (attack) return attack.input
  const target = frame.balls.find(b => legal(frame, b))
  return { x: cue.x, z: cue.z, angle: bearing(cue, target), power: 34, tip: centre }
}

export function chooseShot(frame, level, random = Math.random) {
  const skill = skills[level]
  const input = plan(frame, skill, random)
  const error = () => (random() + random() + random() - 1.5) * 2
  const angle = input.angle + error() * skill.aim * (frame.inHand ? .6 : 1)
  const power = Math.max(1, Math.min(100, Math.round(input.power * (1 + error() * skill.pace))))
  const x = input.tip.x + error() * skill.tip, y = input.tip.y + error() * skill.tip
  const k = Math.min(1, .48 / Math.hypot(x, y))
  return { ...input, angle, power, tip: { x: k * x, y: k * y } }
}
