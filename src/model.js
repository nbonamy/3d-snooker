import { createModelBuilder } from '@nbonamy/3d'
import { atlasSize } from './lighting.js'
import { L, W, R, rails, pockets } from './physics.js'

const pi = Math.PI
const wood = [0.24, 0.058, 0.021, 7],
  ebony = [0.036, 0.013, 0.008, 7],
  brass = [0.81, 0.475, 0.174, 3],
  hide = [0.63, 0.31, 0.108, 16],
  agedBrass = [0.52, 0.283, 0.094, 23],
  dark = [0.017, 0.012, 0.012, 18],
  cloth = [0.014, 0.29, 0.118, 15],
  maple = [0.85, 0.56, 0.27, 7],
  leather = [0.285, 0.054, 0.026, 17],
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

function pocketIron(b, side, r, low) {
  // The middle bow folds back parallel to the rail. The corner bow
  // splays out to meet two perpendicular plates. Local +Z faces out.
  const radius = r - (side ? 0.009 : 0.005)
  const angle = side ? pi / 2 : 1.28
  const arc = radius * angle
  const length = arc + (radius * Math.cos(angle) + (side ? 0.014 : 0.049)) / Math.sin(angle)
  const [height, x1, x2, z2, x3, z3] = side
    ? [0.091, 0.064, 0.075, 0.064, 0.085, -0.009]
    : [0.104, 0.072, 0.091, 0.032, 0.14, -0.034]
  // One piece of rolled leather, continuing down over the outside of
  // the iron to the lacing at the top of the net.
  const section = [
    [0.16, -0.052], [0.08, -0.027], [0.02, 0.006], [0, 0.025],
    [0.025, 0.034], [0.08, 0.04], [0.17, 0.044], [0.3, 0.0465],
    [0.5, 0.0475], [0.7, 0.0465], [0.83, 0.044], [0.92, 0.04],
    [0.98, 0.034], [1, 0.026], [0.97, 0.016], [0.85, 0.006],
    [0.82, -0.005], [0.88, -0.03], [0.96, -0.05], [0.94, -0.054], [0.16, -0.052],
  ]
  // Keep the three folds over each plate and the closing row at both resolutions.
  const steps = low ? 12 : 24
  const rows = 2 * (steps + 4)
  b.patch(rows, section.length - 1, (u, v) => {
    const row = Math.round(Math.abs(u - 0.5) * rows)
    const t = Math.min(row / steps, 1), s = 1 - t
    const a = Math.min(angle, t * length / radius)
    const tail = Math.max(0, t * length - arc)
    const x = radius * Math.sin(a) + tail * Math.cos(a)
    const z = radius * Math.cos(a) - tail * Math.sin(a)
    const ox = 3 * s * s * t * x1 + 3 * s * t * t * x2 + t ** 3 * x3
    const oz = (s + 3 * t) * s * s * height + 3 * s * t * t * z2 + t ** 3 * z3
    const [w, y] = row === steps + 4 ? [0.45, 0.008] : section[Math.round(v * (section.length - 1))]
    const bend = Math.min(3, Math.max(0, row - steps)) * pi / 6
    return [
      Math.sign(u - 0.5) * (x + (ox - x) * w),
      y - 0.002 * t ** 8 - (1 - Math.cos(bend)) * (y + 0.054) * 0.2,
      z + (oz - z) * w - 0.004 * Math.sin(bend),
    ]
  }, hide)
  // Leave the opening clear all the way down to the net.
  b.contour(0, 0, 0, [
    [r + 0.025, -0.006], [r, -0.0002], [r - 0.002, -0.001], [r - 0.004, -0.004],
    [r - 0.008, -0.016], [r - 0.015, -0.044], [r - 0.018, -0.064], [0, -0.066],
  ], [0.022, 0.01, 0.004, 22], low ? 32 : 64)
}

