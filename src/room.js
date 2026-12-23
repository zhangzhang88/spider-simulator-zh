// The room never changes, so two pictures of it are taken once and kept on the graphics card: where the
// sun reaches, and what everything reflects. A graphics reset wipes both. Phones do that to save power
// and busy computers do it too, so the pictures can be taken again, with everything that moves out of shot.
import * as T from 'three'
import {litUp} from './light.js'
import {GLOW} from './stage.js'
import {LOOK} from './phone.js'

// Seen from the middle of the table, for every reflection.
function film(renderer, scene) {
  const probe = new T.WebGLCubeRenderTarget(LOOK.film, {type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter}), eye = new T.CubeCamera(.01, 12, probe), pm = new T.PMREMGenerator(renderer)
  eye.position.set(.08, .16, -.02); eye.layers.enable(GLOW); scene.add(eye); eye.update(renderer, scene); scene.remove(eye)
  const shot = pm.fromCubemap(probe.texture); probe.dispose(); pm.dispose(); return shot
}

// `fixed` is what never moves: the room and its lights.
export function createRoom(renderer, scene, sun, shoot = film, fixed = scene.children) {
  const room = new Set(fixed); let shot = null
  sun.shadow.autoUpdate = false
  function picture() {
    const moving = scene.children.filter(o => o.visible && !room.has(o)), old = shot
    for (const o of moving) o.visible = false
    // Reflections are turned down to nothing, not taken off: without them every shader of the kitchen would be built once more, just for this.
    const glint = scene.environmentIntensity; scene.environmentIntensity = 0; sun.shadow.needsUpdate = true // drawn along with the first face
    try { shot = litUp(scene, () => shoot(renderer, scene)); scene.environment = shot.texture } finally { scene.environmentIntensity = glint; for (const o of moving) o.visible = true }
    old?.dispose()
  }
  picture()
  return {picture, dispose() { shot?.dispose(); shot = null }}
}
