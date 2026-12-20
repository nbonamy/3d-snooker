// Tileable pebbled hide. Distances to the closest two pores give a fine
// network of creases, shared by the leather colour and relief maps.
export function leatherMap() {
  const size = 256,
    cells = 32
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  const image = ctx.createImageData(size, size)
  let seed = 341
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const centers = Array.from({ length: cells * cells }, () => [random(), random()])
  for (let i = 0; i < size * size; i++) {
    const u = ((i % size) * cells) / size,
      v = (Math.floor(i / size) * cells) / size
    let a = 10,
      b = 10
    for (let y = Math.floor(v) - 1; y <= Math.floor(v) + 1; y++) {
      for (let x = Math.floor(u) - 1; x <= Math.floor(u) + 1; x++) {
        const [dx, dy] = centers[((y + cells) % cells) * cells + ((x + cells) % cells)]
        const d = (x + dx - u) ** 2 + (y + dy - v) ** 2
        if (d < a) {
          b = a
          a = d
        } else if (d < b) b = d
      }
    }
    const value = 248 - 55 * Math.exp(-10 * (Math.sqrt(b) - Math.sqrt(a))) - 19 * random()
    image.data.set([value, value, value, 255], i * 4)
  }
  ctx.putImageData(image, 0, 0)
  return canvas.toDataURL()
}