function table(b, low) {
  const bed = [0.008, 0.313, 0.105, 2]
  // No lightmap or view beneath the table on Low. Shade just the top face.
  const width = 2 * (W + 0.085), length = 2 * (L + 0.085)
  if (low) b.patch(1, 1, (u, v) => [(u - 0.5) * width, 0, (0.5 - v) * length], bed)
  else b.box(0, -0.021, 0, width, 0.042, length, bed, 14)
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
      path.length + 1,
      profile.length - 1,
      (u, v) => {
        const row = Math.round(u * (path.length + 1)) - 1
        const i = Math.min(path.length - 1, Math.max(0, row))
        const [x, z, dx, dz] = outline[i]
        const [r, h] = row === i ? profile[Math.round(v * (profile.length - 1))] : [0.026, 0.022]
        // Tuck the cloth under the leather without moving the cushion nose.
        const fold = i === 0 || i === path.length - 1 ? Math.min(0.004, r * 0.7) : 0
        return [x + dx * r, Math.max(0, h - fold), z + dz * r]
      },
      cloth,
    )
    const length = (long ? L : 2 * W) - 0.166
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
        for (const end of [-1, 1]) {
          const x = end * length / 2
          const middle = long && end === sx * Math.sign(path[0][1])
          const reach = middle ? 0.026 : 0.042
          b.round(x + end * (reach - 0.01) / 2, -0.009, 0.011, reach + 0.01, 0.09, 0.059, 0.006, ebony)
          const width = middle ? 0.079 : 0.05
          b.round(x + end * (reach - 0.028) / 2, 0.034, 0.039 - width / 2, reach + 0.028, 0.013, width, 0.004, agedBrass)
          if (low) continue
          for (const z of [middle ? -0.025 : -0.003, 0.025]) {
            const bolt = x - end * 0.016
            b.cyl(bolt, 0.0405, z, 0.004, 0.0006, ebony)
            b.cyl(bolt, 0.0408, z, 0.0034, 0.0006, agedBrass)
            b.box(bolt, 0.0411, z, 0.005, 0.00015, 0.0009, ebony)
          }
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
      pocketIron(b, side, r, low)
      // The lined well is visible from above. Skip the net below it on Low.
      if (low) return
      for (const s of [-1, 1]) {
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
            [0.72, 0.59, 0.395, 18],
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
        low ? 12 : 32,
      )
      if (!low) {
        for (const y of [-0.82, -0.75, -0.345, -0.29]) b.ring(x, y, z, 0.089, 0.006, brass)
      }
      b.box(x, -0.2, z, 0.2, 0.194, 0.23, wood)
    }
}

function sconce(b, low) {
  // Spun brass backplate and a curved arm under a pleated silk shade.
  const plate = [pi / 2, 0, 0]
  b.cyl(0, 0.334, -0.112, 0.089, 0.023, ebony, 0.089, plate)
  b.cyl(0, 0.334, -0.092, 0.075, 0.028, brass, 0.066, plate)
  if (low) {
    b.rod([0, 0.334, -0.08], [0, 0.28, 0.12], 0.012, brass)
    b.cyl(0, 0.35, 0.12, 0.023, 0.164, brass)
    b.cyl(0, 0.526, 0.12, 0.145, 0.226, lamp, 0.087)
    return
  }
  b.ring(0, 0.334, -0.076, 0.054, 0.005, brass, [0, 0, 0])
  for (const s of [-1, 1]) b.oval(s * 0.046, 0.334, -0.074, 0.005, 0.005, 0.004, ebony)
  b.tube(
    [
      [0, 0.334, -0.083],
      [0, 0.334, -0.04],
      [0, 0.26, 0.004],
      [0, 0.244, 0.09],
      [0, 0.285, 0.12],
    ],
    0.012,
    brass,
  )
  b.contour(
    0,
    0,
    0.12,
    [
      [0.004, 0.207],
      [0.015, 0.217],
      [0.022, 0.231],
      [0.016, 0.26],
      [0.031, 0.277],
      [0.025, 0.288],
      [0.018, 0.295],
      [0.017, 0.328],
      [0.036, 0.365],
      [0.045, 0.381],
      [0.021, 0.39],
      [0.022, 0.45],
    ],
    brass,
  )
  b.ring(0, 0.375, 0.12, 0.044, 0.004, brass)
  b.ring(0, 0.293, 0.12, 0.026, 0.004, brass)
  b.patch(
    96,
    8,
    (u, v) => {
      const radius = 0.145 - 0.058 * v - 0.009 * Math.sin(pi * v) + 0.0027 * Math.cos(u * 96 * pi)
      return [radius * Math.sin(2 * pi * u), 0.413 + 0.226 * v, 0.12 + radius * Math.cos(2 * pi * u)]
    },
    lamp,
  )
  for (const [y, r] of [
    [0.413, 0.148],
    [0.423, 0.143],
    [0.628, 0.092],
    [0.639, 0.09],
  ])
    b.ring(0, y, 0.12, r, 0.0027, brass)
  b.oval(0, 0.452, 0.12, 0.047, 0.061, 0.047, lamp)
}

