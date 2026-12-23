// What a flyswatter leaves. The abdomen is a soft bag: it is pressed flat, sinks and keeps the print of the net.
// The head is a hard shell, so it only sags and tips over. Two joints of every leg have no muscle to straighten
// them, only blood pressure [Parry and Brown 1959]. When a spider dies the pressure goes, the muscles that bend
// the legs are all that is left, and the legs curl in under the body [Yap et al. 2022, Necrobotics].
// How long that takes is in neither paper: the few seconds here are chosen so that it can be watched.
// Lengths in this file are millimetres in the frame of the body, +Y up, floor at -RIDE.
import * as T from 'three'
import {lit} from './light.js'
const V = T.Vector3, {clamp, lerp, smoothstep} = T.MathUtils

// ---------- the abdomen ----------
const wave = (x, z) => Math.sin(x * 1.9 + 1.3 * Math.sin(z * 1.1)) * .5 + Math.sin(z * 2.3 + x * .8 + 2) * .35 + Math.sin(x * 4.1 - z * 3.3) * .15
export function sunk(p, out) {
  const y = p.y - .5, top = smoothstep(y, -.6, 1.6), side = 1 - Math.abs(y) / 3.7, ox = p.x * (1.2 + .3 * side) + .4 * wave(p.z * .7, 1), oz = -6.6 + (p.z + 6.6) * (1.05 + .16 * side)
  // One bar of the net crossed it at a slant.
  const bar = Math.exp(-(((ox * .82 + oz * .57 + 4.6) / 1.05) ** 2))
  return out.set(ox, .5 + (y > 0 ? y * .4 : y * .3) - top * (.3 * (wave(ox, oz) + .5) + .85 * bar), oz)
}
// Rebuild a mesh, or the coat on it, on the way to the crushed shape: 0 is whole, 1 is flat. Both shapes are kept,
// so a new round starts whole.
export function crushable(mesh) {
  const g = mesh.geometry, hair = !!g.attributes.root, at = hair ? g.attributes.root : g.attributes.position, up = hair ? g.attributes.normalDir : g.attributes.normal
  let whole, crushed, now = 0
  function make() {
    const p = new V(), n = new V(), a = new V(), b = new V(), o = new V(), q = new V(), u = new V(), w = new V(), h = .05, pos = at.array.slice(), nor = up.array.slice()
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i); n.fromBufferAttribute(up, i).normalize()
      a.set(n.z, 0, -n.x); if (a.lengthSq() < .01) a.set(1, 0, 0); a.normalize(); b.crossVectors(n, a)
      sunk(p, o); sunk(q.copy(p).addScaledVector(a, h), u).sub(o); sunk(q.copy(p).addScaledVector(b, h), w).sub(o); u.cross(w).normalize(); if (u.lengthSq() < .5) u.copy(n)
      o.toArray(pos, i * 3); u.toArray(nor, i * 3)
    }
    whole = [at.array.slice(), up.array.slice()]; crushed = [pos, nor]
  }
  return k => {
    if (k === now) return; now = k; if (k && !crushed) make()
    ;[at, up].forEach((to, n) => { const a = whole[n], b = crushed[n], {array} = to; if (k === 0 || k === 1) array.set(k ? b : a); else for (let i = 0; i < array.length; i++) array[i] = a[i] + (b[i] - a[i]) * k; to.needsUpdate = true })
  }
}

// ---------- the legs ----------
// Where each pair ends up when it is folded, front to back, for a left leg: the ankle and the tip of the foot as x and z,
// which way the knee goes, outward and forward, for the left and the right leg, and how wide it swings on the way there.
// The knee stands up and out beside the body, the shin comes back in and the foot hooks under the hip, whether or
// not there is ground to touch. The numbers were searched for: on the way nothing goes through anything else.
const FOLDED = [
  {ankle: [4.53, 11.8], tip: [2.81, 10.3], knee: [[1.73, .86], [.15, .02]], round: 1.1},
  {ankle: [6.47, 5.62], tip: [2.81, 5.99], knee: [[2.83, -.77], [1.43, .15]], round: 1.48},
  {ankle: [6.17, .87], tip: [2.56, 1.63], knee: [[-.07, -1.11], [.67, -.77]], round: .32},
  {ankle: [6.15, -1.03], tip: [2.62, -.27], knee: [[-.22, -2.26], [.8, -.77]], round: -.28}]
