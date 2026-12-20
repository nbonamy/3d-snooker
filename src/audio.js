// Short modal impacts with a filtered noise attack and quiet early reflections.
const timbres = {
  hit: [[1970, 3550, 5460], 0.021],
  cue: [[515, 1040, 2370], 0.048],
  rail: [[148, 302, 677], 0.075],
  pot: [[106, 236, 511], 0.145],
}
let ctx, bus, noise
export function unlock() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume()
    return
  }
  if (!window.AudioContext) return
  ctx = new AudioContext()
  bus = ctx.createDynamicsCompressor()
  bus.connect(ctx.destination)
  noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.2), ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const room = ctx.createConvolver(),
    wet = ctx.createGain()
  const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 0.62), ctx.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const samples = impulse.getChannelData(ch)
    for (let i = 800; i < samples.length; i++)
      samples[i] = (Math.random() * 2 - 1) * Math.exp((-7 * i) / samples.length)
  }
  room.buffer = impulse
  wet.gain.value = 0.18
  bus.connect(room).connect(wet).connect(ctx.destination)
}
export function sound(kind, speed, x) {
  if (!ctx) return
  const [modes, duration] = timbres[kind],
    pan = ctx.createStereoPanner()
  pan.pan.value = Math.max(-1, Math.min(1, x * 0.63))
  pan.connect(bus)
  const volume = 0.22 * Math.min(1, Math.sqrt(speed * 0.36) + (kind === 'pot' ? 0.42 : 0))
  function play(start, scale) {
    const t = ctx.currentTime + start
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(volume * scale, t)
    gain.gain.exponentialRampToValueAtTime(0.00001, t + duration)
    gain.connect(pan)
    const src = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter()
    src.buffer = noise
    filter.frequency.value = modes[2] * 1.8
    src.connect(filter).connect(gain)
    src.start(t, 0, duration)
    for (const [i, f] of modes.entries()) {
      const tone = ctx.createOscillator(),
        level = ctx.createGain()
      tone.frequency.value = f * (0.96 + 0.08 * Math.random())
      level.gain.value = 0.72 / (1 + i)
      tone.connect(level).connect(gain)
      tone.start(t)
      tone.stop(t + duration)
    }
  }
  play(0, 1)
  if (kind === 'pot') {
    play(0.068, 0.6)
    play(0.14, 0.28)
  }
}
