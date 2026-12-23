// The spider is made of code, so it is there long before the kitchen has come down the wire. Until then
// it stands alone in the dark on a bit of wood: day breaks as the room arrives, and then the room fades
// in around it. Nothing here is seen again after that.
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {field, lit, noise} from './light.js'

export const GLOW = 3 // a layer only reflections see
const {smoothstep, damp, clamp} = T.MathUtils

export function createStage(scene, at) {
  const group = new T.Group(), fade = {value: 1}
  const wood = lit(new T.MeshStandardMaterial({color: 0x4a2412, roughness: .82, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2}), {still: true})
  wood.onBeforeCompile = (before => function (shader, renderer) {
    before.call(this, shader, renderer); shader.uniforms.fade = fade
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position.xz;')
    shader.fragmentShader = 'uniform float fade; varying vec2 vSpot;\n' + noise + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 g = vSpot * 1000.; float px = length(fwidth(g)), fibre = grain(vec2(g.x * .16, g.y * 1.5)), fine = grain(vec2(g.x * .5, g.y * 5.)), band = grain(vec2(g.x * .02 + 3., g.y * .22));
        diffuseColor.rgb *= .45 + .5 * band + .45 * fibre + .4 * (fine - .5) * seen(px * 5.); }`).replace('#include <opaque_fragment>', `#include <opaque_fragment>
      gl_FragColor.a = fade; gl_FragColor.rgb *= pow(smoothstep(.15, .012, length(vSpot)), 1.7);`)
  })(wood.onBeforeCompile)
  wood.customProgramCacheKey = () => 'stage'
  const floor = new T.Mesh(new T.CircleGeometry(.6, 48).rotateX(-Math.PI / 2), wood)
  floor.position.set(at.x, .00002, at.z); floor.receiveShadow = true; floor.renderOrder = 2; group.add(floor)
  // A window and a lamp that are only there as reflections, in the eyes above all.
  const pane = (w, h, x, y, z, colour) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({color: colour, side: T.DoubleSide})); m.position.set(at.x + x, y, at.z + z); m.lookAt(at.x, .02, at.z); m.layers.set(GLOW); group.add(m) }
  const day = new T.Color(5.2, 4.3, 3.1), lamp = new T.Color(2.2, 1.15, .42), sky = new T.Color(1.1, 1.35, 1.8)
  for (const [x, y] of [[-.2, .72], [.12, .72], [-.2, 1.1], [.12, 1.1]]) pane(.28, .34, x - .75, y, 1.35, day)
  pane(.24, .7, 1.2, .5, .9, lamp); pane(1.3, .3, .2, 1.1, -1.1, sky)
  scene.add(group)
  return {group, fade, remove() { scene.remove(group); group.traverse(o => { o.geometry?.dispose(); o.material?.dispose() }) }}
}
// A level floor to stand on until there is a table.
export function levelGround() {
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-3, 0, -3, -3, 0, 3, 3, 0, 3, -3, 0, -3, 3, 0, 3, 3, 0, -3]), 3))
  return new MeshBVH(g)
}

// How far the morning has come. `load` is what has arrived, 0 to 1; `open` starts the kitchen fading in.
// The reflections go out for a moment in between, because they are swapped for those of the kitchen.
export function createDawn(scene, sun, stage) {
  let light = 0, settled = 0, glint = 1, phase = 'dark', shut = null
  const full = sun.intensity
  field.settled.value = 0; sun.shadow.intensity = 0
  function apply() {
    const s = smoothstep(settled, 0, 1)
    field.settled.value = s; field.glint.value = scene.environmentIntensity = glint; sun.shadow.intensity = s; stage.fade.value = 1 - s
    scene.backgroundIntensity = (scene.userData.sky || 0) * s; sun.intensity = full * (.16 + .84 * light)
  }
  apply()
  return {
    get settled() { return settled }, get done() { return phase === 'day' },
    close() { phase = 'close'; return new Promise(r => { shut = r }) },
    open() { phase = 'open' },
    step(dt, load) {
      if (phase === 'day') return
      light = phase === 'dark' ? damp(light, clamp(load, 0, 1), 1.6, dt) : Math.min(1, light + dt * 1.2)
      if (phase === 'close') { glint = Math.max(0, glint - dt / .28); if (!glint) { shut?.(); shut = null } }
      if (phase === 'open') { settled = Math.min(1, settled + dt / 2.1); glint = Math.min(1, glint + dt / .9); if (settled === 1 && light === 1) { phase = 'day'; stage.remove() } }
      apply()
    }
  }
}
