import { createModelBuilder } from '@nbonamy/3d'
import { L, W, R, rails, pockets } from './physics.js'

const pi = Math.PI
const wood = [0.24, 0.058, 0.021, 3],
  ebony = [0.036, 0.013, 0.008, 3],
  brass = [0.81, 0.46, 0.14, 4],
  hide = [0.49, 0.22, 0.077, 5],
  dark = [0.009, 0.006, 0.007, 6],
  cloth = [0.014, 0.29, 0.118, 7],
  maple = [0.85, 0.56, 0.27, 3],
  leather = [0.19, 0.028, 0.016, 5],
  lamp = [4, 1.65, 0.42, 8]

export const colours = [
  [1, 0.963, 0.851],
  [0.87, 0.004, 0.014],
  [1, 0.68, 0.007],
  [0.004, 0.145, 0.041],
  [0.32, 0.065, 0.016],
  [0.004, 0.084, 0.78],
  [1, 0.15, 0.28],
  [0.006, 0.005, 0.009],
]
function table(b) {
  b.box(0, -0.021, 0, 2 * W + 0.12, 0.042, 2 * L + 0.12, [0.008, 0.313, 0.105, 2])
  // Sweep a rounded cushion section along the same noses as the solver.
  for (const path of rails) {
    const long = path[0][0] * path.at(-1)[0] > 0
    const sx = long ? Math.sign(path[0][0]) : 0,
      sz = long ? 0 : Math.sign(path[0][1])
    const profile = [
      [0.024, 0],
      [0.005, 0.027],
      [0, 0.034],
      [0.001, 0.037],
      [0.005, 0.04],
      [0.042, 0.044],
      [0.049, 0.042],
      [0.054, 0.031],
      [0.054, 0],
    ]
    const outline = path.map(([x, z], i) => {
      const [x0, z0] = path[Math.max(0, i - 1)],
        [x1, z1] = path[Math.min(i + 1, path.length - 1)]
      const dx = x1 - x0,
        dz = z1 - z0,
        s = Math.sign(dz * sx - dx * sz) / Math.hypot(dx, dz)
      return [x, z, dz * s, -dx * s]
    })
    b.patch(
      path.length - 1,
      profile.length - 1,
      (u, v) => {
        const [x, z, dx, dz] = outline[Math.round(u * (path.length - 1))]
        const [r, h] = profile[Math.round(v * (profile.length - 1))]
        return [x + dx * r, h, z + dz * r]
      },
      cloth,
    )
    const length = long ? L - 0.166 : 2 * W - 0.134
    b.group(
      sx * (W + 0.089),
      0,
      long ? (Math.sign(path[0][1]) * L) / 2 : sz * (L + 0.089),
      long ? (sx * pi) / 2 : sz === 1 ? 0 : pi,
      () => {
        b.round(0, -0.099, 0, length, 0.208, 0.098, 0.009, wood)
        b.round(0, -0.008, 0, length, 0.094, 0.084, 0.006, wood)
        for (const y of [-0.173, -0.067, 0.014]) b.box(0, y, 0.049, length, 0.004, 0.003, brass)
        b.round(0, -0.192, 0, length, 0.024, 0.11, 0.004, ebony)
        for (const z of [-0.034, 0.033]) b.box(0, 0.0391, z, length - 0.012, 0.0003, 0.0018, brass)
        for (const x of [-0.4, -0.2, 0, 0.2, 0.4]) {
          b.cyl(length * x, 0.0393, 0, 0.005, 0.0006, brass)
          b.box(length * x, 0.03966, 0, 0.006, 0.0002, 0.001, ebony)
        }
        if (sz) {
          b.round(0, -0.11, 0.05, 0.31, 0.059, 0.006, 0.003, brass)
          b.box(0, -0.11, 0.054, 0.299, 0.048, 0.003, ebony)
          for (let i = -2; i <= 2; i++)
            b.box(i * 0.032, -0.11, 0.057, 0.013, 0.013, 0.002, brass, 0, [0, 0, pi / 4])
        }
      },
    )
  }
  for (const { x, z, r } of pockets) {
    const side = z === 0
    b.group(x, 0, z, Math.atan2(Math.sign(x), Math.sign(z)), () => {
      b.cyl(0, -0.028, 0, r + 0.001, 0.053, dark)
      // Leather-covered pocket irons and stitched trim.
      const arc = (radius, h, thickness, mat) => {
        const points = []
        for (let i = -20; i <= 20; i++) {
          let t = (i * pi) / 37
          points.push([radius * Math.sin(t), h, radius * Math.cos(t)])
        }
        b.tube(points, thickness, mat, false, 48)
      }
      arc(r + 0.014, 0.013, 0.026, hide)
      arc(r + 0.014, -0.022, 0.026, hide)
      for (const d of [0.003, 0.025]) arc(r + d, 0.037, 0.0012, maple)
      arc(r + 0.015, -0.051, 0.007, brass)
      for (const s of [-1, 1]) {
        b.round(s * (r + 0.012), -0.007, -0.009, 0.044, 0.086, 0.049, 0.01, hide)
        for (let j = 0; j < 12; j++) {
          const pt = (t, h, r) => [r * Math.sin(t), h, r * Math.cos(t)]
          const t = (j * pi) / 6
          b.tube(
            [
              pt(t, -0.045, 0.066),
              pt(t + s * 0.95, -0.14, 0.059),
              pt(t + s * 1.9, -0.23, 0.045),
              pt(t + s * 2.85, -0.285, 0.023),
            ],
            0.0024,
            [0.72, 0.59, 0.395, 6],
            false,
            10,
          )
        }
      }
      if (!side) b.ring(0, -0.232, 0, 0.046, 0.004, brass)
    })
  }
  for (const x of [-0.84, 0.84])
    for (const z of [-1.6, -0.58, 0.58, 1.6]) {
      b.contour(
        x,
        -0.85,
        z,
        [
          [0.09, 0],
          [0.09, 0.025],
          [0.071, 0.05],
          [0.095, 0.071],
          [0.092, 0.1],
          [0.06, 0.14],
          [0.04, 0.23],
          [0.083, 0.38],
          [0.081, 0.41],
          [0.061, 0.44],
          [0.094, 0.49],
          [0.09, 0.51],
          [0.07, 0.54],
          [0.09, 0.57],
          [0.09, 0.77],
        ],
        wood,
      )
      for (const y of [-0.82, -0.75, -0.345, -0.29]) b.ring(x, y, z, 0.089, 0.006, brass)
      b.box(x, -0.2, z, 0.2, 0.194, 0.23, wood)
    }
}

