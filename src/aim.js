import * as T from 'three'

// Describe the areas of cloth affected by the cue shadow and guides.
// The engine shades these patches with the same material as the bed.
export function makeAimPatches(cue, capture) {
  const geometry = new T.BufferGeometry()
  // Shaft, incoming path, contact ring and five segments per outgoing path.
  const count = 13 * 4
  const position = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage)
  const normal = new T.BufferAttribute(new Float32Array(count * 3), 3)
  const pigment = new T.BufferAttribute(new Float32Array(count * 4), 4)
  const indices = []
  for (let i = 0; i < count; i++) {
    normal.setY(i, 1)
    pigment.setW(i, 2)
    if (i % 4 === 0) indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
  }
  geometry.setIndex(indices)
  geometry.setAttribute('position', position)
  geometry.setAttribute('normal', normal)
  geometry.setAttribute('pigment', pigment)
  let i
  // Extend each end by the local half-width to include rounded caps.
  function strip(x, z, endX, endZ, width, endWidth = width) {
    const length = Math.hypot(endX - x, endZ - z)
    const dx = length ? (endX - x) / length : 1, dz = length ? (endZ - z) / length : 0
    position.setXYZ(i++, x - width * (dx - dz), 0, z - width * (dz + dx))
    position.setXYZ(i++, x - width * (dx + dz), 0, z - width * (dz - dx))
    position.setXYZ(i++, endX + endWidth * (dx + dz), 0, endZ + endWidth * (dz - dx))
    position.setXYZ(i++, endX + endWidth * (dx - dz), 0, endZ + endWidth * (dz + dx))
  }
  function update(stick, white, guide) {
    i = 0
    strip(stick.x, stick.y, stick.x + 1.45 * stick.z, stick.y + 1.45 * stick.w, 0.045, 0.23)
    if (guide) {
      strip(white.x, white.z, guide.x, guide.z, 0.03)
      if (!guide.partial) strip(guide.x, guide.z, guide.x, guide.z, 0.075)
      if (guide.hit) {
        for (const path of [guide.target, guide.white]) {
          for (let j = 1; j < path.length; j++) {
            const a = path[j - 1], b = path[j]
            strip(a.x, a.z, b.x, b.z, 0.03, b.stopped ? 0.075 : 0.03)
          }
        }
      }
    }
    geometry.setDrawRange(0, i / 4 * 6)
    position.needsUpdate = true
  }

  const view = new T.Matrix4(), projection = new T.Matrix4()
  let lastShot, lastZone
  function prepare(scene, state, stick, ballsMoved) {
    if (!scene.setStaticCache) return
    const { camera } = scene
    const fixed = view.equals(camera.matrixWorldInverse) && projection.equals(camera.projectionMatrix)
    view.copy(camera.matrixWorldInverse)
    projection.copy(camera.projectionMatrix)
    const aiming = state.showCue && state.mode !== 1 && fixed && !ballsMoved
    scene.setStaticCache(aiming)
    if (state.shot !== lastShot || state.zone !== lastZone) scene.reset()
    lastShot = state.shot
    lastZone = state.zone
    if (aiming) update(stick, state.balls[0], state.guide)
  }
  return {
    config: { dynamic: [cue], patches: [geometry], capture },
    prepare,
    dispose: () => geometry.dispose(),
  }
}
