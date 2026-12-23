// Flies are animals too: they go over things, come in from the room and get away from a spider they have seen.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
globalThis.document ??= {createElement: () => ({getContext: () => new Proxy({}, {get: (_, k) => k === 'createLinearGradient' ? () => ({addColorStop() {}}) : () => {}, set: () => true})})}
const {createFlies} = await import('../src/flies.js')

const V = T.Vector3, FAR = new V(0, -9, 0), dt = 1 / 60
// A table with a row of tall jugs and a low bowl on it, so most straight lines are blocked.
function table() {
  const parts = [new T.PlaneGeometry(1.8, 1).rotateX(-Math.PI / 2), new T.SphereGeometry(.09, 24, 16).translate(-.45, .05, .2), ...[-.3, 0, .3].map(x => new T.CylinderGeometry(.07, .07, .22, 20).translate(x, .11, 0))], all = []
  for (const g of parts) all.push(...g.toNonIndexed().attributes.position.array)
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(all, 3)); return new MeshBVH(g)
}
const bvh = table(), quat = new T.Quaternion(), ray = new T.Ray()
let clock = 0; const step = (F, spider = FAR, how = {}, caught = () => {}, scared = () => {}) => F.update(dt, clock += dt, spider, {airborne: false, speed: 0, mouth: spider, quat, ...how}, caught, scared)
function seeded(n, run) { const was = Math.random; let s = n; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647; try { return run() } finally { Math.random = was } }

test('flies fly round things, not through them', () => seeded(5, () => {
  const F = createFlies(new T.Scene(), bvh, 12), last = F.flies.map(() => new V()); F.reset(); let trips = 0, through = 0, fastest = 0
  const was = F.flies.map(() => 1), bad = F.flies.map(() => false)
  for (let i = 0; i < 60 * 240; i++) {
    F.flies.forEach((f, k) => last[k].copy(f.pos)); step(F)
    F.flies.forEach((f, k) => {
      const d = ray.direction.subVectors(f.pos, last[k]).length(); fastest = Math.max(fastest, d / dt)
      if (d > 1e-7) { ray.origin.copy(last[k]); ray.direction.divideScalar(d); const h = bvh.raycastFirst(ray, T.DoubleSide); if (h && h.distance < d) bad[k] = true }
      if (f.trip >= 1 && was[k] < 1) { trips++; if (bad[k]) through++; bad[k] = false } was[k] = f.trip
    })
  }
  assert.ok(trips > 150, 'only ' + trips + ' trips'); assert.ok(through / trips < .04, `${through} of ${trips} trips go through something`); assert.ok(fastest < 3, 'a fly does ' + fastest.toFixed(1) + ' m/s')
}))

test('a new fly comes in from the room and does not grow out of the table', () => seeded(7, () => {
  const F = createFlies(new T.Scene(), bvh, 4); F.reset(); assert.ok(F.flies.every(f => f.pop === 1), 'they grow at the start of a round')
  const f = F.flies[0]; let caught = 0; step(F, f.pos.clone(), {}, () => caught++); assert.equal(caught, 1); assert.equal(f.alive, false)
  let wait = 0; while (!f.alive && wait++ < 600) step(F); assert.ok(f.trip < 1 && Math.hypot(f.pos.x / .9, f.pos.z / .5) > 1.2 && f.pos.y > .25, 'starts at ' + f.pos.toArray().map(x => x.toFixed(2)))
  let size = 0; while (f.trip < 1 && wait++ < 900) { step(F); if (f.pos.distanceTo(f.home) > .2) size = f.pop } assert.equal(size, 1, 'still growing near the table'); assert.ok(wait * dt < 7, 'back after ' + (wait * dt).toFixed(1) + ' s')
}))

test('with every way blocked a fly stays where it is', () => seeded(11, () => {
  // Jars all over the table, and the fly is under one of them.
  const all = [new T.PlaneGeometry(1.8, 1).rotateX(-Math.PI / 2)]; for (const x of [-.6, -.2, .2, .6]) for (const z of [-.3, 0, .3]) all.push(new T.BoxGeometry(.3, .28, .24).translate(x, .13, z))
  const jars = new T.BufferGeometry(); jars.setAttribute('position', new T.Float32BufferAttribute(all.flatMap(g => [...g.toNonIndexed().attributes.position.array]), 3)); const F = createFlies(new T.Scene(), new MeshBVH(jars), 1), f = F.flies[0]; F.reset()
  f.pos.set(.2, .0037, 0); f.home.copy(f.pos); f.up.set(0, 1, 0); f.stay = 0; const was = f.pos.clone(); for (let i = 0; i < 600; i++) step(F); assert.ok(f.pos.distanceTo(was) < 1e-9 && f.trip === 1 && f.up.y === 1, 'it left through the glass')
}))

test('a startled fly gets away fast and never towards the spider', () => {
  for (let k = 1; k <= 12; k++) seeded(k * 97, () => {
    const F = createFlies(new T.Scene(), bvh, 6); F.reset(); const f = F.flies[0], angle = k * 1.7, spider = f.pos.clone().add(new V(Math.sin(angle) * .06, 0, Math.cos(angle) * .06)); let scares = 0, n = 0
    while (!scares && n++ < 120) step(F, spider, {speed: .19}, () => assert.fail('caught'), () => scares++)
    assert.ok(scares, 'never saw it'); const start = f.pos.clone(), gap = start.distanceTo(spider); let least = 9
    for (let i = 0; i < 12; i++) { step(F, spider, {speed: 0}, () => assert.fail('caught')); least = Math.min(least, f.pos.distanceTo(spider)) }
    assert.ok(f.pos.distanceTo(start) > .05, `only ${(f.pos.distanceTo(start) * 100).toFixed(1)} cm away after a fifth of a second`); assert.ok(least > gap - .004, `came ${((gap - least) * 1000).toFixed(0)} mm closer`)
  })
})

test('flies are all drawn once, and then only where they can be seen', () => seeded(3, () => {
  const F = createFlies(new T.Scene(), bvh, 3), meshes = []; F.flies.forEach(f => f.g.traverse(o => o.isMesh && meshes.push(o))); F.reset(); step(F)
  assert.ok(meshes.every(m => !m.frustumCulled), 'the first picture leaves one out'); step(F); assert.ok(meshes.every(m => m.frustumCulled), 'still drawn behind your back')
}))
