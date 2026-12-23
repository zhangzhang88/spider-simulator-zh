// What made the old version feel broken: legs that never rested, legs through plates, and a view that swung on its own.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createPlayer} from '../src/player.js'
import {createSpider} from '../src/spider.js'
import {createView, TURN, TILT, HURRY} from '../src/view.js'

const V = T.Vector3, nothing = new Proxy({}, {get: () => () => {}})
function world(...parts) {
  const all = []; for (const g of parts) all.push(...(g.index ? g.toNonIndexed() : g).attributes.position.array)
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(all, 3)); return new MeshBVH(g)
}
const table = () => new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
// A saucer: a thin dish whose rim stands off the table. A basket: sticks with gaps between them. A ball: fruit.
const saucer = () => new T.LatheGeometry([[0, .003], [.035, .003], [.045, .006], [.075, .014], [.0755, .0148], [.075, .0156], [.045, .0078], [.035, .005], [0, .005]].map(p => new T.Vector2(...p)), 72)
const basket = () => Array.from({length: 9}, (_, i) => new T.CylinderGeometry(.0022, .0022, .16, 10).rotateZ(Math.PI / 2).translate(0, .004 + i * .0085, 0))
const PLACES = {saucer: world(table(), saucer()), basket: world(table(), ...basket()), fruit: world(table(), new T.SphereGeometry(.04, 48, 32).translate(0, .0385, 0)), box: world(table(), new T.BoxGeometry(.12, .04, .12).translate(0, .02, 0))}
const spider = createSpider({density: .01}), ray = new T.Ray(), way = new V()
const crosses = (bvh, a, b) => { way.subVectors(b, a); const d = way.length(); if (d < 1e-5) return false; ray.origin.copy(a); ray.direction.copy(way).divideScalar(d); const h = bvh.raycastFirst(ray, T.DoubleSide); return !!h && h.distance < d - .0006 }

for (const [name, bvh] of Object.entries(PLACES)) test('legs rest and stay on their side: ' + name, () => {
  const p = createPlayer(bvh, nothing), W = new T.Vector2(0, 1), idle = new T.Vector2(), m = new T.Matrix4(), a = new V(), b = new V(), c = new V(), d = new V(); let seed = 11, through = 0, bones = 0, body = 0, high = 0; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (let trip = 0; trip < 8; trip++) {
    const angle = r() * 6.283, yaw = angle + (r() - .5) * .5; p.reset(); p.pos.set(Math.sin(angle) * .11, .0052, Math.cos(angle) * .11); p.vel.set(0, 0, 0); let turn = 0
    const step = input => { const up = p.up.clone(); p.update(1 / 60, input, yaw); turn = Math.max(turn, up.angleTo(p.up)); spider.root.position.copy(p.pos); spider.root.quaternion.copy(p.orientation); spider.update(1 / 60, {grounded: p.mode === 'ground', velocity: p.vel, surface: p.foothold, open: p.open}); spider.root.updateMatrixWorld(true); high = Math.max(high, p.pos.y) }
    spider.root.position.copy(p.pos); spider.root.quaternion.copy(p.orientation); spider.plant(p.foothold)
    const walk = 20 + Math.floor(r() * 50); for (let i = 0; i < walk; i++) {
      step(W); a.copy(p.pos); m.copy(spider.root.matrixWorld)
      for (const z of [5, -9]) if (crosses(bvh, a, b.set(0, 1.5, z).applyMatrix4(m))) body++
      for (const l of spider.legs) { b.setFromMatrixPosition(l.bones[1].matrixWorld); c.setFromMatrixPosition(l.bones[2].matrixWorld); d.set(0, l.parts[2].len, 0).applyMatrix4(l.bones[2].matrixWorld); bones++; if (crosses(bvh, a, b) || crosses(bvh, b, c) || crosses(bvh, c, d)) through++ }
    }
    assert.ok(turn < .3, `flips ${turn.toFixed(2)} rad in one frame on trip ${trip}`)
    // Let go. Less than a second later nothing moves any more.
    for (let i = 0; i < 50; i++) step(idle); const feet = spider.legs.map(l => l.planted.clone()), pos = p.pos.clone(), way = p.orientation.clone()
    for (let i = 0; i < 90; i++) { step(idle); spider.legs.forEach((l, k) => assert.ok(l.step >= 1 && l.planted.distanceTo(feet[k]) < 1e-6, `leg ${k} still steps ${i} frames later on trip ${trip}`)) }
    assert.ok(p.pos.distanceTo(pos) < 1e-5 && p.orientation.angleTo(way) < 1e-3, 'the body drifts')
  }
  assert.ok(high > .012, 'never climbed it: ' + high); assert.ok(through / bones < .05, `legs pass through ${(through / bones * 100).toFixed(1)}% of the time`); assert.ok(body < 25, `the body passes through on ${body} samples`)
})