// The same for a living spider, whose body is higher and rounder.
export const FILLED = [[1, .3, .6], [1.1, -.1, .5], [.8, -.9, .2], [.4, -1.2, .2]].map(([out, turn, round], i) => ({...FOLDED[i], knee: [[out, turn], [out, turn]], round}))
// How far from straight out each pair is pressed flat, degrees forward.
const FLAT = [45, 1, -16, -14]
// No two legs do the same: when each starts, how long it takes, s, how far it folds, and to which side its knee gives way.
const EACH = {'0 1': [.5, 2.3, 1, -.6], '0 -1': [.05, 2, .97, -1], '1 1': [.2, 2.4, .96, -.5], '1 -1': [.35, 2.1, 1, .4], '2 1': [.15, 2.2, 1, -.8], '2 -1': [.55, 2.2, .95, .6], '3 1': [0, 2.5, .98, -.8], '3 -1': [.25, 2.3, 1, 1]}
export const BLOW = .07, LIFTED = .8 // s: how long it takes to be pressed flat, and when the swatter is out of the way
const soft = x => { x = clamp(x, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10) }
// How far this leg has folded, `time` seconds after the blow. It only ever goes one way.
export const folding = (leg, time) => { const [wait, long, far] = EACH[`${leg.row} ${leg.side}`]; return far * soft((time - LIFTED - wait) / long) }

const mid = new V(), UP = new V(0, 1, 0)
// A pose of a leg is where its foot is (y above the ground), which way the last part points from there, and to
// which side the knee goes. Every pose here is mixed from two of them, so nothing jumps and no part changes length.
export const pose = () => ({foot: new V(), shin: new V(), pole: new V()})
export function mix(a, b, k, to) {
  // From leaning one way to leaning the other the foot stands up on its tip in between, as a closing hand does.
  const over = Math.max(0, -a.shin.dot(b.shin)) * 4 * k * (1 - k)
  to.foot.lerpVectors(a.foot, b.foot, k); to.shin.lerpVectors(a.shin, b.shin, k).addScaledVector(UP, over).normalize(); to.pole.lerpVectors(a.pole, b.pole, k); to.pole.x += Math.sign(b.pole.x) * (b.round || 0) * 4 * k * (1 - k); to.pole.normalize(); return to
}
// How a leg lies when it has just been pressed flat: stretched out over the ground, the knee giving way to one side.
export function flattened(leg, hip, to) {
  const yaw = FLAT[leg.row] * Math.PI / 180, x = Math.cos(yaw) * leg.side, z = Math.sin(yaw), far = (leg.bone[0] + leg.bone[1] + leg.bone[2]) * .9, way = EACH[`${leg.row} ${leg.side}`][3]
  to.foot.set(hip.x + x * far, 0, hip.z + z * far); to.shin.set(-x, .12, -z).normalize(); to.pole.set(-z * way, .5, x * way).normalize(); return to
}
export function folded(leg, hip, low, to, other) {
  const {ankle: [ax, az], tip: [x, z], knee, round} = other || FOLDED[leg.row], [out, turn] = knee[leg.side > 0 ? 0 : 1]
  to.foot.set(x * leg.side, Math.max(0, hip.y - low - 3.1), z); to.shin.set((ax - x) * leg.side, .7, az - z).normalize(); to.pole.set(out * leg.side, 1, turn).normalize(); to.round = round; return to
}
// The joints of a leg in a pose, over ground at height `low`.
export function bendTo(leg, hip, at, low, knee, ankle, foot) {
  const [a, b, c] = leg.bone, {r0, r1} = leg.parts[2]
  foot.copy(at.foot); foot.y = Math.max(low + r1, low + r1 + at.foot.y); ankle.copy(foot).addScaledVector(at.shin, c); ankle.y = Math.max(ankle.y, low + r0 * 1.1)
  // The hip and the knee decide how far the ankle can be; the foot then follows along the ground.
  for (let i = 0; i < 3; i++) {
    mid.subVectors(ankle, hip); const reach = clamp(mid.length(), Math.abs(a - b) + 1.5, a + b - .02); ankle.copy(hip).addScaledVector(mid.normalize(), reach); ankle.y = Math.max(ankle.y, low + r0 * 1.1)
  }
  mid.subVectors(ankle, hip); const reach = Math.min(mid.length(), a + b - .001), along = (a * a - b * b + reach * reach) / (2 * reach), high = Math.sqrt(Math.max(0, a * a - along * along))
  mid.normalize(); knee.copy(at.pole).addScaledVector(mid, -at.pole.dot(mid)).normalize().multiplyScalar(high).add(hip).addScaledVector(mid, along)
  const drop = clamp(foot.y - ankle.y, -c, c), flat = Math.hypot(foot.x - ankle.x, foot.z - ankle.z) || 1e-6, wide = Math.sqrt(c * c - drop * drop) / flat
  foot.set(ankle.x + (foot.x - ankle.x) * wide, ankle.y + drop, ankle.z + (foot.z - ankle.z) * wide)
}

