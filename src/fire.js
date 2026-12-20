import { LinearFilter, TextureLoader, Vector4 } from 'three'
import atlas from './flames.webp'

// 16 × 16 frames of fire, with the last eight crossfaded into the start.
// Derive light intensity from the footage once, with no GPU readback in play.
export async function makeFire() {
  const texture = await new TextureLoader().loadAsync(atlas)
  texture.generateMipmaps = false
  texture.minFilter = LinearFilter
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(texture.image, 0, 0, 128, 128)
  const { data } = ctx.getImageData(0, 0, 128, 128)
  const energy = new Float32Array(256)
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 128; x++)
      energy[16 * (y >> 3) + (x >> 3)] += data[4 * (128 * y + x) + 1]
  const mean = energy.reduce((a, b) => a + b) / 256
  function brightness(frame) {
    const i = Math.floor(frame)
    return (energy[i] + (energy[(i + 1) % 256] - energy[i]) * (frame - i)) / mean
  }
  const frames = new Vector4()
  const light = { value: 1 }
  return {
    uniforms: { uFire: { value: texture }, uFrames: { value: frames }, uFireLight: light },
    update(seconds) {
      // A single, slower clock keeps flame, sparks and reflected light in sync.
      const t = seconds * 0.6
      frames.set((t * 29) % 256, (t * 25.3 + 93) % 256, (t * 32.7 + 177) % 256, t)
      // The logs supply steady heat between flares.
      light.value = 0.41 + 0.32 * brightness(frames.x) + 0.15 * brightness(frames.y) + 0.12 * brightness(frames.z)
      return light.value
    },
  }
}