test('the view never swings on its own', () => {
  for (const [name, bvh] of Object.entries(PLACES)) {
    const p = createPlayer(bvh, nothing), view = createView(bvh), W = new T.Vector2(0, 1), eye = new V(), last = new V(), yaw = .4; p.reset(); p.pos.set(Math.sin(yaw) * .12, .0052, Math.cos(yaw) * .12); let turn = 0, hop = 0, first = true
    for (let i = 0; i < 420; i++) {
      p.update(1 / 60, W, yaw); view.step(1 / 60, {pos: p.pos, normal: p.up, yaw, pitch: .27, dist: .072}); eye.subVectors(view.look, view.pos).normalize()
      if (!first) { turn = Math.max(turn, eye.angleTo(last) * 60); hop = Math.max(hop, view.pos.distanceTo(spot)) } last.copy(eye); var spot = view.pos.clone(); first = false
    }
    assert.ok(turn < Math.hypot(TURN, TILT) * HURRY + .15, `${name}: turned at ${(turn * 57.3).toFixed(0)} degrees a second`); assert.ok(hop < .012, `${name}: jumped ${(hop * 1000).toFixed(1)} mm in one frame`)
  }
})

test('it steps off a rim onto the table instead of walking on underneath', () => {
  for (const name of ['saucer', 'fruit']) for (let k = 0; k < 12; k++) {
    const p = createPlayer(PLACES[name], nothing), W = new T.Vector2(0, 1), yaw = k * .52 + .1; p.reset(); p.pos.set(0, name === 'fruit' ? .0385 + .04 + .0052 : .0102, 0); p.vel.set(0, 0, 0); let under = 0
    for (let i = 0; i < 90; i++) { p.update(1 / 60, W, yaw); if (p.up.y < -.35) under++ }
    assert.ok(under < 5, `${name}: hangs upside down for ${under} frames`); assert.ok(p.pos.y < .006 && p.up.y > .95, `${name}: never got down, at ${p.pos.y.toFixed(3)}`)
  }
})
test('the view keeps the animal in sight and in the picture', () => {
  const lens = new T.PerspectiveCamera(60, 16 / 9, .001, 9), seat = new V(), lost = {}
  for (const [name, bvh] of Object.entries(PLACES)) {
    let hidden = 0, out = 0, all = 0
    for (let k = 0; k < 10; k++) {
      const p = createPlayer(bvh, nothing), view = createView(bvh), W = new T.Vector2(0, 1), yaw = k * .63 + .2; p.reset(); p.pos.set(Math.sin(yaw) * .13, .0052, Math.cos(yaw) * .13); p.vel.set(0, 0, 0)
      for (let i = 0; i < 200; i++) {
        const ground = p.mode === 'ground'; p.update(1 / 60, W, yaw); view.step(1 / 60, {pos: p.pos, normal: ground ? p.climb?.normal || p.up : new V(0, 1, 0), vel: ground ? p.vel : null, yaw, pitch: .27, dist: .072})
        lens.position.copy(view.pos); lens.lookAt(view.look); lens.updateMatrixWorld(); seat.copy(p.pos).project(lens); all++; if (Math.abs(seat.x) > .95 || Math.abs(seat.y) > .95 || seat.z > 1) out++; if (crosses(bvh, p.pos.clone().addScaledVector(p.up, .002), view.pos)) hidden++
      }
    }
    lost[name] = [hidden / all, out / all]; if (process.env.SHOW) console.log(name, lost[name])
  }
  for (const [name, [hidden, out]] of Object.entries(lost)) { assert.ok(hidden < .15, `${name}: hidden ${(hidden * 100).toFixed(0)}% of the time`); assert.ok(out < .04, `${name}: out of the picture ${(out * 100).toFixed(0)}% of the time`) }
})

