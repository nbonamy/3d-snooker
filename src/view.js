import { createEngine } from '@nbonamy/3d'
import { surfacePlan } from '@nbonamy/3d/engine/render/mapped.js'
import { assets, atlasSize, probes, lighting, rendering, hearthIndex } from './lighting.js'
import * as T from 'three'
import { makeAimLayer, clubMaterial } from './aim.js'
import { makeFire } from './fire.js'
import { baizeMap } from './baize.js'
import { leatherMap } from './leather.js'
import { buildModel, colours } from './model.js'
import { R } from './physics.js'
import fragment from './club.glsl?raw'

const profiles = {
  high: { mode: 'auto', density: 2, pixels: 4e6, fire: true },
  medium: { mode: 'auto', density: 1.25, pixels: 2e6 },
  low: { mode: 'basic', density: 1, pixels: 640000 },
}

// The original Git pin predates rendering.materials.shader. Keep the same
// surface lighting on its merged geometry when running without the link.
function pinnedRenderer(scene, uniforms) {
  const world = new T.Scene()
  const material = clubMaterial(uniforms)
  world.add(new T.Mesh(scene.model.geometry, material))
  return (t) => {
    scene.uniforms.time.value = t
    scene.renderer.render(world, scene.camera)
  }
}
export async function makeView(canvas, balls, initialQuality = 'high') {
  const supportsShader = 'custom' in surfacePlan({})
  const cue = { x: 0, z: 0 },
    parts = balls.map((b) => ({ ...b }))
  const uniforms = {
    uBackdrop: { value: false },
    uFire: { value: null },
    uFlames: { value: false },
    uFrames: { value: new T.Vector4() },
    uFireLight: { value: 0.3 },
    uBalls: { value: balls.map(() => new T.Vector3()) },
    uPaint: { value: balls.map((o) => new T.Vector3(...colours[o.value])) },
    uStick: { value: new T.Vector4() },
    uMark: { value: new T.Vector4() },
    uZone: { value: new T.Vector3() },
    uGuide: { value: 1 },
    uLine: { value: new T.Vector3() },
    uStops: { value: new T.Vector2() },
    uPaths: { value: Array.from({ length: 6 }, () => new T.Vector4()) },
    uCloth: { value: new T.Vector3(0.008, 0.313, 0.105) },
    uBaize: { value: baizeMap() },
  }
  let engine, scene, camera, model, drawScene, fire, quality, requested, aimLayer
  let loading = false, lastMode, lastState, redraw, idleSamples, lastTime, lastShot, lastZone

  // Only Low changes the rendering pipeline. Keep the same canvas and the
  // game's live ball and camera state when replacing the engine instance.
  async function loadRenderer(mode) {
    const basic = mode === 'basic'
    const next = createEngine(canvas, { mode, rendererOptions: { antialias: true } })
    // Both renderers use the same context. Invalidate cached GL state so
    // the current one can keep drawing while the next loads the lightmaps.
    scene?.renderer.resetState()
    const materials = basic ? {} : rendering.materials
    const world = {
      build: () => buildModel(parts, cue, basic),
      textures: basic ? {} : { hide: leatherMap() },
      assets,
      atlasSize,
      probes,
      lighting,
      aperture: 0,
      environment: { center: [0, 0.54, 0], exclude: 0.45, resolution: 128 },
      rendering: { ...rendering, materials: { ...materials, shader: { fragment, uniforms } } },
    }
    let nextScene
    try {
      nextScene = await next.load(world)
    } catch (error) {
      next.dispose()
      if (basic) throw error
      console.warn('Room lighting unavailable, using basic rendering.', error)
      if (!scene) await loadRenderer('basic')
      return
    }
    if (engine) {
      aimLayer?.dispose()
      uniforms.uBaize.value.dispose()
      engine.dispose()
      nextScene.renderer.resetState()
    }
    engine = next
    scene = nextScene
    camera = scene.camera
    model = scene.model
    drawScene = scene.uniforms.uBalls ? scene.render : pinnedRenderer(scene, uniforms)
    aimLayer = basic && scene.uniforms.uBalls ? makeAimLayer(scene, uniforms, cue) : null
    lastMode = undefined
    for (const pos of uniforms.uBalls.value) pos.setScalar(NaN)
  }
  async function setQuality(value) {
    requested = value
    if (loading || quality === value) return
    loading = true
    try {
      // Rapid keyboard changes may arrive while the room assets are loading.
      while (requested !== quality) {
        const next = requested
        let animation
        if (profiles[next].fire) {
          try { animation = await makeFire() }
          catch (error) { console.warn('Fire texture unavailable, using embers.', error) }
          if (requested !== next) {
            animation?.texture.dispose()
            continue
          }
        }
        fire?.texture.dispose()
        if (!scene || (supportsShader && profiles[next].mode !== profiles[quality].mode))
          await loadRenderer(supportsShader ? profiles[next].mode : 'basic')
        fire = animation
        uniforms.uFlames.value = !!fire
        uniforms.uFire.value = fire?.texture ?? null
        quality = next
        resize()
      }
    } finally {
      loading = false
    }
  }
  function render(t, layer) {
    const flicker = fire ? fire.update(uniforms.uFrames.value, t) : 0.3
    uniforms.uFireLight.value = flicker
    if (scene.mode === 'hdr') {
      for (let i = hearthIndex; i < hearthIndex + 2; i++) {
        const color = rendering.lighting.fixtures.lights[i].color
        scene.uniforms.fixtureColor.value[i].set(
          color[0] * flicker,
          color[1] * flicker,
          color[2] * flicker,
          0,
        )
      }
    }
    if (layer) layer.draw(lastState, matrix, t)
    else drawScene(t)
    camera.updateProjectionMatrix()
    if (canvas.dataset.renderer !== scene.mode) canvas.dataset.renderer = scene.mode
    if (canvas.dataset.quality !== quality) canvas.dataset.quality = quality
  }
  function resize() {
    aimLayer?.invalidate()
    const { density: limit, pixels } = profiles[quality]
    const density = Math.max(devicePixelRatio, scene.mode === 'hdr' ? 1.5 : 1)
    scene.resize(innerWidth, innerHeight, Math.min(density, limit, Math.sqrt(pixels / (innerWidth * innerHeight))))
    redraw = true
  }
  canvas.addEventListener('webglcontextrestored', () => {
    aimLayer?.invalidate()
    redraw = true
  })
  await setQuality(initialQuality)
  const rotation = new T.Quaternion(),
    matrix = new T.Matrix4(),
    target = new T.Vector3(),
    ray = new T.Raycaster()
  function ground(x, y) {
    ray.setFromCamera({ x: (2 * x) / innerWidth - 1, y: 1 - (2 * y) / innerHeight }, camera)
    return ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -R), new T.Vector3())
  }
  function draw(state, t) {
    lastState = state
    redraw = false
    lastTime = t
    const { balls, angle, guide, mode, zoom, yaw, pitch, tip, pull } = state
    const a = balls[0],
      aspect = camera.aspect
    const dx = Math.sin(angle),
      dz = -Math.cos(angle)
    if (mode !== lastMode) {
      // The fixed overhead projection needs stable samples on the brass inlays.
      // Its greater distance also allows a tighter depth range for the flush trim.
      scene.setTemporal?.(mode !== 2)
      camera.near = mode === 2 ? 1 : rendering.camera.near
      scene.reset()
      lastMode = mode
    }
    camera.up.set(0, 1, 0)
    if (mode === 1) {
      // Pull back as the eye rises so the white and long pots stay in frame.
      const height = state.cueHeight
      const back = Math.max(0.79, 0.51 + height)
      camera.position.set(a.x - dx * back, height, a.z - dz * back)
      target.set(a.x + dx * 0.49, 0, a.z + dz * 0.49)
      camera.fov = 38
    } else if (mode === 2) {
      camera.position.set(0, 7, 0)
      camera.up.set(aspect > 1.3 ? -1 : 0, 0, aspect > 1.3 ? 0 : -1)
      target.set(0, 0, 0)
      camera.fov =
        (2 *
          Math.atan((aspect > 1.3 ? Math.max(1.48, 2.1 / aspect) : Math.max(2.62, 1.13 / aspect)) / 7) *
          180) /
        Math.PI
    } else {
      const narrow = Math.max(0, Math.min(1, (1.42 - aspect) * 1.3))
      const offset = (0.49 - 0.25 * narrow) * Math.abs(Math.cos(yaw))
      // Orbit from just above the cushions to nearly vertical, keeping the
      // original framing at neutral pitch on both narrow and wide screens.
      const height = 1.44 + 2.7 * narrow
      const distance = Math.hypot(3.63 - offset, height)
      const base = Math.atan2(height, 3.63 - offset)
      const elevation = base + pitch * (pitch < 0 ? base - 0.1 : 1.51 - base)
      const radius = offset + distance * Math.cos(elevation)
      camera.position.set(Math.sin(yaw) * radius, distance * Math.sin(elevation), Math.cos(yaw) * radius)
      target.set(Math.sin(yaw) * offset, 0, Math.cos(yaw) * offset)
      camera.fov = Math.max(38 + 11 * narrow, (2 * Math.atan(0.263 / aspect) * 180) / Math.PI)
    }
    camera.lookAt(target)
    camera.updateMatrixWorld()
    if (mode === 0) {
      // Fit the near pockets as the camera travels around the long rail.
      const corner = new T.Vector3()
      let slope = Math.tan((camera.fov * Math.PI) / 360)
      for (const x of [-1.025, 1.025])
        for (const z of [-1.92, 1.92]) {
          corner.set(x, 0.04, z).applyMatrix4(camera.matrixWorldInverse)
          slope = Math.max(
            slope,
            Math.abs(corner.x) / (-corner.z * aspect * 0.95),
            Math.abs(corner.y) / (-corner.z * 0.76),
          )
        }
      camera.fov = (360 * Math.atan(slope)) / Math.PI
    }
    camera.zoom = zoom
    // Pan the projection after fitting so automatic framing won't undo a drag.
    if (mode === 0 && (state.panX || state.panY)) {
      camera.setViewOffset(aspect, 1, state.panX * aspect * zoom, state.panY * zoom, aspect, 1)
    } else if (camera.view?.enabled) camera.clearViewOffset()
    else camera.updateProjectionMatrix()
    const layer = mode !== 1 && state.showCue ? aimLayer : null
    if (!layer) aimLayer?.invalidate()
    for (let i = 0; i < balls.length; i++) {
      const o = balls[i],
        pos = uniforms.uBalls.value[i]
      const f = o.down ? Math.min(1, (t - (o.fall ?? -100)) / 0.22) : 0
      const x = o.x + (o.pocket ? o.pocket.x - o.x : 0) * f,
        z = o.z + (o.pocket ? o.pocket.z - o.z : 0) * f
      const y = f === 1 ? -3 : R - 0.17 * f * f
      // Potted balls can retain spin in the simulation. Once hidden, they
      // no longer rotate or cast a shadow on the table.
      if (pos.x !== x || pos.z !== z || pos.y !== y || (!o.down && o.s)) {
        layer?.invalidate()
        pos.set(x, y, z)
        model.updateTransform(
          parts[i],
          matrix.makeRotationFromQuaternion(rotation.fromArray(o.rotation)).setPosition(x, y, z),
        )
      }
    }
    const back = R * Math.sqrt(1 - tip.x ** 2 - tip.y ** 2) + pull
    const x = a.x - dx * back - dz * tip.x * R,
      z = a.z - dz * back + dx * tip.x * R
    const y = state.showCue ? R * (1 + tip.y) : -4
    matrix.makeRotationFromEuler(new T.Euler(-0.085, -angle, 0, 'YXZ')).setPosition(x, y, z)
    if (!layer) model.updateTransform(cue, matrix)
    uniforms.uStick.value.set(x, z, state.showCue ? -dx : 0, state.showCue ? -dz : 0)
    const { zone, shot } = state
    if (shot !== lastShot || zone !== lastZone) layer?.invalidate()
    lastShot = shot
    lastZone = zone
    if (shot) {
      const target = state.target
      uniforms.uMark.value.set(target.x, target.z, shot.pocket.x, shot.pocket.z)
    } else uniforms.uMark.value.set(0, 0, 0, 0)
    uniforms.uZone.value.set(zone?.x ?? 0, zone?.z ?? 0, zone?.radius ?? 0)
    uniforms.uGuide.value = !guide ? 0 : guide.partial ? 1 : guide.hit ? 3 : 2
    if (guide) {
      uniforms.uLine.value.set(guide.x, guide.stopped ? 0 : guide.legal ? 1 : -1, guide.z)
      if (guide.hit) {
        uniforms.uStops.value.set(guide.white.at(-1).stopped ? 1 : 0, guide.target.at(-1).stopped ? 1 : 0)
        uniforms.uPaths.value.forEach((v, i) => {
          const white = guide.white[i] ?? guide.white.at(-1)
          const target = guide.target[i] ?? guide.target.at(-1)
          v.set(white.x, white.z, target.x, target.z)
        })
      }
    }
    render(t, layer)
    idleSamples = scene.mode === 'hdr' && mode !== 2 ? 10 : 0
  }
  function idle(t) {
    if (redraw && lastState) return draw(lastState, t)
    if (fire) return render(t)
    // Let temporal antialiasing settle at a fixed time, then leave the
    // canvas untouched until input or motion changes the table.
    if (idleSamples > 0) {
      idleSamples--
      render(lastTime)
    }
  }
  function setCloth(rgb) {
    aimLayer?.invalidate()
    uniforms.uCloth.value.fromArray(rgb)
    scene.reset()
    redraw = true
  }
  return { draw, resize, ground, idle, setCloth, setQuality, get scene() { return scene } }
}
