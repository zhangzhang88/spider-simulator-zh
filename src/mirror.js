// What the eyes reflect. One face of a small cube is filmed from between the eyes each time the
// spider has moved, so the picture in the eye is the kitchen as seen from exactly there. The front
// legs and feelers move faster than that, so the eye shader traces them itself, every frame.
import * as T from 'three'
import {field, litUp} from './light.js'
import {GLOW} from './stage.js'

const LIMBS = 18
export const mirror = {scenery: {value: null}, limbA: {value: Array.from({length: LIMBS}, () => new T.Vector4(0, -9, 0, 0))}, limbB: {value: Array.from({length: LIMBS}, () => new T.Vector4(0, -9, 0, 0))}, gaze: {value: new T.Vector2()}, glint: field.glint}

export const mirrorGLSL = `
uniform samplerCube scenery;
uniform float glint;
uniform vec4 limbA[${LIMBS}], limbB[${LIMBS}]; // the two ends of a limb: metres, radius with coat
// The nearest limb along a ray: distance, place along the limb, which limb.
vec3 limbHit(vec3 ro, vec3 rd) {
  vec3 best = vec3(1e9, 0., -1.);
  for (int i = 0; i < ${LIMBS}; i++) {
    vec3 a = limbA[i].xyz, ba = limbB[i].xyz - a, oa = ro - a; float r = max(limbA[i].w, limbB[i].w);
    float baba = dot(ba, ba), bard = dot(ba, rd), baoa = dot(ba, oa), rdoa = dot(rd, oa), oaoa = dot(oa, oa);
    float A = baba - bard * bard, B = baba * rdoa - baoa * bard, C = baba * oaoa - baoa * baoa - r * r * baba, h = B * B - A * C;
    if (h < 0.) continue;
    float t = (-B - sqrt(h)) / A, y = baoa + t * bard;
    if (y > 0. && y < baba) { if (t > 0. && t < best.x) best = vec3(t, y / baba, float(i)); continue; }
    vec3 oc = y <= 0. ? oa : ro - limbB[i].xyz; B = dot(rd, oc); C = dot(oc, oc) - r * r; h = B * B - C;
    if (h > 0.) { t = -B - sqrt(h); if (t > 0. && t < best.x) best = vec3(t, y <= 0. ? 0. : 1., float(i)); }
  }
  return best;
}
vec3 reflected(vec3 at, vec3 dir, float blur, vec3 sunDir, vec3 sunColor) {
  vec3 hit = limbHit(at, dir);
  if (hit.z < 0.) return textureLod(scenery, dir, blur).rgb * glint;
  int i = int(hit.z); vec3 p = at + dir * hit.x, n = normalize(p - mix(limbA[i].xyz, limbB[i].xyz, hit.y));
  // Dark coat with a pale band, lit the way the legs are.
  float pale = i < 4 ? .7 : i % 3 == 0 ? smoothstep(.68, .76, hit.y) : i % 3 == 1 ? 1. - smoothstep(.1, .2, hit.y) : smoothstep(.36, .42, hit.y) * (1. - smoothstep(.62, .7, hit.y));
  vec3 coat = mix(vec3(.05, .036, .028), vec3(.7, .6, .47), pale);
  return coat * (bounce(p, n) + sunColor * RECIPROCAL_PI * max(0., dot(n, sunDir) * .7 + .3));
}`

export function createMirror(renderer, scene, spider, sun) {
  const cube = new T.WebGLCubeRenderTarget(256, {type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter})
  const eye = new T.CubeCamera(.0014, 8, cube), last = new T.Vector3(9, 9, 9), now = new T.Vector3(), a = new T.Vector3()
  eye.layers.enable(GLOW); scene.add(eye); mirror.scenery.value = cube.texture; cube.texture.isRenderTargetTexture = true
  let face = 6
  const film = k => litUp(scene, () => shoot(k))
  function shoot(k) {
    // Sky and sunlit plaster are far brighter than the room. A wet eye reflects only three percent, so
    // there the difference shows: both are turned up while the picture is taken.
    const target = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate; spider.root.visible = false; renderer.shadowMap.autoUpdate = false; scene.backgroundIntensity *= 5; sun.intensity *= 5
    cube.texture.generateMipmaps = k === 5; renderer.setRenderTarget(cube, k); renderer.clear(); renderer.render(scene, eye.children[k]); renderer.setRenderTarget(target)
    spider.root.visible = true; renderer.shadowMap.autoUpdate = auto; scene.backgroundIntensity /= 5; sun.intensity /= 5
  }
  function place() { eye.position.copy(now); eye.updateMatrixWorld(true); last.copy(now); face = 0 }
  if (eye.coordinateSystem !== renderer.coordinateSystem) { eye.coordinateSystem = renderer.coordinateSystem; eye.updateCoordinateSystem() }
  return {
    forget() { last.set(9, 9, 9) },
    // watched: someone can see the eyes well enough for it to matter.
    update(watched) {
      now.set(0, 1.2, 9.4).applyMatrix4(spider.head.matrixWorld)
      const far = now.distanceTo(last)
      if (far > 1) { place(); while (face < 6) film(face++) } // the first time, all at once. After that one face a frame, and only while someone sees the eyes
      else if (face < 6) film(face++)
      else if (watched && far > .0012) { place(); film(face++) }
      let n = 0
      const add = (m, part) => {
        const A = mirror.limbA.value[n], B = mirror.limbB.value[n++]; a.set(0, 0, 0).applyMatrix4(m); A.set(a.x, a.y, a.z, part.r0 * .00125); a.set(0, part.len, 0).applyMatrix4(m); B.set(a.x, a.y, a.z, part.r1 * .00125)
      }
      for (const p of spider.palps) p.bones.forEach((b, i) => add(b.matrixWorld, p.parts[i]))
      n = 6; for (const l of spider.legs) if (l.row < 2) l.bones.forEach((b, i) => add(b.matrixWorld, l.parts[i]))
    }
  }
}