function room(b) {
  b.box(0, -0.89, 0, 7, 0.08, 9, [0.16, 0.038, 0.03, 10])
  for (let i = 0; i < 4; i++) {
    const side = i % 2,
      depth = side ? 3.18 : 3.85,
      width = side ? 7.7 : 6.36
    b.group(0, 0, 0, (i * pi) / 2, () => {
      b.box(0, 1, -depth, width, 4, 0.09, [0.046, 0.072, 0.062, 5])
      b.box(0, -0.34, -depth + 0.05, width, 1.02, 0.08, wood)
      for (let j = -5; j <= 5; j++) {
        const w = width / 11,
          x = j * w
        b.box(x, -0.32, -depth + 0.095, w - 0.04, 0.88, 0.04, ebony)
        b.box(x, -0.32, -depth + 0.118, w - 0.092, 0.81, 0.02, wood)
        for (const s of [-1, 1])
          b.box(x + s * (w / 2 - 0.07), 0.97, -depth + 0.052, 0.014, 1.58, 0.009, brass)
      }
      for (const y of [-0.78, 0.11, 0.18, 1.7]) {
        b.box(0, y, -depth + 0.11, width, 0.066, 0.094, ebony)
        b.box(0, y, -depth + 0.161, width, 0.008, 0.01, brass)
      }
      for (const s of [-1, 1]) {
        const x = s * (side ? 1.98 : 1.55)
        b.group(x, 0, -depth + 0.18, 0, () => {
          b.box(0, 0.345, -0.106, 0.102, 0.32, 0.045, brass)
          b.rod([0, 0.27, -0.12], [0, 0.27, 0.12], 0.013, brass)
          b.cyl(0, 0.34, 0.12, 0.028, 0.17, brass)
          b.cyl(0, 0.52, 0.12, 0.14, 0.212, lamp, 0.084, null, 40)
          b.ring(0, 0.416, 0.12, 0.14, 0.005, brass)
          b.ring(0, 0.625, 0.12, 0.085, 0.005, brass)
          b.oval(0, 0.21, 0.12, 0.032, 0.06, 0.032, brass)
        })
        b.group(s * (side ? 1.65 : 2.08), 0, -depth + 0.48, 0, () => {
          b.round(0, -0.52, 0, 1.44, 0.45, 0.69, 0.08, leather)
          b.round(0, -0.23, -0.27, 1.46, 0.75, 0.22, 0.098, leather)
          b.round(0, -0.36, 0.035, 1.29, 0.17, 0.6, 0.078, leather)
          for (const d of [-1, 1]) b.round(0.66 * d, -0.37, 0, 0.18, 0.55, 0.72, 0.08, leather)
          for (let j = -4; j <= 4; j++)
            for (let k = 0; k < 3; k++)
              b.oval(j * 0.13 + (k % 2) * 0.056, -0.19 + 0.108 * k, -0.155, 0.017, 0.017, 0.013, brass)
          for (const d of [-1, 1]) b.cyl(d * 0.54, -0.784, 0.23, 0.048, 0.14, wood)
        })
      }
      if (!side) {
        b.group(0, 0, -depth + 0.21, 0, () => {
          b.box(0, -0.22, 0, 1.68, 1.23, 0.2, ebony)
          b.round(0, 0.39, 0, 1.88, 0.117, 0.52, 0.025, wood)
          b.box(0, 0.317, 0, 1.78, 0.025, 0.44, brass)
          for (const s of [-1, 1]) {
            b.box(0.66 * s, -0.28, 0.116, 0.255, 1.1, 0.19, wood)
            for (let j = -2; j <= 2; j++) b.cyl(0.66 * s + j * 0.038, -0.27, 0.219, 0.013, 1, brass)
          }
          b.box(0, -0.427, 0.108, 1.04, 0.8, 0.025, dark)
          b.box(0, -0.8, 0.24, 1.92, 0.1, 0.76, ebony)
          for (let j = 0; j < 8; j++)
            b.rod([-0.43, -0.71, 0.19 + j * 0.023], [0.43, -0.68, 0.22 + j * 0.023], 0.046, wood)
          b.box(0, -0.33, 0.32, 0.92, 0.8, 0.001, [1, 0.25, 0.02, 11])
          for (let j = -6; j <= 6; j++) b.cyl(j * 0.077, -0.625, 0.4, 0.009, 0.29, ebony)
          b.box(0, -0.535, 0.4, 1, 0.023, 0.02, ebony)
          b.box(0, 1.06, 0, 1.38, 0.938, 0.13, brass)
          b.box(0, 1.06, 0.071, 1.31, 0.86, 0.024, [0.2, 0.15, 0.05, 12])
        })
      } else {
        for (let j = -4; j <= 4; j++) {
          const x = j * 0.086
          b.cyl(x, 0.24, -depth + 0.19, 0.014, 1.5, maple, 0.005)
          b.cyl(x, -0.31, -depth + 0.19, 0.016, 0.54, ebony, 0.012)
        }
        for (const y of [-0.54, 0.65]) b.box(0, y, -depth + 0.18, 0.84, 0.061, 0.14, wood)
      }
    })
  }
}
export function buildModel(parts, cue) {
  const b = createModelBuilder(64)
  table(b)
  room(b)
  for (const part of parts)
    b.movable(part, () => b.oval(0, 0, 0, R, R, R, [...colours[part.value], 9], null, 40))
  b.movable(cue, () => {
    b.rod([0, 0, 0], [0, 0, 0.004], 0.0045, [0.09, 0.16, 0.28, 6])
    b.rod([0, 0, 0.004], [0, 0, 0.014], 0.0047, [0.81, 0.46, 0.14, 13])
    b.rod([0, 0, 0.014], [0, 0, 1.02], 0.0047, [...maple.slice(0, 3), 13], 0.011, 24)
    b.rod([0, 0, 1.02], [0, 0, 1.45], 0.011, [0.036, 0.013, 0.008, 13], 0.015, 24)
    for (const z of [1.029, 1.052, 1.391])
      b.rod([0, 0, z], [0, 0, z + 0.006], 0.014, [0.81, 0.46, 0.14, 13])
  })
  return b.finish()
}
