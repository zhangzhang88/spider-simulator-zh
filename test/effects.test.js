// The dots show the leap that will really happen, and crumbs come to rest on the table.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createArc, createCrumbs} from '../src/effects.js'
import {G} from '../src/player.js'

const m = new T.Matrix4(), at = (mesh, i) => { mesh.getMatrixAt(i, m); return new T.Vector3().setFromMatrixPosition(m) }
test('the dots lie on the path of the leap, and go away after it', () => {
  const scene = new T.Scene(), arc = createArc(scene), dots = scene.children[0], player = {pos: new T.Vector3(.1, .02, 0), lift: new T.Vector3(0, .003, 0), leap: new T.Vector3(.5, .6, -.2), flight: .12, charging: true, leaping: false}
  for (let i = 0; i < 30; i++) arc(1 / 60, player, true)
  assert.ok(dots.visible); for (let i = 0; i < dots.count; i++) { const t = player.flight * (i + 1.5) / (dots.count + 1), p = at(dots, i); assert.ok(Math.abs(p.x - .1 - .5 * t) < 1e-6 && Math.abs(p.y - .023 - .6 * t + G * t * t / 2) < 1e-6, 'dot ' + i) }
  player.charging = false; for (let i = 0; i < 60; i++) arc(1 / 60, player, true); assert.ok(!dots.visible)
  player.charging = true; for (let i = 0; i < 60; i++) arc(1 / 60, player, false); assert.ok(!dots.visible, 'dots outside a round')
})
test('crumbs fly up and never fall through the table', () => {
  const scene = new T.Scene(), crumbs = createCrumbs(scene), mesh = scene.children[0]; crumbs.burst(new T.Vector3(.2, 0, .1), .05); let top = 0
  for (let k = 0; k < 120; k++) { crumbs.update(1 / 60); for (let i = 0; i < 60; i++) { const y = at(mesh, i).y; top = Math.max(top, y); assert.ok(y > .05, 'crumb ' + i + ' at ' + y) } }
  assert.ok(top > .06)
})
