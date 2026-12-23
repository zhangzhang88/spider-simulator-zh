// The whole animal is made here: no model file, no animation clips.
// Units inside this file are millimetres. +Z is forward, +Y is up.
import * as T from 'three'
import {grow, furMesh, wind, puff} from './hair.js'
import {FILLED, crushable, folding, folded, flattened, bendTo, mix, pose as posed, BLOW, LIFTED} from './crushed.js'
import {lit} from './light.js'
import {mirror, mirrorGLSL} from './mirror.js'

const V = T.Vector3, {clamp, lerp, smoothstep} = T.MathUtils
export const RIDE = 5.2 // body centre above the surface, mm
const seeded = seed => () => ((seed = Math.imul(seed ^ seed >>> 15, 1 | seed)), (seed ^= seed + Math.imul(seed ^ seed >>> 7, 61 | seed)), ((seed ^ seed >>> 14) >>> 0) / 4294967296)

// Foot positions in the air for each leg pair, front to back, mm.
const PUSH = [[7.4, 1.6, 13], [10.6, .4, 7.4], [10, -4.4, -6.5], [8.8, -4.8, -12]], REACH = [[6.6, -.4, 17.2], [11.2, -1.6, 10.2], [10.4, -2.6, -6.4], [8.6, -2.4, -12.8]], TOUCH = [[7, -5.4, 14.2], [11.4, -6, 7.4], [10.6, -6, -1], [8.6, -5.6, -8.5]]
const INK = new T.Color(.018, .014, .013), SMOKE = new T.Color(.075, .058, .05)
const RUST = new T.Color(.42, .125, .03), CREAM = new T.Color(.82, .71, .56), WHITE = new T.Color(.92, .88, .82)

// ---------- shapes ----------
// Body volumes are deformed spheres, so skin, fur roots and colour agree.
export function headShape(d, out) {
  // Jumping spiders have a tall, square face and a rounded back.
  const e = 2.7, k = Math.pow(Math.abs(d.x) ** e + Math.abs(d.y) ** e + Math.abs(d.z) ** e, -1 / e)
  out.copy(d).multiplyScalar(k)
  const back = smoothstep(-out.z, -.1, 1)
  out.set(out.x * 4.15 * (1 - .24 * back), out.y * 3.25 * (1 - .32 * back) + .35 * (1 - back), out.z * 4.9 + 3.6)
  return out
}
// 1 on the skin of the head, less inside, more outside: headShape turned around.
function headLevel(x, y, z) {
  const w = (z - 3.6) / 4.9, back = smoothstep(-w, -.1, 1), e = 2.7
  return (Math.abs(x / (4.15 * (1 - .24 * back))) ** e + Math.abs((y - .35 * (1 - back)) / (3.25 * (1 - .32 * back))) ** e + Math.abs(w) ** e) ** (1 / e)
}
// Distance from the skin of the head, mm, negative inside. Good near the skin, which is where it matters.
export function headDistance({x, y, z}) {
  const f = headLevel(x, y, z), h = .01
  return (f - 1) / Math.hypot((headLevel(x + h, y, z) - headLevel(x - h, y, z)) / (2 * h), (headLevel(x, y + h, z) - headLevel(x, y - h, z)) / (2 * h), (headLevel(x, y, z + h) - headLevel(x, y, z - h)) / (2 * h))
}
function tailShape(d, out) {
  const back = smoothstep(-d.z, -.3, 1), front = smoothstep(d.z, .2, 1)
  return out.set(d.x * 4.35 * (1 - .3 * back * back - .1 * front), d.y * 3.7 * (1 - .28 * back) + .5, d.z * 6.1 - 6.6)
}
function shapeNormal(shape, d, out) {
  const a = new V(), b = new V(), p0 = new V(), p1 = new V(), p2 = new V(), q = new V(), h = .012
  a.set(-d.y, d.x, 0); if (a.lengthSq() < .01) a.set(0, -d.z, d.y)
  a.normalize(); b.crossVectors(d, a)
  shape(q.copy(d), p0); shape(q.copy(d).addScaledVector(a, h).normalize(), p1); shape(q.copy(d).addScaledVector(b, h).normalize(), p2)
  out.crossVectors(p1.sub(p0), p2.sub(p0)).normalize()
  return out.dot(d) < 0 ? out.negate() : out
}
function skin(shape, material) {
  const g = new T.SphereGeometry(1, 56, 40), p = g.attributes.position, d = new V(), o = new V()
  for (let i = 0; i < p.count; i++) { shape(d.fromBufferAttribute(p, i).normalize(), o); p.setXYZ(i, o.x, o.y, o.z) }
  g.computeVertexNormals()
  const m = new T.Mesh(g, material); m.castShadow = m.receiveShadow = true
  return m
}

// ---------- markings ----------
const near = (x, z, cx, cz, rx, rz) => 1 - smoothstep(Math.hypot((x - cx) / rx, (z - cz) / rz), .72, 1.12)
function tailTint(p, n, out, r) {
  out.copy(INK).lerp(SMOKE, r * .7)
  out.lerp(RUST, .75 * smoothstep(Math.abs(p.x), 2.5, 4) * smoothstep(n.y, -.5, .2))
  const x = Math.abs(p.x), top = smoothstep(n.y, -.05, .3)
  let w = near(x, p.z, 0, -6.2, 1.25, 1.05)              // the big heart spot
  w = Math.max(w, near(x, p.z, 1.75, -8.6, .8, .55), near(x, p.z, 1.35, -10.3, .62, .42), near(x, p.z, 2.35, -4.4, .75, .5))
  w = Math.max(w * top, smoothstep(p.z, -2.35, -1.35))    // pale collar at the waist
  return out.lerp(WHITE, clamp(w, 0, 1))
}
function headTint(p, n, out, r) {
  out.copy(INK).lerp(SMOKE, r * .6)
  const face = smoothstep(p.z, 5.2, 7.4)
  out.lerp(RUST, .9 * face * smoothstep(p.y, .4, 2.4))
  out.lerp(CREAM, face * (1 - smoothstep(p.y, -1.6, -.5)))
  const cheek = smoothstep(Math.abs(p.x), 2.9, 3.9) * smoothstep(p.y, -2.6, -1.4) * (1 - smoothstep(p.y, -.6, .4))
  out.lerp(CREAM, .85 * cheek)
  return out.lerp(WHITE, .9 * near(p.x, p.z, 0, .8, .55, 1.5) * smoothstep(n.y, .3, .7))
}

