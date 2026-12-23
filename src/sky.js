// The sky outside the window. It is packed as one wide panorama and drawn as a cube. Only the cube stays
// on the graphics card: left to itself three.js keeps the panorama there too, and a depth buffer for
// every side of the cube that nothing ever reads, together 139 MB.
import * as T from 'three'
import {unpack} from './pictures.js'
export function createSky(renderer, file) {
  let cube, resets = 0, full = -1; renderer.domElement.addEventListener('webglcontextrestored', () => { resets++ })
  // Once at the start, and again after every graphics reset.
  return {get texture() { return cube.texture }, async fill() {
    const turn = resets; if (full === turn) return
    const b = await unpack(file); cube ||= new T.WebGLCubeRenderTarget(b.height, {depthBuffer: false})
    // Bitmaps cannot be flipped on upload, a canvas can.
    const canvas = document.createElement('canvas'); canvas.width = b.width; canvas.height = b.height; canvas.getContext('2d').drawImage(b, 0, 0); b.close()
    const panorama = Object.assign(new T.CanvasTexture(canvas), {mapping: T.EquirectangularReflectionMapping, colorSpace: T.SRGBColorSpace})
    cube.fromEquirectangularTexture(renderer, panorama); panorama.dispose(); canvas.width = canvas.height = 0; full = turn
  }}
}
