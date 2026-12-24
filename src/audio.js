import samples from './snooker.wav'
import { pockets, R } from './physics.js'

// One download. Each impact has its own 250 ms slot including room decay.
// The remaining 1.25 seconds are a seamless, filtered baize texture.
const slot = 0.25
const rollStart = 12 * slot
const recording = fetch(samples).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null)
let ctx, master, mix, bank, roll
let lastHit = -1, cluster = 0

export function unlock() {
  if (!window.AudioContext) return
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    mix = ctx.createDynamicsCompressor()
    mix.threshold.value = -10
    mix.knee.value = 6
    mix.ratio.value = 12
    mix.attack.value = 0.002
    mix.release.value = 0.09
    mix.connect(master).connect(ctx.destination)
    recording.then(async bytes => {
      if (bytes) bank = await ctx.decodeAudioData(bytes)
    }).catch(() => {}) // A decoder failure must not block a shot.
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {})
}

export function setMuted(muted) {
  if (!muted) unlock()
  if (master) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.006)
  if (muted) rolling(null)
}

// Project onto camera right so left and right still match after orbiting
// or turning the table sideways in overhead view.
function pan(ball, camera) {
  const m = camera.matrixWorldInverse.elements
  return Math.max(-0.78, Math.min(0.78, (m[0] * ball.x + m[4] * R + m[8] * ball.z + m[12]) * 0.58))
}

function voice() {
  const source = ctx.createBufferSource(), gain = ctx.createGain(), stereo = ctx.createStereoPanner()
  source.buffer = bank
  source.connect(gain).connect(stereo).connect(mix)
  return { source, gain: gain.gain, pan: stereo.pan }
}

export function sound(kind, speed, ball, camera, fullness = 1, delay = 0) {
  if (!bank || ctx.state !== 'running') return
  let t = ctx.currentTime + delay
  const strength = Math.min(1, (speed / 3.8) ** 0.6)
  let sample, level
  if (kind === 'cue') {
    sample = speed < 1.4 ? 0 : speed < 4.5 ? 1 : 2
    // Let the stroke build all the way to a full centre hit (8 m/s).
    // The impact curve used for balls and cushions tops out at 60% power.
    level = 0.76 * (speed / 8) ** 0.43
  } else if (kind === 'hit') {
    // Thin cuts have a brighter attack. Keep tightly packed contacts on
    // a break from stacking at full volume within a single audio block.
    sample = (fullness < 0.72 ? 5 : 3) + Math.floor(Math.random() * 2)
    cluster = t - lastHit < 0.014 ? cluster + 1 : 0
    lastHit = t
    t += Math.min(0.032, 0.00135 * cluster)
    level = 0.77 * strength / Math.sqrt(1 + cluster)
  } else if (kind === 'rail') {
    const jaw = pockets.some(p => Math.hypot(p.x - ball.x, p.z - ball.z) < 0.16)
    sample = jaw ? 9 : speed < 1.8 ? 7 : 8
    level = (jaw ? 0.073 : 0.038) * strength
  } else {
    // A ball still falls into the net even when it barely reaches the lip.
    sample = speed < 1.1 ? 10 : 11
    level = 0.044 + 0.042 * strength
  }
  const v = voice()
  v.pan.value = pan(ball, camera)
  v.gain.value = level
  const variation = kind === 'rail' ? 0.16 : 0.025
  v.source.playbackRate.value = 0.976 + 0.04 * strength + variation * (Math.random() - 0.5)
  v.source.start(t + (kind === 'pot' ? 0.075 : 0), sample * slot, slot)
}

// One bed of sound follows the moving balls. Weight position by kinetic
// energy and let the soft roll die away before the last residual spin.
export function rolling(balls, camera) {
  if (!bank) return
  let energy = 0, position = 0
  if (balls) {
    for (const b of balls) {
      if (b.down) continue
      const weight = b.vx * b.vx + b.vz * b.vz
      energy += weight
      position += weight * pan(b, camera)
    }
  }
  const t = ctx.currentTime
  if (energy < 0.0025) {
    if (roll) {
      roll.gain.setTargetAtTime(0, t, 0.014)
      roll.source.stop(t + 0.09)
      roll = null
    }
    return
  }
  if (!roll) {
    roll = voice()
    roll.source.loop = true
    roll.source.loopStart = rollStart
    roll.source.loopEnd = bank.duration
    roll.gain.value = 0
    roll.source.start(t, rollStart)
  }
  const pace = Math.min(1, Math.sqrt(energy) / 3.8)
  roll.pan.setTargetAtTime(position / energy, t, 0.055)
  roll.source.playbackRate.setTargetAtTime(0.55 + pace * 0.7, t, 0.06)
  roll.gain.setTargetAtTime(0.006 * pace ** 0.75, t, 0.035)
}
