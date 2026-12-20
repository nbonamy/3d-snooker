import { Vector3 } from 'three'

export const atlasSize = 512
export const probes = { lo: [-3.16, -0.85, -3.85], hi: [3.16, 2.4, 3.85], dims: [27, 15, 33] }
export const assets = { irradiance: './club.bin', probes: './club-probes.bin' }

// Linear irradiance at one metre. Spotlights overlap across the long bed.
const fixtures = [-1.12, 0, 1.12].map((z) => ({
  position: [0, 1.34, z],
  color: z === 0 ? [0.46, 0.48, 0.47] : [1.23, 1.18, 1.06],
  spot: { direction: [0, -1, 0], inner: 27, outer: 62, range: [1.8, 3.1] },
}))
export const hearthIndex = fixtures.length
for (const sign of [-1, 1]) fixtures.push({ position: [0, -0.17, 3.03 * sign], color: [0.46, 0.13, 0.024] })
export const sconceIndex = fixtures.length
const fixed = [{ x: 0, z: 0, w: 1.88, d: 3.72, height: 0.45, opacity: 0.94 }]
for (const sx of [-1, 1])
  for (const sz of [-1, 1]) {
    const color = [0.48, 0.237, 0.088]
    fixtures.push(
      { position: [sx * 1.55, 0.52, sz * 3.55], color },
      { position: [sx * 2.88, 0.52, sz * 1.98], color },
    )
    fixed.push(
      { x: sx * 2.08, z: sz * 3.37, w: 1.42, d: 0.71, height: 0.111 },
      { x: sx * 2.7, z: sz * 1.65, w: 0.71, d: 1.42, height: 0.111 },
    )
    for (const z of [0.58, 1.6]) fixed.push({ x: sx * 0.84, z: sz * z, w: 0.18, d: 0.18, height: 0.032 })
  }
export const lighting = {
  sun: new Vector3(0, 1, 0),
  sunlight: [0, 0, 0],
  skyTint: [0, 0, 0],
  core: new Vector3(0, 1.34, 0),
  bulb: [1.23, 1.08, 0.88],
  lamps: fixtures.map((f) => f.position),
  lampColor: [1, 1, 1],
  lampRange: [3.8, 6.8],
  background: [0.012, 0.008, 0.007],
  shadowRadius: 5,
  exposure: 0.86,
}
export const rendering = {
  camera: { near: 0.015, far: 24 },
  shadow: { size: 256 },
  occlusion: { strength: 0.64 },
  temporal: true,
  volumetrics: false,
  reflections: false,
  contacts: { bounds: [-3.2, -3.9, 3.2, 3.9], planes: [{ height: -0.85 }], fixed },
  lighting: { fixtures: { lights: fixtures, roughness: 0.42, bias: 0.12 } },
  materials: {
    types: { damask: 19, rug: 10, led: 21 },
    surfaces: [
      {
        id: 17,
        roughness: 0.44,
        texture: 'hide',
        projection: 'triplanar',
        tileSize: 0.15,
        relief: 0.00047,
      },
      { id: 16, roughness: 0.51 },
    ],
  },
}
export const bakeLighting = {
  ...lighting,
  bakeLights: fixtures.map(({ position, color }) => ({ position, color })),
}
