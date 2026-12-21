import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping } from 'three'

// Short, overlapping tufts run predominantly along the length of the bed.
// Wrap the taps across the tile so filtering never finds a seam.
export function baizeMap() {
  const size = 512
  const fibres = new Uint8Array(size * size)
  let seed = 1981
  for (let i = 0; i < fibres.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    fibres[i] = seed >>> 24
  }
  const mask = fibres.length - 1
  const nap = fibres.map((value, i) => Math.round(
    (4 * value + 2 * fibres[(i - size) & mask] + fibres[(i - 2 * size) & mask] + fibres[(i + size) & mask]) / 8,
  ))
  const texture = new DataTexture(nap, size, size, RedFormat)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}
