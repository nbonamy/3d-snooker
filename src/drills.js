import { Frame } from './frame.js'
import { ball, D, pockets, spots } from './physics.js'

// Distances run from the centre of the red back along the potting line.
function straight(x, z, distance, stop = false) {
  const corner = pockets.find((p) => p.z < 0 && p.x * x > 0)
  const angle = Math.atan2(corner.x - x, z - corner.z)
  const behind = (d) => [x - d * Math.sin(angle), z + d * Math.cos(angle)]
  return { name: stop ? 'Stop shot' : 'Long red', cue: behind(distance), object: [x, z], zone: stop ? behind(D) : null }
}
const row = (n, start, end) => Array.from({ length: n }, (_, i) => [0, start + (end - start) * i / (n - 1)])
const redPairs = [[0.61, 0.33], [0.94, 0.47], [1.24, 0.63], [1.63, 0.78], [2.05, 0.96]]

export const drills = [
  {
    id: 'mix', name: 'Reds & stops', target: 1,
    task: 'Alternate five long reds with five stop shots.',
    reps: redPairs.flatMap(([long, stop], i) => {
      const side = i % 2 ? -1 : 1
      return [straight(0.5 * side, -0.81, long), straight(-0.39 * side, -0.78, stop, true)]
    }),
  },
  {
    id: 'blue', name: 'Blue cuts', target: 5,
    task: 'Cut the blue into a middle pocket from six angles.',
    reps: [15, -15, 30, -30, 45, -45].map((deg) => {
      const t = deg * Math.PI / 180
      return { object: spots[5], cue: [-D - 0.55 * Math.cos(t), 0.55 * Math.sin(t)] }
    }),
  },
  {
    id: 'centre', name: 'Centre line', redsOnly: true,
    task: 'Clear 15 reds lined up from brown through blue to pink.',
    cue: [0.4, -0.491],
    // Blue is off the midpoint. Space each half separately and share the blue spot.
    reds: [...row(8, spots[6][1], spots[5][1]).slice(0, -1), ...row(8, spots[5][1], spots[4][1])],
  },
  {
    id: 'colours', name: 'The colours',
    task: 'Clear the six colours from yellow to black.',
    cue: [-0.08, 0.52], reds: [],
  },
  {
    id: 'line', name: 'Line-up',
    task: 'Alternate ten reds with colours, then clear the colours.',
    cue: [0.4, -0.33],
    reds: [...row(3, -1.32, -1.04), ...row(5, -0.74, -0.15), ...row(2, 0.16, 0.32)],
  },
  {
    id: 'tee', name: 'T challenge',
    task: 'Build a break with fifteen reds, then clear the colours.',
    cue: [-0.44, -0.43],
    reds: [...row(5, -0.73, -0.14), ...[-1, 1].flatMap((s) =>
      Array.from({ length: 5 }, (_, i) => [s * (i + 1) * 0.128, spots[6][1]]))],
  },
]

export class Drill extends Frame {
  constructor(spec, best = 0) {
    super()
    this.spec = spec
    this.best = best
    this.inHand = false
    this.shots = this.progress = 0
    this.goal = spec.reps?.length ?? spec.reds.length + (spec.redsOnly ? 0 : 6)
    this.on = spec.target ?? (spec.reds.length ? 1 : 2)
    if (spec.reps) this.setup()
    else {
      this.balls[0] = ball(0, ...spec.cue)
      let red = 0
      for (const b of this.balls) {
        if (spec.redsOnly && b.value > 1) b.down = true
        if (b.value !== 1) continue
        const pos = spec.reds[red++]
        if (pos) Object.assign(b, ball(1, ...pos))
        else b.down = true
      }
    }
    this.saveShot()
  }

  get complete() {
    return this.progress === this.goal
  }

  setup() {
    const { cue, object, zone } = this.spec.reps[this.progress]
    // Keep the renderer's fixed 22 ball slots and material assignments.
    this.balls = this.balls.map((b) => ({ ...ball(b.value, 0, 0), down: true }))
    this.balls[0] = ball(0, ...cue)
    this.balls[this.balls.findIndex((b) => b.value === this.on)] = ball(this.on, ...object)
    this.zone = zone && { x: zone[0], z: zone[1], radius: 0.065 }
  }

  saveShot() {
    this.before = structuredClone(this.balls)
  }

  finish(sim) {
    this.shots++
    const { first, pots } = sim
    const cue = this.balls[0]
    let miss
    if (cue.down) miss = 'In-off'
    else if (!first) miss = 'No contact'
    else if (this.on === null ? first.value < 2 : first.value !== this.on) miss = 'Wrong ball'
    else if (!pots.length) miss = 'Missed pot'
    else if (pots.some((b) => b.value !== first.value)) miss = 'Wrong pot'
    else if (this.spec.id === 'blue' && pots[0].pocket.z !== 0) miss = 'Aim for a middle pocket'
    else if (this.zone) {
      const error = Math.hypot(cue.x - this.zone.x, cue.z - this.zone.z) - this.zone.radius
      if (error > 0) miss = Math.ceil(100 * error) + ' cm outside the ring'
    }
    this.retry = !!miss
    if (miss) {
      this.run = 0
      this.balls = this.before
      return miss + ' · Try again'
    }
    if (this.spec.reps) {
      this.run++
      this.progress++
      if (!this.complete) this.setup()
    } else if (this.spec.redsOnly) {
      this.run += pots.length
      this.progress += pots.length
    } else {
      super.finish(sim)
      this.progress = this.goal - this.balls.filter((b) => b.value && !b.down).length
    }
    this.best = Math.max(this.run, this.best)
    return this.spec.reps ? 'Pot made' : '+' + first.value * pots.length
  }
}