function banquette(b, low) {
  const piping = [0.164, 0.03, 0.018, 17]
  b.round(0, -0.584, 0, 1.42, 0.293, 0.695, 0.057, leather)
  b.round(0, -0.203, -0.322, 1.44, 0.74, 0.15, 0.074, leather)
  b.round(0, -0.359, 0.085, 1.224, 0.184, 0.546, 0.082, leather)
  b.round(0, -0.226, -0.241, 1.4, 0.735, 0.15, 0.07, leather)
  for (const s of [-1, 1]) {
    b.round(0.648 * s, -0.376, 0, 0.173, 0.522, 0.718, 0.084, leather)
    b.rod([0.646 * s, -0.139, -0.308], [0.646 * s, -0.139, 0.34], 0.113, leather, 0.104, low ? 12 : 32)
    if (!low) b.ring(0.646 * s, -0.139, 0.346, 0.099, 0.0035, piping, [0, 0, 0])
    b.oval(0.646 * s, -0.139, 0.341, 0.099, 0.099, 0.03, leather, null, low ? 10 : 16)
    b.cyl(0.55 * s, -0.78, 0.245, 0.046, 0.14, wood)
    if (!low) b.ring(0.55 * s, -0.792, 0.245, 0.048, 0.005, brass)
  }
  b.detail(() => {
    // Two crossing seams pull the hide inward at each button.
    b.patch(
      low ? 36 : 144,
      low ? 8 : 56,
      (u, v) => {
        const x = u * 1.19 - 0.595,
          y = v * 0.416 - 0.299
        const a = Math.abs(Math.sin(pi * (9 * u + 2 * v)))
        const c = Math.abs(Math.sin(pi * (9 * u - 2 * v)))
        const fold = Math.sqrt(0.026 + a * a) * Math.sqrt(0.026 + c * c)
        const hem = Math.min(1, v * 10, (1 - v) * 10, u * 32, (1 - u) * 32)
        const puff = hem * (0.022 * Math.sqrt(fold) - 0.009 * Math.exp(-9 * fold))
        return [x, y, -0.115 + puff - 0.031 * v + 0.016 * x * x]
      },
      leather,
    )
    if (low) {
      b.round(0, 0.132, -0.197, 1.38, 0.132, 0.178, 0.065, leather)
      return
    }
    for (let i = 1; i < 4; i++)
      for (let j = 1; j < 18; j++)
        if ((j + i) % 2 === 0) {
          const x = (j - 9) * 0.066
          b.oval(
            x,
            -0.299 + i * 0.104,
            -0.111 - (0.031 * i) / 4 + 0.016 * x * x,
            0.013,
            0.013,
            0.01,
            piping,
          )
        }
    b.round(0, 0.132, -0.197, 1.38, 0.132, 0.178, 0.065, leather, null, 5)
    b.rod([-0.59, 0.099, -0.117], [0.59, 0.099, -0.117], 0.003, piping)
    b.rod([-0.544, -0.329, 0.35], [0.544, -0.329, 0.35], 0.006, piping)
    b.rod([-0.54, -0.437, 0.321], [0.54, -0.437, 0.321], 0.007, piping)
    for (let j = -13; j <= 13; j++) b.oval(j * 0.049, -0.659, 0.35, 0.006, 0.006, 0.004, brass, null, 8)
    for (const s of [-1, 1])
      for (let j = 0; j < 8; j++)
        b.oval(s * 0.648, -0.28 - j * 0.043, 0.363, 0.006, 0.006, 0.005, brass, null, 8)
  })
}

