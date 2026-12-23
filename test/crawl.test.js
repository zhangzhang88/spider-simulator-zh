// The crawler must never end up inside something it is walking on.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createPlayer, takeoff, ballistics, START, G} from '../src/player.js'

const nothing = new Proxy({}, {get: () => () => {}})
function world(...parts) {
  const all = []; for (const g of parts) all.push(...(g.index ? g.toNonIndexed() : g).attributes.position.array)
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(all, 3)); return new MeshBVH(g)
}
const table = () => new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
const apple = () => new T.SphereGeometry(.045, 40, 28).translate(-.245, .043, .2)
const forward = Math.atan2(-START.look.x, -START.look.z), W = new T.Vector2(0, 1), idle = new T.Vector2()

test('climbs an apple from underneath without entering it', () => {
  const p = createPlayer(world(table(), apple()), nothing), c = new T.Vector3(-.245, .043, .2); p.reset(); let top = 0
  for (let i = 0; i < 900 && p.pos.z > -.9; i++) { p.update(1 / 60, W, 0); assert.ok(p.pos.distanceTo(c) > .045, 'inside at frame ' + i); assert.ok(p.pos.y > .002, 'under the table at z ' + p.pos.z); top = Math.max(top, p.pos.y) }
  assert.ok(top > .085, 'reached ' + top)
})
test('random crawling stays outside', () => {
  const p = createPlayer(world(table(), apple(), new T.BoxGeometry(.1, .06, .1, 4, 4, 4).translate(-.36, .03, .3)), nothing), c = new T.Vector3(-.245, .043, .2); p.reset()
  let seed = 3; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647, input = new T.Vector2(); let yaw = 0
  for (let i = 0; i < 4000; i++) { if (i % 40 === 0) { input.set(r() * 2 - 1, r() * 2 - 1); yaw = r() * 6.28 } if (r() < .02) p.press(); else if (r() < .1) p.release(); p.plan(input, yaw); p.update(1 / 60, input, yaw)
    if (Math.abs(p.pos.x) > .9 || Math.abs(p.pos.z) > .9) p.reset()
    assert.ok(p.pos.distanceTo(c) > .0445 && !(Math.abs(p.pos.x + .36) < .05 && p.pos.y < .06 && Math.abs(p.pos.z - .3) < .05), 'inside at ' + i); assert.ok(Number.isFinite(p.orientation.w)) }
})
test('a pounce crouches, flies one arc and lands on the fly', () => {
  for (const [x, z] of [[-.235, .245], [-.22, .28], [-.29, .3]]) {
    const log = [], p = createPlayer(world(table()), new Proxy({}, {get: (_, k) => () => log.push(k)})), fly = new T.Vector3(x, .0037, z); p.reset(); const start = p.pos.clone()
    p.press(); for (let i = 0; i < 12; i++) { p.plan(idle, forward, fly); p.update(1 / 60, idle, forward) }
    assert.equal(p.mode, 'ground'); assert.ok(p.pos.distanceTo(start) < .001, 'moved while crouched'); p.release(); let near = 9, turns = 0, last = 1
    for (let i = 0; i < 60; i++) { if (p.mode === 'ground') p.plan(idle, forward, fly); p.update(1 / 60, idle, forward); near = Math.min(near, p.pos.distanceTo(fly)); if (p.mode === 'air') { const up = Math.sign(p.vel.y); if (up !== last) { turns++; last = up } } }
    assert.ok(near < .012, 'missed by ' + near); assert.ok(turns <= 1, 'changed direction in mid air'); assert.equal(p.mode, 'ground'); assert.deepEqual(log, ['jump', 'land'])
  }
})
test('the jump matches the published measurements', () => {
  // Phidippus princeps, level jumps (Hill 2006): 3 cm at 57.3 +- 4.9 cm/s, 6 cm at 83.3 +- 3.1 cm/s.
  // Phidippus regius, level 6 cm (Nabawy et al. 2018): 0.95 m/s at 26.5 degrees.
  const short = takeoff(.03, 0), long = takeoff(.06, 0), deg = a => a * 180 / Math.PI
  assert.ok(Math.abs(short.speed - .573) < .049, 'short ' + short.speed); assert.ok(Math.abs(long.speed - .833) < .031, 'long ' + long.speed); assert.ok(deg(long.angle) > 20 && deg(long.angle) < 28.5, 'angle ' + deg(long.angle))
  assert.equal(ballistics(.12, 0), null, 'nothing beyond the measured top speed')
  for (const [x, y] of [[.03, 0], [.06, 0], [.09, 0], [.05, .03], [.1, -.03]]) { const {speed, angle, time} = ballistics(x, y); assert.ok(Math.abs(speed * Math.sin(angle) * time - G * time * time / 2 - y) < 1e-6, 'arc misses ' + x + ',' + y) }
})
test('pausing in a crouch does not fire a leap', () => {
  const log = [], p = createPlayer(world(new T.BoxGeometry(1.8, .03, 1).translate(0, -.015, 0)), new Proxy({}, {get: (_, k) => () => log.push(k)})); p.reset()
  const step = n => { for (let i = 0; i < n; i++) { p.plan(idle, 0, null); p.update(1 / 60, idle, 0) } }
  p.press(); step(30); assert.ok(p.charging); p.calm(); step(30); assert.deepEqual(log, []); assert.equal(p.mode, 'ground')
  p.press(); step(30); p.release(); step(30); assert.equal(log[0], 'jump')
})
test('falling off the table reels the spider back on', () => {
  const log = [], p = createPlayer(world(new T.BoxGeometry(1.8, .03, 1).translate(0, -.015, 0)), new Proxy({}, {get: (_, k) => () => log.push(k)})); p.reset()
  p.mode = 'air'; p.airTime = 1; p.pos.set(.2, .05, .6); p.vel.set(0, 0, .3); let last = p.pos.clone(), jump = 0
  for (let i = 0; i < 240; i++) { p.update(1 / 60, idle, 0); jump = Math.max(jump, p.pos.distanceTo(last)); last.copy(p.pos) }
  assert.ok(log.includes('rescue')); assert.equal(p.mode, 'ground'); assert.ok(p.pos.y > 0 && p.pos.y < .01, 'at ' + p.pos.toArray())
  // The quickest part moves at about 2.2 m/s, 3.7 cm a frame.
  assert.ok(jump < .04, 'teleported ' + jump)
})
test('it hangs on its thread, then climbs it, and the thread is bent over the edge of the table', () => {
  const log = [], p = createPlayer(world(new T.BoxGeometry(1.8, .03, 1).translate(0, -.015, 0)), new Proxy({}, {get: (_, k) => () => log.push(k)})); p.reset()
  p.safe.set(.2, .0052, .47); p.mode = 'air'; p.airTime = 1; p.pos.set(.2, -.02, .56); p.vel.set(0, -.6, .3)
  const long = q => { const lip = p.over(q); return lip ? lip.distanceTo(q) + lip.distanceTo(p.tie) : q.distanceTo(p.tie) }; let still = 0, high = -9, rope = 0, turn = 0, before = null
  for (let i = 0; i < 300 && p.mode !== 'ground'; i++) {
    p.update(1 / 60, idle, 0); if (!p.rope) continue; rope++
    assert.ok(p.pos.z > .5 || p.pos.y > .003, 'inside the table at ' + p.pos.toArray()); if (p.pos.y < -.03) assert.ok(p.over(p.pos), 'the thread goes through the table')
    if (p.rope.t > .7 && p.rope.t < .9) still = Math.max(still, p.vel.length()); if (p.haul === 1) { assert.ok(long(p.pos) < high + .002 || high < 0, 'it slid back'); high = long(p.pos) }
    if (before) turn = Math.max(turn, before.angleTo(p.orientation)); before = p.orientation.clone()
  }
  assert.ok(p.tie.y > 0 && p.tie.y < .001, 'the thread is glued to the table'); assert.ok(rope > 60, 'it hung for ' + rope + ' frames'); assert.ok(still < .06, 'still swinging at ' + still); assert.ok(turn < .9, 'it flipped by ' + turn + ' in one frame')
  assert.equal(p.mode, 'ground'); assert.ok(log.includes('back')); assert.equal(p.over(p.tie), null)
})
test('struck on the very edge of the table, it comes to rest on top with its whole body', () => {
  const p = createPlayer(world(new T.BoxGeometry(1.8, .03, 1).translate(0, -.015, 0)), nothing)
  for (const [y, z, n] of [[.004, .503, .8], [.0052, .496, 0], [-.004, .505, 1]]) {
    p.reset(); p.pos.set(.2, y, z); p.forward.set(0, 0, 1); p.pin(); const up = new T.Vector3(0, 1, 0).applyQuaternion(p.orientation)
    assert.ok(up.y > .999, 'lies tilted, ' + up.toArray() + ' from ' + z); assert.ok(Math.abs(p.pos.y - .0052) < 1e-4); assert.ok(p.pos.z < .4945 && p.pos.z > .47, 'at ' + p.pos.z)
  }
})