const RIMMED = 1.05 // the socket stands out this far past the lens
const EYES = [ // x, y, z, radius, the way it faces
  [1.7, 1.05, 7.5, 1.6, .05, .03, 1], [3.7, 1.74, 5.9, .84, .5, .12, 1], [3.5, 2.75, 3, .7, 1, .5, -.25], [3.6, 2.5, 4.5, .28, 1, .5, .3]
]
function eyeClear(p) {
  for (const [x, y, z, r] of EYES) if (Math.hypot(Math.abs(p.x) - x, p.y - y, p.z - z) < r * 1.07) return false
  return true
}
function bodyFur(shape, tint, count, length, random, isHead) {
  const d = new V(), n = new V()
  return grow(count, (i, o) => {
    const y = 1 - 2 * (i + .5) / count, a = i * 2.399963 + random() * .8, r = Math.sqrt(1 - y * y)
    d.set(Math.cos(a) * r, y, Math.sin(a) * r)
    shape(d, o.root); shapeNormal(shape, d, n)
    if (isHead && !eyeClear(o.root)) return false
    o.normal.copy(n)
    o.lean.set((random() - .5) * .55, (random() - .5) * .4 - .12, -1)
    if (isHead && o.root.z > 6.6) o.lean.set(o.root.x * .16 + (random() - .5) * .5, o.root.y > .8 ? .75 : -.75, .1)
    o.lean.addScaledVector(n, -o.lean.dot(n)).normalize().multiplyScalar(.9)
    tint(o.root, n, o.tint, random())
    // Three coats: short cover, longer hairs between, and a few fine guard hairs. The lie of the
    // coat wanders over half a millimetre and again over a millimetre and a half.
    const p = o.root, sway = Math.sin(p.x * 4.2 + 1.7 * Math.sin(p.z * 2.6)) * .5 + Math.sin(p.z * 15 + p.x * 11 + p.y * 7) * .3
    o.lean.applyAxisAngle(n, sway * .42)
    const coat = random(), short = isHead && o.root.z > 7 ? .62 : 1
    if (coat < .7) { o.length = length * lerp(.42, .72, random()); o.width = lerp(.04, .056, random()) }
    else if (coat < .96) { o.length = length * lerp(.75, 1.12, random()); o.width = lerp(.03, .044, random()) }
    else { o.length = length * lerp(1.25, 1.85, random()); o.width = lerp(.018, .026, random()); o.tint.lerp(CREAM, .25) }
    o.length *= short
  }, random)
}

// ---------- jaws ----------
const JAW = {wide: .97, long: 2.05, deep: 1.05}
function jawPoint(s, a, t, out) {
  // Fullest a third of the way down, tapering to the tip, flat where the two of them touch.
  const full = lerp(.86, .74, t) + .16 * Math.sin(Math.PI * Math.min(1, t * 1.25 + .12)), cap = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t * 2 - 1), 9)), .4)
  const c = Math.cos(a), x = Math.sign(c) * Math.pow(Math.abs(c), .85) * full * cap
  return out.set(x * JAW.wide * (x * s < 0 ? .93 : 1), JAW.long * (1 - 2 * t), Math.sin(a) * full * cap * JAW.deep)
}
function jawShape(s) {
  const across = 36, down = 30, p = [], uv = [], colour = [], index = [], v = new V(), c = new T.Color()
  const green = new T.Color(0x12a06a), teal = new T.Color(0x0b7f8a), dark = new T.Color(0x120a07)
  for (let j = 0; j <= down; j++) for (let i = 0; i <= across; i++) {
    const t = j / down; jawPoint(s, i / across * Math.PI * 2, t, v); p.push(v.x, v.y, v.z); uv.push(i / across * 3, t)
    c.copy(green).lerp(teal, smoothstep(t, .3, .75)).lerp(dark, Math.max(1 - smoothstep(t, .2, .42), smoothstep(t, .8, .93))); colour.push(c.r, c.g, c.b)
  }
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) { const a = j * (across + 1) + i, b = a + across + 1; index.push(a, a + 1, b, b, a + 1, b + 1) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(colour, 3)); g.setIndex(index); g.computeVertexNormals()
  return g
}
// A hook, hinged at the outer corner of the tip and folded in towards the middle.
function fangShape(s) {
  const path = new T.CatmullRomCurve3([[.44, -1.7, .2], [.5, -1.96, .34], [.22, -2.12, .4], [-.2, -2.14, .36], [-.56, -2.06, .26]].map(([x, y, z]) => new V(x * s, y, z)))
  const g = new T.TubeGeometry(path, 22, 1, 12), p = g.attributes.position, v = new V(), mid = new V()
  for (let i = 0; i <= 22; i++) { path.getPointAt(i / 22, mid); for (let k = 0; k <= 12; k++) { const n = i * 13 + k; v.fromBufferAttribute(p, n).sub(mid).multiplyScalar(lerp(.3, .04, Math.pow(i / 22, .8))).add(mid); p.setXYZ(n, v.x, v.y, v.z) } }
  g.computeVertexNormals(); return g
}
// Fine ridges across the jaw with a few pits, as relief.
function grooves(random) {
  const w = 64, h = 128, d = new Uint8Array(w * h * 4), row = Array.from({length: h}, () => random())
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.fill(clamp(120 + (row[(y + Math.round(Math.sin(x / w * 6.283 * 2) * 1.6) + h) % h] - .5) * 90 + (random() - .5) * 50, 0, 255), (y * w + x) * 4, (y * w + x) * 4 + 4)
  const t = new T.DataTexture(d, w, h); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t
}
function jawFur(s, count, random) {
  const a = new V(), b = new V()
  return grow(count, (i, o) => {
    // Most of it is a fringe at the top of the front. A few long bristles grow further down.
    const bristle = random() < .16, t = bristle ? .35 + random() * .5 : .2 + random() * .14, angle = Math.PI / 2 + (random() - .5) * (bristle ? 2.6 : 2.9)
    jawPoint(s, angle, t, o.root); jawPoint(s, angle + .05, t, a).sub(o.root); jawPoint(s, angle, t - .02, b).sub(o.root); o.normal.crossVectors(a, b).normalize(); if (o.normal.z < 0) o.normal.negate()
    o.lean.set((random() - .5) * .5, -.85, .1); o.length = bristle ? lerp(.35, .7, random()) : lerp(.5, 1.05, random()); o.width = bristle ? .022 : lerp(.026, .04, random()); o.tint.copy(CREAM).lerp(WHITE, random() * .6)
  }, random)
}

