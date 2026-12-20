import { bakeLayers } from '@nbonamy/3d/bake/layers.mjs'
import { writeFileSync } from 'node:fs'
import { buildModel } from '../src/model.js'
import { assets, atlasSize, probes, bakeLighting as lighting } from '../src/lighting.js'

const world = { atlasSize, probes, lighting, build: () => buildModel([], {}) }
const { buffers } = bakeLayers(world, [lighting], {
  samples: Number(process.argv[2] ?? 128),
  root: '.check/lighting',
})
for (const [key, path] of Object.entries(assets))
  writeFileSync(new URL('../public/' + path, import.meta.url), buffers[key])
