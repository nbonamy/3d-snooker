import { createModelBuilder } from '@nbonamy/3d'
import * as T from 'three'
import { addCue, slate } from './model.js'
import { atlasSize, lighting } from './lighting.js'
import fragment from './club.glsl?raw'

// Match the engine's basic lighting and output curve on the moving cue
// and on the narrow patches of baize affected by its shadow and guides.
export function clubMaterial(uniforms, depth) {
  return new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    side: T.DoubleSide,
    defines: { AIM_LAYER: !!depth },
    uniforms: {
      ...uniforms,
      uDepth: { value: depth },
      uSlate: { value: new T.Vector2(slate.halfWidth, slate.halfLength) },
      exposure: { value: depth ? lighting.exposure : 1 },
    },
    vertexShader: `
      in vec4 pigment;
      out vec4 paint;
      out vec3 p,n;
      out vec2 st;
      void main(){
        p=(modelMatrix*vec4(position,1.)).xyz;
        n=mat3(modelMatrix)*normal;
        paint=pigment;
        st=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      in vec4 paint;
      in vec3 p,n;
      in vec2 st;
      out vec4 color;
      uniform float exposure;
      uniform sampler2D uDepth;
      uniform vec2 uSlate;
      ${fragment}
      void main(){
#ifdef AIM_LAYER
        // The 3D cue can cross the rails. Its shadow and the aiming lines
        // belong only where the visible surface coincides with the baize.
        float dz=gl_FragCoord.z-texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r;
        float tolerance=fwidth(gl_FragCoord.z)+.0000003;
        if(paint.w==2.){
          if(any(greaterThan(abs(p.xz),uSlate))||abs(dz)>tolerance)discard;
        }else if(dz>0.)discard;
#endif
        vec3 rgb;
        shadeSurface(round(paint.w),p,normalize(n)*(gl_FrontFacing?1.:-1.),normalize(cameraPosition-p),paint.rgb,st,rgb);
        rgb*=exposure;
        color=linearToOutputTexel(vec4(rgb/(1.+.36*rgb),1.));
      }`,
  })
}

// Cover just the moving marks. The same shader draws the exact lines, bends,
// stops and penumbra as in cue view. No need to shade the whole cloth.
function patches(material) {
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
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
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
  return { mesh, update }
}

// For a fixed camera, retain the engine's colour and depth on the GPU.
export function makeAimLayer(scene, uniforms, cuePart) {
  const { renderer, camera } = scene
  const target = new T.WebGLRenderTarget(1, 1, {
    colorSpace: T.SRGBColorSpace,
    depthTexture: new T.DepthTexture(1, 1),
    samples: 4,
  })
  const background = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    depthWrite: false,
    uniforms: { image: { value: target.texture } },
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `
      uniform sampler2D image;
      out vec4 color;
      void main(){
        ivec2 pixel=ivec2(gl_FragCoord.xy);
        color=linearToOutputTexel(texelFetch(image,pixel,0));
      }`,
  }))
  background.frustumCulled = false
  background.renderOrder = -1
  const world = new T.Scene()
  const material = clubMaterial(uniforms, target.depthTexture)
  const marks = patches(material)
  const builder = createModelBuilder(atlasSize)
  addCue(builder)
  const cue = new T.Mesh(builder.finish().geometry, material)
  cue.matrixAutoUpdate = false
  world.add(background, marks.mesh, cue)
  const projection = new T.Matrix4(), view = new T.Matrix4()
  const hidden = new T.Matrix4().makeTranslation(0, -4, 0)
  let valid = false
  function draw(state, transform, t) {
    const canvas = renderer.domElement
    if (!valid || !view.equals(camera.matrixWorldInverse) || !projection.equals(camera.projectionMatrix)) {
      target.setSize(canvas.width, canvas.height)
      scene.model.updateTransform(cuePart, hidden)
      uniforms.uBackdrop.value = true
      try {
        renderer.setRenderTarget(target)
        scene.render(t)
      } finally {
        renderer.setRenderTarget(null)
        uniforms.uBackdrop.value = false
      }
      view.copy(camera.matrixWorldInverse)
      projection.copy(camera.projectionMatrix)
      valid = true
    }
    marks.update(uniforms.uStick.value, state.balls[0], state.guide)
    cue.matrix.copy(transform)
    cue.matrixWorldNeedsUpdate = true
    renderer.render(world, camera)
  }
  function dispose() {
    target.dispose()
    background.geometry.dispose()
    background.material.dispose()
    cue.geometry.dispose()
    marks.mesh.geometry.dispose()
    material.dispose()
  }
  return { draw, invalidate() { valid = false }, dispose }
}