// ---------- limbs ----------
// A segment runs along +Y from its joint.
function limb(length, r0, r1, material) {
  const pts = []
  for (let i = 0; i <= 14; i++) {
    const t = i / 14, cap = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(t * 2 - 1), 7)))
    pts.push(new T.Vector2(Math.max(.001, lerp(r0, r1, t) * (1 + .16 * Math.sin(t * Math.PI)) * cap), t * length))
  }
  const m = new T.Mesh(new T.LatheGeometry(pts, 14), material)
  m.castShadow = m.receiveShadow = true
  return m
}
function limbFur(length, r0, r1, count, hair, colour, random, fringe = 0, cap = 0) {
  return grow(count + cap, (i, o) => {
    if (i >= count) return capHair((i - count) / cap, r0 * 1.06, hair, colour, random, o)
    const t = (i + random()) / count, a = random() * Math.PI * 2, r = lerp(r0, r1, t) * (1 + .16 * Math.sin(t * Math.PI)) * .92
    o.normal.set(Math.cos(a), 0, Math.sin(a)); o.root.copy(o.normal).multiplyScalar(r).setY(t * length)
    o.lean.set((random() - .5) * .5, .9, (random() - .5) * .5)
    colour(t, o.tint, random())
    const under = Math.max(0, -o.normal.z) * fringe
    const guard = random() < .05
    o.length = hair * (.45 + random() * .75) * (1 + under) * (guard ? 1.9 : 1)
    o.width = guard ? .022 : lerp(.032, .05, random())
  }, random)
}
// Hair over the end of a segment, where two of them meet.
const capFur = (r, count, hair, colour, random) => grow(count, (i, o) => capHair(i / count, r, hair, colour, random, o), random)
function capHair(part, r, hair, colour, random, o) {
  const y = 1 - 2 * part, a = random() * Math.PI * 2, k = Math.sqrt(1 - y * y)
  o.normal.set(Math.cos(a) * k, y, Math.sin(a) * k); o.root.copy(o.normal).multiplyScalar(r * .9)
  o.lean.set((random() - .5) * .5, .9, (random() - .5) * .5); colour(0, o.tint, random()); o.length = hair * (.45 + random() * .6); o.width = lerp(.032, .05, random())
}
const banded = (from, to, tone = CREAM) => (t, out, r) => {
  out.copy(INK).lerp(SMOKE, r * .8).lerp(RUST, r > .72 ? .55 : 0)
  return out.lerp(tone, smoothstep(t, from - .06, from + .03) * (1 - smoothstep(t, to - .03, to + .06)))
}

// The legs hang from the lower edge of the head, below the eyes, and every knee is carried out to the
// side. `out` is how far a knee leans outward from straight up, in radians.
const LEGS = [ // hip x, y, z; resting foot x, z; femur, tibia, foot; thickness
  {hip: [3.4, -2.55, 6.6], foot: [8, 14.2], bone: [5.2, 5.3, 4.1], fat: 1.2, out: .75},
  {hip: [4.15, -2.65, 4], foot: [11.7, 4], bone: [4.5, 4.5, 3.7], fat: 1.02, out: .5},
  {hip: [3.9, -2.65, 1.8], foot: [11.3, -3], bone: [4.5, 4.4, 3.8], fat: .96, out: .4},
  {hip: [3.2, -2.5, -.2], foot: [8.8, -9.8], bone: [5, 5.1, 4.4], fat: 1, out: .5}
]

