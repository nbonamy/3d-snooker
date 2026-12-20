import { D, L, R, arc, baulk, spots, rack, ball } from './physics.js'

export const names = ['White', 'Red', 'Yellow', 'Green', 'Brown', 'Blue', 'Pink', 'Black']
export class Frame {
  constructor() {
    this.balls = rack()
    this.player = 0
    this.score = [0, 0]
    this.run = 0
    this.on = 1 // null denotes player's choice of colour
    this.inHand = true
    this.winner = null
  }
  clear(o, x, z) {
    return this.balls.every((b) => b === o || b.down || (b.x - x) ** 2 + (b.z - z) ** 2 >= D * D)
  }
  place(x, z) {
    const cue = this.balls[0]
    if (!this.inHand || z < baulk || Math.hypot(x, z - baulk) > arc || !this.clear(cue, x, z)) return false
    Object.assign(cue, ball(0, x, z))
    return true
  }
  hand() {
    this.inHand = true
    if (this.place(...spots[0])) return
    for (let i = 1; i <= 29; i++)
      for (let j = -29; j <= 29; j++) if (this.place(j / 100, baulk + i / 100)) return
  }
  respot(o) {
    const [x, z] = spots[o.value]
    for (const [u, v] of [spots[o.value], ...spots.slice(2).reverse()]) {
      if (this.clear(o, u, v)) return Object.assign(o, ball(o.value, u, v))
    }
    for (const sign of [-1, 1])
      for (let i = 1; Math.abs(z + (sign * i) / 1000) < L - R; i++) {
        const v = z + (sign * i) / 1000
        if (this.clear(o, x, v)) return Object.assign(o, ball(o.value, x, v))
      }
  }
  finish({ first, pots }) {
    this.inHand = false
    const target = this.on ?? first?.value
    const foul =
      !first ||
      first.value !== target ||
      (this.on === null && target < 2) ||
      pots.some((b) => b.value !== target)
    const points = foul
      ? Math.max(4, target || 0, first?.value || 0, ...pots.map((b) => b.value))
      : pots.length * target
    this.score[foul ? 1 - this.player : this.player] += points
    const made = !foul && points > 0
    const result = foul
      ? 'Foul · ' + points + ' to Player ' + (2 - this.player)
      : made
        ? '+' + points + ' · ' + names[target] + (pots.length > 1 ? 's' : '')
        : 'End of visit'
    if (made) this.run += points
    else {
      this.run = 0
      this.player = 1 - this.player
    }
    if (this.on === 7 && (made || foul)) {
      if (this.score[0] !== this.score[1]) {
        this.winner = this.score[0] > this.score[1] ? 0 : 1
        return result
      }
      const black = this.balls.find((b) => b.value === 7)
      black.down = true
      this.respot(black)
      this.hand()
      return 'Scores level · Re-spotted black'
    }
    if (foul || this.on === 1 || this.on === null)
      for (const b of [...pots].sort((a, b) => b.value - a.value)) if (b.value > 1) this.respot(b)
    if (this.balls[0].down) this.hand()
    if (this.on === 1 && made) this.on = null
    else if (this.on === null || this.on === 1)
      this.on = this.balls.some((b) => b.value === 1 && !b.down) ? 1 : 2
    else if (made) this.on++
    return result
  }
}
