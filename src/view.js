import { createEngine } from '@nbonamy/3d'
import { assets, atlasSize, probes, lighting, rendering, hearthIndex } from './lighting.js'
import * as T from 'three'
import { makeAimPatches } from './aim.js'
import { makeFire } from './fire.js'
import { baizeMap } from './baize.js'
import { leatherMap } from './leather.js'
import { buildModel, colours } from './model.js'
import { R } from './physics.js'
import fragment from './club.glsl?raw'

const profiles = {
  high: { mode: 'auto', density: 2, pixels: 2_350_000, fire: true },
  medium: { mode: 'auto', density: 1.25, pixels: 2e6 },
  low: { mode: 'basic', density: 1, pixels: 640000 },
}

export async function makeView(canvas, balls, initialQuality = 'high') {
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
  let engine, scene, camera, model, fire, quality, requested, patches
  let loading = false, lastMode, lastState, redraw, idleSamples, lastTime

  // Switch modes on one renderer. Older engine checkouts choose a mode
  // at construction, so reuse those only if the mode already matches.
  async function loadRenderer(mode, low = mode === 'basic') {
    const next = engine?.supportsLoadMode || scene?.mode === mode
      ? engine
      : createEngine(canvas, {
        mode, resolutionKey: 'snooker.resolution', resolutionBasis: 'viewport', allowSupersampling: true,
        rendererOptions: { antialias: true },
      })
    const materials = low ? {} : rendering.materials
    // Keep the full effects for High and Medium on devices that fall back
    // to basic automatically. Only an explicit Low selection cuts them.
    const shader = { fragment: low ? '#define SNOOKER_LOW\n' + fragment : fragment, uniforms }
    const nextPatches = low ? makeAimPatches(cue, uniforms.uBackdrop) : null
    // On Low the engine's contact map covers the cloth. The small core
    // grounds each ball and the broader shadow falls away from the lamps.
    const contacts = low ? {
      bounds: [-1, -1.9, 1, 1.9],
      density: 192,
      planes: [{ height: 0 }],
      moving: () => uniforms.uBalls.value.filter(p => p.y > 0).flatMap(({ x, z }) => [
        { x, z, w: 0.03, d: 0.03, height: 0.012 },
        { x: 1.021 * x, z: 1.021 * z, w: 0.055, d: 0.074, height: 0.023, opacity: 0.94 },
      ]),
    } : rendering.contacts
    const world = {
      build: () => buildModel(parts, cue, low),
      textures: low ? {} : { hide: leatherMap() },
      assets,
      atlasSize,
      probes,
      lighting,
      aperture: 0,
      environment: { center: [0, 0.54, 0], exclude: 0.45, resolution: 128 },
      rendering: { ...rendering, contacts, staticCache: nextPatches?.config, materials: { ...materials, shader } },
    }
    let nextScene
    try {
      nextScene = await next.load(world, { mode })
    } catch (error) {
      nextPatches?.dispose()
      if (next !== engine) next.dispose()
      if (mode === 'basic') throw error
      console.warn('Room lighting unavailable, using basic rendering.', error)
      await loadRenderer('basic', false)
      return
    }
    if (engine && next !== engine) {
      uniforms.uBaize.value.dispose()
      engine.dispose()
    }
    engine = next
    patches?.dispose()
    patches = nextPatches
    scene = nextScene
    camera = scene.camera
    model = scene.model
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
        if (!scene || profiles[next].mode !== profiles[quality].mode)
          await loadRenderer(profiles[next].mode)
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
  function render(t, active = false) {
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
    if (active) scene.render(t)
    else scene.render(t, false, false)
    camera.updateProjectionMatrix()
    if (canvas.dataset.renderer !== scene.mode) canvas.dataset.renderer = scene.mode
    if (canvas.dataset.quality !== quality) canvas.dataset.quality = quality
    resolution?.onRender?.()
  }
  function resize() {
    if (engine.setResolution) scene.resize(innerWidth, innerHeight, quality)
    else {
      // Older local engine checkouts expect a numeric pixel ratio.
      const { density, pixels } = profiles[quality]
      const ratio = Math.min(devicePixelRatio, density, Math.sqrt(pixels / (innerWidth * innerHeight)))
      scene.resize(innerWidth, innerHeight, ratio)
    }
    redraw = true
  }
  canvas.addEventListener('webglcontextrestored', () => {
    redraw = true
  })
  await setQuality(initialQuality)
  const resolution = engine.setResolution && {
    viewport: engine.supportsViewportResolution === true,
    modes: engine.resolutionModes ?? ['auto', 1, 0.85, 0.7, 0.5],
    get info() { return engine.getResolution() },
    set(mode) {
      engine.setResolution(mode)
      redraw = true
    },
  }
  const rotation = new T.Quaternion(),
    matrix = new T.Matrix4(),
    target = new T.Vector3(),
    ray = new T.Raycaster()
  function ground(x, y) {
    ray.setFromCamera({ x: (2 * x) / innerWidth - 1, y: 1 - (2 * y) / innerHeight }, camera)
    return ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -R), new T.Vector3())
  }
  function draw(state, t, active = true) {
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
    let ballsMoved = false
    for (let i = 0; i < balls.length; i++) {
      const o = balls[i],
        pos = uniforms.uBalls.value[i]
      const f = o.down ? Math.min(1, (t - (o.fall ?? -100)) / 0.22) : 0
      const x = o.x + (o.pocket ? o.pocket.x - o.x : 0) * f,
        z = o.z + (o.pocket ? o.pocket.z - o.z : 0) * f
      const y = f === 1 ? -3 : R - 0.17 * f * f
      // Potted balls can retain spin in the simulation. Once hidden, they
      // no longer rotate or cast a shadow on the table.
      const moved = pos.x !== x || pos.z !== z || pos.y !== y
      if (moved || (!o.down && o.s)) {
        ballsMoved ||= moved
        pos.set(x, y, z)
        model.updateTransform(
          parts[i],
          matrix.makeRotationFromQuaternion(rotation.fromArray(o.rotation)).setPosition(x, y, z),
        )
      }
    }
    if (patches && ballsMoved) scene.moved()
    const back = R * Math.sqrt(1 - tip.x ** 2 - tip.y ** 2) + pull
    const x = a.x - dx * back - dz * tip.x * R,
      z = a.z - dz * back + dx * tip.x * R
    const y = state.showCue ? R * (1 + tip.y) : -4
    matrix.makeRotationFromEuler(new T.Euler(-0.085, -angle, 0, 'YXZ')).setPosition(x, y, z)
    model.updateTransform(cue, matrix)
    uniforms.uStick.value.set(x, z, state.showCue ? -dx : 0, state.showCue ? -dz : 0)
    const { zone, shot } = state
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
    patches?.prepare(scene, state, uniforms.uStick.value, ballsMoved)
    render(t, active)
    idleSamples = scene.mode === 'hdr' && mode !== 2 ? 10 : 0
  }
  function idle(t) {
    if (redraw && lastState) return draw(lastState, t, false)
    if (fire || (quality === 'high' && resolution?.info.testing)) return render(t)
    // Let temporal antialiasing settle at a fixed time, then leave the
    // canvas untouched until input or motion changes the table.
    if (idleSamples > 0) {
      idleSamples--
      render(lastTime)
    }
  }
  function setCloth(rgb) {
    uniforms.uCloth.value.fromArray(rgb)
    scene.reset()
    redraw = true
  }
  return { draw, resize, ground, idle, setCloth, setQuality, resolution, get scene() { return scene } }
}
