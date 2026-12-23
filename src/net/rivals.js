// The other spiders: the real body and gait, with a thinner coat of thicker hairs, in a colour of their own.
import * as T from 'three'
import {createSpider} from '../spider.js'
import {createPlayer, CATCH} from '../player.js'
import {wind, puff} from '../hair.js'
import {createTrack} from './track.js'

const V = T.Vector3, {smoothstep, clamp} = T.MathUtils, still = new Proxy({}, {get: () => () => {}})
export const COLOURS = [ // 1 to 6; 0 has not picked one yet
  0x2f8fff, 0xff4f9a, 0x7ddc3a, 0xa777ff, 0xff8a1c, 0x3fe0d0]
export const shade = n => COLOURS[(n + COLOURS.length - 1) % COLOURS.length]
export const LAYER = 4 // the camera sees it, the small camera that films what the eyes reflect does not
const NEAR = .16, WIDE = .62 // m: closer than this a rival is drawn whole and worked out every frame; further than this with a fifth of its coat, every third

function coats(root) { const all = new Set(); root.traverse(o => { if (o.geometry?.isInstancedBufferGeometry) all.add(o.geometry) }); return [...all] }
// Hairs come in the order they were grown, from head to toe. Shuffled, any first part of them is a whole coat, only thinner.
function shuffle(g, random) {
  const list = Object.values(g.attributes).filter(a => a.isInstancedBufferAttribute), swap = new Float32Array(3)
  for (let i = g.instanceCount - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); for (const {array} of list) { swap.set(array.subarray(i * 3, i * 3 + 3)); array.copyWithin(i * 3, j * 3, j * 3 + 3); array.set(swap, j * 3) } }
}

// `thrift` is for phones: a thinner coat, and never worked out more than every second frame.
export function createRival({scene, bvh, id, name, colour = 0, thrift = false}) {
  const density = thrift ? .09 : .16, close = NEAR * (thrift ? .7 : 1.6)
  const spider = createSpider({density, seed: 7 + id}), ghost = createPlayer(bvh, still), track = createTrack(), geometries = coats(spider.root), full = geometries.map(g => g.instanceCount), first = geometries.map(g => g.attributes.tint.array.slice())
  let s = id * 7919 + 1; const random = () => (s = s * 16807 % 2147483647) / 2147483647
  geometries.forEach((g, i) => { shuffle(g, random); first[i].set(g.attributes.tint.array); const {array} = g.attributes.shape, k = Math.min(2.4, .72 / Math.sqrt(density)); for (let n = 1; n < array.length; n += 3) array[n] *= k })
  spider.hide.color.set(0x14100e); spider.root.traverse(o => { o.layers.set(LAYER) }); spider.root.visible = false; scene.add(spider.root)
  const c = new T.Color(), me = {id, name, colour: -1, spider, track, pose: null, pos: ghost.pos, mouth: new V(), facing: new T.Quaternion(), shown: false, eating: false, climb: 0, hung: 0}
  function paint(n) {
    if (n === me.colour) return; me.colour = n; c.set(shade(n))
    geometries.forEach((g, i) => {
      const from = first[i], {tint} = g.attributes, to = tint.array
      for (let k = 0; k < from.length; k += 3) { const light = from[k] * .3 + from[k + 1] * .59 + from[k + 2] * .11, bright = .08 + light * 1.3; to[k] = from[k] * .15 + c.r * bright * .85; to[k + 1] = from[k + 1] * .15 + c.g * bright * .85; to[k + 2] = from[k + 2] * .15 + c.b * bright * .85 }
      tint.needsUpdate = true
    })
  }
  paint(colour)
  // Only the solid parts throw a shadow. Feelers, fangs and the small eyes are not drawn from afar.
  const solid = [spider.head, spider.tail, ...spider.legs.flatMap(l => l.bones)].map(g => g.children[0]), body = new Set([spider.head, spider.tail, ...spider.legs.flatMap(l => l.bones)].flatMap(g => g.children.slice(0, 2))), fine = []
  spider.root.traverse(o => { if (!o.isMesh) return; o.castShadow = solid.includes(o); if (!body.has(o) && !(o.material === spider.eyes && o.geometry.parameters.radius > 1)) fine.push(o) })
  const velocity = new V(), sphere = new T.Sphere(new V(), .02); let owed = 0, turn = id, fresh = true, was = false
  // `frustum` and `eye` say what can be seen; what cannot is not worked out.
  function update(dt, now, frustum, eye) {
    const p = me.pose = track.at(now), {root} = spider
    if (!p?.here) { me.shown = root.visible = false; fresh = true; return }
    ghost.pos.fromArray(p.at); const far = eye.distanceTo(ghost.pos); sphere.center.copy(ghost.pos); me.shown = true; root.visible = far < NEAR || frustum.intersectsSphere(sphere)
    owed += dt; const every = 1 + thrift + (far > NEAR) + (far > WIDE), back = root.visible && !was; was = root.visible
    if (!fresh && !p.cut && !back && (!root.visible || ++turn % every)) return
    root.position.copy(ghost.pos); root.quaternion.fromArray(p.q); ghost.up.set(0, 1, 0).applyQuaternion(root.quaternion); ghost.forward.set(0, 0, 1).applyQuaternion(root.quaternion)
    for (const o of fine) o.visible = far < close
    const part = clamp(1 - .8 * smoothstep(far, NEAR, WIDE), .2, 1); geometries.forEach((g, i) => { g.instanceCount = Math.ceil(full[i] * part) })
    if (me.flat && !p.flat) { spider.whole(); fresh = true } me.flat = p.flat // back for a new round
    if (fresh || p.cut || owed > .3) { root.updateMatrixWorld(true); spider.plant(ghost.surface); fresh = false }
    // The wind in the fur and how far it stands up are shared by every coat. They belong to the player's own spider.
    const air = wind.value.clone(), up = puff.value, ground = p.mode === 'ground' || p.mode === 'push'
    me.hung = p.mode === 'reel' ? me.hung + owed : 0; const climbs = me.hung > CATCH; // it hangs for a moment first
    me.climb += ((climbs ? 1 : 0) - me.climb) * (1 - Math.exp(-owed * (climbs ? 14 : 20)))
    spider.update(Math.min(.1, owed), {grounded: ground, push: p.mode === 'push', flight: p.flight, near: ground ? 0 : smoothstep(p.flight, .58, .95), velocity: velocity.fromArray(p.vel), surface: ghost.foothold, open: far < close ? ghost.open : null, climb: me.climb, crouch: p.crouch, ready: p.ready, squash: p.flat ? 1 : 0, hold: me.eating ? 1 : 0})
    wind.value.copy(air); puff.value = up; owed = 0; root.updateMatrixWorld(true); hold()
  }
  function hold() { me.mouth.set(0, -3.3, 9.9).applyMatrix4(spider.head.matrixWorld); spider.head.getWorldQuaternion(me.facing) }
  function remove() { scene.remove(spider.root); const gone = new Set(); spider.root.traverse(o => { if (o.geometry) gone.add(o.geometry); if (o.material && !o.geometry?.isInstancedBufferGeometry) { gone.add(o.material); if (o.material.bumpMap) gone.add(o.material.bumpMap) } }); for (const g of gone) g.dispose() }
  return Object.assign(me, {paint, update, remove})
}
