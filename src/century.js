import { Frame } from './frame.js'
import { ball, pockets, spots } from './physics.js'

// Approximate ball centres in millimetres, reconstructed from WST's full
// frame (TzASERHqG4Y). Positive x is left in the broadcast, +z is baulk.
// Reds are indexed in potting order. Only moves between shots are listed.
const reds = [
  [-265,-839], [81,-1502], [3,-1360], [-48,-1221], [77,-931],
  [218,-1181], [-415,-906], [71,-1021], [-104,-1005], [19,-1102],
  [0,-922], [-58,-947], [79,-1086], [-3,-1021], [-65,-1102],
]
const moves = {
  5: { 3: [-40,-1329] },
  7: { 5: [101,-846], 8: [39,-972], 13: [73,-1073] },
  15: { 8: [311,-597], 9: [-344,-881], 11: [3,-914], 12: [-59,-839],
    13: [84,-1078], 14: [107,-1021], 15: [-30,-964] },
  21: { 12: [-34,-762], 15: [-414,-650] },
  26: { 14: [206,-997] },
}

// Cue centre, ball value, pocket, and approximate cue strike time in seconds.
// Pocket codes follow the TV view. L/R are black-end corners, M is middle.
const rows = [
  [-758,-1655,1,'LM',89], [-552,398,5,'LM',113],
  [628,-1229,1,'R',129], [292,-1420,7,'R',139],
  [148,-1221,1,'R',150], [-153,-1428,7,'L',162],
  [420,-935,1,'R',178], [-395,-1413,7,'L',200],
  [452,-1134,1,'RM',220], [497,-1314,7,'R',230],
  [444,-1070,1,'R',239], [-408,-1352,7,'L',256],
  [-168,-427,1,'R',269], [-509,-972,7,'L',287],
  [49,-980,1,'LM',314], [305,20,5,'RM',324],
  [235,-269,1,'R',333], [-431,-1062,7,'L',345],
  [-351,-754,1,'L',355], [225,-1480,7,'R',364],
  [432,-499,1,'R',374], [284,-544,6,'R',380],
  [-285,-897,1,'LM',394], [-295,-1405,7,'L',401],
  [-152,-897,1,'L',409], [333,-1298,7,'R',423],
  [-176,-650,1,'L',443], [314,-1298,7,'R',456],
  [-245,-964,1,'RM',468], [-215,-695,6,'L',475],
  [-267,335,2,'LY',484], [85,974,3,'RG',494],
  [497,283,4,'RG',503], [291,-165,5,'RM',513],
  [390,-936,6,'RM',525], [-618,-1473,7,'L',534],
]
const holes = { L: 4, R: 1, LM: 3, RM: 0, LY: 5, RG: 2 }
let score = 0
let removed = 0
export const shots = rows.map(([x, z, value, pocket, time], i) => {
  const balls = [ball(0, x / 1000, z / 1000)]
  for (let v = 2; v <= 7; v++) {
    const b = ball(v, ...spots[v])
    if (v === 6 && i < 22) b.z = -0.84
    b.down = i >= 30 && v < value
    balls.push(b)
  }
  for (const [key, pos] of Object.entries(moves[i+1] ?? {})) reds[key - 1] = pos
  for (const [j, [rx, rz]] of reds.entries()) {
    const b = ball(1, rx / 1000, rz / 1000)
    b.down = j < removed
    balls.push(b)
  }
  const target = value === 1 ? 7 + removed++ : value - 1
  const before = score
  const final = i === rows.length - 1
  if (!final) score += value
  const zone = final ? pockets[holes.LM] : { x: rows[i+1][0] / 1000, z: rows[i+1][1] / 1000 }
  return { balls, target, value, before, score, pocket: pockets[holes[pocket]], time,
    zone: { x: zone.x, z: zone.z, radius: final ? 0.13 : 0.18 }, final }
})

export class Century extends Frame {
  constructor(index) {
    super()
    this.index = index
    this.shot = shots[index]
    const { balls, target, value, zone, final } = this.shot
    this.spec = {
      name: 'The 1,000th century',
      task: final ? 'Recreate the final in-off. Pot the black in gold and send the white into the marked middle pocket.'
        : 'Pot the marked ball in the gold pocket. Finish with the white inside the ring.',
    }
    this.inHand = false
    this.on = value
    this.zone = zone
    this.balls = structuredClone(balls)
    this.target = this.balls[target]
  }

  finish({ first, pots }) {
    const { final, pocket } = this.shot
    const cue = this.balls[0]
    this.played = true
    if (first !== this.target) return first ? 'Wrong ball first' : 'No contact'
    if (!this.target.down) return 'Missed pot'
    if (this.target.pocket !== pocket) return 'Wrong pocket'
    if (pots.some((b) => b !== cue && b !== this.target)) return 'Extra ball potted'
    if (!final && cue.down) return 'White went in'
    this.potted = true
    const distance = Math.hypot(cue.x - this.zone.x, cue.z - this.zone.z)
    this.matched = final ? cue.pocket === pockets[holes.LM] : distance <= this.zone.radius
    if (final) return this.matched ? 'In-off matched · 134' : 'Black potted · Missed the in-off'
    if (this.matched) return 'Shot matched · ' + Math.round(100 * distance) + ' cm from centre'
    return 'Potted · ' + Math.ceil(100 * (distance - this.zone.radius)) + ' cm outside'
  }
}