export function createSpider({density = 1, seed = 7} = {}) {
  const random = seeded(seed), root = new T.Group(), body = new T.Group(), head = new T.Group(), tail = new T.Group()
  root.scale.setScalar(.001)
  root.add(body); body.add(head, tail)
  const hide = lit(new T.MeshStandardMaterial({color: 0x0b0807, roughness: .62}), {bounceScale: 1.3})
  const n = k => Math.round(k * density)

  head.add(skin(headShape, hide), furMesh(bodyFur(headShape, headTint, n(30000), .8, random, true)))
  tail.add(skin(tailShape, hide), furMesh(bodyFur(tailShape, tailTint, n(46000), 1.12, random, false)))
  // Turn the abdomen about the waist.
  tail.position.set(0, 0, -1); tail.children.forEach(m => m.position.z = 1)

  // Each eye is a lens in a socket, not a ball. The lens is flatter than a sphere and turns with the
  // head, so a highlight slides across it as the head turns, and the retina behind it slides the other way.
  const eyeMat = lit(new T.MeshPhysicalMaterial({color: 0x040303, roughness: .05, ior: 1.42}), {bounceScale: .4})
  eyeMat.onBeforeCompile = (prev => function (s, r) {
    prev.call(this, s, r); Object.assign(s.uniforms, mirror)
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLens, vInto;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vLens = normalize(position); vInto = normalize(position - (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz);`)
    s.fragmentShader = 'varying vec3 vLens, vInto; uniform vec2 gaze;\n' + s.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + mirrorGLSL).replace('#include <color_fragment>', `
      #include <color_fragment>
      {
        vec3 into = refract(normalize(vInto), normalize(vLens), .7); float t = (-.45 - vLens.z) / min(into.z, -.05);
        float off = length(vLens.xy + into.xy * t - gaze);
        diffuseColor.rgb += vec3(.05, .016, .004) * smoothstep(.62, .12, off) * smoothstep(.1, .24, off);
      }`).replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      {
        vec3 spot = cameraPosition - vViewPosition * mat3(viewMatrix), dir = reflect(-geometryViewDir, geometryNormal) * mat3(viewMatrix), wn = geometryNormal * mat3(viewMatrix);
        radiance = reflected(spot + wn * .00002, dir, 1.6, normalize(directionalLights[0].direction * mat3(viewMatrix)), directionalLights[0].color) * 1.7;
      }`)
  })(eyeMat.onBeforeCompile)
  const rimMat = lit(new T.MeshStandardMaterial({color: 0x0a0706, roughness: .5}), {bounceScale: 1})
  const RIM = [[.9, .5], [.955, .5], [1.01, .42], [RIMMED, .26], [RIMMED, 0], [.98, -.35]].map(p => new T.Vector2(...p))
  for (const [x, y, z, r, ...axis] of EYES) for (const s of [-1, 1]) {
    const e = new T.Group(), lens = new T.Mesh(new T.SphereGeometry(r, 40, 28), eyeMat), rim = new T.Mesh(new T.LatheGeometry(RIM.map(p => p.clone().multiplyScalar(r)), 40).rotateX(Math.PI / 2), rimMat)
    e.position.set(x * s, y, z); e.quaternion.setFromUnitVectors(new V(0, 0, 1), new V(axis[0] * s, axis[1], axis[2]).normalize())
    lens.scale.z = .84; lens.position.z = .15 * r; lens.castShadow = rim.castShadow = rim.receiveShadow = true; e.add(lens, rim); head.add(e)
  }

  // The jaws: two metallic green barrels side by side under the eyes, dark where they meet the face and
  // at the tip, with a fang folded across the end of each. Pale hair hangs over them from the face.
  const jawMat = lit(new T.MeshPhysicalMaterial({color: 0xffffff, vertexColors: true, metalness: .8, roughness: .34, iridescence: .45, iridescenceIOR: 1.5, bumpMap: grooves(random), bumpScale: 1.1}))
  const fangMat = lit(new T.MeshPhysicalMaterial({color: 0x1c0703, roughness: .42}))
  const jaws = []
  for (const s of [-1, 1]) {
    const jaw = new T.Mesh(jawShape(s), jawMat), fang = new T.Mesh(fangShape(s), fangMat)
    jaw.position.set(.94 * s, -1.75, 7.35); jaw.rotation.set(-.2, 0, .025 * s)
    for (const m of [jaw, fang]) m.castShadow = m.receiveShadow = true
    jaw.add(fang, furMesh(jawFur(s, n(420), random))); head.add(jaw); jaws.push(jaw)
  }

  // Segment meshes share one geometry per leg pair.
  const up = new V(0, 1, 0), basis = new T.Matrix4(), X = new V(), Y = new V(), Z = new V()
  const legs = []
  LEGS.forEach((spec, row) => {
    const [a, b, c] = spec.bone, f = spec.fat
    const parts = [
      [a, .8 * f, .6 * f, n(2300), .62, banded(.72, 1.1), row === 0 ? .5 : .2],
      [b, .6 * f, .36 * f, n(2100), .58, banded(-.2, .16), row === 0 ? .9 : .3],
      [c, .34 * f, .15 * f, n(1500), .36, banded(.4, .66), .2]
    ].map(([len, r0, r1, count, hair, tint, fringe]) => ({
      len, r0, r1, fur: limbFur(len, r0, r1, count, hair, tint, random, fringe, n(520))
    }))
    for (const side of [1, -1]) {
      const bones = parts.map(p => {
        const g = new T.Group(); g.matrixAutoUpdate = false
        g.add(limb(p.len, p.r0, p.r1, hide), furMesh(p.fur)); body.add(g)
        return g
      })
      legs.push({
        side, row, bones, parts, bone: spec.bone, hip: new V(spec.hip[0] * side, spec.hip[1], spec.hip[2]), root: new V(), knee: new V(), ankle: new V(), pole: new V(Math.sin(spec.out) * side, Math.cos(spec.out), 0),
        rest: new V(spec.foot[0] * side, -RIDE, spec.foot[1]), foot: new V(), planted: new V(),
        from: new V(), to: new V(), want: new V(), ideal: new V(), far: 0, tuck: 0, stuck: false, bare: false, step: 1, straight: 0, time: .06, group: (row + (side > 0 ? 0 : 1)) % 2
      })
    }
  })

  const pale = lit(new T.MeshStandardMaterial({color: 0x8a7458, roughness: .8}), {bounceScale: 1})
  const soft = (t, o, r) => o.copy(CREAM).lerp(RUST, r * .35)
  const palps = [1, -1].map(side => {
    const parts = [{len: 2.1, r0: .52, r1: .5}, {len: 2, r0: .55, r1: .62}], bones = parts.map(({len, r0, r1}) => {
      const g = new T.Group(); g.matrixAutoUpdate = false
      g.add(limb(len, r0, r1, pale), furMesh(limbFur(len, r0, r1, n(1100), .85, soft, random, 0)), furMesh(capFur(r0, n(420), .7, soft, random)))
      if (len === 2) { const tip = furMesh(capFur(r1 * .9, n(700), .8, soft, random)); tip.position.y = len - r1 * .55; g.add(tip) } // the brush at the end
      head.add(g)
      return g
    })
    return {side, bones, parts}
  })

  function aim(group, from, to, across) {
    Y.subVectors(to, from).normalize(); X.copy(across).addScaledVector(Y, -across.dot(Y)).normalize(); Z.crossVectors(X, Y)
    group.matrix.copy(basis.makeBasis(X, Y, Z).setPosition(from)); group.matrixWorldNeedsUpdate = true
  }
  const out = new V(), ankle = new V(), knee = new V(), across = new V(), mid = new V(), bend = new V(), q = new V(), q2 = new T.Quaternion()
  const eyeSpots = EYES.map(() => new V()), middle = new V(), line = new V(), spot = new V(), shove = new V()
  // A coat needs room too: this is how close the skin of a leg may come to an eye, mm.
  const ROOM = .55
  function clearEyes(leg, from, to, r0, r1) {
    line.subVectors(to, from); const size = line.lengthSq()
    for (let i = 0; i < EYES.length; i++) {
      const c = eyeSpots[i]; q.set(c.x * leg.side, c.y, c.z).applyQuaternion(head.quaternion)
      const t = clamp(spot.subVectors(q, from).dot(line) / size, 0, 1), lack = lerp(r0, r1, t) * (1 + .16 * Math.sin(t * Math.PI)) + EYES[i][3] * RIMMED + ROOM - spot.copy(from).addScaledVector(line, t).distanceTo(q)
      if (lack > 0) shove.addScaledVector(spot.sub(q).normalize(), lack / Math.max(.35, t))
    }
  }
  function clearHead(from, to, r0, r1) {
    for (const t of [.42, .7, 1]) {
      spot.lerpVectors(from, to, t).applyQuaternion(q2.copy(head.quaternion).invert())
      const lack = lerp(r0, r1, t) * 1.1 + ROOM - headDistance(spot)
      if (lack > 0) shove.addScaledVector(q.copy(spot).setZ(0).normalize().applyQuaternion(head.quaternion), lack / t)
    }
  }
  // Each knee also keeps clear of the leg in front of it.
  const near1 = new V(), other = new V()
  function clearNeighbour(leg, hip, knee, ankle, front) {
    for (let k = 0; k < 6; k++) {
      const thigh = k < 3, t = thigh ? .5 + k * .25 : (k - 2) * .22, part = leg.parts[thigh ? 0 : 1]
      near1.lerpVectors(thigh ? hip : knee, thigh ? knee : ankle, t)
      for (let i = 0; i < 2; i++) {
        const from = i ? front.knee : front.root, to = i ? front.ankle : front.knee, p = front.parts[i]
        line.subVectors(to, from); const u = clamp(spot.subVectors(near1, from).dot(line) / line.lengthSq(), 0, 1); other.copy(from).addScaledVector(line, u)
        const lack = lerp(part.r0, part.r1, t) * 1.16 + lerp(p.r0, p.r1, u) * 1.16 + .3 - near1.distanceTo(other)
        if (lack > 0) shove.addScaledVector(spot.subVectors(near1, other).normalize(), lack * .9 / (thigh ? t : 1 - t))
      }
    }
  }
  function solve(leg, foot, straight = 0, lift = 0) {
    const [a, b, c] = leg.bone, hip = leg.root.copy(leg.hip).applyQuaternion(head.quaternion) // the legs belong to the head
    out.set(foot.x - hip.x, 0, foot.z - hip.z)
    if (out.lengthSq() < .5) out.set(leg.side, 0, 0)
    // A foot close to the body is set down with the shin leaning outward, so the leg never folds into the head.
    const away = out.length(), lean = Math.max(-.43 * c, Math.min(6.6 - away, .75 * c)); out.normalize()
    ankle.copy(foot).addScaledVector(up, Math.sqrt(c * c - lean * lean)).addScaledVector(out, lean)
    if (straight > 0) ankle.lerp(mid.subVectors(hip, foot).setLength(c).add(foot).addScaledVector(up, c * .12), straight)
    mid.subVectors(ankle, hip)
    const reach = clamp(mid.length(), .8, a + b - .02)
    mid.normalize(); ankle.copy(hip).addScaledVector(mid, reach)
    const along = (a * a - b * b + reach * reach) / (2 * reach), high = Math.sqrt(Math.max(0, a * a - along * along))
    middle.copy(hip).addScaledVector(mid, along); bend.copy(leg.pole).lerp(up, lift).normalize(); bend.addScaledVector(mid, -bend.dot(mid)).normalize()
    knee.copy(middle).addScaledVector(bend, high)
    // The knee can swing around the line from hip to ankle. If the leg would crowd an eye, it swings away.
    // The last rounds are for the eyes alone: brushing a neighbour is allowed on a sharp edge, an eye never is.
    for (let i = 0; i < 12; i++) {
      shove.set(0, 0, 0); clearEyes(leg, hip, knee, leg.parts[0].r0, leg.parts[0].r1); clearEyes(leg, ankle, knee, leg.parts[1].r1, leg.parts[1].r0); if (i < 8) clearHead(hip, knee, leg.parts[0].r0, leg.parts[0].r1)
      if (leg.row && i < 8) clearNeighbour(leg, hip, knee, ankle, legs[legs.indexOf(leg) - 2])
      if (shove.lengthSq() < 1e-6) break
      knee.add(shove); bend.subVectors(knee, middle); bend.addScaledVector(mid, -bend.dot(mid)).normalize(); knee.copy(middle).addScaledVector(bend, high)
    }
    leg.knee.copy(knee); leg.ankle.copy(ankle); across.crossVectors(bend, mid).normalize()
    aim(leg.bones[0], hip, knee, across)
    aim(leg.bones[1], knee, ankle, across)
    aim(leg.bones[2], ankle, foot, across)
  }
  EYES.forEach(([x, y, z], i) => eyeSpots[i].set(x, y, z))

  const inverse = new T.Matrix4(), pace = new V(), want = new V(), hit = new V(), sway = new V(), swayV = new V(), pose = new V()
  const ghost = {at: new V(), p: new V(), q: new T.Quaternion(), s: new V(), h: new T.Quaternion(), r: new V()}, state = {dead: 0, risen: 0, blow: 0, late: false, air: 0, clock: 0, wave: 0, clean: 0, tailLift: 0}
  // Is this leg, bent the way it is now, free of whatever is around? `open` tests a straight line in world space.
  const limbs = [new V(), new V(), new V(), new V()], heart = new V()
  function passes(leg, open) {
    ;[leg.root, leg.knee, leg.ankle].forEach((p, i) => limbs[i].copy(p).add(body.position).applyMatrix4(root.matrixWorld))
    limbs[3].copy(hit).add(body.position).applyMatrix4(root.matrixWorld).lerp(limbs[2], .12); heart.setFromMatrixPosition(root.matrixWorld)
    return open(heart, limbs[1]) && open(limbs[1], limbs[2]) && open(limbs[2], limbs[3])
  }
  // surface(point, out) returns the closest walkable point in world space.
  function update(dt, {grounded, velocity, surface, open, wave = 0, near = 0, flight = 0, push = 0, squash = 0, since = 0, climb = 0, curl = 0, reach = 0, twitch = 0, clean = 0, crouch = 0, ready = 0, hold = 0, lookYaw = 0, lookPitch = 0}) {
    state.clock += dt
    const time = state.clock
    if (squash > 0) return collapse(dt, surface, since)
    if (state.dead) { state.dead = 0; state.risen = 1; ghost.at.copy(head.position); ghost.q.copy(tail.quaternion); ghost.p.copy(tail.position); ghost.s.copy(tail.scale); ghost.h.copy(head.quaternion); ghost.r.copy(head.scale); for (const l of legs) grasp(l, l.fallen ??= posed(), p => p, -RIDE) }
    // Turning from the results to the notebook, it gets up again rather than being whole from one frame to the next.
    const back = state.risen; let rise = 0; if (back) { state.risen = Math.max(0, back - dt / .9); rise = state.risen; crush.forEach(f => f(rise)); head.position.set(0, 0, 0); head.scale.setScalar(1).lerp(ghost.r, rise); tail.position.set(0, 0, -1) }
    root.updateMatrixWorld(true)
    inverse.copy(root.matrixWorld).invert()
    const v = pace.copy(velocity).transformDirection(inverse).multiplyScalar(velocity.length() * 1000) // mm/s, local
    const speed = v.length()
    // Body lags behind its own acceleration.
    pose.set(clamp(-v.x * .0016, -.5, .5), 0, clamp(-v.z * .0016, -.6, .6))
    swayV.addScaledVector(pose.sub(sway), dt * 260).multiplyScalar(Math.exp(-dt * 15)); sway.addScaledVector(swayV, dt)
    const bob = grounded ? Math.sin(time * 46) * .1 * Math.min(1, speed / 90) : 0
    body.position.set(sway.x, bob + Math.sin(time * 2.1) * .06 - crouch * 1.5 - Math.max(curl, rise) * 1.35 + reach * 3.4, sway.z - crouch * .9 + reach * 4.2)
    head.rotation.set(lookPitch, lookYaw, 0)
    state.tailLift += ((grounded ? .02 - ready * .3 + (1 - ready) * crouch * .2 : .06) - state.tailLift) * (1 - Math.exp(-dt * (grounded ? 14 : 60)))
    tail.rotation.set(state.tailLift + Math.sin(time * 1.7) * .018 + sway.z * .22 + bob * .2, -sway.x * .35, 0)
    const breathe = 1 + Math.sin(time * 2.1) * .008; tail.scale.set(breathe, breathe, 1)
    if (rise) { head.position.lerp(q.copy(ghost.at).sub(body.position), rise); head.quaternion.slerp(ghost.h, rise); tail.quaternion.slerp(ghost.q, rise); tail.scale.lerp(ghost.s, rise); tail.position.lerp(q.copy(ghost.p).sub(body.position), rise) }
    wind.value.set(-v.x, -v.y, -v.z).multiplyScalar(.0011).clampLength(0, .9)
    puff.value += ((wave > .5 ? .12 : 0) - puff.value) * Math.min(1, dt * 6)

    const lead = clamp(speed / 170, 0, 1)
    if (grounded) {
      // Four feet at a time. Once all are down, the set that has fallen further behind steps next, together.
      // `surface` says where a foot can stand near a point. A foot that stands there already has no reason to move,
      // so once the body rests every foot takes at most one last step and then stays put.
      const span = lerp(2.4, 3.9, lead), swing = lerp(.11, .036, lead), stride = Math.min(5.4, Math.max(span, speed * swing) / 2), behind = [0, 0]; let busy = false
      for (const l of legs) {
        // Where this foot would like to land: ahead of its resting place by half of what the body covers while it stands.
        want.copy(l.rest); if (l.row > 1) want.z *= 1 - ready * .25; want.add(q.set(v.x, 0, v.z).setLength(speed > 1 ? stride * Math.min(1, speed / 20) : 0)).applyMatrix4(root.matrixWorld)
        l.want.copy(want); l.bare = surface(want, l.ideal) === false // nothing there to stand on
        if (state.air > .5) { l.planted.copy(l.ideal); l.step = 1 }
        l.far = l.ideal.distanceTo(l.planted) * 1000
        if (l.step < 1) busy = true; behind[l.group] = Math.max(behind[l.group], l.far)
      }
      const next = busy || push ? -1 : behind[0] >= behind[1] ? 0 : 1
      for (const l of legs) {
        if (!push && l.step >= 1 && (l.group === next && behind[next] > span && l.far > span * .4 || l.far > 8.5 || l.stuck && l.far > .6)) {
          l.from.copy(l.planted); l.to.copy(l.ideal); l.step = 0
          l.time = swing
        }
        if (l.step < 1) {
          l.step = Math.min(1, l.step + dt / l.time)
          const t = l.step * l.step * (3 - 2 * l.step)
          if (l.ideal.distanceTo(l.to) < Math.max(4, speed * dt * 1.6) * .001) l.to.copy(l.ideal) // the body moves on while the foot is up; a jump to another surface waits for the next step
          l.planted.lerpVectors(l.from, l.to, t)
          l.lift = Math.sin(l.step * Math.PI) * lerp(1.5, 2.6, lead)
        } else l.lift = 0
        l.foot.copy(l.planted).applyMatrix4(inverse); l.foot.y += l.lift; l.straight = push && l.row > 1 ? Math.min(.85, l.straight + dt * 60) : Math.max(l.row > 1 ? reach * .85 : 0, l.straight * Math.exp(-dt * 24))
      }
    }
    state.air += ((grounded ? 0 : 1) - state.air) * (grounded ? 1 : 1 - Math.exp(-dt * 18))
    if (!grounded) for (const l of legs) {
      // Legs I and II reach forward, III and IV trail straight back from the push. Before contact
      // they all swing forward into a "catching basket" (Hill 2006, figs. 7 and 10).
      want.fromArray(PUSH[l.row]).lerp(q.fromArray(REACH[l.row]), smoothstep(flight, .05, .4)).lerp(q.fromArray(TOUCH[l.row]), near); want.x *= l.side
      // Up the thread, hand over hand: legs I and II haul in turn, III and IV are held out behind [H, fig. 19].
      if (climb) { const beat = time * 21 + (l.row + (l.side > 0 ? 0 : 1)) % 2 * Math.PI + l.row * .5, grip = l.row < 2; want.lerp(grip ? q.set(l.side * (l.row ? 8.6 : 5.6), -4.6 + Math.cos(beat) * 1.1, (l.row ? 8.6 : 14) + Math.sin(beat) * (l.row ? 1.8 : 2.4)) : q.set(l.side * 11.6, -3, l.row > 2 ? -10.5 : -3.5), climb) }
      l.straight += ((l.row > 1 ? .95 : .7) * (1 - near * .8) - l.straight) * (1 - Math.exp(-dt * 110))
      l.foot.lerp(want, 1 - Math.exp(-dt * 150)); l.planted.copy(l.foot).applyMatrix4(root.matrixWorld); l.step = 1
    }
    state.wave += (wave - state.wave) * (1 - Math.exp(-dt * 7))
    for (const l of legs) {
      // When the body flips over an edge the old foothold can end up anywhere. A leg reaches only so far from its rest.
      hit.copy(l.foot); if (grounded) hit.sub(l.rest).clampLength(0, 7.5).add(l.rest)
      if (l.row === 0 && state.wave > .01) {
        // Hello.
        q.set(l.side * (12.4 + Math.sin(time * 7 + l.side) * 1.3), 7.2 + Math.sin(time * 7 + l.side * .6) * 1.7, 9.4)
        hit.lerp(q, state.wave)
      }
      if (l.row === 0 && ready > .01) hit.lerp(q.set(l.side * 7.6, -1.6, 14), ready * .75) // front legs up, measuring the gap
      // Over a sharp edge the nearest foothold can lie under the face. No foot is ever put there.
      hit.x = l.side * Math.max(l.side * hit.x, l.row ? 6.2 : 5.2); if (l.row < 3) hit.y = Math.min(hit.y, lerp(1.5, 12, l.row ? 0 : state.wave) + Math.max(0, l.side * hit.x - 8))
      hit.sub(body.position); const straight = l.row === 0 ? Math.max(l.straight, state.wave * .8) : l.straight, lift = l.row === 0 ? state.wave * .7 : 0
      solve(l, hit, straight, lift)
      // A leg that would go through a plate, or has nothing under it, is drawn in and set down again where there is room.
      l.stuck = !!(grounded && open && !passes(l, open)); l.tuck += ((l.stuck ? 1 : grounded && l.bare ? .7 : 0) - l.tuck) * (1 - Math.exp(-dt * (l.stuck ? 34 : 12)))
      if (l.tuck > .01) { q.set(l.rest.x * .72, -RIDE + 1.5, l.rest.z * .72).sub(body.position); hit.lerp(q, l.tuck); solve(l, hit, straight, lift) }
      if (rise) drain(l, rise, 0, l.fallen); else if (curl > .001) drain(l, curl, twitch)
    }
    state.clean += (clean - state.clean) * (1 - Math.exp(-dt * 6))
    palps.forEach(({side, bones}) => {
      const tap = Math.sin(time * (wave > .5 ? 11 : 5.4) + side * 1.3) * (wave > .5 ? .75 : .32 + lead * .2)
      ankle.set(2.55 * side, -2.3, 6.7); knee.set(2.72 * side, -2 + tap * .5, 8.75); mid.set((2 - hold * .7) * side, -3.1 + tap * (1 - hold * .7), 9.7 + hold * .9)
      // Wiping its face: the feelers stroke down over the big eyes, one after the other.
      if (state.clean > .001) { const s = .5 + .5 * Math.sin(time * 9 + side * 1.2); knee.lerp(q.set(2.72 * side, -1.75, 8.72), state.clean); mid.lerp(q.set(lerp(1.75, 2.1, s) * side, lerp(-2.6, .1, s), lerp(10.2, 10.5, s)), state.clean) }
      across.set(side, 0, 0); aim(bones[0], ankle, knee, across); aim(bones[1], knee, mid, across)
    })
    last.copy(root.matrixWorld)
  }
  // Swatted. The blow presses it flat, from whatever pose it was in. Then the pressure is gone and the legs draw in.
  const crush = tail.children.map(crushable), last = new T.Matrix4(), turn = new T.Quaternion(), size = new V(), under = new V(), flatTo = {p: new V(), q: new T.Quaternion(), s: new V(), e: new T.Euler()}
  const held = {head: {p: new V(), q: new T.Quaternion(), s: new V()}, tail: {p: new V(), q: new T.Quaternion(), s: new V()}}, now = posed(), lying = posed(), curled = posed()
  // The pose a leg is in now, over ground at height `low`.
  function grasp(l, h, at, low) {
    const [thigh, shin, tip] = l.bones
    at(ankle.setFromMatrixPosition(tip.matrix)); at(knee.setFromMatrixPosition(shin.matrix)); at(h.foot.set(0, l.bone[2], 0).applyMatrix4(tip.matrix)); at(mid.setFromMatrixPosition(thigh.matrix))
    h.shin.subVectors(ankle, h.foot).normalize(); h.pole.subVectors(knee, mid.add(ankle).multiplyScalar(.5)).normalize(); h.foot.y = Math.max(0, h.foot.y - low - l.parts[2].r1)
  }
  // A living leg with the pressure let out of it, by `k`: the same fold as in death, and it fills again.
  function drain(l, k, twitch, fallen) {
    const low = -RIDE - body.position.y; grasp(l, now, p => p, low); if (fallen) l.root.add(head.position); folded(l, l.root, low, curled, FILLED[l.row])
    if (twitch) { const beat = Math.sin(state.clock * 31 + l.row * 2.1 + l.side) * Math.sin(state.clock * 13.7 + l.row * 1.3 - l.side); k -= Math.max(0, beat) * twitch * .22 }
    if (fallen && k > .5) mix(curled, fallen, smoothstep(k, .5, 1), lying); else mix(now, curled, smoothstep(fallen ? k * 2 : k, 0, 1), lying); bendTo(l, l.root, lying, low, l.knee, l.ankle, spot); const p = [l.root, l.knee, l.ankle, spot]
    l.bones.forEach((b, i) => { across.setFromMatrixColumn(b.matrix, 0); aim(b, p[i], p[i + 1], across) })
  }
  function freeze() {
    // Kept where it was in the world: the body may be set down on the nearest surface in the same moment.
    root.updateMatrixWorld(true); const move = inverse.copy(root.matrixWorld).invert().multiply(last); under.setFromMatrixPosition(move); if (!(under.length() < 80)) move.identity()
    turn.setFromRotationMatrix(basis.extractRotation(move))
    for (const [part, to] of [[head, held.head], [tail, held.tail]]) { to.p.copy(part.position).add(body.position).applyMatrix4(move); to.q.copy(turn).multiply(part.quaternion); to.s.copy(part.scale) }
    for (const l of legs) {
      grasp(l, l.held ??= posed(), p => p.add(body.position).applyMatrix4(move), -RIDE); l.low = null
      l.across ??= l.bones.map(() => new V()); l.bones.forEach((b, i) => l.across[i].setFromMatrixColumn(b.matrix, 0).applyQuaternion(turn))
    }
    for (const p of palps) { p.held ??= [new V(), new V(), new V()]; p.bones.forEach((b, i) => p.held[i].setFromMatrixPosition(b.matrix)); p.held[2].set(0, p.parts[1].len, 0).applyMatrix4(p.bones[1].matrix) }
  }
  const settle = (part, from, x, y, z, rx, ry, rz, sx, sy, sz, k) => { part.position.copy(from.p).lerp(flatTo.p.set(x, y, z), k); part.quaternion.copy(from.q).slerp(flatTo.q.setFromEuler(flatTo.e.set(rx, ry, rz)), k); part.scale.copy(from.s).lerp(flatTo.s.set(sx, sy, sz), k) }
  // Height of the ground under a place beside the body: legs also come to lie over a crack or the rim of a board.
  function ground(surface, x, z) { under.set(x, -RIDE, z).applyMatrix4(root.matrixWorld); if (surface(under, size) === false) return 0; return clamp(size.applyMatrix4(inverse).y + RIDE, -4, 4) }
  // `since` is how long ago it was struck: back from the notebook, it lies down again as it was.
  function collapse(dt, surface, since) {
    if (!state.dead) { freeze(); state.blow = 0; state.late = since > 1; if (state.late) state.dead = 9 }
    const time = state.dead += dt, floor = -RIDE, hit = state.late ? smoothstep(state.blow += dt, 0, .6) : 1 - (1 - Math.min(1, time / BLOW)) ** 3, slump = smoothstep(time, LIFTED, LIFTED + 3)
    root.updateMatrixWorld(true); inverse.copy(root.matrixWorld).invert()
    crush.forEach(f => f(hit)); body.position.set(0, 0, 0); wind.value.set(0, 0, 0); puff.value = lerp(puff.value, -.42, hit)
    settle(head, held.head, .35, floor + 3.15 + slump * 1.15, -.2, .1 - slump * .04, .17, -.12 - slump * .16, 1.07, .77, 1.03, hit)
    settle(tail, held.tail, -.25, floor + .74 + slump * .1, -1.15, -.02 + slump * .05, .3, .035 - slump * .06, 1 + slump * .05, 1 - slump * .13, 1 + slump * .03, hit)
    head.updateMatrix()
    for (const l of legs) {
      const k = folding(l, time); l.root.copy(l.hip).applyMatrix4(head.matrix); flattened(l, l.root, lying)
      if (state.late) mix(l.held, folded(l, l.root, floor, curled), hit, now); else if (k > 0) mix(lying, folded(l, l.root, floor, curled), k, now); else mix(l.held, lying, hit, now)
      const deep = ground(surface, now.foot.x, now.foot.z); l.low = l.low === null ? deep : l.low + clamp(deep - l.low, -dt * 12, dt * 12)
      bendTo(l, l.root, now, floor + l.low, l.knee, l.ankle, l.foot); const p = [l.root, l.knee, l.ankle, l.foot]
      l.bones.forEach((b, i) => { roll(across, p[i], p[i + 1], l, i); aim(b, p[i], p[i + 1], across) })
    }
    palps.forEach(({side, bones, held}) => {
      ankle.copy(held[0]).lerp(q.set(2.55 * side, -2.3, 6.7), hit); knee.copy(held[1]).lerp(q.set((side > 0 ? 3 : 2.75) * side, -2.75, 8.6), hit); mid.copy(held[2]).lerp(q.set((side > 0 ? 3.3 : 2.1) * side, -3.3, 10.1), hit)
      across.set(side, 0, 0); aim(bones[0], ankle, knee, across); aim(bones[1], knee, mid, across)
    })
  }
  // A leg turns about its own length no more than it has to: the way it faced a moment ago is carried along.
  function roll(to, from, end, l, i) { const x = l.across[i]; line.subVectors(end, from).normalize(); x.addScaledVector(line, -x.dot(line)); if (x.lengthSq() < 1e-4) x.set(0, 0, l.side).addScaledVector(line, -l.side * line.z); to.copy(x.normalize()) }
  // A new round starts with an unharmed spider, at once.
  function whole() { state.dead = state.risen = 0; crush.forEach(f => f(0)); head.position.set(0, 0, 0); head.scale.setScalar(1); tail.position.set(0, 0, -1) }
  function plant(surface) { root.updateMatrixWorld(true); for (const l of legs) { want.copy(l.rest).applyMatrix4(root.matrixWorld); surface(want, l.planted); l.step = 1; l.foot.copy(l.rest) } }
  // The animal as a few rounded rods, coat included, for whoever needs to know which part is where.
  const solid = [{on: head, a: new V(0, .2, 2.4), b: new V(0, .2, 5.4), r: 5.6}, {on: tail, a: new V(0, .5, -4), b: new V(0, .5, -9), r: 6.2},
    ...[...palps, ...legs].flatMap(l => l.bones.map((on, i) => ({on, a: new V(), b: new V(0, l.parts[i].len, 0), r: Math.max(l.parts[i].r0, l.parts[i].r1) * 1.16 + .75})))]
  return {root, body, head, tail, solid, jaws, palps, eyeballs: EYES.map(([x, y, z, r]) => [x, y, z, r * RIMMED]), eyes: eyeMat, legs, update, plant, whole, hide, spinneret: new V(0, .3, -12)}
}