function room(b, low) {
  const carpet = [0.16, 0.038, 0.03, 10]
  if (low) b.patch(1, 1, (u, v) => [(u - 0.5) * 7, -0.85, (0.5 - v) * 9], carpet)
  else {
    b.box(0, -0.89, 0, 7, 0.08, 9, carpet, 14)
    // The ceiling and diffusers are only visible to the reflection probe.
    b.box(0, 2.46, 0, 6.4, 0.12, 7.8, [0.09, 0.076, 0.058, 20], 6)
    b.detail(() => {
      for (const z of [-1.12, 0, 1.12]) b.box(0, 1.37, z, 0.69, 0.031, 0.78, [2.8, 2.68, 2.4, 21])
    })
  }
  for (let i = 0; i < 4; i++) {
    const side = i % 2,
      depth = side ? 3.18 : 3.85,
      width = side ? 7.7 : 6.36
    b.group(0, 0, 0, (i * pi) / 2, () => {
      b.box(0, 1, -depth, width, 4, 0.09, [0.074, 0.122, 0.094, 19], 16)
      b.box(0, -0.34, -depth + 0.05, width, 1.02, 0.08, wood, 9)
      for (let j = -5; j <= 5; j++) {
        const w = width / 11,
          x = j * w
        b.box(x, -0.32, -depth + 0.095, w - 0.04, 0.88, 0.04, ebony, 10)
        b.box(x, -0.32, -depth + 0.118, w - 0.092, 0.81, 0.02, wood, 12)
        for (const s of [-1, 1]) {
          b.box(x + s * (w / 2 - 0.053), 0.97, -depth + 0.059, 0.029, 1.58, 0.021, ebony)
          b.box(x + s * (w / 2 - 0.072), 0.97, -depth + 0.063, 0.007, 1.58, 0.009, brass)
          b.box(x + s * (w / 2 - 0.093), 0.97, -depth + 0.057, 0.005, 1.58, 0.008, wood)
        }
      }
      for (const y of [-0.78, 0.11, 0.18, 1.7]) {
        b.box(0, y, -depth + 0.11, width, 0.066, 0.094, ebony)
        b.box(0, y, -depth + 0.161, width, 0.008, 0.01, brass)
      }
      for (const s of [-1, 1]) {
        const x = s * (side ? 1.98 : 1.55)
        b.group(x, 0, -depth + 0.18, 0, () => b.detail(() => sconce(b, low)))
        b.group(s * (side ? 1.65 : 2.08), 0, -depth + 0.48, 0, () => banquette(b, low))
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
          b.box(0, -0.8, 0.24, 1.92, 0.1, 0.76, ebony)
          b.box(0, -0.315, 0.28, 1.02, 0.86, 0.3, [0.09, 0.04, 0.02, 11])
          // Stone returns frame the volume and conceal its top and sides.
          for (const sign of [-1, 1]) b.box(0.52 * sign, -0.315, 0.28, 0.036, 0.86, 0.32, dark)
          b.box(0, 0.155, 0.28, 1.07, 0.09, 0.32, dark)
          const charcoal = [0.07, 0.025, 0.01, 14]
          b.rod([-0.41, -0.63, 0.46], [0.41, -0.59, 0.46], 0.086, charcoal)
          b.rod([-0.38, -0.52, 0.45], [0.19, -0.4, 0.48], 0.063, charcoal)
          b.rod([-0.17, -0.48, 0.49], [0.37, -0.54, 0.46], 0.059, charcoal)
          for (let j = -5; j <= 5; j++) b.cyl(j * 0.083, -0.59, 0.55, 0.008, 0.32, ebony)
          b.box(0, -0.47, 0.55, 0.92, 0.022, 0.02, ebony)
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
export function buildModel(parts, cue, low = false) {
  const builder = createModelBuilder(atlasSize)
  // On Low keep the same silhouettes with fewer segments on small fittings.
  const b = low ? {
    ...builder,
    round: (x, y, z, w, h, d, r, mat, rot) => builder.round(x, y, z, w, h, d, r, mat, rot, 1),
    cyl: (x, y, z, r, h, mat, top, rot) => builder.cyl(x, y, z, r, h, mat, top, rot, r < 0.08 ? 8 : 20),
  } : builder
  table(b, low)
  room(b, low)
  for (const part of parts)
    b.movable(part, () => b.oval(0, 0, 0, R, R, R, [...colours[part.value], 9], null, low ? 24 : 40))
  b.movable(cue, () => addCue(b))
  return b.finish()
}

function addCue(b) {
  b.rod([0, 0, 0], [0, 0, 0.004], 0.0045, [0.09, 0.16, 0.28, 18])
  b.rod([0, 0, 0.004], [0, 0, 0.014], 0.0047, [0.81, 0.46, 0.14, 13])
  b.rod([0, 0, 0.014], [0, 0, 1.02], 0.0047, [...maple.slice(0, 3), 13], 0.011, 24)
  b.rod([0, 0, 1.02], [0, 0, 1.45], 0.011, [0.036, 0.013, 0.008, 13], 0.015, 24)
  for (const z of [1.029, 1.052, 1.391])
    b.rod([0, 0, z], [0, 0, z + 0.006], 0.014, [0.81, 0.46, 0.14, 13])
}
