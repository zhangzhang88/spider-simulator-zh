// The shadow of the coat is drawn from fewer hairs, but never from one hair fewer than the shader would keep.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {grow, furMesh, castSize} from '../src/hair.js'

test('every hair that casts a shadow is sent, and most of the others are not', () => {
  let s = 9; const r = () => (s = s * 16807 % 2147483647) / 2147483647, seen = new Map()
  const g = grow(20000, (i, o) => { if (i % 7 === 0) return false; o.root.set(i, 1, 2); o.normal.set(0, 1, 0); o.lean.set(0, 0, i); o.length = 1; o.width = .02 + .036 * r(); seen.set(i, o.width) }, r)
  const {root, lean, shape} = g.attributes, all = g.instanceCount; assert.equal(all, seen.size)
  for (let i = 0; i < all; i++) { const id = root.getX(i); assert.equal(lean.getZ(i), id, 'a hair was mixed up with another'); assert.equal(shape.getY(i), Math.fround(seen.get(id))); seen.delete(id) } assert.equal(seen.size, 0)
  const mesh = furMesh(g), root3 = new T.Group(); root3.scale.setScalar(.001); root3.add(mesh); root3.updateMatrixWorld(true)
  for (const half of [.055, .13]) {
    const sun = new T.OrthographicCamera(-half, half, half, -half, .1, 2); mesh.onBeforeShadow(null, mesh, null, sun); const sent = g.instanceCount
    const kept = i => { const x = shape.getZ(i) * 57.31; return x - Math.floor(x) <= shape.getY(i) * .001 * 1.1 * sun.projectionMatrix.elements[0] * castSize.value.x / 2.4 } // as in the shader
    for (let i = sent; i < all; i++) assert.ok(!kept(i), 'hair ' + i + ' lost its shadow'); if (half > .1) assert.ok(sent < all * .45, `${sent} of ${all} are sent`)
    mesh.onAfterShadow(); assert.equal(g.instanceCount, all)
  }
})