// ---------- the mark on the table ----------
const N = 30, HAIRS = 90
export function createRemains(scene) {
  const g = new T.PlaneGeometry(2, 2, N, N), count = g.attributes.position.count, tint = new Float32Array(count * 4), reach = new Float32Array(count)
  g.setAttribute('color', new T.BufferAttribute(tint, 4))
  const wet = new T.Mesh(g, lit(new T.MeshPhysicalMaterial({color: 0xffffff, vertexColors: true, roughness: .3, specularIntensity: .015, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3})))
  wet.receiveShadow = true; wet.frustumCulled = false; wet.visible = false; scene.add(wet)
  const strand = new T.PlaneGeometry(1, 1, 5, 1), p = strand.attributes.position
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) + .5; p.setXYZ(i, x - .5, p.getY(i) * (1 - x * .85) + .16 * x * x, .1 * Math.sin(x * 3.14)) } // a curved, tapering hair
  strand.computeVertexNormals()
  const loose = new T.InstancedMesh(strand, lit(new T.MeshStandardMaterial({color: 0xffffff, roughness: .6, side: T.DoubleSide})), HAIRS); loose.castShadow = false; loose.receiveShadow = true; loose.frustumCulled = false; loose.visible = false; scene.add(loose)
  const at = new V(), a = new V(), b = new V(), n = new V(), m = new T.Matrix4(), X = new V(), Y = new V(), c = new T.Color(); let time = 9
  const colours = [0x070504, 0x140d09, 0x6b2408, 0xb89c78, 0xcfc0a6]
  // `where` is the matrix of the body, `surface(point, out)` the nearest place on whatever it lies on.
  function leave(where, surface, floor) {
    const put = (x, z, lift, out) => { at.set(x, floor + 1, z).applyMatrix4(where); surface(at, out); n.subVectors(at, out).normalize(); return out.addScaledVector(n, lift) }
    const pos = g.attributes.position, uv = g.attributes.uv
    for (let i = 0; i < count; i++) {
      const u = uv.getX(i) * 2 - 1, v = uv.getY(i) * 2 - 1, r = Math.hypot(u, v), t = Math.atan2(v, u); put(u * 14 + 1.5, -v * 13 - 7, .00012, a); pos.setXYZ(i, a.x, a.y, a.z)
      reach[i] = r / (.62 + .13 * Math.sin(t * 2 + .6) + .09 * Math.sin(t * 5 + 2) + .05 * Math.sin(t * 9 + 1)) // 1 at its uneven edge
    }
    pos.needsUpdate = true; g.computeVertexNormals()
    for (let i = 0; i < HAIRS; i++) {
      const t = Math.random() * 6.283, r = 5 + 13 * Math.pow(Math.random(), 1.6), x = Math.cos(t) * r, z = Math.sin(t) * r - 3, s = .5 + Math.random() * 1.1, w = Math.random() * 6.283; put(x, z, .00006, a)
      X.set(Math.cos(w), 0, Math.sin(w)).transformDirection(where).addScaledVector(n, 0); X.addScaledVector(n, -X.dot(n)).normalize(); Y.crossVectors(n, X)
      m.makeBasis(b.copy(X).multiplyScalar(s * .001), Y.clone().multiplyScalar(.00007), n.clone().multiplyScalar(s * .001)).setPosition(a); loose.setMatrixAt(i, m); loose.setColorAt(i, c.set(colours[Math.floor(Math.random() * colours.length)]))
    }
    loose.instanceMatrix.needsUpdate = loose.instanceColor.needsUpdate = true; wet.visible = loose.visible = true; time = 0; update(0)
  }
  function update(dt) {
    if (time > 3) return
    // It seeps out from under the body, then stops.
    time += dt; const far = lerp(.35, 1, 1 - Math.exp(-time * 1.7)), col = g.attributes.color
    for (let i = 0; i < count; i++) { const k = 1 - smoothstep(reach[i], far * .8, far); col.setXYZW(i, .016, .006, .0025, k * .9) }
    col.needsUpdate = true
  }
  return {leave, update, show(on) { wet.visible = loose.visible = on }}
}