test('a spider struck in mid air ends up flat on the table', () => {
  const p = createPlayer(world(table()), nothing), idle = new T.Vector2(), up = new V(0, 1, 0); p.reset(); p.press(); for (let i = 0; i < 30; i++) { p.plan(new T.Vector2(0, 1), 0, null); p.update(1 / 60, idle, 0) } p.release()
  let k = 0; while (!(p.leaping && Math.abs(p.pitch) > .1) && k++ < 600) { p.plan(idle, 0, null); p.update(1 / 600, idle, 0) }
  assert.ok(Math.abs(p.pitch) > .1, 'never pitched in flight'); p.pin(); assert.equal(p.mode, 'ground'); assert.ok(Math.abs(p.pos.y - .0052) < 1e-4, 'at ' + p.pos.y); assert.ok(up.clone().applyQuaternion(p.orientation).angleTo(up) < 1e-3, 'lies tilted')
})
test('feet land where they should at any frame rate', () => {
  for (const rate of [120, 60, 30, 20]) {
    const p = createPlayer(world(table()), nothing), W = new T.Vector2(0, 1); let worst = 0; p.reset(); p.pos.set(0, .0052, .8); spider.root.position.copy(p.pos); spider.root.quaternion.copy(p.orientation); spider.plant(p.foothold)
    for (let i = 0; i < rate * 3; i++) { const up = spider.legs.map(l => l.step < 1); p.update(1 / rate, W, 0); spider.root.position.copy(p.pos); spider.root.quaternion.copy(p.orientation); spider.update(1 / rate, {grounded: true, velocity: p.vel, surface: p.foothold, open: p.open}); if (i > rate) spider.legs.forEach((l, k) => { if (up[k] && l.step >= 1) worst = Math.max(worst, l.ideal.distanceTo(l.planted) * 1000) }) }
    assert.ok(worst < 1, `at ${rate} frames a second a foot lands ${worst.toFixed(1)} mm off`)
    if (process.env.SHOW) console.log(rate, worst)
  }
})

test('a leg with nothing under it is drawn in, not stood on air', () => {
  // Half of the animal hangs over nothing: there is no foothold behind z = 0.
  const still = new V(), tip = new V(), half = (want, out) => { out.copy(want); return want.z > 0 }, reach = l => { tip.set(0, l.parts[2].len, 0).applyMatrix4(l.bones[2].matrixWorld); return Math.hypot(tip.x, tip.z) * 1000 / Math.hypot(l.rest.x, l.rest.z) }
  spider.root.position.set(0, .0052, 0); spider.root.quaternion.identity(); spider.plant((want, out) => out.copy(want)); for (let i = 0; i < 90; i++) spider.update(1 / 60, {grounded: true, velocity: still, surface: half}); spider.root.updateMatrixWorld(true)
  assert.equal(spider.legs.filter(l => l.bare).length, 4)
  for (const l of spider.legs) assert.ok(l.bare ? reach(l) < .88 : reach(l) > .95, `leg ${l.row + 1} reaches ${reach(l).toFixed(2)} of its rest`)
})
