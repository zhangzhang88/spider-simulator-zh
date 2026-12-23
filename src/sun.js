// The sun, twice. One shadow map covers the whole table, and a close one follows the animal so that every hair shows.
import {DirectionalLight, Vector3} from 'three'
import {CLOSE} from './light.js'
import {castSize} from './hair.js'

const UP = new Vector3(0, 1, 0), at = new Vector3()
export function createSun() {
  const sun = new DirectionalLight(0xffffff, 1), close = new DirectionalLight(0x000000, 1), dir = new Vector3(), side = new Vector3(), top = new Vector3(); let half = 0, texel = 0
  // In a portrait the close map covers only the animal. In play it covers its surroundings.
  function reach(to) {
    if (half === to) return
    half = to; texel = half * 2 / close.shadow.mapSize.x; Object.assign(close.shadow.camera, {left: -half, right: half, top: half, bottom: -half}); close.shadow.camera.updateProjectionMatrix()
    close.shadow.intensity = CLOSE.soft(half); close.shadow.normalBias = half * .0009
  }
  return {
    sun, close, lights: [sun, sun.target, close, close.target],
    // `towards` points at the sun. `look` has the size of both maps.
    rise(towards, energy, look) {
      dir.copy(towards); side.crossVectors(UP, dir).normalize(); top.crossVectors(dir, side)
      sun.color.setRGB(1, .8, .56); sun.intensity = energy; sun.castShadow = close.castShadow = true
      sun.position.copy(dir).multiplyScalar(2.2).add(at.set(0, .1, 0)); sun.target.position.set(0, .1, 0)
      sun.shadow.mapSize.set(look.sun, look.sun); Object.assign(sun.shadow.camera, {left: -1.3, right: 1.3, top: 1, bottom: -1, near: .3, far: 4.4}); sun.shadow.bias = -.00012; sun.shadow.normalBias = .0012; sun.shadow.radius = 1.4
      close.shadow.mapSize.set(look.close, look.close); castSize.value.setScalar(look.close); Object.assign(close.shadow.camera, {near: CLOSE.near, far: CLOSE.far}); close.shadow.bias = -.0004; reach(.055)
    },
    // The close map moves by whole texels, so the edges of shadows stand still while it does.
    follow(point, to) {
      reach(to); at.copy(point)
      for (const axis of [side, top]) { const d = at.dot(axis); at.addScaledVector(axis, Math.round(d / texel) * texel - d) }
      close.target.position.copy(at); close.position.copy(at).addScaledVector(dir, .5); close.target.updateMatrixWorld(); close.updateMatrixWorld()
    }
  }
}
