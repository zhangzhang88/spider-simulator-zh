// The net stops at the highest thing under it. What is lower than that is not hit.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {createSwatter} from '../src/swatter.js'
const V = T.Vector3
function world(...parts) { const all = []; for (const g of parts) all.push(...(g.index ? g.toNonIndexed() : g).attributes.position.array); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(all, 3)); return new MeshBVH(g) }
const table = () => new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), board = () => new T.BoxGeometry(.3, .04, .3).translate(.15, .02, 0), dish = () => new T.CylinderGeometry(.08, .08, .003, 40).translate(0, .02, 0)
// Lets it come down on a spider that never moves.
function strike(bvh, p) {
  const s = createSwatter(new T.Scene(), bvh), still = new V(); let out = null; s.start(p, 1)
  for (let i = 0; i < 600 && !out; i++) s.update(1 / 60, p, still, true, {lock() {}, swing() {}, hit: (r, at, top) => { out = {...r, top} }}); return out
}
test('in the open it hits', () => { const r = strike(world(table()), new V(.2, .0052, .1)); assert.ok(r.hit); assert.ok(Math.abs(r.top) < 1e-4) })
test('on top of a board it hits', () => { const r = strike(world(table(), board()), new V(.1, .0452, 0)); assert.ok(r.hit); assert.ok(Math.abs(r.top - .04) < 1e-4) })
test('beside a board, lower than its top, it lands on the board and misses', () => { for (const x of [-.006, -.02, -.035]) { const r = strike(world(table(), board()), new V(x, .0052, 0)); assert.ok(!r.hit && r.saved, 'hit at ' + x); assert.ok(Math.abs(r.top - .04) < 1e-4) } })
test('hanging on the side of a board it is safe too', () => { const r = strike(world(table(), board()), new V(-.0055, .02, .02)); assert.ok(!r.hit && r.saved) })
test('under a dish it is safe', () => { const r = strike(world(table(), dish()), new V(.03, .0052, .02)); assert.ok(!r.hit && r.saved) })
test('well away from the board it hits again', () => { assert.ok(strike(world(table(), board()), new V(-.1, .0052, 0)).hit) })
